# Documentation des technologies utilisées (stack technique)

Ce document liste toutes les technologies du projet JARVIS / COCOSAB, leur version et surtout **pourquoi et où elles sont utilisées**.

## Vue d'ensemble

```
┌────────────────────────────────────────────────────────────┐
│  apps/web — PWA React (Vite, TypeScript)                   │
│  Fonctionne hors ligne (IndexedDB + service worker)        │
└──────────────────────┬─────────────────────────────────────┘
                       │ HTTP/JSON validé par Zod, Bearer token
┌──────────────────────┴─────────────────────────────────────┐
│  apps/api — API Hono (Node.js) + processus worker          │
│  Authentification, droits fins, tâches planifiées, e-mails │
└──────────────────────┬─────────────────────────────────────┘
                       │ Drizzle ORM
┌──────────────────────┴─────────────────────────────────────┐
│  PostgreSQL 17 — migrations SQL versionnées                │
└────────────────────────────────────────────────────────────┘
```

## 1. Frontend — `apps/web` (la PWA)

| Technologie                                     | Version | Utilisation                                                                                                                          |
| ----------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| **React**                                       | 19      | Construction de toute l'interface (composants, état local, hooks).                                                                   |
| **React Router**                                | 7       | Routage des pages : volets métier (`/vente/…`, `/caisse/…`, `/livre/…`…), garde des routes par profil et droits (`pages/Garde.tsx`). |
| **Vite**                                        | 7       | Serveur de développement et build de production rapides ; proxy `/api` vers l'API en développement.                                  |
| **@vitejs/plugin-react**                        | 5       | Compilation JSX/TSX et rechargement à chaud React.                                                                                   |
| **TypeScript**                                  | 5.6+    | Typage strict de tout le code (partagé avec l'API).                                                                                  |
| **vite-plugin-pwa**                             | 2       | Transforme l'application en PWA installable : manifeste, service worker, précache des assets.                                        |
| **workbox-window**                              | 7       | Enregistrement du service worker côté navigateur (`registerSW`).                                                                     |
| **Dexie**                                       | 4       | Accès à IndexedDB : file d'attente hors ligne (`outbox`) des ventes/dépenses saisies sans réseau, re-synchronisées ensuite.          |
| **Zod**                                         | 4       | Validation des réponses de l'API à la réception : une réponse malformée est rejetée plutôt qu'affichée.                              |
| **@fontsource-variable (Inter, Space Grotesk)** | 5       | Polices auto-hébergées (sous-ensemble latin) : aucun appel vers un CDN externe, lisible hors ligne.                                  |
| **fake-indexeddb** (dev)                        | 6       | Simule IndexedDB dans les tests unitaires Node/jsdom.                                                                                |
| **jsdom** (dev)                                 | 31      | DOM simulé pour les tests de composants.                                                                                             |

Choix notables sans dépendance :

- **PDF des reçus hors ligne** (`vente/pdf.ts`) : générateur PDF minimal écrit à la main (Helvetica), pour rester léger sur les téléphones d'entrée de gamme.
- **Exports CSV** (`rapport/export.ts`) : CSV séparateur `;` compatible Excel, avec BOM UTF-8, sans librairie.
- **Envoi WhatsApp** : liens `wa.me` préremplis — pas d'API SMS payante (choix du cahier des charges).

## 2. Backend — `apps/api` (l'API et le worker)

| Technologie           | Version        | Utilisation                                                                                              |
| --------------------- | -------------- | -------------------------------------------------------------------------------------------------------- |
| **Node.js**           | 22+ (`.nvmrc`) | Runtime du serveur.                                                                                      |
| **Hono**              | 4              | Framework HTTP léger : routes REST (`/api/v1/…`), middlewares d'authentification et de droits.           |
| **@hono/node-server** | 1              | Adaptateur qui sert l'application Hono sur Node.                                                         |
| **drizzle-orm**       | 0.45           | ORM typé : requêtes SQL, transactions, schéma partagé dans `packages/db`.                                |
| **pg**                | 8              | Pilote PostgreSQL Node utilisé par Drizzle.                                                              |
| **Zod**               | 4              | Validation de chaque corps de requête (`parseJson`) : une entrée invalide est refusée en 422.            |
| **nodemailer**        | 10             | Envoi des rapports journaliers par e-mail (configurable, désactivé sans SMTP).                           |
| **tsx** (dev)         | 4              | Exécution TypeScript directe avec rechargement (`pnpm dev`).                                             |
| **tsup**              | 8              | Build de production : un seul fichier bundle autonome (`dist/server.js`) pour une image Docker minimale. |

Sécurité implémentée avec `node:crypto` (aucune dépendance externe) :

- **scrypt** — hachage des mots de passe avec sel aléatoire (`packages/db/src/password.ts`).
- **sha256** — seuls les hachés des jetons de session sont stockés en base.
- **TOTP maison** (`auth/mfa-crypto.ts`) — second facteur compatible applications d'authentification, secret chiffré AES au repos, appareils de confiance.
- **Idempotency-Key** — chaque écriture peut être rejouée sans doublon (essentiel pour la synchronisation hors ligne).

Le **worker** (`src/worker.ts`) est un second processus qui reprend le même code et la même base pour exécuter les tâches planifiées (rappels Canal+, rapports, envois d'e-mails) avec file d'attente en base et reprise sur erreur.

## 3. Base de données — `packages/db`

| Technologie        | Version | Utilisation                                                                                                                       |
| ------------------ | ------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **PostgreSQL**     | 17      | Base de production et d'intégration (image `postgres:17-alpine`).                                                                 |
| **drizzle-kit**    | 0.31    | Génération des migrations SQL versionnées (`migrations/0000…0019`), appliquées au démarrage.                                      |
| **PGlite** (tests) | 0.6     | Vrai PostgreSQL en mémoire (WASM) pour les tests unitaires de l'API : les triggers et contraintes réels sont testés sans serveur. |

Le schéma couvre : comptes et rôles, sessions, droits par compte (`user_permissions`), ventes, stock par journal, caisses et écritures, Canal+, Orange Money/MoMo, commandes et livraisons, audit, notifications, tâches planifiées, clés d'idempotence.

## 4. Code partagé — `packages/shared`

| Technologie          | Utilisation                                                                                                         |
| -------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **Zod**              | Contrats uniques entre web et API : un même schéma valide la requête côté serveur et la réponse côté client.        |
| **Types TypeScript** | Profils (`pdg`/`gerant`/`livreur`), permissions fines, règles métier (prix, arrondis FCFA, annulations, échéances). |

## 5. Tests et qualité

| Technologie                      | Utilisation                                                                                                                                  |
| -------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| **Vitest** 4                     | Tests unitaires web, API, shared et db ; exécution en parallèle.                                                                             |
| **@vitest/coverage-v8**          | Couverture de code avec seuils imposés (API : 90 % lignes/fonctions, 75 % branches).                                                         |
| **Testing Library + user-event** | Tests de composants React par le comportement utilisateur (clics, clavier, rôles accessibles).                                               |
| **Playwright**                   | Tests end-to-end du build réel, sur deux profils : desktop Chrome et Android (Pixel 7), y compris les scénarios hors ligne (service worker). |
| **Tests d'intégration**          | Vitest contre un vrai PostgreSQL (`vitest.integration.config.ts`), lancés en CI avec un service postgres.                                    |

## 6. Outillage du monorepo

| Technologie                   | Version | Utilisation                                                                                 |
| ----------------------------- | ------- | ------------------------------------------------------------------------------------------- |
| **pnpm**                      | 10      | Gestionnaire de paquets avec workspaces (`apps/*`, `packages/*`) ; lockfile unique.         |
| **Turborepo**                 | 2       | Orchestration et cache des tâches (`build`, `typecheck`, `test`…) sur les 4 paquets.        |
| **Biome**                     | 2       | Linter et formateur uniques (remplace ESLint + Prettier) pour TS, TSX, JSON, CSS, Markdown. |
| **husky + lint-staged**       | 9 / 15  | Hook de pre-commit : Biome appliqué aux fichiers modifiés.                                  |
| **commitlint (conventional)** | 19      | Format imposé des messages de commit.                                                       |

## 7. Infrastructure et déploiement

| Technologie        | Utilisation                                                                                                                                                                                                                                          |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Docker**         | Images multi-stage allégées : l'API est un bundle Node autonome (utilisateur non-root, npm retiré de l'image) ; le web est un site statique.                                                                                                         |
| **Caddy** 2        | Reverse proxy de production : HTTPS automatique, en-têtes de sécurité (HSTS, CSP…), compression, cache immutable des assets, passthrough `/api` vers l'API. Recompilé dans le Dockerfile pour appliquer les correctifs CVE avant l'image officielle. |
| **docker-compose** | `docker-compose.dev.yml` (PostgreSQL de développement) et `docker-compose.prod.yml` (production).                                                                                                                                                    |
| **GitHub Actions** | `ci.yml` (lint, typecheck, tests + couverture, build), `integration` (postgres en service), `docker.yml`, `deploy.yml`, `release.yml`, `security.yml`, `codeql.yml` (analyse statique hebdomadaire, refus des alertes hautes/critiques).             |
| **Scripts infra**  | `infra/scripts/backup.sh`, `restore-test.sh`, `deploy.sh` : sauvegarde, test de restauration et déploiement.                                                                                                                                         |
| **pnpm overrides** | Correctifs de sécurité imposés aux dépendances transitives (ex. `cross-spawn`).                                                                                                                                                                      |

## 8. Architecture fonctionnelle (résultat de ces choix)

- **Offline-first** : les ventes et écritures saisies sans réseau attendent dans IndexedDB puis sont rejouées sur l'API avec clés d'idempotence — aucun doublon, aucun enregistrement perdu.
- **Autorisation à deux niveaux** : 3 profils métier (Admin/PDG, Gérant, Livreur) + exceptions fines par compte (`user_permissions`), vérifiées côté serveur sur chaque route et chaque rejeu hors ligne. Voir `packages/shared/src/permission-policy.ts`.
- **Traçabilité** : journal d'audit en base pour chaque action sensible (corrections, comptes, réglages).
- **Décisions d'architecture documentées** : voir `docs/adr/` (ADR 0001 à 0009).

## Pour aller plus loin

| Document                                            | Contenu                                  |
| --------------------------------------------------- | ---------------------------------------- |
| [README.md](../README.md)                           | Mise en route rapide                     |
| [CONTRIBUTING.md](../CONTRIBUTING.md)               | Règles de contribution                   |
| [docs/adr/](adr/)                                   | Décisions d'architecture détaillées      |
| [docs/CI-CD.md](CI-CD.md)                           | Pipeline d'intégration et de déploiement |
| [infra/docker/README.md](../infra/docker/README.md) | Images et déploiement Docker             |
