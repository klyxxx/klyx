import { NextResponse } from "next/server";

import {
  apiErrorStatus,
  getAuthenticatedProfile,
} from "@/lib/api-auth";
import { secureApiErrorResponse } from "@/lib/api-error";
import {
  dispatchWorkflowAction,
} from "@/lib/brain/orchestrator/repository";
import type {
  WorkflowActionType,
} from "@/lib/brain/orchestrator/state-machine";
import { supabaseAdmin } from "@/lib/supabase-admin";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RouteContext = {
  params: Promise<{
    actionId: string;
  }>;
};

function dispatchErrorStatus(message: string): number {
  if (
    message === "Session manquante." ||
    message === "Session invalide."
  ) {
    return 401;
  }

  if (message.includes("NOT_FOUND")) return 404;
  if (message.includes("FORBIDDEN")) return 403;

  if (
    message.includes("NOT_DISPATCHABLE") ||
    message.includes("STATE_NOT_DISPATCHABLE") ||
    message.includes("AUTHORIZATION_REQUIRED") ||
    message.includes("WORKFLOW_NOT_DISPATCHABLE") ||
    message.includes("IDEMPOTENCY")
  ) {
    return 409;
  }

  return apiErrorStatus(message);
}

export async function POST(
  request: Request,
  context: RouteContext
) {
  const startedAt = Date.now();

  try {
    const { actionId } = await context.params;

    if (!UUID_RE.test(actionId)) {
      return NextResponse.json(
        { error: "Identifiant d’action invalide." },
        { status: 400 }
      );
    }

    const { account, profile } = await getAuthenticatedProfile(request);

    const { data: actionData, error: actionError } = await supabaseAdmin
      .from("klyx_workflow_actions")
      .select("id, workflow_id, action_type")
      .eq("id", actionId)
      .eq("account_id", account.id)
      .maybeSingle();

    if (actionError) throw actionError;
    if (!actionData) {
      return NextResponse.json(
        { error: "Action introuvable." },
        { status: 404 }
      );
    }

    const { data: workflow, error: workflowError } = await supabaseAdmin
      .from("klyx_workflows")
      .select("id")
      .eq("id", actionData.workflow_id)
      .eq("account_id", account.id)
      .eq("profile_id", profile.id)
      .maybeSingle();

    if (workflowError) throw workflowError;
    if (!workflow) {
      return NextResponse.json(
        { error: "Accès refusé à cette action." },
        { status: 403 }
      );
    }

    const dispatch = await dispatchWorkflowAction({
      actionId,
      accountId: account.id,
      actionType: actionData.action_type as WorkflowActionType,
    });

    return NextResponse.json(
      { dispatch },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "KLYX_WORKFLOW_ACTION_DISPATCH_FAILED";
    const status = dispatchErrorStatus(message);

    return secureApiErrorResponse({
      error,
      event: "workflow_action_dispatch_failed",
      route: "/api/brain/workflow-actions/[actionId]/dispatch",
      method: "POST",
      status,
      code: "KLYX_WORKFLOW_ACTION_DISPATCH_FAILED",
      publicMessage:
        status < 500
          ? "Cette action ne peut pas être exécutée dans son état actuel."
          : undefined,
      startedAt,
    });
  }
}
