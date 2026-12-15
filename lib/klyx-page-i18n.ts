import type { KlyxLocale } from "./klyx-i18n";

export const KLYX_PUBLIC_PAGE_TRANSLATED_LOCALES = ["fr", "en", "nl", "de"] as const;

export type KlyxPublicPageLocale =
  (typeof KLYX_PUBLIC_PAGE_TRANSLATED_LOCALES)[number];

export type KlyxPublicEntryMessageKey =
  | "sessionLoading"
  | "openKlyx"
  | "myProfiles"
  | "login"
  | "start"
  | "client"
  | "clientNeedService"
  | "provider"
  | "providerOfferServices"
  | "alreadyAccount"
  | "signIn";

export const KLYX_PUBLIC_HOME_MESSAGE_KEYS = [
  "install",
  "installKlyx",
  "heroBadge",
  "heroTitle",
  "heroDescription",
  "freeAccount",
  "browserReady",
  "deviceInstallable",
  "assistantLabel",
  "assistantQuestion",
  "assistantExample",
  "searchTitle",
  "searchText",
  "trustTitle",
  "trustText",
  "bookingTitle",
  "bookingText",
  "uniqueTitle",
  "uniqueText",
  "launchServices",
  "serviceBabysitting",
  "serviceCleaning",
  "serviceMoving",
  "serviceHandyman",
  "journeyEyebrow",
  "journeyTitle",
  "journeyIntro",
  "journeyNeedTitle",
  "journeyNeedText",
  "journeyCompareTitle",
  "journeyCompareText",
  "journeyConfirmTitle",
  "journeyConfirmText",
  "journeyTrackTitle",
  "journeyTrackText",
  "safetyTitle",
  "safetyDescription",
  "platformEyebrow",
  "platformTitle",
  "highlightAssistantTitle",
  "highlightAssistantText",
  "highlightProvidersTitle",
  "highlightProvidersText",
  "highlightBookingTitle",
  "highlightBookingText",
  "highlightTrustTitle",
  "highlightTrustText",
  "joinEyebrow",
  "joinTitle",
  "joinDescription",
  "clientLabel",
  "clientTitle",
  "clientDescription",
  "clientBenefitAssistant",
  "clientBenefitCompare",
  "clientBenefitTracking",
  "clientCta",
  "providerLabel",
  "providerTitle",
  "providerDescription",
  "providerBenefitProfile",
  "providerBenefitOpportunities",
  "providerBenefitAssistant",
  "providerCta",
  "roleNote",
  "deviceEyebrow",
  "deviceTitle",
  "deviceDescription",
  "deviceOptions",
  "footerLogin",
  "footerCreateAccount",
  "footerInstall",
  "installInstalled",
  "installIosTitle",
  "installIosInstructions",
  "installAutomatic",
] as const;

export type KlyxPublicHomeMessageKey =
  (typeof KLYX_PUBLIC_HOME_MESSAGE_KEYS)[number];

const PUBLIC_ENTRY_MESSAGES: Record<
  KlyxPublicPageLocale,
  Record<KlyxPublicEntryMessageKey, string>
> = {
  fr: {
    sessionLoading: "Session...",
    openKlyx: "Ouvrir KLYX",
    myProfiles: "Mes profils",
    login: "Connexion",
    start: "Commencer",
    client: "Client",
    clientNeedService: "J’ai besoin d’un service",
    provider: "Prestataire",
    providerOfferServices: "Je veux proposer mes services",
    alreadyAccount: "Tu as déjà un compte ?",
    signIn: "Se connecter",
  },
  en: {
    sessionLoading: "Session...",
    openKlyx: "Open KLYX",
    myProfiles: "My profiles",
    login: "Sign in",
    start: "Get started",
    client: "Client",
    clientNeedService: "I need a service",
    provider: "Provider",
    providerOfferServices: "I want to offer my services",
    alreadyAccount: "Already have an account?",
    signIn: "Sign in",
  },
  nl: {
    sessionLoading: "Sessie...",
    openKlyx: "KLYX openen",
    myProfiles: "Mijn profielen",
    login: "Aanmelden",
    start: "Beginnen",
    client: "Klant",
    clientNeedService: "Ik heb een dienst nodig",
    provider: "Dienstverlener",
    providerOfferServices: "Ik wil mijn diensten aanbieden",
    alreadyAccount: "Heb je al een account?",
    signIn: "Aanmelden",
  },
  de: {
    sessionLoading: "Sitzung...",
    openKlyx: "KLYX öffnen",
    myProfiles: "Meine Profile",
    login: "Anmelden",
    start: "Loslegen",
    client: "Kunde",
    clientNeedService: "Ich brauche eine Dienstleistung",
    provider: "Anbieter",
    providerOfferServices: "Ich möchte meine Dienste anbieten",
    alreadyAccount: "Du hast bereits ein Konto?",
    signIn: "Anmelden",
  },
};

