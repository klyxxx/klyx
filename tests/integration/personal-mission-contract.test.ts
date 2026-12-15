import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (file: string) =>
  fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");

const migration = read(
  "supabase/migrations/20261214150000_klyx_personal_mission_workflow.sql"
);
const stateMachine = read("lib/brain/orchestrator/state-machine.ts");
const assistantWorkflow = read("lib/brain/orchestrator/assistant-workflow.ts");
const workflowRepository = read("lib/brain/orchestrator/repository.ts");
const conversation = read("lib/assistant-conversation.ts");
const route = read("app/api/brain/converse/route.ts");
const ai = read("lib/klyx-ai.ts");
const thread = read("app/components/assistant/AssistantThread.tsx");
const turns = read("app/components/assistant/AssistantTurns.tsx");

describe("KLYX personal mission first vertical", () => {
  it("extends the existing Supabase workflow authority rather than creating a second workflow table", () => {
    expect(migration).toContain(
      "check (mode in ('request', 'earn', 'personal'))"
    );
    expect(migration).toContain(
      "create or replace function public.klyx_create_or_resume_workflow"
    );
    expect(migration).toContain(
      "create or replace function public.klyx_transition_workflow"
    );
    expect(migration).toContain(
      "create or replace function public.klyx_resume_orphaned_workflow"
    );
    expect(migration).toContain("p_mode not in ('request', 'earn', 'personal')");
    expect(migration).toContain("v_workflow.mode in ('request', 'personal')");
    expect(migration).not.toContain("create table public.klyx_personal_missions");
    // RETURNS TABLE exposes workflow_id as a PL/pgSQL output variable.
    // The replacement transition RPC must qualify table columns to avoid
    // shadowing that output variable at runtime.
    expect(migration).toContain("update public.klyx_workflow_steps as s");
    expect(migration).toContain("where s.workflow_id = v_workflow.id");
    expect(migration).toContain("update public.klyx_workflows as w");
    expect(migration).toContain("where w.id = v_workflow.id");
    expect(migration).not.toMatch(/where\\s+workflow_id\\s*=/i);
  });

  it("defines a separate personal lifecycle with a verification boundary", () => {
    for (const step of [
      "intention",
      "comprehension",
      "plan",
      "execution",
      "verification",
      "closure",
    ]) {
      expect(stateMachine).toContain(`"${step}"`);
    }
    expect(stateMachine).toContain('WorkflowMode = "request" | "earn" | "personal"');
    expect(stateMachine).toContain("assistantMayExecuteActionDirectly");
  });

  it("routes and remembers personal-task conversations", () => {
    expect(conversation).toContain('"personal_task"');
    expect(assistantWorkflow).toContain(
      'if (intent === "personal_task") return "personal"'
    );
    expect(assistantWorkflow).toContain('(mode === "request" || mode === "personal")');
    expect(route).toContain('route.intent === "personal_task"');
    expect(route).toContain("generateKlyxPersonalMissionTurn");
    expect(ai).toContain('purpose === "personal_mission"');
    expect(route).toContain("conversationHistory: conversationState?.history ?? []");
    expect(route).toContain("missionObjective: message");
    expect(conversation).toContain("history: ConversationHistoryRow[]");
    expect(conversation).toContain('.limit(8)');
    expect(workflowRepository).toContain(
      "Keep the original mission objective immutable across conversational"
    );
    expect(route).toContain("payload.workflow = workflow");
  });

  it("constrains AI planning and does not claim that external actions happened", () => {
    expect(ai).toContain("Mode mission personnelle");
    expect(ai).toContain("normalizedConversationHistory");
    expect(ai).toContain("hasConversationHistory");
    expect(ai).toContain("aucune action externe n’a encore été exécutée");
    expect(ai).toContain("ne prétends jamais avoir recherché, comparé");
    expect(route).toContain('route.intent !== "personal_task"');
  });

  it("shows a persisted mission indicator in the conversation", () => {
    expect(thread).toContain('workflow?.mode !== "personal"');
    expect(thread).toContain("mission={turn.mission}");
    expect(turns).toContain("mission.label");
    expect(turns).toContain("mission.status");
  });
});
