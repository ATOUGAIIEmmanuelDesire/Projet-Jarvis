import { z } from "zod";

/** Droits métier personnalisables par compte, indépendamment du profil principal. */
export const permission = z.enum([
  "user.manage",
  "catalog.gas.read",
  "catalog.reference.read",
  "catalog.gas.write",
  "catalog.article.write",
  "sale.create",
  "sale.read",
  "sale.settle",
  "sale.cancel",
  "stock.read",
  "stock.write",
  "stock.thresholds",
  "inventory.validate",
  "cash.read",
  "cash.write",
  "cash.close",
  "cash.manage",
  "audit.read",
  "notification.settings.read",
  "report.read",
  "canal.read",
  "canal.write",
  "canal.cancel",
  "canal.manage",
  "money.read",
  "money.write",
  "money.manage",
  "delivery.read",
  "delivery.manage",
  "delivery.ceiling",
  "order.read",
  "order.manage",
  "delivery.drive",
  "sync.replay",
  "job.manage",
]);
export type Permission = z.infer<typeof permission>;

export const permissionOverridesInput = z.partialRecord(permission, z.boolean());
export const permissionOverrides = permissionOverridesInput.default({});
export type PermissionOverrides = z.infer<typeof permissionOverrides>;
