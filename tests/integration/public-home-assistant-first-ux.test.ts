import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

function read(relativePath: string) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

describe("KLYX public homepage assistant-first UX", () => {
  it("uses the neutral and single-blue visual language", () => {
    const home = read("app/components/PublicHomeContent.tsx");
    const actions = read("app/components/PublicSessionActions.tsx");
    const logo = read("app/ui/KlyxLogo.tsx");

    expect(home).not.toContain("violet-");
    expect(home).not.toContain("indigo-");
    expect(home).not.toContain("gradient");
    expect(actions).not.toContain("violet-");
    expect(actions).not.toContain("indigo-");
    expect(home).toContain("bg-blue-600");
    expect(actions).toContain("#2563EB");
    expect(logo).toContain('fill="#2563eb"');
    expect(logo).not.toContain("#7c3aed");
  });

  it("puts the assistant objective and the primary action before secondary content", () => {
    const home = read("app/components/PublicHomeContent.tsx");

    expect(home).toContain('t("assistantQuestion")');
    expect(home).toContain('t("assistantExample")');
    expect(home).toContain('t("accountDescription")');
    expect(home.indexOf("<PublicSessionActions />")).toBeLessThan(
      home.indexOf('t("journeyEyebrow")')
    );
  });

  it("uses one account entry point and does not expose client/provider role selection", () => {
    const home = read("app/components/PublicHomeContent.tsx");
    const actions = read("app/components/PublicSessionActions.tsx");
    const dictionary = read("lib/klyx-page-i18n.ts");

    expect(home).toContain('href="/signup"');
    expect(actions).toContain('href="/signup"');
    expect(home).not.toContain("signup?type=client");
    expect(home).not.toContain("signup?type=provider");
    expect(home).not.toContain('t("clientDescription")');
    expect(home).not.toContain('t("providerDescription")');
    expect(home).not.toContain('t("roleNote")');
    expect(dictionary).not.toContain("clientNeedService");
    expect(dictionary).not.toContain("providerOfferServices");
    expect(dictionary).toContain("Purchases and subscriptions remain attached to the main account.");
  });
});
