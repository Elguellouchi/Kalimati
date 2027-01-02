# Sauvegarde — l'écran dit si elle est finie

**Préparée seulement, sur la branche `copie-claire`.** Rien n'est en ligne. Le numéro de version ne change pas (11.21). Une mise en ligne demande un nouveau oui écrit d'Aziz. Partie de `securite-enfant-vieux-iphone` (2bbbc6a, puis 721c2ad réuni) ; les deux branches seront réunies plus tard, avec une seule ligne à accorder à la main : la liste des contrôles de package.json.

## Ce qui n'allait pas
Onze causes, lues dans le code puis mesurées dans de vrais navigateurs quand c'était possible :
1. « ✅ Sauvegarde prête » arrivait alors que rien n'était encore gardé.
2. **Le bouton qui garde le fichier était sous l'écran**, derrière trois ou quatre notes et trois cases. Seul le ✅ dépassait en bas.
3. En darija et en arabe, le début et la fin disaient presque la même chose, et les deux boutons portaient presque le même nom.
4. Fermer la feuille de partage, ou partir avant la fin, ne laissait aucune trace : la vieille date restait, sans un mot.
5. Une date qui ne pouvait pas s'écrire n'était pas dite.
6. Les jours étaient comptés par 24 heures : « aujourd'hui » voulait encore dire hier soir.
7. Le rappel des 14 jours préparait le fichier dans une section fermée.
8. Application Android : une application qui s'ouvre était comptée comme un fichier gardé.
9. Une sauvegarde ne garde que l'enfant ouvert : ce n'était pas dit.
10. L'écran « Stockage » citait un bouton et laissait la case des photos cochée.
11. Rien n'expliquait pourquoi la date est vieille.

## Ce qui change pour l'adulte
- Le ✅ vient seulement à la fin. Avant, l'écran dit combien d'étapes restent, et le bouton vient juste après la phrase.
- Le second bouton dit ce que le téléphone va faire : « Télécharger le fichier » ou « Choisir où garder le fichier ».
- Si la famille a des photos ou des voix à elle et que la case est vide, Kalimati demande avant : « Oui, avec » ou « Non, sans ». Les deux réponses ont le même poids. Case cochée, ou aucune photo à elle : pas de question.
- Une sauvegarde commencée et pas finie se voit sur l'accueil, la pastille, la date, Progrès et le rappel, avec le geste qui reste. Elle s'annule en un toucher, ou s'oublie après 14 jours.
- La date notée est celle où le fichier a été fabriqué. Sous la date, une phrase dit quand elle change.
- Ce qui manque au fichier (photos illisibles, photos laissées, fiche « Sur moi ») et la mise en garde du mot de passe se lisent à chaque étape, la dernière comprise.
- La sauvegarde chiffrée de Progrès suit les mêmes étapes. Quittée en route, elle se finit dans les Réglages parent.
- Application Android : « Je l'ai trouvé » est demandé aussi.
- Quelque chose a été ajouté depuis une sauvegarde pas finie : « Sauvegarder » et « Stockage » font un fichier neuf. Qui finit quand même l'ancien lit que l'ajout n'y est pas, au bouton et à la fin.
- « Stockage » : le ✅ vient seulement pour une sauvegarde faite après le toucher, avec les photos.
- Plusieurs enfants : le numéro dans le nom du fichier est expliqué quand il faut le chercher.
- Une étape laissée ouverte plusieurs jours dit la date du fichier, puis s'en va au bout de 14 jours.
- La taille du fichier n'est plus affichée. « Fermer » devient « Annuler cette sauvegarde ».

## Comment Kalimati sait qu'on a ajouté quelque chose
`db.js` compte les écritures depuis l'ouverture de la page (`nombreEcritures`). Chaque sauvegarde garde le compte du moment où elle est fabriquée. Ce que l'application note pour elle-même ne compte pas ; une clé inconnue compte. Après un rechargement, on ne sait pas : l'écran le dit. Une autre fenêtre de Kalimati n'est pas vue pendant dix minutes.

## Données
Un réglage neuf, `backupPending` : date, nom du fichier, étape, et des oui ou non (photos, mot de passe, journal, chiffrée). Ni prénom, ni mot de passe. Il reste dans le téléphone et ne part jamais dans une sauvegarde. Une ancienne version qui ne le connaît pas marche comme avant.

