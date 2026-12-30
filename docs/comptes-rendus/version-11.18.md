# Version 11.18 — Lot 1 : réparer ce qui trompe

**Sur le site depuis le 30 décembre, 18 h 48 (heure UTC), et sur TestFlight depuis 18 h 03, numéro 1118.23.** Aziz a essayé les gestes 1 à 6 sur son iPhone, puis a dit : « Pousse vers le site et vers Android et Apple ». Le fichier Android signé est prêt : Aziz le dépose lui-même. L'App Store donne encore la 11.12.

Partie de la 11.15 (`site-cloudflare`, c0d46db). Les numéros 11.16 et 11.17 restent réservés au secours.

Les demandes d'Aziz, le 30 décembre 2026 : « Lance lot 1 », points 1.a à 1.g du projet d'amélioration. Puis « Oui, ajoute-la », pour le point 1.h. Puis « Oui, les quatre », pour les points 1.i à 1.l. Puis « Oui, ajoute-la » encore, pour le point 1.m, la tablette.

## Ce qui change pour la famille
- **1.a** L'assistant ne demande plus de « code Bêta ». Le bouton « Inviter l'AVS / l'Orthophoniste » est parti. Un ancien lien s'ouvre toujours : il dit qu'il ne contient pas de progrès, et montre le bon chemin.
- **1.b** Un mauvais fichier est expliqué : ce qui a été reçu, puis quoi faire. Le mot « JSON » a disparu des écrans de la famille et du cabinet.
- **1.c** « Fiche de réglage » s'appelle « Imprimer mes réglages ». Le bouton est dans « Grille et cartes », loin du partage. La feuille dit qu'elle ne contient pas de progrès.
- **1.d** « Nos vraies photos » referme les réglages : la page se voit. « Plan appliqué » vient sous les yeux.
- **1.e** Cadenas refermé, l'enfant revoit toujours son accueil. Les fenêtres d'adulte se ferment aussi, avec ce qui était écrit gardé.
- **1.f** La sauvegarde donne le nom du fichier et où le chercher. Elle dit si les photos et les voix sont dedans. Elle est datée seulement quand l'adulte touche « Je l'ai trouvé ». Au retour, Kalimati demande « fille ou garçon ».
- **1.g** Neuf petits défauts sont corrigés (liste plus bas).
- **1.h** Une sauvegarde sans les photos ni les voix le dit partout, même le lendemain : « Sauvegardé, sans les photos ni les voix ». Le rappel les ajoute en un geste. « Plus tard » laisse sept jours. Une famille sans photo ni voix à elle ne voit aucune alerte.
- **1.i** ▶ reste toujours à la même place, phrase vide ou non. La croix ne pousse plus rien en arrivant.
- **1.j** Sur Android, cadenas ouvert ou dans « Je montre », la page monte où que le doigt se pose, cartes comprises.
- **1.k** Un double toucher sur « ＋ Noter » n'écrit plus de note. Rien ne se choisit dans une fenêtre qui vient de s'ouvrir sous le doigt.
- **1.l** Une page s'ouvre en haut. Une note, une photo reçue ou une relecture des données ne la font pas bouger.
- **1.m** Sur tablette et ordinateur, aucune carte ne change de place : ni au premier mot, ni pendant la phrase, ni à l'effacement. Les mots pour commencer sont en bas, toujours au même endroit, dans tous les dossiers.

Côté enfant, rien d'autre que 1.e, 1.i, 1.l et 1.m ne change. Aucun rouge, aucun mot médical, aucune nouvelle voix, aucune nouvelle demande à internet.

