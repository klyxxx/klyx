import { NextResponse } from "next/server";

import { secureApiErrorResponse } from "@/lib/api-error";
import {
  apiErrorStatus,
  getAuthenticatedProfile,
} from "@/lib/api-auth";
import {
  API_RATE_LIMIT_POLICIES,
  apiRateLimitExceededResponse,
  consumeApiRateLimit,
  rateLimitResponseHeaders,
} from "@/lib/api-rate-limit";
import {
  UNIVERSAL_MEMORY_CONSENT_VERSION,
  parseUniversalMemoryRecord,
  parseUniversalMemoryUpdate,
} from "@/lib/universal-memory-contract";
import { supabaseAdmin } from "@/lib/supabase-admin";

const ROUTE = "/api/memory/universal";
const MAX_REQUEST_BYTES = 8 * 1024;

function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null)
  );
}

async function readBoundedJson(request: Request): Promise<unknown> {
  const declaredLength = request.headers.get("content-length");

  if (declaredLength) {
    const parsedLength = Number(declaredLength);
    if (
      Number.isFinite(parsedLength) &&
      parsedLength > MAX_REQUEST_BYTES
    ) {
      throw new Error("KLYX_UNIVERSAL_MEMORY_REQUEST_TOO_LARGE");
    }
  }

  const reader = request.body?.getReader();
  if (!reader) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_REQUEST_INVALID");
  }

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let byteLength = 0;
  let body = "";

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      byteLength += value.byteLength;
      if (byteLength > MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new Error("KLYX_UNIVERSAL_MEMORY_REQUEST_TOO_LARGE");
      }

      body += decoder.decode(value, { stream: true });
    }

    body += decoder.decode();
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "KLYX_UNIVERSAL_MEMORY_REQUEST_TOO_LARGE"
    ) {
      throw error;
    }

    throw new Error("KLYX_UNIVERSAL_MEMORY_REQUEST_INVALID", {
      cause: error,
    });
  } finally {
    reader.releaseLock();
  }

  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new Error("KLYX_UNIVERSAL_MEMORY_REQUEST_INVALID");
  }
}


function publicError(error: unknown): {
  message?: string;
  status: number;
} {
  const code =
    error instanceof Error ? error.message : "KLYX_UNIVERSAL_MEMORY_FAILED";

  if (code === "KLYX_UNIVERSAL_MEMORY_CONSENT_REQUIRED") {
    return {
      message: "Confirme explicitement le consentement avant d’activer la mémoire.",
      status: 400,
    };
  }

  if (code === "KLYX_UNIVERSAL_MEMORY_REQUEST_TOO_LARGE") {
    return {
      message: "La requête de mémoire est trop volumineuse.",
      status: 413,
    };
  }

  if (
    code.startsWith("KLYX_UNIVERSAL_MEMORY_FIELD_") ||
    code.startsWith("KLYX_UNIVERSAL_MEMORY_LANGUAGE_") ||
    code.startsWith("KLYX_UNIVERSAL_MEMORY_CITY_") ||
    code.startsWith("KLYX_UNIVERSAL_MEMORY_CURRENCY_") ||
    code.startsWith("KLYX_UNIVERSAL_MEMORY_STYLE_") ||
    code.startsWith("KLYX_UNIVERSAL_MEMORY_UNITS_") ||
    code.startsWith("KLYX_UNIVERSAL_MEMORY_OBJECT_") ||
    code.startsWith("KLYX_UNIVERSAL_MEMORY_TOO_MANY_") ||
    code.startsWith("KLYX_UNIVERSAL_MEMORY_REQUEST_")
  ) {
    return {
      message: "Les préférences de mémoire sont invalides.",
      status: 400,
    };
  }

  return {
    status: apiErrorStatus(code),
  };
}

async function consumeMemoryRateLimit(profileId: string) {
  const policy = API_RATE_LIMIT_POLICIES.memoryManage;
  const result = await consumeApiRateLimit(profileId, policy);

  if (!result.allowed) {
    return apiRateLimitExceededResponse(policy, result);
  }

  return {
    policy,
    result,
  };
}

