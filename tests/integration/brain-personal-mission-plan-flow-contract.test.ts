import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

function read(path: string): string {
  return readFileSync(path, "utf8").replace(/\r\n/g, "\n");
}

describe("KLYX personal mission conversation integration", () => {
  it("requests a structured proposal from the existing guarded LLM provider", () => {
    const ai = read("lib/klyx-ai.ts");
    const parser = read("lib/brain/orchestrator/mission-plan-proposal.ts");
    const runtime = read("lib/brain/orchestrator/mission-plan-runtime.ts");

    expect(ai).toContain("getKlyxLlmProvider().generate");
    expect(ai).toContain("listKlyxCapabilities");
    expect(ai).toContain("parseKlyxPersonalMissionProposal");
    expect(ai).toContain("readyToPlan");
    expect(ai).toContain("isKlyxAiEnabled");
    expect(parser).toContain("validateKlyxMissionPlan");
    expect(parser).toContain("authoritativeObjective");
    expect(runtime).toContain("loadKlyxPersonalMissionObjective");
    expect(runtime).toContain('.eq("account_id", accountId)');
    expect(runtime).toContain('.eq("profile_id", profileId)');
  });

  it("persists only validated ready plans in the authenticated personal workflow", () => {
    const route = read("app/api/brain/converse/route.ts");
    const runtime = read("lib/brain/orchestrator/mission-plan-runtime.ts");

    expect(route).toContain("generateKlyxPersonalMissionTurn");
    expect(route).toContain("personalMissionTurn?.readyToPlan === true");
    expect(route).toContain("persistKlyxMissionPlan");
    expect(route).toContain("workflow.currentStep === \"comprehension\"");
    expect(route).toContain("loadLatestKlyxMissionPlan");
    expect(route).toContain("authoritativeObjective: authoritativeMissionObjective");
    expect(runtime).toContain("klyx_persist_universal_mission_plan");
    expect(runtime).toContain("KLYX_MISSION_PLAN_LOAD_FINGERPRINT_MISMATCH");
  });

  it("reuses the saved plan instead of regenerating a competing proposal", () => {
    const route = read("app/api/brain/converse/route.ts");
    const resolveIndex = route.indexOf(
      "let workflow = await resolveAssistantWorkflow"
    );
    const generateIndex = route.indexOf(
      "personalMissionTurn = await generateKlyxPersonalMissionTurn"
    );

    expect(resolveIndex).toBeGreaterThanOrEqual(0);
    expect(generateIndex).toBeGreaterThan(resolveIndex);
    expect(route).toContain('workflow?.currentStep === "plan"');
    expect(route).toContain("KLYX_MISSION_PLAN_LOAD_REQUIRED");
    expect(route).toContain("savedMissionPlan ??");
  });

  it("returns a safe plan projection and renders pending capability status", () => {
    const route = read("app/api/brain/converse/route.ts");
    const thread = read("app/components/assistant/AssistantThread.tsx");
    const turns = read("app/components/assistant/AssistantTurns.tsx");
    const presentation = read(
      "lib/brain/orchestrator/mission-plan-presentation.ts"
    );

    expect(route).toContain("toKlyxPublicMissionPlan");
    expect(thread).toContain("missionPlan: nextPayload?.missionPlan");
    expect(thread).toContain("missionPlan={turn.missionPlan}");
    expect(turns).toContain("missionPlan.steps.map");
    expect(turns).toContain("À intégrer");
    expect(turns).toContain("confirmation explicite");
    expect(turns).toContain("Lancer la recherche web");
    expect(presentation).toContain('capabilityStatus: hasBoundedWorker ||');
    expect(presentation).toContain("capabilityStatus: hasBoundedWorker ||");
    expect(presentation).toContain('? "integrated"');
    expect(presentation).toContain('requiresConfirmation: capability?.requiresConfirmation === true');
  });

  it("does not automatically enqueue a plan from the conversational route", () => {
    const route = read("app/api/brain/converse/route.ts");

    expect(route).not.toContain("enqueueKlyxMissionCapabilityStep");
    expect(route).not.toContain("runMissionRuntimeTick");
  });
});
