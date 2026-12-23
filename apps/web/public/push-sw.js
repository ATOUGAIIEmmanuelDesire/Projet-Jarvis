/*
 * Service worker dédié aux notifications Web Push, distinct du service worker hors-ligne (workbox) :
 * sa portée (/push/) ne contrôle aucune page, il ne fait que recevoir les messages poussés et ouvrir
 * l'application au clic. Séparé, il ne risque pas de casser le mode hors-ligne.
 */
self.addEventListener("push", (event) => {
  let donnees = {};
  try {
    donnees = event.data ? event.data.json() : {};
  } catch {
    donnees = { body: event.data ? event.data.text() : "" };
  }
  const titre = donnees.title || "JARVIS · COCOSAB";
  event.waitUntil(
    self.registration.showNotification(titre, {
      body: donnees.body || "",
      icon: "/icon-192.png",
      badge: "/icon-192.png",
      data: { url: donnees.url || "/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = event.notification.data?.url || "/";
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((liste) => {
      for (const client of liste) {
        if ("focus" in client) return client.focus();
      }
      return clients.openWindow(url);
    }),
  );
});
