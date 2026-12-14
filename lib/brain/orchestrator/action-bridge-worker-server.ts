import "server-only";

import {
  createHash,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

import {
  GET as providerSearchCore,
} from "@/app/api/search/providers/providers-route-core";
import {
  claimKlyxDurableJobs,
  completeKlyxDurableJob,
  failKlyxDurableJob,
  type ClaimedKlyxDurableJob,
} from "@/lib/durable-jobs-server";
import {
  isDurableWorkflowActionDispatchable,
} from "@/lib/brain/orchestrator/action-bridge-policy";
import {
  buildWorkflowActionSearchUrl,
  compactWorkflowActionProviders,
  parseWorkflowActionSearchInput,
} from "@/lib/brain/orchestrator/action-bridge-worker-contract";
import type {
  WorkflowActionType,
} from "@/lib/brain/orchestrator/state-machine";
import type {
  ProviderSearchResponse,
} from "@/lib/provider-search";
import { supabaseAdmin } from "@/lib/supabase-admin";

const JOB_TYPE = "orchestration.action";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTION_WORKER_LEASE_SECONDS = 240;

type WorkflowActionRow = {
  id: string;
  workflow_id: string;
  account_id: string;
  action_type: string;
  mutation_class: string;
  requires_confirmation: boolean;
  executor: string;
  status: string;
  authorized_at: string | null;
  durable_job_id: string | null;
  input: Record<string, unknown> | null;
  result: Record<string, unknown> | null;
  result_ref: string | null;
};

type WorkflowRow = {
  id: string;
  account_id: string;
  status: string;
  mode: string;
};

type JobScopeRow = {
  account_id: string | null;
  job_type: string;
  status: string;
  payload: Record<string, unknown> | null;
};

type LoadedAction = {
  action: WorkflowActionRow;
  workflow: WorkflowRow;
  accountId: string;
};

type TickCounters = {
  claimed: number;
  completed: number;
  retried: number;
  deadLettered: number;
  failed: number;
};

class WorkflowActionWorkerFailure extends Error {
  readonly code: string;
  readonly retryable: boolean;

  constructor(code: string, retryable: boolean) {
    super(code);
    this.name = "WorkflowActionWorkerFailure";
    this.code = code;
    this.retryable = retryable;
  }
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function safeEqualHex(first: string, second: string): boolean {
  if (
    !/^[0-9a-f]{64}$/i.test(first) ||
    !/^[0-9a-f]{64}$/i.test(second)
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(first, "hex"),
    Buffer.from(second, "hex")
  );
}

export async function authorizeWorkflowActionWorkerTick(
  bearerToken: string
): Promise<void> {
  if (process.env.KLYX_WORKFLOW_ACTION_WORKER_ENABLED !== "1") {
    throw new Error("KLYX_WORKFLOW_ACTION_WORKER_DISABLED");
  }

  const configuredToken =
    process.env.KLYX_WORKFLOW_ACTION_WORKER_TOKEN?.trim() ?? "";
  const suppliedToken = bearerToken.trim();

  if (configuredToken.length < 32) {
    throw new Error("KLYX_WORKFLOW_ACTION_WORKER_CONFIG_MISSING");
  }

  if (
    suppliedToken.length < 32 ||
    !safeEqualHex(sha256(configuredToken), sha256(suppliedToken))
  ) {
    throw new Error("KLYX_WORKFLOW_ACTION_WORKER_AUTH_INVALID");
  }
}

function deployedSha(): string {
  const sha =
    process.env.VERCEL_GIT_COMMIT_SHA?.trim().toLowerCase() ?? "";

  if (!/^[0-9a-f]{40}$/.test(sha)) {
    throw new Error("KLYX_WORKFLOW_ACTION_WORKER_DEPLOYED_SHA_INVALID");
  }

  return sha;
}

function recordObject(
  value: unknown
): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return value as Record<string, unknown>;
}

function requirePayloadReferences(
  job: ClaimedKlyxDurableJob
): { actionId: string; workflowId: string } {
  const payload = recordObject(job.payload);
  const keys = payload ? Object.keys(payload).sort() : [];

  if (
    !payload ||
    keys.join(",") !== "action_id,workflow_id" ||
    typeof payload.action_id !== "string" ||
    typeof payload.workflow_id !== "string" ||
    !UUID_RE.test(payload.action_id) ||
    !UUID_RE.test(payload.workflow_id)
  ) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_PAYLOAD_INVALID",
      false
    );
  }

  return {
    actionId: payload.action_id,
    workflowId: payload.workflow_id,
  };
}

