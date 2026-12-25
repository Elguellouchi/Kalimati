# Version 11.11 — corrections de la relecture

Demande d'Aziz, le 25/12 à 09:54 : « Oui, les 11 ». Ce sont les 8 défauts importants, puis les numéros 9, 13 et 14 de la relecture.
**Préparée seulement, sur la branche `corrections-relecture-11.11`.** Rien n'est en ligne. Rien n'est envoyé à Apple. La 11.07 reste en examen.

## Ce qui reste d'abord
- **10 défauts de la liste ne sont pas corrigés :** 10, 11, 12, 15, 16, 18, 19, 20, 21 et 22. Ils attendent la mise à jour suivante.
- Le numéro 17 a été corrigé en plus, car il a la même cause que le 4.

## Ce qui change pour la famille
- **Les 14 jours à noter (n° 2)** commencent le jour où elle accepte le plan. Un plan accepté avant la 11.11 garde son compte.
- **Ses objectifs (n° 3 et 9)** ne se mélangent plus. Chaque professionnel remplace les siens, jamais ceux de l'autre.
- **La date « On refait le point » (n° 4)** arrive jusqu'à elle, même avec des objectifs seuls. Une fois passée, elle disparaît (n° 17).
- **Un exercice de son (n° 6)** : si l'atelier n'a pas ce son dans sa langue, elle ne lit plus un chemin vers un onglet absent. Elle lit de demander à l'orthophoniste.
- **Les messages de l'enfant (n° 8)** : relire une phrase avec ▶ n'ajoute plus de message. Voir « Les anciens nombres ».
- **« Cette semaine », dans Progrès** : pas de hausse annoncée si la semaine d'avant n'était pas notée en entier. Même cause que le n° 5.
- **Cadenas (n° 14)** : « Modifier la carte » ne s'ouvre plus si le cadenas se referme pendant le chargement.

## Ce qui change pour le professionnel
- **N° 1** : sous « Envoyer un plan à la famille », une phrase dit quelle version ouvre ce plan. Un deuxième bouton envoie un plan court, que la 11.07 ouvre aussi.
- **N° 5** : « pas de comparaison possible » tant que la famille n'a pas 56 jours de notes. La page A4 dit la même chose.
- **N° 7** : seuls les sons et les places de l'atelier sont proposés, dans la langue de la famille. Sans fiche, tout est proposé, avec une phrase qui dit ce qui manque.
- **N° 7** : « Mot entier » devient « Syllabe ou mot ». Les nouveaux essais de mots français sont rangés « Au début ».
- **N° 8** : les phrases commencent à deux images. Une ancienne fiche garde ses nombres, avec une phrase qui le dit.
- **N° 13** : restaurer une sauvegarde réunit les deux fiches du même jour.

## Exigences faites
1, 2, 3, 4, 5, 6, 7, 8, 9, 13, 14, et 17.

**Cas voisins trouvés et corrigés, même cause :**
- N° 14 : six autres fenêtres d'adulte (carnet, objectifs de la période, fiches conseils, une fiche, résumé pour le rendez-vous, « Qui je suis »).
- N° 13 : la même perte existait avec le compte professionnel partagé (`pro-fiches.js`).
- N° 5 : la carte « Cette semaine » de la famille.
- N° 8 : le journal « Mots dits », « Mot de la semaine », la carte « Cette semaine » et les séances de mesure suivent la même règle.
- N° 9 : les réponses « à la maison » d'un ancien plan ne comptent plus pour des objectifs seuls.

## Les anciens nombres (n° 8)
- **Le journal de la famille n'est pas touché.** Aucune ligne n'est effacée ni changée. L'export en tableau est le même.
- **Les comptes sont refaits avec la nouvelle règle, pour toutes les dates.** Ils baissent chez les enfants qui utilisent ▶. Avant et après se comparent donc avec la même règle.
- **Une séance de mesure terminée** est recomptée seulement si le journal a encore toutes ses lignes. Sinon, son nombre reste.
- **Une fiche déjà envoyée** ne peut pas être recomptée : elle garde ses nombres. Le professionnel lit pourquoi ils sont plus grands.
- **La règle :** une phrase est « relue » si chaque image a été touchée avant et si ▶ suit la dernière de moins de deux minutes. Plus tard, c'est un nouveau message.

