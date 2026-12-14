begin;

-- Durable workflow action bridge.
-- The queue stores stable action/workflow references only. The workflow action
-- remains the canonical source of authorization and execution state.

alter table public.klyx_workflow_actions
  add column if not exists durable_job_id uuid
  references public.ops_durable_jobs(id) on delete set null;

create unique index if not exists klyx_workflow_actions_durable_job_unique
  on public.klyx_workflow_actions(durable_job_id)
  where durable_job_id is not null;

comment on column public.klyx_workflow_actions.durable_job_id is
  'Optional one-to-one link to the durable queue job dispatched for this canonical workflow action.';

create or replace function public.klyx_record_workflow_action_confirmation(
  p_action_id uuid,
  p_account_id uuid,
  p_profile_id uuid,
  p_auth_user_id uuid,
  p_decision text,
  p_decision_context jsonb default '{}'::jsonb
)
returns table (
  action_id uuid,
  action_status text,
  requires_confirmation boolean,
  authorized_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action public.klyx_workflow_actions%rowtype;
  v_workflow public.klyx_workflows%rowtype;
  v_confirmation public.klyx_workflow_confirmations%rowtype;
  v_decision text := pg_catalog.lower(pg_catalog.btrim(coalesce(p_decision, '')));
  v_decision_context jsonb := coalesce(p_decision_context, '{}'::jsonb);
  v_now timestamptz := pg_catalog.now();
begin
  if p_action_id is null or p_account_id is null
     or p_profile_id is null or p_auth_user_id is null then
    raise exception 'KLYX_WORKFLOW_ACTION_CONFIRMATION_INPUT_INVALID';
  end if;

  if v_decision not in ('approved', 'rejected') then
    raise exception 'KLYX_WORKFLOW_ACTION_CONFIRMATION_DECISION_INVALID';
  end if;

  if pg_catalog.jsonb_typeof(v_decision_context) is distinct from 'object'
     or pg_catalog.octet_length(v_decision_context::text) > 8192 then
    raise exception 'KLYX_WORKFLOW_ACTION_CONFIRMATION_CONTEXT_INVALID';
  end if;

  select action.*
    into v_action
    from public.klyx_workflow_actions as action
   where action.id = p_action_id
     and action.account_id = p_account_id
   for update;

  if not found then
    raise exception 'KLYX_WORKFLOW_ACTION_NOT_FOUND';
  end if;

  select workflow.*
    into v_workflow
    from public.klyx_workflows as workflow
   where workflow.id = v_action.workflow_id
     and workflow.account_id = p_account_id
     and workflow.profile_id = p_profile_id
   for update;

  if not found or v_action.account_id is distinct from v_workflow.account_id then
    raise exception 'KLYX_WORKFLOW_ACTION_CONFIRMATION_FORBIDDEN';
  end if;

  if v_workflow.status in ('completed', 'cancelled') then
    raise exception 'KLYX_WORKFLOW_ACTION_CONFIRMATION_WORKFLOW_TERMINAL';
  end if;

  if not exists (
    select 1
      from public.accounts as account
      join public.profiles as profile
        on profile.owner_user_id = account.auth_user_id
     where account.id = p_account_id
       and account.auth_user_id = p_auth_user_id
       and profile.id = p_profile_id
       and profile.owner_user_id = p_auth_user_id
       and (profile.account_id is null or profile.account_id = p_account_id)
  ) then
    raise exception 'KLYX_WORKFLOW_ACTION_CONFIRMATION_FORBIDDEN';
  end if;

  if v_action.requires_confirmation is not true then
    raise exception 'KLYX_WORKFLOW_ACTION_CONFIRMATION_NOT_REQUIRED';
  end if;

  select confirmation.*
    into v_confirmation
    from public.klyx_workflow_confirmations as confirmation
   where confirmation.action_id = p_action_id
     and confirmation.confirmation_type = 'user'
   for update;

  if found then
    if v_confirmation.decision is distinct from v_decision
       or v_confirmation.decided_by_profile_id is distinct from p_profile_id then
      raise exception 'KLYX_WORKFLOW_ACTION_CONFIRMATION_DECISION_CONFLICT';
    end if;

    return query
    select v_action.id, v_action.status, v_action.requires_confirmation,
           v_action.authorized_at;
    return;
  end if;

  if v_action.status <> 'awaiting_confirmation' then
    raise exception 'KLYX_WORKFLOW_ACTION_CONFIRMATION_STATE_INVALID';
  end if;

  insert into public.klyx_workflow_confirmations (
    workflow_id,
    action_id,
    account_id,
    confirmation_type,
    decision,
    decided_by_profile_id,
    decision_context,
    decided_at
  ) values (
    v_workflow.id,
    v_action.id,
    p_account_id,
    'user',
    v_decision,
    p_profile_id,
    v_decision_context,
    v_now
  );

  update public.klyx_workflow_actions as action
     set status = case
           when v_decision = 'rejected' then 'blocked'
           else action.status
         end,
         error_code = case
           when v_decision = 'rejected' then 'USER_REJECTED'
           else action.error_code
         end,
         updated_at = v_now
   where action.id = v_action.id
   returning action.* into v_action;

  insert into public.klyx_workflow_events (
    workflow_id,
    account_id,
    event_type,
    actor_type,
    step,
    workflow_version,
    payload
  ) values (
    v_workflow.id,
    p_account_id,
    case when v_decision = 'approved'
      then 'workflow_action.confirmation_recorded'
      else 'workflow_action.rejected'
    end,
    'user',
    v_workflow.current_step,
    v_workflow.version,
    pg_catalog.jsonb_build_object(
      'action_id', v_action.id,
      'confirmation_type', 'user',
      'decision', v_decision
    )
  );

  return query
  select v_action.id, v_action.status, v_action.requires_confirmation,
         v_action.authorized_at;
end;
$$;

alter function public.klyx_record_workflow_action_confirmation(
  uuid, uuid, uuid, uuid, text, jsonb
) owner to postgres;

revoke all on function public.klyx_record_workflow_action_confirmation(
  uuid, uuid, uuid, uuid, text, jsonb
) from public, anon, authenticated;

grant execute on function public.klyx_record_workflow_action_confirmation(
  uuid, uuid, uuid, uuid, text, jsonb
) to service_role;

create or replace function public.klyx_dispatch_workflow_action(
  p_action_id uuid,
  p_account_id uuid
)
returns table (
  action_id uuid,
  action_status text,
  durable_job_id uuid,
  job_status text,
  created boolean
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_action public.klyx_workflow_actions%rowtype;
  v_workflow public.klyx_workflows%rowtype;
  v_job record;
  v_existing_job public.ops_durable_jobs%rowtype;
  v_dispatchable boolean;
  v_now timestamptz := pg_catalog.now();
begin
  if p_action_id is null or p_account_id is null then
    raise exception 'KLYX_WORKFLOW_ACTION_DISPATCH_INPUT_INVALID';
  end if;

  select action.*
    into v_action
    from public.klyx_workflow_actions as action
   where action.id = p_action_id
     and action.account_id = p_account_id
   for update;

  if not found then
    raise exception 'KLYX_WORKFLOW_ACTION_NOT_FOUND';
  end if;

  select workflow.*
    into v_workflow
    from public.klyx_workflows as workflow
   where workflow.id = v_action.workflow_id
     and workflow.account_id = p_account_id
   for update;

  if not found or v_action.account_id is distinct from v_workflow.account_id then
    raise exception 'KLYX_WORKFLOW_ACTION_DISPATCH_FORBIDDEN';
  end if;

  -- First rollout is deliberately read-only. Sensitive and reversible
  -- mutations cannot enter this queue through this RPC, even if authorized.
  v_dispatchable :=
    v_action.action_type in ('search_market', 'compute_matching')
    and v_action.mutation_class = 'read'
    and v_action.requires_confirmation is false
    and v_action.executor = 'server';

  if not v_dispatchable then
    raise exception 'KLYX_WORKFLOW_ACTION_TYPE_NOT_DISPATCHABLE';
  end if;

  if v_action.status in ('executing', 'executed')
     and v_action.durable_job_id is not null then
    select job.*
      into v_existing_job
      from public.ops_durable_jobs as job
     where job.id = v_action.durable_job_id
       and job.job_type = 'orchestration.action'
       and job.account_id = p_account_id
       and job.payload @> pg_catalog.jsonb_build_object(
         'workflow_id', v_workflow.id,
         'action_id', v_action.id
       );

    if not found then
      raise exception 'KLYX_WORKFLOW_ACTION_DURABLE_JOB_LINK_INVALID';
    end if;

    return query
    select v_action.id, v_action.status, v_existing_job.id,
           v_existing_job.status, false;
    return;
  end if;

  if v_workflow.status not in ('active', 'waiting') then
    raise exception 'KLYX_WORKFLOW_ACTION_WORKFLOW_NOT_DISPATCHABLE';
  end if;

  if v_action.status not in ('proposed', 'authorized', 'executing') then
    raise exception 'KLYX_WORKFLOW_ACTION_STATE_NOT_DISPATCHABLE';
  end if;

  if v_action.status = 'proposed' then
    update public.klyx_workflow_actions as action
       set status = 'authorized',
           authorized_at = coalesce(action.authorized_at, v_now),
           authorization_context = action.authorization_context ||
             pg_catalog.jsonb_build_object(
               'principal_type', 'system_policy',
               'policy', 'read_only_dispatch_allowlist',
               'authorized_at', v_now
             ),
           updated_at = v_now
     where action.id = v_action.id
     returning action.* into v_action;
  end if;

  if v_action.authorized_at is null then
    raise exception 'KLYX_WORKFLOW_ACTION_AUTHORIZATION_REQUIRED';
  end if;

  select *
    into v_job
    from public.klyx_enqueue_durable_job(
      p_job_type := 'orchestration.action',
      p_idempotency_key := 'workflow-action:' || v_action.id::text,
      p_payload := pg_catalog.jsonb_build_object(
        'workflow_id', v_workflow.id,
        'action_id', v_action.id
      ),
      p_account_id := p_account_id,
      p_domain_type := 'orchestration',
      p_domain_resource_type := 'workflow_action',
      p_domain_resource_id := v_action.id::text,
      p_failure_domain_type := 'account',
      p_failure_domain_key := p_account_id::text,
      p_priority := 20,
      p_max_attempts := 5,
      p_backoff_base_seconds := 30,
      p_backoff_max_seconds := 900
    );

  update public.klyx_workflow_actions as action
     set status = 'executing',
         durable_job_id = v_job.job_id,
         updated_at = v_now
   where action.id = v_action.id
   returning action.* into v_action;

  insert into public.klyx_workflow_events (
    workflow_id,
    account_id,
    event_type,
    actor_type,
    step,
    workflow_version,
    payload
  ) values (
    v_workflow.id,
    p_account_id,
    'workflow_action.dispatched',
    'server',
    v_workflow.current_step,
    v_workflow.version,
    pg_catalog.jsonb_build_object(
      'action_id', v_action.id,
      'durable_job_id', v_job.job_id,
      'job_status', v_job.job_status
    )
  );

  return query
  select v_action.id, v_action.status, v_job.job_id,
         v_job.job_status, v_job.created;
end;
$$;

alter function public.klyx_dispatch_workflow_action(uuid, uuid)
  owner to postgres;

revoke all on function public.klyx_dispatch_workflow_action(uuid, uuid)
  from public, anon, authenticated;

grant execute on function public.klyx_dispatch_workflow_action(uuid, uuid)
  to service_role;

comment on function public.klyx_dispatch_workflow_action(uuid, uuid) is
  'Atomically authorizes and enqueues only allow-listed read-only search and matching actions. Quote creation and other mutations fail closed.';

comment on function public.klyx_record_workflow_action_confirmation(
  uuid, uuid, uuid, uuid, text, jsonb
) is
  'Records one immutable user decision after the trusted API verifies the authenticated user, account and exact workflow profile. Approval alone does not authorize actions with unresolved principal requirements.';

commit;
