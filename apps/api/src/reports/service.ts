import { schema } from "@jarvis/db";
import { type CashRegisterId, type PaymentMethod, WALKIN_CUSTOMER } from "@jarvis/shared";
import { and, asc, desc, eq, gte, ilike, inArray, isNull, lt, or, type SQL, sql } from "drizzle-orm";
import { dueSubscribers } from "../canal/service.js";
import { balanceBefore } from "../cash/ledger.js";
import { businessDate, dayRange } from "../cash/rules.js";
import { listRegisters } from "../cash/service.js";
import { AppError, type Deps } from "../http.js";
import { lineMargin } from "../sales/compute.js";
import { withSettlements } from "../sales/settlements.js";
import { stockLevels } from "../stock/service.js";
import {
  CASH_REGISTERS_IN_CASH,
  type CsvCell,
  gasLabel,
  marginPercent,
  signed,
  signedEntry,
} from "./compute.js";

const {
  sales,
  saleLines,
  brands,
  formats,
  articles,
  cashEntries,
  cashRegisters,
  users,
  notifications,
  packagingSettlements,
  cashClosures,
  stockMoves,
} = schema;

const saleActivityAt = sql<Date>`coalesce(${sales.occurredAt}, ${sales.createdAt})`;

export interface ReportFilters {
  customer?: string;
  product?: string;
  registerId?: CashRegisterId;
  direction?: "in" | "out";
  paymentMethod?: PaymentMethod;
  search?: string;
}

const rechercheSql = (value: string) => `%${value.trim().replace(/[\\%_]/g, "\\$&")}%`;

function productCondition(product: string): SQL | undefined {
  const [brandId, formatId] = product.split(":");
  return brandId && formatId
    ? and(eq(saleLines.brandId, brandId), eq(saleLines.formatId, formatId))
    : eq(saleLines.articleId, product);
}

async function saleIdsForProduct(deps: Deps, product: string): Promise<string[]> {
  const condition = productCondition(product);
  if (!condition) return [];
  const rows = await deps.db.selectDistinct({ saleId: saleLines.saleId }).from(saleLines).where(condition);
  return rows.map((row) => row.saleId);
}

// ---------- Statistiques clients ----------
export async function customerStats(deps: Deps, day: string) {
  return customerStatsPeriod(deps, day, day);
}

export async function customerStatsPeriod(
  deps: Deps,
  fromDay: string,
  toDay: string,
  filters: ReportFilters = {},
) {
  const [from] = dayRange(fromDay);
  const [, to] = dayRange(toDay);
  const conditions: SQL[] = [gte(saleActivityAt, from), lt(saleActivityAt, to)];
  if (filters.customer?.trim()) conditions.push(ilike(sales.customerName, rechercheSql(filters.customer)));
  if (filters.paymentMethod) conditions.push(eq(sales.paymentMethod, filters.paymentMethod));
  if (filters.product) {
    const condition = productCondition(filters.product);
    if (condition) conditions.push(condition);
  }
  const rows = await deps.db
    .select({ sale: sales, line: saleLines, brand: brands, format: formats, article: articles })
    .from(saleLines)
    .innerJoin(sales, eq(sales.id, saleLines.saleId))
    .leftJoin(brands, eq(brands.id, saleLines.brandId))
    .leftJoin(formats, eq(formats.id, saleLines.formatId))
    .leftJoin(articles, eq(articles.id, saleLines.articleId))
    .where(and(...conditions))
    .orderBy(asc(saleActivityAt), asc(sql`right(${sales.number}, 6)`), asc(saleLines.id));
  const allBrands = await deps.db.select().from(brands);
  const effective = await withSettlements(
    deps.db,
    rows.map((r) => r.line),
  );
  const brandName = (id: string | null) => allBrands.find((b) => b.id === id)?.name ?? null;

  const lines = rows.map(({ sale, brand, format, article }, i) => {
    const line = effective[i] as (typeof effective)[number];
    const reversal = sale.reversalOf !== null;
    const revenue = signed(line.total, reversal);
    const margin = signed(lineMargin(line, line.quantity), reversal);
    return {
      saleNumber: sale.number,
      at: (sale.occurredAt ?? sale.createdAt).toISOString(),
      customerName: sale.customerName,
      item:
        line.kind === "gas"
          ? gasLabel(brand?.name ?? "", brandName(line.returnedBrandId), format?.label ?? "")
          : (article?.name ?? ""),
      quantity: signed(line.quantity, reversal),
      unitPrice: Math.round(line.total / line.quantity),
      paymentMethod: sale.paymentMethod,
      total: revenue,
      margin,
      marginPercent: marginPercent(margin, revenue),
    };
  });
  const totalRevenue = lines.reduce((n, l) => n + l.total, 0);
  const totalMargin = lines.reduce((n, l) => n + l.margin, 0);
  return {
    day: toDay,
    from: fromDay,
    to: toDay,
    lines,
    totals: {
      quantity: lines.reduce((n, l) => n + l.quantity, 0),
      total: totalRevenue,
      margin: totalMargin,
      marginPercent: marginPercent(totalMargin, totalRevenue),
    },
  };
}

