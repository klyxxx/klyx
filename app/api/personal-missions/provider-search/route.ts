import { NextResponse } from "next/server";

import {
  apiErrorStatus,
  getAuthenticatedProfile,
  requireAccountType,
} from "@/lib/api-auth";
import { secureApiErrorResponse } from "@/lib/api-error";
import {
  API_RATE_LIMIT_POLICIES,
  apiRateLimitExceededResponse,
  consumeApiRateLimit,
  rateLimitResponseHeaders,
} from "@/lib/api-rate-limit";
import {
  findWorkflowById,
  proposeWorkflowAction,
  transitionWorkflow,
} from "@/lib/brain/orchestrator/repository";
import {
  fingerprintPersonalSearchValue,
  parsePersonalProviderSearchCriteria,
} from "@/lib/personal-mission-provider-search-contract";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { enqueueKlyxDurableJob } from "@/lib/durable-jobs-server";
import {
  markPersonalProviderSearchActionExecuting,
} from "@/lib/personal-mission-provider-search-server";

export const dynamic = "force-dynamic";
export const maxDuration = 15;

const JOB_TYPE = "personal_provider_search";
const WORKFLOW_ACTION_TYPE = "personal_provider_search";
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type WorkflowRow = {
  id: string;
  account_id: string;
  profile_id: string;
  mode: string;
  current_step: string;
  status: string;
  version: number;
};

type WorkflowActionRow = {
  id: string;
  account_id: string;
  workflow_id: string;
  action_type: string;
  status: string;
  input: Record<string, unknown> | null;
  idempotency_key: string;
};

type DurableJobRow = {
  id: string;
  status: string;
  result_ref: string | null;
  last_error_code: string | null;
  created_at: string;
  payload: Record<string, unknown> | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeCode(error: unknown): string {
  const message =
    error instanceof Error ? error.message : "KLYX_PERSONAL_PROVIDER_SEARCH_FAILED";
  const firstLine = message.split("\n", 1)[0].trim();
  return /^[A-Z0-9_:-]{4,120}$/.test(firstLine)
    ? firstLine
    : "KLYX_PERSONAL_PROVIDER_SEARCH_FAILED";
}

function clientStatus(code: string): number {
  if (
    code.includes("INVALID") ||
    code.includes("UNKNOWN_FIELD") ||
    code.includes("REQUIRED")
  ) return 400;
  if (code.includes("FORBIDDEN") || code.includes("NOT_AUTHORIZED")) return 403;
  if (code.includes("NOT_FOUND")) return 404;
  if (
    code.includes("CONFLICT") ||
    code.includes("STEP_INVALID") ||
    code.includes("NOT_ACTIVE") ||
    code.includes("TERMINAL") ||
    code.includes("ALREADY")
  ) return 409;
  return 500;
}

function requestError(code: string, status = clientStatus(code)) {
  return NextResponse.json(
    { error: code },
    { status, headers: { "Cache-Control": "no-store" } }
  );
}

function idempotencyKey(workflowId: string, requestId: string): string {
  return `personal-provider-search:${workflowId}:${requestId}`;
}

async function loadWorkflowForAccount(input: {
  workflowId: string;
  accountId: string;
  profileIds: string[];
}): Promise<WorkflowRow | null> {
  const { data, error } = await supabaseAdmin
    .from("klyx_workflows")
    .select("id, account_id, profile_id, mode, current_step, status, version")
    .eq("id", input.workflowId)
    .eq("account_id", input.accountId)
    .in("profile_id", input.profileIds)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_READ_FAILED", {
      cause: error,
    });
  }

  return (data as WorkflowRow | null) ?? null;
}

async function loadStepMetadata(
  workflowId: string,
  step: "execution" | "verification"
): Promise<Record<string, unknown> | null> {
  const { data, error } = await supabaseAdmin
    .from("klyx_workflow_steps")
    .select("metadata")
    .eq("workflow_id", workflowId)
    .eq("step", step)
    .order("ordinal", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_STEP_READ_FAILED", {
      cause: error,
    });
  }

  return isRecord(data?.metadata) ? data.metadata : null;
}

