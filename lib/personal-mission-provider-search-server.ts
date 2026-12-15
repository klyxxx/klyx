import "server-only";

import {
  completePersonalWorkflow,
  findWorkflowById,
  transitionWorkflow,
} from "@/lib/brain/orchestrator/repository";
import type { PersonalMissionVerificationEvidence } from "@/lib/brain/orchestrator/personal-verification";
import {
  parsePersonalProviderSearchCriteria,
  fingerprintPersonalSearchValue,
  type PersonalProviderSearchCriteria,
} from "@/lib/personal-mission-provider-search-contract";
import type { ClaimedKlyxDurableJob } from "@/lib/durable-jobs-server";
import type { ProviderSearchResponse } from "@/lib/provider-search";
import { GET as providerSearchCore } from "@/app/api/search/providers/providers-route-core";
import { supabaseAdmin } from "@/lib/supabase-admin";

const JOB_TYPE = "personal_provider_search";
const ACTION_TYPE = "search_market";
const WORKFLOW_ACTION_TYPE = "personal_provider_search";
const RESULT_SOURCE = "klyx_internal_provider_search";

type DurableJobScopeRow = {
  id: string;
  account_id: string | null;
  domain_type: string | null;
  domain_resource_type: string | null;
  domain_resource_id: string | null;
  capability: string | null;
  job_type: string;
  status: string;
};

type WorkflowRow = {
  id: string;
  account_id: string;
  mode: string;
  current_step: string;
  status: string;
};

type WorkflowStepRow = {
  metadata: Record<string, unknown> | null;
};

type WorkflowActionRow = {
  id: string;
  account_id: string;
  workflow_id: string;
  action_type: string;
  mutation_class: string;
  requires_confirmation: boolean;
  executor: string;
  status: string;
  input: Record<string, unknown> | null;
};

export type PersonalProviderSearchArtifact = {
  jobId: string;
  actionId: string;
  accountId: string;
  workflowId: string;
  resultRef: string;
  criteria: PersonalProviderSearchCriteria;
  criteriaFingerprint: string;
  results: ProviderSearchResponse;
  resultCount: number;
  resultFingerprint: string;
  verifiedAt: string;
};

export type PersonalProviderSearchJobResult = {
  resultRef: string;
  accountId: string;
  workflowId: string;
  actionId: string;
  artifact: PersonalProviderSearchArtifact;
};

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function loadDurableJobScope(jobId: string): Promise<DurableJobScopeRow> {
  const { data, error } = await supabaseAdmin
    .from("ops_durable_jobs")
    .select(
      "id, account_id, domain_type, domain_resource_type, domain_resource_id, capability, job_type, status"
    )
    .eq("id", jobId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_JOB_SCOPE_READ_FAILED", {
      cause: error,
    });
  }
  if (!data) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_JOB_NOT_FOUND");
  }

  return data as DurableJobScopeRow;
}

async function loadWorkflowRow(
  workflowId: string,
  accountId: string
): Promise<WorkflowRow> {
  const { data, error } = await supabaseAdmin
    .from("klyx_workflows")
    .select("id, account_id, mode, current_step, status")
    .eq("id", workflowId)
    .eq("account_id", accountId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_READ_FAILED", {
      cause: error,
    });
  }
  if (!data) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_NOT_FOUND");
  }

  return data as WorkflowRow;
}

async function loadWorkflowAction(
  actionId: string,
  accountId: string,
  workflowId: string
): Promise<WorkflowActionRow> {
  const { data, error } = await supabaseAdmin
    .from("klyx_workflow_actions")
    .select(
      "id, account_id, workflow_id, action_type, mutation_class, requires_confirmation, executor, status, input"
    )
    .eq("id", actionId)
    .eq("account_id", accountId)
    .eq("workflow_id", workflowId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_READ_FAILED", {
      cause: error,
    });
  }
  if (!data) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_NOT_FOUND");
  }

  const action = data as WorkflowActionRow;
  if (
    action.action_type !== ACTION_TYPE ||
    action.mutation_class !== "read" ||
    action.requires_confirmation !== false ||
    action.executor !== "server" ||
    !["executing", "executed"].includes(action.status)
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_NOT_AUTHORIZED");
  }

  return action;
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

  const row = data as WorkflowStepRow | null;
  return row && isRecord(row.metadata) ? row.metadata : null;
}

