import type { Database } from "@jarvis/db";
import { schema } from "@jarvis/db";
import type { CreateCustomerInput, UpdateCustomerInput } from "@jarvis/shared";
import { asc, eq, ilike, or } from "drizzle-orm";
import { recordAudit } from "../audit/service.js";
import { requireRow } from "../db-errors.js";
import { AppError } from "../http.js";

const { customers } = schema;

/** Clé de recherche : minuscules, sans accents, espaces simples. « Aïssatou  Diop » → « aissatou diop ». */
export function normalizeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (m) => `\\${m}`);
}

/** Trouve le client par son nom ou le crée (code client dérivé du nom, comme dans Sage). */
export async function findOrCreateCustomer(tx: Database, name: string) {
  const trimmed = name.trim().replace(/\s+/g, " ");
  const searchKey = normalizeName(trimmed);
  await tx.insert(customers).values({ name: trimmed, searchKey }).onConflictDoNothing();
  const found = await tx.query.customers.findFirst({ where: (c, { eq }) => eq(c.searchKey, searchKey) });
  if (!found) throw new Error("Client introuvable après création");
  return found;
}

/** Recherche dès les premières lettres : début du nom ou début d'un des mots (prénom, nom). */
export async function searchCustomers(db: Database, query: string, limit = 10) {
  const key = escapeLike(normalizeName(query));
  if (!key) return [];
  return db
    .select()
    .from(customers)
    .where(or(ilike(customers.searchKey, `${key}%`), ilike(customers.searchKey, `% ${key}%`)))
    .orderBy(asc(customers.searchKey))
    .limit(limit);
}

/** Toute la liste, par ordre alphabétique : l'espace clients l'affiche sans recherche. */
export async function listCustomers(db: Database, limit = 200) {
  return db.select().from(customers).orderBy(asc(customers.searchKey)).limit(limit);
}

/** Création depuis le registre : le nom en double est refusé, téléphone et lieu facultatifs. */
export async function createCustomer(
  deps: { db: Database; now: () => Date },
  actorId: string,
  input: CreateCustomerInput,
) {
  const name = input.name.trim().replace(/\s+/g, " ");
  const searchKey = normalizeName(name);
  const doublon = await deps.db.query.customers.findFirst({ where: eq(customers.searchKey, searchKey) });
  if (doublon) throw new AppError(409, "customer_exists", "Un client porte déjà ce nom");
  const row = requireRow(
    await deps.db
      .insert(customers)
      .values({
        name,
        searchKey,
        phone: input.phone ?? null,
        location: input.location ?? null,
      })
      .returning(),
  );
  await recordAudit(deps.db, {
    actorId,
    action: "customer.create",
    entity: "customers",
    entityId: row.id,
    details: { name: row.name },
  });
  return row;
}

/** Mise à jour du registre : téléphone et lieu peuvent être effacés avec null. */
export async function updateCustomer(
  deps: { db: Database; now: () => Date },
  actorId: string,
  customerId: string,
  input: UpdateCustomerInput,
) {
  const actuel = await deps.db.query.customers.findFirst({ where: eq(customers.id, customerId) });
  if (!actuel) throw new AppError(404, "not_found", "Client introuvable");
  const valeurs: Partial<typeof customers.$inferInsert> = {};
  if (input.name !== undefined) {
    const name = input.name.trim().replace(/\s+/g, " ");
    const searchKey = normalizeName(name);
    if (searchKey !== actuel.searchKey) {
      const doublon = await deps.db.query.customers.findFirst({ where: eq(customers.searchKey, searchKey) });
      if (doublon) throw new AppError(409, "customer_exists", "Un client porte déjà ce nom");
    }
    valeurs.name = name;
    valeurs.searchKey = searchKey;
  }
  if (input.phone !== undefined) valeurs.phone = input.phone === null ? null : input.phone;
  if (input.location !== undefined) valeurs.location = input.location === null ? null : input.location;
  const row = requireRow(
    await deps.db.update(customers).set(valeurs).where(eq(customers.id, customerId)).returning(),
  );
  await recordAudit(deps.db, {
    actorId,
    action: "customer.update",
    entity: "customers",
    entityId: row.id,
    details: { name: row.name },
  });
  return row;
}
