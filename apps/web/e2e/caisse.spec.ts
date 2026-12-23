import { expect, test } from "@playwright/test";
import { seConnecter } from "./aide.js";

test.use({ locale: "fr-FR" });

test("CoCoCaisse : le gérant enregistre une dépense et clôture la journée", async ({ page }) => {
  await seConnecter(page, "gerant");
  await page.goto("/caisse/depenses");
  await page.getByRole("option", { name: "Ventes en espèces" }).waitFor({ state: "attached" });
  await page.getByLabel("Depuis la caisse").selectOption({ label: "Ventes en espèces" });
  await page.getByLabel("Montant (FCFA)").fill("5000");
  await page.getByLabel("Libellé").fill("Transport");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Mouvement enregistré")).toBeVisible();
  await page.goto("/caisse/soldes");
  await expect(page.getByText("Ventes en espèces")).toBeVisible();
  await page.goto("/caisse/cloture");
  await expect(page.getByRole("heading", { level: 1, name: "Clôture du jour" })).toBeVisible();
});

test("le livreur n'a pas accès aux caisses", async ({ page }) => {
  await seConnecter(page, "livreur");
  await page.goto("/caisse/soldes");
  // Le livreur reste dans son interface de livraison : aucune caisse ne s'affiche.
  await expect(page.getByText("Soldes des caisses")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Livraisons du jour" })).toBeVisible();
});
