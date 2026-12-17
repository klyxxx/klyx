import { createHash } from "node:crypto";

export type PlainRecord = Record<string, unknown>;

const VERIFIER_KEY = "klyx.web_source_provenance.v1";
const VERIFIER_VERSION = 1;
const MAX_CANONICAL_BYTES = 262_144;
const TOOL_COST_MICRO_USD = 10_000;
const INPUT_COST_MICRO_USD_PER_TOKEN = 8;
const OUTPUT_COST_MICRO_USD_PER_TOKEN = 40;

function isRecord(value: unknown): value is PlainRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.keys(value).sort().map((key) => [key, canonicalValue(value[key])])
  );
}

export function canonicalizeKlyxMissionArtifact(value: unknown): string {
  return JSON.stringify(canonicalValue(value));
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function requiredText(value: unknown, maximum: number, code: string): string {
  if (typeof value !== "string") throw new Error(code);
  const normalized = value.trim();
  if (!normalized || normalized.length > maximum) throw new Error(code);
  return normalized;
}

function positiveTokenCount(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) {
    throw new Error("KLYX_MISSION_ARTIFACT_USAGE_INVALID");
  }
  return value;
}

function safeSourceUrl(value: unknown): URL {
  if (typeof value !== "string" || value.length > 2_048) {
    throw new Error("KLYX_MISSION_ARTIFACT_SOURCE_URL_INVALID");
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("KLYX_MISSION_ARTIFACT_SOURCE_URL_INVALID");
  }
  if (
    (url.protocol !== "https:" && url.protocol !== "http:") ||
    url.username || url.password || !url.hostname ||
    url.hostname === "localhost" || url.hostname.endsWith(".local")
  ) {
    throw new Error("KLYX_MISSION_ARTIFACT_SOURCE_URL_INVALID");
  }
  url.hash = "";
  return url;
}

/**
 * Checks content integrity and source provenance only. It does not claim that
 * a cited page substantiates every factual statement in the generated summary.
 * Factual accuracy remains explicitly not assessed.
 */
export function verifyKlyxResearchArtifactContent(value: unknown): {
  content: PlainRecord;
  canonicalContent: string;
  contentSha256: string;
  evidence: PlainRecord;
} {
  if (!isRecord(value)) throw new Error("KLYX_MISSION_ARTIFACT_CONTENT_INVALID");

  requiredText(value.query, 2_000, "KLYX_MISSION_ARTIFACT_QUERY_INVALID");
  requiredText(value.summary, 8_000, "KLYX_MISSION_ARTIFACT_SUMMARY_INVALID");
  if (value.provider !== "openai" || value.model !== "gpt-6.3-astra") {
    throw new Error("KLYX_MISSION_ARTIFACT_PROVIDER_INVALID");
  }
  if (!(value.responseId === null || (typeof value.responseId === "string" && value.responseId.length <= 128))) {
    throw new Error("KLYX_MISSION_ARTIFACT_RESPONSE_ID_INVALID");
  }

  const usage = value.usage;
  if (!isRecord(usage)) throw new Error("KLYX_MISSION_ARTIFACT_USAGE_INVALID");
  const inputTokens = positiveTokenCount(usage.inputTokens);
  const outputTokens = positiveTokenCount(usage.outputTokens);
  const totalTokens = positiveTokenCount(usage.totalTokens);
  const expectedMicroUsd = TOOL_COST_MICRO_USD +
    inputTokens * INPUT_COST_MICRO_USD_PER_TOKEN +
    outputTokens * OUTPUT_COST_MICRO_USD_PER_TOKEN;
  if (
    usage.webSearchCalls !== 1 ||
    usage.webSearchToolCostMicroUsd !== TOOL_COST_MICRO_USD ||
    usage.estimatedTotalCostMicroUsd !== expectedMicroUsd ||
    usage.estimatedTotalCostUsd !== expectedMicroUsd / 1_000_000 ||
    usage.currency !== "USD" ||
    usage.costBasis !== "gpt-6.3-astra-standard-pricing-2026-12-16" ||
    totalTokens < inputTokens + outputTokens
  ) {
    throw new Error("KLYX_MISSION_ARTIFACT_USAGE_RECEIPT_INVALID");
  }

  if (!Array.isArray(value.sources) || value.sources.length < 1 || value.sources.length > 15) {
    throw new Error("KLYX_MISSION_ARTIFACT_SOURCES_INVALID");
  }
  const sourceIds = new Set<string>();
  const sourceUrls = new Set<string>();
  for (const entry of value.sources) {
    if (!isRecord(entry)) throw new Error("KLYX_MISSION_ARTIFACT_SOURCE_INVALID");
    const id = requiredText(entry.id, 64, "KLYX_MISSION_ARTIFACT_SOURCE_INVALID");
    requiredText(entry.title, 240, "KLYX_MISSION_ARTIFACT_SOURCE_INVALID");
    const url = safeSourceUrl(entry.url);
    const domain = requiredText(entry.domain, 255, "KLYX_MISSION_ARTIFACT_SOURCE_INVALID").toLowerCase();
    if (
      sourceIds.has(id) ||
      sourceUrls.has(url.toString()) ||
      domain !== url.hostname.toLowerCase() ||
      entry.publicationDate !== null ||
      typeof entry.retrievedAt !== "string" ||
      !Number.isFinite(Date.parse(entry.retrievedAt))
    ) {
      throw new Error("KLYX_MISSION_ARTIFACT_SOURCE_PROVENANCE_INVALID");
    }
    sourceIds.add(id);
    sourceUrls.add(url.toString());
  }

  const canonicalContent = canonicalizeKlyxMissionArtifact(value);
  if (Buffer.byteLength(canonicalContent, "utf8") > MAX_CANONICAL_BYTES) {
    throw new Error("KLYX_MISSION_ARTIFACT_TOO_LARGE");
  }
  const contentSha256 = sha256(canonicalContent);
  const checks = {
    canonicalContentFingerprint: "passed",
    sourceUrlSchemeAndHost: "passed",
    sourceDomainMatchesUrl: "passed",
    sourceUniqueness: "passed",
    sourceRetrievalTimestamps: "passed",
    providerUsageAndCostReceipt: "passed",
    factualAccuracy: "not_assessed",
  };

  return {
    content: value,
    canonicalContent,
    contentSha256,
    evidence: {
      verifierKey: VERIFIER_KEY,
      verifierVersion: VERIFIER_VERSION,
      verdict: "passed",
      factualAccuracy: "not_assessed",
      artifactSha256: contentSha256,
      sourceCount: value.sources.length,
      checks,
    },
  };
}