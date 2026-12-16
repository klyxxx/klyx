import {
  resolveKlyxCapability,
} from "@/lib/brain/capabilities/registry";
import type { KlyxMissionPlan } from "@/lib/brain/orchestrator/mission-plan";

export type KlyxPublicMissionPlan = {
  objective: string;
  constraints: string[];
  steps: Array<{
    id: string;
    capabilityId: string;
    expectedOutcome: string;
    capabilityStatus: "integrated" | "planned";
    requiresConfirmation: boolean;
  }>;
};

export function toKlyxPublicMissionPlan(
  plan: KlyxMissionPlan
): KlyxPublicMissionPlan {
  return {
    objective: plan.objective,
    constraints: plan.constraints.map((constraint) => constraint.description),
    steps: plan.steps.map((step) => {
      const capability = resolveKlyxCapability(step.capabilityId);
      const hasBoundedWorker =
        capability?.availability === "enabled" &&
        capability.durableWorkerKey !== null &&
        capability.effect === "read_only" &&
        !capability.requiresConfirmation &&
        capability.permissionScopes.length === 0 &&
        step.dependsOn.length === 0 &&
        step.inputBindings.length === 0;

      return {
        id: step.id,
        capabilityId: step.capabilityId,
        expectedOutcome: step.expectedOutcome,
        capabilityStatus: hasBoundedWorker ||
          (capability?.availability === "enabled" &&
            capability.durableWorkerKey !== null &&
            capability.effect === "read_only" &&
            capability.permissionScopes.length === 1 &&
            capability.permissionScopes[0] === "research:read" &&
            capability.requiresConfirmation &&
            step.capabilityId === "research.web.search" &&
            step.dependsOn.length === 0 &&
            step.inputBindings.length === 1 &&
            step.inputBindings[0].inputKey === "query" &&
            step.inputBindings[0].source.kind === "objective")
          ? "integrated"
          : "planned",
        requiresConfirmation: capability?.requiresConfirmation === true,
      };
    }),
  };
}
