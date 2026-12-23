import { readFileSync } from "node:fs";
import { join } from "node:path";
import { MIGRATIONS_DIR, schema } from "@jarvis/db";
import { notificationSettings } from "@jarvis/shared";
import { eq, sql } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addUser, createTestApp } from "../testing/db.js";

describe("migration des cinq profils", () => {
  let t: Awaited<ReturnType<typeof createTestApp>>;

  beforeAll(async () => {
    t = await createTestApp();
  });
  afterAll(() => t.close());

  it("réécrit les destinataires pdg en administrateur dans les réglages de notification", async () => {
    const key = "notification_recipients";
    await t.deps.db.insert(schema.settings).values({
      key,
      value: JSON.stringify({
        reminders: ["gerant"],
        stockAlerts: ["pdg", "gerant"],
        reports: ["pdg"],
        reportEmails: ["direction@exemple.test"],
      }),
    });
    const migration = readFileSync(join(MIGRATIONS_DIR, "0021_cinq_profils.sql"), "utf8");
    const statement = migration
      .split("--> statement-breakpoint")
      .find((part) => part.trimStart().startsWith("UPDATE settings"));
    if (!statement) throw new Error("Migration des notifications introuvable");
    await t.deps.db.execute(sql.raw(statement));
    const [row] = await t.deps.db.select().from(schema.settings).where(eq(schema.settings.key, key));
    const migres = notificationSettings.parse(JSON.parse(row?.value ?? "{}"));
    // jsonb_agg(DISTINCT …) ne garantit aucun ordre : on compare les ensembles de destinataires.
    expect(migres.reminders).toEqual(["gerant"]);
    expect([...migres.stockAlerts].sort()).toEqual(["admin", "gerant"]);
    expect(migres.reports).toEqual(["admin"]);
    expect(migres.reportEmails).toEqual(["direction@exemple.test"]);
  });

  it("la contrainte des profils accepte les cinq valeurs et refuse les anciennes", async () => {
    const userId = await addUser(t.deps, "contrainte-roles", ["gerant"]);
    for (const role of ["admin", "vendeur", "comptabilite", "livreur"]) {
      await t.deps.db.execute(
        sql.raw(`insert into user_roles (user_id, role) values ('${userId}', '${role}')`),
      );
    }
    await expect(
      t.deps.db.execute(sql.raw(`insert into user_roles (user_id, role) values ('${userId}', 'pdg')`)),
    ).rejects.toThrow();
    await expect(
      t.deps.db.execute(sql.raw(`insert into user_roles (user_id, role) values ('${userId}', 'caissier')`)),
    ).rejects.toThrow();
    await t.deps.db.execute(sql.raw(`delete from user_roles where user_id = '${userId}'`));
  });
});
