import { describe, expect, it } from "vitest";

import {
  assertPersonalMissionVerificationEvidence,
  type PersonalMissionVerificationEvidence,
} from "../../lib/brain/orchestrator/personal-verification";

const validEvidence: PersonalMissionVerificationEvidence = {
  schemaVersion: 1,
  outcome: "verified",
  jobId: "123e4567-e89b-42d3-a456-426614174000",
  resultRef: "klyx-private-results/personal/mission-1/job-1.json",
  evidenceType: "klyx_provider_search_result",
  source: "klyx_internal_provider_search",
  verifiedAt: "2026-12-14T10:00:00.000Z",
  verifier: "klyx_server",
  resultCount: 3,
  resultFingerprint: "a".repeat(64),
};

describe("personal mission verification evidence", () => {
  it("accepts a typed server-side provider-search receipt", () => {
    expect(() =>
      assertPersonalMissionVerificationEvidence(validEvidence)
    ).not.toThrow();
  });

  it("rejects an invalid job reference", () => {
    expect(() =>
      assertPersonalMissionVerificationEvidence({
        ...validEvidence,
        jobId: "not-a-uuid",
      })
    ).toThrow("KLYX_PERSONAL_MISSION_EVIDENCE_JOB_ID_INVALID");
  });

  it("rejects zero-result searches as a completed outcome", () => {
    expect(() =>
      assertPersonalMissionVerificationEvidence({
        ...validEvidence,
        resultCount: 0,
      })
    ).toThrow("KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_COUNT_INVALID");
  });

  it("rejects evidence that does not originate from the KLYX server handler", () => {
    expect(() =>
      assertPersonalMissionVerificationEvidence({
        ...validEvidence,
        verifier: "assistant" as unknown as "klyx_server",
      })
    ).toThrow("KLYX_PERSONAL_MISSION_EVIDENCE_TYPE_INVALID");
  });

  it("rejects malformed or empty result references", () => {
    expect(() =>
      assertPersonalMissionVerificationEvidence({
        ...validEvidence,
        resultRef: "",
      })
    ).toThrow("KLYX_PERSONAL_MISSION_EVIDENCE_RESULT_REF_INVALID");
  });

  it("rejects malformed result fingerprints", () => {
    expect(() =>
      assertPersonalMissionVerificationEvidence({
        ...validEvidence,
        resultFingerprint: "not-a-sha256",
      })
    ).toThrow("KLYX_PERSONAL_MISSION_EVIDENCE_FINGERPRINT_INVALID");
  });
});
