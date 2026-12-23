/**
 * Faux serveur en mémoire (données d'exemple fictives) qui répond avec les formes réelles de l'API /api/v1.
 * Sert aux tests et au développement sans backend ; activé par `VITE_API_MOCK=1`, absent de la production.
 */
import type { PermissionOverrides, Role } from "@jarvis/shared";
import { DEFAULT_SAGE_ACCOUNTS } from "@jarvis/shared";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const MARQUES = [
  { id: uuid(101), name: "OLA", packagingValue: 15900, full: 30, empty: 10 },
  { id: uuid(102), name: "TRADEX", packagingValue: 17500, full: 0, empty: 9 },
  { id: uuid(103), name: "BOCOM", packagingValue: 0, known: false, full: 18, empty: 4 },
  { id: uuid(104), name: "TOTAL", packagingValue: 17500, full: 28, empty: 6 },
  { id: uuid(105), name: "STARGAS", packagingValue: 20000, full: 22, empty: 4 },
];
const FORMAT = { id: uuid(201), label: "12,5 kg", weightGrams: 12500, priceCeiling: null, active: true };
const SEUIL_BAS = 10;

const ligneStock = (m: (typeof MARQUES)[number]) => ({
  brandId: m.id,
  brandName: m.name,
  formatId: FORMAT.id,
  formatLabel: FORMAT.label,
  full: m.full,
  empty: m.empty,
  total: m.full + m.empty,
  threshold: SEUIL_BAS,
  available: m.full > 0,
  low: m.full <= SEUIL_BAS,
});

const USERS: Record<string, { id: string; displayName: string; roles: Role[] }> = {
  admin: { id: uuid(1), displayName: "Direction", roles: ["admin"] },
  gerant: { id: uuid(2), displayName: "Gérant", roles: ["gerant"] },
  vendeur: { id: uuid(3), displayName: "Vendeur", roles: ["vendeur"] },
  compta: { id: uuid(5), displayName: "Comptabilité", roles: ["comptabilite"] },
  livreur: { id: uuid(4), displayName: "Livreur", roles: ["livreur"] },
};
const DROITS_COMPTES: Record<string, PermissionOverrides> = {};

const REGISTRES = [
  { id: "sales_cash", label: "Ventes en espèces", active: true, balance: 215300, opening: 180000 },
  { id: "canal_om", label: "Canal+ Orange Money", active: true, balance: 96500, opening: 80000 },
  { id: "canal_cash", label: "Canal+ en espèces", active: true, balance: 42000, opening: 30000 },
  { id: "settlement_om_momo", label: "Règlement OM et MoMo", active: true, balance: 115712, opening: 100000 },
  { id: "transaction_om", label: "Transaction Orange Money", active: false, balance: 0, opening: 0 },
  { id: "transaction_momo", label: "Transaction MoMo", active: false, balance: 0, opening: 0 },
];

const CLIENTS = [
  { id: uuid(301), name: "Ndongo Berthe", phone: "237600000001", location: "Bonabéri" },
  { id: uuid(302), name: "Ndongo Jean", phone: null, location: "Deïdo" },
  { id: uuid(303), name: "Mbarga Alice", phone: null, location: null },
  { id: uuid(304), name: "Kamga Paul", phone: null, location: "Akwa" },
  { id: uuid(305), name: "Fotso Marc", phone: null, location: null },
  { id: uuid(306), name: "Biyik Claire", phone: null, location: "Bonabéri" },
];

const jour = "2026-11-24";
const ligneVente = (brand: string, returned: string | null, gap: number, pending = false) => ({
  kind: "gas",
  brandId: brand,
  formatId: FORMAT.id,
  articleId: null,
  quantity: 1,
  unitPrice: 6500,
  transportContribution: 300,
  deliveryFee: 0,
  returnedBrandId: returned,
  packagingGap: gap,
  packagingGapPending: pending,
  total: 6800,
});
const VENTES = [
  {
    id: uuid(401),
    number: "TK1993",
    customerName: "Fotso Marc",
    paymentMethod: "cash",
    total: 6800,
    lines: [ligneVente(uuid(105), uuid(104), -2500)],
    authorId: uuid(2),
    createdAt: `${jour}T09:12:00.000Z`,
    reversalOf: null,
  },
  {
    id: uuid(402),
    number: "TK1994",
    customerName: "Kamga Paul",
    paymentMethod: "cash",
    total: 6800,
    lines: [ligneVente(uuid(101), uuid(104), 1600)],
    authorId: uuid(2),
    createdAt: `${jour}T10:40:00.000Z`,
    reversalOf: null,
  },
  {
    id: uuid(403),
    number: "TK1995",
    customerName: "Biyik Claire",
    paymentMethod: "momo",
    total: 6800,
    lines: [ligneVente(uuid(101), uuid(103), 0, true)],
    authorId: uuid(2),
    createdAt: `${jour}T11:05:00.000Z`,
    reversalOf: null,
  },
];

const COMPTAGES = [
  {
    id: uuid(501),
    kind: "weekly",
    brandId: uuid(103),
    formatId: FORMAT.id,
    countedFull: 17,
    countedEmpty: 4,
    theoreticalFull: 18,
    theoreticalEmpty: 4,
    justification: "Une bouteille prêtée",
    createdAt: `${jour}T18:10:00.000Z`,
    validatedAt: null,
    status: "pending",
    authorName: "Gérant",
    validatedByName: null,
    rejectedByName: null,
    rejectedAt: null,
    rejectionReason: null,
  },
];

const PRIX_COURANT = {
  id: uuid(601),
  formatId: FORMAT.id,
  brandId: null,
  amount: 6500,
  transportContribution: 300,
  purchaseCost: 6170,
  changedBy: null,
  effectiveFrom: "2026-11-01T08:00:00.000Z",
};

const ARTICLES = [
  {
    id: uuid(701),
    name: "Détendeur",
    price: 4500,
    purchaseCost: 3000,
    trackStock: true,
    stockQty: 6,
    active: true,
  },
  {
    id: uuid(702),
    name: "Tuyau gaz 1,5 m",
    price: 2500,
    purchaseCost: 1500,
    trackStock: true,
    stockQty: 10,
    active: true,
  },
];