## Les causes, et les cas pareils trouvés
| Point | Cause | Aussi corrigé, car même cause |
|---|---|---|
| 1.a | L'assistant acceptait n'importe quel code, puis Progrès disait « Activé ✅ ». Le lien `?team=` réglait seulement un nom. | Un code de thérapeute déjà écrit là est proposé dans « Partage avec le thérapeute ». La clé de secours ne parle plus de code Bêta. L'alerte sur « le code d'invitation » ne sort plus chez une famille qui n'en a pas. |
| 1.b | Chaque écran lisait le fichier, et montrait l'erreur de la machine. | Six endroits : cabinet (fichier et texte collé), plan, restauration, grille, texte reçu par QR, voix du Douar. Le téléphone grisait aussi certains bons fichiers. |
| 1.c | Trois choses s'appelaient « fiche ». Celle-ci était dans « Partage », et son résumé citait l'orthophoniste. | Les résumés « JSON ou chiffré » et « Lien, QR, fiche pour l'orthophoniste » ; le nom du fichier PDF. |
| 1.d | Les réglages restent ouverts par-dessus la page. L'aperçu du plan se referme, et la page remonte. | « Non merci », les erreurs du plan, et les messages d'un import au cabinet. |
| 1.e | Progrès et le cabinet se redessinaient sur place, avec une phrase pour adulte. | Sept fenêtres d'adulte : « Sur moi » (côté adulte), carnet du jour, « ＋ Noter », résumé, objectifs de la période, fiches conseils, une fiche conseil. Et une fenêtre encore en train d'arriver quand le cadenas se ferme. |
| 1.h | La date de sauvegarde était écrite seule. Six endroits la lisaient, chacun avec sa phrase. | La case « Inclure exceptionnellement… » décourageait : elle dit « Ajouter aussi les photos et les voix », toujours vide au départ. L'accueil et Progrès, déjà ouverts, ne changeaient pas après une sauvegarde. |
| 1.f | Le navigateur ne dit jamais où le fichier est rangé. L'écran l'affirmait, et datait la sauvegarde. La restauration marquait l'accueil guidé comme fait, seul endroit qui posait la question. | Huit phrases du même genre : fiche, plan, grille, voix, clé de secours, sauvegarde chiffrée, réglages. |
| 1.i | La croix sortait de la ligne quand la phrase était vide. Elle revenait avec le premier mot, et poussait ▶ vers la gauche. | Sur tablette, « ↩ » et « ✕ ? » étaient plus étroits que « Effacer » : ▶ glissait aussi. |
| 1.j | La zone des cartes gardait le doigt pour elle, même quand c'est la page qui défile. Chrome bloque alors la page depuis sa version 144. | « Je montre », cadenas ouvert et cadenas fermé. |
| 1.k | La liste s'ouvre sous le doigt, et le 2e toucher tombe sur un choix qui agit tout de suite. | Dix endroits : « ＋ Noter » et carnet du jour, objectifs et fiches conseils, choix de la langue, routine, photo d'une image, autocollants, « Je l'ai trouvé », « Retirer ce plan », les deux premiers démarrages, l'assistant. |
| 1.l | Un autre écran était dessiné sans remonter la page. | Le cadenas : l'enfant voit le haut de son accueil. Un onglet touché depuis un jeu du même espace. |
| 1.m | Cinq choses arrivaient ou partaient avec le premier mot : la rangée « Pour commencer », Nour, la barre « Hier, Maintenant, Après », les cartes de la barre des mots rapides, le sous-titre. | L'accueil : effacer la phrase faisait monter les tuiles. À 320 points, « Oups » descendait quand les mots proposés passaient sur deux lignes. « Hier » touché, ou oublié après quatre secondes. |

