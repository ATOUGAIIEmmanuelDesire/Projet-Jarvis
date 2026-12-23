import { schema } from "@jarvis/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, createTestApp, jsonPost, TEST_PASSWORD } from "../testing/db.js";

describe("verrouillage de connexion", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  beforeAll(async () => {
    t = await createTestApp();
    await addUser(t.deps, "lockout", ["gerant"]);
  });
  afterAll(() => t.close());

  it("verrouille après cinq échecs pendant quinze minutes puis réinitialise le compteur", async () => {
    for (let attempt = 0; attempt < 5; attempt++) {
      const response = await t.app.request(
        "/api/v1/auth/login",
        jsonPost({ username: "lockout", password: "mauvais-mot-de-passe" }),
      );
      expect(response.status).toBe(401);
    }
    const [locked] = await t.deps.db.select().from(schema.users);
    expect(locked?.failedLoginAttempts).toBe(5);
    expect(locked?.lockedUntil).not.toBeNull();

    const blocked = await t.app.request(
      "/api/v1/auth/login",
      jsonPost({ username: "lockout", password: TEST_PASSWORD }),
    );
    expect(blocked.status).toBe(401);
    t.clock.advanceMinutes(15);
    const accepted = await t.app.request(
      "/api/v1/auth/login",
      jsonPost({ username: "lockout", password: TEST_PASSWORD }),
    );
    expect(accepted.status).toBe(200);
    const [unlocked] = await t.deps.db.select().from(schema.users);
    expect(unlocked?.failedLoginAttempts).toBe(0);
    expect(unlocked?.lockedUntil).toBeNull();
  });
});
