# Conformité au cahier des charges — JARVIS pour COCOSAB SARL

Comparaison module par module avec le _Cahier des charges fonctionnel et technique v1.0_.
Légende : ✅ conforme · 🟡 conforme avec écart mineur · ❌ manquant

## Module 1 — Site web et application de vente en ligne (espace client)

| Exigence                                                                                            | État            | Réalisation                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vitrine institutionnelle (société, services, horaires, coordonnées)                                 | ✅              | Boutique publique `/boutique` sans compte : logo COCOSAB, horaires d'ouverture et de commande, téléphone, adresse (paramétrables dans _Commandes → Réglages_) |
| Catalogue produits dynamique, prix et stock en temps réel                                           | ✅              | Prix en vigueur à la date du jour, disponibilité calculée sur le stock réel (bouteilles pleines moins réservations), articles du market inclus                |
| Parcours de commande simplifié (articles, quantités, identité, mode de réception, mode de paiement) | ✅              | Panier +‑, nom complet, téléphone, adresse/quartier, retrait ou livraison, espèces ou paiement mobile (OM/MoMo) avec référence de transaction                 |
| Suivi de statut client (en attente, en livraison, livrée)                                           | ✅              | Page `/boutique/suivi/:jeton` publique, lien unique par commande, relance WhatsApp                                                                            |
| Application installable sur téléphone                                                               | ✅ (plus-value) | PWA hors ligne, utilisable même avec un réseau intermittent                                                                                                   |

## Module 2 — Gestion des commandes et des livraisons (back-office)

| Exigence                                                         | État | Réalisation                                                                                                                               |
| ---------------------------------------------------------------- | ---- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Guichet unique des ventes (commandes en ligne + ventes comptoir) | ✅   | File des commandes `/vente/commandes` et vente comptoir `/vente/nouvelle` alimentent le même journal, les mêmes rapports et le même stock |
| File d'attente des commandes à livrer                            | ✅   | Validation par le gérant avec stock réservé (les ventes comptoir ne peuvent pas vendre le stock réservé)                                  |
| Affectation à un livreur                                         | ✅   | Dispatch manuel ou tournée ; le gérant peut aussi livrer lui-même sans changer de profil                                                  |
| Suivi des départs et validation de la livraison effective        | ✅   | Départ, livraison confirmée avec code client à 4 chiffres, échec motivé, retour en file                                                   |
| Confirmation d'encaissement à la livraison                       | ✅   | Le règlement (espèces ou mobile) est confirmé à la remise, caisse créditée automatiquement                                                |
| Récupération de la bouteille vide                                | ✅   | Échange consigne tracé : la vide récupérée réintègre le parc de vides à la validation                                                     |

## Module 3 — Stocks, consignes et approvisionnements

| Exigence                                                  | État | Réalisation                                                                                                                                                  |
| --------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Compteur numérique décrémenté à chaque vente ou livraison | ✅   | Journal de mouvements append-only : pleins décrémentés en temps réel, aucune ressaisie                                                                       |
| Suivi dissocié et lié pleins/vides (consignes)            | ✅   | Deux compteurs par marque/format ; échange avec rapport d'une vide d'une autre marque accepté et tracé                                                       |
| Inventaire avec écarts calculés et rapport à la direction | ✅   | Comptage hebdomadaire + confirmation du soir, écart exigeant un justificatif, validation ou refus motivé par l'administrateur seul, notification instantanée |
| Approvisionnements fournisseurs structurés                | ✅   | Fournisseurs et marques fournies, réception datée avec pièce justificative photo/PDF obligatoire, pleins reçus et vides rendus en une écriture               |

## Module 4 — Gestion multi-caisses

