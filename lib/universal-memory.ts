import "server-only";

import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  UNIVERSAL_MEMORY_CONSENT_VERSION,
  buildUniversalMemorySummary,
  parseUniversalMemoryRecord,
  type UniversalMemoryField,
  type UniversalMemoryRecord,
} from "@/lib/universal-memory-contract";

export type UniversalMemoryContext = {
  enabled: boolean;
  memory: UniversalMemoryRecord;
  consentVersion: string | null;
  consentedAt: string | null;
  revokedAt: string | null;
  updatedAt: string | null;
};

export async function loadUniversalMemoryContext(
  profileId: string
): Promise<UniversalMemoryContext> {
  const normalizedProfileId = profileId.trim();

  if (!normalizedProfileId) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_PROFILE_REQUIRED");
  }

  const { data, error } = await supabaseAdmin
    .from("user_preferences")
    .select(
      "universal_memory_enabled, universal_memory, universal_memory_consent_version, universal_memory_consented_at, universal_memory_revoked_at, universal_memory_updated_at"
    )
    .eq("user_id", normalizedProfileId)
    .maybeSingle();

  if (error) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_READ_FAILED", {
      cause: error,
    });
  }

  const enabled =
    data?.universal_memory_enabled === true &&
    data?.universal_memory_consent_version ===
      UNIVERSAL_MEMORY_CONSENT_VERSION &&
    data?.universal_memory_revoked_at == null;

  if (!enabled) {
    return {
      enabled: false,
      memory: {},
      consentVersion: data?.universal_memory_consent_version ?? null,
      consentedAt: data?.universal_memory_consented_at ?? null,
      revokedAt: data?.universal_memory_revoked_at ?? null,
      updatedAt: data?.universal_memory_updated_at ?? null,
    };
  }

  const parsed = parseUniversalMemoryRecord(data?.universal_memory ?? {});

  return {
    enabled: true,
    memory: parsed.memory,
    consentVersion: data?.universal_memory_consent_version ?? null,
    consentedAt: data?.universal_memory_consented_at ?? null,
    revokedAt: null,
    updatedAt: data?.universal_memory_updated_at ?? null,
  };
}

export async function recordUniversalMemoryUsage(input: {
  profileId: string;
  surface: "assistant_mission";
  usedFields: readonly UniversalMemoryField[];
}): Promise<void> {
  const allowedFields = new Set([
    "preferred_language",
    "response_style",
    "home_city",
    "preferred_currency",
    "preferred_units",
  ]);

  const usedFields = [
    ...new Set(
      input.usedFields.filter((field) => allowedFields.has(field))
    ),
  ];

  if (!input.profileId.trim() || usedFields.length === 0) {
    return;
  }

  const { error } = await supabaseAdmin
    .from("user_memory_events")
    .insert({
      user_id: input.profileId,
      event_type: "universal_memory_used",
      event_key: input.surface,
      event_value: {
        schema_version: 1,
        surface: input.surface,
        used_fields: usedFields,
      },
      confidence: 1,
      source: "system",
    });

  if (error) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_AUDIT_FAILED", {
      cause: error,
    });
  }
}

export function buildUniversalMemoryApplication(
  context: UniversalMemoryContext
) {
  if (
    !context.enabled ||
    context.consentVersion !== UNIVERSAL_MEMORY_CONSENT_VERSION
  ) {
    return {
      summary: [],
      usedFields: [] as UniversalMemoryField[],
    };
  }

  return buildUniversalMemorySummary(context.memory);
}
