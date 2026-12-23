# Installation, CI/CD et mise en production de JARVIS

Ce guide couvre l'application actuellement présente dans ce dépôt : une PWA React,
une API Node/Hono et PostgreSQL. Il décrit le lancement local, les tests,
la préparation d'une démonstration et le déploiement chez un client.

Le dépôt contient aussi une application Android .NET MAUI dédiée au livreur
(connexion + livraisons uniquement). Sa compilation et son test sur téléphone
sont décrits dans la section 4.

## 1. Outils nécessaires

### Développement et test local

| Outil                                                              | Version / usage                                                       |
| ------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Git                                                                | Cloner le dépôt et gérer les branches                                 |
| Node.js                                                            | Version 22, indiquée par `.nvmrc`                                     |
| Corepack + pnpm                                                    | pnpm `10.28.0`, déclaré dans `package.json`                           |
| Docker Desktop (Mac/Windows) ou Docker Engine + Compose v2 (Linux) | PostgreSQL 17 local                                                   |
| Chromium                                                           | Parcours Playwright ; installer le navigateur depuis le workspace Web |
| `curl` et OpenSSL                                                  | Vérifier les services et générer des secrets locaux                   |

L'application Web seule fonctionne avec Node et pnpm. Docker est nécessaire
pour les tests API/PostgreSQL et la recette complète.

### Serveur client

- Serveur Linux LTS administré par le client, Docker Engine et le plugin Compose v2.
- Nom de domaine contrôlé par le client, DNS pointant vers le serveur.
- Ports entrants `80/tcp` et `443/tcp` autorisés ; SSH limité aux administrateurs.
- PostgreSQL reste sur le réseau interne Docker : ne pas publier le port `5432`.
- Accès privé à GitHub Container Registry (GHCR) depuis le serveur.
- Espace disque surveillé pour PostgreSQL et les sauvegardes ; copie de sauvegarde
  périodique conservée hors du serveur.

## 2. Installation et démarrage locaux

Les commandes ci-dessous utilisent Bash (macOS/Linux). Sous Windows, les mêmes
commandes peuvent être exécutées dans WSL2 avec Docker Desktop configuré pour WSL.

### 2.1 Récupérer le dépôt et installer les dépendances

Le dépôt est privé : le compte GitHub doit avoir reçu l'accès avant le clonage.

```bash
git clone https://github.com/JOJO20001/JARVIS.git
cd JARVIS
nvm install                 # installe la version indiquée par .nvmrc (22)
nvm use
corepack enable
corepack prepare pnpm@10.28.0 --activate
pnpm install --frozen-lockfile
```

Si `nvm` n'est pas installé, installer Node.js 22 depuis nodejs.org puis activer
Corepack avec les commandes ci-dessus.

### 2.2 Configurer l'environnement local

```bash
cp .env.example .env
```

Vérifier au minimum les valeurs suivantes dans `.env` :

```dotenv
NODE_ENV=development
PORT=3000
DATABASE_URL=postgres://jarvis:jarvis@localhost:5433/jarvis
SESSION_SECRET=remplacer-par-une-valeur-aleatoire
JARVIS_MFA_ENCRYPTION_KEY=
```

Le port `5433` côté ordinateur est redirigé vers `5432` dans le conteneur
PostgreSQL du fichier `docker-compose.dev.yml`. Générer un secret local avec :

```bash
openssl rand -hex 32
```

Utiliser une valeur différente pour `SESSION_SECRET` et pour
`JARVIS_MFA_ENCRYPTION_KEY`. La clé MFA peut rester vide en développement si le
MFA n'est pas testé. Ne jamais copier un `.env` ou un secret de production dans
Git, un ticket ou un journal de commande.

### 2.3 Démarrer PostgreSQL et appliquer les migrations

```bash
docker compose -f docker-compose.dev.yml up -d db
docker compose -f docker-compose.dev.yml ps

# Les migrations ne sont pas exécutées par le démarrage de l'API.
MIGRATIONS_DIR=../../packages/db/migrations \
  pnpm --filter @jarvis/api exec tsx src/migrate.ts
```

Pour créer un compte d'administration sur une base vide :

```bash
PDG_USERNAME=pdg \
PDG_NAME="Admin démonstration" \
PDG_PASSWORD="demo-jarvis" \
  pnpm --filter @jarvis/api initialiser
```

