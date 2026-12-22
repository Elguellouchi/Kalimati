# Lot AG — Les nouvelles voix Achird (v11.02)

Branche : `lot-ag-voix-achird`, partie de `lot-af-son` (v11.01).

## Ce qui change pour la famille

- En darija, les consignes et les étapes des jeux sont dites par la même voix que les mots (Achird).
- Deux envois sur quatre de la première liste, et la deuxième liste entière : 782 textes. La part des sons enregistrés dans les jeux passe de 26 % à 88 % (5 141 sons mesurés).

## Tri des sons

- L'outil ne livre que les essais notés « ok » : jamais un son saturé, ni un son où il manque un mot ou qui en ajoute un.
- À l'arrivée, un second contrôle : texte identique, durée normale, même hauteur de voix que les autres sons Achird.
- Mis de côté : 2 sons chuchotés, 13 textes sans bon essai. La voix du téléphone les lit en attendant.

## Hors des jeux (contrôle son par son du 22/12)

- Histoires : les 30 pages sont dites en darija. Avant, elles étaient en arabe classique, et une page était lue en lettres latines.
- Routines : 43 petites étapes (ablutions, cheveux, douche, ongles, lit, dents) prennent les phrases darija déjà écrites pour l'hygiène.
- Coin calme : « je suis calme » suit le genre de l'enfant, et n'est plus coupé par la fermeture.
- Étoiles : une seule phrase, sans nombre mal accordé.
- Une carte sans mot arabe demandait un fichier son absent avant de parler. Corrigé.

## « Choisis un autocollant » en français (défaut vu le 22/12)

- Cause : la fenêtre gardait « français » en mémoire tant que la barre d'étoiles d'un jeu ne s'était pas affichée. Une étoile gagnée ailleurs l'ouvrait en français.
- Rien ne rattrapait la phrase : les tables de langue n'étaient pas connues du traducteur de l'écran ni de la voix.
- Pourquoi les contrôles ne l'ont pas vu : ils ouvraient toujours un jeu d'abord, ce qui mettait la bonne langue.

Corrigé à la racine :

- La langue est lue au moment d'ouvrir. Un « français » reçu par défaut est remplacé par la langue de l'enfant (`langueEcran`).
- `filet-arabe.js` : toutes les tables de langue servent de filet à l'écran et à la voix.
- `textes-ar-11.js` : phrases écrites dans le code et jamais traduites (atelier des masques, voix téléchargées, console…).
- Boutons à flèche, prénoms, bouts entre parenthèses : le traducteur les reconnaît maintenant.
- La voix française ne parle en darija et en arabe que si le code le demande exprès (`enFrancais`), ou pour un texte écrit par le parent. Un oubli n'est pas dit : il est noté dans le journal.
- Mots français écrits en lettres arabes remplacés (« أوتوكولان » → « ملصق », « بلانينغ », « سابلييه »…).

Contrôles ajoutés :

- `tools/test-lot-ag-francais.mjs` lit toutes les phrases du code et toutes les tables, sans ouvrir d'écran. Il échoue sur la 11.01 (385 phrases) et passe sur la 11.02.
- `tools/e2e/lot-ag-parcours-sans-francais.spec.mjs` : cinq étoiles, autocollant, jardin, habits de Nour, routine finie, histoire finie, ami gagné, album, masques, changement de langue. Il échoue aussi sur la 11.01, sur la phrase vue par le parent.

## Pas encore vérifié

- Ce que ces contrôles ne voient pas : une traduction fausse, un texte écrit par le parent en français, les textes dessinés dans une image.
- 61 textes parlent à l'enfant comme à une fille (36 en darija, 25 en arabe). Liste donnée au parent, qui choisit.

- L'écoute par une personne.

## v11.03 — Étape 4 des voix Achird

- 456 sons de plus (étape 4 de la première liste). 2 681 textes darija ont maintenant un son enregistré.
- Aucun autre changement dans l'application.
- Mis de côté : « يفتح », dite avec une hauteur de voix différente.
