import {
  workflowActionPolicy,
  type WorkflowActionType,
} from "@/lib/brain/orchestrator/state-machine";

/**
 * First durable bridge rollout: read-only actions only.
 *
 * The database RPC repeats this allow-list against the canonical action row.
 * This module is an early application guard, never the authorization source.
 */
export const DURABLE_WORKFLOW_ACTION_DISPATCH_ALLOWLIST = [
  "search_market",
  "compute_matching",
  "generate_quote",
] as const satisfies readonly WorkflowActionType[];

export function isDurableWorkflowActionDispatchable(
  actionType: WorkflowActionType
): boolean {
  const policy = workflowActionPolicy(actionType);

  return (
    DURABLE_WORKFLOW_ACTION_DISPATCH_ALLOWLIST.includes(actionType as
      (typeof DURABLE_WORKFLOW_ACTION_DISPATCH_ALLOWLIST)[number]) &&
    policy.mutationClass === "read" &&
    policy.requiresConfirmation === false &&
    policy.executor === "server"
  );
}
