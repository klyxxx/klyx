-- KLYX Personal Missions — require durable, server-verified evidence for closure.
--
-- Personal mission completion is a separate server-only authority. The ordinary
-- transition RPC may enter verification, but it may not mark a personal mission
-- completed. Completion requires a successful, account- and workflow-scoped
-- read-only provider-search job with a persisted result reference.

begin;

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
set search_path = public, pg_temp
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
    from public.klyx_workflows as w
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
      -- Personal closure is intentionally excluded. It has its own proof-gated RPC below.
      when 'verification' then p_to_step = 'execution'
      else false
    end;
  end if;

  if not v_allowed then
    raise exception 'KLYX_WORKFLOW_TRANSITION_INVALID:%->%',
      v_workflow.current_step, p_to_step;
  end if;

  -- Only the established request lifecycle may close through ordinary transition.
  v_completes_workflow :=
    v_workflow.mode = 'request'
    and p_to_step = 'closure';

  select coalesce(max(s.ordinal), 0) + 1
    into v_next_ordinal
    from public.klyx_workflow_steps as s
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

create or replace function public.klyx_complete_personal_workflow(
  p_workflow_id uuid,
  p_account_id uuid,
  p_expected_version bigint,
  p_evidence jsonb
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
set search_path = public, pg_temp
as $$
declare
  v_workflow public.klyx_workflows%rowtype;
  v_job public.ops_durable_jobs%rowtype;
  v_job_id uuid;
  v_verified_at timestamptz;
  v_result_count integer;
  v_result_ref text;
  v_next_ordinal bigint;
  v_existing_evidence jsonb;
begin
  if p_evidence is null
     or jsonb_typeof(p_evidence) <> 'object'
     or octet_length(p_evidence::text) > 8192
  then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_INVALID';
  end if;

  if (
    p_evidence
      - 'schemaVersion'
      - 'outcome'
      - 'jobId'
      - 'resultRef'
      - 'evidenceType'
      - 'source'
      - 'verifiedAt'
      - 'verifier'
      - 'resultCount'
      - 'resultFingerprint'
  ) <> '{}'::jsonb then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_FIELDS_INVALID';
  end if;

  if jsonb_typeof(p_evidence->'schemaVersion') is distinct from 'number'
     or p_evidence->>'schemaVersion' is distinct from '1'
     or p_evidence->>'outcome' is distinct from 'verified'
     or jsonb_typeof(p_evidence->'jobId') is distinct from 'string'
     or jsonb_typeof(p_evidence->'resultRef') is distinct from 'string'
     or jsonb_typeof(p_evidence->'evidenceType') is distinct from 'string'
     or p_evidence->>'evidenceType' is distinct from 'klyx_provider_search_result'
     or jsonb_typeof(p_evidence->'source') is distinct from 'string'
     or p_evidence->>'source' is distinct from 'klyx_internal_provider_search'
     or jsonb_typeof(p_evidence->'verifiedAt') is distinct from 'string'
     or jsonb_typeof(p_evidence->'verifier') is distinct from 'string'
     or p_evidence->>'verifier' is distinct from 'klyx_server'
  then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_TYPE_INVALID';
  end if;

  begin
    v_job_id := (p_evidence->>'jobId')::uuid;
  exception when others then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_JOB_ID_INVALID';
  end;

  v_result_ref := trim(coalesce(p_evidence->>'resultRef', ''));
  if v_result_ref = '' or length(v_result_ref) > 512 then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_REF_INVALID';
  end if;

  if jsonb_typeof(p_evidence->'resultFingerprint') is distinct from 'string'
     or coalesce(p_evidence->>'resultFingerprint', '') !~ '^[0-9a-f]{64}
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_FINGERPRINT_INVALID';
  end if;

  if jsonb_typeof(p_evidence->'resultCount') is distinct from 'number'
     or coalesce(p_evidence->>'resultCount', '') !~ '^[0-9]{1,2}
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_COUNT_INVALID';
  end if;

  v_result_count := (p_evidence->>'resultCount')::integer;
  if v_result_count < 1 or v_result_count > 48 then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_COUNT_INVALID';
  end if;

  begin
    v_verified_at := (p_evidence->>'verifiedAt')::timestamptz;
  exception when others then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_TIMESTAMP_INVALID';
  end;

  select w.*
    into v_workflow
    from public.klyx_workflows as w
   where w.id = p_workflow_id
     and w.account_id = p_account_id
   for update;

  if not found then
    raise exception 'KLYX_WORKFLOW_NOT_FOUND';
  end if;

  if v_workflow.mode <> 'personal' then
    raise exception 'KLYX_PERSONAL_MISSION_COMPLETION_MODE_INVALID';
  end if;

  -- Make a successful completion retry-safe without allowing a different job
  -- or result to rewrite a completed mission.
  if v_workflow.status = 'completed' and v_workflow.current_step = 'closure' then
    select s.metadata->'verification'
      into v_existing_evidence
      from public.klyx_workflow_steps as s
     where s.workflow_id = v_workflow.id
       and s.step = 'closure'
     order by s.ordinal desc
     limit 1;

    if v_existing_evidence = p_evidence then
      return query
      select v_workflow.id, v_workflow.mode, v_workflow.current_step,
             v_workflow.status, v_workflow.version;
      return;
    end if;

    raise exception 'KLYX_PERSONAL_MISSION_ALREADY_COMPLETED';
  end if;

  if v_workflow.version <> p_expected_version then
    raise exception 'KLYX_WORKFLOW_VERSION_CONFLICT';
  end if;

  if v_workflow.current_step <> 'verification' then
    raise exception 'KLYX_PERSONAL_MISSION_VERIFICATION_REQUIRED';
  end if;

  if v_workflow.status <> 'active' then
    raise exception 'KLYX_PERSONAL_MISSION_NOT_COMPLETABLE';
  end if;

  select j.*
    into v_job
    from public.ops_durable_jobs as j
   where j.id = v_job_id
     and j.account_id = p_account_id
     and j.domain_type = 'personal'
     and j.domain_resource_type = 'workflow'
     and j.domain_resource_id = p_workflow_id::text
     and j.job_type = 'personal_provider_search'
     and j.capability = 'provider_search'
     and j.status = 'succeeded'
     and j.result_ref = v_result_ref
     and j.completed_at is not null
   for key share;

  if not found then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_JOB_NOT_PROVEN';
  end if;

  if v_verified_at is null
     or v_verified_at < v_job.created_at
     or v_verified_at < v_job.completed_at - interval '5 minutes'
     or v_verified_at > now() + interval '5 minutes'
  then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_TIMESTAMP_OUT_OF_RANGE';
  end if;

  select coalesce(max(s.ordinal), 0) + 1
    into v_next_ordinal
    from public.klyx_workflow_steps as s
   where s.workflow_id = v_workflow.id;

  update public.klyx_workflow_steps as s
     set exited_at = coalesce(s.exited_at, now())
   where s.workflow_id = v_workflow.id
     and s.exited_at is null;

  update public.klyx_workflows as w
     set current_step = 'closure',
         status = 'completed',
         version = w.version + 1,
         completed_at = coalesce(w.completed_at, now()),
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
    'closure',
    v_next_ordinal,
    jsonb_build_object(
      'source', 'verified_personal_mission_completion',
      'verification', p_evidence
    )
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
    'personal_mission.verified_and_closed',
    'server',
    'closure',
    v_workflow.version,
    jsonb_build_object(
      'verification', p_evidence,
      'durable_job_id', v_job.id,
      'durable_job_type', v_job.job_type
    )
  );

  return query
  select v_workflow.id, v_workflow.mode, v_workflow.current_step,
         v_workflow.status, v_workflow.version;
