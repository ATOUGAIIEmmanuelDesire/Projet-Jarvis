import { type FormEvent, useId, useState } from "react";
import { api } from "../api/index.js";
import { useCached } from "../api/useCached.js";
import { useCaisses } from "../caisse/donnees.js";
import { useI18n } from "../i18n/index.js";
import { db } from "../offline/db.js";
import { ecrire } from "../offline/ecrire.js";
import { useOutbox } from "../offline/useConnection.js";
import { Button } from "../ui/Button.js";
import { ChampFichier } from "../ui/ChampFichier.js";
import { Chip } from "../ui/Chip.js";
import { Etat } from "../ui/Etat.js";
import { Field } from "../ui/Field.js";
import { usePagination, VoirPlus } from "../ui/listes.js";
import { Suite } from "../ui/Suite.js";
import { Table } from "../ui/Table.js";
import { useGarde } from "../ui/useEnvoi.js";
import { formatFcfa } from "../vente/regles.js";
import { compresserPiece } from "./piece.js";

interface Ligne {
  pleines: string;
  vides: string;
  prix: string;
}

const VIDE: Ligne = { pleines: "", vides: "", prix: "" };
const entierSaisi = (v: string) => v.trim() === "" || /^\d{1,9}$/u.test(v.trim());
const nombre = (v: string) => (entierSaisi(v) && v.trim() !== "" ? Number(v) : 0);

