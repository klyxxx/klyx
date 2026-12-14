import { NextResponse } from "next/server";

import {
  apiErrorStatus,
  getAuthenticatedProfile,
} from "@/lib/api-auth";
import { secureApiErrorResponse } from "@/lib/api-error";
import {
  recordWorkflowActionConfirmation,
  type WorkflowActionConfirmationDecision,
} from "@/lib/brain/orchestrator/repository";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type RouteContext = {
  params: Promise<{
    actionId: string;
  }>;
};

function confirmationErrorStatus(message: string): number {
  if (
    message === "Session manquante." ||
    message === "Session invalide."
  ) {
    return 401;
  }

  if (message.includes("WORKFLOW_ACTION_NOT_FOUND")) {
    return 404;
  }

  if (message.includes("FORBIDDEN")) {
    return 403;
  }

  if (
    message.includes("CONFLICT") ||
    message.includes("STATE_INVALID") ||
    message.includes("NOT_REQUIRED") ||
    message.includes("DECISION_INVALID") ||
    message.includes("WORKFLOW_TERMINAL")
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

    let parsedBody: unknown;

    try {
      parsedBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Corps de requête JSON invalide." },
        { status: 400 }
      );
    }

    if (
      !parsedBody ||
      typeof parsedBody !== "object" ||
      Array.isArray(parsedBody)
    ) {
      return NextResponse.json(
        { error: "Corps de requête invalide." },
        { status: 400 }
      );
    }

    const decision = (parsedBody as { decision?: unknown }).decision;

    if (decision !== "approved" && decision !== "rejected") {
      return NextResponse.json(
        { error: "Décision invalide." },
        { status: 400 }
      );
    }

    const { user, account, profile } =
      await getAuthenticatedProfile(request);

    const confirmation = await recordWorkflowActionConfirmation({
      actionId,
      accountId: account.id,
      profileId: profile.id,
      authUserId: user.id,
      decision: decision as WorkflowActionConfirmationDecision,
    });

    return NextResponse.json(
      { confirmation },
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
        : "KLYX_WORKFLOW_ACTION_CONFIRMATION_FAILED";
    const status = confirmationErrorStatus(message);

    return secureApiErrorResponse({
      error,
      event: "workflow_action_confirmation_failed",
      route: "/api/brain/workflow-actions/[actionId]/confirm",
      method: "POST",
      status,
      code: "KLYX_WORKFLOW_ACTION_CONFIRMATION_FAILED",
      publicMessage:
        status < 500
          ? "Cette confirmation n’est pas autorisée ou l’action n’est plus disponible."
          : undefined,
      startedAt,
    });
  }
}
