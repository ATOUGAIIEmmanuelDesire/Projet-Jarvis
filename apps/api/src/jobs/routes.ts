import { Hono } from "hono";
import { z } from "zod";
import { recordAudit } from "../audit/service.js";
import { requireAuth, requirePermission } from "../auth/middleware.js";
import { type AppEnv, parse } from "../http.js";
import { idempotency } from "../idempotency.js";
import { listJobs, retryJob } from "./queue.js";

const statusQuery = z.enum(["pending", "running", "done", "failed"]).optional();

/** Suivi des tâches automatiques par l'administrateur : liste, et relance d'une tâche en échec. */
export const jobRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, idempotency)
  .get("/", requirePermission("job.manage"), async (c) =>
    c.json(await listJobs(c.get("deps"), parse(statusQuery, c.req.query("status")))),
  )
  .post("/:id/retry", requirePermission("job.manage"), async (c) => {
    const deps = c.get("deps");
    const job = await retryJob(deps, parse(z.uuid(), c.req.param("id")));
    await recordAudit(deps.db, {
      action: "job.retry",
      entity: "scheduled_job",
      entityId: job.id,
      actorId: c.get("user").id,
    });
    return c.json(job);
  });
