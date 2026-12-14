export type KlyxCommercialPlan = "free" | "essential" | "plus" | "premium";

export type KlyxEntitlementScope =
  | { kind: "profile"; id: string }
  | { kind: "account"; id: string };

export type KlyxBillingCadence = "monthly" | "annual";

export type KlyxToolExecutionOutcome =
  | "queued"
  | "running"
  | "failed"
  | "succeeded";

export const KLYX_COMMERCIAL_POLICY = Object.freeze({
  free: Object.freeze({
    messagesPerWindow: 30,
    missionsPerWindow: 5,
    quotaWindowMs: 72 * 60 * 60 * 1000,
  }),
  individualToolPurchase: Object.freeze({
    accessDurationMs: 24 * 60 * 60 * 1000,
    usesPerPurchase: 100,
    maxPurchasesPerWindow: 2,
    purchaseWindowMs: 24 * 60 * 60 * 1000,
    maxActivePurchasedTools: 2,
  }),
  subscription: Object.freeze({
    essentialTrialMs: 48 * 60 * 60 * 1000,
    monthlyPeriodDays: 28,
    annualPeriodDays: 336,
    annualPeriods: 12,
    monthlyIntervalWeeks: 4,
    annualIntervalWeeks: 48,
  }),
} as const);

export type KlyxStripeRecurringInterval = {
  interval: "week";
  interval_count: 4 | 48;
};

function requireId(value: string | null | undefined, code: string): string {
  const id = value?.trim() ?? "";
  if (!id) throw new Error(code);
  return id;
}

/**
 * Free and Essential purchases belong to a profile.
 * Plus and Premium entitlements are shared by all profiles of the account.
 *
 * The caller must still authenticate the user and prove profile/account
 * ownership before calling this pure policy function.
 */
export function resolveKlyxEntitlementScope(
  plan: KlyxCommercialPlan,
  identifiers: { profileId?: string | null; accountId?: string | null }
): KlyxEntitlementScope {
  if (plan === "free" || plan === "essential") {
    return {
      kind: "profile",
      id: requireId(identifiers.profileId, "KLYX_PROFILE_ID_REQUIRED"),
    };
  }

  return {
    kind: "account",
    id: requireId(identifiers.accountId, "KLYX_ACCOUNT_ID_REQUIRED"),
  };
}

/**
 * Active subscriptions include the complete tool catalogue.
 * Free keeps basic assistant access and can buy individual tools.
 */
export function klyxPlanIncludesAllTools(plan: KlyxCommercialPlan): boolean {
  return plan !== "free";
}

/**
 * Counts supplied here must already be queried inside the resolved
 * entitlement scope (profile for Free/Essential, account for Plus/Premium).
 * Subscription-included tools are not individual purchases and do not count
 * against these two-purchase limits.
 */
export function evaluateKlyxIndividualPurchaseLimits(input: {
  purchasesInRolling24h: number;
  activePurchasedTools: number;
}): { allowed: true } | {
  allowed: false;
  reason: "PURCHASE_WINDOW_LIMIT" | "ACTIVE_TOOL_LIMIT";
} {
  const { purchasesInRolling24h, activePurchasedTools } = input;

  if (
    !Number.isSafeInteger(purchasesInRolling24h) ||
    purchasesInRolling24h < 0 ||
    !Number.isSafeInteger(activePurchasedTools) ||
    activePurchasedTools < 0
  ) {
    throw new Error("KLYX_PURCHASE_COUNTER_INVALID");
  }

  if (
    purchasesInRolling24h >=
    KLYX_COMMERCIAL_POLICY.individualToolPurchase.maxPurchasesPerWindow
  ) {
    return { allowed: false, reason: "PURCHASE_WINDOW_LIMIT" };
  }

  if (
    activePurchasedTools >=
    KLYX_COMMERCIAL_POLICY.individualToolPurchase.maxActivePurchasedTools
  ) {
    return { allowed: false, reason: "ACTIVE_TOOL_LIMIT" };
  }

  return { allowed: true };
}

/**
 * The 24-hour access window starts at the server-confirmed payment timestamp,
 * never at checkout creation or first use.
 */
