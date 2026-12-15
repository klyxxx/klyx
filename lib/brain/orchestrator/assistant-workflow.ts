import "server-only";

import type { AssistantIntent } from "@/lib/assistant-intent-router";
import {
  bindKlyxCapabilityExecutionContext,
  type KlyxCapabilityHandlerKey,
} from "@/lib/brain/capabilities/registry";
import {
  createOrResumeWorkflow,
  findLatestActiveWorkflow,
  transitionWorkflow,
  type WorkflowSnapshot,
} from "@/lib/brain/orchestrator/repository";

export type PublicAssistantWorkflow = WorkflowSnapshot;

function modeForIntent(
  intent: AssistantIntent
): "request" | "earn" | "personal" | null {
  if (intent === "service_need") return "request";
  if (intent === "income_search") return "earn";
  if (intent === "personal_task") return "personal";
  return null;
}

function assertExpectedHandler(
  actual: KlyxCapabilityHandlerKey,
  expected: KlyxCapabilityHandlerKey
): void {
  if (actual !== expected) {
    throw new Error("KLYX_CAPABILITY_HANDLER_MISMATCH");
  }
}

export async function resolveAssistantWorkflow(params: {
  accountId: string;
  profileId: string;
  conversationId: string | null;
  intent: AssistantIntent;
  context?: Record<string, unknown>;
}): Promise<PublicAssistantWorkflow | null> {
  const identity = {
    accountId: params.accountId,
    profileId: params.profileId,
  };
  const mode = modeForIntent(params.intent);

  if (!mode) {
    if (params.intent !== "mission_management") return null;

    const execution = bindKlyxCapabilityExecutionContext({
      capabilityId: "mission.workflow.find_latest_active",
      context: identity,
    });
    assertExpectedHandler(
      execution.handlerKey,
      "workflow.repository.find_latest_active"
    );

    return findLatestActiveWorkflow({
      accountId: execution.accountId,
      profileId: execution.profileId,
      conversationId: params.conversationId,
    });
  }

  const execution = bindKlyxCapabilityExecutionContext({
    capabilityId: "mission.workflow.create_or_resume",
    context: identity,
  });
  assertExpectedHandler(
    execution.handlerKey,
    "workflow.repository.create_or_resume"
  );

  let workflow = await createOrResumeWorkflow({
    accountId: execution.accountId,
    profileId: execution.profileId,
    conversationId: params.conversationId,
    mode,
    context: params.context,
  });

  if (
    (mode === "request" || mode === "personal") &&
    workflow.currentStep === "intention"
  ) {
    workflow = await transitionWorkflow({
      accountId: execution.accountId,
      workflow,
      toStep: "comprehension",
      eventType: "assistant_intent_understood",
      actorType: "server",
      payload: {
        source: "assistant_intent_router",
        capabilityId: execution.capabilityId,
        automaticSensitiveExecutionAllowed: false,
      },
    });
  }

  return workflow;
}