`initialiser` crée le compte PDG uniquement si aucun utilisateur n'existe déjà.
Pour des tests techniques séparés, les données fictives du seed sont disponibles
avec `SEED_PASSWORD` :

```bash
DATABASE_URL=postgres://jarvis:jarvis@localhost:5433/jarvis \
SEED_PASSWORD="mot-de-passe-local" \
  pnpm --filter @jarvis/db seed
```

Ce seed crée des comptes `pdg.essai`, `gerant.essai` et `livreur.essai` ainsi
qu'un catalogue fictif. Ne pas lancer le seed sur une base client.

### 2.4 Démarrer l'application

Dans un terminal :

```bash
pnpm dev
```

Cela démarre l'API sur `http://localhost:3000` et la PWA sur
`http://localhost:5173`. Vérifier les deux services :

```bash
curl --fail http://localhost:3000/health
curl --fail http://localhost:5173/
```

Le worker planifié se lance séparément si le scénario utilise les notifications
ou rapports automatiques :

```bash
pnpm --filter @jarvis/api worker
```

### 2.5 Préparer les données de démonstration

La démonstration complète utilise une base locale dédiée et le compte initial
`pdg` créé ci-dessus avec le mot de passe `demo-jarvis`. Après le démarrage de
l'API, dans un autre terminal :

```bash
node scripts/preparer-demo.mjs
```

Le script ajoute des données fictives pour les profils `pdg`, `gerant` et
`livreur`, les ventes, stocks, caisses, Canal+, commandes et livraisons. Il est
réexécutable ; ne jamais l'exécuter contre une base client. Les mots de passe
de démonstration sont réservés à la base locale et doivent être changés avant
tout usage réel.

## 3. Vérifications et recette

À la racine du dépôt :

```bash
pnpm test:coverage
pnpm test:integration
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

`pnpm test:integration` doit pointer vers une base PostgreSQL de test dédiée
via `DATABASE_URL`, jamais vers la base de démonstration ou celle du client.

Pour les parcours navigateur desktop et Android simulé par Playwright :

```bash
pnpm --filter @jarvis/web exec playwright install chromium
pnpm test:e2e
```

Le projet Playwright nommé `android` émule un navigateur mobile ; il ne remplace
pas un test d'application native sur un téléphone Android.

Les tests contre une vraie API nécessitent une base vide, isolée des données de
démonstration, et les variables `DATABASE_URL` et `E2E_PASSWORD`. Exemple après
avoir créé une base PostgreSQL `jarvis_e2e` :

```bash
docker compose -f docker-compose.dev.yml exec -T db \
  psql -U jarvis -d postgres -c "CREATE DATABASE jarvis_e2e;"

DATABASE_URL=postgres://jarvis:jarvis@localhost:5433/jarvis_e2e \
E2E_PASSWORD="mot-de-passe-de-test" \
E2E_API_PORT=3001 \
API_PROXY_TARGET=http://localhost:3001 \
  pnpm --filter @jarvis/web exec playwright test -c playwright.real-api.config.ts
```

La préparation de cette suite applique les migrations et insère des comptes et
un catalogue fictifs. Ne lui fournir qu'une base de test jetable.

## 4. Application Android dédiée au livreur

Le dépôt contient un client Android natif .NET MAUI dans
`apps/livreur-android`. Son interface est limitée à la connexion et au parcours
de livraison : consulter la tournée affectée, appeler le client, ouvrir sa
position dans OpenStreetMap, démarrer une livraison, confirmer la remise et
signaler un problème. La remise vérifie le code client, l'encaissement et, pour
les commandes de gaz, la récupération des bouteilles vides. Les changements de
marque des bouteilles rapportées sont transmis à l'API.

Xamarin n'étant plus supporté depuis le **1er mai 2024**, le client utilise
.NET MAUI, son successeur recommandé :

- [Politique de support Xamarin](https://dotnet.microsoft.com/en-us/platform/support/policy/xamarin)
- [Documentation .NET MAUI](https://learn.microsoft.com/dotnet/maui/)

### Prérequis Android

- .NET SDK 10 avec le workload MAUI ;
- Android Studio, Android SDK Platform et Build Tools ;
- Java 21 ;
- un émulateur Android ou un appareil avec le débogage USB activé.

Vérifier le workload et la connexion à l'appareil :

```bash
dotnet workload list
adb devices -l
```

Restaurer et compiler le client :

```bash
dotnet restore apps/livreur-android/JarvisLivreur.csproj
dotnet build apps/livreur-android/JarvisLivreur.csproj -f net10.0-android
```

Dans l'émulateur Android standard, l'adresse de développement préremplie
`http://10.0.2.2:3000` cible l'API lancée sur le poste hôte. Sur un appareil
physique, remplacer cette adresse par l'adresse LAN du poste et vérifier que le
pare-feu autorise la connexion. Le HTTP en clair n'est autorisé qu'en Debug.
Les builds Release exigent HTTPS.

