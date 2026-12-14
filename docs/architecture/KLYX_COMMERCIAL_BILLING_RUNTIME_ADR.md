# KLYX — Architecture decision: commercial billing and the canonical financial ledger

**Status:** Proposed architecture / implementation blocker identified  
**Date:** 14 December 2026  
**Branch:** `docs/klyx-commercial-ledger-extension-adr`  
**Stack base:** PR #1008, commit `892ec33f5f079ec642639fd74c675ecd5b45b0a1`

## 1. Decision required

KLYX must implement individual tool purchases and optional subscriptions without creating a second financial ledger, a second Stripe webhook endpoint, or a second durable execution queue.

The current canonical financial event ledger is authoritative for the existing booking and settlement domain. It is not yet a general-purpose ledger for sales of KLYX digital tools or subscriptions. This is a real schema and contract gap, not a reason to bypass the ledger.

**Recommendation:** extend the existing canonical financial event model additively so that one event can reference a non-booking commercial subject while preserving the existing booking projection and its reconciliation guarantees. The exact schema and accounting treatment must be finalized only after a dependency audit and isolated migration tests.

This ADR records the verified constraint and recommended direction. It does not declare the schema extension implemented or approved for production.

## 2. Verified current constraints

The reviewed source on `main` contains the following contracts:

- `public.financial_ledger_events.booking_id` is `NOT NULL` and references `public.bookings(id)`.
- The current movement type constraint permits `charge`, `commission`, `provider_liability`, `transfer`, `reversal`, `refund` and `payout`.
- `public.klyx_append_financial_ledger_event` requires a booking identifier and persists immutable, hash-checked events. Reuse of an event key with a different payload opens a reconciliation case instead of silently overwriting history.
- `lib/financial-ledger-server.ts` requires `bookingId` for every append. Its reconciliation-case wrapper also requires a booking identifier even though the SQL case table allows it to be nullable.
- `lib/financial-ledger-reconciliation-server.ts` reconciles booking, settlement, Stripe and ledger rows by `booking_id`; group settlement allocation deliberately fans events out to the underlying bookings.
- `financial_ledger_current` is read by booking reconciliation, financial readiness and shadow verification code. These callers must retain their current booking-level semantics.
- Existing Stripe delivery idempotency is owned by `stripe_webhook_events` and `lib/stripe-webhook-events.ts`. The current `/api/stripe/webhook` is the established endpoint for payment and refund event processing.
- Existing durable execution remains `ops_durable_jobs`; commercial billing must not introduce another queue.

Primary source files inspected:
- `supabase/migrations/20260920091500_klyx_central_financial_ledger.sql`
- `supabase/migrations/20260920094500_klyx_central_financial_ledger_group_split.sql`
- `lib/financial-ledger-server.ts`
- `lib/financial-ledger-reconciliation-server.ts`
- `lib/stripe-webhook-events.ts`
- `app/api/stripe/webhook/route.ts`
- `tests/integration/central-financial-ledger-contract.test.ts`
- `docs/KLYX_RLS_SERVER_ONLY_BOUNDARY.md`

## 3. Required architecture boundaries

### 3.1 Financial truth

The canonical financial ledger remains the single KLYX accounting event authority. Stripe is external payment evidence, not the accounting authority.

A commercial purchase or subscription invoice must have a durable link to:
- the commercial order or invoice subject;
- the signed and idempotently claimed Stripe event;
- the Stripe Checkout Session / PaymentIntent / Invoice identifiers that actually apply;
- the amount, currency, tax/fee treatment and occurred-at timestamp;
- the resulting canonical ledger event reference.

The ledger must record economic effects, not grant application access. Entitlement state is a separate access-control projection and may reference canonical payment/ledger IDs. It must not duplicate monetary balances or become a competing accounting record.

### 3.2 Entitlement truth

A server-only entitlement registry is required to answer whether a given profile/account may execute a given tool, during what period and with what remaining quota.

