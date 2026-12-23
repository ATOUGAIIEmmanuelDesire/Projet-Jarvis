import { z } from "zod";
import { cashRegisterId, direction, paymentMethod } from "./cash.js";
import { id, isoDateTime, signedInt } from "./common.js";
import { fcfa } from "./money.js";
import { sessionUser } from "./roles.js";
import { syncResult } from "./sync.js";

/**
 * Formes des réponses de lecture de l'API (/api/v1). Les schémas d'entrée et les objets métier (vente, prix,
 * marque…) sont dans leurs fichiers ; ceux-ci décrivent les listes et rapports renvoyés par les routes de lecture.
 * Ils sont vérifiés contre les vraies réponses du serveur (voir `apps/api/src/contracts.test.ts`).
 */

// ---------- Session ----------
export const loginResult = z.object({
  token: z.string(),
  user: sessionUser,
  trustedDeviceToken: z.string().optional(),
});
export const mfaChallengeResult = z.object({
  mfaRequired: z.literal(true),
  challengeToken: z.string(),
});
export const loginResponse = z.union([loginResult, mfaChallengeResult]);
export const mfaSetupResult = z.object({
  secret: z.string(),
  provisioningUri: z.string(),
  expiresAt: z.string(),
});
export const mfaStatusResult = z.object({ enabled: z.boolean(), enabledAt: z.string().nullable() });
export const trustedDeviceResult = z.object({
  id: z.uuid(),
  label: z.string(),
  createdAt: z.iso.datetime(),
  lastSeenAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
});
export const trustedDevicesResult = z.array(trustedDeviceResult);

// ---------- Stock ----------
/** GET /stock : niveaux par marque et format, avec noms et seuil d'alerte. */
export const stockRow = z.object({
  brandId: id,
  brandName: z.string(),
  formatId: id,
  formatLabel: z.string(),
  full: signedInt,
  empty: signedInt,
  total: signedInt,
  threshold: z.number().int(),
  available: z.boolean(),
  low: z.boolean(),
});
export type StockRow = z.infer<typeof stockRow>;
export const stockRows = z.array(stockRow);

export const supplierRow = z.object({
  id,
  name: z.string(),
  phone: z.string().nullable(),
  active: z.boolean(),
  brandIds: z.array(id),
});
export type SupplierRow = z.infer<typeof supplierRow>;
export const supplierRows = z.array(supplierRow);

export const receptionRow = z.object({
  id,
  supplierId: id,
  receivedAt: isoDateTime,
  lines: z.array(
    z.object({
      brandId: id,
      formatId: id,
      fullReceived: z.number().int(),
      emptyReturned: z.number().int(),
      unitCost: fcfa,
    }),
  ),
});
export type ReceptionRow = z.infer<typeof receptionRow>;
export const receptionRows = z.array(receptionRow);

export const receiptSaved = z.object({ id });

/** GET /inventory : comptages, avec les noms des acteurs et l'état de validation. */
export const countRow = z.object({
  id,
  kind: z.enum(["weekly", "evening"]),
  brandId: id,
  formatId: id,
  countedFull: z.number().int(),
  countedEmpty: z.number().int(),
  theoreticalFull: signedInt,
  theoreticalEmpty: signedInt,
  justification: z.string().nullable(),
  createdAt: isoDateTime,
  validatedAt: isoDateTime.nullable(),
  status: z.enum(["pending", "validated", "rejected"]),
  authorName: z.string(),
  validatedByName: z.string().nullable(),
  rejectedByName: z.string().nullable(),
  rejectedAt: isoDateTime.nullable(),
  rejectionReason: z.string().nullable(),
});
export type CountRow = z.infer<typeof countRow>;
export const countRows = z.array(countRow);

// ---------- Caisses ----------
export const registerRow = z.object({
  id: cashRegisterId,
  label: z.string(),
  active: z.boolean(),
  /** Solde courant. */
  balance: signedInt,
  /** Fond de caisse du matin : solde à l'ouverture du jour d'activité. */
  opening: signedInt,
});
export type RegisterRow = z.infer<typeof registerRow>;
export const registerRows = z.array(registerRow);

/** GET /cash/closure-threshold */
export const closureThresholdResult = z.object({ threshold: fcfa });

// ---------- Clients ----------
export const customerRow = z.object({
  id,
  name: z.string(),
  phone: z.string().nullable(),
  location: z.string().nullable(),
});
export type CustomerRow = z.infer<typeof customerRow>;
export const customerRows = z.array(customerRow);

