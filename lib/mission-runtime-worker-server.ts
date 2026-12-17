import "server-only";

import {
  createHash,
  randomUUID,
  timingSafeEqual,
} from "node:crypto";

import {
  allowedNextWorkflowSteps,
  type WorkflowMode,
  type WorkflowStatus,
  type WorkflowStep,
} from "@/lib/brain/orchestrator/state-machine";
import type { WorkflowSnapshot } from "@/lib/brain/orchestrator/repository";
import { resolveKlyxCapability } from "@/lib/brain/capabilities/registry";
import {
  canonicalizeKlyxMissionPlan,
  validateKlyxMissionPlan,
} from "@/lib/brain/orchestrator/mission-plan";
import {
  claimKlyxDurableJobs,
  completeKlyxDurableJob,
  failKlyxDurableJob,
  type ClaimedKlyxDurableJob,
} from "@/lib/durable-jobs-server";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { executeKlyxOpenAiWebSearch } from "@/lib/brain/research/openai-web-search";
import {
  assertKlyxMissionResearchArtifactForAction,
  persistKlyxMissionResearchArtifact,
} from "@/lib/brain/research/mission-artifact-store";

const MISSION_CAPABILITY_JOB = "mission_capability_execution";
const DURABLE_WORKER_KEYS = {
  "mission.workflow.find_latest_active": "mission.workflow.find_latest_active.v1",
  "research.web.search": "research.web.search.v1",
} as const;

function expectedDurableWorkerKey(capabilityId: string): string | null {
  return Object.prototype.hasOwnProperty.call(DURABLE_WORKER_KEYS, capabilityId)
    ? DURABLE_WORKER_KEYS[capabilityId as keyof typeof DURABLE_WORKER_KEYS]
    : null;
}
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA_RE = /^[0-9a-f]{40}$/i;

type MissionSchedulerRow = {
  enabled: boolean;
  token_sha256: string | null;
};

type DurableJobRow = {
  id: string;
  job_type: string;
  account_id: string | null;
  domain_type: string | null;
  domain_resource_type: string | null;
  domain_resource_id: string | null;
  capability: string | null;
};

type WorkflowActionRow = {
  id: string;
  workflow_id: string;
  account_id: string;
  action_type: string;
  mutation_class: string;
  requires_confirmation: boolean;
  executor: string;
  status: string;
  input: Record<string, unknown> | null;
  authorization_context: Record<string, unknown> | null;
  result: Record<string, unknown> | null;
};

type WorkflowRow = {
  id: string;
  account_id: string;
  profile_id: string;
  conversation_id: string | null;
  mode: WorkflowMode;
  current_step: WorkflowStep;
  status: WorkflowStatus;
  version: number | string;
  context: Record<string, unknown> | null;
};

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);

  const candidate = record(value);
  if (!candidate) return value;

  return Object.fromEntries(
    Object.keys(candidate)
      .sort()
      .map((key) => [key, canonicalValue(candidate[key])])
  );
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalValue(value));
}


function safeEqualHex(expected: string, actual: string): boolean {
  if (
    !/^[0-9a-f]{64}$/i.test(expected) ||
    !/^[0-9a-f]{64}$/i.test(actual)
  ) {
    return false;
  }

  return timingSafeEqual(
    Buffer.from(expected, "hex"),
    Buffer.from(actual, "hex")
  );
}

function deployedSha(): string {
  const sha =
    process.env.VERCEL_GIT_COMMIT_SHA?.trim().toLowerCase() ?? "";

  if (!SHA_RE.test(sha)) {
    throw new Error("KLYX_MISSION_WORKER_DEPLOYED_SHA_INVALID");
  }

  return sha;
}

function record(value: unknown): Record<string, unknown> | null {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return null;
  }

  return value as Record<string, unknown>;
}

function payloadText(
  payload: Record<string, unknown>,
  key: string
): string {
  const value = payload[key];
  return typeof value === "string" ? value.trim() : "";
}