async function loadCanonicalAction(
  job: ClaimedKlyxDurableJob
): Promise<LoadedAction> {
  const { actionId, workflowId } = requirePayloadReferences(job);

  const { data: jobScope, error: jobError } = await supabaseAdmin
    .from("ops_durable_jobs")
    .select("account_id, job_type, status, payload")
    .eq("id", job.jobId)
    .maybeSingle();

  if (jobError) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_JOB_SCOPE_READ_FAILED",
      true
    );
  }

  const currentJob = jobScope as JobScopeRow | null;
  const currentPayload = recordObject(currentJob?.payload);
  const currentPayloadKeys = currentPayload
    ? Object.keys(currentPayload).sort()
    : [];

  if (
    !currentJob ||
    currentJob.job_type !== JOB_TYPE ||
    currentJob.status !== "running" ||
    !currentJob.account_id ||
    !currentPayload ||
    currentPayloadKeys.join(",") !== "action_id,workflow_id" ||
    currentPayload.action_id !== actionId ||
    currentPayload.workflow_id !== workflowId
  ) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_JOB_SCOPE_INVALID",
      false
    );
  }

  const { data: actionData, error: actionError } = await supabaseAdmin
    .from("klyx_workflow_actions")
    .select(
      "id, workflow_id, account_id, action_type, mutation_class, requires_confirmation, executor, status, authorized_at, durable_job_id, input, result, result_ref"
    )
    .eq("id", actionId)
    .eq("workflow_id", workflowId)
    .eq("account_id", currentJob.account_id)
    .maybeSingle();

  if (actionError) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_READ_FAILED",
      true
    );
  }

  const action = actionData as WorkflowActionRow | null;

  if (!action || action.durable_job_id !== job.jobId) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_CANONICAL_LINK_INVALID",
      false
    );
  }

  const { data: workflowData, error: workflowError } = await supabaseAdmin
    .from("klyx_workflows")
    .select("id, account_id, status, mode")
    .eq("id", workflowId)
    .eq("account_id", currentJob.account_id)
    .maybeSingle();

  if (workflowError) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_WORKFLOW_READ_FAILED",
      true
    );
  }

  const workflow = workflowData as WorkflowRow | null;

  if (!workflow) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_WORKFLOW_NOT_FOUND",
      false
    );
  }

  return {
    action,
    workflow,
    accountId: currentJob.account_id,
  };
}

async function executeReadOnlyAction(
  action: WorkflowActionRow
): Promise<Record<string, unknown>> {
  if (
    action.action_type !== "search_market" &&
    action.action_type !== "compute_matching"
  ) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_TYPE_UNSUPPORTED",
      false
    );
  }

  const actionType = action.action_type as WorkflowActionType;

  if (!isDurableWorkflowActionDispatchable(actionType)) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_POLICY_REJECTED",
      false
    );
  }

  const input = parseWorkflowActionSearchInput(action.input);
  const searchUrl = buildWorkflowActionSearchUrl(actionType, input);
  const response = await providerSearchCore(
    new Request(searchUrl.toString(), { method: "GET" })
  );

  if (!response.ok) {
    throw new WorkflowActionWorkerFailure(
      response.status >= 500
        ? "KLYX_WORKFLOW_ACTION_PROVIDER_SEARCH_UNAVAILABLE"
        : "KLYX_WORKFLOW_ACTION_PROVIDER_SEARCH_REJECTED",
      response.status >= 500
    );
  }

  let payload: ProviderSearchResponse;

  try {
    payload = (await response.json()) as ProviderSearchResponse;
  } catch {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_PROVIDER_SEARCH_RESPONSE_INVALID",
      true
    );
  }

  if (
    !payload ||
    !Array.isArray(payload.providers) ||
    !Number.isSafeInteger(payload.exactCount) ||
    !Number.isSafeInteger(payload.totalCandidates) ||
    typeof payload.showingAlternatives !== "boolean"
  ) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_PROVIDER_SEARCH_RESPONSE_INVALID",
      true
    );
  }

  const providers = compactWorkflowActionProviders(payload.providers, 12);

  if (actionType === "search_market") {
    return {
      version: 1,
      kind: "market_search",
      exactCount: payload.exactCount,
      totalCandidates: payload.totalCandidates,
      showingAlternatives: payload.showingAlternatives,
      providers,
    };
  }

  const recommended = providers.find((provider) => provider.isExactMatch) ?? null;

  return {
    version: 1,
    kind: "provider_matching",
    exactCount: payload.exactCount,
    totalCandidates: payload.totalCandidates,
    showingAlternatives: payload.showingAlternatives,
    recommendedProviderId: recommended?.profileId ?? null,
    recommendedUserServiceId: recommended?.userServiceId ?? null,
    choiceRequired: recommended === null,
    candidates: providers.slice(0, 5),
  };
}