## Exigences non faites et pourquoi
- 10, 11, 12, 15, 16, 18, 19, 20, 21, 22 : pas demandées pour cette version.
- N° 1 : la 11.07 elle-même ne peut pas être changée. Un plan complet y est toujours refusé. Seul le plan court s'ouvre.
- N° 9 : le nom du fichier porte le métier, car un plan d'objectifs seuls ne peut rien contenir de plus sans être refusé par la 11.07. Si la famille renomme entièrement le fichier, il est lu comme avant : elle est prévenue de ce qui part.
- N° 4 : une famille encore en 11.10 ouvre le plan et reçoit les objectifs, mais pas la date.
- N° 3 : une famille a pu recevoir en 11.10 deux plans préparés le même jour, déjà mélangés. On ne sait plus qui a donné quoi : rien n'est changé chez elle.

## Tests lancés et résultat
- Nouveau : `tools/test-relecture-11.11.mjs`, 183 contrôles. Les 11 parties échouent sur la 11.10 et passent sur la 11.11.
- `npm test` : 151 contrôles sur 151 (152 avec les mots entiers).
- Navigateurs : `lot-u-profils` f ferme aussi le cadenas sur les objectifs, les fiches conseils et une carte ; `lot-am-espaces` c lit la phrase du n° 1. Les 6 groupes d'essais passent.
- Échanges entre versions, avec le vrai code de chacune : fiches de la 11.10 lues en 11.11, fiches de la 11.11 lues en 11.10 et en 11.07, plans de la 11.10 lus en 11.11, plan court lu en 11.07.
- Essais existants adaptés, sans rien enlever : les numéros de version ; deux essais lisaient un journal trop court pour comparer ou une phrase relue ; un essai ouvrait des fenêtres d'adulte sans cadenas ouvert ; le nom du fichier du plan.

## Vérifié sur quels appareils
- Aucun vrai iPhone, aucun vrai Android, aucune vraie imprimante.
- Enfants inventés et profils neufs seulement. Aucune donnée de famille.
- 11 textes nouveaux en français, darija et arabe, à relire : `TEXTES_A_RELIRE.csv`, lignes 282 à 292. Aucun n'est validé.
- Aucun son changé, refait ou ajouté.

## À part des 11 corrections : les mots coupés dans la barre de Parler
Trouvé après, sur une image de la fiche Google : « jouer au trampol… ». Ce changement est seul sur la branche `mots-entiers-barre-11.11`. Il peut être laissé de côté.
- **Cause 1 :** toutes les cartes de la barre avaient la même largeur, 50 points, quel que soit le mot.
- **Cause 2 :** sur un téléphone de 320 points de large, les boutons laissaient 54 points aux mots, et 30 en darija.
- **Pourquoi c'est important :** sur un téléphone de moins de 800 points de haut, le cadre « Ta phrase » est caché. Le mot entier n'était écrit nulle part.
- **Maintenant :** la carte prend la largeur de son mot, sur deux lignes au plus, à la même hauteur. La grille ne descend pas. Sous 380 points, les boutons se rapprochent et gardent 44 points.
- **Même règle :** la ligne « Je montre », et les six mots rapides. D'après le calcul des largeurs, « Attends » dépassait sa carte de quelques points à 375 points de large.

Mots et formes coupés, mesurés dans deux navigateurs (Safari puis Chrome) :

| Langue | Mots et formes | Avant | Après |
|---|---|---|---|
| Français | 2 487 | 195 / 146 | 0 / 0 |
| Darija, lettres arabes | 1 813 | 19 / 17 | 0 / 0 |
| Darija, lettres latines | 1 846 | 75 / 55 | 0 / 0 |
| Arabe | 1 015 | 5 / 4 | 0 / 0 |
| Amazigh, 6 écritures | 1 120 à 1 132 chacune | 141 à 157 / 123 à 144 | 0 / 0 |
| 8 autres langues | 1 028 chacune | 84 à 92 / 67 à 74 | 0 / 0 |

- **Ce qui reste :** à 320 points de large, deux formes dépassent la barre, de 4 à 7 points : « نشرب شوكولا سخون » en darija, et « Unuɣen ittmussun » (dessin animé) en amazigh zgh quand les deux écritures sont affichées. Le mot est entier, mais il faut faire glisser la barre. À 360 points et plus, tout tient.
- **Pas mesuré :** 320 points avec le bouton de la deuxième langue. Il reste alors très peu de place pour les mots.
- **Conséquence :** une carte plus large laisse voir un peu moins de cartes à la fois. La barre montre toujours le dernier mot.
- Essais : `tools/test-mot-entier.mjs`, `tools/e2e/mot-entier.spec.mjs` (il écrit ces nombres à chaque passage).

## Questions pour Aziz
- Publier la 11.11 sur le site ? La question est posée dans la conversation principale.
