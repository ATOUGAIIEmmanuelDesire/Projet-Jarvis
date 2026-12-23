import { schema } from "@jarvis/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { addUser, authGet, createTestApp, jsonPost } from "../testing/db.js";
import { cleanup, RETENTION_DAYS } from "./handlers.js";
import { claimNext, enqueue, recoverStale, STALE_AFTER_MS } from "./queue.js";
import { dailyKey, retryDelayMs, shopTime } from "./rules.js";
import { runJob, scheduleDaily, startWorker, tick } from "./worker.js";

const {
  scheduledJobs,
  notifications,
  sessions,
  idempotencyKeys,
  cashClosures,
  cashRegisters,
  mfaChallenges,
  trustedDevices,
} = schema;
const UNKNOWN = "3f1b1c1e-8a53-4c1e-9b0e-5d1a2b3c4d5e";

describe("règles des tâches", () => {
  it("repousse les essais de 1, 5 puis 25 minutes, plafonné à une heure", () => {
    expect([1, 2, 3, 10].map(retryDelayMs)).toEqual([60_000, 300_000, 1_500_000, 3_600_000]);
  });

  it("convertit une heure de la boutique (UTC+1) en instant UTC", () => {
    expect(shopTime("2026-11-24", "21:30").toISOString()).toBe("2026-11-24T20:30:00.000Z");
    expect(shopTime("2026-11-24", "00:00").toISOString()).toBe("2026-11-23T23:00:00.000Z");
    expect(dailyKey("cleanup", "2026-11-24")).toBe("cleanup:2026-11-24");
  });
});

describe("file de tâches", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  const jobOf = async (id: string) =>
    (await t.deps.db.select().from(scheduledJobs).where(eq(scheduledJobs.id, id)))[0];
  const pdgNotes = () =>
    t.deps.db.select().from(notifications).where(eq(notifications.recipientRole, "admin"));

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.close();
  });

  it("ne planifie pas deux fois la même tâche et ne prend que les tâches dues", async () => {
    const later = new Date(t.deps.now().getTime() + 60_000);
    const job = await enqueue(t.deps, { type: "essai", runAt: later, dedupKey: "essai:1" });
    expect(job?.status).toBe("pending");
    expect(await enqueue(t.deps, { type: "essai", dedupKey: "essai:1" })).toBeNull();
    expect(await claimNext(t.deps)).toBeNull();

    t.clock.advanceMinutes(1);
    const claimed = await claimNext(t.deps);
    expect(claimed).toMatchObject({ id: job?.id, status: "running", attempts: 1 });
    expect(await claimNext(t.deps)).toBeNull();
    if (claimed) await runJob(t.deps, claimed, { essai: async () => {} });
  });

  it("termine une tâche réussie", async () => {
    await enqueue(t.deps, { type: "ok" });
    const job = await claimNext(t.deps);
    if (!job) throw new Error("tâche non prise");
    expect(await runJob(t.deps, job, { ok: async () => {} })).toBe("done");
    expect(await jobOf(job.id)).toMatchObject({ status: "done", lastError: null });
  });

  it("rejoue une tâche en échec plus tard, puis la signale au PDG quand les essais sont épuisés", async () => {
    const created = await enqueue(t.deps, { type: "panne", maxAttempts: 2 });
    if (!created) throw new Error("tâche non créée");
    const boom = {
      panne: async () => {
        throw new Error("SMTP injoignable");
      },
    };
    const first = await claimNext(t.deps);
    if (!first) throw new Error("tâche non prise");
    expect(await runJob(t.deps, first, boom)).toBe("pending");
    const retried = await jobOf(created.id);
    expect(retried).toMatchObject({ status: "pending", attempts: 1, lastError: "SMTP injoignable" });
    expect(retried?.runAt.getTime()).toBe(t.deps.now().getTime() + retryDelayMs(1));
    expect(await claimNext(t.deps)).toBeNull();

    const before = (await pdgNotes()).length;
    t.clock.advanceMinutes(1);
    const second = await claimNext(t.deps);
    if (!second) throw new Error("tâche non reprise");
    expect(await runJob(t.deps, second, boom)).toBe("failed");
    expect(await jobOf(created.id)).toMatchObject({ status: "failed", attempts: 2 });
    const notes = await pdgNotes();
    expect(notes).toHaveLength(before + 1);
    expect(notes.at(-1)?.message).toContain("« panne » en échec après 2 essais : SMTP injoignable");
  });

  it("refuse un type de tâche inconnu", async () => {
    const created = await enqueue(t.deps, { type: "inconnue", maxAttempts: 1 });
    const job = await claimNext(t.deps);
    if (!job || !created) throw new Error("tâche non prise");
    expect(await runJob(t.deps, job, {})).toBe("failed");
    expect((await jobOf(created.id))?.lastError).toBe("Type de tâche inconnu : inconnue");
  });

  it("reprend une tâche abandonnée par un processus arrêté, ou la classe en échec", async () => {
    const a = await enqueue(t.deps, { type: "longue", maxAttempts: 3 });
    const b = await enqueue(t.deps, { type: "longue", maxAttempts: 1 });
    await claimNext(t.deps);
    await claimNext(t.deps);
    expect(await recoverStale(t.deps)).toBe(0);
    t.clock.advanceMinutes(STALE_AFTER_MS / 60_000 + 1);
    expect(await recoverStale(t.deps)).toBe(2);
    expect((await jobOf(a?.id ?? ""))?.status).toBe("pending");
    expect((await jobOf(b?.id ?? ""))?.status).toBe("failed");
  });
});

