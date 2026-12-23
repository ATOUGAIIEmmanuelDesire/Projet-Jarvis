import { type FormEvent, useCallback, useMemo, useState } from "react";
import type { FiltresRapport, GeneralStatistics } from "../api/contracts.js";
import { api } from "../api/index.js";
import { useCached } from "../api/useCached.js";
import { jourActivite } from "../canal/regles.js";
import type { MessageKey } from "../i18n/fr.js";
import { useI18n } from "../i18n/index.js";
import { Button } from "../ui/Button.js";
import { Etat } from "../ui/Etat.js";
import { Field } from "../ui/Field.js";
import { formatFcfa } from "../vente/regles.js";
import { erreurPeriode } from "./periode.js";
import "./statistiques.css";

const JOUR_MS = 86_400_000;

function decalerJour(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00.000Z`) + days * JOUR_MS).toISOString().slice(0, 10);
}

function debutPeriode(): string {
  return decalerJour(jourActivite(new Date()), -29);
}

function paiementLabel(
  method: GeneralStatistics["payments"][number]["method"],
  t: (key: MessageKey) => string,
) {
  const keys = {
    cash: "paiement.especes",
    orange_money: "paiement.om",
    momo: "paiement.momo",
  } as const;
  return t(keys[method]);
}

function formatCourt(day: string, lang: string) {
  return new Intl.DateTimeFormat(lang, { day: "2-digit", month: "short" }).format(
    new Date(`${day}T12:00:00`),
  );
}

interface PointBarre {
  key: string;
  label: string;
  value: number;
  detail?: string;
}

function GraphiqueBarres({
  titre,
  points,
  fcfa = true,
  vide,
}: {
  titre: string;
  points: PointBarre[];
  fcfa?: boolean;
  vide: string;
}) {
  const max = Math.max(1, ...points.map((point) => Math.abs(point.value)));
  const format = (value: number) => (fcfa ? formatFcfa(Math.abs(value)) : String(Math.abs(value)));
  return (
    <div className="stats__barres-scroll">
      {points.length === 0 ? (
        <p className="stats__vide">{vide}</p>
      ) : (
        <ul className="stats__barres" aria-label={titre}>
          {points.map((point) => {
            const percent = Math.min(100, (Math.abs(point.value) / max) * 100);
            const value = `${point.value < 0 ? "− " : ""}${format(point.value)}`;
            return (
              <li key={point.key}>
                <span className="stats__barre-label">{point.label}</span>
                <meter
                  className={
                    point.value < 0 ? "stats__barre-piste stats__barre-piste--negative" : "stats__barre-piste"
                  }
                  aria-label={`${point.label}: ${value}`}
                  min={0}
                  max={100}
                  value={Math.round(percent)}
                />
                <strong className="stats__barre-valeur">{value}</strong>
                {point.detail && <small className="stats__barre-detail">{point.detail}</small>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function GraphiqueTendance({
  data,
  lang,
  titre,
  caLabel,
  margeLabel,
  vide,
}: {
  data: GeneralStatistics["daily"];
  lang: string;
  titre: string;
  caLabel: string;
  margeLabel: string;
  vide: string;
}) {
  const width = 720;
  const height = 260;
  const gauche = 44;
  const droite = 12;
  const haut = 18;
  const bas = 48;
  const valeurs = data.flatMap((point) => [point.revenue, point.margin, 0]);
  const min = Math.min(0, ...valeurs);
  const max = Math.max(1, ...valeurs);
  const y = (value: number) => haut + ((max - value) / (max - min || 1)) * (height - haut - bas);
  const plotWidth = width - gauche - droite;
  const groupWidth = plotWidth / Math.max(1, data.length);
  const barWidth = Math.max(2, Math.min(12, groupWidth * 0.34));
  const zeroY = y(0);
  const pasLibelle = Math.max(1, Math.ceil(data.length / 6));
  return (
    <div className="stats__courbe-scroll">
      {data.length === 0 ? (
        <p className="stats__vide">{vide}</p>
      ) : (
        <svg
          className="stats__courbe"
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-labelledby="stats-barres-titre"
        >
          <title id="stats-barres-titre">{titre}</title>
          {[0, 1, 2, 3].map((tick) => {
            const value = min + ((max - min) * tick) / 3;
            return (
              <g key={tick}>
                <line
                  className="stats__grid-line"
                  x1={gauche}
                  x2={width - droite}
                  y1={y(value)}
                  y2={y(value)}
                />
                <text className="stats__graduation" x="0" y={y(value) + 4}>
                  {Math.round(value / 1000)}k
                </text>
              </g>
            );
          })}
          {data.map((point, index) => {
            const center = gauche + groupWidth * (index + 0.5);
            const revenueY = y(point.revenue);
            const marginY = y(point.margin);
            return (
              <g key={point.date}>
                <rect
                  className={
                    point.revenue < 0
                      ? "stats__trend-barre stats__trend-barre--negative"
                      : "stats__trend-barre"
                  }
                  x={center - barWidth - 1}
                  y={Math.min(zeroY, revenueY)}
                  width={barWidth}
                  height={Math.max(1, Math.abs(zeroY - revenueY))}
                  rx="2"
                >
                  <title>{`${formatCourt(point.date, lang)} · ${caLabel}: ${formatFcfa(point.revenue)}`}</title>
                </rect>
                <rect
                  className={
                    point.margin < 0
                      ? "stats__trend-marge stats__trend-barre--negative"
                      : "stats__trend-marge"
                  }
                  x={center + 1}
                  y={Math.min(zeroY, marginY)}
                  width={barWidth}
                  height={Math.max(1, Math.abs(zeroY - marginY))}
                  rx="2"
                >
                  <title>{`${formatCourt(point.date, lang)} · ${margeLabel}: ${formatFcfa(point.margin)}`}</title>
                </rect>
                {(index % pasLibelle === 0 || index === data.length - 1) && (
                  <text className="stats__date" x={center} y={height - 10} textAnchor="middle">
                    {formatCourt(point.date, lang)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
      )}
      <div className="stats__legende">
        <span className="stats__legende-ca">{caLabel}</span>
        <span className="stats__legende-marge">{margeLabel}</span>
      </div>
    </div>
  );
}

interface Secteur {
  key: string;
  label: string;
  value: number;
}

const COULEURS_SECTEUR = ["#111111", "#ffc20e", "#f07f00", "#8a8778", "#a8201a"];

function cheminSecteur(start: number, end: number, radius = 86) {
  const point = (angle: number) => {
    const radians = ((angle - 90) * Math.PI) / 180;
    return { x: 110 + radius * Math.cos(radians), y: 110 + radius * Math.sin(radians) };
  };
  const first = point(start);
  const last = point(end);
  const largeArc = end - start > 180 ? 1 : 0;
  return `M110 110 L${first.x} ${first.y} A${radius} ${radius} 0 ${largeArc} 1 ${last.x} ${last.y} Z`;
}

function GraphiquePie({
  id,
  titre,
  parts,
  vide,
  note,
  lang,
}: {
  id: string;
  titre: string;
  parts: Secteur[];
  vide: string;
  note: string;
  lang: string;
}) {
  const values = parts.map((part) => Math.max(0, part.value));
  const total = values.reduce((sum, value) => sum + value, 0);
  const slices = parts.reduce<
    { part: Secteur; value: number; start: number; end: number; colorIndex: number }[]
  >((items, part, index) => {
    const value = values[index] ?? 0;
    const start = items.at(-1)?.end ?? 0;
    if (value > 0 && total > 0) {
      items.push({ part, value, start, end: start + (value / total) * 360, colorIndex: index });
    }
    return items;
  }, []);
  return (
    <div className="stats__pie-layout">
      {total === 0 ? (
        <p className="stats__vide">{vide}</p>
      ) : (
        <>
          <svg
            className="stats__pie"
            viewBox="0 0 220 220"
            role="img"
            aria-labelledby={`${id}-titre`}
            aria-describedby={`${id}-note`}
          >
            <title id={`${id}-titre`}>{titre}</title>
            {slices.length === 1 ? (
              <circle cx="110" cy="110" r="86" fill={COULEURS_SECTEUR[slices[0]?.colorIndex ?? 0]} />
            ) : (
              slices.map((slice) => (
                <path
                  key={slice.part.key}
                  d={cheminSecteur(slice.start, slice.end)}
                  fill={COULEURS_SECTEUR[slice.colorIndex % COULEURS_SECTEUR.length]}
                >
                  <title>{`${slice.part.label}: ${formatFcfa(slice.part.value)}`}</title>
                </path>
              ))
            )}
          </svg>
          <ul className="stats__pie-legende">
            {parts.map((part, index) => {
              const share = total > 0 ? (Math.max(0, part.value) / total) * 100 : 0;
              return (
                <li key={part.key}>
                  <span
                    className="stats__pie-puce"
                    style={{ backgroundColor: COULEURS_SECTEUR[index % COULEURS_SECTEUR.length] }}
                  />
                  <span className="stats__pie-libelle">{part.label}</span>
                  <strong>{`${share.toLocaleString(lang, { maximumFractionDigits: 1 })} %`}</strong>
                  <small>{formatFcfa(part.value)}</small>
                </li>
              );
            })}
          </ul>
          <p id={`${id}-note`} className="stats__pie-note">
            {note}
          </p>
        </>
      )}
    </div>
  );
}

function GraphiqueFlux({
  data,
  lang,
  titre,
  labels,
}: {
  data: GeneralStatistics["cash"]["daily"];
  lang: string;
  titre: string;
  labels: { income: string; expense: string; transfer: string };
}) {
  const max = Math.max(1, ...data.flatMap((row) => [row.externalIn, row.externalOut, row.transfers]));
  const width = Math.max(680, data.length * 31);
  const height = 230;
  const groupWidth = width / Math.max(1, data.length);
  const chartHeight = 160;
  const series = [
    { key: "externalIn", className: "stats__flux-in", label: labels.income },
    { key: "externalOut", className: "stats__flux-out", label: labels.expense },
    { key: "transfers", className: "stats__flux-transfer", label: labels.transfer },
  ] as const;
  return (
    <div className="stats__flux-scroll">
      <svg
        className="stats__flux"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-labelledby="stats-flux-titre"
      >
        <title id="stats-flux-titre">{titre}</title>
        {data.map((row, index) => {
          const x = index * groupWidth + 5;
          return (
            <g key={row.date}>
              {series.map((item, barIndex) => {
                const value = row[item.key];
                const barHeight = (value / max) * chartHeight;
                return (
                  <rect
                    key={item.key}
                    className={item.className}
                    x={x + barIndex * 7}
                    y={chartHeight - barHeight + 12}
                    width="6"
                    height={Math.max(1, barHeight)}
                    rx="2"
                  />
                );
              })}
              {index % Math.max(1, Math.ceil(data.length / 8)) === 0 && (
                <text className="stats__date" x={x + 8} y={height - 9} textAnchor="middle">
                  {formatCourt(row.date, lang)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="stats__legende">
        {series.map((label) => (
          <span key={label.key} className={label.className}>
            {label.label}
          </span>
        ))}
      </div>
    </div>
  );
}

function Indicateur({
  label,
  value,
  detail,
  phare = false,
  negatif = false,
}: {
  label: string;
  value: string;
  detail?: string;
  phare?: boolean;
  negatif?: boolean;
}) {
  return (
    <div
      className={`stats__kpi${phare ? " stats__kpi--phare" : ""}${negatif ? " stats__kpi--negative" : ""}`}
    >
      <dt>{label}</dt>
      <dd>{value}</dd>
      {detail && <p>{detail}</p>}
    </div>
  );
}

function Delta({
  label,
  current,
  previous,
  money = true,
  lang,
  previousLabel,
  noComparison,
}: {
  label: string;
  current: number;
  previous: number;
  money?: boolean;
  lang: string;
  previousLabel: string;
  noComparison: string;
}) {
  const difference = current - previous;
  const percent = previous === 0 ? null : (difference / Math.abs(previous)) * 100;
  const format = (value: number) => (money ? formatFcfa(value) : value.toLocaleString(lang));
  const delta =
    difference === 0 ? format(0) : `${difference > 0 ? "+" : "−"} ${format(Math.abs(difference))}`;
  const variation =
    percent === null
      ? noComparison
      : `${delta} · ${percent > 0 ? "+" : ""}${percent.toLocaleString(lang, { maximumFractionDigits: 1 })} %`;
  return (
    <div className="stats__delta">
      <dt>{label}</dt>
      <dd>{format(current)}</dd>
      <span
        className={
          difference < 0
            ? "stats__delta-variation stats__delta-variation--negative"
            : "stats__delta-variation"
        }
      >
        {variation}
      </span>
      <small>
        {previousLabel}: {format(previous)}
      </small>
    </div>
  );
}

const VIDE: GeneralStatistics | null = null;

export function StatistiquesGenerales() {
  const { t, lang } = useI18n();
  const aujourdhui = jourActivite(new Date());
  const [dateDebut, setDateDebut] = useState(debutPeriode);
  const [dateFin, setDateFin] = useState(aujourdhui);
  const [clientSaisi, setClientSaisi] = useState("");
  const [articleSaisi, setArticleSaisi] = useState("");
  const [paiementSaisi, setPaiementSaisi] = useState("");
  const [filtres, setFiltres] = useState<FiltresRapport>({
    from: debutPeriode(),
    to: aujourdhui,
  });
  const cle = JSON.stringify(filtres);
  const charger = useCallback((signal: AbortSignal) => api.statistiquesGenerales(filtres, signal), [filtres]);
  const lecture = useCached<GeneralStatistics | null>(`statistiques-generales-${cle}`, charger, VIDE);
  const catalogue = useCached("catalogue-statistiques-filtres", api.catalogue, []);
  const { data } = lecture;
  const erreur = erreurPeriode(dateDebut, dateFin);
  const articleOptions = useMemo(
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

  function appliquer(event: FormEvent) {
    event.preventDefault();
    if (erreur) return;
    setFiltres({
      from: dateDebut,
      to: dateFin,
      ...(clientSaisi.trim() ? { customer: clientSaisi.trim() } : {}),
      ...(articleSaisi ? { product: articleSaisi } : {}),
      ...(paiementSaisi ? { paymentMethod: paiementSaisi as "cash" | "orange_money" | "momo" } : {}),
    });
  }

  function reinitialiser() {
    const from = debutPeriode();
    const to = jourActivite(new Date());
    setDateDebut(from);
    setDateFin(to);
    setClientSaisi("");
    setArticleSaisi("");
    setPaiementSaisi("");
    setFiltres({ from, to });
  }

  const pointsProduits = (data?.products ?? []).map((product) => ({
    key: `${product.kind}:${product.name}:${product.revenue}:${product.quantity}`,
    label: product.name,
    value: product.revenue,
    detail: `${product.quantity} ${t("rapport.statistiques.unites.courtes")} · ${t(
      product.kind === "gas" ? "rapport.statistiques.gaz" : "rapport.statistiques.market",
    )}`,
  }));
  const pointsClients = (data?.customers ?? []).map((customer) => ({
    key: customer.name,
    label: customer.name,
    value: customer.revenue,
    detail: `${customer.tickets} tickets`,
  }));
  const partsPaiement = (data?.payments ?? []).map((payment) => ({
    key: payment.method,
    label: paiementLabel(payment.method, t),
    value: payment.revenue,
  }));
  const partsCategorie = (data?.categories ?? []).map((category) => ({
    key: category.kind,
    label: t(category.kind === "gas" ? "rapport.statistiques.gaz" : "rapport.statistiques.market"),
    value: category.revenue,
  }));
  const hasNegativeMargin = (data?.kpis.margin ?? 0) < 0;

  return (
    <div className="page page--large stats-generales">
      <header className="stats__hero">
        <span className="stats__sur-titre">COCOSAB / COCO RAPPORT</span>
        <h1>{t("rub.rapport.statistiques")}</h1>
        <p>{t("rapport.statistiques.intro")}</p>
      </header>

      <form className="stats__filtres" onSubmit={appliquer}>
        <fieldset>
          <legend>{t("rapport.filtre.titre")}</legend>
          <div className="stats__filtres-grille">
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
                {articleOptions.map((article) => (
                  <option key={article.value} value={article.value}>
                    {article.label}
                  </option>
                ))}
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
          </div>
          {erreur && (
            <p role="alert" className="connexion__erreur">
              {t(erreur)}
            </p>
          )}
          <div className="stats__filtres-bas">
            <p>{t("rapport.statistiques.filtres.note")}</p>
            <div className="stats__actions">
              <Button type="submit" variant="noir" disabled={erreur !== null}>
                {t("rapport.filtre.appliquer")}
              </Button>
              <Button type="button" variant="contour" onClick={reinitialiser}>
                {t("rapport.filtre.reinitialiser")}
              </Button>
            </div>
          </div>
        </fieldset>
      </form>

      <Etat {...lecture} vide={data === null} messageVide={t("rapport.vide")}>
        {data && (
          <>
            <section className="stats__section" aria-labelledby="stats-kpi-titre">
              <div className="stats__section-tete">
                <div>
                  <span className="stats__sur-titre">
                    {data.from} — {data.to}
                  </span>
                  <h2 id="stats-kpi-titre">{t("rapport.statistiques.indicateurs")}</h2>
                </div>
                <span className="stats__fraicheur">
                  {t("rapport.statistiques.maj")}{" "}
                  {new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeStyle: "short" }).format(
                    new Date(data.generatedAt),
                  )}
                </span>
              </div>
              <dl className="stats__kpis">
                <Indicateur
                  label={t("rapport.statistiques.ca")}
                  value={formatFcfa(data.kpis.revenue)}
                  phare
                />
                <Indicateur
                  label={t("rapport.statistiques.marge")}
                  value={formatFcfa(data.kpis.margin)}
                  detail={`${data.kpis.marginPercent?.toLocaleString(lang) ?? "—"} %`}
                  negatif={hasNegativeMargin}
                />
                <Indicateur
                  label={t("rapport.statistiques.tickets")}
                  value={String(data.kpis.tickets)}
                  detail={`${data.kpis.cancellations} ${t("rapport.statistiques.annulations")}`}
                />
                <Indicateur label={t("rapport.statistiques.quantites")} value={String(data.kpis.quantity)} />
                <Indicateur
                  label={t("rapport.statistiques.panier")}
                  value={data.kpis.averageTicket === null ? "—" : formatFcfa(data.kpis.averageTicket)}
                />
                <Indicateur
                  label={t("rapport.statistiques.clients")}
                  value={String(data.kpis.activeCustomers)}
                />
                <Indicateur
                  label={t("rapport.statistiques.canal.echeances")}
                  value={String(data.current.canalDue)}
                />
              </dl>
            </section>

            <section className="stats__comparaison" aria-labelledby="stats-comparaison-titre">
              <div className="stats__section-tete">
                <h2 id="stats-comparaison-titre">{t("rapport.statistiques.comparaison")}</h2>
                <span>
                  {t("rapport.statistiques.periode.precedente")}: {data.comparison.previousFrom} —{" "}
                  {data.comparison.previousTo}
                </span>
              </div>
              <dl>
                <Delta
                  label={t("rapport.statistiques.ca.net")}
                  current={data.comparison.current.total}
                  previous={data.comparison.previous.total}
                  lang={lang}
                  previousLabel={t("rapport.statistiques.precedent")}
                  noComparison={t("rapport.statistiques.comparaison.sans.base")}
                />
                <Delta
                  label={t("rapport.statistiques.marge")}
                  current={data.comparison.current.margin}
                  previous={data.comparison.previous.margin}
                  lang={lang}
                  previousLabel={t("rapport.statistiques.precedent")}
                  noComparison={t("rapport.statistiques.comparaison.sans.base")}
                />
                <Delta
                  label={t("rapport.statistiques.quantites")}
                  current={data.comparison.current.quantity}
                  previous={data.comparison.previous.quantity}
                  money={false}
                  lang={lang}
                  previousLabel={t("rapport.statistiques.precedent")}
                  noComparison={t("rapport.statistiques.comparaison.sans.base")}
                />
              </dl>
            </section>

            <div className="stats__grille">
              <section className="stats__carte stats__carte--large">
                <div className="stats__section-tete">
                  <div>
                    <span className="stats__sur-titre">{t("rapport.statistiques.section.tendance")}</span>
                    <h2>{t("rapport.statistiques.tendance")}</h2>
                  </div>
                </div>
                <GraphiqueTendance
                  data={data.daily}
                  lang={lang}
                  titre={t("rapport.statistiques.graphique.tendance")}
                  caLabel={t("rapport.statistiques.ca.net")}
                  margeLabel={t("rapport.statistiques.marge")}
                  vide={t("rapport.statistiques.vide.ventes")}
                />
                <details className="stats__donnees">
                  <summary>{t("rapport.statistiques.donnees.exactes")}</summary>
                  <div className="stats__table-scroll">
                    <table className="stats__tableau">
                      <caption>{t("rapport.statistiques.tendance")}</caption>
                      <thead>
                        <tr>
                          <th scope="col">{t("rapport.statistiques.date")}</th>
                          <th scope="col">{t("rapport.statistiques.ca.net")}</th>
                          <th scope="col">{t("rapport.statistiques.marge")}</th>
                          <th scope="col">{t("rapport.statistiques.tickets")}</th>
                          <th scope="col">{t("rapport.statistiques.quantites")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.daily.map((day) => (
                          <tr key={day.date}>
                            <th scope="row">{day.date}</th>
                            <td>{formatFcfa(day.revenue)}</td>
                            <td>{formatFcfa(day.margin)}</td>
                            <td>{day.tickets}</td>
                            <td>{day.quantity}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </section>
              <section className="stats__carte">
                <span className="stats__sur-titre">{t("rapport.statistiques.section.produits")}</span>
                <h2>{t("rapport.statistiques.produits")}</h2>
                <GraphiqueBarres
                  titre={t("rapport.statistiques.produits")}
                  points={pointsProduits}
                  vide={t("rapport.statistiques.vide.produits")}
                />
              </section>
              <section className="stats__carte">
                <span className="stats__sur-titre">{t("rapport.statistiques.section.clients")}</span>
                <h2>{t("rapport.statistiques.top.clients")}</h2>
                <GraphiqueBarres
                  titre={t("rapport.statistiques.top.clients")}
                  points={pointsClients}
                  vide={t("rapport.statistiques.vide.clients")}
                />
              </section>
              <section className="stats__carte">
                <span className="stats__sur-titre">{t("rapport.statistiques.section.paiements")}</span>
                <h2>{t("rapport.statistiques.paiements")}</h2>
                <GraphiquePie
                  id="stats-paiements"
                  titre={t("rapport.statistiques.paiements")}
                  parts={partsPaiement}
                  vide={t("rapport.statistiques.vide.paiements")}
                  note={t("rapport.statistiques.pie.note")}
                  lang={lang}
                />
              </section>
              <section className="stats__carte">
                <span className="stats__sur-titre">{t("rapport.statistiques.section.categories")}</span>
                <h2>{t("rapport.statistiques.categories")}</h2>
                <GraphiquePie
                  id="stats-categories"
                  titre={t("rapport.statistiques.categories")}
                  parts={partsCategorie}
                  vide={t("rapport.statistiques.vide.produits")}
                  note={t("rapport.statistiques.pie.note")}
                  lang={lang}
                />
              </section>
              <section className="stats__carte stats__carte--large">
                <div className="stats__section-tete">
                  <div>
                    <span className="stats__sur-titre">{t("rapport.statistiques.section.tresorerie")}</span>
                    <h2>{t("rapport.statistiques.flux")}</h2>
                  </div>
                  <div className="stats__flux-total">
                    <span>+ {formatFcfa(data.cash.externalIn)}</span>
                    <span>− {formatFcfa(data.cash.externalOut)}</span>
                    <span>↔ {formatFcfa(data.cash.transferVolume)}</span>
                  </div>
                </div>
                <GraphiqueFlux
                  data={data.cash.daily}
                  lang={lang}
                  titre={t("rapport.statistiques.graphique.flux")}
                  labels={{
                    income: t("rapport.statistiques.entrees.externes"),
                    expense: t("rapport.statistiques.sorties.externes"),
                    transfer: t("rapport.statistiques.transferts"),
                  }}
                />
                <details className="stats__donnees">
                  <summary>{t("rapport.statistiques.donnees.exactes")}</summary>
                  <div className="stats__table-scroll">
                    <table className="stats__tableau">
                      <caption>{t("rapport.statistiques.flux")}</caption>
                      <thead>
                        <tr>
                          <th scope="col">{t("rapport.statistiques.date")}</th>
                          <th scope="col">{t("rapport.statistiques.entrees.externes")}</th>
                          <th scope="col">{t("rapport.statistiques.sorties.externes")}</th>
                          <th scope="col">{t("rapport.statistiques.transferts")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.cash.daily.map((day) => (
                          <tr key={day.date}>
                            <th scope="row">{day.date}</th>
                            <td>{formatFcfa(day.externalIn)}</td>
                            <td>{formatFcfa(day.externalOut)}</td>
                            <td>{formatFcfa(day.transfers)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
                <div className="stats__cash-reperes">
                  <span>
                    {t("rapport.statistiques.ventes.encaissees")}:{" "}
                    <strong>{formatFcfa(data.cash.salesCollections)}</strong>
                  </span>
                  <span>
                    {t("rapport.statistiques.services.encaissees")}:{" "}
                    <strong>{formatFcfa(data.cash.serviceReceipts)}</strong>
                  </span>
                  <span>
                    {t("rapport.statistiques.achats.fournisseurs")}:{" "}
                    <strong>{formatFcfa(data.cash.supplierPurchases)}</strong>
                  </span>
                  <span>
                    {t("rapport.statistiques.autres.recettes")}:{" "}
                    <strong>{formatFcfa(data.cash.otherIncome)}</strong>
                  </span>
                  <span>
                    {t("rapport.statistiques.depenses")}: <strong>{formatFcfa(data.cash.expenses)}</strong>
                  </span>
                  <span>
                    {t("rapport.statistiques.annulations.caisse")}:{" "}
                    <strong>{formatFcfa(data.cash.reversals)}</strong>
                  </span>
                </div>
                <div className="stats__registres">
                  <h3>{t("rapport.statistiques.caisses.actuelles")}</h3>
                  <ul>
                    {data.cash.registers.map((register) => (
                      <li key={register.id} className={register.active ? "" : "stats__registre-inactif"}>
                        <div>
                          <strong>{register.label}</strong>
                          {!register.active && <small>{t("rapport.statistiques.caisse.inactive")}</small>}
                          <small>
                            {t("rapport.statistiques.caisses.ouverture")}: {formatFcfa(register.opening)}
                          </small>
                        </div>
                        <b>{formatFcfa(register.balance)}</b>
                      </li>
                    ))}
                  </ul>
                </div>
              </section>
              <section className="stats__carte stats__carte--stock">
                <span className="stats__sur-titre">{t("rapport.statistiques.section.stock")}</span>
                <h2>{t("rapport.statistiques.stock")}</h2>
                <dl className="stats__stock">
                  <div>
                    <dt>{t("rapport.statistiques.gaz.pleins")}</dt>
                    <dd>{data.stock.gasFull}</dd>
                  </div>
                  <div>
                    <dt>{t("rapport.statistiques.gaz.vides")}</dt>
                    <dd>{data.stock.gasEmpty}</dd>
                  </div>
                  <div>
                    <dt>{t("rapport.statistiques.articles")}</dt>
                    <dd>{data.stock.marketArticleCount}</dd>
                  </div>
                  <div>
                    <dt>{t("rapport.statistiques.unites")}</dt>
                    <dd>{data.stock.trackedMarketUnits}</dd>
                  </div>
                  <div className={data.stock.lowStockCount > 0 ? "stats__stock-alerte" : ""}>
                    <dt>{t("rapport.statistiques.alertes")}</dt>
                    <dd>{data.stock.lowStockCount}</dd>
                  </div>
                </dl>
              </section>
            </div>
            <details className="stats__definitions">
              <summary>{t("rapport.statistiques.definitions")}</summary>
              <ul>
                <li>{t("rapport.statistiques.definition.ca")}</li>
                <li>{t("rapport.statistiques.definition.marge")}</li>
                <li>{t("rapport.statistiques.definition.tresorerie")}</li>
                <li>{t("rapport.statistiques.definition.caisse")}</li>
                <li>{t("rapport.statistiques.definition.stock")}</li>
                <li>{t("rapport.statistiques.definition.canal")}</li>
                <li>{t("rapport.statistiques.definition.graphique")}</li>
              </ul>
            </details>
          </>
        )}
      </Etat>
    </div>
  );
}
