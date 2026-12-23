# Nouveau Jira JARVIS : preparation avant creation

Le client demande un **nouveau site Atlassian**, pas un projet sur
`agro4.atlassian.net`. Ce document est un brouillon de backlog, non un
import et non une preuve de livraison. Site, URL, acces et cle restent
a fixer apres creation du site.

## Structure

- Projet logiciel `JARVIS` (cle proposee : `JARV`) ; acces limites
  aux personnes autorisees a voir les informations de COCOSAB.
- Epics : G1 socle/deploiement, G2 donnees/journal, G3 auth/securite,/
  G4 hors ligne/PWA, G5 gaz/stock, G6 ventes/articles, G7 caisses,
  G8 livraison, G9 boutique, G10 Canal+/mobile money, G11 rapports,
  G12 automatisations, G13 configuration/mise en service.
- Statuts de travail proposes : `A qualifier` -> `A faire` ->
  `En cours` -> `En revue` -> `En recette` -> `Termine` ;
  un statut `Bloque` peut signaler une validation client manquante.
  La correspondance avec les statuts du nouveau Jira sera verifiee.
- Etiquettes de rapprochement : `source-v1.1`, `source-plan-Gx-y`,
  `code-existant`, `validation-client`, `recette-requise`.
- Chaque ticket contient la source, le responsable confirme, les
  dependances, une preuve de code/test et un critere de recette.
  Pas de dates artificielles ni d'affectation automatique.

## Premiers tickets a qualifier (proposition)

| Ref.       | Epic  | Travail et critere de recette                                                                                                                                       | Etat initial                   |
| ---------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| REPRISE-1  | G1    | Verifier l'historique, la CI et les droits du nouveau depot ; une PR de test execute les verifications attendues et les limites de l'offre privee sont documentees. | Code existant, recette requise |
| REPRISE-2  | G1    | Executer une sauvegarde puis une restauration en environnement isole ; les donnees tests sont retrouvees.                                                           | A verifier                     |
| REPRISE-3  | G3    | Tester les droits PDG, gerant, caissier, livreur contre l'API reelle ; acces interdits refuses.                                                                     | Code existant, recette requise |
| REPRISE-4  | G4    | Creer une vente et un mouvement de caisse sans reseau ; reconnexion sans doublon et sans perte, avec affichage des conflits.                                        | Code existant, recette requise |
| REPRISE-5  | G5    | Receptionner des pleines et rendre des vides, avec piece fournisseur ; sans piece, aucun mouvement de stock n'est valide.                                           | Code existant, recette requise |
| REPRISE-6  | G6/G7 | Vendre, annuler avec justificatif et cloturer ; journal, stock et caisse concordent apres chaque operation.                                                         | Code existant, recette requise |
| REPRISE-7  | G8/G9 | Commander sans compte, reserver puis livrer ou annuler ; la reservation et le stock disponibles sont coherents.                                                     | Code existant, recette requise |
| REPRISE-8  | G11   | Generer les quatre etats du soir ; totaux et marges concordent avec des ecritures de test controlees.                                                               | Code existant, recette requise |
| REPRISE-9  | G12   | Faire echouer puis reprendre une tache planifiee sans double notification ni perte ; inspecter le commit local `ff4e67e`.                                           | En cours sur branche           |
| REPRISE-10 | G13   | Valider sur telephone Android et connexion lente les parcours du gerant ; consigner les ecarts et former les utilisateurs.                                          | A faire                        |
| REPRISE-11 | G13   | Fixer avec COCOSAB les 14 arbitrages de la v1.1 (notamment TVA, Sage, prix, agrements et droits sur le code).                                                       | Bloque par validation client   |
| REPRISE-12 | G13   | Documenter les modules modifies, leurs exports JSDoc et les routes de l'API selon `STYLE-DOCUMENTATION.md`.                                                         | Guide en revue                 |

Le fichier `JARVIS_jira_import.csv` (344 lignes) et le plan (73 taches)
servent de sources de rapprochement, **pas d'import automatique** :
leurs statuts ne correspondent pas a l'etat constate dans le code.
Les tickets "Done" du cadrage ne sont pas recrees comme travail a faire.
Le cahier des charges v1.1 prime sur la v1.0 en cas de conflit.

## Prealables a la saisie dans Jira

1. Creer le site Atlassian distinct et en fournir l'URL ; autoriser
   la connexion de l'integration a ce nouveau site.
2. Confirmer nom/cle du projet, visibilite et membres autorises.
3. Valider les epics, les statuts et la grille de recette avec le
   responsable du projet ; creer ensuite les tickets par lots, en
   rapprochant les references Gx-y du code et des tests.
