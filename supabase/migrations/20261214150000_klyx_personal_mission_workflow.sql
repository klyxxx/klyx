-- KLYX Personal Missions — extend the existing persistent workflow authority.
--
-- Personal tasks use the same canonical workflow tables and RPC boundary as
-- request/earn flows. This migration does not create a second workflow engine.

begin;

alter table public.klyx_workflows
  drop constraint if exists klyx_workflows_mode_check;

alter table public.klyx_workflows
  add constraint klyx_workflows_mode_check
  check (mode in ('request', 'earn', 'personal'));

create or replace function public.klyx_create_or_resume_workflow(
  p_account_id uuid,
  p_profile_id uuid,
  p_conversation_id uuid,
  p_mode text,
  p_context jsonb default '{}'::jsonb
)
returns table (
  workflow_id uuid,
  mode text,
  current_step text,
  status text,
  version bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workflow public.klyx_workflows%rowtype;
  v_initial_step text;
begin
  if p_mode not in ('request', 'earn', 'personal') then
    raise exception 'KLYX_WORKFLOW_MODE_INVALID';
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

  if p_conversation_id is not null
     and not exists (
       select 1
         from public.brain_conversations c
        where c.id = p_conversation_id
          and c.user_id = p_profile_id
     ) then
    raise exception 'KLYX_WORKFLOW_CONVERSATION_PROFILE_MISMATCH';
  end if;

  if p_conversation_id is not null then
    select w.*
      into v_workflow
      from public.klyx_workflows w
     where w.account_id = p_account_id
       and w.conversation_id = p_conversation_id
       and w.mode = p_mode
       and w.status in ('active', 'waiting', 'blocked')
     order by w.updated_at desc
     limit 1
     for update;

    if found then
      if coalesce(p_context, '{}'::jsonb) <> '{}'::jsonb then
        update public.klyx_workflows
           set context = context || p_context,
               updated_at = now()
         where id = v_workflow.id
         returning * into v_workflow;
      end if;

      return query
      select v_workflow.id, v_workflow.mode, v_workflow.current_step,
             v_workflow.status, v_workflow.version;
      return;
    end if;
  end if;

  v_initial_step := case
    when p_mode in ('request', 'personal') then 'intention'
    else 'skill'
  end;

  begin
    insert into public.klyx_workflows (
      account_id,
      profile_id,
      conversation_id,
      mode,
      current_step,
      context
    )
    values (
      p_account_id,
      p_profile_id,
      p_conversation_id,
      p_mode,
      v_initial_step,
      coalesce(p_context, '{}'::jsonb)
    )
    returning * into v_workflow;
  exception when unique_violation then
    select w.*
      into v_workflow
      from public.klyx_workflows w
     where w.account_id = p_account_id
       and w.conversation_id = p_conversation_id
       and w.mode = p_mode
       and w.status in ('active', 'waiting', 'blocked')
     order by w.updated_at desc
     limit 1;
  end;

  if v_workflow.id is null then
    raise exception 'KLYX_WORKFLOW_CREATE_FAILED';
  end if;

  if not exists (
    select 1
      from public.klyx_workflow_steps s
     where s.workflow_id = v_workflow.id
  ) then
    insert into public.klyx_workflow_steps (
      workflow_id,
      step,
      ordinal,
      metadata
    )
    values (
      v_workflow.id,
      v_workflow.current_step,
      1,
      jsonb_build_object('source', 'workflow_created')
    );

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
      v_workflow.id,
      p_account_id,
      'workflow_created',
      'server',
      v_workflow.current_step,
      v_workflow.version,
      jsonb_build_object('mode', p_mode)
    );
  end if;

  return query
  select v_workflow.id, v_workflow.mode, v_workflow.current_step,
         v_workflow.status, v_workflow.version;
end;
$$;

