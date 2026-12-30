# Version 11.19 — La voix et les mots de la famille, dans les jeux

**Préparée seulement, sur la branche `voix-dans-les-jeux`.** Rien n'est en ligne. Une mise en ligne demande un nouveau oui écrit d'Aziz.

Partie de la 11.18 (`lot-1-reparations`, 51bfe80), en ligne sur le site depuis le 30 décembre à 18:48.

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
- **Les jeux parlent en vraie darija** : 45 verbes et 38 phrases, relus par Aziz. Chacun a maintenant son son, enregistré et accepté.
- **La page partagée d'un professionnel** se lit de droite à gauche en arabe et en darija. Elle n'a plus qu'un seul arabe, et son titre est en arabe.
- **La fenêtre de la voix est plus nette** : « Arrêter » a un fond et un bord, chaque fenêtre a un bord visible, et la darija garde un seul mot pour le même geste.
- **Cinq défauts vus par les testeurs simulés sont réparés** (partie « Défauts des testeurs simulés », plus bas). Le plus important : le dessin d'une carte grandit enfin avec elle.
- **Les images et les sons arrivent même quand la mémoire du téléphone ne répond plus** (sur le site). Avant, l'application s'ouvrait, mais des cartes restaient sans image ni voix. Aziz a dit « Oui, ajoute-la » le 30 décembre à 20:46.

## Exigences faites
| Demande | Fait |
|---|---|
| Enregistrer dans les jeux | Les 134 jeux ouverts un par un. Le 🎙️ est à côté de chaque 🔊 de consigne. |
| Changer les mots | Dans la même fenêtre. Pour une phrase dont les mots changent à chaque fois, elle propose les mots un par un. |
| Vraie darija | `modules/darija-des-jeux.js`. Une question n'est jamais à moitié darija. |
| Page partagée | `modules/impression.js` écrit le sens de lecture. `data-arabe="ecole"` donne un seul arabe aux pages des professionnels. |

## Les sons des 17e et 18e passages
Aziz a écouté les 69 sons le 30 décembre à 18:48 : 66 acceptés, 3 à refaire.
- **66 sons rangés**, chacun avec l'essai qu'il a choisi : 52 nouveaux, 2 anciens remplacés (vélo, puzzle) et 12 anciens confirmés. Comparés à la page d'écoute, image audio par image audio : 66 sur 66 identiques, sur 3 978 images. Aucun réencodage ; seul le volume est réglé, par pas sans perte.
- **Pourquoi ces trois-là, d'après la mesure** (il ne l'a pas dit) : le « ط » de « كيمشط » fondait dans le mot suivant ; le premier « ن » de « ننعسو » était deux fois trop court ; le début de « موتلّات » était coupé. La consigne donnée à la voix a changé pour chacun.

Aziz a écouté les 9 sons du 18e passage le 30 décembre à 19:55 : les 9 acceptés, aucun à refaire. Les trois refaits, « ماما كتسول: نخرجو؟ », et cinq phrases de « Parler » qui n'avaient aucun son.
- **9 sons rangés**, chacun avec l'essai choisi. 9 sur 9 identiques à la page d'écoute, sur 603 images audio.
- **« Triangle » est revenu** dans les jeux en darija. Plus aucun mot n'attend son son.
- **Les sons refusés n'existent plus dans l'application** : cherchés, octet par octet, dans les 3 965 sons.
- **Chaque son joue là où l'enfant l'entend**, essayé dans les deux écritures : les 45 questions de C.9, les 6 demandes de L.6, « triangle » dans B.15, et les phrases rapides de « Parler », touchées une par une.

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

## La fenêtre de la voix, plus nette
- **« Arrêter » se voyait peu** : le bouton changeait la couleur d'un bord qu'il n'a pas. Il a maintenant un fond et un bord, dans la fenêtre des jeux, dans la carte de « Parler », dans la routine, les histoires, le cahier de vie et le jeu d'imitation.
- **Le bord de la fenêtre ne se voyait pas** sur les vues d'un grand téléphone et d'une tablette : la page derrière devait être floue, et Safari avant la version 18 demande ce flou autrement. Le thème « Doux » enlève aussi les ombres. Chaque fenêtre a maintenant un vrai bord, et le flou est écrit des deux façons.
- **Deux mots pour le même geste** dans une seule ligne en darija : « لمسو » et « ضغطو على ». Il ne reste que « ضغطو على », le plus utilisé (phrases n° 476 à 478).