async function persistActionResult(input: {
  job: ClaimedKlyxDurableJob;
  workerId: string;
  loaded: LoadedAction;
  result: Record<string, unknown>;
}): Promise<string> {
  const resultRef = `klyx-workflow-action:${input.loaded.action.id}`;
  const { data, error } = await supabaseAdmin.rpc(
    "klyx_record_workflow_action_result",
    {
      p_job_id: input.job.jobId,
      p_action_id: input.loaded.action.id,
      p_account_id: input.loaded.accountId,
      p_worker_id: input.workerId,
      p_lease_token: input.job.leaseToken,
      p_result_ref: resultRef,
      p_result: input.result,
    }
  );

  if (error) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_RESULT_PERSIST_FAILED",
      true
    );
  }

  const row = Array.isArray(data) ? data[0] : null;

  if (
    !row ||
    row.action_id !== input.loaded.action.id ||
    row.action_status !== "executed" ||
    row.result_ref !== resultRef
  ) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_RESULT_PERSIST_INVALID",
      true
    );
  }

  return resultRef;
}

async function failCanonicalActionJob(input: {
  job: ClaimedKlyxDurableJob;
  workerId: string;
  loaded: LoadedAction;
  errorCode: string;
  retryable: boolean;
}): Promise<"retry_wait" | "dead_lettered"> {
  const { data, error } = await supabaseAdmin.rpc(
    "klyx_fail_workflow_action_job",
    {
      p_job_id: input.job.jobId,
      p_action_id: input.loaded.action.id,
      p_account_id: input.loaded.accountId,
      p_lease_token: input.job.leaseToken,
      p_worker_id: input.workerId,
      p_error_code: input.errorCode,
      p_retryable: input.retryable,
    }
  );

  if (error) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_FAILURE_ACK_FAILED",
      true
    );
  }

  const row = Array.isArray(data) ? data[0] : null;

  if (
    !row ||
    (row.job_status !== "retry_wait" &&
      row.job_status !== "dead_lettered")
  ) {
    throw new WorkflowActionWorkerFailure(
      "KLYX_WORKFLOW_ACTION_FAILURE_ACK_INVALID",
      true
    );
  }

  return row.job_status;
}

function errorDetails(error: unknown): {
  code: string;
  retryable: boolean;
} {
  if (error instanceof WorkflowActionWorkerFailure) {
    return {
      code: error.code,
      retryable: error.retryable,
    };
  }

  return {
    code: "KLYX_WORKFLOW_ACTION_EXECUTION_FAILED",
    retryable: true,
  };
}

