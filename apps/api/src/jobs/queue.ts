import { schema } from "@jarvis/db";
import { and, asc, desc, eq, inArray, lt, lte, sql } from "drizzle-orm";
import { requireRow } from "../db-errors.js";
import { AppError, type Deps } from "../http.js";
import { retryDelayMs } from "./rules.js";

const { scheduledJobs, notifications } = schema;

export type Job = typeof scheduledJobs.$inferSelect;
export type JobStatus = "pending" | "running" | "done" | "failed";

export interface NewJob {
  type: string;
  payload?: Record<string, unknown>;
  runAt?: Date;
  dedupKey?: string;
  maxAttempts?: number;
}

/** Une tâche « en cours » depuis plus longtemps a perdu son processus (arrêt, plantage) : elle est reprise. */
export const STALE_AFTER_MS = 15 * 60_000;

/** Planifie une tâche ; avec une clé de dédoublonnage déjà connue, rien n'est ajouté (renvoie `null`). */
export async function enqueue(deps: Deps, job: NewJob): Promise<Job | null> {
  const [row] = await deps.db
    .insert(scheduledJobs)
    .values({
      type: job.type,
      payload: job.payload ?? {},
      runAt: job.runAt ?? deps.now(),
      dedupKey: job.dedupKey ?? null,
      maxAttempts: job.maxAttempts ?? 3,
      createdAt: deps.now(),
    })
    .onConflictDoNothing({ target: scheduledJobs.dedupKey })
    .returning();
  return row ?? null;
}

/**
 * Prend la prochaine tâche due et la marque « en cours », en une seule requête : deux processus ne prennent
 * jamais la même (verrou `SKIP LOCKED`).
 */
export async function claimNext(deps: Deps): Promise<Job | null> {
  const now = deps.now();
  const due = deps.db
    .select({ id: scheduledJobs.id })
    .from(scheduledJobs)
    .where(and(eq(scheduledJobs.status, "pending"), lte(scheduledJobs.runAt, now)))
    .orderBy(asc(scheduledJobs.runAt))
    .limit(1)
    .for("update", { skipLocked: true });
  const [job] = await deps.db
    .update(scheduledJobs)
    .set({ status: "running", attempts: sql`${scheduledJobs.attempts} + 1`, startedAt: now })
    .where(inArray(scheduledJobs.id, due))
    .returning();
  return job ?? null;
}

export async function complete(deps: Deps, jobId: string): Promise<void> {
  await deps.db
    .update(scheduledJobs)
    .set({ status: "done", lastError: null, finishedAt: deps.now() })
    .where(eq(scheduledJobs.id, jobId));
}

/** Échec : nouvel essai plus tard, ou échec définitif signalé à l'administrateur quand les essais sont épuisés. */
export async function fail(deps: Deps, job: Job, error: unknown): Promise<JobStatus> {
  const now = deps.now();
  const message = error instanceof Error ? error.message : String(error);
  if (job.attempts < job.maxAttempts) {
    await deps.db
      .update(scheduledJobs)
      .set({
        status: "pending",
        lastError: message,
        runAt: new Date(now.getTime() + retryDelayMs(job.attempts)),
      })
      .where(eq(scheduledJobs.id, job.id));
    return "pending";
  }
  await deps.db.transaction(async (tx) => {
    await tx
      .update(scheduledJobs)
      .set({ status: "failed", lastError: message, finishedAt: now })
      .where(eq(scheduledJobs.id, job.id));
    await tx.insert(notifications).values({
      recipientRole: "admin",
      message: `Tâche automatique « ${job.type} » en échec après ${job.attempts} essais : ${message}`,
      createdAt: now,
    });
  });
  return "failed";
}

/** Remet en file les tâches abandonnées par un processus arrêté (ou les classe en échec si les essais sont épuisés). */
export async function recoverStale(deps: Deps): Promise<number> {
  const rows = await deps.db
    .update(scheduledJobs)
    .set({
      status: sql`CASE WHEN ${scheduledJobs.attempts} >= ${scheduledJobs.maxAttempts} THEN 'failed' ELSE 'pending' END`,
      lastError: "Interrompue avant la fin",
    })
    .where(
      and(
        eq(scheduledJobs.status, "running"),
        lt(scheduledJobs.startedAt, new Date(deps.now().getTime() - STALE_AFTER_MS)),
      ),
    )
    .returning({ id: scheduledJobs.id });
  return rows.length;
}

export function listJobs(deps: Deps, status?: JobStatus, limit = 100) {
  return deps.db
    .select()
    .from(scheduledJobs)
    .where(status ? eq(scheduledJobs.status, status) : undefined)
    .orderBy(desc(scheduledJobs.createdAt))
    .limit(limit);
}

/** Relance à la main une tâche en échec, avec tous ses essais. */
export async function retryJob(deps: Deps, jobId: string): Promise<Job> {
  const job = requireRow(
    await deps.db.select().from(scheduledJobs).where(eq(scheduledJobs.id, jobId)),
    "Tâche introuvable",
  );
  if (job.status !== "failed")
    throw new AppError(409, "conflict", "Seule une tâche en échec peut être relancée");
  return requireRow(
    await deps.db
      .update(scheduledJobs)
      .set({ status: "pending", attempts: 0, runAt: deps.now(), finishedAt: null })
      .where(eq(scheduledJobs.id, jobId))
      .returning(),
    "Tâche introuvable",
  );
}
