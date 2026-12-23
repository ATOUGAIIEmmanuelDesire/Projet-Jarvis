import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { hashPassword, MIGRATIONS_DIR, schema } from "@jarvis/db";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Deps } from "../http.js";
import { login } from "./service.js";

/**
 * Recette de migration sur une copie de données legacy : la base est figée à la
 * migration 0017 (ancien modèle à quatre profils), remplie de comptes caissier,
 * de sessions actives et de réglages d'avant la refonte, puis migrée jusqu'aux cinq profils.
 */
function legacyMigrationsDir() {
  const dir = mkdtempSync(join(tmpdir(), "jarvis-legacy-"));
  mkdirSync(join(dir, "meta"));
  const journal = JSON.parse(readFileSync(join(MIGRATIONS_DIR, "meta/_journal.json"), "utf8")) as {
    entries: { idx: number; tag: string }[];
  };
  const entries = journal.entries.filter((entry) => entry.idx <= 17);
  for (const entry of entries) {
    copyFileSync(join(MIGRATIONS_DIR, `${entry.tag}.sql`), join(dir, `${entry.tag}.sql`));
  }
  writeFileSync(join(dir, "meta/_journal.json"), JSON.stringify({ ...journal, entries }));
  return dir;
}

const PASSWORD = "mot-de-passe-legacy";

describe("migrations 0018 à 0021 sur une copie de données legacy", () => {
  let client: PGlite;
  let db: ReturnType<typeof drizzle>;
  const ids: Record<string, string> = {};

  const rolesOf = async (userId: string) =>
    (await db.select().from(schema.userRoles).where(eq(schema.userRoles.userId, userId))).map((r) => r.role);
  const insertUser = async (username: string, roles: string[], activeRole: string) => {
    const [user] = await db
      .insert(schema.users)
      .values({ username, displayName: username, passwordHash: await hashPassword(PASSWORD) })
      .returning({ id: schema.users.id });
    const id = user?.id ?? "";
    await db.insert(schema.userRoles).values(roles.map((role) => ({ userId: id, role })));
    await db.insert(schema.sessions).values({
      tokenHash: `empreinte-${username}`,
      userId: id,
      activeRole,
      expiresAt: new Date("2027-01-01T00:00:00.000Z"),
    });
    ids[username] = id;
    return id;
  };
  const sessionRole = async (userId: string) =>
    (await db.select().from(schema.sessions).where(eq(schema.sessions.userId, userId)))[0]?.activeRole;

  beforeAll(async () => {
    client = new PGlite();
    db = drizzle(client, { schema });
    // 1. La base est montée uniquement jusqu'à la migration 0017 (ancien modèle).
    await migrate(db, { migrationsFolder: legacyMigrationsDir() });

    // 2. Données legacy réalistes : tous les cas de figure de l'ancien modèle.
    await insertUser("caissier-simple", ["caissier"], "caissier");
    await insertUser("caissier-et-gerant", ["caissier", "gerant"], "caissier");
    await insertUser("gerant-livreur", ["gerant", "livreur"], "livreur");
    await insertUser("livreur-simple", ["livreur"], "livreur");
    await insertUser("direction", ["pdg"], "pdg");
    await db.insert(schema.settings).values({
      key: "notification_recipients",
      value: JSON.stringify({
        reminders: ["caissier", "gerant"],
        stockAlerts: ["pdg", "caissier"],
        reports: ["caissier"],
        reportEmails: ["direction@cocosab.test"],
      }),
    });
    // Une vente passée par le caissier avant la migration doit survivre intacte.
    await db.insert(schema.sales).values({
      number: "V-LEGACY-0001",
      customerName: "Client legacy",
      paymentMethod: "cash",
      total: 6800,
      authorId: ids["caissier-simple"] ?? "",
    });

    // 3. Les migrations 0018 à 0021 sont appliquées sur cette copie.
    await migrate(db, { migrationsFolder: MIGRATIONS_DIR });
  });
  afterAll(() => client.close());

  it("convertit le caissier simple en gérant, session comprise", async () => {
    expect(await rolesOf(ids["caissier-simple"] ?? "")).toEqual(["gerant"]);
    expect(await sessionRole(ids["caissier-simple"] ?? "")).toBe("gerant");
  });

  it("ne duplique pas le profil gérant quand le compte l'avait déjà", async () => {
    expect(await rolesOf(ids["caissier-et-gerant"] ?? "")).toEqual(["gerant"]);
    expect(await sessionRole(ids["caissier-et-gerant"] ?? "")).toBe("gerant");
  });

  it("retire le profil livreur redondant du gérant et repasse sa session en gérance", async () => {
    expect(await rolesOf(ids["gerant-livreur"] ?? "")).toEqual(["gerant"]);
    expect(await sessionRole(ids["gerant-livreur"] ?? "")).toBe("gerant");
  });

  it("ne touche pas au livreur simple et convertit le PDG en administrateur", async () => {
    expect(await rolesOf(ids["livreur-simple"] ?? "")).toEqual(["livreur"]);
    expect(await sessionRole(ids["livreur-simple"] ?? "")).toBe("livreur");
    expect(await rolesOf(ids.direction ?? "")).toEqual(["admin"]);
    expect(await sessionRole(ids.direction ?? "")).toBe("admin");
  });

  it("réécrit les destinataires de notifications en dédupliquant", async () => {
    const [row] = await db
      .select()
      .from(schema.settings)
      .where(eq(schema.settings.key, "notification_recipients"));
    const parsed = JSON.parse(row?.value ?? "{}") as Record<string, string[]>;
    // Les listes de destinataires sont des ensembles : l'ordre n'a pas de signification métier.
    const sorted = Object.fromEntries(Object.entries(parsed).map(([key, value]) => [key, [...value].sort()]));
    expect(sorted).toEqual({
      reminders: ["gerant"],
      stockAlerts: ["admin", "gerant"],
      reports: ["gerant"],
      reportEmails: ["direction@cocosab.test"],
    });
  });

  it("conserve intactes les ventes passées avant la migration", async () => {
    const sales = await db.select().from(schema.sales);
    expect(sales).toHaveLength(1);
    expect(sales[0]).toMatchObject({
      number: "V-LEGACY-0001",
      total: 6800,
      authorId: ids["caissier-simple"],
    });
  });

  it("crée la table des droits personnalisés, prête à l'emploi", async () => {
    await db.insert(schema.userPermissions).values({
      userId: ids["caissier-simple"] ?? "",
      permission: "cash.close",
      enabled: false,
    });
    const rows = await db.select().from(schema.userPermissions);
    expect(rows).toEqual([{ userId: ids["caissier-simple"], permission: "cash.close", enabled: false }]);
  });

  it("l'ancien caissier se connecte après migration et devient gérant actif", async () => {
    const deps = {
      db,
      now: () => new Date("2026-11-24T08:00:00.000Z"),
      sessionIdleMinutes: 30,
      mfaEncryptionKey: "0".repeat(64),
    } as unknown as Deps;
    const result = await login(deps, "caissier-simple", PASSWORD);
    expect(result).toMatchObject({
      user: { roles: ["gerant"], activeRole: "gerant" },
    });
  });

  it("l'ancien PDG se connecte après migration avec le profil administrateur", async () => {
    const deps = {
      db,
      now: () => new Date("2026-11-24T08:00:00.000Z"),
      sessionIdleMinutes: 30,
      mfaEncryptionKey: "0".repeat(64),
    } as unknown as Deps;
    const result = await login(deps, "direction", PASSWORD);
    expect(result).toMatchObject({
      user: { roles: ["admin"], activeRole: "admin" },
    });
  });
});
