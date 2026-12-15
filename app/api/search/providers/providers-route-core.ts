import { NextResponse } from "next/server";
import {
  DAY_LABELS,
  serviceLabel,
  timeToMinutes,
  type ProviderPricingType,
  type ProviderSearchItem,
  type ProviderSearchResponse,
  type ProviderSearchSort,
} from "@/lib/provider-search";
import {
  providerZonesCoverLocation,
  type ProviderSearchZoneCoverageInput,
} from "@/lib/provider-search-zone-coverage";
import { supabaseAdmin } from "@/lib/supabase-admin";
import { getPublicUserServiceQualificationIdsForProfiles } from "@/lib/provider-skill-publication";
import { loadPublicProviderQualifications } from "@/lib/provider-public-qualification";

const SORT_VALUES: ProviderSearchSort[] = [
  "recommended",
  "price_asc",
  "rating_desc",
  "score_desc",
  "experience_desc",
];

type ServiceRow = {
  id: string;
  name: string;
  slug: string;
};

type UserServiceRow = {
  id: string;
  user_id: string;
  service_id: string;
};

type ProfileRow = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  avatar_url: string | null;
};

type ProviderProfileRow = {
  profile_id: string;
  business_name: string | null;
  headline: string | null;
  years_experience: number | null;
  verification_status: string | null;
};

type ServiceProfileRow = {
  user_service_id: string;
  title: string | null;
  pricing_type: string | null;
  price: number | null;
  city: string | null;
  service_area: string[] | null;
  travel_radius_km: number | null;
  klyx_score: number | null;
  completed_jobs: number | null;
  cancellation_rate: number | null;
  rating: number | null;
  review_count: number | null;
};

type AvailabilityRow = {
  user_service_id: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
};

type ProviderZoneRow = {
  profile_id: string;
  user_service_id: string;
  country_code: string;
  locality: string;
  postal_code: string | null;
  radius_km: number;
  is_active: boolean;
};

type Candidate = Omit<ProviderSearchItem, "availabilitySummary" | "isExactMatch"> & {
  slots: AvailabilityRow[];
  zones: ProviderSearchZoneCoverageInput[];
};

export type ProviderSearchFilters = {
  serviceSlug: string;
  city: string;
  countryCode: string;
  date: string;
  startTime: string;
  endTime: string;
  budgetMax: number | null;
  pricingType: "all" | ProviderPricingType;
  sort: ProviderSearchSort;
};

type MatchState = {
  location: boolean;
  budget: boolean;
  pricing: boolean;
  availability: boolean;
};

function cleanText(value: string | null, maximum: number): string {
  return (value ?? "").trim().slice(0, maximum);
}

function numberParam(
  value: string | null,
  minimum: number,
  maximum: number
): number | null {
  if (!value?.trim()) return null;

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < minimum || parsed > maximum) {
    return null;
  }

  return parsed;
}

function validDate(value: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return "";

  const date = new Date(`${value}T12:00:00Z`);

  return Number.isNaN(date.getTime()) ? "" : value;
}