## Défauts des testeurs simulés
Chaque défaut a son essai dans `tools/e2e/defauts-testeurs.spec.mjs` : rouge sur le code d'avant, vert après, sur un type iPhone et un type Android.
- **A. Dans le cabinet, la page descendait seule après une fiche reçue** : le message était toujours amené au milieu, même déjà visible. `mettreEnVue` ne bouge plus rien quand tout est déjà à l'écran.
- **B. À 320 points, « Oups, je me suis trompé ! » passait sous le bord** : les mots proposés prenaient une hauteur de deux lignes. Ils tiennent sur une seule. Si le troisième ne rentre pas, il n'est pas montré.
- **C. Une bande vide restait sur l'accueil après un changement de langue** : la barre des temps gardait la hauteur de l'ancienne langue.
- **D. Plus la carte était grande, plus le dessin était petit** : la hauteur était fixée à 42 points, et la marge grandissait avec la largeur. Téléphone tenu de côté, « Très grandes » n'avait plus de dessin du tout. Le dessin prend maintenant la place que la carte lui laisse. Aucune carte ne bouge.
- **E. Le journal des moments difficiles avait des réponses déjà cochées.** Plus rien n'est coché : ni ce qui s'est passé, ni l'intensité, ni le message à la place, ni le lieu, ni l'adulte, ni la durée. Sans les deux premières réponses, l'écran dit ce qui manque, et n'efface rien. Les observations déjà notées ne changent pas.

Cas semblables, trouvés en cherchant :
- **Le deuxième mot d'une carte se coupait** sur un petit téléphone (« C'est quoi ? » : il restait « شنو » seul). Mesuré dans tous les dossiers, 93 cartes, de 320 à 412 points de large : jusqu'à 26 cartes avec un mot coupé avant, aucune après, en français, en darija et avec deux langues. Le petit texte se serre un peu, et le dessin de quelques cartes cède la place.
- **Trois puzzles** (B.2, B.14 et le puzzle à deux) avaient « Réalisé sans aide » coché d'avance. L'adulte touche maintenant « Sans aide » ou « Avec aide ». Aucun des deux n'est mis en avant.
- **Le résumé du psychologue** comptait un moment sans réponse comme « aucun message à la place ». Il compte seulement les moments où l'adulte a répondu. Une ancienne fiche garde ses nombres.
- **D'autres messages** bougeaient la page sans besoin : l'éditeur de carte et les paquets d'images.

## La réparation des images
Elle vient de la branche `reparation-rangement-muet`, réunie ici.
- **Le défaut** : sur le site, le téléphone garde les images et les sons pour les donner sans internet. Il arrive, surtout sur iPhone, que cette mémoire ne réponde plus. Le code de l'application avait une limite d'attente depuis la 11.13. Les images, les sons et les listes n'en avaient pas.
- **Ce qui change** : après quatre secondes sans réponse, l'image ou le son est demandé au site. La copie du téléphone garde la main si elle répond, même tard. Quand tout va bien, aucune demande de plus.
- **Avec les nouveaux sons** : un son refait garde son nom (« triangle »). Essayé avec une mémoire qui se tait à neuf moments de la mise à jour : une seule version à la fois, et jamais l'ancien son à la place du nouveau, ni l'inverse.
- **Essais** : `tools/test-rangement-muet.mjs` (10) et `tools/test-rangement-muet-mise-a-jour.mjs` (5, dont 3 rouges sans la réparation). Essayé aussi en partant du vrai code de la 11.18.

## Exigences non faites et pourquoi
- **36 textes de la fenêtre** (n° 405 à 440), **31 écritures en lettres latines** (n° 441 à 471) et **7 phrases des réparations** (n° 472 à 478) attendent sa lecture.
- **Deux écritures en lettres latines** diffèrent déjà dans l'application : « njma » et « nejma », « Murab3a » et « mrebba3 ». Une seule restera, après sa réponse.
- **Les 8 autres défauts des testeurs simulés** sont proposés, pas décidés. Rien n'est fait.

