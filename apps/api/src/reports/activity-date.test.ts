import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, authGet, createTestApp, jsonPost } from "../testing/db.js";
import { seedGas } from "../testing/fixtures.js";

describe("périodes des ventes hors ligne", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let gerant: string;
  let brandId: string;
  let formatId: string;

  beforeAll(async () => {
    t = await createTestApp(3000);
    const userId = await addUser(t.deps, "gerant-activite", ["gerant"]);
    const gas = await seedGas(t.deps, userId, 10);
    gerant = await t.tokenFor("gerant-activite");
    brandId = gas.alpha.id;
    formatId = gas.format.id;
  });

  afterAll(() => t.close());

  it("classe vente et encaissement sur l’heure réelle de la vente, pas l’heure de synchronisation", async () => {
    const occurredAt = "2026-11-22T23:30:00.000Z";
    const replay = await t.app.request(
      "/api/v1/sync/replay",
      jsonPost(
        {
          operations: [
            {
              clientOpId: "offline-report-0001",
              type: "sale",
              occurredAt,
              payload: {
                customerName: "Client hors ligne",
                paymentMethod: "cash",
                lines: [{ kind: "gas", brandId, formatId, quantity: 1 }],
              },
            },
          ],
        },
        gerant,
      ),
    );
    expect(replay.status).toBe(200);
    const replayBody = (await replay.json()) as { results: { status: string }[] };
    expect(replayBody.results[0]?.status).toBe("applied");

    const ventesDu23 = await t.app.request(
      "/api/v1/reports/customers?from=2026-11-23&to=2026-11-23&customer=Client%20hors%20ligne",
      authGet(gerant),
    );
    const ventesDu24 = await t.app.request(
      "/api/v1/reports/customers?from=2026-11-24&to=2026-11-24&customer=Client%20hors%20ligne",
      authGet(gerant),
    );
    expect(((await ventesDu23.json()) as { lines: unknown[] }).lines).toHaveLength(1);
    expect(((await ventesDu24.json()) as { lines: unknown[] }).lines).toHaveLength(0);

    const caisseDu23 = await t.app.request(
      "/api/v1/reports/cash-journal?from=2026-11-23&to=2026-11-23&customer=Client%20hors%20ligne",
      authGet(gerant),
    );
    const caisseDu24 = await t.app.request(
      "/api/v1/reports/cash-journal?from=2026-11-24&to=2026-11-24&customer=Client%20hors%20ligne",
      authGet(gerant),
    );
    expect(((await caisseDu23.json()) as { entries: unknown[] }).entries).toHaveLength(1);
    expect(((await caisseDu24.json()) as { entries: unknown[] }).entries).toHaveLength(0);
  });
});
