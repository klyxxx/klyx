# KLYX — Universal Assistant Architecture

Status: target technical architecture; product direction is governed by `docs/KLYX_PRODUCT_CHARTER.md`  
Branch: `feat/unified-mission-platform-foundation`

## 1. Product contract

This architecture implements the product direction defined in [KLYX Product Charter](../KLYX_PRODUCT_CHARTER.md). The charter is normative for product decisions; this file is normative for technical architecture.


KLYX is a universal assistant that helps a person accomplish everyday tasks. The primary interface is a conversation, not a provider catalogue or marketplace dashboard.

Input: a natural-language objective plus context, preferences and constraints.  
Output: a persisted mission with a clear plan, authorized actions, verified results and a resumable history.

The lifecycle is:

1. **Understand** — identify the desired outcome, context, constraints and missing information.
2. **Plan** — produce an ordered plan with dependencies, risks and expected cost.
3. **Select** — choose typed capabilities from a server-side allowlist.
4. **Authorize** — check principal-account/profile permissions, entitlements, budget and confirmation requirements.
5. **Execute** — dispatch typed jobs through the existing durable-job authority.
6. **Verify** — validate external effects and persist result artifacts/evidence.
7. **Resume** — make the mission available across web, mobile and future desktop clients.

The LLM may interpret and propose. It cannot grant permissions, charge money, dispatch arbitrary code or certify its own success.

## 2. Retiring the marketplace-first product

The provider marketplace, client/provider role split, booking and service-delivery journeys are legacy product domains. They are not the new product's identity or default UX.

Migration policy:
- remove marketplace-specific public messaging and role selection first;
- keep existing service/provider/booking endpoints behind explicit capabilities while useful;
- preserve historical profiles and financial records;
- audit consumers before disabling a route or changing a data contract;
- only remove legacy tables or code after a reviewed migration, backup and proof that no active workflow depends on them.

The assistant may still use provider search, booking, or payment capabilities when the user's goal requires them. Such capabilities must be selected by the orchestrator and obey their own trust, permission, booking and financial boundaries.

## 3. Existing authorities — reuse, do not duplicate

| Concern | Existing authority |
|---|---|
| Identity and profiles | Supabase Auth, accounts and profiles |
| Conversation | Existing brain conversation/message services |
| Memory/preferences | `user_preferences` and existing consent-aware memory services; the current richer context loader remains client/service-specific and is not yet suitable for universal personal missions |
| Mission/workflow state | `klyx_workflows`, `klyx_workflow_steps`, `klyx_workflow_events` |
| Durable execution | `ops_durable_jobs` |
| Operational event/audit | `ops_events`, Human Operations, incident engine |
| Financial records | Canonical KLYX ledger and existing Stripe integration |
| Web client | Next.js application and PWA |
| Mobile client | Expo / React Native application |
| Desktop | Native Windows/macOS application not yet present |

Do not create a second queue, ledger, identity provider, memory store or backend.

Implementation distinction:
- `lib/brain/orchestrator/repository.ts` is the Supabase RPC-backed workflow repository.
- `lib/durable-orchestration-engine.ts` is a deterministic engine whose certification uses in-memory adapters; it is not the production Supabase repository.

## 4. Mission model

A mission is distinct from a booking, provider request or payment.

The conceptual contract includes:
- principal `accountId` and active `profileId`, both required in authorization context;
- immutable objective and normalized constraints;
- status and monotonic version;
- ordered steps and dependencies;
- selected capability IDs and typed input references;
- risk class, permission scope and confirmation state;
- budget/entitlement reservation where applicable;
- output artifact references and verification receipts;
- stable idempotency keys and timestamps.

Suggested user-facing states:
`draft`, `needs_input`, `awaiting_approval`, `queued`, `running`, `verifying`, `completed`, `partial`, `blocked`, `failed`, `cancelled`.

Do not create a second mission table until an audit demonstrates that the existing workflow schema cannot safely represent the contract. Extend the existing workflow authority or add a clearly justified versioned extension.

The current personal-mission workflow remains a partial foundation. It persists and resumes intent and comprehension. The v1 plan is persisted as metadata on the existing `klyx_workflow_steps` plan record, with a SHA-256 fingerprint; no second mission table is introduced.


### Versioned mission plan and durable dispatch — first slice implemented

