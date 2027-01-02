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

## « Stockage » : ce qui est vraiment dans le fichier (02/01/2027)
Avant, « Retirer les vidéos des cartes » effaçait toutes les vidéos d'un coup, avec le même avertissement qu'elles soient sauvegardées ou non.
- À la fin d'une sauvegarde, Kalimati note ce que le fichier contient : pour chaque carte, l'empreinte de sa vidéo (SHA-256) ; pour les essais, un numéro calculé. Cette liste (`lastBackupInside`) est écrite avec la date, dans la même écriture. Elle reste dans le téléphone et ne part ni dans une sauvegarde ni dans la synchronisation.
- Seul le **dernier** fichier compte. Une sauvegarde faite ensuite sans les photos rend donc les vidéos « absentes », même si un fichier plus ancien les a.
- Premier nettoyage : seulement les vidéos reconnues dans ce fichier. Les autres restent, et l'écran dit combien. Les effacer demande un autre geste, avec « pour toujours ».
- Trois réponses : dans le fichier, absente, ou « Kalimati ne sait pas » (date notée par une ancienne version, vidéo illisible, fichier de plus de 250 Mo).
- Entre les deux touchers, une vidéo remplacée ou reçue reste. Chaque carte est relue dans la transaction qui l'écrit. Une ligne redessinée pendant l'attente ne s'arme pas. Pendant un nettoyage, rien d'autre ne part.
- « Vider les anciens essais » suit la même règle.
- Le nom d'une sauvegarde porte l'heure : `kalimati-sauvegarde-2027-01-02-14h05m09.json`. Deux fichiers du même jour avaient le même nom ; « Remplacer », dans Fichiers, effaçait le premier.
- Le message du bas reste quand l'écran se redessine : le ✅ se voit dans tous les ordres.
- Une famille sans photo ni voix à elle ne lit plus « Sans les photos ni les voix ».

## Données
Deux réglages neufs. `lastBackupInside` est décrit au-dessus. `backupPending` : date, nom du fichier, étape, et des oui ou non (photos, mot de passe, journal, chiffrée). Ni prénom, ni mot de passe. Il reste dans le téléphone et ne part jamais dans une sauvegarde. Une ancienne version qui ne le connaît pas marche comme avant.

