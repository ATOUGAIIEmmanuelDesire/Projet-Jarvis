import type { Database } from "@jarvis/db";
import { schema } from "@jarvis/db";
import { eq, inArray } from "drizzle-orm";
import { DEFAULT_LOW_STOCK_THRESHOLD, parseThreshold, thresholdKey } from "./rules.js";

const { settings, notifications, brands, formats } = schema;

/** Seuil d'alerte d'un couple marque/format : le réglage spécifique s'il existe, sinon le seuil par défaut. */
export async function thresholdFor(exec: Database, brandId: string, formatId: string): Promise<number> {
  const rows = await exec
    .select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(inArray(settings.key, [thresholdKey(), thresholdKey(brandId, formatId)]));
  const fallback = parseThreshold(
    rows.find((r) => r.key === thresholdKey())?.value,
    DEFAULT_LOW_STOCK_THRESHOLD,
  );
  return parseThreshold(rows.find((r) => r.key === thresholdKey(brandId, formatId))?.value, fallback);
}

/**
 * Alerte les profils configurés quand le stock de pleines franchit le seuil vers le bas : une seule fois
 * par franchissement, réarmé quand le stock repasse au-dessus. `avant` et `apres` sont les niveaux de
 * pleines autour du mouvement ; `cause` est le contexte lisible (« la vente TK000123 », « une correction
 * du stock », « un inventaire validé »). À appeler dans la même transaction que le mouvement.
 */
export async function alertIfCrossed(
  tx: Database,
  input: {
    brandId: string;
    formatId: string;
    avant: number;
    apres: number;
    recipients: readonly string[];
    cause: string;
  },
): Promise<boolean> {
  if (input.recipients.length === 0 || input.apres >= input.avant) return false;
  const threshold = await thresholdFor(tx, input.brandId, input.formatId);
  if (!(input.avant > threshold && input.apres <= threshold)) return false;
  const [brand] = await tx.select({ name: brands.name }).from(brands).where(eq(brands.id, input.brandId));
  const [format] = await tx
    .select({ label: formats.label })
    .from(formats)
    .where(eq(formats.id, input.formatId));
  const message = `Stock bas : ${brand?.name ?? "?"} ${format?.label ?? ""}, ${input.apres} pleine(s) restante(s) après ${input.cause} (seuil ${threshold}).`;
  await tx.insert(notifications).values(input.recipients.map((role) => ({ recipientRole: role, message })));
  return true;
}