const FOURNISSEURS = [
  {
    id: uuid(801),
    name: "Dépôt Central",
    phone: "237600000010",
    active: true,
    brandIds: [uuid(101), uuid(104)],
  },
  {
    id: uuid(802),
    name: "Gaz du Mfoundi",
    phone: "237600000011",
    active: true,
    brandIds: [uuid(102), uuid(103), uuid(105)],
  },
];

const RECEPTIONS = [
  {
    id: uuid(901),
    supplierId: uuid(801),
    receivedAt: "2026-11-20T08:30:00.000Z",
    lines: [
      { brandId: uuid(101), formatId: FORMAT.id, fullReceived: 12, emptyReturned: 12, unitCost: 6170 },
      { brandId: uuid(104), formatId: FORMAT.id, fullReceived: 12, emptyReturned: 12, unitCost: 6170 },
    ],
  },
];

const AUDIT = [
  {
    id: uuid(1001),
    action: "sale.cancel",
    entity: "sale",
    entityId: uuid(401),
    actorId: uuid(2),
    actorName: "Gérant",
    details: { justification: "Erreur de moyen de paiement" },
    createdAt: `${jour}T11:25:00.000Z`,
  },
  {
    id: uuid(1002),
    action: "inventory.count",
    entity: "inventory",
    entityId: uuid(501),
    actorId: null,
    actorName: null,
    details: { ecart: -1 },
    createdAt: `${jour}T18:12:00.000Z`,
  },
];

const NOTIFICATIONS = [
  {
    id: uuid(1101),
    message: "Écart d'inventaire : BOCOM, une bouteille pleine en moins",
    createdAt: `${jour}T18:12:00.000Z`,
    readAt: null,
  },
];

const RAPPORT_CLIENTS = {
  day: jour,
  lines: [
    {
      saleNumber: "TK1991",
      at: `${jour}T08:52:00.000Z`,
      customerName: "Ndongo Berthe",
      item: "Gaz OLA 12,5 kg",
      quantity: 1,
      unitPrice: 6800,
      paymentMethod: "cash",
      total: 6800,
      margin: 630,
      marginPercent: 9.26,
    },
    {
      saleNumber: "TK1993",
      at: `${jour}T09:12:00.000Z`,
      customerName: "Fotso Marc",
      item: "Gaz STARGAS/TOTAL 12,5 kg",
      quantity: 1,
      unitPrice: 6800,
      paymentMethod: "cash",
      total: 6800,
      margin: -1870,
      marginPercent: -27.5,
    },
    {
      saleNumber: "TK1994",
      at: `${jour}T10:40:00.000Z`,
      customerName: "Kamga Paul",
      item: "Gaz TOTAL 12,5 kg",
      quantity: 1,
      unitPrice: 6800,
      paymentMethod: "orange_money",
      total: 6800,
      margin: 630,
      marginPercent: 9.26,
    },
  ],
  totals: { quantity: 3, total: 20400, margin: -610, marginPercent: -2.99 },
};

const RAPPORT_JOURNAL = {
  day: jour,
  entries: [
    {
      at: `${jour}T08:52:00.000Z`,
      registerId: "sales_cash",
      register: "Ventes en espèces",
      number: "RG0001",
      type: "REG",
      direction: "in",
      paymentMethod: "cash",
      customerName: "Ndongo Berthe",
      label: "Vente TK1991",
      amount: 6800,
      balanceAfter: 215300,
      operator: "Gérant",
    },
    {
      at: `${jour}T09:30:00.000Z`,
      registerId: "sales_cash",
      register: "Ventes en espèces",
      number: "MS0001",
      type: "MSC",
      direction: "out",
      paymentMethod: "cash",
      customerName: null,
      label: "Transport",
      amount: 5000,
      balanceAfter: 210300,
      operator: "Gérant",
    },
  ],
  total: 469512,
  inCash: 257300,
};

const RAPPORT_X = {
  day: jour,
  registers: [
    {
      registerId: "sales_cash",
      label: "Ventes en espèces",
      opening: 180000,
      movements: [
        {
          line: 1,
          at: `${jour}T08:52:00.000Z`,
          number: "RG0001",
          type: "REG",
          label: "Vente TK1991",
          amount: 6800,
          direction: "in",
          paymentMethod: "cash",
          customerName: "Ndongo Berthe",
        },
        {
          line: 2,
          at: `${jour}T09:30:00.000Z`,
          number: "MS0001",
          type: "MSC",
          label: "Transport",
          amount: -5000,
          direction: "out",
          paymentMethod: "cash",
          customerName: null,
        },
      ],
      net: 1800,
      closing: 181800,
    },
  ],
  grandTotal: 181800,
};

function ventesRapportFake(url: URL) {
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  const customer = url.searchParams.get("customer")?.toLocaleLowerCase("fr");
  const product = url.searchParams.get("product");
  const paymentMethod = url.searchParams.get("paymentMethod");
  const parts = product?.split(":") ?? [];
  const brand = parts.length === 2 ? MARQUES.find((item) => item.id === parts[0]) : undefined;
  const article = parts.length === 1 ? ARTICLES.find((item) => item.id === parts[0]) : undefined;
  const lines = RAPPORT_CLIENTS.lines.filter((line) => {
    const date = line.at.slice(0, 10);
    return (
      (!from || date >= from) &&
      (!to || date <= to) &&
      (!customer || line.customerName.toLocaleLowerCase("fr").includes(customer)) &&
      (!paymentMethod || line.paymentMethod === paymentMethod) &&
      (!product ||
        (brand !== undefined && line.item.includes(brand.name)) ||
        (article !== undefined && line.item.includes(article.name)))
    );
  });
  const total = lines.reduce((sum, line) => sum + line.total, 0);
  const margin = lines.reduce((sum, line) => sum + line.margin, 0);
  return {
    day: to ?? jour,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    lines,
    totals: {
      quantity: lines.reduce((sum, line) => sum + line.quantity, 0),
      total,
      margin,
      marginPercent: total === 0 ? 0 : Math.round((margin / total) * 10000) / 100,
    },
  };
}