async function loadActionByIdempotencyKey(
  workflowId: string,
  accountId: string,
  key: string
): Promise<WorkflowActionRow | null> {
  const { data, error } = await supabaseAdmin
    .from("klyx_workflow_actions")
    .select("id, account_id, workflow_id, action_type, status, input, idempotency_key")
    .eq("workflow_id", workflowId)
    .eq("account_id", accountId)
    .eq("idempotency_key", key)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_READ_FAILED", {
      cause: error,
    });
  }

  return (data as WorkflowActionRow | null) ?? null;
}

async function loadActionById(
  actionId: string,
  workflowId: string,
  accountId: string
): Promise<WorkflowActionRow | null> {
  const { data, error } = await supabaseAdmin
    .from("klyx_workflow_actions")
    .select("id, account_id, workflow_id, action_type, status, input, idempotency_key")
    .eq("id", actionId)
    .eq("workflow_id", workflowId)
    .eq("account_id", accountId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_READ_FAILED", {
      cause: error,
    });
  }

  return (data as WorkflowActionRow | null) ?? null;
}

async function loadJobByIdempotencyKey(
  accountId: string,
  workflowId: string,
  key: string
): Promise<DurableJobRow | null> {
  const { data, error } = await supabaseAdmin
    .from("ops_durable_jobs")
    .select("id, status, result_ref, last_error_code, created_at, payload")
    .eq("account_id", accountId)
    .eq("job_type", JOB_TYPE)
    .eq("idempotency_key", key)
    .eq("domain_type", "personal")
    .eq("domain_resource_type", "workflow")
    .eq("domain_resource_id", workflowId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_JOB_READ_FAILED", {
      cause: error,
    });
  }

  return (data as DurableJobRow | null) ?? null;
}

async function loadLatestJob(
  accountId: string,
  workflowId: string
): Promise<DurableJobRow | null> {
  const { data, error } = await supabaseAdmin
    .from("ops_durable_jobs")
    .select("id, status, result_ref, last_error_code, created_at, payload")
    .eq("account_id", accountId)
    .eq("job_type", JOB_TYPE)
    .eq("domain_type", "personal")
    .eq("domain_resource_type", "workflow")
    .eq("domain_resource_id", workflowId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_JOB_READ_FAILED", {
      cause: error,
    });
  }

  return (data as DurableJobRow | null) ?? null;
}

async function responseForJob(input: {
  workflowId: string;
  accountId: string;
  workflow: Awaited<ReturnType<typeof findWorkflowById>>;
  job: DurableJobRow | null;
}) {
  if (!input.job) {
    return {
      workflow: input.workflow,
      job: null,
      actionStatus: null,
      artifact: null,
      automaticSensitiveExecutionAllowed: false,
      bookingCreated: false,
      paymentStarted: false,
    };
  }

  const actionId = isRecord(input.job.payload)
    ? String(input.job.payload.actionId ?? "")
    : "";
  let actionStatus: string | null = null;

  if (!UUID_PATTERN.test(actionId)) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_JOB_ACTION_REFERENCE_INVALID");
  }

  const action = await loadActionById(
    actionId,
    input.workflowId,
    input.accountId
  );
  actionStatus = action?.status ?? null;

  const { data, error } = await supabaseAdmin
    .from("klyx_personal_mission_result_artifacts")
    .select(
      "result_ref, results, result_count, result_fingerprint, verified_at, criteria"
    )
    .eq("job_id", input.job.id)
    .eq("action_id", actionId)
    .eq("account_id", input.accountId)
    .eq("workflow_id", input.workflowId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ARTIFACT_READ_FAILED", {
      cause: error,
    });
  }

  return {
    workflow: input.workflow,
    job: {
      id: input.job.id,
      status: input.job.status,
      resultRef: input.job.result_ref,
      lastErrorCode: input.job.last_error_code,
      createdAt: input.job.created_at,
    },
    actionStatus,
    artifact: data
      ? {
          resultRef: data.result_ref,
          results: data.results,
          resultCount: Number(data.result_count),
          resultFingerprint: data.result_fingerprint,
          verifiedAt: data.verified_at,
          criteria: data.criteria,
        }
      : null,
    automaticSensitiveExecutionAllowed: false,
    bookingCreated: false,
    paymentStarted: false,
  };
}

