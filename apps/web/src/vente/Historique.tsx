import type { Sale } from "@jarvis/shared";
import { type FormEvent, useCallback, useMemo, useState } from "react";
import { ApiError } from "../api/client.js";
import { api } from "../api/index.js";
import { useCached } from "../api/useCached.js";
import { useDroit } from "../auth/useDroit.js";
import { useI18n } from "../i18n/index.js";
import { ecrire } from "../offline/ecrire.js";
import { useOutbox } from "../offline/useConnection.js";
import { Annulation } from "../ui/Annulation.js";
import { Button } from "../ui/Button.js";
import { Chip } from "../ui/Chip.js";
import { Etat } from "../ui/Etat.js";
import { Field } from "../ui/Field.js";
import { usePagination, VoirPlus } from "../ui/listes.js";
import { partagerFichier } from "../ui/partage.js";
import { Table } from "../ui/Table.js";
import { annulables, jourActivite, totalVendu } from "./net.js";
import { recuDeVente } from "./recuServeur.js";
import { formatFcfa } from "./regles.js";

const MOYENS = { cash: "paiement.especes", orange_money: "paiement.om", momo: "paiement.momo" } as const;

function Journee() {
  const { t, lang } = useI18n();
  const aujourdhui = jourActivite(new Date());
  const [dateDebut, setDateDebut] = useState(aujourdhui);
  const [dateFin, setDateFin] = useState(aujourdhui);
  const [clientSaisi, setClientSaisi] = useState("");
  const [articleSaisi, setArticleSaisi] = useState("");
  const [filtres, setFiltres] = useState({
    from: aujourdhui,
    to: aujourdhui,
    customer: "",
    product: "",
  });
  const cleFiltres = JSON.stringify(filtres);
  const charger = useCallback((s: AbortSignal) => api.ventesFiltrees(filtres, s), [filtres]);
  const lecture = useCached(`ventes-filtrees-${cleFiltres}`, charger, []);
  const noms = useCached("noms-produits", api.nomsProduits, {});
  const catalogue = useCached("catalogue-vente", api.catalogue, []);
  const attente = useOutbox().filter((o) => o.syncType === "sale").length;
  const [annulation, setAnnulation] = useState<string | null>(null);
  const [recuEnCours, setRecuEnCours] = useState<string | null>(null);
  const [avis, setAvis] = useState<{ texte: string; erreur: boolean } | null>(null);
  const { visibles, restants, plus } = usePagination(lecture.data);
  const peutAnnuler = useDroit("sale.cancel");
  const permises = annulables(lecture.data);
  const choisie = lecture.data.find((v) => v.id === annulation);
  const heure = new Intl.DateTimeFormat(lang, { hour: "2-digit", minute: "2-digit" });
  const choixArticles = useMemo(
    () =>
      catalogue.data
        .map((a) => ({
          value: a.genre === "gaz" ? `${a.brandId}:${a.formatId}` : (a.articleId ?? a.id),
          label: a.genre === "gaz" ? `${a.marque} — ${a.formatLibelle}` : a.nom,
        }))
        .sort((a, b) => a.label.localeCompare(b.label, lang)),
    [catalogue.data, lang],
  );

  function rechercher(event: FormEvent) {
    event.preventDefault();
    setFiltres({
      from: dateDebut,
      to: dateFin,
      customer: clientSaisi.trim(),
      product: articleSaisi,
    });
  }

  function reinitialiserFiltres() {
    setDateDebut(aujourdhui);
    setDateFin(aujourdhui);
    setClientSaisi("");
    setArticleSaisi("");
    setFiltres({ from: aujourdhui, to: aujourdhui, customer: "", product: "" });
  }

  const detail = (v: Sale) =>
    v.lines
      .map((l) => `${noms.data[l.articleId ?? l.brandId ?? ""] ?? t("vente.article")} × ${l.quantity}`)
      .join(", ");

  async function recu(vente: Sale) {
    if (recuEnCours) return;
    setRecuEnCours(vente.id);
    setAvis(null);
    try {
      const { contenu, local } = await recuDeVente(vente, lang, () => [
        `COCOSAB - ${t(vente.reversalOf ? "canal.annulation" : "vente.recu")} ${vente.number}`,
        new Date(vente.createdAt).toLocaleString(lang),
        `${t("gaz.client")} : ${vente.customerName}`,
        detail(vente),
        `${t("vente.total")} : ${formatFcfa(Math.abs(vente.total))}`,
        t(MOYENS[vente.paymentMethod]),
      ]);
      await partagerFichier(`recu-${vente.number}.pdf`, contenu, vente.number);
      if (local) setAvis({ texte: t("ventes.recu.local"), erreur: false });
    } catch (e) {
      setAvis({ texte: e instanceof ApiError ? e.message : t("ventes.recu.erreur"), erreur: true });
    } finally {
      setRecuEnCours(null);
    }
  }

  async function annuler(vente: Sale, justification: string) {
    await ecrire({
      method: "POST",
      path: `/sales/${vente.id}/cancel`,
      label: `${t("canal.annuler")} : ${vente.number}`,
      body: { justification },
    });
    // La ligne inverse viendra du serveur ; en attendant, la vente est marquée comme annulée.
    lecture.modifier((l) => [...l, { ...vente, id: `annulation-${vente.id}`, reversalOf: vente.id }]);
    setAnnulation(null);
  }

  return (
    <section className="carte page">
      <h1>{t("rub.vente.historique")}</h1>
      <form className="historique__filtres" onSubmit={rechercher} aria-label={t("ventes.filtres")}>
        <Field
          label={t("ventes.du")}
          type="date"
          value={dateDebut}
          onChange={(e) => setDateDebut(e.target.value)}
        />
        <Field
          label={t("ventes.au")}
          type="date"
          value={dateFin}
          min={dateDebut}
          onChange={(e) => setDateFin(e.target.value)}
        />
        <Field
          label={t("ventes.client.filtre")}
          value={clientSaisi}
          placeholder={t("ventes.client.exemple")}
          onChange={(e) => setClientSaisi(e.target.value)}
        />
        <label className="champ">
          <span className="champ__label">{t("ventes.article.filtre")}</span>
          <select
            className="champ__saisie"
            value={articleSaisi}
            onChange={(e) => setArticleSaisi(e.target.value)}
          >
            <option value="">{t("ventes.tous.articles")}</option>
            {choixArticles.map((a) => (
              <option key={a.value} value={a.value}>
                {a.label}
              </option>
            ))}
          </select>
        </label>
        <div className="historique__actions">
          <Button type="submit">{t("ventes.filtrer")}</Button>
          <Button variant="contour" type="button" onClick={reinitialiserFiltres}>
            {t("ventes.effacer.filtres")}
          </Button>
        </div>
      </form>
      {attente > 0 && <output className="bloc">{`${attente} ${t("ventes.attente")}`}</output>}
      {avis &&
        (avis.erreur ? (
          <p role="alert" className="connexion__erreur">
            {avis.texte}
          </p>
        ) : (
          <output className="bloc">{avis.texte}</output>
        ))}
      <Etat
        {...lecture}
        vide={lecture.data.length === 0}
        messageVide={t("ventes.aucune")}
        texteVide={t("vide.ventes")}
      >
        <p>
          <strong>{`${t("ventes.total")} : ${formatFcfa(totalVendu(lecture.data))}`}</strong>
        </p>
        <Table
          cartes
          caption={t("rub.vente.historique")}
          colonnes={[t("gaz.heure"), t("ventes.numero"), t("gaz.client"), t("vente.total"), ""]}
        >
          {visibles.map((v) => (
            <tr key={v.id}>
              <td>{heure.format(new Date(v.createdAt))}</td>
              <th scope="row">
                {v.number}
                <br />
                {detail(v)}
              </th>
              <td>{v.customerName}</td>
              <td>
                {`${v.reversalOf ? "−" : ""}${formatFcfa(Math.abs(v.total))}`}
                <br />
                {t(MOYENS[v.paymentMethod])}
              </td>
              <td>
                {v.reversalOf && <Chip tone="alerte">{t("canal.annulation")}</Chip>}
                {lecture.data.some((x) => x.reversalOf === v.id) && (
                  <Chip tone="danger">{t("ventes.annulee")}</Chip>
                )}
                {/* Une annulation pas encore envoyée n'a pas d'identifiant côté serveur. */}
                {!v.id.startsWith("annulation-") && (
                  <Button
                    variant="contour"
                    aria-label={`${t("vente.recu")} ${v.number}`}
                    disabled={recuEnCours !== null}
                    onClick={() => void recu(v)}
                  >
                    {t("vente.recu")}
                  </Button>
                )}
                {peutAnnuler && permises.has(v.id) && (
                  <Button
                    variant="contour"
                    aria-label={`${t("canal.annuler")} ${v.number}`}
                    onClick={() => setAnnulation(v.id)}
                  >
                    {t("canal.annuler")}
                  </Button>
                )}
              </td>
            </tr>
          ))}
        </Table>
        <VoirPlus restants={restants} plus={plus} />
        {choisie && (
          <Annulation
            key={choisie.id}
            objet={choisie.number}
            onConfirmer={(j) => annuler(choisie, j)}
            onAbandonner={() => setAnnulation(null)}
          />
        )}
      </Etat>
    </section>
  );
}

/** Ventes d'un jour : détail, total, annulation justifiée (PDG et gérant) ; rien n'est jamais effacé. */
export function Historique() {
  return <Journee />;
}
