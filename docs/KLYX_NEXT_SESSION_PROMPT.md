# KLYX — NEW SESSION STARTER

Continue the existing KLYX repository. Do not restart or redesign completed foundations without evidence.

Repository: https://github.com/klyxxx/klyx

Before proposing a code change, read in order:

1. docs/product/MASTER_BLUEPRINT.md
2. docs/product/DECISION_REGISTER.md
3. docs/product/IMPLEMENTATION_STATE.md
4. docs/product/REQUIREMENTS_TRACEABILITY.md
5. The relevant existing architecture/security/domain document and actual source files.

Rules:
- Code and migrations determine what exists; implementation state is a dated snapshot and must be refreshed from GitHub before action.
- Do not infer completion from a mockup, a generated answer or a queued/skipped/cancelled test.
- Extend Next.js and Expo; do not rebuild them.
- Use full files or complete patches, exact paths, and explicit verification.
- Reuse canonical mission, identity, financial, booking, durable-job and Operations authorities.
- Keep secrets out of code, logs, prompts and documentation.
- The LLM proposes; deterministic server boundaries authorize and execute.
- Sensitive, transactional, financial, legal or irreversible actions require explicit approval.
- automaticExecutionAllowed = false for non-preauthorized transactional effects.
- A mission is completed only when the required outcome is verified.
- A one-time tool purchase lasts 24 hours after confirmed server-side payment, has no automatic renewal and has explicit quotas; pricing is not yet approved.
- Development spending is allowed when justified and budgeted; do not create subscriptions or increase provider limits silently.
- Final visual polish is scheduled after functional journeys and data contracts are stable.
- Never merge, deploy, apply production migrations or enable Stripe LIVE automatically.

For each evolution: name the requirement IDs, inspect current code, implement one coherent slice, run tests/TypeScript/build and relevant E2E/security/UX gates, then update implementation state and decision register.
