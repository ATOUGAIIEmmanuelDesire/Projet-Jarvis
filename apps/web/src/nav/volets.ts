import { hasPermission, type Permission, type PermissionOverrides } from "@jarvis/shared";
import type { MessageKey } from "../i18n/fr.js";

/** Alias legacy acceptés uniquement lors de la migration des sessions locales. */
export type Profil = "admin" | "gerant" | "vendeur" | "comptabilite" | "livreur" | "caissier" | "pdg";

export interface Rubrique {
  id: string;
  label: MessageKey;
  /** Profils autorisés ; absent = tous les profils du volet. */
  pour?: readonly Profil[];
  droit?: Permission;
}

export interface Volet {
  id: string;
  /** Nom propre COCOSAB, identique dans les deux langues. */
  nom: string;
  label: MessageKey;
  rubriques: readonly Rubrique[];
  /** Profils qui voient le volet (cahier des charges, « Les dix volets »). */
  profils: readonly Profil[];
}

const GESTION: readonly Profil[] = ["admin", "gerant", "vendeur"];
const r = (id: string, label: MessageKey, pour?: readonly Profil[], droit?: Permission): Rubrique => ({
  id,
  label,
  pour,
  droit,
});

export const VOLETS: readonly Volet[] = [
  {
    id: "pilot",
    nom: "CoCoPilot",
    label: "volet.pilot",
    profils: ["admin", "gerant", "vendeur", "comptabilite"],
    rubriques: [
      r("tableau", "rub.pilot.tableau", undefined, "report.read"),
      r("alertes", "rub.pilot.alertes", undefined, "stock.read"),
      r("validations", "rub.pilot.validations", undefined, "stock.write"),
      r("audit", "rub.pilot.audit", undefined, "audit.read"),
    ],
  },
  {
    id: "vente",
    nom: "CoCoVente",
    label: "volet.vente",
    profils: ["admin", "gerant", "vendeur"],
    rubriques: [
      r("nouvelle", "rub.vente.nouvelle", undefined, "sale.create"),
      r("commandes", "rub.vente.commandes", undefined, "order.read"),
      r("historique", "rub.vente.historique", undefined, "sale.read"),
      r("clients", "rub.vente.clients", undefined, "sale.read"),
    ],
  },
  {
    id: "gaz",
    nom: "CoCoGaz",
    label: "volet.gaz",
    profils: ["admin", "gerant", "vendeur"],
    rubriques: [
      r("stock", "rub.gaz.stock", undefined, "stock.read"),
      r("echanges", "rub.gaz.echanges", GESTION, "sale.read"),
      r("receptions", "rub.gaz.receptions", GESTION, "stock.write"),
      r("fournisseurs", "rub.gaz.fournisseurs", GESTION, "stock.write"),
      r("inventaire", "rub.gaz.inventaire", GESTION, "stock.write"),
    ],
  },
  {
    id: "market",
    nom: "CoCoMarket",
    label: "volet.market",
    profils: ["admin", "gerant", "vendeur"],
    rubriques: [
      r("articles", "rub.market.articles", undefined, "catalog.reference.read"),
      r("stock", "rub.market.stock", undefined, "stock.read"),
      r("mouvements", "rub.market.mouvements", undefined, "stock.read"),
    ],
  },
  {
    id: "caisse",
    nom: "CoCoCaisse",
    label: "volet.caisse",
    profils: ["admin", "gerant", "vendeur"],
    rubriques: [
      r("soldes", "rub.caisse.soldes", undefined, "cash.read"),
      r("entrees", "rub.caisse.entrees", undefined, "cash.write"),
      r("depenses", "rub.caisse.depenses", undefined, "cash.write"),
      r("transferts", "rub.caisse.transferts", undefined, "cash.write"),
      r("cloture", "rub.caisse.cloture", GESTION, "cash.close"),
    ],
  },
  {
    id: "canal",
    nom: "CanalSab",
    label: "volet.canal",
    profils: ["admin", "gerant", "vendeur"],
    rubriques: [
      r("abonnes", "rub.canal.abonnes", undefined, "canal.read"),
      r("echeances", "rub.canal.echeances", undefined, "canal.read"),
      r("encaissements", "rub.canal.encaissements", undefined, "canal.write"),
      r("rappels", "rub.canal.rappels", undefined, "canal.read"),
    ],
  },
  {
    id: "money",
    nom: "CoCoMoney",
    label: "volet.money",
    profils: ["admin", "gerant", "vendeur"],
    rubriques: [
      r("operations", "rub.money.operations", undefined, "money.read"),
      r("float", "rub.money.float", undefined, "money.read"),
      r("commissions", "rub.money.commissions", undefined, "money.read"),
    ],
  },
  {
    id: "livre",
    nom: "CoCoLivre",
    label: "volet.livre",
    profils: ["admin", "gerant", "vendeur", "livreur"],
    rubriques: [
      r("file", "rub.livre.file", ["admin", "gerant", "vendeur", "livreur"], "order.read"),
      r("tournee", "rub.livre.tournee", ["admin", "gerant", "vendeur"], "delivery.drive"),
      r("quartiers", "rub.livre.quartiers", ["admin", "gerant", "vendeur"], "delivery.read"),
      r("historique", "rub.livre.historique", ["admin", "gerant", "vendeur"], "order.read"),
    ],
  },
  {
    id: "rapport",
    nom: "CoCoRapport",
    label: "volet.rapport",
    profils: ["admin", "gerant", "vendeur", "comptabilite"],
    rubriques: [
      r("statistiques", "rub.rapport.statistiques", undefined, "report.read"),
      r("clients", "rub.rapport.clients", undefined, "report.read"),
      r("journal", "rub.rapport.journal", undefined, "report.read"),
      r("x", "rub.rapport.x", undefined, "report.read"),
      r("gaz", "rub.rapport.gaz", undefined, "report.read"),
      r("exports", "rub.rapport.exports", undefined, "report.read"),
    ],
  },
  {
    id: "config",
    nom: "CoCoConfig",
    label: "volet.config",
    profils: ["admin", "gerant", "vendeur"],
    rubriques: [
      r("marques", "rub.config.marques", undefined, "catalog.reference.read"),
      r("prix", "rub.config.prix", undefined, "catalog.gas.read"),
      r("utilisateurs", "rub.config.utilisateurs", undefined, "user.manage"),
      r("caisses", "rub.config.caisses", undefined, "cash.read"),
      r("notifications", "rub.config.notifications", undefined, "notification.settings.read"),
      r("langue", "rub.config.langue"),
    ],
  },
];

export function voletsPour(profils: readonly Profil[], permissions?: PermissionOverrides): Volet[] {
  return VOLETS.filter(
    (v) => v.profils.some((p) => profils.includes(p)) && rubriquesPour(v, profils, permissions).length > 0,
  );
}

export function cheminVolet(volet: Volet, rubrique?: Rubrique): string {
  return `/${volet.id}/${(rubrique ?? volet.rubriques[0])?.id ?? ""}`;
}

/** Filtre les rubriques selon le profil actif. */
export function rubriquesPour(
  volet: Volet,
  profils: readonly Profil[],
  permissions?: PermissionOverrides,
): Rubrique[] {
  return volet.rubriques.filter(
    (x) =>
      (!x.pour || x.pour.some((p) => profils.includes(p))) &&
      (!x.droit || profils.some((p) => hasPermission(p, x.droit as Permission, permissions ?? {}))),
  );
}

export function premierChemin(
  volet: Volet,
  profils: readonly Profil[],
  permissions?: PermissionOverrides,
): string {
  return cheminVolet(volet, rubriquesPour(volet, profils, permissions)[0]);
}
