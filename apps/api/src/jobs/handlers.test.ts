import { schema } from "@jarvis/db";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, createTestApp } from "../testing/db.js";
import { canalRenewalReminders, eveningReportPack, lowStockAlerts } from "./handlers.js";
import { enqueue } from "./queue.js";

const { notifications, brands, formats, stockMoves, canalFormulas, canalSubscribers, settings, auditLog } =
  schema;

describe("automatisations métier", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;
  let gerantId: string;

  beforeAll(async () => {
    t = await createTestApp();
    await addUser(t.deps, "pdg-jobs", ["admin"]);
    gerantId = await addUser(t.deps, "gerant-jobs", ["gerant"]);
  });
  afterAll(() => t.close());

  it("envoie les quatre PDF configurés sans doublon après une reprise réussie", async () => {
    const sent: { to: string[]; attachments: { filename: string }[] }[] = [];
    t.deps.mailer = {
      send: async (message) => {
        sent.push({ to: message.to, attachments: message.attachments });
      },
    };
    await t.deps.db.insert(settings).values({
      key: "notification_recipients",
      value: JSON.stringify({
        reminders: ["gerant"],
        stockAlerts: ["admin", "gerant"],
        reports: ["admin"],
        reportEmails: ["direction@example.com"],
      }),
    });
    const job = await enqueue(t.deps, { type: "evening_report_pack", payload: { day: "2026-11-24" } });
    if (!job) throw new Error("job non créé");

    await eveningReportPack(t.deps, job);
    await eveningReportPack(t.deps, job);

    expect(sent).toHaveLength(1);
    expect(sent[0]?.to).toEqual(["direction@example.com"]);
    expect(sent[0]?.attachments.map((file) => file.filename)).toEqual([
      "sales-2026-11-24.pdf",
      "x-2026-11-24.pdf",
      "cash-2026-11-24.pdf",
      "stock-2026-11-24.pdf",
    ]);
    expect(
      await t.deps.db
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.recipientRole, "admin"),
            eq(notifications.message, "Rapports du soir du 24/11/2026 envoyés aux destinataires configurés."),
          ),
        ),
    ).toHaveLength(1);
    const [audit] = await t.deps.db.select().from(auditLog).where(eq(auditLog.action, "report.email"));
    expect(audit?.actorId).toBeNull();
  });

  it("crée une relance Canal+ quotidienne avec lien WhatsApp, sans doublon au retry", async () => {
    const [formula] = await t.deps.db
      .insert(canalFormulas)
      .values({ name: "Essentiel", price: 10000, months: 1 })
      .returning();
    if (!formula) throw new Error("formule non créée");
    await t.deps.db.insert(canalSubscribers).values({
      name: "Client Test",
      searchKey: "client test",
      phone: "600000001",
      decoderNumber: "TEST-001",
      formulaId: formula.id,
      expiresOn: "2026-11-30",
    });
    const job = await enqueue(t.deps, { type: "canal_renewal_reminders", payload: { day: "2026-11-24" } });
    if (!job) throw new Error("job non créé");

    await canalRenewalReminders(t.deps, job);
    await canalRenewalReminders(t.deps, job);

    const rows = await t.deps.db
      .select()
      .from(notifications)
      .where(eq(notifications.recipientRole, "gerant"));
    expect(rows.filter((row) => row.message.includes("Client Test"))).toHaveLength(1);
    expect(rows.find((row) => row.message.includes("Client Test"))?.message).toContain(
      "https://wa.me/237600000001",
    );
  });

  it("alerte les rôles configurés du stock sous le seuil sans répéter à la reprise", async () => {
    const [brand] = await t.deps.db.insert(brands).values({ name: "TEST GAZ" }).returning();
    const [format] = await t.deps.db
      .insert(formats)
      .values({ label: "Test 12 kg", weightGrams: 12000 })
      .returning();
    if (!brand || !format) throw new Error("catalogue non créé");
    await t.deps.db.insert(stockMoves).values({
      brandId: brand.id,
      formatId: format.id,
      state: "full",
      delta: 2,
      reason: "reception",
      authorId: gerantId,
    });
    const job = await enqueue(t.deps, { type: "low_stock_alerts", payload: { day: "2026-11-24" } });
    if (!job) throw new Error("job non créé");

    await lowStockAlerts(t.deps, job);
    await lowStockAlerts(t.deps, job);

    for (const role of ["admin", "gerant"]) {
      const rows = await t.deps.db
        .select()
        .from(notifications)
        .where(
          and(
            eq(notifications.recipientRole, role),
            eq(notifications.message, "Stock bas 24/11/2026 : TEST GAZ Test 12 kg, 2 pleine(s) (seuil 5)."),
          ),
        );
      expect(rows).toHaveLength(1);
    }
  });
});
