import { describe, expect, it } from "vitest";

import {
  KLYX_CAPABILITY_REGISTRY,
  bindKlyxCapabilityExecutionContext,
  listKlyxCapabilities,
  resolveKlyxCapability,
} from "../../lib/brain/capabilities/registry";

describe("KLYX universal capability registry", () => {
  it("uses a closed catalogue with only the existing workflow repository handlers enabled", () => {
    const enabled = listKlyxCapabilities()
      .filter((capability) => capability.availability === "enabled")
      .map((capability) => capability.id)
      .sort();

    expect(enabled).toEqual([
      "mission.workflow.create_or_resume",
      "mission.workflow.find_latest_active",
      "research.web.search",
    ]);

    for (const capability of listKlyxCapabilities()) {
      if (capability.availability === "planned") {
        expect(capability.handlerKey).toBeNull();
      }
    }
  });

  it("resolves only exact registered identifiers and rejects arbitrary model output", () => {
    expect(resolveKlyxCapability("research.web.search")?.availability).toBe("planned");
    expect(resolveKlyxCapability("constructor")).toBeNull();
    expect(resolveKlyxCapability("__proto__")).toBeNull();
    expect(resolveKlyxCapability("node:child_process")).toBeNull();
    expect(resolveKlyxCapability({ id: "research.web.search" })).toBeNull();
  });

  it("binds workflow execution to the authenticated principal account and profile", () => {
    const execution = bindKlyxCapabilityExecutionContext({
      capabilityId: "mission.workflow.create_or_resume",
      context: {
        accountId: " account-123 ",
        profileId: " profile-456 ",
      },
    });

    expect(execution).toEqual({
      capabilityId: "mission.workflow.create_or_resume",
      version: 1,
      handlerKey: "workflow.repository.create_or_resume",
      accountId: "account-123",
      profileId: "profile-456",
      idempotencyRequired: true,
      verification: "workflow_snapshot",
    });
  });

  it("binds active mission reads to the fixed repository handler", () => {
    const execution = bindKlyxCapabilityExecutionContext({
      capabilityId: "mission.workflow.find_latest_active",
      context: {
        accountId: "account-123",
        profileId: "profile-456",
      },
    });

    expect(execution.handlerKey).toBe(
      "workflow.repository.find_latest_active"
    );
    expect(execution.idempotencyRequired).toBe(false);
  });

  it("binds web research to a fixed read-only worker and requires confirmation", () => {
    const context = {
      accountId: "account-123",
      profileId: "profile-456",
      grantedScopes: ["research:read"],
      confirmationGranted: true,
    };
    const execution = bindKlyxCapabilityExecutionContext({
      capabilityId: "research.web.search",
      context,
    });

    expect(execution).toMatchObject({
      capabilityId: "research.web.search",
      version: 1,
      handlerKey: "research.openai.web_search",
      accountId: "account-123",
      profileId: "profile-456",
      idempotencyRequired: true,
      verification: "source_evidence",
    });
    expect(() =>
      bindKlyxCapabilityExecutionContext({
        capabilityId: "research.web.search",
        context: { ...context, confirmationGranted: false },
      })
    ).toThrow("KLYX_CAPABILITY_CONFIRMATION_REQUIRED");
  });

  it("fails closed when identity context is missing", () => {
    expect(() =>
      bindKlyxCapabilityExecutionContext({
        capabilityId: "mission.workflow.create_or_resume",
        context: {
          accountId: "",
          profileId: "profile-456",
        },
      })
    ).toThrow("KLYX_CAPABILITY_IDENTITY_CONTEXT_REQUIRED");

    expect(() =>
      bindKlyxCapabilityExecutionContext({
        capabilityId: "mission.workflow.create_or_resume",
        context: {
          accountId: "account-123",
          profileId: "  ",
        },
      })
    ).toThrow("KLYX_CAPABILITY_IDENTITY_CONTEXT_REQUIRED");
  });

  it("does not execute a capability until its typed handler is enabled", () => {
    for (const capabilityId of [
      "research.web.search",
      "research.web.open",
      "research.results.compare",
      "documents.draft.create",
      "external.content.publish",
      "finance.payment.execute",
    ] as const) {
      expect(() =>
        bindKlyxCapabilityExecutionContext({
          capabilityId,
          context: {
            accountId: "account-123",
            profileId: "profile-456",
          },
        })
      ).toThrow("KLYX_CAPABILITY_NOT_EXECUTABLE");
    }
  });

  it("requires explicit confirmation for planned irreversible operations", () => {
    expect(
      KLYX_CAPABILITY_REGISTRY["external.content.publish"].requiresConfirmation
    ).toBe(true);
    expect(
      KLYX_CAPABILITY_REGISTRY["finance.payment.execute"].requiresConfirmation
    ).toBe(true);
    expect(
      KLYX_CAPABILITY_REGISTRY["finance.payment.execute"].effect
    ).toBe("irreversible");
  });

  it("does not mark future paid capabilities as commercially available", () => {
    for (const capability of listKlyxCapabilities()) {
      if (capability.availability !== "enabled") {
        expect(capability.billingPolicy).toBe("not_configured");
      }
    }
  });
  it("exposes only the explicitly implemented read-only durable worker", () => {
    const durable = listKlyxCapabilities()
      .filter((capability) => capability.durableWorkerKey !== null)
      .map((capability) => capability.id);

    expect(durable).toEqual([
      "mission.workflow.find_latest_active",
      "research.web.search",
    ]);
    expect(
      KLYX_CAPABILITY_REGISTRY["mission.workflow.find_latest_active"]
        .durableWorkerKey
    ).toBe("mission.workflow.find_latest_active.v1");
    expect(
      KLYX_CAPABILITY_REGISTRY["mission.workflow.find_latest_active"].effect
    ).toBe("read_only");
    expect(
      KLYX_CAPABILITY_REGISTRY["mission.workflow.find_latest_active"]
        .requiresConfirmation
    ).toBe(false);

    for (const capability of listKlyxCapabilities()) {
      if (
        capability.id !== "mission.workflow.find_latest_active" &&
        capability.id !== "research.web.search"
      ) {
        expect(capability.durableWorkerKey).toBeNull();
      }
    }
  });

});