async function processClaimedAction(input: {
  job: ClaimedKlyxDurableJob;
  workerId: string;
}): Promise<{
  completed: boolean;
  retried: boolean;
  deadLettered: boolean;
}> {
  let loaded: LoadedAction | null = null;
  let resultPersisted = false;

  try {
    loaded = await loadCanonicalAction(input.job);

    if (loaded.action.status === "executed") {
      if (!loaded.action.result_ref) {
        throw new WorkflowActionWorkerFailure(
          "KLYX_WORKFLOW_ACTION_EXECUTED_RECEIPT_MISSING",
          false
        );
      }

      resultPersisted = true;

      await completeKlyxDurableJob({
        jobId: input.job.jobId,
        leaseToken: input.job.leaseToken,
        workerId: input.workerId,
        resultRef: loaded.action.result_ref,
      });

      return {
        completed: true,
        retried: false,
        deadLettered: false,
      };
    }

    if (
      loaded.action.status !== "executing" ||
      loaded.workflow.status !== "active" &&
        loaded.workflow.status !== "waiting" ||
      loaded.workflow.mode !== "request" ||
      loaded.action.executor !== "server" ||
      loaded.action.mutation_class !== "read" ||
      loaded.action.requires_confirmation ||
      !loaded.action.authorized_at ||
      !isDurableWorkflowActionDispatchable(
        loaded.action.action_type as WorkflowActionType
      )
    ) {
      throw new WorkflowActionWorkerFailure(
        "KLYX_WORKFLOW_ACTION_EXECUTION_NOT_AUTHORIZED",
        false
      );
    }

    const result = await executeReadOnlyAction(loaded.action);
    const resultRef = await persistActionResult({
      job: input.job,
      workerId: input.workerId,
      loaded,
      result,
    });
    resultPersisted = true;

    await completeKlyxDurableJob({
      jobId: input.job.jobId,
      leaseToken: input.job.leaseToken,
      workerId: input.workerId,
      resultRef,
    });

    return {
      completed: true,
      retried: false,
      deadLettered: false,
    };
  } catch (error) {
    // The receipt is already canonical. Leave the job leased to expire and be
    // reclaimed; the next worker will complete it without executing again.
    if (resultPersisted) {
      return {
        completed: false,
        retried: true,
        deadLettered: false,
      };
    }

    // A DB acknowledgement can be lost after the receipt transaction commits.
    // Re-read canonical state before treating the attempt as a failure.
    if (loaded) {
      const latest = await loadCanonicalAction(input.job).catch(() => null);

      if (latest?.action.status === "executed" && latest.action.result_ref) {
        try {
          await completeKlyxDurableJob({
            jobId: input.job.jobId,
            leaseToken: input.job.leaseToken,
            workerId: input.workerId,
            resultRef: latest.action.result_ref,
          });
          return {
            completed: true,
            retried: false,
            deadLettered: false,
          };
        } catch {
          return {
            completed: false,
            retried: true,
            deadLettered: false,
          };
        }
      }
    }

    const details = errorDetails(error);

    if (loaded) {
      const status = await failCanonicalActionJob({
        job: input.job,
        workerId: input.workerId,
        loaded,
        errorCode: details.code,
        retryable: details.retryable,
      });

      return {
        completed: false,
        retried: status === "retry_wait",
        deadLettered: status === "dead_lettered",
      };
    }

    await failKlyxDurableJob({
      jobId: input.job.jobId,
      leaseToken: input.job.leaseToken,
      workerId: input.workerId,
      errorCode: details.code,
      retryable: details.retryable,
    });

    return {
      completed: false,
      retried: details.retryable,
      deadLettered: !details.retryable,
    };
  }
}

export async function runWorkflowActionWorkerTick(): Promise<{
  sourceSha: string;
  counters: TickCounters;
}> {
  const sourceSha = deployedSha();
  const workerId =
    `workflow-action-worker:${sourceSha}:${randomUUID()}`;

  const jobs = await claimKlyxDurableJobs({
    workerId,
    jobTypes: [JOB_TYPE],
    limit: 3,
    leaseSeconds: ACTION_WORKER_LEASE_SECONDS,
  });

  const counters: TickCounters = {
    claimed: jobs.length,
    completed: 0,
    retried: 0,
    deadLettered: 0,
    failed: 0,
  };

  for (const job of jobs) {
    try {
      const outcome = await processClaimedAction({ job, workerId });

      if (outcome.completed) counters.completed += 1;
      if (outcome.retried) counters.retried += 1;
      if (outcome.deadLettered) counters.deadLettered += 1;
      if (!outcome.completed) counters.failed += 1;
    } catch {
      counters.failed += 1;
    }
  }

  return {
    sourceSha,
    counters,
  };
}
