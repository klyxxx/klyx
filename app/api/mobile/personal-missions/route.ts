import { NextResponse } from "next/server";

import {
  apiErrorStatus,
  getAuthenticatedProfile,
} from "@/lib/api-auth";
import { secureApiErrorResponse } from "@/lib/api-error";
import {
  API_RATE_LIMIT_POLICIES,
  apiRateLimitExceededResponse,
  consumeApiRateLimit,
  rateLimitResponseHeaders,
} from "@/lib/api-rate-limit";
import { supabaseAdmin } from "@/lib/supabase-admin";

const ROUTE = "/api/mobile/personal-missions";
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type WorkflowRow = {
  id: string;
  profile_id: string;
  conversation_id: string | null;
  mode: string;
  current_step: string;
  status: string;
  version: number;
  context: Record<string, unknown> | null;
  updated_at: string;
};

type ConversationRow = {
  id: string;
  user_id: string;
  title: string;
  updated_at: string;
};

type MessageRow = {
  id: string;
  role: "user" | "assistant";
  content: string;
  created_at: string;
};

function missionSummary(workflow: WorkflowRow, conversation: ConversationRow) {
  const objective = workflow.context?.missionObjective;
  return {
    conversationId: conversation.id,
    title: conversation.title,
    objective:
      typeof objective === "string" && objective.trim()
        ? objective.trim().slice(0, 500)
        : conversation.title,
    status: workflow.status,
    currentStep: workflow.current_step,
    version: Number(workflow.version),
    updatedAt: workflow.updated_at,
  };
}

async function listPersonalMissions(params: {
  accountId: string;
  profileIds: string[];
}) {
  const { data: workflowData, error: workflowError } = await supabaseAdmin
    .from("klyx_workflows")
    .select(
      "id, profile_id, conversation_id, mode, current_step, status, version, context, updated_at"
    )
    .eq("account_id", params.accountId)
    .in("profile_id", params.profileIds)
    .eq("mode", "personal")
    .order("updated_at", { ascending: false })
    .limit(60);

  if (workflowError) throw new Error(workflowError.message);

  const workflows = (workflowData ?? []) as WorkflowRow[];
  const conversationIds = Array.from(
    new Set(
      workflows
        .map((workflow) => workflow.conversation_id)
        .filter((id): id is string => Boolean(id && UUID_RE.test(id)))
    )
  );

  if (conversationIds.length === 0) return [];

  const { data: conversationData, error: conversationError } =
    await supabaseAdmin
      .from("brain_conversations")
      .select("id, user_id, title, updated_at")
      .in("id", conversationIds)
      .in("user_id", params.profileIds);

  if (conversationError) throw new Error(conversationError.message);

  const conversations = new Map(
    ((conversationData ?? []) as ConversationRow[]).map((row) => [row.id, row])
  );
  const seen = new Set<string>();
  const result = [];

  for (const workflow of workflows) {
    const conversationId = workflow.conversation_id;
    if (!conversationId || seen.has(conversationId)) continue;

    const conversation = conversations.get(conversationId);
    if (!conversation) continue;

    seen.add(conversationId);
    result.push(missionSummary(workflow, conversation));

    if (result.length >= 30) break;
  }

  return result;
}

async function getPersonalMissionConversation(params: {
  accountId: string;
  profileIds: string[];
  conversationId: string;
}) {
  const { data: conversationData, error: conversationError } =
    await supabaseAdmin
      .from("brain_conversations")
      .select("id, user_id, title, updated_at")
      .eq("id", params.conversationId)
      .in("user_id", params.profileIds)
      .maybeSingle();

  if (conversationError) throw new Error(conversationError.message);
  if (!conversationData) throw new Error("KLYX_PERSONAL_MISSION_NOT_FOUND");

  const [workflowResult, messagesResult] = await Promise.all([
    supabaseAdmin
      .from("klyx_workflows")
      .select(
        "id, profile_id, conversation_id, mode, current_step, status, version, context, updated_at"
      )
      .eq("account_id", params.accountId)
      .in("profile_id", params.profileIds)
      .eq("conversation_id", params.conversationId)
      .eq("mode", "personal")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabaseAdmin
      .from("brain_messages")
      .select("id, role, content, created_at")
      .eq("conversation_id", params.conversationId)
      .in("role", ["user", "assistant"])
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  if (workflowResult.error) throw new Error(workflowResult.error.message);
  if (messagesResult.error) throw new Error(messagesResult.error.message);
  if (!workflowResult.data) {
    throw new Error("KLYX_PERSONAL_MISSION_NOT_FOUND");
  }

  const workflow = workflowResult.data as WorkflowRow;
  const messages = ((messagesResult.data ?? []) as MessageRow[])
    .reverse()
    .map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content.slice(0, 4000),
      createdAt: message.created_at,
    }));

  return {
    conversationId: params.conversationId,
    title: conversationData.title,
    messages,
    workflow: {
      mode: "personal" as const,
      status: workflow.status,
      currentStep: workflow.current_step,
      version: Number(workflow.version),
      objective:
        typeof workflow.context?.missionObjective === "string"
          ? workflow.context.missionObjective.slice(0, 500)
          : conversationData.title,
      updatedAt: workflow.updated_at,
    },
  };
}

export async function GET(request: Request) {
  const startedAt = Date.now();

  try {
    const { account, profiles, canonicalProfile } =
      await getAuthenticatedProfile(request);
    const policy = API_RATE_LIMIT_POLICIES.brainRespond;
    const rateLimit = await consumeApiRateLimit(
      canonicalProfile.id,
      policy
    );

    if (!rateLimit.allowed) {
      return apiRateLimitExceededResponse(policy, rateLimit);
    }

    const profileIds = profiles.map((profile) => profile.id);
    const conversationId = new URL(request.url).searchParams
      .get("conversationId")
      ?.trim();

    let result: unknown;
    if (conversationId) {
      if (!UUID_RE.test(conversationId)) {
        return NextResponse.json(
          { error: "Identifiant de mission invalide." },
          { status: 400, headers: rateLimitResponseHeaders(policy, rateLimit) }
        );
      }

      result = await getPersonalMissionConversation({
        accountId: account.id,
        profileIds,
        conversationId,
      });
    } else {
      result = {
        missions: await listPersonalMissions({
          accountId: account.id,
          profileIds,
        }),
      };
    }

    return NextResponse.json(result, {
      headers: {
        ...rateLimitResponseHeaders(policy, rateLimit),
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Missions KLYX indisponibles.";
    const notFound = message === "KLYX_PERSONAL_MISSION_NOT_FOUND";
    const status = notFound ? 404 : apiErrorStatus(message);

    return secureApiErrorResponse({
      error,
      event: "mobile_personal_missions_read_failed",
      route: ROUTE,
      method: "GET",
      status,
      code: notFound
        ? "KLYX_PERSONAL_MISSION_NOT_FOUND"
        : "KLYX_MOBILE_PERSONAL_MISSIONS_READ_FAILED",
      publicMessage: notFound ? "Mission personnelle introuvable." : undefined,
      details: { profileScoped: true },
      startedAt,
    });
  }
}
