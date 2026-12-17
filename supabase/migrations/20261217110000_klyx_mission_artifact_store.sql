begin;

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.klyx_mission_artifacts (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.accounts(id) on delete cascade,
  profile_id uuid not null references public.profiles(id) on delete restrict,
  workflow_id uuid not null references public.klyx_workflows(id) on delete cascade,
  workflow_action_id uuid not null references public.klyx_workflow_actions(id) on delete cascade,
  artifact_type text not null check (artifact_type ~ '^[a-z][a-z0-9_.-]{1,63}$'),
  schema_version integer not null check (schema_version > 0),
  content jsonb not null check (jsonb_typeof(content) = 'object'),
  canonical_content text not null check (octet_length(canonical_content) between 2 and 262144),
  content_sha256 text not null check (content_sha256 ~ '^[0-9a-f]{64}$'),
  retention_policy_key text not null default 'mission_standard_90d_v1'
    check (retention_policy_key = 'mission_standard_90d_v1'),
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  unique (workflow_action_id, artifact_type),
  unique (id, account_id, profile_id, workflow_id),
  check (expires_at > created_at and expires_at <= created_at + interval '90 days')
);

create index if not exists klyx_mission_artifacts_profile_workflow_idx
  on public.klyx_mission_artifacts(account_id, profile_id, workflow_id, created_at desc);
create index if not exists klyx_mission_artifacts_expiry_idx
  on public.klyx_mission_artifacts(expires_at) where expires_at is not null;

create table if not exists public.klyx_mission_artifact_verifications (
  id uuid primary key default gen_random_uuid(),
  artifact_id uuid not null,
  account_id uuid not null,
  profile_id uuid not null,
  workflow_id uuid not null,
  verifier_key text not null check (verifier_key ~ '^[a-z][a-z0-9_.-]{1,63}$'),
  verifier_version integer not null check (verifier_version > 0),
  verdict text not null check (verdict in ('passed', 'failed', 'inconclusive')),
  artifact_sha256 text not null check (artifact_sha256 ~ '^[0-9a-f]{64}$'),
  factual_accuracy text not null check (factual_accuracy in ('not_assessed', 'partially_assessed', 'verified')),
  checks jsonb not null check (jsonb_typeof(checks) = 'object'),
  created_at timestamptz not null default now(),
  unique (artifact_id, verifier_key, verifier_version),
  foreign key (artifact_id, account_id, profile_id, workflow_id)
    references public.klyx_mission_artifacts(id, account_id, profile_id, workflow_id)
    on delete cascade
);

create index if not exists klyx_mission_artifact_verifications_lookup_idx
  on public.klyx_mission_artifact_verifications(artifact_id, created_at desc);

create or replace function public.klyx_reject_mission_artifact_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'KLYX_MISSION_ARTIFACT_IMMUTABLE';
end;
$$;

drop trigger if exists klyx_mission_artifacts_immutable_update
  on public.klyx_mission_artifacts;
create trigger klyx_mission_artifacts_immutable_update
before update on public.klyx_mission_artifacts
for each row execute function public.klyx_reject_mission_artifact_mutation();

drop trigger if exists klyx_mission_artifact_verifications_immutable_update
  on public.klyx_mission_artifact_verifications;
create trigger klyx_mission_artifact_verifications_immutable_update
before update on public.klyx_mission_artifact_verifications
for each row execute function public.klyx_reject_mission_artifact_mutation();

alter table public.klyx_mission_artifacts enable row level security;
alter table public.klyx_mission_artifact_verifications enable row level security;
revoke all on table public.klyx_mission_artifacts from public, anon, authenticated;
revoke all on table public.klyx_mission_artifact_verifications from public, anon, authenticated;
grant select on table public.klyx_mission_artifacts to service_role;
grant select on table public.klyx_mission_artifact_verifications to service_role;

