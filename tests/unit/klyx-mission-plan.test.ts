import { describe, expect, it } from "vitest";

import {
  assertKlyxMissionPlanCapabilitiesEnabled,
  canonicalizeKlyxMissionPlan,
  validateKlyxMissionPlan,
} from "../../lib/brain/orchestrator/mission-plan";

const searchPlan = {
  schemaVersion: 1,
  objective: "Comparer des solutions fiables pour mon besoin.",
  constraints: [
    { id: "budget", description: "Respecter un budget maximal de 500 euros." },
  ],
  steps: [
    {
      id: "research",
      capabilityId: "research.web.search",
      dependsOn: [],
      inputBindings: [
        { inputKey: "query", source: { kind: "objective" } },
      ],
      expectedOutcome: "Obtenir des sources pertinentes et traçables.",
    },
    {
      id: "compare",
      capabilityId: "research.results.compare",
      dependsOn: ["research"],
      inputBindings: [
        {
          inputKey: "sourceRefs",
          source: {
            kind: "step_output",
            stepId: "research",
            outputKey: "sources",
          },
        },
        {
          inputKey: "criteria",
          source: { kind: "constraint", constraintId: "budget" },
        },
      ],
      expectedOutcome: "Produire une comparaison fondée sur les sources.",
    },
  ],
};