// ---------- Journal de caisse ----------

export async function cashJournal(deps: Deps, day: string) {
  return cashJournalPeriod(deps, day, day);
}

export async function cashJournalPeriod(
  deps: Deps,
  fromDay: string,
  toDay: string,
  filters: ReportFilters = {},
) {
  const [from] = dayRange(fromDay);
  const [, to] = dayRange(toDay);
  const conditions: SQL[] = [gte(cashEntries.createdAt, from), lt(cashEntries.createdAt, to)];
  if (filters.registerId) conditions.push(eq(cashEntries.registerId, filters.registerId));
  if (filters.direction) conditions.push(eq(cashEntries.direction, filters.direction));
  if (filters.paymentMethod) conditions.push(eq(cashEntries.paymentMethod, filters.paymentMethod));
  if (filters.customer?.trim())
    conditions.push(ilike(cashEntries.customerName, rechercheSql(filters.customer)));
  if (filters.search?.trim()) {
    const pattern = rechercheSql(filters.search);
    const matched = or(
      ilike(cashEntries.label, pattern),
      ilike(cashEntries.number, pattern),
      ilike(cashEntries.customerName, pattern),
    );
    if (matched) conditions.push(matched);
  }
  if (filters.product) {
    const matchingSales = await saleIdsForProduct(deps, filters.product);
    if (matchingSales.length === 0) conditions.push(sql`false`);
    else conditions.push(inArray(cashEntries.saleId, matchingSales));
  }
  const entries = await deps.db
    .select({ entry: cashEntries, operator: users.displayName, register: cashRegisters.label })
    .from(cashEntries)
    .innerJoin(users, eq(users.id, cashEntries.operatorId))
    .innerJoin(cashRegisters, eq(cashRegisters.id, cashEntries.registerId))
    .where(and(...conditions))
    .orderBy(asc(cashEntries.createdAt), asc(cashEntries.number));
  const registersQuery = await deps.db.select().from(cashRegisters);
  const registers = filters.registerId
    ? registersQuery.filter((register) => register.id === filters.registerId)
    : registersQuery;
  const closing = await Promise.all(
    registers.map(async (r) => ({
      registerId: r.id,
      label: r.label,
      balance: await balanceBefore(deps.db, r.id, to),
    })),
  );
  const total = closing.reduce((n, c) => n + c.balance, 0);
  const inCash = closing
    .filter((c) => (CASH_REGISTERS_IN_CASH as readonly string[]).includes(c.registerId))
    .reduce((n, c) => n + c.balance, 0);
  return {
    day: toDay,
    from: fromDay,
    to: toDay,
    entries: entries.map(({ entry, operator, register }) => ({
      at: entry.createdAt.toISOString(),
      register,
      registerId: entry.registerId,
      number: entry.number,
      type: entry.type,
      direction: entry.direction,
      paymentMethod: entry.paymentMethod,
      customerName: entry.customerName,
      label: entry.label,
      amount: entry.amount,
      balanceAfter: entry.balanceAfter,
      operator,
    })),
    closing,
    total,
    inCash,
  };
}

