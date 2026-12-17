import "server-only";

import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";

const ARTIFACT_TYPE = "research.web_report";
const VERIFIER_KEY = "klyx.web_source_provenance.v1";
const VERIFIER_VERSION = 1;
const RETENTION_POLICY = "mission_standard_90d_v1";
const MAX_CANONICAL_BYTES = 262_144;
const TOOL_COST_MICRO_USD = 10_000;
const INPUT_COST_MICRO_USD_PER_TOKEN = 8;
const OUTPUT_COST_MICRO_USD_PER_TOKEN = 40;

type PlainRecord = Record<string, unknown>;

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
 * This verifier checks content integrity and source provenance only. It does
 * not claim that a cited page substantiates every factual statement in the
 * generated summary; factual accuracy remains explicitly not assessed.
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
    const title = requiredText(entry.title, 240, "KLYX_MISSION_ARTIFACT_SOURCE_INVALID");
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
    void title;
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

export type PersistedKlyxMissionArtifact = {
  artifactId: string;
  verificationId: string;
  contentSha256: string;
  expiresAt: string;
  created: boolean;
  actionResult: PlainRecord;
};

function firstRow<T>(value: unknown): T {
  const rows = Array.isArray(value) ? value : [];
  if (rows.length !== 1 || !isRecord(rows[0])) {
    throw new Error("KLYX_MISSION_ARTIFACT_PERSIST_RESULT_INVALID");
  }
  return rows[0] as T;
}

/** Atomically persists the artifact, verifier receipt and compact action reference. */
export async function persistKlyxMissionResearchArtifact(input: {
  accountId: string;
  profileId: string;
  workflowId: string;
  workflowVersion: number;
  actionId: string;
  researchContent: PlainRecord;
}): Promise<PersistedKlyxMissionArtifact> {
  const verified = verifyKlyxResearchArtifactContent(input.researchContent);
  const output: PlainRecord = {
    artifactRef: "mission-artifact:" + input.actionId + ":" + verified.contentSha256,
    artifactType: ARTIFACT_TYPE,
    contentSha256: verified.contentSha256,
  };
  const canonicalOutput = canonicalizeKlyxMissionArtifact(output);
  const outputSha256 = sha256(canonicalOutput);
  const actionResult: PlainRecord = {
    schemaVersion: 1,
    capabilityId: "research.web.search",
    output,
    verification: "source_evidence",
    resultFingerprint: outputSha256,
    resultRef: "mission-capability:" + input.actionId + ":" + outputSha256,
    verifiedAt: new Date().toISOString(),
  };

  const { data, error } = await supabaseAdmin.rpc(
    "klyx_persist_mission_artifact_and_complete_action",
    {
      p_workflow_id: input.workflowId,
      p_account_id: input.accountId,
      p_profile_id: input.profileId,
      p_expected_workflow_version: input.workflowVersion,
      p_action_id: input.actionId,
      p_artifact_type: ARTIFACT_TYPE,
      p_schema_version: 1,
      p_content: verified.content,
      p_content_canonical: verified.canonicalContent,
      p_content_sha256: verified.contentSha256,
      p_output_canonical: canonicalOutput,
      p_output_sha256: outputSha256,
      p_action_result: actionResult,
      p_verification_evidence: verified.evidence,
    }
  );

  if (error) {
    throw new Error("KLYX_MISSION_ARTIFACT_PERSIST_FAILED", { cause: error });
  }
  const row = firstRow<{
    artifact_id: string;
    verification_id: string;
    content_sha256: string;
    expires_at: string;
    created: boolean;
  }>(data);
  if (
    !row.artifact_id ||
    !row.verification_id ||
    row.content_sha256 !== verified.contentSha256 ||
    !row.expires_at ||
    typeof row.created !== "boolean"
  ) {
    throw new Error("KLYX_MISSION_ARTIFACT_PERSIST_RESULT_INVALID");
  }
  return {
    artifactId: row.artifact_id,
    verificationId: row.verification_id,
    contentSha256: row.content_sha256,
    expiresAt: row.expires_at,
    created: row.created,
    actionResult,
  };
}
export type LoadedKlyxMissionResearchArtifact = {
  artifactId: string;
  artifactType: string;
  content: PlainRecord;
  contentSha256: string;
  expiresAt: string;
  verification: {
    id: string;
    verifierKey: string;
    verdict: "passed";
    factualAccuracy: "not_assessed";
    checks: PlainRecord;
    createdAt: string;
  };
};