function durableErrorCode(error: unknown): string {
  const raw =
    error instanceof Error && error.message
      ? error.message
      : "KLYX_MISSION_WORKER_JOB_FAILED";
  const normalized = raw
    .toUpperCase()
    .replace(/[^A-Z0-9_.:-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 128);

  if (!normalized) return "KLYX_MISSION_WORKER_JOB_FAILED";
  return /^[A-Z]/.test(normalized)
    ? normalized
    : "KLYX_" + normalized.slice(0, 123);
}

function isPermanentMissionError(errorCode: string): boolean {
  return [
    "INVALID",
    "NOT_FOUND",
    "MISMATCH",
    "NOT_EXECUTABLE",
    "UNSUPPORTED",
    "VERSION_CONFLICT",
    "PLAN_",
    "DISPATCH_",
    "IDENTITY_",
    "RESEARCH_",
  ].some((marker) => errorCode.includes(marker));
}

async function schedulerConfig(): Promise<MissionSchedulerRow> {
  const { data, error } = await supabaseAdmin
    .from("ops_mission_runtime_scheduler")
    .select("enabled, token_sha256")
    .eq("scheduler_key", "mission_runtime_tick")
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_MISSION_WORKER_CONFIG_READ_FAILED", {
      cause: error,
    });
  }

  if (!data) {
    throw new Error("KLYX_MISSION_WORKER_CONFIG_MISSING");
  }

  return data as MissionSchedulerRow;
}

export async function authorizeMissionRuntimeTick(
  bearerToken: string
): Promise<void> {
  const token = bearerToken.trim();

  if (!token || token.length < 32) {
    throw new Error("KLYX_MISSION_WORKER_AUTH_INVALID");
  }

  const config = await schedulerConfig();

  if (!config.enabled) {
    throw new Error("KLYX_MISSION_WORKER_DISABLED");
  }

  const expectedHash = config.token_sha256?.trim().toLowerCase() ?? "";
  if (!safeEqualHex(expectedHash, sha256(token))) {
    throw new Error("KLYX_MISSION_WORKER_AUTH_INVALID");
  }
}

async function loadActionForJob(
  job: ClaimedKlyxDurableJob
): Promise<WorkflowActionRow> {
  const actionId = payloadText(job.payload, "workflowActionId");
  if (!UUID_RE.test(actionId)) {
    throw new Error("KLYX_MISSION_WORKER_PAYLOAD_INVALID");
  }

  const { data: jobRow, error: jobError } = await supabaseAdmin
    .from("ops_durable_jobs")
    .select(
      "id, job_type, account_id, domain_type, domain_resource_type, domain_resource_id, capability"
    )
    .eq("id", job.jobId)
    .maybeSingle();

  if (jobError) {
    throw new Error("KLYX_MISSION_WORKER_JOB_SCOPE_READ_FAILED", {
      cause: jobError,
    });
  }

  const durable = jobRow as DurableJobRow | null;
  if (
    !durable ||
    durable.id !== job.jobId ||
    durable.job_type !== MISSION_CAPABILITY_JOB ||
    !durable.account_id ||
    durable.domain_type !== "mission" ||
    durable.domain_resource_type !== "workflow_action" ||
    durable.domain_resource_id !== actionId
  ) {
    throw new Error("KLYX_MISSION_WORKER_JOB_SCOPE_INVALID");
  }

  const { data, error } = await supabaseAdmin
    .from("klyx_workflow_actions")
    .select(
      "id, workflow_id, account_id, action_type, mutation_class, requires_confirmation, executor, status, input, authorization_context, result"
    )
    .eq("id", actionId)
    .eq("account_id", durable.account_id)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_MISSION_WORKER_ACTION_READ_FAILED", {
      cause: error,
    });
  }

  const action = data as WorkflowActionRow | null;
  const authorization = record(action?.authorization_context);
  const isResearch = action?.action_type === "research.web.search";
  if (
    !action ||
    action.id !== actionId ||
    !UUID_RE.test(action.workflow_id) ||
    action.action_type !== durable.capability ||
    action.mutation_class !== "read" ||
    action.requires_confirmation !== isResearch ||
    action.executor !== "server" ||
    (isResearch && authorization?.confirmationGranted !== true) ||
    (!isResearch && authorization?.confirmationGranted === true)
  ) {
    throw new Error("KLYX_MISSION_WORKER_ACTION_INVALID");
  }

  return action;
}

