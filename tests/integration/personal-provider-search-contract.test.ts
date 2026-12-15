import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

function read(path: string): string {
  return readFileSync(path, "utf8").replace(/\r\n/g, "\n");
}

const adapter = read("lib/brain/orchestrator/personal-provider-search.ts");
const searchCore = read("app/api/search/providers/providers-route-core.ts");
const searchRoute = read("app/api/search/providers/route.ts");

describe("KLYX personal provider search integration boundary", () => {
  it("is a server-only adapter over the canonical provider search engine", () => {
    expect(adapter).toContain('import "server-only"');
    expect(adapter).toContain(
      'from "@/app/api/search/providers/providers-route-core"'
    );
    expect(adapter).toContain("await searchProviders({");
    expect(searchCore).toContain(
      "export async function searchProviders("
    );
    expect(searchRoute).toContain(
      'from "./providers-route-core"'
    );
  });

  it("does not bypass published provider, service-zone or qualification rules", () => {
    expect(searchCore).toContain('.from("user_services")');
    expect(searchCore).toContain('.eq("provider_enabled", true)');
    expect(searchCore).toContain('.from("provider_service_zones")');
    expect(searchCore).toContain("getPublicUserServiceQualificationIdsForProfiles");
    expect(searchCore).toContain("loadPublicProviderQualifications");
    expect(searchCore).toContain("providerZonesCoverLocation(candidate.zones");
  });

  it("does not write to bookings, payments, provider profiles or Stripe", () => {
    expect(adapter).not.toContain("supabaseAdmin");
    expect(adapter).not.toContain(".from(");
    expect(adapter).not.toContain("stripe.");
    expect(adapter).not.toContain("bookings");
    expect(adapter).not.toContain("checkout.sessions");
    expect(adapter).toContain("PERSONAL_PROVIDER_SEARCH_RESULT_LIMIT = 12");
  });

  it("produces a bounded, typed and fingerprinted result instead of claiming mission completion", () => {
    expect(adapter).toContain('outcome: "results" | "no_results"');
    expect(adapter).toContain("resultFingerprint");
    expect(adapter).toContain("fingerprintPersonalProviderSearchArtifact");
    expect(adapter).toContain("resultCount: providers.length");
    expect(adapter).not.toContain("completePersonalWorkflow");
    expect(adapter).not.toContain("klyx_complete_personal_workflow");
  });
});
