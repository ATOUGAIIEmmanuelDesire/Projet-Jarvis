# ADR 0009 : reprise sur un depot prive

- Date : 2026-12-13
- Statut : acceptee pour la reprise
- Remplace : ADR 0002 (depot public au depart)

## Contexte

Le depot d'origine n'est plus disponible ; un nouveau depot prive existe
sous `JOJO20001/JARVIS`. Les documents du client sont locaux et ne doivent
pas etre verses automatiquement dans le depot.

## Decision

Conserver l'historique technique dans le depot prive, verifier les branches
et les droits d'acces, puis integrer les changements par revue. Garder les
secrets et donnees reelles hors Git meme si le depot est prive.

## Consequences

Les protections de branche/rulesets et certaines analyses peuvent etre
indisponibles sur l'offre GitHub gratuite pour un depot prive : verifier
les fonctionnalites du compte avant de promettre qu'une PR est bloquante.
Les workflows de deploiement restent inactifs sans `DEPLOY_ENABLED=true`.
Le depot ne devient pas public sans decision explicite des proprietaires.