// ---------- X de caisse ----------
export async function xReport(deps: Deps, day: string) {
  return xReportPeriod(deps, day, day);
}

export async function xReportPeriod(deps: Deps, fromDay: string, toDay: string, filters: ReportFilters = {}) {
  const [from] = dayRange(fromDay);
  const [, to] = dayRange(toDay);
  const registerFilter = filters.registerId ? { registerId: filters.registerId } : {};
  const [completeJournal, filteredJournal, registers] = await Promise.all([
    cashJournalPeriod(deps, fromDay, toDay, registerFilter),
    cashJournalPeriod(deps, fromDay, toDay, filters),
    deps.db.select().from(cashRegisters),
  ]);
  const selectedRegisters = filters.registerId
    ? registers.filter((register) => register.id === filters.registerId)
    : registers;
  const perRegister = await Promise.all(
    selectedRegisters.map(async (r) => {
      const complete = completeJournal.entries
        .filter((e) => e.registerId === r.id)
        .map((e, i) => ({
          line: i + 1,
          number: e.number,
          type: e.type,
          at: e.at,
          label: e.label,
          amount: signedEntry(e.direction as "in" | "out", e.amount),
          direction: e.direction as "in" | "out",
          paymentMethod: e.paymentMethod,
          customerName: e.customerName,
        }));
      const matchingNumbers = new Set(filteredJournal.entries.map((entry) => entry.number));
      const movements = complete.filter((entry) => matchingNumbers.has(entry.number));
      const opening = await balanceBefore(deps.db, r.id, from);
      const closing = await balanceBefore(deps.db, r.id, to);
      const net = complete.reduce((n, m) => n + m.amount, 0);
      return {
        registerId: r.id,
        label: r.label,
        opening,
        movements,
        net,
        closing,
        entryCount: complete.length,
      };
    }),
  );
  return {
    day: toDay,
    from: fromDay,
    to: toDay,
    registers: perRegister,
    grandTotal: perRegister.reduce((n, r) => n + r.closing, 0),
  };
}

// ---------- Statistiques générales ----------

