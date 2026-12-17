"use client";

import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { useKlyxLocale } from "@/app/components/KlyxLocaleProvider";
import {
  translateKlyxAssistantCommand,
  type KlyxAssistantCommandMessageKey,
} from "@/lib/klyx-assistant-command-i18n";
import { translateKlyxAssistantHome } from "@/lib/klyx-assistant-home-i18n";
import { KLYX_ASSISTANT_MESSAGE_MAX_LENGTH } from "@/lib/klyx-assistant-message-limits";
import { supabase } from "@/lib/supabase";

import AssistantComposer from "./AssistantComposer";
import ReadyForSearchSummary from "./ReadyForSearchSummary";
import SuggestionGroup, { type AssistantSuggestion } from "./SuggestionGroup";
import {
  ClarificationTurn,
  KlyxTurn,
  UserTurn,
  type AssistantAction,
  type AssistantTurnModel,
} from "./AssistantTurns";

type CommandResponse = {
  mode?: "existing_action" | "new_request" | "no_action";
  action?: {
    title?: string;
    description?: string;
    href?: string;
    label?: string;
  };
};

type BrainSummary = {
  service: string;
  city: string;
  date: string;
  time: string;
};

type BrainPayloadAction = {
  id?: string;
  kind?: string;
  href?: string;
  label?: string;
};

type BrainWorkflow = {
  id?: string;
  mode?: "request" | "earn" | "personal";
  currentStep?: string;
  status?: string;
  version?: number;
};

type BrainMissionPlan = {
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

type MissionResearchResult = {
  summary: string;
  sources: Array<{
    title: string;
    url: string;
    domain: string;
  }>;
  artifact?: {
    id: string;
    sha256: string;
    expiresAt: string;
  };
  verification?: {
    id: string;
    verifierKey: string;
    verdict: "passed";
    factualAccuracy: "not_assessed";
    checks: Record<string, unknown>;
    createdAt: string;
  };
};

type MissionResearchQueueResponse = {
  ok?: boolean;
  actionId?: string;
};

type MissionResearchStatusResponse = {
  ok?: boolean;
  status?: string;
  errorCode?: string | null;
  result?: MissionResearchResult;
  artifact?: {
    id: string;
    type: string;
    sha256: string;
    expiresAt: string;
  };
  verification?: {
    id: string;
    verifierKey: string;
    verdict: "passed";
    factualAccuracy: "not_assessed";
    checks: Record<string, unknown>;
    createdAt: string;
  };
};

type BrainPayload = {
  workflow?: BrainWorkflow | null;
  missionPlan?: BrainMissionPlan | null;
  memoryUsed?: boolean;
  memoryFields?: string[];
  memoryMessage?: string | null;
  serviceSlug?: string | null;
  city?: string | null;
  date?: string | null;
  time?: string | null;
  budget?: number | null;
  missing?: string[];
  ready?: boolean;
  assistantAction?: BrainPayloadAction | null;
  readiness?: {
    nextMissing?: string | null;
    summary?: BrainSummary | null;
  };
};

type BrainResponse = {
  conversationId?: string;
  reply?: string;
  payload?: BrainPayload;
  aiMode?: "openai" | "fallback";
};

type SubmitOptions = {
  forceFocus?: boolean;
};

type PhaseState =
  | "empty"
  | "typing"
  | "submitting"
  | "user_submitted"
  | "assistant_thinking"
  | "assistant_replied"
  | "clarification_needed"
  | "user_response"
  | "assistant_processing"
  | "ready_for_search";

const NEAR_BOTTOM_THRESHOLD_PX = 120;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LEGACY_CONFIRMATION_BOUNDARY =
  "Vérifie le résumé puis confirme avant toute publication, réservation ou paiement.";

// The command preflight is retained only as source-compatible rollback code.
// Runtime traffic must always enter /api/brain/converse so every visible turn
// belongs to the same durable account conversation history.
const LEGACY_COMMAND_PREFLIGHT_ENABLED = false;

function initialConversationFromLocation() {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search)
    .get("conversation")
    ?.trim();
  return value && UUID_PATTERN.test(value) ? value : null;
}

