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

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  );
}

/**
 * Reads and audits an authorized memory use in one database transaction.
 * The RPC locks the profile and preference rows in the same order as consent
 * updates/revocations, checks the current consent version and writes only
 * field names to user_memory_events before returning any values.
 */
export async function loadAndAuditUniversalMemoryForUse(
  profileId: string
): Promise<UniversalMemoryContext> {
  const normalizedProfileId = profileId.trim();

  if (!normalizedProfileId) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_PROFILE_REQUIRED");
  }

  const { data, error } = await supabaseAdmin.rpc(
    "klyx_load_universal_profile_memory_for_use",
    {
      p_profile_id: normalizedProfileId,
    }
  );

  if (error) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_READ_AUDIT_FAILED", {
      cause: error,
    });
  }

  if (!isRecord(data) || typeof data.enabled !== "boolean") {
    throw new Error("KLYX_UNIVERSAL_MEMORY_READ_RESULT_INVALID");
  }

  const consentVersion =
    typeof data.consentVersion === "string" ? data.consentVersion : null;
  const consentedAt =
    typeof data.consentedAt === "string" ? data.consentedAt : null;
  const revokedAt =
    typeof data.revokedAt === "string" ? data.revokedAt : null;
  const updatedAt =
    typeof data.updatedAt === "string" ? data.updatedAt : null;

  const enabled =
    data.enabled === true &&
    consentVersion === UNIVERSAL_MEMORY_CONSENT_VERSION &&
    revokedAt === null;

  if (!enabled) {
    return {
      enabled: false,
      memory: {},
      consentVersion,
      consentedAt,
      revokedAt,
      updatedAt,
    };
  }

  const parsed = parseUniversalMemoryRecord(data.memory ?? {});

  return {
    enabled: true,
    memory: parsed.memory,
    consentVersion,
    consentedAt,
    revokedAt: null,
    updatedAt,
  };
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
