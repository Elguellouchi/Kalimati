# Sécurité de l'enfant et vieux iPhone — réparations

**Préparées seulement, sur la branche `securite-enfant-vieux-iphone`.** Rien n'est en ligne. Le numéro de version ne change pas (11.21). Une mise en ligne demande un nouveau oui écrit d'Aziz.

Partie de la 11.21 préparée (1cc24cd8). Quatre sons neufs, acceptés par Aziz le 1er janvier (19e passage). Les phrases n° 628 à 638 sont acceptées par Aziz depuis le 1er janvier. Seule la n° 639, pour l'adulte, attend sa lecture.

## Ce qui change pour l'enfant
- **Onze ordres sortent du jeu « 10 consignes simples » (C.1)** : Ouvre la bouche, Ferme les yeux, Tourne-toi, Couche-toi, Fais un bisou, Fais un câlin, Enlève ta chaussure, Ouvre la porte, Ferme la porte, Chut (doigt sur la bouche), Viens t'asseoir à côté de moi. Il en restait 39 ; avec les trois neuves, et « Donne la main » remplacée, il y en a 41. « Ferme la porte » (n° 24) n'était pas dans la liste acceptée : c'est une demande du gardien de l'enfant, et une seule ligne la remet.
- **Quatre consignes neuves**, phrases 628 à 631, avec leur son en darija : « Ouvre le livre », « Tourne sur toi-même » et « Donne la main pour traverser » dans C.1 ; « Range le crayon et assieds-toi » dans C.3, onglet « En vrai ». Détail : `consignes-neuves-c1-c3.md` dans le dépôt.
- **Le geste « bisou » sort des jeux de gestes (D.1 et D.4).** Il reste 19 gestes.
- **« Ferme la porte et assieds-toi » sort de « Consigne à deux éléments » (C.3).** Avec « Range le crayon et assieds-toi », il y a 5 consignes doubles. Elle était dans la liste acceptée.
- **Les anciennes notes restent et comptent.** Dans le fichier exporté, un ordre retiré n'a plus que son numéro (cmd33).
- **Dans les trois jeux du repas (V.1, V.2, V.3), manger ne fait plus rien gagner** : ni étoile, ni jeton, ni niveau, ni applaudissement. Dans V.1, l'assiette répond à chaque toucher. Dans V.2, l'assiette vide reste vide ; l'enfant la touche pour la remplir.
- **Dans les trois écrans des toilettes (X.1, X.3, X.4) et avec le bouton 🚽, même règle.** « Ce n'est pas grave » reste après un accident.
- **« Vocaliser pendant l'échange » (F.3)** : après l'écoute, l'enfant voit et entend la même chose, qu'il ait fait un son ou non. Pendant l'écoute, les bulles de la loutre montent encore avec sa voix. Son silence n'est plus compté contre lui, sauf le cas n° 25 plus bas.
- **« Bonjour » (L.1)** : l'enfant ne lit plus qu'il s'est tu, et 👋 répond toujours. Trois silences de suite peuvent encore faire tomber son niveau, comme dans la version publique.

## Ce qui change pour l'adulte
- Une des cinq fiches « Que faire à chaud ? » est cachée, pas effacée : « Auto-agression ou mise en danger ».
- F.3 dit « Meilleure suite : 3/9 échanges avec un son (but 5/10) », sans pourcentage.
- Les sept jeux sans gain (V.1, V.2, V.3, X.1, X.3, X.4, F.3) gardent leurs notes. La règle est écrite une seule fois, dans `modules/essais-comptes.js`.

## Les vieux iPhone
**La cause :** quatre recherches de texte employaient une écriture que Safari ne connaît pas avant iOS 16.4. Une seule suffit à empêcher l'ouverture. L'écran restait sur « Kalimati met du temps à s'ouvrir ». Une des quatre est là depuis la 11.01, donc aussi dans la 11.12 (App Store) et la 11.19 (site). Les trois autres sont nées dans la 11.21.

**La réparation :** les quatre recherches sont réécrites. 0 différence sur 13 301 402 textes, essayés par une autre personne que le codeur. `modules/vieux-iphone.js` ajoute deux outils qui manquent avant iOS 15.4. `tools/vieux-iphone.mjs` refuse le retour de ces écritures dans tout le code servi. Quelques formes rares passent encore ; elles sont écrites dans l'outil.

**Ce qui est prouvé, sur les machines de GitHub :**