## Le point 1.m en détail
- **Mesuré avant** : la grille montait de 195 à 595 points au premier mot, et redescendait à l'effacement. Même la barre des mots rapides montait de 92 points.
- **La cause est retirée, pas compensée.** Plus aucune règle de style ne dépend de la phrase. Un contrôle l'interdit.
- **« Pour commencer » n'est plus au-dessus de la grille.** Ses six mots, et « Attends », sont dans la barre du bas. Elle ne montrait ses mots qu'après le premier mot, et en cachait la moitié sur tablette couchée. Elle les montre maintenant toujours, tous, dans chaque dossier. « Je veux » y est nouveau.
- **Ce que cela coûte** : ces six cartes étaient grandes, phrase vide. En bas, elles sont deux à trois fois plus petites. Les mêmes mots restent en grand dans « Mes mots ». **Décidé par Aziz le 30 décembre : « Oui, garde-les en bas ».**
- **Pourquoi pas seulement « Mes mots »** : les six mots y sont, dans les deux premières rangées. Mais depuis « Manger », il aurait fallu un geste de plus pour dire « Je veux ».
- **La barre « Hier, Maintenant, Après »** a sa place gardée dès l'ouverture. Nour occupe cette place tant que la phrase est vide. Une phrase longue y tient sur deux lignes, puis « … » : la barre du haut la montre en entier.
- **Avec « Simple » ou « Aide »**, il n'y a pas de barre des temps, donc pas de Nour dans Parler. Sur téléphone, Nour n'y était déjà pas.
- **Sur l'accueil**, la place de la barre des temps reste vide après un effacement, jusqu'au prochain écran.

## Le point 1.i en détail
- **La place choisie est celle que l'enfant connaît déjà**, quand sa phrase a des mots. La croix, invisible, garde la sienne. Elle ne peut ni se toucher, ni être lue, ni être choisie au contacteur.
- **Le texte « Touchez une image pour commencer » a moins de place.** Il passe sur quatre lignes au plus. Avec le bouton de la deuxième langue, il devient 👆 jusqu'à 400 points de large.
- **Sur tablette**, ▶ descendait aussi d'un point avec le premier mot. La barre a maintenant la hauteur d'une carte, même vide.

## Le point 1.k en détail
- Un toucher ne compte pas s'il arrive moins de 0,6 seconde après le précédent, au même endroit, sur un autre bouton venu prendre sa place.
- Un choix fait ailleurs, un instant plus tard, au clavier ou au contacteur marche du premier coup.
- Une liste changée entre-temps, ou une lettre tapée, dit que le premier toucher est fini. Un ancien essai (`lot-x-outils-pro`) l'a montré : la garde retenait un toucher voulu, fait par une machine en moins de 0,6 seconde. C'est réparé dans la garde, pas dans l'essai.

## Le point 1.h en détail
- **Une seule règle** (`modules/backup-reminder.js`), quatre réponses : jamais, complète, sans, inconnue. Une seule lecture et une seule écriture (`modules/etat-sauvegarde.js`). Les six endroits et les deux façons de sauvegarder passent par là. Aucun septième endroit ne lit la date.
- **La date et le contenu s'écrivent ensemble.** L'un sans l'autre ne compte pas : Kalimati donne la date, et n'affirme rien sur les photos. Pareil pour une date d'avant la 11.18, et pour des photos illisibles.
- **L'ordre des sauvegardes.** Une sauvegarde sans photos n'efface pas la date de la dernière avec photos. Réglages parent donne alors les deux dates. Après 14 jours, les photos sont à refaire.
- **« À elle »** : photo, vidéo ou voix de carte, image remplacée, photo d'une histoire ou de la journée, scène. Si seule la fiche « Sur moi » manque, la phrase la nomme. Les images de Kalimati et d'ARASAAC ne comptent pas. La lecture s'arrête à la première trouvée. Si elle échoue, Kalimati ne rassure pas.
- **« Plus tard »** cache le rappel des photos sept jours. Il ne cache jamais le rappel des 14 jours, qui passe devant.
- **Le nombre de jours** prend le bon mot en arabe et en darija : un jour, deux jours, de 3 à 10, au-delà, et 100. Six endroits le disent, une seule règle.
- **Le fichier avec photos sort du téléphone** : le panneau demande de le garder en lieu sûr, et de l'envoyer seulement à une personne de confiance.

