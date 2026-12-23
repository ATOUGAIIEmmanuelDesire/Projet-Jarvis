import { expect, test } from "@playwright/test";
import { seConnecter } from "./aide.js";

test.use({ locale: "fr-FR" });

test("connexion, navigation par volets et changement de langue", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/connexion/u);
  await expect(page).toHaveTitle(/JARVIS/u);
  await seConnecter(page, "gerant");
  await expect(page.getByRole("heading", { level: 1, name: "Tableau de bord" })).toBeVisible();

  if (isMobile) {
    // Téléphone : barre du bas à quatre volets, les autres sous « Plus ».
    const bas = page.locator(".coque__bas");
    await expect(bas.getByRole("link")).toHaveCount(4);
    await bas.getByRole("link", { name: "Plus" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Plus" })).toBeVisible();
  } else {
    // Ordinateur : barre verticale des volets et barre horizontale des rubriques.
    await expect(page.locator(".coque__volets").getByRole("link", { name: /CoCoGaz/u })).toBeVisible();
    await expect(page.getByRole("link", { name: "Alertes" })).toBeVisible();
  }

  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByText("EN", { exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("le gérant suit les livraisons depuis son espace, sans changer de profil", async ({ page }) => {
  await seConnecter(page, "gerant");
  await page.goto("/livre/tournee");
  await expect(page.getByRole("heading", { level: 1, name: "Livraisons du jour" })).toBeVisible();
  await expect(page.getByRole("article", { name: /CMD0101/u })).toBeVisible();
});

test("le livreur arrive directement sur ses livraisons et n'en sort pas", async ({ page }) => {
  await seConnecter(page, "livreur");
  await expect(page.getByRole("heading", { level: 1, name: "Livraisons du jour" })).toBeVisible();
  await expect(page.getByRole("article", { name: /CMD0101/u })).toBeVisible();
  // Même en forçant une adresse de gestion, le livreur reste dans son interface de livraison.
  await page.goto("/pilot/tableau");
  await expect(page.getByRole("heading", { level: 1, name: "Livraisons du jour" })).toBeVisible();
});