const PUBLIC_HOME_MESSAGES: Record<
  KlyxPublicPageLocale,
  Record<KlyxPublicHomeMessageKey, string>
> = {
  fr: {
    install: "Installer",
    installKlyx: "Installer KLYX",
    heroBadge: "Assistant intelligent du quotidien",
    heroTitle: "KLYX transforme tes demandes en missions organisées.",
    heroDescription:
      "Décris ton objectif. KLYX le clarifie, prépare les étapes, sélectionne les outils adaptés et vérifie les résultats avec ton accord.",
    freeAccount: "Un compte pour toutes tes missions",
    browserReady: "Utilisable dans le navigateur",
    deviceInstallable: "Installable sur appareil compatible",
    assistantLabel: "KLYX Assistant",
    assistantQuestion: "Que veux-tu accomplir aujourd’hui ?",
    assistantExample:
      "« Compare trois ordinateurs portables, trouve les offres pertinentes et prépare un tableau de comparaison. »",
    searchTitle: "Recherche et comparaison",
    searchText: "Réunit les informations et les options utiles pour prendre une décision.",
    trustTitle: "Contrôle et confiance",
    trustText: "Les autorisations sont respectées et les résultats doivent être vérifiés.",
    bookingTitle: "Actions encadrées",
    bookingText: "Une réservation, un paiement ou une démarche engageante attend toujours ta confirmation.",
    uniqueTitle: "Un assistant, plusieurs capacités",
    uniqueText: "Les services du quotidien deviennent un outil parmi d’autres, jamais le centre de KLYX.",
    launchServices: "Services de lancement",
    serviceBabysitting: "Comparer un achat",
    serviceCleaning: "Préparer un document",
    serviceMoving: "Organiser un projet",
    serviceHandyman: "Coordonner un service",
    journeyEyebrow: "Comment KLYX agit",
    journeyTitle: "De ta demande à un résultat vérifié.",
    journeyIntro:
      "Une conversation centrale pour comprendre ton objectif, organiser le travail et reprendre une mission à tout moment.",
    journeyNeedTitle: "Comprendre",
    journeyNeedText: "KLYX clarifie le résultat attendu, le contexte et tes contraintes.",
    journeyCompareTitle: "Planifier",
    journeyCompareText:
      "Il construit un plan et sélectionne les capacités adaptées.",
    journeyConfirmTitle: "Exécuter",
    journeyConfirmText:
      "Il réalise les étapes autorisées et te demande ton accord avant les actions sensibles.",
    journeyTrackTitle: "Vérifier",
    journeyTrackText:
      "Il contrôle le résultat, conserve les éléments utiles et permet de reprendre la mission.",
    safetyTitle: "Tu gardes le contrôle",
    safetyDescription:
      "KLYX peut préparer et exécuter des étapes autorisées. Aucun paiement, réservation, publication ou engagement sensible ne part sans confirmation explicite.",
    platformEyebrow: "Une seule interface",
    platformTitle: "Moins d’applications. Plus de tâches accomplies.",
    highlightAssistantTitle: "Un assistant qui agit",
    highlightAssistantText:
      "KLYX t’aide à trouver, organiser et suivre les services dont tu as besoin.",
    highlightProvidersTitle: "Des prestataires adaptés",
    highlightProvidersText:
      "Recherche par besoin, zone, disponibilité et critères de confiance.",
    highlightBookingTitle: "Réservation centralisée",
    highlightBookingText:
      "Devis, réservation, messages, suivi et paiement dans une même expérience.",
    highlightTrustTitle: "Confiance intégrée",
    highlightTrustText:
      "Vérifications, preuves de compétences, avis et règles de sécurité KLYX.",
    joinEyebrow: "Commencer avec KLYX",
    joinTitle: "Ton assistant pour les tâches du quotidien.",
    joinDescription:
      "Un seul compte principal, plusieurs profils si nécessaire, et des capacités choisies selon ton objectif. Les anciens services restent des outils secondaires.",
    clientLabel: "Je suis client",
    clientTitle: "Un compte pour toutes tes missions",
    clientDescription:
      "Utilise le même assistant pour comparer, organiser, préparer des documents, coordonner des services et suivre tes missions.",
    clientBenefitAssistant: "Compréhension de ton objectif",
    clientBenefitCompare: "Plan et outils adaptés",
    clientBenefitTracking: "Résultats et reprise au même endroit",
    clientCta: "Créer mon compte client",
    providerLabel: "Je suis prestataire",
    providerTitle: "Je veux proposer mes services",
    providerDescription:
      "Présente ton activité, découvre les opportunités compatibles, prépare tes offres avec KLYX et suis tes missions.",
    providerBenefitProfile: "Profil professionnel et services configurables",
    providerBenefitOpportunities: "Opportunités selon ton activité",
    providerBenefitAssistant: "Assistant prestataire et suivi des missions",
    providerCta: "Créer mon espace prestataire",
    roleNote:
      "L’inscription est gratuite. Le rôle choisi prépare simplement ton espace KLYX : client et prestataire gardent des parcours séparés.",
    deviceEyebrow: "KLYX sur ton appareil",
    deviceTitle:
      "Utilise KLYX dans le navigateur ou installe-le comme une application.",
    deviceDescription:
      "Aucun téléchargement obligatoire. Sur les appareils compatibles, KLYX peut être ajouté à ton écran d’accueil et s’ouvrir en mode application.",
    deviceOptions: "Voir les options d’installation",
    footerLogin: "Connexion",
    footerCreateAccount: "Créer un compte",
    footerInstall: "Installer KLYX",
    installInstalled: "KLYX est installé sur cet appareil",
    installIosTitle: "Installation sur iPhone ou iPad",
    installIosInstructions:
      "Dans Safari, touche le bouton Partager, puis « Sur l’écran d’accueil ».",
    installAutomatic:
      "L’installation sera proposée automatiquement par ton navigateur dès que toutes les conditions sont réunies.",
  },
  en: {
    install: "Install",
    installKlyx: "Install KLYX",
    heroBadge: "Your intelligent everyday assistant",
    heroTitle: "KLYX turns requests into organized missions.",
    heroDescription:
      "Describe your goal. KLYX clarifies it, prepares the steps, selects suitable tools and verifies results with your authorization.",
    freeAccount: "One account for all your missions",
    browserReady: "Works in your browser",
    deviceInstallable: "Installable on a compatible device",
    assistantLabel: "KLYX Assistant",
    assistantQuestion: "What do you want to get done today?",
    assistantExample:
      "“Compare three laptops, find relevant offers and prepare a comparison table.”",
    searchTitle: "Research and comparison",
    searchText: "Brings together useful information and options to support a decision.",
    trustTitle: "Control and trust",
    trustText: "Permissions are respected and results must be verified.",
    bookingTitle: "Controlled actions",
    bookingText: "A booking, payment or consequential procedure always waits for your confirmation.",
    uniqueTitle: "One assistant, many capabilities",
    uniqueText: "Everyday services become one tool among many, never the center of KLYX.",
    launchServices: "Launch services",
    serviceBabysitting: "Compare a purchase",
    serviceCleaning: "Prepare a document",
    serviceMoving: "Organize a project",
    serviceHandyman: "Coordinate a service",
    journeyEyebrow: "How KLYX acts",
    journeyTitle: "From your request to a verified result.",
    journeyIntro:
      "One central conversation to understand your goal, organize the work and resume a mission at any time.",
    journeyNeedTitle: "Understand",
    journeyNeedText: "KLYX clarifies the desired outcome, context and constraints.",
    journeyCompareTitle: "Plan",
    journeyCompareText:
      "It builds a plan and selects suitable capabilities.",
    journeyConfirmTitle: "Execute",
    journeyConfirmText:
      "It performs authorized steps and asks before sensitive actions.",
    journeyTrackTitle: "Verify",
    journeyTrackText:
      "It checks the result, keeps useful evidence and lets you resume the mission.",
    safetyTitle: "You stay in control",
    safetyDescription:
      "KLYX can prepare and execute authorized steps. No payment, booking, publication or sensitive commitment proceeds without explicit confirmation.",
    platformEyebrow: "One interface",
    platformTitle: "Fewer apps. More tasks completed.",
    highlightAssistantTitle: "An assistant that acts",
    highlightAssistantText:
      "KLYX helps you find, organize and track the services you need.",
    highlightProvidersTitle: "Providers that fit",
    highlightProvidersText:
      "Search by need, area, availability and trust criteria.",
    highlightBookingTitle: "Centralized booking",
    highlightBookingText:
      "Quotes, booking, messages, tracking and payment in one experience.",
    highlightTrustTitle: "Built-in trust",
    highlightTrustText:
      "Checks, proof of skills, reviews and KLYX safety rules.",
    joinEyebrow: "Get started with KLYX",
    joinTitle: "Your assistant for everyday tasks.",
    joinDescription:
      "One main account, multiple profiles when needed, and capabilities selected for your goal. Existing services remain secondary tools.",
    clientLabel: "I am a client",
    clientTitle: "One account for all your missions",
    clientDescription:
      "Use the same assistant to compare, organize, prepare documents, coordinate services and track your missions.",
    clientBenefitAssistant: "Understands your goal",
    clientBenefitCompare: "Suitable plan and tools",
    clientBenefitTracking: "Results and resume in one place",
    clientCta: "Create my client account",
    providerLabel: "I am a provider",
    providerTitle: "I want to offer my services",
    providerDescription:
      "Present your activity, discover matching opportunities, prepare your offers with KLYX and track your missions.",
    providerBenefitProfile: "Professional profile and configurable services",
    providerBenefitOpportunities: "Opportunities matching your activity",
    providerBenefitAssistant: "Provider assistant and mission tracking",
    providerCta: "Create my provider space",
    roleNote:
      "Registration is free. The role you choose simply prepares your KLYX space: client and provider paths remain separate.",
    deviceEyebrow: "KLYX on your device",
    deviceTitle: "Use KLYX in your browser or install it like an app.",
    deviceDescription:
      "No download is required. On compatible devices, KLYX can be added to your home screen and opened in app mode.",
    deviceOptions: "View installation options",
    footerLogin: "Sign in",
    footerCreateAccount: "Create an account",
    footerInstall: "Install KLYX",
    installInstalled: "KLYX is installed on this device",
    installIosTitle: "Install on iPhone or iPad",
    installIosInstructions:
      "In Safari, tap Share, then “Add to Home Screen”.",
    installAutomatic:
      "Your browser will offer installation automatically once all requirements are met.",
  },
  nl: {
    install: "Installeren",
    installKlyx: "KLYX installeren",
    heroBadge: "Je intelligente dagelijkse assistent",
    heroTitle: "KLYX zet verzoeken om in georganiseerde missies.",
    heroDescription:
      "Beschrijf je doel. KLYX verduidelijkt het, bereidt de stappen voor, selecteert geschikte hulpmiddelen en controleert de resultaten met jouw toestemming.",
    freeAccount: "Eén account voor al je missies",
    browserReady: "Te gebruiken in je browser",
    deviceInstallable: "Installeerbaar op een compatibel apparaat",
    assistantLabel: "KLYX Assistant",
    assistantQuestion: "Wat wil je vandaag gedaan krijgen?",
    assistantExample:
      "‘Vergelijk drie laptops, zoek relevante aanbiedingen en maak een vergelijkingstabel.’",
    searchTitle: "Onderzoek en vergelijking",
    searchText: "Brengt nuttige informatie en opties samen om een beslissing te nemen.",
    trustTitle: "Controle en vertrouwen",
    trustText: "Toestemmingen worden gerespecteerd en resultaten moeten worden gecontroleerd.",
    bookingTitle: "Gecontroleerde acties",
    bookingText: "Een boeking, betaling of ingrijpende procedure wacht altijd op jouw bevestiging.",
    uniqueTitle: "Eén assistent, meerdere mogelijkheden",
    uniqueText: "Dagelijkse diensten worden één hulpmiddel naast vele andere, nooit het middelpunt van KLYX.",
    launchServices: "Diensten bij de lancering",
    serviceBabysitting: "Een aankoop vergelijken",
    serviceCleaning: "Een document voorbereiden",
    serviceMoving: "Een project organiseren",
    serviceHandyman: "Een dienst coördineren",
    journeyEyebrow: "Hoe KLYX handelt",
    journeyTitle: "Van je verzoek naar een gecontroleerd resultaat.",
    journeyIntro:
      "Eén centraal gesprek om je doel te begrijpen, het werk te organiseren en een missie op elk moment te hervatten.",
    journeyNeedTitle: "Begrijpen",
    journeyNeedText: "KLYX verduidelijkt het gewenste resultaat, de context en je beperkingen.",
    journeyCompareTitle: "Plannen",
    journeyCompareText:
      "Het maakt een plan en selecteert geschikte mogelijkheden.",
    journeyConfirmTitle: "Uitvoeren",
    journeyConfirmText:
      "Het voert toegestane stappen uit en vraagt toestemming vóór gevoelige acties.",
    journeyTrackTitle: "Controleren",
    journeyTrackText:
      "Het controleert het resultaat, bewaart nuttig bewijs en laat je de missie hervatten.",
    safetyTitle: "Jij houdt de controle",
    safetyDescription:
      "KLYX kan toegestane stappen voorbereiden en uitvoeren. Een betaling, boeking, publicatie of gevoelige verplichting gebeurt nooit zonder uitdrukkelijke bevestiging.",
    platformEyebrow: "Eén interface",
    platformTitle: "Minder apps. Meer taken afgerond.",
    highlightAssistantTitle: "Een assistent die handelt",
    highlightAssistantText:
      "KLYX helpt je de diensten die je nodig hebt te vinden, organiseren en volgen.",
    highlightProvidersTitle: "Passende dienstverleners",
    highlightProvidersText:
      "Zoek op behoefte, regio, beschikbaarheid en vertrouwenscriteria.",
    highlightBookingTitle: "Centrale boeking",
    highlightBookingText:
      "Offertes, boeking, berichten, opvolging en betaling in één ervaring.",
    highlightTrustTitle: "Ingebouwd vertrouwen",
    highlightTrustText:
      "Controles, bewijs van vaardigheden, beoordelingen en KLYX-veiligheidsregels.",
    joinEyebrow: "Begin met KLYX",
    joinTitle: "Je assistent voor dagelijkse taken.",
    joinDescription:
      "Eén hoofdaccount, meerdere profielen indien nodig en mogelijkheden die bij je doel passen. Bestaande diensten blijven secundaire hulpmiddelen.",
    clientLabel: "Ik ben klant",
    clientTitle: "Eén account voor al je missies",
    clientDescription:
      "Gebruik dezelfde assistent om te vergelijken, organiseren, documenten voor te bereiden, diensten te coördineren en missies te volgen.",
    clientBenefitAssistant: "Begrijpt je doel",
    clientBenefitCompare: "Passend plan en hulpmiddelen",
    clientBenefitTracking: "Resultaten en hervatten op één plek",
    clientCta: "Mijn klantaccount aanmaken",
    providerLabel: "Ik ben dienstverlener",
    providerTitle: "Ik wil mijn diensten aanbieden",
    providerDescription:
      "Stel je activiteit voor, ontdek passende kansen, bereid je offertes met KLYX voor en volg je missies.",
    providerBenefitProfile: "Professioneel profiel en configureerbare diensten",
    providerBenefitOpportunities: "Kansen die bij je activiteit passen",
    providerBenefitAssistant: "Assistent voor dienstverleners en missie-opvolging",
    providerCta: "Mijn dienstverlenersruimte aanmaken",
    roleNote:
      "Registratie is gratis. De gekozen rol bereidt alleen je KLYX-ruimte voor: klant- en dienstverlenerstrajecten blijven gescheiden.",
    deviceEyebrow: "KLYX op je apparaat",
    deviceTitle: "Gebruik KLYX in je browser of installeer het als een app.",
    deviceDescription:
      "Downloaden is niet verplicht. Op compatibele apparaten kan KLYX aan je beginscherm worden toegevoegd en in appmodus worden geopend.",
    deviceOptions: "Installatieopties bekijken",
    footerLogin: "Aanmelden",
    footerCreateAccount: "Account aanmaken",
    footerInstall: "KLYX installeren",
    installInstalled: "KLYX is op dit apparaat geïnstalleerd",
    installIosTitle: "Installeren op iPhone of iPad",
    installIosInstructions:
      "Tik in Safari op Delen en vervolgens op ‘Zet op beginscherm’.",
    installAutomatic:
      "Je browser zal de installatie automatisch voorstellen zodra aan alle voorwaarden is voldaan.",
  },
  de: {
    install: "Installieren",
    installKlyx: "KLYX installieren",
    heroBadge: "Dein intelligenter Alltagsassistent",
    heroTitle: "KLYX verwandelt Anfragen in organisierte Missionen.",
    heroDescription:
      "Beschreibe dein Ziel. KLYX klärt es, bereitet die Schritte vor, wählt geeignete Werkzeuge aus und überprüft Ergebnisse mit deiner Zustimmung.",
    freeAccount: "Ein Konto für alle deine Missionen",
    browserReady: "Im Browser nutzbar",
    deviceInstallable: "Auf kompatiblen Geräten installierbar",
    assistantLabel: "KLYX Assistant",
    assistantQuestion: "Was möchtest du heute erledigen?",
    assistantExample:
      "„Vergleiche drei Laptops, finde passende Angebote und erstelle eine Vergleichstabelle.“",
    searchTitle: "Recherche und Vergleich",
    searchText: "Bündelt nützliche Informationen und Optionen für eine fundierte Entscheidung.",
    trustTitle: "Kontrolle und Vertrauen",
    trustText: "Berechtigungen werden beachtet und Ergebnisse müssen überprüft werden.",
    bookingTitle: "Kontrollierte Aktionen",
    bookingText: "Eine Buchung, Zahlung oder verbindliche Handlung wartet immer auf deine Bestätigung.",
    uniqueTitle: "Ein Assistent, viele Möglichkeiten",
    uniqueText: "Alltagsservices werden zu einem Werkzeug unter vielen, nicht zum Mittelpunkt von KLYX.",
    launchServices: "Services zum Start",
    serviceBabysitting: "Einen Kauf vergleichen",
    serviceCleaning: "Ein Dokument vorbereiten",
    serviceMoving: "Ein Projekt organisieren",
    serviceHandyman: "Einen Service koordinieren",
    journeyEyebrow: "So handelt KLYX",
    journeyTitle: "Von deiner Anfrage zum überprüften Ergebnis.",
    journeyIntro:
      "Ein zentrales Gespräch, um dein Ziel zu verstehen, die Arbeit zu organisieren und eine Mission jederzeit fortzusetzen.",
    journeyNeedTitle: "Verstehen",
    journeyNeedText: "KLYX klärt das gewünschte Ergebnis, den Kontext und deine Einschränkungen.",
    journeyCompareTitle: "Planen",
    journeyCompareText:
      "Es erstellt einen Plan und wählt geeignete Fähigkeiten aus.",
    journeyConfirmTitle: "Ausführen",
    journeyConfirmText:
      "Es führt erlaubte Schritte aus und fragt vor sensiblen Aktionen nach.",
    journeyTrackTitle: "Überprüfen",
    journeyTrackText:
      "Es prüft das Ergebnis, bewahrt nützliche Nachweise auf und ermöglicht die Fortsetzung.",
    safetyTitle: "Du behältst die Kontrolle",
    safetyDescription:
      "KLYX kann erlaubte Schritte vorbereiten und ausführen. Zahlungen, Buchungen, Veröffentlichungen oder sensible Verpflichtungen erfolgen nie ohne ausdrückliche Bestätigung.",
    platformEyebrow: "Eine Oberfläche",
    platformTitle: "Weniger Apps. Mehr erledigte Aufgaben.",
    highlightAssistantTitle: "Ein Assistent, der handelt",
    highlightAssistantText:
      "KLYX hilft dir, benötigte Services zu finden, zu organisieren und zu verfolgen.",
    highlightProvidersTitle: "Passende Anbieter",
    highlightProvidersText:
      "Suche nach Bedarf, Gebiet, Verfügbarkeit und Vertrauenskriterien.",
    highlightBookingTitle: "Zentrale Buchung",
    highlightBookingText:
      "Angebote, Buchung, Nachrichten, Verfolgung und Zahlung in einem Erlebnis.",
    highlightTrustTitle: "Integriertes Vertrauen",
    highlightTrustText:
      "Prüfungen, Kompetenznachweise, Bewertungen und KLYX-Sicherheitsregeln.",
    joinEyebrow: "Mit KLYX beginnen",
    joinTitle: "Dein Assistent für alltägliche Aufgaben.",
    joinDescription:
      "Ein Hauptkonto, bei Bedarf mehrere Profile und Fähigkeiten passend zu deinem Ziel. Bestehende Dienste bleiben sekundäre Werkzeuge.",
    clientLabel: "Ich bin Kunde",
    clientTitle: "Ein Konto für alle deine Missionen",
    clientDescription:
      "Nutze denselben Assistenten zum Vergleichen, Organisieren, Vorbereiten von Dokumenten, Koordinieren von Services und Verfolgen deiner Missionen.",
    clientBenefitAssistant: "Versteht dein Ziel",
    clientBenefitCompare: "Passender Plan und Werkzeuge",
    clientBenefitTracking: "Ergebnisse und Fortsetzung an einem Ort",
    clientCta: "Mein Kundenkonto erstellen",
    providerLabel: "Ich bin Anbieter",
    providerTitle: "Ich möchte meine Dienste anbieten",
    providerDescription:
      "Stelle deine Tätigkeit vor, entdecke passende Chancen, bereite deine Angebote mit KLYX vor und verfolge deine Aufträge.",
    providerBenefitProfile: "Professionelles Profil und konfigurierbare Services",
    providerBenefitOpportunities: "Chancen passend zu deiner Tätigkeit",
    providerBenefitAssistant: "Anbieter-Assistent und Auftragsverfolgung",
    providerCta: "Meinen Anbieterbereich erstellen",
    roleNote:
      "Die Registrierung ist kostenlos. Die gewählte Rolle bereitet nur deinen KLYX-Bereich vor: Kunden- und Anbieterwege bleiben getrennt.",
    deviceEyebrow: "KLYX auf deinem Gerät",
    deviceTitle: "Nutze KLYX im Browser oder installiere es wie eine App.",
    deviceDescription:
      "Ein Download ist nicht erforderlich. Auf kompatiblen Geräten kann KLYX zum Startbildschirm hinzugefügt und im App-Modus geöffnet werden.",
    deviceOptions: "Installationsoptionen ansehen",
    footerLogin: "Anmelden",
    footerCreateAccount: "Konto erstellen",
    footerInstall: "KLYX installieren",
    installInstalled: "KLYX ist auf diesem Gerät installiert",
    installIosTitle: "Auf iPhone oder iPad installieren",
    installIosInstructions:
      "Tippe in Safari auf Teilen und dann auf „Zum Home-Bildschirm“.",
    installAutomatic:
      "Dein Browser bietet die Installation automatisch an, sobald alle Voraussetzungen erfüllt sind.",
  },
};

