import {
  resolveKlyxCapability,
  type KlyxCapabilityId,
  type KlyxCapabilityValueType,
} from "@/lib/brain/capabilities/registry";

export const KLYX_MISSION_PLAN_SCHEMA_VERSION = 1 as const;

const MAX_OBJECTIVE_LENGTH = 2_000;
const MAX_CONSTRAINTS = 30;
const MAX_CONSTRAINT_LENGTH = 500;
const MAX_STEPS = 30;
const MAX_DEPENDENCIES_PER_STEP = 20;
const MAX_INPUT_BINDINGS_PER_STEP = 20;
const MAX_EXPECTED_OUTCOME_LENGTH = 500;
const IDENTIFIER_PATTERN = /^[a-z][a-z0-9_-]{0,63}$/;
const INPUT_KEY_PATTERN = /^[a-z][A-Za-z0-9_]{0,63}$/;

export type KlyxMissionConstraint = {
  readonly id: string;
  readonly description: string;
};

export type KlyxMissionInputSource =
  | { readonly kind: "objective" }
  | { readonly kind: "constraint"; readonly constraintId: string }
  | {
      readonly kind: "step_output";
      readonly stepId: string;
      readonly outputKey: string;
    };

export type KlyxMissionInputBinding = {
  readonly inputKey: string;
  readonly source: KlyxMissionInputSource;
};

export type KlyxMissionPlanStep = {
  readonly id: string;
  readonly capabilityId: KlyxCapabilityId;
  readonly dependsOn: readonly string[];
  readonly inputBindings: readonly KlyxMissionInputBinding[];
  readonly expectedOutcome: string;
};

export type KlyxMissionPlan = {
  readonly schemaVersion: typeof KLYX_MISSION_PLAN_SCHEMA_VERSION;
  readonly objective: string;
  readonly constraints: readonly KlyxMissionConstraint[];
  readonly steps: readonly KlyxMissionPlanStep[];
};

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function record(value: unknown, errorCode: string): Record<string, unknown> {
  if (!isPlainRecord(value)) throw new Error(errorCode);
  return value;
}

function exactKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  errorCode: string
): void {
  if (Object.keys(value).some((key) => !allowed.includes(key))) {
    throw new Error(errorCode);
  }
}

function requiredText(
  value: unknown,
  maxLength: number,
  errorCode: string
): string {
  if (typeof value !== "string") throw new Error(errorCode);
  const normalized = value.trim();

  if (!normalized || normalized.length > maxLength) {
    throw new Error(errorCode);
  }

  return normalized;
}

function identifier(value: unknown, errorCode: string): string {
  const normalized = requiredText(value, 64, errorCode);
  if (!IDENTIFIER_PATTERN.test(normalized)) throw new Error(errorCode);
  return normalized;
}

function stringArray(
  value: unknown,
  maxItems: number,
  errorCode: string
): string[] {
  if (!Array.isArray(value) || value.length > maxItems) {
    throw new Error(errorCode);
  }

  return value.map((entry) => identifier(entry, errorCode));
}

function parseConstraint(value: unknown): KlyxMissionConstraint {
  const candidate = record(value, "KLYX_MISSION_PLAN_CONSTRAINT_INVALID");
  exactKeys(
    candidate,
    ["id", "description"],
    "KLYX_MISSION_PLAN_FIELD_NOT_ALLOWED"
  );

  return Object.freeze({
    id: identifier(candidate.id, "KLYX_MISSION_PLAN_CONSTRAINT_INVALID"),
    description: requiredText(
      candidate.description,
      MAX_CONSTRAINT_LENGTH,
      "KLYX_MISSION_PLAN_CONSTRAINT_INVALID"
    ),
  });
}

function parseInputSource(value: unknown): KlyxMissionInputSource {
  const candidate = record(value, "KLYX_MISSION_PLAN_INPUT_SOURCE_INVALID");
  const kind = candidate.kind;

  if (kind === "objective") {
    exactKeys(
      candidate,
      ["kind"],
      "KLYX_MISSION_PLAN_FIELD_NOT_ALLOWED"
    );
    return Object.freeze({ kind: "objective" });
  }

  if (kind === "constraint") {
    exactKeys(
      candidate,
      ["kind", "constraintId"],
      "KLYX_MISSION_PLAN_FIELD_NOT_ALLOWED"
    );
    return Object.freeze({
      kind: "constraint",
      constraintId: identifier(
        candidate.constraintId,
        "KLYX_MISSION_PLAN_INPUT_SOURCE_INVALID"
      ),
    });
  }

  if (kind === "step_output") {
    exactKeys(
      candidate,
      ["kind", "stepId", "outputKey"],
      "KLYX_MISSION_PLAN_FIELD_NOT_ALLOWED"
    );
    const outputKey = requiredText(
      candidate.outputKey,
      64,
      "KLYX_MISSION_PLAN_INPUT_SOURCE_INVALID"
    );
    if (!INPUT_KEY_PATTERN.test(outputKey)) {
      throw new Error("KLYX_MISSION_PLAN_INPUT_SOURCE_INVALID");
    }

    return Object.freeze({
      kind: "step_output",
      stepId: identifier(
        candidate.stepId,
        "KLYX_MISSION_PLAN_INPUT_SOURCE_INVALID"
      ),
      outputKey,
    });
  }

  throw new Error("KLYX_MISSION_PLAN_INPUT_SOURCE_INVALID");
}

