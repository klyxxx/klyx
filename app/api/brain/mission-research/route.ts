import { createHash } from "node:crypto";
import { NextResponse } from "next/server";

import { getAuthenticatedProfile } from "@/lib/api-auth";
import { API_RATE_LIMIT_POLICIES, apiRateLimitExceededResponse, consumeApiRateLimit } from "@/lib/api-rate-limit";
import { resolveAssistantConversation } from "@/lib/assistant-conversation";
import { enqueueKlyxMissionCapabilityStep, loadLatestKlyxMissionPlan } from "@/lib/brain/orchestrator/mission-plan-runtime";
import { loadKlyxMissionResearchArtifact } from "@/lib/brain/research/mission-artifact-store";
import { allowedNextWorkflowSteps, type WorkflowMode, type WorkflowStatus, type WorkflowStep } from "@/lib/brain/orchestrator/state-machine";
import type { WorkflowSnapshot } from "@/lib/brain/orchestrator/repository";
import { supabaseAdmin } from "@/lib/supabase-admin";

type WorkflowRow = {
  id: string;
  mode: WorkflowMode;
  current_step: WorkflowStep;
  status: WorkflowStatus;
  version: number | string;
};
type ActionRow = {
  id: string;
  workflow_id: string;
  account_id: string;
  action_type: string;
  status: string;
  error_code: string | null;
  result: Record<string, unknown> | null;
};

function jsonError(status: number, code: string) {
  return NextResponse.json({ ok: false, code }, {
    status,
    headers: { "Cache-Control": "no-store, max-age=0" },
  });
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, canonical(value[key])]));
}

function fingerprint(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
}