Pour distribuer l'application, configurer la signature Android à partir d'un
keystore géré hors du dépôt, puis générer le paquet avec la configuration
Release. Ne jamais versionner le keystore, ses mots de passe ou des identifiants
de production. Le token de session est stocké avec le stockage sécurisé natif ;
les sauvegardes Android de l'application sont désactivées.

Le client n'intègre aucun écran Admin/Gérant ni secret d'administration. Les
permissions de l'API restent la source d'autorité : masquer un écran dans
l'application ne remplace pas les contrôles serveur. Les tests Playwright du
navigateur mobile ne remplacent pas un test de cette application native sur un
émulateur ou un appareil Android.

## 5. Déploiement client

### 5.1 Préparer le serveur

1. Installer les mises à jour de sécurité de Linux, Docker Engine et le plugin Compose.
2. Configurer le DNS `A`/`AAAA` du domaine client vers le serveur.
3. Autoriser `80/tcp`, `443/tcp` et un accès SSH restreint. Ne pas exposer PostgreSQL.
4. Créer `/opt/jarvis` (ou un autre chemin) avec des permissions limitées au compte
   de déploiement.
5. Créer `/opt/jarvis/.env`, propriétaire du compte de déploiement et mode `600`.

Variables requises pour `docker-compose.prod.yml` :

```dotenv
NODE_ENV=production
POSTGRES_USER=jarvis
POSTGRES_PASSWORD=<secret-aleatoire-hex>
POSTGRES_DB=jarvis
DATABASE_URL=postgres://jarvis:<secret-aleatoire-hex>@db:5432/jarvis
SESSION_SECRET=<secret-aleatoire-hex>
JARVIS_MFA_ENCRYPTION_KEY=<autre-secret-aleatoire-hex>
DOMAIN=jarvis.domaine-client.tld
```

Le mot de passe PostgreSQL doit être identique dans `POSTGRES_PASSWORD` et
`DATABASE_URL`. `DOMAIN` doit correspondre au DNS public ; Caddy obtient et
renouvelle automatiquement le certificat TLS. `SMTP_URL` et `SMTP_FROM` ne
sont nécessaires que si l'envoi de rapports par e-mail est activé.
Les notifications Web Push ne partent que si `VAPID_PUBLIC_KEY`,
`VAPID_PRIVATE_KEY` et `VAPID_SUBJECT` (format `mailto:`) sont renseignés ;
les clés se génèrent une fois avec
`pnpm --filter @jarvis/api exec web-push generate-vapid-keys` et restent
identiques après chaque déploiement (les abonnements des appareils en
dépendent). Le processus de tâches planifiées envoie les notifications en
attente à chaque passage.

### 5.2 Configurer le déploiement GitHub

Les workflows construisent et publient les images dans GHCR ; le déploiement
automatique est désactivé par défaut. Avant de l'activer :

1. Créer les environnements GitHub `develop`, `staging` et `production`.
2. Pour chacun, renseigner les secrets `SSH_HOST`, `SSH_USER`, `SSH_KEY` et
   `SSH_KNOWN_HOSTS`, ainsi que les variables `DEPLOY_PATH` et `BASE_URL`.
3. Réserver `production` à la branche `main` et exiger l'approbation du chef
   de projet et du DevOps ; interdire l'auto-approbation.
4. Vérifier que le serveur peut tirer les images GHCR privées avec les droits
   minimum nécessaires.
5. S'assurer que la CI et le build Docker sont verts sur les branches cibles.
6. Passer la variable du dépôt `DEPLOY_ENABLED` à `true` seulement après ces
   vérifications.

Le workflow `deploy.yml` copie `docker-compose.prod.yml`, `deploy.sh` et
`backup.sh` dans `DEPLOY_PATH`. Le script de déploiement tire l'image, sauvegarde
la base si elle existe déjà, applique les migrations, redémarre les services,
vérifie `/health` et tente un retour à la version précédente en cas d'échec.
La première mise en production doit se faire avec une base client vide et
validée.

