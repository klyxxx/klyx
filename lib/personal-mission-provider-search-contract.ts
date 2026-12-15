import { createHash } from "node:crypto";

export const PERSONAL_PROVIDER_SEARCH_SERVICES = [
  "babysitting",
  "cleaning",
  "moving",
  "handyman",
] as const;

export type PersonalProviderPricingType = "all" | "hourly" | "fixed";
export type PersonalProviderSearchSort =
  | "recommended"
  | "price_asc"
  | "rating_desc"
  | "score_desc"
  | "experience_desc";

export type PersonalProviderSearchCriteria = Readonly<{
  serviceSlug: (typeof PERSONAL_PROVIDER_SEARCH_SERVICES)[number];
  city: string;
  countryCode: string;
  date: string | null;
  startTime: string | null;
  endTime: string | null;
  budgetMax: number | null;
  pricingType: PersonalProviderPricingType;
  sort: PersonalProviderSearchSort;
}>;

const ALLOWED_KEYS = new Set([
  "serviceSlug",
  "city",
  "countryCode",
  "date",
  "startTime",
  "endTime",
  "budgetMax",
  "pricingType",
  "sort",
]);

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function stablePersonalSearchJson(value: unknown): string {
  if (value === null || typeof value !== "object") {
    const encoded = JSON.stringify(value);
    if (encoded === undefined) {
      throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_JSON_INVALID");
    }
    return encoded;
  }

  if (Array.isArray(value)) {
    return "[" + value.map((item) => stablePersonalSearchJson(item)).join(",") + "]";
  }

  const source = value as Record<string, unknown>;
  return (
    "{" +
    Object.keys(source)
      .filter((key) => source[key] !== undefined)
      .sort()
      .map(
        (key) =>
          JSON.stringify(key) + ":" + stablePersonalSearchJson(source[key])
      )
      .join(",") +
    "}"
  );
}

export function fingerprintPersonalSearchValue(value: unknown): string {
  return createHash("sha256")
    .update(stablePersonalSearchJson(value), "utf8")
    .digest("hex");
}

function optionalDate(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_DATE_INVALID");
  }

  const date = new Date(value + "T12:00:00.000Z");
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_DATE_INVALID");
  }

  return value;
}

function optionalTime(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_TIME_INVALID");
  }
  return value;
}

export function parsePersonalProviderSearchCriteria(
  value: unknown
): PersonalProviderSearchCriteria {
  if (!record(value)) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_CRITERIA_INVALID");
  }

  if (Object.keys(value).some((key) => !ALLOWED_KEYS.has(key))) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_CRITERIA_UNKNOWN_FIELD");
  }

  const serviceSlug =
    typeof value.serviceSlug === "string"
      ? value.serviceSlug.trim().toLowerCase()
      : "";
  const city = typeof value.city === "string" ? value.city.trim() : "";
  const countryCode =
    typeof value.countryCode === "string"
      ? value.countryCode.trim().toUpperCase()
      : "";

  if (
    !(PERSONAL_PROVIDER_SEARCH_SERVICES as readonly string[]).includes(serviceSlug)
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_SERVICE_INVALID");
  }
  if (city.length < 2 || city.length > 80 || /[\u0000-\u001f]/.test(city)) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_CITY_INVALID");
  }
  if (!/^[A-Z]{2}$/.test(countryCode)) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_COUNTRY_INVALID");
  }

  const date = optionalDate(value.date);
  const startTime = optionalTime(value.startTime);
  const endTime = optionalTime(value.endTime);

  if (startTime && endTime && endTime <= startTime) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_TIME_RANGE_INVALID");
  }

  const budgetMax =
    value.budgetMax === undefined || value.budgetMax === null || value.budgetMax === ""
      ? null
      : Number(value.budgetMax);

  if (
    budgetMax !== null &&
    (!Number.isFinite(budgetMax) || budgetMax < 0 || budgetMax > 100000)
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_BUDGET_INVALID");
  }

  const pricingType =
    value.pricingType === undefined ? "all" : value.pricingType;
  if (
    pricingType !== "all" &&
    pricingType !== "hourly" &&
    pricingType !== "fixed"
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_PRICING_INVALID");
  }

  const sort = value.sort === undefined ? "recommended" : value.sort;
  if (
    sort !== "recommended" &&
    sort !== "price_asc" &&
    sort !== "rating_desc" &&
    sort !== "score_desc" &&
    sort !== "experience_desc"
  ) {
    throw new Error("KLYX_PERSONAL_PROVIDER_SEARCH_SORT_INVALID");
  }

  return {
    serviceSlug,
    city,
    countryCode,
    date,
    startTime,
    endTime,
    budgetMax:
      budgetMax === null ? null : Math.round(budgetMax * 100) / 100,
    pricingType,
    sort,
  };
}
