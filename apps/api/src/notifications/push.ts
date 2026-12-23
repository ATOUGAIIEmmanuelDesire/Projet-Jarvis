import type { Database } from "@jarvis/db";
import { schema } from "@jarvis/db";
import type { PushSubscriptionInput } from "@jarvis/shared";
import { and, eq, isNull, lt } from "drizzle-orm";
import webpush from "web-push";

const { notifications, pushSubscriptions, userRoles } = schema;

/** Émetteur Web Push derrière une interface : web-push en production, un faux en test. Inactif sans clés VAPID. */
export interface PushSender {
  send(subscription: { endpoint: string; p256dh: string; auth: string }, payload: string): Promise<void>;
}

export function webPushSender(publicKey: string, privateKey: string, subject: string): PushSender {
  webpush.setVapidDetails(subject, publicKey, privateKey);
  return {
    async send(subscription, payload) {
      await webpush.sendNotification(
        { endpoint: subscription.endpoint, keys: { p256dh: subscription.p256dh, auth: subscription.auth } },
        payload,
      );
    },
  };
}

/**
 * `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` et `VAPID_SUBJECT` (mailto:) viennent de l'environnement, jamais du
 * code. Les clés se génèrent une fois avec `npx web-push generate-vapid-keys`. S'il en manque, push inactif.
 */
export function pushSenderFromEnv(env: Record<string, string | undefined>): PushSender | undefined {
  const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = env;
  return pub && priv && subject ? webPushSender(pub, priv, subject) : undefined;
}

/** Abonnement d'un appareil au compte connecté : l'endpoint est la clé, une rotation réaffecte au demandeur. */
export async function subscribePush(db: Database, userId: string, input: PushSubscriptionInput) {
  await db
    .insert(pushSubscriptions)
    .values({ userId, endpoint: input.endpoint, p256dh: input.keys.p256dh, auth: input.keys.auth })
    .onConflictDoUpdate({
      target: pushSubscriptions.endpoint,
      set: { userId, p256dh: input.keys.p256dh, auth: input.keys.auth },
    });
  return { endpoint: input.endpoint };
}

/** Désabonnement de son propre appareil seulement : l'endpoint d'autrui n'est pas lisible ni effaçable. */
export async function unsubscribePush(db: Database, userId: string, endpoint: string) {
  await db
    .delete(pushSubscriptions)
    .where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, userId)));
  return { endpoint };
}

/** Après autant d'échecs passagers (un par minute), une notification n'est plus poussée. */
export const MAX_PUSH_ATTEMPTS = 10;

interface PushDeps {
  db: Database;
  now: () => Date;
  push?: PushSender;
}

/**
 * Envoie par Web Push les notifications pas encore poussées aux appareils abonnés des profils destinataires.
 * Appelé à chaque passage du processus de tâches (une fois par minute), jamais dans une transaction : l'envoi
 * est un effet de bord réseau. Un abonnement mort (404/410) est retiré ; un échec passager est rejoué à la
 * minute suivante — si une partie seulement des appareils échoue, les appareils déjà servis peuvent recevoir
 * un doublon à la reprise (rare et borné par MAX_PUSH_ATTEMPTS).
 */
export async function dispatchPushNotifications(deps: PushDeps): Promise<number> {
  if (!deps.push) return 0;
  const sender = deps.push;
  const enAttente = await deps.db
    .select()
    .from(notifications)
    .where(and(isNull(notifications.pushSentAt), lt(notifications.pushAttempts, MAX_PUSH_ATTEMPTS)))
    .orderBy(notifications.createdAt)
    .limit(50);
  let envoyes = 0;
  for (const n of enAttente) {
    const abonnes = await deps.db
      .select({ sub: pushSubscriptions })
      .from(pushSubscriptions)
      .innerJoin(userRoles, eq(userRoles.userId, pushSubscriptions.userId))
      .where(eq(userRoles.role, n.recipientRole));
    let echecPassager = false;
    for (const { sub } of abonnes) {
      try {
        await sender.send(
          { endpoint: sub.endpoint, p256dh: sub.p256dh, auth: sub.auth },
          JSON.stringify({ title: "JARVIS · COCOSAB", body: n.message, url: "/pilot/tableau" }),
        );
        envoyes++;
      } catch (err) {
        const status = (err as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await deps.db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, sub.id));
        } else {
          echecPassager = true;
        }
      }
    }
    if (echecPassager) {
      await deps.db
        .update(notifications)
        .set({ pushAttempts: n.pushAttempts + 1 })
        .where(eq(notifications.id, n.id));
    } else {
      await deps.db.update(notifications).set({ pushSentAt: deps.now() }).where(eq(notifications.id, n.id));
    }
  }
  return envoyes;
}
