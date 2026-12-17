# KLYX — Read-only web research capability

Status: implementation in PR #1003; production activation remains disabled.

## Capability

`research.web.search` is a fixed, server-side, read-only capability backed by the OpenAI Responses API `web_search` tool and the model `gpt-6.3-astra`.

It is not provider search and does not restore the legacy marketplace search flow.

## User flow and authorization

1. The personal mission planner proposes an ordered step whose only input is the authoritative original mission objective.
2. The assistant UI presents a `Lancer la recherche web` control.
3. The user must confirm a browser prompt explaining that variable API costs may apply.
4. `POST /api/brain/mission-research` authenticates the principal account/profile and conversation, reloads the persisted plan, and accepts only the selected `research.web.search` step.
5. The server calls `enqueueKlyxMissionCapabilityStep` with `confirmationGranted=true`. The SQL RPC checks the exact plan step/objective and stores `requires_confirmation=true` plus the confirmation context in the existing workflow action.
6. The same SQL transaction enqueues the action in the canonical `ops_durable_jobs` queue. The deterministic idempotency key prevents duplicate jobs for the same workflow version and plan step.
7. The fixed worker rechecks the account, profile, workflow version, plan fingerprint, original objective, confirmation state, capability allowlist and worker version before the external call.
8. The provider call is capped at one web-search tool call, low search context and 700 model output tokens. The durable job is single-attempt; ambiguous provider outcomes are blocked rather than blindly retried.
9. The source list and retrieval timestamp are written into the existing action result with a SHA-256 fingerprint and result reference.
10. `GET /api/brain/mission-research` validates the fingerprint and result reference before showing the summary and source links.

## Provider cost gate

The feature fails closed unless all of the following are true:

- `KLYX_RESEARCH_WEB_SEARCH_ENABLED=1`;
- `KLYX_EXTERNAL_COST_MODE=guarded`;
- `OPENAI_API_KEY` exists and `KLYX_OPENAI_ENABLED=1`;
- `KLYX_PROVIDER_OPENAI_ENABLED=1`;
- `KLYX_PROVIDER_OPENAI_SPEND_CAP_CONFIRMED=1`, set only after a real provider-side hard spend cap is configured;
- `KLYX_PROVIDER_OPENAI_MONTHLY_BUDGET_MINOR` is a positive integer.

The default external-cost mode is zero, so a repository or deployment without these explicit controls makes no external research request. The provider control plane's counters are process-local; they are not an invoice ledger or a global spend authority. The provider-side hard cap is therefore mandatory in guarded mode.

OpenAI currently lists the web-search tool at USD 10 per 1,000 calls, plus model token charges. GPT-6.3 Astra standard rates are USD 8 per million input tokens and USD 40 per million output tokens. KLYX records token usage and an estimated cost in the result; it does not claim that this estimate replaces the provider invoice.

Pricing reference: https://developers.openai.com/api/docs/pricing

## Evidence and limits

- Only HTTP(S) URLs returned in the provider's web-search source list or citation annotations are kept.
- Each source has a title, normalized URL, domain and retrieval timestamp. Publication dates are left null unless a future provider contract returns an explicit field.
- The receipt fingerprint proves the integrity of the returned summary/source bundle. It does **not** independently fact-check every statement or establish that a source is authoritative.
- No external page is submitted to, posted, booked, bought or mutated.
- Results are persisted in the existing `klyx_workflow_actions.result` JSON. A reusable generic artifact store is not yet implemented.
- No automatic provider retry is allowed for this paid search. Human review/reconciliation is required after an ambiguous provider outcome.

## Production activation state

This PR includes the SQL migration `20261216153000_klyx_web_research_worker.sql`, but it has not been applied in production. The existing `ops_mission_runtime_scheduler` remains disabled by default; no `klyx_mission_scheduler_token` has been configured in Supabase Vault. No Vercel deployment or external research request is part of this change.

Activation must be a separate release decision after exact-HEAD CI, migration review, provider-side spend-cap verification, Vault secret setup, scheduler smoke tests and observability validation.
