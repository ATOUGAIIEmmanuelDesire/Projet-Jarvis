import { expect, test } from "@playwright/test";
import { attendreServiceWorker, seConnecter } from "./aide.js";

test.use({ locale: "fr-FR" });

test("vente hors ligne après rechargement PWA : la vraie saisie attend puis se synchronise", async ({
  page,
  context,
}) => {
  await seConnecter(page, "gerant");
  await page.goto("/vente/nouvelle");
  await attendreServiceWorker(page);
  await expect(page.getByRole("radio", { name: /OLA/u })).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.locator(".voyant")).toContainText("Hors ligne");
  await expect(page.getByRole("radio", { name: /OLA/u })).toBeVisible();

  await page.getByRole("radio", { name: /OLA/u }).check();
  await page.getByLabel(/Nom du client/u).fill("Ndongo Berthe");
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByRole("button", { name: "Suivant" }).click();
  await page.getByRole("button", { name: /Encaisser 6 800 FCFA/u }).click();

  await expect(page.getByRole("heading", { name: "Reçu" })).toBeVisible();
  await expect(page.locator(".voyant")).toContainText("1 en attente");
  const queued = await page.evaluate(
    () =>
      new Promise<{ path: string; syncType?: string }[]>((resolve, reject) => {
        const open = indexedDB.open("jarvis");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const request = open.result.transaction("outbox").objectStore("outbox").getAll();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result);
        };
      }),
  );
  expect(queued).toHaveLength(1);
  expect(queued[0]).toMatchObject({ path: "/sales", syncType: "sale" });

  await context.setOffline(false);
  await expect(page.locator(".voyant")).not.toContainText("en attente", { timeout: 15_000 });

  await page.goto("/caisse/cloture");
  await expect(page.getByRole("heading", { name: "Clôture du jour" })).toBeVisible();
  const comptages: Record<string, string> = {
    "Ventes en espèces": "215300",
    "Canal+ Orange Money": "96500",
    "Canal+ en espèces": "42000",
    "Règlement OM et MoMo": "115712",
  };
  for (const [caisse, montant] of Object.entries(comptages)) {
    await page.getByLabel(`${caisse} : Comptage`).fill(montant);
  }
  await page.getByRole("button", { name: "Clôturer la journée" }).click();
  await expect(page.getByText(/Clôture enregistrée sur cet appareil/u)).toBeVisible();
  await expect(page.locator(".voyant")).not.toContainText("en attente", { timeout: 15_000 });
});
