import { pushSubscriptionInput } from "@jarvis/shared";
import { Hono } from "hono";
import { z } from "zod";
import { requireAuth } from "../auth/middleware.js";
import { type AppEnv, parseJson } from "../http.js";
import { subscribePush, unsubscribePush } from "./push.js";

/**
 * Abonnements Web Push : tout compte connecté inscrit son propre appareil. La clé publique est lisible par
 * tous les profils ; l'envoi ne part que si le serveur est configuré (clés VAPID dans l'environnement).
 */
export const notificationRoutes = new Hono<AppEnv>()
  .use("*", requireAuth)
  .get("/push/key", (c) => c.json({ publicKey: c.get("deps").pushPublicKey ?? null }))
  .put("/push/subscriptions", async (c) =>
    c.json(
      await subscribePush(c.get("deps").db, c.get("user").id, await parseJson(c, pushSubscriptionInput)),
      201,
    ),
  )
  .delete("/push/subscriptions", async (c) => {
    const { endpoint } = await parseJson(c, z.object({ endpoint: z.url() }));
    return c.json(await unsubscribePush(c.get("deps").db, c.get("user").id, endpoint));
  });