end;
$$;

alter function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) owner to postgres;
revoke all on function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) from public, anon, authenticated;
grant execute on function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) to service_role;

alter function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) owner to postgres;
revoke all on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) from public, anon, authenticated;
grant execute on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) to service_role;

comment on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) is
  'Completes a personal mission only from verification with evidence linked to a succeeded, account- and workflow-scoped read-only provider-search durable job.';

commit;

  then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_FINGERPRINT_INVALID';
  end if;

  if coalesce(p_evidence->>'resultCount', '') !~ '^[0-9]{1,2}$' then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_COUNT_INVALID';
  end if;

  v_result_count := (p_evidence->>'resultCount')::integer;
  if v_result_count < 1 or v_result_count > 48 then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_COUNT_INVALID';
  end if;

  begin
    v_verified_at := (p_evidence->>'verifiedAt')::timestamptz;
  exception when others then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_TIMESTAMP_INVALID';
  end;

  select w.*
    into v_workflow
    from public.klyx_workflows as w
   where w.id = p_workflow_id
     and w.account_id = p_account_id
   for update;

  if not found then
    raise exception 'KLYX_WORKFLOW_NOT_FOUND';
  end if;

  if v_workflow.mode <> 'personal' then
    raise exception 'KLYX_PERSONAL_MISSION_COMPLETION_MODE_INVALID';
  end if;

  -- Make a successful completion retry-safe without allowing a different job
  -- or result to rewrite a completed mission.
  if v_workflow.status = 'completed' and v_workflow.current_step = 'closure' then
    select s.metadata->'verification'
      into v_existing_evidence
      from public.klyx_workflow_steps as s
     where s.workflow_id = v_workflow.id
       and s.step = 'closure'
     order by s.ordinal desc
     limit 1;

    if v_existing_evidence->>'jobId' = v_job_id::text
       and v_existing_evidence->>'resultRef' = v_result_ref
       and v_existing_evidence->>'resultFingerprint' = p_evidence->>'resultFingerprint'
    then
      return query
      select v_workflow.id, v_workflow.mode, v_workflow.current_step,
             v_workflow.status, v_workflow.version;
      return;
    end if;

    raise exception 'KLYX_PERSONAL_MISSION_ALREADY_COMPLETED';
  end if;

  if v_workflow.version <> p_expected_version then
    raise exception 'KLYX_WORKFLOW_VERSION_CONFLICT';
  end if;

  if v_workflow.current_step <> 'verification' then
    raise exception 'KLYX_PERSONAL_MISSION_VERIFICATION_REQUIRED';
  end if;

  if v_workflow.status <> 'active' then
    raise exception 'KLYX_PERSONAL_MISSION_NOT_COMPLETABLE';
  end if;

  select j.*
    into v_job
    from public.ops_durable_jobs as j
   where j.id = v_job_id
     and j.account_id = p_account_id
     and j.domain_type = 'personal'
     and j.domain_resource_type = 'workflow'
     and j.domain_resource_id = p_workflow_id::text
     and j.job_type = 'personal_provider_search'
     and j.capability = 'provider_search'
     and j.status = 'succeeded'
     and j.result_ref = v_result_ref
     and j.completed_at is not null
   for key share;

  if not found then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_JOB_NOT_PROVEN';
  end if;

  if v_verified_at < v_job.created_at
     or v_verified_at > now() + interval '5 minutes'
  then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_TIMESTAMP_OUT_OF_RANGE';
  end if;

  select coalesce(max(s.ordinal), 0) + 1
    into v_next_ordinal
    from public.klyx_workflow_steps as s
   where s.workflow_id = v_workflow.id;

  update public.klyx_workflow_steps as s
     set exited_at = coalesce(s.exited_at, now())
   where s.workflow_id = v_workflow.id
     and s.exited_at is null;

  update public.klyx_workflows as w
     set current_step = 'closure',
         status = 'completed',
         version = w.version + 1,
         completed_at = coalesce(w.completed_at, now()),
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
    'closure',
    v_next_ordinal,
    jsonb_build_object(
      'source', 'verified_personal_mission_completion',
      'verification', p_evidence
    )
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
    'personal_mission.verified_and_closed',
    'server',
    'closure',
    v_workflow.version,
    jsonb_build_object(
      'verification', p_evidence,
      'durable_job_id', v_job.id,
      'durable_job_type', v_job.job_type
    )
  );

  return query
  select v_workflow.id, v_workflow.mode, v_workflow.current_step,
         v_workflow.status, v_workflow.version;
