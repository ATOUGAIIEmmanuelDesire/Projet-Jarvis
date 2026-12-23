import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, authGet, createTestApp, jsonPost } from "../testing/db.js";

/** Comportements de bout en bout des cinq profils sur les endpoints représentatifs. */
describe("cinq profils (API)", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let admin: string;
  let gerant: string;
  let vendeur: string;
  let compta: string;
  let livreur: string;

  beforeAll(async () => {
    t = await createTestApp();
    await addUser(t.deps, "a1", ["admin"]);
    await addUser(t.deps, "g1", ["gerant"]);
    await addUser(t.deps, "v1", ["vendeur"]);
    await addUser(t.deps, "c1", ["comptabilite"]);
    await addUser(t.deps, "l1", ["livreur"]);
    [admin, gerant, vendeur, compta, livreur] = await Promise.all([
      t.tokenFor("a1"),
      t.tokenFor("g1"),
      t.tokenFor("v1"),
      t.tokenFor("c1"),
      t.tokenFor("l1"),
    ]);
  });
  afterAll(() => t.close());

  it("le vendeur vend et gère le comptoir comme le gérant, sans administrer", async () => {
    expect((await t.app.request("/api/v1/cash/registers", authGet(vendeur))).status).toBe(200);
    expect((await t.app.request("/api/v1/sales", authGet(vendeur))).status).toBe(200);
    expect((await t.app.request("/api/v1/auth/users", authGet(vendeur))).status).toBe(403);
    expect((await t.app.request("/api/v1/stock/thresholds", authGet(vendeur))).status).toBe(200);
    const seuil = await t.app.request("/api/v1/stock/thresholds", {
      ...jsonPost({ brandId: null, formatId: null, threshold: 3 }, vendeur),
      method: "PUT",
    });
    expect(seuil.status).toBe(403);
  });

  it("la comptabilité consulte tout et ne modifie rien", async () => {
    for (const lecture of [
      "/api/v1/cash/registers",
      "/api/v1/sales",
      "/api/v1/stock",
      "/api/v1/stock/alerts",
      "/api/v1/control/audit",
      "/api/v1/reports/comparison",
      "/api/v1/canal/formulas",
      "/api/v1/money/operations",
      "/api/v1/delivery/neighbourhoods",
      "/api/v1/delivery/settings",
    ]) {
      expect((await t.app.request(lecture, authGet(compta))).status, lecture).toBe(200);
    }
    for (const ecriture of [
      ["POST", "/api/v1/catalogue/brands", { name: "Interdit SA", packagingValue: 1000 }],
      [
        "POST",
        "/api/v1/control/corrections/stock",
        { packagingType: "full", delta: -1, justification: "essai" },
      ],
    ] as const) {
      const [methode, route, body] = ecriture;
      expect((await t.app.request(route, { ...jsonPost(body, compta), method: methode })).status, route).toBe(
        403,
      );
    }
    expect((await t.app.request("/api/v1/auth/users", authGet(compta))).status).toBe(403);
    expect((await t.app.request("/api/v1/control/notifications", authGet(compta))).status).toBe(403);
  });

  it("le livreur reste confiné à sa tournée", async () => {
    expect((await t.app.request("/api/v1/cash/registers", authGet(livreur))).status).toBe(403);
    expect((await t.app.request("/api/v1/reports/comparison", authGet(livreur))).status).toBe(403);
    expect((await t.app.request("/api/v1/deliveries", authGet(livreur))).status).toBe(200);
  });

  it("l'administrateur garde tous les droits de l'ancien PDG", async () => {
    expect((await t.app.request("/api/v1/auth/users", authGet(admin))).status).toBe(200);
    expect((await t.app.request("/api/v1/control/notifications", authGet(admin))).status).toBe(200);
    expect((await t.app.request("/api/v1/jobs", authGet(admin))).status).toBe(200);
    expect((await t.app.request("/api/v1/jobs", authGet(gerant))).status).toBe(403);
  });

  it("les droits personnalisés s'appliquent au vendeur comme au gérant", async () => {
    const vendeurId = (
      await t.deps.db.query.userRoles.findFirst({ where: (r, { eq }) => eq(r.role, "vendeur") })
    )?.userId;
    if (!vendeurId) throw new Error("vendeur introuvable");
    const bloque = await t.app.request(`/api/v1/auth/users/${vendeurId}`, {
      ...jsonPost({ permissions: { "cash.read": false } }, admin),
      method: "PATCH",
    });
    expect(bloque.status).toBe(200);
    vendeur = await t.tokenFor("v1");
    expect((await t.app.request("/api/v1/cash/registers", authGet(vendeur))).status).toBe(403);
  });

  it("la création de compte couvre les cinq profils et refuse les droits aux profils non ajustables", async () => {
    for (const role of ["vendeur", "comptabilite"]) {
      const creation = await t.app.request("/api/v1/auth/users", {
        ...jsonPost(
          { username: `nouveau-${role}`, displayName: role, password: "mot-de-passe-solide", roles: [role] },
          admin,
        ),
        method: "POST",
      });
      expect(creation.status, role).toBe(201);
    }
    const horsComptoir = await t.app.request("/api/v1/auth/users", {
      ...jsonPost(
        {
          username: "compta-droits",
          displayName: "compta",
          password: "mot-de-passe-solide",
          roles: ["comptabilite"],
          permissions: { "cash.read": true },
        },
        admin,
      ),
      method: "POST",
    });
    expect(horsComptoir.status).toBe(422);
    const vendeurAvecDroits = await t.app.request("/api/v1/auth/users", {
      ...jsonPost(
        {
          username: "vendeur-droits",
          displayName: "vendeur",
          password: "mot-de-passe-solide",
          roles: ["vendeur"],
          permissions: { "sale.cancel": false },
        },
        admin,
      ),
      method: "POST",
    });
    expect(vendeurAvecDroits.status).toBe(201);
  });
});