## Les neuf défauts du point 1.g
1. **N° 10** Préparer un plan : l'objectif en train d'être choisi et la recherche d'un mot s'effaçaient à chaque toucher.
2. **N° 11** Chercher un mot en arabe ne trouvait pas le mot montré à l'écran. Même cause dans la recherche du cabinet.
3. **N° 15** « Retirer ce plan » laissait les objectifs donnés par ce plan, sans le dire. Ils sont nommés, et l'adulte choisit.
4. **N° 16** Un plan reçu dans la journée prenait la réponse donnée le matin à l'ancien plan.
5. **N° 18** Cabinet : le surnom et le code tapés s'effaçaient en changeant d'espace. Même cause : renommer un dossier, et le formulaire du compte.
6. **N° 19** « Plan préparé » restait affiché pour l'autre professionnel.
7. **N° 20** Une marche touchée par erreur ne pouvait plus être enlevée.
8. **N° 21** Un code avec I, O, 0 ou 1 était dit « pas complet ».
9. **N° 22** La ligne d'un enfant, au cabinet, gardait du français en arabe et en darija.

## Exigences faites
- Les treize points, avec pour chacun un essai qui échoue sur la 11.15 et passe sur la 11.18.
- Une famille qui a déjà un code ou un ancien lien ne perd rien, et ne reste pas bloquée.
- Une sauvegarde de 2025, inventée, se restaure toujours.
- Chaque phrase nouvelle existe en français, darija (deux écritures) et arabe.
- Aucune carte déplacée dans la grille, aucune donnée du téléphone effacée, aucune nouvelle table.

## Exigences non faites et pourquoi
- **Défaut n° 12** : il attend le choix C4 d'Aziz.
- **« Envoyer mon retour Bêta »** et les deux phrases du premier démarrage : prévus au lot 5.
- **« Options adultes » dans Parler** : prévu au lot 2.
- **1.j** n'est pas prouvé sur un vrai téléphone Android. Seul un vrai doigt le dira.

## Défauts qui restent, vus pendant ce lot (9)
1. Le défaut n° 12, ci-dessus.
2. Après un partage réussi depuis un iPhone, le cabinet dit encore « Plan préparé. Partagez-le avec la famille ».
3. L'adresse de l'administrateur (`?admin=1`), cadenas fermé, montre encore une phrase pour adulte. Aucun bouton n'y mène.
4. « Importer une grille » montre deux fois la même petite image devant son nom. Déjà ainsi en 11.15.
5. Petite tablette couchée (environ 600 points de haut) : la grille ne montre qu'une demi-rangée d'images, le reste demande de faire défiler. Déjà ainsi en 11.15. Ce n'est pas la même cause que 1.m.
6. Sur un téléphone de 320 points avec deux langues, la barre n'a que 17 à 33 points pour les mots : l'enfant ne voit pas sa carte en entier. Déjà ainsi en 11.15.
7. En darija écrite en lettres latines, les réglages des parents restent surtout en français. Les phrases de ce lot y sont en darija, à côté de boutons français. Déjà ainsi en 11.15.
8. Un nombre suivi d'un mot arabe garde souvent la mauvaise forme : jours depuis la dernière activité au cabinet (« 5 يوم »), mots de la phrase sous « Parler » (« 1 كلمة »). Déjà ainsi en 11.15.
9. En arabe classique, la phrase de Nour est écrite en darija. Déjà ainsi en 11.15.