async function resolveContext(request: Request, conversationId: string) {
  const { account, profiles, canonicalProfile } = await getAuthenticatedProfile(request);
  const conversation = await resolveAssistantConversation({
    requestedConversationId: conversationId,
    profileIds: profiles.map((profile) => profile.id),
    canonicalProfileId: canonicalProfile.id,
    firstMessage: "",
  });

  const { data, error } = await supabaseAdmin
    .from("klyx_workflows")
    .select("id, mode, current_step, status, version")
    .eq("account_id", account.id)
    .eq("profile_id", canonicalProfile.id)
    .eq("conversation_id", conversation.conversationId)
    .eq("mode", "personal")
    .eq("status", "active")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error("KLYX_MISSION_RESEARCH_WORKFLOW_READ_FAILED");
  const row = data as WorkflowRow | null;
  if (!row || row.current_step !== "plan") {
    throw new Error("KLYX_MISSION_RESEARCH_PLAN_NOT_FOUND");
  }
  const workflow: WorkflowSnapshot = {
    id: row.id,
    mode: row.mode,
    currentStep: row.current_step,
    status: row.status,
    version: Number(row.version),
    allowedNextSteps: allowedNextWorkflowSteps(row.mode, row.current_step),
    automaticSensitiveExecutionAllowed: false,
  };
  const plan = await loadLatestKlyxMissionPlan({
    accountId: account.id,
    profileId: canonicalProfile.id,
    workflow,
  });
  if (!plan) throw new Error("KLYX_MISSION_RESEARCH_PLAN_NOT_FOUND");

  return { account, canonicalProfile, conversation, workflow, plan };
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as Record<string, unknown>;
    if (
      !isRecord(body) ||
      Object.keys(body).some((key) => !["conversationId", "stepId", "confirmation"].includes(key)) ||
      typeof body.conversationId !== "string" ||
      typeof body.stepId !== "string" ||
      body.confirmation !== true
    ) return jsonError(400, "KLYX_MISSION_RESEARCH_CONFIRMATION_REQUIRED");

    const policy = API_RATE_LIMIT_POLICIES.missionResearchExecute;
    const { canonicalProfile } = await getAuthenticatedProfile(request);
    const limit = await consumeApiRateLimit(canonicalProfile.id, policy);
    if (!limit.allowed) return apiRateLimitExceededResponse(policy, limit);

    const context = await resolveContext(request, body.conversationId);
    const step = context.plan.plan.steps.find((item) => item.id === body.stepId);
    if (!step || step.capabilityId !== "research.web.search") {
      return jsonError(409, "KLYX_MISSION_RESEARCH_STEP_NOT_EXECUTABLE");
    }

    const queued = await enqueueKlyxMissionCapabilityStep({
      accountId: context.account.id,
      profileId: context.canonicalProfile.id,
      workflow: context.workflow,
      planStepId: context.plan.planStepId,
      planFingerprint: context.plan.planFingerprint,
      stepId: step.id,
      confirmationGranted: true,
    });

    return NextResponse.json({
      ok: true,
      status: queued.jobStatus,
      actionId: queued.workflowActionId,
      jobId: queued.jobId,
    }, {
      status: 202,
      headers: { "Cache-Control": "no-store, max-age=0" },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "KLYX_MISSION_RESEARCH_FAILED";
    if (code === "KLYX_MISSION_RESEARCH_CONFIRMATION_REQUIRED") return jsonError(400, code);
    if (code === "KLYX_MISSION_RESEARCH_PLAN_NOT_FOUND") return jsonError(404, code);
    if (code === "KLYX_MISSION_RESEARCH_STEP_NOT_EXECUTABLE" || code === "KLYX_MISSION_DISPATCH_CAPABILITY_NOT_EXECUTABLE") return jsonError(409, code);
    if (code.startsWith("KLYX_RESEARCH_WEB_SEARCH_DISABLED") || code.startsWith("KLYX_EXTERNAL_COST_BLOCKED") || code.startsWith("KLYX_RESEARCH_OPENAI_KEY_MISSING")) return jsonError(503, code.slice(0, 100));
    return jsonError(500, "KLYX_MISSION_RESEARCH_FAILED");
  }
}

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const conversationId = url.searchParams.get("conversationId") ?? "";
    const actionId = url.searchParams.get("actionId") ?? "";
    if (!conversationId || !actionId) return jsonError(400, "KLYX_MISSION_RESEARCH_STATUS_INPUT_INVALID");

    const { canonicalProfile } = await getAuthenticatedProfile(request);
    const policy = API_RATE_LIMIT_POLICIES.missionResearchStatus;
    const rateLimit = await consumeApiRateLimit(canonicalProfile.id, policy);
    if (!rateLimit.allowed) return apiRateLimitExceededResponse(policy, rateLimit);

    const context = await resolveContext(request, conversationId);
    const { data, error } = await supabaseAdmin
      .from("klyx_workflow_actions")
      .select("id, workflow_id, account_id, action_type, status, error_code, result")
      .eq("id", actionId)
      .eq("workflow_id", context.workflow.id)
      .eq("account_id", context.account.id)
      .eq("action_type", "research.web.search")
      .maybeSingle();

    if (error) throw new Error("KLYX_MISSION_RESEARCH_STATUS_READ_FAILED");
    const action = data as ActionRow | null;
    if (!action) return jsonError(404, "KLYX_MISSION_RESEARCH_ACTION_NOT_FOUND");

    if (action.status !== "executed") {
      return NextResponse.json({
        ok: true,
        status: action.status,
        errorCode: action.error_code,
      }, { headers: { "Cache-Control": "no-store, max-age=0" } });
    }

    const result = action.result;
    const output = result && isRecord(result.output) ? result.output : null;
    const research = output && isRecord(output.research) ? output.research : null;
    const resultFingerprint = typeof result?.resultFingerprint === "string" ? result.resultFingerprint : "";
    if (
      !result ||
      result.schemaVersion !== 1 ||
      result.capabilityId !== "research.web.search" ||
      result.verification !== "source_evidence" ||
      !/^[0-9a-f]{64}$/.test(resultFingerprint) ||
      result.resultRef !== "mission-capability:" + action.id + ":" + resultFingerprint ||
      !output ||
      fingerprint(output) !== resultFingerprint ||
      !research ||
      typeof research.summary !== "string" ||
      !Array.isArray(research.sources) ||
      research.sources.length === 0
    ) return jsonError(500, "KLYX_MISSION_RESEARCH_RECEIPT_INVALID");

    const artifact = await loadKlyxMissionResearchArtifact({
      accountId: context.account.id,
      profileId: context.canonicalProfile.id,
      workflowId: context.workflow.id,
      actionId: action.id,
    });
    if (
      !artifact ||
      artifact.contentSha256 !== fingerprint(research) ||
      artifact.contentSha256 !== fingerprint(artifact.content)
    ) return jsonError(500, "KLYX_MISSION_RESEARCH_ARTIFACT_INVALID");

    return NextResponse.json({
      ok: true,
      status: "executed",
      result: artifact.content,
      artifact: {
        id: artifact.artifactId,
        type: artifact.artifactType,
        sha256: artifact.contentSha256,
        expiresAt: artifact.expiresAt,
      },
      verification: artifact.verification,
    }, { headers: { "Cache-Control": "no-store, max-age=0" } });
  } catch {
    return jsonError(500, "KLYX_MISSION_RESEARCH_STATUS_FAILED");
  }
}