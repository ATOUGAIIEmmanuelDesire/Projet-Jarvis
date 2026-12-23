/** Abonnement Web Push de l'appareil : service worker dédié (/push-sw.js), distinct du hors-ligne. */
import { api } from "../api/index.js";

/** Vrai si le navigateur sait recevoir des notifications poussées. */
export function pushDisponible(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

/** Clé publique VAPID (base64url) convertie pour l'API Push du navigateur. */
function cleEnOctets(cle: string): Uint8Array {
  const base64 = cle.replaceAll("-", "+").replaceAll("_", "/");
  const brut = atob(base64);
  return Uint8Array.from(brut, (c) => c.charCodeAt(0));
}

async function inscription(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.register("/push-sw.js", { scope: "/push/" });
}

/** Abonnement courant de l'appareil, s'il existe. */
export async function abonnementCourant(): Promise<PushSubscription | null> {
  if (!pushDisponible()) return null;
  const reg = await inscription();
  return reg.pushManager.getSubscription();
}

/**
 * Active les notifications poussées sur l'appareil : permission, service worker dédié, abonnement envoyé
 * au serveur. Renvoie faux si l'utilisateur refuse la permission ou si le serveur n'est pas configuré.
 */
export async function activerPush(): Promise<boolean> {
  if (!pushDisponible()) return false;
  const cle = await api.clePush();
  if (!cle) return false;
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return false;
  const reg = await inscription();
  const abonnement = await reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: cleEnOctets(cle) as BufferSource,
  });
  const cles = abonnement.toJSON().keys as { p256dh: string; auth: string } | undefined;
  if (!cles) return false;
  await api.abonnerPush(abonnement.endpoint, cles);
  return true;
}

/** Désactive les notifications poussées sur l'appareil (et côté serveur). */
export async function desactiverPush(): Promise<void> {
  const abonnement = await abonnementCourant();
  if (!abonnement) return;
  await api.desabonnerPush(abonnement.endpoint);
  await abonnement.unsubscribe();
}
