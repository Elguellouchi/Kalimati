# Lot AE — Darija et arabe complets, sans français (v10.99)

Branche : `lot-ae-darija-complete`, partie de `main` (2a191e6, v10.98).

## Ce qui change pour la famille

- En darija et en arabe, l'écran n'affiche plus de français : ni dans les jeux, ni dans les réglages, ni dans les espaces adultes.
- La règle d'Aziz (21/12) est appliquée partout : la darija quand elle est connue, sinon l'arabe classique. Jamais un mélange.
- La voix ne lit plus de français en darija ou en arabe (61 jeux concernés avant, 0 après).
- Les jeux de lettres, de syllabes, de mots, de rimes et de comptines ont un contenu arabe (lettres arabes, mots darija ou arabes). En français, rien ne change.
- Écriture : l'enfant trace des lettres arabes en darija et en arabe.
- Plusieurs vraies pannes trouvées en ouvrant les 134 jeux sont réparées (liste plus bas).

## Exigences faites

- AE-01 — dictionnaire français → arabe de l'interface (`modules/textes-ar-1..10.js`, chargé seulement en darija ou en arabe) et fonction `toArabic` (`modules/texte-arabe.js`) : textes entiers, textes avec un nom ou un nombre, textes coupés.
- AE-02 — couche d'écran (`modules/ecran-arabe.js`) : chaque texte affiché, étiquette, liste et fenêtre passe par le dictionnaire. Les zones `translate="no"` (noms de langues, contenu saisi) ne sont jamais touchées.
- AE-03 — voix : `speak()` traduit un texte français avant de le dire, sauf demande explicite en français. La reconnaissance vocale écoute l'arabe marocain.
- AE-04 — contenu arabe des jeux de langue (`modules/contenu-arabe.js`), listes françaises rangées dans `modules/contenu-niveaux.js`.
- AE-05 — pannes réparées : T.3 et D.5 (jeu arrêté), V.3 (étoiles non remises), E.1 (message absent), B.13 (ombre remplacée par un carré noir), C.10 (accord du verbe), B.11 (« pousse » ambigu), R.5 (« كتر moins »), étoile vide sur iPhone, guillemets « x », trois sons annoncés sans fichier.
- AE-05 bis — défauts vus écran par écran : lettres arabes coupées sur les cartes, carte « Frère » (texte « خوياSœur »), phrases illogiques de E.5, éditeur de cartes en français, phrase du haut en deux alphabets, titres collés dans Jeux, pastille grise vide dans Réglages.
- AE-05 ter — Ma journée côté parent : la case « Fini », invisible, était posée sur « Remplacer » et « Pas aujourd'hui ». Elle est de nouveau visible et les deux boutons ont leur ligne.
- AE-07 — un texte darija déjà enregistré est lu par sa vraie voix partout dans l'application (`darijaByText`, speech.js). Dix sons Achird ajoutés ou refaits : abeille, araignée, aide-moi, orange, amande, air, s'habiller, douche, « même visage », « Choisis un jeu ».
- AE-06 — version 10.99 partout (web, Android 1099, iOS build 1099).

- AE-08 — images : les 304 mots des jeux et les 93 cartes de Parler ont été regardés un par un. 70 images ne montraient pas le bon objet (réfrigérateur = glaçon, tapis = carré rouge, bouteille = champagne, coussin et fauteuil identiques…). Elles viennent maintenant de Mulberry (même licence), sauf 8 dessinées pour Kalimati (`assets/kalimati/`).
- AE-09 — couleurs : 150 couleurs du catalogue ne correspondaient pas à l'image (« voiture rouge » montrée bleue). Elles suivent l'image ; vide quand la couleur est douteuse.
- AE-10 — affichage : mots de deux lignes entiers sur les cartes (« Viens jouer »), 5 colonnes et petits téléphones, « Maintenant / Après » sous le nom de l'étape, page Parler qui s'ouvrait décalée sur ordinateur, six mots de départ sur une rangée, cinq émotions sur une rangée, réglages parent jusqu'en bas, un onglet du bas ferme les réglages.

## Exigences non faites et pourquoi

- Relecture par un locuteur natif : les nouveaux textes arabes sont écrits sans relecture humaine. Liste à relire dans le dossier partagé du projet.
- Paires minimales (pain / bain) : exercice de sons français, voir le jeu.
- Nouvelles voix Achird : 10 sons livrés d'abord, puis le grand lot (voir AE-15). Aucune voix qui marche n'est remplacée par une voix absente.
- iPhone (App Store) : un nouveau build TestFlight est nécessaire, sur le oui d'Aziz.

## Tests lancés et résultat

`npm test` complet, dont `tools/test-lot-ae.mjs` ; navigateur : `tools/e2e/lot-ae-sans-francais.spec.mjs` (Chromium et WebKit) dans la CI GitHub.

