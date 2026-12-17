import { describe, expect, it } from "vitest";

import { toKlyxPublicMissionPlan } from "../../lib/brain/orchestrator/mission-plan-presentation";
import { validateKlyxMissionPlan } from "../../lib/brain/orchestrator/mission-plan";

describe("KLYX public mission plan presentation", () => {
  it("marks the confirmed read-only research worker as integrated", () => {
    const plan = validateKlyxMissionPlan({
      schemaVersion: 1,
      objective: "Comparer des offres.",
      constraints: [],
      steps: [
        {
          id: "research",
          capabilityId: "research.web.search",
          dependsOn: [],
          inputBindings: [
            { inputKey: "query", source: { kind: "objective" } },
          ],
          expectedOutcome: "Rassembler des sources.",
        },
      ],
    });

    expect(toKlyxPublicMissionPlan(plan).steps[0]).toMatchObject({
      capabilityStatus: "integrated",
      requiresConfirmation: true,
      capabilityId: "research.web.search",
    });
  });

  it("marks only the bounded read-only worker as integrated", () => {
    const plan = validateKlyxMissionPlan({
      schemaVersion: 1,
      objective: "Consulter la mission active.",
      constraints: [],
      steps: [
        {
          id: "lookup",
          capabilityId: "mission.workflow.find_latest_active",
          dependsOn: [],
          inputBindings: [],
          expectedOutcome: "Lire le résumé de la mission active.",
        },
      ],
    });

    expect(toKlyxPublicMissionPlan(plan).steps[0].capabilityStatus).toBe(
      "integrated"
    );
  });
});
