import "server-only";

import { createHash } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase-admin";
import {
  canonicalizeKlyxMissionArtifact,
  verifyKlyxResearchArtifactContent,
  type PlainRecord,
} from "@/lib/brain/research/mission-artifact-verification";

const ARTIFACT_TYPE = "research.web_report";
const VERIFIER_KEY = "klyx.web_source_provenance.v1";
const VERIFIER_VERSION = 1;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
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