/** Reads by all authenticated ownership keys and verifies the stored canonical bytes. */
export async function loadKlyxMissionResearchArtifact(input: {
  accountId: string;
  profileId: string;
  workflowId: string;
  actionId: string;
}): Promise<LoadedKlyxMissionResearchArtifact | null> {
  const { data, error } = await supabaseAdmin
    .from("klyx_mission_artifacts")
    .select("id, account_id, profile_id, workflow_id, workflow_action_id, artifact_type, schema_version, content, canonical_content, content_sha256, expires_at")
    .eq("account_id", input.accountId)
    .eq("profile_id", input.profileId)
    .eq("workflow_id", input.workflowId)
    .eq("workflow_action_id", input.actionId)
    .eq("artifact_type", ARTIFACT_TYPE)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw new Error("KLYX_MISSION_ARTIFACT_READ_FAILED", { cause: error });
  if (!data) return null;

  let canonicalContent: unknown;
  try {
    canonicalContent = JSON.parse(data.canonical_content);
  } catch {
    throw new Error("KLYX_MISSION_ARTIFACT_CANONICAL_CONTENT_INVALID");
  }
  const normalized = canonicalizeKlyxMissionArtifact(canonicalContent);
  if (
    data.schema_version !== 1 ||
    data.content_sha256 !== sha256(data.canonical_content) ||
    normalized !== data.canonical_content ||
    canonicalizeKlyxMissionArtifact(data.content) !== data.canonical_content
  ) {
    throw new Error("KLYX_MISSION_ARTIFACT_FINGERPRINT_MISMATCH");
  }
  const verified = verifyKlyxResearchArtifactContent(canonicalContent);
  if (verified.contentSha256 !== data.content_sha256) {
    throw new Error("KLYX_MISSION_ARTIFACT_PROVENANCE_MISMATCH");
  }

  const { data: receipt, error: receiptError } = await supabaseAdmin
    .from("klyx_mission_artifact_verifications")
    .select("id, verifier_key, verdict, artifact_sha256, factual_accuracy, checks, created_at")
    .eq("artifact_id", data.id)
    .eq("account_id", input.accountId)
    .eq("profile_id", input.profileId)
    .eq("workflow_id", input.workflowId)
    .eq("verifier_key", VERIFIER_KEY)
    .eq("verifier_version", VERIFIER_VERSION)
    .maybeSingle();
  if (receiptError) throw new Error("KLYX_MISSION_ARTIFACT_VERIFICATION_READ_FAILED", { cause: receiptError });
  if (
    !receipt ||
    receipt.verdict !== "passed" ||
    receipt.artifact_sha256 !== data.content_sha256 ||
    receipt.factual_accuracy !== "not_assessed" ||
    !isRecord(receipt.checks)
  ) {
    throw new Error("KLYX_MISSION_ARTIFACT_VERIFICATION_RECEIPT_INVALID");
  }

  return {
    artifactId: data.id,
    artifactType: data.artifact_type,
    content: verified.content,
    contentSha256: data.content_sha256,
    expiresAt: data.expires_at,
    verification: {
      id: receipt.id,
      verifierKey: receipt.verifier_key,
      verdict: "passed",
      factualAccuracy: "not_assessed",
      checks: receipt.checks,
      createdAt: receipt.created_at,
    },
  };
}

export async function assertKlyxMissionResearchArtifactForAction(input: {
  accountId: string;
  profileId: string;
  workflowId: string;
  actionId: string;
  expectedContentSha256: string;
}): Promise<void> {
  const artifact = await loadKlyxMissionResearchArtifact(input);
  if (!artifact || artifact.contentSha256 !== input.expectedContentSha256) {
    throw new Error("KLYX_MISSION_ARTIFACT_REQUIRED_FOR_REPLAY");
  }
}