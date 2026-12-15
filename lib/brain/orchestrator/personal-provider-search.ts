import "server-only";

import { createHash } from "node:crypto";

import { searchProviders } from "@/app/api/search/providers/providers-route-core";
import type {
  ProviderPricingType,
  ProviderSearchItem,
  ProviderSearchResponse,
  ProviderSearchSort,
} from "@/lib/provider-search";
import { timeToMinutes } from "@/lib/provider-search";

export const PERSONAL_PROVIDER_SEARCH_SOURCE =
  "klyx_internal_provider_search" as const;
export const PERSONAL_PROVIDER_SEARCH_RESULT_SCHEMA_VERSION = 1 as const;
export const PERSONAL_PROVIDER_SEARCH_RESULT_LIMIT = 12 as const;

export type PersonalProviderSearchInput = Readonly<{
  serviceSlug: string;
  city: string;
  countryCode?: string | null;
  date?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  budgetMax?: number | null;
  pricingType?: "all" | ProviderPricingType;
  sort?: ProviderSearchSort;
}>;

export type PersonalProviderSearchQuery = Readonly<{
  serviceSlug: string;
  city: string;
  countryCode: string | null;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  budgetMax: number | null;
  pricingType: "all" | ProviderPricingType;
  sort: ProviderSearchSort;
}>;

export type PersonalProviderSearchProvider = Readonly<{
  profileId: string;
  userServiceId: string;
  serviceSlug: string;
  serviceLabel: string;
  businessName: string;
  headline: string;
  title: string;
  pricingType: ProviderPricingType;
  price: number | null;
  city: string;
  rating: number;
  reviewCount: number;
  yearsExperience: number;
  isVerified: boolean;
  qualificationLevel: ProviderSearchItem["qualificationLevel"];
  qualificationApproved: boolean;
  qualificationLabel: string;
  availabilitySummary: string;
  isExactMatch: boolean;
}>;

export type PersonalProviderSearchArtifact = Readonly<{
  schemaVersion: typeof PERSONAL_PROVIDER_SEARCH_RESULT_SCHEMA_VERSION;
  source: typeof PERSONAL_PROVIDER_SEARCH_SOURCE;
  outcome: "results" | "no_results";
  query: PersonalProviderSearchQuery;
  providers: readonly PersonalProviderSearchProvider[];
  resultCount: number;
  exactCount: number;
  totalCandidates: number;
  showingAlternatives: boolean;
  resultFingerprint: string;
}>;

type PersonalProviderSearchArtifactForFingerprint = Omit<
  PersonalProviderSearchArtifact,
  "resultFingerprint"
>;

const UUID_OR_KEY_SAFE_SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/;
const COUNTRY_CODE = /^[A-Z]{2}$/;
const DATE_FORMAT = /^\d{4}-\d{2}-\d{2}$/;
const TIME_FORMAT = /^\d{2}:\d{2}$/;
const SORT_VALUES: readonly ProviderSearchSort[] = [
  "recommended",
  "price_asc",
  "rating_desc",
  "score_desc",
  "experience_desc",
];

function optionalText(value: string | null | undefined): string | null {
  const normalized = value?.trim() ?? "";
  return normalized || null;
}