function criteriaFromAction(action: WorkflowActionRow): {
  criteria: PersonalProviderSearchCriteria;
  fingerprint: string;
} {
  const input = action.input ?? {};
  const criteria = parsePersonalProviderSearchCriteria(input.criteria);
  const fingerprint = text(input.criteriaFingerprint);

  if (
    !/^[0-9a-f]{64}$/.test(fingerprint) ||
    fingerprintPersonalSearchValue(criteria) !== fingerprint
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_FINGERPRINT_INVALID");
  }

  return { criteria, fingerprint };
}

function assertStepIntent(
  metadata: Record<string, unknown> | null,
  actionId: string,
  fingerprint: string
): void {
  if (
    !metadata ||
    metadata.actionType !== WORKFLOW_ACTION_TYPE ||
    metadata.actionId !== actionId ||
    metadata.criteriaFingerprint !== fingerprint
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_INTENT_MISMATCH");
  }
}

async function loadExistingArtifact(
  jobId: string
): Promise<PersonalProviderSearchArtifact | null> {
  const { data, error } = await supabaseAdmin
    .from("klyx_personal_mission_result_artifacts")
    .select(
      "job_id, action_id, account_id, workflow_id, result_ref, criteria, criteria_fingerprint, results, result_count, result_fingerprint, verified_at"
    )
    .eq("job_id", jobId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ARTIFACT_READ_FAILED", {
      cause: error,
    });
  }
  if (!data) return null;

  const row = data as {
    job_id: string;
    action_id: string;
    account_id: string;
    workflow_id: string;
    result_ref: string;
    criteria: Record<string, unknown>;
    criteria_fingerprint: string;
    results: ProviderSearchResponse;
    result_count: number;
    result_fingerprint: string;
    verified_at: string;
  };

  const criteria = parsePersonalProviderSearchCriteria(row.criteria);
  if (
    !Array.isArray(row.results?.providers) ||
    row.results.providers.length !== Number(row.result_count) ||
    row.results.providers.length > 48 ||
    fingerprintPersonalSearchValue(row.results) !== row.result_fingerprint ||
    fingerprintPersonalSearchValue(criteria) !== row.criteria_fingerprint
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ARTIFACT_CORRUPT");
  }

  return {
    jobId: row.job_id,
    actionId: row.action_id,
    accountId: row.account_id,
    workflowId: row.workflow_id,
    resultRef: row.result_ref,
    criteria,
    criteriaFingerprint: row.criteria_fingerprint,
    results: row.results,
    resultCount: Number(row.result_count),
    resultFingerprint: row.result_fingerprint,
    verifiedAt: row.verified_at,
  };
}

function providerSearchUrl(criteria: PersonalProviderSearchCriteria): string {
  const params = new URLSearchParams({
    service: criteria.serviceSlug,
    city: criteria.city,
    country: criteria.countryCode,
    pricing: criteria.pricingType,
    sort: criteria.sort,
    analytics: "0",
  });

  if (criteria.date) params.set("date", criteria.date);
  if (criteria.startTime) params.set("start", criteria.startTime);
  if (criteria.endTime) params.set("end", criteria.endTime);
  if (criteria.budgetMax !== null) {
    params.set("budget", String(criteria.budgetMax));
  }

  return "https://klyx.internal/api/search/providers?" + params.toString();
}

async function runReadOnlyProviderSearch(
  criteria: PersonalProviderSearchCriteria
): Promise<ProviderSearchResponse> {
  const response = await providerSearchCore(
    new Request(providerSearchUrl(criteria), { method: "GET" })
  );

  if (!response.ok) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_PROVIDER_QUERY_FAILED");
  }

  const payload = (await response.json()) as Partial<ProviderSearchResponse>;
  if (
    !Array.isArray(payload.providers) ||
    payload.providers.length > 48 ||
    !Number.isInteger(payload.exactCount) ||
    !Number.isInteger(payload.totalCandidates) ||
    typeof payload.showingAlternatives !== "boolean"
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_PROVIDER_RESULT_INVALID");
  }

  return {
    providers: payload.providers,
    exactCount: payload.exactCount,
    totalCandidates: payload.totalCandidates,
    showingAlternatives: payload.showingAlternatives,
  };
}

