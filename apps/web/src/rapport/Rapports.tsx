import { type FormEvent, useCallback, useMemo, useState } from "react";
import type { FiltresRapport } from "../api/contracts.js";
import { api, nombreFr, type Rapport } from "../api/index.js";
import { useCached } from "../api/useCached.js";
import { jourActivite } from "../canal/regles.js";
import type { MessageKey } from "../i18n/fr.js";
import { useI18n } from "../i18n/index.js";
import { Button } from "../ui/Button.js";
import { Etat } from "../ui/Etat.js";
import { Field } from "../ui/Field.js";
import { usePagination, VoirPlus } from "../ui/listes.js";
import { Table } from "../ui/Table.js";
import { enCsv, enTexte, lienMail, lienWhatsapp, telecharger } from "./export.js";
import { erreurPeriode } from "./periode.js";
import "./statistiques.css";

const VIDE: Rapport = { colonnes: [], lignes: [] };

function Cellule({ v }: { v: string | number }) {
  return (
    <td className={typeof v === "number" ? "num" : undefined}>{typeof v === "number" ? nombreFr(v) : v}</td>
  );
}

interface PropsRapport {
  id: "clients" | "journal" | "x";
  titre: MessageKey;
}

/** La clé évite qu'un rapport affiche un instant les données (ou l'erreur) du précédent. */
export function RapportTable(props: Readonly<PropsRapport>) {
  return <Rapport1 key={props.id} {...props} />;
}

