# Quatre consignes neuves pour C.1 et C.3 (1er janvier 2027)

Branche à part, `consignes-628-a-631`, posée sur `securite-enfant-vieux-iphone` (d75379ea). Rien n'est réuni, rien n'est publié.

| Phrase | Place | Français | Remplace |
| --- | --- | --- | --- |
| 628 | C.1, cmd51 | Ouvre le livre | Ouvre la porte (cmd7, déjà retirée) |
| 629 | C.1, cmd52 | Tourne sur toi-même | Tourne-toi (cmd19, déjà retirée) |
| 630 | C.1, cmd53 | Donne la main pour traverser | Donne la main (cmd32, encore là) |
| 631 | C.3, en vrai | Range le crayon et assieds-toi | Ferme la porte et assieds-toi (déjà retirée) |

## Ce que l'enfant voit aujourd'hui
Rien de neuf : 39 consignes dans C.1 et 4 dans C.3, comme avant. Une consigne sans son en darija n'est proposée par aucun jeu, dans aucune langue.
Sans cette règle, la voix du téléphone dirait les quatre phrases (essayé).

Une seule chose change déjà, en darija et en lettres latines : « Donne la main » s'écrit « yedd f yedd » (avant « yedd fayd »), et « le livre » s'écrit
« l-ktab » (avant « l-kteb »), comme sur la carte du mot et dans les autres jeux.

## Le jour où les sons sont acceptés
1. Ranger les sons avec l'outil habituel. Il enlève tout seul leurs lignes de `tools/voix-en-fabrication.json`. Puis lancer
   `node tools/empreintes-voix.mjs` et `node tools/mesurer-voix.mjs`.
2. Enlever les mêmes phrases de `CONSIGNES_SANS_SON`, dans `modules/content.js`. Tant que ce n'est pas fait, `tools/test-securite-enfant.mjs` est rouge.
3. Chaque phrase entre avec son son, même si une autre attend encore. Quand les quatre sont là : 41 consignes dans C.1, 5 dans C.3. « Donne la main » laisse
   alors sa place ; les notes des familles sur cette consigne restent et comptent toujours.

Répété sur une copie jetable, avec de faux sons : trois sons, puis quatre.

## À savoir
- Les numéros des consignes ne bougent pas. Les neuves sont à la fin : un enfant les rencontre après les autres, sauf si l'adulte en choisit une dans la liste.
- Le jeu ne dit pas à l'adulte que « Donne la main pour traverser » se travaille avec un adulte connu de l'enfant.
