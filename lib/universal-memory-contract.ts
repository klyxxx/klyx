export const UNIVERSAL_MEMORY_CONSENT_VERSION = "klyx-universal-memory-v1";

export const UNIVERSAL_MEMORY_FIELD_KEYS = [
  "preferred_language",
  "response_style",
  "home_city",
  "preferred_currency",
  "preferred_units",
] as const;

export type UniversalMemoryField =
  (typeof UNIVERSAL_MEMORY_FIELD_KEYS)[number];

export type UniversalMemoryRecord = Partial<
  Record<UniversalMemoryField, string>
>;

export type ParsedUniversalMemory = {
  memory: UniversalMemoryRecord;
  suppliedFields: UniversalMemoryField[];
};

const RESPONSE_STYLES = ["concise", "balanced", "detailed"] as const;
const PREFERRED_UNITS = ["metric", "imperial"] as const;

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value)
  ) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function optionalText(
  value: unknown,
  field: UniversalMemoryField,
  maxLength: number
): string | null {
  if (value === undefined || value === null || value === "") {
    return null;
  }

  if (typeof value !== "string") {
    throw new Error("KLYX_UNIVERSAL_MEMORY_FIELD_INVALID");
  }

  const normalized = value.trim();

  if (
    !normalized ||
    normalized.length > maxLength ||
    /[\u0000-\u001f\u007f]/u.test(normalized)
  ) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_FIELD_INVALID");
  }

  if (field === "preferred_language") {
    if (!/^[a-z]{2,3}(?:-[A-Z]{2})?$/u.test(normalized)) {
      throw new Error("KLYX_UNIVERSAL_MEMORY_LANGUAGE_INVALID");
    }
  }

  if (field === "home_city" && normalized.length > 100) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_CITY_INVALID");
  }

  if (
    field === "preferred_currency" &&
    !/^[A-Z]{3}$/u.test(normalized)
  ) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_CURRENCY_INVALID");
  }

  if (
    field === "response_style" &&
    !RESPONSE_STYLES.includes(normalized as (typeof RESPONSE_STYLES)[number])
  ) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_STYLE_INVALID");
  }

  if (
    field === "preferred_units" &&
    !PREFERRED_UNITS.includes(normalized as (typeof PREFERRED_UNITS)[number])
  ) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_UNITS_INVALID");
  }

  return normalized;
}

/**
 * Accepts only an allowlisted, flat preference record. Null values remove an
 * existing key. It deliberately rejects free-form notes and unknown fields.
 */
export function parseUniversalMemoryRecord(
  input: unknown
): ParsedUniversalMemory {
  if (!isPlainRecord(input)) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_OBJECT_INVALID");
  }

  const allowed = new Set<string>(UNIVERSAL_MEMORY_FIELD_KEYS);
  const suppliedFields = Object.keys(input);

  if (suppliedFields.length > UNIVERSAL_MEMORY_FIELD_KEYS.length) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_TOO_MANY_FIELDS");
  }

  if (suppliedFields.some((field) => !allowed.has(field))) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_FIELD_NOT_ALLOWED");
  }

  const memory: UniversalMemoryRecord = {};

  for (const field of UNIVERSAL_MEMORY_FIELD_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(input, field)) continue;

    const value = optionalText(
      input[field],
      field,
      field === "home_city" ? 100 : 32
    );

    if (value !== null) {
      memory[field] = value;
    }
  }

  return {
    memory,
    suppliedFields: suppliedFields as UniversalMemoryField[],
  };
}

export function wantsUniversalMemory(text: string): boolean {
  const normalized = text
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[’']/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  const explicitRequests = [
    "utilise ma memoire",
    "utilise mes preferences",
    "reprends mes preferences",
    "selon mes preferences",
    "selon mes habitudes",
  ];

  return explicitRequests.some((phrase) => normalized.includes(phrase));
}

export function buildUniversalMemorySummary(
  memory: UniversalMemoryRecord
): {
  summary: string[];
  usedFields: UniversalMemoryField[];
} {
  const summary: string[] = [];
  const usedFields: UniversalMemoryField[] = [];

  if (memory.preferred_language) {
    summary.push("Langue préférée : " + memory.preferred_language + ".");
    usedFields.push("preferred_language");
  }

  if (memory.response_style) {
    const labels = {
      concise: "concis",
      balanced: "équilibré",
      detailed: "détaillé",
    } as const;

    summary.push(
      "Style de réponse préféré : " +
        labels[memory.response_style as keyof typeof labels] +
        "."
    );
    usedFields.push("response_style");
  }

  if (memory.home_city) {
    summary.push("Ville habituelle : " + memory.home_city + ".");
    usedFields.push("home_city");
  }

  if (memory.preferred_currency) {
    summary.push("Devise préférée : " + memory.preferred_currency + ".");
    usedFields.push("preferred_currency");
  }

  if (memory.preferred_units) {
    summary.push(
      "Unités préférées : " +
        (memory.preferred_units === "metric" ? "métriques" : "impériales") +
        "."
    );
    usedFields.push("preferred_units");
  }

  return {
    summary,
    usedFields,
  };
}

export function universalMemoryFieldLabels(
  fields: readonly UniversalMemoryField[]
): string[] {
  const labels: Record<UniversalMemoryField, string> = {
    preferred_language: "langue",
    response_style: "style de réponse",
    home_city: "ville habituelle",
    preferred_currency: "devise",
    preferred_units: "unités",
  };

  return [...new Set(fields)].map((field) => labels[field]);
}


export type UniversalMemoryUpdate = {
  enabled: boolean;
  memory: Record<string, string>;
  suppliedFields: UniversalMemoryField[];
};

/**
 * Parses the API consent boundary independently of the HTTP transport.
 * Enabling memory requires a separate affirmative consent flag.
 */
export function parseUniversalMemoryUpdate(
  input: unknown
): UniversalMemoryUpdate {
  if (!isPlainRecord(input)) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_REQUEST_INVALID");
  }

  const allowedKeys = new Set(["enabled", "consentAccepted", "memory"]);
  if (Object.keys(input).some((key) => !allowedKeys.has(key))) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_FIELD_NOT_ALLOWED");
  }

  if (
    typeof input.enabled !== "boolean" ||
    typeof input.consentAccepted !== "boolean"
  ) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_REQUEST_INVALID");
  }

  if (input.enabled && input.consentAccepted !== true) {
    throw new Error("KLYX_UNIVERSAL_MEMORY_CONSENT_REQUIRED");
  }

  if (!input.enabled) {
    return {
      enabled: false,
      memory: {},
      suppliedFields: [],
    };
  }

  const parsedMemory = parseUniversalMemoryRecord(input.memory ?? {});
  const memory = Object.fromEntries(
    Object.entries(parsedMemory.memory).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string"
    )
  );

  return {
    enabled: true,
    memory,
    suppliedFields: parsedMemory.suppliedFields,
  };
}
