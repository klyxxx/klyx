import { describe, expect, it } from "vitest";

import {
  allowedNextWorkflowSteps,
  assertWorkflowTransition,
  assistantMayExecuteActionDirectly,
  initialWorkflowStep,
  isWorkflowStepForMode,
} from "../../lib/brain/orchestrator/state-machine";

describe("personal workflow state machine", () => {
  it("starts at intention and exposes only the intended next step", () => {
    expect(initialWorkflowStep("personal")).toBe("intention");
    expect(allowedNextWorkflowSteps("personal", "intention")).toEqual([
      "comprehension",
    ]);
  });

  it("supports planning, execution and explicit verification", () => {
    expect(allowedNextWorkflowSteps("personal", "comprehension")).toEqual([
      "plan",
      "intention",
    ]);
    expect(allowedNextWorkflowSteps("personal", "plan")).toEqual([
      "execution",
      "comprehension",
    ]);
    expect(allowedNextWorkflowSteps("personal", "execution")).toEqual([
      "verification",
      "plan",
    ]);
    expect(allowedNextWorkflowSteps("personal", "verification")).toEqual([
      "execution",
    ]);
  });

  it("does not allow a direct verification-to-closure transition", () => {
    expect(() =>
      assertWorkflowTransition({
        mode: "personal",
        from: "verification",
        to: "closure",
      })
    ).toThrow("KLYX_WORKFLOW_TRANSITION_INVALID:verification->closure");
  });

  it("rejects transitions into marketplace-only steps", () => {
    expect(() =>
      assertWorkflowTransition({
        mode: "personal",
        from: "plan",
        to: "booking",
      })
    ).toThrow("KLYX_WORKFLOW_TRANSITION_INVALID:plan->booking");
  });

  it("keeps personal workflow steps separate from request and earn", () => {
    expect(isWorkflowStepForMode("personal", "verification")).toBe(true);
    expect(isWorkflowStepForMode("request", "verification")).toBe(false);
    expect(isWorkflowStepForMode("earn", "verification")).toBe(false);
  });

  it("never permits the assistant to execute an action directly", () => {
    expect(assistantMayExecuteActionDirectly("create_booking")).toBe(false);
    expect(assistantMayExecuteActionDirectly("capture_payment")).toBe(false);
  });
});
