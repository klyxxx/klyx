import {
  expect,
  test,
} from "@playwright/test";

test.describe(
  "KLYX public foundation",
  () => {
    test(
      "homepage presents the KLYX product promise",
      async ({ page }) => {
        const response =
          await page.goto("/");

        expect(
          response?.ok()
        ).toBeTruthy();

        await expect(
          page.getByRole(
            "heading",
            {
              name:
                "Que veux-tu accomplir aujourd’hui ?",
            }
          )
        ).toBeVisible();

        await expect(
          page.getByText(
            "KLYX transforme tes demandes en missions organisées.",
            {
              exact: true,
            }
          )
        ).toBeVisible();

        await expect(
          page.getByText(
            "Comparer un achat",
            {
              exact: true,
            }
          )
        ).toBeVisible();

        await expect(
          page.getByText(
            "Préparer un document",
            {
              exact: true,
            }
          )
        ).toBeVisible();

        await expect(
          page.getByText(
            "Organiser un projet",
            {
              exact: true,
            }
          )
        ).toBeVisible();

        await expect(
          page.getByText(
            "Coordonner un service",
            {
              exact: true,
            }
          )
        ).toBeVisible();
      }
    );

    test(
      "login page exposes the authentication form",
      async ({ page }) => {
        await page.goto(
          "/login"
        );

        await expect(
          page.getByRole(
            "heading",
            {
              name:
                "Connexion à KLYX",
            }
          )
        ).toBeVisible();

        await expect(
          page.getByPlaceholder(
            "vous@exemple.com"
          )
        ).toBeVisible();

        await expect(
          page.getByPlaceholder(
            "Votre mot de passe"
          )
        ).toBeVisible();

        await expect(
          page.getByRole(
            "button",
            {
              name:
                "Se connecter",
            }
          )
        ).toBeVisible();
      }
    );

    test(
      "signup stays universal when legacy provider query is present",
      async ({ page }) => {
        await page.goto(
          "/signup?type=provider"
        );

        await expect(
          page.getByRole(
            "heading",
            {
              name:
                "Commencer avec KLYX",
            }
          )
        ).toBeVisible();

        await expect(
          page.getByText(
            "Un compte universel",
            {
              exact: true,
            }
          )
        ).toBeVisible();

        await expect(
          page.getByText(
            "KLYX sélectionne les outils adaptés à tes objectifs. Tu peux évoluer entre différents domaines sans changer de compte.",
            {
              exact: true,
            }
          )
        ).toBeVisible();

        await expect(
          page.getByRole(
            "button",
            {
              name:
                "Créer mon compte KLYX",
            }
          )
        ).toBeVisible();

        await expect(
          page.getByText(
            "Je rejoins KLYX comme prestataire",
            {
              exact: true,
            }
          )
        ).toHaveCount(0);
      }
    );

    test(
      "anonymous visitor cannot open dashboard",
      async ({ page }) => {
        await page.goto(
          "/dashboard"
        );

        await expect(
          page
        ).toHaveURL(
          /\/login\?redirect=%2Fdashboard/
        );

        await expect(
          page.getByRole(
            "heading",
            {
              name:
                "Connexion à KLYX",
            }
          )
        ).toBeVisible();
      }
    );
  }
);