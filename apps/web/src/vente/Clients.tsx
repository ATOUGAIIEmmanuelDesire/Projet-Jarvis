import { type FormEvent, useEffect, useRef, useState } from "react";
import { api, type Client } from "../api/index.js";
import { useCached } from "../api/useCached.js";
import { useDroit } from "../auth/useDroit.js";
import { useI18n } from "../i18n/index.js";
import { ecrire } from "../offline/ecrire.js";
import { allerA } from "../ui/amener.js";
import { Button } from "../ui/Button.js";
import { Etat } from "../ui/Etat.js";
import { Field } from "../ui/Field.js";
import { Table } from "../ui/Table.js";
import { lienWhatsappPour } from "../ui/telephone.js";
import { useEnvoi } from "../ui/useEnvoi.js";

/** Filtre instantané du registre : nom, lieu ou numéro, sans attendre le réseau. */
export function filtrerClients(clients: readonly Client[], recherche: string): Client[] {
  const q = recherche
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
  if (!q) return [...clients];
  return clients.filter((c) =>
    [c.nom, c.lieu ?? "", c.telephone ?? ""].some((champ) =>
      champ
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .toLowerCase()
        .includes(q),
    ),
  );
}

/** Numéro utile pour appeler : chiffres, + et espaces, au moins 8 chiffres. */
export function telephoneValide(texte: string): boolean {
  if (texte.trim() === "") return true; // facultatif
  return /^[+\d][\d\s-]{6,}$/u.test(texte.trim()) && texte.replace(/\D/gu, "").length >= 8;
}

