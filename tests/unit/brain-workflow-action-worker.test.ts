import { describe, expect, it } from "vitest";

import {
  buildWorkflowActionSearchUrl,
  compactWorkflowActionProviders,
  parseWorkflowActionSearchInput,
} from "@/lib/brain/orchestrator/action-bridge-worker-contract";

describe("durable workflow action worker contract", () => {
  it("accepts only canonical search filters and builds a fixed internal URL", () => {
    const input = parseWorkflowActionSearchInput({
      serviceSlug: "cleaning",
      city: "Bruxelles",
      countryCode: "be",
      date: "2026-12-20",
      time: "09:30",
      endTime: "11:30",
      durationHours: 2,
      budgetMax: 120,
      pricingType: "hourly",
      sort: "rating_desc",
      url: "https://attacker.example",
      sql: "select * from accounts",
    });

    const url = buildWorkflowActionSearchUrl("search_market", input);

    expect(url.origin).toBe("https://klyx.internal");
    expect(url.pathname).toBe("/api/search/providers");
    expect(url.searchParams.get("service")).toBe("cleaning");
    expect(url.searchParams.get("city")).toBe("Bruxelles");
    expect(url.searchParams.get("country")).toBe("BE");
    expect(url.searchParams.get("start")).toBe("09:30");
    expect(url.searchParams.get("end")).toBe("11:30");
    expect(url.searchParams.get("duration")).toBeNull();
    expect(url.searchParams.get("budget")).toBe("120");
    expect(url.searchParams.get("sql")).toBeNull();
    expect(url.searchParams.get("url")).toBeNull();
  });

  it("rejects ambiguous market, invalid dates and invalid numeric filters", () => {
    expect(() =>
      parseWorkflowActionSearchInput({
        serviceSlug: "cleaning",
        city: "Bruxelles",
        countryCode: "",
      })
    ).toThrow("KLYX_WORKFLOW_ACTION_COUNTRY_INVALID");

    expect(() =>
      parseWorkflowActionSearchInput({
        serviceSlug: "cleaning",
        city: "Bruxelles",
        countryCode: "BE",
        date: "2026-02-31",
      })
    ).toThrow("KLYX_WORKFLOW_ACTION_DATE_INVALID");

    expect(() =>
      parseWorkflowActionSearchInput({
        serviceSlug: "cleaning",
        city: "Bruxelles",
        countryCode: "BE",
        budgetMax: -1,
      })
    ).toThrow("KLYX_WORKFLOW_ACTION_BUDGET_INVALID");
  });

  it("does not allow quote creation through the read-only worker registry", () => {
    const input = parseWorkflowActionSearchInput({
      serviceSlug: "cleaning",
      city: "Bruxelles",
      countryCode: "BE",
    });

    expect(() =>
      buildWorkflowActionSearchUrl("generate_quote", input)
    ).toThrow("KLYX_WORKFLOW_ACTION_TYPE_NOT_DISPATCHABLE");
  });

  it("compacts provider results without exposing personal profile details", () => {
    const compact = compactWorkflowActionProviders([
      {
        profileId: "profile-1",
        userServiceId: "service-1",
        serviceSlug: "cleaning",
        serviceLabel: "Ménage",
        firstName: "Ada",
        lastName: "Lovelace",
        businessName: "Clean Co",
        avatarUrl: "https://example.test/avatar.png",
        headline: "Ménage résidentiel",
        title: "Ménage",
        pricingType: "hourly",
        price: 25,
        city: "Bruxelles",
        serviceArea: [],
        travelRadiusKm: 10,
        klyxScore: 90,
        completedJobs: 12,
        cancellationRate: 0,
        rating: 4.8,
        reviewCount: 20,
        yearsExperience: 5,
        isVerified: true,
        qualificationLevel: "self_declared",
        qualificationApproved: true,
        qualificationLabel: "Confirmé",
        officialRegistrationLabel: null,
        availabilitySummary: "Disponible lundi",
        isExactMatch: true,
      },
    ]);

    expect(compact[0]).toMatchObject({
      profileId: "profile-1",
      isExactMatch: true,
      businessName: "Clean Co",
    });
    expect(compact[0]).not.toHaveProperty("firstName");
    expect(compact[0]).not.toHaveProperty("lastName");
    expect(compact[0]).not.toHaveProperty("avatarUrl");
  });

  it("bounds returned candidates and caps display strings", () => {
    const providers = Array.from({ length: 20 }, (_, index) => ({
      profileId: `profile-${index}`,
      userServiceId: `service-${index}`,
      serviceSlug: "cleaning",
      serviceLabel: "M".repeat(300),
      firstName: "User",
      lastName: "Name",
      businessName: "B".repeat(500),
      avatarUrl: null,
      headline: "H".repeat(500),
      title: "T".repeat(500),
      pricingType: "hourly" as const,
      price: 20,
      city: "C".repeat(500),
      serviceArea: [],
      travelRadiusKm: 10,
      klyxScore: 90,
      completedJobs: 10,
      cancellationRate: 0,
      rating: 4.5,
      reviewCount: 10,
      yearsExperience: 3,
      isVerified: true,
      qualificationLevel: "self_declared" as const,
      qualificationApproved: true,
      qualificationLabel: "Verified",
      officialRegistrationLabel: null,
      availabilitySummary: "A".repeat(500),
      isExactMatch: true,
    }));

    const compact = compactWorkflowActionProviders(providers, 48);

    expect(compact).toHaveLength(12);
    expect(compact[0].serviceLabel).toHaveLength(80);
    expect(compact[0].businessName).toHaveLength(100);
    expect(compact[0].title).toHaveLength(100);
    expect(compact[0].city).toHaveLength(80);
    expect(compact[0].availabilitySummary).toHaveLength(120);
  });
});