end;
$$;

alter function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) owner to postgres;
revoke all on function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) from public, anon, authenticated;
grant execute on function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) to service_role;

alter function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) owner to postgres;
revoke all on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) from public, anon, authenticated;
grant execute on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) to service_role;

comment on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) is
  'Completes a personal mission only from verification with evidence linked to a succeeded, account- and workflow-scoped read-only provider-search durable job.';

commit;

  then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_COUNT_INVALID';
  end if;

  v_result_count := (p_evidence->>'resultCount')::integer;
  if v_result_count < 1 or v_result_count > 48 then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_COUNT_INVALID';
  end if;

  begin
    v_verified_at := (p_evidence->>'verifiedAt')::timestamptz;
  exception when others then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_TIMESTAMP_INVALID';
  end;

  select w.*
    into v_workflow
    from public.klyx_workflows as w
   where w.id = p_workflow_id
     and w.account_id = p_account_id
   for update;

  if not found then
    raise exception 'KLYX_WORKFLOW_NOT_FOUND';
  end if;

  if v_workflow.mode <> 'personal' then
    raise exception 'KLYX_PERSONAL_MISSION_COMPLETION_MODE_INVALID';
  end if;

  -- Make a successful completion retry-safe without allowing a different job
  -- or result to rewrite a completed mission.
  if v_workflow.status = 'completed' and v_workflow.current_step = 'closure' then
    select s.metadata->'verification'
      into v_existing_evidence
      from public.klyx_workflow_steps as s
     where s.workflow_id = v_workflow.id
       and s.step = 'closure'
     order by s.ordinal desc
     limit 1;

    if v_existing_evidence->>'jobId' = v_job_id::text
       and v_existing_evidence->>'resultRef' = v_result_ref
       and v_existing_evidence->>'resultFingerprint' = p_evidence->>'resultFingerprint'
    then
      return query
      select v_workflow.id, v_workflow.mode, v_workflow.current_step,
             v_workflow.status, v_workflow.version;
      return;
    end if;

    raise exception 'KLYX_PERSONAL_MISSION_ALREADY_COMPLETED';
  end if;

  if v_workflow.version <> p_expected_version then
    raise exception 'KLYX_WORKFLOW_VERSION_CONFLICT';
  end if;

  if v_workflow.current_step <> 'verification' then
    raise exception 'KLYX_PERSONAL_MISSION_VERIFICATION_REQUIRED';
  end if;

  if v_workflow.status <> 'active' then
    raise exception 'KLYX_PERSONAL_MISSION_NOT_COMPLETABLE';
  end if;

  select j.*
    into v_job
    from public.ops_durable_jobs as j
   where j.id = v_job_id
     and j.account_id = p_account_id
     and j.domain_type = 'personal'
     and j.domain_resource_type = 'workflow'
     and j.domain_resource_id = p_workflow_id::text
     and j.job_type = 'personal_provider_search'
     and j.capability = 'provider_search'
     and j.status = 'succeeded'
     and j.result_ref = v_result_ref
     and j.completed_at is not null
   for key share;

  if not found then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_JOB_NOT_PROVEN';
  end if;

  if v_verified_at < v_job.created_at
     or v_verified_at > now() + interval '5 minutes'
  then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_TIMESTAMP_OUT_OF_RANGE';
  end if;

  select coalesce(max(s.ordinal), 0) + 1
    into v_next_ordinal
    from public.klyx_workflow_steps as s
   where s.workflow_id = v_workflow.id;

  update public.klyx_workflow_steps as s
     set exited_at = coalesce(s.exited_at, now())
   where s.workflow_id = v_workflow.id
     and s.exited_at is null;

  update public.klyx_workflows as w
     set current_step = 'closure',
         status = 'completed',
         version = w.version + 1,
         completed_at = coalesce(w.completed_at, now()),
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
    'closure',
    v_next_ordinal,
    jsonb_build_object(
      'source', 'verified_personal_mission_completion',
      'verification', p_evidence
    )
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
    'personal_mission.verified_and_closed',
    'server',
    'closure',
    v_workflow.version,
    jsonb_build_object(
      'verification', p_evidence,
      'durable_job_id', v_job.id,
      'durable_job_type', v_job.job_type
    )
  );

  return query
  select v_workflow.id, v_workflow.mode, v_workflow.current_step,
         v_workflow.status, v_workflow.version;
