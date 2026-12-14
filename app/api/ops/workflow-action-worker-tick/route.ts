import "server-only";

import {
  authorizeWorkflowActionWorkerTick,
  runWorkflowActionWorkerTick,
} from "@/lib/brain/orchestrator/action-bridge-worker-server";
import { logServerError } from "@/lib/server-log";

export const dynamic = "force-dynamic";
export const maxDuration = 50;

function bearerToken(request: Request): string {
  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  return match?.[1]?.trim() ?? "";
}

function statusFor(error: unknown): number {
  const message = error instanceof Error ? error.message : "";

  if (message === "KLYX_WORKFLOW_ACTION_WORKER_AUTH_INVALID") {
    return 401;
  }

  if (
    message === "KLYX_WORKFLOW_ACTION_WORKER_DISABLED" ||
    message === "KLYX_WORKFLOW_ACTION_WORKER_CONFIG_MISSING" ||
    message === "KLYX_WORKFLOW_ACTION_WORKER_DEPLOYED_SHA_INVALID"
  ) {
    return 503;
  }

  return 500;
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = Date.now();

  try {
    await authorizeWorkflowActionWorkerTick(bearerToken(request));

    const result = await runWorkflowActionWorkerTick();

    return Response.json(
      {
        ok: true,
        sourceSha: result.sourceSha,
        counters: result.counters,
      },
      {
        status: 200,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    const status = statusFor(error);

    logServerError({
      error,
      event: "workflow_action_worker_tick_failed",
      route: "/api/ops/workflow-action-worker-tick",
      method: "POST",
      status,
      code:
        error instanceof Error
          ? error.message.slice(0, 120)
          : "KLYX_WORKFLOW_ACTION_WORKER_TICK_FAILED",
      durationMs: Math.max(0, Date.now() - startedAt),
    });

    return Response.json(
      {
        ok: false,
        code:
          status === 401
            ? "KLYX_WORKFLOW_ACTION_WORKER_UNAUTHORIZED"
            : status === 503
              ? "KLYX_WORKFLOW_ACTION_WORKER_NOT_READY"
              : "KLYX_WORKFLOW_ACTION_WORKER_FAILED",
      },
      {
        status,
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  }
}