| Exigence                                           | État            | Réalisation                                                                                                                                                   |
| -------------------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Les six caisses du cahier, dont deux en stand-by   | ✅              | `Ventes espèces`, `Canal+ OM`, `Canal+ espèces`, `Règlement OM/MoMo` actives ; `Transaction OM` et `Transaction MoMo` en stand-by, activables par paramétrage |
| Solde théorique automatique après chaque mouvement | ✅              | Solde recalculé par le journal (trigger base de données) ; aucune déclaration préalable du montant en caisse                                                  |
| Clôture de caisse                                  | ✅ (plus-value) | Comptage physique, écart toléré paramétrable, justification obligatoire au-delà                                                                               |
| Dépenses et transferts inter-caisses               | ✅ (plus-value) | Décaissements justifiés, transferts tracés, jamais de solde négatif                                                                                           |

## Module 5 — Reporting automatisé, pilotage et compatibilité Sage

| Exigence                                                                                   | État | Réalisation                                                                                                                                               |
| ------------------------------------------------------------------------------------------ | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Statistiques clients journalières : nom, articles, moyen de paiement, prix unitaire, total | ✅   | `/rapport/clients` : toutes les colonnes exigées, plus la marge en FCFA et en %                                                                           |
| Journal de caisse : date, caisse, identifiant, mode de paiement, client, libellé, montant  | ✅   | `/rapport/journal` : mouvements des six caisses avec identifiant unique de transaction                                                                    |
| Envoi automatique des deux rapports à la direction                                         | ✅   | Tâche planifiée quotidienne (e-mail, pièces PDF/CSV) ; relance et historique visibles                                                                     |
| Tableau de bord direction : CA du jour, soldes, stocks, livraisons                         | ✅   | `/pilot/tableau` : chiffre d'affaires, solde de chaque caisse, pleins/vides, livraisons en cours, alertes de seuil bas, abonnés Canal+ à relancer         |
| Export compatible Sage                                                                     | ✅   | Journaux de ventes, caisses et stock en CSV avec plan comptable paramétrable (journal/pièce/compte/débit/crédit), frais de livraison isolés en prestation |

## Exigences techniques, ergonomiques et de sécurité

| Exigence                                                                      | État | Réalisation                                                                                                                                                                                      |
| ----------------------------------------------------------------------------- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Architecture centralisée temps réel                                           | ✅   | PostgreSQL unique, API sync, consultable simultanément par gérant, direction et clients                                                                                                          |
| Ergonomie terrain (ordinateur, tablette, smartphone), vente en quelques clics | ✅   | PWA responsive testée desktop et mobile, vente comptoir en 3 gestes, mode hors ligne avec synchronisation différée                                                                               |
| Cloisonnement des profils                                                     | ✅   | Cinq profils après revue métier : administrateur (direction), gérant, vendeur, comptabilité (lecture seule) et livreur ; droits fins ajustables par l'administrateur sur les comptes de comptoir |
| Évolutivité : caisses stand-by, nouveaux articles, zones de livraison         | ✅   | Activation des caisses par paramétrage, articles du market créés sans refonte, quartiers et frais de livraison éditables, plafond de frais fixé par la direction                                 |
| Traçabilité : horodatage, journalisation des actions                          | ✅   | Journal d'audit filtrable (annulations, prix, réglages), horodatage de chaque écriture, ventes hors ligne datées de leur instant réel                                                            |
| Sauvegardes quotidiennes automatisées                                         | ✅   | `infra/scripts/backup.sh` (pg_dump chiffrable, rétention) + vérification de restauration `restore-test.sh`                                                                                       |

## Écarts et plus-values par rapport au cahier

**Plus-values non exigées** : mode hors ligne complet avec rejeu idempotent ; permissions fines par compte ; MFA TOTP pour la direction ; annulations par écritures inverses avec justificatif obligatoire ; rappels WhatsApp des abonnés Canal+ en français et anglais ; plan comptable Sage paramétrable ; verrouillage anti-force brute des comptes.

**Points à confirmer en recette** : aucun écart fonctionnel connu à ce stade — la recette e2e module par module (Playwright desktop + mobile) sert de preuve.