/** Registre clients : le nom est obligatoire, téléphone et lieu servent à distinguer et joindre. */
export const createCustomerInput = z.object({
  name: z.string().trim().min(1).max(120),
  phone: z.string().trim().min(8).max(24).optional(),
  location: z.string().trim().min(1).max(120).optional(),
});
export type CreateCustomerInput = z.infer<typeof createCustomerInput>;
export const updateCustomerInput = z
  .object({
    name: z.string().trim().min(1).max(120).optional(),
    phone: z.string().trim().min(8).max(24).nullable().optional(),
    location: z.string().trim().min(1).max(120).nullable().optional(),
  })
  .refine((x) => Object.keys(x).length > 0, { message: "Aucune modification" });
export type UpdateCustomerInput = z.infer<typeof updateCustomerInput>;

// ---------- Contrôle ----------
export const auditRow = z.object({
  id,
  action: z.string(),
  entity: z.string(),
  entityId: z.string().nullable(),
  details: z.record(z.string(), z.unknown()).nullable(),
  actorId: id.nullable(),
  /** Nom affiché de l'acteur ; vide pour une action système. */
  actorName: z.string().nullable(),
  createdAt: isoDateTime,
});
export type AuditRow = z.infer<typeof auditRow>;
export const auditRows = z.array(auditRow);

export const notificationRow = z.object({
  id,
  message: z.string(),
  createdAt: isoDateTime,
  readAt: isoDateTime.nullable(),
});
export type NotificationRow = z.infer<typeof notificationRow>;
export const notificationRows = z.array(notificationRow);

// ---------- Rapports ----------
export const customerStats = z.object({
  day: z.iso.date(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  lines: z.array(
    z.object({
      saleNumber: z.string(),
      at: isoDateTime,
      customerName: z.string(),
      item: z.string(),
      quantity: signedInt,
      unitPrice: fcfa,
      paymentMethod,
      total: signedInt,
      margin: signedInt,
      marginPercent: z.number().nullable(),
    }),
  ),
  totals: z.object({
    quantity: signedInt,
    total: signedInt,
    margin: signedInt,
    marginPercent: z.number().nullable(),
  }),
});
export type CustomerStats = z.infer<typeof customerStats>;

export const cashJournal = z.object({
  day: z.iso.date(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  entries: z.array(
    z.object({
      at: isoDateTime,
      registerId: cashRegisterId,
      register: z.string(),
      number: z.string(),
      type: z.string(),
      direction,
      paymentMethod,
      customerName: z.string().nullable(),
      label: z.string(),
      amount: fcfa,
      balanceAfter: signedInt,
      operator: z.string(),
    }),
  ),
  total: signedInt,
  inCash: signedInt,
});
export type CashJournal = z.infer<typeof cashJournal>;

export const xReport = z.object({
  day: z.iso.date(),
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  registers: z.array(
    z.object({
      registerId: cashRegisterId,
      label: z.string(),
      opening: signedInt,
      movements: z.array(
        z.object({
          line: z.number().int(),
          number: z.string(),
          type: z.string(),
          at: isoDateTime,
          label: z.string(),
          amount: signedInt,
          direction: direction.optional(),
          paymentMethod: paymentMethod.optional(),
          customerName: z.string().nullable().optional(),
        }),
      ),
      net: signedInt,
      closing: signedInt,
      entryCount: z.number().int().min(0).optional(),
    }),
  ),
  grandTotal: signedInt,
});
export type XReport = z.infer<typeof xReport>;

/** Vue d'ensemble sur une période : ventes nettes, marge, encaissements, produits et stock courant. */
export const generalStatistics = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  generatedAt: isoDateTime,
  kpis: z.object({
    revenue: signedInt,
    margin: signedInt,
    marginPercent: z.number().nullable(),
    tickets: signedInt,
    cancellations: z.number().int().min(0),
    quantity: signedInt,
    averageTicket: signedInt.nullable(),
    activeCustomers: z.number().int().min(0),
  }),
  comparison: z.object({
    previousFrom: z.iso.date(),
    previousTo: z.iso.date(),
    current: z.object({
      sales: z.number().int(),
      quantity: signedInt,
      total: signedInt,
      margin: signedInt,
      marginPercent: z.number(),
    }),
    previous: z.object({
      sales: z.number().int(),
      quantity: signedInt,
      total: signedInt,
      margin: signedInt,
      marginPercent: z.number(),
    }),
  }),
  daily: z.array(
    z.object({
      date: z.iso.date(),
      revenue: signedInt,
      margin: signedInt,
      tickets: signedInt,
      quantity: signedInt,
    }),
  ),
  products: z.array(
    z.object({
      name: z.string(),
      kind: z.enum(["gas", "market"]),
      revenue: signedInt,
      margin: signedInt,
      quantity: signedInt,
    }),
  ),
  categories: z.array(
    z.object({
      kind: z.enum(["gas", "market"]),
      revenue: signedInt,
      margin: signedInt,
      quantity: signedInt,
    }),
  ),
  payments: z.array(
    z.object({
      method: paymentMethod,
      revenue: signedInt,
      tickets: signedInt,
    }),
  ),
  customers: z.array(
    z.object({
      name: z.string(),
      revenue: signedInt,
      margin: signedInt,
      tickets: signedInt,
      lastSale: isoDateTime,
    }),
  ),
  cash: z.object({
    externalIn: signedInt,
    externalOut: signedInt,
    transferVolume: signedInt,
    salesCollections: signedInt,
    serviceReceipts: signedInt,
    otherIncome: signedInt,
    supplierPurchases: signedInt,
    expenses: signedInt,
    reversals: signedInt,
    entryCount: z.number().int().min(0),
    daily: z.array(
      z.object({
        date: z.iso.date(),
        externalIn: signedInt,
        externalOut: signedInt,
        transfers: signedInt,
      }),
    ),
    registers: z.array(
      z.object({
        id: cashRegisterId,
        label: z.string(),
        active: z.boolean(),
        opening: signedInt,
        balance: signedInt,
      }),
    ),
  }),
  current: z.object({ canalDue: z.number().int().min(0) }),
  stock: z.object({
    gasFull: signedInt,
    gasEmpty: signedInt,
    lowStockCount: z.number().int().min(0),
    marketArticleCount: z.number().int().min(0),
    trackedMarketUnits: signedInt,
  }),
});
export type GeneralStatistics = z.infer<typeof generalStatistics>;

