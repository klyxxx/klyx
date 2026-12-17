"use client";

import Link from "next/link";
import { LoaderCircle } from "lucide-react";

export type AssistantAction = {
  href: string;
  label: string;
};

export type UserTurnModel = {
  id: string;
  role: "user";
  content: string;
};

export type KlyxTurnModel = {
  id: string;
  role: "assistant";
  content: string;
  variant?: "text" | "thinking" | "error" | "groundedAction";
  action?: AssistantAction;
  mission?: {
    label: string;
    status: string;
  };
  missionPlan?: {
    objective: string;
    constraints: string[];
    steps: Array<{
      id: string;
      capabilityId: string;
      expectedOutcome: string;
      capabilityStatus: "integrated" | "planned";
      requiresConfirmation: boolean;
    }>;
  };
  memoryMessage?: string;
};

export type ReadyTurnModel = {
  id: string;
  role: "ready";
  summary: {
    service: string;
    city: string;
    date: string;
    time: string;
  };
  budget: number | null;
};

export type AssistantTurnModel = UserTurnModel | KlyxTurnModel | ReadyTurnModel;

export function UserTurn({ content }: { content: string }) {
  return (
    <div className="flex justify-end">
      <div className="max-w-[88%] rounded-2xl rounded-br-md bg-[#2563EB] px-4 py-3 text-sm leading-6 text-white sm:max-w-[72%]">
        <p className="whitespace-pre-wrap">{content}</p>
      </div>
    </div>
  );
}

export function KlyxTurn({
  content,
  variant = "text",
  action,
  mission,
  missionPlan,
  memoryMessage,
  onStartResearch,
  researchBusyStepId,
  researchFeedback,
  researchResult,
}: {
  content: string;
  variant?: KlyxTurnModel["variant"];
  action?: AssistantAction;
  mission?: KlyxTurnModel["mission"];
  missionPlan?: KlyxTurnModel["missionPlan"];
  memoryMessage?: string;
  onStartResearch?: (stepId: string) => void;
  researchBusyStepId?: string | null;
  researchFeedback?: string;
  researchResult?: {
    summary: string;
    sources: Array<{ title: string; url: string; domain: string }>;
    artifact?: { id: string; sha256: string; expiresAt: string };
    verification?: {
      verdict: "passed";
      factualAccuracy: "not_assessed";
    };
  } | null;
}) {
  if (variant === "thinking") {
    return (
      <div className="flex items-center gap-2 py-1 text-sm text-muted-foreground">
        <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />
        <span>{content}</span>
      </div>
    );
  }

  return (
    <div className="max-w-[92%] text-sm leading-7 text-foreground sm:max-w-[82%]">
      <p className="whitespace-pre-wrap">{content}</p>
      {mission && (
        <p className="mt-3 inline-flex items-center gap-2 rounded-full border border-border/70 px-3 py-1 text-xs text-muted-foreground">
          <span className="size-1.5 rounded-full bg-[#2563EB]" aria-hidden="true" />
          <span>{mission.label} · {mission.status}</span>
        </p>
      )}
      {memoryMessage && (
        <p className="mt-2 text-xs leading-5 text-muted-foreground">
          {memoryMessage}
        </p>
      )}
      {missionPlan && (
        <section
          className="mt-3 border-l-2 border-[#2563EB]/60 pl-3"
          aria-label="Plan de mission proposé"
        >
          <p className="text-xs font-semibold text-foreground">Plan proposé</p>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {missionPlan.objective}
          </p>
          {missionPlan.constraints.length > 0 && (
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              Contraintes : {missionPlan.constraints.join(" · ")}
            </p>
          )}
          <ol className="mt-2 space-y-2">
            {missionPlan.steps.map((step, index) => (
              <li key={step.id} className="flex gap-2 text-xs leading-5">
                <span className="shrink-0 text-muted-foreground">{index + 1}.</span>
                <span>
                  <span className="text-foreground">{step.expectedOutcome}</span>
                  <span className="ml-2 text-muted-foreground">
                    {step.capabilityStatus === "integrated"
                      ? "Capacité intégrée"
                      : "À intégrer"}
                  </span>
                  {step.capabilityId === "research.web.search" &&
                    step.capabilityStatus === "integrated" && (
                      <span className="mt-2 block">
                        <button
                          type="button"
                          disabled={!onStartResearch || researchBusyStepId !== null}
                          onClick={() => onStartResearch?.(step.id)}
                          className="inline-flex min-h-9 items-center rounded-lg border border-[#2563EB]/40 px-3 text-xs font-semibold text-[#2563EB] transition hover:bg-[#2563EB]/5 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                          {researchBusyStepId === step.id
                            ? "Recherche en cours…"
                            : "Lancer la recherche web"}
                        </button>
                      </span>
                    )}
                </span>
              </li>
            ))}
          </ol>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            Les étapes « À intégrer » ne sont pas exécutables actuellement. Les recherches web nécessitent une confirmation explicite et un budget API autorisé.
          </p>
          {researchFeedback && (
            <p className="mt-2 text-xs leading-5 text-muted-foreground" role="status">
              {researchFeedback}
            </p>
          )}
          {researchResult && (
            <div className="mt-3 space-y-2 rounded-xl border border-border/70 p-3">
              <p className="text-xs font-semibold text-foreground">Résultat de recherche avec sources</p>
              {researchResult.verification?.verdict === "passed" && (
                <p className="text-xs leading-5 text-muted-foreground">
                  Provenance des liens et empreinte vérifiées. Exactitude factuelle non vérifiée indépendamment.
                </p>
              )}
              <p className="whitespace-pre-wrap text-xs leading-5 text-muted-foreground">{researchResult.summary}</p>
              <ul className="space-y-1">
                {researchResult.sources.map((source) => (
                  <li key={source.url}>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs font-medium text-[#2563EB] underline underline-offset-2"
                    >
                      {source.title} · {source.domain}
                    </a>
                  </li>
                ))}
              </ul>
              {researchResult.artifact && (
                <p className="text-[11px] leading-5 text-muted-foreground">
                  Artefact conservé jusqu’au {new Date(researchResult.artifact.expiresAt).toLocaleDateString("fr-FR")}.
                </p>
              )}
            </div>
          )}
        </section>
      )}
      {action && (
        <Link
          href={action.href}
          className="mt-3 inline-flex min-h-10 items-center rounded-xl bg-[#2563EB] px-4 text-sm font-semibold text-white transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] focus-visible:ring-offset-2"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function ClarificationTurn({ content }: { content: string }) {
  return <KlyxTurn content={content} variant="text" />;
}