## Tests lancés et résultat
- `npm test` : 161 contrôles, tous bons (157 avant ce lot, plus quatre nouveaux).
- `tools/test-lot-1-reparations.mjs` : 17 parties, 2 512 vérifications. Sur la 11.15, les 17 échouent.
- `tools/test-lot-1-cadenas.mjs` : 54 vérifications. Sur la 11.15, 23 échouent.
- `tools/test-lot-1-sauvegarde.mjs` (1.h) : 11 parties, 582 vérifications. Sur la 11.15, les 11 échouent.
- `tools/test-lot-1-gestes.mjs` (1.i à 1.m) : 3 529 vérifications. La plupart relisent une par une les règles de style : aucune ne doit dépendre de la phrase. Sur la 11.15, il échoue.
- `tools/e2e/lot-1-reparations.spec.mjs` : 8 essais dans de vrais navigateurs, sur les machines de GitHub. Sur la 11.15, les 8 échouent.
- Premier passage complet des navigateurs : 1 173 essais bons, 31 rouges. Aucun n'était un défaut de Kalimati : 5 anciens essais attendaient les phrases d'avant, 3 essais neufs allaient trop vite. Ils sont mis à jour, sans être affaiblis.
- Passage complet avec les points 1.a à 1.g (ecd2319) : 1 204 essais bons, aucun rouge, six machines.
- Premier passage avec le point 1.h (19f0333) : l'essai du point 1.h rouge sur chaque appareil. Il montrait un vrai défaut sur un téléphone de 320 points, corrigé.
- Dans ce passage, un essai ancien a aussi été rouge une fois : la famille installée depuis Vercel. L'ancienne 11.12, servie sans réseau, n'a pas affiché son accueil en 60 secondes. Il était vert avant, et vert au passage suivant. C'est un essai fragile, pas une preuve de défaut. À surveiller.
- Un second essai ancien a été rouge une fois, sur a1ed9ef : `version-legere`, première visite rechargée aussitôt, type iPhone. Il était vert avant, et vert aux deux passages suivants. Fragile aussi, à surveiller.
- `tools/e2e/lot-1-gestes.spec.mjs` (1.i à 1.l) : 8 essais, avec de vrais gestes du doigt pour Android. Les 16 essais neufs du lot passent sur quatre types d'appareils (64 sur 64). Sur la 11.15, ils échouent tous (32 sur 32).
- Premier passage avec les points 1.i à 1.l (99e91e1) : un seul ancien essai rouge, `lot-x-outils-pro`, sur deux appareils. Il montrait un vrai défaut de la garde du point 1.k, corrigé. Mes essais neufs étaient trop pressés, ils sont réécrits.
- Passage complet avec les points 1.a à 1.l (99d1bee) : 1 240 essais bons, aucun rouge, six machines.
- `tools/e2e/lot-1-tablette.spec.mjs` (1.m) : 6 essais, sur deux types de navigateurs. Quatorze tailles d'écran (neuf de tablette ou d'ordinateur, cinq de téléphone), six langues ou écritures, « Simple », « Aide » et « Coach », grand texte, « Hier ». Tous les essais neufs du lot passent (76 sur 76). Sur la 11.15, ils échouent tous (44 sur 44).
- Passage complet avec le point 1.m (0c52356b) : 1 247 essais bons, 1 rouge, 4 pas lancés à cause de lui. Le rouge est l'essai fragile « famille installée depuis Vercel ». Il s'arrête en ouvrant l'ancienne 11.12, serveur arrêté : la page de la 11.12 n'arrive pas en 60 secondes. Rouge deux fois sur huit passages ce jour-là, toujours au même endroit. La cause n'est pas trouvée. Cette partie de Kalimati (la copie gardée pour marcher sans internet) a été réécrite depuis la 11.12.
- Passage complet final, avec la phrase 294 (0a1eb4a3) : 1 243 essais bons, 1 rouge, 8 pas lancés à cause de lui. Ces 8 essais étaient bons sur 0c52356b, et seul un mot a changé depuis. Le rouge est le second essai fragile, `version-legere` : toute première visite, rechargée aussitôt, type iPhone, plus de 5 secondes. Rouge deux fois sur neuf passages ce jour-là.
- **Mesuré à part, pour savoir si le lot 1 en est la cause : non.** 144 premières ouvertures de la 11.15 et 144 du lot 1, tour à tour, sur trois machines : 1,9 seconde au milieu pour les deux. La plus lente : 4,9 secondes pour la 11.15, 3,9 pour le lot 1. L'attente suit la lenteur de la machine. L'essai refuse au-delà de 5 secondes. À surveiller.
- Passages sur la version envoyée (51bfe802, même application que 0a1eb4a3). Le premier : 1 249 essais bons, 1 rouge, 2 pas lancés à cause de lui. Le second, au moment de l'envoi : **1 252 essais bons, aucun rouge**, six machines.
- **Le rouge du premier passage est à comprendre avant une mise en ligne sur le site.** Une famille ouvre encore l'ancienne 11.12 dans Safari. La nouvelle version arrive et se prépare. La famille ferme, puis rouvre : la page reste sans s'ouvrir plus de trois minutes. C'est `version-legere`, ligne 208 : une fois sur 32 pour le type iPhone, dans les 40 derniers passages lus.
- **Le lot 1 n'en est pas la cause.** Le même jour, la 11.15 seule s'est arrêtée au même moment, sur un autre essai (`demenagement-cloudflare`, ligne 130, type iPhone). Le lot 1 n'a pas touché cette partie. La cause n'est pas trouvée. L'application iPhone n'a pas ce mécanisme : elle se met à jour par l'App Store.
- Constructions iPhone et Android : bonnes, avec le point 1.m (0c52356b).