function journalRapportFake(url: URL) {
  const customer = url.searchParams.get("customer")?.toLocaleLowerCase("fr");
  const search = url.searchParams.get("search")?.toLocaleLowerCase("fr");
  const tickets = url.searchParams.has("product")
    ? new Set(ventesRapportFake(url).lines.map((line) => line.saleNumber))
    : null;
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  return {
    ...RAPPORT_JOURNAL,
    day: to ?? jour,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    entries: RAPPORT_JOURNAL.entries.filter((entry) => {
      const date = entry.at.slice(0, 10);
      return (
        (!from || date >= from) &&
        (!to || date <= to) &&
        (!url.searchParams.get("registerId") || entry.registerId === url.searchParams.get("registerId")) &&
        (!url.searchParams.get("direction") || entry.direction === url.searchParams.get("direction")) &&
        (!url.searchParams.get("paymentMethod") ||
          entry.paymentMethod === url.searchParams.get("paymentMethod")) &&
        (!customer || entry.customerName?.toLocaleLowerCase("fr").includes(customer)) &&
        (!search ||
          `${entry.label} ${entry.number} ${entry.customerName ?? ""}`
            .toLocaleLowerCase("fr")
            .includes(search)) &&
        (!tickets || tickets.has(entry.label.match(/TK\d+/)?.[0] ?? ""))
      );
    }),
  };
}

function xRapportFake(url: URL) {
  const customer = url.searchParams.get("customer")?.toLocaleLowerCase("fr");
  const search = url.searchParams.get("search")?.toLocaleLowerCase("fr");
  const tickets = url.searchParams.has("product")
    ? new Set(ventesRapportFake(url).lines.map((line) => line.saleNumber))
    : null;
  const from = url.searchParams.get("from");
  const to = url.searchParams.get("to");
  return {
    ...RAPPORT_X,
    day: to ?? jour,
    ...(from ? { from } : {}),
    ...(to ? { to } : {}),
    registers: RAPPORT_X.registers
      .filter(
        (register) =>
          !url.searchParams.get("registerId") || register.registerId === url.searchParams.get("registerId"),
      )
      .map((register) => ({
        ...register,
        entryCount: register.movements.length,
        movements: register.movements.filter((movement) => {
          const date = movement.at.slice(0, 10);
          return (
            (!from || date >= from) &&
            (!to || date <= to) &&
            (!url.searchParams.get("direction") ||
              movement.direction === url.searchParams.get("direction")) &&
            (!url.searchParams.get("paymentMethod") ||
              movement.paymentMethod === url.searchParams.get("paymentMethod")) &&
            (!customer || movement.customerName?.toLocaleLowerCase("fr").includes(customer)) &&
            (!search ||
              `${movement.label} ${movement.number} ${movement.customerName ?? ""}`
                .toLocaleLowerCase("fr")
                .includes(search)) &&
            (!tickets || tickets.has(movement.label.match(/TK\d+/)?.[0] ?? ""))
          );
        }),
      })),
  };
}

