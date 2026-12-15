"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";

import { formatProviderPrice } from "@/lib/provider-search";
import { supabase } from "@/lib/supabase";

type Provider = {
  profileId: string;
  userServiceId: string;
  serviceLabel: string;
  firstName: string;
  lastName: string;
  businessName: string;
  headline: string;
  title: string;
  pricingType: "hourly" | "fixed";
  price: number | null;
  city: string;
  rating: number;
  reviewCount: number;
  yearsExperience: number;
  isVerified: boolean;
  qualificationLabel: string;
  availabilitySummary: string;
  isExactMatch: boolean;
};

type SearchArtifact = {
  resultRef: string;
  results: {
    providers: Provider[];
    exactCount: number;
    totalCandidates: number;
    showingAlternatives: boolean;
  };
  resultCount: number;
  verifiedAt: string;
};

type SearchStatus = {
  workflow?: {
    id: string;
    mode: string;
    currentStep: string;
    status: string;
    version: number;
  } | null;
  job?: {
    id: string;
    status: string;
    resultRef: string | null;
    lastErrorCode: string | null;
    createdAt: string;
  } | null;
  actionStatus?: string | null;
  artifact?: SearchArtifact | null;
  automaticSensitiveExecutionAllowed?: false;
  bookingCreated?: false;
  paymentStarted?: false;
};

type Props = {
  workflowId: string;
  currentStep: string;
  locale: string;
};