describe("KLYX universal mission plan contract", () => {
  it("normalizes and freezes a valid ordered plan with typed references", () => {
    const plan = validateKlyxMissionPlan(searchPlan);

    expect(plan.objective).toBe(searchPlan.objective);
    expect(plan.steps.map((step) => step.id)).toEqual(["research", "compare"]);
    expect(Object.isFrozen(plan)).toBe(true);
    expect(Object.isFrozen(plan.steps)).toBe(true);
    expect(plan.steps[1].inputBindings[0].source).toEqual({
      kind: "step_output",
      stepId: "research",
      outputKey: "sources",
    });
  });

  it("keeps known planned capabilities as proposals but blocks execution preflight", () => {
    const plan = validateKlyxMissionPlan(searchPlan);

    expect(() => assertKlyxMissionPlanCapabilitiesEnabled(plan)).toThrow(
      "KLYX_MISSION_PLAN_CAPABILITY_NOT_EXECUTABLE"
    );
  });

  it("allows fixed workflow and web-research capabilities through capability preflight", () => {
    const workflowPlan = validateKlyxMissionPlan({
      schemaVersion: 1,
      objective: "Reprendre la mission active.",
      constraints: [],
      steps: [
        {
          id: "read_workflow",
          capabilityId: "mission.workflow.find_latest_active",
          dependsOn: [],
          inputBindings: [],
          expectedOutcome: "Lire le résumé du workflow actif.",
        },
      ],
    });
    const researchPlan = validateKlyxMissionPlan({
      schemaVersion: 1,
      objective: "Comparer deux solutions à partir de sources fiables.",
      constraints: [],
      steps: [
        {
          id: "research",
          capabilityId: "research.web.search",
          dependsOn: [],
          inputBindings: [
            { inputKey: "query", source: { kind: "objective" } },
          ],
          expectedOutcome: "Obtenir une synthèse et des sources vérifiables.",
        },
      ],
    });

    expect(() => assertKlyxMissionPlanCapabilitiesEnabled(workflowPlan)).not.toThrow();
    expect(() => assertKlyxMissionPlanCapabilitiesEnabled(researchPlan)).not.toThrow();
  });

  it("rejects unknown capability identifiers", () => {
    expect(() =>
      validateKlyxMissionPlan({
        ...searchPlan,
        steps: [
          {
            ...searchPlan.steps[0],
            capabilityId: "runtime.execute_arbitrary",
          },
        ],
      })
    ).toThrow("KLYX_MISSION_PLAN_CAPABILITY_UNKNOWN");
  });

  it("rejects identity, permission, handler and budget fields supplied in the plan", () => {
    expect(() =>
      validateKlyxMissionPlan({
        ...searchPlan,
        accountId: "attacker-controlled",
      })
    ).toThrow("KLYX_MISSION_PLAN_FIELD_NOT_ALLOWED");

    expect(() =>
      validateKlyxMissionPlan({
        ...searchPlan,
        steps: [
          {
            ...searchPlan.steps[0],
            handlerKey: "workflow.repository.create_or_resume",
          },
        ],
      })
    ).toThrow("KLYX_MISSION_PLAN_FIELD_NOT_ALLOWED");
  });

  it("rejects duplicate IDs, unknown constraints and unknown dependencies", () => {
    const duplicate = {
      ...searchPlan,
      steps: [searchPlan.steps[0], { ...searchPlan.steps[1], id: "research" }],
    };
    expect(() => validateKlyxMissionPlan(duplicate)).toThrow(
      "KLYX_MISSION_PLAN_STEP_DUPLICATE"
    );

    const unknownConstraint = {
      ...searchPlan,
      steps: [
        searchPlan.steps[0],
        {
          ...searchPlan.steps[1],
          inputBindings: [
            searchPlan.steps[1].inputBindings[0],
            {
              inputKey: "criteria",
              source: { kind: "constraint", constraintId: "missing" },
            },
          ],
        },
      ],
    };
    expect(() => validateKlyxMissionPlan(unknownConstraint)).toThrow(
      "KLYX_MISSION_PLAN_CONSTRAINT_REFERENCE_UNKNOWN"
    );

    const unknownDependency = {
      ...searchPlan,
      steps: [
        searchPlan.steps[0],
        { ...searchPlan.steps[1], dependsOn: ["missing"] },
      ],
    };
    expect(() => validateKlyxMissionPlan(unknownDependency)).toThrow(
      "KLYX_MISSION_PLAN_DEPENDENCY_UNKNOWN"
    );
  });

  it("requires topological ordering and declared output dependencies", () => {
    const forwardDependency = {
      ...searchPlan,
      steps: [
        {
          ...searchPlan.steps[0],
          dependsOn: ["compare"],
        },
        searchPlan.steps[1],
      ],
    };
    expect(() => validateKlyxMissionPlan(forwardDependency)).toThrow(
      "KLYX_MISSION_PLAN_DEPENDENCY_ORDER_INVALID"
    );

    const missingDependency = {
      ...searchPlan,
      steps: [
        searchPlan.steps[0],
        { ...searchPlan.steps[1], dependsOn: [] },
      ],
    };
    expect(() => validateKlyxMissionPlan(missingDependency)).toThrow(
      "KLYX_MISSION_PLAN_STEP_OUTPUT_REFERENCE_INVALID"
    );
  });

  it("enforces capability input/output schemas and type compatibility", () => {
    const wrongInput = {
      ...searchPlan,
      steps: [
        {
          ...searchPlan.steps[0],
          inputBindings: [
            { inputKey: "command", source: { kind: "objective" } },
          ],
        },
      ],
    };
    expect(() => validateKlyxMissionPlan(wrongInput)).toThrow(
      "KLYX_MISSION_PLAN_INPUT_SCHEMA_MISMATCH"
    );

    const wrongOutput = {
      ...searchPlan,
      steps: [
        searchPlan.steps[0],
        {
          ...searchPlan.steps[1],
          inputBindings: [
            {
              inputKey: "sourceRefs",
              source: {
                kind: "step_output",
                stepId: "research",
                outputKey: "unregisteredOutput",
              },
            },
            searchPlan.steps[1].inputBindings[1],
          ],
        },
      ],
    };
    expect(() => validateKlyxMissionPlan(wrongOutput)).toThrow(
      "KLYX_MISSION_PLAN_OUTPUT_SCHEMA_MISMATCH"
    );
  });

  it("rejects incompatible typed data flow between steps", () => {
    const mismatchedType = {
      ...searchPlan,
      steps: [
        {
          ...searchPlan.steps[0],
          capabilityId: "research.web.open",
          inputBindings: [
            { inputKey: "sourceRef", source: { kind: "objective" } },
          ],
        },
      ],
    };

    expect(() => validateKlyxMissionPlan(mismatchedType)).toThrow(
      "KLYX_MISSION_PLAN_INPUT_TYPE_MISMATCH"
    );
  });

  it("rejects unsupported versions, oversized plans and invalid text", () => {
    expect(() =>
      validateKlyxMissionPlan({ ...searchPlan, schemaVersion: 2 })
    ).toThrow("KLYX_MISSION_PLAN_VERSION_UNSUPPORTED");

    expect(() =>
      validateKlyxMissionPlan({ ...searchPlan, objective: "   " })
    ).toThrow("KLYX_MISSION_PLAN_OBJECTIVE_INVALID");

    expect(() =>
      validateKlyxMissionPlan({ ...searchPlan, steps: [] })
    ).toThrow("KLYX_MISSION_PLAN_STEPS_INVALID");
  });
  it("creates a stable fingerprint input regardless of object key insertion order", () => {
    const first = validateKlyxMissionPlan({
      schemaVersion: 1,
      objective: "Reprendre la mission active.",
      constraints: [],
      steps: [
        {
          id: "read_workflow",
          capabilityId: "mission.workflow.find_latest_active",
          dependsOn: [],
          inputBindings: [],
          expectedOutcome: "Lire le résumé du workflow actif.",
        },
      ],
    });
    const second = validateKlyxMissionPlan({
      steps: [
        {
          expectedOutcome: "Lire le résumé du workflow actif.",
          inputBindings: [],
          dependsOn: [],
          capabilityId: "mission.workflow.find_latest_active",
          id: "read_workflow",
        },
      ],
      constraints: [],
      objective: "Reprendre la mission active.",
      schemaVersion: 1,
    });

    expect(canonicalizeKlyxMissionPlan(first)).toBe(
      canonicalizeKlyxMissionPlan(second)
    );
  });

});
