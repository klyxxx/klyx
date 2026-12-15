import { vi, describe, expect, it, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  searchProviders: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/app/api/search/providers/providers-route-core", () => ({
  searchProviders: mocks.searchProviders,
}));

import {
  executePersonalProviderSearch,
  normalizePersonalProviderSearchInput,
  type PersonalProviderSearchInput,
} from "@/lib/brain/orchestrator/personal-provider-search";
import type {
  ProviderSearchItem,
  ProviderSearchResponse,
} from "@/lib/provider-search";

function validInput(
  overrides: Partial<PersonalProviderSearchInput> = {}
): PersonalProviderSearchInput {
  return {
    serviceSlug: "cleaning",
    city: " Bruxelles ",
    countryCode: "be",
    date: "2026-12-20",
    startTime: "10:00",
    endTime: "12:00",
    budgetMax: 80,
    pricingType: "hourly",
    sort: "recommended",
    ...overrides,
  };
}

function provider(index: number): ProviderSearchItem {
  const suffix = String(index).padStart(12, "0");
  return {
    profileId: `00000000-0000-4000-8000-${suffix}`,
    userServiceId: `10000000-0000-4000-8000-${suffix}`,
    serviceSlug: "cleaning",
    serviceLabel: "Ménage",
    firstName: "Prénom privé",
    lastName: "Nom privé",
    businessName: `Entreprise ${index}`,
    avatarUrl: "https://example.invalid/private-avatar.jpg",
    headline: "Équipe de nettoyage",
    title: "Nettoyage régulier",
    pricingType: "hourly",
    price: 25 + index,
    city: "Bruxelles",
    serviceArea: ["Bruxelles"],
    travelRadiusKm: 15,
    klyxScore: 90,
    completedJobs: 30,
    cancellationRate: 1,
    rating: 4.8,
    reviewCount: 20,
    yearsExperience: 5,
    isVerified: true,
    qualificationLevel: "self_declared",
    qualificationApproved: true,
    qualificationLabel: "Compétences déclarées",
    officialRegistrationLabel: null,
    availabilitySummary: "Disponible lundi de 09:00 à 17:00",
    isExactMatch: true,
  };
}

function searchResponse(
  providers: ProviderSearchItem[]
): ProviderSearchResponse {
  return {
    providers,
    exactCount: providers.filter((item) => item.isExactMatch).length,
    totalCandidates: providers.length,
    showingAlternatives: false,
  };
}

describe("KLYX personal provider search adapter", () => {
  beforeEach(() => {
    mocks.searchProviders.mockReset();
  });

  it("normalizes a bounded search request before querying the existing provider catalogue", () => {
    expect(normalizePersonalProviderSearchInput(validInput())).toEqual({
      serviceSlug: "cleaning",
      city: "Bruxelles",
      countryCode: "BE",
      date: "2026-12-20",
      startTime: "10:00",
      endTime: "12:00",
      budgetMax: 80,
      pricingType: "hourly",
      sort: "recommended",
    });
  });

  it("rejects broad, malformed or incomplete queries instead of silently widening them", () => {
    expect(() =>
      normalizePersonalProviderSearchInput(validInput({ serviceSlug: "all" }))
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_SERVICE_INVALID");

    expect(() =>
      normalizePersonalProviderSearchInput(validInput({ city: " " }))
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_CITY_INVALID");

    expect(() =>
      normalizePersonalProviderSearchInput(validInput({ date: "2026-02-30" }))
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_DATE_INVALID");

    expect(() =>
      normalizePersonalProviderSearchInput(
        validInput({ startTime: "10:00", endTime: null })
      )
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_TIME_INVALID");

    expect(() =>
      normalizePersonalProviderSearchInput(validInput({ budgetMax: 100001 }))
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_BUDGET_INVALID");
  });

  it("reuses the existing provider search and caps the private result projection", async () => {
    mocks.searchProviders.mockResolvedValue(
      searchResponse(Array.from({ length: 15 }, (_, index) => provider(index)))
    );

    const result = await executePersonalProviderSearch(validInput());

    expect(mocks.searchProviders).toHaveBeenCalledOnce();
    expect(mocks.searchProviders).toHaveBeenCalledWith({
      serviceSlug: "cleaning",
      city: "Bruxelles",
      countryCode: "BE",
      date: "2026-12-20",
      startTime: "10:00",
      endTime: "12:00",
      budgetMax: 80,
      pricingType: "hourly",
      sort: "recommended",
    });
    expect(result.outcome).toBe("results");
    expect(result.resultCount).toBe(12);
    expect(result.providers).toHaveLength(12);
    expect(result.totalCandidates).toBe(15);
    expect(result.resultFingerprint).toMatch(/^[0-9a-f]{64}$/);

    const serialized = JSON.stringify(result.providers[0]);
    expect(serialized).not.toContain("Prénom privé");
    expect(serialized).not.toContain("Nom privé");
    expect(serialized).not.toContain("avatarUrl");
    expect(serialized).not.toContain("serviceArea");
    expect(serialized).toContain("Entreprise 0");
  });

  it("creates a deterministic fingerprint for the same verified search result", async () => {
    mocks.searchProviders.mockResolvedValue(searchResponse([provider(1)]));

    const first = await executePersonalProviderSearch(validInput());
    const second = await executePersonalProviderSearch(validInput());

    expect(first.resultFingerprint).toBe(second.resultFingerprint);
  });

  it("preserves a no-result outcome without inventing a provider or a completion count", async () => {
    mocks.searchProviders.mockResolvedValue(searchResponse([]));

    const result = await executePersonalProviderSearch(validInput());

    expect(result.outcome).toBe("no_results");
    expect(result.resultCount).toBe(0);
    expect(result.providers).toEqual([]);
    expect(result.resultFingerprint).toMatch(/^[0-9a-f]{64}$/);
  });
});