describe("processus de tâches", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let gerantId: string;
  const pdgNotes = async () =>
    (await t.deps.db.select().from(notifications).where(eq(notifications.recipientRole, "admin"))).map(
      (n) => n.message,
    );

  beforeAll(async () => {
    t = await createTestApp();
    gerantId = await addUser(t.deps, "gerant", ["gerant"]);
  });
  afterAll(async () => {
    await t.close();
  });

  it("nettoie les sessions expirées et les clés anciennes, sans toucher aux récentes", async () => {
    const now = t.deps.now();
    const old = new Date(now.getTime() - (RETENTION_DAYS + 1) * 86_400_000);
    await t.deps.db.insert(sessions).values([
      { tokenHash: "expiree", userId: gerantId, activeRole: "gerant", expiresAt: old },
      {
        tokenHash: "valide",
        userId: gerantId,
        activeRole: "gerant",
        expiresAt: new Date(now.getTime() + 60_000),
      },
    ]);
    await t.deps.db.insert(idempotencyKeys).values([
      { key: "ancienne", userId: gerantId, requestHash: "h", status: 200, response: {}, createdAt: old },
      { key: "recente", userId: gerantId, requestHash: "h", status: 200, response: {}, createdAt: now },
    ]);
    await t.deps.db.insert(mfaChallenges).values({
      tokenHash: "challenge-expire",
      userId: gerantId,
      expiresAt: old,
    });
    await t.deps.db.insert(trustedDevices).values({
      userId: gerantId,
      tokenHash: "device-expire",
      label: "Ancien appareil",
      expiresAt: old,
    });
    const job = await enqueue(t.deps, { type: "cleanup" });
    if (!job) throw new Error("tâche non créée");
    await cleanup(t.deps, job);
    expect((await t.deps.db.select().from(sessions)).map((s) => s.tokenHash)).toEqual(["valide"]);
    expect((await t.deps.db.select().from(idempotencyKeys)).map((k) => k.key)).toEqual(["recente"]);
    expect(await t.deps.db.select().from(mfaChallenges)).toHaveLength(0);
    expect(await t.deps.db.select().from(trustedDevices)).toHaveLength(0);
  });

  it("planifie les tâches du jour une seule fois et les lance à leur heure", async () => {
    // 09:00 à la boutique : le nettoyage de 03:00 est dû, le contrôle de clôture de 21:30 pas encore.
    expect(await tick(t.deps)).toBeGreaterThanOrEqual(1);
    await scheduleDaily(t.deps);
    const daily = await t.deps.db.select().from(scheduledJobs);
    expect(daily.filter((j) => j.dedupKey === "cleanup:2026-11-24")).toMatchObject([{ status: "done" }]);
    expect(daily.filter((j) => j.dedupKey === "unclosed_day_check:2026-11-24")).toMatchObject([
      { status: "pending" },
    ]);
    expect(daily.filter((j) => j.dedupKey === "canal_renewal_reminders:2026-11-24")).toMatchObject([
      { status: "done" },
    ]);
    expect(daily.filter((j) => j.dedupKey === "low_stock_alerts:2026-11-24")).toMatchObject([
      { status: "done" },
    ]);
    expect(daily.filter((j) => j.dedupKey === "evening_report_pack:2026-11-24")).toMatchObject([
      { status: "pending" },
    ]);
    expect(await pdgNotes()).toHaveLength(0);
  });

  it("prévient le PDG le soir des caisses actives non clôturées", async () => {
    const active = await t.deps.db.select().from(cashRegisters).where(eq(cashRegisters.active, true));
    const [first, ...others] = active;
    if (!first) throw new Error("aucune caisse active");
    await t.deps.db.insert(cashClosures).values({
      registerId: first.id,
      businessDate: "2026-11-24",
      theoreticalAmount: 0,
      countedAmount: 0,
      gap: 0,
      authorId: gerantId,
    });
    t.clock.advanceMinutes(12 * 60 + 31);
    expect(await tick(t.deps)).toBe(1);
    const [message] = await pdgNotes();
    expect(message).toContain("Journée du 2026-11-24 non clôturée");
    expect(message).not.toContain(first.label);
    for (const r of others) expect(message).toContain(`« ${r.label} »`);
    expect(await tick(t.deps)).toBe(0);
  });

  it("tourne en boucle sans chevauchement et survit à un passage en erreur", async () => {
    const seen: string[] = [];
    await enqueue(t.deps, { type: "boucle" });
    const stop = startWorker(t.deps, 5, {
      boucle: async (_deps, job) => {
        seen.push(job.id);
      },
    });
    await vi.waitFor(() => expect(seen).toHaveLength(1));
    stop();

    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const broken = { ...t.deps, db: undefined as unknown as typeof t.deps.db };
    const stopBroken = startWorker(broken, 5);
    await vi.waitFor(() => expect(error).toHaveBeenCalled());
    stopBroken();
    error.mockRestore();
  });
});

