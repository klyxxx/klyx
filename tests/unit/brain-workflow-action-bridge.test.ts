import { describe, expect, it } from "vitest";

import {
  DURABLE_WORKFLOW_ACTION_DISPATCH_ALLOWLIST,
  isDurableWorkflowActionDispatchable,
} from "@/lib/brain/orchestrator/action-bridge-policy";
import {
  WORKFLOW_ACTION_POLICIES,
  type WorkflowActionType,
} from "@/lib/brain/orchestrator/state-machine";

describe("durable workflow action bridge policy", () => {
  it("allows exactly the three server-side read-only action types", () => {
    expect(DURABLE_WORKFLOW_ACTION_DISPATCH_ALLOWLIST).toEqual([
      "search_market",
      "compute_matching",
      "generate_quote",
    ]);

    const allowed = (
      Object.keys(WORKFLOW_ACTION_POLICIES) as WorkflowActionType[]
    ).filter(isDurableWorkflowActionDispatchable);

    expect(allowed).toEqual([
      "search_market",
      "compute_matching",
      "generate_quote",
    ]);
  });

  it("fails closed for reversible, sensitive and non-server actions", () => {
    const blocked: WorkflowActionType[] = [
      "request_negotiation",
      "create_booking",
      "capture_payment",
      "accept_mission",
      "mark_execution_state",
      "open_incident",
      "issue_refund",
      "replace_provider",
      "release_settlement",
    ];

    for (const actionType of blocked) {
      expect(isDurableWorkflowActionDispatchable(actionType)).toBe(false);
    }
  });
});
