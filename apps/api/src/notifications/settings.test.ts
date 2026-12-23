import { notificationSettings } from "@jarvis/shared";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, authGet, createTestApp, jsonPost } from "../testing/db.js";

describe("destinataires des notifications (API)", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let pdg: string;
  let gerant: string;
  const path = "/api/v1/control/notification-settings";
  const read = async (token = pdg) =>
    notificationSettings.parse(await (await t.app.request(path, authGet(token))).json());
  const write = (body: unknown, token = pdg) =>
    t.app.request(path, { ...jsonPost(body, token), method: "PUT" });

  beforeAll(async () => {
    t = await createTestApp(3000);
    await addUser(t.deps, "pdg1", ["admin"]);
    await addUser(t.deps, "gerant1", ["gerant"]);
    [pdg, gerant] = [await t.tokenFor("pdg1"), await t.tokenFor("gerant1")];
  });
  afterAll(() => t.close());

  it("valeurs par défaut lues par le PDG et le gérant", async () => {
    expect(await read(gerant)).toEqual({
      reminders: ["gerant"],
      stockAlerts: ["admin", "gerant"],
      reports: ["admin"],
      reportEmails: [],
    });
  });

  it("modifiés par le PDG seul, avec des adresses valides", async () => {
    const next = {
      reminders: ["gerant", "admin"],
      stockAlerts: ["gerant"],
      reports: ["admin"],
      reportEmails: ["direction@example.test"],
    };
    expect((await write(next, gerant)).status).toBe(403);
    expect((await write({ ...next, reportEmails: ["pas une adresse"] })).status).toBe(422);
    expect((await write({ ...next, reports: ["livreur"] })).status).toBe(422);
    expect((await write(next)).status).toBe(200);
    expect(await read()).toEqual(next);
    expect(await read(gerant)).toEqual(next);
  });

  it("le gérant lit les réglages complets mais n'écrit pas", async () => {
    expect(await read(gerant)).toEqual(await read());
    expect((await write(await read(gerant), gerant)).status).toBe(403);
  });

  it("fermé au livreur et sans session", async () => {
    await addUser(t.deps, "livreur1", ["livreur"]);
    expect((await t.app.request(path, authGet(await t.tokenFor("livreur1")))).status).toBe(403);
    expect((await t.app.request(path)).status).toBe(401);
  });
});