| Où | Avant | Après |
|---|---|---|
| iPhone simulé d'Apple, iOS 15.5 | bloqué | s'ouvre, en 10 secondes environ |
| iPhone simulé d'Apple, iOS 16.0 | bloqué | s'ouvre ; lent la toute première fois (défaut n° 36) |
| iPhone simulé d'Apple, iOS 16.4 et 18.5 | s'ouvre | s'ouvre |
| Moteur de Safari 15.0, 15.4, 16.0 et 16.4, sur ordinateur | bloqué | s'ouvre ; les 134 jeux s'ouvrent en darija et en arabe |

Le moteur 16.4 essayé sur ordinateur ne connaît pas encore cette écriture : c'est pour cela qu'il était bloqué aussi.

**Pas prouvé :** un vrai vieil iPhone. Les deux outils pour iOS 15.0 à 15.3 sont essayés en simulation seulement, car le moteur 15.0 les avait déjà. L'application de l'App Store demande iOS 16.0 au moins ; elle n'a pas été construite ici.

## Comment c'est vérifié
- **Dernier code, 74cbef31 : 170 contrôles sur 170 ; navigateurs de GitHub, 1 380 essais bons, 0 rouge, sept groupes sur sept (passage 53178981313).** Quatre vieux moteurs de Safari : 134 jeux sur 134 (passage 53178986576). Sur un code du même après-midi (95d23d3a), un essai ancien et fragile, `demenagement-cloudflare.spec.mjs:130`, a été rouge une fois ; cause pas trouvée. Sept tours de relecture de plus le 1er janvier après-midi ; le dernier donne son accord. Les lignes qui suivent parlent du code d'avant (761b6289).
- Un contrôle devenait rouge le soir : l'heure de l'essai avançait d'un côté et pas de l'autre. Réparé dans l'outil d'essai. L'application n'était pas en cause.
- 170 contrôles sur 170, sur le dernier code.
- Navigateurs de GitHub : 1 380 essais bons, 0 rouge, sept groupes sur sept, sur le code du matin (761b6289, passage 53143519671). Les trois codes d'avant aussi : sept sur sept (passages 53124529963, 53134575119, 53139620184). Un passage de la nuit, sur un texte seul (53092891748), avait un rouge : un essai ancien et fragile, pas touché par ce travail. Sa cause n'est pas trouvée.
- `tools/test-securite-enfant.mjs` : 72 essais. Les 23 derniers sont du 1er janvier. Chacun a été vu rouge avant la réparation, ou devant une faute faite exprès.
- Fautes faites exprès par les relecteurs : celles qui passaient au premier tour sont maintenant vues. Au moins neuf autres passent encore l'essai de sécurité. Aucune n'est dans le code.
- La liste générale de 25 fautes de l'équipe : 12 vues, 13 pas vues, comme avant ce travail. Pas relancée le 1er janvier.
- Contrôle du design : aucun nombre ne monte.
- Relectures par des personnes qui n'avaient pas codé : six de la nuit, puis sept le 1er janvier : quatre pour le code, trois pour l'enfant. Les refus sont levés. Ces « personnes » sont Claude, pas des professionnels de santé.

## Défauts connus qui restent : 54
**Les n° 1 à 3 et 38 sont réparés. Les n° 37 à 51 sont écrits dans l'exemplaire d'Aziz, les n° 52 à 58 plus bas.**