async function markActionExecuting(
  action: WorkflowActionRow
): Promise<WorkflowActionRow> {
  if (action.status === "executing" || action.status === "executed") {
    return action;
  }

  if (action.status !== "authorized") {
    throw new Error("KLYX_MISSION_WORKER_ACTION_NOT_AUTHORIZED");
  }

  const { data, error } = await supabaseAdmin
    .from("klyx_workflow_actions")
    .update({
      status: "executing",
      updated_at: new Date().toISOString(),
    })
    .eq("id", action.id)
    .eq("account_id", action.account_id)
    .eq("status", "authorized")
    .select(
      "id, workflow_id, account_id, action_type, mutation_class, requires_confirmation, executor, status, input, authorization_context, result"
    )
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_MISSION_WORKER_ACTION_CLAIM_FAILED", {
      cause: error,
    });
  }

  if (data) return data as WorkflowActionRow;

  const { data: current, error: currentError } = await supabaseAdmin
    .from("klyx_workflow_actions")
    .select(
      "id, workflow_id, account_id, action_type, mutation_class, requires_confirmation, executor, status, input, authorization_context, result"
    )
    .eq("id", action.id)
    .eq("account_id", action.account_id)
    .maybeSingle();

  if (currentError) {
    throw new Error("KLYX_MISSION_WORKER_ACTION_RELOAD_FAILED", {
      cause: currentError,
    });
  }

  const reloaded = current as WorkflowActionRow | null;
  if (reloaded?.status === "executing" || reloaded?.status === "executed") {
    return reloaded;
  }

  throw new Error("KLYX_MISSION_WORKER_ACTION_STATE_CONFLICT");
}

async function loadMissionWorkflow(
  action: WorkflowActionRow
): Promise<WorkflowRow> {
  const authorization = record(action.authorization_context);
  const accountId =
    typeof authorization?.accountId === "string"
      ? authorization.accountId
      : "";
  const profileId =
    typeof authorization?.profileId === "string"
      ? authorization.profileId
      : "";
  const workflowVersion = Number(authorization?.workflowVersion);
  const capabilityVersion = Number(authorization?.capabilityVersion);

  if (
    accountId !== action.account_id ||
    !UUID_RE.test(profileId) ||
    !Number.isSafeInteger(workflowVersion) ||
    workflowVersion < 1 ||
    capabilityVersion !== 1 ||
    !expectedDurableWorkerKey(action.action_type) ||
    authorization?.durableWorkerKey !== expectedDurableWorkerKey(action.action_type) ||
    (action.action_type === "research.web.search" && authorization?.confirmationGranted !== true)
  ) {
    throw new Error("KLYX_MISSION_WORKER_AUTHORIZATION_CONTEXT_INVALID");
  }

  const { data, error } = await supabaseAdmin
    .from("klyx_workflows")
    .select(
      "id, account_id, profile_id, conversation_id, mode, current_step, status, version, context"
    )
    .eq("id", action.workflow_id)
    .eq("account_id", accountId)
    .eq("profile_id", profileId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_MISSION_WORKER_WORKFLOW_READ_FAILED", {
      cause: error,
    });
  }

  const workflow = data as WorkflowRow | null;
  if (
    !workflow ||
    workflow.mode !== "personal" ||
    workflow.current_step !== "plan" ||
    workflow.status !== "active" ||
    Number(workflow.version) !== workflowVersion
  ) {
    throw new Error("KLYX_MISSION_WORKER_WORKFLOW_VERSION_CONFLICT");
  }

  return workflow;
}

type VerifiedMissionStepInput =
  | { kind: "workflow_lookup" }
  | { kind: "web_research"; query: string };

