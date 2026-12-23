import { schema } from "@jarvis/db";
import { and, eq, inArray, like, lt } from "drizzle-orm";
import { z } from "zod";
import { reminders } from "../canal/service.js";
import { businessDate } from "../cash/rules.js";
import { emailReports } from "../documents/email.js";
import type { Deps } from "../http.js";
import { readNotificationSettings } from "../notifications/settings.js";
import { stockAlerts } from "../stock/service.js";
import type { Job } from "./queue.js";

const {
  sessions,
  idempotencyKeys,
  scheduledJobs,
  cashRegisters,
  cashClosures,
  notifications,
  settings: dbSettings,
  mfaChallenges,
  trustedDevices,
} = schema;

export type JobHandler = (deps: Deps, job: Job) => Promise<void>;

const DAY_MS = 24 * 3_600_000;

/** Durée de conservation des clés d'idempotence et des tâches terminées. Un téléphone hors ligne plus longtemps
 * renverrait une opération déjà reçue sans la reconnaître : 30 jours laissent une large marge. */
export const RETENTION_DAYS = 30;

/** Nettoyage nocturne : sessions expirées, clés d'idempotence et tâches terminées anciennes. Le journal n'est jamais touché. */
export const cleanup: JobHandler = async (deps) => {
  const now = deps.now();
  const before = new Date(now.getTime() - RETENTION_DAYS * DAY_MS);
  await deps.db.delete(sessions).where(lt(sessions.expiresAt, now));
  await deps.db.delete(mfaChallenges).where(lt(mfaChallenges.expiresAt, now));
  await deps.db.delete(trustedDevices).where(lt(trustedDevices.expiresAt, now));
  await deps.db.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, before));
  await deps.db
    .delete(scheduledJobs)
    .where(and(eq(scheduledJobs.status, "done"), lt(scheduledJobs.finishedAt, before)));
  const markerRows = await deps.db
    .select({ key: dbSettings.key })
    .from(dbSettings)
    .where(like(dbSettings.key, "job_effect:%"));
  const beforeDay = before.toISOString().slice(0, 10);
  const expiredMarkers = markerRows
    .filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.key.slice(-10)) && row.key.slice(-10) < beforeDay)
    .map((row) => row.key);
  if (expiredMarkers.length) await deps.db.delete(dbSettings).where(inArray(dbSettings.key, expiredMarkers));
};

const dayPayload = z.object({ day: z.iso.date() });

/** « Journée non clôturée » : le soir, l'administrateur est prévenu des caisses actives sans comptage du jour. */
export const unclosedDayCheck: JobHandler = async (deps, job) => {
  const { day } = dayPayload.parse({ day: businessDate(deps.now()), ...job.payload });
  const active = await deps.db.select().from(cashRegisters).where(eq(cashRegisters.active, true));
  if (active.length === 0) return;
  const closed = await deps.db
    .select({ registerId: cashClosures.registerId })
    .from(cashClosures)
    .where(
      and(
        eq(cashClosures.businessDate, day),
        inArray(
          cashClosures.registerId,
          active.map((r) => r.id),
        ),
      ),
    );
  const closedIds = new Set(closed.map((c) => c.registerId));
  const open = active.filter((r) => !closedIds.has(r.id));
  if (open.length === 0) return;
  await deps.db.insert(notifications).values({
    recipientRole: "admin",
    message: `Journée du ${day} non clôturée : ${open.map((r) => `« ${r.label} »`).join(", ")}`,
    createdAt: deps.now(),
  });
};

const dayLabel = (day: string) => day.split("-").reverse().join("/");

async function notifyOnce(deps: Deps, role: string, message: string): Promise<void> {
  const [existing] = await deps.db
    .select({ id: notifications.id })
    .from(notifications)
    .where(and(eq(notifications.recipientRole, role), eq(notifications.message, message)))
    .limit(1);
  if (!existing) await deps.db.insert(notifications).values({ recipientRole: role, message });
}

/** Rapports du soir en pièces jointes PDF, limités aux adresses choisies par l'administrateur. */
export const eveningReportPack: JobHandler = async (deps, job) => {
  const { day } = dayPayload.parse({ day: businessDate(deps.now()), ...job.payload });
  const settings = await readNotificationSettings(deps);
  let sent = false;
  if (deps.mailer && settings.reportEmails.length > 0) {
    const marker = `job_effect:evening_report_email:${day}`;
    const [alreadySent] = await deps.db.select().from(dbSettings).where(eq(dbSettings.key, marker));
    if (!alreadySent) {
      await emailReports(deps, null, {
        reports: ["sales", "x", "cash", "stock"],
        format: "pdf",
        date: day,
      });
      await deps.db.insert(dbSettings).values({ key: marker, value: "sent" }).onConflictDoNothing();
    }
    sent = true;
  }
  const message = sent
    ? `Rapports du soir du ${dayLabel(day)} envoyés aux destinataires configurés.`
    : `Rapports du soir du ${dayLabel(day)} : envoi e-mail non configuré; consulter JARVIS.`;
  for (const role of settings.reports) await notifyOnce(deps, role, message);
};

/** Les liens WhatsApp restent manuels (aucune API/SMS payant n'est utilisé). */
export const canalRenewalReminders: JobHandler = async (deps, job) => {
  const { day } = dayPayload.parse({ day: businessDate(deps.now()), ...job.payload });
  const settings = await readNotificationSettings(deps);
  const due = await reminders(deps, 7, "fr");
  for (const subscriber of due) {
    const eta =
      subscriber.daysLeft === null
        ? "échéance proche"
        : subscriber.daysLeft < 0
          ? `en retard de ${Math.abs(subscriber.daysLeft)} jour(s)`
          : subscriber.daysLeft === 0
            ? "échéance aujourd'hui"
            : `dans ${subscriber.daysLeft} jour(s)`;
    const message = `Canal+ ${dayLabel(day)} : ${subscriber.name}, ${eta}. Relancer : ${subscriber.whatsappUrl}`;
    for (const role of settings.reminders) await notifyOnce(deps, role, message);
  }
};

/** Alerte quotidienne des niveaux déjà sous les seuils paramétrés, sans doublon après reprise d'un job. */
export const lowStockAlerts: JobHandler = async (deps, job) => {
  const { day } = dayPayload.parse({ day: businessDate(deps.now()), ...job.payload });
  const settings = await readNotificationSettings(deps);
  const low = await stockAlerts(deps);
  for (const level of low) {
    const message = `Stock bas ${dayLabel(day)} : ${level.brandName} ${level.formatLabel}, ${level.full} pleine(s) (seuil ${level.threshold}).`;
    for (const role of settings.stockAlerts) await notifyOnce(deps, role, message);
  }
};

/** Gestionnaires connus, par type de tâche. */
export const HANDLERS: Record<string, JobHandler> = {
  cleanup,
  unclosed_day_check: unclosedDayCheck,
  evening_report_pack: eveningReportPack,
  canal_renewal_reminders: canalRenewalReminders,
  low_stock_alerts: lowStockAlerts,
};

/** Tâches quotidiennes, à l'heure de la boutique (« HH:MM »). */
export const DAILY_JOBS: { type: keyof typeof HANDLERS; at: string }[] = [
  { type: "cleanup", at: "03:00" },
  { type: "canal_renewal_reminders", at: "08:00" },
  { type: "low_stock_alerts", at: "08:05" },
  { type: "unclosed_day_check", at: "21:30" },
  { type: "evening_report_pack", at: "21:45" },
];
