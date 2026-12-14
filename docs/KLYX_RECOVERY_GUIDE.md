# KLYX Recovery Guide

## Production incident

For a production outage, security/privacy incident, Supabase/Auth failure, payment/webhook anomaly or data-integrity concern, use docs/operations/KLYX_INCIDENT_RUNBOOK.md.

This guide is primarily for local/project recovery. Do not use local recovery shortcuts as a production incident procedure.

## If a new ChatGPT conversation is required

Provide these four canonical documents first:

1. docs/product/MASTER_BLUEPRINT.md
2. docs/product/DECISION_REGISTER.md
3. docs/product/IMPLEMENTATION_STATE.md
4. docs/product/REQUIREMENTS_TRACEABILITY.md

Then say: "Continue KLYX from the current GitHub state. Do not restart."

The legacy docs/KLYX_MASTER_STATE.md, docs/KLYX_CONTINUITY_STATE.json and docs/KLYX_NEXT_SESSION_PROMPT.md remain compatibility entry points and point to the canonical product documents.

## If the local project is damaged

Repository remote: https://github.com/klyxxx/klyx

Do not delete the damaged repository immediately. Rename it first, then clone the remote into a new directory. Install dependencies and restore .env.local locally from an approved secret store or provider dashboard. Never retrieve .env.local from GitHub or paste it into ChatGPT.

After cloning, checkout the exact branch and SHA being continued, then run:

~~~powershell
npm install
npm.cmd test
npx.cmd tsc --noEmit --pretty false
npm.cmd run build
~~~

Add relevant E2E, security, migration-isolated and specialized payment tests for the change.

## If a code evolution fails

Do not advance past a failed step. Preserve the exact error, branch and SHA, inspect the failing boundary, and fix that change only.

## Git and Supabase protection

Inspect git status --short before changing or recovering local work. Do not use destructive reset commands without a deliberate recovery plan.

Never casually run linked destructive Supabase commands such as supabase db reset --linked, supabase db push --linked, migration repair, migration up or db pull. Production migrations require a reviewed plan, backup/restore posture, exact SHA and explicit operational approval.

## KLYX invariants

- Mission, booking, payment, ledger, settlement, risk, KYC and Operations are separate authorities.
- Booking confirmation does not silently trigger payment.
- Explicit confirmation remains required for transaction and other sensitive external effects.
- Durable jobs are at-least-once; idempotency and domain fencing remain mandatory.
- LLM output is not proof of an external result.
- Stripe LIVE stays DISABLED unless exact release and financial readiness gates are satisfied and explicitly activated.
