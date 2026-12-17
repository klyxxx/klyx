import { resolveKlyxCapability } from "@/lib/brain/capabilities/registry";
import {
  validateKlyxMissionPlan,
  type KlyxMissionPlan,
} from "@/lib/brain/orchestrator/mission-plan";

export type KlyxPersonalMissionProposal = {
  reply: string;
  readyToPlan: boolean;
  clarificationQuestion: string | null;
  plan: KlyxMissionPlan | null;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  );
}

function requiredText(value: unknown, maxLength: number): string {
  if (typeof value !== "string") {
    throw new Error("KLYX_MISSION_PROPOSAL_TEXT_INVALID");
  }

  const normalized = value.trim();
  if (!normalized || normalized.length > maxLength) {
    throw new Error("KLYX_MISSION_PROPOSAL_TEXT_INVALID");
  }

  return normalized;
}

/**
 * Parses the LLM envelope into a proposal. The initial objective is supplied
 * by the conversation history, not trusted from model output. A valid proposal
 * is still not authorization to execute any capability.
 */
export function parseKlyxPersonalMissionProposal(
  input: unknown,
  authoritativeObjective: string
): KlyxPersonalMissionProposal {
  if (!isRecord(input)) {
    throw new Error("KLYX_MISSION_PROPOSAL_INVALID");
  }

  const allowedKeys = new Set([
    "reply",
    "readyToPlan",
    "clarificationQuestion",
    "missionPlan",
  ]);

  if (Object.keys(input).some((key) => !allowedKeys.has(key))) {
    throw new Error("KLYX_MISSION_PROPOSAL_FIELD_NOT_ALLOWED");
  }

  const reply = requiredText(input.reply, 2_200);
  const objective = requiredText(authoritativeObjective, 2_000);

  if (typeof input.readyToPlan !== "boolean") {
    throw new Error("KLYX_MISSION_PROPOSAL_READINESS_INVALID");
  }

  if (!input.readyToPlan) {
    if (input.missionPlan !== null) {
      throw new Error("KLYX_MISSION_PROPOSAL_PLAN_MUST_BE_NULL");
    }

    const clarificationQuestion =
      input.clarificationQuestion === null
        ? null
        : requiredText(input.clarificationQuestion, 500);

    return Object.freeze({
      reply,
      readyToPlan: false,
      clarificationQuestion,
      plan: null,
    });
  }

  if (input.clarificationQuestion !== null || !isRecord(input.missionPlan)) {
    throw new Error("KLYX_MISSION_PROPOSAL_PLAN_REQUIRED");
  }

  // The model may restate the objective, but the original user objective is
  // authoritative. Constraints and steps are accepted only after validation.
  const plan = validateKlyxMissionPlan({
    ...input.missionPlan,
    objective,
  });

  if (
    plan.steps.some((step) => {
      const capability = resolveKlyxCapability(step.capabilityId);
      return (
        !capability ||
        (capability.domain !== "research" &&
          capability.domain !== "documents")
      );
    })
  ) {
    throw new Error("KLYX_MISSION_PROPOSAL_CAPABILITY_DOMAIN_INVALID");
  }

  return Object.freeze({
    reply,
    readyToPlan: true,
    clarificationQuestion: null,
    plan,
  });
}