/** Agrégats métier pour le dashboard. Les annulations sont signées et les transferts isolés des dépenses. */
export async function generalStatistics(
  deps: Deps,
  fromDay: string,
  toDay: string,
  filters: Pick<ReportFilters, "customer" | "product" | "paymentMethod"> = {},
) {
  const [from] = dayRange(fromDay);
  const [, to] = dayRange(toDay);
  const conditions: SQL[] = [gte(saleActivityAt, from), lt(saleActivityAt, to)];
  if (filters.customer?.trim()) conditions.push(ilike(sales.customerName, rechercheSql(filters.customer)));
  if (filters.paymentMethod) conditions.push(eq(sales.paymentMethod, filters.paymentMethod));
  if (filters.product) {
    const condition = productCondition(filters.product);
    if (condition) conditions.push(condition);
  }

  const rows = await deps.db
    .select({ sale: sales, line: saleLines, brand: brands, format: formats, article: articles })
    .from(saleLines)
    .innerJoin(sales, eq(sales.id, saleLines.saleId))
    .leftJoin(brands, eq(brands.id, saleLines.brandId))
    .leftJoin(formats, eq(formats.id, saleLines.formatId))
    .leftJoin(articles, eq(articles.id, saleLines.articleId))
    .where(and(...conditions))
    .orderBy(asc(saleActivityAt), asc(sales.number), asc(saleLines.id));
  const effective = await withSettlements(
    deps.db,
    rows.map((row) => row.line),
  );
  const periodDays = daysOf(fromDay, toDay);
  const daily = new Map(
    periodDays.map((date) => [
      date,
      {
        date,
        revenue: 0,
        margin: 0,
        quantity: 0,
        ticketsBySale: new Map<string, number>(),
      },
    ]),
  );
  const products = new Map<
    string,
    { name: string; kind: "gas" | "market"; revenue: number; margin: number; quantity: number }
  >();
  const categories = new Map([
    ["gas", { kind: "gas" as const, revenue: 0, margin: 0, quantity: 0 }],
    ["market", { kind: "market" as const, revenue: 0, margin: 0, quantity: 0 }],
  ]);
  const customersMap = new Map<
    string,
    {
      name: string;
      revenue: number;
      margin: number;
      ticketsBySale: Map<string, number>;
      lastSale: string;
    }
  >();
  const payments = new Map<
    PaymentMethod,
    { method: PaymentMethod; revenue: number; ticketsBySale: Map<string, number> }
  >(
    (["cash", "orange_money", "momo"] as const).map((method) => [
      method,
      { method, revenue: 0, ticketsBySale: new Map<string, number>() },
    ]),
  );
  const salesById = new Map<string, number>();
  const canceledSales = new Set<string>();
  let revenue = 0;
  let margin = 0;
  let quantity = 0;

  for (let index = 0; index < rows.length; index++) {
    const row = rows[index];
    const line = effective[index];
    if (!row || !line) continue;
    const sign = row.sale.reversalOf ? -1 : 1;
    const lineRevenue = line.total * sign;
    const lineMarginValue = lineMargin(line, line.quantity) * sign;
    const lineQuantity = line.quantity * sign;
    const activityAt = row.sale.occurredAt ?? row.sale.createdAt;
    const activityAtIso = activityAt.toISOString();
    const date = businessDate(activityAt);
    const day = daily.get(date);
    revenue += lineRevenue;
    margin += lineMarginValue;
    quantity += lineQuantity;
    salesById.set(row.sale.id, sign);
    if (sign < 0) canceledSales.add(row.sale.id);
    if (day) {
      day.revenue += lineRevenue;
      day.margin += lineMarginValue;
      day.quantity += lineQuantity;
      day.ticketsBySale.set(row.sale.id, sign);
    }

    const kind = line.kind === "gas" ? "gas" : "market";
    const name =
      kind === "gas"
        ? `${row.brand?.name ?? "Gaz"} ${row.format?.label ?? ""}`.trim()
        : (row.article?.name ?? "Article");
    const productKey = `${kind}:${line.brandId ?? line.articleId ?? row.line.id}:${line.formatId ?? ""}`;
    const product = products.get(productKey) ?? { name, kind, revenue: 0, margin: 0, quantity: 0 };
    product.revenue += lineRevenue;
    product.margin += lineMarginValue;
    product.quantity += lineQuantity;
    products.set(productKey, product);
    const category = categories.get(kind);
    if (category) {
      category.revenue += lineRevenue;
      category.margin += lineMarginValue;
      category.quantity += lineQuantity;
    }

    const payment = payments.get(row.sale.paymentMethod as PaymentMethod);
    if (payment) {
      payment.revenue += lineRevenue;
      payment.ticketsBySale.set(row.sale.id, sign);
    }
    if (row.sale.customerName !== WALKIN_CUSTOMER) {
      const customer = customersMap.get(row.sale.customerName) ?? {
        name: row.sale.customerName,
        revenue: 0,
        margin: 0,
        ticketsBySale: new Map<string, number>(),
        lastSale: activityAtIso,
      };
      customer.revenue += lineRevenue;
      customer.margin += lineMarginValue;
      customer.ticketsBySale.set(row.sale.id, sign);
      if (activityAtIso > customer.lastSale) customer.lastSale = activityAtIso;
      customersMap.set(row.sale.customerName, customer);
    }
  }

  const [cashEntriesInPeriod, levels, marketArticles, registers, due, comparison] = await Promise.all([
    deps.db
      .select()
      .from(cashEntries)
      .where(and(gte(cashEntries.createdAt, from), lt(cashEntries.createdAt, to)))
      .orderBy(asc(cashEntries.createdAt)),
    stockLevels(deps),
    deps.db.select().from(articles).where(eq(articles.active, true)),
    listRegisters(deps),
    dueSubscribers(deps, 7),
    comparePeriods(deps, fromDay, toDay, filters),
  ]);
  const cashByDay = new Map(
    periodDays.map((date) => [date, { date, externalIn: 0, externalOut: 0, transfers: 0 }]),
  );
  let externalIn = 0;
  let externalOut = 0;
  let transferVolume = 0;
  let salesCollections = 0;
  let serviceReceipts = 0;
  let otherIncome = 0;
  let supplierPurchases = 0;
  let expenses = 0;
  let reversals = 0;
  for (const entry of cashEntriesInPeriod) {
    const transfer = entry.label.startsWith("Transfert ");
    const reversal = entry.label.startsWith("Annulation ");
    const supplierPurchase = entry.label.startsWith("Réception fournisseur ");
    const day = cashByDay.get(businessDate(entry.createdAt));
    if (transfer) {
      if (entry.direction === "out") {
        transferVolume += entry.amount;
        if (day) day.transfers += entry.amount;
      }
      continue;
    }
    if (entry.direction === "in") {
      externalIn += entry.amount;
      if (day) day.externalIn += entry.amount;
      if (entry.type === "REG" && entry.saleId) salesCollections += entry.amount;
      else if (entry.type === "REG") serviceReceipts += entry.amount;
      if (entry.type === "ACP") otherIncome += entry.amount;
    } else {
      externalOut += entry.amount;
      if (day) day.externalOut += entry.amount;
      if (supplierPurchase) supplierPurchases += entry.amount;
      else if (reversal) reversals += entry.amount;
      else expenses += entry.amount;
    }
  }
  const tickets = [...salesById.values()].reduce((sum, sign) => sum + sign, 0);
  const activeCustomers = [...customersMap.values()].filter((customer) => customer.revenue > 0).length;
  const stock = {
    gasFull: levels.reduce((sum, level) => sum + level.full, 0),
    gasEmpty: levels.reduce((sum, level) => sum + level.empty, 0),
    lowStockCount: levels.filter((level) => level.low).length,
    marketArticleCount: marketArticles.length,
    trackedMarketUnits: marketArticles
      .filter((article) => article.trackStock)
      .reduce((sum, article) => sum + article.stockQty, 0),
  };

  return {
    from: fromDay,
    to: toDay,
    generatedAt: deps.now().toISOString(),
    comparison,
    kpis: {
      revenue,
      margin,
      marginPercent: revenue === 0 ? null : marginPercent(margin, revenue),
      tickets,
      cancellations: canceledSales.size,
      quantity,
      averageTicket: tickets > 0 ? Math.round(revenue / tickets) : null,
      activeCustomers,
    },
    daily: [...daily.values()].map((day) => ({
      date: day.date,
      revenue: day.revenue,
      margin: day.margin,
      tickets: [...day.ticketsBySale.values()].reduce((sum, sign) => sum + sign, 0),
      quantity: day.quantity,
    })),
    products: [...products.values()].sort((a, b) => Math.abs(b.revenue) - Math.abs(a.revenue)).slice(0, 12),
    categories: [...categories.values()],
    payments: [...payments.values()].map((payment) => ({
      method: payment.method,
      revenue: payment.revenue,
      tickets: [...payment.ticketsBySale.values()].reduce((sum, sign) => sum + sign, 0),
    })),
    customers: [...customersMap.values()]
      .filter((customer) => customer.revenue > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10)
      .map((customer) => ({
        name: customer.name,
        revenue: customer.revenue,
        margin: customer.margin,
        tickets: [...customer.ticketsBySale.values()].reduce((sum, sign) => sum + sign, 0),
        lastSale: customer.lastSale,
      })),
    cash: {
      externalIn,
      externalOut,
      transferVolume,
      salesCollections,
      serviceReceipts,
      otherIncome,
      supplierPurchases,
      expenses,
      reversals,
      entryCount: cashEntriesInPeriod.length,
      daily: [...cashByDay.values()],
      registers: registers.map((register) => ({
        id: register.id,
        label: register.label,
        active: register.active,
        opening: register.opening,
        balance: register.balance,
      })),
    },
    current: { canalDue: due.length },
    stock,
  };
}