function parseInputBinding(value: unknown): KlyxMissionInputBinding {
  const candidate = record(value, "KLYX_MISSION_PLAN_INPUT_BINDING_INVALID");
  exactKeys(
    candidate,
    ["inputKey", "source"],
    "KLYX_MISSION_PLAN_FIELD_NOT_ALLOWED"
  );

  const inputKey = requiredText(
    candidate.inputKey,
    64,
    "KLYX_MISSION_PLAN_INPUT_BINDING_INVALID"
  );
  if (!INPUT_KEY_PATTERN.test(inputKey)) {
    throw new Error("KLYX_MISSION_PLAN_INPUT_BINDING_INVALID");
  }

  return Object.freeze({
    inputKey,
    source: parseInputSource(candidate.source),
  });
}

function parseStep(value: unknown): KlyxMissionPlanStep {
  const candidate = record(value, "KLYX_MISSION_PLAN_STEP_INVALID");
  exactKeys(
    candidate,
    ["id", "capabilityId", "dependsOn", "inputBindings", "expectedOutcome"],
    "KLYX_MISSION_PLAN_FIELD_NOT_ALLOWED"
  );

  const id = identifier(candidate.id, "KLYX_MISSION_PLAN_STEP_INVALID");
  if (
    typeof candidate.capabilityId !== "string" ||
    !resolveKlyxCapability(candidate.capabilityId)
  ) {
    throw new Error("KLYX_MISSION_PLAN_CAPABILITY_UNKNOWN");
  }

  if (
    !Array.isArray(candidate.inputBindings) ||
    candidate.inputBindings.length > MAX_INPUT_BINDINGS_PER_STEP
  ) {
    throw new Error("KLYX_MISSION_PLAN_INPUT_BINDINGS_INVALID");
  }

  const inputBindings = candidate.inputBindings.map(parseInputBinding);
  const inputKeys = inputBindings.map((binding) => binding.inputKey);
  if (new Set(inputKeys).size !== inputKeys.length) {
    throw new Error("KLYX_MISSION_PLAN_INPUT_BINDINGS_DUPLICATE");
  }

  return Object.freeze({
    id,
    capabilityId: candidate.capabilityId as KlyxCapabilityId,
    dependsOn: Object.freeze(
      stringArray(
        candidate.dependsOn,
        MAX_DEPENDENCIES_PER_STEP,
        "KLYX_MISSION_PLAN_DEPENDENCIES_INVALID"
      )
    ),
    inputBindings: Object.freeze(inputBindings),
    expectedOutcome: requiredText(
      candidate.expectedOutcome,
      MAX_EXPECTED_OUTCOME_LENGTH,
      "KLYX_MISSION_PLAN_STEP_INVALID"
    ),
  });
}

function sourceValueType(
  source: KlyxMissionInputSource,
  capabilityByStep: ReadonlyMap<
    string,
    NonNullable<ReturnType<typeof resolveKlyxCapability>>
  >
): KlyxCapabilityValueType | null {
  if (source.kind === "objective" || source.kind === "constraint") {
    return "text";
  }

  return capabilityByStep.get(source.stepId)?.outputSchema[source.outputKey] ?? null;
}


function canonicalValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalValue);
  }

  if (isPlainRecord(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, canonicalValue(value[key])])
    );
  }

  return value;
}

/** Stable JSON representation used for mission-plan fingerprints and replay checks. */
export function canonicalizeKlyxMissionPlan(plan: KlyxMissionPlan): string {
  return JSON.stringify(canonicalValue(plan));
}

/**
 * Parses a model-proposed plan into a bounded, immutable, typed contract.
 * It does not authorize or execute capabilities. Identity, permissions,
 * confirmation, entitlements, budget and handler selection remain server-owned.
 */
