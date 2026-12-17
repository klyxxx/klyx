import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

function read(path: string): string {
  return readFileSync(join(process.cwd(), path), "utf8").replace(/\r\n/g, "\n");
}

const migration = read(
  "supabase/migrations/20261215100000_klyx_mission_capability_dispatcher.sql"
);
const researchMigration = read(
  "supabase/migrations/20261216153000_klyx_web_research_worker.sql"
);
const artifactMigration = read(
  "supabase/migrations/20261217110000_klyx_mission_artifact_store.sql"
);
const artifactStore = read("lib/brain/research/mission-artifact-store.ts");
const artifactVerification = read("lib/brain/research/mission-artifact-verification.ts");
const runtime = read("lib/brain/orchestrator/mission-plan-runtime.ts");
const worker = read("lib/mission-runtime-worker-server.ts");
const route = read("app/api/ops/mission-runtime-tick/route.ts");
const researchRoute = read("app/api/brain/mission-research/route.ts");
const researchAdapter = read("lib/brain/research/openai-web-search.ts");
const assistantThread = read("app/components/assistant/AssistantThread.tsx");
const assistantTurns = read("app/components/assistant/AssistantTurns.tsx");
const registry = read("lib/brain/capabilities/registry.ts");
const durableJobs = read("lib/durable-jobs-server.ts");