async function verifyPersistedPlanStep(
  action: WorkflowActionRow,
  workflow: WorkflowRow
): Promise<VerifiedMissionStepInput> {
  const input = record(action.input);
  const planStepId =
    typeof input?.planStepId === "string" ? input.planStepId : "";
  const planFingerprint =
    typeof input?.planFingerprint === "string"
      ? input.planFingerprint
      : "";
  const stepId = typeof input?.stepId === "string" ? input.stepId : "";

  if (
    input?.schemaVersion !== 1 ||
    !UUID_RE.test(planStepId) ||
    !/^[0-9a-f]{64}$/.test(planFingerprint) ||
    !/^[a-z][a-z0-9_-]{0,63}$/.test(stepId)
  ) {
    throw new Error("KLYX_MISSION_WORKER_ACTION_INPUT_INVALID");
  }

  const { data, error } = await supabaseAdmin
    .from("klyx_workflow_steps")
    .select("id, metadata")
    .eq("id", planStepId)
    .eq("workflow_id", workflow.id)
    .eq("step", "plan")
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_MISSION_WORKER_PLAN_READ_FAILED", {
      cause: error,
    });
  }

  const metadata = record(data?.metadata);
  if (
    !metadata ||
    metadata.source !== "klyx_universal_mission_plan_v1" ||
    metadata.planFingerprint !== planFingerprint ||
    !metadata.missionPlan
  ) {
    throw new Error("KLYX_MISSION_WORKER_PLAN_REFERENCE_INVALID");
  }

  const plan = validateKlyxMissionPlan(metadata.missionPlan);
  const actualFingerprint = sha256(canonicalizeKlyxMissionPlan(plan));
  if (actualFingerprint !== planFingerprint) {
    throw new Error("KLYX_MISSION_WORKER_PLAN_FINGERPRINT_MISMATCH");
  }

  const step = plan.steps.find((candidate) => candidate.id === stepId);
  const definition = step
    ? resolveKlyxCapability(step.capabilityId)
    : null;

  if (
    !step ||
    step.capabilityId !== action.action_type ||
    step.dependsOn.length !== 0 ||
    !definition ||
    definition.availability !== "enabled" ||
    definition.durableWorkerKey !== expectedDurableWorkerKey(action.action_type) ||
    definition.effect !== "read_only" ||
    definition.permissionScopes.some((scope) => scope !== "research:read")
  ) {
    throw new Error("KLYX_MISSION_WORKER_STEP_NOT_EXECUTABLE");
  }

  if (step.capabilityId === "mission.workflow.find_latest_active") {
    if (
      step.inputBindings.length !== 0 ||
      definition.requiresConfirmation
    ) {
      throw new Error("KLYX_MISSION_WORKER_STEP_INPUTS_INVALID");
    }
    return { kind: "workflow_lookup" };
  }

  if (step.capabilityId === "research.web.search") {
    const binding = step.inputBindings[0];
    const objective = workflow.context?.missionObjective;
    if (
      !definition.requiresConfirmation ||
      step.inputBindings.length !== 1 ||
      binding?.inputKey !== "query" ||
      binding.source.kind !== "objective" ||
      typeof objective !== "string" ||
      !objective.trim() ||
      objective.trim() !== plan.objective
    ) {
      throw new Error("KLYX_MISSION_WORKER_RESEARCH_INPUT_INVALID");
    }

    const { data: confirmation, error: confirmationError } = await supabaseAdmin
      .from("klyx_workflow_confirmations")
      .select("workflow_id, account_id, confirmation_type, decision, decided_by_profile_id, decision_context")
      .eq("action_id", action.id)
      .eq("workflow_id", workflow.id)
      .eq("account_id", action.account_id)
      .eq("confirmation_type", "user")
      .maybeSingle();

    if (confirmationError) {
      throw new Error("KLYX_MISSION_WORKER_CONFIRMATION_READ_FAILED", {
        cause: confirmationError,
      });
    }

    const confirmationContext = record(confirmation?.decision_context);
    if (
      !confirmation ||
      confirmation.decision !== "approved" ||
      confirmation.decided_by_profile_id !== workflow.profile_id ||
      confirmationContext?.source !== "klyx_mission_research_confirmation" ||
      confirmationContext?.capabilityId !== "research.web.search" ||
      confirmationContext?.planFingerprint !== planFingerprint ||
      confirmationContext?.stepId !== stepId ||
      confirmationContext?.confirmationVersion !== 1
    ) {
      throw new Error("KLYX_MISSION_WORKER_CONFIRMATION_RECORD_INVALID");
    }

    return { kind: "web_research", query: objective.trim() };
  }

  throw new Error("KLYX_MISSION_WORKER_STEP_NOT_EXECUTABLE");
}

function snapshotFromWorkflow(
  row: WorkflowRow
): WorkflowSnapshot {
  return {
    id: row.id,
    mode: row.mode,
    currentStep: row.current_step,
    status: row.status,
    version: Number(row.version),
    allowedNextSteps: allowedNextWorkflowSteps(
      row.mode,
      row.current_step
    ),
    automaticSensitiveExecutionAllowed: false,
  };
}