export function validateKlyxMissionPlan(input: unknown): KlyxMissionPlan {
  const candidate = record(input, "KLYX_MISSION_PLAN_INVALID");
  exactKeys(
    candidate,
    ["schemaVersion", "objective", "constraints", "steps"],
    "KLYX_MISSION_PLAN_FIELD_NOT_ALLOWED"
  );

  if (candidate.schemaVersion !== KLYX_MISSION_PLAN_SCHEMA_VERSION) {
    throw new Error("KLYX_MISSION_PLAN_VERSION_UNSUPPORTED");
  }

  const objective = requiredText(
    candidate.objective,
    MAX_OBJECTIVE_LENGTH,
    "KLYX_MISSION_PLAN_OBJECTIVE_INVALID"
  );

  if (
    !Array.isArray(candidate.constraints) ||
    candidate.constraints.length > MAX_CONSTRAINTS
  ) {
    throw new Error("KLYX_MISSION_PLAN_CONSTRAINTS_INVALID");
  }

  const constraints = candidate.constraints.map(parseConstraint);
  const constraintIds = new Set(constraints.map((constraint) => constraint.id));
  if (constraintIds.size !== constraints.length) {
    throw new Error("KLYX_MISSION_PLAN_CONSTRAINT_DUPLICATE");
  }

  if (
    !Array.isArray(candidate.steps) ||
    candidate.steps.length < 1 ||
    candidate.steps.length > MAX_STEPS
  ) {
    throw new Error("KLYX_MISSION_PLAN_STEPS_INVALID");
  }

  const steps = candidate.steps.map(parseStep);
  const stepIndexes = new Map<string, number>();
  const capabilityByStep = new Map<
    string,
    NonNullable<ReturnType<typeof resolveKlyxCapability>>
  >();

  steps.forEach((step, index) => {
    if (stepIndexes.has(step.id)) {
      throw new Error("KLYX_MISSION_PLAN_STEP_DUPLICATE");
    }
    stepIndexes.set(step.id, index);
    const definition = resolveKlyxCapability(step.capabilityId);
    if (!definition) throw new Error("KLYX_MISSION_PLAN_CAPABILITY_UNKNOWN");
    capabilityByStep.set(step.id, definition);
  });

  steps.forEach((step, index) => {
    const definition = capabilityByStep.get(step.id);
    if (!definition) throw new Error("KLYX_MISSION_PLAN_CAPABILITY_UNKNOWN");

    const expectedInputKeys = Object.keys(definition.inputSchema).sort();
    const actualInputKeys = step.inputBindings
      .map((binding) => binding.inputKey)
      .sort();

    if (
      expectedInputKeys.length !== actualInputKeys.length ||
      expectedInputKeys.some((key, keyIndex) => key !== actualInputKeys[keyIndex])
    ) {
      throw new Error("KLYX_MISSION_PLAN_INPUT_SCHEMA_MISMATCH");
    }

    const dependencySet = new Set(step.dependsOn);
    if (dependencySet.size !== step.dependsOn.length) {
      throw new Error("KLYX_MISSION_PLAN_DEPENDENCIES_DUPLICATE");
    }

    for (const dependencyId of step.dependsOn) {
      const dependencyIndex = stepIndexes.get(dependencyId);
      if (dependencyIndex === undefined) {
        throw new Error("KLYX_MISSION_PLAN_DEPENDENCY_UNKNOWN");
      }
      if (dependencyIndex >= index) {
        throw new Error("KLYX_MISSION_PLAN_DEPENDENCY_ORDER_INVALID");
      }
    }

    for (const binding of step.inputBindings) {
      if (binding.source.kind === "constraint") {
        if (!constraintIds.has(binding.source.constraintId)) {
          throw new Error("KLYX_MISSION_PLAN_CONSTRAINT_REFERENCE_UNKNOWN");
        }
      } else if (binding.source.kind === "step_output") {
        const sourceIndex = stepIndexes.get(binding.source.stepId);
        const sourceDefinition = capabilityByStep.get(binding.source.stepId);

        if (
          sourceIndex === undefined ||
          !sourceDefinition ||
          sourceIndex >= index ||
          !dependencySet.has(binding.source.stepId)
        ) {
          throw new Error("KLYX_MISSION_PLAN_STEP_OUTPUT_REFERENCE_INVALID");
        }

        if (!sourceDefinition.outputSchema[binding.source.outputKey]) {
          throw new Error("KLYX_MISSION_PLAN_OUTPUT_SCHEMA_MISMATCH");
        }
      }

      const expectedInputType = definition.inputSchema[binding.inputKey];
      if (
        !expectedInputType ||
        sourceValueType(binding.source, capabilityByStep) !== expectedInputType
      ) {
        throw new Error("KLYX_MISSION_PLAN_INPUT_TYPE_MISMATCH");
      }
    }
  });

  return Object.freeze({
    schemaVersion: KLYX_MISSION_PLAN_SCHEMA_VERSION,
    objective,
    constraints: Object.freeze(constraints),
    steps: Object.freeze(steps),
  });
}

/**
 * A valid proposal may still contain planned capabilities. This guard is a
 * separate preflight and must run before any future dispatcher. Passing it is
 * necessary, but not sufficient, for execution; server authorization and the
 * durable dispatcher are separate controls.
 */
export function assertKlyxMissionPlanCapabilitiesEnabled(
  plan: KlyxMissionPlan
): void {
  for (const step of plan.steps) {
    const definition = resolveKlyxCapability(step.capabilityId);
    if (
      !definition ||
      definition.availability !== "enabled" ||
      !definition.handlerKey
    ) {
      throw new Error("KLYX_MISSION_PLAN_CAPABILITY_NOT_EXECUTABLE");
    }
  }
}