function statistiquesGeneralesFake(from: string, to: string) {
  const dates = [];
  for (
    let at = Date.parse(`${from}T00:00:00.000Z`);
    at <= Date.parse(`${to}T00:00:00.000Z`);
    at += 86_400_000
  ) {
    dates.push(new Date(at).toISOString().slice(0, 10));
  }
  const poids = dates.map((_, index) => 8 + (index % 9));
  const repartir = (total: number) => {
    const poidsTotal = poids.reduce((sum, weight) => sum + weight, 0);
    let alloue = 0;
    return poids.map((weight, index) => {
      if (index === poids.length - 1) return total - alloue;
      const value = Math.floor((total * weight) / poidsTotal);
      alloue += value;
      return value;
    });
  };
  const revenus = repartir(1286400);
  const marges = repartir(246900);
  const tickets = repartir(96);
  const quantites = repartir(143);
  const entrees = repartir(1534400);
  const sorties = repartir(418500);
  const transferts = repartir(120000);
  const duree =
    Math.round((Date.parse(`${to}T00:00:00.000Z`) - Date.parse(`${from}T00:00:00.000Z`)) / 86_400_000) + 1;
  const previousTo = new Date(Date.parse(`${from}T00:00:00.000Z`) - 86_400_000).toISOString().slice(0, 10);
  const previousFrom = new Date(Date.parse(`${from}T00:00:00.000Z`) - duree * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const daily = dates.map((date, index) => ({
    date,
    revenue: revenus[index] ?? 0,
    margin: marges[index] ?? 0,
    tickets: tickets[index] ?? 0,
    quantity: quantites[index] ?? 0,
  }));
  return {
    from,
    to,
    generatedAt: `${to}T18:00:00.000Z`,
    comparison: {
      previousFrom,
      previousTo,
      current: { sales: 99, quantity: 143, total: 1286400, margin: 246900, marginPercent: 19.19 },
      previous: { sales: 86, quantity: 120, total: 1100000, margin: 190000, marginPercent: 17.27 },
    },
    kpis: {
      revenue: 1286400,
      margin: 246900,
      marginPercent: 19.19,
      tickets: 96,
      cancellations: 3,
      quantity: 143,
      averageTicket: 13400,
      activeCustomers: 42,
    },
    daily,
    products: [
      { name: "OLA 12,5 kg", kind: "gas", revenue: 588800, margin: 104400, quantity: 64 },
      { name: "TOTAL 12,5 kg", kind: "gas", revenue: 417600, margin: 77200, quantity: 48 },
      { name: "Détendeur", kind: "market", revenue: 168000, margin: 42000, quantity: 14 },
      { name: "Allume-gaz", kind: "market", revenue: 112000, margin: 23300, quantity: 17 },
    ],
    categories: [
      { kind: "gas", revenue: 1006400, margin: 181600, quantity: 112 },
      { kind: "market", revenue: 280000, margin: 65300, quantity: 31 },
    ],
    payments: [
      { method: "cash", revenue: 806400, tickets: 61 },
      { method: "orange_money", revenue: 336000, tickets: 24 },
      { method: "momo", revenue: 144000, tickets: 11 },
    ],
    customers: [
      { name: "Ndongo Berthe", revenue: 142800, margin: 27800, tickets: 11, lastSale: `${to}T10:40:00.000Z` },
      { name: "Fotso Marc", revenue: 108800, margin: 19400, tickets: 8, lastSale: `${to}T09:12:00.000Z` },
      { name: "Kamga Paul", revenue: 95200, margin: 16200, tickets: 7, lastSale: `${to}T08:52:00.000Z` },
    ],
    cash: {
      externalIn: 1534400,
      externalOut: 418500,
      transferVolume: 120000,
      salesCollections: 1286400,
      serviceReceipts: 224000,
      otherIncome: 24000,
      supplierPurchases: 226000,
      expenses: 176500,
      reversals: 16000,
      entryCount: 226,
      daily: daily.map((row, index) => ({
        date: row.date,
        externalIn: entrees[index] ?? 0,
        externalOut: sorties[index] ?? 0,
        transfers: transferts[index] ?? 0,
      })),
      registers: REGISTRES.map((register) => ({ ...register })),
    },
    current: { canalDue: 6 },
    stock: {
      gasFull: 98,
      gasEmpty: 33,
      lowStockCount: 1,
      marketArticleCount: 17,
      trackedMarketUnits: 204,
    },
  };
}

const SEUIL_CLOTURE = 500;

/** Vue agrégée, calculée à partir des mêmes données que les autres routes. */
function tableauDeBord() {
  return {
    day: jour,
    sales: { count: 3, quantity: 3, total: 20400, margin: -610, marginPercent: -2.99 },
    registers: REGISTRES.map(({ id, label, active, opening, balance }) => ({
      id,
      label,
      active,
      opening,
      balance,
    })),
    stock: {
      full: MARQUES.reduce((n, m) => n + m.full, 0),
      empty: MARQUES.reduce((n, m) => n + m.empty, 0),
      alerts: MARQUES.filter((m) => m.full <= SEUIL_BAS).map(ligneStock),
    },
    unreadNotifications: 1,
    canalDue: ABONNES.filter((a) => a.daysLeft !== null && a.daysLeft <= 7).length,
  };
}

const FORMULES = [
  { id: uuid(1301), name: "Access", price: 5000, months: 1, commission: 0, active: true },
  { id: uuid(1302), name: "Évasion", price: 10500, months: 1, commission: 0, active: true },
  { id: uuid(1303), name: "Tout Canal+", price: 45000, months: 1, commission: 0, active: true },
];

/** Échéances relatives au jour fictif : dépassée, proche, lointaine, sans abonnement. */
const abonne = (n: number, name: string, formule: number, decodeur: string, jours: number | null) => ({
  id: uuid(1400 + n),
  name,
  phone: `23769000000${n}`,
  decoderNumber: decodeur,
  formulaId: FORMULES[formule]?.id ?? uuid(1301),
  formulaName: FORMULES[formule]?.name ?? "Access",
  formulaPrice: FORMULES[formule]?.price ?? 5000,
  expiresOn:
    jours === null
      ? null
      : new Date(Date.parse(`${jour}T00:00:00.000Z`) + jours * 86_400_000).toISOString().slice(0, 10),
  daysLeft: jours,
  active: true,
  createdAt: `${jour}T08:00:00.000Z`,
});

const ABONNES = [
  abonne(1, "Atangana Rose", 1, "DEC-0001", -2),
  abonne(2, "Essomba Jean", 0, "DEC-0002", 3),
  abonne(3, "Manga Sylvie", 2, "DEC-0003", 12),
  abonne(4, "Owona Marc", 0, "DEC-0004", null),
];

const vitrine = () => ({
  gas: MARQUES.map((m) => ({
    brandId: m.id,
    brandName: m.name,
    formatId: FORMAT.id,
    formatLabel: FORMAT.label,
    price: 6800,
    available: m.full > 0,
  })),
  articles: ARTICLES.map((a) => ({ id: a.id, name: a.name, price: a.price, available: true })),
  neighbourhoods: [
    { id: uuid(1701), name: "Quartier Essai Nord", feePerBottle: 400 },
    { id: uuid(1702), name: "Quartier Essai Sud", feePerBottle: 600 },
  ],
  shop: {
    openingHours: "Lundi au samedi, 7 h à 20 h",
    orderHours: "Commandes prises jusqu'à 18 h.",
    phone: "+237690000000",
    address: "Boutique d'exemple, Douala",
    minimumOrder: 2000,
    deliveryFeePerBottle: 400,
  },
});
/** Deux encaissements d'exemple pour la date demandée. */
const encaissementsCanal = (date: string) =>
  ABONNES.slice(1, 3).map((a, i) => ({
    id: uuid(1501 + i),
    subscriberId: a.id,
    subscriberName: a.name,
    decoderNumber: a.decoderNumber,
    formulaId: a.formulaId,
    formulaName: a.formulaName,
    months: 1,
    amount: a.formulaPrice,
    commission: 0,
    paymentMethod: i === 0 ? ("cash" as const) : ("orange_money" as const),
    registerId: i === 0 ? ("canal_cash" as const) : ("canal_om" as const),
    previousExpiry: null,
    newExpiry: date,
    authorId: uuid(1),
    authorName: "Gérant démo",
    createdAt: `${date}T0${9 - i}:15:00.000Z`,
    reversalOf: null,
    cancelled: false,
  }));

const CLE_COMMANDE = "jarvis.fake-commande";
const JETON_ESSAI = "jeton-essai-0001";

/** Commande sans compte : la dernière est gardée pour que le suivi la retrouve. */
function commandePublique(route: string, init?: RequestInit): Response {
  const corpsRecu = JSON.parse(String(init?.body ?? "{}")) as {
    mode?: "pickup" | "delivery";
    paymentMethod?: string;
    lines?: { quantity: number }[];
  };
  if (init?.method === "POST") {
    const lignes = (corpsRecu.lines ?? []).map((l, i) => ({
      label: `Produit d'essai ${i + 1}`,
      quantity: l.quantity,
      total: 7200 * l.quantity,
    }));
    const commande = {
      number: "CMD0001",
      deliveryCode: "4321",
      status: "pending",
      mode: corpsRecu.mode ?? "delivery",
      paymentMethod: corpsRecu.paymentMethod ?? "cash",
      paymentConfirmed: false,
      total: lignes.reduce((n, l) => n + l.total, 0),
      lines: lignes,
      createdAt: `${jour}T10:00:00.000Z`,
    };
    localStorage.setItem(CLE_COMMANDE, JSON.stringify(commande));
    return json({ ...commande, trackingToken: JETON_ESSAI }, 201);
  }
  const gardee = localStorage.getItem(CLE_COMMANDE);
  if (!gardee || !route.startsWith(`/shop/orders/${JETON_ESSAI}`)) {
    return erreur(404, "not_found", "Commande introuvable");
  }
  return json(JSON.parse(gardee));
}
const FLOATS = [
  { operator: "orange_money" as const, active: true, float: 250000 },
  { operator: "momo" as const, active: false, float: 0 },
];

const operationsMoney = (date: string) => [
  {
    id: uuid(1601),
    operator: "orange_money" as const,
    kind: "deposit" as const,
    amount: 25000,
    commission: 0,
    phone: "237690000011",
    customerName: "Client Essai",
    reference: "OM-0001",
    authorId: uuid(1),
    authorName: "Gérant démo",
    createdAt: `${date}T08:30:00.000Z`,
    reversalOf: null,
    cancelled: false,
  },
];

/** Tournée d'exemple : un paiement en espèces à partir, un paiement mobile non confirmé en route. */
const livraison = (n: number, plus: Record<string, unknown>) => ({
  id: uuid(1800 + n),
  number: `CMD010${n}`,
  status: "validated",
  customerName: `Client Essai ${n}`,
  phone: `23769000002${n}`,
  neighbourhoodName: "Quartier Essai Nord",
  landmark: "Près du carrefour d'exemple",
  latitude: null,
  longitude: null,
  paymentMethod: "cash",
  paymentConfirmed: false,
  total: 7200,
  lines: [
    {
      kind: "gas",
      brandId: uuid(101),
      formatId: uuid(201),
      returnedBrandId: null,
      articleId: null,
      label: "Recharge gaz OLA 12,5 kg",
      quantity: 1,
      unitPrice: 6800,
      deliveryFee: 400,
      total: 7200,
    },
  ],
  problemNote: null,
  ...plus,
});

const TOURNEE = [
  livraison(1, { latitude: 4.05, longitude: 9.7 }),
  livraison(2, { status: "out_for_delivery", paymentMethod: "momo" }),
];

/** Commandes d'exemple : à valider (paiement mobile), à livrer, à retirer, terminée. */
const commande = (n: number, plus: Record<string, unknown>) => ({
  id: uuid(1900 + n),
  number: `CMD020${n}`,
  source: "online",
  status: "pending",
  mode: "delivery",
  customerName: `Acheteur Essai ${n}`,
  phone: `23769000003${n}`,
  neighbourhoodName: "Quartier Essai Sud",
  landmark: null,
  latitude: null,
  longitude: null,
  paymentMethod: "cash",
  paymentReference: null,
  paymentConfirmedAt: null,
  deliveryFeePerBottle: 400,
  total: 7200,
  lines: livraison(1, {}).lines,
  createdAt: `${jour}T08:0${n}:00.000Z`,
  assignedTo: null,
  problemNote: null,
  saleId: null,
  ...plus,
});

const LIVREURS = [{ id: uuid(4), displayName: "Livreur démo" }];

const COMMANDES = [
  commande(1, { paymentMethod: "momo", paymentReference: "MOMO-0001" }),
  commande(2, { status: "validated", source: "phone" }),
  commande(3, { status: "validated", mode: "pickup", neighbourhoodName: null, deliveryFeePerBottle: 0 }),
  commande(4, { status: "delivered" }),
];

/** Rejoue la transition demandée sur la commande d'exemple. */
function agirSurCommande(route: string, init?: RequestInit): Response {
  const [, , id = "", action = ""] = route.split("/");
  const o = COMMANDES.find((x) => x.id === id);
  if (!o) return erreur(404, "not_found", "Commande introuvable");
  const corps = JSON.parse(String(init?.body ?? "{}")) as {
    driverId?: string;
    deliveryFeePerBottle?: number;
  };
  const effets: Record<string, Record<string, unknown>> = {
    validate: {
      status: "validated",
      deliveryFeePerBottle: corps.deliveryFeePerBottle ?? o.deliveryFeePerBottle,
    },
    "confirm-payment": { paymentConfirmedAt: `${jour}T09:00:00.000Z` },
    assign: { assignedTo: corps.driverId },
    collect: { status: "delivered" },
    cancel: { status: "cancelled" },
  };
  return json({ ...o, ...effets[action] });
}

/** Journal d'exemple : une dépense, un transfert déjà corrigé et son inverse, une vente. */
const journalCaisse = (registerId: string, date: string) => {
  const ecriture = (n: number, plus: Record<string, unknown>) => ({
    id: uuid(2600 + n),
    number: `RG00${40 + n}`,
    registerId,
    direction: "out",
    type: "MSC",
    paymentMethod: "cash",
    customerName: null,
    label: "Carburant moto de livraison",
    amount: 2000,
    balanceAfter: 213300,
    operatorId: uuid(2),
    createdAt: `${date}T09:0${n}:00.000Z`,
    saleId: null,
    reversalOf: null,
    ...plus,
  });
  return [
    ecriture(4, {
      direction: "in",
      type: "REG",
      label: "Vente comptoir",
      customerName: "Client comptoir",
      amount: 6800,
      saleId: uuid(2700),
    }),
    ecriture(3, {
      direction: "in",
      type: "MEC",
      label: "Correction du mouvement RG0042",
      reversalOf: uuid(2602),
    }),
    ecriture(2, { label: "Dépense saisie deux fois" }),
    ecriture(1, {}),
  ];
};

const reglagesBoutique = () => ({
  ...vitrine().shop,
  omNumber: "+237690000100",
  momoNumber: "+237670000100",
  eveningCountTime: "18:30",
  deliveryFeeCeiling: 700,
});
/** Comptes d'exemple, d'après les utilisateurs du faux serveur. */
const comptes = () =>
  Object.entries(USERS).map(([username, u]) => ({
    id: u.id,
    username,
    displayName: u.displayName,
    roles: u.roles,
    active: true,
    permissions: DROITS_COMPTES[u.id] ?? {},
  }));

/** Rejoue la création ou la modification d'un compte. */
function ecrireCompte(route: string, init?: RequestInit): Response {
  const corps = JSON.parse(String(init?.body ?? "{}")) as {
    active?: boolean;
    roles?: Role[];
    permissions?: PermissionOverrides;
  };
  const id = route.split("/")[3];
  if (!id) return json({ ok: true }, 201);
  const c = comptes().find((x) => x.id === id);
  if (!c) return erreur(404, "not_found", "Compte introuvable");
  if (corps.permissions) DROITS_COMPTES[id] = corps.permissions;
  return json({
    ...c,
    active: corps.active ?? c.active,
    roles: corps.roles ?? c.roles,
    permissions: DROITS_COMPTES[id] ?? {},
  });
}

const mouvementsArticle = () => [
  {
    id: uuid(2001),
    at: `${jour}T08:00:00.000Z`,
    kind: "entry",
    label: "Réception d'exemple",
    delta: 10,
    authorName: "Gérant démo",
  },
  {
    id: uuid(2002),
    at: `${jour}T11:00:00.000Z`,
    kind: "sale",
    label: "TK1993",
    delta: -1,
    authorName: "Caissier démo",
  },
];

const CLE_FAUX = "jarvis.fake-user";

/** L'utilisateur « connecté » survit au rechargement, comme le ferait un jeton de session. */
export function setFakeUser(id: string | null, profilActif?: Role): void {
  if (id) localStorage.setItem(CLE_FAUX, profilActif ? `${id}:${profilActif}` : id);
  else localStorage.removeItem(CLE_FAUX);
}

function utilisateur() {
  const [id = "", actif] = (localStorage.getItem(CLE_FAUX) ?? "").split(":");
  const u = USERS[id];
  if (!u) return null;
  const activeRole = (actif as Role | undefined) ?? u.roles[0] ?? "gerant";
  return {
    id: u.id,
    username: id,
    displayName: u.displayName,
    roles: u.roles,
    activeRole,
    permissions: DROITS_COMPTES[u.id] ?? {},
  };
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}
const erreur = (status: number, code: string, message: string) => json({ error: { code, message } }, status);

/** Réponses d'une base qui vient d'être initialisée ; `undefined` : la réponse habituelle convient. */
function baseNeuve(route: string): unknown {
  const registres = REGISTRES.map((r) => ({ ...r, opening: 0, balance: 0 }));
  const listes = [
    "/catalogue/brands",
    "/catalogue/formats",
    "/catalogue/articles",
    "/catalogue/prices/current",
    "/stock",
    "/stock/alerts",
    "/sales",
    "/orders",
    "/orders/drivers",
    "/deliveries",
    "/suppliers",
    "/receptions",
    "/inventory",
    "/canal/subscribers",
    "/canal/reminders",
    "/canal/due",
    "/delivery/neighbourhoods",
    "/control/audit",
    "/control/notifications",
  ];
  if (listes.includes(route)) return [];
  if (route === "/orders/summary") return { pending: 0, toDeliver: 0 };
  if (route === "/auth/users") return comptes().filter((c) => c.roles.includes("admin"));
  if (route === "/cash/registers") return registres;
  if (route === "/reports/dashboard") {
    return {
      ...tableauDeBord(),
      sales: { count: 0, quantity: 0, total: 0, margin: 0, marginPercent: null },
      registers: registres.map(({ id, label, active, opening, balance }) => ({
        id,
        label,
        active,
        opening,
        balance,
      })),
      stock: { full: 0, empty: 0, alerts: [] },
      unreadNotifications: 0,
      canalDue: 0,
    };
  }
  if (route === "/shop/catalogue") return { ...vitrine(), gas: [], articles: [], neighbourhoods: [] };
  return undefined;
}

/** Répond comme le backend. `path` est relatif à /api/v1 (avec sa chaîne de requête). */
export async function fakeApi(path: string, init?: RequestInit): Promise<Response> {
  const url = new URL(path, "https://fake");
  const route = url.pathname;
  const ecriture = Boolean(init?.method && init.method !== "GET");

  // Vitrine publique : aucune session requise.
  if (route === "/shop/catalogue") {
    return json(localStorage.getItem("jarvis.fake-vide") === "1" ? baseNeuve(route) : vitrine());
  }
  if (route.startsWith("/shop/orders")) return commandePublique(route, init);

  if (route === "/auth/login") {
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      username?: string;
      password?: string;
      trustedDeviceToken?: string;
    };
    if (!USERS[body.username ?? ""] || body.password !== "demo-jarvis") {
      return erreur(401, "unauthorized", "Identifiants invalides");
    }
    const trust = body.trustedDeviceToken === localStorage.getItem("jarvis.fake-device");
    if (body.username === "admin" && localStorage.getItem("jarvis.fake-mfa") === "1" && !trust) {
      return json({ mfaRequired: true, challengeToken: "fake-mfa-challenge" });
    }
    setFakeUser(body.username ?? null);
    return json({ token: `fake-${body.username}`, user: utilisateur() });
  }
  if (route === "/auth/login/mfa") {
    const body = JSON.parse(String(init?.body ?? "{}")) as {
      challengeToken?: string;
      code?: string;
      rememberDevice?: boolean;
    };
    if (body.challengeToken !== "fake-mfa-challenge" || body.code !== "123456") {
      return erreur(401, "unauthorized", "Code invalide");
    }
    setFakeUser("admin");
    const trustedDeviceToken = body.rememberDevice ? "fake-trusted-device" : undefined;
    if (trustedDeviceToken) localStorage.setItem("jarvis.fake-device", trustedDeviceToken);
    return json({
      token: "fake-pdg",
      user: utilisateur(),
      ...(trustedDeviceToken ? { trustedDeviceToken } : {}),
    });
  }
  const moi = utilisateur();
  if (!moi) return erreur(401, "unauthorized", "Non connecté");
  if (route === "/auth/mfa/status") {
    const enabled = localStorage.getItem("jarvis.fake-mfa") === "1";
    return json({ enabled, enabledAt: enabled ? "2026-11-24T08:00:00.000Z" : null });
  }
  if (route === "/auth/mfa/devices") return json([]);
  if (route === "/auth/mfa/setup") {
    return json({
      secret: "JBSWY3DPEHPK3PXP",
      provisioningUri: "otpauth://totp/JARVIS:demo?secret=JBSWY3DPEHPK3PXP&issuer=JARVIS",
      expiresAt: "2026-11-24T08:10:00.000Z",
    });
  }
  if (route === "/auth/mfa/enable") {
    localStorage.setItem("jarvis.fake-mfa", "1");
    return json({ enabled: true, enabledAt: new Date().toISOString() });
  }
  if (route === "/auth/mfa/disable") {
    localStorage.removeItem("jarvis.fake-mfa");
    return json({ enabled: false });
  }
  if (route.startsWith("/auth/mfa/devices/") && init?.method === "DELETE") return json({ revoked: true });
  // Panne provoquée pour les essais : « 500:/stock » fait échouer les lectures commençant par ce chemin.
  const [statut = "", chemin = ""] = (localStorage.getItem("jarvis.fake-panne") ?? "").split(":");
  if (!ecriture && chemin && route.startsWith(chemin)) {
    return erreur(Number(statut), `essai_${statut}`, "Panne provoquée");
  }

  if (route === "/auth/logout") {
    setFakeUser(null);
    return new Response(null, { status: 204 });
  }
  if (route === "/auth/me") return json(moi);
  if (route === "/sync/replay") {
    const { operations } = JSON.parse(String(init?.body ?? "{}")) as { operations: { clientOpId: string }[] };
    return json({
      results: operations.map((o) => ({ clientOpId: o.clientOpId, status: "applied", applied: true })),
    });
  }
  if (route === "/receipts" && ecriture)
    return json({ id: uuid(1201), contentType: "application/pdf", size: 1 }, 201);
  if (ecriture && route === "/orders") return commandePublique("/shop/orders", init);
  if (ecriture && route.startsWith("/orders/")) return agirSurCommande(route, init);
  if (ecriture && route.startsWith("/auth/users")) return ecrireCompte(route, init);
  if (ecriture && route === "/documents/reports/email") {
    const { reports, format } = JSON.parse(String(init?.body ?? "{}")) as {
      reports: string[];
      format: string;
    };
    return json({ sent: reports.map((r) => `${r}.${format}`), recipients: ["direction@exemple.test"] });
  }
  if (ecriture && route.startsWith("/control/corrections/")) {
    if (!moi.roles.some((r) => r === "admin" || r === "gerant" || r === "vendeur")) {
      return erreur(403, "forbidden", "Correction réservée à la direction");
    }
    return json({ ok: true }, 201);
  }
  if (ecriture) return json({ ok: true }, 201);

  if (route.startsWith("/catalogue/articles/") && route.endsWith("/moves")) return json(mouvementsArticle());

  if (route.startsWith("/cash/registers/") && route.endsWith("/entries")) {
    return json(journalCaisse(route.split("/")[3] ?? "", url.searchParams.get("date") ?? jour));
  }

  if (route === "/delivery/settings") return json(reglagesBoutique());
  if (route === "/delivery/neighbourhoods" && localStorage.getItem("jarvis.fake-vide") !== "1") {
    return json(vitrine().neighbourhoods.map((q) => ({ ...q, active: true })));
  }

  // Base neuve, à la demande : un seul compte, six caisses à zéro, aucune donnée saisie.
  if (localStorage.getItem("jarvis.fake-vide") === "1") {
    const neuf = baseNeuve(route);
    if (neuf !== undefined) return json(neuf);
  }

  switch (route) {
    case "/catalogue/brands":
      return json(
        MARQUES.map(({ id, name, packagingValue, known }) => ({
          id,
          name,
          packagingValue,
          packagingValueKnown: known ?? true,
          active: true,
        })),
      );
    case "/catalogue/formats":
      return json([FORMAT]);
    case "/catalogue/prices/current":
      return json(
        MARQUES.map((m) => ({
          formatId: FORMAT.id,
          brandId: m.id,
          amount: PRIX_COURANT.amount,
          transportContribution: PRIX_COURANT.transportContribution,
          purchaseCost: PRIX_COURANT.purchaseCost,
          effectiveFrom: `${jour}T07:00:00.000Z`,
        })),
      );
    case "/sales/exchanges": {
      const echanges = VENTES.filter((v) =>
        v.lines.some((l) => l.returnedBrandId && l.returnedBrandId !== l.brandId),
      );
      const attente = echanges.filter((v) =>
        v.lines.some((l) => "packagingGapPending" in l && l.packagingGapPending),
      );
      const items = url.searchParams.get("pending") === "1" ? attente : echanges;
      return json({ items, total: items.length, pendingCount: attente.length });
    }
    case "/catalogue/articles":
      return json(ARTICLES);
    case "/stock":
      return json(MARQUES.map(ligneStock));
    case "/stock/alerts":
      return json(MARQUES.filter((m) => m.full <= SEUIL_BAS).map(ligneStock));
    case "/customers": {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      // Sans recherche : la liste complète, pour l'espace clients.
      return json(
        q
          ? CLIENTS.filter((c) =>
              c.name
                .toLowerCase()
                .split(" ")
                .some((mot) => mot.startsWith(q)),
            )
          : CLIENTS,
      );
    }
    case "/sales":
      return json(
        url.searchParams.get("type") === "exchange"
          ? VENTES.filter((v) => v.lines.some((l) => l.returnedBrandId && l.returnedBrandId !== l.brandId))
          : VENTES,
      );
    case "/canal/formulas":
      return json(FORMULES);
    case "/orders":
      return json(COMMANDES);
    case "/orders/drivers":
      return json(LIVREURS);
    case "/orders/summary":
      return json({ pending: 1, toDeliver: 2 });
    case "/deliveries":
      return json(TOURNEE);
    case "/canal/payments":
      return json(encaissementsCanal(url.searchParams.get("date") ?? jour));
    case "/money/float":
      return json(FLOATS);
    case "/money/commissions":
      return json({ orange_money: { deposit: 100, withdrawal: 150 }, momo: { deposit: 0, withdrawal: 0 } });
    case "/money/operations":
      return json(operationsMoney(url.searchParams.get("date") ?? jour));
    case "/canal/subscribers":
      return json(ABONNES);
    case "/canal/reminders": {
      const jours = Number(url.searchParams.get("within") ?? 7);
      const anglais = url.searchParams.get("lang") === "en";
      return json(
        ABONNES.filter((a) => a.active && a.daysLeft !== null && a.daysLeft <= jours).map((a) => {
          const message = anglais
            ? `Hello ${a.name}, your Canal+ subscription needs renewal.`
            : `Bonjour ${a.name}, votre abonnement Canal+ est à renouveler.`;
          return {
            ...a,
            message,
            whatsappUrl: `https://wa.me/${a.phone}?text=${encodeURIComponent(message)}`,
          };
        }),
      );
    }
    case "/canal/due": {
      const jours = Number(url.searchParams.get("within") ?? 7);
      return json(ABONNES.filter((a) => a.active && a.daysLeft !== null && a.daysLeft <= jours));
    }
    case "/auth/users":
      return json(comptes());
    case "/stock/thresholds":
      return json({ default: SEUIL_BAS, overrides: [] });
    case "/cash/closure-threshold":
      return json({ threshold: SEUIL_CLOTURE });
    case "/reports/dashboard":
      return json(tableauDeBord());
    case "/reports/data-quality":
      return json({
        categories: [
          {
            key: "gas_sales_without_customer",
            count: 1,
            samples: ["TK1899 · 20/11/2026"],
          },
          { key: "closing_gap_without_justification", count: 0, samples: [] },
          { key: "stock_adjustment_without_justification", count: 0, samples: [] },
        ],
      });
    case "/reports/comparison": {
      const decalage = (jours: number) =>
        new Date(Date.parse(`${jour}T00:00:00.000Z`) + jours * 86_400_000).toISOString().slice(0, 10);
      return json({
        from: decalage(-6),
        to: jour,
        previousFrom: decalage(-13),
        previousTo: decalage(-7),
        current: { sales: 3, quantity: 3, total: 20400, margin: -610, marginPercent: -2.99 },
        previous: { sales: 2, quantity: 2, total: 13600, margin: 1260, marginPercent: 9.26 },
      });
    }
    case "/suppliers":
      return json(FOURNISSEURS);
    case "/receptions":
      return json(RECEPTIONS);
    case "/inventory":
      return json(COMPTAGES);
    case "/cash/registers":
      return json(REGISTRES);
    case "/cash/x":
      return json(
        REGISTRES.map((r) => ({
          registerId: r.id,
          date: url.searchParams.get("date") ?? jour,
          openingBalance: r.opening,
          totalIn: Math.max(0, r.balance - r.opening),
          totalOut: Math.max(0, r.opening - r.balance),
          closingBalance: r.balance,
          entryCount: 3,
        })),
      );
    case "/documents/reports/email":
      return json({ configured: true, recipients: ["direction@exemple.test"] });
    case "/reports/sage-accounts":
      return json(DEFAULT_SAGE_ACCOUNTS);
    case "/control/notification-settings":
      return moi.roles.some((r) => r === "admin" || r === "gerant" || r === "vendeur")
        ? json({
            reminders: ["admin", "gerant"],
            stockAlerts: ["admin", "gerant"],
            reports: ["admin"],
            reportEmails: ["direction@exemple.test"],
          })
        : erreur(403, "forbidden", "Réservé à la direction");
    case "/control/audit":
      return json(AUDIT);
    case "/control/notifications":
      return json(NOTIFICATIONS);
    case "/reports/customers":
      return json(ventesRapportFake(url));
    case "/reports/cash-journal":
      return json(journalRapportFake(url));
    case "/reports/x":
      return json(xRapportFake(url));
    case "/reports/general-statistics":
      return json(
        statistiquesGeneralesFake(url.searchParams.get("from") ?? jour, url.searchParams.get("to") ?? jour),
      );
    case "/reports/gas-situation":
      return json({
        rows: MARQUES.map((m) => ({ brand: m.name, full: m.full, empty: m.empty, total: m.full + m.empty })),
        totals: { full: 98, empty: 33, total: 131 },
      });
    default:
      if (route.startsWith("/documents/")) {
        return new Response("%PDF-1.4 exemple", { headers: { "Content-Type": "application/pdf" } });
      }
      if (route.startsWith("/reports/export/")) {
        return new Response("﻿N° vente;Total\r\nTK1991;6800", {
          headers: { "Content-Type": "text/csv; charset=utf-8" },
        });
      }
      return erreur(404, "not_found", "Route inconnue");
  }
}

export function installFakeApi(): void {
  const real = window.fetch.bind(window);
  window.fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const interne = url.startsWith("/api/v1/")
      ? url.slice("/api/v1".length)
      : url === "/health"
        ? "/health"
        : null;
    if (interne === null) return real(input, init);
    // Comme un vrai réseau : sans connexion, l'appel échoue.
    if (!navigator.onLine) return Promise.reject(new TypeError("hors ligne"));
    return interne === "/health" ? Promise.resolve(json({ status: "ok" })) : fakeApi(interne, init);
  };
}
