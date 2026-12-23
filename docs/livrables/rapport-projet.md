# JARVIS — Rapport de projet

> **Brouillon de travail — état au 14 décembre 2026.** Ce document ne vaut ni
> recette client ni procès-verbal de mise en production. Les sections entre
> crochets sont à compléter par l'équipe avant remise.

## Identification

- Organisation cliente : COCOSAB SARL
- Projet : JARVIS
- Période planifiée : du 12 octobre au 18 décembre 2026
- Équipe : [noms et rôles à confirmer]
- Référent client : [nom à confirmer]
- Version du rapport : brouillon du 14 décembre 2026

## Résumé

JARVIS vise à remplacer les suivis papier et les dépendances quotidiennes à
Sage par une application de gestion installable, utilisable hors ligne et
adaptée aux opérations de COCOSAB : ventes, stock de gaz, caisse, clôture,
commandes, services et rapports.

Le dépôt contient une application web React/TypeScript, une API Hono, des
contrats partagés et un schéma PostgreSQL géré par migrations. Les écritures
essentielles sont mises en file sur l'appareil avec une clé d'idempotence,
puis synchronisées à la reconnexion. Les tests de cette session ont utilisé
un cluster PostgreSQL 18.3 jetable, séparé du serveur local existant, pour
valider migrations, API réelle et restauration logique. Cela ne valide pas
encore une sauvegarde chiffrée/hors site ni le déploiement de production.

## Besoin et périmètre

Les priorités du périmètre v1.1 sont :

1. Authentifier les profils PDG, gérant, caissier et livreur et appliquer leurs
   permissions.
2. Enregistrer ventes et mouvements hors ligne sans perte silencieuse ni
   doublon à la reconnexion.
3. Suivre les bouteilles pleines et vides par marque/format, les réceptions,
   les inventaires et les écarts.
4. Suivre les caisses, dépenses, transferts et clôtures.
5. Rendre les opérations auditables et préparer les rapports quotidiens.
6. Sauvegarder les données et rendre l'application exploitable en production.

Les règles de prix, certaines hypothèses de gestion, les formats d'export Sage
et l'acceptation finale doivent être confirmés avec COCOSAB.

## Réalisation technique

- **Web/PWA :** React, TypeScript, Vite, service worker et interface française/
  anglaise.
- **API :** Hono/TypeScript avec validation de contrats et règles métier
  centralisées.
- **Données :** PostgreSQL et migrations Drizzle.
- **Mode hors ligne :** cache de lectures, IndexedDB/Dexie, file d'attente
  ordonnée, clés d'idempotence stables, rejeu et écran de conflits.
- **Sécurité ajoutée :** verrouillage temporaire après cinq échecs de connexion,
  MFA TOTP pour le PDG et appareils de confiance à durée limitée.
- **Déploiement préparé :** images Docker, workflow CI/CD, sauvegarde avant
  migration et contrôle de santé avec retour arrière applicatif.

## Vérifications réalisées

| Vérification            | Résultat                                                                                                    | Portée                                                 |
| ----------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| Tests API               | 209 tests passent ; typecheck API passe                                                                     | Tests automatisés locaux                               |
| Playwright ciblé        | 22 tests passent : 11 desktop Chromium et 11 émulation Android                                              | API simulée ; pas un appareil physique                 |
| Parcours couverts       | Connexion/navigation, vente hors ligne et rejeu, stock/réception, caisse/clôture, accès PDG/gérant/caissier | E2E navigateur                                         |
| Sécurité                | Matrice 4 profils, lockout/MFA et UI testés ; scénarios réels de droits passés                              | Pas de pentest ni de validation Caddy en production    |
| PostgreSQL réel         | 14 tests d'intégration API/DB et 6 E2E API réelle passent sur PostgreSQL 18.3                               | Cluster local jetable ; pas une base COCOSAB           |
| Sauvegarde/restauration | Dump local vérifié ; 39 tables restaurées, comptages source/cible identiques                                | Non chiffré, non distant, sans planification nocturne  |
| Production              | Non déployée                                                                                                | Domaine, serveur et secrets de déploiement non fournis |

Les tests Playwright utilisent `VITE_API_MOCK=1`. Ils ne prouvent donc pas que
les données ont été écrites dans PostgreSQL ni que le déploiement est prêt.

## Sauvegarde, sécurité et exploitation

`infra/scripts/backup.sh` produit maintenant un dump compressé depuis
`DATABASE_URL` ou Docker Compose et conserve les quatorze derniers fichiers
locaux. Le test de restauration isolée est passé et `JARVIS-109` est terminé.
Le dump n'est toutefois ni chiffré ni copié hors serveur, et aucune
planification nocturne n'est configurée ; `JARVIS-21` reste ouvert.

Le workflow de déploiement et les scripts existent, mais le déploiement est
désactivé par défaut et aucun environnement de production n'a été fourni.
Ne pas activer le déploiement avant la configuration des secrets, des
approbateurs, du domaine, des sauvegardes et du plan de retour arrière.

## Risques et travaux restants

1. Choisir et configurer un mécanisme de chiffrement et une destination distante
   de sauvegarde, puis planifier et surveiller les exécutions nocturnes.
2. Répéter le test de restauration avec le format chiffré et la destination
   réellement configurés.
3. Obtenir la configuration d'un environnement de recette/production et
   exécuter un déploiement contrôlé avec approbation et vérification de santé.
4. Effectuer les essais sur un appareil Android physique et faire valider les
   scénarios par le client.
5. Confirmer les arbitrages métier ouverts, les noms de l'équipe, le référent
   client et le format final des livrables.

## Rétroplanning de finition proposé

| Date        | Action proposée                                                      | Preuve attendue                                        |
| ----------- | -------------------------------------------------------------------- | ------------------------------------------------------ |
| 14 décembre | Tests locaux, API réelle sur base jetable et restauration d'essai    | 14 tests d'intégration, 6 E2E et 39 tables restaurées  |
| 15 décembre | Choix de la destination/chiffrement et revue des anomalies restantes | Configuration validée ; aucune donnée secrète au dépôt |
| 16 décembre | Configuration recette et décision de mise en production              | Checklist signée ; aucun déploiement sans approbation  |
| 17 décembre | Répétition générale, corrections de présentation et plan de secours  | Durée mesurée et répétition consignée                  |
| 18 décembre | Soutenance et livraison selon validation de COCOSAB                  | Procès-verbal et version remise                        |

Ce calendrier est une proposition, pas une preuve que ces opérations ont été
réalisées.

## Conclusion provisoire

Le socle applicatif et les parcours prioritaires sont présents et vérifiés
localement avec des tests automatisés, y compris contre un PostgreSQL jetable.
La livraison ne peut toutefois pas être qualifiée de production-ready avant
une sauvegarde chiffrée/hors site planifiée, la configuration de production,
les essais sur appareil et l'acceptation par COCOSAB.

## Validation à obtenir

- Référent COCOSAB : ____________________ Date : __________
- Responsable technique : _______________ Date : __________
- Responsable déploiement : _____________ Date : __________
