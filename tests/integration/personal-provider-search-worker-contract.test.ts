import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

function read(path: string): string {
  return readFileSync(path, "utf8").replace(/\r\n/g, "\n");
}

describe("KLYX personal provider-search execution contract", () => {
  it("accepts only authenticated, scoped, rate-limited explicit search requests", () => {
    const route = read("app/api/personal-missions/provider-search/route.ts");

    expect(route).toContain("getAuthenticatedProfile");
    expect(route).toContain('requireAccountType(auth.canonicalProfile, "client")');
    expect(route).toContain("consumeApiRateLimit");
    expect(route).toContain("personalMissionSearch");
    expect(route).toContain("personalMissionStatus");
    expect(route).toContain(".eq(\"account_id\", input.accountId)");
    expect(route).toContain(".in(\"profile_id\", input.profileIds)");
    expect(route).toContain("workflowId");
    expect(route).toContain("requestId");
    expect(route).toContain("proposeWorkflowAction");
    expect(route).toContain('actionType: "search_market"');
    expect(route).toContain('proposedBy: "user"');
    expect(route).toContain("enqueueKlyxDurableJob");
    expect(route).toContain('capability: "provider_search"');
    expect(route).toContain("bookingCreated: false");
    expect(route).toContain("paymentStarted: false");
  });

  it("uses the existing provider-search core and does not create external or sensitive actions", () => {
    const worker = read("lib/personal-mission-provider-search-server.ts");

    expect(worker).toContain('from "@/app/api/search/providers/providers-route-core"');
    expect(worker).toContain("providerSearchCore(");
    expect(worker).toContain('new Request(providerSearchUrl(criteria), { method: "GET" })');
    expect(worker).toContain("klyx_personal_mission_result_artifacts");
    expect(worker).toContain("completePersonalWorkflow");
    expect(worker).toContain("markWorkflowActionExecuted");
    expect(worker).not.toContain("stripe.");
    expect(worker).not.toContain("fetch(");
    expect(worker).not.toContain("create_booking");
    expect(worker).not.toContain("capture_payment");
  });

  it("extends the canonical durable worker and recovers proof-only closures", () => {
    const worker = read("lib/financial-runtime-worker-server.ts");

    expect(worker).toContain('"personal_provider_search"');
    expect(worker).toContain("processPersonalProviderSearchJob");
    expect(worker).toContain("closeVerifiedPersonalMission");
    expect(worker).toContain("completePendingPersonalMissionClosures");
    expect(
      worker.indexOf("await completeKlyxDurableJob(")
    ).toBeLessThan(
      worker.indexOf("await markPersonalProviderSearchActionExecuted(")
    );
    expect(worker).toContain("claimKlyxDurableJobs");
    expect(worker).toContain("failKlyxDurableJob");
  });

  it("keeps result artifacts service-role only, immutable and required for closure", () => {
    const migration = read(
      "supabase/migrations/20261215154500_klyx_personal_mission_search_artifacts.sql"
    );

    expect(migration).toContain("klyx_personal_mission_result_artifacts");
    expect(migration).toContain("revoke all on table public.klyx_personal_mission_result_artifacts");
    expect(migration).toContain("grant select, insert on table public.klyx_personal_mission_result_artifacts");
    expect(migration).toContain("KLYX_PERSONAL_MISSION_ARTIFACT_IMMUTABLE");
    expect(migration).toContain("klyx_personal_mission_closure_requires_artifact");
    expect(migration).toContain("wa.status = 'executed'");
    expect(migration).toContain("j.status = 'succeeded'");
    expect(migration).toContain("ops_personal_mission_pending_closures");
  });
});
