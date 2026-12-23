import { schema } from "@jarvis/db";
import type { DataQuality } from "@jarvis/shared";
import { WALKIN_CUSTOMER } from "@jarvis/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, authGet, createTestApp, jsonPost } from "../testing/db.js";
import { seedGas } from "../testing/fixtures.js";

type G = Awaited<ReturnType<typeof seedGas>>;
const { sales, saleLines, cashClosures, stockMoves } = schema;

describe("qualité des données (API)", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let g: G;
  let gerant: string;
  let livreur: string;

  const lire = async (): Promise<DataQuality> =>
    (await (await t.app.request("/api/v1/reports/data-quality", authGet(gerant))).json()) as DataQuality;
  const categorie = (q: DataQuality, key: string) => q.categories.find((c) => c.key === key);

  beforeAll(async () => {
    t = await createTestApp(3000);
    const id = await addUser(t.deps, "gerant1", ["gerant"]);
    await addUser(t.deps, "livreur1", ["livreur"]);
    g = await seedGas(t.deps, id, 10);
    gerant = await t.tokenFor("gerant1");
    livreur = await t.tokenFor("livreur1");
    // Une vente normale, avec client : elle ne doit jamais apparaître.
    const res = await t.app.request(
      "/api/v1/sales",
      jsonPost(
        {
          customerName: "Cliente Connue",
          paymentMethod: "cash",
          lines: [{ kind: "gas", brandId: g.alpha.id, formatId: g.format.id, quantity: 1 }],
        },
        gerant,
        { "Idempotency-Key": "cle-qualite-1" },
      ),
    );
    expect(res.status).toBe(201);
  });
  afterAll(() => t.close());

  it("est réservée aux profils de gestion", async () => {
    expect((await t.app.request("/api/v1/reports/data-quality", authGet(livreur))).status).toBe(403);
    expect((await t.app.request("/api/v1/reports/data-quality")).status).toBe(401);
  });

  it("ne signale rien sur des données propres", async () => {
    const q = await lire();
    expect(q.categories).toHaveLength(3);
    for (const c of q.categories) {
      expect(c.count, c.key).toBe(0);
      expect(c.samples).toHaveLength(0);
    }
  });

  it("détecte une vente de gaz sans client, un écart de caisse et une correction non justifiés", async () => {
    // L'écriture normale refuse ces cas : insertion directe pour simuler des données reprises ou une bogue.
    const auteur = await t.deps.db.query.users.findFirst();
    if (!auteur) throw new Error("fixture");
    const [vente] = await t.deps.db
      .insert(sales)
      .values({
        number: "TK900001",
        customerName: WALKIN_CUSTOMER,
        paymentMethod: "cash",
        total: 6800,
        authorId: auteur.id,
      })
      .returning();
    if (!vente) throw new Error("fixture");
    await t.deps.db.insert(saleLines).values({
      saleId: vente.id,
      kind: "gas",
      brandId: g.alpha.id,
      formatId: g.format.id,
      quantity: 1,
      unitPrice: 6500,
      total: 6800,
    });
    await t.deps.db.insert(cashClosures).values({
      registerId: "sales_cash",
      businessDate: "2026-11-24",
      theoreticalAmount: 1000,
      countedAmount: 700,
      gap: -300,
      authorId: auteur.id,
    });
    await t.deps.db.insert(stockMoves).values({
      brandId: g.boreal.id,
      formatId: g.format.id,
      state: "full",
      delta: -2,
      reason: "inventory_adjustment",
      authorId: auteur.id,
    });

    const q = await lire();
    const ventes = categorie(q, "gas_sales_without_customer");
    expect(ventes?.count).toBe(1);
    expect(ventes?.samples[0]).toContain("TK900001");
    const ecarts = categorie(q, "closing_gap_without_justification");
    expect(ecarts?.count).toBe(1);
    expect(ecarts?.samples[0]).toContain("écart -300 FCFA");
    const ajustements = categorie(q, "stock_adjustment_without_justification");
    expect(ajustements?.count).toBe(1);
    expect(ajustements?.samples[0]).toContain("Boreal");
  });

  it("ne signale pas un écart de caisse justifié", async () => {
    const auteur = await t.deps.db.query.users.findFirst();
    if (!auteur) throw new Error("fixture");
    await t.deps.db.insert(cashClosures).values({
      registerId: "canal_cash",
      businessDate: "2026-11-24",
      theoreticalAmount: 1000,
      countedAmount: 900,
      gap: -100,
      justification: "Monnaie rendue en trop",
      authorId: auteur.id,
    });
    const q = await lire();
    expect(categorie(q, "closing_gap_without_justification")?.count).toBe(1); // toujours seul le non justifié
  });
});