## Envoi sur TestFlight (30 décembre)
- Copie de secours : `sauvegarde-ios-testflight-avant-11.18` = c0d46db (11.15, numéro 1115.22).
- `ios-testflight` avancé à 51bfe802 à 16 h 59, sans forcer. Aucun Mac libre chez GitHub pendant 50 minutes : trois demandes annulées sans avoir commencé. La quatrième a construit la version. Apple a reçu le fichier à 18 h 03.
- Pas vu : la fin de la préparation chez Apple, ni l'installation sur un vrai iPhone.

## Mise en ligne sur le site (30 décembre)
- Copie de secours : `sauvegarde-site-cloudflare-avant-11.18` = c0d46db (11.15). `site-cloudflare` avancé à 51bfe802 à 18 h 48 min 22, sans forcer. Cloudflare a répondu « Deployed successfully » à 18 h 48 min 45.
- Vérifié sur le site, avec des appareils d'essai vides et un enfant inventé : 85 essais bons, aucun rouge. Huit appareils sont passés de la 11.15 à la 11.18, dossier intact, même sans internet. Les 5 074 adresses du site sont celles du commit.
- Retour en arrière, seulement sur un nouveau oui : `secours-11.20`, le contenu de la 11.15 avec un numéro plus grand. 1 176 essais bons, aucun rouge.
- Pas vérifié : un vrai téléphone sur le site, et une famille encore en 11.12 sur le vrai site.

