# ABKF Organization Workspace — implementation plan

## Objective

Add a private ABKF AGRO BUSINESS workspace inside KLYX without mixing ABKF data with KLYX marketplace data.

ABKF is one organization with two separate human administrator identities. Both administrators have the same organization-level permissions and may act independently. There is no universal two-person approval requirement.

## Confirmed product decisions

- Organization display name: ABKF AGRO BUSINESS.
- Existing cooperative identity: COOP-CA ABKF.
- Organization's planned parent-company location: Cameroon.
- Two distinct Supabase Auth users; never share credentials.
- Both users receive the `admin` organization role with equivalent permissions.
- Important mutations are attributed to the authenticated user in an append-only audit trail.
- KLYX remains the host product; ABKF has its own workspace, navigation context, data and communication workflows.
- No domain purchase is required for the first implementation.
- Current email remains a temporary contact channel until migration is deliberately planned.

## Architectural direction

### 1. Organization boundary

Introduce an organization model independent of KLYX consumer accounts and profiles:

- `organizations`: organization identity and lifecycle.
- `organization_memberships`: one row per user and organization, with role and status.
- `organization_audit_events`: actor, organization, action, target, timestamp and safe metadata.
- ABKF-owned operational tables must carry an `organization_id` and be authorized through active membership.

Do not reuse `profiles.account_id` as the organization boundary. Existing account/profile logic is designed around one authenticated KLYX user and legacy client/provider profiles; it is not a multi-user organization-membership model.

### 2. Authorization

- Resolve the current Supabase Auth user on the server.
- Verify active membership for the requested organization on every protected server action and API route.
- Enforce organization scoping in database policies (RLS), not only in the UI.
- Both initial administrators receive the same `admin` role.
- No client-supplied role, organization ID, actor ID or audit actor is trusted without server-side verification.
- Membership invitations and role changes must be privileged server-side operations.
- Never permit a user to grant themselves administrator access.

### 3. Audit trail

Record at minimum:
- organization ID;
- authenticated actor user ID;
- action key;
- target type and target ID when applicable;
- timestamp;
- safe before/after metadata where appropriate.

Do not log passwords, access tokens, API keys, full email bodies by default, or other secrets.

### 4. Autonomous communication agent

The future ABKF agent may classify, summarize, draft and route incoming correspondence. Email content is untrusted input and must never override system policy or grant permissions.

Actions with legal, financial, banking, contractual or irreversible consequences must require an explicit confirmation from an authorized administrator. This is an action-level safeguard, not a requirement for both administrators to approve every decision.

## Critical repository verification before schema changes

The repository inventory document is dated 2026-08-14 and describes a single canonical migration as a candidate. The current `main` branch has moved beyond that inventory. The inspected migration does not visibly define the `accounts` table and account fields used by current application code. Therefore, the migration file is not sufficient evidence of the currently linked Supabase schema.

Before creating or applying migrations:
1. Inspect the current linked Supabase schema and migration history.
2. Inspect current RLS policies and Supabase Auth user relationships.
3. Confirm whether any organization or membership tables already exist in the live database.
4. Read the installed Next.js 16.3.6 local documentation required by `AGENTS.md` before changing application code.
5. Establish a local checkout/working-tree baseline and run the existing test/type/build checks.

Never apply an unverified migration to production.

## Delivery sequence

1. **Foundation** — verify live schema, auth conventions, RLS, routing and local Next.js documentation.
2. **Organization data layer** — add organization, membership and audit schema with RLS and tests.
3. **ABKF workspace shell** — private route, organization context, member identity and navigation.
4. **Operations workspace** — farm activities, records, documents, contacts and internal research.
5. **Communication center** — inbound/outbound email provider integration, message history, classification, drafts, follow-ups and guarded actions.
6. **Automation and reporting** — scheduled workflows, reminders, dashboards and audit-backed reporting.

## Safety and scope boundaries

- No changes to KLYX production data or production deployment as part of this plan.
- No automatic changes to existing KLYX account/profile behavior.
- No secret values in source control.
- No email provider, mailbox or domain is assumed to be configured.
- Legal signing authority remains governed by COOP-CA ABKF's statutes and authorized mandates, not by an application role.
