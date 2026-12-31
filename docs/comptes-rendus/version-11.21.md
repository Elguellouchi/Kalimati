# Version 11.21 — La darija en lettres latines, écrite et dite partout

**Préparée seulement, sur la branche `darija-lettres-latines`.** Rien n'est en ligne. Une mise en ligne demande un nouveau oui écrit d'Aziz.

Partie de la 11.19 (a32ea90), en ligne sur le site depuis le 30 décembre 2026 à 22:08. Le numéro 11.20 est déjà pris par une version de secours.

C'est la réparation du défaut n° 6 de la 11.19. Un adulte peut choisir d'écrire la darija en lettres latines (« Fin kayn l-kelb ? »). Dans cette écriture, des jeux parlaient français avec la voix du téléphone, et l'écran restait en français.

## Ce qui change pour la famille
Seulement quand l'adulte a choisi les lettres latines. En lettres arabes, l'écriture par défaut, rien ne change.
- **L'enfant entend la même darija dans les deux écritures.** Les mêmes sons, dans les mêmes jeux. Jamais la voix française du téléphone.
- **L'écran est en darija, en lettres latines** : les jeux, l'accueil, « Parler », la journée, les émotions, et les écrans de l'adulte.
- **Une seule écriture à la fois.** La deuxième ligne en lettres arabes et le rappel « FR · … » ne sont plus là.
- **Ce que l'enfant lit ou écrit comme exercice reste en lettres arabes** : les lettres, les syllabes, les mots à épeler (Q.1 à Q.7, S, T.1 à T.4, les aimants). Le modèle et les pièces à toucher ont la même écriture. Une syllabe que l'enfant dit seulement est en lettres latines (« fa · ra · cha »).
- **Aucun nouveau son.** Tous les sons étaient déjà là.
- **Les voix mises en 11.19 restent.** Dans cette écriture, une phrase pas encore traduite était rangée sous son texte français. Elle est retrouvée sous sa darija, avec la voix et les mots de la famille.