async function executeFindLatestActiveWorkflow(
  workflow: WorkflowRow
): Promise<WorkflowSnapshot | null> {
  let query = supabaseAdmin
    .from("klyx_workflows")
    .select(
      "id, account_id, profile_id, conversation_id, mode, current_step, status, version"
    )
    .eq("account_id", workflow.account_id)
    .eq("profile_id", workflow.profile_id)
    .in("status", ["active", "waiting", "blocked"])
    .order("updated_at", { ascending: false })
    .limit(1);

  if (workflow.conversation_id) {
    query = query.eq("conversation_id", workflow.conversation_id);
  }

  const { data, error } = await query.maybeSingle();
  if (error) {
    throw new Error("KLYX_MISSION_WORKER_LOOKUP_FAILED", {
      cause: error,
    });
  }

  return data
    ? snapshotFromWorkflow(data as WorkflowRow)
    : null;
}

function resultReference(
  actionId: string,
  resultFingerprint: string
): string {
  return "mission-capability:" + actionId + ":" + resultFingerprint;
}

async function completeAlreadyExecutedAction(
  job: ClaimedKlyxDurableJob,
  workerId: string,
  action: WorkflowActionRow
): Promise<boolean> {
  if (action.status !== "executed") return false;

  const result = record(action.result);
  const output = record(result?.output);
  const resultRef =
    typeof result?.resultRef === "string" ? result.resultRef : "";
  const resultFingerprint =
    typeof result?.resultFingerprint === "string"
      ? result.resultFingerprint
      : "";
  const computedFingerprint = output
    ? sha256(canonicalJson(output))
    : "";

  if (
    result?.schemaVersion !== 1 ||
    result.capabilityId !== action.action_type ||
    result.verification !== resolveKlyxCapability(action.action_type)?.verification ||
    !/^[0-9a-f]{64}$/.test(resultFingerprint) ||
    computedFingerprint !== resultFingerprint ||
    resultRef !== resultReference(action.id, resultFingerprint)
  ) {
    throw new Error("KLYX_MISSION_WORKER_STORED_RESULT_INVALID");
  }

  if (action.action_type === "research.web.search") {
    const authorization = record(action.authorization_context);
    const profileId =
      typeof authorization?.profileId === "string"
        ? authorization.profileId
        : "";
    const artifactOutput = output;
    const artifactSha256 =
      typeof artifactOutput?.contentSha256 === "string"
        ? artifactOutput.contentSha256
        : "";
    if (
      artifactOutput?.artifactType !== "research.web_report" ||
      !/^[0-9a-f]{64}$/.test(artifactSha256) ||
      artifactOutput.artifactRef !==
        "mission-artifact:" + action.id + ":" + artifactSha256
    ) {
      throw new Error("KLYX_MISSION_WORKER_STORED_RESEARCH_ARTIFACT_INVALID");
    }
    await assertKlyxMissionResearchArtifactForAction({
      accountId: action.account_id,
      profileId,
      workflowId: action.workflow_id,
      actionId: action.id,
      expectedContentSha256: artifactSha256,
    });
  }

  await completeKlyxDurableJob({
    jobId: job.jobId,
    leaseToken: job.leaseToken,
    workerId,
    resultRef,
  });

  return true;
}

