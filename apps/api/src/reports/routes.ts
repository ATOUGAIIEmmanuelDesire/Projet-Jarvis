import { cashRegisterId, direction, paymentMethod, sageAccounts } from "@jarvis/shared";
import { type Context, Hono } from "hono";
import { z } from "zod";
import { requireAuth, requirePermission } from "../auth/middleware.js";
import { businessDate } from "../cash/rules.js";
import { type AppEnv, AppError, parse, parseJson } from "../http.js";
import { toCsv } from "./compute.js";
import { journalLines, readAccounts, sageCsv, writeAccounts } from "./sage.js";
import * as svc from "./service.js";
import { toXlsx } from "./xlsx.js";

const day = z.iso.date();
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const productFilter = z
  .string()
  .max(80)
  .refine((value) => {
    const [first, second, ...extra] = value.split(":");
    return extra.length === 0 && uuid.test(first ?? "") && (second === undefined || uuid.test(second));
  });
const filtersSchema = z.object({
  customer: z.string().trim().max(120).optional(),
  product: productFilter.optional(),
  registerId: cashRegisterId.optional(),
  direction: direction.optional(),
  paymentMethod: paymentMethod.optional(),
  search: z.string().trim().max(120).optional(),
});

/** Jour demandé (AAAA-MM-JJ), sinon le jour d'activité en cours. */
function dayOf(raw: string | undefined, now: Date): string {
  return raw ? parse(day, raw) : businessDate(now);
}

/** Période la plus longue exportable en une fois, en jours. */
const MAX_DAYS = 92;

/** Jours exportés : `from` et `to` inclus, sinon `date`, sinon le jour d'activité en cours. */
function period(c: Context<AppEnv>): { days: string[]; label: string } {
  const { from, to, date } = c.req.query();
  if (from === undefined && to === undefined) {
    const d = dayOf(date, c.get("deps").now());
    return { days: [d], label: d };
  }
  const start = parse(day, from);
  const end = parse(day, to);
  const days = svc.daysOf(start, end);
  if (days.length === 0 || days.length > MAX_DAYS) {
    throw new AppError(422, "invalid_request", `Période invalide (1 à ${MAX_DAYS} jours)`);
  }
  return { days, label: `${start}_${end}` };
}

function reportFilters(c: Context<AppEnv>): svc.ReportFilters {
  return parse(filtersSchema, c.req.query());
}

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Envoie un tableau en pièce jointe, au format demandé. */
function file(c: Context<AppEnv>, name: string, format: "csv" | "xlsx", table: svc.Table) {
  const headers = {
    "content-type": format === "csv" ? "text/csv; charset=utf-8" : XLSX_TYPE,
    "content-disposition": `attachment; filename="${name}.${format}"`,
  };
  const body =
    format === "csv"
      ? toCsv(table.headers, table.rows)
      : new Uint8Array(toXlsx(name.slice(0, 31), table.headers, table.rows));
  return c.body(body, 200, headers);
}

/** Les trois exports, en CSV et en Excel. */
const exportRoutes = new Hono<AppEnv>();
// Écritures comptables à importer dans Sage.
exportRoutes.get("/sage.csv", async (c) => {
  const { days, label } = period(c);
  return c.body(new Uint8Array(sageCsv(await journalLines(c.get("deps"), days))), 200, {
    "content-type": "text/csv; charset=windows-1252",
    "content-disposition": `attachment; filename="sage-${label}.csv"`,
  });
});
for (const format of ["csv", "xlsx"] as const) {
  exportRoutes
    .get(`/sales.${format}`, async (c) => {
      const { days, label } = period(c);
      return file(c, `ventes-${label}`, format, await svc.salesTable(c.get("deps"), days));
    })
    .get(`/cash.${format}`, async (c) => {
      const { days, label } = period(c);
      return file(c, `caisse-${label}`, format, await svc.cashTable(c.get("deps"), days));
    })
    .get(`/stock.${format}`, async (c) => file(c, "stock-gaz", format, await svc.stockTable(c.get("deps"))));
}

export const reportRoutes = new Hono<AppEnv>()
  .use("*", requireAuth, requirePermission("report.read"))
  .get("/dashboard", async (c) => {
    const deps = c.get("deps");
    return c.json(await svc.dashboard(deps, dayOf(c.req.query("date"), deps.now())));
  })
  .get("/general-statistics", async (c) => {
    const { days } = period(c);
    const from = days[0];
    const to = days.at(-1);
    if (!from || !to) throw new AppError(422, "invalid_request", "Période invalide");
    return c.json(await svc.generalStatistics(c.get("deps"), from, to, reportFilters(c)));
  })
  .get("/customers", async (c) => {
    const deps = c.get("deps");
    const { days } = period(c);
    const from = days[0];
    const to = days.at(-1);
    if (!from || !to) throw new AppError(422, "invalid_request", "Période invalide");
    return c.json(await svc.customerStatsPeriod(deps, from, to, reportFilters(c)));
  })
  .get("/cash-journal", async (c) => {
    const deps = c.get("deps");
    const { days } = period(c);
    const from = days[0];
    const to = days.at(-1);
    if (!from || !to) throw new AppError(422, "invalid_request", "Période invalide");
    return c.json(await svc.cashJournalPeriod(deps, from, to, reportFilters(c)));
  })
  .get("/x", async (c) => {
    const deps = c.get("deps");
    const { days } = period(c);
    const from = days[0];
    const to = days.at(-1);
    if (!from || !to) throw new AppError(422, "invalid_request", "Période invalide");
    return c.json(await svc.xReportPeriod(deps, from, to, reportFilters(c)));
  })
  .get("/gas-situation", async (c) => c.json(await svc.gasSituation(c.get("deps"))))
  .get("/data-quality", async (c) => c.json(await svc.dataQuality(c.get("deps"))))
  .get("/comparison", async (c) => {
    const deps = c.get("deps");
    // Sans paramètres : les 7 derniers jours d'activité contre les 7 jours précédents.
    const to = dayOf(c.req.query("to"), deps.now());
    const from = c.req.query("from")
      ? parse(day, c.req.query("from"))
      : new Date(Date.parse(`${to}T00:00:00.000Z`) - 6 * 86_400_000).toISOString().slice(0, 10);
    return c.json(await svc.comparePeriods(deps, from, to, reportFilters(c)));
  })
  .get("/sage-accounts", async (c) => c.json(await readAccounts(c.get("deps"))))
  .put("/sage-accounts", requirePermission("user.manage"), async (c) =>
    c.json(await writeAccounts(c.get("deps"), c.get("user").id, await parseJson(c, sageAccounts))),
  )
  .route("/export", exportRoutes);