// ---------- Situation gaz ----------
export async function gasSituation(deps: Deps) {
  const levels = await stockLevels(deps);
  const byBrand = new Map<string, { brand: string; full: number; empty: number; total: number }>();
  for (const l of levels) {
    const cur = byBrand.get(l.brandId) ?? { brand: l.brandName, full: 0, empty: 0, total: 0 };
    cur.full += l.full;
    cur.empty += l.empty;
    cur.total += l.full + l.empty;
    byBrand.set(l.brandId, cur);
  }
  const rows = [...byBrand.values()];
  return {
    rows,
    totals: {
      full: rows.reduce((n, r) => n + r.full, 0),
      empty: rows.reduce((n, r) => n + r.empty, 0),
      total: rows.reduce((n, r) => n + r.total, 0),
    },
  };
}

// ---------- Exports (CSV ou Excel) ----------
export interface Table {
  headers: string[];
  rows: CsvCell[][];
}

/** Les jours d'activité de `from` à `to` inclus. */
export function daysOf(from: string, to: string): string[] {
  const days: string[] = [];
  for (
    let at = Date.parse(`${from}T00:00:00.000Z`);
    at <= Date.parse(`${to}T00:00:00.000Z`);
    at += 86_400_000
  ) {
    days.push(new Date(at).toISOString().slice(0, 10));
  }
  return days;
}

