import "server-only";

import { createHash } from "node:crypto";

import {
  bindKlyxCapabilityExecutionContext,
  resolveKlyxCapability,
} from "@/lib/brain/capabilities/registry";
import {
  allowedNextWorkflowSteps,
} from "@/lib/brain/orchestrator/state-machine";
import type { WorkflowSnapshot } from "@/lib/brain/orchestrator/repository";
import {
  canonicalizeKlyxMissionPlan,
  validateKlyxMissionPlan,
  type KlyxMissionPlan,
} from "@/lib/brain/orchestrator/mission-plan";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { assertKlyxOpenAiWebResearchConfigured } from "@/lib/brain/research/openai-web-search";

const PLAN_SOURCE = "klyx_universal_mission_plan_v1";

type RpcPlanRow = {
  workflow_id: string;
  mode: "personal";
  current_step: "plan";
  status: "active";
  version: number | string;
  plan_step_id: string;
};

type RpcEnqueueRow = {
  workflow_action_id: string;
  job_id: string;
  job_status: string;
  action_status: string;
  created: boolean;
};

function firstRow<T>(value: unknown, errorCode: string): T {
  const rows = Array.isArray(value) ? value : [];
  const row = rows.length === 1 ? rows[0] : null;

  if (!row || typeof row !== "object") {
    throw new Error(errorCode);
  }

  return row as T;
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function snapshotFromPlanRow(row: RpcPlanRow): WorkflowSnapshot {
  if (
    !row.workflow_id ||
    !row.plan_step_id ||
    row.mode !== "personal" ||
    row.current_step !== "plan" ||
    row.status !== "active"
  ) {
    throw new Error("KLYX_MISSION_PLAN_PERSIST_INVALID_RESULT");
  }

  return {
    id: row.workflow_id,
    mode: row.mode,
    currentStep: row.current_step,
    status: row.status,
    version: Number(row.version),
    allowedNextSteps: allowedNextWorkflowSteps(row.mode, row.current_step),
    automaticSensitiveExecutionAllowed: false,
  };
}

export type PersistedKlyxMissionPlan = {
  workflow: WorkflowSnapshot;
  plan: KlyxMissionPlan;
  planFingerprint: string;
  planStepId: string;
};

/**
 * Atomically advances the personal workflow into its plan step and stores the
 * normalized versioned plan in the existing klyx_workflow_steps authority.
 * The event stream records the fingerprint, not a second copy of user content.
 */
export async function persistKlyxMissionPlan(input: {
  accountId: string;
  profileId: string;
  workflow: WorkflowSnapshot;
  plan: unknown;
}): Promise<PersistedKlyxMissionPlan> {
  if (
    input.workflow.mode !== "personal" ||
    !["comprehension", "plan"].includes(input.workflow.currentStep) ||
    input.workflow.status !== "active"
  ) {
    throw new Error("KLYX_MISSION_PLAN_WORKFLOW_STATE_INVALID");
  }

  const accountId = input.accountId.trim();
  const profileId = input.profileId.trim();

  if (!accountId || !profileId) {
    throw new Error("KLYX_MISSION_PLAN_IDENTITY_REQUIRED");
  }

  const plan = validateKlyxMissionPlan(input.plan);
  const planFingerprint = sha256(canonicalizeKlyxMissionPlan(plan));

  const { data, error } = await supabaseAdmin.rpc(
    "klyx_persist_universal_mission_plan",
    {
      p_workflow_id: input.workflow.id,
      p_account_id: accountId,
      p_profile_id: profileId,
      p_expected_version: input.workflow.version,
      p_plan_fingerprint: planFingerprint,
      p_plan: plan,
    }
  );

  if (error) {
    throw new Error("KLYX_MISSION_PLAN_PERSIST_FAILED", { cause: error });
  }

  const row = firstRow<RpcPlanRow>(
    data,
    "KLYX_MISSION_PLAN_PERSIST_INVALID_RESULT"
  );

  return {
    workflow: snapshotFromPlanRow(row),
    plan,
    planFingerprint,
    planStepId: row.plan_step_id,
  };
}

export type EnqueuedKlyxMissionCapabilityStep = {
  workflowActionId: string;
  jobId: string;
  jobStatus: string;
  actionStatus: string;
  created: boolean;
  idempotencyKey: string;
};

/**
 * Enqueues only a capability with a registered durable worker. The first
 * worker deliberately supports one read-only workflow lookup; every other
 * capability remains non-dispatchable until its own worker is implemented.
 */
export async function enqueueKlyxMissionCapabilityStep(input: {
  accountId: string;
  profileId: string;
  workflow: WorkflowSnapshot;
  planStepId: string;
  planFingerprint: string;
  stepId: string;
  confirmationGranted?: boolean;
}): Promise<EnqueuedKlyxMissionCapabilityStep> {
  if (
    input.workflow.mode !== "personal" ||
    input.workflow.currentStep !== "plan" ||
    input.workflow.status !== "active"
  ) {
    throw new Error("KLYX_MISSION_DISPATCH_WORKFLOW_STATE_INVALID");
  }

  const accountId = input.accountId.trim();
  const profileId = input.profileId.trim();

  if (!accountId || !profileId) {
    throw new Error("KLYX_MISSION_DISPATCH_IDENTITY_REQUIRED");
  }

  const { data: planStepRow, error: planStepError } = await supabaseAdmin
    .from("klyx_workflow_steps")
    .select("id, metadata")
    .eq("id", input.planStepId)
    .eq("workflow_id", input.workflow.id)
    .eq("step", "plan")
    .maybeSingle();

  if (planStepError) {
    throw new Error("KLYX_MISSION_DISPATCH_PLAN_READ_FAILED", {
      cause: planStepError,
    });
  }

  const metadata = planStepRow?.metadata as Record<string, unknown> | null;
  if (
    !metadata ||
    metadata.source !== PLAN_SOURCE ||
    metadata.planFingerprint !== input.planFingerprint ||
    !metadata.missionPlan
  ) {
    throw new Error("KLYX_MISSION_DISPATCH_PLAN_REFERENCE_INVALID");
  }

  const plan = validateKlyxMissionPlan(metadata.missionPlan);
  const actualFingerprint = sha256(canonicalizeKlyxMissionPlan(plan));

  if (actualFingerprint !== input.planFingerprint) {
    throw new Error("KLYX_MISSION_DISPATCH_PLAN_FINGERPRINT_MISMATCH");
  }

  const step = plan.steps.find((candidate) => candidate.id === input.stepId);
  if (!step) {
    throw new Error("KLYX_MISSION_DISPATCH_STEP_NOT_FOUND");
  }

  const definition = resolveKlyxCapability(step.capabilityId);
  if (
    !definition ||
    definition.availability !== "enabled" ||
    !definition.handlerKey ||
    !definition.durableWorkerKey ||
    definition.effect !== "read_only"
  ) {
    throw new Error("KLYX_MISSION_DISPATCH_CAPABILITY_NOT_EXECUTABLE");
  }

  if (step.dependsOn.length !== 0) {
    throw new Error("KLYX_MISSION_DISPATCH_STEP_INPUTS_UNSUPPORTED");
  }

  const researchStep = step.capabilityId === "research.web.search";
  if (researchStep) {
    const binding = step.inputBindings[0];
    if (
      step.inputBindings.length !== 1 ||
      binding?.inputKey !== "query" ||
      binding.source.kind !== "objective"
    ) {
      throw new Error("KLYX_MISSION_DISPATCH_STEP_INPUTS_UNSUPPORTED");
    }
    if (input.confirmationGranted !== true) {
      throw new Error("KLYX_MISSION_DISPATCH_CONFIRMATION_REQUIRED");
    }
    // Fail before creating any durable action/job if the external provider
    // is not explicitly enabled under KLYX's existing guarded-cost policy.
    assertKlyxOpenAiWebResearchConfigured();
  } else if (step.capabilityId === "mission.workflow.find_latest_active") {
    if (
      step.inputBindings.length !== 0 ||
      definition.requiresConfirmation ||
      definition.permissionScopes.length !== 0
    ) {
      throw new Error("KLYX_MISSION_DISPATCH_STEP_INPUTS_UNSUPPORTED");
    }
  } else {
    throw new Error("KLYX_MISSION_DISPATCH_CAPABILITY_NOT_EXECUTABLE");
  }

  const execution = bindKlyxCapabilityExecutionContext({
    capabilityId: step.capabilityId,
    context: {
      accountId,
      profileId,
      grantedScopes: researchStep ? ["research:read"] : [],
      confirmationGranted: input.confirmationGranted === true,
    },
  });

  const idempotencyKey =
    "mission-capability:" +
    sha256(
      [
        accountId,
        profileId,
        input.workflow.id,
        String(input.workflow.version),
        input.planFingerprint,
        step.id,
        execution.version,
      ].join("|")
    );

  const { data, error } = await supabaseAdmin.rpc(
    "klyx_enqueue_mission_capability_job",
    {
      p_workflow_id: input.workflow.id,
      p_account_id: execution.accountId,
      p_profile_id: execution.profileId,
      p_expected_workflow_version: input.workflow.version,
      p_plan_step_id: input.planStepId,
      p_plan_fingerprint: input.planFingerprint,
      p_step_id: step.id,
      p_capability_id: execution.capabilityId,
      p_capability_version: execution.version,
      p_confirmation_granted: input.confirmationGranted === true,
      p_idempotency_key: idempotencyKey,
    }
  );

  if (error) {
    throw new Error("KLYX_MISSION_CAPABILITY_ENQUEUE_FAILED", {
      cause: error,
    });
  }

  const row = firstRow<RpcEnqueueRow>(
    data,
    "KLYX_MISSION_CAPABILITY_ENQUEUE_INVALID_RESULT"
  );

  if (!row.workflow_action_id || !row.job_id || !row.job_status) {
    throw new Error("KLYX_MISSION_CAPABILITY_ENQUEUE_INVALID_RESULT");
  }

  return {
    workflowActionId: row.workflow_action_id,
    jobId: row.job_id,
    jobStatus: row.job_status,
    actionStatus: row.action_status,
    created: row.created,
    idempotencyKey,
  };
}


/**
 * Loads the latest plan only from the authenticated workflow's plan step.
 * This is used to re-render a saved plan on later conversation turns.
 */
export async function loadLatestKlyxMissionPlan(input: {
  accountId: string;
  profileId: string;
  workflow: WorkflowSnapshot;
}): Promise<PersistedKlyxMissionPlan | null> {
  const accountId = input.accountId.trim();
  const profileId = input.profileId.trim();

  if (
    !accountId ||
    !profileId ||
    input.workflow.mode !== "personal" ||
    input.workflow.currentStep !== "plan" ||
    input.workflow.status !== "active"
  ) {
    return null;
  }

  const { data: workflowRow, error: workflowError } = await supabaseAdmin
    .from("klyx_workflows")
    .select("id, account_id, profile_id, mode, current_step, status, version")
    .eq("id", input.workflow.id)
    .eq("account_id", accountId)
    .eq("profile_id", profileId)
    .maybeSingle();

  if (workflowError) {
    throw new Error("KLYX_MISSION_PLAN_LOAD_WORKFLOW_FAILED", {
      cause: workflowError,
    });
  }

  if (
    !workflowRow ||
    workflowRow.mode !== "personal" ||
    workflowRow.current_step !== "plan" ||
    workflowRow.status !== "active" ||
    Number(workflowRow.version) !== input.workflow.version
  ) {
    throw new Error("KLYX_MISSION_PLAN_LOAD_WORKFLOW_MISMATCH");
  }

  const { data: stepRow, error: stepError } = await supabaseAdmin
    .from("klyx_workflow_steps")
    .select("id, metadata")
    .eq("workflow_id", input.workflow.id)
    .eq("step", "plan")
    .order("ordinal", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (stepError) {
    throw new Error("KLYX_MISSION_PLAN_LOAD_STEP_FAILED", {
      cause: stepError,
    });
  }

  const metadata = stepRow?.metadata as Record<string, unknown> | null;
  if (!stepRow || !metadata || metadata.source !== PLAN_SOURCE) {
    return null;
  }

  if (
    typeof metadata.planFingerprint !== "string" ||
    !/^[0-9a-f]{64}$/.test(metadata.planFingerprint) ||
    !metadata.missionPlan
  ) {
    throw new Error("KLYX_MISSION_PLAN_LOAD_METADATA_INVALID");
  }

  const plan = validateKlyxMissionPlan(metadata.missionPlan);
  const planFingerprint = sha256(canonicalizeKlyxMissionPlan(plan));

  if (planFingerprint !== metadata.planFingerprint) {
    throw new Error("KLYX_MISSION_PLAN_LOAD_FINGERPRINT_MISMATCH");
  }

  return {
    workflow: input.workflow,
    plan,
    planFingerprint,
    planStepId: stepRow.id,
  };
}


/**
 * Returns the original user objective recorded when the personal workflow was
 * created. The account/profile predicates keep the objective profile-scoped.
 */
export async function loadKlyxPersonalMissionObjective(input: {
  accountId: string;
  profileId: string;
  workflowId: string;
}): Promise<string | null> {
  const accountId = input.accountId.trim();
  const profileId = input.profileId.trim();

  if (!accountId || !profileId || !input.workflowId.trim()) {
    throw new Error("KLYX_MISSION_PLAN_IDENTITY_REQUIRED");
  }

  const { data, error } = await supabaseAdmin
    .from("klyx_workflows")
    .select("mode, context")
    .eq("id", input.workflowId)
    .eq("account_id", accountId)
    .eq("profile_id", profileId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_MISSION_OBJECTIVE_READ_FAILED", {
      cause: error,
    });
  }

  if (!data || data.mode !== "personal") {
    throw new Error("KLYX_MISSION_OBJECTIVE_WORKFLOW_MISMATCH");
  }

  const context = data.context as Record<string, unknown> | null;
  const objective = context?.missionObjective;

  if (typeof objective !== "string") {
    return null;
  }

  const normalized = objective.trim();
  if (!normalized || normalized.length > 2_000) {
    return null;
  }

  return normalized;
}
