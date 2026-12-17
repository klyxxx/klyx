export const PERSONAL_MISSION_VERIFICATION_SOURCE =
  "klyx_internal_provider_search" as const;

export const PERSONAL_MISSION_VERIFICATION_TYPE =
  "klyx_provider_search_result" as const;

export type PersonalMissionVerificationEvidence = Readonly<{
  schemaVersion: 1;
  outcome: "verified";
  jobId: string;
  resultRef: string;
  evidenceType: typeof PERSONAL_MISSION_VERIFICATION_TYPE;
  source: typeof PERSONAL_MISSION_VERIFICATION_SOURCE;
  verifiedAt: string;
  verifier: "klyx_server";
  resultCount: number;
  resultFingerprint: string;
}>;

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const SHA256_PATTERN = /^[0-9a-f]{64}$/;
const UTC_ISO_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;

export function assertPersonalMissionVerificationEvidence(
  evidence: PersonalMissionVerificationEvidence
): void {
  if (evidence.schemaVersion !== 1 || evidence.outcome !== "verified") {
    throw new Error("KLYX_PERSONAL_MISSION_EVIDENCE_SCHEMA_INVALID");
  }

  if (!UUID_PATTERN.test(evidence.jobId)) {
    throw new Error("KLYX_PERSONAL_MISSION_EVIDENCE_JOB_ID_INVALID");
  }

  if (
    typeof evidence.resultRef !== "string" ||
    evidence.resultRef.trim().length === 0 ||
    evidence.resultRef.trim().length > 512
  ) {
    throw new Error("KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_REF_INVALID");
  }

  if (
    evidence.evidenceType !== PERSONAL_MISSION_VERIFICATION_TYPE ||
    evidence.source !== PERSONAL_MISSION_VERIFICATION_SOURCE ||
    evidence.verifier !== "klyx_server"
  ) {
    throw new Error("KLYX_PERSONAL_MISSION_EVIDENCE_TYPE_INVALID");
  }

  if (
    !Number.isInteger(evidence.resultCount) ||
    evidence.resultCount < 1 ||
    evidence.resultCount > 48
  ) {
    throw new Error("KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_COUNT_INVALID");
  }

  if (
    !UTC_ISO_PATTERN.test(evidence.verifiedAt) ||
    !Number.isFinite(Date.parse(evidence.verifiedAt))
  ) {
    throw new Error("KLYX_PERSONAL_MISSION_EVIDENCE_TIMESTAMP_INVALID");
  }

  if (!SHA256_PATTERN.test(evidence.resultFingerprint)) {
    throw new Error("KLYX_PERSONAL_MISSION_EVIDENCE_FINGERPRINT_INVALID");
  }
}
