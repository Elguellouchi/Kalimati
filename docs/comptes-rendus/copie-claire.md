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
Résultats à écrire après le passage complet.