function validCalendarDate(value: string): boolean {
  if (!DATE_FORMAT.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  const entries = Object.keys(record)
    .sort()
    .map(
      (key) =>
        `${JSON.stringify(key)}:${canonicalJson(record[key])}`
    );

  return `{${entries.join(",")}}`;
}

export function normalizePersonalProviderSearchInput(
  input: PersonalProviderSearchInput
): PersonalProviderSearchQuery {
  const serviceSlug = input.serviceSlug.trim().toLowerCase();
  if (!UUID_OR_KEY_SAFE_SLUG.test(serviceSlug) || serviceSlug === "all") {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_SERVICE_INVALID");
  }

  const city = input.city.trim();
  if (!city || city.length > 80) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_CITY_INVALID");
  }

  const rawCountryCode = optionalText(input.countryCode)?.toUpperCase() ?? null;
  if (rawCountryCode && !COUNTRY_CODE.test(rawCountryCode)) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_COUNTRY_INVALID");
  }

  const rawDate = optionalText(input.date);
  if (rawDate && !validCalendarDate(rawDate)) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_DATE_INVALID");
  }

  const startTime = optionalText(input.startTime);
  const endTime = optionalText(input.endTime);
  if (
    (startTime && (!TIME_FORMAT.test(startTime) || timeToMinutes(startTime) === null)) ||
    (endTime && (!TIME_FORMAT.test(endTime) || timeToMinutes(endTime) === null)) ||
    Boolean(startTime) !== Boolean(endTime)
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_TIME_INVALID");
  }

  const budgetMax = input.budgetMax ?? null;
  if (
    budgetMax !== null &&
    (!Number.isFinite(budgetMax) || budgetMax < 0 || budgetMax > 100000)
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_BUDGET_INVALID");
  }

  const pricingType = input.pricingType ?? "all";
  if (
    pricingType !== "all" &&
    pricingType !== "hourly" &&
    pricingType !== "fixed"
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_PRICING_INVALID");
  }

  const sort = input.sort ?? "recommended";
  if (!SORT_VALUES.includes(sort)) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_SORT_INVALID");
  }

  return {
    serviceSlug,
    city,
    countryCode: rawCountryCode,
    date: rawDate,
    startTime,
    endTime,
    budgetMax,
    pricingType,
    sort,
  };
}

export function projectPersonalProviderSearchItem(
  provider: ProviderSearchItem
): PersonalProviderSearchProvider {
  return {
    profileId: provider.profileId,
    userServiceId: provider.userServiceId,
    serviceSlug: provider.serviceSlug,
    serviceLabel: provider.serviceLabel,
    businessName: provider.businessName,
    headline: provider.headline,
    title: provider.title,
    pricingType: provider.pricingType,
    price: provider.price,
    city: provider.city,
    rating: provider.rating,
    reviewCount: provider.reviewCount,
    yearsExperience: provider.yearsExperience,
    isVerified: provider.isVerified,
    qualificationLevel: provider.qualificationLevel,
    qualificationApproved: provider.qualificationApproved,
    qualificationLabel: provider.qualificationLabel,
    availabilitySummary: provider.availabilitySummary,
    isExactMatch: provider.isExactMatch,
  };
}

export function fingerprintPersonalProviderSearchArtifact(
  artifact: PersonalProviderSearchArtifactForFingerprint
): string {
  return createHash("sha256")
    .update(canonicalJson(artifact), "utf8")
    .digest("hex");
}

export async function executePersonalProviderSearch(
  input: PersonalProviderSearchInput
): Promise<PersonalProviderSearchArtifact> {
  const query = normalizePersonalProviderSearchInput(input);

  const searchResult: ProviderSearchResponse = await searchProviders({
    serviceSlug: query.serviceSlug,
    city: query.city,
    countryCode: query.countryCode ?? "",
    date: query.date ?? "",
    startTime: query.startTime ?? "",
    endTime: query.endTime ?? "",
    budgetMax: query.budgetMax,
    pricingType: query.pricingType,
    sort: query.sort,
  });

  const providers = searchResult.providers
    .slice(0, PERSONAL_PROVIDER_SEARCH_RESULT_LIMIT)
    .map(projectPersonalProviderSearchItem);

  const artifact: PersonalProviderSearchArtifactForFingerprint = {
    schemaVersion: PERSONAL_PROVIDER_SEARCH_RESULT_SCHEMA_VERSION,
    source: PERSONAL_PROVIDER_SEARCH_SOURCE,
    outcome: providers.length > 0 ? "results" : "no_results",
    query,
    providers,
    resultCount: providers.length,
    exactCount: Math.min(searchResult.exactCount, providers.length),
    totalCandidates: Math.max(0, searchResult.totalCandidates),
    showingAlternatives: searchResult.showingAlternatives,
  };

  return {
    ...artifact,
    resultFingerprint: fingerprintPersonalProviderSearchArtifact(artifact),
  };
}