create or replace function public.klyx_transition_workflow(
  p_workflow_id uuid,
  p_account_id uuid,
  p_expected_version bigint,
  p_to_step text,
  p_event_type text,
  p_actor_type text,
  p_payload jsonb default '{}'::jsonb
)
returns table (
  workflow_id uuid,
  mode text,
  current_step text,
  status text,
  version bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workflow public.klyx_workflows%rowtype;
  v_allowed boolean := false;
  v_next_ordinal bigint;
  v_completes_workflow boolean := false;
begin
  if p_actor_type not in ('assistant', 'user', 'server', 'system', 'operator') then
    raise exception 'KLYX_WORKFLOW_ACTOR_INVALID';
  end if;

  select w.*
    into v_workflow
    from public.klyx_workflows w
   where w.id = p_workflow_id
     and w.account_id = p_account_id
   for update;

  if not found then
    raise exception 'KLYX_WORKFLOW_NOT_FOUND';
  end if;

  if v_workflow.version <> p_expected_version then
    raise exception 'KLYX_WORKFLOW_VERSION_CONFLICT';
  end if;

  if v_workflow.status in ('completed', 'cancelled') then
    raise exception 'KLYX_WORKFLOW_TERMINAL';
  end if;

  if v_workflow.mode = 'request' then
    v_allowed := case v_workflow.current_step
      when 'intention' then p_to_step = 'comprehension'
      when 'comprehension' then p_to_step in ('plan', 'intention')
      when 'plan' then p_to_step in ('search', 'comprehension')
      when 'search' then p_to_step in ('matching', 'plan')
      when 'matching' then p_to_step in ('quote', 'search')
      when 'quote' then p_to_step in ('negotiation_confirmation', 'matching')
      when 'negotiation_confirmation' then p_to_step in ('booking', 'quote', 'matching')
      when 'booking' then p_to_step in ('payment', 'negotiation_confirmation')
      when 'payment' then p_to_step in ('execution', 'incident')
      when 'execution' then p_to_step in ('tracking', 'incident')
      when 'tracking' then p_to_step in ('incident', 'closure')
      when 'incident' then p_to_step in ('refund_replacement', 'tracking')
      when 'refund_replacement' then p_to_step in ('tracking', 'closure')
      else false
    end;
  elsif v_workflow.mode = 'earn' then
    v_allowed := case v_workflow.current_step
      when 'skill' then p_to_step = 'opportunities'
      when 'opportunities' then p_to_step in ('eligibility', 'skill')
      when 'eligibility' then p_to_step in ('proposal', 'opportunities')
      when 'proposal' then p_to_step in ('acceptance', 'opportunities')
      when 'acceptance' then p_to_step in ('mission', 'proposal')
      when 'mission' then p_to_step = 'settlement'
      else false
    end;
  else
    v_allowed := case v_workflow.current_step
      when 'intention' then p_to_step = 'comprehension'
      when 'comprehension' then p_to_step in ('plan', 'intention')
      when 'plan' then p_to_step in ('execution', 'comprehension')
      when 'execution' then p_to_step in ('verification', 'plan')
      when 'verification' then p_to_step in ('closure', 'execution')
      else false
    end;
  end if;

  if not v_allowed then
    raise exception 'KLYX_WORKFLOW_TRANSITION_INVALID:%->%',
      v_workflow.current_step, p_to_step;
  end if;

  v_completes_workflow :=
    v_workflow.mode in ('request', 'personal')
    and p_to_step = 'closure';

  select coalesce(max(s.ordinal), 0) + 1
    into v_next_ordinal
    from public.klyx_workflow_steps s
   where s.workflow_id = v_workflow.id;

  update public.klyx_workflow_steps as s
     set exited_at = coalesce(s.exited_at, now())
   where s.workflow_id = v_workflow.id
     and s.exited_at is null;

  update public.klyx_workflows as w
     set current_step = p_to_step,
         status = case when v_completes_workflow then 'completed' else 'active' end,
         version = w.version + 1,
         completed_at = case
           when v_completes_workflow then coalesce(w.completed_at, now())
           else w.completed_at
         end,
         updated_at = now()
   where w.id = v_workflow.id
   returning w.* into v_workflow;

  insert into public.klyx_workflow_steps (
    workflow_id,
    step,
    ordinal,
    metadata
  )
  values (
    v_workflow.id,
    p_to_step,
    v_next_ordinal,
    coalesce(p_payload, '{}'::jsonb)
  );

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
    v_workflow.id,
    v_workflow.account_id,
    left(coalesce(nullif(trim(p_event_type), ''), 'workflow_transition'), 120),
    p_actor_type,
    p_to_step,
    v_workflow.version,
    coalesce(p_payload, '{}'::jsonb)
  );

  return query
  select v_workflow.id, v_workflow.mode, v_workflow.current_step,
         v_workflow.status, v_workflow.version;
end;
$$;

create or replace function public.klyx_resume_orphaned_workflow(
  p_account_id uuid,
  p_profile_id uuid,
  p_conversation_id uuid,
  p_mode text default null
)
returns table (
  workflow_id uuid,
  mode text,
  current_step text,
  status text,
  version bigint
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_workflow public.klyx_workflows%rowtype;
begin
  if p_conversation_id is null then
    raise exception 'KLYX_WORKFLOW_REBIND_CONVERSATION_REQUIRED';
  end if;

  if p_mode is not null and p_mode not in ('request', 'earn', 'personal') then
    raise exception 'KLYX_WORKFLOW_MODE_INVALID';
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

  if not exists (
    select 1
      from public.brain_conversations c
     where c.id = p_conversation_id
       and c.user_id = p_profile_id
  ) then
    raise exception 'KLYX_WORKFLOW_CONVERSATION_PROFILE_MISMATCH';
  end if;

  select w.*
    into v_workflow
    from public.klyx_workflows w
   where w.account_id = p_account_id
     and w.profile_id = p_profile_id
     and w.conversation_id is null
     and w.status in ('active', 'waiting', 'blocked')
     and (p_mode is null or w.mode = p_mode)
   order by w.updated_at desc, w.id desc
   limit 1
   for update;

  if not found then
    return;
  end if;

  if exists (
    select 1
      from public.klyx_workflows other
     where other.id <> v_workflow.id
       and other.account_id = p_account_id
       and other.conversation_id = p_conversation_id
       and other.mode = v_workflow.mode
       and other.status in ('active', 'waiting', 'blocked')
  ) then
    raise exception 'KLYX_WORKFLOW_REBIND_TARGET_CONFLICT';
  end if;

  update public.klyx_workflows as workflow
     set conversation_id = p_conversation_id,
         version = workflow.version + 1,
         updated_at = now()
   where workflow.id = v_workflow.id
   returning workflow.* into v_workflow;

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
    v_workflow.id,
    v_workflow.account_id,
    'workflow_conversation_rebound',
    'server',
    v_workflow.current_step,
    v_workflow.version,
    jsonb_build_object(
      'conversation_id', p_conversation_id,
      'reason', 'conversation_continuity_recovery'
    )
  );

  return query
  select v_workflow.id, v_workflow.mode, v_workflow.current_step,
         v_workflow.status, v_workflow.version;
end;
$$;

commit;
