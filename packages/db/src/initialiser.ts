import { sql } from "drizzle-orm";
import { createDb } from "./client.js";
import { hashPassword } from "./password.js";
import { REGISTERS } from "./registers.js";
import { cashRegisters, userRoles, users } from "./schema.js";

/**
 * Initialisation d'une base VIDE (production ou démonstration) : uniquement la structure obligatoire.
 * - les six caisses prévues par le cahier des charges ;
 * - un premier compte administrateur, créé seulement si la base n'a encore aucun utilisateur.
 * Aucune marque, aucun format, aucun prix, aucun stock : l'administrateur saisit tout depuis l'application.
 */
export async function initialiser(
  databaseUrl: string,
  admin: { username: string; displayName: string; password: string },
): Promise<{ adminCree: boolean }> {
  if (admin.password.length < 8)
    throw new Error("Le mot de passe de l'administrateur doit faire au moins 8 caractères.");
  const { db, close } = createDb(databaseUrl);
  try {
    await db.insert(cashRegisters).values(REGISTERS).onConflictDoNothing();
    const [{ n }] = (await db.select({ n: sql<number>`count(*)::int` }).from(users)) as [{ n: number }];
    if (n > 0) return { adminCree: false };
    const [row] = await db
      .insert(users)
      .values({
        username: admin.username,
        displayName: admin.displayName,
        passwordHash: await hashPassword(admin.password),
      })
      .returning({ id: users.id });
    if (!row) throw new Error("Création du compte administrateur impossible.");
    await db.insert(userRoles).values({ userId: row.id, role: "admin" });
    return { adminCree: true };
  } finally {
    await close();
  }
}

if (process.argv[1]?.replaceAll("\\", "/").endsWith("initialiser.ts")) {
  const url = process.env.DATABASE_URL;
  const username = process.env.ADMIN_USERNAME ?? process.env.PDG_USERNAME;
  const password = process.env.ADMIN_PASSWORD ?? process.env.PDG_PASSWORD;
  if (!url || !username || !password) {
    console.error(
      "DATABASE_URL, ADMIN_USERNAME et ADMIN_PASSWORD sont obligatoires (ADMIN_NAME facultatif).",
    );
    process.exit(1);
  }
  const { adminCree } = await initialiser(url, {
    username,
    displayName: process.env.ADMIN_NAME ?? process.env.PDG_NAME ?? "Administrateur",
    password,
  });
  console.log(
    adminCree
      ? "Base initialisée : six caisses et compte administrateur."
      : "Base déjà initialisée : caisses vérifiées, aucun compte ajouté.",
  );
}
