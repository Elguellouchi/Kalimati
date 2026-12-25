# Version 11.12 — les coins ronds de la barre de Parler

**Préparée seulement, sur la branche `coins-barre-11.12`.** Rien n'est en ligne. Aziz n'a pas encore dit oui.

## Ce qui change pour la famille
- Dans la barre du haut de Parler, le bas de la première et de la dernière lettre n'est plus caché.
- La bande de couleur de la carte se voit en entier, même quand le mot prend deux lignes.

## La cause
- La 11.11 donne à chaque carte la largeur de son mot. Le mot va donc jusqu'au bord.
- La carte a des coins de 20 points, et tout ce qui dépasse du rond est caché. Sur la deuxième ligne, le bas des lettres du bout passait sous le coin.
- L'image d'une carte à deux lignes montait sur la bande de couleur : la carte manquait de quelques points de hauteur.
- Les deux étaient déjà là en 11.10. Les mesures de la 11.11 regardaient la largeur et la hauteur, pas le coin rond. Le défaut a été vu à l'œil sur le site.

## Corrigé
- Les cartes de la barre ont des coins de 9 points, sur tous les écrans. Leur taille ne change pas. La grille ne bouge pas.
- L'image passe sous la bande. Sur deux lignes, elle cède quelques points au mot (24 points au plus petit).
- Le mot passe devant l'image : le haut du « أ » restait caché dans un premier essai.

## Combien de mots et formes étaient touchés
Écran de 320 points, navigateur du type iPhone, tous les mots et formes de Kalimati. En 11.12 : 0 partout.

| Langue | Mots et formes | Lettres rognées 11.10 | 11.11 | Bande cachée 11.10 | 11.11 |
|---|---|---|---|---|---|
| Français | 2 487 | 567 | 589 | 572 | 573 |
| Darija, lettres arabes | 1 813 | 117 | 122 | 475 | 475 |
| Darija, lettres latines | 1 846 | 289 | 301 | 574 | 574 |
| Arabe | 1 015 | 53 | 54 | 127 | 127 |
| Amazigh, 4 parlers | 1 120 à 1 132 | 181 à 207 | 158 à 177 | 0 à 203 | 100 à 280 |

Type Android : mêmes défauts, moins de lettres rognées (français 354 puis 259), 0 en 11.12. Les 8 autres langues : 0 en 11.12.

## Tests lancés et résultat
- `npm test` : 152 contrôles sur 152.
- `tools/e2e/mot-entier.spec.mjs` compte maintenant les lettres rognées et les bandes cachées, dans 18 langues et écritures.
- Images agrandies regardées une par une (11.10, 11.11, 11.12) : français, darija, arabe, amazigh, sur trois largeurs.
- Safari de l'iPhone simulé d'Apple (iPhone 17, iOS 26.5) : les deux défauts se voient en 11.11, plus en 11.12, en français, darija, arabe et amazigh.

## Vu en passant, pas corrigé
- Amazigh en deux écritures : le bouton « Asirid · ⴰⵙⵉⵔⵉⴷ » (toilettes) est trop étroit, son dessin sort du bord. Déjà là en 11.11.
- Deux formes demandent de faire glisser la barre à 320 points : « نشرب شوكولا سخون » et « Unuɣen ittmussun ».

## Une fausse piste, à ne pas refaire
- Dans le navigateur d'essai de type iPhone sous Linux, la ligne en tifinagh est presque vide. Ce navigateur compte ces lettres avec une largeur nulle, dans toutes les polices, même sans nos styles.
- Dans le Safari de l'iPhone simulé d'Apple et dans celui de Mac, la ligne est entière. L'application n'a rien à corriger. Les nombres amazighs du type iPhone sous Linux sont donc un peu bas : sous Mac, 177 à 196 lettres rognées en 11.11, 0 en 11.12.

## Pas vérifié
- Un vrai téléphone, tenu en main.
