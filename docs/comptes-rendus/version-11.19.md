# Version 11.19 — La voix et les mots de la famille, dans les jeux

**Préparée seulement, sur la branche `voix-dans-les-jeux`.** Rien n'est en ligne. Une mise en ligne demande un nouveau oui écrit d'Aziz.

Partie de la 11.18 (`lot-1-reparations`, 51bfe80), qui n'est pas en ligne non plus.

La demande, le 30 décembre 2026 : une orthophoniste veut enregistrer les sons aussi dans les jeux. Son exemple : « شكون يصفق ». Des enfants le disent autrement chez eux.

## Ce qui change pour la famille
- **Dans un jeu, cadenas ouvert**, un petit 🎙️ est à côté du 🔊. L'adulte enregistre sa voix, ou écrit ses mots, ou les deux.
- **L'enfant entend cette version** dans tous les jeux qui disent la même phrase, même après un redémarrage et sans internet.
- **L'enfant ne voit aucun bouton de plus.** Cadenas fermé, le 🎙️ n'existe pas.
- **La fenêtre dit toujours ce que l'enfant entend** : la voix de Kalimati, la vôtre, ou vos mots lus par le téléphone.
- **« Revenir à Kalimati »** remet la phrase d'avant. Il demande une fois « Effacer ma voix ? ».
- **Une voix par langue et par enfant.** « Parler » ne change pas.
- **Les jeux de sons, de lettres et de syllabes gardent la voix de Kalimati** : le son est l'exercice. L'écran le dit à l'adulte.
- **La sauvegarde** suit la même règle que les voix de « Parler » : la voix part seulement avec la case « Ajouter aussi les photos et les voix ». Rien n'entre dans la fiche du thérapeute.
- **Les jeux parlent en vraie darija** : 45 verbes et 38 phrases, relus par Aziz. Chacun attend que son son soit enregistré et accepté. D'ici là, l'ancienne phrase reste, entière.
- **La page partagée d'un professionnel** se lit de droite à gauche en arabe et en darija. Elle n'a plus qu'un seul arabe, et son titre est en arabe.

## Exigences faites
| Demande | Fait |
|---|---|
| Enregistrer dans les jeux | Les 134 jeux ouverts un par un. Le 🎙️ est à côté de chaque 🔊 de consigne. |
| Changer les mots | Dans la même fenêtre. Pour une phrase dont les mots changent à chaque fois, elle propose les mots un par un. |
| Vraie darija | `modules/darija-des-jeux.js`. Une question n'est jamais à moitié darija. |
| Page partagée | `modules/impression.js` écrit le sens de lecture. `data-arabe="ecole"` donne un seul arabe aux pages des professionnels. |

## Les causes
- **Les verbes** : la table des verbes n'avait que l'arabe de l'école. La darija existait pour 17 verbes, sans être utilisée dans 15 cas.
- **La page à l'envers** : le fichier partagé n'écrivait pas son sens de lecture. L'autre façon de partager, elle, l'écrivait. Toutes les pages envoyées ont été relues.
- **Le mélange** : 29 textes du cabinet avaient une version en darija, au milieu d'une page en arabe de l'école.

## Défauts trouvés en relisant, puis réparés
Une deuxième lecture du code a rejoué chaque cas. Chacun a maintenant son essai, rouge avant et vert après.
- **Le micro restait ouvert** quand on touchait « Terminé » pendant la question du téléphone. Un bruit remplaçait ensuite la bonne voix.
- **Darija en lettres latines** : un mot changé faisait lire le reste de la phrase par la voix française du téléphone.
- **Deux mots changés dans une même question** : un seul changeait.
- **Une voix enregistrée sur un mot**, sans changer ses lettres, ne servait pas dans les phrases.
- **Le dessin d'un bouton** (« 👍 Oui ») disparaissait avec les mots de la famille.
- **Cadenas refermé puis rouvert** pendant un jeu : le 🎙️ ne revenait pas.
- **Restaurer sur un téléphone neuf** pouvait effacer une voix déjà enregistrée.
- **Un toucher juste après avoir tapé** était perdu, car la fenêtre se redessinait sous le doigt.
- **Safari en navigation privée** refusait de garder la voix. Elle est maintenant rangée dans une forme acceptée partout.
- **L'espace du professionnel** gardait un peu de darija : le résumé, le plan et les boutons d'accueil. Les 12 écrans ont été comparés, un par un.
- **La page partagée en français** dépassait un peu d'un petit téléphone. En arabe, des mots étaient coupés en deux dans les cases étroites.
- **« Qui fait quoi ? » en lettres latines** pouvait demander « Chkoun bab ? » (la porte, au lieu de « il porte »), ou une question en lettres arabes. Le jeu ne prend plus que les verbes qui ont leur son.
- **« Répondre oui ou non » (L.6)** : une question dont le son manque n'est plus posée. Elle revenait dans une autre langue, au milieu des autres.

