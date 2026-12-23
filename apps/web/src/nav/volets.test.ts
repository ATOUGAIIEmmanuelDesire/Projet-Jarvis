import { describe, expect, it } from "vitest";
import { en } from "../i18n/en.js";
import { fr } from "../i18n/fr.js";
import { cheminVolet, premierChemin, rubriquesPour, VOLETS, voletsPour } from "./volets.js";

describe("volets", () => {
  it("compte dix volets et des libellés dans les deux langues", () => {
    expect(VOLETS).toHaveLength(10);
    for (const v of VOLETS) {
      expect(fr[v.label]).toBeTruthy();
      expect(en[v.label]).toBeTruthy();
      for (const r of v.rubriques) expect(en[r.label]).toBeTruthy();
    }
  });

  it("le livreur n'a aucun volet de gestion : il utilise son interface de tournée dédiée", () => {
    expect(voletsPour(["livreur"]).map((v) => v.id)).toEqual([]);
  });

  it("le caissier ne voit ni le pilotage ni les rapports", () => {
    const ids = voletsPour(["caissier"]).map((v) => v.id);
    expect(ids).not.toContain("pilot");
    expect(ids).not.toContain("rapport");
  });

  it("le vendeur voit les mêmes volets que le gérant", () => {
    expect(voletsPour(["vendeur"]).map((v) => v.id)).toEqual(voletsPour(["gerant"]).map((v) => v.id));
  });

  it("la comptabilité ne voit que CoCoPilot et CoCoRapport", () => {
    const ids = voletsPour(["comptabilite"]).map((v) => v.id);
    expect(ids).toEqual(["pilot", "rapport"]);
    const pilot = VOLETS.find((v) => v.id === "pilot");
    expect(pilot && rubriquesPour(pilot, ["comptabilite"]).map((r) => r.id)).toEqual([
      "tableau",
      "alertes",
      "audit",
    ]);
    expect(voletsPour(["admin", "comptabilite"]).map((v) => v.id)).toContain("vente");
  });

  it("construit le chemin d'un volet", () => {
    expect(cheminVolet(VOLETS[1] ?? (VOLETS[0] as never))).toBe("/vente/nouvelle");
  });

  it("filtre les pages selon les droits du gérant et choisit une page accessible", () => {
    const vente = VOLETS.find((v) => v.id === "vente");
    const caisse = VOLETS.find((v) => v.id === "caisse");
    expect(vente).toBeDefined();
    expect(caisse).toBeDefined();
    if (!vente || !caisse) return;
    const exceptions = {
      "sale.create": false,
      "sale.read": false,
      "cash.read": false,
      "cash.write": false,
      "cash.close": false,
    };
    expect(rubriquesPour(vente, ["gerant"], exceptions).map((r) => r.id)).toEqual(["commandes"]);
    expect(premierChemin(vente, ["gerant"], exceptions)).toBe("/vente/commandes");
    expect(voletsPour(["gerant"], exceptions)).not.toContain(caisse);
    expect(voletsPour(["livreur"], { "user.manage": true }).map((v) => v.id)).toEqual([]);
  });
});
