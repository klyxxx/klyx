import { describe, expect, it } from "vitest";

import { parseKlyxPersonalMissionProposal } from "../../lib/brain/orchestrator/mission-plan-proposal";

const envelope = {
  reply: "Je peux comparer les options à partir de sources vérifiables.",
  readyToPlan: true,
  clarificationQuestion: null,
  missionPlan: {
    schemaVersion: 1,
    objective: "Objectif reformulé par le modèle.",
    constraints: [
      { id: "budget", description: "Budget maximal de 800 euros." },
    ],
    steps: [
      {
        id: "research",
        capabilityId: "research.web.search",
        dependsOn: [],
        inputBindings: [
          { inputKey: "query", source: { kind: "objective" } },
        ],
        expectedOutcome: "Rassembler des sources pertinentes.",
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
        expectedOutcome: "Comparer les options selon le budget.",
      },
    ],
  },
};

describe("KLYX personal mission proposal envelope", () => {
  it("uses the first user objective as authority and validates the structured plan", () => {
    const proposal = parseKlyxPersonalMissionProposal(
      envelope,
      "Compare les ordinateurs portables à moins de 800 euros."
    );

    expect(proposal.readyToPlan).toBe(true);
    expect(proposal.plan?.objective).toBe(
      "Compare les ordinateurs portables à moins de 800 euros."
    );
    expect(proposal.plan?.steps).toHaveLength(2);
  });

  it("accepts a clarification response without a plan", () => {
    const proposal = parseKlyxPersonalMissionProposal(
      {
        reply: "Je dois préciser le délai avant de structurer les étapes.",
        readyToPlan: false,
        clarificationQuestion: "Pour quelle date en as-tu besoin ?",
        missionPlan: null,
      },
      "Préparer un dossier."
    );

    expect(proposal.readyToPlan).toBe(false);
    expect(proposal.clarificationQuestion).toBe(
      "Pour quelle date en as-tu besoin ?"
    );
    expect(proposal.plan).toBeNull();
  });

  it("rejects unknown capability IDs before persistence", () => {
    const invalid = {
      ...envelope,
      missionPlan: {
        ...envelope.missionPlan,
        steps: [
          {
            ...envelope.missionPlan.steps[0],
            capabilityId: "runtime.execute_arbitrary",
          },
        ],
      },
    };

    expect(() =>
      parseKlyxPersonalMissionProposal(invalid, "Comparer deux offres.")
    ).toThrow("KLYX_MISSION_PLAN_CAPABILITY_UNKNOWN");
  });

  it("rejects registered but out-of-scope external publication capabilities", () => {
    const plan = {
      schemaVersion: 1,
      objective: "Préparer un brouillon à partir de sources.",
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
        {
          id: "draft",
          capabilityId: "documents.draft.create",
          dependsOn: ["research"],
          inputBindings: [
            { inputKey: "brief", source: { kind: "objective" } },
            {
              inputKey: "sourceRefs",
              source: {
                kind: "step_output",
                stepId: "research",
                outputKey: "sources",
              },
            },
          ],
          expectedOutcome: "Préparer un brouillon.",
        },
        {
          id: "publish",
          capabilityId: "external.content.publish",
          dependsOn: ["draft"],
          inputBindings: [
            {
              inputKey: "draftRef",
              source: {
                kind: "step_output",
                stepId: "draft",
                outputKey: "draftRef",
              },
            },
            { inputKey: "destination", source: { kind: "objective" } },
          ],
          expectedOutcome: "Publier le brouillon.",
        },
      ],
    };

    expect(() =>
      parseKlyxPersonalMissionProposal(
        {
          reply: "Je vais préparer une proposition.",
          readyToPlan: true,
          clarificationQuestion: null,
          missionPlan: plan,
        },
        "Préparer un brouillon à partir de sources."
      )
    ).toThrow("KLYX_MISSION_PROPOSAL_CAPABILITY_DOMAIN_INVALID");
  });

  it("rejects model-supplied identity and execution authority fields", () => {
    expect(() =>
      parseKlyxPersonalMissionProposal(
        {
          ...envelope,
          missionPlan: {
            ...envelope.missionPlan,
            accountId: "model-selected-account",
          },
        },
        "Comparer deux offres."
      )
    ).toThrow("KLYX_MISSION_PLAN_FIELD_NOT_ALLOWED");

    expect(() =>
      parseKlyxPersonalMissionProposal(
        {
          ...envelope,
          executor: "model-selected-handler",
        },
        "Comparer deux offres."
      )
    ).toThrow("KLYX_MISSION_PROPOSAL_FIELD_NOT_ALLOWED");
  });

  it("fails closed when readiness and plan fields contradict each other", () => {
    expect(() =>
      parseKlyxPersonalMissionProposal(
        {
          ...envelope,
          readyToPlan: false,
        },
        "Comparer deux offres."
      )
    ).toThrow("KLYX_MISSION_PROPOSAL_PLAN_MUST_BE_NULL");

    expect(() =>
      parseKlyxPersonalMissionProposal(
        {
          ...envelope,
          clarificationQuestion: "Quel budget ?",
        },
        "Comparer deux offres."
      )
    ).toThrow("KLYX_MISSION_PROPOSAL_PLAN_REQUIRED");
  });
});
