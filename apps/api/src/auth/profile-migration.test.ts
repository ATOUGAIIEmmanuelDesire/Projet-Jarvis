import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MIGRATIONS_DIR, schema } from "@jarvis/db";
import { notificationSettings } from "@jarvis/shared";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestApp } from "../testing/db.js";

describe("migration des destinataires caissiers", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it("remplace et déduplique les destinataires sans dépasser les deux profils autorisés", async () => {
    const key = "notification_recipients";
    await t.deps.db.insert(schema.settings).values({
      key,
      value: JSON.stringify({
        reminders: ["admin", "gerant", "caissier"],
        stockAlerts: ["gerant", "caissier"],
        reports: ["admin"],
        reportEmails: ["direction@exemple.test"],
      }),
    });
    const migration = readFileSync(join(MIGRATIONS_DIR, "0018_profils_metier.sql"), "utf8");
    const statement = migration
      .split("--> statement-breakpoint")
      .find((part) => part.trimStart().startsWith("UPDATE settings"));
    if (!statement) throw new Error("Migration des notifications introuvable");
    await t.deps.db.execute(sql.raw(statement));
    const [row] = await t.deps.db.select().from(schema.settings).where(eq(schema.settings.key, key));
    const migres = notificationSettings.parse(JSON.parse(row?.value ?? "{}"));
    // jsonb_agg(DISTINCT …) ne garantit aucun ordre : on compare les ensembles de destinataires.
    expect([...migres.reminders].sort()).toEqual(["admin", "gerant"]);
    expect(migres.stockAlerts).toEqual(["gerant"]);
    expect(migres.reports).toEqual(["admin"]);
    expect(migres.reportEmails).toEqual(["direction@exemple.test"]);
  });
});