describe("KLYX universal mission capability dispatcher", () => {
  it("persists plans and actions in the existing workflow authority", () => {
    expect(migration).toContain(
      "create or replace function public.klyx_persist_universal_mission_plan"
    );
    expect(migration).toContain(
      "insert into public.klyx_workflow_steps"
    );
    expect(migration).toContain(
      "insert into public.klyx_workflow_events"
    );
    expect(migration).toContain(
      "create or replace function public.klyx_enqueue_mission_capability_job"
    );
    expect(migration).toContain(
      "insert into public.klyx_workflow_actions"
    );
    expect(migration).not.toContain(
      "create table if not exists public.klyx_mission_plans"
    );
    expect(migration).not.toContain(
      "create table if not exists public.ops_mission_jobs"
    );
  });

  it("persists the action before atomically enqueueing the canonical durable job", () => {
    const start = migration.indexOf(
      "create or replace function public.klyx_enqueue_mission_capability_job"
    );
    const end = migration.indexOf(
      "alter function public.klyx_enqueue_mission_capability_job",
      start
    );
    const functionBody = migration.slice(start, end);

    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(functionBody.indexOf("insert into public.klyx_workflow_actions")).toBeLessThan(
      functionBody.indexOf("public.klyx_enqueue_durable_job")
    );
    expect(functionBody).toContain(
      "on conflict (workflow_id, idempotency_key) do nothing"
    );
    expect(functionBody).toContain(
      "p_job_type => 'mission_capability_execution'"
    );
    expect(functionBody).toContain(
      "p_payload => jsonb_build_object('workflowActionId', v_action_id)"
    );
    expect(functionBody).toContain(
      "p_failure_domain_key => p_workflow_id::text"
    );
  });

  it("binds plan persistence and job enqueue to account, profile and workflow version", () => {
    expect(migration).toContain("p_account_id");
    expect(migration).toContain("p_profile_id");
    expect(migration).toContain("p_expected_version");
    expect(migration).toContain("p_expected_workflow_version");
    expect(migration).toContain("KLYX_WORKFLOW_VERSION_CONFLICT");
    expect(migration).toContain(
      "KLYX_WORKFLOW_PROFILE_ACCOUNT_MISMATCH"
    );
    expect(runtime).toContain("canonicalizeKlyxMissionPlan");
    expect(runtime).toContain("mission-capability:");
    expect(runtime).toContain("klyx_persist_universal_mission_plan");
    expect(runtime).toContain("klyx_enqueue_mission_capability_job");
    expect(runtime).toContain("assertKlyxOpenAiWebResearchConfigured");
    expect(runtime).toContain("confirmationGranted: input.confirmationGranted === true");
    expect(runtime).toContain("p_confirmation_granted: input.confirmationGranted === true");
  });

  it("allows only fixed read-only mission handlers and binds research confirmation server-side", () => {
    expect(registry).toContain(
      'durableWorkerKey: "mission.workflow.find_latest_active.v1"'
    );
    expect(registry).toContain(
      'durableWorkerKey: "research.web.search.v1"'
    );
    expect(researchMigration).toContain("'research.web.search'");
    expect(researchMigration).toContain("'research.web.search.v1'");
    expect(researchMigration).toContain("p_confirmation_granted is distinct from");
    expect(researchMigration).toContain("v_action.requires_confirmation is distinct from p_confirmation_granted");
    expect(researchMigration).toContain("insert into public.klyx_workflow_confirmations");
    expect(researchMigration).toContain("decided_by_profile_id");
    expect(researchMigration).toContain("KLYX_MISSION_CAPABILITY_CONFIRMATION_RECORD_INVALID");
    expect(worker).toContain('from("klyx_workflow_confirmations")');
    expect(worker).toContain("KLYX_MISSION_WORKER_CONFIRMATION_RECORD_INVALID");
    expect(researchMigration).toContain(
      "when p_capability_id = 'research.web.search' then 1"
    );
    expect(worker).toContain(
      'case "mission.workflow.find_latest_active.v1"'
    );
    expect(worker).toContain(
      'case "research.web.search.v1"'
    );
    expect(worker).toContain("authorization?.confirmationGranted !== true");
    expect(worker).toContain("workflow.context?.missionObjective");
    expect(worker).toContain("executeKlyxOpenAiWebSearch");
    expect(worker).not.toContain("eval(");
    expect(worker).not.toContain("new Function(");
    expect(worker).not.toContain("import(");
  });

  it("uses the only durable queue with leases, retries, DLQ and server RPC boundaries", () => {
    expect(worker).toContain("claimKlyxDurableJobs");
    expect(worker).toContain("completeKlyxDurableJob");
    expect(worker).toContain("failKlyxDurableJob");
    expect(durableJobs).toContain('"klyx_claim_durable_jobs"');
    expect(durableJobs).toContain('"klyx_complete_durable_job"');
    expect(durableJobs).toContain('"klyx_fail_durable_job"');
    expect(worker).toContain('from("ops_durable_jobs")');
    expect(worker).toContain('from("klyx_workflow_actions")');
    expect(worker).toContain('from("klyx_workflows")');
    expect(worker).toContain('from("klyx_workflow_steps")');
    expect(worker).not.toContain("stripe.");
  });

  it("persists a server-generated result fingerprint before acknowledging job success", () => {
    expect(worker).toContain("resultFingerprint: outputFingerprint");
    expect(worker).toContain("resultRef");
    expect(worker).toContain("verification: definition.verification");
    expect(worker).toContain('status: "executed"');
    expect(worker).toContain("completeKlyxDurableJob");
    expect(worker).toContain("KLYX_MISSION_WORKER_WORKFLOW_VERSION_CONFLICT");
  });

  it("keeps the mission scheduler disabled by default and stores the token only in Vault", () => {
    expect(migration).toContain(
      "create table if not exists public.ops_mission_runtime_scheduler"
    );
    expect(migration).toContain("enabled boolean not null default false");
    expect(migration).toContain("'mission_runtime_tick',\n  false");
    expect(migration).toContain("vault.decrypted_secrets");
    expect(migration).toContain("klyx_mission_scheduler_token");
    expect(migration).toContain("net.http_post");
    expect(migration).toContain("'klyx-mission-runtime-tick'");
    expect(migration).toContain("token_sha256");
    expect(migration).not.toMatch(/Bearer\s+[A-Za-z0-9_-]{32,}/);
  });

  it("exposes only a POST-only bearer-hash protected internal worker route", () => {
    expect(route).toContain("export async function POST");
    expect(route).not.toContain("export async function GET");
    expect(route).toContain("authorizeMissionRuntimeTick");
    expect(worker).toContain("timingSafeEqual");
    expect(worker).toContain("sha256(token)");
    expect(worker).toContain("KLYX_MISSION_WORKER_DISABLED");
  });


  it("exposes research only through an authenticated, explicitly confirmed mission step", () => {
    expect(researchRoute).toContain('export async function POST');
    expect(researchRoute).toContain('body.confirmation !== true');
    expect(researchRoute).toContain('body.stepId');
    expect(researchRoute).toContain('step.capabilityId !== "research.web.search"');
    expect(researchRoute).toContain('getAuthenticatedProfile(request)');
    expect(researchRoute).toContain('.eq("account_id", account.id)');
    expect(researchRoute).toContain('.eq("profile_id", canonicalProfile.id)');
    expect(researchRoute).toContain('confirmationGranted: true');
    expect(researchRoute).toContain('export async function GET');
    expect(researchRoute).toContain('API_RATE_LIMIT_POLICIES.missionResearchExecute');
    expect(researchRoute).toContain('API_RATE_LIMIT_POLICIES.missionResearchStatus');
    expect(researchRoute).toContain('fingerprint(output) !== resultFingerprint');
    expect(researchRoute).toContain('"mission-capability:" + action.id + ":" + resultFingerprint');
    expect(researchRoute).toContain('result.verification !== "source_evidence"');
  });

  it("requires a fresh user confirmation in the UI and displays server-verified sources", () => {
    expect(assistantThread).toContain('window.confirm(');
    expect(assistantThread).toContain('0,01 $ par appel');
    expect(assistantThread).toContain('40 $ / million en sortie');
    expect(assistantThread).toContain('confirmation: true');
    expect(assistantThread).toContain('/api/brain/mission-research');
    expect(assistantThread).toContain('L’empreinte du résultat et la provenance des liens ont été contrôlées');
    expect(assistantThread).toContain('L’exactitude factuelle n’a pas été vérifiée indépendamment.');
    expect(assistantTurns).toContain('Exactitude factuelle non vérifiée indépendamment.');
    expect(assistantTurns).toContain('Lancer la recherche web');
    expect(assistantTurns).toContain('rel="noopener noreferrer"');
  });

  it("keeps web research bounded to one paid provider call and provider-side cost gates", () => {
    expect(researchAdapter).toContain('KLYX_RESEARCH_WEB_SEARCH_ENABLED');
    expect(researchAdapter).toContain('assertKlyxExternalProviderSpendAllowed("openai", env)');
    expect(researchAdapter).toContain('max_tool_calls: 1');
    expect(researchAdapter).toContain('tool_choice: "required"');
    expect(researchAdapter).toContain('max_output_tokens: 700');
    expect(researchAdapter).toContain('search_context_size: "low"');
    expect(researchAdapter).toContain('WEB_SEARCH_TOOL_COST_MICRO_USD');
    expect(researchAdapter).toContain('KLYX_RESEARCH_PROVIDER_NETWORK_OUTCOME_UNKNOWN');
    expect(researchAdapter).toContain('KLYX_RESEARCH_WEB_SEARCH_SOURCES_MISSING');
  });

  it("stores external research as an immutable, profile-scoped, fingerprinted artifact", () => {
    expect(artifactMigration).toContain("create table if not exists public.klyx_mission_artifacts");
    expect(artifactMigration).toContain("create table if not exists public.klyx_mission_artifact_verifications");
    expect(artifactMigration).toContain("alter table public.klyx_mission_artifacts enable row level security");
    expect(artifactMigration).toContain("alter table public.klyx_mission_artifact_verifications enable row level security");
    expect(artifactMigration).toContain("revoke all on table public.klyx_mission_artifacts from public, anon, authenticated");
    expect(artifactMigration).toContain("revoke all on table public.klyx_mission_artifact_verifications from public, anon, authenticated");
    expect(artifactMigration).toContain("KLYX_MISSION_ARTIFACT_IMMUTABLE");
    expect(artifactMigration).toContain("canonical_content");
    expect(artifactMigration).toContain("content_sha256");
    expect(artifactMigration).toContain("'mission_standard_90d_v1'");
    expect(artifactMigration).toContain("interval '90 days'");
    expect(artifactMigration).toContain("mission_artifact_created");
    expect(artifactMigration).toContain("mission_artifact_expired");
    expect(artifactMigration).toContain("klyx_purge_expired_mission_artifacts");
    expect(artifactMigration).toContain("from public, anon, authenticated");
    expect(artifactMigration).toContain("to service_role");
    expect(artifactMigration).not.toContain("create table if not exists public.ops_mission_jobs");
    expect(artifactMigration).not.toContain("create table if not exists public.klyx_mission_plans");
  });

  it("atomically persists the artifact, provenance receipt and action completion", () => {
    expect(artifactMigration).toContain("klyx_persist_mission_artifact_and_complete_action");
    expect(artifactMigration).toContain("v_action.status not in ('executing', 'executed')");
    expect(artifactMigration).toContain("p_content_canonical::jsonb is distinct from p_content");
    expect(artifactMigration).toContain("p_output_canonical::jsonb is distinct from p_action_result->'output'");
    expect(artifactMigration).toContain("p_action_result->'output'->>'artifactRef'");
    expect(artifactMigration).toContain("insert into public.klyx_mission_artifact_verifications");
    expect(artifactMigration).toContain("update public.klyx_workflow_actions");
    expect(artifactMigration).toContain("insert into public.klyx_workflow_events");
    expect(artifactStore).toContain("klyx_persist_mission_artifact_and_complete_action");
    expect(artifactStore).toContain("verifyKlyxResearchArtifactContent");
    expect(artifactVerification).toContain("factualAccuracy: \"not_assessed\"");
    expect(worker).toContain("persistKlyxMissionResearchArtifact");
    expect(worker).toContain("assertKlyxMissionResearchArtifactForAction");
    expect(worker).not.toContain("actionResult: storedResult");
    expect(researchRoute).toContain("loadKlyxMissionResearchArtifact");
    expect(researchRoute).toContain("artifact.contentSha256 !== contentSha256");
  });

  it("does not claim that URL provenance or a SHA-256 receipt independently proves factual accuracy", () => {
    expect(artifactVerification).toContain("factualAccuracy: \"not_assessed\"");
    expect(artifactMigration).toContain("factual_accuracy");
    expect(assistantTurns).toContain("Exactitude factuelle non vérifiée indépendamment.");
  });

  it("does not grant browser access or activate production work during migration", () => {
    expect(migration).toContain(
      "revoke all on function public.klyx_enqueue_mission_capability_job"
    );
    expect(migration).toContain(
      "from public, anon, authenticated"
    );
    expect(migration).toContain("grant execute on function");
    expect(migration).toContain("to service_role");
    expect(migration).toContain("values (\n  'mission_runtime_tick',\n  false");
    expect(migration).not.toContain("update public.ops_mission_runtime_scheduler");
    expect(migration).not.toContain("stripe_live");
  });
  it("supports idempotent plan persistence replay at the already-advanced workflow version", () => {
    const persistFunction = migration.slice(
      migration.indexOf("create or replace function public.klyx_persist_universal_mission_plan"),
      migration.indexOf("alter function public.klyx_persist_universal_mission_plan")
    );

    expect(persistFunction).toContain("if v_workflow.current_step = 'plan' then");
    expect(persistFunction).toContain(
      "v_workflow.version in (p_expected_version, p_expected_version + 1)"
    );
    expect(persistFunction).toContain(
      "s.metadata->>'planFingerprint' = p_plan_fingerprint"
    );
    expect(persistFunction).toContain(
      "raise exception 'KLYX_WORKFLOW_VERSION_CONFLICT'"
    );
  });

});