async function authenticate(
  request: Request,
  policy:
    | typeof API_RATE_LIMIT_POLICIES.personalMissionSearch
    | typeof API_RATE_LIMIT_POLICIES.personalMissionStatus
) {
  const auth = await getAuthenticatedProfile(request);
  requireAccountType(auth.canonicalProfile, "client");

  const limit = await consumeApiRateLimit(auth.account.id, policy);

  if (!limit.allowed) {
    return {
      response: apiRateLimitExceededResponse(policy, limit),
    } as const;
  }

  return {
    auth,
    headers: rateLimitResponseHeaders(policy, limit),
  } as const;
}

export async function GET(request: Request) {
  const startedAt = Date.now();

  try {
    const authenticated = await authenticate(
      request,
      API_RATE_LIMIT_POLICIES.personalMissionStatus
    );
    if ("response" in authenticated) return authenticated.response;

    const url = new URL(request.url);
    const workflowId = url.searchParams.get("workflowId")?.trim() ?? "";
    if (!UUID_PATTERN.test(workflowId)) {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_ID_INVALID");
    }

    const profileIds = authenticated.auth.profiles.map((profile) => profile.id);
    const row = await loadWorkflowForAccount({
      workflowId,
      accountId: authenticated.auth.account.id,
      profileIds,
    });

    if (!row || row.mode !== "personal") {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_NOT_FOUND", 404);
    }

    const workflow = await findWorkflowById({
      accountId: authenticated.auth.account.id,
      workflowId,
    });
    const job = await loadLatestJob(
      authenticated.auth.account.id,
      workflowId
    );

    const response = await responseForJob({
      workflowId,
      accountId: authenticated.auth.account.id,
      workflow,
      job,
    });

    return NextResponse.json(response, {
      status: 200,
      headers: {
        ...authenticated.headers,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const code = safeCode(error);
    const message = error instanceof Error ? error.message : code;
    const authStatus = apiErrorStatus(message);
    const status = authStatus !== 500 ? authStatus : clientStatus(code);
    if (status < 500) return requestError(code, status);

    return secureApiErrorResponse({
      error,
      event: "personal_provider_search_status_failed",
      route: "/api/personal-missions/provider-search",
      method: "GET",
      code: "KLYX_PERSONAL_PROVIDER_SEARCH_STATUS_FAILED",
      status,
      startedAt,
    });
  }
}

export async function POST(request: Request) {
  const startedAt = Date.now();

  try {
    const authenticated = await authenticate(
      request,
      API_RATE_LIMIT_POLICIES.personalMissionSearch
    );
    if ("response" in authenticated) return authenticated.response;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_BODY_INVALID");
    }

    if (
      !isRecord(body) ||
      Object.keys(body).some(
        (key) => !["workflowId", "requestId", "criteria"].includes(key)
      )
    ) {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_BODY_INVALID");
    }

    const workflowId = textValue(body.workflowId);
    const requestId = textValue(body.requestId);
    if (!UUID_PATTERN.test(workflowId)) {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_ID_INVALID");
    }
    if (!UUID_PATTERN.test(requestId)) {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_REQUEST_ID_INVALID");
    }

    const criteria = parsePersonalProviderSearchCriteria(body.criteria);
    const criteriaFingerprint = fingerprintPersonalSearchValue(criteria);
    const accountId = authenticated.auth.account.id;
    const profileIds = authenticated.auth.profiles.map((profile) => profile.id);
    const workflowRow = await loadWorkflowForAccount({
      workflowId,
      accountId,
      profileIds,
    });

    if (!workflowRow || workflowRow.mode !== "personal") {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_NOT_FOUND", 404);
    }
    if (workflowRow.status !== "active") {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_NOT_ACTIVE", 409);
    }

    const service = await supabaseAdmin
      .from("services")
      .select("slug")
      .eq("slug", criteria.serviceSlug)
      .maybeSingle();

    if (service.error) {
      throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_SERVICE_READ_FAILED", {
        cause: service.error,
      });
    }
    if (!service.data) {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_SERVICE_NOT_FOUND", 404);
    }

    const key = idempotencyKey(workflowId, requestId);
    let workflow = await findWorkflowById({
      accountId,
      workflowId,
    });
    if (!workflow) {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_NOT_FOUND", 404);
    }

    let existingAction = await loadActionByIdempotencyKey(
      workflowId,
      accountId,
      key
    );

    if (existingAction) {
      const existingInput = existingAction.input ?? {};
      if (
        existingAction.action_type !== "search_market" ||
        existingInput.criteriaFingerprint !== criteriaFingerprint ||
        fingerprintPersonalSearchValue(existingInput.criteria) !== criteriaFingerprint
      ) {
        return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_IDEMPOTENCY_CONFLICT", 409);
      }
      if (existingAction.status === "failed" || existingAction.status === "cancelled") {
        return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_TERMINAL", 409);
      }
    }

    if (workflow.currentStep === "verification" && existingAction) {
      const verificationMetadata = await loadStepMetadata(
        workflowId,
        "verification"
      );
      if (verificationMetadata?.actionId === existingAction.id) {
        const existingJob = await loadJobByIdempotencyKey(
          accountId,
          workflowId,
          key
        );
        if (existingJob) {
          const payload = await responseForJob({
            workflowId,
            accountId,
            workflow,
            job: existingJob,
          });
          return NextResponse.json(payload, {
            status: existingJob.status === "succeeded" ? 200 : 202,
            headers: { ...authenticated.headers, "Cache-Control": "no-store" },
          });
        }
      }
    }

    if (workflow.currentStep === "execution") {
      const metadata = await loadStepMetadata(workflowId, "execution");
      const activeActionId = textValue(metadata?.actionId);
      const activeAction = UUID_PATTERN.test(activeActionId)
        ? await loadActionById(activeActionId, workflowId, accountId)
        : null;

      if (
        !activeAction ||
        activeAction.status === "failed" ||
        activeAction.status === "cancelled"
      ) {
        if (activeAction && activeAction.status === "failed") {
          workflow = await transitionWorkflow({
            accountId,
            workflow,
            toStep: "plan",
            eventType: "personal_provider_search.retry_prepared",
            actorType: "user",
            payload: { previousActionId: activeAction.id },
          });
        } else {
          return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_ALREADY_EXECUTING", 409);
        }
      } else if (
        !existingAction ||
        existingAction.id !== activeAction.id
      ) {
        return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_ALREADY_EXECUTING", 409);
      } else {
        const existingJob = await loadJobByIdempotencyKey(
          accountId,
          workflowId,
          key
        );

        if (
          existingJob &&
          ["queued", "running", "retry_wait", "succeeded"].includes(existingJob.status)
        ) {
          const payload = await responseForJob({
            workflowId,
            accountId,
            workflow,
            job: existingJob,
          });
          return NextResponse.json(payload, {
            status: existingJob.status === "succeeded" ? 200 : 202,
            headers: { ...authenticated.headers, "Cache-Control": "no-store" },
          });
        }

        if (existingJob?.status === "dead_lettered") {
          return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_JOB_TERMINAL", 409);
        }
      }
    }

    if (workflow.currentStep === "intention") {
      workflow = await transitionWorkflow({
        accountId,
        workflow,
        toStep: "comprehension",
        eventType: "personal_mission.comprehension_started",
        actorType: "user",
        payload: { source: "personal_provider_search" },
      });
    }

    if (workflow.currentStep === "comprehension") {
      workflow = await transitionWorkflow({
        accountId,
        workflow,
        toStep: "plan",
        eventType: "personal_mission.provider_search_planned",
        actorType: "user",
        payload: {
          source: "personal_provider_search",
          serviceSlug: criteria.serviceSlug,
          city: criteria.city,
          countryCode: criteria.countryCode,
        },
      });
    }

    if (!existingAction) {
      const proposed = await proposeWorkflowAction({
        accountId,
        workflow,
        actionType: "search_market",
        idempotencyKey: key,
        proposedBy: "user",
        input: {
          actionType: WORKFLOW_ACTION_TYPE,
          requestId,
          criteria,
          criteriaFingerprint,
        },
      });
      existingAction = await loadActionById(
        proposed.id,
        workflowId,
        accountId
      );
    }

    if (!existingAction) {
      throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_NOT_FOUND");
    }

    if (workflow.currentStep === "plan" || workflow.currentStep === "verification") {
      workflow = await transitionWorkflow({
        accountId,
        workflow,
        toStep: "execution",
        eventType: "personal_provider_search.requested",
        actorType: "user",
        payload: {
          actionType: WORKFLOW_ACTION_TYPE,
          actionId: existingAction.id,
          requestId,
          criteriaFingerprint,
        },
      });
    } else if (workflow.currentStep === "execution") {
      const metadata = await loadStepMetadata(workflowId, "execution");
      if (
        metadata?.actionId !== existingAction.id ||
        metadata?.criteriaFingerprint !== criteriaFingerprint
      ) {
        return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_INTENT_CONFLICT", 409);
      }
    } else {
      return requestError("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_STEP_INVALID", 409);
    }

    await markPersonalProviderSearchActionExecuting({
      actionId: existingAction.id,
      accountId,
      workflowId,
    });

    const job = await enqueueKlyxDurableJob({
      jobType: JOB_TYPE,
      idempotencyKey: key,
      payload: {
        workflowId,
        actionId: existingAction.id,
      },
      accountId,
      domainType: "personal",
      domainResourceType: "workflow",
      domainResourceId: workflowId,
      failureDomainType: "workflow",
      failureDomainKey: workflowId,
      countryCode: criteria.countryCode,
      capability: "provider_search",
      priority: 30,
      maxAttempts: 5,
      backoffBaseSeconds: 30,
      backoffMaxSeconds: 900,
    });

    const queuedJob = await loadJobByIdempotencyKey(
      accountId,
      workflowId,
      key
    );

    const payload = await responseForJob({
      workflowId,
      accountId,
      workflow,
      job: queuedJob,
    });

    return NextResponse.json(
      {
        ...payload,
        job: payload.job ?? {
          id: job.jobId,
          status: job.status,
          resultRef: null,
          lastErrorCode: null,
          createdAt: new Date().toISOString(),
        },
        queued: true,
        idempotentReplay: !job.created,
      },
      {
        status: queuedJob?.status === "succeeded" ? 200 : 202,
        headers: {
          ...authenticated.headers,
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const code = safeCode(error);
    const status = clientStatus(code);
    if (status < 500) return requestError(code, status);

    return secureApiErrorResponse({
      error,
      event: "personal_provider_search_enqueue_failed",
      route: "/api/personal-missions/provider-search",
      method: "POST",
      code: "KLYX_PERSONAL_PROVIDER_SEARCH_ENQUEUE_FAILED",
      status,
      startedAt,
    });
  }
}

function textValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