export async function salesTable(deps: Deps, days: string[]): Promise<Table> {
  const reports = await Promise.all(days.map((d) => customerStats(deps, d)));
  return {
    headers: [
      "Ticket",
      "Date",
      "Client",
      "Article",
      "Quantité",
      "Prix unitaire",
      "Paiement",
      "Total",
      "Marge",
      "Marge %",
    ],
    rows: reports.flatMap((r) =>
      r.lines.map((l) => [
        l.saleNumber,
        l.at,
        l.customerName,
        l.item,
        l.quantity,
        l.unitPrice,
        l.paymentMethod,
        l.total,
        l.margin,
        l.marginPercent,
      ]),
    ),
  };
}

export async function cashTable(deps: Deps, days: string[]): Promise<Table> {
  const journals = await Promise.all(days.map((d) => cashJournal(deps, d)));
  return {
    headers: [
      "Date",
      "Caisse",
      "Pièce",
      "Sens",
      "Paiement",
      "Client",
      "Libellé",
      "Montant",
      "Solde après",
      "Opérateur",
    ],
    rows: journals.flatMap((r) =>
      r.entries.map((e) => [
        e.at,
        e.register,
        e.number,
        e.direction === "in" ? "Entrée" : "Sortie",
        e.paymentMethod,
        e.customerName,
        e.label,
        e.amount,
        e.balanceAfter,
        e.operator,
      ]),
    ),
  };
}

export async function stockTable(deps: Deps): Promise<Table> {
  const r = await gasSituation(deps);
  return {
    headers: ["Marque", "Pleines", "Vides", "Total"],
    rows: [
      ...r.rows.map((x) => [x.brand, x.full, x.empty, x.total]),
      ["TOTAL", r.totals.full, r.totals.empty, r.totals.total],
    ],
  };
}

