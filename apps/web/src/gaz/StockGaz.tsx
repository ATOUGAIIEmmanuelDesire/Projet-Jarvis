import { useState } from "react";
import { api, newIdempotencyKey } from "../api/index.js";
import { useCached } from "../api/useCached.js";
import { useDroit } from "../auth/useDroit.js";
import { useI18n } from "../i18n/index.js";
import { Button } from "../ui/Button.js";
import { Chip } from "../ui/Chip.js";
import { Etat } from "../ui/Etat.js";
import { Suite } from "../ui/Suite.js";
import { Table } from "../ui/Table.js";
import { FormatBouteille } from "../visuels/FormatBouteille.js";
import { MarqueGaz } from "../visuels/MarqueGaz.js";
import { CorrectionStock } from "./CorrectionStock.js";
import { Comptage } from "./Inventaire.js";

/** Stock plein et vide par marque, alerte de seuil bas, confirmation du soir. */
export function StockGaz() {
  const { t } = useI18n();
  const lecture = useCached("gaz-stock", api.gazStock, []);
  const { data } = lecture;
  const peutCorriger = useDroit("sale.cancel");
  const peutSeuils = useDroit("stock.thresholds");
  const [corrige, setCorrige] = useState(false);
  const [fait, setFait] = useState(false);
  const seuils = useCached("gaz-seuils", api.seuilsStock, null);
  const formats = new Set(data.map((s) => s.formatId));
  const pleines = data.reduce((n, s) => n + s.pleines, 0);
  const vides = data.reduce((n, s) => n + s.vides, 0);
  const alertes = data.filter((s) => s.pleines <= s.seuil).length;

  return (
    <div className="page">
      <section className="carte">
        <h1>{t("gaz.stock.titre")}</h1>
        {data.length > 0 && (
          <dl className="chiffres chiffres--cles">
            <div className="chiffres__carte">
              <dt>{t("gaz.resume.pleines")}</dt>
              <dd>{pleines}</dd>
            </div>
            <div className="chiffres__carte">
              <dt>{t("gaz.resume.vides")}</dt>
              <dd>{vides}</dd>
            </div>
            <div className="chiffres__carte">
              <dt>{t("gaz.resume.alertes")}</dt>
              <dd>{alertes}</dd>
            </div>
          </dl>
        )}
        {peutSeuils && seuils.data && (
          <p className="champ__aide">
            {t("gaz.seuil.defaut")}{" "}
            <SeuilInline
              key={seuils.data.default}
              valeur={seuils.data.default}
              onEnregistre={async (seuil) => {
                await api.definirSeuilStock({ threshold: seuil }, newIdempotencyKey());
                lecture.recharger();
                seuils.recharger();
              }}
            />
          </p>
        )}
        <Etat
          {...lecture}
          vide={data.length === 0}
          messageVide={t("gaz.stock.vide")}
          texteVide={t("vide.stock")}
          actionVide={<Suite vers="/config/marques" libelle={t("vide.vers.marques")} />}
        >
          <Table
            cartes
            caption={t("gaz.stock.titre")}
            colonnes={[
              t("gaz.marque"),
              t("gaz.pleines"),
              t("gaz.vides"),
              t("gaz.total"),
              ...(peutSeuils ? [t("gaz.seuil")] : []),
              "",
            ]}
          >
            {data.map((s) => (
              <tr key={`${s.brandId}:${s.formatId}`}>
                <th scope="row">
                  <MarqueGaz nom={s.marque} />
                  {formats.size > 1 && <FormatBouteille libelle={s.formatLabel} />}
                </th>
                <td>{s.pleines}</td>
                <td>{s.vides}</td>
                <td>{s.pleines + s.vides}</td>
                {peutSeuils && (
                  <td>
                    <SeuilInline
                      key={s.seuil}
                      valeur={s.seuil}
                      onEnregistre={async (seuil) => {
                        await api.definirSeuilStock(
                          { brandId: s.brandId, formatId: s.formatId, threshold: seuil },
                          newIdempotencyKey(),
                        );
                        lecture.recharger();
                        seuils.recharger();
                      }}
                    />
                  </td>
                )}
                <td>
                  {s.pleines === 0 ? (
                    <Chip tone="danger">{t("gaz.rupture")}</Chip>
                  ) : s.pleines <= s.seuil ? (
                    <Chip tone="alerte">{t("gaz.bas")}</Chip>
                  ) : null}
                </td>
              </tr>
            ))}
            <tr className="tableau__total">
              <th scope="row">{t("gaz.total.general")}</th>
              <td>{pleines}</td>
              <td>{vides}</td>
              <td>{pleines + vides}</td>
              {peutSeuils && <td />}
              <td />
            </tr>
          </Table>
        </Etat>
        {fait && <output className="bloc">{t("corr.faite")}</output>}
        {peutCorriger && data.length > 0 && !corrige && (
          <div className="vente__actions">
            <Button
              variant="contour"
              onClick={() => {
                setCorrige(true);
                setFait(false);
              }}
            >
              {t("corr.stock.bouton")}
            </Button>
          </div>
        )}
      </section>
      {corrige && (
        <CorrectionStock
          lignes={data}
          onFait={() => {
            setCorrige(false);
            setFait(true);
            lecture.recharger();
          }}
          onAbandonner={() => setCorrige(false)}
        />
      )}
      {/* Sans stock lu, rien à confirmer : un seul message sur la page. */}
      {lecture.charge && data.length > 0 && <Comptage kind="evening" />}
    </div>
  );
}

/** Petite saisie de seuil : enregistre à la validation (Entrée ou sortie du champ) si la valeur change. */
function SeuilInline({
  valeur,
  onEnregistre,
}: Readonly<{ valeur: number; onEnregistre: (seuil: number) => Promise<void> }>) {
  const [texte, setTexte] = useState(String(valeur));
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState(false);
  const lu = Number.parseInt(texte, 10);
  const valide = Number.isInteger(lu) && lu >= 0 && String(lu) !== String(valeur);

  async function enregistrer() {
    if (!valide || occupe) return;
    setOccupe(true);
    setErreur(false);
    try {
      await onEnregistre(lu);
    } catch {
      setErreur(true);
    } finally {
      setOccupe(false);
    }
  }

  return (
    <span className="seuil-inline">
      <input
        aria-label="Seuil d'alerte"
        inputMode="numeric"
        value={texte}
        disabled={occupe}
        onChange={(e) => setTexte(e.target.value.replaceAll(/[^0-9]/gu, ""))}
        onBlur={() => void enregistrer()}
        onKeyDown={(e) => {
          if (e.key === "Enter") void enregistrer();
        }}
        className="seuil-inline__champ"
      />
      {erreur && (
        <span role="alert" className="connexion__erreur">
          !
        </span>
      )}
    </span>
  );
}
