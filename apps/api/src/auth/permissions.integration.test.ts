import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, authGet, createTestApp, jsonPost } from "../testing/db.js";

describe("droits par compte (API)", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let admin: string;
  let manager: string;
  let driver: string;
  let managerId: string;
  let driverId: string;

  beforeAll(async () => {
    t = await createTestApp();
    await addUser(t.deps, "admin1", ["admin"]);
    managerId = await addUser(t.deps, "manager1", ["gerant"]);
    driverId = await addUser(t.deps, "driver1", ["livreur"]);
    [admin, manager, driver] = await Promise.all([
      t.tokenFor("admin1"),
      t.tokenFor("manager1"),
      t.tokenFor("driver1"),
    ]);
  });
  afterAll(() => t.close());

  const patch = (id: string, permissions: Record<string, boolean>) =>
    t.app.request(`/api/v1/auth/users/${id}`, {
      ...jsonPost({ permissions }, admin),
      method: "PATCH",
    });

  it("bloque immédiatement une permission de caisse et invalide la session précédente", async () => {
    expect((await t.app.request("/api/v1/cash/registers", authGet(manager))).status).toBe(200);
    const result = await patch(managerId, {
      "cash.read": false,
      "cash.write": false,
      "inventory.validate": true,
    });
    expect(result.status).toBe(200);
    expect((await result.json()) as unknown).toMatchObject({
      permissions: { "cash.read": false, "inventory.validate": true },
    });
    expect((await t.app.request("/api/v1/cash/registers", authGet(manager))).status).toBe(401);
    manager = await t.tokenFor("manager1");
    expect((await t.app.request("/api/v1/cash/registers", authGet(manager))).status).toBe(403);
    expect((await t.app.request("/api/v1/control/notifications", authGet(manager))).status).toBe(200);
    expect((await t.app.request("/api/v1/auth/users", authGet(manager))).status).toBe(403);
    const replay = await t.app.request(
      "/api/v1/sync/replay",
      jsonPost(
        {
          operations: [
            {
              clientOpId: "denied-expense-0001",
              type: "expense",
              occurredAt: "2026-11-24T07:30:00.000Z",
              payload: { registerId: "sales_cash", amount: 500, label: "Essai" },
            },
          ],
        },
        manager,
      ),
    );
    expect(replay.status).toBe(200);
    expect(await replay.json()).toMatchObject({
      results: [{ applied: false, status: "rejected", error: { code: "forbidden" } }],
    });
  });

  it("retire une exception puis restaure les droits standards", async () => {
    expect((await patch(managerId, {})).status).toBe(200);
    manager = await t.tokenFor("manager1");
    expect((await t.app.request("/api/v1/cash/registers", authGet(manager))).status).toBe(200);
    expect((await t.app.request("/api/v1/control/notifications", authGet(manager))).status).toBe(403);
  });

  it("refuse les permissions d'administration et n'étend pas le profil livreur", async () => {
    expect((await patch(managerId, { "user.manage": true })).status).toBe(403);
    expect((await patch(driverId, { "cash.read": true })).status).toBe(422);
    expect((await t.app.request("/api/v1/cash/registers", authGet(driver))).status).toBe(403);
    expect((await patch(managerId, { typo: true })).status).toBe(422);
  });
});