## Défauts connus qui restent
1. Dans les jeux, d'autres phrases restent en arabe de l'école : « ما اسمك؟ » (H.1), la météo (U.4), le repas (V.1 à V.3), et environ 150 textes en tout. Ils sont déjà dans le tableau « Arabe classique par écran », avec une proposition, et attendent la lecture d'Aziz.
2. En lettres latines, trois boutons de « Parler » ne s'écrivent pas comme ils se disent : « Tsenna, kanwjed jomla dyali », « Hadi ghir de7ka » et « Wa 3fwan, ghlte ». C'était déjà là. En lettres arabes, l'écriture et le son sont pareils.
3. Hors du cabinet, les écrans d'adulte mélangent encore la darija et l'arabe de l'école. C'était déjà là.
4. L'objectif D.3 demande 3 chansons différentes. En arabe et en darija, il n'y en a que 2 : il ne peut pas être atteint. C'était déjà là en lettres arabes. En lettres latines, les 3 chansons étaient en français. Il faut écrire une troisième chanson, avec les mots d'Aziz.
5. Un mot changé après « le » ou « la » en français, ou collé à un autre mot en darija, ne change pas dans la phrase. C'est voulu : la phrase serait fausse. L'adulte peut changer la phrase entière.
6. Quand l'adulte choisit la darija en lettres latines, 87 jeux sur 134 gardent au moins une phrase en français à l'écran. **Dans au moins 53 jeux, l'enfant l'entend aussi, lue par la voix française du téléphone** : 377 phrases ou mots relevés. Au moins 255 ont pourtant déjà leur son en darija. C'était déjà là, un peu plus souvent : 58 jeux dans la 11.18, comptés de la même façon. En lettres arabes, l'écriture par défaut, c'est zéro. Pour réparer : écrire ces phrases en lettres latines, à faire relire par Aziz, et jouer le son déjà enregistré.
7. Téléphone de 320 points, taille « Moyennes » : quand un mot a deux lignes, le dessin de sa carte est un peu plus petit que les autres. Le mot entier passe avant.
8. Téléphone tenu de côté : les quatre tailles ont la même hauteur de carte. Le dessin ne grandit donc presque pas de « Moyennes » à « Très grandes ».
9. Dans le journal des moments difficiles, l'heure est toujours remplie avec l'heure du moment. La « fonction supposée » est encore proposée toute seule après les réponses de l'adulte.
10. En arabe, une seule carte (« الأخصائي / الأخصائية ») reste un peu coupée, sur un téléphone de 360 points de type iPhone.
11. En amazigh, de 1 à 17 mots sur 93 restent coupés sur les petites cartes. C'était déjà là, un peu plus souvent. Le travail sur l'amazigh est en pause.
12. À 320 points, « Pause » s'écrit « Pau… » dans la barre du haut. C'était déjà là.
13. En darija, au moins 86 jeux sur 134 disent encore un ou plusieurs sons plus anciens, qui ne sont pas dans la liste des sons acceptés par Aziz : 668 sons différents. 31 jeux n'ont dit que des sons acceptés. Dans 17 jeux, rien n'a été entendu : surtout des fiches d'adulte. Les plus entendus : « مزيان بزاف! », « زوين » et « نختارو ملصق. » (24 jeux chacun). Aucun jeu n'a parlé avec la voix du téléphone. Compté en ouvrant chaque jeu plus de 100 fois, avec des touchers au hasard, cadenas fermé. Le nombre peut être un peu plus grand. Le détail par jeu n'est pas dans le dépôt.
14. Sans internet, une mémoire qui ne répond plus bloque encore Kalimati sur le site : il n'y a plus d'autre endroit où prendre les images. Sur l'iPhone où cette panne a été vue, un redémarrage l'a réglée. La réparation agit seulement une fois la 11.19 installée : pendant la mise à jour, la 11.18 travaille encore. L'application des stores ne passe pas par cette mémoire.

## Tests lancés et résultat
- `npm test` : 167 contrôles, 167 bons.
- `tools/e2e/defauts-testeurs.spec.mjs` : 12 essais. Sur le code d'avant (ef8ee64), les 12 sont rouges, sur un type iPhone et sur un type Android. Après, les 12 sont verts sur les deux.
- `tools/test-voix-famille.mjs` : 25 essais. `tools/test-cabinet-un-arabe.mjs` : 12 écrans du professionnel, rouges avant. `tools/test-darija-des-jeux.mjs` : 28 essais, sans les nouveaux sons, puis avec les vrais sons rangés, dans les deux écritures. `tools/test-page-partagee.mjs` : 6 essais, rouges sur la 11.18.
- 1 794 suites de gestes tirées au hasard dans la fenêtre (écrire, enregistrer, écouter, refuser le micro, fermer le cadenas, quitter) : aucun défaut. Le même essai, sur le code d'avant la relecture, en trouvait 15 sur 199.
- Avant et après comparés sur les 134 jeux, 3 réglages et 5 langues : sans enregistrement, seuls B.12, B.15 et C.9 changent, en darija.
- Navigateurs, sur les machines de GitHub : 1 334 essais bons, aucun raté, dans les 6 groupes, sur des types iPhone et Android (980e81e, tout réuni). Avec les 9 sons, avant la réparation des images : 1 334 bons, aucun raté (891d08f). Un passage d'avant avait deux rouges, le même essai sur les deux types de téléphone : voir la ligne suivante.
- **Un essai changé, et pourquoi.** « Une famille en 11.12 » demandait qu'aucun son ne soit téléchargé pendant la mise à jour. C'était vrai tant qu'aucun son ne changeait. La 11.19 en apporte 63 (0,6 Mo). L'essai compare maintenant les deux versions, et demande exactement ces 63 sons, une fois chacun, et rien de ce que la famille a déjà. Un essai de plus part de la 11.18, la version du site : l'ancien « triangle » laisse la place au nouveau, même sans internet.

## Vérifié sur quels appareils
Des navigateurs de type iPhone et Android, sur les machines de GitHub. **Aucun vrai téléphone, aucune vraie tablette, aucun vrai micro.** Le bouton « retour » d'Android, fenêtre ouverte, n'a pas été essayé. Aucun parent ni professionnel ne l'a essayé.

## Questions pour Aziz
- La mise en ligne, seulement quand il aura tout vu.