function parseFilters(request: Request): ProviderSearchFilters {
  const params = new URL(request.url).searchParams;
  const requestedService = cleanText(params.get("service"), 40);
  const requestedCountry = cleanText(params.get("country"), 2).toUpperCase();
  const requestedPricing = cleanText(params.get("pricing"), 20);
  const requestedSort = cleanText(params.get("sort"), 30) as ProviderSearchSort;
  const legacyTime = cleanText(params.get("time"), 5);
  const requestedStart = cleanText(params.get("start") ?? (legacyTime || null), 5);
  const requestedEnd = cleanText(params.get("end"), 5);
  const legacyDuration = numberParam(params.get("duration"), 1, 12);
  const startMinutes = timeToMinutes(requestedStart);
  const legacyEnd =
    startMinutes !== null && legacyDuration !== null
      ? (() => {
          const total = startMinutes + legacyDuration * 60;
          const hours = Math.floor(total / 60);
          const minutes = total % 60;
          return hours <= 23
            ? `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
            : "";
        })()
      : "";

  return {
    serviceSlug: requestedService || "all",
    city: cleanText(params.get("city"), 80),
    countryCode: /^[A-Z]{2}$/.test(requestedCountry)
      ? requestedCountry
      : "",
    date: validDate(cleanText(params.get("date"), 10)),
    startTime: startMinutes === null ? "" : requestedStart,
    endTime:
      timeToMinutes(requestedEnd) !== null
        ? requestedEnd
        : legacyEnd,
    budgetMax: numberParam(params.get("budget"), 0, 100000),
    pricingType:
      requestedPricing === "hourly" || requestedPricing === "fixed"
        ? requestedPricing
        : "all",
    sort: SORT_VALUES.includes(requestedSort) ? requestedSort : "recommended",
  };
}

function locationMatches(candidate: Candidate, filters: ProviderSearchFilters): boolean {
  return providerZonesCoverLocation(candidate.zones, {
    locality: filters.city,
    countryCode: filters.countryCode || null,
  });
}

function availabilityMatches(candidate: Candidate, filters: ProviderSearchFilters): boolean {
  if (!filters.date && !filters.startTime && !filters.endTime) return true;
  if (candidate.slots.length === 0) return false;

  const day = filters.date
    ? new Date(`${filters.date}T12:00:00Z`).getUTCDay()
    : null;
  const requestedStart = filters.startTime
    ? timeToMinutes(filters.startTime)
    : null;
  const requestedEnd = filters.endTime
    ? timeToMinutes(filters.endTime)
    : null;

  return candidate.slots.some((slot) => {
    if (day !== null && Number(slot.day_of_week) !== day) return false;

    if (requestedStart === null || requestedEnd === null) return true;

    const slotStart = timeToMinutes(slot.start_time);
    const slotEnd = timeToMinutes(slot.end_time);

    return (
      slotStart !== null &&
      slotEnd !== null &&
      requestedStart >= slotStart &&
      requestedEnd <= slotEnd
    );
  });
}

function matchState(candidate: Candidate, filters: ProviderSearchFilters): MatchState {
  return {
    location: locationMatches(candidate, filters),
    budget:
      filters.budgetMax === null ||
      (candidate.price !== null && candidate.price <= filters.budgetMax),
    pricing:
      filters.pricingType === "all" ||
      candidate.pricingType === filters.pricingType,
    availability: availabilityMatches(candidate, filters),
  };
}

function isExactMatch(state: MatchState): boolean {
  return Object.values(state).every(Boolean);
}

function relevance(state: MatchState): number {
  return (
    Number(state.location) * 35 +
    Number(state.availability) * 35 +
    Number(state.budget) * 20 +
    Number(state.pricing) * 10
  );
}

function compareCandidates(
  first: Candidate,
  second: Candidate,
  sort: ProviderSearchSort
): number {
  if (sort === "price_asc") {
    const firstPrice = first.price ?? Number.POSITIVE_INFINITY;
    const secondPrice = second.price ?? Number.POSITIVE_INFINITY;

    if (firstPrice !== secondPrice) return firstPrice - secondPrice;
  }

  if (sort === "rating_desc") {
    if (first.rating !== second.rating) {
      return second.rating - first.rating;
    }

    if (first.reviewCount !== second.reviewCount) {
      return second.reviewCount - first.reviewCount;
    }
  }

  if (sort === "experience_desc") {
    if (first.yearsExperience !== second.yearsExperience) {
      return second.yearsExperience - first.yearsExperience;
    }
  }

  if (sort === "score_desc" || sort === "recommended") {
    if (first.klyxScore !== second.klyxScore) {
      return second.klyxScore - first.klyxScore;
    }
  }

  if (first.completedJobs !== second.completedJobs) {
    return second.completedJobs - first.completedJobs;
  }

  return first.serviceLabel.localeCompare(second.serviceLabel, "fr");
}

function availabilitySummary(candidate: Candidate, filters: ProviderSearchFilters): string {
  if (candidate.slots.length === 0) return "Horaires à confirmer";

  if (filters.date) {
    const day = new Date(`${filters.date}T12:00:00Z`).getUTCDay();
    const slot = candidate.slots.find((item) => Number(item.day_of_week) === day);

    if (slot) {
      return `Disponible ${DAY_LABELS[day]} de ${slot.start_time.slice(0, 5)} à ${slot.end_time.slice(0, 5)}`;
    }
  }

  const uniqueDays = new Set(candidate.slots.map((slot) => slot.day_of_week)).size;

  return `${uniqueDays} jour${uniqueDays > 1 ? "s" : ""} disponible${
    uniqueDays > 1 ? "s" : ""
  } par semaine`;
}

function publicItem(
  candidate: Candidate,
  filters: ProviderSearchFilters,
  exact: boolean
): ProviderSearchItem {
  const { slots, zones, ...provider } = candidate;
  void slots;
  void zones;

  return {
    ...provider,
    availabilitySummary: availabilitySummary(candidate, filters),
    isExactMatch: exact,
  };
}

async function loadCandidates(filters: ProviderSearchFilters): Promise<Candidate[]> {
  let servicesQuery = supabaseAdmin
    .from("services")
    .select("id, name, slug");

  if (filters.serviceSlug !== "all") {
    servicesQuery = servicesQuery.eq("slug", filters.serviceSlug);
  }

  const servicesResult = await servicesQuery;

  if (servicesResult.error) throw new Error(servicesResult.error.message);

  const services = (servicesResult.data ?? []) as ServiceRow[];
  if (services.length === 0) return [];

  const userServicesResult = await supabaseAdmin
    .from("user_services")
    .select("id, user_id, service_id")
    .in(
      "service_id",
      services.map((service) => service.id)
    )
    .eq("active", true)
    .eq("provider_enabled", true);

  if (userServicesResult.error) throw new Error(userServicesResult.error.message);

  const allUserServices =
    (userServicesResult.data ?? []) as UserServiceRow[];

  if (allUserServices.length === 0) return [];

  const qualificationIds =
    await getPublicUserServiceQualificationIdsForProfiles({
      userServices: allUserServices.map((item) => ({
        id: item.id,
        profileId: item.user_id,
        serviceId: item.service_id,
      })),
    });
  const approvedUserServiceIds = qualificationIds.approvedUserServiceIds;
  const userServices = allUserServices.filter((item) =>
    qualificationIds.eligibleUserServiceIds.has(item.id)
  );

  if (userServices.length === 0) return [];

  const profileIds = [
    ...new Set(userServices.map((item) => item.user_id)),
  ];
  const userServiceIds =
    userServices.map((item) => item.id);

  const [
    profilesResult,
    providerProfilesResult,
    serviceProfilesResult,
    slotsResult,
    zonesResult,
  ] = await Promise.all([
      supabaseAdmin
        .from("profiles")
        .select("id, first_name, last_name, avatar_url")
        .in("id", profileIds),
      supabaseAdmin
        .from("provider_profiles")
        .select(
          "profile_id, business_name, headline, years_experience, verification_status"
        )
        .in("profile_id", profileIds)
        .eq("is_published", true),
      supabaseAdmin
        .from("service_profiles")
        .select(
          "user_service_id, title, pricing_type, price, city, service_area, travel_radius_km, klyx_score, completed_jobs, cancellation_rate, rating, review_count"
        )
        .in("user_service_id", userServiceIds)
        .eq("available", true),
      supabaseAdmin
        .from("availability_slots")
        .select("user_service_id, day_of_week, start_time, end_time")
        .in("user_service_id", userServiceIds)
        .eq("is_active", true),
      supabaseAdmin
        .from("provider_service_zones")
        .select(
          "profile_id, user_service_id, country_code, locality, postal_code, radius_km, is_active"
        )
        .in("profile_id", profileIds)
        .in("user_service_id", userServiceIds)
        .eq("is_active", true),
    ]);

  const firstError = [
    profilesResult.error,
    providerProfilesResult.error,
    serviceProfilesResult.error,
    slotsResult.error,
    zonesResult.error,
  ].find(Boolean);

  if (firstError) throw new Error(firstError.message);

  const profiles = (profilesResult.data ?? []) as ProfileRow[];
  const providerProfiles = (providerProfilesResult.data ?? []) as ProviderProfileRow[];
  const serviceProfiles = (serviceProfilesResult.data ?? []) as ServiceProfileRow[];
  const slots = (slotsResult.data ?? []) as AvailabilityRow[];
  const zones = (zonesResult.data ?? []) as ProviderZoneRow[];

  const readyUserServiceIds = new Set(
    zones
      .filter((zone) => zone.is_active !== false)
      .map((zone) => zone.user_service_id)
  );

  const qualifications = await loadPublicProviderQualifications({
    userServices: userServices.map((userService) => ({
      id: userService.id,
      serviceId: userService.service_id,
    })),
    services: services.map((service) => ({
      id: service.id,
      slug: service.slug,
    })),
    zones: zones.map((zone) => ({
      userServiceId: zone.user_service_id,
      countryCode: zone.country_code,
    })),
    approvedUserServiceIds,
  });

  const serviceById = new Map(services.map((service) => [service.id, service]));
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const providerProfileById = new Map(
    providerProfiles.map((profile) => [profile.profile_id, profile])
  );
  const serviceProfileById = new Map(
    serviceProfiles.map((profile) => [profile.user_service_id, profile])
  );
  const slotsByUserService = new Map<string, AvailabilityRow[]>();
  const zonesByUserService = new Map<string, ProviderSearchZoneCoverageInput[]>();

  for (const slot of slots) {
    const current = slotsByUserService.get(slot.user_service_id) ?? [];
    current.push(slot);
    slotsByUserService.set(slot.user_service_id, current);
  }

  for (const zone of zones) {
    const current = zonesByUserService.get(zone.user_service_id) ?? [];
    current.push({
      countryCode: zone.country_code,
      locality: zone.locality,
      postalCode: zone.postal_code,
      radiusKm: Number(zone.radius_km),
      isActive: zone.is_active,
    });
    zonesByUserService.set(zone.user_service_id, current);
  }

  return userServices
    .map((userService): Candidate | null => {
      const service = serviceById.get(userService.service_id);
      const profile = profileById.get(userService.user_id);
      const providerProfile = providerProfileById.get(userService.user_id);
      const serviceProfile = serviceProfileById.get(userService.id);
      const qualification = qualifications.get(userService.id);

      if (
        !service ||
        !profile ||
        !providerProfile ||
        !serviceProfile ||
        !qualification
      ) {
        return null;
      }

      if (!readyUserServiceIds.has(userService.id)) return null;

      return {
        profileId: profile.id,
        userServiceId: userService.id,
        serviceSlug: service.slug,
        serviceLabel: serviceLabel(service.slug, service.name),
        firstName: profile.first_name ?? "",
        lastName: profile.last_name ?? "",
        businessName: providerProfile.business_name ?? "",
        avatarUrl: profile.avatar_url,
        headline: providerProfile.headline ?? "",
        title: serviceProfile.title ?? serviceLabel(service.slug, service.name),
        pricingType:
          serviceProfile.pricing_type === "fixed" ? "fixed" : "hourly",
        price:
          serviceProfile.price === null ? null : Number(serviceProfile.price),
        city: serviceProfile.city ?? "",
        serviceArea: serviceProfile.service_area ?? [],
        travelRadiusKm: Number(serviceProfile.travel_radius_km ?? 10),
        klyxScore: Number(serviceProfile.klyx_score ?? 50),
        completedJobs: Number(serviceProfile.completed_jobs ?? 0),
        cancellationRate: Number(serviceProfile.cancellation_rate ?? 0),
        rating: Number(serviceProfile.rating ?? 0),
        reviewCount: Number(serviceProfile.review_count ?? 0),
        yearsExperience: Number(providerProfile.years_experience ?? 0),
        isVerified: providerProfile.verification_status === "verified",
        qualificationLevel: qualification.level,
        qualificationApproved: qualification.approved,
        qualificationLabel: qualification.label,
        officialRegistrationLabel: qualification.officialRegistrationLabel,
        slots: slotsByUserService.get(userService.id) ?? [],
        zones: zonesByUserService.get(userService.id) ?? [],
      };
    })
    .filter((candidate): candidate is Candidate => candidate !== null);
}

export async function searchProviders(
  filters: ProviderSearchFilters
): Promise<ProviderSearchResponse> {
  const candidates = await loadCandidates(filters);
  const withMatches = candidates.map((candidate) => {
    const state = matchState(candidate, filters);

    return {
      candidate,
      state,
      exact: isExactMatch(state),
      relevance: relevance(state),
    };
  });
  const exact = withMatches
    .filter((item) => item.exact)
    .map((item) => item.candidate)
    .sort((first, second) => compareCandidates(first, second, filters.sort));
  const hasCommercialFilters = Boolean(
    filters.city ||
      filters.date ||
      filters.startTime ||
      filters.endTime ||
      filters.budgetMax !== null ||
      filters.pricingType !== "all"
  );
  const alternatives =
    exact.length === 0 && hasCommercialFilters
      ? withMatches
          .sort((first, second) => {
            if (first.relevance !== second.relevance) {
              return second.relevance - first.relevance;
            }

            return compareCandidates(first.candidate, second.candidate, filters.sort);
          })
          .map((item) => item.candidate)
      : [];
  const displayed = exact.length > 0 ? exact : alternatives;

  return {
    providers: displayed
      .slice(0, 48)
      .map((candidate) => publicItem(candidate, filters, exact.length > 0)),
    exactCount: exact.length,
    totalCandidates: candidates.length,
    showingAlternatives: exact.length === 0 && alternatives.length > 0,
  };
}

export async function GET(request: Request) {
  try {
    const response = await searchProviders(parseFilters(request));
    return NextResponse.json(response);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Impossible de rechercher les prestataires.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}