end;
$$;

alter function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) owner to postgres;
revoke all on function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) from public, anon, authenticated;
grant execute on function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) to service_role;

alter function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) owner to postgres;
revoke all on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) from public, anon, authenticated;
grant execute on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) to service_role;

comment on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) is
  'Completes a personal mission only from verification with evidence linked to a succeeded, account- and workflow-scoped read-only provider-search durable job.';

commit;

  then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_FINGERPRINT_INVALID';
  end if;

  if coalesce(p_evidence->>'resultCount', '') !~ '^[0-9]{1,2}$' then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_COUNT_INVALID';
  end if;

  v_result_count := (p_evidence->>'resultCount')::integer;
  if v_result_count < 1 or v_result_count > 48 then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_COUNT_INVALID';
  end if;

  begin
    v_verified_at := (p_evidence->>'verifiedAt')::timestamptz;
  exception when others then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_TIMESTAMP_INVALID';
  end;

  select w.*
    into v_workflow
    from public.klyx_workflows as w
   where w.id = p_workflow_id
     and w.account_id = p_account_id
   for update;

  if not found then
    raise exception 'KLYX_WORKFLOW_NOT_FOUND';
  end if;

  if v_workflow.mode <> 'personal' then
    raise exception 'KLYX_PERSONAL_MISSION_COMPLETION_MODE_INVALID';
  end if;

  -- Make a successful completion retry-safe without allowing a different job
  -- or result to rewrite a completed mission.
  if v_workflow.status = 'completed' and v_workflow.current_step = 'closure' then
    select s.metadata->'verification'
      into v_existing_evidence
      from public.klyx_workflow_steps as s
     where s.workflow_id = v_workflow.id
       and s.step = 'closure'
     order by s.ordinal desc
     limit 1;

    if v_existing_evidence->>'jobId' = v_job_id::text
       and v_existing_evidence->>'resultRef' = v_result_ref
       and v_existing_evidence->>'resultFingerprint' = p_evidence->>'resultFingerprint'
    then
      return query
      select v_workflow.id, v_workflow.mode, v_workflow.current_step,
             v_workflow.status, v_workflow.version;
      return;
    end if;

    raise exception 'KLYX_PERSONAL_MISSION_ALREADY_COMPLETED';
  end if;

  if v_workflow.version <> p_expected_version then
    raise exception 'KLYX_WORKFLOW_VERSION_CONFLICT';
  end if;

  if v_workflow.current_step <> 'verification' then
    raise exception 'KLYX_PERSONAL_MISSION_VERIFICATION_REQUIRED';
  end if;

  if v_workflow.status <> 'active' then
    raise exception 'KLYX_PERSONAL_MISSION_NOT_COMPLETABLE';
  end if;

  select j.*
    into v_job
    from public.ops_durable_jobs as j
   where j.id = v_job_id
     and j.account_id = p_account_id
     and j.domain_type = 'personal'
     and j.domain_resource_type = 'workflow'
     and j.domain_resource_id = p_workflow_id::text
     and j.job_type = 'personal_provider_search'
     and j.capability = 'provider_search'
     and j.status = 'succeeded'
     and j.result_ref = v_result_ref
     and j.completed_at is not null
   for key share;

  if not found then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_JOB_NOT_PROVEN';
  end if;

  if v_verified_at < v_job.created_at
     or v_verified_at > now() + interval '5 minutes'
  then
    raise exception 'KLYX_PERSONAL_MISSION_EVIDENCE_TIMESTAMP_OUT_OF_RANGE';
  end if;

  select coalesce(max(s.ordinal), 0) + 1
    into v_next_ordinal
    from public.klyx_workflow_steps as s
   where s.workflow_id = v_workflow.id;

  update public.klyx_workflow_steps as s
     set exited_at = coalesce(s.exited_at, now())
   where s.workflow_id = v_workflow.id
     and s.exited_at is null;

  update public.klyx_workflows as w
     set current_step = 'closure',
         status = 'completed',
         version = w.version + 1,
         completed_at = coalesce(w.completed_at, now()),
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
    'closure',
    v_next_ordinal,
    jsonb_build_object(
      'source', 'verified_personal_mission_completion',
      'verification', p_evidence
    )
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
    'personal_mission.verified_and_closed',
    'server',
    'closure',
    v_workflow.version,
    jsonb_build_object(
      'verification', p_evidence,
      'durable_job_id', v_job.id,
      'durable_job_type', v_job.job_type
    )
  );

  return query
  select v_workflow.id, v_workflow.mode, v_workflow.current_step,
         v_workflow.status, v_workflow.version;
end;
$$;

alter function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) owner to postgres;
revoke all on function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) from public, anon, authenticated;
grant execute on function public.klyx_transition_workflow(
  uuid, uuid, bigint, text, text, text, jsonb
) to service_role;

alter function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) owner to postgres;
revoke all on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) from public, anon, authenticated;
grant execute on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) to service_role;

comment on function public.klyx_complete_personal_workflow(
  uuid, uuid, bigint, jsonb
) is
  'Completes a personal mission only from verification with evidence linked to a succeeded, account- and workflow-scoped read-only provider-search durable job.';

commit;
