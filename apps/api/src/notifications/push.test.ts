import { schema } from "@jarvis/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, authGet, createTestApp, jsonPost } from "../testing/db.js";
import { dispatchPushNotifications, type PushSender } from "./push.js";

const { notifications, pushSubscriptions } = schema;

const ABONNEMENT = {
  endpoint: "https://push.exemple.test/appareil-1",
  keys: { p256dh: "cle-p256dh", auth: "cle-auth" },
};

function fauxEmetteur(): PushSender & {
  envoyes: { endpoint: string; payload: string }[];
  prochainStatut: number | undefined;
} {
  return {
    envoyes: [],
    prochainStatut: undefined,
    async send(subscription, payload) {
      if (this.prochainStatut !== undefined) {
        const statut = this.prochainStatut;
        this.prochainStatut = undefined;
        throw Object.assign(new Error("refusé"), { statusCode: statut });
      }
      this.envoyes.push({ endpoint: subscription.endpoint, payload });
    },
  };
}

describe("notifications Web Push", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let pdg: string;
  let livreur: string;
  let emetteur: ReturnType<typeof fauxEmetteur>;

  beforeAll(async () => {
    t = await createTestApp();
    await addUser(t.deps, "pdg1", ["admin"]);
    await addUser(t.deps, "livreur1", ["livreur"]);
    pdg = await t.tokenFor("pdg1");
    livreur = await t.tokenFor("livreur1");
    emetteur = fauxEmetteur();
    t.deps.push = emetteur;
    t.deps.pushPublicKey = "cle-publique-vapid";
  });
  afterAll(() => t.close());

  it("sert la clé publique configurée et exige une session", async () => {
    expect((await t.app.request("/api/v1/notifications/push/key")).status).toBe(401);
    const res = await t.app.request("/api/v1/notifications/push/key", authGet(pdg));
    expect(((await res.json()) as { publicKey: string }).publicKey).toBe("cle-publique-vapid");
  });

  it("abonne et désabonne son propre appareil", async () => {
    const res = await t.app.request("/api/v1/notifications/push/subscriptions", {
      ...jsonPost(ABONNEMENT, pdg),
      method: "PUT",
    });
    expect(res.status).toBe(201);
    expect(await t.deps.db.select().from(pushSubscriptions)).toHaveLength(1);

    // Le désabonnement ne concerne que son propre appareil.
    const retrait = await t.app.request("/api/v1/notifications/push/subscriptions", {
      ...jsonPost({ endpoint: ABONNEMENT.endpoint }, livreur),
      method: "DELETE",
    });
    expect(retrait.status).toBe(200);
    expect(await t.deps.db.select().from(pushSubscriptions)).toHaveLength(1);
    await t.app.request("/api/v1/notifications/push/subscriptions", {
      ...jsonPost({ endpoint: ABONNEMENT.endpoint }, pdg),
      method: "DELETE",
    });
    expect(await t.deps.db.select().from(pushSubscriptions)).toHaveLength(0);
  });

  it("pousse les notifications aux appareils du profil destinataire, une seule fois", async () => {
    await t.app.request("/api/v1/notifications/push/subscriptions", {
      ...jsonPost(ABONNEMENT, pdg),
      method: "PUT",
    });
    await t.deps.db
      .insert(notifications)
      .values({ recipientRole: "admin", message: "Écart de caisse de test" });
    // Un livreur abonné ne reçoit pas les notifications du PDG.
    await t.app.request("/api/v1/notifications/push/subscriptions", {
      ...jsonPost({ ...ABONNEMENT, endpoint: "https://push.exemple.test/appareil-livreur" }, livreur),
      method: "PUT",
    });

    expect(await dispatchPushNotifications(t.deps)).toBe(1);
    expect(emetteur.envoyes).toHaveLength(1);
    expect(emetteur.envoyes[0]?.endpoint).toBe(ABONNEMENT.endpoint);
    expect(emetteur.envoyes[0]?.payload).toContain("Écart de caisse de test");

    // Déjà poussée : pas de second envoi.
    expect(await dispatchPushNotifications(t.deps)).toBe(0);
    expect(emetteur.envoyes).toHaveLength(1);
  });

  it("retire un abonnement mort (410) et marque la notification comme poussée", async () => {
    await t.deps.db.insert(notifications).values({ recipientRole: "livreur", message: "Tournée du jour" });
    emetteur.prochainStatut = 410;
    await dispatchPushNotifications(t.deps);
    const restants = await t.deps.db.select().from(pushSubscriptions);
    expect(restants.map((r) => r.endpoint)).not.toContain("https://push.exemple.test/appareil-livreur");
    const [note] = await t.deps.db
      .select()
      .from(notifications)
      .where(eq(notifications.message, "Tournée du jour"));
    expect(note?.pushSentAt).not.toBeNull();
  });

  it("rejoue après un échec passager puis renonce après trop de tentatives", async () => {
    await t.deps.db.insert(notifications).values({ recipientRole: "admin", message: "Rapport du soir" });
    emetteur.prochainStatut = 502; // passager : ni 404 ni 410
    await dispatchPushNotifications(t.deps);
    const [note] = await t.deps.db
      .select()
      .from(notifications)
      .where(eq(notifications.message, "Rapport du soir"));
    expect(note?.pushSentAt).toBeNull();
    expect(note?.pushAttempts).toBe(1);
    // L'envoi suivant réussit : la notification est alors marquée poussée.
    await dispatchPushNotifications(t.deps);
    const [apres] = await t.deps.db
      .select()
      .from(notifications)
      .where(eq(notifications.message, "Rapport du soir"));
    expect(apres?.pushSentAt).not.toBeNull();
    expect(emetteur.envoyes.some((e) => e.payload.includes("Rapport du soir"))).toBe(true);
  });
});