`lib/brain/orchestrator/mission-plan.ts` validates the v1 ordered mission-plan shape. The capability registry declares named input/output value types (`text`, `reference`, `reference_list`, `structured`); step inputs are references to the objective, a declared constraint, or a declared output from a prior dependency. The validator rejects unknown capabilities, undeclared input/output keys, type mismatches, non-topological dependencies and model-supplied authority fields. `canonicalizeKlyxMissionPlan` supplies stable JSON for SHA-256 fingerprints.

`lib/brain/orchestrator/mission-plan-runtime.ts` persists the normalized plan by advancing the existing personal workflow into its `plan` step and writing the payload to `klyx_workflow_steps.metadata`. It then resolves a selected step against the persisted plan and registry. Unsupported capabilities, steps with unresolved dependencies/inputs, non-read-only effects and capabilities without an explicit durable worker are rejected.

The new SQL RPC `klyx_enqueue_mission_capability_job` persists a server-authorized read-only action in `klyx_workflow_actions`, then calls the canonical `klyx_enqueue_durable_job` in the same SQL transaction. Queue payloads contain only the workflow-action reference. Account, profile, workflow version, plan step, fingerprint and idempotency key are bound in the action and queue scope.

Two fixed durable workers are now implemented in `lib/mission-runtime-worker-server.ts`: `mission.workflow.find_latest_active.v1` and `research.web.search.v1`. The latter accepts only the objective stored on the authenticated mission, requires an explicit per-mission confirmation, performs one bounded OpenAI Responses `web_search` call and uses a single durable-job attempt. Queue leases, fencing and DLQ remain owned by `ops_durable_jobs`.

The research result is persisted as a separate `klyx_mission_artifacts` row, scoped to principal account, profile, workflow and workflow action. The action stores a compact artifact reference and fingerprint rather than duplicating the report. An atomic SECURITY DEFINER RPC persists the artifact, its immutable provenance receipt and the completed action together. Canonical JSON and SHA-256 are checked on write and read; browser access is revoked. Artifacts expire under the fixed `mission_standard_90d_v1` policy. A bounded purge RPC exists but is not scheduled.

The verifier `klyx.web_source_provenance.v1` checks source URL schemes/hosts, credentials, domain matching, uniqueness, retrieval timestamps, payload integrity and the OpenAI usage/cost receipt. Its verdict `passed` means provenance/integrity checks passed; `factualAccuracy` is `not_assessed`. Independent factual verification is not implemented. The status route reloads the artifact using account/profile/workflow/action predicates and verifies both the artifact fingerprint and receipt before returning it.

The internal worker route is POST-only and bearer-hash authenticated. Its `ops_mission_runtime_scheduler` uses a Vault-only raw token and remains disabled by default. The migration is proposed in this PR only; it has not been applied to production. No external research, paid provider call or deployment has been run in production.

### Conversation integration — implemented

app/api/brain/converse/route.ts resolves the authenticated personal workflow before requesting a proposal. generateKlyxPersonalMissionTurn asks the existing cost-gated LLM provider for a bounded JSON proposal. parseKlyxPersonalMissionProposal validates the envelope and replaces the proposed objective with the first user objective from the personal-task conversation history; the plan validator then checks capability IDs, schemas, types and dependencies.

A ready, valid plan is persisted only while the personal workflow is at comprehension. Later turns reload the current plan and verify its fingerprint instead of generating a competing replacement. The assistant thread displays the persisted objective, constraints and expected outcomes, marking only the single bounded worker capability as integrated and other capabilities as planned. When the LLM is unavailable or returns invalid data, the route does not persist a plan.

The conversation route does not enqueue a job or invoke the worker. It records a proposal only; the worker scheduler remains disabled by default. No external operation or payment is started by this integration.

## 5. Capability registry

A capability is a typed, bounded operation the assistant can select. It is not arbitrary code and not necessarily a marketplace service.

Every capability registration must define:
- stable ID and version;
- domain and declared input/output schemas;
- handler reference from a fixed server-side allowlist;
- read/write/irreversible effect classification;
- required permission scopes and confirmation policy;
- supported account/profile scope;
- pricing/usage unit, expected provider cost and hard budget ceiling;
- idempotency and retry policy;
- evidence required for verification;
- timeout, rate limit, fallback and human-escalation behavior.

The model can suggest a capability ID, but the server validates the registry entry and all parameters. Unknown IDs, missing handlers, unauthorized scopes, expired entitlements and exceeded budgets fail closed.

### Current implementation boundary

