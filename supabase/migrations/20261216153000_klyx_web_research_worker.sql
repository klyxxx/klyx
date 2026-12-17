begin;

-- Extends the canonical mission-action enqueue RPC in place. The existing

-- workflow-action and durable-job tables remain the only execution authorities.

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
  p_confirmation_granted boolean,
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
  v_binding jsonb;
  v_confirmation public.klyx_workflow_confirmations%rowtype;
begin
  -- Only fixed read-only mission handlers are dispatchable. Web research
  -- requires a distinct explicit confirmation and exactly one objective input.
  if p_capability_id not in (
       'mission.workflow.find_latest_active',
       'research.web.search'
     )
     or p_capability_version is distinct from 1
  then
    raise exception 'KLYX_MISSION_CAPABILITY_NOT_DISPATCHABLE';
  end if;

  if p_confirmation_granted is distinct from
     (p_capability_id = 'research.web.search')
  then
    raise exception 'KLYX_MISSION_CAPABILITY_CONFIRMATION_REQUIRED';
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

  if jsonb_array_length(v_plan_step_definition->'dependsOn') <> 0 then
    raise exception 'KLYX_MISSION_CAPABILITY_PLAN_STEP_INVALID';
  end if;

  if p_capability_id = 'mission.workflow.find_latest_active' then
    if jsonb_array_length(v_plan_step_definition->'inputBindings') <> 0 then
      raise exception 'KLYX_MISSION_CAPABILITY_PLAN_STEP_INVALID';
    end if;
  elsif p_capability_id = 'research.web.search' then
    if jsonb_array_length(v_plan_step_definition->'inputBindings') <> 1 then
      raise exception 'KLYX_MISSION_CAPABILITY_PLAN_STEP_INVALID';
    end if;

    v_binding := v_plan_step_definition->'inputBindings'->0;
    if v_binding is distinct from jsonb_build_object(
         'inputKey', 'query',
         'source', jsonb_build_object('kind', 'objective')
       )
       or (v_plan->>'objective') is distinct from
          (v_workflow.context->>'missionObjective')
    then
      raise exception 'KLYX_MISSION_CAPABILITY_PLAN_STEP_INVALID';
    end if;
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
    'confirmationGranted', p_confirmation_granted,
    'durableWorkerKey', case p_capability_id
      when 'mission.workflow.find_latest_active'
        then 'mission.workflow.find_latest_active.v1'
      when 'research.web.search'
        then 'research.web.search.v1'
    end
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
    result,
    authorized_at
  )
  values (
    p_workflow_id,
    p_account_id,
    p_capability_id,
    'read',
    p_confirmation_granted,
    'server',
    'server',
    'authorized',
    p_idempotency_key,
    v_input,
    v_authorization_context,
    '{}'::jsonb,
    now()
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
       or v_action.requires_confirmation is distinct from p_confirmation_granted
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

  -- Persist the explicit approval against the authenticated profile and exact
  -- plan step. Replays must match the original approved decision.
  if p_capability_id = 'research.web.search' then
    insert into public.klyx_workflow_confirmations (
      workflow_id,
      action_id,
      account_id,
      confirmation_type,
      decision,
      decided_by_profile_id,
      decision_context,
      requested_at,
      decided_at
    )
    values (
      p_workflow_id,
      v_action_id,
      p_account_id,
      'user',
      'approved',
      p_profile_id,
      jsonb_build_object(
        'source', 'klyx_mission_research_confirmation',
        'capabilityId', p_capability_id,
        'planFingerprint', p_plan_fingerprint,
        'stepId', p_step_id,
        'confirmationVersion', 1
      ),
      now(),
      now()
    )
    on conflict (action_id, confirmation_type) do nothing;

    select confirmation.*
      into v_confirmation
      from public.klyx_workflow_confirmations confirmation
     where confirmation.action_id = v_action_id
       and confirmation.workflow_id = p_workflow_id
       and confirmation.account_id = p_account_id
       and confirmation.confirmation_type = 'user'
     for share;

    if not found
       or v_confirmation.decision is distinct from 'approved'
       or v_confirmation.decided_by_profile_id is distinct from p_profile_id
       or v_confirmation.decision_context is distinct from jsonb_build_object(
         'source', 'klyx_mission_research_confirmation',
         'capabilityId', p_capability_id,
         'planFingerprint', p_plan_fingerprint,
         'stepId', p_step_id,
         'confirmationVersion', 1
       )
    then
      raise exception 'KLYX_MISSION_CAPABILITY_CONFIRMATION_RECORD_INVALID';
    end if;
  end if;

  -- Persisted action + explicit confirmation + durable queue insertion share
  -- this SQL transaction. The canonical queue remains the only retry/DLQ authority.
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
      -- A paid provider search is single-attempt. An unknown transport outcome
      -- must never automatically issue another billable search.
      p_max_attempts => case
        when p_capability_id = 'research.web.search' then 1
        else 5
      end,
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
  uuid, uuid, uuid, bigint, uuid, text, text, text, integer, boolean, text
) owner to postgres;

revoke all on function public.klyx_enqueue_mission_capability_job(
  uuid, uuid, uuid, bigint, uuid, text, text, text, integer, boolean, text
) from public, anon, authenticated;

grant execute on function public.klyx_enqueue_mission_capability_job(
  uuid, uuid, uuid, bigint, uuid, text, text, text, integer, boolean, text
) to service_role;

comment on function public.klyx_enqueue_mission_capability_job(
  uuid, uuid, uuid, bigint, uuid, text, text, text, integer, boolean, text
) is 'Atomically records and enqueues fixed read-only mission capabilities. Research requires explicit per-mission confirmation, an objective-only input and a single durable-job attempt to avoid duplicate paid searches.';

commit;
