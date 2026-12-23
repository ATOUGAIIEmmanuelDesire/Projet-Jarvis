# Mise en place GitHub (propriétaire du dépôt)

## 0. État de la reprise

Le dépôt cible `JOJO20001/JARVIS` existe et est **privé**. L'ADR 0009
remplace l'ancienne décision de dépôt public (ADR 0002).
Le compte `JOJO20001` en est le seul collaborateur vérifié à ce stade.
Activer la double authentification et décider des futurs accès avec l'équipe.
Avant de publier des branches, archiver l'historique et contrôler les secrets.

## 1. Premier envoi du code

La reprise ne repart **pas** de `git init` : le dépôt local contient déjà
l'historique, et le dépôt cible possède son propre commit initial sur
`main`. Ne pas utiliser `git push --force` ni `git push --mirror`.
Conserver les deux historiques par un commit de jonction, puis pousser
explicitement les seules branches retenues (`main`, `develop`, `staging`,
la branche de travail et les branches Kora utiles). Ne jamais ajouter
`Projet Entrepreneuriat/` en bloc. Vérifier `git ls-remote` après le push.

## 2. Droits de l'équipe

| Personne       | Rôle sur le dépôt   | Pourquoi                             |
| -------------- | ------------------- | ------------------------------------ |
| Chef de projet | Admin               | Réglages, relecture                  |
| DevOps         | Admin               | Déploiement, secrets, environnements |
| Data           | Write               | Base de données, rapports            |
| Automatisation | Write               | Documents, notifications             |
| Gérant / PDG   | aucun accès au code | Ils utilisent l'application          |

Ne pas supposer que les anciens comptes ont accès au nouveau dépôt.
`CODEOWNERS` désigne temporairement `@JOJO20001` ; inviter les
collaborateurs après accord, puis attribuer les relectures par zone.
Sur un dépôt privé personnel gratuit, la protection de branche peut être
indisponible : vérifier l'offre GitHub et ne pas considérer les rulesets
versionnés comme actifs tant qu'ils ne sont pas appliqués et testés.

## 3. Branches et environnements

Créer `develop` et `staging` depuis leurs références locales historiques,
pas depuis `main` (ces branches ne sont pas identiques). Définir
`develop` comme branche par défaut une fois les références vérifiées.
Ne lancer `setup-github.sh` qu'après avoir vérifié si les rulesets
sont disponibles sur ce dépôt privé. Flux : voir `CONTRIBUTING.md`.

À faire à la main : Settings > Environments > production : **Required reviewers** = chef de projet + DevOps, _Prevent self-review_ coché. Les secrets de production se mettent ici, pas au niveau du dépôt.

## 4. Variables et secrets

Variable de dépôt `DEPLOY_ENABLED=false` (passer à `true` quand le DevOps a fini G1-4).
Secrets et variables par environnement, SonarCloud et déploiement : voir [docs/CI-CD.md](CI-CD.md). Jamais de secret dans le code.

## 5. Vérifier que tout est bien actif

- Pousser une branche, ouvrir une PR : la CI `verify`, `pr-title`, `gitleaks`, `codeql` doivent apparaître et bloquer la fusion si elles échouent.
- Si les protections sont disponibles, essayer de pousser directement sur
  `main`, `staging` ou `develop` : cela doit être refusé ; sinon signaler
  explicitement que cette protection reste manuelle.
- Settings > Code security : _Secret scanning_ et _Push protection_ activés.

## 6. Visibilité

Le dépôt est déjà privé. Ne pas changer sa visibilité sans décision
explicite et revue de l'historique, du code tiers et des données.
