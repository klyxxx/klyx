import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Inter } from "next/font/google";
import { Suspense } from "react";

import ActiveProfileSync from "@/app/components/ActiveProfileSync";
import FounderAccessBar from "@/app/components/FounderAccessBar";
import KlyxImageGuard from "@/app/components/KlyxImageGuard";
import KlyxLocaleProvider from "@/app/components/KlyxLocaleProvider";
import KlyxProductAnalytics from "@/app/components/KlyxProductAnalytics";
import KlyxSkipLink from "@/app/components/KlyxSkipLink";
import PwaRegistrar from "@/app/components/PwaRegistrar";
import ThemeProvider from "@/app/components/ThemeProvider";
import AssistantShell from "@/app/ui/AssistantShell";
import AppVisualBackground from "@/app/ui/AppVisualBackground";
import { TooltipProvider } from "@/app/ui/tooltip";
import {
  getKlyxLocaleMetadata,
  type KlyxLocale,
} from "@/lib/klyx-i18n";
import { getServerKlyxLocale } from "@/lib/klyx-server-i18n";
import { cn } from "@/lib/utils";

import "./globals.css";
import "./klyx-visual-system.css";
import "./klyx-accessibility.css";
import "./klyx-quality-system.css";
import "./klyx-destination-system.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-sans",
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const appUrl = "https://www.klyx.be";

type SeoCopy = {
  title: string;
  description: string;
  socialDescription: string;
  keywords: string[];
};

const SEO_COPY: Partial<Record<KlyxLocale, SeoCopy>> = {
  fr: {
    title: "KLYX — Assistant IA pour vos tâches quotidiennes",
    description:
      "Décrivez un objectif. KLYX vous aide à le comprendre, l’organiser, mobiliser des outils et vérifier le résultat.",
    socialDescription:
      "Un assistant IA pour organiser vos tâches quotidiennes, préparer des actions et vérifier les résultats.",
    keywords: [
      "assistant IA",
      "tâches quotidiennes",
      "organisation",
      "recherche",
      "comparaison",
      "KLYX",
    ],
  },
  en: {
    title: "KLYX — AI assistant for everyday tasks",
    description:
      "Describe a goal. KLYX helps you understand it, plan the work, use suitable tools and verify the result.",
    socialDescription:
      "An AI assistant to organize daily tasks, prepare actions and verify outcomes.",
    keywords: [
      "AI assistant",
      "everyday tasks",
      "task planning",
      "research",
      "comparison",
      "KLYX",
    ],
  },
  nl: {
    title: "KLYX — AI-assistent voor dagelijkse taken",
    description:
      "Beschrijf een doel. KLYX helpt je het te begrijpen, de stappen te plannen, hulpmiddelen te gebruiken en het resultaat te controleren.",
    socialDescription:
      "Een AI-assistent om dagelijkse taken te organiseren, acties voor te bereiden en resultaten te controleren.",
    keywords: [
      "AI-assistent",
      "dagelijkse taken",
      "taakplanning",
      "onderzoek",
      "vergelijking",
      "KLYX",
    ],
  },
  de: {
    title: "KLYX — KI-Assistent für alltägliche Aufgaben",
    description:
      "Beschreibe ein Ziel. KLYX hilft dir, es zu verstehen, die Schritte zu planen, Werkzeuge einzusetzen und Ergebnisse zu überprüfen.",
    socialDescription:
      "Ein KI-Assistent, der alltägliche Aufgaben organisiert, Aktionen vorbereitet und Ergebnisse überprüft.",
    keywords: [
      "KI-Assistent",
      "Alltagsaufgaben",
      "Aufgabenplanung",
      "Recherche",
      "Vergleich",
      "KLYX",
    ],
  },
};

function getSeoCopy(locale: KlyxLocale): SeoCopy {
  return SEO_COPY[locale] ?? SEO_COPY.en!;
}

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getServerKlyxLocale();
  const localeMetadata = getKlyxLocaleMetadata(locale);
  const copy = getSeoCopy(locale);
  const openGraphLocale = localeMetadata.htmlLang.replace("-", "_");

  return {
    metadataBase: new URL(appUrl),
    title: {
      default: copy.title,
      template: "%s | KLYX",
    },
    description: copy.description,
    applicationName: "KLYX",
    keywords: copy.keywords,
    authors: [{ name: "KLYX" }],
    creator: "KLYX",
    publisher: "KLYX",
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "default",
      title: "KLYX",
    },
    formatDetection: {
      telephone: false,
    },
    icons: {
      icon: [
        {
          url: "/icon.svg",
          type: "image/svg+xml",
        },
        {
          url: "/icons/icon-192.png",
          sizes: "192x192",
          type: "image/png",
        },
        {
          url: "/icons/icon-512.png",
          sizes: "512x512",
          type: "image/png",
        },
      ],
      shortcut: "/icon.svg",
      apple: [
        {
          url: "/icons/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
    },
    openGraph: {
      type: "website",
      locale: openGraphLocale,
      url: appUrl,
      siteName: "KLYX",
      title: copy.title,
      description: copy.socialDescription,
    },
    twitter: {
      card: "summary_large_image",
      title: copy.title,
      description: copy.socialDescription,
    },
    robots: {
      index: true,
      follow: true,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

const themeScript = `
  try {
    const savedTheme =
      localStorage.getItem("klyx_theme") || "light";

    const systemDark =
      window.matchMedia(
        "(prefers-color-scheme: dark)"
      ).matches;

    const dark =
      savedTheme === "dark" ||
      (
        savedTheme === "system" &&
        systemDark
      );

    document.documentElement.classList.toggle(
      "dark",
      dark
    );

    document.documentElement.style.colorScheme =
      dark ? "dark" : "light";
  } catch {}
`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getServerKlyxLocale();
  const localeMetadata = getKlyxLocaleMetadata(locale);

  return (
    <html
      lang={localeMetadata.htmlLang}
      dir={localeMetadata.dir}
      data-klyx-locale={locale}
      suppressHydrationWarning
      className={cn(
        "h-full antialiased",
        geistSans.variable,
        geistMono.variable,
        inter.variable,
        "font-sans"
      )}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: themeScript,
          }}
        />
      </head>

      <body className="min-h-full bg-background text-foreground">
        <KlyxLocaleProvider initialLocale={locale}>
          <KlyxSkipLink />
          <KlyxImageGuard />

          <PwaRegistrar />
          <Suspense fallback={null}>
            <KlyxProductAnalytics />
          </Suspense>
          <ActiveProfileSync />
          <AppVisualBackground />

          <ThemeProvider>
            <TooltipProvider>
              <div className="klyx-app-shell min-h-screen lg:flex">
                <AssistantShell />

                <div className="klyx-app-content min-w-0 flex-1">
                  <FounderAccessBar />
                  <div
                    id="klyx-main-content"
                    tabIndex={-1}
                  >
                    {children}
                  </div>
                </div>
              </div>
            </TooltipProvider>
          </ThemeProvider>
        </KlyxLocaleProvider>
      </body>
    </html>
  );
}
