# Lot AL — Audit du code ligne par ligne, puis correction (v11.07)

Demande d'Aziz (23/12/2026, 02:02) : lire chaque ligne de code, mettre chaque erreur dans une liste, puis corriger toute la liste. Le code, pas le design.

## Ce qui change pour la famille
- **Rien n'est effacé.** Un téléphone en 11.06 s'ouvre avec la 11.07 : cartes, photos, voix, essais et réglages sont gardés (essayé sur une famille d'essai fabriquée par le vrai code de 11.06).
- **Mettre à jour tous les téléphones de la famille en même temps**, l'iPhone de test compris. Une sauvegarde faite en 11.07 ne s'ouvre pas sur un téléphone resté en 11.06. Une suppression, ou une histoire avec une voix, ne lui arrive pas non plus.
- Ma routine : toucher l'image d'une étape dit cette étape. Avant, l'application disait la suivante.
- Jeux : plus de consigne impossible (deux bonnes réponses, une image en double, un objet manquant, « ce qui n'est pas à manger » qui attendait une cerise).
- Français parlé : « la grande étoile verte », « de couleur verte ».
- « Pas d'aide » coupe aussi la main de démonstration du premier jeu.
- Mode étude : plus d'autocollant, comme pour les étoiles.
- Le message « image absente » ne s'affiche plus devant l'enfant.
- Les comptines inconnues sont réduites à 5 pour rester sur les mêmes (H.2). « Je » est de nouveau dit aux niveaux 1 à 300 du jeu E.5.
- L'adulte peut imprimer Ma routine et les bandes dans l'application des stores. Une vidéo de carte n'est lue qu'au toucher.
- Écrans de l'adulte : « Chercher un mot » n'est plus caché sous la barre de l'iPhone. La légende des couleurs et la case « mots relus », qui ne changeaient rien, sont retirées.
- Textes de confidentialité : ils citent le compteur anonyme et la sauvegarde iCloud. La fiche de réglage en PDF ne porte plus le prénom.
- Cabinet et Espace Pro : « Révoquer » et « Suspendre » coupent vraiment, une fois les deux fichiers Supabase lancés.

## Les 74 réponses d'Aziz (23/12, 16:10, 16:34 et 16:36)
Le détail, réponse par réponse, est dans « BILAN_74_REPONSES » (dossier partagé, choix-74).
- **Mots et gestes** : « Donner » devient « Donne-moi ». Les consignes disent « nous » pour tous. Les émotions suivent l'enfant, garçon ou fille.
- **Progrès** : 12 images à la fois dans les très grands jeux. « 2 semaines » demande 8 jours différents. Un pourcentage en cours peut baisser ; un objectif déjà « Atteint » le reste, avec « à consolider » si la règle n'est plus remplie.
- **Jeux** : dix jeux disent leur consigne à l'ouverture. Le rond vert ne va que sur la bonne image. L'autocollant de l'ami arrive après 5 réussites.
- **Parler** : une carte jamais touchée par la famille prend le mot et l'image corrigés. Une carte touchée ne change jamais. Les anciens dessins des lieux reviennent.
- **Cahier de vie** : une page par jour ; l'ancienne page est gardée.
- **Papiers** : le prénom quitte les deux comptes rendus imprimés et les noms de fichiers.
- 50 anciens sons retirés (réponse 7). Les 486 sons acceptés n'ont pas bougé.
- Les textes qui attendaient un son d'Achird sont dans cette version depuis le 24/12 : Aziz a écouté et accepté chaque son (10e au 15e passage, plus bas).

## Exigences faites
- Code de l'application lu en entier, ligne par ligne, avec un registre par tranche : 1 206 points, plus 29 dans les listes de mots (83 327 valeurs contrôlées par un programme).
- 148 fichiers de contrôle lus en entier (31 500 lignes) : 329 points. Beaucoup de contrôles ne pouvaient pas échouer : ils sont maintenant plus exigeants.
- 1 564 points en tout. 1 462 corrigés, 13 en double, 2 fausses alertes, 2 sans effet, 74 choix pour Aziz (il a répondu à tous), 11 pas faits.
- Toutes les corrections ont été relues une deuxième fois par quelqu'un d'autre : 42 défauts trouvés dans les corrections elles-mêmes.
- Essais dans de vrais navigateurs (Safari et Chrome, sur GitHub) : 3 vrais défauts de plus, corrigés.
- 33 nouveaux fichiers de contrôle : chaque correction importante a son essai.
- Les 486 sons acceptés par Aziz sont remis à l'octet près (sa demande du 23/12, 14:52). En 11.06, 356 avaient été changés : volume, puis deuxième compression.
- 16 autres sons disaient un mot accepté avec une prise jamais acceptée (jeux « pain », « lait », « banane »…) : ils jouent maintenant le son accepté. Quatre mots ont un son accepté par carte (ننعس, شنو هادا, فين, گاطو) : chaque carte garde le sien, le mot seul prend celui de la carte de départ.
- Un ancien son gardé dans le téléphone n'est plus jamais joué, même sans internet (`speech.js`, `sw.js`). L'application iPhone embarque ses sons : une mise à jour les remplace tous.
- `tools/test-sons-valides.mjs` : 1 458 mots demandés à l'application. Il échoue sur la 11.06, sur un octet changé, sur un texte changé et sur un deuxième son. Travail comparé à celui d'une autre session, fait à part : mêmes fichiers, sauf ces quatre mots.

## Exigences non faites et pourquoi
- Réponses d'Aziz qui attendent un son : 1, 4, 6, 8 (en darija), 11, 12 et deux paires de la 35. Liste des sons : `SONS_A_FAIRE.csv` (dossier partagé).
- Réponse 29 : attend un lecteur natif. Réponse 43 : attend la psychologue. Réponse 65 : lot à part, juste après la 11.07.
- Environ 300 textes darija et 380 textes arabes ont changé : aucun lecteur natif ne les a relus.
- Images manquantes sur les vieux téléphones (nid, théière, seau, bougie…) : le travail sur les images est en pause (« Stop » du 23/12, 01:58).
- 2 562 sons darija sur 3 081 n'ont jamais été écoutés un par un par Aziz. 70 ont un silence d'une seconde ou plus au milieu (`tools/voix-a-refaire.json`). Aucun nouveau son n'est fabriqué sans son accord (« Stop » du 23/12, 01:58).
- Sons à enregistrer avec Achird : 11 consignes d'ateliers, « برافو، نص الطريق! », et quelques phrases. Aucun son n'a été fabriqué.
- 938 mots du lexique sans traduction dans 8 langues, 48 menus amazighs : il faut des personnes dont c'est la langue.
- Photos de scènes, vidéos modèles, voix d'histoires et de routines : pas encore chiffrées dans le téléphone. L'écran le dit.
- Versions des outils Apple pas figées : il faut un envoi TestFlight pour les relever.
- Page « découvrir » en arabe : la capture d'écran reste en français, le texte le dit.
- `db.js` fait plus de 800 lignes : la règle vise les modules, il n'a pas été découpé.

## Fichiers Supabase
Aziz les lance lui-même, dans cet ordre, avant ou après la 11.07 (l'application marche dans les deux cas) :
1. `supabase/migrations/20261223120000_lot_al_comptes_pro.sql`
2. `supabase/migrations/20261223130000_lot_al_serveur.sql`
Tant qu'ils ne sont pas lancés, « Révoquer » et « Suspendre » ne coupent pas vraiment l'accès, et « Remettre » un dossier ne marche pas. Essayés 3 fois de suite sur une base locale : aucune ligne effacée.

## Tests lancés et résultat
- `npm test` : 149 contrôles sur 149, dont 8 écrits pour les réponses d'Aziz.
- Vrais navigateurs (GitHub, 4 profils) : 1er passage 11 essais en échec, 2e passage 11 autres, 3e et 4e passages 1, 5e passage 4 (les quatre attendaient des éléments retirés ou un ancien réglage de couleur). 6e passage : 7 groupes sur 7 réussis. 7e passage, avec les sons remis : tout réussi. 8e passage, avec les 74 réponses : 3 essais en échec, qui attendaient les anciens textes ou l'ancienne règle (réponses 5, 24 et 63). 9e passage : voir GitHub, branche `lot-al-audit-code`.
- Applications iPhone et Android : fabriquées sans erreur par GitHub avec la 11.07.
- 134 jeux sur 134 ouverts et joués dans une page simulée : 5 628 parties, 0 plantage.

## Sons des 10e, 11e et 12e passages (préparés sur la branche `sons-en-attente-11.07`)
- 10e passage, le 23/12 (20:51 et 21:54) : 377 sons écoutés, 327 acceptés, 50 à refaire.
- 11e passage, le 23/12 (23:12 et 23:17) : 56 sons acceptés sur 57. La phrase de l'atelier dessin a changé de mots.
- 12e passage, le 23/12 (23:23) : la nouvelle phrase de l'atelier dessin est acceptée.
- Les 870 sons acceptés à ce jour sont livrés à l'octet près (`tools/sons-valides.json`). Pour les nouveaux, seul le volume a bougé, sans recompression.
- « se lever », « revenir », « rendre », « continuer » et « tonnerre » se servaient du son d'une autre carte, qui a changé de mot : ce son est maintenant le leur.
- « Baignoire » : le jeu et la carte ont le même son accepté. « Boulangerie » : la carte du lexique prend le son accepté du jeu (même mot).
- « طين » est accepté : la paire تين / طين revient en darija. Les six groupes de tri et les deux verbes de C.9 sont revenus aussi.
- Jeu E.6 : « voix douce » et « voix forte » sont acceptées toutes les deux, et dites en darija.
- Une phrase enregistrée d'un bloc n'est plus coupée quand elle contient un code latin (« D.1 ») : avant, `speak` la coupait et le téléphone la disait.

## Mots donnés par Aziz le 23/12 (21:59 à 23:20)
- Compter : نحسبو. Ranger : نجمعو (نرتبو reste pour « mettre dans l'ordre »). Câlin : تعنيقة. En prenant son temps : بشوية.
- « Touche d'abord l'image » devient « Montre d'abord l'image » : نوريو التصويرة فالأول. Le français et l'arabe du jeu C.3 suivent, en ligne et hors ligne.
- Compte à rebours de R.3 : نحسبو من عشرة حتى لواحد.
- Atelier dessin : نختارو شكل ونرسموه بشوية. ماشي مشكل إلا خرج الخط شوية. En français : « Ce n'est pas grave si le trait sort un peu. »
- « Mon énergie et mon cœur » : فايق ومقلق et عيان وحزين (فايقة ومقلقة et عيانة وحزينة pour une fille). En français : « Réveillé et énervé », « Fatigué et triste ».
- La phrase sous les cases ne dit plus « difficile » : « À gauche ça ne va pas, à droite ça va bien. » Elle est écrite, jamais dite. Aziz n'a pas choisi ces mots-là.
- Les deux cases et la phrase suivent dans les 8 autres langues et en arabe classique : 27 textes à relire par un natif (« A_RELIRE_PAR_UN_NATIF_11.07.csv », dossier partagé, choix-74).

## Routine et hygiène : mots donnés par Aziz le 23/12 (23:42)
- Devoirs : ندير التمارين. Goûter : ناكل الڭوتي. Appel vidéo : نعيطو بالفيديو. Se moucher : نسد فمي ونصوط بنيفي.
- Ongles : نقطع ضفار اليد اللولة, puis اليد الأخرى. « Limer » garde نبرد.
- Cheveux : ناخد المشطة ولاستيك, puis ندير لاستيك ولا باريط.
- Soins : ندير شوية ديال الكريم على شفايفي, ندير الكريم على يديا وحناكي, نلبس سليپ وتقاشر نقيين.
- Sans question à Aziz : نغسل جبهتي وحناكي ودقني, ننشف وجهي بالفوطة بشوية, رتب الخطوات (ses phrases du 22/12), نوجد الفوطة وحوايجي النقيين, نفزك شعري بما دافي.
- « تم » devient « صافي » dans les textes darija seulement. L'arabe classique garde « تم ».
- Une routine déjà rangée dans le téléphone prend les nouveaux mots à l'ouverture (`TEXTES_CORRIGES`, modules/ex-schedule.js).
- Ses 14 textes ont leur son depuis le 13e passage (24/12).
- « الخبز » : Aziz a dit le 23/12 à 23:35 l'avoir déjà écouté et validé. Le registre le note maintenant (871 sons).

## Sons du 13e passage : routine, hygiène et autres phrases (24/12, 00:52)
- Aziz a écouté 164 textes. 159 acceptés, 5 refusés. S'y ajoute نفطر, son d'origine choisi le 21/12 (« Achird essai 2 »).
- 160 sons rangés à l'octet près : 1 031 sons acceptés dans `tools/sons-valides.json`. Aucun mot ne perd sa vraie voix.
- Un même texte sous un autre identifiant prend le même son (24 copies).
- « نغسل وجهي 3 مرات » et les autres étapes des ablutions ont leur son accepté. Dans « كملت: … شنو ندير من بعد؟ », l'application prenait un ancien son. Corrigé dans modules/morceaux-darija.js.
- Mots d'Aziz (24/12, 00:55) : ندير شوية د معجون د السنان, ندير لاطروس. Proposition qu'il a acceptée : نغسل جناب فمي ونيفي. Le mot seul de la carte « Dentifrice » reste معجون الأسنان (sa réponse 52).

## Sons du 14e passage (24/12, 01:07)
- Les 5 phrases refusées et « refroidir » : 6 sons écoutés, 6 acceptés. 1 037 sons acceptés en tout. `tools/voix-en-fabrication.json` est vide.
- La carte « Refroidir » dit maintenant « nberred ». Elle reste écrite نبرد, sans le signe qui double le « r » : `tools/import-lexique.mjs` refuse d'écrire le lexique sans la liste privée des prénoms, absente d'ici.
- Le grand bouton « Aide » de l'enfant écrivait عاوني عفاك : il prenait un ancien son. Il dit maintenant عاوني عافاك, avec le son accepté (modules/kid-requests.js).

## Sons du 15e passage (24/12, 01:19)
- Les 21 petits textes autour des étapes (« كملت », « شنو ندير من بعد؟ », les chiffres de 1 à 10…) : 21 écoutés, 21 acceptés. 1 058 sons acceptés en tout.
- Routine et hygiène, 449 endroits contrôlés : tous jouent un son accepté par Aziz. Aucun ne prend la voix du téléphone.
- Chaque chiffre de 1 à 10 a un seul son, le même dans les cartes, les jeux et l'hygiène.
- Sur 3 353 sons darija, ceux qui ne sont pas dans `tools/sons-valides.json` sont plus anciens. Aziz ne les a pas écoutés un par un.

## Sons qui manquent encore
- Darija : aucun dans la liste des réponses d'Aziz. Les 134 jeux, ouverts huit fois chacun dans une page simulée, ne demandent plus la voix du téléphone.
- Français : 9 textes (autre voix, lot à part), dont les quatre formes des deux cases d'humeur.
- Les textes encore en arabe classique dans le mode darija (224, tableau « ARABE_CLASSIQUE_PAR_ECRAN ») ne sont pas dans ce lot.
- La liste : « SONS_ENCORE_ABSENTS.csv » (dossier partagé, choix-74).

## Vérifié sur quels appareils
Aucun vrai téléphone, aucune vraie imprimante, aucun vrai compte, aucun son écouté (seuls les fichiers sont comparés). Pages simulées et navigateurs de GitHub seulement.

## Questions pour Aziz
Regroupées à la fin de « BILAN_74_REPONSES » (dossier partagé, choix-74).
