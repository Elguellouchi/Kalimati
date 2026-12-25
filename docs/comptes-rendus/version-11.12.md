# Version 11.12 — les coins ronds de la barre de Parler

**Préparée seulement, sur la branche `coins-barre-11.12`.** Rien n'est en ligne. Aziz n'a pas encore dit oui.

## Ce qui change pour la famille
- Dans la barre du haut de Parler, le bas de la première et de la dernière lettre n'est plus caché.

## La cause
- La 11.11 donne à chaque carte la largeur de son mot. Le mot va donc jusqu'au bord.
- La carte a des coins de 20 points, et tout ce qui dépasse du rond est caché. Sur la deuxième ligne, le bas des lettres du bout passait sous le coin.
- C'était déjà le cas avant la 11.11. Les mesures de la 11.11 regardaient la largeur et la hauteur, pas le coin rond. Le défaut a été vu à l'œil sur le site.

## Corrigé
- Les cartes de la barre ont des coins de 9 points, sur tous les écrans. Leur taille ne change pas. La grille ne bouge pas.

## Tests lancés et résultat
- `npm test` : 152 contrôles sur 152.
- `tools/e2e/mot-entier.spec.mjs` compte maintenant les lettres rognées, avant et après, dans 18 langues et écritures.

## Pas vérifié
- Un vrai téléphone.