## Les causes
1. **La langue et l'écriture étaient mélangées.** L'écran changeait le français en darija seulement quand l'écriture était arabe. En lettres latines, rien ne le faisait.
2. **Le contenu des jeux suivait l'écriture.** Comptines, phrases et lettres étaient les françaises en lettres latines.
3. **Un texte français sans darija connue partait à la voix française du téléphone.**
4. **Un mot glissé dans une phrase restait en français** (« Nketbou l-kelma : tête », « molsa9 dyal Fennou le petit fennec »), même quand la phrase était traduite. En lettres arabes, l'écran relit la phrase entière et le traduit ; en lettres latines, rien ne distinguait plus ce mot du reste. Chaque table de textes passe maintenant par la même fonction (`bout`).
5. **La vieille darija écrite sans chiffre était prise pour du français** (« Nakoul » devenait « Aakol », en arabe de l'école).
6. **Une phrase déjà écrite pouvait être relue comme du français** (« La choukran » devenait « Choukran »).

## Comment c'est réparé
- `ditEnArabe` dit la langue : elle choisit la voix et le contenu. `wantsArabic` dit seulement si l'écran s'écrit en lettres arabes.
- En lettres latines, l'écran prend la même darija que les lettres arabes, puis l'écrit mot par mot avec `modules/ecriture-latine.js` et sa table `modules/section-i18n-dr-latin.js` (6 596 mots). Les mots déjà acceptés par Aziz passent avant tout.
- La table n'est ouverte que dans cette écriture. Elle pèse 124 Ko (48 Ko à télécharger) et marche sans internet.
- L'écran retient ce qu'il a écrit : une copie n'est jamais traduite une deuxième fois.
- « l- » ne reste plus seul au bout d'une ligne, et « ? » ne passe plus seul à la ligne. Les codes et les adresses ne reçoivent aucun signe caché : on peut les copier.

## Choix faits, à dire à Aziz
- **Les écrans de l'adulte passent aussi du français à la darija**, ou à l'arabe de l'école quand la darija n'est pas encore écrite. C'est sa règle du 21 décembre. Un adulte peut trouver l'arabe de l'école en lettres latines plus dur à lire que le français d'avant. Il peut dire non.
- **Les lettres et les mots à lire restent en lettres arabes.** Avant, ces jeux montraient des lettres et des mots français dans cette écriture.
- **Environ 200 anciens textes en lettres latines sont réécrits**, pour dire les mêmes mots que la voix. Exemple : « La glace ta7 f l-ard » devient « L-glas ta7 f l-ard », comme la voix.
- **17 phrases déjà acceptées** (n° 294, 296, 298, 300, 302, 314, 335, 336, 344, 347 à 350, 379, 387, 391 et 396) gardent ses mots. Seul le nom du bouton cité change, car le bouton s'écrit maintenant en darija.
- **16 phrases déjà acceptées en lettres arabes** (n° 367 à 377, 398 et 472 à 475) restaient en français ou en lettres arabes. Elles s'écrivent maintenant en lettres latines.
- **Un mot emprunté garde son écriture française** : canapé, crème, supermarché.
- **Le scratch se dit « السكراتش »**, le mot validé par Aziz le 22 décembre. Un seul texte disait encore « اللصاق » : l'objectif U.2, que l'adulte lit (n° 556 du tableau). Aucun son n'existait pour cette phrase. « لصاق » reste le mot de la colle.

## Exigences non faites et pourquoi
- **81 lignes attendent sa lecture**, n° 479 à 559. Elles portent la plupart des mots nouveaux. Le reste a été écrit avec les mêmes règles, sans relecture par une personne.
- **57 mots des jeux s'écrivent de deux façons** (n° 559) : « Teffah » sous l'image, « teffa7 » dans la phrase. Rien ne change sous les images avant sa réponse.
- **« njma » ou « nejma » (n° 463), « Murab3a » ou « mrebba3 » (n° 462)** : sa réponse est attendue depuis la 11.19.

## Défauts connus qui restent
1. Dans les jeux, environ 150 textes restent en arabe de l'école : « ما اسمك؟ » (H.1), la météo (U.4), le repas (V.1 à V.3). Ils attendent la lecture d'Aziz, dans le tableau « Arabe classique par écran ». En lettres latines, ils s'écrivent maintenant « Ma ismok ? ».
2. Hors du cabinet, les écrans d'adulte mélangent encore la darija et l'arabe de l'école, dans les deux écritures.
3. L'objectif D.3 demande 3 chansons différentes. En darija, il n'y en a que 2 : il ne peut pas être atteint. En lettres latines, les 3 chansons étaient en français ; elles ne le sont plus, donc ce défaut touche maintenant les deux écritures. Il faut une troisième chanson, avec les mots d'Aziz.
4. Un mot changé par la famille ne change pas après « le » ou « la » en français, ni collé à un autre mot en darija. C'est voulu : la phrase serait fausse.
5. Téléphone de 320 points, taille « Moyennes » : quand un mot a deux lignes, le dessin de sa carte est un peu plus petit que les autres.
6. Téléphone tenu de côté : le dessin ne grandit presque pas de « Moyennes » à « Très grandes ».
7. Dans le journal des moments difficiles, l'heure est toujours remplie avec l'heure du moment. La « fonction supposée » est encore proposée toute seule après les réponses de l'adulte.
8. En arabe, une seule carte (« الأخصائي / الأخصائية ») reste un peu coupée, sur un téléphone de 360 points de type iPhone.
9. En amazigh, de 1 à 17 mots sur 93 restent coupés sur les petites cartes. Ce travail est en pause.
10. À 320 points, « Pause » s'écrit « Pau… » dans la barre du haut, en français.
11. Au moins 86 jeux sur 134 disent encore un ou plusieurs sons plus anciens, hors de la liste acceptée par Aziz. C'était compté en lettres arabes ; les lettres latines jouent maintenant les mêmes sons.
12. Sans internet, sur le site, une mémoire qui ne répond plus bloque encore Kalimati.
13. Quatre noms sous les images ne disent pas le mot de la voix en lettres latines : Rincer, Gant, Collier et Port. Ils sont déjà dans la page des 124 mots, qui attend sa réponse.
14. En lettres latines, le tableau « Même réponse avec 3 personnes » (P.3) coupe ses titres de colonnes au trait d'union sur un petit téléphone. Les mots restent entiers.
15. D'anciens textes en lettres latines gardent une autre orthographe pour le même mot : « men » et « mn », « khatwa » et « khotwa », « molsa9 » et « mlesse9 ». Au moins 30 mots, relevés dans 174 textes. Ils disent le même mot que la voix.

Réparés depuis la liste de la 11.19 : le n° 2 (trois boutons de « Parler » écrits autrement que dits) et le n° 6.

## Tests lancés et résultat
- `npm test` : 168 contrôles, 168 bons.
- Un contrôle plus ancien (`tools/test-lot-al-a06.mjs`) a été rouge une fois, quand quatre groupes d'essais tournaient ensemble. Relancé seul 6 fois, puis avec les autres 3 fois : toujours bon. Il attend 150 millièmes de seconde, pas plus ; il n'a pas été changé.
- **Compte des jeux, avant et après** : 134 jeux, ouverts 4 fois chacun, avec le même tirage dans les deux écritures et cinq touchers.

| | Lettres latines, avant | Lettres latines, après | Lettres arabes, avant et après |
|---|---|---|---|
| Jeux qui passent par la voix du téléphone | 39 (141 phrases) | 0 | 0 |
| Jeux qui montrent du français | 130 | 0 | 0 |
| Jeux qui n'ont pas le même son que l'autre écriture | 46 à 49 | 0 à 3, jamais les mêmes | |

Les « 0 à 3 » viennent du moment où l'essai écoute : en recommençant, ce sont d'autres jeux, et ce sont des sons en darija. La 11.19 disait « au moins 53 jeux » : elle avait ouvert chaque jeu plus de cent fois.
- `tools/test-lettres-latines.mjs`, neuf. Chaque réparation y a son essai, rouge sur le code d'avant, vert après. Il lit tous les mots des jeux, glisse 304 mots dans quatre phrases, remplit les 63 trous des phrases de toutes les tables, et relit 4 752 phrases déjà écrites (14 changeaient avant, aucune après).
- `tools/test-voix-famille.mjs` : 26 essais, dont un neuf pour les voix mises en 11.19, rouge avant.
- `tools/e2e/lettres-latines.spec.mjs`, neuf : les 134 jeux, les écrans de l'enfant, « Parler » et les écrans de l'adulte, dans de vrais navigateurs.
- Navigateurs, sur les machines de GitHub : 1 380 essais bons, aucun raté, dans les 6 groupes, sur des types iPhone et Android (2b0760ca, le dernier code, avec le mot du scratch). Les passages d'avant ont trouvé trois vrais défauts, réparés depuis : « Nakoul » changé en « Aakol », le bouton de langue trop large sur un petit téléphone, et « Fennou le petit fennec » resté en français quand l'enfant gagne un ami.
- **À l'œil** : les 134 jeux et 11 écrans, à 360 points de large, type iPhone et type Android. Les mots coupés ont été mesurés avant et après : aucun de plus.
- **Essais changés, et pourquoi.** Le numéro de version. Les essais qui acceptaient du français ou des lettres arabes au milieu de la darija latine ne l'acceptent plus. Deux essais comparent maintenant un texte sans compter le signe caché qui colle « l- » à son mot. L'essai de la mise à jour part aussi de la 11.19, la version du site.

## Vérifié sur quels appareils
Des navigateurs de type iPhone et Android, sur les machines de GitHub. **Aucun vrai téléphone.** Aucun parent, aucun professionnel ne l'a essayé. Le site en ligne n'a pas été ouvert.

## Questions pour Aziz
- Les lignes 479 à 559 du tableau. Une case vide veut dire « d'accord ».
- La mise en ligne, seulement quand il aura tout vu.