It is not a ledger. It may keep:
- the canonical entitlement owner (profile for Free/Essential, main account for Plus/Premium);
- tool and plan identifiers;
- confirmed source purchase / Stripe invoice references;
- access start and expiry;
- granted and remaining uses;
- revocation state and event references;
- idempotency keys and timestamps.

It must not accept client-written payment confirmation, client-controlled counters, or a checkout-session-created event as proof of payment.

### 3.3 Stripe lifecycle

Extend the existing signed webhook route and existing event-claim/replay mechanism. Do not create a second webhook endpoint or another webhook event table.

The webhook must distinguish booking events from KLYX commercial events through validated metadata and the actual retrieved/verified Stripe object. It must not let a commercial event fall through into booking-specific handlers or create a synthetic booking merely to satisfy the current schema.

Subscription invoice/payment events, subscription updates/cancellation, refunds and disputes require explicit lifecycle mapping and idempotent tests before activation.

### 3.4 Existing booking behavior

All current booking and group-settlement event paths, reconciliation rules, and immutable conflict behavior must remain valid.

A schema extension must not:
- weaken booking ownership or settlement checks;
- remap historical booking rows;
- change existing event keys or hashes;
- cause booking reconciliation to load commercial events;
- change LIVE readiness or financial authority gates;
- grant browser roles access to ledger or entitlement tables.

## 4. Proposed additive design to evaluate

The implementation review should evaluate an additive subject reference on the existing ledger event model, for example:

- `subject_type`: a constrained domain discriminator such as `booking`, `tool_purchase`, or `subscription_invoice`;
- `subject_ref`: a stable identifier owned by the relevant commercial domain;
- retain `booking_id` as the compatibility reference for booking movements, but allow it to be null only after all booking invariants, old rows, triggers, RPCs and consumers are proven safe.

The current booking read model should remain booking-specific. This may require a compatibility view or explicit booking-only filter so existing reconciliation and readiness callers cannot accidentally interpret commercial revenue as a booking charge.

The design must also decide whether commercial transactions can reuse existing movement types with clear subject/source semantics, or whether the existing movement taxonomy needs a backward-compatible extension. Do not choose an enum value merely because it makes an insert pass; accounting meaning must be reviewed.

Before implementation, inspect every database function, trigger, view, server wrapper, test, dashboard, monitoring query and certification script that reads or writes:
- `financial_ledger_events`;
- `financial_ledger_current`;
- `financial_reconciliation_cases`;
- `financial_reconciliation_current`;
- `klyx_append_financial_ledger_event`.

## 5. Commercial lifecycle that must be supported

### Individual tool purchase

1. Server checks the applicable entitlement scope and the two-purchase / two-active-tool limits transactionally.
2. Server creates a commercial checkout object with a stable purchase identity and correct tool/price/currency snapshot.
3. No access is granted while checkout is pending, failed, expired or ambiguous.
4. The existing signed webhook claims the Stripe event, verifies the paid object and records the confirmed commercial payment exactly once.
5. The canonical ledger receives the economic event through the extended existing authority.
6. In the same database transaction, the purchase becomes confirmed and grants 100 uses for that tool, carries forward the existing unused balance for the same tool, and starts the 24-hour access window from server-confirmed payment time.
7. Replayed events must not double-record revenue or credits.

### Subscription

1. Server checks account-level trial eligibility and creates the configured Stripe subscription in TEST.
2. The first 48-hour Essential trial is available once per main account, with an explicit, legally reviewed disclosure of automatic paid conversion and a clear cancellation route.
3. Verified invoice/payment events update canonical financial truth and the account/profile entitlement projection as one idempotent lifecycle.
4. Renewal quotas reset every 28 days; the annual subscription spans 336 days and still has twelve 28-day quota periods.
5. Cancellation stops future renewal but retains rights until the paid-through timestamp.
6. Upgrade and downgrade timing follow the approved policy and tested Stripe behavior.
7. Refunds, failed payments, disputes, recoveries and out-of-order webhooks have explicit transitions. No entitlement is inferred from a UI state.

