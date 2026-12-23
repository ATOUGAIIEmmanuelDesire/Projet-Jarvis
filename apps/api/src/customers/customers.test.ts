import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, createTestApp, jsonPost } from "../testing/db.js";

/** Registre clients : liste complète, création et modification avec lieu et téléphone. */
describe("registre clients (API)", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let vendeur: string;
  let compta: string;

  beforeAll(async () => {
    t = await createTestApp();
    await addUser(t.deps, "a1", ["admin"]);
    await addUser(t.deps, "v1", ["vendeur"]);
    await addUser(t.deps, "c1", ["comptabilite"]);
    [vendeur, compta] = await Promise.all([t.tokenFor("v1"), t.tokenFor("c1")]);
  });
  afterAll(() => t.close());

  const creer = (body: unknown, token: string) =>
    t.app.request(
      "/api/v1/customers",
      jsonPost(body, token, { "idempotency-key": `test-${crypto.randomUUID()}` }),
    );

  it("crée un client avec téléphone et lieu, puis le retrouve dans la liste complète", async () => {
    const creation = await creer(
      { name: "Ndongo Berthe", phone: "690111222", location: "Bonabéri" },
      vendeur,
    );
    expect(creation.status).toBe(201);
    const client = (await creation.json()) as { id: string };
    expect(client).toMatchObject({ name: "Ndongo Berthe", phone: "690111222", location: "Bonabéri" });

    // Sans recherche, la liste complète sert l'espace clients.
    const liste = await t.app.request("/api/v1/customers", {
      headers: { authorization: `Bearer ${compta}` },
    });
    expect(liste.status).toBe(200);
    const tous = (await liste.json()) as { id: string }[];
    expect(tous.some((c) => c.id === client.id)).toBe(true);

    // La recherche dès les premières lettres fonctionne toujours.
    const recherche = await t.app.request("/api/v1/customers?q=ndon", {
      headers: { authorization: `Bearer ${vendeur}` },
    });
    expect(((await recherche.json()) as { name: string }[]).map((c) => c.name)).toContain("Ndongo Berthe");
  });

  it("refuse un doublon de nom avec un message clair", async () => {
    const reponse = await creer({ name: "ndongo  berthe" }, vendeur);
    expect(reponse.status).toBe(409);
    expect(((await reponse.json()) as { error: { code: string } }).error.code).toBe("customer_exists");
  });

  it("la comptabilité consulte mais ne crée pas", async () => {
    expect((await creer({ name: "Client Compta" }, compta)).status).toBe(403);
    const liste = await t.app.request("/api/v1/customers", {
      headers: { authorization: `Bearer ${compta}` },
    });
    expect(liste.status).toBe(200);
  });

  it("modifie téléphone et lieu, et efface le lieu avec null", async () => {
    const creation = await creer({ name: "Fotso Jean", phone: "699000111" }, vendeur);
    const { id } = (await creation.json()) as { id: string };
    const patch = (body: unknown) =>
      t.app.request(`/api/v1/customers/${id}`, {
        ...jsonPost(body, vendeur, { "idempotency-key": `test-${crypto.randomUUID()}` }),
        method: "PATCH",
      });
    const maj = await patch({ location: "Deïdo", phone: "677889900" });
    expect(maj.status).toBe(200);
    expect((await maj.json()) as object).toMatchObject({ phone: "677889900", location: "Deïdo" });
    const efface = await patch({ location: null });
    expect(((await efface.json()) as { location: string | null }).location).toBeNull();
    // Le vendeur écrit, mais la modification reste interdite à la comptabilité.
    const interdit = await t.app.request(`/api/v1/customers/${id}`, {
      ...jsonPost({ phone: "611222333" }, compta, { "idempotency-key": `test-${crypto.randomUUID()}` }),
      method: "PATCH",
    });
    expect(interdit.status).toBe(403);
  });
});
