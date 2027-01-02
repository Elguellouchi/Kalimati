# Quatre consignes neuves pour C.1 et C.3 (1er janvier 2027)

Dans les jeux, sur la branche `securite-enfant-vieux-iphone`, depuis le 1er janvier au soir. Rien n'est publié.
Les quatre sons sont acceptés par Aziz (19e passage, premier essai pour chacun), rangés sans recompression ; seul le volume baisse, sans perte.

| Phrase | Place | Français | Remplace |
| --- | --- | --- | --- |
| 628 | C.1, cmd51 | Ouvre le livre | Ouvre la porte (cmd7, déjà retirée) |
| 629 | C.1, cmd52 | Tourne sur toi-même | Tourne-toi (cmd19, déjà retirée) |
| 630 | C.1, cmd53 | Donne la main pour traverser | Donne la main (cmd32, retirée) |
| 631 | C.3, en vrai | Range le crayon et assieds-toi | Ferme la porte et assieds-toi (déjà retirée) |

## Ce que l'enfant voit
- C.1 : 41 consignes. Les trois neuves sont à la fin de la liste. « Donne la main » laisse sa place ; les notes des familles sur cette consigne restent et comptent.
- C.3, onglet « En vrai » : 5 consignes. Depuis le 1er janvier au soir, cet onglet existe aussi avec internet (défaut n° 52 de `securite-et-vieux-iphone.md`, réparé).
- En darija et en lettres latines, le son accepté est joué, jamais la voix du téléphone (lu sur un iPhone simulé). En français, comme pour toutes les consignes, c'est la voix du téléphone.
- « Donne la main » s'écrit « yedd f yedd » en lettres latines (avant « yedd fayd »), et « le livre » s'écrit « l-ktab » (avant « l-kteb »), comme sur la carte du mot.

## Une consigne neuve sans son
`CONSIGNES_SANS_SON`, dans `modules/content.js`, garde une phrase hors des jeux tant que son son n'est pas accepté. La liste est vide. `tools/test-securite-enfant.mjs` le vérifie.

## À savoir
- Les numéros des consignes ne bougent pas. Les neuves sont à la fin : un enfant les rencontre après les autres, sauf si l'adulte en choisit une dans la liste.
- Le jeu ne dit pas à l'adulte que « Donne la main pour traverser » se travaille avec un adulte connu de l'enfant.
