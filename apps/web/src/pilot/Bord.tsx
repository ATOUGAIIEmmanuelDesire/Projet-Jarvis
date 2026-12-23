import type { DataQuality, PeriodComparison } from "@jarvis/shared";
import { Link } from "react-router";
import { api } from "../api/index.js";
import { useCached } from "../api/useCached.js";
import { useSession } from "../auth/SessionProvider.js";
import { useCaisses } from "../caisse/donnees.js";
import type { MessageKey } from "../i18n/fr.js";
import { useI18n } from "../i18n/index.js";
import { Chip } from "../ui/Chip.js";
import { Etat } from "../ui/Etat.js";
import { Table } from "../ui/Table.js";
import { formatFcfa } from "../vente/regles.js";

/** Le détail des caisses, sous les chiffres clés. */
export function BordCaisses() {
  const { t } = useI18n();
  const { session } = useSession();
  const { caisses, lecture } = useCaisses();
  return (
    <section className="carte">
      <h2>{t("bord.caisses")}</h2>
      <Etat {...lecture} vide={caisses.length === 0} messageVide={t("caisse.vide")}>
        <Table caption={t("bord.caisses")} colonnes={[t("caisse.caisse"), t("bord.solde"), t("caisse.fond")]}>
          {caisses.map((c) => (
            <tr key={c.id}>
              <th scope="row">
                {c.nom} {!c.actif && <Chip>{t("caisse.veille")}</Chip>}
              </th>
              <td className="num">{formatFcfa(c.solde)}</td>
              <td className="num">{formatFcfa(c.fond)}</td>
            </tr>
          ))}
        </Table>
      </Etat>
      {session?.profilActif !== "comptabilite" && (
        <Link className="lien-suite" to="/caisse/soldes">
          {t("bord.voir.caisses")}
        </Link>
      )}
    </section>
  );
}

/** Variation en pourcentage du courant par rapport au précédent ; rien si le précédent est nul. */
function variation(courant: number, precedent: number): string | null {
  if (precedent === 0) return null;
  const pct = Math.round(((courant - precedent) / Math.abs(precedent)) * 100);
  return `${pct > 0 ? "+" : ""}${pct} %`;
}

/** Les 7 derniers jours comparés aux 7 jours précédents : chiffre d'affaires, marge et nombre de ventes. */
export function BordComparaison() {
  const { t } = useI18n();
  const lecture = useCached<PeriodComparison | null>("pilot-comparaison", api.comparaison, null);
  const { data } = lecture;
  const lignes: { libelle: string; courant: string; precedent: string; ecart: string | null }[] = data
    ? [
        {
          libelle: t("bord.comp.ca"),
          courant: formatFcfa(data.current.total),
          precedent: formatFcfa(data.previous.total),
          ecart: variation(data.current.total, data.previous.total),
        },
        {
          libelle: t("bord.comp.marge"),
          courant: formatFcfa(data.current.margin),
          precedent: formatFcfa(data.previous.margin),
          ecart: variation(data.current.margin, data.previous.margin),
        },
        {
          libelle: t("bord.comp.ventes"),
          courant: String(data.current.sales),
          precedent: String(data.previous.sales),
          ecart: variation(data.current.sales, data.previous.sales),
        },
      ]
    : [];
  return (
    <section className="carte">
      <h2>{t("bord.comp.titre")}</h2>
      <Etat {...lecture} vide={data === null} messageVide={t("rapport.vide")}>
        <Table
          caption={t("bord.comp.titre")}
          colonnes={["", t("bord.comp.periode"), t("bord.comp.precedente"), t("bord.comp.variation")]}
        >
          {lignes.map((l) => (
            <tr key={l.libelle}>
              <th scope="row">{l.libelle}</th>
              <td className="num">{l.courant}</td>
              <td className="num">{l.precedent}</td>
              <td className="num">{l.ecart ?? "—"}</td>
            </tr>
          ))}
        </Table>
      </Etat>
    </section>
  );
}

const LIBELLES_QUALITE: Record<DataQuality["categories"][number]["key"], MessageKey> = {
  gas_sales_without_customer: "qualite.gas_sales_without_customer",
  closing_gap_without_justification: "qualite.closing_gap_without_justification",
  stock_adjustment_without_justification: "qualite.stock_adjustment_without_justification",
};

/** Contrôles de cohérence : ce qui aurait dû être identifié ou justifié et ne l'est pas. */
export function BordQualite() {
  const { t } = useI18n();
  const lecture = useCached<DataQuality | null>("pilot-qualite", api.qualite, null);
  const { data } = lecture;
  const enCause = (data?.categories ?? []).filter((c) => c.count > 0);
  const sain = data !== null && enCause.length === 0;
  return (
    <section className="carte">
      <h2>{t("bord.qualite")}</h2>
      <Etat {...lecture} vide={data === null} messageVide={t("rapport.vide")}>
        {sain && <p>{t("qualite.saine")}</p>}
        {!sain && (
          <ul className="liste">
            {enCause.map((c) => (
              <li key={c.key}>
                <Chip tone="danger">{String(c.count)}</Chip> <strong>{t(LIBELLES_QUALITE[c.key])}</strong>
                {c.samples.length > 0 && (
                  <ul className="liste qualite__exemples">
                    {c.samples.map((exemple) => (
                      <li key={exemple}>{exemple}</li>
                    ))}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        )}
      </Etat>
    </section>
  );
}

/** Ce qui attend une décision : les trois premières lignes et le chemin vers la liste. */
export function BordValidations() {
  const { t } = useI18n();
  const lecture = useCached("pilot-validations", api.validations, []);
  const { data } = lecture;
  return (
    <section className="carte">
      <h2>{t("bord.a.valider")}</h2>
      <Etat {...lecture} vide={data.length === 0} messageVide={t("pilot.aucune.validation")}>
        <ul className="liste">
          {data.slice(0, 3).map((v) => (
            <li key={v.id}>{v.resume}</li>
          ))}
        </ul>
        <Link className="lien-suite" to="/pilot/validations">
          {`${t("bord.voir.validations")} (${data.length})`}
        </Link>
      </Etat>
    </section>
  );
}