## Phrases
Trente et une phrases neuves, n° 650 à 680, en français, en darija (deux écritures) et en arabe : `modules/messages-copie.js`. **À lire par Aziz.** Les phrases n° 293 à 404, déjà acceptées, ne changent pas ; plusieurs servent maintenant ici (« Je l'ai trouvé », « Sauvegarde faite… », « Ce fichier contient vos photos et vos voix… »).

## Essais
Sur des machines et des téléphones simulés. Aucun vrai téléphone, aucun parent, aucune personne dont la darija ou l'arabe est la langue.

- **Avant**, dans de vrais moteurs de navigateur : le bouton qui garde le fichier était hors de l'écran après « Sauvegarder », 24 fois sur 24 (iPhone, Android, 320 points, application Android ; quatre écritures).
- **Après** : chaque bouton à toucher est entier dans l'écran, rien n'est posé dessus et rien ne dépasse, sur 232 photos. Vieux moteurs de Safari 15.0, 15.4, 16.0 et 16.4, à 320 points : pareil.
- `tools/test-copie-claire.mjs` : 34 parties, 338 contrôles. `tools/e2e/copie-claire.spec.mjs` : neuf essais, rouges 36 fois sur 36 sur le code d'avant.
- Fautes exprès : 90 sur 90 vues (sur fb9fafd ; les corrections d'après ont chacune leur contrôle, rouge avant).
- `npm test` : 173 contrôles sur 173, ici et sur GitHub (passage 53217912158).
- Navigateurs, passage 53215581441 (2d33c36, le même écran avant la réunion des branches) : 1 416 bons, 0 rouge. Passage 53217912158 (d004a58, après la réunion) : 1 416 bons, 0 rouge.
- Cinq relectures par une personne qui n'a pas écrit le code ; le refus est levé à la cinquième, sur d004a58. La deuxième a trouvé une perte de données dans la réparation elle-même (l'ancien fichier redonné après un ajout) : corrigée, avec ses essais.

## Défauts connus qui restent
1. Sauvegarde commencée, vidéo ajoutée, ancienne finie quand même, puis « Retirer les vidéos » : la vidéo est perdue. L'écran le dit au bouton et à la fin ; « Stockage » ne compare pas les dates.
2. iPhone : « Copier » dans la feuille de partage peut compter comme gardé.
3. Site ouvert dans la fenêtre d'une autre application : le téléchargement peut être bloqué.
4. Le site et l'application ont chacun leurs données, et l'écran ne le dit pas.
5. Un ajout fait dans une autre fenêtre de Kalimati n'est pas vu pendant dix minutes.
6. Une vidéo arrivée par la synchronisation juste après la fabrication n'est pas signalée par « Stockage ».
7. Rien n'explique comment refaire un fichier sans les photos (il faut d'abord annuler).
8. Page rechargée : qui touche toujours « Sauvegarder » recommence à chaque fois.
9. « Sans les photos ni les voix » peut inquiéter une famille qui n'en a pas.
10. Le journal des mots laissé de côté n'est pas dit à la fin.
11. Question des photos laissée ouverte deux jours : la vieille date n'est pas dite.
12. « Stockage » : « Retirer les vidéos » touché d'abord, le ✅ ne vient pas (ancien).
13. Deux feuilles de partage à la fois, l'une très lente : elle prend la place de l'autre. Rien n'est perdu.
14. Darija : « 💾 Sauvegarder » s'écrit encore « حفظ ».
15. Anglais et espagnol : les phrases neuves restent en français (règle du lot 1).
16. Guides déjà donnés : ils citent « Enregistrer le fichier », à corriger après une mise en ligne.
17. `textes-ar-11.js:162` : un texte ne sert plus.
18. Journal des mots coché, puis un mot dit dans les dix minutes : « Sauvegarder » redonne l'ancien fichier sans le dire. Le mot reste dans le téléphone. À faire : un compte à part pour le journal (`RANGEMENTS_A_PART`, db.js).
19. Fichier fabriqué, pas encore donné, puis un ajout : la phrase n° 680 manque à cette étape (`etapeGarder`). Elle vient à l'étape suivante, ou à la fin sur iPhone.

Vingt-cinq autres écrans disent « prêt », « envoyé » ou « ✅ » trop tôt. Aucun n'est touché ici.
