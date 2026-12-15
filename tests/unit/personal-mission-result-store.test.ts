import { vi, beforeEach, describe, expect, it } from "vitest";

const storage = vi.hoisted(() => ({
  from: vi.fn(),
  upload: vi.fn(),
  download: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase-admin", () => ({
  supabaseAdmin: {
    storage: {
      from: storage.from,
    },
  },
}));

import {
  fingerprintPersonalProviderSearchArtifact,
  PERSONAL_PROVIDER_SEARCH_RESULT_SCHEMA_VERSION,
  PERSONAL_PROVIDER_SEARCH_SOURCE,
  type PersonalProviderSearchArtifact,
} from "@/lib/brain/orchestrator/personal-provider-search";
import {
  PERSONAL_MISSION_RESULTS_BUCKET,
  persistPersonalProviderSearchArtifact,
  readPersonalProviderSearchArtifact,
} from "@/lib/brain/orchestrator/personal-mission-result-store";

const IDS = {
  accountId: "00000000-0000-4000-8000-000000000001",
  workflowId: "00000000-0000-4000-8000-000000000002",
  jobId: "00000000-0000-4000-8000-000000000003",
};

function noResultsArtifact(): PersonalProviderSearchArtifact {
  const payload = {
    schemaVersion: PERSONAL_PROVIDER_SEARCH_RESULT_SCHEMA_VERSION,
    source: PERSONAL_PROVIDER_SEARCH_SOURCE,
    outcome: "no_results" as const,
    query: {
      serviceSlug: "cleaning",
      city: "Bruxelles",
      countryCode: "BE",
      date: null,
      startTime: null,
      endTime: null,
      budgetMax: null,
      pricingType: "all" as const,
      sort: "recommended" as const,
    },
    providers: [],
    resultCount: 0,
    exactCount: 0,
    totalCandidates: 0,
    showingAlternatives: false,
  };

  return {
    ...payload,
    resultFingerprint: fingerprintPersonalProviderSearchArtifact(payload),
  };
}

function blobFor(artifact: PersonalProviderSearchArtifact): Blob {
  return new Blob([JSON.stringify(artifact)], {
    type: "application/json",
  });
}

describe("KLYX private personal mission result store", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    storage.from.mockReturnValue({
      upload: storage.upload,
      download: storage.download,
    });
  });

  it("writes an immutable object and verifies the downloaded artifact fingerprint", async () => {
    const artifact = noResultsArtifact();
    storage.upload.mockResolvedValue({
      data: { path: "stored" },
      error: null,
    });
    storage.download.mockResolvedValue({
      data: blobFor(artifact),
      error: null,
    });

    const result = await persistPersonalProviderSearchArtifact({
      ...IDS,
      artifact,
    });

    expect(storage.from).toHaveBeenCalledWith(
      PERSONAL_MISSION_RESULTS_BUCKET
    );
    expect(storage.upload).toHaveBeenCalledWith(
      `${IDS.accountId}/${IDS.workflowId}/${IDS.jobId}.json`,
      expect.any(Blob),
      expect.objectContaining({
        contentType: "application/json",
        upsert: false,
      })
    );
    expect(storage.download).toHaveBeenCalledTimes(1);
    expect(result).toEqual({
      resultRef:
        `storage://${PERSONAL_MISSION_RESULTS_BUCKET}/${IDS.accountId}/${IDS.workflowId}/${IDS.jobId}.json`,
      resultFingerprint: artifact.resultFingerprint,
      resultCount: 0,
      outcome: "no_results",
    });
  });

  it("accepts a duplicate upload only when the immutable object already has the same fingerprint", async () => {
    const artifact = noResultsArtifact();
    storage.upload.mockResolvedValue({
      data: null,
      error: { message: "Object already exists" },
    });
    storage.download.mockResolvedValue({
      data: blobFor(artifact),
      error: null,
    });

    const result = await persistPersonalProviderSearchArtifact({
      ...IDS,
      artifact,
    });

    expect(result.resultFingerprint).toBe(artifact.resultFingerprint);
    expect(storage.download).toHaveBeenCalledTimes(2);
  });

  it("rejects an existing object that belongs to a different result", async () => {
    const artifact = noResultsArtifact();
    const conflicting = {
      ...artifact,
      query: { ...artifact.query, city: "Anvers" },
    };
    storage.upload.mockResolvedValue({
      data: null,
      error: { message: "Object already exists" },
    });
    storage.download.mockResolvedValue({
      data: blobFor(conflicting),
      error: null,
    });

    await expect(
      persistPersonalProviderSearchArtifact({
        ...IDS,
        artifact,
      })
    ).rejects.toThrow("KLYX_PERSONAL_MISSION_ARTIFACT_PERSIST_FAILED");
  });

  it("rejects a read-back whose artifact does not satisfy its fingerprint", async () => {
    const artifact = noResultsArtifact();
    storage.upload.mockResolvedValue({
      data: { path: "stored" },
      error: null,
    });
    storage.download.mockResolvedValue({
      data: blobFor({ ...artifact, showingAlternatives: true }),
      error: null,
    });

    await expect(
      persistPersonalProviderSearchArtifact({
        ...IDS,
        artifact,
      })
    ).rejects.toThrow(
      "KLYX_PERSONAL_MISSION_ARTIFACT_FINGERPRINT_MISMATCH"
    );
  });

  it("requires the result reference to stay within the same account and workflow path", async () => {
    const artifact = noResultsArtifact();
    const resultRef =
      `storage://${PERSONAL_MISSION_RESULTS_BUCKET}/${IDS.accountId}/${IDS.workflowId}/${IDS.jobId}.json`;

    await expect(
      readPersonalProviderSearchArtifact({
        ...IDS,
        workflowId: "00000000-0000-4000-8000-000000000099",
        resultRef,
      })
    ).rejects.toThrow(
      "KLYX_PERSONAL_MISSION_ARTIFACT_REFERENCE_SCOPE_INVALID"
    );
    expect(storage.download).not.toHaveBeenCalled();
    expect(artifact.resultFingerprint).toMatch(/^[0-9a-f]{64}$/);
  });

  it("rejects malformed identifiers before accessing Storage", async () => {
    await expect(
      persistPersonalProviderSearchArtifact({
        ...IDS,
        accountId: "not-a-uuid",
        artifact: noResultsArtifact(),
      })
    ).rejects.toThrow("KLYX_PERSONAL_MISSION_ARTIFACT_ACCOUNT_INVALID");

    expect(storage.from).not.toHaveBeenCalled();
  });
});
