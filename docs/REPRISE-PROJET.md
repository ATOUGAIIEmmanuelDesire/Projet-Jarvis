# Reprise du projet JARVIS / COCOSAB

Etat de l'analyse : 13 decembre 2026. Document de decision, pas une validation
fonctionnelle par COCOSAB. Les etapes techniques de reprise Git sont
decrites ci-dessous ; leur avancement est a verifier dans le depot cible.

## Sources et priorite

- `Projet Entrepreneuriat/Cahier des charges v1.1 ...docx` : reference
  fonctionnelle de travail ; il remplace explicitement la v1.0.
- Entretiens gerant et proprietaire : besoins observes ; prix, echanges de
  marques, TVA, nom officiel et autres hypotheses restent a valider.
- MCD, schema de BD et maquette : propositions de conception, non preuves
  d'implementation ni d'acceptation terrain.
- Plan de travail `.xlsx` (73 taches), `JARVIS_jira_import.csv` (344 tickets :
  15 epics, 88 tasks, 241 sub-tasks) : inventaires a rapprocher du code, pas
  un backlog a importer tel quel. Le plan marque les taches "A faire" et le
  CSV marque 304 tickets "To Do", y compris du travail deja present.
- Cahier v1.0 `.docx` / `.pdf` : historique seulement. Le document KAYY Drive
  concerne un autre projet, donc hors perimetre JARVIS.
- `jarvis_creation_bd.sql` et `jarvis_donnees_test.sql` : artefacts de
  conception/test a comparer au schema Drizzle ; ne pas publier sans audit
  des donnees et des droits.

## Exigences retenues de la v1.1

1. Saisie rapide, fonctionnement hors ligne et synchronisation sans doublon
   ni perte silencieuse ; gaz et autres articles independants.
2. Stock plein/vide par marque et format, echanges intermarques, reception
   avec piece justificative, comptage du soir et inventaire hebdomadaire.
3. Six caisses configurables, dont deux en veille ; soldes calcules, cloture
   et tracabilite des corrections.
4. Comptoir, Canal+, vitrine/commande sans compte et livraison ; paiement
   mobile confirme manuellement, sans passerelle ni SMS payants.
5. Rapports quotidiens (clients, journal, X de caisse, situation gaz),
   exports CSV/Excel ; Sage optionnel, seulement apres validation du format.
6. Droits PDG, gerant, caissier et livreur ; application en francais et en
   anglais, sauvegardes et audit. Demarrage a neuf, sans import historique.

## Etat du code observe

| Source                                                                         | Garder                                                                               | Adapter / verifier                                                                                                       | Ne pas reprendre tel quel                                                                                                                                                                                            |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Depot local `jarvis`                                                           | Historique Git, API Hono, migrations Drizzle, contrats partages, PWA et tests        | Valider hors-ligne de bout en bout, migrations sur base reelle, sauvegardes/restauration, droits, livraison, deploiement | Ancienne URL `origin`, parametrages du precedent proprietaire GitHub, et anciennes hypotheses v1.0                                                                                                                   |
| Branches `origin/feat/kora-*`                                                  | Travail de design et correctifs dans six commits fonctionnels sur `feat/kora-caisse` | Comparer a `develop` puis integrer par revue et tests                                                                    | Fusion automatique ou remplacement de `develop`                                                                                                                                                                      |
| Frontend collaborateur `ATOUGAIIEmmanuelDesire/Projet-Jarvis-cocosab-frontend` | Ideas de composants, decoupage par domaines et contributions attribuees              | Adapter selectivement aux contrats API et au design valide, avec accord du collaborateur sur la reutilisation            | Copie integrale : login affiche les identifiants dans la console, ecrans ventes/stocks avec tableaux vides, API `/ventes` et `/produits` au lieu de `/sales` et `/stock`, roles differents ; aucune licence affichee |
| Dossier `Projet Entrepreneuriat/`                                              | Conserver localement comme sources de travail                                        | Verifier confidentialite, droits et donnees avant partage                                                                | Ajouter en bloc dans un depot public                                                                                                                                                                                 |

