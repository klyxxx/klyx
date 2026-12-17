import { describe, expect, it } from "vitest";

import {
  canonicalizeKlyxMissionArtifact,
  verifyKlyxResearchArtifactContent,
} from "@/lib/brain/research/mission-artifact-verification";

function validResearch() {
  const inputTokens = 900;
  const outputTokens = 220;
  const estimatedTotalCostMicroUsd = 10_000 + inputTokens * 8 + outputTokens * 40;
  return {
    query: "Comparer deux méthodes documentées.",
    summary: "La source officielle décrit la première méthode. [source-1]",
    sources: [
      {
        id: "source-1",
        title: "Documentation officielle",
        url: "https://docs.example.org/guide",
        domain: "docs.example.org",
        publicationDate: null,
        retrievedAt: "2026-12-17T10:00:00.000Z",
      },
      {
        id: "source-2",
        title: "Étude publiée",
        url: "https://research.example.org/paper",
        domain: "research.example.org",
        publicationDate: null,
        retrievedAt: "2026-12-17T10:00:00.000Z",
      },
    ],
    provider: "openai",
    model: "gpt-6.3-astra",
    responseId: "resp_test_123",
    usage: {
      inputTokens,
      outputTokens,
      totalTokens: inputTokens + outputTokens,
      webSearchCalls: 1,
      webSearchToolCostMicroUsd: 10_000,
      estimatedTotalCostMicroUsd,
      estimatedTotalCostUsd: estimatedTotalCostMicroUsd / 1_000_000,
      currency: "USD",
      costBasis: "gpt-6.3-astra-standard-pricing-2026-12-16",
    },
  };
}

describe("KLYX mission artifact provenance verifier", () => {
  it("accepts bounded research content and emits an explicit provenance-only receipt", () => {
    const result = verifyKlyxResearchArtifactContent(validResearch());

    expect(result.contentSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(result.canonicalContent).toBe(canonicalizeKlyxMissionArtifact(result.content));
    expect(result.evidence).toMatchObject({
      verifierKey: "klyx.web_source_provenance.v1",
      verifierVersion: 1,
      verdict: "passed",
      factualAccuracy: "not_assessed",
      sourceCount: 2,
      artifactSha256: result.contentSha256,
    });
    expect(result.evidence.checks).toMatchObject({
      canonicalContentFingerprint: "passed",
      sourceUrlSchemeAndHost: "passed",
      sourceDomainMatchesUrl: "passed",
      sourceUniqueness: "passed",
      sourceRetrievalTimestamps: "passed",
      providerUsageAndCostReceipt: "passed",
      factualAccuracy: "not_assessed",
    });
  });

  it("rejects unsafe URLs, credentials and non-matching source domains", () => {
    const unsafe = validResearch();
    unsafe.sources[0].url = "javascript:alert(1)";
    expect(() => verifyKlyxResearchArtifactContent(unsafe)).toThrow(
      "KLYX_MISSION_ARTIFACT_SOURCE_URL_INVALID"
    );

    const credentials = validResearch();
    credentials.sources[0].url = "https://user:pass@docs.example.org/private";
    expect(() => verifyKlyxResearchArtifactContent(credentials)).toThrow(
      "KLYX_MISSION_ARTIFACT_SOURCE_URL_INVALID"
    );

    const wrongDomain = validResearch();
    wrongDomain.sources[0].domain = "attacker.example";
    expect(() => verifyKlyxResearchArtifactContent(wrongDomain)).toThrow(
      "KLYX_MISSION_ARTIFACT_SOURCE_PROVENANCE_INVALID"
    );
  });

  it("rejects duplicate source references and malformed retrieval timestamps", () => {
    const duplicates = validResearch();
    duplicates.sources[1].url = duplicates.sources[0].url;
    expect(() => verifyKlyxResearchArtifactContent(duplicates)).toThrow(
      "KLYX_MISSION_ARTIFACT_SOURCE_PROVENANCE_INVALID"
    );

    const badTimestamp = validResearch();
    badTimestamp.sources[0].retrievedAt = "not-a-date";
    expect(() => verifyKlyxResearchArtifactContent(badTimestamp)).toThrow(
      "KLYX_MISSION_ARTIFACT_SOURCE_PROVENANCE_INVALID"
    );
  });

  it("rejects tampered cost receipts, missing tokens and additional search calls", () => {
    const wrongCost = validResearch();
    wrongCost.usage.estimatedTotalCostUsd += 1;
    expect(() => verifyKlyxResearchArtifactContent(wrongCost)).toThrow(
      "KLYX_MISSION_ARTIFACT_USAGE_RECEIPT_INVALID"
    );

    const missingTokens = {
      ...validResearch(),
      usage: { ...validResearch().usage, outputTokens: null },
    };
    expect(() => verifyKlyxResearchArtifactContent(missingTokens)).toThrow(
      "KLYX_MISSION_ARTIFACT_USAGE_INVALID"
    );

    const multipleSearches = validResearch();
    multipleSearches.usage.webSearchCalls = 2;
    expect(() => verifyKlyxResearchArtifactContent(multipleSearches)).toThrow(
      "KLYX_MISSION_ARTIFACT_USAGE_RECEIPT_INVALID"
    );
  });

  it("rejects oversized payloads, unbounded source lists and arbitrary provider models", () => {
    const manySources = validResearch();
    manySources.sources = Array.from({ length: 16 }, (_, index) => ({
      ...manySources.sources[0],
      id: "source-" + index,
      url: "https://docs" + index + ".example.org/guide",
      domain: "docs" + index + ".example.org",
    }));
    expect(() => verifyKlyxResearchArtifactContent(manySources)).toThrow(
      "KLYX_MISSION_ARTIFACT_SOURCES_INVALID"
    );

    const wrongModel = validResearch();
    wrongModel.model = "unregistered-model";
    expect(() => verifyKlyxResearchArtifactContent(wrongModel)).toThrow(
      "KLYX_MISSION_ARTIFACT_PROVIDER_INVALID"
    );

    const tooLarge = validResearch();
    tooLarge.summary = "x".repeat(9_000);
    expect(() => verifyKlyxResearchArtifactContent(tooLarge)).toThrow(
      "KLYX_MISSION_ARTIFACT_SUMMARY_INVALID"
    );
  });
});