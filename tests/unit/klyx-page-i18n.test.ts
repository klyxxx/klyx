import { describe, expect, it } from "vitest";

import {
  KLYX_PUBLIC_HOME_MESSAGE_KEYS,
  KLYX_PUBLIC_PAGE_TRANSLATED_LOCALES,
  getKlyxPublicEntryDictionary,
  getKlyxPublicHomeDictionary,
  hasKlyxPublicPageTranslation,
  resolveKlyxPublicPageLocale,
  translateKlyxPublicEntry,
  translateKlyxPublicHome,
  type KlyxPublicEntryMessageKey,
} from "../../lib/klyx-page-i18n";

const REQUIRED_PUBLIC_ENTRY_KEYS: KlyxPublicEntryMessageKey[] = [
  "sessionLoading", "openKlyx", "myProfiles", "login", "start", "alreadyAccount", "signIn",
];

describe("KLYX public page i18n", () => {
  it("keeps every certified public-entry dictionary complete", () => {
    for (const locale of KLYX_PUBLIC_PAGE_TRANSLATED_LOCALES) {
      const dictionary = getKlyxPublicEntryDictionary(locale);
      for (const key of REQUIRED_PUBLIC_ENTRY_KEYS) {
        expect(dictionary[key]?.trim(), `${locale} is missing ${key}`).toBeTruthy();
      }
    }
  });

  it("keeps every certified assistant-home dictionary complete", () => {
    for (const locale of KLYX_PUBLIC_PAGE_TRANSLATED_LOCALES) {
      const dictionary = getKlyxPublicHomeDictionary(locale);
      for (const key of KLYX_PUBLIC_HOME_MESSAGE_KEYS) {
        expect(dictionary[key]?.trim(), `${locale} is missing ${key}`).toBeTruthy();
      }
    }
  });

  it("ships translated universal account entry copy", () => {
    expect(translateKlyxPublicEntry("en", "start")).toBe("Get started");
    expect(translateKlyxPublicEntry("nl", "myProfiles")).toBe("Mijn profielen");
    expect(translateKlyxPublicEntry("de", "alreadyAccount")).toBe("Du hast bereits ein Konto?");
  });

  it("describes KLYX as an assistant rather than a marketplace", () => {
    expect(translateKlyxPublicHome("en", "heroBadge")).toBe("Your intelligent everyday assistant");
    expect(translateKlyxPublicHome("fr", "heroBadge")).toBe("Assistant intelligent du quotidien");
    expect(translateKlyxPublicHome("nl", "journeyConfirmTitle")).toBe("Uitvoeren");
    expect(translateKlyxPublicHome("de", "joinTitle")).toBe("Dein Assistent für alltägliche Aufgaben.");
  });

  it("requires explicit confirmation before sensitive actions in every certified language", () => {
    for (const locale of KLYX_PUBLIC_PAGE_TRANSLATED_LOCALES) {
      const confirmation = translateKlyxPublicHome(locale, "journeyConfirmText").toLowerCase();
      const safety = translateKlyxPublicHome(locale, "safetyDescription");
      const expected = locale === "fr" ? "confirmation explicite"
        : locale === "en" ? "explicit confirmation"
        : locale === "nl" ? "uitdrukkelijke bevestiging"
        : "ausdrückliche bestätigung";
      expect(confirmation).toContain(expected);
      expect(safety.trim()).toBeTruthy();
    }
  });

  it("keeps billing attached to the principal account across profiles", () => {
    expect(translateKlyxPublicHome("fr", "accountDescription").toLowerCase()).toContain("achats et abonnements restent rattachés au compte principal");
    expect(translateKlyxPublicHome("en", "accountDescription").toLowerCase()).toContain("purchases and subscriptions remain attached to the main account");
    expect(translateKlyxPublicHome("nl", "accountDescription").toLowerCase()).toContain("aankopen en abonnementen blijven gekoppeld aan het hoofdaccount");
    expect(translateKlyxPublicHome("de", "accountDescription").toLowerCase()).toContain("käufe und abonnements bleiben mit dem hauptkonto verknüpft");
  });

  it("keeps four-language page coverage explicit and falls back to French", () => {
    expect(hasKlyxPublicPageTranslation("en")).toBe(true);
    expect(hasKlyxPublicPageTranslation("ar")).toBe(false);
    expect(resolveKlyxPublicPageLocale("ar")).toBe("fr");
    expect(translateKlyxPublicEntry("ar", "signIn")).toBe("Se connecter");
    expect(translateKlyxPublicHome("ar", "heroBadge")).toBe("Assistant intelligent du quotidien");
  });
});
