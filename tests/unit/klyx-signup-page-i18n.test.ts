import { describe, expect, it } from "vitest";

import {
  KLYX_SIGNUP_PAGE_TRANSLATED_LOCALES,
  getKlyxSignupDictionary,
  hasKlyxSignupPageTranslation,
  resolveKlyxSignupPageLocale,
  translateKlyxSignup,
  type KlyxSignupMessageKey,
} from "../../lib/klyx-signup-page-i18n";

const REQUIRED_KEYS: KlyxSignupMessageKey[] = [
  "invalidForm",
  "captchaRequired",
  "captchaFailed",
  "signupFailed",
  "accountCreated",
  "checkingSession",
  "joinKlyx",
  "headline",
  "description",
  "benefitFree",
  "benefitProfiles",
  "benefitSecure",
  "createSpace",
  "beta",
  "startTitle",
  "startSubtitle",
  "universalAccount",
  "universalAccountDescription",
  "createAccount",
  "namePlaceholder",
  "emailPlaceholder",
  "passwordPlaceholder",
  "hidePassword",
  "showPassword",
  "creating",
  "alreadyRegistered",
  "signIn",
];

describe("KLYX universal signup page i18n", () => {
  it("keeps every certified signup dictionary complete", () => {
    for (const locale of KLYX_SIGNUP_PAGE_TRANSLATED_LOCALES) {
      const dictionary = getKlyxSignupDictionary(locale);
      for (const key of REQUIRED_KEYS) {
        expect(dictionary[key]?.trim(), `${locale} is missing ${key}`).toBeTruthy();
      }
    }
  });

  it("ships translated account and multi-profile copy", () => {
    expect(translateKlyxSignup("fr", "benefitProfiles")).toBe(
      "Un compte principal, plusieurs profils"
    );
    expect(translateKlyxSignup("en", "benefitProfiles")).toBe(
      "One main account, multiple profiles"
    );
    expect(translateKlyxSignup("nl", "benefitProfiles")).toBe(
      "Eén hoofdaccount, meerdere profielen"
    );
    expect(translateKlyxSignup("de", "benefitProfiles")).toBe(
      "Ein Hauptkonto, mehrere Profile"
    );
    expect(translateKlyxSignup("es", "benefitProfiles")).toBe(
      "Una cuenta principal, varios perfiles"
    );
    expect(translateKlyxSignup("en", "createAccount")).toBe("Create my KLYX account");
  });

  it("does not keep dead marketplace role-selection keys in the signup dictionary", () => {
    const source = getKlyxSignupDictionary("fr");
    for (const key of Object.keys(source)) {
      expect(key).not.toMatch(/provider|client|role/i);
    }

    expect(source.benefitProfiles).not.toMatch(/client|prestataire|provider|Kunde|Anbieter/i);
    expect(source.universalAccountDescription).toContain(
      "différents domaines sans changer de compte"
    );
  });

  it("certifies Spanish signup while keeping unsupported locales on the explicit French fallback", () => {
    expect(hasKlyxSignupPageTranslation("es")).toBe(true);
    expect(resolveKlyxSignupPageLocale("es")).toBe("es");
    expect(translateKlyxSignup("es", "signIn")).toBe("Iniciar sesión");

    expect(hasKlyxSignupPageTranslation("it")).toBe(false);
    expect(resolveKlyxSignupPageLocale("it")).toBe("fr");
    expect(translateKlyxSignup("it", "signIn")).toBe("Se connecter");
  });
});
