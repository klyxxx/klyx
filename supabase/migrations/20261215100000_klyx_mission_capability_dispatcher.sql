begin;

-- Universal mission plan persistence and the first bounded durable capability worker.
-- This extends klyx_workflows / klyx_workflow_steps / klyx_workflow_actions and
-- reuses ops_durable_jobs. It does not create a second workflow or job queue.

create or replace function public.klyx_persist_universal_mission_plan(
  p_workflow_id uuid,
  p_account_id uuid,
  p_profile_id uuid,
  p_expected_version bigint,
  p_plan_fingerprint text,
  p_plan jsonb
)
returns table (
  workflow_id uuid,
  mode text,
  current_step text,
  status text,
  version bigint,
  plan_step_id uuid
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_workflow public.klyx_workflows%rowtype;
  v_plan_step_id uuid;
  v_next_ordinal bigint;
begin
  if p_expected_version is null or p_plan_fingerprint is null
     or p_plan_fingerprint !~ '^[0-9a-f]{64}$'
  then
    raise exception 'KLYX_MISSION_PLAN_FINGERPRINT_INVALID';
  end if;

  if p_plan is null
     or jsonb_typeof(p_plan) is distinct from 'object'
     or octet_length(p_plan::text) > 65536
  then
    raise exception 'KLYX_MISSION_PLAN_PERSIST_PAYLOAD_INVALID';
  end if;

  if p_plan->>'schemaVersion' is distinct from '1'
     or jsonb_typeof(p_plan->'objective') is distinct from 'string'
     or length(trim(coalesce(p_plan->>'objective', ''))) not between 1 and 2000
     or jsonb_typeof(p_plan->'constraints') is distinct from 'array'
     or jsonb_typeof(p_plan->'steps') is distinct from 'array'
  then
    raise exception 'KLYX_MISSION_PLAN_PERSIST_PAYLOAD_INVALID';
  end if;

  if jsonb_array_length(p_plan->'constraints') > 30
     or jsonb_array_length(p_plan->'steps') not between 1 and 30
  then
    raise exception 'KLYX_MISSION_PLAN_PERSIST_PAYLOAD_INVALID';
  end if;

  if not exists (
    select 1
      from public.profiles p
      join public.accounts a on a.id = p_account_id
     where p.id = p_profile_id
       and p.owner_user_id = a.auth_user_id
       and (p.account_id is null or p.account_id = p_account_id)
  ) then
    raise exception 'KLYX_WORKFLOW_PROFILE_ACCOUNT_MISMATCH';
  end if;

  select w.*
    into v_workflow
    from public.klyx_workflows w
   where w.id = p_workflow_id
     and w.account_id = p_account_id
     and w.profile_id = p_profile_id
   for update;

  if not found then
    raise exception 'KLYX_WORKFLOW_NOT_FOUND';
  end if;

  if v_workflow.mode <> 'personal' then
    raise exception 'KLYX_MISSION_PLAN_WORKFLOW_MODE_INVALID';
  end if;

  if v_workflow.current_step = 'plan' then
    if v_workflow.status = 'active'
       and v_workflow.version in (p_expected_version, p_expected_version + 1)
    then
      select s.id
        into v_plan_step_id
        from public.klyx_workflow_steps s
       where s.workflow_id = p_workflow_id
         and s.step = 'plan'
         and s.metadata->>'source' = 'klyx_universal_mission_plan_v1'
         and s.metadata->>'planFingerprint' = p_plan_fingerprint
       order by s.ordinal desc
       limit 1;

      if v_plan_step_id is not null then
        return query
        select v_workflow.id, v_workflow.mode, v_workflow.current_step,
               v_workflow.status, v_workflow.version, v_plan_step_id;
        return;
      end if;
    end if;

    raise exception 'KLYX_WORKFLOW_VERSION_CONFLICT';
  end if;

  if v_workflow.version <> p_expected_version then
    raise exception 'KLYX_WORKFLOW_VERSION_CONFLICT';
  end if;

  if v_workflow.status <> 'active' then
    raise exception 'KLYX_MISSION_PLAN_WORKFLOW_NOT_ACTIVE';
  end if;

  if v_workflow.current_step <> 'comprehension' then
    raise exception 'KLYX_MISSION_PLAN_WORKFLOW_STEP_INVALID';
  end if;

  select coalesce(max(s.ordinal), 0) + 1
    into v_next_ordinal
    from public.klyx_workflow_steps s
   where s.workflow_id = p_workflow_id;

  update public.klyx_workflow_steps s
     set exited_at = coalesce(s.exited_at, now())
   where s.workflow_id = p_workflow_id
     and s.exited_at is null;

  update public.klyx_workflows w
     set current_step = 'plan',
         version = w.version + 1,
         updated_at = now()
   where w.id = p_workflow_id
   returning w.* into v_workflow;

  insert into public.klyx_workflow_steps (
    workflow_id,
    step,
    ordinal,
    metadata
  )
  values (
    p_workflow_id,
    'plan',
    v_next_ordinal,
    jsonb_build_object(
      'source', 'klyx_universal_mission_plan_v1',
      'schemaVersion', 1,
      'planFingerprint', p_plan_fingerprint,
      'missionPlan', p_plan
    )
  )
  returning id into v_plan_step_id;

  insert into public.klyx_workflow_events (
    workflow_id,
    account_id,
    event_type,
    actor_type,
    step,
    workflow_version,
    payload
  )
  values (
    p_workflow_id,
    p_account_id,
    'mission_plan.persisted',
    'server',
    'plan',
    v_workflow.version,
    jsonb_build_object(
      'schemaVersion', 1,
      'planFingerprint', p_plan_fingerprint,
      'stepCount', jsonb_array_length(p_plan->'steps')
    )
  );

  return query
  select v_workflow.id, v_workflow.mode, v_workflow.current_step,
         v_workflow.status, v_workflow.version, v_plan_step_id;
end;
$$;

alter function public.klyx_persist_universal_mission_plan(
  uuid, uuid, uuid, bigint, text, jsonb
) owner to postgres;
revoke all on function public.klyx_persist_universal_mission_plan(
  uuid, uuid, uuid, bigint, text, jsonb
) from public, anon, authenticated;
grant execute on function public.klyx_persist_universal_mission_plan(
  uuid, uuid, uuid, bigint, text, jsonb
) to service_role;

create or replace function public.klyx_enqueue_mission_capability_job(
  p_workflow_id uuid,
  p_account_id uuid,
  p_profile_id uuid,
  p_expected_workflow_version bigint,
  p_plan_step_id uuid,
  p_plan_fingerprint text,
  p_step_id text,
  p_capability_id text,
  p_capability_version integer,
  p_idempotency_key text
)
returns table (
  workflow_action_id uuid,
  job_id uuid,
  job_status text,
  action_status text,
  created boolean
)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_workflow public.klyx_workflows%rowtype;
  v_plan_step public.klyx_workflow_steps%rowtype;
  v_plan jsonb;
  v_plan_step_definition jsonb;
  v_action public.klyx_workflow_actions%rowtype;
  v_action_id uuid;
  v_job_id uuid;
  v_job_status text;
  v_job_created boolean;
  v_action_status text := 'authorized';
  v_input jsonb;
  v_authorization_context jsonb;
begin
  -- The only capability with a durable worker in this tranche is a
  -- read-only, no-input lookup. Every other capability remains non-dispatchable.
  if p_capability_id is distinct from 'mission.workflow.find_latest_active'
     or p_capability_version is distinct from 1
  then
    raise exception 'KLYX_MISSION_CAPABILITY_NOT_DISPATCHABLE';
  end if;

  if p_plan_fingerprint is null
     or p_plan_fingerprint !~ '^[0-9a-f]{64}$'
     or p_step_id is null
     or p_step_id !~ '^[a-z][a-z0-9_-]{0,63}$'
     or p_idempotency_key is null
     or p_idempotency_key !~ '^mission-capability:[0-9a-f]{64}$'
  then
    raise exception 'KLYX_MISSION_CAPABILITY_DISPATCH_INPUT_INVALID';
  end if;

  select w.*
    into v_workflow
    from public.klyx_workflows w
   where w.id = p_workflow_id
     and w.account_id = p_account_id
     and w.profile_id = p_profile_id
   for update;

  if not found then
    raise exception 'KLYX_WORKFLOW_NOT_FOUND';
  end if;

  if v_workflow.mode <> 'personal'
     or v_workflow.current_step <> 'plan'
     or v_workflow.status <> 'active'
  then
    raise exception 'KLYX_MISSION_CAPABILITY_WORKFLOW_STATE_INVALID';
  end if;

  if v_workflow.version <> p_expected_workflow_version then
    raise exception 'KLYX_WORKFLOW_VERSION_CONFLICT';
  end if;

  select s.*
    into v_plan_step
    from public.klyx_workflow_steps s
   where s.id = p_plan_step_id
     and s.workflow_id = p_workflow_id
     and s.step = 'plan'
     and s.metadata->>'source' = 'klyx_universal_mission_plan_v1'
     and s.metadata->>'planFingerprint' = p_plan_fingerprint
   for share;

  if not found then
    raise exception 'KLYX_MISSION_CAPABILITY_PLAN_NOT_FOUND';
  end if;

  v_plan := v_plan_step.metadata->'missionPlan';

  if v_plan is null
     or jsonb_typeof(v_plan) is distinct from 'object'
     or v_plan->>'schemaVersion' is distinct from '1'
     or jsonb_typeof(v_plan->'steps') is distinct from 'array'
  then
    raise exception 'KLYX_MISSION_CAPABILITY_PLAN_INVALID';
  end if;

  select step.value
    into v_plan_step_definition
    from jsonb_array_elements(v_plan->'steps') as step(value)
   where step.value->>'id' = p_step_id
   limit 1;

  if v_plan_step_definition is null
     or v_plan_step_definition->>'capabilityId' is distinct from p_capability_id
     or jsonb_typeof(v_plan_step_definition->'dependsOn') is distinct from 'array'
     or jsonb_typeof(v_plan_step_definition->'inputBindings') is distinct from 'array'
  then
    raise exception 'KLYX_MISSION_CAPABILITY_PLAN_STEP_INVALID';
  end if;

  if jsonb_array_length(v_plan_step_definition->'dependsOn') <> 0
     or jsonb_array_length(v_plan_step_definition->'inputBindings') <> 0
  then
    raise exception 'KLYX_MISSION_CAPABILITY_PLAN_STEP_INVALID';
  end if;

  v_input := jsonb_build_object(
    'schemaVersion', 1,
    'planStepId', p_plan_step_id,
    'planFingerprint', p_plan_fingerprint,
    'stepId', p_step_id
  );
  v_authorization_context := jsonb_build_object(
    'accountId', p_account_id,
    'profileId', p_profile_id,
    'workflowVersion', p_expected_workflow_version,
    'capabilityVersion', p_capability_version,
    'durableWorkerKey', 'mission.workflow.find_latest_active.v1'
  );

  insert into public.klyx_workflow_actions (
    workflow_id,
    account_id,
    action_type,
    mutation_class,
    requires_confirmation,
    proposed_by,
    executor,
    status,
    idempotency_key,
    input,
    authorization_context,
    result
  )
  values (
    p_workflow_id,
    p_account_id,
    p_capability_id,
    'read',
    false,
    'server',
    'server',
    'authorized',
    p_idempotency_key,
    v_input,
    v_authorization_context,
    '{}'::jsonb
  )
  on conflict (workflow_id, idempotency_key) do nothing
  returning id into v_action_id;

  if v_action_id is null then
    select a.*
      into v_action
      from public.klyx_workflow_actions a
     where a.workflow_id = p_workflow_id
       and a.idempotency_key = p_idempotency_key
     for update;

    if not found
       or v_action.account_id is distinct from p_account_id
       or v_action.action_type is distinct from p_capability_id
       or v_action.mutation_class is distinct from 'read'
       or v_action.requires_confirmation is distinct from false
       or v_action.executor is distinct from 'server'
       or v_action.input is distinct from v_input
       or v_action.authorization_context is distinct from v_authorization_context
    then
      raise exception 'KLYX_MISSION_CAPABILITY_IDEMPOTENCY_CONFLICT';
    end if;

    if v_action.status not in ('authorized', 'executing', 'executed') then
      raise exception 'KLYX_MISSION_CAPABILITY_ACTION_NOT_REQUEUEABLE';
    end if;

    v_action_id := v_action.id;
    v_action_status := v_action.status;
  end if;

  -- Persisted action + durable queue insertion share this SQL transaction.
  -- The queue remains the only retry/lease/DLQ authority.
  select queued.job_id, queued.job_status, queued.created
    into v_job_id, v_job_status, v_job_created
    from public.klyx_enqueue_durable_job(
      p_job_type => 'mission_capability_execution',
      p_idempotency_key => p_idempotency_key,
      p_payload => jsonb_build_object('workflowActionId', v_action_id),
      p_account_id => p_account_id,
      p_domain_type => 'mission',
      p_domain_resource_type => 'workflow_action',
      p_domain_resource_id => v_action_id::text,
      p_failure_domain_type => 'workflow',
      p_failure_domain_key => p_workflow_id::text,
      p_capability => p_capability_id,
      p_priority => 100,
      p_max_attempts => 5,
      p_backoff_base_seconds => 30,
      p_backoff_max_seconds => 900
    ) as queued;

  if v_job_id is null or v_job_status is null then
    raise exception 'KLYX_MISSION_CAPABILITY_JOB_ENQUEUE_INVALID';
  end if;

  return query
  select v_action_id, v_job_id, v_job_status,
         v_action_status, coalesce(v_job_created, false);
end;
$$;

alter function public.klyx_enqueue_mission_capability_job(
  uuid, uuid, uuid, bigint, uuid, text, text, text, integer, text
) owner to postgres;
revoke all on function public.klyx_enqueue_mission_capability_job(
  uuid, uuid, uuid, bigint, uuid, text, text, text, integer, text
) from public, anon, authenticated;
grant execute on function public.klyx_enqueue_mission_capability_job(
  uuid, uuid, uuid, bigint, uuid, text, text, text, integer, text
) to service_role;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

create table if not exists public.ops_mission_runtime_scheduler (
  scheduler_key text primary key,
  enabled boolean not null default false,
  target_origin text not null,
  token_sha256 text,
  updated_at timestamptz not null default now(),
  constraint ops_mission_runtime_scheduler_key_check
    check (scheduler_key = 'mission_runtime_tick'),
  constraint ops_mission_runtime_scheduler_origin_check
    check (target_origin ~ '^https://'),
  constraint ops_mission_runtime_scheduler_token_hash_check
    check (token_sha256 is null or token_sha256 ~ '^[0-9a-f]{64}$')
);

alter table public.ops_mission_runtime_scheduler enable row level security;
revoke all on table public.ops_mission_runtime_scheduler
  from public, anon, authenticated;
grant select on table public.ops_mission_runtime_scheduler
  to service_role;

insert into public.ops_mission_runtime_scheduler (
  scheduler_key,
  enabled,
  target_origin,
  token_sha256
)
values (
  'mission_runtime_tick',
  false,
  'https://www.klyx.be',
  null
)
on conflict (scheduler_key) do nothing;

create or replace function public.klyx_invoke_mission_runtime_tick()
returns bigint
language plpgsql
security definer
set search_path = public, vault, net
as $$
declare
  v_enabled boolean;
  v_origin text;
  v_token text;
  v_request_id bigint;
begin
  select enabled, target_origin
    into v_enabled, v_origin
    from public.ops_mission_runtime_scheduler
   where scheduler_key = 'mission_runtime_tick';

  if coalesce(v_enabled, false) is not true then
    return null;
  end if;

  select decrypted_secret
    into v_token
    from vault.decrypted_secrets
   where name = 'klyx_mission_scheduler_token'
   order by created_at desc
   limit 1;

  if coalesce(trim(v_token), '') = '' then
    return null;
  end if;

  select net.http_post(
    url := rtrim(v_origin, '/') || '/api/ops/mission-runtime-tick',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || v_token
    ),
    body := jsonb_build_object(
      'source', 'supabase-pg-cron',
      'scheduled_at', now()
    ),
    timeout_milliseconds := 55000
  )
  into v_request_id;

  return v_request_id;
