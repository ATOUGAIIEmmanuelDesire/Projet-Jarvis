# JARVIS — Présentation de soutenance

> Trame de diapositives et notes orales. À adapter au temps de parole, aux noms
> de l'équipe et aux consignes de l'établissement. Ne pas présenter les tests
> simulés comme une recette réelle.

## Diapositive 1 — JARVIS pour COCOSAB SARL

- Application de gestion installable et utilisable hors ligne
- Ventes, stock gaz, caisse et clôture
- Équipe : [noms] · Référent : [nom] · 18 décembre 2026

**À dire :** présenter le contexte et préciser que la démonstration utilise un
environnement de test, sauf si la recette réelle a été effectuée avant la
soutenance.

## Diapositive 2 — Le problème à résoudre

- Informations dispersées entre papier, caisse et outils existants
- Risque de ressaisie, d'écarts de stock et de clôtures difficiles à vérifier
- Réseau instable : l'activité doit pouvoir continuer sans connexion

**À dire :** illustrer par un scénario magasin confirmé par les entretiens
COCOSAB ; ne pas inventer de chiffres de pertes ou de volumes.

## Diapositive 3 — Objectifs et périmètre

- Sécuriser les profils et tracer les opérations
- Saisir les ventes et mouvements sans réseau
- Synchroniser sans doublon et signaler les conflits
- Priorité : vente → stock/caisse → clôture
- Extensions : commandes/livraisons, services et rapports

**À dire :** distinguer le périmètre livré du périmètre encore soumis à recette.

## Diapositive 4 — Architecture

- PWA React/TypeScript pour ordinateur et téléphone
- API TypeScript avec contrats partagés
- PostgreSQL et migrations versionnées
- IndexedDB/Dexie pour les écritures en attente
- Docker et workflow CI/CD préparés pour le déploiement

**À dire :** montrer le trajet navigateur → API → base et le trajet hors ligne
via la file locale.

## Diapositive 5 — Parcours métier

- Vente de gaz avec contrôle du stock disponible
- Réception avec justificatif et inventaire
- Dépenses/transferts et soldes des caisses
- Comptage et clôture avec écart justifié
- Historique et audit des opérations

**À dire :** montrer un parcours complet uniquement si l'environnement utilisé
est stable ; sinon utiliser les captures ou données de démonstration.

## Diapositive 6 — Hors ligne et synchronisation

- Les écritures sont d'abord enregistrées sur l'appareil
- Les clés d'idempotence évitent les doubles effets lors d'une reprise
- Les conflits/rejets restent visibles et nécessitent une action explicite
- Le reçu local ne signifie pas que le serveur a déjà confirmé l'écriture

**À dire :** couper le réseau, enregistrer une vente, vérifier la file, puis
rétablir le réseau et confirmer la synchronisation.

## Diapositive 7 — Sécurité et validation

- Permissions par rôle, verrouillage après échecs de connexion
- MFA TOTP pour le PDG
- 209 tests API et 14 tests d'intégration PostgreSQL réussis
- 6 E2E sur API réelle/PostgreSQL ; 22 E2E simulés desktop/émulation Android
- Pas de pentest ni d'essai Android physique

**À dire :** distinguer les tests sur cluster PostgreSQL jetable de la recette
client et de l'essai sur téléphone physique.

## Diapositive 8 — État de livraison et risques

- API et migrations vérifiées sur PostgreSQL 18.3 jetable
- Restauration d'essai réussie : 39 tables, comptages vérifiés
- Chiffrement, copie hors site et planification nocturne : à configurer
- Production : environnement et secrets non configurés
- Acceptation client : à obtenir

**À dire :** expliquer les décisions de réduction de périmètre et ne pas
annoncer une mise en production qui n'a pas eu lieu.

## Diapositive 9 — Démonstration et conclusion

- Connexion avec un profil de test
- Vente hors ligne et synchronisation
- Contrôle du stock et clôture
- Résultats, limites et prochaines étapes
- Décisions attendues : recette réelle, sauvegardes, production et validation

**Plan de secours :** captures d'écran ou courte vidéo pré-enregistrée, plus
présentation des résultats de tests. Garder la démo sans réseau prête si le
Wi-Fi de la salle est incertain.

## Script de démonstration (6 à 8 minutes, à ajuster)

1. Connexion et rôle (45 s).
2. Vente au comptoir (90 s).
3. Passage hors ligne, nouvelle vente et vérification de la file (90 s).
4. Reconnexion et confirmation de synchronisation (60 s).
5. Stock et clôture (90 s).
6. Affichage des tests, limites et conclusion (60 s).
