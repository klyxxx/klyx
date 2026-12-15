# KLYX — Mission capability dispatcher

## Scope of this tranche

This tranche establishes the first durable execution path for universal mission plans. It reuses the existing workflow records, action records and PostgreSQL durable-job queue. It does not add a second workflow engine, mission table or job queue.

## Plan persistence

- \`validateKlyxMissionPlan\` normalizes and validates a bounded v1 plan.
- \`canonicalizeKlyxMissionPlan\` supplies stable JSON for its SHA-256 fingerprint.
- \`klyx_persist_universal_mission_plan\` moves the personal workflow from \`comprehension\` to \`plan\` and stores the plan in \`klyx_workflow_steps.metadata\`.
- The append-only workflow event stores the fingerprint and step count, not a second copy of user content.
- The RPC binds the operation to the authenticated account, profile and expected workflow version.

## Action persistence and enqueue

\`klyx_enqueue_mission_capability_job\` is one SQL transaction:

1. Locks and validates the personal workflow and expected version.
2. Loads the persisted plan-step record and checks the selected step/capability.
3. Creates or reuses the unique \`klyx_workflow_actions\` record with server authorization context.
4. Calls \`klyx_enqueue_durable_job\` with the action ID as the only job payload reference.

The action and queue use the same stable idempotency key. A conflicting replay fails closed. The queue retains its existing at-least-once semantics, lease fencing, capped retries, operation audit and DLQ.

## Current worker allowlist

Only one durable worker is active:

- \`mission.workflow.find_latest_active.v1\` — read-only lookup of the latest active workflow for the same principal account/profile and conversation context.

It requires no external permission scope or confirmation. The worker revalidates the action, workflow ownership/version, stored plan fingerprint and exact capability registration. It persists a SHA-256-fingerprinted \`workflow_snapshot\` result receipt before acknowledging the durable job.

All other capabilities remain non-dispatchable, including web research, provider search, comparison, document creation, publication, payment and workflow creation. No dynamic imports, model-supplied handler names or arbitrary execution are permitted.

## Worker scheduling and activation

- Internal endpoint: \`POST /api/ops/mission-runtime-tick\`.
- Authentication: bearer token whose SHA-256 hash is stored in \`ops_mission_runtime_scheduler\`.
- The raw \`klyx_mission_scheduler_token\` belongs only in Supabase Vault.
- Supabase cron invokes the endpoint once per minute only when the scheduler row is explicitly enabled and the Vault secret exists.
- The migration inserts the scheduler with \`enabled=false\`.

The migration is part of this PR only. It has not been applied to production, no Vault token has been created, and no production job is running from this tranche.

## Conversation integration

The personal-task conversation route now:

1. Resolves the authenticated account/profile workflow before asking the existing cost-gated LLM provider for a structured proposal.
2. Reads the original objective from the account/profile-scoped workflow context (falling back to recent conversation history only when absent), then replaces the model's objective with that authoritative value.
3. Validates the closed proposal envelope and the v1 mission plan on the server.
4. Persists a ready plan only at the comprehension workflow step, using the existing plan-step record and fingerprint.
5. Reloads and verifies an existing plan on subsequent turns rather than silently creating a competing plan.
6. Returns a safe projection to AssistantThread, with unimplemented capabilities marked « À intégrer ».

This path never enqueues mission_capability_execution and never invokes the worker. If the external LLM provider is disabled or its structured response fails validation, KLYX does not persist a plan. The conversation remains a proposal/clarification surface, not an execution authority.

## Known boundaries

- Plan persistence and one read-only durable worker are implemented; the full generic executor is not.
- Entitlements, quotas, budget reservations and provider-cost metering are not yet enforced for future paid/external capabilities.
- Generic external artifacts and independent web-source verification are not yet implemented.
- This worker does not transition a mission to execution or closure. Personal mission closure continues to require the existing proof-gated completion RPC.
- Do not enable the scheduler before the migration, exact deployment, Vault token setup, observability and worker certification are reviewed.