export function getKlyxIndividualPurchaseWindow(
  paymentConfirmedAtMs: number
): { startsAtMs: number; expiresAtMs: number } {
  if (!Number.isSafeInteger(paymentConfirmedAtMs) || paymentConfirmedAtMs <= 0) {
    throw new Error("KLYX_PAYMENT_CONFIRMATION_TIMESTAMP_INVALID");
  }

  return {
    startsAtMs: paymentConfirmedAtMs,
    expiresAtMs:
      paymentConfirmedAtMs +
      KLYX_COMMERCIAL_POLICY.individualToolPurchase.accessDurationMs,
  };
}

/**
 * Unused uses carry forward only when the same tool is repurchased.
 * Persist this result atomically with the confirmed purchase.
 */
export function addKlyxToolPurchaseCredits(
  remainingUses: number,
  usesPerPurchase = KLYX_COMMERCIAL_POLICY.individualToolPurchase.usesPerPurchase
): number {
  if (
    !Number.isSafeInteger(remainingUses) ||
    remainingUses < 0 ||
    !Number.isSafeInteger(usesPerPurchase) ||
    usesPerPurchase <= 0
  ) {
    throw new Error("KLYX_TOOL_CREDITS_INVALID");
  }

  const total = BigInt(remainingUses) + BigInt(usesPerPurchase);
  const result = Number(total);
  if (!Number.isSafeInteger(result)) {
    throw new Error("KLYX_TOOL_CREDITS_OVERFLOW");
  }
  return result;
}

/**
 * Only a successfully completed and verified tool execution consumes one use.
 * The database mutation must additionally be atomic and idempotent.
 */
export function shouldConsumeKlyxToolUse(input: {
  outcome: KlyxToolExecutionOutcome;
  resultVerified: boolean;
}): boolean {
  return input.outcome === "succeeded" && input.resultVerified;
}

/**
 * Commercial cycles are fixed four-week periods, not calendar months.
 * Stripe recurring prices use weekly intervals: 4 weeks monthly, 48 weeks
 * annually. Quota renewal still occurs every 28 days during an annual plan.
 */
export function getKlyxStripeRecurringInterval(
  cadence: KlyxBillingCadence
): KlyxStripeRecurringInterval {
  return cadence === "monthly"
    ? { interval: "week", interval_count: 4 }
    : { interval: "week", interval_count: 48 };
}

/**
 * All prices are integer minor units in the EUR reference currency.
 * Local-currency conversion and currency-specific rounding happen later,
 * through the existing KLYX currency policy.
 */
export function calculateKlyxMonthlySubscriptionPriceMinor(
  individualToolPrice24hMinor: readonly number[]
): number {
  if (individualToolPrice24hMinor.length === 0) {
    throw new Error("KLYX_TOOL_CATALOG_EMPTY");
  }

  let total = BigInt(0);
  for (const price of individualToolPrice24hMinor) {
    if (!Number.isSafeInteger(price) || price <= 0) {
      throw new Error("KLYX_TOOL_PRICE_INVALID");
    }
    total +=
      BigInt(price) *
      BigInt(KLYX_COMMERCIAL_POLICY.subscription.monthlyPeriodDays);
  }

  const result = Number(total);
  if (!Number.isSafeInteger(result)) {
    throw new Error("KLYX_SUBSCRIPTION_PRICE_OVERFLOW");
  }
  return result;
}

export function calculateKlyxAnnualSubscriptionPriceMinor(
  monthlyPriceMinor: number
): number {
  if (!Number.isSafeInteger(monthlyPriceMinor) || monthlyPriceMinor <= 0) {
    throw new Error("KLYX_SUBSCRIPTION_PRICE_INVALID");
  }

  const total =
    BigInt(monthlyPriceMinor) *
    BigInt(KLYX_COMMERCIAL_POLICY.subscription.annualPeriods);
  const result = Number(total);
  if (!Number.isSafeInteger(result)) {
    throw new Error("KLYX_SUBSCRIPTION_PRICE_OVERFLOW");
  }
  return result;
}
