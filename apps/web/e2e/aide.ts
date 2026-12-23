import { expect, type Page } from "@playwright/test";

/** Connexion avec le faux serveur (profils d'exemple : pdg, gerant, livreur ; mot de passe demo-jarvis). */
export async function seConnecter(page: Page, identifiant: string): Promise<void> {
  if (!page.url().includes("/connexion")) await page.goto("/connexion");
  await page.getByLabel("Identifiant").fill(identifiant);
  await page.getByLabel("Mot de passe").fill("demo-jarvis");
  await page.getByRole("button", { name: "Se connecter" }).click();
  // La connexion est réussie seulement quand on quitte l'écran de connexion.
  await expect(page).not.toHaveURL(/connexion/u);
  await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
}

/** Attend que le service worker contrôle la page, condition pour couper le réseau sans perdre l'appli. */
export async function attendreServiceWorker(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await expect
    .poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 20_000 })
    .toBe(true);
}
