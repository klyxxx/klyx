# ABKF Workspace — Supabase audit findings

Audit date: 2026-12-04
Supabase project ref: `metobacvdnmfbdygezvk`
Project name: `supabase-amber-ferry`
Region: `eu-central-2`
PostgreSQL: `17.6.1.155`
Project status at audit: `ACTIVE_HEALTHY`

## Findings

### Existing KLYX identity model

- `public.accounts` exists with `id`, `auth_user_id`, `created_at`.
- `public.profiles` exists and is linked to `auth.users` through `owner_user_id`; `account_id` is a nullable FK to `public.accounts(id)`.
- `public.account_actor_capabilities` exists with account-level capability flags and metadata.
- At audit time, the project had 5 account rows and 7 profile rows. No user identifiers or personal row contents were extracted.
- `accounts`, `profiles`, and `account_actor_capabilities` all have RLS enabled.
- `accounts` and `account_actor_capabilities` have no direct policies in the inspected `pg_policies) result; `profiles` policies are owner-based, with limited public-provider and booking-sharing reads.
- No organization, membership, or organization-audit tables were found in the inspected application schemas.

### Architectural consequence

Do not reuse `accounts` or `profiles` for ABKF membership. Their current model is a KLYX identity/capability system with a one-auth-user account relationship and owner-scoped profiles.

ABKF needs an independent organization-membership model:
- one organization record;
- two distinct Supabase Auth users;
- two active membership rows with the same `admin` role;
- organization-scoped operational records;
- immutable actor-attributed audit events.

### Security considerations

- RLS is enabled on the existing identity tables, but the inspected policy set confirms that the current KLYX profile policies are not a substitute for organization membership policies.
- The Supabase security checks currently report warnings in the existing KLYX project: 19 SECURITY DEFINER functions callable by `anon`, 34 callable by `authenticated`, one mutable function search_path warning, and leaked-password protection disabled. These findings predate the ABKF work and must be triaged separately; this task must not broadly rewrite KLYX functions.
- The ABKF migration must explicitly define table grants and RLS policies. Supabase's 2026-04-28 breaking change says new public tables are no longer automatically exposed to the Data API, with rollout to existing projects by 2026-10-30. Do not assume default grants.
- Never trust user-editable Auth metadata for authorization.
- Avoid SECURITY DEFINER membership helpers unless strictly necessary; if used, place them in a non-exposed schema, validate `auth.uid()`, pin search_path, and restrict EXECUTE.
- All writes must be scoped by an active membership and must derive the actor from the verified session.

## Current decision

No schema changes were applied. No Supabase branch was created. Production remains unchanged.

## Next technical gate

Before writing/applying the migration:
1. Inspect the complete current DDL and RLS policy patterns for the most recent account/identity migrations.
2. Confirm project branch cost and obtain approval before creating a billable development branch.
3. Create the migration through the Supabase CLI workflow required by the repository's instructions.
4. Implement organization tables, grants, RLS, and tests on a development branch only.
5. Run Supabase security/performance checks and verify with tests before considering production deployment.