describe("suivi des tâches (API)", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let pdg: string;
  let gerant: string;
  let n = 0;
  const post = (path: string, token = pdg) =>
    t.app.request(
      `/api/v1${path}`,
      jsonPost({}, token, { "Idempotency-Key": `cle-jobs-${++n}-${Math.random()}` }),
    );

  beforeAll(async () => {
    t = await createTestApp();
    await addUser(t.deps, "admin", ["admin"]);
    await addUser(t.deps, "gerant", ["gerant"]);
    pdg = await t.tokenFor("admin");
    gerant = await t.tokenFor("gerant");
  });
  afterAll(async () => {
    await t.close();
  });

  it("liste les tâches et relance une tâche en échec, réservé au PDG", async () => {
    const created = await enqueue(t.deps, { type: "inconnue", maxAttempts: 1 });
    const job = await claimNext(t.deps);
    if (!job || !created) throw new Error("tâche non prise");
    await runJob(t.deps, job, {});

    expect((await t.app.request("/api/v1/jobs", authGet(gerant))).status).toBe(403);
    const failed = (await (await t.app.request("/api/v1/jobs?status=failed", authGet(pdg))).json()) as {
      id: string;
    }[];
    expect(failed.map((j) => j.id)).toEqual([created.id]);
    expect((await t.app.request("/api/v1/jobs?status=bidon", authGet(pdg))).status).toBe(422);

    expect((await post(`/jobs/${created.id}/retry`, gerant)).status).toBe(403);
    const res = await post(`/jobs/${created.id}/retry`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "pending", attempts: 0 });
    expect((await post(`/jobs/${created.id}/retry`)).status).toBe(409);
    expect((await post(`/jobs/${UNKNOWN}/retry`)).status).toBe(404);

    const audit = await t.deps.db
      .select()
      .from(schema.auditLog)
      .where(eq(schema.auditLog.action, "job.retry"));
    expect(audit).toHaveLength(1);
  });
});
