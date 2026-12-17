<!-- BEGIN:nextjs-agent-rules -->
# Next.js repository rules

This repository uses a version with breaking changes. Before writing Next.js code, read the matching guide under `node_modules/next/dist/docs/` and follow the installed version.
<!-- END:nextjs-agent-rules -->

# KLYX repository instructions

Before any KLYX task, read:
1. `docs/KLYX_PRODUCT_CHARTER.md` — normative product direction
2. `docs/KLYX_MASTER_STATE.md` — actual implementation state and next task
3. `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md` — technical target architecture
4. `docs/KLYX_CONTINUITY_STATE.json` — machine-readable continuity

Refresh the GitHub branch HEAD, PR state and CI before coding. These documents are continuity records, not proof of current remote state.

## Product direction

The product charter at `docs/KLYX_PRODUCT_CHARTER.md` is the authoritative source for product decisions. Do not silently reinterpret or weaken it. The master state records implementation reality and must not be used to claim that planned capabilities already exist.

- KLYX is a universal AI assistant for accomplishing everyday tasks. The primary experience is a central conversation that understands an objective, plans work, selects capabilities, requests authorization, executes allowed steps and verifies outcomes.
- The marketplace/client-provider split is legacy product structure, not the identity or navigation model of the new KLYX.
- Provider search, bookings, messaging, service delivery and related financial flows may remain as bounded capabilities when useful. They must not define public entry, registration or primary navigation.
- A principal account owns billing and entitlements across its profiles. Profiles are contextual workspaces, not separate paid identities.
- Web and mobile reuse the same backend, identity, memory, mission state, permissions and economic authority. Native desktop is a required future surface, not a current capability unless present.

## Architecture rules

- Extend existing Next.js, Expo, Supabase, workflow, durable-job, ledger and identity foundations. Do not duplicate queues, ledgers, identity systems, memories or backends.
- Preserve legacy data and business authorities until every consumer is audited and a reviewed migration proves retirement is safe. Do not delete tables or routes as a shortcut.
- The LLM understands and proposes; it is never business authority or proof of task completion.
- Use typed, explicitly registered capabilities and handlers. Never dispatch arbitrary actions from prompt content.
- Sensitive, transactional, legally engaging or irreversible external actions require explicit user confirmation. Booking confirmation must not trigger payment silently.
- Mission completion requires verifiable evidence. Persisted work must be resumable and scoped to the principal account and active profile.

## Commercial and cost rules

- Free access, 24-hour capability access and an optional subscription are product hypotheses until implemented and commercially validated.
- Purchases, quotas and subscriptions belong to the principal account across all profiles.
- Measure costs by capability and mission. Paid APIs and infrastructure are allowed when justified, budgeted, capped and explicitly approved. Never trigger recurring spend silently.
- Do not set prices or claim profitability before costs and willingness to pay are measured.

## Engineering and safety rules

- Work one evolution at a time; inspect actual consumers and tests before changing contracts.
- Prefer complete files or robust autonomous patchers. State exact paths and validation commands.
- Preserve account scoping, server-side authorization, RLS, idempotency, leases/fencing, audit and retry guarantees.
- Never expose or request `.env.local`, secrets, credentials or session tokens. Never commit secrets or put passwords/tokens in `localStorage`.
- Do not apply linked Supabase migrations, change production data, deploy production or activate Stripe LIVE without explicit authorization.
- Do not claim tests ran locally when only remote CI was inspected. Verify the newest commit, not an earlier green commit.
- After relevant changes, run `npm.cmd test`, `npx.cmd tsc --noEmit --pretty false`, and `npm.cmd run build`; run mobile typecheck when mobile code changes.

For handoff, use `docs/KLYX_NEXT_SESSION_PROMPT.md`. The current next action is always the one in `docs/KLYX_MASTER_STATE.md`, after refreshing remote evidence.