### AE-11 — Les jeux montrent le même pictogramme que le reste de l'appli
- Avant : les dessins des jeux écrivaient l'emoji du téléphone (⭐ pour « étoile de mer », 🚪 pour « armoire »), même quand un pictogramme existait pour le mot.
- Après : `modules/images-jeux.js` met le pictogramme du mot dans tous les dessins de jeux (tailles, ombres, suites, positions, puzzles) ; l'emoji ne sert qu'en secours.
- Puzzles : un paysage derrière le dessin ; plus aucune pièce vide. Test e2e pièce par pièce, moteur iPhone compris.
- Darija : deux images d'un même jeu n'ont jamais le même mot (balle et ballon : كورة).
- « Trouve l'intrus » : au moins trois images, même au niveau 1.
- Phrases réécrites : E.6 (voix douce), G.5 (parties), C.7 (« n'est pas »), guillemets de C.3 et C.8.

### AE-12 — Dernier passage bouton par bouton
- Nombres : en darija, « 1, 2, 3 » étaient dits « un, deux, trois » par la voix française ; ils sont dits واحد، جوج، تلاتة (0 à 20), et par la voix arabe en arabe classique.
- Arabe classique : les étapes de la journée étaient écrites en darija et dites en français ; elles sont écrites et dites en arabe classique.
- Français : « d'Mon enfant » → « de mon enfant » ; épeler le prénom absent ne donne plus une lettre vide.
- Réglages parent : le panneau occupe tout l'écran ; coin calme : seul le son choisi est rempli.
- Image du coussin (faire le lit) : c'était une peluche.

### AE-13 — Version 11.00 : boutons cachés et derniers textes adultes
- Six éléments que le code cachait restaient visibles (ex. « Envoyer au thérapeute » avant de préparer la fiche). Une règle générale les cache vraiment.
- Scène sur une vraie photo : « Mettre ce mot » sans case choisie ne disait rien ; il explique quoi faire.
- Arabe : voix amazighes, contacteurs, étapes de la voix, lignes de suivi des objectifs, journal des aides.
- Français : l'application parlait toujours d'une fille (« toute seule », « est tombée », « Elle a dit »). Les phrases sont neutres (« sans aide »), et le coin calme suit le réglage fille / garçon.
- L.4 : la situation parle de la même personne que la question (« Quelqu'un a cassé le puzzle de Maman. Comment se sent Maman ? »).
- Atelier d'écriture : toucher « Effacer » ou « Vérifier » avant l'apparition de la page n'arrête plus le jeu. Bulles : « Encore des bulles » en ajoute une tout de suite.
- Petits mots français (`modules/articles-fr.js`) : « Tu veux du jus ? », « C'est une tomate », « Au tour du thérapeute » au lieu de « Tu veux jus ? », « C'est tomate », « Au tour de Thérapeute ».

### AE-14 — Lettres et flèches dans le sens de lecture
- T.3 « épeler un mot » : en darija et en arabe, les lettres de « ماما » étaient rangées de gauche à droite (le mot se lisait « امام »). La rangée suit maintenant l'écriture du mot (`wordDir`).
- Flèches « d'abord ➜ ensuite » (A.3, A.6), « scène ➜ réponse » (H.2, H.3), « ➜ essai suivant » : elles montrent la bonne direction en arabe ; sur téléphone la flèche entre deux cases empilées reste vers le bas.
- Le bouton « Retour » (tous les écrans) et le chevron du parcours de voix pointaient à gauche en arabe : ils pointent du bon côté.
- Deux textes : « قبل، فالوسط، من بعد » (B.11) et « أخذ لسان الحذاء » (la languette de la chaussure).
- Contrôle : L AE-09 dans `tools/test-lot-ae.mjs`.
- T.2 et T.3 en arabe : l'image du mot est gardée (« صابون » montrait des mains sous l'eau, pas un savon). Contrôle L AE-10.
- « Bulles de savon » : de vraies bulles, plus la bouteille.
- H.5 : « علاش كانمشيو للناموسية؟ » (« لليتو » n'est pas de la darija).

### AE-15 — Voix darija Achird
- Fabriquées par Aziz avec Google (1 073 textes, 4 essais chacun). Un son n'est pris que si sa transcription automatique dit exactement le texte, et si sa durée est normale.
- 1 039 fichiers mis dans l'application (665 mots n'avaient aucune voix darija, 340 textes changent de voix) ; volume aligné à -21 LUFS.
- 61 textes sans son valable : l'ancienne voix reste (19), ou celle du téléphone (42). Les 10 sons choisis à part ne changent pas.
- Téléphones déjà installés : `sw.js` redemande une fois les voix darija à la version 11.00 ; l'ancienne sert en attendant.
- Non vérifié : la qualité à l'oreille.
- « Plafond » : « بلافون » (deux lettres russes s'étaient glissées dans le mot). Contrôle L AE-12.