end;
$$;

alter function public.klyx_invoke_mission_runtime_tick() owner to postgres;
revoke all on function public.klyx_invoke_mission_runtime_tick()
  from public, anon, authenticated;
grant execute on function public.klyx_invoke_mission_runtime_tick()
  to service_role;

do $$
declare
  v_jobid bigint;
begin
  select jobid
    into v_jobid
    from cron.job
   where jobname = 'klyx-mission-runtime-tick'
   limit 1;

  if v_jobid is not null then
    perform cron.unschedule(v_jobid);
  end if;

  perform cron.schedule(
    'klyx-mission-runtime-tick',
    '* * * * *',
    'select public.klyx_invoke_mission_runtime_tick();'
  );
end;
$$;

comment on function public.klyx_persist_universal_mission_plan(
  uuid, uuid, uuid, bigint, text, jsonb
) is
  'Persists a validated versioned universal plan in the existing workflow_steps authority and advances the personal workflow into plan.';

comment on function public.klyx_enqueue_mission_capability_job(
  uuid, uuid, uuid, bigint, uuid, text, text, text, integer, text
) is
  'Atomically records a read-only mission action and enqueues it in the canonical ops_durable_jobs queue; only the registered workflow lookup worker is currently allowed.';

comment on table public.ops_mission_runtime_scheduler is
  'Fail-closed mission worker scheduler. Disabled by default; raw bearer token exists only in Supabase Vault and this table stores only its SHA-256 hash.';

comment on function public.klyx_invoke_mission_runtime_tick() is
  'Minute-level pg_cron -> pg_net wake-up for the KLYX mission capability worker. Returns null while disabled or the Vault token is absent.';

commit;