export const gasSituation = z.object({
  rows: z.array(z.object({ brand: z.string(), full: signedInt, empty: signedInt, total: signedInt })),
  totals: z.object({ full: signedInt, empty: signedInt, total: signedInt }),
});
export type GasSituation = z.infer<typeof gasSituation>;

/** GET /reports/dashboard : vue agrégée du PDG pour un jour d'activité. */
export const dashboard = z.object({
  day: z.iso.date(),
  sales: z.object({
    count: z.number().int(),
    quantity: signedInt,
    total: signedInt,
    margin: signedInt,
    marginPercent: z.number().nullable(),
  }),
  registers: z.array(
    z.object({
      id: cashRegisterId,
      label: z.string(),
      active: z.boolean(),
      opening: signedInt,
      balance: signedInt,
    }),
  ),
  stock: z.object({ full: signedInt, empty: signedInt, alerts: z.array(stockRow) }),
  unreadNotifications: z.number().int(),
  /** Abonnements Canal+ dépassés ou à échéance dans les 7 jours. */
  canalDue: z.number().int().optional(),
});
export type Dashboard = z.infer<typeof dashboard>;

/** GET /reports/comparison : agrégats des ventes d'une période et de la période précédente de même durée. */
export const periodTotals = z.object({
  sales: z.number().int(),
  quantity: signedInt,
  total: signedInt,
  margin: signedInt,
  marginPercent: z.number(),
});
export type PeriodTotals = z.infer<typeof periodTotals>;

export const periodComparison = z.object({
  from: z.iso.date(),
  to: z.iso.date(),
  previousFrom: z.iso.date(),
  previousTo: z.iso.date(),
  current: periodTotals,
  previous: periodTotals,
});
export type PeriodComparison = z.infer<typeof periodComparison>;

/** GET /reports/data-quality : contrôles de cohérence exigés par le cahier des charges (ajout seul, justifications). */
export const dataQuality = z.object({
  categories: z.array(
    z.object({
      key: z.enum([
        "gas_sales_without_customer",
        "closing_gap_without_justification",
        "stock_adjustment_without_justification",
      ]),
      count: z.number().int(),
      /** Exemples lisibles des lignes en cause (les plus récentes d'abord). */
      samples: z.array(z.string()),
    }),
  ),
});
export type DataQuality = z.infer<typeof dataQuality>;

// ---------- Synchronisation ----------
/** POST /sync/replay : un résultat par opération rejouée. */
export const replayResponse = z.object({ results: z.array(syncResult) });
export type ReplayResponse = z.infer<typeof replayResponse>;