async function persistArtifact(input: {
  jobId: string;
  actionId: string;
  accountId: string;
  workflowId: string;
  criteria: PersonalProviderSearchCriteria;
  criteriaFingerprint: string;
  results: ProviderSearchResponse;
}): Promise<PersonalProviderSearchArtifact> {
  const resultRef = "personal-provider-search:" + input.jobId;
  const resultFingerprint = fingerprintPersonalSearchValue(input.results);
  const verifiedAt = new Date().toISOString();
  const resultCount = input.results.providers.length;

  const { data, error } = await supabaseAdmin
    .from("klyx_personal_mission_result_artifacts")
    .insert({
      job_id: input.jobId,
      action_id: input.actionId,
      account_id: input.accountId,
      workflow_id: input.workflowId,
      result_ref: resultRef,
      criteria: input.criteria,
      criteria_fingerprint: input.criteriaFingerprint,
      results: input.results,
      result_count: resultCount,
      result_fingerprint: resultFingerprint,
      verified_at: verifiedAt,
    })
    .select(
      "job_id, action_id, account_id, workflow_id, result_ref, criteria, criteria_fingerprint, results, result_count, result_fingerprint, verified_at"
    )
    .single();

  if (error) {
    if (error.code === "23505") {
      const existing = await loadExistingArtifact(input.jobId);
      if (
        existing &&
        existing.actionId === input.actionId &&
        existing.accountId === input.accountId &&
        existing.workflowId === input.workflowId &&
        existing.criteriaFingerprint === input.criteriaFingerprint
      ) {
        return existing;
      }
    }

    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ARTIFACT_WRITE_FAILED", {
      cause: error,
    });
  }

  return {
    jobId: data.job_id,
    actionId: data.action_id,
    accountId: data.account_id,
    workflowId: data.workflow_id,
    resultRef: data.result_ref,
    criteria: parsePersonalProviderSearchCriteria(data.criteria),
    criteriaFingerprint: data.criteria_fingerprint,
    results: data.results as ProviderSearchResponse,
    resultCount: Number(data.result_count),
    resultFingerprint: data.result_fingerprint,
    verifiedAt: data.verified_at,
  };
}

async function markWorkflowActionExecuted(input: {
  actionId: string;
  accountId: string;
  workflowId: string;
  result: Record<string, unknown>;
}): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("klyx_workflow_actions")
    .update({
      status: "executed",
      executed_at: new Date().toISOString(),
      result: input.result,
      error_code: null,
    })
    .eq("id", input.actionId)
    .eq("account_id", input.accountId)
    .eq("workflow_id", input.workflowId)
    .eq("status", "executing")
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_COMPLETE_FAILED", {
      cause: error,
    });
  }
  if (data) return;

  const existing = await supabaseAdmin
    .from("klyx_workflow_actions")
    .select("status, result")
    .eq("id", input.actionId)
    .eq("account_id", input.accountId)
    .eq("workflow_id", input.workflowId)
    .maybeSingle();

  if (
    existing.error ||
    existing.data?.status !== "executed" ||
    fingerprintPersonalSearchValue(existing.data.result ?? {}) !==
      fingerprintPersonalSearchValue(input.result)
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_COMPLETE_CONFLICT", {
      cause: existing.error,
    });
  }
}

export async function markPersonalProviderSearchActionExecuting(input: {
  actionId: string;
  accountId: string;
  workflowId: string;
}): Promise<void> {
  const { data, error } = await supabaseAdmin
    .from("klyx_workflow_actions")
    .update({ status: "executing" })
    .eq("id", input.actionId)
    .eq("account_id", input.accountId)
    .eq("workflow_id", input.workflowId)
    .eq("status", "proposed")
    .select("id")
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_START_FAILED", {
      cause: error,
    });
  }
  if (data) return;

  const existing = await supabaseAdmin
    .from("klyx_workflow_actions")
    .select("status")
    .eq("id", input.actionId)
    .eq("account_id", input.accountId)
    .eq("workflow_id", input.workflowId)
    .maybeSingle();

  if (
    existing.error ||
    !["executing", "executed"].includes(existing.data?.status ?? "")
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_START_CONFLICT", {
      cause: existing.error,
    });
  }
}

