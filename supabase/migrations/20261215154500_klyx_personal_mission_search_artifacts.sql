begin;

-- Personal mission provider-search evidence is an immutable server-side artifact.
-- The existing durable queue remains the only execution coordinator.

create table if not exists public.klyx_personal_mission_result_artifacts (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.ops_durable_jobs(id) on delete restrict,
  action_id uuid not null references public.klyx_workflow_actions(id) on delete restrict,
  account_id uuid not null references public.accounts(id) on delete restrict,
  workflow_id uuid not null references public.klyx_workflows(id) on delete restrict,
  result_ref text not null,
  criteria jsonb not null,
  criteria_fingerprint text not null,
  results jsonb not null,
  result_count integer not null,
  result_fingerprint text not null,
  verified_at timestamptz not null,
  created_at timestamptz not null default now(),

  constraint klyx_personal_mission_artifact_result_ref_check
    check (length(result_ref) between 1 and 512),
  constraint klyx_personal_mission_artifact_criteria_check
    check (jsonb_typeof(criteria) = 'object' and octet_length(criteria::text) <= 4096),
  constraint klyx_personal_mission_artifact_criteria_fingerprint_check
    check (criteria_fingerprint ~ '^[0-9a-f]{64}$'),
  constraint klyx_personal_mission_artifact_results_check
    check (
      jsonb_typeof(results) = 'object'
      and jsonb_typeof(results->'providers') = 'array'
      and jsonb_array_length(results->'providers') = result_count
      and octet_length(results::text) <= 262144
    ),
  constraint klyx_personal_mission_artifact_count_check
    check (result_count between 0 and 48),
  constraint klyx_personal_mission_artifact_fingerprint_check
    check (result_fingerprint ~ '^[0-9a-f]{64}$'),
  constraint klyx_personal_mission_artifact_job_unique unique (job_id),
  constraint klyx_personal_mission_artifact_action_unique unique (action_id),
  constraint klyx_personal_mission_artifact_ref_unique unique (result_ref)
);

comment on table public.klyx_personal_mission_result_artifacts is
  'Immutable account-scoped evidence for read-only personal provider searches. Provider domain tables remain canonical.';
comment on column public.klyx_personal_mission_result_artifacts.results is
  'Public provider-search projection only; excludes credentials, private profile fields and payment data.';

create index if not exists klyx_personal_mission_artifacts_workflow_idx
  on public.klyx_personal_mission_result_artifacts (account_id, workflow_id, created_at desc);

alter table public.klyx_personal_mission_result_artifacts enable row level security;

revoke all on table public.klyx_personal_mission_result_artifacts
  from public, anon, authenticated;
grant select, insert on table public.klyx_personal_mission_result_artifacts
  to service_role;

drop policy if exists klyx_personal_mission_artifacts_service_role
  on public.klyx_personal_mission_result_artifacts;
create policy klyx_personal_mission_artifacts_service_role
  on public.klyx_personal_mission_result_artifacts
  for all to service_role
  using (true) with check (true);

create or replace function public.klyx_prevent_personal_mission_artifact_mutation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  raise exception 'KLYX_PERSONAL_MISSION_ARTIFACT_IMMUTABLE';
end;
$$;

alter function public.klyx_prevent_personal_mission_artifact_mutation()
  owner to postgres;
revoke all on function public.klyx_prevent_personal_mission_artifact_mutation()
  from public, anon, authenticated;

drop trigger if exists klyx_personal_mission_artifact_immutable
  on public.klyx_personal_mission_result_artifacts;
create trigger klyx_personal_mission_artifact_immutable
  before update or delete on public.klyx_personal_mission_result_artifacts
  for each row execute function public.klyx_prevent_personal_mission_artifact_mutation();

create or replace function public.klyx_require_personal_mission_search_artifact()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_workflow public.klyx_workflows%rowtype;
  v_evidence jsonb;
  v_job_id uuid;
  v_result_count integer;
  v_result_ref text;
  v_result_fingerprint text;
  v_verified_at timestamptz;
  v_artifact_id uuid;