create or replace function public.klyx_persist_mission_artifact_and_complete_action(
  p_workflow_id uuid,
  p_account_id uuid,
  p_profile_id uuid,
  p_expected_workflow_version bigint,
  p_action_id uuid,
  p_artifact_type text,
  p_schema_version integer,
  p_content jsonb,
  p_content_canonical text,
  p_content_sha256 text,
  p_output_canonical text,
  p_output_sha256 text,
  p_action_result jsonb,
  p_verification_evidence jsonb
)
returns table (
  artifact_id uuid,
  verification_id uuid,
  content_sha256 text,
  expires_at timestamptz,
  created boolean
)
language plpgsql
security definer
set search_path = public, extensions, pg_temp
as $$
declare
  v_workflow public.klyx_workflows%rowtype;
  v_action public.klyx_workflow_actions%rowtype;
  v_artifact public.klyx_mission_artifacts%rowtype;
  v_verification public.klyx_mission_artifact_verifications%rowtype;
  v_artifact_id uuid;
  v_verification_id uuid;
  v_created boolean := false;
  v_expires_at timestamptz;
  v_source_count integer;
begin
  if p_artifact_type is distinct from 'research.web_report'
     or p_schema_version is distinct from 1
     or p_action_result is null
     or jsonb_typeof(p_action_result) is distinct from 'object'
     or p_verification_evidence is null
     or jsonb_typeof(p_verification_evidence) is distinct from 'object'
     or p_content is null
     or jsonb_typeof(p_content) is distinct from 'object'
     or p_content_canonical is null
     or p_output_canonical is null
     or p_content_sha256 is null
     or p_content_sha256 !~ '^[0-9a-f]{64}$'
     or p_output_sha256 is null
     or p_output_sha256 !~ '^[0-9a-f]{64}$'
  then
    raise exception 'KLYX_MISSION_ARTIFACT_INPUT_INVALID';
  end if;

  if octet_length(p_content_canonical) > 262144
     or p_content_canonical::jsonb is distinct from p_content
     or encode(digest(convert_to(p_content_canonical, 'UTF8'), 'sha256'), 'hex')
        is distinct from p_content_sha256
  then
    raise exception 'KLYX_MISSION_ARTIFACT_CONTENT_FINGERPRINT_INVALID';
  end if;

  if octet_length(p_output_canonical) > 300000
     or p_output_canonical::jsonb is distinct from p_action_result->'output'
     or encode(digest(convert_to(p_output_canonical, 'UTF8'), 'sha256'), 'hex')
        is distinct from p_output_sha256
  then
    raise exception 'KLYX_MISSION_ARTIFACT_OUTPUT_FINGERPRINT_INVALID';
  end if;

  if p_action_result->>'schemaVersion' is distinct from '1'
     or p_action_result->>'capabilityId' is distinct from 'research.web.search'
     or p_action_result->>'verification' is distinct from 'source_evidence'
     or p_action_result->>'resultFingerprint' is distinct from p_output_sha256
     or p_action_result->>'resultRef' is distinct from
        ('mission-capability:' || p_action_id::text || ':' || p_output_sha256)
     or p_action_result->'output'->>'artifactType' is distinct from p_artifact_type
     or p_action_result->'output'->>'contentSha256' is distinct from p_content_sha256
     or p_action_result->'output'->>'artifactRef' is distinct from
        ('mission-artifact:' || p_action_id::text || ':' || p_content_sha256)
  then
    raise exception 'KLYX_MISSION_ARTIFACT_ACTION_RESULT_INVALID';
  end if;

  if p_verification_evidence->>'verifierKey' is distinct from 'klyx.web_source_provenance.v1'
     or p_verification_evidence->>'verifierVersion' is distinct from '1'
     or p_verification_evidence->>'verdict' is distinct from 'passed'
     or p_verification_evidence->>'factualAccuracy' is distinct from 'not_assessed'
     or p_verification_evidence->>'artifactSha256' is distinct from p_content_sha256
     or jsonb_typeof(p_verification_evidence->'checks') is distinct from 'object'
  then
    raise exception 'KLYX_MISSION_ARTIFACT_VERIFICATION_INVALID';
  end if;

  if jsonb_typeof(p_content->'sources') is distinct from 'array' then
    raise exception 'KLYX_MISSION_ARTIFACT_SOURCES_INVALID';
  end if;
  v_source_count := jsonb_array_length(p_content->'sources');
  if v_source_count < 1 or v_source_count > 15
     or (p_verification_evidence->>'sourceCount')::integer is distinct from v_source_count
  then
    raise exception 'KLYX_MISSION_ARTIFACT_SOURCES_INVALID';
  end if;

  if not exists (
    select 1
      from public.profiles profile
      join public.accounts account on account.id = p_account_id
     where profile.id = p_profile_id
       and profile.owner_user_id = account.auth_user_id
       and (profile.account_id is null or profile.account_id = p_account_id)
  ) then
    raise exception 'KLYX_WORKFLOW_PROFILE_ACCOUNT_MISMATCH';
  end if;

  select workflow.*
    into v_workflow
    from public.klyx_workflows workflow
   where workflow.id = p_workflow_id
     and workflow.account_id = p_account_id
     and workflow.profile_id = p_profile_id
   for update;

  if not found
     or v_workflow.mode <> 'personal'
     or v_workflow.current_step <> 'plan'
     or v_workflow.status <> 'active'
     or v_workflow.version <> p_expected_workflow_version
  then
    raise exception 'KLYX_MISSION_ARTIFACT_WORKFLOW_VERSION_CONFLICT';
  end if;

  select action.*
    into v_action
    from public.klyx_workflow_actions action
   where action.id = p_action_id
     and action.workflow_id = p_workflow_id
     and action.account_id = p_account_id
   for update;

  if not found
     or v_action.action_type <> 'research.web.search'
     or v_action.status not in ('executing', 'executed')
     or v_action.executor <> 'server'
     or v_action.requires_confirmation is not true
  then
    raise exception 'KLYX_MISSION_ARTIFACT_ACTION_SCOPE_INVALID';
  end if;

  v_expires_at := now() + interval '90 days';
  insert into public.klyx_mission_artifacts (
    account_id, profile_id, workflow_id, workflow_action_id, artifact_type,
    schema_version, content, canonical_content, content_sha256,
    retention_policy_key, expires_at
  )
  values (
    p_account_id, p_profile_id, p_workflow_id, p_action_id, p_artifact_type,
    p_schema_version, p_content, p_content_canonical, p_content_sha256,
    'mission_standard_90d_v1', v_expires_at
  )
  on conflict (workflow_action_id, artifact_type) do nothing
  returning * into v_artifact;

  if found then
    v_artifact_id := v_artifact.id;
    v_expires_at := v_artifact.expires_at;
    v_created := true;
  else
    select artifact.*
      into v_artifact
      from public.klyx_mission_artifacts artifact
     where artifact.workflow_action_id = p_action_id
       and artifact.artifact_type = p_artifact_type
     for update;

    if not found
       or v_artifact.account_id is distinct from p_account_id
       or v_artifact.profile_id is distinct from p_profile_id
       or v_artifact.workflow_id is distinct from p_workflow_id
       or v_artifact.schema_version is distinct from p_schema_version
       or v_artifact.content_sha256 is distinct from p_content_sha256
       or v_artifact.canonical_content is distinct from p_content_canonical
    then
      raise exception 'KLYX_MISSION_ARTIFACT_IDEMPOTENCY_CONFLICT';
    end if;
    v_artifact_id := v_artifact.id;
    v_expires_at := v_artifact.expires_at;
  end if;

  insert into public.klyx_mission_artifact_verifications (
    artifact_id, account_id, profile_id, workflow_id, verifier_key,
    verifier_version, verdict, artifact_sha256, factual_accuracy, checks
  )
  values (
    v_artifact_id, p_account_id, p_profile_id, p_workflow_id,
    'klyx.web_source_provenance.v1', 1, 'passed', p_content_sha256,
    'not_assessed', p_verification_evidence->'checks'
  )
  on conflict (artifact_id, verifier_key, verifier_version) do nothing
  returning id into v_verification_id;

  if v_verification_id is null then
    select verification.*
      into v_verification
      from public.klyx_mission_artifact_verifications verification
     where verification.artifact_id = v_artifact_id
       and verification.verifier_key = 'klyx.web_source_provenance.v1'
       and verification.verifier_version = 1
     for share;

    if not found
       or v_verification.artifact_sha256 is distinct from p_content_sha256
       or v_verification.verdict is distinct from 'passed'
       or v_verification.factual_accuracy is distinct from 'not_assessed'
       or v_verification.checks is distinct from p_verification_evidence->'checks'
    then
      raise exception 'KLYX_MISSION_ARTIFACT_VERIFICATION_IDEMPOTENCY_CONFLICT';
    end if;
    v_verification_id := v_verification.id;
  end if;

  if v_action.status = 'executing' then
    update public.klyx_workflow_actions
       set status = 'executed',
           result = p_action_result,
           error_code = null,
           executed_at = coalesce(executed_at, now()),
           updated_at = now()
     where id = p_action_id
       and account_id = p_account_id
       and status = 'executing';
  elsif v_action.result is distinct from p_action_result then
    raise exception 'KLYX_MISSION_ARTIFACT_ACTION_RESULT_CONFLICT';
  end if;

  if v_created then
    insert into public.klyx_workflow_events (
      workflow_id, account_id, event_type, actor_type, step, workflow_version, payload
    )
    values (
      p_workflow_id, p_account_id, 'mission_artifact_created', 'server', 'plan',
      p_expected_workflow_version,
      jsonb_build_object(
        'artifactId', v_artifact_id,
        'artifactType', p_artifact_type,
        'schemaVersion', p_schema_version,
        'contentSha256', p_content_sha256,
        'verificationId', v_verification_id,
        'verificationVerdict', 'passed',
        'factualAccuracy', 'not_assessed',
        'retentionPolicy', 'mission_standard_90d_v1',
        'expiresAt', v_expires_at,
        'sourceCount', v_source_count
      )
    );
  end if;

  return query
  select v_artifact_id, v_verification_id, p_content_sha256, v_expires_at, v_created;
