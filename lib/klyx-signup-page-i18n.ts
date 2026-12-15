import type { KlyxLocale } from "./klyx-i18n";

export const KLYX_SIGNUP_PAGE_TRANSLATED_LOCALES = ["fr", "en", "nl", "de", "es"] as const;
type KlyxSignupPageLocale = (typeof KLYX_SIGNUP_PAGE_TRANSLATED_LOCALES)[number];

export type KlyxSignupMessageKey =
  | "invalidForm"
  | "captchaRequired"
  | "captchaFailed"
  | "signupFailed"
  | "accountCreated"
  | "checkingSession"
  | "joinKlyx"
  | "headline"
  | "description"
  | "benefitFree"
  | "benefitProfiles"
  | "benefitSecure"
  | "createSpace"
  | "beta"
  | "startTitle"
  | "startSubtitle"
  | "universalAccount"
  | "universalAccountDescription"
  | "createAccount"
  | "namePlaceholder"
  | "emailPlaceholder"
  | "passwordPlaceholder"
  | "hidePassword"
  | "showPassword"
  | "creating"
  | "alreadyRegistered"
  | "signIn";

const SIGNUP_MESSAGES: Record<KlyxSignupPageLocale, Record<KlyxSignupMessageKey, string>> = {
  fr: {
    invalidForm: "Renseigne ton nom, ton e-mail et un mot de passe d’au moins 8 caractères.",
    captchaRequired: "Valide d’abord la vérification anti-robot.",
    captchaFailed: "La vérification anti-robot a expiré ou a échoué. Réessaie.",
    signupFailed: "Impossible de créer le compte.",
    accountCreated: "Compte créé. Consulte ton e-mail pour confirmer ton inscription.",
    checkingSession: "Vérification de la session",
    joinKlyx: "Rejoindre KLYX",
    headline: "Un assistant pour accomplir tes tâches.",
    description: "Un seul compte pour organiser, comparer, préparer et réaliser tes objectifs avec KLYX.",
    benefitFree: "Inscription gratuite",
    benefitProfiles: "Un compte principal, plusieurs profils",
    benefitSecure: "Accès et données protégés",
    createSpace: "Créer ton compte",
    beta: "Beta",
    startTitle: "Commencer avec KLYX",
    startSubtitle: "Cela ne prend que quelques instants.",
    universalAccount: "Un compte universel",
    universalAccountDescription: "KLYX sélectionne les outils adaptés à tes objectifs. Tu peux évoluer entre différents domaines sans changer de compte.",
    createAccount: "Créer mon compte KLYX",
    namePlaceholder: "Nom complet",
    emailPlaceholder: "Adresse e-mail",
    passwordPlaceholder: "Mot de passe — 8 caractères minimum",
    hidePassword: "Masquer le mot de passe",
    showPassword: "Afficher le mot de passe",
    creating: "Création...",
    alreadyRegistered: "Déjà inscrit ?",
    signIn: "Se connecter",
  },
  en: {
    invalidForm: "Enter your name, email address and a password of at least 8 characters.",
    captchaRequired: "Complete the anti-bot verification first.",
    captchaFailed: "The anti-bot verification expired or failed. Try again.",
    signupFailed: "Unable to create the account.",
    accountCreated: "Account created. Check your email to confirm your registration.",
    checkingSession: "Checking session",
    joinKlyx: "Join KLYX",
    headline: "One assistant for your everyday tasks.",
    description: "Use one account to organize, compare, prepare and complete your goals with KLYX.",
    benefitFree: "Free registration",
    benefitProfiles: "One main account, multiple profiles",
    benefitSecure: "Protected access and data",
    createSpace: "Create your account",
    beta: "Beta",
    startTitle: "Get started with KLYX",
    startSubtitle: "It only takes a few moments.",
    universalAccount: "One universal account",
    universalAccountDescription: "KLYX selects the tools suited to your goals. You can move between different areas without changing accounts.",
    createAccount: "Create my KLYX account",
    namePlaceholder: "Full name",
    emailPlaceholder: "Email address",
    passwordPlaceholder: "Password — 8 characters minimum",
    hidePassword: "Hide password",
    showPassword: "Show password",
    creating: "Creating...",
    alreadyRegistered: "Already registered?",
    signIn: "Sign in",
  },
  nl: {
    invalidForm: "Vul je naam, e-mailadres en een wachtwoord van minstens 8 tekens in.",
    captchaRequired: "Voltooi eerst de anti-robotcontrole.",
    captchaFailed: "De anti-robotcontrole is verlopen of mislukt. Probeer opnieuw.",
    signupFailed: "Het account kon niet worden aangemaakt.",
    accountCreated: "Account aangemaakt. Controleer je e-mail om je registratie te bevestigen.",
    checkingSession: "Sessie controleren",
    joinKlyx: "Word lid van KLYX",
    headline: "Eén assistent voor je dagelijkse taken.",
    description: "Gebruik één account om je doelen met KLYX te organiseren, vergelijken, voorbereiden en uitvoeren.",
    benefitFree: "Gratis registratie",
    benefitProfiles: "Eén hoofdaccount, meerdere profielen",
    benefitSecure: "Beveiligde toegang en gegevens",
    createSpace: "Maak je account aan",
    beta: "Beta",
    startTitle: "Start met KLYX",
    startSubtitle: "Het duurt maar enkele ogenblikken.",
    universalAccount: "Eén universeel account",
    universalAccountDescription: "KLYX kiest de hulpmiddelen die bij je doelen passen. Je kunt verschillende domeinen gebruiken zonder van account te wisselen.",
    createAccount: "Mijn KLYX-account aanmaken",
    namePlaceholder: "Volledige naam",
    emailPlaceholder: "E-mailadres",
    passwordPlaceholder: "Wachtwoord — minstens 8 tekens",
    hidePassword: "Wachtwoord verbergen",
    showPassword: "Wachtwoord tonen",
    creating: "Aanmaken...",
    alreadyRegistered: "Al geregistreerd?",
    signIn: "Aanmelden",
  },
  de: {
    invalidForm: "Gib deinen Namen, deine E-Mail-Adresse und ein Passwort mit mindestens 8 Zeichen ein.",
    captchaRequired: "Schließe zuerst die Anti-Bot-Prüfung ab.",
    captchaFailed: "Die Anti-Bot-Prüfung ist abgelaufen oder fehlgeschlagen. Versuche es erneut.",
    signupFailed: "Das Konto konnte nicht erstellt werden.",
    accountCreated: "Konto erstellt. Prüfe deine E-Mails, um die Registrierung zu bestätigen.",
    checkingSession: "Sitzung wird geprüft",
    joinKlyx: "KLYX beitreten",
    headline: "Ein Assistent für deine täglichen Aufgaben.",
    description: "Organisiere, vergleiche, bereite vor und erledige deine Ziele mit einem einzigen KLYX-Konto.",
    benefitFree: "Kostenlose Registrierung",
    benefitProfiles: "Ein Hauptkonto, mehrere Profile",
    benefitSecure: "Geschützter Zugang und Daten",
    createSpace: "Konto erstellen",
    beta: "Beta",
    startTitle: "Mit KLYX starten",
    startSubtitle: "Es dauert nur wenige Augenblicke.",
    universalAccount: "Ein universelles Konto",
    universalAccountDescription: "KLYX wählt passende Werkzeuge für deine Ziele. Du kannst verschiedene Bereiche nutzen, ohne das Konto zu wechseln.",
    createAccount: "Mein KLYX-Konto erstellen",
    namePlaceholder: "Vollständiger Name",
    emailPlaceholder: "E-Mail-Adresse",
    passwordPlaceholder: "Passwort — mindestens 8 Zeichen",
    hidePassword: "Passwort ausblenden",
    showPassword: "Passwort anzeigen",
    creating: "Wird erstellt...",
    alreadyRegistered: "Bereits registriert?",
    signIn: "Anmelden",
  },
  es: {
    invalidForm: "Introduce tu nombre, correo electrónico y una contraseña de al menos 8 caracteres.",
    captchaRequired: "Completa primero la verificación antirobot.",
    captchaFailed: "La verificación antirobot ha caducado o ha fallado. Inténtalo de nuevo.",
    signupFailed: "No se ha podido crear la cuenta.",
    accountCreated: "Cuenta creada. Revisa tu correo electrónico para confirmar tu registro.",
    checkingSession: "Comprobando la sesión",
    joinKlyx: "Únete a KLYX",
    headline: "Un asistente para tus tareas diarias.",
    description: "Organiza, compara, prepara y completa tus objetivos con una sola cuenta de KLYX.",
    benefitFree: "Registro gratuito",
    benefitProfiles: "Una cuenta principal, varios perfiles",
    benefitSecure: "Acceso y datos protegidos",
    createSpace: "Crea tu cuenta",
    beta: "Beta",
    startTitle: "Empieza con KLYX",
    startSubtitle: "Solo tardarás unos instantes.",
    universalAccount: "Una cuenta universal",
    universalAccountDescription: "KLYX selecciona las herramientas adecuadas para tus objetivos. Puedes utilizar distintas áreas sin cambiar de cuenta.",
    createAccount: "Crear mi cuenta de KLYX",
    namePlaceholder: "Nombre completo",
    emailPlaceholder: "Correo electrónico",
    passwordPlaceholder: "Contraseña — mínimo 8 caracteres",
    hidePassword: "Ocultar contraseña",
    showPassword: "Mostrar contraseña",
    creating: "Creando...",
    alreadyRegistered: "¿Ya tienes una cuenta?",
    signIn: "Iniciar sesión",
  },
};

export function resolveKlyxSignupPageLocale(locale: KlyxLocale): KlyxSignupPageLocale {
  return (KLYX_SIGNUP_PAGE_TRANSLATED_LOCALES as readonly string[]).includes(locale)
    ? (locale as KlyxSignupPageLocale)
    : "fr";
}

export function hasKlyxSignupPageTranslation(locale: KlyxLocale) {
  return (KLYX_SIGNUP_PAGE_TRANSLATED_LOCALES as readonly string[]).includes(locale);
}

export function translateKlyxSignup(locale: KlyxLocale, key: KlyxSignupMessageKey) {
  return SIGNUP_MESSAGES[resolveKlyxSignupPageLocale(locale)][key];
}

export function getKlyxSignupDictionary(locale: KlyxLocale) {
  return SIGNUP_MESSAGES[resolveKlyxSignupPageLocale(locale)];
}
