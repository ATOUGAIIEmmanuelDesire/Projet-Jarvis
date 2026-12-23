import { schema } from "@jarvis/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appendStockMove } from "../stock/ledger.js";
import { addUser, createTestApp, jsonPost } from "../testing/db.js";
import { seedGas } from "../testing/fixtures.js";

type G = Awaited<ReturnType<typeof seedGas>>;

describe("alertes de stock déclenchées par les ventes", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let auteur: string;
  let g: G;
  let counter = 0;

  async function vendre(brandId: string, quantity: number, token: string) {
    const res = await t.app.request(
      "/api/v1/sales",
      jsonPost(
        {
          customerName: "Client Test",
          paymentMethod: "cash",
          lines: [{ kind: "gas", brandId, formatId: g.format.id, quantity }],
        },
        token,
        { "Idempotency-Key": `cle-alerte-${++counter}` },
      ),
    );
    expect(res.status).toBe(201);
    return res;
  }

  const notesPour = (role: string) =>
    t.deps.db.select().from(schema.notifications).where(eq(schema.notifications.recipientRole, role));

  beforeAll(async () => {
    t = await createTestApp();
    auteur = await addUser(t.deps, "gerant1", ["gerant"]);
    // Sept pleines : au-dessus du seuil par défaut (5), la vente de 3 franchit le seuil.
    g = await seedGas(t.deps, auteur, 7);
  });
  afterAll(() => t.close());

  it("prévient le PDG et le gérant au franchissement du seuil, une seule fois", async () => {
    const gerant = await t.tokenFor("gerant1");
    await vendre(g.alpha.id, 3, gerant); // 7 → 4 : franchissement
    const pdg = await notesPour("admin");
    const grt = await notesPour("gerant");
    expect(pdg).toHaveLength(1);
    expect(grt).toHaveLength(1);
    expect(pdg[0]?.message).toContain("Alpha");
    expect(pdg[0]?.message).toContain("4 pleine(s)");
    expect(pdg[0]?.message).toContain("seuil 5");

    // Le stock reste bas mais ne franchit plus : pas de doublon à la vente suivante.
    await vendre(g.alpha.id, 1, gerant); // 4 → 3
    expect(await notesPour("admin")).toHaveLength(1);
    expect(await notesPour("gerant")).toHaveLength(1);
  });

  it("n'alerte pas tant que le seuil n'est pas franchi", async () => {
    const gerant = await t.tokenFor("gerant1");
    const avant = await notesPour("admin");
    await vendre(g.boreal.id, 1, gerant); // 7 → 6 : encore au-dessus du seuil
    expect(await notesPour("admin")).toHaveLength(avant.length);
  });

  it("alerte de nouveau quand le stock remonte puis franchit le seuil à nouveau", async () => {
    const gerant = await t.tokenFor("gerant1");
    // Réapprovisionnement : Cobalt repasse au-dessus du seuil.
    await appendStockMove(t.deps.db, {
      brandId: g.cobalt.id,
      formatId: g.format.id,
      state: "full",
      delta: 8,
      reason: "reception",
      authorId: auteur,
    });
    const avant = await notesPour("admin");
    await vendre(g.cobalt.id, 4, gerant); // 15 → 11 : encore au-dessus du seuil
    expect((await notesPour("admin")).length).toBe(avant.length);
    await vendre(g.cobalt.id, 6, gerant); // 11 → 5 : franchissement (seuil 5)
    const apres = await notesPour("admin");
    expect(apres.length).toBe(avant.length + 1);
    expect(apres.at(-1)?.message).toContain("Cobalt");
  });
});
