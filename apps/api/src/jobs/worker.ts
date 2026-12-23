import { businessDate } from "../cash/rules.js";
import type { Deps } from "../http.js";
import { dispatchPushNotifications } from "../notifications/push.js";
import { DAILY_JOBS, HANDLERS, type JobHandler } from "./handlers.js";
import { claimNext, complete, enqueue, fail, type Job, recoverStale } from "./queue.js";
import { dailyKey, shopTime } from "./rules.js";

/** Planifie les tâches quotidiennes du jour (sans doublon grâce à la clé `type:jour`). */
export async function scheduleDaily(deps: Deps, jobs = DAILY_JOBS): Promise<void> {
  const day = businessDate(deps.now());
  for (const { type, at } of jobs) {
    await enqueue(deps, { type, payload: { day }, runAt: shopTime(day, at), dedupKey: dailyKey(type, day) });
  }
}

/** Exécute une tâche prise : terminée si le gestionnaire réussit, sinon rejouée plus tard ou classée en échec. */
export async function runJob(deps: Deps, job: Job, handlers: Record<string, JobHandler> = HANDLERS) {
  const handler = handlers[job.type];
  try {
    if (!handler) throw new Error(`Type de tâche inconnu : ${job.type}`);
    await handler(deps, job);
    await complete(deps, job.id);
    return "done" as const;
  } catch (err) {
    return fail(deps, job, err);
  }
}

/** Un passage du processus de tâches : reprise des tâches abandonnées, planification du jour, tâches dues. */
export async function tick(deps: Deps, handlers: Record<string, JobHandler> = HANDLERS, limit = 20) {
  await recoverStale(deps);
  await scheduleDaily(deps);
  let ran = 0;
  for (let job = await claimNext(deps); job; job = ran < limit ? await claimNext(deps) : null) {
    ran++;
    await runJob(deps, job, handlers);
  }
  // Les notifications en attente partent par Web Push à chaque passage ; un échec d'envoi ne casse pas la boucle.
  try {
    await dispatchPushNotifications(deps);
  } catch (err) {
    console.error("Envoi Web Push en erreur :", err);
  }
  return ran;
}

/** Lance la boucle : un passage tout de suite, puis à intervalle régulier, sans chevauchement. */
export function startWorker(
  deps: Deps,
  intervalMs = 60_000,
  handlers: Record<string, JobHandler> = HANDLERS,
) {
  let busy = false;
  const pass = async () => {
    if (busy) return;
    busy = true;
    try {
      await tick(deps, handlers);
    } catch (err) {
      console.error("Passage des tâches planifiées en erreur :", err);
    } finally {
      busy = false;
    }
  };
  void pass();
  const timer = setInterval(pass, intervalMs);
  return () => clearInterval(timer);
}
