import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function read(relativePath: string) {
  return fs.readFileSync(path.join(process.cwd(), relativePath), "utf8");
}

const signupPage = read("app/signup/page.tsx");
const signupI18n = read("lib/klyx-signup-page-i18n.ts");

describe("KLYX universal signup page-i18n integration", () => {
  it("wires signup copy and validation feedback to the active locale", () => {
    expect(signupPage).toContain('from "@/app/components/KlyxLocaleProvider"');
    expect(signupPage).toContain('from "@/lib/klyx-signup-page-i18n"');
    expect(signupPage).toContain("const { locale } = useKlyxLocale()");
    expect(signupPage).toContain("translateKlyxSignup(locale, key)");
    expect(signupPage).toContain('t("invalidForm")');
    expect(signupPage).toContain('t("captchaRequired")');
    expect(signupPage).toContain('t("captchaFailed")');
    expect(signupPage).toContain('t("accountCreated")');
    expect(signupPage).toContain('t("createAccount")');
  });

  it("keeps signup page coverage explicit and fail-closed", () => {
    expect(signupI18n).toContain('KLYX_SIGNUP_PAGE_TRANSLATED_LOCALES = ["fr", "en", "nl", "de", "es"]');
    expect(signupI18n).toContain('es: {');
    expect(signupI18n).toContain('startTitle: "Empieza con KLYX"');
    expect(signupI18n).toContain(': "fr"');
    expect(signupI18n).toContain("hasKlyxSignupPageTranslation");
  });

  it("creates one universal account and preserves onboarding and captcha boundaries", () => {
    expect(signupPage).toContain("KLYX_SIGNUP_UNIVERSAL_14_02");
    expect(signupPage).not.toContain("KLYX_SIGNUP_ROLE_CONTINUITY_14_02");
    expect(signupPage).not.toContain('params.get("type")');
    expect(signupPage).toContain('account_type: "client"');
    expect(signupPage).toContain("Legacy schema compatibility only");
    expect(signupPage).toContain("/onboarding");
    expect(signupPage).toContain('action="signup"');
    expect(signupPage).not.toContain("Créer mon espace prestataire");
    expect(signupPage).not.toContain("Créer mon compte client");
  });
});
