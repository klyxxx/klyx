-- KLYX universal profile memory: explicit consent, minimal allowlisted data,
-- server-only mutation, and atomic consent/audit recording.
begin;

alter table public.user_preferences
  add column if not exists universal_memory_enabled boolean not null default false,
  add column if not exists universal_memory jsonb not null default '{}'::jsonb,
  add column if not exists universal_memory_consent_version text,
  add column if not exists universal_memory_consented_at timestamptz,
  add column if not exists universal_memory_revoked_at timestamptz,
  add column if not exists universal_memory_updated_at timestamptz;

do $klyx$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_preferences_universal_memory_object_check'
      and conrelid = 'public.user_preferences'::regclass
  ) then
    alter table public.user_preferences
      add constraint user_preferences_universal_memory_object_check
      check (jsonb_typeof(universal_memory) = 'object');
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_preferences_universal_memory_keys_check'
      and conrelid = 'public.user_preferences'::regclass
  ) then
    alter table public.user_preferences
      add constraint user_preferences_universal_memory_keys_check
      check (
        universal_memory
          - array[
              'preferred_language',
              'response_style',
              'home_city',
              'preferred_currency',
              'preferred_units'
            ]::text[] = '{}'::jsonb
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_preferences_universal_memory_language_check'
      and conrelid = 'public.user_preferences'::regclass
  ) then
    alter table public.user_preferences
      add constraint user_preferences_universal_memory_language_check
      check (
        not (universal_memory ? 'preferred_language')
        or (
          jsonb_typeof(universal_memory -> 'preferred_language') = 'string'
          and length(universal_memory ->> 'preferred_language') between 2 and 12
          and (universal_memory ->> 'preferred_language') ~ '^[a-z]{2,3}(-[A-Z]{2})?$'
        )
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_preferences_universal_memory_style_check'
      and conrelid = 'public.user_preferences'::regclass
  ) then
    alter table public.user_preferences
      add constraint user_preferences_universal_memory_style_check
      check (
        not (universal_memory ? 'response_style')
        or (
          jsonb_typeof(universal_memory -> 'response_style') = 'string'
          and universal_memory ->> 'response_style' in ('concise', 'balanced', 'detailed')
        )
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_preferences_universal_memory_city_check'
      and conrelid = 'public.user_preferences'::regclass
  ) then
    alter table public.user_preferences
      add constraint user_preferences_universal_memory_city_check
      check (
        not (universal_memory ? 'home_city')
        or (
          jsonb_typeof(universal_memory -> 'home_city') = 'string'
          and length(universal_memory ->> 'home_city') between 1 and 100
          and (universal_memory ->> 'home_city') !~ '[[:cntrl:]]'
        )
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_preferences_universal_memory_currency_check'
      and conrelid = 'public.user_preferences'::regclass
  ) then
    alter table public.user_preferences
      add constraint user_preferences_universal_memory_currency_check
      check (
        not (universal_memory ? 'preferred_currency')
        or (
          jsonb_typeof(universal_memory -> 'preferred_currency') = 'string'
          and (universal_memory ->> 'preferred_currency') ~ '^[A-Z]{3}$'
        )
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_preferences_universal_memory_units_check'
      and conrelid = 'public.user_preferences'::regclass
  ) then
    alter table public.user_preferences
      add constraint user_preferences_universal_memory_units_check
      check (
        not (universal_memory ? 'preferred_units')
        or (
          jsonb_typeof(universal_memory -> 'preferred_units') = 'string'
          and universal_memory ->> 'preferred_units' in ('metric', 'imperial')
        )
      );
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'user_preferences_universal_memory_consent_check'
      and conrelid = 'public.user_preferences'::regclass
  ) then
    alter table public.user_preferences
      add constraint user_preferences_universal_memory_consent_check
      check (
        (
          universal_memory_enabled
          and universal_memory_consent_version = 'klyx-universal-memory-v1'
          and universal_memory_consented_at is not null
          and universal_memory_revoked_at is null
        )
        or
        (
          not universal_memory_enabled
          and universal_memory = '{}'::jsonb
        )
      );
  end if;
end;
$klyx$;

comment on column public.user_preferences.universal_memory is
  'Allowlisted, non-sensitive, user-entered preferences for the universal assistant. Server-only; blank unless explicit consent is active.';

comment on column public.user_preferences.universal_memory_enabled is
  'Explicit per-profile consent for universal assistant memory; defaults to false.';