const COPY = {
  fr: {
    title: "Rechercher des prestataires KLYX",
    intro: "Recherche interne et sans engagement. Aucun prestataire n’est contacté, aucune réservation ni aucun paiement n’est effectué.",
    service: "Service",
    city: "Ville",
    date: "Date souhaitée (facultatif)",
    start: "À partir de",
    end: "Jusqu’à",
    budget: "Budget maximal (€)",
    launch: "Lancer la recherche",
    retry: "Relancer avec ces critères",
    searching: "Recherche en cours dans le réseau KLYX…",
    queued: "Recherche mise en file d’attente…",
    retrying: "Nouvelle tentative planifiée…",
    finished: "Recherche terminée",
    completed: "Mission vérifiée",
    empty: "Aucun prestataire ne correspond à ces critères. Modifie le service, la ville ou le budget.",
    found: "correspondances exactes",
    alternatives: "Des alternatives sont également affichées.",
    exact: "Correspondance exacte",
    verified: "Prestataire vérifié",
    experience: "ans d’expérience",
    reviews: "avis",
    noRating: "Pas encore noté",
    failed: "La recherche n’a pas abouti. Tu peux modifier tes critères et relancer.",
    genericError: "Impossible de lancer la recherche. Réessaie.",
    required: "Indique le service et la ville.",
    country: "Pays : Belgique",
    noBooking: "Comparer les résultats ne réserve rien. La sélection et la réservation demanderont une action distincte.",
  },
  en: {
    title: "Find KLYX providers",
    intro: "Read-only search with no commitment. No provider is contacted, and no booking or payment is made.",
    service: "Service",
    city: "City",
    date: "Preferred date (optional)",
    start: "From",
    end: "Until",
    budget: "Maximum budget (€)",
    launch: "Search providers",
    retry: "Search again with these filters",
    searching: "Searching the KLYX network…",
    queued: "Search queued…",
    retrying: "Retry scheduled…",
    finished: "Search completed",
    completed: "Mission verified",
    empty: "No providers match these filters. Change the service, city or budget.",
    found: "exact matches",
    alternatives: "Alternative providers are also shown.",
    exact: "Exact match",
    verified: "Verified provider",
    experience: "years' experience",
    reviews: "reviews",
    noRating: "Not rated yet",
    failed: "The search could not be completed. Change your filters and try again.",
    genericError: "Unable to start the search. Try again.",
    required: "Choose a service and enter a city.",
    country: "Country: Belgium",
    noBooking: "Comparing results does not book anyone. Selecting and booking a provider requires a separate action.",
  },
  nl: {
    title: "KLYX-dienstverleners zoeken",
    intro: "Alleen-lezen zoekopdracht, zonder verplichtingen. Er wordt niemand gecontacteerd en er wordt niets geboekt of betaald.",
    service: "Dienst",
    city: "Stad",
    date: "Gewenste datum (optioneel)",
    start: "Vanaf",
    end: "Tot",
    budget: "Maximaal budget (€)",
    launch: "Zoeken",
    retry: "Opnieuw zoeken met deze filters",
    searching: "Zoeken in het KLYX-netwerk…",
    queued: "Zoekopdracht in wachtrij…",
    retrying: "Nieuwe poging gepland…",
    finished: "Zoekopdracht voltooid",
    completed: "Missie geverifieerd",
    empty: "Geen dienstverleners gevonden. Wijzig de dienst, stad of het budget.",
    found: "exacte overeenkomsten",
    alternatives: "Er worden ook alternatieven getoond.",
    exact: "Exacte overeenkomst",
    verified: "Geverifieerde dienstverlener",
    experience: "jaar ervaring",
    reviews: "beoordelingen",
    noRating: "Nog geen beoordeling",
    failed: "De zoekopdracht kon niet worden voltooid. Pas de filters aan en probeer opnieuw.",
    genericError: "Zoeken starten is niet gelukt. Probeer opnieuw.",
    required: "Kies een dienst en vul een stad in.",
    country: "Land: België",
    noBooking: "Resultaten vergelijken boekt niemand. Selecteren en boeken vereist een aparte actie.",
  },
  de: {
    title: "KLYX-Dienstleister suchen",
    intro: "Nur lesende Suche ohne Verpflichtung. Niemand wird kontaktiert; es erfolgt keine Buchung und keine Zahlung.",
    service: "Dienstleistung",
    city: "Stadt",
    date: "Wunschdatum (optional)",
    start: "Von",
    end: "Bis",
    budget: "Maximales Budget (€)",
    launch: "Dienstleister suchen",
    retry: "Mit diesen Angaben erneut suchen",
    searching: "Suche im KLYX-Netzwerk…",
    queued: "Suche wurde eingereiht…",
    retrying: "Erneuter Versuch geplant…",
    finished: "Suche abgeschlossen",
    completed: "Aufgabe verifiziert",
    empty: "Keine passenden Dienstleister gefunden. Ändere Dienstleistung, Stadt oder Budget.",
    found: "genaue Treffer",
    alternatives: "Es werden auch Alternativen angezeigt.",
    exact: "Exakte Übereinstimmung",
    verified: "Verifizierter Dienstleister",
    experience: "Jahre Erfahrung",
    reviews: "Bewertungen",
    noRating: "Noch nicht bewertet",
    failed: "Die Suche konnte nicht abgeschlossen werden. Ändere die Filter und versuche es erneut.",
    genericError: "Die Suche konnte nicht gestartet werden. Versuche es erneut.",
    required: "Wähle eine Dienstleistung und gib eine Stadt ein.",
    country: "Land: Belgien",
    noBooking: "Der Vergleich bucht niemanden. Auswahl und Buchung benötigen eine separate Aktion.",
  },
} as const;

const SERVICES = [
  { value: "babysitting", fr: "Baby-sitting", en: "Babysitting", nl: "Babysitten", de: "Babysitting" },
  { value: "cleaning", fr: "Ménage", en: "Cleaning", nl: "Schoonmaak", de: "Reinigung" },
  { value: "moving", fr: "Déménagement", en: "Moving", nl: "Verhuizen", de: "Umzug" },
  { value: "handyman", fr: "Bricolage", en: "Handyman", nl: "Klusjesman", de: "Handwerker" },
] as const;

function language(locale: string): keyof typeof COPY {
  const code = locale.toLowerCase().split("-")[0];
  return code === "en" || code === "nl" || code === "de" ? code : "fr";
}

function errorMessage(status: number, copy: { genericError: string }): string {
  return status === 401 || status === 403
    ? copy.genericError
    : status === 429
      ? copy.genericError
      : copy.genericError;
}

