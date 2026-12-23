import "fake-indexeddb/auto";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeApi, setFakeUser } from "../api/fake.js";
import { SessionProvider } from "../auth/SessionProvider.js";
import { I18nProvider } from "../i18n/index.js";
import { db } from "../offline/db.js";
import { Clients } from "./Clients.js";
import { Historique } from "./Historique.js";
import { annulables, totalVendu } from "./net.js";

const ui = (node: React.ReactNode, profil: "gerant" | "caissier" = "gerant") =>
  render(
    <I18nProvider initial="fr">
      <SessionProvider initial={{ userId: "u", nom: "x", profils: [profil], profilActif: profil }}>
        {node}
      </SessionProvider>
    </I18nProvider>,
  );

const operations = () => db.outbox.orderBy("createdAt").toArray();

describe("historique et clients", () => {
  beforeEach(async () => {
    localStorage.clear();
    setFakeUser("gerant");
    await db.outbox.clear();
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
      init?.method && init.method !== "GET"
        ? Promise.reject(new TypeError("réseau"))
        : fakeApi(url.replace("/api/v1", ""), init),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it("neutralise les ventes annulées dans le total", () => {
    const v = [
      { id: "a", total: 100, reversalOf: null },
      { id: "b", total: 50, reversalOf: null },
      { id: "c", total: 100, reversalOf: "a" },
    ];
    expect([...annulables(v)]).toEqual(["b"]);
    expect(totalVendu(v)).toBe(50);
  });

  it("annule une vente avec un motif ; elle ne peut pas l'être deux fois", async () => {
    ui(<Historique />);
    await userEvent.click(await screen.findByRole("button", { name: "Annuler TK1993" }));
    await userEvent.type(screen.getByLabelText(/Motif/u), "erreur de saisie");
    await userEvent.click(screen.getByRole("button", { name: "Confirmer l'annulation" }));
    expect(await screen.findByText("Annulée")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Annuler TK1993" })).toBeNull();
    expect((await operations())[0]).toMatchObject({ body: { justification: "erreur de saisie" } });
    expect((await operations())[0]?.path).toMatch(/\/sales\/.+\/cancel$/u);
  });

  it("la comptabilité consulte sans annuler ; une période sans vente le dit", async () => {
    ui(<Historique />, "caissier");
    expect(await screen.findByRole("rowheader", { name: /TK1993/u })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^Annuler/u })).toBeNull();
    vi.stubGlobal("fetch", async () => new Response("[]"));
    fireEvent.change(screen.getByLabelText("Du"), { target: { value: "2026-01-02" } });
    fireEvent.change(screen.getByLabelText("Au"), { target: { value: "2026-01-02" } });
    await userEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    expect(await screen.findByText("Aucune vente à cette date.")).toBeTruthy();
  });

  it("combine les filtres client, article et période dans une recherche", async () => {
    const urls: string[] = [];
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
      urls.push(url);
      return fakeApi(url.replace("/api/v1", ""), init);
    });
    ui(<Historique />);
    await screen.findByRole("rowheader", { name: /TK1993/u });
    await userEvent.clear(screen.getByLabelText("Client"));
    await userEvent.type(screen.getByLabelText("Client"), "Fotso");
    await userEvent.selectOptions(
      screen.getByLabelText("Article vendu"),
      "00000000-0000-4000-8000-000000000105:00000000-0000-4000-8000-000000000201",
    );
    await userEvent.click(screen.getByRole("button", { name: "Rechercher" }));
    await screen.findByRole("rowheader", { name: /TK1993/u });
    const derniere = urls.filter((url) => url.includes("/sales?")).at(-1) ?? "/sales?";
    const requete = new URL(derniere, "http://fake");
    expect(requete.searchParams.get("customer")).toBe("Fotso");
    expect(requete.searchParams.get("product")).toContain(":");
    expect(requete.searchParams.get("from")).toBeTruthy();
    expect(requete.searchParams.get("to")).toBeTruthy();
  });

  it("affiche le registre des clients, filtre instantanément et joint en un geste", async () => {
    ui(<Clients />);
    // La liste complète arrive sans recherche, avec lieu et téléphone.
    expect(await screen.findByRole("rowheader", { name: "Ndongo Berthe" })).toBeTruthy();
    expect(screen.getAllByText("Bonabéri").length).toBeGreaterThan(0);
    expect(
      screen.getByRole("link", { name: "Envoyer par WhatsApp Ndongo Berthe" }).getAttribute("href"),
    ).toContain("wa.me/237600000001");
    // Le filtre est instantané, sans réseau : lieu ou numéro compris.
    await userEvent.type(screen.getByRole("searchbox"), "deïdo");
    expect(screen.queryByRole("rowheader", { name: "Ndongo Berthe" })).toBeNull();
    expect(screen.getByRole("rowheader", { name: "Ndongo Jean" })).toBeTruthy();
    await userEvent.clear(screen.getByRole("searchbox"));
    await userEvent.type(screen.getByRole("searchbox"), "zzz");
    expect(await screen.findByText(/Aucun client/u)).toBeTruthy();
  });

  it("enregistre un nouveau client avec lieu et téléphone, puis le modifie", async () => {
    ui(<Clients />);
    await screen.findByRole("rowheader", { name: "Ndongo Berthe" });
    await userEvent.click(screen.getByRole("button", { name: "Nouveau client" }));
    // Le numéro est contrôlé avant l'envoi.
    await userEvent.type(screen.getByLabelText("Nom du client"), "Etienne Marie");
    await userEvent.type(screen.getByLabelText("Téléphone"), "123");
    expect(
      (screen.getByRole("button", { name: "Enregistrer le client" }) as HTMLButtonElement).disabled,
    ).toBe(true);
    await userEvent.clear(screen.getByLabelText("Téléphone"));
    await userEvent.type(screen.getByLabelText("Téléphone"), "690555444");
    await userEvent.type(screen.getByLabelText(/Lieu/u), "Logpom");
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer le client" }));
    // Écriture rangée dans la file et fiche visible tout de suite, même hors ligne.
    const operations = () => db.outbox.orderBy("createdAt").toArray();
    await waitFor(async () => expect(await operations()).toHaveLength(1));
    expect((await operations())[0]?.body).toEqual({
      name: "Etienne Marie",
      phone: "690555444",
      location: "Logpom",
    });
    expect(await screen.findByRole("rowheader", { name: "Etienne Marie" })).toBeTruthy();
    expect(screen.getByText("Logpom")).toBeTruthy();
    // Modification : la fiche revient préremplie et l'effacement du lieu part en null.
    await userEvent.click(screen.getByRole("button", { name: "Modifier Etienne Marie" }));
    const lieu = screen.getByLabelText(/Lieu/u) as HTMLInputElement;
    expect(lieu.value).toBe("Logpom");
    await userEvent.clear(lieu);
    await userEvent.click(screen.getByRole("button", { name: "Enregistrer le client" }));
    await waitFor(async () => expect(await operations()).toHaveLength(2));
    expect((await operations())[1]?.body).toMatchObject({ phone: "690555444", location: null });
  });

  it("la comptabilité consulte le registre sans pouvoir le modifier", async () => {
    render(
      <I18nProvider initial="fr">
        <SessionProvider
          initial={{ userId: "u", nom: "x", profils: ["comptabilite"], profilActif: "comptabilite" }}
        >
          <Clients />
        </SessionProvider>
      </I18nProvider>,
    );
    expect(await screen.findByRole("rowheader", { name: "Ndongo Berthe" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Nouveau client" })).toBeNull();
    expect(screen.queryByRole("button", { name: /Modifier/u })).toBeNull();
  });

  it("partage le reçu du serveur, compose un reçu local hors ligne, montre un refus", async () => {
    const partages: File[] = [];
    Object.assign(navigator, {
      canShare: () => true,
      share: async ({ files }: { files: File[] }) => void partages.push(...files),
    });
    ui(<Historique />);
    const recu = await screen.findByRole("button", { name: "Reçu TK1993" });
    const appels: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      appels.push(url);
      return new Response("%PDF serveur");
    });
    await userEvent.click(recu);
    await waitFor(() => expect(partages).toHaveLength(1));
    expect(appels[0]).toMatch(/\/documents\/sales\/.+\/receipt\.pdf\?lang=fr$/u);
    expect(screen.queryByText(/composé sur cet appareil/u)).toBeNull();

    vi.stubGlobal("fetch", async () => {
      throw new TypeError("réseau");
    });
    await userEvent.click(recu);
    expect(await screen.findByText(/composé sur cet appareil/u)).toBeTruthy();
    expect(partages[1]?.name).toBe("recu-TK1993.pdf");

    vi.stubGlobal(
      "fetch",
      async () =>
        new Response(JSON.stringify({ error: { code: "forbidden", message: "Refus essai" } }), {
          status: 403,
        }),
    );
    await userEvent.click(recu);
    expect((await screen.findByRole("alert")).textContent).toBe("Refus essai");
    expect(partages).toHaveLength(2);

    Object.assign(navigator, {
      share: async () => {
        throw new DOMException("fermé", "AbortError");
      },
    });
    vi.stubGlobal("fetch", async () => new Response("%PDF serveur"));
    await userEvent.click(recu);
    await waitFor(() => expect((recu as HTMLButtonElement).disabled).toBe(false));
    expect(screen.queryByRole("alert")).toBeNull();
    Reflect.deleteProperty(navigator, "canShare");
    Reflect.deleteProperty(navigator, "share");
  });
});
