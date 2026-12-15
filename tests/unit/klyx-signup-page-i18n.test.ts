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
  "invalidForm", "captchaRequired", "captchaFailed", "signupFailed", "accountCreated",
  "checkingSession", "joinKlyx", "headline", "description", "benefitFree", "benefitRoles",
  "benefitSecure", "createSpace", "beta", "startTitle", "startSubtitle", "client",
  "clientSubtitle", "provider", "providerSubtitle", "selectedProfile", "joinAsProvider",
  "joinAsClient", "providerNext", "clientNext", "profileContinuity", "namePlaceholder",
  "emailPlaceholder", "passwordPlaceholder", "hidePassword", "showPassword", "creating",
  "createProvider", "createClient", "alreadyRegistered", "signIn", "universalAccount", "universalAccountDescription", "createAccount",
];

describe("KLYX signup page i18n", () => {
  it("keeps every certified signup dictionary complete", () => {
    for (const locale of KLYX_SIGNUP_PAGE_TRANSLATED_LOCALES) {
      const dictionary = getKlyxSignupDictionary(locale);
      for (const key of REQUIRED_KEYS) {
        expect(dictionary[key]?.trim(), `${locale} is missing ${key}`).toBeTruthy();
      }
    }
  });

  it("ships real translated signup copy", () => {
    expect(translateKlyxSignup("en", "startTitle")).toBe("Get started with KLYX");
    expect(translateKlyxSignup("en", "createAccount")).toBe("Create my KLYX account");
    expect(translateKlyxSignup("nl", "clientSubtitle")).toBe("Ik zoek een dienst");
    expect(translateKlyxSignup("de", "createClient")).toBe("Mein Kundenkonto erstellen");
    expect(translateKlyxSignup("es", "startTitle")).toBe("Empieza con KLYX");
    expect(translateKlyxSignup("es", "createProvider")).toBe("Crear mi espacio de proveedor");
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
