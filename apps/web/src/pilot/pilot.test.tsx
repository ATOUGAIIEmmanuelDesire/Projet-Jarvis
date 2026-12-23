import "fake-indexeddb/auto";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeApi, setFakeUser } from "../api/fake.js";
import { SessionProvider } from "../auth/SessionProvider.js";
import { I18nProvider } from "../i18n/index.js";
import { db } from "../offline/db.js";
import { enCsv, enTexte, lienMail, lienWhatsapp, telecharger } from "../rapport/export.js";
import { Exports, RapportTable, SituationGaz } from "../rapport/Rapports.js";
import { StatistiquesGenerales } from "../rapport/Statistiques.js";
import { Alertes, Audit, TableauDeBord, Validations } from "./Pilot.js";

function ui(node: React.ReactNode, profil: "admin" | "gerant" = "admin") {
  return render(
    <I18nProvider initial="fr">
      <SessionProvider initial={{ userId: "u", nom: "x", profils: [profil], profilActif: profil }}>
        <MemoryRouter>{node}</MemoryRouter>
      </SessionProvider>
    </I18nProvider>,
  );
}

describe("CoCoPilot", () => {
  beforeEach(async () => {
    localStorage.clear();
    setFakeUser("admin");
    await db.outbox.clear();
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      init?.method === "POST"
        ? Promise.reject(new TypeError("réseau"))
        : fakeApi(url.replace("/api/v1", ""), init),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("le tableau de bord réunit chiffre d'affaires, caisses, stock, livraisons et alertes", async () => {
    ui(<TableauDeBord />);
    expect((await screen.findAllByText("20 400 FCFA")).length).toBeGreaterThan(0);
    expect(await screen.findByText("469 512 FCFA")).toBeTruthy();
    expect(await screen.findByText("98 / 33")).toBeTruthy();
    expect(await screen.findByText(/TRADEX en rupture/u)).toBeTruthy();
  });

  it("recharge les alertes au retour au premier plan, sans rechargement manuel", async () => {
    let lectures = 0;
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
      if (url.includes("/control/notifications")) lectures += 1;
      return fakeApi(url.replace("/api/v1", ""), init);
    });
    ui(<Alertes />);
    await vi.waitFor(() => expect(lectures).toBe(1));
    // Le retour au premier plan relance la lecture : une nouvelle alerte du serveur devient visible.
    window.dispatchEvent(new Event("focus"));
    await vi.waitFor(() => expect(lectures).toBeGreaterThan(1));
  });

  it("signale les problèmes de qualité des données avec exemples", async () => {
    ui(<TableauDeBord />);
    expect(await screen.findByText("Qualité des données")).toBeTruthy();
    expect(await screen.findByText("Ventes de gaz sans client")).toBeTruthy();
    expect(screen.getByText("TK1899 · 20/11/2026")).toBeTruthy();
  });

  it("compare les 7 derniers jours aux 7 jours précédents", async () => {
    ui(<TableauDeBord />);
    const carte = await screen.findByRole("table", { name: "Comparer les périodes" });
    expect(carte.textContent).toContain("13 600 FCFA");
    expect(carte.textContent).toContain("+50 %");
    expect(carte.textContent).toContain("Marge");
  });

  it("le tableau de bord détaille les caisses, signale la perte et mène aux validations", async () => {
    ui(<TableauDeBord />);
    expect(await screen.findByRole("table", { name: "Caisses" })).toBeTruthy();
    expect(screen.getByText("À perte")).toBeTruthy();
    expect((await screen.findByRole("link", { name: /Tout traiter/u })).getAttribute("href")).toBe(
      "/pilot/validations",
    );
  });

  it("la page des alertes distingue l'urgent du à surveiller", async () => {
    ui(<Alertes page />);
    expect(await screen.findByRole("heading", { level: 1, name: "Alertes" })).toBeTruthy();
    expect(await screen.findByText("Urgent")).toBeTruthy();
    expect(screen.getAllByText("À surveiller")).toHaveLength(1);
  });

  it("l'administrateur valide le comptage : la ligne disparaît et la validation attend dans la file", async () => {
    ui(<Validations />);
    await screen.findByText(/Inventaire hebdomadaire : BOCOM/u);
    await userEvent.click(screen.getByRole("button", { name: "Valider" }));
    await vi.waitFor(() => expect(screen.queryByText(/Inventaire hebdomadaire : BOCOM/u)).toBeNull());
    const [op] = await db.outbox.toArray();
    expect(op?.path).toBe("/inventory/00000000-0000-4000-8000-000000000501/validate");
    expect(op?.body).toBeUndefined();
  });

  it("le gérant consulte les validations sans pouvoir les décider", async () => {
    ui(<Validations />, "gerant");
    expect(await screen.findByText(/Consultation seule/u)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Valider" })).toBeNull();
  });

  it("le journal d'audit liste les actions sensibles", async () => {
    ui(<Audit />);
    expect(await screen.findByText("sale.cancel")).toBeTruthy();
    expect(screen.getByText("inventory.count")).toBeTruthy();
  });
});

describe("CoCoRapport", () => {
  beforeEach(() => {
    localStorage.clear();
    setFakeUser("admin");
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => fakeApi(url.replace("/api/v1", ""), init));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("affiche les statistiques clients avec la marge et le total", async () => {
    ui(<RapportTable id="clients" titre="rub.rapport.clients" />);
    fireEvent.change(screen.getByLabelText("Du"), { target: { value: "2026-11-24" } });
    fireEvent.click(screen.getByRole("button", { name: "Appliquer les filtres" }));
    expect(await screen.findByText("Fotso Marc")).toBeTruthy();
    expect(screen.getByText("-1 870")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Envoyer par WhatsApp" }).getAttribute("href")).toContain(
      "wa.me",
    );
    expect(screen.getByRole("link", { name: "Envoyer par e-mail" }).getAttribute("href")).toContain(
      "mailto:",
    );
  });

  it("filtre le journal de caisse par période, client, article, caisse et sens", async () => {
    const appels: string[] = [];
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
      appels.push(url);
      return fakeApi(url.replace("/api/v1", ""), init);
    });
    ui(<RapportTable id="journal" titre="rub.rapport.journal" />);
    await screen.findByRole("heading", { level: 1, name: "Journal de caisse" });
    expect(screen.getByLabelText("Du")).toBeTruthy();
    expect(screen.getByLabelText("Au")).toBeTruthy();
    await userEvent.type(screen.getByLabelText("Client"), "Ndongo");
    await userEvent.type(screen.getByLabelText("Libellé, pièce ou client"), "TK1991");
    await userEvent.click(screen.getByRole("button", { name: "Appliquer les filtres" }));
    await vi.waitFor(() =>
      expect(
        appels.some(
          (url) =>
            url.includes("/reports/cash-journal?") &&
            url.includes("customer=Ndongo") &&
            url.includes("search=TK1991"),
        ),
      ).toBe(true),
    );
  });

  it("présente les statistiques générales en barres, secteurs et indicateurs filtrables", async () => {
    const appels: string[] = [];
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
      appels.push(url);
      return fakeApi(url.replace("/api/v1", ""), init);
    });
    ui(<StatistiquesGenerales />);
    expect(await screen.findByRole("heading", { level: 1, name: "Statistiques générales" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Chiffre d’affaires net et marge quotidienne" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Répartition par paiement" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "Mix gaz / market" })).toBeTruthy();
    expect(screen.getAllByRole("meter").length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { name: "Situation actuelle du stock" })).toBeTruthy();

    await userEvent.type(screen.getByLabelText("Client"), "Ndongo");
    await userEvent.click(screen.getByRole("button", { name: "Appliquer les filtres" }));
    await vi.waitFor(() =>
      expect(
        appels.some((url) => url.includes("/reports/general-statistics?") && url.includes("customer=Ndongo")),
      ).toBe(true),
    );
  });

  it("affiche la situation gaz du soir avec le total général", async () => {
    ui(<SituationGaz />);
    expect(await screen.findByText("Total général")).toBeTruthy();
    expect(screen.getByText("131")).toBeTruthy();
  });

  it("propose un export CSV par état et le télécharge", async () => {
    const clic = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => undefined);
    vi.stubGlobal(
      "URL",
      Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: () => undefined }),
    );
    ui(<Exports />);
    const boutons = await screen.findAllByRole("button", { name: /Exporter en CSV/u });
    expect(boutons).toHaveLength(4);
    await userEvent.click(boutons[0] as HTMLElement);
    expect(clic).toHaveBeenCalled();
    clic.mockRestore();
  });

  it("construit un CSV pour Excel avec BOM, point-virgule et guillemets", () => {
    const csv = enCsv({
      colonnes: ["Client", "Montant"],
      lignes: [['Dupont; "Jo"', 6800]],
      pied: ["Total", 6800],
    });
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain('"Dupont; ""Jo"""');
    expect(csv.split("\r\n")).toHaveLength(3);
    expect(enTexte("Rapport", { colonnes: ["a"], lignes: [["x", 1]] })).toBe("Rapport\nx · 1");
    expect(lienWhatsapp("a b")).toBe("https://wa.me/?text=a%20b");
    expect(lienMail("S", "c")).toBe("mailto:?subject=S&body=c");
    expect(typeof telecharger).toBe("function");
  });
});
