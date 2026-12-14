import type { WorkflowActionType } from "@/lib/brain/orchestrator/state-machine";
import type { ProviderSearchItem } from "@/lib/provider-search";

export type WorkflowActionSearchInput = {
  serviceSlug: string;
  city: string;
  countryCode: string;
  date: string | null;
  time: string | null;
  endTime: string | null;
  durationHours: number | null;
  budgetMax: number | null;
  pricingType: "all" | "hourly" | "fixed";
  sort:
    | "recommended"
    | "price_asc"
    | "score_desc"
    | "rating_desc"
    | "experience_desc";
};

export type WorkflowActionProviderResult = {
  profileId: string;
  userServiceId: string;
  serviceSlug: string;
  serviceLabel: string;
  businessName: string;
  title: string;
  pricingType: "hourly" | "fixed";
  price: number | null;
  city: string;
  klyxScore: number;
  rating: number;
  reviewCount: number;
  yearsExperience: number;
  isVerified: boolean;
  availabilitySummary: string;
  isExactMatch: boolean;
};

function textField(
  input: Record<string, unknown>,
  key: string,
  maximum: number
): string {
  const value = input[key];
  if (typeof value !== "string") return "";
  const normalized = value.trim();
  if (normalized.length > maximum) {
    throw new Error("KLYX_WORKFLOW_ACTION_FILTER_TOO_LONG");
  }
  return normalized;
}

function optionalTime(value: string): string | null {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : null;
}

function validIsoDate(value: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const date = new Date(`${value}T12:00:00.000Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return value;
}

/**
 * Workflow action input is canonical JSON on klyx_workflow_actions.
 * Only these allow-listed fields reach the existing provider-search core.
 * URLs, sort expressions, arbitrary query strings and caller-supplied SQL are
 * never accepted from the queue.
 */
export function parseWorkflowActionSearchInput(
  value: unknown
): WorkflowActionSearchInput {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("KLYX_WORKFLOW_ACTION_INPUT_INVALID");
  }

  const input = value as Record<string, unknown>;
  const serviceSlug = textField(input, "serviceSlug", 40).toLowerCase();
  const city = textField(input, "city", 80);
  const countryCode = textField(input, "countryCode", 2).toUpperCase();
  const dateText = textField(input, "date", 10);
  const timeText =
    textField(input, "startTime", 5) ||
    textField(input, "time", 5);
  const endTimeText = textField(input, "endTime", 5);
  const durationValue = input.durationHours;
  const budgetValue = input.budgetMax;
  const pricingValue = textField(input, "pricingType", 20) || "all";
  const sortValue = textField(input, "sort", 30) || "recommended";

  if (!/^[a-z0-9][a-z0-9_-]{0,39}$/.test(serviceSlug) || serviceSlug === "all") {
    throw new Error("KLYX_WORKFLOW_ACTION_SERVICE_INVALID");
  }

  if (!city || city.length > 80) {
    throw new Error("KLYX_WORKFLOW_ACTION_CITY_REQUIRED");
  }

  if (!/^[A-Z]{2}$/.test(countryCode)) {
    throw new Error("KLYX_WORKFLOW_ACTION_COUNTRY_INVALID");
  }

  const date = dateText ? validIsoDate(dateText) : null;
  if (dateText && !date) {
    throw new Error("KLYX_WORKFLOW_ACTION_DATE_INVALID");
  }

  const time = timeText ? optionalTime(timeText) : null;
  if (timeText && !time) {
    throw new Error("KLYX_WORKFLOW_ACTION_TIME_INVALID");
  }

  if (endTimeText && !optionalTime(endTimeText)) {
    throw new Error("KLYX_WORKFLOW_ACTION_END_TIME_INVALID");
  }

  const durationHours =
    durationValue == null
      ? null
      : typeof durationValue === "number" &&
          Number.isFinite(durationValue) &&
          durationValue >= 1 &&
          durationValue <= 12
        ? durationValue
        : null;

  if (durationValue != null && durationHours === null) {
    throw new Error("KLYX_WORKFLOW_ACTION_DURATION_INVALID");
  }

  const budgetMax =
    budgetValue == null
      ? null
      : typeof budgetValue === "number" &&
          Number.isFinite(budgetValue) &&
          budgetValue >= 0 &&
          budgetValue <= 100000
        ? budgetValue
        : null;

  if (budgetValue != null && budgetMax === null) {
    throw new Error("KLYX_WORKFLOW_ACTION_BUDGET_INVALID");
  }

  if (!["all", "hourly", "fixed"].includes(pricingValue)) {
    throw new Error("KLYX_WORKFLOW_ACTION_PRICING_INVALID");
  }

  if (
    ![
      "recommended",
      "price_asc",
      "score_desc",
      "rating_desc",
      "experience_desc",
    ].includes(sortValue)
  ) {
    throw new Error("KLYX_WORKFLOW_ACTION_SORT_INVALID");
  }

  return {
    serviceSlug,
    city,
    countryCode,
    date,
    time,
    endTime: endTimeText ? endTimeText : null,
    durationHours,
    budgetMax,
    pricingType: pricingValue as WorkflowActionSearchInput["pricingType"],
    sort: sortValue as WorkflowActionSearchInput["sort"],
  };
}

export function buildWorkflowActionSearchUrl(
  actionType: WorkflowActionType,
  input: WorkflowActionSearchInput
): URL {
  if (actionType !== "search_market" && actionType !== "compute_matching") {
    throw new Error("KLYX_WORKFLOW_ACTION_TYPE_NOT_DISPATCHABLE");
  }

  const url = new URL("https://klyx.internal/api/search/providers");
  url.searchParams.set("service", input.serviceSlug);
  url.searchParams.set("city", input.city);
  url.searchParams.set("country", input.countryCode);
  url.searchParams.set("sort", input.sort);
  url.searchParams.set("pricing", input.pricingType);

  if (input.date) url.searchParams.set("date", input.date);
  if (input.time) url.searchParams.set("start", input.time);
  if (input.endTime) url.searchParams.set("end", input.endTime);
  if (input.durationHours != null && !input.endTime) {
    url.searchParams.set("duration", String(input.durationHours));
  }
  if (input.budgetMax != null) {
    url.searchParams.set("budget", String(input.budgetMax));
  }

  return url;
}

function compactText(value: string, maximum: number): string {
  return value.trim().slice(0, maximum);
}

export function compactWorkflowActionProviders(
  providers: readonly ProviderSearchItem[],
  limit = 12
): WorkflowActionProviderResult[] {
  const safeLimit = Number.isSafeInteger(limit)
    ? Math.max(1, Math.min(limit, 12))
    : 12;

  return providers.slice(0, safeLimit).map((provider) => ({
    profileId: provider.profileId,
    userServiceId: provider.userServiceId,
    serviceSlug: compactText(provider.serviceSlug, 40),
    serviceLabel: compactText(provider.serviceLabel, 80),
    businessName: compactText(provider.businessName, 100),
    title: compactText(provider.title, 100),
    pricingType: provider.pricingType,
    price: provider.price,
    city: compactText(provider.city, 80),
    klyxScore: provider.klyxScore,
    rating: provider.rating,
    reviewCount: provider.reviewCount,
    yearsExperience: provider.yearsExperience,
    isVerified: provider.isVerified,
    availabilitySummary: compactText(provider.availabilitySummary, 120),
    isExactMatch: provider.isExactMatch,
  }));
}
