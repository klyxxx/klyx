import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

function read(file: string) {
  return fs
    .readFileSync(path.join(process.cwd(), file), "utf8")
    .replace(/\r\n/g, "\n");
}

const migration = read(
  "supabase/migrations/20261214104500_klyx_durable_workflow_action_bridge.sql"
);
const worker = read(
  "lib/brain/orchestrator/action-bridge-worker-server.ts"
);
const dispatchRoute = read(
  "app/api/brain/workflow-actions/[actionId]/dispatch/route.ts"
);
const workerRoute = read(
  "app/api/ops/workflow-action-worker-tick/route.ts"
);
const policy = read(
  "lib/brain/orchestrator/action-bridge-policy.ts"
);

describe("KLYX durable workflow action worker", () => {
  it("persists action result under a valid matching durable-job lease", () => {
    expect(migration).toContain(
      "create or replace function public.klyx_record_workflow_action_result"
    );
    expect(migration).toContain("v_job.lease_token is distinct from p_lease_token");
    expect(migration).toContain("v_job.lease_expires_at <= v_now");
    expect(migration).toContain("action.durable_job_id = v_job.id");
    expect(migration).toContain("references public.ops_durable_jobs(id) on delete restrict");
    expect(migration).toContain("v_workflow.mode <> 'request'");
    expect(migration).toContain("action.status = 'executed'");
    expect(migration).toContain("workflow_action.executed");
    expect(migration).toContain("revoke all on function public.klyx_record_workflow_action_result");
    expect(migration).toContain("to service_role");
  });

  it("keeps action state and DLQ transition consistent, including lease reaping", () => {
    expect(migration).toContain(
      "create or replace function public.klyx_fail_workflow_action_job"
    );
    expect(migration).toContain("public.klyx_fail_durable_job(");
    expect(migration).toContain(
      "create or replace function public.klyx_sync_workflow_action_dead_letter"
    );
    expect(migration).toContain("after update of status on public.ops_durable_jobs");
    expect(migration).toContain("new.status <> 'dead_lettered'");
    expect(migration).toContain("where action.durable_job_id = new.id");
    expect(migration).toContain("status = 'failed'");
    expect(migration).toContain("workflow_action.failed");
  });

  it("claims only orchestration action jobs and reloads canonical action state", () => {
    expect(worker).toContain('const JOB_TYPE = "orchestration.action"');
    expect(worker).toContain('jobTypes: [JOB_TYPE]');
    expect(worker).toContain('.from("klyx_workflow_actions")');
    expect(worker).toContain('.from("klyx_workflows")');
    expect(worker).toContain('workflow.mode !== "request"');
    expect(worker).toContain('action.durable_job_id !== job.jobId');
    expect(worker).toContain("requirePayloadReferences(job)");
    expect(worker).toContain("isDurableWorkflowActionDispatchable");
  });

  it("persists a compact receipt before completing the durable job", () => {
    const persistAt = worker.indexOf("persistActionResult({");
    const completeAt = worker.indexOf("await completeKlyxDurableJob({", persistAt);
    expect(persistAt).toBeGreaterThan(-1);
    expect(completeAt).toBeGreaterThan(persistAt);
    expect(worker).toContain("resultPersisted = true");
    expect(worker).toContain("klyx_record_workflow_action_result");
  });

  it("does not execute quote creation or other mutations", () => {
    expect(policy).toContain('"search_market"');
    expect(policy).toContain('"compute_matching"');
    expect(policy).not.toContain('"generate_quote"');
    expect(worker).not.toContain('from("service_quotes")');
    expect(worker).not.toContain('from("bookings")');
    expect(worker).not.toContain("stripe");
  });

  it("requires the authenticated owner to dispatch an action", () => {
    expect(dispatchRoute).toContain("getAuthenticatedProfile(request)");
    expect(dispatchRoute).toContain('.eq("account_id", account.id)');
    expect(dispatchRoute).toContain('.eq("profile_id", profile.id)');
    expect(dispatchRoute).toContain("dispatchWorkflowAction({");
    expect(dispatchRoute).not.toContain("p_job_type");
  });

  it("keeps the worker tick POST-only and disabled without its server token", () => {
    expect(workerRoute).toContain("export async function POST");
    expect(workerRoute).not.toContain("export async function GET");
    expect(workerRoute).toContain("authorizeWorkflowActionWorkerTick");
    expect(worker).toContain('KLYX_WORKFLOW_ACTION_WORKER_ENABLED !== "1"');
    expect(worker).toContain("KLYX_WORKFLOW_ACTION_WORKER_TOKEN");
  });
});
