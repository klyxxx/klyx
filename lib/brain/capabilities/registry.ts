import type { WorkflowMode } from "@/lib/brain/orchestrator/state-machine";

export type KlyxCapabilityEffect =
  | "read_only"
  | "reversible_write"
  | "consequential_write"
  | "irreversible";

export type KlyxCapabilityValueType = "text" | "reference" | "reference_list" | "structured";

export type KlyxDurableWorkerKey =
  | "mission.workflow.find_latest_active.v1"
  | "research.web.search.v1";

export type KlyxCapabilityHandlerKey =
  | "workflow.repository.create_or_resume"
  | "workflow.repository.find_latest_active"
  | "research.openai.web_search";

export type KlyxCapabilityDefinition = {
  id: string;
  version: 1;
  domain: "mission" | "research" | "documents" | "external" | "finance";
  availability: "enabled" | "planned" | "disabled";
  handlerKey: KlyxCapabilityHandlerKey | null;
  durableWorkerKey: KlyxDurableWorkerKey | null;
  inputSchema: Readonly<Record<string, KlyxCapabilityValueType>>;
  outputSchema: Readonly<Record<string, KlyxCapabilityValueType>>;
  effect: KlyxCapabilityEffect;
  permissionScopes: readonly string[];
  requiresConfirmation: boolean;
  identityScope: "principal_account_and_profile";
  costClass: "internal" | "model_metered" | "external_provider" | "financial";
  billingPolicy: "baseline" | "not_configured";
  idempotencyPolicy: "required" | "not_applicable";
  verification:
    | "workflow_snapshot"
    | "source_evidence"
    | "artifact_checksum"
    | "external_receipt"
    | "ledger_receipt";
  workflowMode?: WorkflowMode;
};

/**
 * The registry is the server-side allowlist for assistant capabilities.
 *
 * Only entries with availability="enabled" and a non-null handlerKey may be
 * bound to an execution context. Planned entries are product contracts only:
 * they are intentionally not dispatchable until a typed handler, permission
 * checks, cost policy and verification path exist.
 *
 * Do not derive handler names from model output or construct imports dynamically.
 */
export const KLYX_CAPABILITY_REGISTRY = {
  "mission.workflow.create_or_resume": {
    id: "mission.workflow.create_or_resume",
    version: 1,
    domain: "mission",
    availability: "enabled",
    handlerKey: "workflow.repository.create_or_resume",
    durableWorkerKey: null,
    inputSchema: {},
    outputSchema: { workflowSnapshot: "structured" },
    effect: "reversible_write",
    permissionScopes: [],
    requiresConfirmation: false,
    identityScope: "principal_account_and_profile",
    costClass: "internal",
    billingPolicy: "baseline",
    idempotencyPolicy: "required",
    verification: "workflow_snapshot",
  },
  "mission.workflow.find_latest_active": {
    id: "mission.workflow.find_latest_active",
    version: 1,
    domain: "mission",
    availability: "enabled",
    handlerKey: "workflow.repository.find_latest_active",
    durableWorkerKey: "mission.workflow.find_latest_active.v1",
    inputSchema: {},
    outputSchema: { workflowSnapshot: "structured" },
    effect: "read_only",
    permissionScopes: [],
    requiresConfirmation: false,
    identityScope: "principal_account_and_profile",
    costClass: "internal",
    billingPolicy: "baseline",
    idempotencyPolicy: "not_applicable",
    verification: "workflow_snapshot",
  },
  "research.web.search": {
    id: "research.web.search",
    version: 1,
    domain: "research",
    availability: "enabled",
    handlerKey: "research.openai.web_search",
    durableWorkerKey: "research.web.search.v1",
    inputSchema: { query: "text" },
    outputSchema: {
      summary: "text",
      sources: "reference_list",
    },
    effect: "read_only",
    permissionScopes: ["research:read"],
    requiresConfirmation: true,
    identityScope: "principal_account_and_profile",
    costClass: "external_provider",
    billingPolicy: "not_configured",
    idempotencyPolicy: "required",
    verification: "source_evidence",
  },
  "research.web.open": {
    id: "research.web.open",
    version: 1,
    domain: "research",
    availability: "planned",
    handlerKey: null,
    durableWorkerKey: null,
    inputSchema: { sourceRef: "reference" },
    outputSchema: { source: "reference" },
    effect: "read_only",
    permissionScopes: ["research:read"],
    requiresConfirmation: false,
    identityScope: "principal_account_and_profile",
    costClass: "external_provider",
    billingPolicy: "not_configured",
    idempotencyPolicy: "not_applicable",
    verification: "source_evidence",
  },
  "research.results.compare": {
    id: "research.results.compare",
    version: 1,
    domain: "research",
    availability: "planned",
    handlerKey: null,
    durableWorkerKey: null,
    inputSchema: { sourceRefs: "reference_list", criteria: "text" },
    outputSchema: { comparison: "structured" },
    effect: "reversible_write",
    permissionScopes: ["research:read", "artifacts:write"],
    requiresConfirmation: false,
    identityScope: "principal_account_and_profile",
    costClass: "model_metered",
    billingPolicy: "not_configured",
    idempotencyPolicy: "required",
    verification: "artifact_checksum",
  },
  "documents.draft.create": {
    id: "documents.draft.create",
    version: 1,
    domain: "documents",
    availability: "planned",
    handlerKey: null,
    durableWorkerKey: null,
    inputSchema: { brief: "text", sourceRefs: "reference_list" },
    outputSchema: { draftRef: "reference" },
    effect: "reversible_write",
    permissionScopes: ["documents:write"],
    requiresConfirmation: false,
    identityScope: "principal_account_and_profile",
    costClass: "model_metered",
    billingPolicy: "not_configured",
    idempotencyPolicy: "required",
    verification: "artifact_checksum",
  },
  "external.content.publish": {
    id: "external.content.publish",
    version: 1,
    domain: "external",
    availability: "planned",
    handlerKey: null,
    durableWorkerKey: null,
    inputSchema: { draftRef: "reference", destination: "text" },
    outputSchema: { publicationReceipt: "reference" },
    effect: "irreversible",
    permissionScopes: ["external:publish"],
    requiresConfirmation: true,
    identityScope: "principal_account_and_profile",
    costClass: "external_provider",
    billingPolicy: "not_configured",
    idempotencyPolicy: "required",
    verification: "external_receipt",
  },
  "finance.payment.execute": {
    id: "finance.payment.execute",
    version: 1,
    domain: "finance",
    availability: "planned",
    handlerKey: null,
    durableWorkerKey: null,
    inputSchema: { paymentIntentRef: "reference" },
    outputSchema: { ledgerReceipt: "reference" },
    effect: "irreversible",
    permissionScopes: ["finance:payment"],
    requiresConfirmation: true,
    identityScope: "principal_account_and_profile",
    costClass: "financial",
    billingPolicy: "not_configured",
    idempotencyPolicy: "required",
    verification: "ledger_receipt",
  },
} as const satisfies Record<string, KlyxCapabilityDefinition>;