/** Registre clients : liste complète, recherche instantanée, création et mise à jour. */
export function Clients() {
  const { t } = useI18n();
  const lecture = useCached("clients-registre", api.tousClients, []);
  const { data, modifier } = lecture;
  const peutEcrire = useDroit("sale.create");
  const [recherche, setRecherche] = useState("");
  const [edition, setEdition] = useState<Client | null>(null);
  const trouves = filtrerClients(data, recherche);
  const fiche = useRef<HTMLDivElement>(null);
  // La fiche est après la liste sur téléphone : « Modifier » y conduit.
  useEffect(() => {
    if (edition) allerA(fiche.current);
  }, [edition]);

  async function enregistrer(saisie: { nom: string; telephone: string; lieu: string }) {
    const corps = {
      name: saisie.nom.trim(),
      ...(saisie.telephone.trim() ? { phone: saisie.telephone.trim() } : {}),
      ...(saisie.lieu.trim() ? { location: saisie.lieu.trim() } : {}),
    };
    if (edition) {
      const changements = {
        ...(corps.name !== edition.nom ? { name: corps.name } : {}),
        phone: saisie.telephone.trim() ? saisie.telephone.trim() : null,
        location: saisie.lieu.trim() ? saisie.lieu.trim() : null,
      };
      await ecrire({
        method: "PATCH",
        path: `/customers/${edition.id}`,
        label: `${t("canal.modifier")} : ${edition.nom}`,
        body: changements,
      });
      modifier((l) =>
        l.map((c) =>
          c.id === edition.id
            ? {
                ...c,
                nom: corps.name,
                telephone: saisie.telephone.trim() || undefined,
                lieu: saisie.lieu.trim() || undefined,
              }
            : c,
        ),
      );
    } else {
      await ecrire({
        method: "POST",
        path: "/customers",
        label: `${t("clients.nouveau")} : ${corps.name}`,
        body: corps,
      });
      // L'identifiant définitif viendra de la synchronisation ; la fiche est visible tout de suite.
      modifier((l) =>
        [
          ...l,
          {
            id: crypto.randomUUID(),
            nom: corps.name,
            telephone: saisie.telephone.trim() || undefined,
            lieu: saisie.lieu.trim() || undefined,
          },
        ].sort((x, y) => x.nom.localeCompare(y.nom, "fr")),
      );
    }
    setEdition(null);
  }

  return (
    <div className={peutEcrire ? "page page--panneau" : "page"}>
      <section className="carte">
        <div className="titre-ligne">
          <h1>{t("rub.vente.clients")}</h1>
          {peutEcrire && (
            <Button variant="contour" className="vers-fiche" onClick={() => allerA(fiche.current)}>
              {t("clients.nouveau")}
            </Button>
          )}
        </div>
        <Field
          label={t("clients.recherche.liste")}
          type="search"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
        />
        <Etat
          {...lecture}
          vide={trouves.length === 0}
          messageVide={t("clients.aucun")}
          texteVide={t("clients.vide.texte")}
        >
          <Table
            cartes
            caption={t("clients.liste")}
            colonnes={[t("gaz.client"), t("clients.lieu"), t("gaz.telephone"), ""]}
          >
            {trouves.map((c) => (
              <tr key={c.id}>
                <th scope="row">{c.nom}</th>
                <td>{c.lieu ?? "—"}</td>
                <td>{c.telephone ? <a href={`tel:${c.telephone}`}>{c.telephone}</a> : "—"}</td>
                <td>
                  <div className="ligne-actions">
                    {c.telephone && (
                      <a
                        className="btn btn--contour"
                        href={lienWhatsappPour(c.telephone, "")}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`${t("vente.whatsapp")} ${c.nom}`}
                      >
                        {t("vente.whatsapp")}
                      </a>
                    )}
                    {peutEcrire && (
                      <Button
                        variant="contour"
                        aria-label={`${t("canal.modifier")} ${c.nom}`}
                        onClick={() => setEdition(c)}
                      >
                        {t("canal.modifier")}
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </Table>
        </Etat>
      </section>
      {peutEcrire && (
        <div ref={fiche}>
          <FicheClient
            key={edition?.id ?? "nouveau"}
            client={edition}
            onValider={enregistrer}
            onAnnuler={() => setEdition(null)}
          />
        </div>
      )}
    </div>
  );
}

/** Fiche de création ou de modification : le nom est obligatoire, le reste sert à distinguer et joindre. */
function FicheClient({
  client,
  onValider,
  onAnnuler,
}: Readonly<{
  client: Client | null;
  onValider: (saisie: { nom: string; telephone: string; lieu: string }) => Promise<void>;
  onAnnuler: () => void;
}>) {
  const { t } = useI18n();
  const [nom, setNom] = useState(client?.nom ?? "");
  const [telephone, setTelephone] = useState(client?.telephone ?? "");
  const [lieu, setLieu] = useState(client?.lieu ?? "");
  const telOk = telephoneValide(telephone);
  const valide = nom.trim() !== "" && telOk;
  const titre = client ? `${t("canal.modifier")} ${client.nom}` : t("clients.nouveau");

  const [ok, setOk] = useState(false);
  const [enregistrer, occupe] = useEnvoi(async () => {
    await onValider({ nom, telephone, lieu });
    if (!client) {
      setNom("");
      setTelephone("");
      setLieu("");
      setOk(true);
    }
  });

  function envoyer(event: FormEvent) {
    event.preventDefault();
    if (valide) void enregistrer();
  }

  return (
    <form className="carte" onSubmit={envoyer} aria-label={titre}>
      <h2>{titre}</h2>
      {ok && <output className="bloc">{t("clients.cree")}</output>}
      <Field
        label={t("clients.recherche")}
        maxLength={120}
        value={nom}
        onChange={(e) => {
          setNom(e.target.value);
          setOk(false);
        }}
      />
      <Field
        label={t("gaz.telephone")}
        inputMode="tel"
        value={telephone}
        onChange={(e) => setTelephone(e.target.value)}
      />
      {!telOk && (
        <p role="alert" className="connexion__erreur">
          {t("clients.telephone.invalide")}
        </p>
      )}
      <Field
        label={t("clients.lieu")}
        maxLength={120}
        value={lieu}
        onChange={(e) => setLieu(e.target.value)}
      />
      <div className="ligne-actions">
        <Button type="submit" disabled={!valide || occupe}>
          {t("clients.enregistrer")}
        </Button>
        {client && (
          <Button variant="contour" type="button" onClick={onAnnuler}>
            {t("canal.annuler")}
          </Button>
        )}
      </div>
    </form>
  );
}
