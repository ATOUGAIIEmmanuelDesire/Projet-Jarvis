import { z } from "zod";
import { id, isoDateTime, justification, signedInt } from "./common.js";
import { fcfa } from "./money.js";

/** Les six caisses ; les deux dernières sont en stand-by (activables par réglage). */
export const cashRegisterId = z.enum([
  "sales_cash",
  "canal_om",
  "canal_cash",
  "settlement_om_momo",
  "transaction_om",
  "transaction_momo",
]);
export type CashRegisterId = z.infer<typeof cashRegisterId>;

export const paymentMethod = z.enum(["cash", "orange_money", "momo"]);
export type PaymentMethod = z.infer<typeof paymentMethod>;

/** Types de mouvement repris du X de caisse : règlement, acompte, entrée, sortie, fond de caisse. */
export const cashEntryType = z.enum(["REG", "ACP", "MEC", "MSC", "FDC"]);
export type CashEntryType = z.infer<typeof cashEntryType>;

export const direction = z.enum(["in", "out"]);
export type Direction = z.infer<typeof direction>;

/** Mouvement du journal de caisse (ajout seul). Le solde est calculé, jamais saisi. */
export const cashEntry = z.object({
  id,
  number: z.string(),
  registerId: cashRegisterId,
  direction,
  type: cashEntryType,
  paymentMethod,
  customerName: z.string().nullable(),
  label: z.string().min(1),
  amount: fcfa.positive(),
  balanceAfter: signedInt,
  operatorId: id,
  createdAt: isoDateTime,
  saleId: id.nullable(),
  /** Renseigné quand cette écriture en inverse une autre. */
  reversalOf: id.nullable(),
});
export type CashEntry = z.infer<typeof cashEntry>;

export const createExpenseInput = z.object({
  registerId: cashRegisterId,
  /** Absent : espèces, ou le mode propre à la caisse (Orange Money, MoMo). */
  paymentMethod: paymentMethod.optional(),
  amount: fcfa.positive(),
  label: z.string().trim().min(1).max(200),
});
export type CreateExpenseInput = z.infer<typeof createExpenseInput>;

/** Entrée d'argent particulière : apport, remboursement, recette hors vente. */
export const createIncomeInput = z.object({
  registerId: cashRegisterId,
  paymentMethod: paymentMethod.optional(),
  amount: fcfa.positive(),
  label: z.string().trim().min(1).max(200),
});
export type CreateIncomeInput = z.infer<typeof createIncomeInput>;

export const createTransferInput = z
  .object({
    fromRegisterId: cashRegisterId,
    toRegisterId: cashRegisterId,
    amount: fcfa.positive(),
    label: z.string().trim().min(1).max(200),
  })
  .refine((v) => v.fromRegisterId !== v.toRegisterId, {
    message: "Caisses identiques",
    path: ["toRegisterId"],
  });
export type CreateTransferInput = z.infer<typeof createTransferInput>;

export const closeRegisterInput = z.object({
  registerId: cashRegisterId,
  countedAmount: fcfa,
  justification: justification.optional(),
});
export type CloseRegisterInput = z.infer<typeof closeRegisterInput>;

/** X provisoire d'une journée : toutes les écritures de chaque caisse sont incluses. */
export const cashXRow = z.object({
  registerId: cashRegisterId,
  date: z.iso.date(),
  openingBalance: fcfa,
  totalIn: fcfa,
  totalOut: fcfa,
  closingBalance: fcfa,
  entryCount: z.number().int().min(0),
});
export type CashXRow = z.infer<typeof cashXRow>;
export const cashXRows = z.array(cashXRow);

export const setRegisterActiveInput = z.object({ active: z.boolean() });
export type SetRegisterActiveInput = z.infer<typeof setRegisterActiveInput>;

export const setClosureThresholdInput = z.object({ threshold: fcfa });
export type SetClosureThresholdInput = z.infer<typeof setClosureThresholdInput>;