## Exigences non faites et pourquoi
- **55 sons** sont fabriqués (17e passage), pas encore dans l'application. Un texte est à refaire : « ماما كتسول: نخرجو؟ ». Aucun n'entre sans l'écoute d'Aziz.
- **13 sons déjà présents** n'ont jamais été écoutés par lui. Ils sont sur la même page d'écoute, avec « بيكالا » et « پازل ».
- **36 textes de la fenêtre** (n° 405 à 440) et **31 écritures en lettres latines** (n° 441 à 471) attendent sa lecture.

## Défauts connus qui restent
1. Dans les jeux, d'autres phrases restent en arabe de l'école : « ما اسمك؟ » (H.1), la météo (U.4), le repas (V.1 à V.3), et environ 150 textes en tout. Ils sont déjà dans le tableau « Arabe classique par écran », avec une proposition, et attendent la lecture d'Aziz.
2. Un mot en darija prend la place du mot d'avant dans C.9 seulement quand son son existe. Jusqu'aux nouveaux sons, 26 verbes restent en arabe de l'école.
3. Hors du cabinet, les écrans d'adulte mélangent encore la darija et l'arabe de l'école. C'était déjà là.
4. L'objectif D.3 demande 3 chansons différentes. En arabe et en darija, il n'y en a que 2 : il ne peut pas être atteint. C'était déjà là en lettres arabes. En lettres latines, les 3 chansons étaient en français. Il faut écrire une troisième chanson, avec les mots d'Aziz.
5. Un mot changé après « le » ou « la » en français, ou collé à un autre mot en darija, ne change pas dans la phrase. C'est voulu : la phrase serait fausse. L'adulte peut changer la phrase entière.
6. En darija écrite en lettres latines, 87 jeux sur 134 gardent au moins une phrase en français, surtout les boutons de l'adulte (« Avec aide », « Non réussi »). C'était déjà là, au même nombre. L'écriture par défaut, en lettres arabes, n'est pas touchée.

## Tests lancés et résultat
- `npm test` : 165 contrôles, 165 bons.
- `tools/test-voix-famille.mjs` : 24 essais. `tools/test-cabinet-un-arabe.mjs` : 12 écrans du professionnel, rouges avant. `tools/test-darija-des-jeux.mjs` : 23 essais, sans et avec les nouveaux sons, dans les deux écritures. `tools/test-page-partagee.mjs` : 6 essais, rouges sur la 11.18.
- 1 794 suites de gestes tirées au hasard dans la fenêtre (écrire, enregistrer, écouter, refuser le micro, fermer le cadenas, quitter) : aucun défaut. Le même essai, sur le code d'avant la relecture, en trouvait 15 sur 199.
- Avant et après comparés sur les 134 jeux, 3 réglages et 5 langues : sans enregistrement, seuls B.12, B.15 et C.9 changent, en darija.
- Navigateurs, sur les machines de GitHub : NAVIGATEURS_A_REMPLIR

## Vérifié sur quels appareils
Des navigateurs de type iPhone et Android, sur les machines de GitHub. **Aucun vrai téléphone, aucune vraie tablette, aucun vrai micro.** Le bouton « retour » d'Android, fenêtre ouverte, n'a pas été essayé. Aucun parent ni professionnel ne l'a essayé.

## Questions pour Aziz
- Les sons, après son écoute.
- La mise en ligne, seulement quand il aura tout vu.
