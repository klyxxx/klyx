import { describe, expect, it } from "vitest";

import {
  fingerprintPersonalSearchValue,
  parsePersonalProviderSearchCriteria,
} from "../../lib/personal-mission-provider-search-contract";

describe("personal provider search criteria", () => {
  const valid = {
    serviceSlug: "cleaning",
    city: "Bruxelles",
    countryCode: "BE",
    date: "2026-12-20",
    startTime: "09:00",
    endTime: "12:00",
    budgetMax: 125.5,
    pricingType: "hourly",
    sort: "rating_desc",
  };

  it("normalizes the search request into a strict typed criteria object", () => {
    expect(parsePersonalProviderSearchCriteria({
      ...valid,
      city: "  Bruxelles  ",
      countryCode: "be",
    })).toEqual({
      ...valid,
      city: "Bruxelles",
      countryCode: "BE",
    });
  });

  it("rejects unknown fields instead of accepting arbitrary worker input", () => {
    expect(() =>
      parsePersonalProviderSearchCriteria({
        ...valid,
        accountId: "another-account",
      })
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_CRITERIA_UNKNOWN_FIELD");
  });

  it("rejects services outside the explicitly released catalog", () => {
    expect(() =>
      parsePersonalProviderSearchCriteria({
        ...valid,
        serviceSlug: "electrician",
      })
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_SERVICE_INVALID");
  });

  it("rejects impossible calendar dates", () => {
    expect(() =>
      parsePersonalProviderSearchCriteria({
        ...valid,
        date: "2026-02-30",
      })
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_DATE_INVALID");
  });

  it("rejects invalid and reversed time ranges", () => {
    expect(() =>
      parsePersonalProviderSearchCriteria({
        ...valid,
        startTime: "25:00",
      })
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_TIME_INVALID");

    expect(() =>
      parsePersonalProviderSearchCriteria({
        ...valid,
        startTime: "13:00",
        endTime: "12:00",
      })
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_TIME_RANGE_INVALID");
  });

  it("rejects unsafe budget values and invalid country codes", () => {
    expect(() =>
      parsePersonalProviderSearchCriteria({
        ...valid,
        budgetMax: -1,
      })
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_BUDGET_INVALID");

    expect(() =>
      parsePersonalProviderSearchCriteria({
        ...valid,
        countryCode: "BEL",
      })
    ).toThrow("KLYX_PERSONAL_PROVIDER_SEARCH_COUNTRY_INVALID");
  });

  it("fingerprints JSON deterministically regardless of object key order", () => {
    expect(
      fingerprintPersonalSearchValue({ city: "Bruxelles", service: "cleaning" })
    ).toBe(
      fingerprintPersonalSearchValue({ service: "cleaning", city: "Bruxelles" })
    );
  });
});