/** Réception fournisseur à sa date réelle ; la pièce justificative est obligatoire. */
export function Receptions() {
  const garde = useGarde();
  const { t, lang } = useI18n();
  const lectureFournisseurs = useCached("fournisseurs", api.fournisseurs, []);
  const fournisseurs = lectureFournisseurs.data;
  const { data: marques } = useCached("marques", api.marques, []);
  const { data: formats } = useCached("formats", api.formats, []);
  const lectureRecues = useCached("gaz-receptions", api.receptions, []);
  const { actives: caisses } = useCaisses();
  const { visibles: recues, restants, plus } = usePagination(lectureRecues.data);
  const enAttente = useOutbox().filter((o) => o.path === "/receptions" && o.status === "pending");
  const [fournisseurId, setFournisseurId] = useState("");
  const [caisseId, setCaisseId] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [lignes, setLignes] = useState<Record<string, Ligne>>({});
  const [piece, setPiece] = useState<File | null>(null);
  const [enregistree, setEnregistree] = useState(false);
  const idFournisseur = useId();
  const fournisseur = fournisseurs.find((f) => f.id === fournisseurId);

  // Une ligne par marque fournie et par format : le serveur compte les bouteilles par marque et par format.
  const saisies = (fournisseur?.brandIds ?? []).flatMap((brandId) =>
    formats.map((f) => {
      const cle = `${brandId}:${f.id}`;
      const nom = marques.find((m) => m.id === brandId)?.nom ?? "?";
      return {
        cle,
        brandId,
        formatId: f.id,
        titre: formats.length > 1 ? `${nom} ${f.libelle}` : nom,
        ...(lignes[cle] ?? VIDE),
      };
    }),
  );
  const quantites = saisies.some((l) => nombre(l.pleines) > 0 || nombre(l.vides) > 0);
  const totalReception = saisies.reduce((somme, l) => somme + nombre(l.pleines) * nombre(l.prix), 0);
  const saisiesValides = saisies.every(
    (l) =>
      entierSaisi(l.pleines) &&
      entierSaisi(l.vides) &&
      entierSaisi(l.prix) &&
      (nombre(l.pleines) === 0 || l.prix.trim() !== ""),
  );
  const caisseReglement = caisses.find((c) => c.id === caisseId);
  const soldeInsuffisant =
    totalReception > 0 && caisseReglement !== undefined && totalReception > caisseReglement.solde;
  const valide =
    fournisseur !== undefined &&
    date !== "" &&
    quantites &&
    piece !== null &&
    saisiesValides &&
    (totalReception === 0 || caisseReglement !== undefined) &&
    !soldeInsuffisant;
  const jour = new Intl.DateTimeFormat(lang, { day: "2-digit", month: "short", year: "numeric" });

  function maj(cle: string, champ: keyof Ligne, valeur: string) {
    setLignes((l) => ({ ...l, [cle]: { ...(l[cle] ?? VIDE), [champ]: valeur } }));
    setEnregistree(false);
  }

  async function enregistrer(event: FormEvent) {
    event.preventDefault();
    if (!fournisseur || !piece) return;
    // La pièce est compressée puis gardée sur l'appareil jusqu'à son envoi (réception « en attente de la pièce »).
    const blob = await compresserPiece(piece);
    const pieceId = crypto.randomUUID();
    await db.pieces.add({ id: pieceId, nom: piece.name, blob });
    await ecrire({
      method: "POST",
      path: "/receptions",
      syncType: "reception",
      label: `${t("gaz.reception.titre")} : ${fournisseur.nom}`,
      pieceId,
      body: {
        supplierId: fournisseur.id,
        receivedAt: `${date}T12:00:00.000Z`,
        ...(totalReception > 0 ? { registerId: caisseId } : {}),
        lines: saisies
          .filter((l) => nombre(l.pleines) > 0 || nombre(l.vides) > 0)
          .map((l) => ({
            brandId: l.brandId,
            formatId: l.formatId,
            fullReceived: nombre(l.pleines),
            emptyReturned: nombre(l.vides),
            unitCost: nombre(l.prix),
          })),
      },
    });
    setLignes({});
    setPiece(null);
    setFournisseurId("");
    setCaisseId("");
    setEnregistree(true);
  }

  return (
    <div className="page">
      <form className="carte" onSubmit={garde(enregistrer)}>
        <h1>{t("gaz.reception.titre")}</h1>
        <Etat
          {...lectureFournisseurs}
          vide={fournisseurs.length === 0}
          messageVide={t("gaz.fournisseurs.vide")}
          texteVide={t("vide.reception")}
          actionVide={
            <Suite
              vers="/gaz/fournisseurs"
              libelle={t("vide.vers.fournisseurs")}
              profils={["admin", "gerant", "vendeur"]}
            />
          }
        >
          <div className="champ">
            <label className="champ__label" htmlFor={idFournisseur}>
              {t("gaz.reception.fournisseur")}
            </label>
            <select
              id={idFournisseur}
              className="champ__saisie"
              value={fournisseurId}
              onChange={(e) => setFournisseurId(e.target.value)}
            >
              <option value="">—</option>
              {fournisseurs.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nom}
                </option>
              ))}
            </select>
          </div>
          <Field
            label={t("gaz.reception.date")}
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
          {saisies.map((l) => (
            <fieldset key={l.cle} className="reception__ligne">
              <legend className="champ__label">{l.titre}</legend>
              <Field
                label={t("gaz.reception.pleines")}
                inputMode="numeric"
                value={l.pleines}
                onChange={(e) => maj(l.cle, "pleines", e.target.value)}
              />
              <Field
                label={t("gaz.reception.vides")}
                inputMode="numeric"
                value={l.vides}
                onChange={(e) => maj(l.cle, "vides", e.target.value)}
              />
              <Field
                label={t("gaz.reception.prix")}
                inputMode="numeric"
                value={l.prix}
                onChange={(e) => maj(l.cle, "prix", e.target.value)}
              />
              {nombre(l.pleines) > 0 && (
                <output className="bloc">
                  {`${t("gaz.reception.total.article")} : ${formatFcfa(nombre(l.pleines) * nombre(l.prix))}`}
                </output>
              )}
            </fieldset>
          ))}
          {totalReception > 0 && (
            <>
              <p className="reception__total">
                <span>{t("gaz.reception.total")}</span>
                <strong>{formatFcfa(totalReception)}</strong>
              </p>
              <div className="champ">
                <label className="champ__label" htmlFor={`${idFournisseur}-caisse`}>
                  {t("gaz.reception.caisse")}
                </label>
                <select
                  id={`${idFournisseur}-caisse`}
                  className="champ__saisie"
                  value={caisseId}
                  onChange={(e) => setCaisseId(e.target.value)}
                >
                  <option value="">—</option>
                  {caisses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nom} — {formatFcfa(c.solde)}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          {soldeInsuffisant && (
            <p role="alert" className="connexion__erreur">
              {`${t("caisse.insuffisant")} ${formatFcfa(caisseReglement?.solde ?? 0)}`}
            </p>
          )}
          <ChampFichier
            label={t("gaz.reception.piece")}
            accept="image/*,application/pdf"
            fichier={piece}
            onChoisir={(f) => {
              setPiece(f);
              setEnregistree(false);
            }}
          />
          {piece === null && <p className="champ__aide">{t("gaz.reception.piece.obligatoire")}</p>}
          <Button type="submit" disabled={!valide}>
            {t("gaz.reception.enregistrer")}
          </Button>
          {enregistree && <p role="status">{t("gaz.reception.ok")}</p>}
        </Etat>
      </form>

      <section className="carte">
        <h2>{t("gaz.reception.historique")}</h2>
        <Etat {...lectureRecues}>
          <Table
            cartes
            caption={t("gaz.reception.historique")}
            colonnes={[
              t("gaz.reception.date"),
              t("gaz.reception.fournisseur"),
              t("gaz.pleines"),
              t("gaz.vides"),
              "",
            ]}
          >
            {enAttente.map((o) => (
              <tr key={o.id}>
                <td className="cartes__nu" colSpan={4}>
                  {o.label}
                </td>
                <td className="cartes__nu">
                  <Chip tone="alerte">{t("sync.piece")}</Chip>
                </td>
              </tr>
            ))}
            {recues.map((r) => (
              <tr key={r.id}>
                <td>{jour.format(new Date(r.date))}</td>
                <td>{r.fournisseur}</td>
                <td>{r.pleines}</td>
                <td>{r.vides}</td>
                <td />
              </tr>
            ))}
          </Table>
          <VoirPlus restants={restants} plus={plus} />
        </Etat>
      </section>
    </div>
  );
}
