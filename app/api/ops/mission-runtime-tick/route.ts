import "server-only";

import {
  authorizeMissionRuntimeTick,
  runMissionRuntimeTick,
} from "@/lib/mission-runtime-worker-server";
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

  if (message === "KLYX_MISSION_WORKER_AUTH_INVALID") return 401;
  if (
    message === "KLYX_MISSION_WORKER_DISABLED" ||
    message === "KLYX_MISSION_WORKER_CONFIG_MISSING"
  ) {
    return 503;
  }

  return 500;
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = Date.now();

  try {
    await authorizeMissionRuntimeTick(bearerToken(request));
    const result = await runMissionRuntimeTick();

    return Response.json(
      {
        ok: true,
        sourceSha: result.sourceSha,
        counters: {
          claimed: result.claimed,
          completed: result.completed,
          failed: result.failed,
          deadLettered: result.deadLettered,
        },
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
      event: "mission_runtime_tick_failed",
      route: "/api/ops/mission-runtime-tick",
      method: "POST",
      status,
      code:
        error instanceof Error
          ? error.message.slice(0, 120)
          : "KLYX_MISSION_RUNTIME_TICK_FAILED",
      durationMs: Math.max(0, Date.now() - startedAt),
    });

    return Response.json(
      {
        ok: false,
        code:
          status === 401
            ? "KLYX_MISSION_WORKER_UNAUTHORIZED"
            : status === 503
              ? "KLYX_MISSION_WORKER_NOT_READY"
              : "KLYX_MISSION_WORKER_FAILED",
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
