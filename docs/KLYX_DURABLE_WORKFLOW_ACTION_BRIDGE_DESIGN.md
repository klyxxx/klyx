# Durable Workflow Action Bridge — Design

Status: phase 1 implementation is on `feat/durable-workflow-action-bridge` and tracked in PR #1002. It is not deployed; the migration has not been applied to production. Worker activation remains disabled by default.

## Objective

Connect the canonical assistant workflow action lifecycle to the existing PostgreSQL durable-job queue without introducing a second business source of truth.

## Canonical ownership

- `klyx_workflows` owns mission/workflow state and optimistic version.
- `klyx_workflow_actions` owns proposed action, risk class, confirmation requirement, authorization, execution status, result and error.
- `ops_durable_jobs` owns scheduling, leases, bounded retries and dead-letter state only.
- The worker registry owns the mapping from an allow-listed action type to a server-side executor.
- External systems remain authoritative for their own effects; KLYX stores references/receipts and verifies outcomes.

Do not duplicate workflow facts or canonical action payloads into the queue. Queue payloads should contain stable references only.

## Transactional dispatch contract

Add a narrowly scoped SECURITY DEFINER RPC, callable only by `service_role`, that:

1. Locks the target action and its workflow row.
2. Verifies account/workflow/action ownership and that the workflow is in a dispatchable state.
3. Verifies the action is `authorized`, `executor = 'server'`, not cancelled/blocked, and that any required confirmation has an approved decision by an allowed principal.
4. Validates the action type against a server-owned allow-list; never accepts a caller-supplied arbitrary job type.
5. Changes action state to `executing` with a guarded update.
6. Calls `klyx_enqueue_durable_job` inside the same PostgreSQL transaction using:
   - job type: `orchestration.action`
   - idempotency key: stable action UUID, namespaced (for example `workflow-action:<action_id>`)
   - payload: `{ workflow_id, action_id }` only
   - account and domain references from the locked canonical rows.
7. Returns action ID, job ID, job status and whether the job was newly created.

If enqueue fails, the entire transaction rolls back, including the action state change. Repeated calls return the same job for the same action and reject a conflicting fingerprint.

Do not call the existing enqueue RPC over HTTP from application code between separate transactions. The SQL function should call it directly so PostgreSQL transaction atomicity is preserved.

## Worker contract

A generic worker claims only `orchestration.action` jobs and then:

1. Parses and validates the reference-only payload.
2. Reloads action and workflow from canonical tables.
3. Confirms action is still `executing`, authorized, server-executable, and associated with the expected account/workflow.
4. Resolves an executor from a closed server-side registry. Unknown action types fail closed and enter review/DLQ according to policy.
5. Uses the action ID as the downstream idempotency/correlation key wherever the external provider supports it.
6. Checks for an existing effect receipt before retrying an ambiguous external operation.
7. Never treats a timeout as proof of failure or success. Unknown external state moves the action to human review and prevents unsafe blind replay.
8. Persists a minimal result reference/receipt and action state transition through a guarded server-side operation.
9. Completes the durable job only after the domain result is persisted and verifiable.

The worker must not accept executable code, arbitrary URLs, SQL, or unrestricted provider names from the queue payload.

## State mapping

| Workflow action | Durable job | Required behavior |
|---|---|---|
| proposed / awaiting_confirmation | no job | Await authorization |
| authorized | no job until transactional dispatch | Dispatch only after policy checks |
| executing | queued / running / retry_wait | Recoverable execution |
| executed | succeeded | Persisted result/receipt required |
| blocked / cancelled | no active job | Never execute |
| failed | dead_lettered or explicit permanent failure | Preserve error code and review path |

A succeeded queue job with no durable action receipt is an inconsistency, not success. A running/queued job whose action is no longer executable must be safely cancelled or moved to review using a fenced transition.

## Recovery and reconciliation

