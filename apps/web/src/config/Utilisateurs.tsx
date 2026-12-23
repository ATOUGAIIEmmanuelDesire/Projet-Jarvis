import type { CurrentRole, Permission, PermissionOverrides, UserAccount } from "@jarvis/shared";
import { type FormEvent, useRef, useState } from "react";
import { ApiError } from "../api/client.js";
import { api } from "../api/index.js";
import { useCached } from "../api/useCached.js";
import { useSession } from "../auth/SessionProvider.js";
import type { MessageKey } from "../i18n/fr.js";
import { useI18n } from "../i18n/index.js";
import { Button } from "../ui/Button.js";
import { Chip } from "../ui/Chip.js";
import { Etat } from "../ui/Etat.js";
import { Field } from "../ui/Field.js";
import { TitreFiche } from "../ui/TitreFiche.js";
import { useEnvoi } from "../ui/useEnvoi.js";
import { Securite } from "./Securite.js";

const ROLES: readonly CurrentRole[] = ["admin", "gerant", "vendeur", "comptabilite", "livreur"];
const MOT_DE_PASSE_MIN = 8;
const DROITS: readonly { titre: MessageKey; permissions: readonly Permission[] }[] = [
  {
    titre: "config.droits.ventes",
    permissions: [
      "sale.create",
      "sale.read",
      "sale.settle",
      "sale.cancel",
      "cash.read",
      "cash.write",
      "cash.close",
      "cash.manage",
    ],
  },
  {
    titre: "config.droits.stock",
    permissions: [
      "catalog.gas.read",
      "catalog.reference.read",
      "catalog.gas.write",
      "catalog.article.write",
      "stock.read",
      "stock.write",
      "inventory.validate",
    ],
  },
  {
    titre: "config.droits.livraisons",
    permissions: [
      "delivery.read",
      "delivery.manage",
      "delivery.ceiling",
      "order.read",
      "order.manage",
      "delivery.drive",
    ],
  },
  {
    titre: "config.droits.services",
    permissions: [
      "audit.read",
      "notification.settings.read",
      "report.read",
      "canal.read",
      "canal.write",
      "canal.cancel",
      "canal.manage",
      "money.read",
      "money.write",
      "money.manage",
      "sync.replay",
    ],
  },
];

const LIBELLES_DROITS: Partial<Record<Permission, string>> = {
  "catalog.gas.read": "Catalogue gaz · consulter",
  "catalog.reference.read": "Références · consulter",
  "catalog.gas.write": "Catalogue gaz · modifier",
  "catalog.article.write": "Articles · modifier",
  "sale.create": "Ventes · créer et encaisser",
  "sale.read": "Ventes · consulter",
  "sale.settle": "Ventes · régulariser les écarts",
  "sale.cancel": "Ventes · annuler et corriger",
  "stock.read": "Stock · consulter",
  "stock.write": "Stock · modifier",
  "inventory.validate": "Inventaires · valider",
  "cash.read": "Caisses · consulter",
  "cash.write": "Caisses · dépenses et transferts",
  "cash.close": "Caisses · clôturer",
  "cash.manage": "Caisses · paramétrer",
  "audit.read": "Journal d'audit · consulter",
  "notification.settings.read": "Notifications · consulter",
  "report.read": "Rapports · consulter et exporter",
  "canal.read": "CanalSab · consulter",
  "canal.write": "CanalSab · encaisser",
  "canal.cancel": "CanalSab · annuler",
  "canal.manage": "CanalSab · paramétrer",
  "money.read": "CoCoMoney · consulter",
  "money.write": "CoCoMoney · effectuer des opérations",
  "money.manage": "CoCoMoney · paramétrer",
  "delivery.read": "Livraisons · consulter les quartiers",
  "delivery.manage": "Livraisons · paramétrer",
  "delivery.ceiling": "Livraisons · plafond tarifaire",
  "order.read": "Commandes · consulter",
  "order.manage": "Commandes · valider et affecter",
  "delivery.drive": "Tournées · effectuer des livraisons",
  "sync.replay": "Synchronisation · rejouer les opérations",
};

