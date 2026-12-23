import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, createTestApp, jsonPost } from "../testing/db.js";

/** Seuils d'alerte : définition réservée à l'administrateur et au gérant, gaz comme articles. */
describe("seuils d'alerte réservés (API)", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let admin: string;
  let gerant: string;
  let vendeur: string;
  let compta: string;
  let vendeurId: string;

  beforeAll(async () => {
    t = await createTestApp();
    await addUser(t.deps, "a1", ["admin"]);
    await addUser(t.deps, "g1", ["gerant"]);
    vendeurId = await addUser(t.deps, "v1", ["vendeur"]);
    await addUser(t.deps, "c1", ["comptabilite"]);
    [admin, gerant, vendeur, compta] = await Promise.all([
      t.tokenFor("a1"),
      t.tokenFor("g1"),
      t.tokenFor("v1"),
      t.tokenFor("c1"),
    ]);
  });
  afterAll(() => t.close());

  const putSeuil = (body: unknown, token: string) =>
    t.app.request("/api/v1/stock/thresholds", { ...jsonPost(body, token), method: "PUT" });

  it("le seuil gaz se définit par l'administrateur et le gérant uniquement", async () => {
    expect((await putSeuil({ threshold: 4 }, vendeur)).status).toBe(403);
    expect((await putSeuil({ threshold: 4 }, compta)).status).toBe(403);
    expect((await putSeuil({ threshold: 4 }, gerant)).status).toBe(200);
    expect((await putSeuil({ threshold: 5 }, admin)).status).toBe(200);
  });

  it("l'administrateur peut déléguer la définition des seuils à un vendeur par exception", async () => {
    const delegation = await t.app.request(`/api/v1/auth/users/${vendeurId}`, {
      ...jsonPost({ permissions: { "stock.thresholds": true } }, admin),
      method: "PATCH",
    });
    expect(delegation.status).toBe(200);
    vendeur = await t.tokenFor("v1");
    expect((await putSeuil({ threshold: 4 }, vendeur)).status).toBe(200);
    await t.app.request(`/api/v1/auth/users/${vendeurId}`, {
      ...jsonPost({ permissions: {} }, admin),
      method: "PATCH",
    });
    vendeur = await t.tokenFor("v1");
  });

  it("le seuil d'un article du market suit la même règle", async () => {
    const creation = (body: unknown, token: string) =>
      t.app.request("/api/v1/catalogue/articles", { ...jsonPost(body, token), method: "POST" });
    const avec = { name: "Café soluble", price: 500, trackStock: true, lowThreshold: 2 };
    expect((await creation(avec, vendeur)).status).toBe(403);
    expect((await creation(avec, compta)).status).toBe(403);
    expect((await creation(avec, gerant)).status).toBe(201);
    // Sans seuil, le vendeur crée et modifie librement l'article.
    const sans = { name: "Sucre en poudre", price: 600, trackStock: true };
    const cree = await creation(sans, vendeur);
    expect(cree.status).toBe(201);
    const { id } = (await cree.json()) as { id: string };
    const renomme = await t.app.request(`/api/v1/catalogue/articles/${id}`, {
      ...jsonPost({ price: 650 }, vendeur),
      method: "PATCH",
    });
    expect(renomme.status).toBe(200);
    const seuilInterdit = await t.app.request(`/api/v1/catalogue/articles/${id}`, {
      ...jsonPost({ lowThreshold: 3 }, vendeur),
      method: "PATCH",
    });
    expect(seuilInterdit.status).toBe(403);
    const seuilGerant = await t.app.request(`/api/v1/catalogue/articles/${id}`, {
      ...jsonPost({ lowThreshold: 3 }, gerant),
      method: "PATCH",
    });
    expect(seuilGerant.status).toBe(200);
  });
});
