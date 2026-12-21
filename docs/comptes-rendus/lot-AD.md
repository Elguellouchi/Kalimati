# Lot AD — Voix des jeux et de l'orthophonie en darija (v10.98)

Branche : `lot-ad-voix-ortho-darija`, partie de `ios-testflight` / `lot-ac-apple` (75e69ee, build 10.97 (1097.5) testé sur iPhone).

## Ce qui change pour la famille

- Problème vu sur iPhone (TestFlight 10.97) : en darija, le jeu « Trouve le même » affichait « facteur », « verre » en français, et la voix arabe lisait ces mots français avec un accent. La consigne darija était parfois lue par la voix française, donc pas prononcée.
- Maintenant, en darija :
  - sous la bonne image, le mot darija s'affiche (« كاس », « فاكتور », « معزة ») ;
  - ce mot est dit par la voix arabe du téléphone ;
  - la consigne en lettres arabes (« لقى لي كيف كيف ») est toujours dite par la voix arabe.
- Règle générale, pour toute l'appli : un texte en lettres arabes est dit par une voix arabe ; un texte en lettres latines n'est jamais dit par la voix arabe. Une phrase qui mélange les deux est dite en deux morceaux, chacun avec sa voix.
- Les mots darija des jeux ont été comparés au DODa (Darija Open Dataset) puis choisis par Aziz, locuteur natif : 304 mots sur 304 (dont tableau صبورة, nuage سحابة, maîtresse أستاذة, la couleur orange ليموني). Les autres mots viennent du lexique déjà présent. Aucun mot n'a été inventé.
- Voix enregistrées (voix Shimmer d'OpenAI) pour les mots des jeux : faites sur le PC familial avec la clé d'Aziz, puis livrées dans l'appli. Elles passent avant la voix du téléphone. Tant qu'un mot n'a pas son son, la voix du téléphone le dit.
- Quand un mot n'a pas encore de darija, il reste en français et il est dit par la voix française (correctement). Il est noté dans le journal local, sans donnée personnelle.
- Orthophonie : « Articulation », « Phrases », « Situations » et « Parcours » disent la darija avec la voix arabe, même si l'iPhone n'a pas encore donné sa liste de voix au premier toucher. Les « paires minimales » (pain / bain) restent en français : c'est un exercice de sons français.
- En français, rien ne change.

## Exigences faites

- L AD-01 — la voix suit l'écriture du texte (lettres arabes → voix arabe ; lettres latines en darija ou en arabe → voix française ; texte mélangé coupé en morceaux). `modules/word-lang.js`, `speech.js`.
- L AD-02 — mots darija des jeux tirés du lexique, fichier fabriqué automatiquement (`tools/generer-mots-jeux-dr.mjs` → `modules/game-words-dr.js`), vérifié à chaque test. 304 mots sur 304 du catalogue des jeux ont leur darija (choix d'Aziz dans `lexique/darija-jeux-corrections.csv`, passent avant le lexique ; entrée `#<id>` pour un mot à deux sens comme « orange »).
- L AD-03 — plateau de choix (`modules/widgets.js`) : étiquettes, mot affiché après la bonne réponse, « bravo » et mot dit, en darija quand le lexique le connaît. Option `localizeWords: false` pour les exercices où le mot français est l'exercice.
- L AD-04 — en darija, une voix arabe est choisie explicitement (sur iPhone, par exemple Majed), au lieu de laisser le téléphone retomber sur la voix française.
- L AD-05 — mot cible : la carte « Facteur » est retrouvée depuis le mot du jeu « facteur » (majuscules et accents ignorés) ; sa voix et sa darija passent avant.
- L AD-06 — consignes avec un nom d'objet (« Montre : verre » → « وري: كاس »). Jamais pour un prénom, une lettre ou un mot à écrire.
- L AD-08 — voix Shimmer des mots des jeux : `tools/preparer-voix-jeux-dr.mjs` écrit la liste `scripts/voix-openai/jeux-dr.json` ; `gen-openai-voix.mjs --jeux` fait les sons sur le PC et un seul fichier `voix-jeux-dr.json` ; `--deballer` les range dans `voix/dr/jeu-<id>.mp3` et `voix/index.json`, seulement si le mot dit est le mot actuel. `sayTargetWord` joue ce son avant la voix du téléphone ; une carte CAA garde la main si elle dit le même mot ou si le parent l'a enregistrée. Les sons sont précachés comme les autres voix (liste lue dans `voix/index.json`).
- L AD-09 — puzzle (B.2, B.14, puzzle en ligne) : sur iPhone, build 1098.7, les pièces sortaient vides. Le dessin emoji était écrit sur un `<canvas>`, que WebKit laissait vide ; l'aperçu (SVG dans la page) s'affichait. Bug plus ancien que ce lot. L'image et les pièces sont maintenant faites en SVG dans la page (`modules/puzzle-scene.js`) ; une photo reste découpée sur canvas.
- L AD-10 — aide : sur iPhone, la main montrait la bonne réponse dès l'ouverture (mot nouveau : aide à 0 s ; démo du premier lancement tout de suite). Maintenant l'enfant a toujours 3 s (`FIRST_LOOK_MS`, `modules/trial-engine.js`) : mot nouveau 3 s, 3 s, 3 s, puis 4 s, puis le délai choisi par l'adulte. La démo muette attend aussi 3 s, et ne se joue pas si l'enfant a déjà répondu. « Pas d'aide » reste sans aide. Tests Lot R, S, Q et A mis à jour sur ce nouveau délai.
- L AD-11 — règle d'Aziz (21/12) : en darija, jamais un mélange darija + français. Consignes des jeux (« وري لي quelque chose de la nature » → « وري لي شيئاً من الطبيعة »), 89 étapes des séquences (« نغسل سناني » : les 8 étapes étaient en français), titres d'hygiène et bouton « Fermer » (routines, coin calme, « Sur moi »). Darija quand elle existe, sinon arabe classique (`modules/arabe-repli.js`). Un texte d'interface sans darija prend l'arabe classique de l'appli avant le français. Liste à relire : `docs/comptes-rendus/lot-AD-arabe-classique.md` (150 lignes).
- L AD-07 — orthophonie et parcours branchés ; tri d'images (`sorter`) et renforçateurs disent aussi le mot darija ; 3 nouveaux fichiers précachés ; version 10.98 partout (web, Android 1098, iOS 10.98 build 1098).

## Exigences non faites et pourquoi

- Voix Shimmer : 304 sons faits par Aziz sur son PC le 21/12. Les 304 sont livrés dans l'appli (`voix/dr/jeu-<id>.mp3`), silences du début et de la fin coupés, 64 kbit/s comme les autres voix. Forêt (غابة), pyjama (پيجامة) et radis (فجل) étaient muets au premier essai ; refaits à 15:48.
- Personne n'a encore écouté les 304 sons : à écouter sur iPhone.
- Les textes d'orthophonie écrits seulement en français (questions des « Situations », mauvais choix, sons du « Parcours », mélodie de la voix) restent en français, avec la voix française. Les traduire demande de nouveaux textes darija relus par un locuteur natif.
- Le bandeau « Mode parent : touchez le petit 📷… » et d'autres textes restent en français en mode arabe et darija : c'est le lot déjà ouvert sur les textes français en mode AR.
- Arabe standard : le lexique n'a pas encore de mots en arabe standard. En mode arabe, un mot de jeu français est dit par la voix française (plus jamais par la voix arabe).

## Tests lancés et résultat

Voir la PR : sortie de `npm test` (100 % vert) et de `node tools/test-lot-ad.mjs`. Nouveau test navigateur `tools/e2e/lot-ad-voix-darija.spec.mjs` (lancé par la CI GitHub sur la PR).

## Vérifié sur quels appareils

- Tests Node avec une voix de téléphone simulée (voix française « Thomas », voix arabe « Majed »).
- Pas encore sur iPhone : il faut un nouveau build TestFlight (10.98), sur le oui d'Aziz.

## Questions pour Aziz

1. Écouter les sons sur iPhone (nouveau build TestFlight, sur ton oui).
2. Ensuite : fusion dans essai et nouveau build TestFlight, sur ton oui.

## Étapes sur le PC familial (PowerShell)

```powershell
cd $HOME\Downloads
Invoke-WebRequest https://github.com/Elguellouchi/Kalimati/archive/refs/heads/lot-ad-voix-ortho-darija.zip -OutFile kalimati-voix.zip
Expand-Archive kalimati-voix.zip -DestinationPath kalimati-voix -Force
cd kalimati-voix\Kalimati-lot-ad-voix-ortho-darija\scripts\voix-openai
node gen-openai-voix.mjs --env "C:\Users\HP\Projets\b2b-contact-platform\.env" --jeux
```

Le fichier à envoyer est `voix-jeux-dr.json`, dans ce même dossier. Il ne contient pas la clé. Si la commande s'arrête, la relancer : les mots déjà faits sont gardés.