// ---------- Qualité des données ----------
/** Date courte JJ/MM/AAAA pour les exemples lisibles. */
const dateCourte = (d: Date) => d.toISOString().slice(0, 10).split("-").reverse().join("/");
const estVide = (col: unknown) => sql`(${col} is null or btrim(${col}) = '')`;

/**
 * Contrôles de cohérence du cahier des charges : l'écriture les refuse déjà, ce rapport est le filet de
 * sécurité qui détecte ce qui serait passé (données reprises, bogue, écriture directe). Ajout seul : on
 * signale, on ne corrige jamais en modifiant le journal.
 */
export async function dataQuality(deps: Deps) {
  const ECHANTILLON = 5;
  const [sansClient, ecartsCaisse, ajustementsStock] = await Promise.all([
    deps.db
      .select({ number: sales.number, at: sales.createdAt })
      .from(sales)
      .where(
        and(
          eq(sales.customerName, WALKIN_CUSTOMER),
          isNull(sales.reversalOf),
          sql`exists (select 1 from ${saleLines} where ${saleLines.saleId} = ${sales.id} and ${saleLines.kind} = 'gas')`,
        ),
      )
      .orderBy(desc(sales.createdAt)),
    deps.db
      .select({
        register: cashRegisters.label,
        day: cashClosures.businessDate,
        gap: cashClosures.gap,
      })
      .from(cashClosures)
      .innerJoin(cashRegisters, eq(cashRegisters.id, cashClosures.registerId))
      .where(and(sql`${cashClosures.gap} <> 0`, estVide(cashClosures.justification)))
      .orderBy(desc(cashClosures.createdAt)),
    deps.db
      .select({
        brand: brands.name,
        format: formats.label,
        state: stockMoves.state,
        delta: stockMoves.delta,
        at: stockMoves.createdAt,
      })
      .from(stockMoves)
      .innerJoin(brands, eq(brands.id, stockMoves.brandId))
      .innerJoin(formats, eq(formats.id, stockMoves.formatId))
      .where(and(eq(stockMoves.reason, "inventory_adjustment"), estVide(stockMoves.justification)))
      .orderBy(desc(stockMoves.createdAt)),
  ]);
  return {
    categories: [
      {
        key: "gas_sales_without_customer" as const,
        count: sansClient.length,
        samples: sansClient.slice(0, ECHANTILLON).map((r) => `${r.number} · ${dateCourte(r.at)}`),
      },
      {
        key: "closing_gap_without_justification" as const,
        count: ecartsCaisse.length,
        samples: ecartsCaisse
          .slice(0, ECHANTILLON)
          .map((r) => `« ${r.register} » · ${r.day.split("-").reverse().join("/")} · écart ${r.gap} FCFA`),
      },
      {
        key: "stock_adjustment_without_justification" as const,
        count: ajustementsStock.length,
        samples: ajustementsStock
          .slice(0, ECHANTILLON)
          .map(
            (r) =>
              `${r.brand} ${r.format} (${r.state}) · ${r.delta > 0 ? "+" : ""}${r.delta} · ${dateCourte(r.at)}`,
          ),
      },
    ],
  };
}

// ---------- Comparaison de périodes ----------
/** Période la plus longue comparable en une fois, en jours (alignée sur les exports). */
export const MAX_PERIOD_DAYS = 92;