function Profils({
  legende,
  choisis,
  verrou,
  onChange,
}: Readonly<{
  legende: string;
  choisis: readonly CurrentRole[];
  /** Le PDG ne peut pas perdre son propre profil. */
  verrou?: CurrentRole;
  onChange: (roles: CurrentRole[]) => void;
}>) {
  const { t } = useI18n();
  return (
    <fieldset className="vente__groupe">
      <legend className="champ__label">{legende}</legend>
      <div className="cases">
        {ROLES.map((r) => (
          <label key={r} className="cases__case">
            <input
              type="radio"
              name={legende}
              checked={choisis.includes(r)}
              disabled={Boolean(verrou && verrou !== r)}
              onChange={() => onChange([r])}
            />
            {t(`config.profil.${r}`)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Droits({
  valeurs,
  onChange,
}: Readonly<{
  valeurs: PermissionOverrides;
  onChange: (valeurs: PermissionOverrides) => void;
}>) {
  const { t, lang } = useI18n();
  return (
    <fieldset className="droits">
      <legend className="champ__label">{t("config.droits.titre")}</legend>
      <p className="champ__aide">{t("config.droits.aide")}</p>
      {DROITS.map((groupe) => (
        <div key={groupe.titre} className="droits__groupe">
          <h3>{t(groupe.titre)}</h3>
          {groupe.permissions.map((droit) => {
            const valeur = valeurs[droit];
            return (
              <label key={droit} className="droits__ligne">
                <span>
                  {lang === "fr" ? (LIBELLES_DROITS[droit] ?? droit) : droit.replaceAll(".", " · ")}
                </span>
                <select
                  value={valeur === undefined ? "inherit" : valeur ? "allow" : "deny"}
                  onChange={(event) => {
                    const choix = event.target.value;
                    const prochaine = { ...valeurs };
                    if (choix === "inherit") delete prochaine[droit];
                    else prochaine[droit] = choix === "allow";
                    onChange(prochaine);
                  }}
                >
                  <option value="inherit">{t("config.droits.profil")}</option>
                  <option value="allow">{t("config.droits.autorise")}</option>
                  <option value="deny">{t("config.droits.bloque")}</option>
                </select>
              </label>
            );
          })}
        </div>
      ))}
    </fieldset>
  );
}

/** Message d'un envoi : refus du serveur tel quel, panne signalée, succès confirmé. */
function useRetour() {
  const { t } = useI18n();
  const [retour, setRetour] = useState<{ ok: boolean; texte: string } | null>(null);
  async function tenter(action: () => Promise<void>, succes: string): Promise<boolean> {
    setRetour(null);
    try {
      await action();
      setRetour({ ok: true, texte: succes });
      return true;
    } catch (e) {
      const refus = e instanceof ApiError && e.status < 500 ? e.message : t("config.reseau");
      setRetour({ ok: false, texte: refus });
      return false;
    }
  }
  const vue = retour && (
    <output className={retour.ok ? "bloc" : "bloc connexion__erreur"} role={retour.ok ? undefined : "alert"}>
      {retour.texte}
    </output>
  );
  return { tenter, vue, effacer: () => setRetour(null) };
}

function Compte({
  compte,
  moi,
  onChange,
}: Readonly<{ compte: UserAccount; moi: boolean; onChange: (c: UserAccount) => void }>) {
  const { t } = useI18n();
  const [ouvert, setOuvert] = useState(false);
  const [roles, setRoles] = useState<CurrentRole[]>(compte.roles);
  const [permissions, setPermissions] = useState<PermissionOverrides>(compte.permissions);
  const [motDePasse, setMotDePasse] = useState("");
  const { tenter, vue } = useRetour();
  const court = motDePasse !== "" && motDePasse.length < MOT_DE_PASSE_MIN;
  const change = roles.length !== compte.roles.length || roles.some((r) => !compte.roles.includes(r));
  const droitsChanges = JSON.stringify(permissions) !== JSON.stringify(compte.permissions);
  const pret = roles.length > 0 && !court && (change || droitsChanges || motDePasse !== "");

  const [basculer, bascule] = useEnvoi(async () => {
    await tenter(
      async () => onChange(await api.modifierCompte(compte.id, { active: !compte.active })),
      t("config.compte.ok"),
    );
  });
  const [enregistrer, envoi] = useEnvoi(async () => {
    const ok = await tenter(
      async () =>
        onChange(
          await api.modifierCompte(compte.id, {
            ...(change ? { roles } : {}),
            ...(droitsChanges ? { permissions } : {}),
            ...(motDePasse ? { password: motDePasse } : {}),
          }),
        ),
      t("config.compte.ok"),
    );
    if (ok) setMotDePasse("");
  });

  const modifier = t("canal.modifier");

  function soumettre(event: FormEvent) {
    event.preventDefault();
    if (pret) void enregistrer();
  }

  return (
    <li>
      <article className="carte" aria-label={compte.displayName}>
        <div className="livreur__ligne">
          <h2>{compte.displayName}</h2>
          <Chip tone={compte.active ? "ok" : "neutre"}>
            {t(compte.active ? "config.actif" : "canal.inactif")}
          </Chip>
        </div>
        <p className="champ__aide">
          {`${compte.username} · ${compte.roles.map((r) => t(`config.profil.${r}`)).join(", ")}`}
        </p>
        <div className="vente__actions">
          <Button variant="contour" aria-expanded={ouvert} onClick={() => setOuvert(!ouvert)}>
            {t("canal.modifier")}
          </Button>
          {!moi && (
            <Button variant="contour" disabled={bascule} onClick={() => void basculer()}>
              {t(compte.active ? "canal.desactiver" : "canal.reactiver")}
            </Button>
          )}
        </div>
        {ouvert && (
          <form onSubmit={soumettre} aria-label={`${modifier} ${compte.displayName}`}>
            <Profils
              legende={t("config.droits")}
              choisis={roles}
              verrou={moi ? "admin" : undefined}
              onChange={(next) => {
                setRoles(next);
                if (!next.some((r) => r === "gerant" || r === "vendeur")) setPermissions({});
              }}
            />
            {roles.some((r) => r === "gerant" || r === "vendeur") && (
              <Droits valeurs={permissions} onChange={setPermissions} />
            )}
            <Field
              label={t("config.nouveau.mot.de.passe")}
              type="password"
              autoComplete="new-password"
              value={motDePasse}
              onChange={(e) => setMotDePasse(e.target.value)}
            />
            {court && <p className="champ__aide">{t("config.mot.de.passe.court")}</p>}
            <p className="champ__aide">{t("config.sessions")}</p>
            <Button type="submit" disabled={!pret || envoi}>
              {t("config.enregistrer")}
            </Button>
          </form>
        )}
        {vue}
      </article>
    </li>
  );
}

function Nouveau({ existants, onCree }: Readonly<{ existants: readonly UserAccount[]; onCree: () => void }>) {
  const { t } = useI18n();
  const [identifiant, setIdentifiant] = useState("");
  const [nom, setNom] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [roles, setRoles] = useState<CurrentRole[]>([]);
  const [permissions, setPermissions] = useState<PermissionOverrides>({});
  const { tenter, vue, effacer } = useRetour();
  const login = identifiant.trim().toLowerCase();
  const pris = existants.some((c) => c.username.toLowerCase() === login);
  const pret =
    login.length >= 2 &&
    !pris &&
    nom.trim() !== "" &&
    motDePasse.length >= MOT_DE_PASSE_MIN &&
    roles.length > 0;

  const [creer, envoi] = useEnvoi(async () => {
    const ok = await tenter(async () => {
      await api.creerCompte({
        username: identifiant.trim(),
        displayName: nom.trim(),
        password: motDePasse,
        roles,
        permissions,
      });
    }, t("config.compte.cree"));
    if (!ok) return;
    setIdentifiant("");
    setNom("");
    setMotDePasse("");
    setRoles([]);
    setPermissions({});
    onCree();
  });

  function soumettre(event: FormEvent) {
    event.preventDefault();
    if (pret) void creer();
  }

  const saisir = (f: (v: string) => void) => (e: { target: { value: string } }) => {
    f(e.target.value);
    effacer();
  };

  return (
    <form className="carte" onSubmit={soumettre} aria-label={t("config.compte.nouveau")}>
      <h2>{t("config.compte.nouveau")}</h2>
      <Field
        label={t("login.identifiant")}
        autoComplete="off"
        value={identifiant}
        onChange={saisir(setIdentifiant)}
      />
      {pris && (
        <p role="alert" className="connexion__erreur">
          {t("config.identifiant.pris")}
        </p>
      )}
      <Field label={t("config.nom.affiche")} autoComplete="off" value={nom} onChange={saisir(setNom)} />
      <Field
        label={t("config.mot.de.passe")}
        type="password"
        autoComplete="new-password"
        value={motDePasse}
        onChange={saisir(setMotDePasse)}
      />
      <p className="champ__aide">{t("config.mot.de.passe.court")}</p>
      <Profils
        legende={t("config.droits")}
        choisis={roles}
        onChange={(next) => {
          setRoles(next);
          if (!next.some((r) => r === "gerant" || r === "vendeur")) setPermissions({});
        }}
      />
      {roles.some((r) => r === "gerant" || r === "vendeur") && (
        <Droits valeurs={permissions} onChange={setPermissions} />
      )}
      <Button type="submit" disabled={!pret || envoi}>
        {t("config.compte.creer")}
      </Button>
      {vue}
    </form>
  );
}

/**
 * Comptes et droits (PDG). Les mots de passe ne sont jamais gardés sur l'appareil : ces gestes demandent le réseau.
 */
export function Utilisateurs() {
  const { t } = useI18n();
  const { session, profilsActifs } = useSession();
  const lecture = useCached("config-comptes", api.comptes, []);
  const fiche = useRef<HTMLDivElement>(null);

  if (!profilsActifs.includes("admin")) {
    return (
      <div className="page">
        <section className="carte">
          <h1>{t("rub.config.utilisateurs")}</h1>
          <p>{t("config.reserve.pdg")}</p>
        </section>
      </div>
    );
  }

  return (
    <div className="page page--panneau">
      <div className="page__liste">
        <TitreFiche titre={t("rub.config.utilisateurs")} bouton={t("config.compte.nouveau")} fiche={fiche} />
        <Etat {...lecture} vide={lecture.data.length === 0} messageVide={t("config.aucun.compte")}>
          <ul className="liste">
            {lecture.data.map((c) => (
              <Compte
                key={c.id}
                compte={c}
                moi={c.id === session?.userId}
                onChange={(n) => lecture.modifier((l) => l.map((x) => (x.id === n.id ? n : x)))}
              />
            ))}
          </ul>
        </Etat>
      </div>
      <div ref={fiche}>
        <Nouveau existants={lecture.data} onCree={lecture.recharger} />
      </div>
      <Securite />
    </div>
  );
}