Exact paid quotas, catalogue, prices and tax treatment remain unconfigured until tool inventory, cost-to-serve, fees, tax, support, fraud and margin have been measured and approved.

## 6. Required migration and test strategy

The eventual schema change must be additive, reversible where practical, and tested against an isolated database matching PostgreSQL 17.

Minimum test coverage:
- existing booking-only rows remain readable and reconciled exactly as before;
- current booking/group-settlement certification remains green;
- commercial subject can be appended without synthetic booking ID;
- duplicate event with identical payload is idempotent;
- duplicate event key with different payload opens human review and fails closed;
- invalid/missing subject, event, amount, currency or source is rejected;
- cross-account and cross-profile entitlement scope is denied;
- simultaneous purchases cannot exceed the rolling limit or active-tool limit;
- duplicate payment webhooks do not double-credit;
- unconfirmed/failed/expired payments grant no access;
- verified tool success consumes one use exactly once; failed, partial, unverified or replayed jobs do not double-debit;
- refunds revoke only the rights tied to the refunded purchase and are reconciled;
- subscription renewal/cancellation/trial conversion and annual 28-day quota resets are deterministic;
- browser roles have no direct read/write privileges on server-only commercial or ledger tables;
- exact-SHA TypeScript, unit, integration, security and build checks pass.

No production migration is part of this ADR.

## 7. Open decisions / implementation blockers

1. **Ledger compatibility design:** settle the subject-reference and booking-projection approach after the full dependency audit.
2. **Accounting taxonomy:** define the canonical treatment of gross customer payment, taxes, processor fees, refunds and KLYX revenue without overloading provider-settlement concepts.
3. **Refund semantics:** the current decision says confirmed refund revokes the linked purchase and its credits. The treatment of partial refunds, disputes and chargebacks must be made explicit.
4. **Job expiry:** no new paid action may start after entitlement expiry. Whether an already-running job continues or stops remains open.
5. **Subscription quotas:** exact Essential/Plus/Premium values remain open.
6. **Tool catalog and prices:** exact tools and prices remain open pending cost analysis.
7. **Migration tooling:** generate the migration through the repository's pinned/local Supabase CLI workflow and test it in an isolated database. Do not hand-invent a migration timestamp or apply it directly to production.

## 8. Production and cost gates

- Stripe LIVE remains DISABLED.
- No production DDL, production data writes, deployment, actual payment, refund or subscription activation is included.
- No paid Supabase branch/project or other recurring service may be created without first showing the quoted cost and receiving explicit approval.
- All new commercial ledger and entitlement objects must be server-only, RLS-enabled, and unavailable to `anon` and `authenticated`.
- Reuse the current Stripe event claim table, canonical financial ledger, durable queue and operations controls.

## 9. Next implementation sequence

1. Complete dependency inventory and design review for the canonical ledger extension.
2. Generate the migration using the pinned local CLI in the repository checkout.
3. Run it against an isolated PostgreSQL 17/Supabase test environment and inspect advisors.
4. Implement server-only atomic RPCs for confirmed purchase credit, entitlement checks, verified-use consumption, subscription period renewal and refund revocation.
5. Extend existing webhook handling with commercial lifecycle processing; do not add another endpoint.
6. Connect the access check to each allowlisted tool handler before execution and record one use only after verified success.
7. Add Stripe TEST lifecycle tests and a proof-backed implementation-state update.
8. Only after these pass, build the purchase/subscription UI and consider a controlled commercial pilot.

---
**Conclusion:** the commercial rules in PR #1007 and pure policy helpers in PR #1008 are useful foundations, but they are not yet a persistent economic system. The first safe runtime step is to extend the existing canonical ledger without breaking its booking authority, then build atomic entitlements on top of confirmed payments.
