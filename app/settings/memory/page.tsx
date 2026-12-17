"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  LoaderCircle,
  Save,
  ShieldCheck,
} from "lucide-react";

import { createClient } from "@/lib/supabase/client";

type UniversalMemoryValues = {
  preferred_language: string;
  response_style: string;
  home_city: string;
  preferred_currency: string;
  preferred_units: string;
};

type UniversalMemoryResponse = {
  enabled?: boolean;
  memory?: Partial<UniversalMemoryValues>;
  consentedAt?: string | null;
  revokedAt?: string | null;
  updatedAt?: string | null;
  usagePolicy?: string;
  message?: string;
  error?: string;
};

const EMPTY_MEMORY: UniversalMemoryValues = {
  preferred_language: "",
  response_style: "",
  home_city: "",
  preferred_currency: "",
  preferred_units: "",
};

export default function UniversalMemorySettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [loadedEnabled, setLoadedEnabled] = useState(false);
  const [memory, setMemory] =
    useState<UniversalMemoryValues>(EMPTY_MEMORY);
  const [consentedAt, setConsentedAt] = useState<string | null>(null);
  const [usagePolicy, setUsagePolicy] = useState("");
  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  async function accessToken(): Promise<string> {
    const supabase = createClient();
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      throw new Error("Session manquante. Reconnecte-toi à KLYX.");
    }

    return session.access_token;
  }

  useEffect(() => {
    let active = true;

    async function load() {
      setLoading(true);
      setErrorMessage("");

      try {
        const token = await accessToken();
        const response = await fetch("/api/memory/universal", {
          cache: "no-store",
          headers: {
            Authorization: "Bearer " + token,
          },
        });
        const result = (await response.json()) as UniversalMemoryResponse;

        if (!response.ok) {
          throw new Error(result.error || "Chargement impossible.");
        }

        if (!active) return;

        const isEnabled = result.enabled === true;
        setEnabled(isEnabled);
        setLoadedEnabled(isEnabled);
        setMemory({
          preferred_language: result.memory?.preferred_language ?? "",
          response_style: result.memory?.response_style ?? "",
          home_city: result.memory?.home_city ?? "",
          preferred_currency: result.memory?.preferred_currency ?? "",
          preferred_units: result.memory?.preferred_units ?? "",
        });
        setConsentedAt(result.consentedAt ?? null);
        setUsagePolicy(result.usagePolicy ?? "");
      } catch (error) {
        if (active) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Impossible de charger la mémoire."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();

    return () => {
      active = false;
    };
  }, []);

  function updateField(
    field: keyof UniversalMemoryValues,
    value: string
  ) {
    setMemory((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function save() {
    setSaving(true);
    setErrorMessage("");
    setStatusMessage("");

    try {
      const token = await accessToken();

      if (!enabled) {
        if (loadedEnabled) {
          const confirmed = window.confirm(
            "Désactiver la mémoire universelle et effacer ses cinq préférences pour ce profil ?"
          );

          if (!confirmed) {
            setEnabled(true);
            return;
          }

          const response = await fetch("/api/memory/universal", {
            method: "DELETE",
            headers: {
              Authorization: "Bearer " + token,
            },
          });
          const result = (await response.json()) as UniversalMemoryResponse;

          if (!response.ok) {
            throw new Error(result.error || "Suppression impossible.");
          }

          setMemory(EMPTY_MEMORY);
          setLoadedEnabled(false);
          setConsentedAt(null);
          setStatusMessage(
            result.message || "Mémoire universelle effacée."
          );
          return;
        }

        setStatusMessage(
          "La mémoire reste désactivée. Aucune préférence n’est conservée."
        );
        return;
      }

      const response = await fetch("/api/memory/universal", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: JSON.stringify({
          enabled: true,
          consentAccepted: true,
          memory: {
            preferred_language: memory.preferred_language || null,
            response_style: memory.response_style || null,
            home_city: memory.home_city || null,
            preferred_currency:
              memory.preferred_currency.trim().toUpperCase() || null,
            preferred_units: memory.preferred_units || null,
          },
        }),
      });

      const result = (await response.json()) as UniversalMemoryResponse;

      if (!response.ok) {
        throw new Error(result.error || "Enregistrement impossible.");
      }

      setLoadedEnabled(true);
      setConsentedAt(result.consentedAt ?? consentedAt);
      setMemory({
        preferred_language: result.memory?.preferred_language ?? "",
        response_style: result.memory?.response_style ?? "",
        home_city: result.memory?.home_city ?? "",
        preferred_currency: result.memory?.preferred_currency ?? "",
        preferred_units: result.memory?.preferred_units ?? "",
      });
      setStatusMessage(
        result.message || "Mémoire universelle enregistrée."
      );
    } catch (error) {
      if (loadedEnabled) {
        setEnabled(true);
      }
      setErrorMessage(
        error instanceof Error
          ? error.message
          : "Enregistrement impossible."
      );
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="grid min-h-screen place-items-center bg-background">
        <LoaderCircle
          className="animate-spin text-[#2563EB]"
          size={32}
          aria-label="Chargement"
        />
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-background px-4 pb-24 pt-7 text-foreground sm:px-6 sm:pt-10">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/settings"
          className="inline-flex min-h-10 items-center gap-2 text-sm text-muted-foreground transition hover:text-foreground"
        >
          <ArrowLeft size={17} />
          Paramètres
        </Link>

        <header className="mt-7">
          <div className="flex items-center gap-3 text-[#2563EB]">
            <Brain size={22} />
            <span className="text-sm font-semibold">KLYX</span>
          </div>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight">
            Mémoire universelle
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-muted-foreground">
            Des préférences simples, propres à ce profil, réutilisables dans
            tes missions sans recopier toute ton histoire.
          </p>
        </header>

        <section className="mt-7 border-y border-border py-5">
          <label className="flex cursor-pointer items-start gap-4">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(event) => setEnabled(event.target.checked)}
              className="mt-1 h-5 w-5 accent-[#2563EB]"
            />
            <span>
              <span className="block font-semibold">
                J’autorise KLYX à conserver mes préférences
              </span>
              <span className="mt-1 block text-sm leading-6 text-muted-foreground">
                Cette case constitue ton consentement explicite. La mémoire
                est désactivée par défaut et reste séparée des autres profils.
              </span>
            </span>
          </label>
          {consentedAt && loadedEnabled && (
            <p className="mt-3 pl-9 text-xs text-muted-foreground">
              Consentement enregistré le{" "}
              {new Date(consentedAt).toLocaleString("fr-BE")}.
            </p>
          )}
        </section>

        <section className="mt-7">
          <h2 className="text-lg font-semibold">Préférences autorisées</h2>
          <p className="mt-1 text-sm leading-6 text-muted-foreground">
            Seuls ces champs courts sont conservés. Les notes libres, données
            de santé, mots de passe et adresses exactes ne sont pas acceptés.
          </p>

          <div className="mt-5 grid gap-5">
            <Field label="Langue habituelle pour les contenus">
              <select
                value={memory.preferred_language}
                onChange={(event) =>
                  updateField("preferred_language", event.target.value)
                }
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              >
                <option value="">Non renseignée</option>
                <option value="fr">Français</option>
                <option value="en">Anglais</option>
                <option value="nl">Néerlandais</option>
                <option value="de">Allemand</option>
              </select>
            </Field>

            <Field label="Style de réponse">
              <select
                value={memory.response_style}
                onChange={(event) =>
                  updateField("response_style", event.target.value)
                }
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              >
                <option value="">Non renseigné</option>
                <option value="concise">Concis</option>
                <option value="balanced">Équilibré</option>
                <option value="detailed">Détaillé</option>
              </select>
            </Field>

            <Field label="Ville habituelle">
              <input
                value={memory.home_city}
                onChange={(event) =>
                  updateField("home_city", event.target.value)
                }
                maxLength={100}
                placeholder="Ex. Bruxelles"
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              />
            </Field>

            <Field label="Devise préférée (code à trois lettres)">
              <input
                value={memory.preferred_currency}
                onChange={(event) =>
                  updateField(
                    "preferred_currency",
                    event.target.value.toUpperCase()
                  )
                }
                maxLength={3}
                placeholder="EUR"
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm uppercase"
              />
            </Field>

            <Field label="Système d’unités">
              <select
                value={memory.preferred_units}
                onChange={(event) =>
                  updateField("preferred_units", event.target.value)
                }
                className="min-h-11 w-full rounded-xl border border-border bg-background px-3 text-sm"
              >
                <option value="">Non renseigné</option>
                <option value="metric">Métrique</option>
                <option value="imperial">Impérial</option>
              </select>
            </Field>
          </div>
        </section>

        <section className="mt-7 border-t border-border pt-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 shrink-0 text-[#2563EB]" size={20} />
            <div className="text-sm leading-6 text-muted-foreground">
              <p>{usagePolicy || "KLYX n’utilise ces préférences que lorsque tu demandes explicitement de les reprendre, par exemple « utilise mes préférences »."}</p>
              <p className="mt-2">
                Chaque accès transmis à l’assistant est journalisé par nom de
                champ, jamais avec la valeur du champ dans le journal.
              </p>
              <p className="mt-2">
                Désactiver la mémoire efface immédiatement ses préférences
                enregistrées pour ce profil.
              </p>
            </div>
          </div>
        </section>

        {errorMessage && (
          <p role="alert" className="mt-6 text-sm text-red-600">
            {errorMessage}
          </p>
        )}

        {statusMessage && (
          <p role="status" className="mt-6 flex items-center gap-2 text-sm text-[#2563EB]">
            <CheckCircle2 size={17} />
            {statusMessage}
          </p>
        )}

        <button
          type="button"
          onClick={() => void save()}
          disabled={saving}
          className="mt-7 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 text-sm font-semibold text-white transition hover:bg-[#1d4ed8] disabled:opacity-50"
        >
          {saving ? (
            <LoaderCircle size={17} className="animate-spin" />
          ) : (
            <Save size={17} />
          )}
          {saving
            ? "Enregistrement…"
            : enabled
              ? "Enregistrer mes préférences"
              : loadedEnabled
                ? "Désactiver et effacer la mémoire"
                : "Conserver la mémoire désactivée"}
        </button>
      </div>
    </main>
  );
}

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block space-y-2">
      <span className="text-sm font-medium">{label}</span>
      {children}
    </label>
  );
}
