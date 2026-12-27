# Version 11.15 — Parler : la phrase écrite une seule fois, la place aux mots

**En ligne depuis le 27 décembre 2026 à 21 h 52**, sur app.kalimati.ma. Aziz a dit oui à 20 h 14. Rien n'est envoyé à Apple pour examen, rien pour Android.

Partie de la 11.13 (`publier-11.13`, 7c605b8). Le numéro 11.14 reste réservé au secours.

La demande d'Aziz, le 27 décembre 2026, avec une image de son iPhone : « Quand j'appuie sur je veux. Ça s'affiche deux fois en haut et en bas et la zone de choix devient trop retricis ».

## Publication (27 décembre 2026)
- Aziz : « Oui, publie la 11.15 » à 20 h 14, puis « Publie maintenant » à 21 h 42.
- **Site app.kalimati.ma : 21 h 52**, commit `c0d46db`. 5 069 adresses comparées, 0 écart (run 52176981351).
- De la 11.13 à la 11.15 sur le vrai site : six appareils vides, trois type iPhone et trois type Android. Tous sont en 11.15 à la deuxième ouverture, dossier intact, 4 537 fichiers gardés tous justes, sans internet aussi (run 52176411957).
- L'écran Parler sur le vrai site : « Je veux » et « بغيت » écrits une seule fois, trois rangées de mots entières.
- **TestFlight : reçue par Apple à 22 h 27**, numéro 1115.22, même commit `c0d46db` (run 52177520077). Rien envoyé pour examen.
- Pas vérifié : un vrai téléphone.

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

| Écran | 11.13 : rien, « Je veux », longue phrase | 11.15 : rien, « Je veux », longue phrase |
|---|---|---|
| **iPhone d'Aziz, 402 × 874** | 3,5 puis **1,6** puis 1,3 | 3,7 puis **3,7** puis 3,7 |
| iPhone 13, 390 × 844 | 3,5 puis 1,5 puis 1,2 | 3,7 puis 3,7 puis 3,7 |
| Grand iPhone, 440 × 956 | 3,9 puis 2,1 puis 1,9 | 4 puis 4 puis 4 |
| Grand Android, 412 × 915 | 4 puis 2,3 puis 2 | 4 puis 4 puis 4 |
| iPhone SE, 375 × 667 | 3 puis 3 puis 3 | 3 puis 3 puis 3 |
| iPhone, barres de Safari, 390 × 664 | 3,1 puis 3,2 puis 3,2 | 3,2 puis 3,2 puis 3,2 |
| Petit Android, 360 × 640 | 2,8 puis 2,9 puis 2,9 | 3 puis 3 puis 3 |
| Petit iPhone, 320 × 568 | 2,4 puis 2,6 puis 2,6 | 2,6 puis 2,6 puis 2,6 |
| iPhone d'Aziz tenu de côté, 874 × 402 | 0 puis 0 puis 0 | 2,1 puis 2,1 puis 2,1 |
| iPhone SE tenu de côté, 667 × 375 | 0 puis 0 puis 0 | 2,1 puis 2,1 puis 2,1 |
| iPad, 820 × 1180 | 0,4 puis 1,5 puis 1,3 | 0,4 puis 2,6 puis 2,6 |
| iPad mini, 744 × 1133 | 0,5 puis 1,4 puis 1,2 | 0,5 puis 2,6 puis 2,6 |
| iPad couché, 1180 × 820 | 0,4 puis 0,1 puis 0 | 0,7 puis 1,6 puis 1,6 |
| Ordinateur, 1280 × 800 | 0,5 puis 0,2 puis 0,1 | 0,8 puis 1,7 puis 1,7 |

- iPad et ordinateur, avant le premier mot : les six grands mots du départ prennent encore la place de la grille. Rien n'a changé là.
- Texte plus grand, 2, 3 ou 5 colonnes : le premier mot n'enlève plus rien non plus. Avec 2 colonnes, l'iPhone d'Aziz passe de 0,8 à 1,8 rangée.
- Phrase répétée ailleurs à l'écran : 662 lectures sur 1 095 en 11.13, 0 sur 1 140 en 11.15.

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
- Un essai permanent ouvre 14 écrans et 7 langues ou écritures : `tools/e2e/parler-une-phrase.spec.mjs`. Il échoue si la phrase se répète, si une rangée disparaît ou si une carte bouge.
- Un contrôle vérifie que le code et les styles reconnaissent le même téléphone (`tools/test-lot-al-sty.mjs`).

## Exigences non faites et pourquoi
Restent, vus pendant ce travail et pas changés :
1. Le rappel des toilettes prend près de deux rangées de mots tant que l'adulte n'a pas répondu.
2. Sur iPad et ordinateur, la grille remonte au premier mot, quand les six grands mots du départ s'en vont.
3. Sur iPad couché, on voit une rangée entière et demie : les mots rapides du bas en couvrent une partie.
4. Le message « Pas d'Internet » n'existe qu'en français et en arabe. En amazigh, « Pause » et « Aide » sont aussi en français.
5. En amazigh et en portugais, sur téléphone, le mot du bouton Toilettes est plus large que le bouton.
6. Les images de Parler sur la fiche App Store (iPhone et iPad) montrent encore le cadre. À refaire avec cette version.
7. Sur iPad, la petite ligne « 1 mot dans ta phrase » est coupée sous les boutons Hier, Maintenant et Après. Déjà là en 11.13. À corriger à la prochaine version, pas dans celle-ci : elle reste celle qui a été essayée.

## Tests lancés et résultat
- Contrôles du code : 157 sur 157.
- Navigateurs : 6 groupes sur 6, 1 176 essais passés, aucun raté (bce9b7c, run 52154115154).
- Même chose sur 13168e1, qui agrandit seulement les boutons Hier, Maintenant et Après : 5 groupes sur 6 passés, 992 essais, aucun raté (run 52155248193). La machine de GitHub du groupe 2 s'est bloquée avant de commencer. Refait à part : 184 essais passés, aucun raté (run 52160220982).
- Version exacte à publier, c0d46db : 6 groupes sur 6, 1 176 essais passés, aucun raté (run 52160224444).
- L'essai permanent rate 6 fois sur 6 sur l'ancien écran, et passe 6 fois sur 6 sur le nouveau, dans trois navigateurs.
- Boutons de Parler : 108 passages (18 langues et écritures, 3 écrans, types iPhone et Android), 1 188 touchers sur 1 188 réussis.
- Application iPhone et Android : fabriquées sans erreur, sans signature, jamais envoyées (run 52153869794).

## Vérifié sur quels appareils
- Navigateurs du type iPhone et Android, 15 tailles d'écran. Images avant et après regardées une par une.
- La vraie application dans l'iPhone 17 simulé d'Apple : 1 rangée entière en 11.13 après « Je veux », 3 en 11.15. Les mesures sont les mêmes que dans les navigateurs.
- Dans l'iPad simulé d'Apple, seul l'ancien écran a été vu : 0 puis 1 rangée entière. Le nouvel écran de l'iPad est vérifié dans les navigateurs seulement.
- Pas vérifié : un vrai téléphone.

## Si la 11.15 pose problème
- L'écran Parler : secours 11.16 (branche `secours-11.16`), le contenu de la 11.13.
- L'ouverture de l'application : secours 11.17 (branche `secours-11.17`), la 11.15 sans la version légère du site.
- Le secours 11.14 a un numéro trop petit : ne plus l'utiliser.

## Questions pour Aziz
- Aucune.
