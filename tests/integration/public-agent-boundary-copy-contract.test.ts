import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

function readRepoFile(file: string) {
  return fs
    .readFileSync(path.join(process.cwd(), file), "utf8")
    .replace(/\r\n/g, "\n");
}

const home = readRepoFile("app/page.tsx");
const homeContent = readRepoFile("app/components/PublicHomeContent.tsx");
const homeI18n = readRepoFile("lib/klyx-page-i18n.ts");
const recoveryGuide = readRepoFile("docs/KLYX_RECOVERY_GUIDE.md");

const publicBoundarySources = [home, homeContent, homeI18n, recoveryGuide].join("\n");

describe("KLYX public agent transaction-boundary copy", () => {
  it("allows research and reversible preparation while keeping consequential actions explicit", () => {
    expect(homeContent).toContain('t("journeyConfirmText")');
    expect(homeContent).toContain('t("safetyDescription")');
    expect(homeContent).toContain('t("accountDescription")');

    expect(homeI18n).toContain(
      "Il exécute les étapes autorisées et demande ta confirmation explicite avant toute action sensible."
    );
    expect(homeI18n).toContain(
      "KLYX peut préparer et exécuter des étapes autorisées. Aucun paiement, réservation, publication ou engagement sensible ne part sans confirmation explicite."
    );
    expect(homeI18n).toContain(
      "It executes authorized steps and asks for your explicit confirmation before any sensitive action."
    );
    expect(homeI18n).toContain(
      "No payment, booking, publication or sensitive commitment proceeds without your explicit confirmation."
    );

    expect(recoveryGuide).toContain(
      "bounded read-only or reversible work such as research, comparison, sorting options and preparing drafts"
    );
    expect(recoveryGuide).toContain("Booking and payment remain separate boundaries");
    expect(recoveryGuide).toContain(
      "engagement juridique ou toute action externe sensible"
    );
  });

  it("does not reintroduce marketplace role-selection requirements", () => {
    expect(publicBoundarySources).not.toContain('href="/signup?type=client"');
    expect(publicBoundarySources).not.toContain('href="/signup?type=provider"');
    expect(publicBoundarySources).not.toContain("clientDescription");
    expect(publicBoundarySources).not.toContain("providerDescription");
    expect(publicBoundarySources).not.toContain("roleNote");
    expect(publicBoundarySources).not.toContain("automaticExecutionAllowed = false");
  });
});