create or replace function public.klyx_set_universal_profile_memory(
  p_profile_id uuid,
  p_enabled boolean,
  p_memory jsonb,
  p_consent_version text,
  p_event_fields text[] default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_now timestamptz := clock_timestamp();
  v_previous_memory jsonb := '{}'::jsonb;
  v_previous_enabled boolean := false;
  v_previous_consented_at timestamptz;
  v_previous_consent_version text;
  v_memory jsonb := '{}'::jsonb;
  v_fields text[] := '{}'::text[];
  v_event_type text;
  v_consented_at timestamptz;
  v_revoked_at timestamptz;
  v_consent_version text;
begin
  if p_profile_id is null or p_enabled is null then
    raise exception 'KLYX_UNIVERSAL_MEMORY_IDENTITY_REQUIRED';
  end if;

  perform 1
  from public.profiles
  where id = p_profile_id
  for update;

  if not found then
    raise exception 'KLYX_UNIVERSAL_MEMORY_PROFILE_NOT_FOUND';
  end if;

  select
    coalesce(universal_memory, '{}'::jsonb),
    coalesce(universal_memory_enabled, false),
    universal_memory_consented_at,
    universal_memory_consent_version
  into
    v_previous_memory,
    v_previous_enabled,
    v_previous_consented_at,
    v_previous_consent_version
  from public.user_preferences
  where user_id = p_profile_id
  for update;

  if p_enabled then
    if p_consent_version is distinct from 'klyx-universal-memory-v1' then
      raise exception 'KLYX_UNIVERSAL_MEMORY_CONSENT_VERSION_INVALID';
    end if;

    if p_memory is null or jsonb_typeof(p_memory) <> 'object' then
      raise exception 'KLYX_UNIVERSAL_MEMORY_OBJECT_INVALID';
    end if;

    if (
      p_memory
        - array[
            'preferred_language',
            'response_style',
            'home_city',
            'preferred_currency',
            'preferred_units'
          ]::text[]
    ) <> '{}'::jsonb then
      raise exception 'KLYX_UNIVERSAL_MEMORY_FIELD_NOT_ALLOWED';
    end if;

    if (
      p_memory ? 'preferred_language'
      and (
        jsonb_typeof(p_memory -> 'preferred_language') <> 'string'
        or length(p_memory ->> 'preferred_language') not between 2 and 12
        or (p_memory ->> 'preferred_language') !~ '^[a-z]{2,3}(-[A-Z]{2})?$'
      )
    ) then
      raise exception 'KLYX_UNIVERSAL_MEMORY_LANGUAGE_INVALID';
    end if;

    if (
      p_memory ? 'response_style'
      and (
        jsonb_typeof(p_memory -> 'response_style') <> 'string'
        or p_memory ->> 'response_style' not in ('concise', 'balanced', 'detailed')
      )
    ) then
      raise exception 'KLYX_UNIVERSAL_MEMORY_STYLE_INVALID';
    end if;

    if (
      p_memory ? 'home_city'
      and (
        jsonb_typeof(p_memory -> 'home_city') <> 'string'
        or length(p_memory ->> 'home_city') not between 1 and 100
        or (p_memory ->> 'home_city') ~ '[[:cntrl:]]'
      )
    ) then
      raise exception 'KLYX_UNIVERSAL_MEMORY_CITY_INVALID';
    end if;

    if (
      p_memory ? 'preferred_currency'
      and (
        jsonb_typeof(p_memory -> 'preferred_currency') <> 'string'
        or (p_memory ->> 'preferred_currency') !~ '^[A-Z]{3}$'
      )
    ) then
      raise exception 'KLYX_UNIVERSAL_MEMORY_CURRENCY_INVALID';
    end if;

    if (
      p_memory ? 'preferred_units'
      and (
        jsonb_typeof(p_memory -> 'preferred_units') <> 'string'
        or p_memory ->> 'preferred_units' not in ('metric', 'imperial')
      )
    ) then
      raise exception 'KLYX_UNIVERSAL_MEMORY_UNITS_INVALID';
    end if;

    v_memory := p_memory;
    select coalesce(array_agg(distinct field order by field), '{}'::text[])
    into v_fields
    from unnest(coalesce(p_event_fields, '{}'::text[])) as supplied(field);

    if cardinality(v_fields) > 5
      or array_position(v_fields, null) is not null then
      raise exception 'KLYX_UNIVERSAL_MEMORY_AUDIT_FIELDS_INVALID';
    end if;

    if exists (
      select 1
      from unnest(v_fields) as audit_fields(field)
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
      raise exception 'KLYX_UNIVERSAL_MEMORY_AUDIT_FIELDS_INVALID';
    end if;

    v_event_type := case
      when v_previous_enabled then 'universal_memory_updated'
      else 'universal_memory_enabled'
    end;
    v_consent_version := p_consent_version;
    v_consented_at := case
      when v_previous_enabled then v_previous_consented_at
      else v_now
    end;
    v_revoked_at := null;
  else
    select coalesce(array_agg(key order by key), '{}'::text[])
    into v_fields
    from jsonb_object_keys(v_previous_memory) as memory_keys(field);

    v_memory := '{}'::jsonb;
    v_event_type := 'universal_memory_disabled';
    v_consent_version := v_previous_consent_version;
    v_consented_at := v_previous_consented_at;
    v_revoked_at := v_now;
  end if;

  insert into public.user_preferences (
    user_id,
    universal_memory_enabled,
    universal_memory,
    universal_memory_consent_version,
    universal_memory_consented_at,
    universal_memory_revoked_at,
    universal_memory_updated_at,
    updated_at
  )
  values (
    p_profile_id,
    p_enabled,
    v_memory,
    v_consent_version,
    v_consented_at,
    v_revoked_at,
    v_now,
    v_now
  )
  on conflict (user_id)
  do update set
    universal_memory_enabled = excluded.universal_memory_enabled,
    universal_memory = excluded.universal_memory,
    universal_memory_consent_version = excluded.universal_memory_consent_version,
    universal_memory_consented_at = excluded.universal_memory_consented_at,
    universal_memory_revoked_at = excluded.universal_memory_revoked_at,
    universal_memory_updated_at = excluded.universal_memory_updated_at,
    updated_at = excluded.updated_at;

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
    v_event_type,
    'universal_profile_memory',
    jsonb_build_object(
      'schema_version', 1,
      'fields', to_jsonb(v_fields),
      'consent_version', v_consent_version
    ),
    1,
    'user'
  );

  return jsonb_build_object(
    'enabled', p_enabled,
    'memory', v_memory,
    'consentVersion', v_consent_version,
    'consentedAt', v_consented_at,
    'revokedAt', v_revoked_at,
    'updatedAt', v_now
  );
end;
$$;

revoke all on function public.klyx_set_universal_profile_memory(
  uuid, boolean, jsonb, text, text[]
) from public, anon, authenticated;
grant execute on function public.klyx_set_universal_profile_memory(
  uuid, boolean, jsonb, text, text[]
) to service_role;

commit;
