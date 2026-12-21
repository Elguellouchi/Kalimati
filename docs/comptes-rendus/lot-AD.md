# Lot AD — Voix des jeux et de l'orthophonie en darija (v10.98)

Branche : `lot-ad-voix-ortho-darija`, partie de `ios-testflight` / `lot-ac-apple` (75e69ee, build 10.97 (1097.5) testé sur iPhone).

## Ce qui change pour la famille

- Problème vu sur iPhone (TestFlight 10.97) : en darija, le jeu « Trouve le même » affichait « facteur », « verre » en français, et la voix arabe lisait ces mots français avec un accent. La consigne darija était parfois lue par la voix française, donc pas prononcée.
- Maintenant, en darija :
  - sous la bonne image, le mot darija s'affiche (« كاس », « فاكتور », « معزة ») ;
  - ce mot est dit par la voix arabe du téléphone ;
  - la consigne en lettres arabes (« لقى لي كيف كيف ») est toujours dite par la voix arabe.
- Règle générale, pour toute l'appli : un texte en lettres arabes est dit par une voix arabe ; un texte en lettres latines n'est jamais dit par la voix arabe. Une phrase qui mélange les deux est dite en deux morceaux, chacun avec sa voix.
- Les mots darija viennent du lexique déjà présent dans Kalimati (1 029 mots). Aucun mot n'a été inventé.
- Quand un mot n'a pas encore de darija, il reste en français et il est dit par la voix française (correctement). Il est noté dans le journal local, sans donnée personnelle.
- Orthophonie : « Articulation », « Phrases », « Situations » et « Parcours » disent la darija avec la voix arabe, même si l'iPhone n'a pas encore donné sa liste de voix au premier toucher. Les « paires minimales » (pain / bain) restent en français : c'est un exercice de sons français.
- En français, rien ne change.

## Exigences faites

- L AD-01 — la voix suit l'écriture du texte (lettres arabes → voix arabe ; lettres latines en darija ou en arabe → voix française ; texte mélangé coupé en morceaux). `modules/word-lang.js`, `speech.js`.
- L AD-02 — mots darija des jeux tirés du lexique, fichier fabriqué automatiquement (`tools/generer-mots-jeux-dr.mjs` → `modules/game-words-dr.js`), vérifié à chaque test. 254 mots sur 304 du catalogue des jeux ont leur darija.
- L AD-03 — plateau de choix (`modules/widgets.js`) : étiquettes, mot affiché après la bonne réponse, « bravo » et mot dit, en darija quand le lexique le connaît. Option `localizeWords: false` pour les exercices où le mot français est l'exercice.
- L AD-04 — en darija, une voix arabe est choisie explicitement (sur iPhone, par exemple Majed), au lieu de laisser le téléphone retomber sur la voix française.
- L AD-05 — mot cible : la carte « Facteur » est retrouvée depuis le mot du jeu « facteur » (majuscules et accents ignorés) ; sa voix et sa darija passent avant.
- L AD-06 — consignes avec un nom d'objet (« Montre : verre » → « وري: كاس »). Jamais pour un prénom, une lettre ou un mot à écrire.
- L AD-07 — orthophonie et parcours branchés ; tri d'images (`sorter`) et renforçateurs disent aussi le mot darija ; 3 nouveaux fichiers précachés ; version 10.98 partout (web, Android 1098, iOS 10.98 build 1098).

## Exigences non faites et pourquoi

- 50 mots du catalogue des jeux n'ont pas encore de darija dans le lexique. Ils restent en français, dits par la voix française : raisin, figue, brocoli, petits pois, haricot, chou-fleur, dinde, cochon, poisson rouge, hamster, hippopotame, rhinocéros, kangourou, panda, pieuvre, étoile de mer, tee-shirt, sac à dos, yeux, dents, oreilles, joues, épaules, coude, doigts, horloge, gourde, serviette de bain, gant de toilette, brosse à cheveux, couches, feutre, feuille de papier, trousse, voilier, camion de pompiers, fusée, balle, peluche, cubes, petites voitures, train électrique, cerceau, bulles de savon, flûte, losange, pilote, astronaute, cour de récréation, supermarché.
- Les textes d'orthophonie écrits seulement en français (questions des « Situations », mauvais choix, sons du « Parcours », mélodie de la voix) restent en français, avec la voix française. Les traduire demande de nouveaux textes darija relus par un locuteur natif.
- Le bandeau « Mode parent : touchez le petit 📷… » et d'autres textes restent en français en mode arabe et darija : c'est le lot déjà ouvert sur les textes français en mode AR.
- Arabe standard : le lexique n'a pas encore de mots en arabe standard. En mode arabe, un mot de jeu français est dit par la voix française (plus jamais par la voix arabe).

## Tests lancés et résultat

Voir la PR : sortie de `npm test` (100 % vert) et de `node tools/test-lot-ad.mjs`. Nouveau test navigateur `tools/e2e/lot-ad-voix-darija.spec.mjs` (lancé par la CI GitHub sur la PR).

## Vérifié sur quels appareils

- Tests Node avec une voix de téléphone simulée (voix française « Thomas », voix arabe « Majed »).
- Pas encore sur iPhone : il faut un nouveau build TestFlight (10.98), sur le oui d'Aziz.

## Questions pour Aziz

1. Je lance un nouveau build TestFlight (10.98) pour que tu testes sur ton iPhone ?
2. Les mots darija viennent du lexique (statut « brouillon »). Un locuteur natif peut-il relire au moins les mots des jeux ?
3. Pour les 50 mots sans darija : tu préfères qu'ils restent en français (choix actuel), ou qu'on les cache du jeu en mode darija ?