export function resolveKlyxPublicPageLocale(
  locale: KlyxLocale
): KlyxPublicPageLocale {
  return (KLYX_PUBLIC_PAGE_TRANSLATED_LOCALES as readonly string[]).includes(locale)
    ? (locale as KlyxPublicPageLocale)
    : "fr";
}

export function hasKlyxPublicPageTranslation(locale: KlyxLocale) {
  return (KLYX_PUBLIC_PAGE_TRANSLATED_LOCALES as readonly string[]).includes(locale);
}

export function translateKlyxPublicEntry(
  locale: KlyxLocale,
  key: KlyxPublicEntryMessageKey
) {
  return PUBLIC_ENTRY_MESSAGES[resolveKlyxPublicPageLocale(locale)][key];
}

export function getKlyxPublicEntryDictionary(locale: KlyxLocale) {
  return PUBLIC_ENTRY_MESSAGES[resolveKlyxPublicPageLocale(locale)];
}

export function translateKlyxPublicHome(
  locale: KlyxLocale,
  key: KlyxPublicHomeMessageKey
) {
  return PUBLIC_HOME_MESSAGES[resolveKlyxPublicPageLocale(locale)][key];
}

export function getKlyxPublicHomeDictionary(locale: KlyxLocale) {
  return PUBLIC_HOME_MESSAGES[resolveKlyxPublicPageLocale(locale)];
}
