#!/usr/bin/env node
/**
 * Prépare une base de DÉMONSTRATION complète en pilotant la vraie API JARVIS.
 * Toutes les données sont fictives (quartiers de Douala et marques du marché, aucune donnée COCOSAB).
 *
 * Prérequis : base migrée + initialisée (compte PDG), API en cours d'exécution.
 *   node scripts/preparer-demo.mjs
 * Variables : API_URL (défaut http://localhost:3000), DEMO_PASSWORD (défaut « demo-jarvis »).
 * Le script est rejouable : ce qui existe déjà est simplement ignoré.
 */

const API = process.env.API_URL ?? "http://localhost:3000";
const PASSWORD = process.env.DEMO_PASSWORD ?? "demo-jarvis";

let sequence = 0;
const cle = () => `demo-${Date.now()}-${++sequence}`;

async function login(username) {
  const res = await fetch(`${API}/api/v1/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password: PASSWORD }),
  });
  if (!res.ok) throw new Error(`Connexion impossible pour ${username} : ${res.status}`);
  return (await res.json()).token;
}

function requete(token, method, path, body) {
  return fetch(`${API}/api/v1${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      "idempotency-key": cle(),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function appel(token, method, path, body, attendus = [200, 201, 409, 422]) {
  const res = await requete(token, method, path, body);
  if (!attendus.includes(res.status)) {
    const texte = await res.text();
    throw new Error(`${method} ${path} → ${res.status} : ${texte.slice(0, 200)}`);
  }
  if (res.status === 204) return null;
  const type = res.headers.get("content-type") ?? "";
  return type.includes("json") ? res.json() : null;
}

const ok = (etape) => console.log(`  ✓ ${etape}`);

// Petite image PNG valide pour les pièces justificatives de démonstration.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

async function main() {
  console.log("Préparation de la démonstration JARVIS…");

  // ---------- 1. Comptes ----------
  const pdg = await login("pdg");
  for (const [username, displayName, role] of [
    ["gerant", "Gérant COCOSAB", "gerant"],
    ["vendeur", "Vendeur COCOSAB", "vendeur"],
    ["compta", "Comptabilité COCOSAB", "comptabilite"],
    ["livreur", "Livreur COCOSAB", "livreur"],
  ]) {
    await appel(pdg, "POST", "/auth/users", {
      username,
      displayName,
      password: PASSWORD,
      roles: [role],
    });
  }
  ok("comptes gérant, vendeur, comptabilité et livreur");
  const gerant = await login("gerant");
  const livreur = await login("livreur");

  // ---------- 2. Catalogue gaz : marques, formats, prix ----------
  const catalogueBrands = await appel(pdg, "GET", "/catalogue/brands");
  const catalogueFormats = await appel(pdg, "GET", "/catalogue/formats");
  const marques = {};
  for (const [nom, emballage] of [
    ["TotalEnergies", 20000],
    ["OLA Energy", 17500],
    ["SCTM", 15900],
  ]) {
    const existante = catalogueBrands.find((b) => b.name === nom);
    if (existante) {
      marques[nom] = existante.id;
      continue;
    }
    const cree = await appel(pdg, "POST", "/catalogue/brands", { name: nom, packagingValue: emballage });
    marques[nom] = cree?.id ?? marques[nom];
  }
  let format125 = catalogueFormats.find((f) => f.weightGrams === 12500)?.id;
  if (!format125) {
    const cree = await appel(pdg, "POST", "/catalogue/formats", { label: "12,5 kg", weightGrams: 12500 });
    format125 = cree?.id;
  }
  let format6 = catalogueFormats.find((f) => f.weightGrams === 6000)?.id;
  if (!format6) {
    const cree = await appel(pdg, "POST", "/catalogue/formats", { label: "6 kg", weightGrams: 6000 });
    format6 = cree?.id;
  }
  // Prix en vigueur : le 12,5 kg à 6 800 F tout compris, le 6 kg à 3 500 F.
  await appel(pdg, "PUT", "/catalogue/prices", {
    formatId: format125,
    amount: 6500,
    transportContribution: 300,
    purchaseCost: 6170,
  });
  await appel(pdg, "PUT", "/catalogue/prices", {
    formatId: format6,
    amount: 3300,
    transportContribution: 200,
    purchaseCost: 3050,
  });
  ok("marques, formats et prix du gaz");

  // ---------- 3. Boutique en ligne ----------
  await appel(gerant, "PUT", "/delivery/settings", {
    openingHours: "Lun–Sam 7h30–19h30",
    orderHours: "Commandes en ligne 24h/24, livrées de 8h à 19h",
    phone: "693 00 00 00",
    address: "Akwa, face rond-point Deïdo, Douala",
    minimumOrder: 0,
    deliveryFeePerBottle: 500,
  });
  await appel(pdg, "PUT", "/delivery/fee-ceiling", { ceiling: 700 });
  const quartiers = {};
  for (const [nom, frais] of [
    ["Akwa", 400],
    ["Deïdo", 400],
    ["Bonabéri", 600],
    ["Ndokoti", 500],
    ["Logbessou", 600],
    ["Bonanjo", 500],
  ]) {
    const cree = await appel(gerant, "POST", "/delivery/neighbourhoods", { name: nom, feePerBottle: frais });
    if (cree?.id) quartiers[nom] = cree.id;
  }
  const listeQuartiers = await appel(gerant, "GET", "/delivery/neighbourhoods");
  for (const q of listeQuartiers ?? []) quartiers[q.name] = q.id;
  ok("vitrine, plafond de livraison et quartiers");

  // ---------- 4. Stock initial : fournisseur, pièce et réception ----------
  const fournisseurs = await appel(gerant, "GET", "/suppliers");
  let fournisseur = fournisseurs?.[0]?.id;
  if (!fournisseur) {
    const cree = await appel(gerant, "POST", "/suppliers", {
      name: "Dépôt régional de Bonabéri",
      phone: "699 11 22 33",
      brandIds: Object.values(marques).filter(Boolean),
    });
    fournisseur = cree?.id;
  }
  const upload = await fetch(`${API}/api/v1/receipts`, {
    method: "POST",
    headers: { authorization: `Bearer ${gerant}`, "content-type": "image/png" },
    body: PNG,
  });
  const piece = upload.ok ? (await upload.json()).id : undefined;
  const niveaux = await appel(gerant, "GET", "/stock");
  const stockPresent = Array.isArray(niveaux) && niveaux.some((n) => n.full > 0);
  if (fournisseur && piece && !stockPresent) {
    await appel(
      gerant,
      "POST",
      "/receptions",
      {
        supplierId: fournisseur,
        receiptId: piece,
        lines: Object.values(marques)
          .filter(Boolean)
          .flatMap((brandId) => [
            { brandId, formatId: format125, fullReceived: 15, emptyReturned: 0, unitCost: 6170 },
            { brandId, formatId: format6, fullReceived: 8, emptyReturned: 0, unitCost: 3050 },
          ]),
      },
      [200, 201, 409],
    );
    ok("réception fournisseur : 15 pleins par marque");
  }

  // ---------- 5. Articles du market ----------
  const articles = {};
  for (const [name, price, purchaseCost, trackStock, stockQty, category] of [
    ["Détendeur", 3500, 2000, true, 12, "Accessoires"],
    ["Tuyau gaz 2 m", 1500, 800, true, 20, "Accessoires"],
    ["Bec brûleur", 2500, 1200, true, 8, "Accessoires"],
    ["Allume-gaz", 1000, 500, false, 0, "Accessoires"],
  ]) {
    const cree = await appel(gerant, "POST", "/catalogue/articles", {
      name,
      price,
      purchaseCost,
      trackStock,
      stockQty,
      category,
    });
    if (cree?.id) articles[name] = cree.id;
  }
  const listeArticles = await appel(gerant, "GET", "/catalogue/articles");
  for (const a of listeArticles ?? []) articles[a.name] = a.id;
  for (const [nom, quantite] of [
    ["Détendeur", 12],
    ["Tuyau gaz 2 m", 20],
    ["Bec brûleur", 8],
  ]) {
    const article = (listeArticles ?? []).find((a) => a.name === nom);
    if (article?.id && article.stockQty === 0) {
      await appel(gerant, "POST", `/catalogue/articles/${article.id}/adjust`, {
        delta: quantite,
        justification: "Stock initial de démonstration",
      });
    }
  }
  ok("articles du market");

  // ---------- 6. Canal+ : formules et abonnés ----------
  const formules = {};
  for (const [name, price, months] of [
    ["Accès", 2000, 1],
    ["Évasion", 5500, 1],
    ["Prestige", 10500, 1],
  ]) {
    const cree = await appel(gerant, "POST", "/canal/formulas", { name, price, months });
    if (cree?.id) formules[name] = cree.id;
  }
  for (const f of (await appel(gerant, "GET", "/canal/formulas")) ?? []) formules[f.name] = f.id;
  const dans = (jours) => new Date(Date.now() + jours * 86_400_000).toISOString().slice(0, 10);
  const abonnes = [];
  for (const [name, decoder, formula, expiry] of [
    ["Aïcha Ngo Bell", "0214567890", "Évasion", dans(-3)],
    ["Paul Essomba", "0312345678", "Accès", dans(2)],
    ["Rose Atangana", "0498765432", "Prestige", dans(25)],
    ["Jean-Marie Etoundi", "0544332211", "Évasion", dans(6)],
  ]) {
    const cree = await appel(gerant, "POST", "/canal/subscribers", {
      name,
      phone: `69${String(Math.floor(1000000 + Math.random() * 8999999))}`,
      decoderNumber: decoder,
      formulaId: formules[formula],
      expiresOn: expiry,
    });
    if (cree?.id) abonnes.push({ id: cree.id, formula });
  }
  ok("formules et abonnés Canal+ (dont un en retard et un proche échéance)");

  // ---------- 7. Encaissements Canal+ ----------
  if (abonnes[0]) {
    await appel(gerant, "POST", `/canal/subscribers/${abonnes[0].id}/payments`, { paymentMethod: "cash" });
    await appel(gerant, "POST", `/canal/subscribers/${abonnes[1].id}/payments`, {
      paymentMethod: "orange_money",
    });
    ok("encaissements Canal+ espèces et OM");
  }

  // ---------- 8. Ventes au comptoir ----------
  const ventes = [
    {
      customerName: "Mme Fotso",
      paymentMethod: "cash",
      lines: [{ kind: "gas", brandId: marques.TotalEnergies, formatId: format125, quantity: 1 }],
    },
    {
      customerName: "M. Kamdem",
      paymentMethod: "cash",
      lines: [{ kind: "gas", brandId: marques["OLA Energy"], formatId: format125, quantity: 2 }],
    },
    {
      customerName: "Mme Bébey",
      paymentMethod: "momo",
      lines: [{ kind: "gas", brandId: marques.SCTM, formatId: format125, quantity: 1 }],
    },
    {
      customerName: "M. Nkoulou",
      paymentMethod: "orange_money",
      lines: [{ kind: "gas", brandId: marques.TotalEnergies, formatId: format6, quantity: 1 }],
    },
    {
      customerName: "Mme Mbarga",
      paymentMethod: "cash",
      lines: [
        { kind: "gas", brandId: marques["OLA Energy"], formatId: format125, quantity: 1 },
        { kind: "article", articleId: articles.Détendeur, quantity: 1 },
      ],
    },
    {
      customerName: "Client comptoir",
      paymentMethod: "cash",
      lines: [{ kind: "article", articleId: articles["Tuyau gaz 2 m"], quantity: 2 }],
    },
    {
      customerName: "M. Etame",
      paymentMethod: "momo",
      lines: [{ kind: "gas", brandId: marques.TotalEnergies, formatId: format125, quantity: 1 }],
    },
    {
      customerName: "Mme Owona",
      paymentMethod: "cash",
      lines: [
        {
          kind: "gas",
          brandId: marques.SCTM,
          formatId: format125,
          quantity: 1,
          returnedBrandId: marques.TotalEnergies,
        },
      ],
    },
  ];
  let passees = 0;
  for (const vente of ventes) {
    const res = await requete(gerant, "POST", "/sales", vente);
    if (res.status === 201) passees++;
    else
      console.error(
        `    vente refusée (${vente.customerName}) : ${res.status}`,
        (await res.text()).slice(0, 160),
      );
  }
  ok(`${passees} ventes au comptoir (espèces, OM, MoMo, échange cross-marque)`);

  // ---------- 9. Caisse : dépense et transfert ----------
  await appel(gerant, "POST", "/cash/expenses", {
    registerId: "sales_cash",
    amount: 1500,
    label: "Transport livreur matin",
  });
  await appel(gerant, "POST", "/cash/expenses", {
    registerId: "sales_cash",
    amount: 500,
    label: "Sachets d'emballage",
  });
  ok("dépenses de caisse justifiées");

  // ---------- 10. Commandes en ligne dans plusieurs états ----------
  const commande = async (over) => {
    const res = await fetch(`${API}/api/v1/shop/orders`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        clientRef: crypto.randomUUID(),
        paymentMethod: "cash",
        mode: "delivery",
        lines: [{ kind: "gas", brandId: marques.TotalEnergies, formatId: format125, quantity: 1 }],
        ...over,
      }),
    });
    if (!res.ok) return null;
    const body = await res.json();
    const detail = await fetch(`${API}/api/v1/shop/orders/${body.trackingToken}`);
    return detail.ok ? detail.json() : null;
  };

  // Une livrée bout en bout par le livreur : validation, affectation, départ, remise.
  const c1 = await commande({
    customerName: "Mme Ngo Bassa",
    phone: "677112233",
    neighbourhoodId: quartiers.Akwa,
    landmark: "Immeuble bleu, 2e étage",
  });
  if (c1?.id) {
    await appel(gerant, "POST", `/orders/${c1.id}/validate`, {});
    const chauffeurs = await appel(gerant, "GET", "/orders/drivers");
    const livreurId = chauffeurs?.[0]?.id;
    if (livreurId) {
      await appel(gerant, "POST", `/orders/${c1.id}/assign`, { driverId: livreurId });
      await appel(livreur, "POST", `/deliveries/${c1.id}/depart`, {});
    }
  }

  // Une validée et en attente d'affectation.
  const c2 = await commande({
    customerName: "M. Tchoupo",
    phone: "690445566",
    neighbourhoodId: quartiers.Deïdo,
    landmark: "Non loin du marché",
    lines: [{ kind: "gas", brandId: marques["OLA Energy"], formatId: format125, quantity: 2 }],
  });
  if (c2?.id) await appel(gerant, "POST", `/orders/${c2.id}/validate`, {});

  // Une en attente de validation (le gérant la traitera en direct pendant la démo).
  await commande({
    customerName: "Mme Kouam",
    phone: "655778899",
    neighbourhoodName: "Bonapriso",
    landmark: "Rue des palmiers",
    paymentMethod: "momo",
    paymentReference: "MM-DEMO-001",
  });
  ok("commandes en ligne : en attente, validée, en tournée");

  // ---------- 11. Caisse transaction OM activée, puis un dépôt ----------
  await appel(pdg, "PATCH", "/cash/registers/transaction_om", { active: true });
  ok("caisse « Transaction OM » activée par paramétrage (évolutivité du cahier)");
  await appel(
    gerant,
    "POST",
    "/money/operations",
    {
      operator: "orange_money",
      kind: "deposit",
      amount: 10000,
      phone: "690000001",
      customerName: "M. Essono",
      reference: `OM-DEMO-${Date.now()}`,
    },
    [200, 201, 409, 422],
  );
  ok("dépôt Orange Money de démonstration");

  console.log("\nDémonstration prête. Comptes : pdg, gerant, livreur — mot de passe :", PASSWORD);
}

main().catch((erreur) => {
  console.error("Échec de la préparation :", erreur.message);
  process.exit(1);
});