## Android (30 décembre)
- Fichier signé 1118 prêt (passage GitHub 52813518043, gardé jusqu'au 6 janvier). Aziz le dépose lui-même chez Google.
- Mise à jour de la 11.15 à la 11.18 sur des téléphones simulés : photo, voix enregistrée, mots dits et essai de jeu gardés à l'octet près, même en mode avion.
- Point 1.j sur Android 17 simulé (WebView 145) : un doigt posé sur une carte ne faisait pas bouger la page en 11.15 ; il la fait monter en 11.18.
- Pas vérifié : un vrai téléphone Android.

## La page bloquée après une mise à jour : ce qui est su (30 décembre)
- Vu deux fois dans nos essais du 30 décembre après-midi, type iPhone, une fois avec la 11.18 et une fois avec la 11.15 seule. Même moment les deux fois : une famille en 11.12 ferme, puis rouvre, et la nouvelle version prend la place. L'essai attendait que la page soit « finie », et elle ne l'a jamais été. Personne ne l'a signalé sur un vrai téléphone.
- **Pas reproduit.** De la 11.12 à la 11.18 : 0 sur 1 615 passages (1 453 mesurés à part, et les deux vrais essais refaits 81 fois chacun). De la 11.15 à la 11.18 : 0 sur 910.
- Éliminé : le lot 1 (la 11.15 seule l'a eu aussi) ; une panne fréquente ; le navigateur seul (page minuscule sans Kalimati, 0 sur 626) ; l'installation entière de la 11.12 juste avant, dans le même navigateur (0 sur 465) ; les essais qui passent avant (les deux fichiers entiers, dix fois, aucun arrêt).
- **Un vrai point faible, trouvé en cherchant.** Si le rangement du téléphone ne répond plus, le code de l'application a une limite d'attente depuis la 11.13. Les images, les sons, les listes et les polices n'en ont pas. En forçant cette panne, avec internet : l'accueil se voit au bout de 13 secondes, la page n'est jamais « finie » (le même signe que nos deux arrêts), et les cartes de Parler restent sans image. C'est l'explication la plus proche, **pas une preuve** que c'est ce qui est arrivé.
- **Réparation choisie par Aziz pour la 11.19 (« Oui, ajoute-la », 30 décembre, 20 h 46), pas publiée :** branche `reparation-rangement-muet`, un seul fichier de l'application (`sw.js`). Après 4 secondes sans réponse, l'image ou le son vient du site ; la copie du téléphone garde la main si elle répond, même tard ; jamais un autre son. Contrôle neuf `test-rangement-muet` : 10 cas, dont 4 rouges avant. Dans de vrais navigateurs, types iPhone et Android : 15 images sur 15 absentes avant, 0 après. Passage complet de la branche (52828701134) : 162 contrôles et 1 252 essais bons, aucun rouge. Elle se fusionne avec la 11.19 ; seule la liste des contrôles de `package.json` est à réunir à la main.
- Reste : rangement muet **et** pas d'internet, rien ne peut répondre et rien ne s'ouvre. Éteindre et rallumer le téléphone l'a réglé la seule fois où c'est noté dans le code.
- Branches de mesure, jamais fusionnées : `controle-page-bloquee` (passages 52811311389, 52817752926, 52823188066) et `controle-armoire-muette` (52825867349, 52827444232, 52828156941, 52829362919).

## Images avant et après
- 62 vues, avant et après, sur un petit (360 × 640) et un grand téléphone (402 × 874). Branche `images-lot-1`, faite par la branche de contrôle `controle-images-lot-1`, jamais fusionnée.
- 11 vues de plus pour le point 1.m, n° 63 à 73, sur une tablette Android (768 × 1024) et un iPad (820 × 1180), debout et couchés, et une petite tablette couchée (962 × 601). Un cadre orange montre où était la carte touchée.
- Les 73 vues ont été regardées. Le lot les réunit dans un seul fichier, « Lot 1 avant et après ».
- Après le point 1.m, les 62 premières ont été refaites et comparées point par point. Deux changent à cause d'une réparation : la 44 (« يوم واحد » au lieu de « 1 يوم ») et la 7 (phrase 294). Les 3, 4 et 23 changent par un code tiré au hasard et par l'heure. Les 50 et 55 changent par le contour vert, qui dure un instant après le toucher.
- Les images et les petits écrans ont montré quatorze détails, corrigés : noms des onglets en darija, guillemets coupés en bout de ligne, « Une fille » entourée comme déjà choisie, nom du fichier à chercher, nom de fichier à l'envers en arabe, conseils oubliés dans « Retirer ce plan », mot trop long dans la pastille du haut, gestes du rappel qui ne ressemblaient pas à des boutons, haut du message « Sauvegarde prête » caché à 320 points, « j » français dans Progrès en darija et en arabe, message trop long de la sauvegarde chiffrée, qui poussait « Je l'ai trouvé » sous l'écran, texte d'accueil de la phrase trop serré avec deux langues, ▶ qui descendait d'un point sur tablette, « ↩ » plus étroit que la croix.

## Vérifié sur quels appareils
- Aucun navigateur n'a tourné sur la machine de travail. Les essais de navigateur tournent sur GitHub.
- Aucun vrai téléphone. Aucun parent, aucun professionnel n'a essayé.

## Questions pour Aziz
- Les 112 phrases nouvelles (n° 293 à 404) sont relues par lui le 30 décembre. Une seule change : la 294, « غير ظبط » à la place de « غير حط ». Ne plus les lui redemander.
- Les vues : ses changements, par numéro.
