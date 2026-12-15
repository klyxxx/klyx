import "server-only";

import {
  fingerprintPersonalProviderSearchArtifact,
  PERSONAL_PROVIDER_SEARCH_RESULT_LIMIT,
  PERSONAL_PROVIDER_SEARCH_RESULT_SCHEMA_VERSION,
  PERSONAL_PROVIDER_SEARCH_SOURCE,
  type PersonalProviderSearchArtifact,
} from "@/lib/brain/orchestrator/personal-provider-search";
import { supabaseAdmin } from "@/lib/supabase-admin";

export const PERSONAL_MISSION_RESULTS_BUCKET =
  "personal-mission-results" as const;

const MAX_ARTIFACT_BYTES = 256 * 1024;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256_RE = /^[0-9a-f]{64}$/;

export type PersonalMissionArtifactReference = Readonly<{
  resultRef: string;
  resultFingerprint: string;
  resultCount: number;
  outcome: PersonalProviderSearchArtifact["outcome"];
}>;

function assertUuid(value: string, code: string): void {
  if (!UUID_RE.test(value)) throw new Error(code);
}

function objectPath(input: {
  accountId: string;
  workflowId: string;
  jobId: string;
}): string {
  assertUuid(input.accountId, "KLYX_PERSONAL_MISSION_ARTIFACT_ACCOUNT_INVALID");
  assertUuid(input.workflowId, "KLYX_PERSONAL_MISSION_ARTIFACT_WORKFLOW_INVALID");
  assertUuid(input.jobId, "KLYX_PERSONAL_MISSION_ARTIFACT_JOB_INVALID");

  return `${input.accountId}/${input.workflowId}/${input.jobId}.json`;
}

function resultReference(path: string): string {
  return `storage://${PERSONAL_MISSION_RESULTS_BUCKET}/${path}`;
}

function verifyArtifact(value: unknown): PersonalProviderSearchArtifact {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_SHAPE_INVALID");
  }

  const artifact = value as PersonalProviderSearchArtifact;
  if (
    artifact.schemaVersion !== PERSONAL_PROVIDER_SEARCH_RESULT_SCHEMA_VERSION ||
    artifact.source !== PERSONAL_PROVIDER_SEARCH_SOURCE ||
    (artifact.outcome !== "results" && artifact.outcome !== "no_results") ||
    !Array.isArray(artifact.providers) ||
    !Number.isInteger(artifact.resultCount) ||
    artifact.resultCount !== artifact.providers.length ||
    artifact.resultCount < 0 ||
    artifact.resultCount > PERSONAL_PROVIDER_SEARCH_RESULT_LIMIT ||
    (artifact.outcome === "results" && artifact.resultCount === 0) ||
    (artifact.outcome === "no_results" && artifact.resultCount !== 0) ||
    typeof artifact.resultFingerprint !== "string" ||
    !SHA256_RE.test(artifact.resultFingerprint)
  ) {
    throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_SHAPE_INVALID");
  }

  const { resultFingerprint, ...fingerprintPayload } = artifact;
  const calculated = fingerprintPersonalProviderSearchArtifact(
    fingerprintPayload
  );

  if (calculated !== resultFingerprint) {
    throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_FINGERPRINT_MISMATCH");
  }

  return artifact;
}

async function downloadVerifiedArtifact(
  path: string
): Promise<PersonalProviderSearchArtifact> {
  const { data, error } = await supabaseAdmin.storage
    .from(PERSONAL_MISSION_RESULTS_BUCKET)
    .download(path);

  if (error || !data) {
    throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_READ_FAILED", {
      cause: error ?? undefined,
    });
  }

  let parsed: unknown;
  try {
    const serialized = await data.text();
    if (Buffer.byteLength(serialized, "utf8") > MAX_ARTIFACT_BYTES) {
      throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_TOO_LARGE");
    }
    parsed = JSON.parse(serialized) as unknown;
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "KLYX_PERSONAL_MISSION_ARTIFACT_TOO_LARGE"
    ) {
      throw error;
    }
    throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_JSON_INVALID", {
      cause: error,
    });
  }

  return verifyArtifact(parsed);
}

export async function persistPersonalProviderSearchArtifact(input: {
  accountId: string;
  workflowId: string;
  jobId: string;
  artifact: PersonalProviderSearchArtifact;
}): Promise<PersonalMissionArtifactReference> {
  const path = objectPath(input);
  const artifact = verifyArtifact(input.artifact);
  const serialized = JSON.stringify(artifact);

  if (Buffer.byteLength(serialized, "utf8") > MAX_ARTIFACT_BYTES) {
    throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_TOO_LARGE");
  }

  const { error: uploadError } = await supabaseAdmin.storage
    .from(PERSONAL_MISSION_RESULTS_BUCKET)
    .upload(path, new Blob([serialized], { type: "application/json" }), {
      cacheControl: "0",
      contentType: "application/json",
      upsert: false,
    });

  // Uploads are immutable. If a retry races with an earlier attempt, accept
  // only the exact object whose independently recomputed fingerprint matches.
  if (uploadError) {
    try {
      const existing = await downloadVerifiedArtifact(path);
      if (existing.resultFingerprint !== artifact.resultFingerprint) {
        throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_IDEMPOTENCY_CONFLICT");
      }
    } catch (error) {
      if (
        error instanceof Error &&
        error.message === "KLYX_PERSONAL_MISSION_ARTIFACT_IDEMPOTENCY_CONFLICT"
      ) {
        throw error;
      }
      throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_PERSIST_FAILED", {
        cause: uploadError,
      });
    }
  }

  const verified = await downloadVerifiedArtifact(path);
  if (verified.resultFingerprint !== artifact.resultFingerprint) {
    throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_READBACK_MISMATCH");
  }

  return {
    resultRef: resultReference(path),
    resultFingerprint: verified.resultFingerprint,
    resultCount: verified.resultCount,
    outcome: verified.outcome,
  };
}

export async function readPersonalProviderSearchArtifact(input: {
  accountId: string;
  workflowId: string;
  jobId: string;
  resultRef: string;
}): Promise<PersonalProviderSearchArtifact> {
  const path = objectPath(input);
  if (input.resultRef !== resultReference(path)) {
    throw new Error("KLYX_PERSONAL_MISSION_ARTIFACT_REFERENCE_SCOPE_INVALID");
  }

  return downloadVerifiedArtifact(path);
}
