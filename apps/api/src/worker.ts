import "./env.js";
import { createDb } from "@jarvis/db";
import { startWorker } from "./jobs/worker.js";
import { mailerFromEnv } from "./notifications/mailer.js";
import { pushSenderFromEnv } from "./notifications/push.js";

/** Processus de tâches planifiées : même code et même base que l'API, lancé à part (architecture, « Backend »). */
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error("DATABASE_URL absente : le processus de tâches ne peut pas démarrer.");
  process.exit(1);
}
const { db, close } = createDb(databaseUrl);
const mailer = mailerFromEnv(process.env);
const push = pushSenderFromEnv(process.env);
const stop = startWorker(
  {
    db,
    now: () => new Date(),
    sessionIdleMinutes: Number(process.env.SESSION_IDLE_MINUTES ?? 30),
    ...(mailer ? { mailer } : {}),
    ...(push ? { push } : {}),
    ...(process.env.JARVIS_MFA_ENCRYPTION_KEY
      ? { mfaEncryptionKey: process.env.JARVIS_MFA_ENCRYPTION_KEY }
      : {}),
  },
  Number(process.env.JOBS_INTERVAL_MS) || 60_000,
);
console.log("Processus de tâches JARVIS démarré");

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    stop();
    void close().finally(() => process.exit(0));
  });
}