/** Un rapport quotidien consultable à l'écran, avec envoi par WhatsApp ou e-mail et export CSV. */
function Rapport1({ id, titre }: Readonly<PropsRapport>) {
  const { t, lang } = useI18n();
  const aujourdhui = jourActivite(new Date());
  const [dateDebut, setDateDebut] = useState(aujourdhui);
  const [dateFin, setDateFin] = useState(aujourdhui);
  const [clientSaisi, setClientSaisi] = useState("");
  const [articleSaisi, setArticleSaisi] = useState("");
  const [caisseSaisie, setCaisseSaisie] = useState("");
  const [sensSaisi, setSensSaisi] = useState("");
  const [paiementSaisi, setPaiementSaisi] = useState("");
  const [rechercheSaisie, setRechercheSaisie] = useState("");
  const [filtres, setFiltres] = useState<FiltresRapport>({ from: aujourdhui, to: aujourdhui });
  const cle = JSON.stringify(filtres);
  const charger = useCallback((s: AbortSignal) => api.rapport(id, filtres, s), [filtres, id]);
  const lecture = useCached(`rapport-${id}-${cle}`, charger, VIDE);
  const catalogue = useCached("catalogue-rapport-filtres", api.catalogue, []);
  const caisses = useCached("caisses-rapport-filtres", api.caisses, []);
  const { data } = lecture;
  const { visibles, restants, plus } = usePagination(data.lignes);
  const nom = t(titre);
  const texte = enTexte(nom, data);
  const erreur = erreurPeriode(dateDebut, dateFin);
  const articles = useMemo(
    () =>
      catalogue.data
        .map((article) => ({
          value:
            article.genre === "gaz"
              ? `${article.brandId}:${article.formatId}`
              : (article.articleId ?? article.id),
          label:
            article.genre === "gaz"
              ? `${article.marque ?? ""} ${article.formatLibelle ?? ""}`.trim()
              : article.nom,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, lang)),
    [catalogue.data, lang],
  );
  const filtresComplets = id !== "clients";

  function rechercher(event: FormEvent) {
    event.preventDefault();
    if (erreur) return;
    setFiltres({
      from: dateDebut,
      to: dateFin,
      ...(clientSaisi.trim() ? { customer: clientSaisi.trim() } : {}),
      ...(articleSaisi ? { product: articleSaisi } : {}),
      ...(caisseSaisie ? { registerId: caisseSaisie as FiltresRapport["registerId"] } : {}),
      ...(sensSaisi ? { direction: sensSaisi as "in" | "out" } : {}),
      ...(paiementSaisi ? { paymentMethod: paiementSaisi as "cash" | "orange_money" | "momo" } : {}),
      ...(rechercheSaisie.trim() ? { search: rechercheSaisie.trim() } : {}),
    });
  }

  function reinitialiser() {
    setDateDebut(aujourdhui);
    setDateFin(aujourdhui);
    setClientSaisi("");
    setArticleSaisi("");
    setCaisseSaisie("");
    setSensSaisi("");
    setPaiementSaisi("");
    setRechercheSaisie("");
    setFiltres({ from: aujourdhui, to: aujourdhui });
  }

  return (
    <section className="carte">
      <h1>{nom}</h1>
      <form className="rapport__filtres" onSubmit={rechercher}>
        <fieldset className="rapport__filtres-groupe">
          <legend>{t("rapport.filtre.titre")}</legend>
          <div className="rapport__filtres-grille">
            <Field
              label={t("exports.du")}
              type="date"
              value={dateDebut}
              onChange={(event) => setDateDebut(event.target.value)}
              required
            />
            <Field
              label={t("exports.au")}
              type="date"
              value={dateFin}
              onChange={(event) => setDateFin(event.target.value)}
              required
            />
            <Field
              label={t("rapport.filtre.client")}
              value={clientSaisi}
              onChange={(event) => setClientSaisi(event.target.value)}
              placeholder={t("rapport.filtre.client.exemple")}
            />
            <label className="champ">
              <span className="champ__label">{t("rapport.filtre.article")}</span>
              <select
                className="champ__saisie"
                value={articleSaisi}
                onChange={(event) => setArticleSaisi(event.target.value)}
              >
                <option value="">{t("rapport.filtre.tous")}</option>
                {articles.map((article) => (
                  <option key={article.value} value={article.value}>
                    {article.label}
                  </option>
                ))}
              </select>
            </label>
            {filtresComplets && (
              <>
                <label className="champ">
                  <span className="champ__label">{t("rapport.filtre.caisse")}</span>
                  <select
                    className="champ__saisie"
                    value={caisseSaisie}
                    onChange={(event) => setCaisseSaisie(event.target.value)}
                  >
                    <option value="">{t("rapport.filtre.toutes")}</option>
                    {caisses.data.map((caisse) => (
                      <option key={caisse.id} value={caisse.id}>
                        {caisse.nom}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="champ">
                  <span className="champ__label">{t("rapport.filtre.sens")}</span>
                  <select
                    className="champ__saisie"
                    value={sensSaisi}
                    onChange={(event) => setSensSaisi(event.target.value)}
                  >
                    <option value="">{t("rapport.filtre.tous")}</option>
                    <option value="in">{t("caisse.x.entrees")}</option>
                    <option value="out">{t("caisse.x.sorties")}</option>
                  </select>
                </label>
                <label className="champ">
                  <span className="champ__label">{t("rapport.filtre.paiement")}</span>
                  <select
                    className="champ__saisie"
                    value={paiementSaisi}
                    onChange={(event) => setPaiementSaisi(event.target.value)}
                  >
                    <option value="">{t("rapport.filtre.tous")}</option>
                    <option value="cash">{t("paiement.especes")}</option>
                    <option value="orange_money">{t("paiement.om")}</option>
                    <option value="momo">{t("paiement.momo")}</option>
                  </select>
                </label>
                <Field
                  label={t("rapport.filtre.recherche")}
                  value={rechercheSaisie}
                  onChange={(event) => setRechercheSaisie(event.target.value)}
                  placeholder={t("rapport.filtre.recherche.exemple")}
                />
              </>
            )}
          </div>
          <div className="rapport__filtres-actions">
            {erreur && (
              <p role="alert" className="connexion__erreur">
                {t(erreur)}
              </p>
            )}
            <Button type="submit" variant="noir" disabled={erreur !== null}>
              {t("rapport.filtre.appliquer")}
            </Button>
            <Button type="button" variant="contour" onClick={reinitialiser}>
              {t("rapport.filtre.reinitialiser")}
            </Button>
          </div>
          {id !== "clients" && <p className="rapport__filtres-note">{t("rapport.filtre.solde.note")}</p>}
        </fieldset>
      </form>
      <Etat {...lecture} vide={data.lignes.length === 0} messageVide={t("rapport.vide")}>
        <Table cartes caption={nom} colonnes={data.colonnes}>
          {visibles.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: lignes d'un rapport figé, sans identifiant propre
            <tr key={i}>
              {l.map((v, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: colonnes fixes
                <Cellule key={j} v={v} />
              ))}
            </tr>
          ))}
          {data.pied && (
            <tr className="tableau__total">
              {data.pied.map((v, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: colonnes fixes
                <Cellule key={j} v={v} />
              ))}
            </tr>
          )}
        </Table>
        <VoirPlus restants={restants} plus={plus} />
      </Etat>
      <div className="vente__actions">
        <Button
          variant="noir"
          onClick={() => telecharger(`${id}.csv`, enCsv(data), "text/csv;charset=utf-8")}
        >
          {t("rapport.csv")}
        </Button>
        <a className="btn btn--contour" href={lienWhatsapp(texte)} target="_blank" rel="noreferrer">
          {t("vente.whatsapp")}
        </a>
        <a className="btn btn--contour" href={lienMail(nom, texte)}>
          {t("rapport.mail")}
        </a>
      </div>
    </section>
  );
}

/** Situation gaz : par marque, pleines, vides et total, avec le total général. */
export function SituationGaz() {
  const { t } = useI18n();
  const lecture = useCached("rapport-gaz", api.situationGaz, VIDE);
  const { data } = lecture;
  const texte = enTexte(t("rub.rapport.gaz"), data);
  return (
    <section className="carte">
      <h1>{t("rub.rapport.gaz")}</h1>
      <Etat {...lecture} vide={data.lignes.length === 0} messageVide={t("rapport.vide")}>
        <Table cartes caption={t("rub.rapport.gaz")} colonnes={data.colonnes}>
          {data.lignes.map((l) => (
            <tr key={String(l[0])}>
              {l.map((v, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: colonnes fixes
                <Cellule key={j} v={v} />
              ))}
            </tr>
          ))}
          {data.pied && (
            <tr className="tableau__total">
              {data.pied.map((v, j) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: colonnes fixes
                <Cellule key={j} v={v} />
              ))}
            </tr>
          )}
        </Table>
      </Etat>
      <div className="vente__actions">
        <Button
          variant="noir"
          onClick={() => telecharger("situation-gaz.csv", enCsv(data), "text/csv;charset=utf-8")}
        >
          {t("rapport.csv")}
        </Button>
        <a className="btn btn--contour" href={lienWhatsapp(texte)} target="_blank" rel="noreferrer">
          {t("vente.whatsapp")}
        </a>
      </div>
    </section>
  );
}

export { Exports } from "./Exports.js";
