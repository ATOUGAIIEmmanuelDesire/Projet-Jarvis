import { expect, test } from "@playwright/test";
import { seConnecter } from "./aide.js";

test.use({ locale: "fr-FR" });

test("CoCoMarket : ajouter un article puis le retrouver", async ({ page }) => {
  await seConnecter(page, "gerant");
  await page.goto("/market/articles");
  const fiche = page.getByRole("form", { name: "Nouvel article" });
  await fiche.getByLabel("Article", { exact: true }).fill("Brûleur essai");
  await fiche.getByLabel("Prix (FCFA)").fill("2500");
  await page.getByRole("button", { name: "Ajouter l'article" }).click();
  await expect(page.getByText("Article enregistré.")).toBeVisible();
  await page.getByRole("searchbox").fill("brûleur");
  await expect(page.getByRole("rowheader", { name: /Brûleur essai/u })).toBeVisible();
});

test("CoCoMarket : le PDG retire un droit au gérant, qui consulte sans pouvoir modifier", async ({
  page,
}) => {
  // Le PDG bloque le droit « Articles · modifier » du gérant depuis la fiche compte.
  await seConnecter(page, "pdg");
  await page.goto("/config/utilisateurs");
  const fiche = page.getByRole("article", { name: "Gérant" });
  await fiche.getByRole("button", { name: "Modifier" }).click();
  const ligne = fiche.locator("label", { hasText: "Articles · modifier" });
  await ligne.getByRole("combobox").selectOption("deny");
  await expect(ligne.getByRole("combobox")).toHaveValue("deny");
  await fiche.getByRole("button", { name: "Enregistrer" }).click();
  await expect(fiche.getByText("Compte mis à jour")).toBeVisible();

  // Le gérant consulte toujours les articles, mais ne peut plus rien modifier.
  await page.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("button", { name: "Déconnexion" }).click();
  await expect(page).toHaveURL(/connexion/u);
  await seConnecter(page, "gerant");
  const lienMarket = page.getByRole("link", { name: /CoCoMarket.*Autres articles/u });
  if (await lienMarket.isVisible()) {
    await lienMarket.click();
  } else {
    await page.getByRole("link", { name: "Plus" }).click();
    await page.getByRole("link", { name: /CoCoMarket.*Autres articles/u }).click();
  }
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ajouter l'article" })).toHaveCount(0);
});
