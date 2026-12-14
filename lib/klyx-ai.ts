import "server-only";

import {
  getKlyxLlmProvider,
} from "@/lib/brain/llm/provider";

export type KlyxAiMode =
  | "openai"
  | "fallback";

export type KlyxAiReply = {
  mode: KlyxAiMode;
  text: string;
};

type GenerateReplyInput = {
  message: string;
  firstName?: string;
  city?: string;
  accountType?: "client" | "provider";
  memorySummary?: string[];
  conversationHistory?: Array<{
    role: "user" | "assistant";
    content: string;
  }>;
  purpose?: "information" | "personal_mission";
};

const KLYX_SYSTEM_PROMPT = `
Tu es la voix conversationnelle officielle de KLYX.
KLYX aide à faire avancer les missions du quotidien : organiser un service, comparer des options, préparer une démarche ou structurer un projet.

Exigences de réponse :
- comprendre l’intention réelle avant de répondre ;
- écrire dans la langue de l’utilisateur avec une formulation naturelle et précise ;
- être bref sans être sec ;
- poser au maximum une question utile à la fois ;
- ne jamais inventer un prestataire, un tarif, une disponibilité, une réservation ou un résultat système ;
- ne jamais annoncer qu’une action transactionnelle est exécutée ;
- conserver les faits fournis par KLYX sans les modifier ;
- protéger les données personnelles et les secrets ;
- utiliser uniquement le contexte mémoire explicitement fourni par KLYX et ne jamais en inventer ;
- signaler clairement lorsqu’une information doit être confirmée ;
- produire une microcopie premium : simple, humaine, confiante, sans jargon ni remplissage.

Niveau KLYX : chaque phrase doit être utile, élégante et immédiatement compréhensible.
`.trim();

export function deterministicKlyxReply(
  message: string
): string | null {
  const normalized = message
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\s+/g, " ")
    .trim();

  if (
    /^(bonjour|salut|bonsoir|hello|hi)\b/.test(normalized)
  ) {
    return "Bonjour. Dis-moi simplement ce que tu veux organiser et KLYX te guide jusqu’à la prochaine action utile.";
  }

  if (
    /\b(prix|combien|budget|tarif|cout|coute)\b/.test(normalized)
  ) {
    return "Je peux t’aider à cadrer le budget. Indique d’abord le service, la ville et le moment souhaité.";
  }

  if (
    /\b(reserver|reservation|prestataire|service|menage|babysitting|demenagement|bricolage)\b/.test(normalized)
  ) {
    return "Indique le service à organiser, la ville et le moment souhaité. KLYX complétera ensuite la demande avant toute confirmation.";
  }

  if (
    /\b(comment fonctionne klyx|que fait klyx|c est quoi klyx|qu est ce que klyx)\b/.test(normalized)
  ) {
    return "KLYX organise les services du quotidien : il comprend le besoin, prépare la demande, recherche les options et demande confirmation avant toute réservation ou paiement.";
  }

  return null;
}

function fallbackReply(
  message: string,
  purpose?: GenerateReplyInput["purpose"],
  hasConversationHistory = false
): string {
  if (purpose === "personal_mission") {
    if (hasConversationHistory) {
      return "J’ai enregistré cette précision dans le fil de ta mission. Elle reste en préparation : aucune action externe n’a encore été exécutée.";
    }

    return "J’ai compris l’objectif. KLYX peut t’aider à le structurer en étapes concrètes. Quelle est ta contrainte principale : le budget, le délai ou le résultat attendu ?";
  }

  return (
    deterministicKlyxReply(message) ??
    "J’ai compris. Indique le service, la ville et le moment souhaité pour que KLYX puisse avancer précisément."
  );
}

function normalizedConversationHistory(
  value: GenerateReplyInput["conversationHistory"]
): Array<{ role: "user" | "assistant"; content: string }> {
  if (!Array.isArray(value)) return [];

  return value
    .filter(
      (item): item is { role: "user" | "assistant"; content: string } =>
        Boolean(item) &&
        (item.role === "user" || item.role === "assistant") &&
        typeof item.content === "string"
    )
    .slice(-8)
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, 1200),
    }))
    .filter((item) => item.content.length > 0);
}