## Phrases
Trente-neuf phrases neuves, n° 650 à 688 (681 à 688 pour « Stockage »), en français, en darija (deux écritures) et en arabe : `modules/messages-copie.js`. **À lire par Aziz.** Les phrases n° 293 à 404, déjà acceptées, ne changent pas ; plusieurs servent maintenant ici (« Je l'ai trouvé », « Sauvegarde faite… », « Ce fichier contient vos photos et vos voix… »).

## Essais
Sur des machines et des téléphones simulés. Aucun vrai téléphone, aucun parent, aucune personne dont la darija ou l'arabe est la langue.

- **Avant**, dans de vrais moteurs de navigateur : le bouton qui garde le fichier était hors de l'écran après « Sauvegarder », 24 fois sur 24 (iPhone, Android, 320 points, application Android ; quatre écritures).
- **Après** : chaque bouton à toucher est entier dans l'écran, rien n'est posé dessus et rien ne dépasse, sur 304 photos. Vieux moteurs de Safari 15.0, 15.4, 16.0 et 16.4, à 320 points : pareil.
- `tools/test-copie-claire.mjs` : 484 contrôles. Les contrôles de « Stockage » sont rouges sur le code d'avant (46, puis 14 de plus après la sixième relecture). `tools/e2e/copie-claire.spec.mjs` : treize essais.
- Fautes exprès : 90 sur 90 au premier tour ; 63 sur 64 au second. La dernière (le drapeau du nettoyage retiré avant le redessin) ne change rien de visible.
- `npm test` : 173 contrôles sur 173, ici et sur GitHub.
- Navigateurs, passage 53235885752 (8bf8d24) : 1 432 bons, 0 rouge. Un passage d'avant (53228218443) avait 8 rouges sur 2 essais : l'un touchait la réponse avant la fin du double toucher, l'autre (lot 1 f) attendait encore « Sans les photos ni les voix » pour une famille sans photo.
- Huit relectures par quelqu'un qui n'a pas écrit le code. Refus levé à la cinquième pour l'écran de sauvegarde (d004a58), à la huitième pour « Stockage » (8bf8d24). Elles ont trouvé : un ancien fichier redonné après un ajout ; une ligne invisible qui s'armait ; un fichier plus ancien compté ; deux fichiers du même nom ; un fichier trop gros pour être relu.

## Défauts connus qui restent
1. **Une sauvegarde de plus de 536 millions de lettres (environ 500 Mo) ne se rouvre pas** (`backup.js`, `JSON.parse` du texte entier), et l'écran dit « ✅ Sauvegarde faite ». Ancien. « Stockage » répond « ne sait pas » au-dessus de 250 Mo. À réparer en premier.
2. iPhone : « Copier » dans la feuille de partage peut compter comme gardé.
3. Site ouvert dans la fenêtre d'une autre application : le téléchargement peut être bloqué.
4. Le site et l'application ont chacun leurs données, et l'écran ne le dit pas.
5. Un ajout fait dans une autre fenêtre de Kalimati n'est pas vu pendant dix minutes.
6. Une vidéo retirée peut revenir par la synchronisation (ancien). Rien n'est perdu.
7. Horloge fausse, corrigée entre la fabrication et « Je l'ai trouvé » : « Stockage » parle du fichier d'avant.
8. Rien n'explique comment refaire un fichier sans les photos (il faut d'abord annuler).
9. Page rechargée : qui touche toujours « Sauvegarder » recommence à chaque fois.
10. Le journal des mots laissé de côté n'est pas dit à la fin.
11. Question des photos laissée ouverte deux jours : la vieille date n'est pas dite.
12. Deux feuilles de partage à la fois, l'une très lente : elle prend la place de l'autre. Rien n'est perdu.
13. Darija : « 💾 Sauvegarder » s'écrit encore « حفظ ».
14. Anglais et espagnol : les phrases neuves restent en français (règle du lot 1).
15. Journal des mots coché, puis un mot dit dans les dix minutes : « Sauvegarder » redonne l'ancien fichier sans le dire. Le mot reste dans le téléphone. À faire : un compte à part pour le journal (`RANGEMENTS_A_PART`, db.js).
16. Fichier fabriqué, pas encore donné, puis un ajout : la phrase n° 680 manque à cette étape (`etapeGarder`). Elle vient à l'étape suivante, ou à la fin sur iPhone.
17. Deux sauvegardes chiffrées dans la même minute ont le même nom (`admin-files.js`, pas de secondes).
18. Applications : chaque sauvegarde laisse un fichier dans le cache. Kalimati ne l'efface pas.
19. « Stockage » dit « ne sait pas » pour tout fichier de plus de 250 Mo, même bon.
20. Une vidéo que le téléphone n'a pas pu lire est dite absente du fichier. Elle reste.
21. Écran quitté puis rouvert pendant un nettoyage lent : il peut dire « Rien n'a été supprimé », à tort.
22. Sauvegarde annulée depuis « Stockage » : le bas dit toujours « Finissez la sauvegarde avant de nettoyer ».
23. Un essai corrigé après le fichier est dit déjà sauvegardé ; c'est l'ancienne note qui reviendrait.
24. « Stockage » en darija : les phrases d'avant sont encore en arabe de l'école.
25. Guides déjà donnés : ils citent « Enregistrer le fichier », à corriger après une mise en ligne.
26. `textes-ar-11.js:162` : un texte ne sert plus.

Vingt-cinq autres écrans disent « prêt », « envoyé » ou « ✅ » trop tôt. Aucun n'est touché ici.
