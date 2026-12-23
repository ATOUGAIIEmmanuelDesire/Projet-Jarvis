import type { PeriodComparison } from "@jarvis/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, authGet, createTestApp, jsonPost } from "../testing/db.js";
import { seedGas } from "../testing/fixtures.js";

type G = Awaited<ReturnType<typeof seedGas>>;

describe("comparaison de périodes (API)", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let g: G;
  let gerant: string;
  let n = 0;

  const get = async (path: string): Promise<PeriodComparison> =>
    (await (await t.app.request(`/api/v1/reports${path}`, authGet(gerant))).json()) as PeriodComparison;

  async function vendre(quantity: number) {
    const res = await t.app.request(
      "/api/v1/sales",
      jsonPost(
        {
          customerName: "Client Comparaison",
          paymentMethod: "cash",
          lines: [{ kind: "gas", brandId: g.alpha.id, formatId: g.format.id, quantity }],
        },
        gerant,
        { "Idempotency-Key": `cle-comparaison-${++n}` },
      ),
    );
    expect(res.status).toBe(201);
  }

  beforeAll(async () => {
    t = await createTestApp(3000);
    const id = await addUser(t.deps, "gerant1", ["gerant"]);
    g = await seedGas(t.deps, id, 30);
    gerant = await t.tokenFor("gerant1");
    // Jour 1 (2026-11-24) : une bouteille, 6 800 FCFA, marge 630.
    await vendre(1);
    // Jour 2 (2026-11-25) : deux bouteilles en une vente, 13 600 FCFA, marge 1 260.
    t.clock.advanceMinutes(24 * 60);
    await vendre(2);
  });
  afterAll(() => t.close());

  it("compare un jour au jour précédent", async () => {
    const r = await get("/comparison?from=2026-11-25&to=2026-11-25");
    expect(r.previousFrom).toBe("2026-11-24");
    expect(r.previousTo).toBe("2026-11-24");
    expect(r.current).toEqual({ sales: 1, quantity: 2, total: 13600, margin: 1260, marginPercent: 9.26 });
    expect(r.previous).toEqual({ sales: 1, quantity: 1, total: 6800, margin: 630, marginPercent: 9.26 });
  });

  it("compare plusieurs jours à la période de même durée qui précède", async () => {
    const r = await get("/comparison?from=2026-11-24&to=2026-11-25");
    expect(r.previousFrom).toBe("2026-11-22");
    expect(r.previousTo).toBe("2026-11-23");
    expect(r.current.total).toBe(20400);
    expect(r.current.quantity).toBe(3);
    expect(r.previous).toEqual({ sales: 0, quantity: 0, total: 0, margin: 0, marginPercent: 0 });
  });

  it("sans paramètres : les 7 derniers jours d'activité", async () => {
    const r = await get("/comparison");
    expect(r.to).toBe("2026-11-25");
    expect(r.from).toBe("2026-11-19");
    expect(r.current.total).toBe(20400);
    expect(r.previous.total).toBe(0);
  });

  it("refuse une période incohérente ou trop longue", async () => {
    for (const path of [
      "/comparison?from=2026-11-25&to=2026-11-24",
      "/comparison?from=2026-08-01&to=2026-11-24",
      "/comparison?from=pas-une-date&to=2026-11-24",
    ]) {
      expect((await t.app.request(`/api/v1/reports${path}`, authGet(gerant))).status).toBe(422);
    }
  });
});