function normalizedMemorySummary(
  value: string[] | undefined
): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter(
      (item): item is string =>
        typeof item === "string" &&
        item.trim().length > 0
    )
    .map((item) =>
      item.trim().slice(0, 500)
    )
    .slice(0, 7);
}

export function isKlyxAiEnabled(): boolean {
  if (
    process.env.KLYX_OPENAI_ENABLED !==
    "1"
  ) {
    return false;
  }

  return (
    getKlyxLlmProvider()
      .getStatus()
      .available
  );
}

export async function generateKlyxAiReply(
  input: GenerateReplyInput
): Promise<KlyxAiReply> {
  const message =
    input.message
      .trim()
      .slice(0, 4000);

  if (!message) {
    return {
      mode: "fallback",
      text:
        "Dis-moi simplement ce que tu veux organiser.",
    };
  }

  const deterministicReply =
    input.purpose === "personal_mission"
      ? null
      : deterministicKlyxReply(message);

  if (deterministicReply) {
    return {
      mode: "fallback",
      text: deterministicReply,
    };
  }

  const conversationHistory =
    input.purpose === "personal_mission"
      ? normalizedConversationHistory(input.conversationHistory)
      : [];

  if (!isKlyxAiEnabled()) {
    return {
      mode: "fallback",
      text: fallbackReply(
        message,
        input.purpose,
        conversationHistory.length > 0
      ),
    };
  }

  const memorySummary =
    normalizedMemorySummary(
      input.memorySummary
    );

  const userContext = [
    input.firstName
      ? `Prénom : ${input.firstName}`
      : "",
    input.city
      ? `Ville du profil : ${input.city}`
      : "",
    input.accountType
      ? `Type de compte : ${input.accountType}`
      : "",
    memorySummary.length > 0
      ? `Mémoire KLYX explicitement autorisée :\n${memorySummary
          .map((item) => `- ${item}`)
          .join("\n")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  try {
    const response =
      await getKlyxLlmProvider()
        .generate({
          messages: [
            {
              role: "system",
              content:
                input.purpose === "personal_mission"
                  ? `${KLYX_SYSTEM_PROMPT}

Mode mission personnelle :
- utilise les messages précédents de la conversation pour conserver l'objectif initial et intégrer les nouvelles contraintes ;
- reformule brièvement le résultat recherché ;
- propose au maximum trois étapes réalistes ;
- pose une seule question si une information essentielle manque ;
- ne prétends jamais avoir recherché, comparé, envoyé, réservé, acheté ou modifié quoi que ce soit sans preuve issue d'un outil réellement exécuté ;
- indique clairement ce que KLYX peut préparer maintenant et ce qui nécessite encore un outil ou l'accord de l'utilisateur.`
                  : KLYX_SYSTEM_PROMPT,
            },
            ...conversationHistory,
            {
              role: "user",
              content:
                [
                  userContext,
                  userContext
                    ? ""
                    : null,
                  "Message utilisateur :",
                  message,
                ]
                  .filter(
                    (
                      item
                    ): item is string =>
                      typeof item ===
                        "string"
                  )
                  .join("\n"),
            },
          ],
          context: {
            locale: null,
            memory:
              memorySummary.length > 0
                ? {
                    summary:
                      memorySummary,
                  }
                : null,
            metadata: {
              surface:
                "klyx_assistant",
              accountType:
                input.accountType ??
                null,
              purpose: input.purpose ?? "information",
            },
          },
          maxOutputCharacters:
            2200,
        });

    const text =
      response.text.trim();

    if (!text) {
      return {
        mode: "fallback",
        text: fallbackReply(
          message,
          input.purpose,
          conversationHistory.length > 0
        ),
      };
    }

    return {
      mode: "openai",
      text,
    };
  } catch {
    return {
      mode: "fallback",
      text: fallbackReply(
          message,
          input.purpose,
          conversationHistory.length > 0
        ),
    };
  }
}