The typed catalogue is implemented in `lib/brain/capabilities/registry.ts` and wired into `lib/brain/orchestrator/assistant-workflow.ts`.

Currently enabled:
- `mission.workflow.create_or_resume` → fixed handler `workflow.repository.create_or_resume`;
- `mission.workflow.find_latest_active` → fixed handler `workflow.repository.find_latest_active`;
- `research.web.search` → fixed handler `research.openai.web_search`, durable worker `research.web.search.v1`.

Currently planned and non-executable:
- web source opening and result comparison;
- document drafting;
- external content publication;
- financial payment execution.

Web research is read-only and requires an explicit per-mission confirmation. Its server route validates the authenticated account/profile, conversation, persisted plan fingerprint and exact objective-only input. The SQL enqueue RPC stores the confirmation state in the existing workflow action and enqueues the existing `ops_durable_jobs` record atomically. The worker allows exactly one provider attempt, calls OpenAI Responses with one bounded `web_search` tool call, stores source URLs and retrieval time in the action result, and fingerprints the result before acknowledging the job. The status route verifies both the fingerprint and result reference before displaying sources.

The capability is still operationally disabled by default. It requires the dedicated research flag plus the existing guarded OpenAI spend policy, including a real provider-side hard spend cap. The migration does not enable the mission scheduler; the scheduler row remains disabled by default and no Vault token is configured. No production migration, worker activation or external research call has been performed.

Planned entries have no handler. Unknown IDs, planned entries and missing principal-account/profile identity fail closed. The workflow repository continues to enforce data ownership. Research artifacts and provenance receipts are implemented for the v1 web-research result only. Independent factual verification, durable shared provider-cost accounting, principal-account budget reservation and entitlement/quota enforcement remain future work. The 24-hour tool-access commercial idea remains unpriced and unvalidated.

## 6. Execution pipeline

Implementation status: plan persistence and two fixed read-only worker handlers are implemented in code. The workflow lookup produces a fingerprinted snapshot receipt. Web research requires explicit confirmation, revalidates the original mission objective and stores source evidence in the existing action result. The RPC and worker reuse the existing workflow-action and `ops_durable_jobs` authorities. The scheduler remains disabled by default; production migration, Vault token setup and worker activation are not completed. Generic artifact storage, independent factual verification, shared durable spend accounting and broader capability handlers remain future work. Reuse the existing durable-job authority; do not create another queue.

1. Persist the planned action before enqueue.
2. Bind it to principal account, profile, mission version and stable idempotency key.
3. Validate authorization, entitlements, quotas and budget server-side.
4. Require explicit confirmation for sensitive or consequential side effects.
5. Enqueue through `ops_durable_jobs`; use existing leases, fencing, retries and DLQ.
6. Execute through a typed handler with bounded inputs and outputs.
7. Store result artifacts with access control, checksum/fingerprint and retention metadata.
8. Verify the expected outcome independently of the LLM's narrative.
9. Update the workflow only from a server-verified receipt.
10. Escalate ambiguous external effects to Human Operations; never blindly repeat a possibly completed payment, booking or other irreversible effect.

## 7. Economic control plane

Commercial model to implement and validate:
- a free baseline assistant experience with explicit usage limits;
- optional 24-hour access to an individual tool/capability;
- an optional subscription for recurring access to included capabilities;
- principal-account-level billing and entitlement ownership across multiple profiles.

A 24-hour purchase is a time-limited entitlement, not unlimited execution. The server must track activation and expiry, included quotas, per-mission cost, provider usage, maximum spend and any partial result. Do not renew one-time access automatically. Retain completed results under the applicable retention policy when an entitlement expires.

Before setting a price, measure model tokens, provider/API calls, storage, notifications, payment fees and support cost by capability and mission. Use margin and failure/chargeback simulations before commercialization. No production charge or recurring subscription without explicit user action.

## 8. Surfaces and UX

- Web: existing Next.js.
- Mobile: existing Expo/React Native; share the same mission APIs and permissions.
- Desktop: native Windows/macOS client to be evaluated after contracts stabilize.

All surfaces use one identity, memory policy, mission authority, capability registry and economic control plane. A mission started on one surface must be resumable on another.

UX direction:
- central conversation as the primary workspace;
- compact mission plan and status, not a marketplace dashboard;
- two or three meaningful choices at most;
- clear tool activity, approvals, spend and evidence;
- minimal cards and visual noise;
- black/white base with brand blue `#2563EB`; no violet styling.