export async function markPersonalProviderSearchActionFailed(input: {
  actionId: string;
  workflowId: string;
  errorCode: string;
}): Promise<void> {
  const { error } = await supabaseAdmin
    .from("klyx_workflow_actions")
    .update({
      status: "failed",
      error_code: input.errorCode.slice(0, 120),
    })
    .eq("id", input.actionId)
    .eq("workflow_id", input.workflowId)
    .eq("action_type", ACTION_TYPE)
    .eq("status", "executing");

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_FAILURE_WRITE_FAILED", {
      cause: error,
    });
  }
}

async function transitionToVerification(
  input: PersonalProviderSearchArtifact
): Promise<void> {
  const workflow = await findWorkflowById({
    accountId: input.accountId,
    workflowId: input.workflowId,
  });

  if (!workflow || workflow.mode !== "personal") {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_NOT_FOUND");
  }

  if (workflow.currentStep === "verification") {
    const metadata = await loadStepMetadata(input.workflowId, "verification");
    assertStepIntent(
      metadata,
      input.actionId,
      input.criteriaFingerprint
    );
    return;
  }

  if (workflow.currentStep !== "execution" || workflow.status !== "active") {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_STEP_INVALID");
  }

  await transitionWorkflow({
    accountId: input.accountId,
    workflow,
    toStep: "verification",
    eventType: "personal_provider_search.verified",
    actorType: "server",
    payload: {
      source: RESULT_SOURCE,
      actionType: WORKFLOW_ACTION_TYPE,
      actionId: input.actionId,
      jobId: input.jobId,
      resultRef: input.resultRef,
      resultCount: input.resultCount,
      resultFingerprint: input.resultFingerprint,
      criteriaFingerprint: input.criteriaFingerprint,
      verifiedAt: input.verifiedAt,
    },
  });
}

export async function processPersonalProviderSearchJob(
  job: ClaimedKlyxDurableJob
): Promise<PersonalProviderSearchJobResult> {
  if (job.jobType !== JOB_TYPE) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_JOB_TYPE_INVALID");
  }

  const workflowId = text(job.payload.workflowId);
  const actionId = text(job.payload.actionId);
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(workflowId) ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(actionId)
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_PAYLOAD_INVALID");
  }

  const scope = await loadDurableJobScope(job.jobId);
  const accountId = scope.account_id ?? "";

  if (
    !accountId ||
    scope.job_type !== JOB_TYPE ||
    scope.status !== "running" ||
    scope.domain_type !== "personal" ||
    scope.domain_resource_type !== "workflow" ||
    scope.domain_resource_id !== workflowId ||
    scope.capability !== "provider_search"
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_JOB_SCOPE_INVALID");
  }

  const action = await loadWorkflowAction(actionId, accountId, workflowId);
  const { criteria, fingerprint } = criteriaFromAction(action);
  const workflow = await loadWorkflowRow(workflowId, accountId);

  if (workflow.mode !== "personal" || workflow.status !== "active") {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_INVALID");
  }

  if (workflow.current_step === "execution") {
    const metadata = await loadStepMetadata(workflowId, "execution");
    assertStepIntent(metadata, actionId, fingerprint);
  } else if (workflow.current_step === "verification") {
    const metadata = await loadStepMetadata(workflowId, "verification");
    assertStepIntent(metadata, actionId, fingerprint);
  } else {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_WORKFLOW_STEP_INVALID");
  }

  let artifact = await loadExistingArtifact(job.jobId);
  if (artifact) {
    if (
      artifact.actionId !== actionId ||
      artifact.accountId !== accountId ||
      artifact.workflowId !== workflowId ||
      artifact.criteriaFingerprint !== fingerprint
    ) {
      throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ARTIFACT_SCOPE_INVALID");
    }
  } else {
    if (workflow.current_step !== "execution") {
      throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_VERIFICATION_ARTIFACT_MISSING");
    }

    const results = await runReadOnlyProviderSearch(criteria);
    artifact = await persistArtifact({
      jobId: job.jobId,
      actionId,
      accountId,
      workflowId,
      criteria,
      criteriaFingerprint: fingerprint,
      results,
    });
  }

  await transitionToVerification(artifact);

  return {
    resultRef: artifact.resultRef,
    accountId,
    workflowId,
    actionId,
    artifact,
  };
}

