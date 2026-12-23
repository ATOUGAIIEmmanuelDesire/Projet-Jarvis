# @jarvis/api

API Hono (TypeScript) sous `/api/v1`. Le serveur démarre avec
`pnpm --filter @jarvis/api dev` (port 3000 par défaut).
`GET /health` ne nécessite pas d'authentification. Ne pas utiliser
de données ou d'identifiants réels dans l'environnement de développement.

## Modules et routes

| Dossier                                  | Préfixe HTTP                                                     | Fonction                            |
| ---------------------------------------- | ---------------------------------------------------------------- | ----------------------------------- |
| `src/auth/`                              | `/auth`                                                          | Sessions, utilisateurs et rôles     |
| `src/catalogue/`                         | `/catalogue`                                                     | Articles, marques, formats et prix  |
| `src/stock/`                             | `/stock`, `/suppliers`, `/receipts`, `/receptions`, `/inventory` | Stocks, fournisseurs et inventaires |
| `src/sales/`                             | `/sales`                                                         | Ventes et annulations               |
| `src/cash/`                              | `/cash`                                                          | Caisses, mouvements et clôture      |
| `src/canal/`, `src/money/`               | `/canal`, `/money`                                               | Abonnements et opérations mobiles   |
| `src/delivery/`                          | `/shop`, `/shop/orders`, `/orders`, `/delivery`, `/deliveries`   | Boutique, commandes et livraison    |
| `src/reports/`, `src/documents/`         | `/reports`, `/documents`                                         | Rapports, exports et documents      |
| `src/control/`, `src/jobs/`, `src/sync/` | `/control`, `/jobs`, `/sync`                                     | Audit, tâches et synchronisation    |
| `src/customers/`                         | `/customers`                                                     | Clients                             |

Les contrats de requête et de réponse sont dans `packages/shared`.
Les nouveaux modules suivent le
[guide de documentation](../../docs/STYLE-DOCUMENTATION.md) et disposent
d'un `README.md` local documentant leurs routes, droits, erreurs et tests.

## Vérification

```bash
pnpm --filter @jarvis/api typecheck
pnpm --filter @jarvis/api test
pnpm --filter @jarvis/api test:integration
```

Les tests d'intégration peuvent nécessiter les services indiqués par
`vitest.integration.config.ts` ; les tests unitaires seuls ne valent pas
recette en conditions réelles.