async function processMissionCapabilityJob(input: {
  job: ClaimedKlyxDurableJob;
  workerId: string;
}): Promise<"completed" | "failed" | "dead_lettered"> {
  let action: WorkflowActionRow | null = null;

  try {
    action = await loadActionForJob(input.job);

    if (
      await completeAlreadyExecutedAction(
        input.job,
        input.workerId,
        action
      )
    ) {
      return "completed";
    }

    action = await markActionExecuting(action);
    if (action.status === "executed") {
      if (
        await completeAlreadyExecutedAction(
          input.job,
          input.workerId,
          action
        )
      ) {
        return "completed";
      }
    }

    const workflow = await loadMissionWorkflow(action);
    const verifiedInput = await verifyPersistedPlanStep(action, workflow);

    const definition = resolveKlyxCapability(action.action_type);
    if (
      !definition ||
      definition.durableWorkerKey !== expectedDurableWorkerKey(action.action_type)
    ) {
      throw new Error("KLYX_MISSION_WORKER_CAPABILITY_NOT_EXECUTABLE");
    }

    // Fixed switch: no dynamic import, model-supplied handler name or eval.
    let output: Record<string, unknown>;
    switch (definition.durableWorkerKey) {
      case "mission.workflow.find_latest_active.v1":
        if (verifiedInput.kind !== "workflow_lookup") {
          throw new Error("KLYX_MISSION_WORKER_INPUT_KIND_INVALID");
        }
        output = {
          workflowSnapshot: await executeFindLatestActiveWorkflow(workflow),
        };
        break;
      case "research.web.search.v1":
        if (verifiedInput.kind !== "web_research") {
          throw new Error("KLYX_MISSION_WORKER_INPUT_KIND_INVALID");
        }
        output = {
          research: await executeKlyxOpenAiWebSearch({
            query: verifiedInput.query,
          }),
        };
        break;
      default:
        throw new Error("KLYX_MISSION_WORKER_HANDLER_UNSUPPORTED");
    }

    let resultRef: string;

    if (definition.durableWorkerKey === "research.web.search.v1") {
      const researchContent = record(output.research);
      if (!researchContent) {
        throw new Error("KLYX_MISSION_WORKER_RESEARCH_OUTPUT_INVALID");
      }

      const persisted = await persistKlyxMissionResearchArtifact({
        accountId: action.account_id,
        profileId: workflow.profile_id,
        workflowId: workflow.id,
        workflowVersion: Number(workflow.version),
        actionId: action.id,
        researchContent,
      });
      const storedResult = persisted.actionResult;
      resultRef =
        typeof storedResult.resultRef === "string"
          ? storedResult.resultRef
          : "";
      if (!resultRef) {
        throw new Error("KLYX_MISSION_WORKER_RESULT_REFERENCE_INVALID");
      }
    } else {
      const outputFingerprint = sha256(canonicalJson(output));
      resultRef = resultReference(action.id, outputFingerprint);
      const storedResult = {
        schemaVersion: 1,
        capabilityId: action.action_type,
        output,
        verification: definition.verification,
        resultFingerprint: outputFingerprint,
        resultRef,
        verifiedAt: new Date().toISOString(),
      };

      const { data: updated, error: updateError } = await supabaseAdmin
        .from("klyx_workflow_actions")
        .update({
          status: "executed",
          result: storedResult,
          error_code: null,
          executed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", action.id)
        .eq("account_id", action.account_id)
        .eq("status", "executing")
        .select("id")
        .maybeSingle();

      if (updateError || !updated) {
        throw new Error("KLYX_MISSION_WORKER_ACTION_RESULT_PERSIST_FAILED", {
          cause: updateError ?? undefined,
        });
      }
    }

    await completeKlyxDurableJob({
      jobId: input.job.jobId,
      leaseToken: input.job.leaseToken,
      workerId: input.workerId,
      resultRef,
    });

    return "completed";
  } catch (error) {
    const errorCode = durableErrorCode(error);
    const transition = await failKlyxDurableJob({
      jobId: input.job.jobId,
      leaseToken: input.job.leaseToken,
      workerId: input.workerId,
      errorCode,
      retryable: !isPermanentMissionError(errorCode),
    });

    if (transition.status === "dead_lettered" && action) {
      await supabaseAdmin
        .from("klyx_workflow_actions")
        .update({
          status: "blocked",
          error_code: errorCode,
          updated_at: new Date().toISOString(),
        })
        .eq("id", action.id)
        .eq("account_id", action.account_id)
        .neq("status", "executed");
      return "dead_lettered";
    }

    return "failed";
  }
}

export async function runMissionRuntimeTick(): Promise<{
  sourceSha: string;
  claimed: number;
  completed: number;
  failed: number;
  deadLettered: number;
}> {
  const sourceSha = deployedSha();
  const workerId = "mission-worker:" + sourceSha + ":" + randomUUID();
  // This worker may call a billable web-research provider with a bounded
  // 25-second timeout. Claim one mission action per tick so later jobs do not
  // lose lease time while waiting behind a slow provider call.
  const jobs = await claimKlyxDurableJobs({
    workerId,
    jobTypes: [MISSION_CAPABILITY_JOB],
    limit: 1,
    leaseSeconds: 180,
  });

  const counters = {
    claimed: jobs.length,
    completed: 0,
    failed: 0,
    deadLettered: 0,
  };

  for (const job of jobs) {
    const outcome = await processMissionCapabilityJob({
      job,
      workerId,
    });

    if (outcome === "completed") counters.completed += 1;
    else if (outcome === "dead_lettered") counters.deadLettered += 1;
    else counters.failed += 1;
  }

  return {
    sourceSha,
    ...counters,
  };
}
