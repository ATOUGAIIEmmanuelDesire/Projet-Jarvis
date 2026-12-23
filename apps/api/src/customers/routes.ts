import { createCustomerInput, updateCustomerInput } from "@jarvis/shared";
import { Hono } from "hono";
import { z } from "zod";
import { requireAuth, requirePermission } from "../auth/middleware.js";
import { type AppEnv, parse, parseJson } from "../http.js";
import { idempotency } from "../idempotency.js";
import { createCustomer, listCustomers, searchCustomers, updateCustomer } from "./service.js";

/** Registre clients : liste, recherche dès les premières lettres, création et mise à jour. */
export const customerRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, idempotency)
  .get("/", requirePermission("sale.read"), async (c) => {
    const q = c.req.query("q");
    // Sans recherche, la liste complète sert l'espace clients.
    return c.json(
      q?.trim() ? await searchCustomers(c.get("deps").db, q) : await listCustomers(c.get("deps").db),
    );
  })
  .post("/", requirePermission("sale.create"), async (c) =>
    c.json(
      await createCustomer(c.get("deps"), c.get("user").id, await parseJson(c, createCustomerInput)),
      201,
    ),
  )
  .patch("/:id", requirePermission("sale.create"), async (c) =>
    c.json(
      await updateCustomer(
        c.get("deps"),
        c.get("user").id,
        parse(z.uuid(), c.req.param("id")),
        await parseJson(c, updateCustomerInput),
      ),
    ),
  );
