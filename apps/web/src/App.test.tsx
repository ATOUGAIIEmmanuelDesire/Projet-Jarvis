import "fake-indexeddb/auto";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App.js";
import { fakeApi, setFakeUser } from "./api/fake.js";
import { SessionProvider } from "./auth/SessionProvider.js";
import { I18nProvider } from "./i18n/index.js";

function renderAt(path: string, user?: "admin" | "gerant" | "livreur" | "compta") {
  if (user) {
    localStorage.setItem("jarvis.session", JSON.stringify(SESSIONS[user]));
    setFakeUser(user);
  }
  return render(
    <I18nProvider initial="fr">
      <SessionProvider>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </SessionProvider>
    </I18nProvider>,
  );
}

const findAllNavs = () => screen.findAllByRole("navigation", { name: "Volets" });

const SESSIONS = {
  admin: { userId: "u1", nom: "Direction", profils: ["admin"], profilActif: "admin" },
  gerant: { userId: "u2", nom: "Gérant", profils: ["gerant"], profilActif: "gerant" },
  livreur: { userId: "u4", nom: "Livreur", profils: ["livreur"], profilActif: "livreur" },
  compta: { userId: "u5", nom: "Comptabilité", profils: ["comptabilite"], profilActif: "comptabilite" },
};

describe("App", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => fakeApi(url.replace("/api/v1", ""), init));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("envoie vers la connexion sans session, puis ouvre le premier volet", async () => {
    renderAt("/");
    await userEvent.type(await screen.findByLabelText("Identifiant"), "admin");
    await userEvent.type(screen.getByLabelText("Mot de passe"), "demo-jarvis");
    await userEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    expect(
      await screen.findByRole("heading", { level: 1, name: "Tableau de bord" }, { timeout: 8000 }),
    ).toBeTruthy();
  });

  it("refuse un mauvais mot de passe", async () => {
    renderAt("/connexion");
    await userEvent.type(await screen.findByLabelText("Identifiant"), "admin");
    await userEvent.type(screen.getByLabelText("Mot de passe"), "faux");
    await userEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    expect((await screen.findByRole("alert")).textContent).toContain("incorrect");
  });

  it("demande un code MFA au PDG et conserve l'appareil seulement sur demande", async () => {
    localStorage.setItem("jarvis.fake-mfa", "1");
    renderAt("/connexion");
    await userEvent.type(await screen.findByLabelText("Identifiant"), "admin");
    await userEvent.type(screen.getByLabelText("Mot de passe"), "demo-jarvis");
    await userEvent.click(screen.getByRole("button", { name: "Se connecter" }));
    const field = await screen.findByLabelText("Code de vérification");
    await userEvent.type(field, "123456");
    await userEvent.click(
      screen.getByRole("checkbox", { name: "Faire confiance à cet appareil pendant 30 jours" }),
    );
    await userEvent.click(screen.getByRole("button", { name: "Vérifier le code" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Tableau de bord" })).toBeTruthy();
    expect(localStorage.getItem("jarvis.mfa-device")).toBe("fake-trusted-device");
  });

  it("ne montre à chaque profil que ses volets", async () => {
    renderAt("/vente/nouvelle", "gerant");
    const barres = await screen.findAllByRole("navigation", { name: "Volets" });
    const texte = barres.map((b) => b.textContent).join(" ");
    expect(texte).toContain("CoCoVente");
    expect(texte).toContain("CoCoRapport");
    expect(texte).toContain("CoCoLivre");
    expect(screen.getByRole("button", { name: "Rubriques précédentes" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Rubriques suivantes" })).toBeTruthy();
  });

  it("limite la comptabilité à CoCoPilot et CoCoRapport, même sur une route directe", async () => {
    const app = renderAt("/", "compta");
    expect(await screen.findByRole("heading", { level: 1, name: "Tableau de bord" })).toBeTruthy();
    const nav = (await findAllNavs()).map((barre) => barre.textContent).join(" ");
    expect(nav).toContain("CoCoPilot");
    expect(nav).toContain("CoCoRapport");
    expect(nav).not.toContain("CoCoVente");
    expect(nav).not.toContain("Validations");
    expect(screen.queryByRole("link", { name: "Voir les caisses" })).toBeNull();
    expect(screen.queryByRole("heading", { name: "À valider" })).toBeNull();

    app.unmount();
    const vente = renderAt("/vente/historique", "compta");
    expect((await screen.findByRole("alert")).textContent).toContain("Accès non autorisé");
    vente.unmount();
    renderAt("/pilot/validations", "compta");
    expect((await screen.findByRole("alert")).textContent).toContain("Accès non autorisé");
  });

  it("ne charge pas les contrôles de stock ou notifications interdits à la comptabilité", async () => {
    const forbiddenCalls: string[] = [];
    vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
      if (
        url.includes("/inventory?pending=1") ||
        url.includes("/control/notification-settings") ||
        url.includes("/control/notifications?unread=1")
      ) {
        forbiddenCalls.push(url);
      }
      return fakeApi(url.replace("/api/v1", ""), init);
    });
    renderAt("/", "compta");
    expect(await screen.findByRole("heading", { level: 1, name: "Tableau de bord" })).toBeTruthy();
    await waitFor(() => expect(forbiddenCalls).toEqual([]));
  });

  it("interdit un volet hors profil", async () => {
    renderAt("/config/utilisateurs", "gerant");
    expect((await screen.findByRole("alert")).textContent).toContain("Accès non autorisé");
  });

  it("masque une rubrique bloquée pour ce gérant et refuse sa route directe", async () => {
    const managerId = "00000000-0000-4000-8000-000000000002";
    const url = `/auth/users/${managerId}`;
    const update = (permissions: Record<string, boolean>) =>
      fakeApi(url, { method: "PATCH", body: JSON.stringify({ permissions }) });
    setFakeUser("admin");
    update({ "report.read": false });
    try {
      renderAt("/rapport/journal", "gerant");
      expect((await screen.findByRole("alert")).textContent).toContain("Accès non autorisé");
      const volets = await findAllNavs();
      expect(volets.map((nav) => nav.textContent).join(" ")).not.toContain("CoCoRapport");
    } finally {
      update({});
    }
  });

  it("le gérant accède à la tournée sans changer de profil", async () => {
    renderAt("/vente/nouvelle", "gerant");
    expect(screen.queryByRole("button", { name: "Mode livreur" })).toBeNull();
    await userEvent.click(await screen.findByRole("link", { name: /CoCoLivre/ }));
    await userEvent.click(await screen.findByRole("link", { name: "Tournée du livreur" }));
    expect(await screen.findByRole("heading", { name: "Livraisons du jour" })).toBeTruthy();
    expect((await findAllNavs()).length).toBeGreaterThan(0);
  });

  it("un livreur seul n'a que la liste du jour, sans bascule", async () => {
    renderAt("/", "livreur");
    expect(await screen.findByRole("heading", { name: "Livraisons du jour" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Mode gestion" })).toBeNull();
  });

  it("affiche les pastilles d'action", async () => {
    renderAt("/vente/nouvelle", "gerant");
    expect((await screen.findAllByText("1")).length).toBeGreaterThan(0);
  });

  it("change de langue depuis l'écran et garde le choix", async () => {
    renderAt("/vente/nouvelle", "gerant");
    await userEvent.click(await screen.findByRole("button", { name: "Menu" }));
    await userEvent.click(screen.getByRole("radio", { name: "EN" }));
    expect(await screen.findByRole("heading", { level: 1, name: "New sale" })).toBeTruthy();
    expect(localStorage.getItem("jarvis.lang")).toBe("en");
  });

  it("affiche une page introuvable pour une route inconnue", async () => {
    renderAt("/inconnu/rien", "admin");
    expect((await screen.findByRole("alert")).textContent).toContain("Page introuvable");
  });

  it("se déconnecte", async () => {
    renderAt("/vente/nouvelle", "gerant");
    await userEvent.click(await screen.findByRole("button", { name: "Menu" }));
    await userEvent.click(screen.getByRole("button", { name: "Déconnexion" }));
    expect(await screen.findByLabelText("Identifiant")).toBeTruthy();
    expect(localStorage.getItem("jarvis.session")).toBeNull();
  });

  it("liste les volets sous « Plus » avec leurs pastilles", async () => {
    renderAt("/plus", "gerant");
    expect(await screen.findByRole("heading", { level: 1, name: "Plus" })).toBeTruthy();
    expect((await screen.findAllByText("CoCoConfig")).length).toBeGreaterThan(0);
    expect((await screen.findAllByText("1")).length).toBeGreaterThan(0);
  });
});