export default function PersonalProviderSearchAction({
  workflowId,
  currentStep,
  locale,
}: Props) {
  const lang = language(locale);
  const copy = COPY[lang];
  const [serviceSlug, setServiceSlug] = useState("");
  const [city, setCity] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [budget, setBudget] = useState("");
  const [job, setJob] = useState<SearchStatus["job"]>(null);
  const [artifact, setArtifact] = useState<SearchArtifact | null>(null);
  const [workflowStep, setWorkflowStep] = useState(currentStep);
  const [workflowStatus, setWorkflowStatus] = useState("active");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [initialized, setInitialized] = useState(false);

  const activeJob = useMemo(
    () => Boolean(job && ["queued", "running", "retry_wait"].includes(job.status)),
    [job]
  );

  const loadStatus = useCallback(async () => {
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session?.access_token) {
        setError(copy.genericError);
        return;
      }

      const response = await fetch(
        `/api/personal-missions/provider-search?workflowId=${encodeURIComponent(workflowId)}`,
        {
          method: "GET",
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        }
      );

      const body = (await response.json().catch(() => ({}))) as SearchStatus;
      if (!response.ok) {
        setError(errorMessage(response.status, copy));
        return;
      }

      setJob(body.job ?? null);
      setArtifact(body.artifact ?? null);
      setWorkflowStep(body.workflow?.currentStep ?? currentStep);
      setWorkflowStatus(body.workflow?.status ?? "active");
      setError("");
    } catch {
      setError(copy.genericError);
    }
  }, [copy, currentStep, workflowId]);

  useEffect(() => {
    let cancelled = false;

    async function initialLoad() {
      try {
        await loadStatus();
      } finally {
        if (!cancelled) setInitialized(true);
      }
    }

    void initialLoad();
    return () => {
      cancelled = true;
    };
  }, [loadStatus]);

  useEffect(() => {
    if (!activeJob) return;

    const timer = window.setTimeout(() => {
      void loadStatus();
    }, 5000);

    return () => window.clearTimeout(timer);
  }, [activeJob, job?.status, loadStatus]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || activeJob || workflowStatus !== "active") return;

    if (!serviceSlug || city.trim().length < 2) {
      setError(copy.required);
      return;
    }

    setBusy(true);
    setError("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        setError(copy.genericError);
        return;
      }

      const requestId = crypto.randomUUID();
      const response = await fetch("/api/personal-missions/provider-search", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          workflowId,
          requestId,
          criteria: {
            serviceSlug,
            city: city.trim(),
            countryCode: "BE",
            date: date || null,
            startTime: startTime || null,
            endTime: endTime || null,
            budgetMax: budget ? Number(budget) : null,
            pricingType: "all",
            sort: "recommended",
          },
        }),
      });

      const body = (await response.json().catch(() => ({}))) as SearchStatus;
      if (!response.ok) {
        setError(errorMessage(response.status, copy));
        return;
      }

      setJob(body.job ?? null);
      setArtifact(body.artifact ?? null);
      setWorkflowStep(body.workflow?.currentStep ?? "execution");
      setWorkflowStatus(body.workflow?.status ?? "active");
    } catch {
      setError(copy.genericError);
    } finally {
      setBusy(false);
    }
  }

  if (!initialized) {
    return (
      <section
        aria-label={copy.title}
        className="rounded-2xl border border-border/70 bg-background p-4 sm:p-5"
        data-testid="personal-provider-search"
      >
        <p className="text-sm text-muted-foreground">{copy.queued}</p>
      </section>
    );
  }

  const providers = artifact?.results.providers ?? [];
  const completed = workflowStatus === "completed" || workflowStep === "closure";
  const failed = job?.status === "dead_lettered";
  const canSearch =
    workflowStatus === "active" &&
    !activeJob &&
    !completed &&
    (!job || failed || job.status === "succeeded");

  return (
    <section
      aria-label={copy.title}
      className="rounded-2xl border border-border/70 bg-background p-4 sm:p-5"
      data-testid="personal-provider-search"
      data-workflow-step={workflowStep}
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-sm font-semibold text-foreground">{copy.title}</h2>
        <p className="text-xs leading-5 text-muted-foreground">{copy.intro}</p>
      </div>

      <form onSubmit={submit} className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
          {copy.service}
          <select
            value={serviceSlug}
            onChange={(event) => setServiceSlug(event.target.value)}
            required
            disabled={!canSearch || busy}
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-normal"
          >
            <option value="">—</option>
            {SERVICES.map((service) => (
              <option key={service.value} value={service.value}>
                {service[lang]}
              </option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
          {copy.city}
          <input
            value={city}
            onChange={(event) => setCity(event.target.value)}
            required
            minLength={2}
            maxLength={80}
            autoComplete="address-level2"
            disabled={!canSearch || busy}
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-normal"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
          {copy.date}
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            disabled={!canSearch || busy}
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-normal"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
          {copy.budget}
          <input
            type="number"
            min="0"
            max="100000"
            step="0.01"
            value={budget}
            onChange={(event) => setBudget(event.target.value)}
            disabled={!canSearch || busy}
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-normal"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
          {copy.start}
          <input
            type="time"
            value={startTime}
            onChange={(event) => setStartTime(event.target.value)}
            disabled={!canSearch || busy}
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-normal"
          />
        </label>

        <label className="flex flex-col gap-1.5 text-xs font-medium text-foreground">
          {copy.end}
          <input
            type="time"
            value={endTime}
            onChange={(event) => setEndTime(event.target.value)}
            disabled={!canSearch || busy}
            className="h-10 rounded-xl border border-border bg-background px-3 text-sm font-normal"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 sm:col-span-2">
          <span className="text-[11px] text-muted-foreground">{copy.country}</span>
          <button
            type="submit"
            disabled={!canSearch || busy}
            className="inline-flex min-h-10 items-center justify-center rounded-full bg-[#2563EB] px-5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy
              ? copy.queued
              : failed || (job?.status === "succeeded" && providers.length === 0)
                ? copy.retry
                : copy.launch}
          </button>
        </div>
      </form>

      {activeJob && (
        <p className="mt-3 text-xs text-muted-foreground" role="status" aria-live="polite">
          {job?.status === "queued"
            ? copy.queued
            : job?.status === "retry_wait"
              ? copy.retrying
              : copy.searching}
        </p>
      )}

      {failed && (
        <p className="mt-3 text-xs text-rose-600" role="alert">
          {copy.failed}
        </p>
      )}

      {error && (
        <p className="mt-3 text-xs text-rose-600" role="alert">
          {error}
        </p>
      )}

      {artifact && (
        <div className="mt-4 border-t border-border/70 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">
              {completed ? copy.completed : copy.finished}
            </p>
            <p className="text-xs tabular-nums text-muted-foreground">
              {artifact.results.exactCount} {copy.found}
            </p>
          </div>

          {artifact.results.showingAlternatives && (
            <p className="mt-1 text-xs text-muted-foreground">{copy.alternatives}</p>
          )}

          {providers.length === 0 ? (
            <p className="mt-3 text-sm text-muted-foreground">{copy.empty}</p>
          ) : (
            <div className="mt-3 divide-y divide-border/70">
              {providers.map((provider) => {
                const name =
                  provider.businessName ||
                  [provider.firstName, provider.lastName].filter(Boolean).join(" ") ||
                  provider.title;
                return (
                  <article
                    key={provider.userServiceId}
                    className="flex flex-col gap-2 py-3 first:pt-0 sm:flex-row sm:items-start sm:justify-between"
                    data-testid="personal-provider-result"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground">{name}</h3>
                        {provider.isExactMatch && (
                          <span className="rounded-full bg-[#2563EB]/10 px-2 py-0.5 text-[10px] font-medium text-[#2563EB]">
                            {copy.exact}
                          </span>
                        )}
                      </div>
                      {provider.headline && (
                        <p className="mt-0.5 text-xs text-muted-foreground">{provider.headline}</p>
                      )}
                      <p className="mt-1 text-xs text-muted-foreground">
                        {provider.city}
                        {provider.yearsExperience > 0
                          ? ` · ${provider.yearsExperience} ${copy.experience}`
                          : ""}
                      </p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {provider.rating > 0
                          ? `★ ${provider.rating.toFixed(1)} · ${provider.reviewCount} ${copy.reviews}`
                          : copy.noRating}
                        {provider.isVerified ? ` · ${copy.verified}` : ""}
                      </p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                      {formatProviderPrice(provider.price, provider.pricingType)}
                    </p>
                  </article>
                );
              })}
            </div>
          )}

          <p className="mt-3 text-[11px] leading-5 text-muted-foreground">
            {copy.noBooking}
          </p>
        </div>
      )}
    </section>
  );
}
