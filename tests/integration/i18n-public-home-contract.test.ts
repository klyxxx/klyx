import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

function read(relative: string) {
  return fs.readFileSync(path.join(process.cwd(), relative), "utf8");
}

describe("KLYX full public homepage i18n contract", () => {
  it("keeps app/page.tsx as a server boundary and delegates locale-aware presentation", () => {
    const page = read("app/page.tsx");
    const content = read("app/components/PublicHomeContent.tsx");

    expect(page).not.toContain('"use client"');
    expect(page).toContain(
      'import PublicHomeContent from "@/app/components/PublicHomeContent"'
    );
    expect(page).toContain("<PublicHomeContent />");

    expect(content).toContain('"use client"');
    expect(content).toContain("useKlyxLocale()");
    expect(content).toContain("translateKlyxPublicHome(locale, key)");
  });

  it("keeps the universal journey and generic account destination", () => {
    const page = read("app/page.tsx");
    const content = read("app/components/PublicHomeContent.tsx");

    expect(page).not.toMatch(/KLYX_PUBLIC_[A-Z0-9_]*\d+_\d+/);
    expect(content).not.toMatch(/KLYX_PUBLIC_[A-Z0-9_]*\d+_\d+/);
    expect(content).toContain("<JourneyStep");
    expect(content).toContain('number="01"');
    expect(content).toContain('number="04"');
    expect(content).toContain('href="/signup"');
    expect(content).toContain('href="/login"');
    expect(content).not.toContain("signup?type=client");
    expect(content).not.toContain("signup?type=provider");
  });

  it("keeps session actions and install navigation without introducing transaction mutations", () => {
    const content = read("app/components/PublicHomeContent.tsx");

    expect(content).toContain("<PublicSessionActions compact />");
    expect(content).toContain("<PublicSessionActions />");
    expect(content.match(/href="\/install"/g)?.length).toBeGreaterThanOrEqual(3);
    expect(content).toContain("<InstallKlyxButton />");
    expect(content).not.toContain("fetch(");
    expect(content).not.toContain("supabase");
    expect(content).not.toContain("stripe");
  });

  it("uses universal account copy and explicit transaction boundaries", () => {
    const content = read("app/components/PublicHomeContent.tsx");
    const helper = read("lib/klyx-page-i18n.ts");

    for (const key of [
      "journeyConfirmText",
      "safetyTitle",
      "safetyDescription",
      "accountTitle",
      "accountDescription",
      "accountBenefitUnderstand",
      "accountBenefitPlan",
      "accountBenefitContinuity",
    ]) {
      expect(content).toContain(`t("${key}")`);
    }

    expect(content).not.toContain("clientDescription");
    expect(content).not.toContain("providerDescription");
    expect(helper).toContain(
      "Aucun paiement, réservation, publication ou engagement sensible ne part sans confirmation explicite."
    );
    expect(helper).toContain(
      "No payment, booking, publication or sensitive commitment proceeds without your explicit confirmation."
    );
    expect(helper).toContain(
      "les achats et abonnements restent rattachés au compte principal"
    );
    expect(helper).toContain("Purchases and subscriptions remain attached to the main account.");
  });

  it("localizes PWA button states without changing installation mechanics", () => {
    const install = read("app/components/InstallKlyxButton.tsx");

    expect(install).toContain("useKlyxLocale()");
    expect(install).toContain("translateKlyxPublicHome(locale, key)");
    expect(install).toContain('window.addEventListener("beforeinstallprompt"');
    expect(install).toContain('window.addEventListener("appinstalled"');
    expect(install).toContain("await promptEvent.prompt()");
    expect(install).toContain("await promptEvent.userChoice");
    expect(install).toContain('choice.outcome === "accepted"');
    expect(install).toContain("isStandalone()");
    expect(install).toContain("isIos()");
    expect(install).toContain('t("installInstalled")');
    expect(install).toContain('t("installIosInstructions")');
    expect(install).toContain('t("installAutomatic")');
  });
});