Le depot local suit `feat/G12-1-taches-planifiees`, avance d'un commit sur
`origin/develop` (`ff4e67e`), avec une modification non commitee de
`apps/api/src/jobs/rules.ts`. Les branches distantes sont des references
locales historiques, non la preuve d'un serveur encore accessible.
`origin/main` et `origin/develop` divergent : ne pas pousser toutes les
branches sans choisir leur destination et leur role.

Le frontend collaborateur est public, avec un seul commit initial
(`cc396c14`) et sans tests visibles. Le depot local comporte 170 fichiers
sources web suivis et 105 fichiers sources API suivis ; l'API a passe
201 tests unitaires dans la session precedente. Ces chiffres ne prouvent
ni la recette metier ni le deploiement. Les tests d'integration,
les scenarios web/API et la restauration de sauvegarde restent a executer.

## Proposition Jira (avant creation)

Creer un **nouveau site Atlassian**, distinct de `agro4.atlassian.net`,
puis un projet logiciel JARVIS sur ce site. Les outils disponibles ne
permettent pas d'ouvrir un nouveau site Atlassian : sa creation et
l'autorisation de l'acces Jira sont des prerequis. Voir
`docs/JIRA-PREPARATION.md` pour le brouillon des epics et des premiers
tickets. Conserver les 13 groupes
du plan comme base d'epics, mais dedoublonner les 344 lignes du CSV,
reconcilier chaque tache avec une preuve (commit, test, demonstration),
et classer en **fait verifie**, **a terminer**, **a valider avec COCOSAB**
ou **hors perimetre**. Ne pas importer les statuts "Done"/"To Do"
aveuglement. Proposer des lots : socle et securite ; operation magasin ;
services et rapports ; commande/livraison ; recette et mise en service.
Pour chaque ticket restant : source, responsable, dependances,
criteres d'acceptation observables et niveau de preuve.

Priorites initiales de verification : connexion/droits et identifiants,
vente et stock hors ligne, pieces fournisseurs, cloture, commandes
reservees/livrees, tests API reelle, sauvegarde/restauration.

## Proposition Git (avant creation)

Le depot cible est `https://github.com/JOJO20001/JARVIS.git` (prive,
administrable avec le compte `JOJO20001`). Il contient deja un premier
commit sur `main` : il faut le conserver et joindre les historiques sans
force push.

1. Sauvegarder le depot local (bundle + verification) avant de modifier
   `origin`. Auditer tout l'historique pour secrets et donnees sensibles,
   pas uniquement le dernier commit.
2. Faire confirmer le proprietaire GitHub, le nom, la visibilite et les
   droits de contribution/licence. Un depot **prive au depart** evite de
   publier par erreur des donnees ou du code tiers, sous reserve des
   fonctionnalites GitHub disponibles sur l'offre retenue.
3. Creer un depot vide, transferer les branches retenues explicitement :
   `main`, `develop`, `staging`, la branche de travail et les branches
   Kora si utiles. Garder une archive de toutes les references historiques
   avant d'ecarter des branches Dependabot ou anciennes branches de release.
4. Mettre en place les acces de l'equipe, les protections, la CI, les
   secrets et les environnements de deploiement ; verifier les workflows.
   Rien de cela n'est restaure par un simple push Git.
5. Integrer les apports du collaborateur par revue (et attribution de la
   contribution), sans remplacer le frontend existant par son squelette.

## Arbitrages avant execution

- Confirmer avec COCOSAB les 14 points ouverts de la v1.1, en particulier
  prix et marge des echanges, TVA/Sage, nom legal, agrements, droits sur le
  code et les donnees, et referent cote client.
- Confirmer l'organisation ou compte GitHub proprietaire, le nom et la
  visibilite du nouveau depot, et les droits d'usage du frontend collaborateur.
  Le depot `JOJO20001/JARVIS` est confirme comme cible privee.
- Creer le nouveau site Atlassian et confirmer la cle et le mode de gestion
  du futur projet Jira ainsi que
  les personnes pouvant voir les specifications et documents du client.

Ne rien supprimer des depots ni des documents avant ces arbitrages.