### 5.3 Créer le premier compte PDG

Après le premier déploiement réussi, les migrations sont appliquées mais aucun
compte PDG n'est créé automatiquement. Créer le premier compte une seule fois
avec la commande d'initialisation incluse dans l'image API :

```bash
cd /opt/jarvis
read -r -s -p "Mot de passe initial du PDG : " PDG_PASSWORD
echo
TAG="$(cat .current-tag)" REGISTRY_OWNER="JOJO20001" \
  docker compose -f docker-compose.prod.yml run --rm \
  -e PDG_USERNAME="pdg" \
  -e PDG_NAME="Direction" \
  -e PDG_PASSWORD="$PDG_PASSWORD" \
  api node dist/initialiser.js
unset PDG_PASSWORD
```

Choisir un mot de passe unique et le transmettre par un canal sûr ; ne pas
conserver `demo-jarvis` en production. La commande est sans effet sur la
création de comptes si la base contient déjà un utilisateur. Activer ensuite
le MFA du PDG depuis l'application et conserver la clé
`JARVIS_MFA_ENCRYPTION_KEY` pour pouvoir déchiffrer les secrets MFA existants.

### 5.4 Sauvegarde, surveillance et retour arrière

- Programmer `backup.sh` chaque nuit et transférer régulièrement une copie hors site.
- Pour lancer le script depuis le serveur, fournir le tag courant et le propriétaire
  GHCR, par exemple `TAG="$(cat .current-tag)" REGISTRY_OWNER="JOJO20001" ./backup.sh`.
- Exemple de planification cron quotidienne à 02:00 :
  `0 2 * * * cd /opt/jarvis && TAG="$(cat .current-tag)" REGISTRY_OWNER="JOJO20001" ./backup.sh`.
- Vérifier `/health`, les journaux Docker et l'espace disque après chaque déploiement.
- Diagnostic : `docker compose -f docker-compose.prod.yml ps` puis
  `docker compose -f docker-compose.prod.yml logs --tail=100 api web worker db`.
- Tester périodiquement une restauration dans une base isolée avec
  `infra/scripts/restore-test.sh` ; ne jamais restaurer directement sur la base client.
- Conserver une procédure de retour arrière et documenter les personnes autorisées.

Le déploiement n'est pas considéré prêt pour un client tant qu'un test réel du
DNS/TLS, des sauvegardes/restaurations, du compte PDG et des parcours métier
n'a pas été validé avec le responsable client.

## 6. Chaîne CI/CD GitHub

Sur une Pull Request, `.github/workflows/ci.yml` exécute les vérifications
Biome, TypeScript, tests avec couverture, tests d'intégration PostgreSQL et
Playwright. Les workflows de sécurité contrôlent les dépendances, les images,
la configuration et les secrets. Les images sont publiées dans GHCR sur les
branches `develop`, `staging`, `main` et les tags de version.

Le flux attendu est `branche de travail → develop → staging → main`. Tester
chaque environnement avant la fusion suivante ; réserver `main` à la production.
Les détails de configuration du dépôt, des règles de branche et de SonarCloud
sont dans [GITHUB-SETUP.md](GITHUB-SETUP.md).

## 7. Règles de sécurité

- Aucun `.env`, dump SQL, document client ou secret dans Git.
- Utiliser des comptes et données fictifs pour les tests et présentations.
- Ne pas publier les ports internes de l'API ou de PostgreSQL sur Internet.
- Ne pas contourner une migration, une approbation de production ou une sauvegarde.
- Les messages de commit et de Pull Request doivent respecter `CONTRIBUTING.md`.
  - on vas passer au profil comptabilité, ici l'utilisateur devra pouvoir juste voir CocoPilot et Coco Rapport,

  aussi coco rapport n'auras pas juste:
  Statistiques clients
  Journal de caisse
  X de caisse
  Situation gaz
  Exports

il faufra aussi ajouter Statistiques generales . il y au ra a l'interieur tout les graphiques, qui contiennent les statistiques de ventes et autres, tout dois etre present , le dash board dois etre moderne et resposive. le detail ici compte et l'information est important , travail et pernse en tant que ingenieur senior en data pour la conception de ce dashboard. tu a catre verte pour les modifications sur le profil comptabilité

aussi

Au niveau des Statistiques clients, Journal de caisse, X de caisse il doit y avoir une
barre de recherche pour les filtres par client par articles ; par période ; et tout autre chose qui te sera neccessaire