**Les numéros 4 à 36 étaient déjà connus cette nuit :**
4. « Bonjour » : trois silences de suite font passer du niveau 11 au niveau 1.
5. « Bonjour » : une réponse après 5 secondes est notée « non réussi ».
6. « Bonjour » : l'enfant voit une barre de 5 secondes se vider.
7. X.3 : « Accident » est le seul bouton qui parle ; dix touchers font dix faux accidents.
8. X.1, X.3, X.4 sont des carnets d'adulte, ouverts à l'enfant. À faire en premier.
9. Une famille qui ne fait que F.3 lit « 0 essais aujourd'hui » et « Essais notés 0 » à côté de « 20 essais ».
10. Chez le professionnel, F.3 dit seulement « En cours ».
11. Un professionnel qui a l'ancienne version voit un saut dans la courbe, et une fois un faux « Léger recul ».
12. « Ma journée » et X.2 récompensent encore les repas et les toilettes.
13. L'enfant voit des titres d'adulte (« Réduire les accidents de 50 % »).
14. F.6 : un « non » tout court est lu « pas encore ».
15. A.4 : demander de l'aide est noté non réussi.
16. K.2 « Le docteur » ne dit pas « à la poupée ».
17. Écriture : « Précision 42 % » est affiché.
18. La voix qui lit l'écran dit « Toilettes, 12 sur 4 ».
19. « Thérapeute » s'affiche « الطبيبة » en darija.
20. La liste de C.1 saute des numéros.
21. Des sons de F.3 notés par un téléphone à la mauvaise date ralentissent l'ouverture (0,9 seconde pour 15 000 échanges).
22. Le nombre d'essais « depuis le début » baisse pour une famille qui jouait à F.3.
23. P.3 et A.2 : la date d'un objectif atteint, perdu puis atteint de nouveau peut être trop tardive.
24. iOS 15.0 à 15.3 : Kalimati s'ouvre, mais dix fenêtres ne s'ouvrent pas (choix de la langue, modifier une carte, photo…).
25. F.3 avec deux téléphones : les silences de l'un se glissent entre les sons de l'autre. « 5/5, atteint » peut devenir « 3/10, en cours ».
26. F.3 : le micro mesure seulement le volume. Une toux ou la télé compte comme un son.
27. « Nos vraies photos » garde une case « bisou » quand la famille avait déjà une image pour ce geste.
28. Après la mise à jour, une famille qui avait P.3 ou A.2 grâce à F.3 peut lire « à consolider ».
29. Un téléphone pas mis à jour garde l'ancien comportement : ordres retirés et silences comptés.
30. V.2 : l'assiette vide ne dit pas qu'on peut la toucher. Conseil : un bouton « ➜ Encore » dessous. *Vient de cette réparation.*
31. V.2 : toucher l'endroit d'un morceau déjà piqué ne fait rien.
32. V.1 : sans réglage spécial, l'assiette se serre peu. Conseil : foncer aussi le bord. *Mieux qu'avant, où rien ne bougeait.*
33. F.3 : « ➜ Encore » est caché sous la barre du bas, sur un petit écran.
34. « Bonjour » : la réponse de Nour est cachée sous la barre du bas, sur un petit écran.
35. Darija, V.2 : deux mots pour la fourchette sur le même écran, « فرشيطة » et « شوكتي ».
36. iOS 16.0, site seulement : la toute première ouverture a pris de 45 à 105 secondes sur l'iPhone simulé, avec le message « Kalimati met du temps à s'ouvrir ». Le site range d'abord sa copie sans internet, et ce rangement y est lent. Les fois suivantes, il s'ouvre normalement. Cette attente (120 secondes au plus) existe depuis la 11.13. Conseil : ne pas attendre plus de 20 secondes. iOS 16.1 à 16.3 : pas essayés.

52. C.3, avec internet : l'onglet « En vrai » n'existe pas. Les 5 consignes doubles, dont la neuve, se voient seulement sans internet. Même cause pour « Nomme » dans Q.1. Ancien, depuis la 10.22.
53. Carnet : toucher la raison proposée l'enlève, et rien ne le dit. Un parent peut la toucher pour confirmer. *Vient de cette réparation.*
54. Carnet : la ligne « suggérée automatiquement » reste écrite quand l'adulte a tout enlevé.
55. Carnet, en darija : les noms des cases sont en arabe de l'école.
56. Carnet : une douleur écrite seulement dans le texte de la note n'empêche pas Kalimati de proposer une raison.
57. C.1, en lettres latines, petit téléphone : la liste coupe « Donne la main pour traverser ». « Texte pour l'adulte » la montre en entier.
58. Carnet : une case cochée par erreur et retouchée en moins de 0,6 seconde reste cochée.

Cette liste n'est pas complète : elle contient ce que les relectures ont trouvé autour de ces réparations. Le reste de l'application n'a pas été relu ici.

## Pas vérifié
- Aucun vrai téléphone, aucun vrai micro, aucune vraie voix qui lit l'écran.
- Aucun parent, aucun professionnel de santé, aucun enfant.
- L'effort du modèle qui a codé : pas vérifiable. Le modèle demandé était Opus 5.6.

## Si cela sort un jour
- Deviennent faux : la carte des écrans et des boutons, et toute image montrant les étoiles du repas, le geste « bisou » ou un ordre retiré. Les images des stores et les publications n'ont pas été relues une par une pour cela.
- Retour en arrière : toutes les versions de la 11.01 à la 11.21 d'avant ne s'ouvrent pas sur un iPhone plus ancien qu'iOS 16.4.