export type KlyxCapabilityId = keyof typeof KLYX_CAPABILITY_REGISTRY;

export type KlyxCapabilityExecutionContext = {
  /** These values must come from the authenticated server profile, never the prompt. */
  accountId: string;
  profileId: string;
  grantedScopes?: readonly string[];
  confirmationGranted?: boolean;
};

export type KlyxCapabilityExecutionDescriptor = {
  capabilityId: KlyxCapabilityId;
  version: 1;
  handlerKey: KlyxCapabilityHandlerKey;
  accountId: string;
  profileId: string;
  idempotencyRequired: boolean;
  verification: KlyxCapabilityDefinition["verification"];
};

export function resolveKlyxCapability(
  value: unknown
): KlyxCapabilityDefinition | null {
  if (
    typeof value !== "string" ||
    !Object.prototype.hasOwnProperty.call(KLYX_CAPABILITY_REGISTRY, value)
  ) {
    return null;
  }

  return KLYX_CAPABILITY_REGISTRY[value as KlyxCapabilityId];
}

export function listKlyxCapabilities(): readonly KlyxCapabilityDefinition[] {
  return Object.values(KLYX_CAPABILITY_REGISTRY);
}

/**
 * Converts a model-suggested or server-selected ID into a trusted execution
 * descriptor. This does not execute the handler. Authentication and profile
 * ownership must already have been established by the route, and repository
 * RPCs continue to enforce account/profile ownership at the data boundary.
 */
export function bindKlyxCapabilityExecutionContext(params: {
  capabilityId: unknown;
  context: KlyxCapabilityExecutionContext;
}): KlyxCapabilityExecutionDescriptor {
  const definition = resolveKlyxCapability(params.capabilityId);

  if (!definition) {
    throw new Error("KLYX_CAPABILITY_UNKNOWN");
  }

  if (definition.availability !== "enabled" || !definition.handlerKey) {
    throw new Error("KLYX_CAPABILITY_NOT_EXECUTABLE");
  }

  const accountId = params.context.accountId.trim();
  const profileId = params.context.profileId.trim();

  if (!accountId || !profileId) {
    throw new Error("KLYX_CAPABILITY_IDENTITY_CONTEXT_REQUIRED");
  }

  const grantedScopes = new Set(params.context.grantedScopes ?? []);
  if (!definition.permissionScopes.every((scope) => grantedScopes.has(scope))) {
    throw new Error("KLYX_CAPABILITY_PERMISSION_REQUIRED");
  }

  if (definition.requiresConfirmation && params.context.confirmationGranted !== true) {
    throw new Error("KLYX_CAPABILITY_CONFIRMATION_REQUIRED");
  }

  return {
    capabilityId: definition.id as KlyxCapabilityId,
    version: definition.version,
    handlerKey: definition.handlerKey,
    accountId,
    profileId,
    idempotencyRequired: definition.idempotencyPolicy === "required",
    verification: definition.verification,
  };
}
