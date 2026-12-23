# Diagrammes UML — JARVIS / CocoSAB

Version allégée pour la présentation : chaque schéma contient uniquement les informations nécessaires à une diapositive.

## PlantUML

- `01-cas-utilisation.puml` : cas d'utilisation principaux par profil.
- `02-architecture.puml` : flux simplifié interfaces → API → PostgreSQL.
- `03-sequences/vente.puml` : enregistrement d'une vente.
- `03-sequences/reception-fournisseur.puml` : réception et règlement fournisseur.
- `03-sequences/caisse.puml` : journal, mouvements et X de caisse.
- `03-sequences/livraison-android.puml` : connexion automatique et remise.
- `03-sequences/synchronisation-offline.puml` : outbox et rejeu.
- `04-modele-donnees.puml` : entités essentielles et relations.

Rendu possible avec PlantUML :

```bash
plantuml docs/livrables/uml/*.puml docs/livrables/uml/03-sequences/*.puml
```

Les fichiers utilisent `left to right direction`, des libellés courts et des blocs séparés pour éviter le rendu vertical en serpent observé dans SeedUML.

## Mermaid

- `diagrammes-mermaid.md` : les huit mêmes vues en Mermaid, directement lisibles sur GitHub, VS Code ou dans une documentation Markdown.

## Périmètre couvert

- Profils : administrateur, gérant, vendeur, comptabilité, livreur, client boutique.
- Systèmes externes : WhatsApp (liens wa.me), Web Push/e-mail, Mobile Money (OM/MoMo, confirmation manuelle).
- Modules : pilotage, ventes, clients, stock gaz, articles market, caisses, réceptions fournisseurs, livraisons, rapports, exports et configuration.
- Mécanismes transverses : rôles et permissions, exceptions par compte, MFA, idempotence, audit, hors ligne et rejeu de synchronisation.