begin
  if new.step <> 'closure' then
    return new;
  end if;

  select w.* into v_workflow
    from public.klyx_workflows as w
   where w.id = new.workflow_id;

  if not found or v_workflow.mode <> 'personal' then
    return new;
  end if;

  if new.metadata->>'source' is distinct from
     'verified_personal_mission_completion'
  then
    raise exception 'KLYX_PERSONAL_MISSION_CLOSURE_SOURCE_INVALID';
  end if;

  v_evidence := new.metadata->'verification';
  if jsonb_typeof(v_evidence) is distinct from 'object' then
    raise exception 'KLYX_PERSONAL_MISSION_ARTIFACT_EVIDENCE_REQUIRED';
  end if;

  begin
    v_job_id := (v_evidence->>'jobId')::uuid;
    v_result_count := (v_evidence->>'resultCount')::integer;
    v_verified_at := (v_evidence->>'verifiedAt')::timestamptz;
  exception when others then
    raise exception 'KLYX_PERSONAL_MISSION_ARTIFACT_EVIDENCE_INVALID';
  end;

  v_result_ref := v_evidence->>'resultRef';
  v_result_fingerprint := v_evidence->>'resultFingerprint';

  if v_evidence->>'evidenceType' is distinct from
       'klyx_provider_search_result'
     or v_evidence->>'source' is distinct from
       'klyx_internal_provider_search'
     or v_evidence->>'verifier' is distinct from 'klyx_server'
     or v_result_count is null
     or v_result_count < 1
     or v_result_count > 48
     or v_result_ref is null
     or v_result_fingerprint is null
     or v_result_fingerprint !~ '^[0-9a-f]{64}$'
     or v_verified_at is null
  then
    raise exception 'KLYX_PERSONAL_MISSION_ARTIFACT_EVIDENCE_INVALID';
  end if;

  select a.id into v_artifact_id
    from public.klyx_personal_mission_result_artifacts as a
    join public.ops_durable_jobs as j on j.id = a.job_id
    join public.klyx_workflow_actions as wa on wa.id = a.action_id
   where a.job_id = v_job_id
     and a.account_id = v_workflow.account_id
     and a.workflow_id = v_workflow.id
     and a.result_ref = v_result_ref
     and a.result_count = v_result_count
     and a.result_fingerprint = v_result_fingerprint
     and a.verified_at = v_verified_at
     and j.account_id = v_workflow.account_id
     and j.domain_type = 'personal'
     and j.domain_resource_type = 'workflow'
     and j.domain_resource_id = v_workflow.id::text
     and j.job_type = 'personal_provider_search'
     and j.capability = 'provider_search'
     and j.status = 'succeeded'
     and j.result_ref = v_result_ref
     and j.completed_at is not null
     and wa.account_id = v_workflow.account_id
     and wa.workflow_id = v_workflow.id
     and wa.action_type = 'search_market'
     and wa.mutation_class = 'read'
     and wa.requires_confirmation = false
     and wa.executor = 'server'
     and wa.status = 'executed'
   for key share of a, j, action;

  if not found then
    raise exception 'KLYX_PERSONAL_MISSION_RESULT_ARTIFACT_NOT_PROVEN';
  end if;

  return new;
end;
$$;

alter function public.klyx_require_personal_mission_search_artifact()
  owner to postgres;
revoke all on function public.klyx_require_personal_mission_search_artifact()
  from public, anon, authenticated;

drop trigger if exists klyx_personal_mission_closure_requires_artifact
  on public.klyx_workflow_steps;
create trigger klyx_personal_mission_closure_requires_artifact
  before insert on public.klyx_workflow_steps
  for each row execute function public.klyx_require_personal_mission_search_artifact();

create or replace view public.ops_personal_mission_pending_closures
with (security_invoker = true)
as
select
  w.id as workflow_id,
  w.account_id,
  a.job_id,
  a.action_id
from public.klyx_workflows as w
join public.klyx_personal_mission_result_artifacts as a
  on a.workflow_id = w.id
 and a.account_id = w.account_id
join public.ops_durable_jobs as j
  on j.id = a.job_id
 and j.account_id = w.account_id
join public.klyx_workflow_actions as wa
  on wa.id = a.action_id
 and wa.workflow_id = w.id
 and wa.account_id = w.account_id
where w.mode = 'personal'
  and w.status = 'active'
  and w.current_step = 'verification'
  and a.result_count between 0 and 48
  and j.status = 'succeeded'
  and j.result_ref = a.result_ref
  and wa.action_type = 'search_market'
  and (
    wa.status = 'executing'
    or (a.result_count > 0 and wa.status = 'executed')
  );

revoke all on public.ops_personal_mission_pending_closures
  from public, anon, authenticated;
grant select on public.ops_personal_mission_pending_closures to service_role;

commit;
