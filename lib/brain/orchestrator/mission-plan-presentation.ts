import {
  resolveKlyxCapability,
} from "@/lib/brain/capabilities/registry";
import type { KlyxMissionPlan } from "@/lib/brain/orchestrator/mission-plan";

export type KlyxPublicMissionPlan = {
  objective: string;
  constraints: string[];
  steps: Array<{
    id: string;
    expectedOutcome: string;
    capabilityStatus: "integrated" | "planned";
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
        expectedOutcome: step.expectedOutcome,
        capabilityStatus: hasBoundedWorker ? "integrated" : "planned",
      };
    }),
  };
}
