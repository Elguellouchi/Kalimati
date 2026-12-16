# Lot R — Des exercices construits comme dans les études sérieuses (v10.88)

Branche : `lot-r-essais-fondes-etudes`, partie de `origin/essai` e18816f (v10.87, Lot Q et correction Q.2 fusionnés). Aucun commit sur `main` ni sur `essai`. Une base par enfant, aucune nouvelle table, `DB_VERSION` inchangée (13). Tous les nouveaux états vivent dans des réglages existants (`trialState:<objectif>`, `sessionLength`, `hardDayDay`, `decisionSwitchLog`).

## Ce qui change pour la famille

- Les essais notent maintenant la cible, la place de la bonne image, le temps de réponse, les erreurs, l'aide reçue, le numéro de séance et la journée difficile. Le CSV détaillé et les graphiques par objectif le montrent à l'adulte.
- Les places des réponses sont équilibrées : la bonne image ne revient jamais trois fois de suite au même endroit, sans jamais déplacer les cartes de la grille Parler.
- L'aide suit la cible : immédiate pour une cible nouvelle, puis 2 s, 4 s et le délai choisi par l'adulte. L'adulte choisit le type d'aide : main, moins d'images ou sans erreur (pièges à 35 %, 65 %, 100 %).
- Après une erreur : bravo doux, sans confettis ni étoile. Le nouvel essai de la même cible viendra dans un prochain lot. Deux erreurs de suite remettent la cible à l'état « nouvelle ».
- Le grand bravo (confettis, bandeau, étoile) est réservé à la réussite seule. Avec aide ou après erreur : « Bien ! » et le mot cible, sans fête. Aux étapes 5 et 6, la fête est plus rare. Le mot cible est redit après un court silence de 300 ms. L'ami n'est gagné qu'après 3 réussites seules.
- Un niveau se termine avec 80 % de réussites seules sur les 10 derniers essais. Un changement d'étape demande 90 % sur 2 jours différents. Si c'est trop dur, le niveau redescend doucement, jamais un jour marqué « journée difficile ».
- Une séance fait 12 essais (réglage 8 / 12 / 20 / sans fin), annonce la fin 2 essais avant, puis propose « Encore » et « Fini ». Le bouton « Fini » est là pour s'arrêter sans que ce soit un échec.
- L'adulte dispose d'un bouton « Journée difficile », de graphiques par objectif (filtre lieu et intervenant, ligne du jour où le Lot R s'est activé, journées difficiles en gris), de conseils de décision sans mot interdit et d'un journal des changements de réglages.
- Les consignes et félicitations des jeux passent par un traducteur FR / darija / arabe (tableau plus loin). Les lettres Q.1 suivent l'ordre fixe a, m, s, i, r, o, l, u, f, n, v, puis b, p, d, t ; le modèle G.1 attend 0, 0, 2 s, 4 s puis 5 s.
- Les plateaux affichent 2 images aux niveaux 1 à 10, puis 3 images de 11 à 50. Un toucher dans les 400 ms après l'affichage ou deux touchers sur la même image en moins de 350 ms sont ignorés.

## Exigences faites

- L R-01 — Champs ajoutés dans `meta` des essais (target, pos, n, latencyMs, wrongTaps, helpDelayMs, helpType, kind, firstOfDay, session, engine: 'R1', hardDay). Export CSV enrichi. Aucune table, aucun champ nominatif. Test de non-export vers `cloud-cohort`.
- L R-02 — La correction du dernier essai recalcule le niveau, une seule fois (protection contre le double comptage).
- L R-04 — Places équilibrées dans les plateaux de jeux (jamais 3 fois de suite, écart ≤ 2 sur 12). La grille Parler et les positions des cartes ne changent pas.
- L R-05 — Cible nouvelle = aide immédiate aux 2 premières présentations, puis 2 s, 4 s, délai de base ; « Pas d'aide » reste sans aide ; étape 6 sans main sauf cible vraiment nouvelle.
- L R-06 — Réglage par jeu « Main » / « Moins d'images » / « Sans erreur » : liste déroulante sous chaque graphique d'objectif dans Progrès, enregistrée dans le réglage local `helpTypes` (défaut Main), avec journal des changements. « Moins d'images » cache la moitié des pièges sans déplacer les autres.
- L R-08 — Deux erreurs de suite sur la même cible : la cible redevient nouvelle (aide immédiate).
- L R-09 — Réussite seule : grand bravo complet avec confettis et étoile ; avec aide : « Bien ! » et mot cible, sans confettis ni bandeau ni étoile.
- L R-10 — Autocollant « ami » après 3 réussites seules de moteur R1 uniquement (un « plus » noté à la main par l'adulte ne compte plus).
- L R-12 — Le mot cible est redit après le bravo avec une pause de 300 ms (minuteur annulé si le plateau se ferme). Sans synthèse vocale, rien ne casse.
- L R-15 — Fin de niveau avec 80 % de réussites seules sur les 10 derniers essais notés, jours difficiles exclus.
- L R-16 — Changement d'étape avec 90 % sur 2 jours différents, premiers essais du jour par cible réelle (`meta.target`, sinon `item`), minimum de cibles vues sur 30 jours ; sinon arrêt au dernier niveau de l'étape.
- L R-17 — Retour en arrière doux : moins de 50 % de réussites seules et au moins 4 échecs sur 10 essais, jamais sous le début de l'étape, délai de 10 essais, hors journée difficile.
- L R-22 — Séance de 12 essais par défaut (8 / 12 / 20 / sans fin), annonce 2 essais avant la fin, carte « Encore / Fini » sans rouge.
- L R-23 — Graphique par objectif dans le tableau adulte : parts seul / avec aide / non réussi, filtres lieu et intervenant, ligne verticale « moteur R1 », journées difficiles grisées.
- L R-25 — Ordre fixe des lettres latines et vivier par niveau (`modules/lot-r-exercices.js`), branché sur Q.1 pour l'ordre des lettres.
- L R-26 — Modèle G.1 : voix immédiate aux 2 premières présentations, puis 2 s, 4 s et sablier 5 s.
- L R-27 — 2 images aux niveaux 1 à 10, 3 images de 11 à 50, branché dans le fournisseur de niveau, les générateurs ex-next / ex-online et le plateau de choix (sans marge adaptative sur ces niveaux).
- L R-29 — Touchers involontaires ignorés : moins de 400 ms après l'affichage, ou même image en moins de 350 ms. Ni erreur, ni réussite, ni départ de latence.
- L R-30 — Mode « Sans erreur » : pièges à 35 %, 65 % après 2 réussites seules, 100 % ; baisse d'un cran après erreur ou hésitation de plus de 6 s ; pas de signal négatif.
- L R-31 — Bouton « Journée difficile » dans la barre adulte, valable pour la journée, essais marqués `hardDay`, exclus des portes, du retour en arrière et du filet de sécurité de montée rapide.
- L R-33 (partiel mais branché pour les réglages ajoutés) — Journal des changements de réglages avec date, borné à 100 entrées, visible dans le tableau adulte ; y compris le type d'aide choisi par jeu.

## Exigences non faites et pourquoi

- L R-03 — La rotation des cibles existe dans le moteur pur (`nextTarget`, testée sur 200 tirages) mais n'est pas branchée sur les 63 générateurs d'exercices, qui gardent leur tirage actuel. Brancher ce moteur demande de reprendre chaque générateur un par un ; reporté pour ne pas casser les exercices existants dans ce lot.
- L R-07 (nouvel essai après erreur) — Le calcul de la généralisation d'acquisition (autre exemplaire après 3 réussites seules, `generalisationDue`, testé) est dans le moteur pur, mais le nouvel essai automatique de la même cible après une erreur n'est pas enchaîné par les générateurs. Après une erreur : bravo doux, sans confettis ni étoile. Le nouvel essai de la même cible viendra dans un prochain lot.
- L R-11 — La fête réduite aux étapes 5 et 6 est dans le moteur et testée ; le réglage adulte pour couper cette réduction n'est pas ajouté.
- L R-13 — Les consignes principales de `ex-online.js` et `ex-next.js` passent par `exTx` (35 entrées + 12 modèles), mais plusieurs consignes et félicitations propres à certains objectifs restent en français. La liste des textes traduits est plus bas pour relecture native.
- L R-14 — La consigne courte aux étapes 1-2 et les 3 tournures des étapes 5-6 ne sont pas toutes branchées.
- L R-18 — Les révisions 1/3/7 jours (début de séance, 1 essai sur 5, réglage Oui/Non) existent dans le moteur pur et les tests, pas encore dans le déroulé des séances.
- L R-19 — Les sondes de maintien 7/14/30 jours existent dans le moteur pur (`probeDue`, `reviewDue`) mais ne sont pas déclenchées automatiquement par les exercices.
- L R-20 — Le compte par 2 formes d'image et le pont photo familiale → picto ne sont pas branchés dans les générateurs.
- L R-21 — La sonde de généralisation par jour existe dans le moteur pur, pas encore affichée ni déclenchée dans les jeux.
- L R-24 — Les conseils de décision sont branchés et sans mot interdit, mais les 4 suggestions avec leur source courte (Leaf et al., 2020 ; etc.) ne sont pas toutes reprises mot pour mot.
- L R-32 — Le passage automatique en aide immédiate et 2 images après 3 « non réussi » de suite n'est pas codé.
- L R-33 — Les 5 interrupteurs de blocs (aide, erreur, bravo, réussite, révision) ne sont pas tous ajoutés ; seuls les réglages nouveaux (journée difficile, durée de séance, type d'aide par jeu) et les interrupteurs existants sont journalisés.
- L R-09 / L R-11 (réglages adultes) — Le réglage « Bravo égal pour tous les essais » et la note adulte unique ne sont pas ajoutés.
- L R-25 (suite) — La règle « lettre suivante à 90 % de premiers essais du jour seuls » n'est pas branchée.

## Correction R-bis (même branche, même version v10.88)

Cinq défauts signalés avant fusion ont été corrigés sur la même branche `lot-r-essais-fondes-etudes`, avec un commit par défaut corrigé. Pas de nouvelle version, pas de nouvelle table, aucun nouveau fichier servi au navigateur, aucun changement Supabase, aucun commit sur `main` ni sur `essai`.

### Défaut 1 — la cible valait « _ » dans au moins 24 jeux

- `choiceBoard` accepte un `targetId` explicite. `choiceGame` et `orderGame` (`ex-next.js`) ainsi que les jeux en ligne (`ex-online.js`) transmettent la vraie cible, et chaque bonne réponse porte son `targetId` quand le générateur la connaît. Les autres générateurs (`ex-visual`, `ex-academic`, `ex-receptive`, `ex-hygiene`, `ex-autonomy`, `ex-verbal`, `ex-emotions`, `ex-ortho`) ont reçu le même branchement.
- `recordTrial` (`aba.js`) ne considère jamais « _ » comme une cible : il prend `meta.target`, puis la cible du plateau si elle n'est pas « _ », puis `item`, sinon `null`.
- Preuves Node (`tools/test-lot-r.mjs`) : `targetKeyOf({ correct: true, render })` sans cible renvoie `null`, jamais « _ » ; contrôle des sources B.1, C.2, `choiceGame` et jeux en ligne ; le test L Q-03 ne fabrique plus de cible « _ ».
- Preuves E2E : « Lot R-bis défaut 1 : 5 essais B.1 enregistrent la vraie cible affichée, jamais « _ » » (5 essais, 5 `meta.target` égaux aux cibles affichées) et « Lot R-bis défaut 1 : une nouvelle cible reçoit la main tout de suite après 10 essais d’autres cibles ».

### Défaut 2 — « Sans erreur » comptait les réussites assistées comme seules

- En mode sans erreur, quand les pièges sont à 35 % ou 65 % d'opacité, l'essai est noté « avec aide » (`helped = true`, `helpType: 'sans-erreur'`) et devient `prompt` dans `auto-rating.js`, sans étoile, avec bravo doux. À 100 %, la règle normale s'applique.
- Un piège touché garde le halo fixe et l'estompage, sans secousse, son négatif ni classe d'erreur ; l'essai est numériquement « non réussi » (`minus`).
- Preuves Node : `auto-rating` transforme un résultat assisté en `prompt` avec `meta.aide = 'avec_aide'`, `meta.helpType = 'sans-erreur'`, `score = 0.5`, et un résultat après erreur en `minus` ; contrôle des sources `if (op < 1) { helped = true; markBoardHelped(gId, 'sans-erreur'); }` et `if (!errless || errless.protected === false) erred = true;`.
- Preuves E2E : « Lot R-bis défaut 2 : sans erreur à 35 %, la bonne réponse = avec aide, bravo doux sans étoile » et « Lot R-bis défaut 2 : sans erreur à 100 %, toucher le piège puis réussir = non réussi, sans signal négatif ».

### Défaut 3 — la porte d'étape était trop facile

- `stageGate` regroupe par `meta.target` (secours `item`). `countDistinctTargets` compte les cibles différentes vues sur les 30 derniers jours, au moins 1. `sessionMeta` calcule le premier essai du jour pour chaque cible.
- Preuves Node : deux jours avec une seule cible réussie et un jeu de 8 cibles refusent le passage d'étape ; deux jours avec 5 cibles réussies à 90 % l'autorisent ; `sessionMeta` donne `firstOfDay` vrai pour une cible jamais vue le jour même, faux pour la même cible déjà vue, vrai à nouveau le lendemain.
- Preuve E2E : le test L Q-03 sème les vraies cibles B.1 des niveaux 302 et 501 au lieu de « _ ».

### Défaut 4 — la descente de niveau s'affichait à l'enfant

- `stepDown` descend d'un seul niveau, jamais sous le début de l'étape. Le message « On consolide » n'est plus un bandeau `level-toast` ajouté à la page : il reste dans la note adulte existante `.level-return-note`, déjà absente du mode enfant.
- Preuves Node : `stepDown` de 80 vers 79, de 55 vers 54, refus au plancher 51.
- Preuve E2E : « Lot R-bis défaut 4 : en mode enfant, la descente d’un niveau ne montre aucun message » vérifie que le niveau passe de 200 à 199 et qu'aucun `.level-toast` n'existe.
- Question pour Aziz : la descente est maintenant de 1 niveau (au lieu de 10). Si tu préfères une descente de 10 niveaux, dis-le et on la remettra, toujours sans message à l'enfant.

### Défaut 5 — le compte rendu disait plus que le code

- La phrase sur l'erreur est corrigée : « Après une erreur : bravo doux, sans confettis ni étoile. Le nouvel essai de la même cible viendra dans un prochain lot. »
- Dans `trial-engine.js`, le transfert d'acquisition s'appelle maintenant `generalisationDue` (`generalisationDueIn`, `pendingGeneralisation`, type `generalisation`) pour ne pas être confondu avec l'essai de la même cible après erreur (L R-07). L'ancien champ `pendingTransfer` déjà enregistré sur un téléphone est relu et converti sans perte.
- Les commentaires utiles retirés de `widgets.js` pour tenir sous 800 lignes sont restaurés dans l'en-tête de `choice-trial.js` (mode calme, délai d'aide, adaptation des choix, lecture de l'énoncé, aide sans erreur, séquence, jetons, tri, compteur, vidéo modèle, onglets, passage automatique et célébration).
- Preuves Node : le test de généralisation vérifie `generalisationDue` une seule fois dans 1 à 3 essais après 3 réussites seules, `pendingGeneralisation` vidé après service, et la relecture sans perte de l'ancien nom `pendingTransfer`.

## Tests lancés et résultat

### npm test (dernières 20 lignes réelles de `test.log`, code de sortie 0)

```
✓ choix effectifs : 2 jusqu’à 10, 3 de 11 à 50 ; jour difficile sans baisse de niveau
✓ consignes : « Montre le … » et « , puis … » traduits
✓ cible : jamais « _ » ; choiceBoard, choiceGame et les jeux en ligne reçoivent targetId
✓ sans erreur : pièges 35/65 % = avec aide sans étoile ; 100 % = règle normale
✓ porte d’étape : meta.target, 30 jours, premier essai du jour par cible
test-lot-r : OK
(node:35116) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)

997 couleurs hexadécimales analysées dans 217 fichiers.
Couleurs de contenu autorisées (objets, couleurs nommées, teints) :
  modules/clinique.js : 1 — nuancier des couleurs à nommer
  modules/ex-autonomy.js : 1 — nuancier des couleurs à nommer
  modules/ex-next.js : 2 — nuancier des couleurs à nommer
  modules/ex-online.js : 1 — nuancier des couleurs à nommer
  modules/ex-visual.js : 1 — nuancier des couleurs à nommer
  modules/friends.js : 24 — teints et vêtements des personnages
  modules/nour.js : 1 — joues du personnage Nour
  modules/visuals.js : 16 — pictogrammes (pomme, ballon, chaussure) et teints du visage
Rouges non autorisés : 0
```

Résumé : `npm test` vert, code de sortie 0, y compris `tools/test-lot-r.mjs` (23 contrôles), `test-lot-p`, `test-version`, `test-cache-scope`, `test-lot4-qualite` et `audit-zero-red`.

### Audit des couleurs

`node tools/audit-zero-red.mjs` : 997 couleurs hexadécimales analysées dans 217 fichiers, 0 rouge non autorisé.

### Audit global (2 erreurs déjà présentes avant le lot)

`node tools/audit-global.mjs` : 11 contrôles passés, 2 erreurs :
- `Import introuvable : modules/lexique-import.js → ./lexique-words-${index + 1}.js`
- `Appels réseau dans des modules non prévus : ./modules/net-fetch.js, ./modules/obf-ui.js, ./modules/pro-auth.js, ./modules/pro-backend.js`

Ces fichiers ne sont pas modifiés par le Lot R (absents du diff). Aucun nouveau module du lot ne fait d'appel réseau.

### E2E Playwright

Un premier lancement groupé `npm run test:e2e` a été arrêté par la limite de 2 heures de l'outil avant le résumé final. Les quatre profils ont donc été relancés séparément sur le port standard 4173 (`npx playwright test --project=<profil> --reporter=line`). Sorties réelles après la correction R-bis :

```
iphone-13-webkit :     27 skipped, 173 passed (26.3m), EXIT=0
pixel-5-chromium :     12 skipped, 189 passed (15.6m), EXIT=0
chromium-sans-caches : 21 skipped, 182 passed (16.4m), EXIT=0
iphone-13-safari-reel : 15 skipped, 185 passed (22.8m), EXIT=0
```

Total : 729 réussis, 75 sautés, 0 échec. Les 75 tests sautés sont les tests conditionnels déjà ignorés par profil avant le lot (migrations anciennes, essais, hors ligne d'essai sur certains profils). Le fichier `tools/e2e/lot-r-essais-etudes.spec.mjs` passe sur les 4 profils avec ses 3 tests Lot R et ses 5 tests R-bis (toucher < 400 ms ignoré, célébration pleine/sobre, fin de séance 12 essais avec Encore/Fini en arabe, graphiques par objectif, cible réelle B.1, main sur nouvelle cible, sans erreur 35 % et 100 %, descente sans message en mode enfant). Les 5 tests R-bis sont aussi présents dans les journaux des quatre profils.

Adaptations de tests anciens, sans affaiblissement des contrôles :
- `lot-n1`, `lot-l-design`, `lot-q` : attente de 450 ms avant le premier toucher d'un plateau, conforme à la nouvelle règle L R-29 (les touchers < 400 ms sont ignorés). Toutes les assertions sont conservées.
- L Q-03 : vérifie d'abord que la main arrive tout de suite sur une cible nouvelle (L R-05), puis marque les vraies cibles B.1 des niveaux 302 et 501 comme déjà vues 4 fois (jamais « _ ») pour vérifier les délais adultes +2 s étape 4 et +4 s étape 5 (base 3 s), inchangés.
- L Q-13 : marque la vraie cible C.4 (identifiant de la paire) comme déjà vue 4 fois pour vérifier que 🔊 ne compte pas comme aide ; sinon la main immédiate d'une cible nouvelle (L R-05) aurait transformé l'essai en « avec aide » avant le toucher.

## Vérifié sur quels appareils

- Playwright `iphone-13-webkit` (WebKit iPhone), `pixel-5-chromium` (Android), `chromium-sans-caches` (sans Cache API) et `iphone-13-safari-reel`.
- Aucun téléphone physique n'a été testé dans ce lot. La relecture par un locuteur natif des textes darija et arabes reste à faire.

## Questions pour Aziz

1. Le bravo plus calme après une aide : ta fille le vit-elle bien ?
2. La séance de 12 essais te paraît-elle juste ?
3. Qui peut relire les textes darija et arabes (tableau ci-dessous) ?
4. Veux-tu un lot plus tard pour l'atelier de préférences par paires (CARE, MSWO) ?
5. Veux-tu un lot plus tard pour les lettres arabes ?
6. Le Lot R branche les règles sur une partie des exercices : veux-tu un lot de suite pour brancher la rotation des cibles, les révisions 1/3/7 jours, les sondes et la généralisation sur les 63 générateurs ?
7. Les 5 interrupteurs de blocs et le réglage « Bravo égal pour tous les essais » doivent-ils être ajoutés au prochain lot ?
8. Faut-il corriger les 2 erreurs de l'audit global (import lexique et modules réseau existants) dans un lot séparé ?

## Textes nouveaux darija et arabes à relire par un locuteur natif

### Consignes et félicitations des exercices (`modules/ex-i18n.js`)

| Français | Darija (lettres latines) | Darija (lettres arabes) | Arabe |
|---|---|---|---|
| Trouve le même : | L9a li kif kif : | لقى لي كيف كيف : | اعثر على نفس الشيء: |
| Trouve le même | L9a li kif kif | لقى لي كيف كيف | اعثر على نفس الشيء |
| Qu’est-ce qui vient après ? | Chno kayji men ba3d ? | شنو كيجي من بعد؟ | ما الذي يأتي بعد؟ |
| Trouve l’intrus | L9a li mkhalef | لقى لي مخالف | اعثر على المختلف |
| Remets dans l’ordre : avant, pendant, après | Rj3hom f tertib : 9bel, 7in, men ba3d | رجعهم ف الترتيب: قبل، حين، من بعد | أعدها بالترتيب: قبل، أثناء، بعد |
| Qu’est-ce qui manque ? | Chno n9ess ? | شنو نقص؟ | ما الناقص؟ |
| Regarde, puis fais pareil | Chouf, w dir kif kif | شوف، ودير كيف كيف | انظر ثم افعل مثله |
| Qu’est-ce qui se passe ? | Chno kaywe9e3 ? | شنو كيوقع؟ | ماذا يحدث؟ |
| Montre-moi | Wri li | وري لي | أرني |
| Montre | Wri | وري | أرني |
| Bravo | Bravo | برافو | أحسنت |
| Bravo ! | Bravo ! | برافو! | أحسنت! |
| On réessaie ensemble. | N3awdo m3a b3adna. | نعاودو مع بعضنا. | لنجرب معاً مرة أخرى. |
| Dans le bon ordre ! | F tertib lme9ada ! | بالترتيب المقاد! | بالترتيب الصحيح! |
| Ne posez pas de question : attendez que l’enfant nomme l’image. | Ma tsewwlch : tsenn lwld isemmi tsawra. | ما تسولش: تسنى الولد يسمي التصويرة. | لا تسأل: انتظر أن يسمي الطفل الصورة. |
| Toutes les images sont passées ! | Kollhom tsawer dawzo ! | كاملهم التصاور دازو! | كل الصور مرت! |
| Nouvelles images | Tsawer jdad | تصاور جداد | صور جديدة |
| 🔀 Nouvelles images | 🔀 Tsawer jdad | 🔀 تصاور جداد | 🔀 صور جديدة |
| Autre exemple | Mital akhor | مثال آخر | مثال آخر |
| Essai suivant | Essai li jay | المحاولة الجاية | المحاولة التالية |
| Retrouve l’image | L9a tsawra | لقى التصويرة | اعثر على الصورة |
| Retrouve les images | L9a tsawer | لقى التصاور | اعثر على الصور |
| Regarde bien… | Chouf mzyan… | شوف مزيان… | انظر جيداً… |
| Puzzle terminé ! | Puzzle kmel ! | البازل كمل! | اكتمل اللغز! |
| Tout est rangé ! | Kolchi terta7 ! | كلشي ترتب! | كل شيء مرتب! |
| Bravo, tout est rangé ! | Bravo, kolchi terta7 ! | برافو، كلشي ترتب! | أحسنت، كل شيء مرتب! |
| Réponse attendue (pour l’adulte) | Jawab lmontader (l kbir) | الجواب المنتظر (للكبير) | الإجابة المتوقعة (للبالغ) |
| Fais pareil avec tes vrais cubes sur la table. | Dir kif kif b les cubes l7a9i9yin fo9 tabla. | دير كيف كيف بالكوبات الحقيقيين فوق الطابلة. | افعل مثله بمكعباتك الحقيقية على الطاولة. |
| Range chaque image dans la bonne boîte. | 7ett kol tsawra f sandou9 lme9ada. | حط كل تصويرة ف الصندوق المقاد. | ضع كل صورة في الصندوق الصحيح. |
| Qu’est-ce qui va avec ? | Chno kaymchi m3a ? | شنو كيمشي مع؟ | ما الذي يتوافق معها؟ |
| Il en reste combien ? | Ch7al b9a ? | شحال بقى؟ | كم بقي؟ |
| Combien en tout ? | Ch7al b koll ? | شحال بالكل؟ | كم في المجموع؟ |
| Combien ? | Ch7al ? | شحال؟ | كم؟ |
| Montre-moi ce qui ne se mange pas | Wri li ma kayttekelsch | وري لي ما كيتاكلش | أرني ما لا يؤكل |
| 🔀 Autre exemple | 🔀 Mital akhor | 🔀 مثال آخر | 🔀 مثال آخر |

Modèles traduits (variable entre guillemets) :
- « Montre-moi ce qui va avec : … », « Par quelle lettre commence « … » ? », « Compte seulement les … », « Compte les … »
- « Touche d'abord l'image « … », puis « … » », « Touche « … », puis « … » »
- « Montre le … », « Montre-moi … », « Trouve … », « Retrouve les … images », « Regarde bien… », « Combien … »

### Fin de séance (`modules/section-i18n.js`)

| Clé | Français | Darija latine | Darija arabe | Arabe |
|---|---|---|---|---|
| sessionEnd | C’est fini pour aujourd’hui | Sali lyoum | خلصنا لليوم | انتهينا لهذا اليوم |
| sessionDoneNote | {n} essais faits ensemble | {n} essais m3a b3adna | {n} محاولات مع بعضنا | {n} محاولات معاً |
| sessionEncore | Encore | Zid merra | زيد مرة | مرة أخرى |
| sessionFini | Fini | Sali | كملت | انتهى |
| sessionRemaining | Encore {n} essais et on s’arrête | Baqi {n} essais w n7ebso | باقي {n} محاولات ونحبسو | بقيت {n} محاولات ثم نتوقف |

## Revue des 10 portes consultants

Relue sur le diff final du worktree `lot-r-essais-fondes-etudes`. Les réserves bloquantes ont été corrigées puis revérifiées par le consultant concerné.

| Porte | Verdict | Preuves et suites données |
|---|---|---|
| 01 Sensoriel (`Kali-C01-Neuro-Sensoriel`) | OK | Même voix, volume et débit ; pause de 300 ms avant le mot cible ; aucun nouveau son ; confettis masqués en mode sobre/aucune et mouvement réduit ; aucun rouge (audit-zero-red vert). Réserve corrigée : le minuteur de 300 ms est suivi (`targetTimer`) et `clearTimers` reste enregistré pour l'annuler. Reste : si l'écran est quitté dans les 300 ms, `stopAllChoiceTimers` n'annule pas ce mot (sans effet visible sur un autre écran). |
| 02 Moteur (`Kali-C02-Moteur-CAA`) | OK | Touchers < 400 ms et répétés < 350 ms testés en E2E ; grille Parler et positions CAA non touchées ; « Moins d'images » masque sans déplacer ; latence jamais dans une règle de réussite. Réserve corrigée : en mode « Sans erreur », un piège touché ne compte plus comme erreur. |
| 03 Langue (`Kali-C03-Linguistique`) | OK avec réserve écrite | Les 5 points bloquants sont levés : « Montre le A » et « Touche « a », puis « chien » » traduits en arabe et darija ; lettres latines forcées en lecture LTR sous `[dir="rtl"]` ; coquille cyrillique supprimée ; impératif darija corrigé (`7seb` / `عد`) ; libellé adulte de `ex-next.js` traduit par `exTx`. Réserve écrite : traductions partielles restantes signalées dans les exigences non faites ; « حساب » restant dans le lexique préexistant (`بلاфон`) hors Lot R. |
| 04 Émotions (`Kali-C04-Coregulation`) | OK après correction | Célébrations pleine / demie / sobre / aucune conformes ; aucun message négatif ni rouge en mode enfant ; « Journée difficile » bloque le retour en arrière doux et le filet de sécurité (corrigé dans le parcours normal `applyOne` et la correction, test 19). |
| 05 Jeu ensemble (`Kali-C05-Synchronie-NDBI`) | OK | Conseils orientés jeu avec l'adulte et les vrais objets ; graphique filtrable par lieu et intervenant. Réserve corrigée : l'autocollant « ami » ne compte plus que les réussites seules du moteur R1 (`meta.engine === 'R1'`), pas un « plus » noté à la main. |
| 06 Transitions (`Kali-C06-Fonctions-Executives`) | OK avec réserve écrite | Fin de séance annoncée 2 essais avant, carte « Encore / Fini », journal des changements. Réserve levée : L R-27 branché (2 images niveaux 1-10, 3 images 11-50) dans le fournisseur, ex-next, ex-online et le plateau de choix ; test 19 couvre la chaîne. Réserves écrites : le réglage adulte « Toujours 2 images » perd sa priorité aux niveaux 11-50 ; le garde-fou dépend du fournisseur (2 ou 3 en production) ; certains exercices hors plateau gardent 4 objets à bas niveau (antérieur au lot). |
| 07 Comportement positif (`Kali-C07-Autodetermination-PBS`) | OK | Bravo différencié conforme ; « Sans erreur » conforme ; aucun signal punitif ; l'enfant peut arrêter ; aucun objectif ne vise l'autorégulation. Réserve corrigée : la progression 35 % → 65 % → 100 % est réellement incrémentée par `boardCorrect` (+1 si seul, −1 après hésitation de plus de 6 s). |
| 08 Santé (`Kali-C08-Pedopsychiatrie`) | OK avec réserve écrite | Journées difficiles exclues des portes et du retour en arrière ; aucun mot interdit dans les nouveaux textes ; export cabinet en comptages agrégés, aucune nouvelle donnée nominative ; pas de nouvelle table. Réserve corrigée : conseils de décision reformulés sans promesse ni mot interdit. |
| 09 Équité et éthique (`Kali-C09-Equite-Ethique`) | OK avec réserve écrite | Félicitations naturelles au Maroc sans formule religieuse imposée ; teinte de peau inchangée ; saut de palier adulte libre. Réserves : relecture native des textes darija/arabe à faire ; plusieurs consignes d'objectifs restent en français ; corrigés : coquille cyrillique, impératif darija et libellé adulte de `ex-next.js`. |
| 10 Architecture (`Kali-C10-Architecture-SETT`) | OK | Aucun fichier > 800 lignes (`widgets.js` 789, `cabinet.js` 784, `dashboard.js` 775, `ex-next.js` 728) ; aucun réseau nouveau ; `DB_VERSION` inchangée (13) ; état borné à 200 cibles ; `cloud-cohort` ne reçoit aucun nouveau champ ; précache `sw.js` complété ; v10.88 dans `version.js`, `sw.js`, `index.html`, `package.json` ; fonctionne sans `window.caches` ni synthèse vocale. Réserve corrigée : les `catch` silencieux de `choice-trial.js` écrivent maintenant dans `error-log.js`. |
