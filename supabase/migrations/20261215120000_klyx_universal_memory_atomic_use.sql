-- Serialize memory disclosure with consent updates/revocations.
-- The field-only usage audit and preference read commit atomically.
begin;

create or replace function public.klyx_load_universal_profile_memory_for_use(
  p_profile_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_enabled boolean := false;
  v_memory jsonb := '{}'::jsonb;
  v_consent_version text;
  v_consented_at timestamptz;
  v_revoked_at timestamptz;
  v_updated_at timestamptz;
  v_fields text[] := '{}'::text[];
begin
  if p_profile_id is null then
    raise exception 'KLYX_UNIVERSAL_MEMORY_IDENTITY_REQUIRED';
  end if;

  -- Use the same lock order as klyx_set_universal_profile_memory.
  -- This serializes a memory disclosure against a profile consent change.
  perform 1
  from public.profiles
  where id = p_profile_id
  for update;

  if not found then
    raise exception 'KLYX_UNIVERSAL_MEMORY_PROFILE_NOT_FOUND';
  end if;

  select
    coalesce(universal_memory_enabled, false),
    coalesce(universal_memory, '{}'::jsonb),
    universal_memory_consent_version,
    universal_memory_consented_at,
    universal_memory_revoked_at,
    universal_memory_updated_at
  into
    v_enabled,
    v_memory,
    v_consent_version,
    v_consented_at,
    v_revoked_at,
    v_updated_at
  from public.user_preferences
  where user_id = p_profile_id
  for update;

  if not found then
    return jsonb_build_object(
      'enabled', false,
      'memory', '{}'::jsonb,
      'consentVersion', null,
      'consentedAt', null,
      'revokedAt', null,
      'updatedAt', null
    );
  end if;

  if (
    not v_enabled
    or v_consent_version is distinct from 'klyx-universal-memory-v1'
    or v_revoked_at is not null
  ) then
    return jsonb_build_object(
      'enabled', false,
      'memory', '{}'::jsonb,
      'consentVersion', v_consent_version,
      'consentedAt', v_consented_at,
      'revokedAt', v_revoked_at,
      'updatedAt', v_updated_at
    );
  end if;

  if jsonb_typeof(v_memory) is distinct from 'object' then
    raise exception 'KLYX_UNIVERSAL_MEMORY_OBJECT_INVALID';
  end if;

  select coalesce(array_agg(key order by key), '{}'::text[])
  into v_fields
  from jsonb_object_keys(v_memory) as memory_keys(key);

  if cardinality(v_fields) > 5
    or exists (
      select 1
      from unnest(v_fields) as fields(field)
      where field <> all (
        array[
          'preferred_language',
          'response_style',
          'home_city',
          'preferred_currency',
          'preferred_units'
        ]::text[]
      )
    ) then
    raise exception 'KLYX_UNIVERSAL_MEMORY_FIELD_NOT_ALLOWED';
  end if;

  -- The event contains field names only, never preference values.
  -- A failed audit insert aborts this transaction and returns no memory.
  if cardinality(v_fields) > 0 then
    insert into public.user_memory_events (
      user_id,
      event_type,
      event_key,
      event_value,
      confidence,
      source
    )
    values (
      p_profile_id,
      'universal_memory_used',
      'assistant_mission',
      jsonb_build_object(
        'schema_version', 1,
        'surface', 'assistant_mission',
        'used_fields', to_jsonb(v_fields)
      ),
      1,
      'system'
    );
  end if;

  return jsonb_build_object(
    'enabled', true,
    'memory', v_memory,
    'consentVersion', v_consent_version,
    'consentedAt', v_consented_at,
    'revokedAt', null,
    'updatedAt', coalesce(v_updated_at, v_now)
  );
end;
$$;

revoke all on function public.klyx_load_universal_profile_memory_for_use(
  uuid
) from public, anon, authenticated;
grant execute on function public.klyx_load_universal_profile_memory_for_use(
  uuid
) to service_role;

commit;
