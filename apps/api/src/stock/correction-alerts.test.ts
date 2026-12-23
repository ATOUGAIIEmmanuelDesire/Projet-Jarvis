import { schema } from "@jarvis/db";
import { and, eq, like } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, createTestApp, jsonPost } from "../testing/db.js";
import { seedGas } from "../testing/fixtures.js";

type G = Awaited<ReturnType<typeof seedGas>>;

/** Alertes « Stock bas » seulement : les corrections notifient aussi le PDG de la correction elle-même. */
const alertesSeuil = (t: Awaited<ReturnType<typeof createTestApp>>, role: string) =>
  t.deps.db
    .select()
    .from(schema.notifications)
    .where(
      and(eq(schema.notifications.recipientRole, role), like(schema.notifications.message, "Stock bas%")),
    );

describe("alertes de seuil déclenchées par les corrections et inventaires", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let auteur: string;
  let g: G;
  let counter = 0;
  const cle = () => `cle-corr-${++counter}`;

  async function corriger(brandId: string, state: string, delta: number, token: string) {
    return t.app.request(
      "/api/v1/control/corrections/stock",
      jsonPost(
        { brandId, formatId: g.format.id, state, delta, justification: "Comptage de contrôle" },
        token,
        { "Idempotency-Key": cle() },
      ),
    );
  }

  beforeAll(async () => {
    t = await createTestApp();
    auteur = await addUser(t.deps, "gerant1", ["gerant"]);
    await addUser(t.deps, "pdg1", ["admin"]);
    // Sept pleines : au-dessus du seuil par défaut (5).
    g = await seedGas(t.deps, auteur, 7);
  });
  afterAll(() => t.close());

  it("prévient au franchissement du seuil lors d'une correction manuelle à la baisse", async () => {
    const gerant = await t.tokenFor("gerant1");
    const avant = await alertesSeuil(t, "admin");
    const res = await corriger(g.alpha.id, "full", -3, gerant); // 7 → 4 : franchissement
    expect(res.status).toBe(201);
    const apres = await alertesSeuil(t, "admin");
    expect(apres.length).toBe(avant.length + 1);
    expect(apres.at(-1)?.message).toContain("Alpha");
    expect(apres.at(-1)?.message).toContain("4 pleine(s)");
    expect((await alertesSeuil(t, "gerant")).length).toBeGreaterThan(0);
  });

  it("ne dédouble pas tant que le stock reste sous le seuil", async () => {
    const gerant = await t.tokenFor("gerant1");
    const avant = await alertesSeuil(t, "admin");
    const res = await corriger(g.alpha.id, "full", -1, gerant); // 4 → 3 : déjà bas
    expect(res.status).toBe(201);
    expect((await alertesSeuil(t, "admin")).length).toBe(avant.length);
  });

  it("ignore les corrections à la hausse et celles sur les vides", async () => {
    const gerant = await t.tokenFor("gerant1");
    const avant = await alertesSeuil(t, "admin");
    expect((await corriger(g.boreal.id, "full", 2, gerant)).status).toBe(201); // hausse
    expect((await corriger(g.boreal.id, "empty", 3, gerant)).status).toBe(201); // vides : entrée
    expect((await corriger(g.boreal.id, "empty", -2, gerant)).status).toBe(201); // vides : sortie
    expect((await alertesSeuil(t, "admin")).length).toBe(avant.length);
  });

  it("prévient quand l'inventaire validé par le PDG fait franchir le seuil", async () => {
    const gerant = await t.tokenFor("gerant1");
    const pdg = await t.tokenFor("pdg1");
    // Cobalt est à 7 pleines ; le gérant compte 4 et justifie l'écart.
    const comptage = await t.app.request(
      "/api/v1/inventory/weekly",
      jsonPost(
        {
          justification: "Casse constatée au dépôt",
          lines: [{ brandId: g.cobalt.id, formatId: g.format.id, countedFull: 4, countedEmpty: 0 }],
        },
        gerant,
        { "Idempotency-Key": cle() },
      ),
    );
    expect(comptage.status).toBe(201);
    const avant = await alertesSeuil(t, "admin");
    const lignes = await t.deps.db.select().from(schema.inventoryCounts);
    const validation = await t.app.request(
      `/api/v1/inventory/${lignes[0]?.id}/validate`,
      jsonPost({}, pdg, { "Idempotency-Key": cle() }),
    );
    expect(validation.status).toBe(200);
    const apres = await alertesSeuil(t, "admin");
    expect(apres.length).toBe(avant.length + 1);
    expect(apres.at(-1)?.message).toContain("Cobalt");
    expect(apres.at(-1)?.message).toContain("4 pleine(s)");
  });
});