end;
$$;

alter function public.klyx_persist_mission_artifact_and_complete_action(
  uuid, uuid, uuid, bigint, uuid, text, integer, jsonb, text, text, text, text, jsonb, jsonb
) owner to postgres;
revoke all on function public.klyx_persist_mission_artifact_and_complete_action(
  uuid, uuid, uuid, bigint, uuid, text, integer, jsonb, text, text, text, text, jsonb, jsonb
) from public, anon, authenticated;
grant execute on function public.klyx_persist_mission_artifact_and_complete_action(
  uuid, uuid, uuid, bigint, uuid, text, integer, jsonb, text, text, text, text, jsonb, jsonb
) to service_role;

create or replace function public.klyx_purge_expired_mission_artifacts(p_limit integer default 100)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_artifact record;
  v_deleted bigint := 0;
begin
  if p_limit is null or p_limit < 1 or p_limit > 500 then
    raise exception 'KLYX_MISSION_ARTIFACT_PURGE_LIMIT_INVALID';
  end if;

  for v_artifact in
    select artifact.id, artifact.account_id, artifact.workflow_id,
           artifact.artifact_type, artifact.content_sha256, workflow.version
      from public.klyx_mission_artifacts artifact
      join public.klyx_workflows workflow
        on workflow.id = artifact.workflow_id
       and workflow.account_id = artifact.account_id
     where artifact.expires_at <= now()
     order by artifact.expires_at asc
     limit p_limit
     for update of artifact skip locked
  loop
    insert into public.klyx_workflow_events (
      workflow_id, account_id, event_type, actor_type, step, workflow_version, payload
    )
    values (
      v_artifact.workflow_id, v_artifact.account_id, 'mission_artifact_expired',
      'system', null, v_artifact.version,
      jsonb_build_object(
        'artifactId', v_artifact.id,
        'artifactType', v_artifact.artifact_type,
        'contentSha256', v_artifact.content_sha256
      )
    );

    delete from public.klyx_mission_artifacts where id = v_artifact.id;
    v_deleted := v_deleted + 1;
  end loop;

  return v_deleted;
end;
$$;

alter function public.klyx_purge_expired_mission_artifacts(integer) owner to postgres;
revoke all on function public.klyx_purge_expired_mission_artifacts(integer)
  from public, anon, authenticated;
grant execute on function public.klyx_purge_expired_mission_artifacts(integer)
  to service_role;

comment on table public.klyx_mission_artifacts is
  'Immutable, profile-scoped mission artifacts with canonical JSON fingerprints and explicit expiry metadata. Browser access is revoked.';
comment on table public.klyx_mission_artifact_verifications is
  'Immutable, versioned verifier receipts. Provenance/integrity checks are not equivalent to independent factual verification.';
comment on function public.klyx_persist_mission_artifact_and_complete_action(
  uuid, uuid, uuid, bigint, uuid, text, integer, jsonb, text, text, text, text, jsonb, jsonb
) is
  'Atomically stores a profile-scoped, fingerprinted research artifact, its provenance verification receipt and the completed workflow action.';
comment on function public.klyx_purge_expired_mission_artifacts(integer) is
  'Deletes expired mission artifacts in a bounded batch after appending immutable workflow audit events; not scheduled by this migration.';

commit;