/** Agrégats des ventes entre deux instants : les annulations (écritures inverses) comptent en négatif. */
async function totalsBetween(
  deps: Deps,
  from: Date,
  to: Date,
  filters: Pick<ReportFilters, "customer" | "product" | "paymentMethod"> = {},
): Promise<{ sales: number; quantity: number; total: number; margin: number; marginPercent: number }> {
  const signe = sql`case when ${sales.reversalOf} is not null then -1 else 1 end`;
  const conditions: SQL[] = [gte(saleActivityAt, from), lt(saleActivityAt, to)];
  if (filters.customer?.trim()) conditions.push(ilike(sales.customerName, rechercheSql(filters.customer)));
  if (filters.paymentMethod) conditions.push(eq(sales.paymentMethod, filters.paymentMethod));
  if (filters.product) {
    const condition = productCondition(filters.product);
    if (condition) conditions.push(condition);
  }
  const [row] = await deps.db
    .select({
      sales: sql<number>`count(distinct ${sales.id})::int`,
      quantity: sql<number>`coalesce(sum(${signe} * ${saleLines.quantity}), 0)::int`,
      total: sql<number>`coalesce(sum(${signe} * ${saleLines.total}), 0)::int`,
      margin: sql<number>`coalesce(sum(${signe} * (${saleLines.total} - ${saleLines.quantity} * (${saleLines.deliveryFee} + ${saleLines.purchaseCost}) + coalesce(${packagingSettlements.packagingGap}, ${saleLines.packagingGap}))), 0)::int`,
    })
    .from(saleLines)
    .innerJoin(sales, eq(sales.id, saleLines.saleId))
    .leftJoin(packagingSettlements, eq(packagingSettlements.saleLineId, saleLines.id))
    .where(and(...conditions));
  const totals = row ?? { sales: 0, quantity: 0, total: 0, margin: 0 };
  return { ...totals, marginPercent: marginPercent(totals.margin, totals.total) };
}

/**
 * Compare les ventes de la période [from, to] à la période de même durée qui la précède immédiatement
 * (ex. les 7 derniers jours contre les 7 jours d'avant).
 */
export async function comparePeriods(
  deps: Deps,
  from: string,
  to: string,
  filters: Pick<ReportFilters, "customer" | "product" | "paymentMethod"> = {},
) {
  const days = daysOf(from, to);
  if (days.length === 0 || days.length > MAX_PERIOD_DAYS) {
    throw new AppError(422, "invalid_request", `Période invalide (1 à ${MAX_PERIOD_DAYS} jours)`);
  }
  const n = days.length;
  const shift = (d: string, delta: number) =>
    new Date(Date.parse(`${d}T00:00:00.000Z`) + delta * 86_400_000).toISOString().slice(0, 10);
  const previousFrom = shift(from, -n);
  const previousTo = shift(from, -1);
  const [current, previous] = await Promise.all([
    totalsBetween(deps, dayRange(from)[0], dayRange(to)[1], filters),
    totalsBetween(deps, dayRange(previousFrom)[0], dayRange(previousTo)[1], filters),
  ]);
  return { from, to, previousFrom, previousTo, current, previous };
}

// ---------- Tableau de bord de l'administrateur ----------
/** Vue agrégée : ventes et marge du jour, soldes des caisses, stock, alertes et notifications non lues. */
export async function dashboard(deps: Deps, day: string) {
  const [stats, levels, registers, unread, due] = await Promise.all([
    customerStats(deps, day),
    stockLevels(deps),
    listRegisters(deps),
    deps.db
      .select({ n: sql<number>`count(*)::int` })
      .from(notifications)
      .where(and(eq(notifications.recipientRole, "admin"), isNull(notifications.readAt))),
    dueSubscribers(deps, 7),
  ]);
  const alerts = levels.filter((l) => l.low);
  return {
    day,
    sales: {
      count: new Set(stats.lines.map((l) => l.saleNumber)).size,
      quantity: stats.totals.quantity,
      total: stats.totals.total,
      margin: stats.totals.margin,
      marginPercent: stats.totals.marginPercent,
    },
    registers: registers.map((r) => ({
      id: r.id,
      label: r.label,
      active: r.active,
      opening: r.opening,
      balance: r.balance,
    })),
    stock: {
      full: levels.reduce((n, l) => n + l.full, 0),
      empty: levels.reduce((n, l) => n + l.empty, 0),
      alerts,
    },
    unreadNotifications: unread[0]?.n ?? 0,
    canalDue: due.length,
  };
}
