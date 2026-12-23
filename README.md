# JARVIS

Application web de gestion de COCOSAB SARL : gaz, Canal+, Orange Money et MoMo, livraisons, caisses et rapports de la direction.
Slogan : _Votre assistant, partout où vous allez._

C'est une PWA React qui fonctionne sans réseau, complétée par un client Android
.NET MAUI réservé aux livreurs, une API TypeScript (Hono) et une base PostgreSQL.

## Mise en route locale

Prérequis : Git, Node.js 22 (`.nvmrc`), pnpm 10 et Docker Compose v2.
Le [guide complet d'installation, de test et de déploiement](docs/CI-CD.md)
détaille les variables d'environnement, les tests Playwright et la mise en
production.

```bash
pnpm install --frozen-lockfile
cp .env.example .env
docker compose -f docker-compose.dev.yml up -d db
MIGRATIONS_DIR=../../packages/db/migrations pnpm --filter @jarvis/api exec tsx src/migrate.ts
ADMIN_USERNAME=pdg ADMIN_NAME="Admin démonstration" ADMIN_PASSWORD="demo-jarvis" pnpm --filter @jarvis/api initialiser
pnpm dev # API (3000) et web (5173)
```

## Structure

| Dossier                | Contenu                                                |
| ---------------------- | ------------------------------------------------------ |
| `apps/web`             | PWA React (Vite)                                       |
| `apps/api`             | API Hono, tâches planifiées                            |
| `apps/livreur-android` | Client Android .NET MAUI pour les livreurs             |
| `packages/shared`      | Schémas Zod, types, règles de prix et de montants      |
| `packages/db`          | Schéma Drizzle, migrations, données de départ          |
| `infra/`               | Docker, Caddy, scripts de sauvegarde et de déploiement |
| `docs/adr/`            | Décisions d'architecture                               |

Documentation complète de la stack technique : [docs/STACKS.md](docs/STACKS.md).

## Démonstration locale

Pour présenter toutes les fonctionnalités du cahier des charges avec un jeu de données réaliste :

Suivre d'abord les étapes de migration et d'initialisation ci-dessus, puis :

```bash
pnpm dev # dans un terminal
node scripts/preparer-demo.mjs # dans un autre terminal, une fois l'API prête
```

Le script crée, via la vraie API : marques et formats de gaz, réception fournisseur, articles de la boutique, formules et abonnés Canal+ (dont un en retard), ventes comptoir (espèces, OM, MoMo, échange de marque), dépenses justifiées, commandes en ligne en plusieurs états et activation de la caisse « Transaction OM ».

Comptes de démonstration (mot de passe `demo-jarvis`) :

| Identifiant | Profil         | Ce qu'il montre                                          |
| ----------- | -------------- | -------------------------------------------------------- |
| `pdg`       | Administrateur | Tableau de bord, rapports, configuration, comptes        |
| `gerant`    | Gérant         | Vente, caisse, stock, commandes, livraisons              |
| `vendeur`   | Vendeur        | Même portée que le gérant, droits ajustables par l'admin |
| `compta`    | Comptabilité   | Lecture seule : ventes, caisses, stock, rapports, audit  |
| `livreur`   | Livreur        | Uniquement les livraisons du jour                        |

Matrice de conformité au cahier des charges : [docs/RECETTE-CAHIER-DES-CHARGES.md](docs/RECETTE-CAHIER-DES-CHARGES.md).

## Règles

Lire [CONTRIBUTING.md](CONTRIBUTING.md) avant la première pull request. Sécurité : [SECURITY.md](SECURITY.md).

## Dépôt privé, projet fermé

Le dépôt de reprise est privé. **Aucune donnée de COCOSAB, aucun secret et aucune donnée client ne doit jamais entrer dans le dépôt**, même privé. Le code n'est pas sous licence libre : voir [LICENSE](LICENSE).

Guide de contribution et de documentation : [CONTRIBUTING.md](CONTRIBUTING.md),
[docs/STYLE-DOCUMENTATION.md](docs/STYLE-DOCUMENTATION.md).
