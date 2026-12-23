# Guide de documentation JARVIS (proposition)

Ce guide s'applique a tout nouveau module et a toute fonction publique
ajoutee ou modifiee en TypeScript. Il est propose pour validation par l'equipe.
Documenter le contrat et les regles metier, pas repeter le code ligne a ligne.

## API de code : JSDoc / TypeDoc

- Ajouter un bloc `/** ... */` a chaque export public : fonction, classe,
  methode, type de contrat et constante dont l'usage n'est pas evident.
  Decrire l'effet observable, les contraintes metier et les droits requis.
- Pour chaque parametre : `@param nom` avec unite, format, valeurs attendues
  et signification des valeurs optionnelles. Documenter l'objet entier
  plutot que chaque propriete si son type public est deja detaille.
- Pour chaque fonction non `void` : `@returns` avec le sens du resultat,
  les unites (FCFA entier, date/heure, quantite), le cas d'une valeur vide
  et les effets de bord s'ils ne sont pas evidents.
- Documenter avec `@throws` les erreurs que l'appelant peut traiter
  (validation, droits, rupture, conflit de synchronisation, indisponibilite).
  Ne pas promettre une exception si la fonction retourne une erreur HTTP.
- Pour les appels asynchrones, preciser si la promesse peut etre rejetee,
  si l'ecriture est idempotente, et comment une operation hors ligne est
  reessayee. Ne jamais placer de secrets ni de donnees reelles en exemple.
- Garder les commentaires et la documentation a jour dans la meme PR que
  le changement de comportement. Les exemples doivent correspondre aux
  schemas dans `packages/shared`, a l'API et aux tests.

Exemple :

```ts
/**
 * Calcule le montant d'une livraison a partir du tarif fige a la commande.
 *
 * @param quantite - Nombre de bouteilles, entier strictement positif.
 * @param fraisParBouteille - Frais de livraison en FCFA entiers.
 * @returns Frais totaux en FCFA entiers, hors prix des bouteilles.
 * @throws {RangeError} Si une valeur est negative ou non entiere.
 */
export function fraisLivraison(quantite: number, fraisParBouteille: number): number {
  if (![quantite, fraisParBouteille].every((n) => Number.isInteger(n) && n >= 0) || quantite === 0) {
    throw new RangeError("Quantite ou frais invalides");
  }
  return quantite * fraisParBouteille;
}
```

## README de module

Chaque **nouveau module metier** recoit un `README.md` dans son dossier
(`apps/api/src/<module>/`, `apps/web/src/<module>/`, ou equivalent).
Pour un sous-module interne sans contrat propre, un renvoi au README parent
suffit. Structure minimale :

1. Objectif et perimetre ; ce que le module ne fait pas.
2. Entrees, sorties, routes et contrats partages (liens vers le code).
3. Regles metier, droits, invariants, et flux hors ligne si concernes.
4. Dependances, configuration requise et valeurs d'exemple fictives.
5. Erreurs attendues, securite et gestion des donnees personnelles.
6. Tests a lancer, scenarios de recette et limites connues.

## Documentation transverse

- Actualiser `apps/api/README.md` pour toute route ou configuration ajoutee ;
  y relier le README du module. Actualiser `README.md` si le demarrage,
  la structure ou les prerequis changent.
- Pour un schema de BD, documenter la migration et la compatibilite avec
  l'existant dans `packages/db/README.md`. Pour une decision structurante,
  ajouter un ADR dans `docs/adr/`.
- Dans chaque PR, verifier la concordance code / JSDoc / README / contrats
  et signaler explicitement les points non testes ou encore a valider.

L'application de ces regles aux modules existants se fera au fil des
modifications, puis par tickets dedies pour les zones critiques. Cette
proposition n'affirme pas que l'ensemble des exports actuels est documente.
