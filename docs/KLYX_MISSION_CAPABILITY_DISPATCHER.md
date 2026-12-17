# KLYX — Mission capability dispatcher

## Scope

The dispatcher reuses the existing workflow records, action records and PostgreSQL `ops_durable_jobs` queue. It does not create another mission table, job queue or workflow authority.

## Durable worker allowlist

Two fixed, read-only workers are enabled:

- `mission.workflow.find_latest_active.v1` — reads the latest active workflow within the authenticated principal-account/profile and conversation scope.
- `research.web.search.v1` — performs one bounded OpenAI Responses `web_search` call for the objective already persisted on the personal mission.

Research requires a fresh explicit confirmation for the exact mission plan step. The server verifies the account, profile, workflow version, plan fingerprint, source binding and `klyx_workflow_confirmations` row. The enqueue RPC persists the action, confirmation and durable job in the same SQL transaction. A research job has one attempt only: an ambiguous provider outcome must not trigger a second paid search.

Unknown capabilities, planned capabilities, wrong profile/account scope, missing confirmations and unsupported dependencies fail closed. Handler selection is a fixed server-side switch; model output never supplies an import path or executable code.

## Research artifact persistence

`research.web.search` stores its report in `public.klyx_mission_artifacts`, not in the workflow-action JSON. Each row is scoped to the principal account, profile, workflow and action, with a canonical JSON representation, SHA-256 fingerprint, schema version and fixed `mission_standard_90d_v1` expiry policy.

`public.klyx_mission_artifact_verifications` stores an immutable, versioned verifier receipt. `klyx_persist_mission_artifact_and_complete_action` atomically persists the artifact, receipt, audit event and compact workflow-action result reference. The action result contains `artifactRef`, `artifactType` and `contentSha256`; it does not duplicate the research report.

The v1 verifier `klyx.web_source_provenance.v1` checks HTTP(S) source URLs, rejects credentials and local hosts, checks domain/URL consistency, duplicate sources, retrieval timestamps, token usage, the single web-search call and the cost receipt. Reads verify canonical content, SHA-256 and the stored receipt with account/profile/workflow/action predicates.

Important: `verdict=passed` means source provenance and content integrity checks passed. `factualAccuracy=not_assessed` remains explicit. The verifier does not establish that each cited page independently supports every statement in the generated summary.

Expired artifacts are hidden from reads after `expires_at`. The bounded service-role RPC `klyx_purge_expired_mission_artifacts` appends an immutable workflow event and deletes expired content in batches. The purge RPC is not scheduled yet.

## Worker scheduling and activation

- Internal endpoint: `POST /api/ops/mission-runtime-tick`.
- Authentication: bearer token whose SHA-256 hash is stored in `ops_mission_runtime_scheduler`.
- Raw `klyx_mission_scheduler_token` belongs only in Supabase Vault.
- Supabase cron invokes the endpoint only when the scheduler row is explicitly enabled and the Vault secret exists.
- The migration creates the scheduler with `enabled=false`.

The research feature flag is absent by default and the external-cost governor defaults to zero mode. The OpenAI provider spend cap, durable shared usage ledger, migration review and scheduler activation must be completed before any paid research is enabled. No production migration, worker activation or provider request has been performed in this tranche.

## Remaining boundaries

- No durable principal-account cost ledger or shared budget reservation exists yet.
- No independent factual verifier exists; provenance and checksums are not factual proof.
- Artifact purge has an explicit RPC but no schedule or production activation.
- Entitlements, quotas, budget reservations and Human Operations escalation for disputed research are not yet integrated.
- The worker does not transition missions to completion; proof-gated workflow completion remains authoritative.

Do not enable `KLYX_RESEARCH_WEB_SEARCH_ENABLED`, guarded external spend or the mission scheduler until the exact release SHA is certified, the migration is reviewed, hard provider-side spend limits and durable account-level cost controls are active, and explicit release authorization is given.