function presentationReply(
  rawReply: string,
  payload: BrainPayload | null,
  fallbackQuestion: string
) {
  if (payload?.ready === true) return "";

  const value = rawReply
    .trim()
    .replace(
      /^(?:Demande complète|Presque prête|Demande en cours|Je précise ton besoin)\s*(?:\(\s*\d{1,3}\s*%\s*\))?\s*(?:-\s*\d+\s+informations?\s+restantes?)?\s*/i,
      ""
    )
    .replace(/\(\s*\d{1,3}\s*%\s*\)/g, "")
    .replace(/\b\d+\s+informations?\s+restantes?\b[\s:;,.!-]*/gi, "")
    .replace(LEGACY_CONFIRMATION_BOUNDARY, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return value || fallbackQuestion;
}

function personalMissionPresentation(
  locale: string,
  workflow: BrainWorkflow | null | undefined
): { label: string; status: string } | undefined {
  if (workflow?.mode !== "personal") return undefined;

  const labels = {
    fr: { label: "Mission enregistrée", active: "En préparation", done: "Terminée" },
    en: { label: "Mission saved", active: "In preparation", done: "Completed" },
    nl: { label: "Missie opgeslagen", active: "In voorbereiding", done: "Voltooid" },
    de: { label: "Aufgabe gespeichert", active: "In Vorbereitung", done: "Abgeschlossen" },
  } as const;
  const languageCode = locale.toLowerCase().split("-")[0];
  const language = languageCode in labels ? (languageCode as keyof typeof labels) : "fr";
  const selected = labels[language];

  if (workflow.currentStep === "plan") {
    return {
      label: language === "fr" ? "Plan préparé" : selected.label,
      status: language === "fr" ? "Capacités en attente" : selected.active,
    };
  }

  return {
    label: selected.label,
    status: workflow.status === "completed" ? selected.done : selected.active,
  };
}

function payloadAssistantAction(
  payload: BrainPayload | null
): AssistantAction | undefined {
  const href = payload?.assistantAction?.href?.trim() ?? "";
  const label = payload?.assistantAction?.label?.trim() ?? "";

  if (!href || !label || !href.startsWith("/") || href.startsWith("//")) {
    return undefined;
  }

  return { href, label };
}

function fallbackQuestion(locale: string, nextMissing: string | null) {
  const fr: Record<string, string> = {
    service: "De quel service avez-vous besoin ?",
    ville: "Dans quelle ville ou commune ?",
    date: "Quel jour souhaitez-vous la prestation ?",
    heure: "À quel moment souhaitez-vous la prestation ?",
  };
  const en: Record<string, string> = {
    service: "What service do you need?",
    ville: "Which city or municipality?",
    date: "Which day do you need the service?",
    heure: "What time would you like the service?",
  };
  const nl: Record<string, string> = {
    service: "Welke dienst heb je nodig?",
    ville: "In welke stad of gemeente?",
    date: "Op welke dag wil je de dienst?",
    heure: "Op welk moment wil je de dienst?",
  };
  const de: Record<string, string> = {
    service: "Welche Dienstleistung brauchst du?",
    ville: "In welcher Stadt oder Gemeinde?",
    date: "An welchem Tag brauchst du die Dienstleistung?",
    heure: "Zu welcher Zeit möchtest du die Dienstleistung?",
  };
  const table =
    locale === "en" ? en : locale === "nl" ? nl : locale === "de" ? de : fr;

  return (
    (nextMissing && table[nextMissing]) ||
    (locale === "en"
      ? "Could you clarify your request?"
      : "Pouvez-vous préciser votre demande ?")
  );
}

function starterSuggestions(locale: string): readonly AssistantSuggestion[] {
  if (locale === "en") {
    return [
      {
        id: "tomorrow",
        label: "Find someone for tomorrow",
        value: "Find someone for tomorrow",
      },
      {
        id: "move",
        label: "Organize a move",
        value: "I need to organize a move",
      },
      {
        id: "compare",
        label: "Compare offers",
        value: "Compare the prices of the best laptops under 800 euros",
      },
    ];
  }

  if (locale === "nl") {
    return [
      {
        id: "tomorrow",
        label: "Iemand vinden voor morgen",
        value: "Ik zoek iemand voor morgen",
      },
      {
        id: "move",
        label: "Een verhuizing organiseren",
        value: "Ik wil een verhuizing organiseren",
      },
      {
        id: "compare",
        label: "Offertes vergelijken",
        value: "Vergelijk de prijzen van de beste laptops onder 800 euro",
      },
    ];
  }

  if (locale === "de") {
    return [
      {
        id: "tomorrow",
        label: "Jemanden für morgen finden",
        value: "Ich suche jemanden für morgen",
      },
      {
        id: "move",
        label: "Einen Umzug organisieren",
        value: "Ich möchte einen Umzug organisieren",
      },
      {
        id: "compare",
        label: "Angebote vergleichen",
        value: "Vergleiche die Preise der besten Laptops unter 800 Euro",
      },
    ];
  }

  return [
    {
      id: "tomorrow",
      label: "Trouver quelqu’un pour demain",
      value: "Trouver quelqu’un pour demain",
    },
    {
      id: "move",
      label: "Organiser un déménagement",
      value: "Je dois organiser un déménagement",
    },
    {
      id: "compare",
      label: "Comparer des offres",
      value: "Compare les prix des meilleurs ordinateurs portables à moins de 800 €",
    },
  ];
}

function clarificationSuggestions(
  locale: string,
  nextMissing: string | null
): readonly AssistantSuggestion[] {
  // The current deterministic Brain parser understands these French date/time
  // answers. Other locales stay text-first rather than offering unreliable chips.
  if (locale !== "fr") return [];

  if (nextMissing === "heure") {
    return [
      { id: "morning", label: "Le matin", value: "Le matin" },
      { id: "afternoon", label: "L’après-midi", value: "L’après-midi" },
      { id: "evening", label: "Le soir", value: "Le soir" },
    ];
  }

  if (nextMissing === "date") {
    return [
      { id: "tomorrow", label: "Demain", value: "Demain" },
      { id: "saturday", label: "Samedi", value: "Samedi" },
      { id: "monday", label: "Lundi prochain", value: "Lundi prochain" },
    ];
  }

  return [];
}

async function responseBody<T>(response: Response): Promise<T> {
  try {
    return (await response.json()) as T;
  } catch {
    return {} as T;
  }
}

export default function AssistantThread() {
  const router = useRouter();
  const { locale } = useKlyxLocale();
  const t = useCallback(
    (key: KlyxAssistantCommandMessageKey) =>
      translateKlyxAssistantCommand(locale, key),
    [locale]
  );

  const [value, setValue] = useState("");
  const [turns, setTurns] = useState<AssistantTurnModel[]>([]);
  const [payload, setPayload] = useState<BrainPayload | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [phaseState, setPhaseState] = useState<PhaseState>("empty");
  const [researchBusyStepId, setResearchBusyStepId] = useState<string | null>(null);
  const [researchFeedback, setResearchFeedback] = useState("");
  const [researchResult, setResearchResult] = useState<MissionResearchResult | null>(null);

  const conversationIdRef = useRef<string | null>(null);
  const requestGenerationRef = useRef(0);
  const requestControllerRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const turnSequenceRef = useRef(0);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const nearBottomRef = useRef(true);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const composerFormRef = useRef<HTMLFormElement | null>(null);
  const busyRef = useRef(false);
  const focusMovedDuringRequestRef = useRef(false);
  const shouldRestoreFocusRef = useRef(false);

  const nextMissing =
    payload?.readiness?.nextMissing ?? payload?.missing?.[0] ?? null;
  const ready = payload?.ready === true;
  const empty = turns.length === 0 && !busy;

  const starters = useMemo(() => starterSuggestions(locale), [locale]);
  const quickReplies = useMemo(
    () => clarificationSuggestions(locale, nextMissing),
    [locale, nextMissing]
  );

  const nextTurnId = useCallback((prefix: string) => {
    turnSequenceRef.current += 1;
    return `${prefix}-${turnSequenceRef.current}`;
  }, []);

  const invalidatePending = useCallback(() => {
    requestGenerationRef.current += 1;
    requestControllerRef.current?.abort();
    requestControllerRef.current = null;
  }, []);

  const isNearBottom = useCallback(() => {
    const node = scrollRef.current;
    if (!node) return true;
    return (
      node.scrollHeight - node.scrollTop - node.clientHeight <=
      NEAR_BOTTOM_THRESHOLD_PX
    );
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const anchoredConversation = initialConversationFromLocation();
    conversationIdRef.current = anchoredConversation;
    setConversationId(anchoredConversation);

    function resetVisibleThread(nextConversation: string | null) {
      conversationIdRef.current = nextConversation;
      setConversationId(nextConversation);
      setTurns([]);
      setPayload(null);
      setValue("");
      setBusy(false);
      busyRef.current = false;
      setErrorMessage("");
      setLiveAnnouncement("");
      setPhaseState("empty");
      setResearchBusyStepId(null);
      setResearchFeedback("");
      setResearchResult(null);
    }

    function onHistoryNavigation() {
      const nextConversation = initialConversationFromLocation();
      if (nextConversation === conversationIdRef.current) return;

      invalidatePending();
      resetVisibleThread(nextConversation);
    }

    window.addEventListener("popstate", onHistoryNavigation);

    return () => {
      mountedRef.current = false;
      invalidatePending();
      window.removeEventListener("popstate", onHistoryNavigation);
    };
  }, [invalidatePending]);

  useEffect(() => {
    busyRef.current = busy;
  }, [busy]);

  useEffect(() => {
    function onFocusIn(event: FocusEvent) {
      if (!busyRef.current) return;
      const form = composerFormRef.current;
      const target = event.target;

      if (form && target instanceof Node && !form.contains(target)) {
        focusMovedDuringRequestRef.current = true;
      }
    }

    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);

  useEffect(() => {
    if (!nearBottomRef.current) return;
    bottomRef.current?.scrollIntoView({
      behavior: busy ? "auto" : "smooth",
      block: "end",
    });
  }, [busy, turns.length]);

  const apiErrorMessage = useCallback(
    (status: number) => {
      if (status === 429) return t("rateLimitedError");
      if (status === 413) return t("payloadTooLargeError");
      if (status === 400) return t("invalidMessageError");
      return t("genericError");
    },
    [t]
  );

  const finishFocus = useCallback(() => {
    if (
      shouldRestoreFocusRef.current &&
      !focusMovedDuringRequestRef.current
    ) {
      requestAnimationFrame(() => textareaRef.current?.focus());
    }

    shouldRestoreFocusRef.current = false;
    focusMovedDuringRequestRef.current = false;
  }, []);

  const applyConversationAnchor = useCallback(
    (nextConversationId: string) => {
      conversationIdRef.current = nextConversationId;
      setConversationId(nextConversationId);

      if (typeof window === "undefined") return;
      const url = new URL(window.location.href);
      url.searchParams.set("conversation", nextConversationId);
      router.replace(`${url.pathname}?${url.searchParams.toString()}`, {
        scroll: false,
      });
    },
    [router]
  );

  const submitMessage = useCallback(
    async (rawMessage: string, options: SubmitOptions = {}) => {
      const message = rawMessage.trim();
      if (!message || busyRef.current) return;

      if (message.length > KLYX_ASSISTANT_MESSAGE_MAX_LENGTH) {
        setErrorMessage(t("invalidMessageError"));
        return;
      }

      const expectedConversationId = conversationIdRef.current;
      let requestConversationId = expectedConversationId;
      const generation = requestGenerationRef.current + 1;
      requestGenerationRef.current = generation;

      requestControllerRef.current?.abort();
      const controller = new AbortController();
      requestControllerRef.current = controller;

      const activeElement =
        typeof document === "undefined" ? null : document.activeElement;
      shouldRestoreFocusRef.current =
        options.forceFocus === true ||
        Boolean(
          activeElement && composerFormRef.current?.contains(activeElement)
        );
      focusMovedDuringRequestRef.current = false;
      nearBottomRef.current = isNearBottom();

      setErrorMessage("");
      setLiveAnnouncement(t("thinking"));
      setTurns((current) => [
        ...current,
        { id: nextTurnId("user"), role: "user", content: message },
      ]);
      setValue("");
      setBusy(true);
      busyRef.current = true;
      setPhaseState(
        expectedConversationId
          ? nextMissing
            ? "user_response"
            : "user_submitted"
          : "submitting"
      );

      const isCurrentRequest = () => {
        if (
          !mountedRef.current ||
          requestGenerationRef.current !== generation ||
          controller.signal.aborted
        ) {
          return false;
        }

        return conversationIdRef.current === requestConversationId;
      };

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!isCurrentRequest()) return;
        if (!session?.access_token) {
          router.push("/login");
          return;
        }

        if (!expectedConversationId && LEGACY_COMMAND_PREFLIGHT_ENABLED) {
          const commandResponse = await fetch("/api/brain/command", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({ message }),
            signal: controller.signal,
          });
          const command = await responseBody<CommandResponse>(commandResponse);

          if (!isCurrentRequest()) return;
          if (!commandResponse.ok) {
            throw Object.assign(new Error("command_failed"), {
              status: commandResponse.status,
            });
          }

          if (command.mode === "existing_action") {
            const title = command.action?.title?.trim();
            const description = command.action?.description?.trim();
            if (!title || !description) {
              throw new Error("grounded_action_unavailable");
            }

            const action: AssistantAction | undefined =
              command.action?.href && command.action?.label
                ? {
                    href: command.action.href,
                    label: command.action.label,
                  }
                : undefined;
            const content = `${title}. ${description}`;

            setTurns((current) => [
              ...current,
              {
                id: nextTurnId("assistant"),
                role: "assistant",
                content,
                variant: "groundedAction",
                action,
              },
            ]);
            setLiveAnnouncement(content);
            setPhaseState("assistant_replied");
            return;
          }

          if (command.mode === "no_action") {
            const content = t("noPendingAction");
            setTurns((current) => [
              ...current,
              {
                id: nextTurnId("assistant"),
                role: "assistant",
                content,
              },
            ]);
            setLiveAnnouncement(content);
            setPhaseState("assistant_replied");
            return;
          }

          if (command.mode !== "new_request") {
            throw new Error("unsupported_command_mode");
          }

          setPhaseState("user_submitted");
        }

        setPhaseState(
          expectedConversationId
            ? "assistant_processing"
            : "assistant_thinking"
        );

        // #656 accepts an omitted conversationId for a new conversation and a
        // valid UUID for a continuation. Never serialize `conversationId: null`.
        const brainRequest = requestConversationId
          ? { conversationId: requestConversationId, message }
          : { message };

        const brainResponse = await fetch("/api/brain/converse", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify(brainRequest),
          signal: controller.signal,
        });
        const brain = await responseBody<BrainResponse>(brainResponse);

        if (!isCurrentRequest()) return;
        if (!brainResponse.ok) {
          throw Object.assign(new Error("brain_failed"), {
            status: brainResponse.status,
          });
        }
        if (typeof brain.reply !== "string" || !brain.reply.trim()) {
          throw new Error("assistant_unavailable");
        }

        const nextPayload = brain.payload ?? null;
        const returnedConversationId = brain.conversationId?.trim();

        if (
          returnedConversationId &&
          UUID_PATTERN.test(returnedConversationId)
        ) {
          requestConversationId = returnedConversationId;
          applyConversationAnchor(returnedConversationId);
        } else if (!requestConversationId) {
          throw new Error("conversation_unavailable");
        }

        setPayload(nextPayload);

        const missingField =
          nextPayload?.readiness?.nextMissing ??
          nextPayload?.missing?.[0] ??
          null;
        const visibleReply = presentationReply(
          brain.reply,
          nextPayload,
          fallbackQuestion(locale, missingField)
        );
        const additions: AssistantTurnModel[] = [];

        if (visibleReply) {
          const action = payloadAssistantAction(nextPayload);
          const mission = personalMissionPresentation(
            locale,
            nextPayload?.workflow
          );
          additions.push({
            id: nextTurnId("assistant"),
            role: "assistant",
            content: visibleReply,
            variant: action ? "groundedAction" : "text",
            action,
            mission,
            missionPlan: nextPayload?.missionPlan ?? undefined,
            memoryMessage:
              nextPayload?.memoryUsed === true
                ? nextPayload.memoryMessage ?? undefined
                : undefined,
          });
        }

        const summary = nextPayload?.readiness?.summary;
        if (nextPayload?.ready === true && summary) {
          additions.push({
            id: nextTurnId("ready"),
            role: "ready",
            summary,
            budget:
              typeof nextPayload.budget === "number"
                ? nextPayload.budget
                : null,
          });
        }

        if (additions.length > 0) {
          setTurns((current) => [...current, ...additions]);
        }

        if (nextPayload?.ready === true && summary) {
          setPhaseState("ready_for_search");
          setLiveAnnouncement(t("readyAnnouncement"));
        } else if (missingField) {
          setPhaseState("clarification_needed");
          setLiveAnnouncement(
            visibleReply || fallbackQuestion(locale, missingField)
          );
        } else {
          setPhaseState("assistant_replied");
          setLiveAnnouncement(visibleReply);
        }
      } catch (error) {
        if (controller.signal.aborted || !isCurrentRequest()) return;

        const status =
          typeof error === "object" &&
          error !== null &&
          "status" in error &&
          typeof (error as { status?: unknown }).status === "number"
            ? (error as { status: number }).status
            : 0;
        const message = apiErrorMessage(status);

        setErrorMessage(message);
        setLiveAnnouncement("");
        setPhaseState(
          expectedConversationId
            ? nextMissing
              ? "clarification_needed"
              : "assistant_replied"
            : "assistant_replied"
        );
      } finally {
        if (isCurrentRequest()) {
          setBusy(false);
          busyRef.current = false;
          requestControllerRef.current = null;
          finishFocus();
        }
      }
    },
    [
      apiErrorMessage,
      applyConversationAnchor,
      finishFocus,
      isNearBottom,
      locale,
      nextMissing,
      nextTurnId,
      router,
      t,
    ]
  );

  const startMissionResearch = useCallback(
    async (stepId: string) => {
      const requestedConversationId = conversationId;
      if (!requestedConversationId) {
        setResearchFeedback("Cette conversation ne possède pas encore d’identifiant de mission.");
        return;
      }

      const confirmed = window.confirm(
        "Lancer une recherche web via OpenAI ? Le tarif public du tool web_search est de 0,01 $ par appel, auquel s’ajoutent les tokens du modèle (GPT-6.3 Astra : 8 $ / million en entrée et 40 $ / million en sortie). Une réponse réseau perdue peut rester facturée et ne sera pas relancée automatiquement. KLYX bloque la recherche si le plafond fournisseur n’est pas autorisé. Confirmer ?"
      );
      if (!confirmed) return;

      setResearchBusyStepId(stepId);
      setResearchFeedback("Vérification des autorisations et mise en file de la recherche…");
      setResearchResult(null);

      const stillOnConversation = () =>
        conversationIdRef.current === requestedConversationId;

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session?.access_token) {
          router.push("/login");
          return;
        }

        const response = await fetch("/api/brain/mission-research", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            conversationId: requestedConversationId,
            stepId,
            confirmation: true,
          }),
        });
        const queued = await responseBody<MissionResearchQueueResponse & { code?: string }>(response);
        if (!response.ok || !queued.actionId) {
          const code = typeof queued.code === "string" ? queued.code : "RESEARCH_REQUEST_FAILED";
          throw new Error(code);
        }

        if (stillOnConversation()) {
          setResearchFeedback("Recherche autorisée et mise en file. KLYX attend le reçu vérifié.");
        }

        for (let attempt = 0; attempt < 12; attempt += 1) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 2_000));
          if (!stillOnConversation()) return;

          const statusResponse = await fetch(
            `/api/brain/mission-research?conversationId=${encodeURIComponent(requestedConversationId)}&actionId=${encodeURIComponent(queued.actionId)}`,
            {
              method: "GET",
              headers: { Authorization: `Bearer ${session.access_token}` },
              cache: "no-store",
            }
          );
          const status = await responseBody<MissionResearchStatusResponse>(statusResponse);
          if (!statusResponse.ok || status.ok !== true) {
            throw new Error("RESEARCH_STATUS_UNAVAILABLE");
          }

          if (
            status.status === "executed" &&
            status.result &&
            status.artifact &&
            status.verification?.verdict === "passed"
          ) {
            setResearchResult({
              ...status.result,
              artifact: {
                id: status.artifact.id,
                sha256: status.artifact.sha256,
                expiresAt: status.artifact.expiresAt,
              },
              verification: status.verification,
            });
            setResearchFeedback(
              "Recherche terminée. L’empreinte du résultat et la provenance des liens ont été contrôlées. L’exactitude factuelle n’a pas été vérifiée indépendamment."
            );
            return;
          }

          if (status.status === "blocked" || status.status === "dead_lettered") {
            setResearchFeedback("La recherche a été bloquée. Aucun résultat n’est considéré comme vérifié.");
            return;
          }
        }

        if (stillOnConversation()) {
          setResearchFeedback("La recherche est toujours en file. Aucun résultat n’est présenté comme terminé tant que le worker n’a pas produit son reçu.");
        }
      } catch (error) {
        if (!stillOnConversation()) return;
        const code = error instanceof Error ? error.message : "RESEARCH_REQUEST_FAILED";
        const message =
          code.includes("WEB_SEARCH_DISABLED") || code.includes("COST_BLOCKED") || code.includes("KEY_MISSING")
            ? "Recherche indisponible : le serveur n’autorise pas actuellement les dépenses du fournisseur."
            : code.includes("CONFIRMATION_REQUIRED")
              ? "Confirmation requise avant la mise en file."
              : "La recherche n’a pas pu être confirmée. Vérifie son statut avant de relancer pour éviter un doublon.";
        setResearchFeedback(message);
      } finally {
        if (stillOnConversation()) setResearchBusyStepId(null);
      }
    },
    [conversationId, router]
  );

  const placeholder =
    conversationId || turns.length > 0
      ? t("followUpPlaceholder")
      : t("placeholder");

  function onComposerChange(nextValue: string) {
    setValue(nextValue);
    setErrorMessage("");

    if (turns.length === 0 && !busy) {
      setPhaseState(nextValue.trim() ? "typing" : "empty");
    }
  }

  return (
    <section
      data-testid="assistant-thread"
      data-state={phaseState}
      data-continuity={
        conversationId ? "conversation-id" : "new-conversation"
      }
      className="mx-auto flex h-[calc(100dvh-3.5rem)] w-full max-w-3xl flex-col px-4 sm:px-6 lg:h-dvh lg:px-8"
    >
      <div
        ref={scrollRef}
        onScroll={() => {
          nearBottomRef.current = isNearBottom();
        }}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-6 pt-6 sm:pt-10 lg:pt-12"
      >
        {empty ? (
          <div className="flex min-h-full flex-col justify-center pb-8 sm:pb-12">
            <h1 className="text-balance text-center text-3xl font-semibold tracking-[-0.04em] sm:text-4xl">
              {translateKlyxAssistantHome(locale, "organizeTitle")}
            </h1>

            <div className="mx-auto mt-7 w-full max-w-2xl">
              <AssistantComposer
                locale={locale}
                value={value}
                onChange={onComposerChange}
                onSubmit={(message) => void submitMessage(message)}
                onPhoto={() => router.push("/request/photo")}
                onError={setErrorMessage}
                busy={busy}
                placeholder={placeholder}
                textareaRef={textareaRef}
                formRef={composerFormRef}
              />

              <div className="mt-4 flex justify-center">
                <SuggestionGroup
                  suggestions={starters}
                  ariaLabel={t("starterSuggestionsLabel")}
                  onSelect={(suggestion) => {
                    setValue(suggestion.value);
                    setPhaseState("typing");
                    setErrorMessage("");
                    requestAnimationFrame(() =>
                      textareaRef.current?.focus()
                    );
                  }}
                />
              </div>

              {errorMessage && (
                <p
                  role="alert"
                  className="mt-3 text-center text-sm font-medium text-rose-600 dark:text-rose-300"
                >
                  {errorMessage}
                </p>
              )}
            </div>
          </div>
        ) : (
          <>
            <h1 className="sr-only">KLYX Assistant</h1>
            <ol
              aria-label={t("conversationLabel")}
              className="space-y-6"
            >
              {turns.map((turn) => (
                <li key={turn.id}>
                  {turn.role === "user" ? (
                    <UserTurn content={turn.content} />
                  ) : turn.role === "ready" ? (
                    <ReadyForSearchSummary
                      locale={locale}
                      summary={turn.summary}
                      budget={turn.budget}
                    />
                  ) : nextMissing && turn.id === turns.at(-1)?.id ? (
                    <ClarificationTurn content={turn.content} />
                  ) : (
                    <KlyxTurn
                      content={turn.content}
                      variant={turn.variant}
                      action={turn.action}
                      mission={turn.mission}
                      missionPlan={turn.missionPlan}
                      memoryMessage={turn.memoryMessage}
                      onStartResearch={startMissionResearch}
                      researchBusyStepId={researchBusyStepId}
                      researchFeedback={researchFeedback}
                      researchResult={researchResult}
                    />
                  )}
                </li>
              ))}

              {busy && (
                <li>
                  <KlyxTurn
                    content={t("thinking")}
                    variant="thinking"
                  />
                </li>
              )}
            </ol>

            {quickReplies.length > 0 && !busy && !ready && (
              <div className="mt-5">
                <SuggestionGroup
                  suggestions={quickReplies}
                  ariaLabel={t("quickRepliesLabel")}
                  onSelect={(suggestion) => {
                    void submitMessage(suggestion.value, {
                      forceFocus: true,
                    });
                  }}
                />
              </div>
            )}

            {errorMessage && (
              <p
                role="alert"
                className="mt-4 text-sm font-medium text-rose-600 dark:text-rose-300"
              >
                {errorMessage}
              </p>
            )}
            <div ref={bottomRef} aria-hidden="true" />
          </>
        )}
      </div>

      {!empty && (
        <div className="shrink-0 border-t border-border/70 bg-background/96 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl dark:border-white/8">
          <AssistantComposer
            locale={locale}
            value={value}
            onChange={onComposerChange}
            onSubmit={(message) => void submitMessage(message)}
            onPhoto={() => router.push("/request/photo")}
            onError={setErrorMessage}
            busy={busy}
            placeholder={placeholder}
            textareaRef={textareaRef}
            formRef={composerFormRef}
          />
        </div>
      )}

      <div
        className="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
      >
        {liveAnnouncement}
      </div>

      {/*
        Phase B continuity contract: `conversationId` is the only durable UX
        anchor. The current backend has no transcript hydration endpoint that
        can faithfully restore the previously visible AI wording after refresh,
        so this component intentionally does not persist transcript/payload data
        in localStorage and does not invent a GET API.
      */}
    </section>
  );
}