## 9. Implementation sequence

### A. Retire marketplace-first entry
- Universal public landing and account creation.
- Remove client/provider role selection from new-user onboarding.
- Keep a temporary legacy Auth metadata value only where the existing schema requires it; do not use it as business authorization.
- Update routing/navigation to lead to the assistant.
- Preserve legacy routes/data until every consumer is audited.

### B. Audit and consolidate the brain
- Map intent routing, conversation persistence, memory reads/writes, profile context and workflow transitions.
- Make principal account/profile context explicit at every boundary.
- Separate model planning from deterministic business decisions.
- Add typed objective/constraint contracts and structured clarification.
- Current delivery: fixed workflow repository operations are bound through the typed capability registry. Universal profile memory v1 is also delivered and integrated with personal missions.

### Universal profile memory v1 — implemented

- The implementation extends the existing profile row in public.user_preferences and the append-only public.user_memory_events journal. It does not create another memory table.
- Consent is explicit, profile-scoped, versioned and disabled by default. The current schema stores only preferred_language, response_style, home_city, preferred_currency and preferred_units.
- Free-form notes, household/client-specific data, exact addresses, secrets and arbitrary instruction text are not accepted by the universal contract.
- The server-only adapter filters reads by the authenticated profile. The universal API works for client and provider profiles.
- Preference update, consent state and its audit event are committed in one security-definer RPC transaction. Revocation empties the memory and records the revocation event atomically.
- Usage events record only the names of fields released to the assistant, the surface and schema version; they never copy preference values.
- Personal-mission planning only reads memory when consent is active, the current user message explicitly asks KLYX to reuse preferences, and the LLM provider is enabled. The usage audit is written before the values enter the model request; audit failure blocks the request.
- Memory values are untrusted user data carried in the user message, not system instructions. They cannot confer permissions or execution authority.
- Settings surface: /settings/memory. Legacy client memory remains separate and unchanged.
- The migration is proposed in PR #1003 and will be run in isolated CI. It has not been applied to production.

### C. Universal capability/execution substrate
- [x] Define the initial registry contract and server-side handler allowlist.
- [x] Bind workflow create/resume and active-workflow lookup through fixed handlers.
- [x] Define and validate a structured ordered mission plan with typed capability inputs and dependencies.
- [x] Connect the first read-only capability action to `ops_durable_jobs` through the atomic workflow-action enqueue RPC and fixed server worker.
- [x] Add a fixed read-only web-research worker with explicit confirmation and a single durable attempt.
- [x] Persist web-research content separately with account/profile access control, fingerprints, a 90-day expiry policy and a versioned provenance receipt.
- [ ] Add independent factual verification and a durable shared cost/budget reservation before allowing paid research.
- [ ] Test idempotency, replay, stale worker fencing, account isolation, retries and human review.

### D. Economic control plane
- Account-level plans and entitlements, shared across profiles.
- 24-hour capability access and optional subscriptions.
- Usage meters, quotas, hard budget caps and cost attribution.
- Stripe TEST lifecycle and reconciliation before any LIVE activation.

### E. Cross-device continuity
- Mission APIs shared by web and mobile.
- Background/resume and notifications.
- Native desktop after the contracts are stable.
- Cross-surface contract and E2E tests.

## 10. Acceptance criteria

- A new user creates one universal KLYX account without choosing client/provider.
- The assistant can understand an objective, ask for missing details and persist a plan.
- Every executable operation comes from a known, typed capability.
- Server checks account, profile, permission, entitlement, quota and budget.
- Sensitive actions await explicit confirmation.
- Results are persisted and independently verified before mission closure.
- Duplicate requests are idempotent and stale workers cannot overwrite newer state.
- The same mission and evidence are accessible from web and mobile.
- Historical marketplace/financial data remains accessible until a reviewed retirement process permits removal.
- Tests and CI pass on the exact branch HEAD.

## 11. Explicit non-goals

- No second queue, ledger, identity system, memory store or backend.
- No arbitrary prompt-to-code execution.
- No provider-search handler as the next product milestone.
- No uncontrolled autonomous spending.
- Production migrations and deployments may be performed when needed after the exact HEAD is CI-green, the migration is reviewed, backup/rollback is defined, and post-deploy smoke checks and monitoring are ready. Stripe LIVE remains a separate financial activation gate.
