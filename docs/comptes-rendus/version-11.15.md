# Version 11.15 — Parler : la phrase écrite une seule fois, la place aux mots

**Préparée seulement, sur la branche `parler-une-phrase`.** Rien n'est en ligne. Aziz n'a pas encore dit oui.

Partie de la 11.13 (`publier-11.13`, 7c605b8). Le numéro 11.14 reste réservé au secours.

La demande d'Aziz, le 27 décembre 2026, avec une image de son iPhone : « Quand j'appuie sur je veux. Ça s'affiche deux fois en haut et en bas et la zone de choix devient trop retricis ».

## Ce qui change pour la famille
- Dans Parler, la phrase de l'enfant est écrite une seule fois : dans la barre du haut.
- Le cadre « Ta phrase » est parti, sur tous les écrans. Les mots prennent sa place.
- Sur téléphone, aucune carte ne bouge quand l'enfant pose son premier mot.
- Téléphone tenu de côté : deux rangées de mots se voient. Avant, aucune.
- Sans Internet, le message n'est plus écrit deux fois. Toilettes, Pause et Aide gardent leurs mots.

## La cause
- Le cadre « Ta phrase » répétait la barre du haut. Il prenait 186 points, et poussait les mots vers le bas de 213 points.
- Une règle le cachait, mais seulement sous 800 points de hauteur. L'iPhone d'Aziz en a 874.
- Le même défaut avait été corrigé en 10.30. Le Lot I a remis le cadre, le Lot K l'a caché sur les petits téléphones seulement.
- Aucun essai ne regardait un grand iPhone, une tablette ou un téléphone tenu de côté avec une phrase commencée.

## Rangées de mots visibles
Mesurées dans de vrais navigateurs, type iPhone et type Android : 18 langues et écritures, 4 thèmes clairs et sombres. Une rangée coupée compte pour sa partie visible.

@@TABLEAU@@

- iPad et ordinateur, avant le premier mot : les six grands mots du départ prennent encore la place de la grille. Rien n'a changé là.
- Texte plus grand, 2, 3 ou 5 colonnes : le premier mot n'enlève plus rien non plus.

## Ce que le cadre montrait seul, et où c'est maintenant
- **La phrase entière** (« Je veux manger du pain et regarder le dessin animé ») : sur le bouton 🔊, quand elle dit plus que la barre. Le « et » n'est pas sur les cartes. Sur téléphone, ce bouton est au bout de la ligne des familles de mots.
- **Le gros bouton « Dire la phrase »** : c'est le bouton ▶ de la barre.
- **« Effacer » puis « Remettre »** : ce sont ↩ et ✕ dans la barre. Un deuxième toucher sur ✕ remet la phrase pendant 4 secondes.
- **« manger → mange »**, la forme du mot dans la phrase : parti de l'écran. La carte de la barre montre déjà la bonne forme.
- **Une longue phrase d'un seul regard :** sur téléphone, la barre montre deux mots à la fois. Il faut la faire glisser pour lire le reste. C'était déjà ainsi sur les téléphones de moins de 800 points.

## Ce que coûtent les autres éléments
Sur l'iPhone d'Aziz, en points de hauteur. Une rangée de mots en prend 109.

| Élément | Hauteur | Décision |
|---|---|---|
| Barre de la phrase | 73 | gardée |
| Toilettes, Pause, Aide, cadenas | 56 | gardés |
| Titre « Parler » | 24 | gardé sur téléphone droit ; lu mais pas montré quand le téléphone est de côté |
| Petite ligne sous le titre | 16 | retirée pour l'enfant, sur téléphone : la barre le dit déjà |
| Familles de mots | 54 | gardées |
| « Oups, je me suis trompé » | 56 | gardé (réponse 60 d'Aziz) |
| Message « Pas d'Internet » | 65 | gardé, une seule fois |
| Rappel des toilettes | environ 190 | gardé, voir « Restent » |

## Exigences faites
- Phrase écrite une fois : téléphones, tablettes, ordinateur, droit et de côté.
- Aucune carte ne change de case. Aucune nouvelle demande à internet. Aucun son touché.
- Un essai permanent ouvre 12 écrans et 7 langues ou écritures : `tools/e2e/parler-une-phrase.spec.mjs`. Il échoue si la phrase se répète, si une rangée disparaît ou si une carte bouge.
- Un contrôle vérifie que le code et les styles reconnaissent le même téléphone (`tools/test-lot-al-sty.mjs`).

## Exigences non faites et pourquoi
Restent, vus pendant ce travail et pas changés :
1. Le rappel des toilettes prend près de deux rangées de mots tant que l'adulte n'a pas répondu.
2. Sur iPad et ordinateur, la grille remonte au premier mot, quand les six grands mots du départ s'en vont.
3. Sur iPad couché, on voit une rangée entière et demie : les mots rapides du bas en couvrent une partie.
4. Le message « Pas d'Internet » n'existe qu'en français et en arabe. En amazigh, « Pause » et « Aide » sont aussi en français.

## Tests lancés et résultat
@@TESTS@@

## Vérifié sur quels appareils
@@APPAREILS@@
- Pas vérifié : un vrai téléphone.

## Questions pour Aziz
- Publier la 11.15 : le site, puis TestFlight ?
