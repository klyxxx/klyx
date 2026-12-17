import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const read = (file: string) =>
  fs.readFileSync(path.join(root, file), "utf8").replace(/\r\n/g, "\n");

const migration = read(
  "supabase/migrations/20261214160000_klyx_personal_mission_verified_completion.sql"
);
const stateMachine = read("lib/brain/orchestrator/state-machine.ts");
const repository = read("lib/brain/orchestrator/repository.ts");
const evidence = read("lib/brain/orchestrator/personal-verification.ts");

describe("KLYX personal mission proof-before-closure contract", () => {
  it("removes closure from the ordinary personal transition path", () => {
    expect(stateMachine).toContain('verification: ["execution"]');
    expect(migration).toContain(
      "when 'verification' then p_to_step = 'execution'"
    );
    expect(migration).toContain(
      "v_completes_workflow :=\n    v_workflow.mode = 'request'"
    );
  });

  it("requires a typed verification receipt for the exact succeeded durable job", () => {
    expect(migration).toContain(
      "create or replace function public.klyx_complete_personal_workflow"
    );
    expect(migration).toContain("j.status = 'succeeded'");
    expect(migration).toContain("j.job_type = 'personal_provider_search'");
    expect(migration).toContain("j.domain_type = 'personal'");
    expect(migration).toContain("j.domain_resource_type = 'workflow'");
    expect(migration).toContain("j.domain_resource_id = p_workflow_id::text");
    expect(migration).toContain("j.result_ref = v_result_ref");
    expect(migration).toContain(
      "p_evidence->>'evidenceType' is distinct from 'klyx_provider_search_result'"
    );
    expect(migration).toContain(
      "p_evidence->>'source' is distinct from 'klyx_internal_provider_search'"
    );
    expect(migration).toContain("p_evidence->>'verifier' is distinct from 'klyx_server'");
    expect(migration).toContain("v_result_count < 1 or v_result_count > 48");
  });

  it("keeps both workflow mutation RPCs server-only", () => {
    expect(migration).toContain(
      "revoke all on function public.klyx_transition_workflow"
    );
    expect(migration).toContain(
      "revoke all on function public.klyx_complete_personal_workflow"
    );
    expect(migration).toContain("from public, anon, authenticated");
    expect(migration).toContain("grant execute on function public.klyx_complete_personal_workflow");
    expect(migration).toContain("to service_role");
  });

  it("exposes a server-only typed repository completion boundary", () => {
    expect(repository).toContain(
      'supabaseAdmin.rpc(\n    "klyx_complete_personal_workflow"'
    );
    expect(repository).toContain("assertPersonalMissionVerificationEvidence");
    expect(repository).toContain('params.workflow.currentStep !== "verification"');
    expect(evidence).toContain('verifier: "klyx_server"');
    expect(evidence).toContain('"klyx_internal_provider_search" as const');
    expect(evidence).toContain("resultFingerprint: string");
  });
});