export async function markPersonalProviderSearchActionExecuted(input: {
  actionId: string;
  accountId: string;
  workflowId: string;
  jobId: string;
  artifact: PersonalProviderSearchArtifact;
}): Promise<void> {
  if (
    input.artifact.actionId !== input.actionId ||
    input.artifact.accountId !== input.accountId ||
    input.artifact.workflowId !== input.workflowId ||
    input.artifact.jobId !== input.jobId
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_ACTION_RESULT_SCOPE_INVALID");
  }

  await markWorkflowActionExecuted({
    actionId: input.actionId,
    accountId: input.accountId,
    workflowId: input.workflowId,
    result: {
      jobId: input.jobId,
      resultRef: input.artifact.resultRef,
      resultCount: input.artifact.resultCount,
      resultFingerprint: input.artifact.resultFingerprint,
      criteriaFingerprint: input.artifact.criteriaFingerprint,
    },
  });
}

export async function closeVerifiedPersonalMission(input: {
  accountId: string;
  workflowId: string;
  jobId: string;
}): Promise<boolean> {
  const workflow = await findWorkflowById({
    accountId: input.accountId,
    workflowId: input.workflowId,
  });

  if (
    !workflow ||
    workflow.mode !== "personal" ||
    workflow.currentStep !== "verification" ||
    workflow.status !== "active"
  ) {
    return false;
  }

  const artifact = await loadExistingArtifact(input.jobId);
  if (
    !artifact ||
    artifact.accountId !== input.accountId ||
    artifact.workflowId !== input.workflowId ||
    artifact.resultCount < 1
  ) {
    return false;
  }

  const { data: job, error } = await supabaseAdmin
    .from("ops_durable_jobs")
    .select("status, result_ref, completed_at")
    .eq("id", input.jobId)
    .eq("account_id", input.accountId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_COMPLETION_JOB_READ_FAILED", {
      cause: error,
    });
  }

  if (
    !job ||
    job.status !== "succeeded" ||
    job.result_ref !== artifact.resultRef ||
    !job.completed_at
  ) {
    return false;
  }

  const evidence: PersonalMissionVerificationEvidence = {
    schemaVersion: 1,
    outcome: "verified",
    jobId: input.jobId,
    resultRef: artifact.resultRef,
    evidenceType: "klyx_provider_search_result",
    source: "klyx_internal_provider_search",
    verifiedAt: artifact.verifiedAt,
    verifier: "klyx_server",
    resultCount: artifact.resultCount,
    resultFingerprint: artifact.resultFingerprint,
  };

  await completePersonalWorkflow({
    accountId: input.accountId,
    workflow,
    evidence,
  });

  return true;
}

export async function completePendingPersonalMissionClosures(): Promise<number> {
  const { data, error } = await supabaseAdmin
    .from("ops_personal_mission_pending_closures")
    .select("workflow_id, account_id, job_id, action_id")
    .order("workflow_id", { ascending: true })
    .limit(50);

  if (error) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_PENDING_READ_FAILED", {
      cause: error,
    });
  }

  let completed = 0;
  for (const row of data ?? []) {
    const artifact = await loadExistingArtifact(row.job_id);
    if (!artifact) continue;

    await markPersonalProviderSearchActionExecuted({
      actionId: row.action_id,
      accountId: row.account_id,
      workflowId: row.workflow_id,
      jobId: row.job_id,
      artifact,
    });

    const closed = await closeVerifiedPersonalMission({
      accountId: row.account_id,
      workflowId: row.workflow_id,
      jobId: row.job_id,
    });
    if (closed) completed += 1;
  }

  return completed;
}
