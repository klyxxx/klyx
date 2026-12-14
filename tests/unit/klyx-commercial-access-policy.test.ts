import { describe, expect, it } from "vitest";

import {
  KLYX_COMMERCIAL_POLICY,
  addKlyxToolPurchaseCredits,
  calculateKlyxAnnualSubscriptionPriceMinor,
  calculateKlyxMonthlySubscriptionPriceMinor,
  evaluateKlyxIndividualPurchaseLimits,
  getKlyxIndividualPurchaseWindow,
  getKlyxStripeRecurringInterval,
  klyxPlanIncludesAllTools,
  resolveKlyxEntitlementScope,
  shouldConsumeKlyxToolUse,
} from "../../lib/commercial/access-policy";

describe("KLYX commercial access policy", () => {
  it("uses profile-scoped entitlements for Free and Essential", () => {
    expect(
      resolveKlyxEntitlementScope("free", {
        profileId: "profile-1",
        accountId: "account-1",
      })
    ).toEqual({ kind: "profile", id: "profile-1" });

    expect(
      resolveKlyxEntitlementScope("essential", {
        profileId: "profile-2",
        accountId: "account-1",
      })
    ).toEqual({ kind: "profile", id: "profile-2" });
  });

  it("shares Plus and Premium entitlements at the main account scope", () => {
    expect(
      resolveKlyxEntitlementScope("plus", {
        profileId: "profile-1",
        accountId: "account-1",
      })
    ).toEqual({ kind: "account", id: "account-1" });

    expect(
      resolveKlyxEntitlementScope("premium", {
        profileId: "profile-2",
        accountId: "account-1",
      })
    ).toEqual({ kind: "account", id: "account-1" });
  });

  it("fails closed when the required entitlement owner is missing", () => {
    expect(() => resolveKlyxEntitlementScope("free", {})).toThrow(
      "KLYX_PROFILE_ID_REQUIRED"
    );
    expect(() => resolveKlyxEntitlementScope("plus", {})).toThrow(
      "KLYX_ACCOUNT_ID_REQUIRED"
    );
  });

  it("includes the full tool catalogue in paid subscriptions, not Free", () => {
    expect(klyxPlanIncludesAllTools("free")).toBe(false);
    expect(klyxPlanIncludesAllTools("essential")).toBe(true);
    expect(klyxPlanIncludesAllTools("plus")).toBe(true);
    expect(klyxPlanIncludesAllTools("premium")).toBe(true);
  });

  it("enforces two individual purchases and two active purchased tools", () => {
    expect(
      evaluateKlyxIndividualPurchaseLimits({
        purchasesInRolling24h: 1,
        activePurchasedTools: 1,
      })
    ).toEqual({ allowed: true });

    expect(
      evaluateKlyxIndividualPurchaseLimits({
        purchasesInRolling24h: 2,
        activePurchasedTools: 0,
      })
    ).toEqual({ allowed: false, reason: "PURCHASE_WINDOW_LIMIT" });

    expect(
      evaluateKlyxIndividualPurchaseLimits({
        purchasesInRolling24h: 1,
        activePurchasedTools: 2,
      })
    ).toEqual({ allowed: false, reason: "ACTIVE_TOOL_LIMIT" });
  });

  it("starts the 24-hour access period at confirmed payment", () => {
    const confirmedAt = Date.UTC(2026, 11, 14, 12, 0, 0);
    expect(getKlyxIndividualPurchaseWindow(confirmedAt)).toEqual({
      startsAtMs: confirmedAt,
      expiresAtMs: confirmedAt + 24 * 60 * 60 * 1000,
    });
  });

  it("credits 100 uses per purchase and carries the unused balance", () => {
    expect(addKlyxToolPurchaseCredits(35)).toBe(135);
    expect(addKlyxToolPurchaseCredits(0)).toBe(100);
    expect(KLYX_COMMERCIAL_POLICY.individualToolPurchase.usesPerPurchase).toBe(
      100
    );
  });

  it("consumes a use only after successful verified execution", () => {
    expect(
      shouldConsumeKlyxToolUse({
        outcome: "succeeded",
        resultVerified: true,
      })
    ).toBe(true);

    expect(
      shouldConsumeKlyxToolUse({
        outcome: "succeeded",
        resultVerified: false,
      })
    ).toBe(false);

    expect(
      shouldConsumeKlyxToolUse({
        outcome: "failed",
        resultVerified: false,
      })
    ).toBe(false);

    expect(
      shouldConsumeKlyxToolUse({
        outcome: "running",
        resultVerified: false,
      })
    ).toBe(false);
  });

  it("maps commercial billing periods to four and forty-eight weeks", () => {
    expect(getKlyxStripeRecurringInterval("monthly")).toEqual({
      interval: "week",
      interval_count: 4,
    });
    expect(getKlyxStripeRecurringInterval("annual")).toEqual({
      interval: "week",
      interval_count: 48,
    });
  });

  it("calculates monthly and annual prices using integer minor units", () => {
    const monthly = calculateKlyxMonthlySubscriptionPriceMinor([100, 200]);
    expect(monthly).toBe((100 + 200) * 28);
    expect(calculateKlyxAnnualSubscriptionPriceMinor(monthly)).toBe(
      monthly * 12
    );
  });

  it("rejects invalid tool prices and unsafe counters", () => {
    expect(() => addKlyxToolPurchaseCredits(-1)).toThrow(
      "KLYX_TOOL_CREDITS_INVALID"
    );
    expect(() => calculateKlyxMonthlySubscriptionPriceMinor([])).toThrow(
      "KLYX_TOOL_CATALOG_EMPTY"
    );
    expect(() => calculateKlyxMonthlySubscriptionPriceMinor([10, 0])).toThrow(
      "KLYX_TOOL_PRICE_INVALID"
    );
    expect(() =>
      evaluateKlyxIndividualPurchaseLimits({
        purchasesInRolling24h: -1,
        activePurchasedTools: 0,
      })
    ).toThrow("KLYX_PURCHASE_COUNTER_INVALID");
  });
});
