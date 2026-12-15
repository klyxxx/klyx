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

The current personal-mission workflow remains a partial foundation. It persists and resumes intent, comprehension and plans. A separate v1 proposal validator now represents ordered capability plans with typed source references, but it is not yet persisted or dispatched.


### Versioned proposal contract — implemented, not dispatched

`lib/brain/orchestrator/mission-plan.ts` now validates the v1 ordered mission-plan shape. The capability registry declares named input/output value types (`text`, `reference`, `reference_list`, `structured`); step inputs are references to the objective, a declared constraint, or a declared output from a prior dependency, and the validator checks the source/target type match. The validator rejects unknown capabilities, undeclared input/output keys, type mismatches, non-topological dependencies and model-supplied authority fields.

This is a pure proposal validator only. It does not persist plans, grant permissions, authorize spend, or enqueue jobs. Planned capabilities remain non-executable. The generic typed dispatcher and independent result verification remain future work.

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
- `mission.workflow.find_latest_active` → fixed handler `workflow.repository.find_latest_active`.

Currently planned and non-executable:
- web search/open and result comparison;
- document drafting;
- external content publication;
- financial payment execution.

Planned entries have no handler. Unknown IDs, planned entries and missing principal-account/profile identity fail closed. The workflow repository continues to enforce data ownership. Fine-grained scopes, generic job dispatch, provider-cost enforcement, entitlement/quota checks and generic artifact verification are not yet integrated. The 24-hour tool-access commercial idea remains unpriced and unvalidated.

## 6. Execution pipeline

Implementation status: the workflow repository is connected through the fixed capability handlers above. A generic `ops_durable_jobs` capability dispatcher, result-artifact pipeline and external evidence verifier are still future work. Reuse the existing durable-job authority; do not create another queue.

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
- Current partial delivery: fixed workflow repository operations are now bound through the typed capability registry. Universal memory access remains to be implemented.

### C. Universal capability/execution substrate
- [x] Define the initial registry contract and server-side handler allowlist.
- [x] Bind workflow create/resume and active-workflow lookup through fixed handlers.
- [x] Define and validate a structured ordered mission plan with typed capability inputs and dependencies.
- [ ] Connect generic capability actions to the existing `ops_durable_jobs` queue.
- [ ] Add generic artifact storage and independent verification receipts.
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
- No production migration, deployment or Stripe LIVE operation without explicit authorization.
