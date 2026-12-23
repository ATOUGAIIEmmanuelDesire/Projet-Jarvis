import { Suspense, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { useSession } from "../auth/SessionProvider.js";
import { useI18n } from "../i18n/index.js";
import { LanguageSwitch } from "../i18n/LanguageSwitch.js";
import {
  cheminVolet,
  type Profil,
  premierChemin,
  type Rubrique,
  rubriquesPour,
  VOLETS,
  type Volet,
  voletsPour,
} from "../nav/volets.js";
import { StatusLight } from "../offline/StatusLight.js";
import { Button } from "../ui/Button.js";
import { Squelette } from "../ui/Squelette.js";
import { IconeRubrique } from "../visuels/IconeRubrique.js";
import { MarqueJarvis } from "../visuels/LogoJarvis.js";
import { Icone } from "./icones.js";
import { LivreurMode } from "./LivreurMode.js";
import { Menu } from "./Menu.js";
import { badgeDuVolet, useBadges } from "./useBadges.js";

/** Volets de la barre du bas sur téléphone ; les autres se rangent sous « Plus ». */
const BAS = ["vente", "gaz", "caisse"];

export function voletCourant(pathname: string): Volet | undefined {
  const id = pathname.split("/")[1];
  return VOLETS.find((v) => v.id === id);
}

const classeVolet =
  (actif: boolean) =>
  ({ isActive }: { isActive: boolean }) =>
    `nav__lien${isActive || actif ? " active" : ""}`;

function Pastille({ n }: { n: number }) {
  return n > 0 ? <span className="pastille pastille--alerte nav__pastille">{n}</span> : null;
}

export function Shell() {
  const { t } = useI18n();
  const { session, mode, profilsActifs, logout } = useSession();
  const { pathname } = useLocation();
  const badges = useBadges();
  const visibles = voletsPour(profilsActifs, session?.permissions);
  const courant = voletCourant(pathname);
  const bas = visibles.filter((v) => BAS.includes(v.id));

  return (
    <div className="coque">
      <a className="skip-link" href="#contenu">
        {t("app.principal")}
      </a>
      <header className="coque__haut">
        <div className="coque__marque">
          <MarqueJarvis size={30} />
        </div>
        <div className="coque__contexte">
          <strong>{courant?.nom ?? t("shell.workspace")}</strong>
          <span>{session?.nom}</span>
        </div>
        <StatusLight />
        <span className="coque__espace" />
        <Menu>
          <LanguageSwitch />
          <Button variant="contour" onClick={() => void logout()}>
            {t("login.sortir")}
          </Button>
        </Menu>
      </header>

      {mode === "livreur" ? (
        <main id="contenu" className="coque__contenu">
          <LivreurMode />
        </main>
      ) : (
        <>
          <nav className="coque__volets" aria-label={t("nav.volets")}>
            <div className="coque__navigation-intro">
              <span>{t("shell.workspace")}</span>
              <small>
                {t(session?.profilActif === "admin" ? "shell.administration" : "shell.operations")}
              </small>
            </div>
            {visibles.map((v) => (
              <NavLink
                key={v.id}
                to={premierChemin(v, profilsActifs, session?.permissions)}
                className={classeVolet(courant?.id === v.id)}
              >
                <Icone id={v.id} />
                <span className="nav__texte">
                  <strong>{v.nom}</strong>
                  <small>{t(v.label)}</small>
                </span>
                <Pastille n={badgeDuVolet(v.id, badges)} />
              </NavLink>
            ))}
          </nav>
          <div className="coque__zone">
            {courant && <Rubriques volet={courant} profils={profilsActifs} />}
            <main id="contenu" className="coque__contenu">
              <Suspense fallback={<Squelette />}>
                <Outlet />
              </Suspense>
            </main>
          </div>
          <nav className="coque__bas" aria-label={t("nav.volets")}>
            {bas.map((v) => (
              <NavLink
                key={v.id}
                to={premierChemin(v, profilsActifs, session?.permissions)}
                className={classeVolet(courant?.id === v.id)}
              >
                <Icone id={v.id} />
                <span>{t(v.label)}</span>
                <Pastille n={badgeDuVolet(v.id, badges)} />
              </NavLink>
            ))}
            <NavLink to="/plus" className="nav__lien">
              <Icone id="plus" />
              <span>{t("nav.plus")}</span>
            </NavLink>
          </nav>
        </>
      )}
    </div>
  );
}

function Rubriques({ volet, profils }: { volet: Volet; profils: readonly Profil[] }) {
  const { t } = useI18n();
  const { session } = useSession();
  const { pathname } = useLocation();
  const barre = useRef<HTMLElement>(null);
  const [peutReculer, setPeutReculer] = useState(false);
  const [peutAvancer, setPeutAvancer] = useState(false);
  const rubriques = rubriquesPour(volet, profils, session?.permissions);
  const idBarre = `rubriques-${volet.id}`;

  useEffect(() => {
    const element = barre.current;
    if (!element) return;
    const actualiser = () => {
      setPeutReculer(element.scrollLeft > 2);
      setPeutAvancer(element.scrollLeft + element.clientWidth < element.scrollWidth - 2);
    };
    actualiser();
    element.addEventListener("scroll", actualiser, { passive: true });
    window.addEventListener("resize", actualiser);
    const observateur = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(actualiser);
    observateur?.observe(element);
    return () => {
      element.removeEventListener("scroll", actualiser);
      window.removeEventListener("resize", actualiser);
      observateur?.disconnect();
    };
  }, []);

  // La rubrique ouverte reste visible quand la barre défile (téléphone).
  // biome-ignore lint/correctness/useExhaustiveDependencies: le chemin déclenche le recentrage
  useEffect(() => {
    barre.current?.querySelector(".active")?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [pathname]);

  function faireDefiler(sens: -1 | 1) {
    const element = barre.current;
    if (!element) return;
    element.scrollBy({
      left: sens * Math.max(180, element.clientWidth * 0.65),
      behavior: "smooth",
    });
  }

  return (
    <div className="coque__rubriques-cadre">
      <button
        className="coque__rubriques-fleche"
        type="button"
        aria-label={t("nav.rubriques.precedentes")}
        aria-controls={idBarre}
        disabled={!peutReculer}
        onClick={() => faireDefiler(-1)}
      >
        <span aria-hidden="true">←</span>
      </button>
      <nav
        ref={barre}
        id={idBarre}
        className="coque__rubriques"
        aria-label={`${volet.nom} : ${t("nav.rubriques")}`}
      >
        <h2 className="coque__titre">{volet.nom}</h2>
        {rubriques.map((r: Rubrique) => (
          <NavLink key={r.id} to={cheminVolet(volet, r)} className="rubrique">
            <IconeRubrique volet={volet.id} rubrique={r.id} />
            {t(r.label)}
          </NavLink>
        ))}
      </nav>
      <button
        className="coque__rubriques-fleche"
        type="button"
        aria-label={t("nav.rubriques.suivantes")}
        aria-controls={idBarre}
        disabled={!peutAvancer}
        onClick={() => faireDefiler(1)}
      >
        <span aria-hidden="true">→</span>
      </button>
    </div>
  );
}