Add a periodic reconciler for:
- authorized actions with no corresponding job;
- executing actions whose job is missing;
- succeeded jobs whose action has no persisted result/receipt;
- jobs whose action was cancelled or blocked;
- expired leases and DLQ entries.

Recovery must be idempotent and fenced by action/job IDs and lease tokens. It must not automatically redrive uncertain financial, booking, payment-capture, refund or settlement effects.

## Security requirements

- RLS remains enabled; direct table privileges remain revoked from `anon` and `authenticated`.
- New SECURITY DEFINER functions set a fixed `search_path`, have a non-login owner, revoke execute from `public`, `anon`, and `authenticated`, and grant execute only to `service_role`.
- Every lookup and mutation is scoped by workflow, action and account IDs.
- Sensitive actions require an approved confirmation record; assistant output alone is never authorization.
- Do not put secrets, raw exception messages, personal documents or full canonical inputs in queue payloads.

## Required tests before rollout

### SQL transaction tests
- enqueue failure rolls back action state update;
- duplicate dispatch produces one job;
- same idempotency key with a different fingerprint is rejected;
- wrong account/workflow/action combination is rejected;
- unapproved sensitive action is rejected;
- non-server executor and unknown action type are rejected;
- concurrent dispatch attempts result in one logical job.

### Worker and recovery tests
- duplicate delivery does not duplicate external effects;
- worker crash before effect, during effect, and after effect but before receipt persistence;
- expired lease and stale lease token are rejected;
- timeout/unknown external state enters review rather than blind replay;
- succeeded job without receipt is detected;
- cancelled action is never executed;
- retry exhaustion moves to DLQ with a stable error code.

### Integration and release gates
- Run migration tests against an ephemeral Supabase/PostgreSQL database, not production.
- Run targeted unit/integration tests, then `npm test`, `npx tsc --noEmit --pretty false`, and `npm run build`.
- Exercise the real worker path in a non-production environment with fake external providers.
- Review migration privileges and SQL function definitions before merge.
- Roll out behind a server-side feature flag; initially enable only a harmless read-only action type.
- Do not enable payments, refunds, booking creation, settlement or other irreversible effects in the first rollout.

## Rollout and rollback

1. Add schema/RPC additively; do not rename or delete existing tables/functions.
2. Deploy worker support disabled.
3. Verify enqueue/claim/lease/receipt behavior in staging.
4. Enable one read-only action type for internal accounts.
5. Expand only after metrics and failure drills pass.
6. Rollback by disabling dispatch and worker claim for this job type. Preserve queued jobs and audit records; do not delete them.

## Explicit non-goals

- Replacing the existing workflow schema.
- Migrating every action type at once.
- Claiming exactly-once execution. The system is at-least-once with idempotency and reconciliation.
- Automatically redriving financial or irreversible operations.
- Deleting legacy orchestration code before all callers and persisted records are migrated and measured.


## Phase 1 implementation boundary

The current branch implements the authenticated user-confirmation record, transactional dispatch RPC, action/job link, receipt persistence, DLQ failure transition, authenticated dispatch endpoint, and a protected worker tick endpoint.

The executable registry intentionally contains only:
- `search_market`
- `compute_matching`

Both call the existing provider-search core with a strict, validated filter object. Queue payloads contain only `workflow_id` and `action_id`; the worker reloads the canonical input from `klyx_workflow_actions`. Stored receipts omit first name, last name, and avatar URL.

`generate_quote` is excluded. The current quote creation endpoint inserts a row into `service_quotes`, so it is not treated as a read-only search action. Its policy now requires explicit confirmation and has no worker executor until its exact product semantics and compensation path are defined.

The worker tick is exposed at `POST /api/ops/workflow-action-worker-tick`. It requires:
- `KLYX_WORKFLOW_ACTION_WORKER_ENABLED=1`;
- `KLYX_WORKFLOW_ACTION_WORKER_TOKEN` with at least 32 characters;
- a deployed Vercel commit SHA.

No cron schedule is enabled by this PR. No production secrets, database migration, deployment, or worker activation have been configured.
