<!-- BEGIN:nextjs-agent-rules -->
# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.
<!-- END:nextjs-agent-rules -->

# KLYX repository instructions

Before any KLYX task, read these project sources in order:
1. `docs/KLYX_MASTER_STATE.md`
2. `docs/architecture/KLYX_UNIFIED_MISSION_PLATFORM.md`
3. `docs/KLYX_CONTINUITY_STATE.json`

The master state identifies the current active branch/PR, verified CI status, current blocker and next task. Verify GitHub HEAD and CI again before coding; do not rely on stale step numbers or old chat context.

## Product and architecture rules

- KLYX is evolving into a conversational AI assistant for daily-life missions while preserving the existing services, provider, booking and payment product.
- Extend existing Next.js, Expo, Supabase, workflow, durable-job, ledger and identity foundations. Do not duplicate queues, ledgers, identity systems, memories or backends.
- Web, mobile and native desktop are all required product surfaces. Do not claim desktop exists until a native desktop client is in the repository.
- LLM output is not business truth and is never proof of task completion. Use typed, explicitly registered handlers and verifiable results.
- Sensitive, transactional or legally engaging external actions require explicit user confirmation. Booking confirmation must not trigger payment silently.

## Engineering and safety rules

- Work one evolution at a time and inspect the existing implementation before changing it.
- Prefer complete files or robust autonomous patchers; always state exact paths and validation commands.
- Preserve account scoping, server-side authorization, RLS, idempotency, leases/fencing, audit and retry guarantees.
- Never expose or request `.env.local`, secrets, credentials or session tokens. Never commit secrets or put passwords/tokens in `localStorage`.
- Do not apply linked Supabase migrations, change production data, deploy production or activate Stripe LIVE without explicit authorization.
- Paid APIs and infrastructure are allowed when justified, budgeted and explicitly approved. Zero-cost construction is no longer a product constraint; never create unapproved or recurring spend.
- Do not claim tests were run locally when only remote CI was inspected. Verify the newest commit, not an earlier green commit.
- After relevant changes, run `npm.cmd test`, `npx.cmd tsc --noEmit --pretty false`, and `npm.cmd run build`; run mobile typecheck when mobile code changes.

For handoff between ChatGPT sessions, use `docs/KLYX_NEXT_SESSION_PROMPT.md`. The current first task is always the one recorded in `docs/KLYX_MASTER_STATE.md`, after refreshing remote evidence.