async function setUniversalMemory(input: {
  profileId: string;
  enabled: boolean;
  memory: Record<string, string>;
  suppliedFields: string[];
}) {
  const { data, error } = await supabaseAdmin.rpc(
    "klyx_set_universal_profile_memory",
    {
      p_profile_id: input.profileId,
      p_enabled: input.enabled,
      p_memory: input.memory,
      p_consent_version: UNIVERSAL_MEMORY_CONSENT_VERSION,
      p_event_fields: input.suppliedFields,
    }
  );

  if (error) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_WRITE_FAILED", {
      cause: error,
    });
  }

  if (!isRecord(data)) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_WRITE_RESULT_INVALID");
  }

  return data;
}

export async function GET(request: Request) {
  const startedAt = Date.now();

  try {
    const { profile } = await getAuthenticatedProfile(request);
    const rateLimit = await consumeMemoryRateLimit(profile.id);

    if (rateLimit instanceof Response) {
      return rateLimit;
    }

    const { data, error } = await supabaseAdmin
      .from("user_preferences")
      .select(
        "universal_memory_enabled, universal_memory, universal_memory_consent_version, universal_memory_consented_at, universal_memory_revoked_at, universal_memory_updated_at"
      )
      .eq("user_id", profile.id)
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

    const memory = enabled
      ? parseUniversalMemoryRecord(data?.universal_memory ?? {}).memory
      : {};

    return NextResponse.json(
      {
        enabled,
        memory,
        consentVersion: data?.universal_memory_consent_version ?? null,
        consentedAt: data?.universal_memory_consented_at ?? null,
        revokedAt: data?.universal_memory_revoked_at ?? null,
        updatedAt: data?.universal_memory_updated_at ?? null,
        usagePolicy:
          "KLYX utilise ces préférences uniquement lorsque tu demandes explicitement de les reprendre.",
      },
      {
        headers: rateLimitResponseHeaders(
          rateLimit.policy,
          rateLimit.result
        ),
      }
    );
  } catch (error) {
    const { message, status } = publicError(error);

    return secureApiErrorResponse({
      error,
      event: "universal_memory_read_failed",
      route: ROUTE,
      method: "GET",
      status,
      code: "KLYX_UNIVERSAL_MEMORY_READ_FAILED",
      publicMessage: status < 500 ? message : undefined,
      startedAt,
    });
  }
}

export async function PATCH(request: Request) {
  const startedAt = Date.now();

  try {
    const { profile } = await getAuthenticatedProfile(request);
    const rateLimit = await consumeMemoryRateLimit(profile.id);

    if (rateLimit instanceof Response) {
      return rateLimit;
    }

    const input = parseUniversalMemoryUpdate(await readBoundedJson(request));
    const data = await setUniversalMemory({
      profileId: profile.id,
      enabled: input.enabled,
      memory: input.memory,
      suppliedFields: input.suppliedFields,
    });

    return NextResponse.json(
      {
        ...data,
        message: input.enabled
          ? "Mémoire universelle enregistrée."
          : "Mémoire universelle désactivée et effacée.",
      },
      {
        headers: rateLimitResponseHeaders(
          rateLimit.policy,
          rateLimit.result
        ),
      }
    );
  } catch (error) {
    const { message, status } = publicError(error);

    return secureApiErrorResponse({
      error,
      event: "universal_memory_write_failed",
      route: ROUTE,
      method: "PATCH",
      status,
      code: "KLYX_UNIVERSAL_MEMORY_WRITE_FAILED",
      publicMessage: status < 500 ? message : undefined,
      startedAt,
    });
  }
}

export async function DELETE(request: Request) {
  const startedAt = Date.now();

  try {
    const { profile } = await getAuthenticatedProfile(request);
    const rateLimit = await consumeMemoryRateLimit(profile.id);

    if (rateLimit instanceof Response) {
      return rateLimit;
    }

    const data = await setUniversalMemory({
      profileId: profile.id,
      enabled: false,
      memory: {},
      suppliedFields: [],
    });

    return NextResponse.json(
      {
        ...data,
        message: "Mémoire universelle désactivée et effacée.",
      },
      {
        headers: rateLimitResponseHeaders(
          rateLimit.policy,
          rateLimit.result
        ),
      }
    );
  } catch (error) {
    const { message, status } = publicError(error);

    return secureApiErrorResponse({
      error,
      event: "universal_memory_delete_failed",
      route: ROUTE,
      method: "DELETE",
      status,
      code: "KLYX_UNIVERSAL_MEMORY_DELETE_FAILED",
      publicMessage: status < 500 ? message : undefined,
      startedAt,
    });
  }
}
