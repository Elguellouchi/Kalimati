# Lot S — Brancher les essais préparés au Lot R (v10.89)

Branche : `lot-s-essais-branches`, partie de `origin/essai` b292163 (v10.88, Lot R-bis fusionné). Aucun commit sur `main` ni sur `essai`. Une base par enfant, aucune nouvelle table, `DB_VERSION` inchangée (13). Tous les nouveaux états vivent dans des réglages existants de l'enfant (`trialState:<objectif>`, `decisionSwitchLog`, réglages locaux du profil enfant). Aucun changement Supabase.

## Ce qui change pour la famille

- Dans les jeux de choix branchés (29 jeux), le moteur choisit maintenant la cible. Après une erreur suivie d'une bonne réponse : bravo doux, puis un nouvel essai de la même cible revient dans 1 à 3 essais, avec des places et des pièges mélangés et une aide après 2 s. Une réussite seule donne le grand bravo et l'étoile. Un échec ne relance pas de transfert et compte dans la règle des deux erreurs de suite. L'interrupteur « Après une erreur » coupé supprime ce transfert.
- Les échauffements (2 par jour au maximum), les révisions (1, 3, 7, 14 et 30 jours) et les sondes sont servis par le même plan de cible. Ils ne donnent jamais d'étoile et ne comptent ni pour les portes de niveau ou d'étape, ni pour le retour en arrière. Une révision ratée revient le lendemain. Le réglage adulte « Révisions » permet de couper les révisions.
- Aux étapes 5 et 6, la fête n'a lieu qu'une réussite seule sur deux (compteur gardé dans l'état, pas de tirage au hasard). La phrase de félicitation reste dite à chaque réussite seule. Aux étapes 1 à 4, rien ne change. À l'étape 6, plus d'aide automatique sauf pour une cible vraiment nouvelle (deux premières présentations) ; le réglage « Pas d'aide » reste prioritaire.
- Nouveau réglage adulte « Bravo égal pour tous les essais », désactivé par défaut pour chaque enfant. Activé, une réussite avec aide ou après erreur reçoit le même bravo (confettis et bandeau) qu'une réussite seule, mais l'étoile reste réservée aux réussites seules. Le choix est daté dans le journal des changements et la raison est affichée.
- Six interrupteurs par jeu dans le tableau adulte, tous actifs par défaut : « Aide qui s'efface », « Après une erreur », « Grand bravo réservé aux réussites seules », « Portes de réussite », « Révisions » et « Sondes ». Chaque changement est écrit avec sa date, son nom et sa valeur dans le journal existant. Les graphiques par objectif affichent de petits repères verticaux aux dates de changement et séparent les sondes des essais normaux. Rien de tout cela n'apparaît en mode enfant.
- Sondes : entretien 7 jours après l'acquisition puis tous les 7 jours, au premier essai du jeu ce jour-là, sans aide automatique. Généralisation une fois par cible acquise, à partir de l'étape 3, jamais avec la forme d'image déjà utilisée quand le jeu en a plusieurs, sans aide automatique. Une sonde réussie donne un bravo doux ; une sonde ratée ne donne aucun signal négatif, aucune aide forcée et ne change ni étoile ni niveau. Après deux sondes d'entretien ratées de suite (hors journées difficiles), la barre adulte propose « Revoir l'étape X ? » avec le bouton de palier existant, jamais automatiquement. Après un passage d'étape, la barre adulte affiche « À essayer en vrai : montrer le vrai objet pendant un jeu ensemble. ».
- Après une bonne réponse, le jeu dit « Bravo ! », attend 300 ms, puis dit le mot cible. Si une carte CAA a une voix enregistrée, le jeu utilise cette voix (`sayCard`), sinon la synthèse du téléphone. Sans aucune voix, le mot reste affiché et rien ne casse.
- Les textes de fin de séance ont une version darija latine et une version darija en lettres arabes identiques (tableau plus bas). Le bouton « Fini » reste choisi par l'enfant, sans reproche. Les consignes et félicitations des jeux `ex-next.js` et `ex-online.js` passent par le traducteur avec des tournures adaptées aux étapes 1-2, 3-4 et 5-6.
- Les lignes de constat qui parlaient de « lwld » / « الولد » utilisent maintenant un mot neutre fixe, `ttfel` en darija latine et `الطفل` en darija en lettres arabes, sans prénom (corrigé au Lot S-bis, défaut 2). La liste avant/après est plus bas pour relecture native.
- Les jeux branchés sont 24 jeux de `ex-next.js` et 5 jeux de `ex-online.js`. Les autres gardent leur fonctionnement actuel ; leur liste exacte et la raison sont plus bas.

## Exigences faites

- L S-01 — `planNextTrial` applique l'ordre : sonde d'entretien due > transfert dû > échauffement (2 par jour au plus) > sonde de généralisation due > révision due (1 essai sur 5 au plus, seulement si `reviewDue`) > rotation normale. La sonde d'entretien due est servie au tout premier essai du jour, avant l'échauffement ; l'échauffement exclut la cible sondée (et la cible de la sonde de généralisation du jour), et si aucune autre cible déjà réussie n'est disponible, l'échauffement est sauté pour la journée (corrigé au Lot S-bis, défaut 1). La rotation ne répète jamais 3 fois la même cible sauf transfert, et l'écart reste ≤ 2 sur 12 quand le vivier a ≥ 3 cibles. Le hasard est déterministe avec la graine ; un vivier de 1 ou 2 cibles ne casse rien. Testé sur 200 tirages.
- L S-02 — `scheduleTransfer` programme un seul transfert de la même cible dans 1 à 3 essais, jamais en chaîne. Réussite seule = grand bravo + étoile cumulée, y compris pour un transfert réussi seul (corrigé au Lot S-bis, défaut 3) ; échec = pas de transfert enchaîné, règle des deux erreurs. L'interrupteur « Après une erreur » coupé supprime le transfert. Les types échauffement, transfert, révision et sonde ne comptent ni pour les portes ni pour la descente ; le transfert reste exclu des portes de niveau et d'étape (`NON_COUNTED_KINDS` et `scored()` inchangés). Échauffement, révision et sondes ne donnent jamais d'étoile. « Bravo égal » ne donne jamais d'étoile à un essai aidé.
- L S-03 — Révisions servies par `planNextTrial` à 1, 3, 7, 14 et 30 jours ; une révision ratée revient le lendemain ; aucun effet sur étoiles, niveau ou portes ; interrupteur adulte « Révisions » Oui/Non dans les interrupteurs par jeu.
- L S-04 — Aux étapes 5-6, fête une réussite seule sur deux avec compteur dans l'état (test avec `Math.random` bloqué) ; la félicitation reste dite à chaque réussite seule ; étapes 1-4 inchangées.
- L S-05 — Réglage « Bravo égal pour tous les essais » désactivé par défaut par enfant ; activé, même bravo (confettis, bandeau) pour un essai aidé ou après erreur, étoile seulement pour une réussite seule ; choix daté dans `decisionSwitchLog` ; raison affichée à l'adulte.
- L S-06 — Les générateurs de choix de `ex-next.js` et `ex-online.js` passent par `pickTarget(goalId, ids, rand)` et construisent le plateau autour de la cible. La bonne image est placée par tirage graine, pas par `Math.random` ; même graine = même séquence (test Node). `nextTarget` n'est plus utilisé pour choisir la cible. 24 jeux `ex-next.js` et 5 jeux `ex-online.js` sont branchés.
- L S-07 — Panneau adulte par jeu avec 6 interrupteurs actifs par défaut : « Aide qui s'efface », « Après une erreur », « Grand bravo réservé aux réussites seules », « Portes de réussite », « Révisions », « Sondes ». Chaque changement écrit la date, l'interrupteur et la valeur dans le réglage existant ; repères verticaux datés dans `goal-charts.js` ; aucun affichage en mode enfant.
- L S-08 — Sondes d'entretien (7 jours après acquisition, puis tous les 7 jours, premier essai du jeu du jour, sans aide automatique) et sonde de généralisation (une fois par cible acquise, à partir de l'étape 3, sans réutiliser la forme d'image déjà vue quand il y en a plusieurs, sans aide automatique). Réussite = bravo doux ; échec = aucun signal négatif, aucune aide forcée, aucun effet étoile/niveau. Deux échecs consécutifs d'entretien (hors journée difficile) = suggestion adulte « Revoir l'étape X ? » avec le bouton existant, jamais automatique. Après passage d'étape = phrase « À essayer en vrai : montrer le vrai objet pendant un jeu ensemble. ». Graphiques adultes séparés pour les sondes.
- L S-09 — Après bonne réponse : « Bravo ! », pause de 300 ms, puis mot cible. `speech.js` cherche la carte CAA (`findCardForTarget`) et `sayTargetWord` utilise `sayCard` si une voix est enregistrée, sinon la synthèse vocale. Le mot reste affiché sans voix et rien ne casse.
- L S-10 — Étape 6 : aucune aide automatique pour une cible connue (3 présentations ou plus) ; aide immédiate seulement pour une cible vraiment nouvelle (2 premières présentations). Le réglage « Pas d'aide » reste prioritaire.
- L S-11 — « lwld » / « الولد » remplacés dans les lignes de constat par le mot neutre fixe `ttfel` / `الطفل` selon le script, sans prénom (correction Lot S-bis, défaut 2). Le sens est gardé et les phrases s'adressent à l'adulte. `childDisplayName` et `NAME_KEYS` sont supprimés ; aucun texte affiché ne contient `{name}`. Liste avant/après plus bas pour relecture native.
- L S-12 — 5 textes de fin de séance identiques en darija latine et darija en lettres arabes ; le français et l'arabe standard gardent leurs formes actuelles (`مرة أخرى`, `انتهى`). Tableau plus bas.
- L S-13 — Consignes et félicitations de `ex-online.js` et `ex-next.js` passent par `exTx` / `exInstruction` / `exPraise`. Étapes 1-2 : consigne courte identique ; étapes 3-4 : phrase normale ; étapes 5-6 : 3 tournures qui tournent. Traduction manquante : repli en français, clé notée dans le journal d'erreurs (code `ex_i18n_manquant`). Contrôle des clés littérales et du dictionnaire : aucune clé manquante (liste vide).
- L S-14 — Tests Node dans `tools/test-lot-s.mjs` (26 contrôles) et 6 tests navigateur dans `tools/e2e/lot-s-essais-branches.spec.mjs` (jeu branché sur 12 essais sans 3 fois la même cible, erreur puis même cible en 3 essais, bravo égal et journal, textes de fin de séance latin/arabe, étape 6 et voix CAA, mouvement réduit et absence de « lwld »). La liste Playwright passe de 804 tests / 30 fichiers à 828 tests / 31 fichiers.

### L S-06 — Jeux branchés et jeux non branchés

Jeux branchés dans `ex-next.js` (24) : B.8, B.10, B.12, B.13, B.15, C.5, C.6, C.7, C.9, C.10, H.4, H.5, H.7, L.4, P.4, Q.4, Q.5, Q.6, Q.7, R.5, R.6, R.7, R.8, U.4.

Jeux branchés dans `ex-online.js` (5) : B.1, B.4, C.4, C.2, R.2.

Jeux non branchés dans `ex-next.js` (39) : A.4, A.5, A.6, A.7, B.7, B.9, B.11, B.14, C.8, D.4, D.5, D.6, E.4, E.5, E.6, F.4, F.5, F.6, F.7, G.4, G.5, G.6, G.7, H.6, K.2, K.3, L.5, L.6, M.4, N.4, R.4, S.4, S.5, T.4, V.4, W.4, X.4, Y.4, Z.4.
Raison : activités guidées par l'adulte, imitation, demandes, jeu de mémoire (B.9), puzzle (B.14), ordres à étapes (B.7, B.11), toucher 3 cibles différentes en ordre (C.8), ateliers d'écriture ou de dessin (S.4, S.5, Z.4), jeux réels sans plateau de choix d'images à cible unique. Ils gardent leur tirage et leur notation actuels.

Jeux non branchés dans `ex-online.js` (10) :
- B.2 : puzzle d'une photo ou d'un picto à assembler, pas de plateau de choix.
- B.3 : reproduction de modèles en cubes, activité sans choix d'image.
- B.5, B.6 : tri dans des boîtes, la cible est le groupe à trier, pas une image cible unique.
- C.3 : consigne à 2 à 4 éléments sur plusieurs images, plusieurs cibles dans un même essai.
- G.1 : dénomination sans question, production orale sans plateau de choix.
- Q.1 : ordre fixe des lettres du PEI, la cible est imposée par la progression, pas un vivier à choisir.
- R.1 : dénombrer des objets, la cible est le nombre, pas une image.
- T.2, T.3 : épeler des mots avec des tuiles de lettres, pas un plateau d'images.

### L S-11 — Textes avant / après pour relecture native

| Clé / texte | Avant | Après (Lot S-bis) |
|---|---|---|
| `exCloudCount` (darija latine) | `Kebsi 3la s7aba li jaya m3a kol ra9m kaygolo lwld.` | `Kebsi 3la s7aba li jaya m3a kol ra9m kaygolo ttfel.` |
| `exCloudCount` (darija arabe) | `كبسي على السحابة لي جاية مع كل رقم كيڭولو الولد.` | `كبسي على السحابة لي جاية مع كل رقم كيڭولو الطفل.` |
| `exPointLetters` (darija latine) | `Lwld kaychir 3la kol 7arf w kaygolo.` | `ttfel kaychir 3la kol 7arf w kaygolo.` |
| `exPointLetters` (darija arabe) | `الولد كيشير على كل حرف وكيڭولو.` | `الطفل كيشير على كل حرف وكيڭولو.` |
| `exMirrorNote` (darija latine) | `Lmraya kaywri lwld rasso. Ma kaytsjjel walo.` | `Lmraya kaywri ttfel rasso. Ma kaytsjjel walo.` |
| `exMirrorNote` (darija arabe) | `المرايا كتوري الولد راسو. ما كيتسجل والو.` | `المرايا كتوري الطفل راسو. ما كيتسجل والو.` |
| `ex-i18n.js` — « Ne posez pas de question : attendez que l’enfant nomme l’image. » (darija latine) | `Ma tsewwlch : tsenn lwld isemmi tsawra.` | `Ma tsewwlch : tsenn ttfel isemmi tsawra.` |
| Même consigne (darija arabe) | `ما تسولش: تسنى الولد يسمي التصويرة.` | `ما تسولش: تسنى الطفل يسمي التصويرة.` |
| Notes adultes du miroir, `NOTE_ADULTE_DR` (darija arabe) | prénom du profil actif | `التطبيق ما كيعرفش الوجه وما كيقيس والو فالكاميرا. الطفل هو اللي كيدق على «درت الوجه». كل دقة = محاولة D.1 مسجلة. «بالمساعدة» كتحسب نجاح بالمساعدة.` |
| Notes adultes du miroir, `NOTE_CAMERA_DR` (darija arabe) | prénom du profil actif | `الكاميرا غير كتبيّن الطفل مباشرة. ما كاين حتى تصويرة ولا فيديو كيتسجل ولا كيتصيفط.` |

Le français et l'arabe standard de ces lignes gardent leurs formulations actuelles (déjà neutres). Le masculin générique `ttfel` / `الطفل` est la forme normale pour « l'enfant » en darija. Aucun prénom n'est inséré dans ces phrases darija, même quand le profil actif a un prénom.

### L S-12 — Textes de fin de séance

| Clé | Darija latine | Darija en lettres arabes | Français (inchangé) | Arabe standard (inchangé) |
|---|---|---|---|---|
| `sessionEnd` | `Salina lyoum` | `سالينا ليوم` | `C’est fini pour aujourd’hui` | `انتهينا لهذا اليوم` |
| `sessionDoneNote` | `{n} mo7awalat m3a b3dna` | `{n} محاولات مع بعضنا` | `{n} essais faits ensemble` | `{n} محاولات معاً` |
| `sessionEncore` | `Zid merra` | `زيد مرة` | `Encore` | `مرة أخرى` |
| `sessionFini` | `Salina` | `سالينا` | `Fini` | `انتهى` |
| `sessionRemaining` | `Ba9i {n} mo7awalat w nweqfo` | `باقي {n} محاولات ونوقفو` | `Encore {n} essais et on s’arrête` | `بقيت {n} محاولات ثم نتوقف` |

### L S-13 — Traductions manquantes

Contrôle automatique des clés littérales de consigne et de félicitation dans `ex-next.js` et `ex-online.js`, plus le dictionnaire `ex-i18n.js` : aucune clé manquante (liste vide). Le mécanisme de repli existe quand même : français affiché, clé écrite une seule fois dans le journal avec le code `ex_i18n_manquant <type>:<langue>:<clé>`, sans donnée personnelle.

## Exigences non faites et pourquoi

- L S-06 — Partielle : 10 jeux de `ex-online.js` et 39 jeux de `ex-next.js` ne sont pas branchés sur `pickTarget` (liste exacte et raisons au-dessus). Ce sont des activités sans plateau de choix d'images à cible unique (puzzle, tri, modelage, imitation, ordres, ateliers, production orale, épellation, dénombrement, ou consigne à plusieurs cibles). Les règles nouvelles du moteur (transfert, échauffement, révision, sonde, rotation) s'appliquent donc aux 29 jeux branchés ; les jeux non branchés gardent leur fonctionnement actuel. Les brancher demanderait de revoir chaque activité pour définir une cible unique et un plateau compatible.
- L S-03/S-08 (portée) — Les révisions et les sondes sont branchées pour les jeux qui passent par `pickTarget` (les 29 jeux branchés). Les jeux non branchés ne les déclenchent pas encore, pour la même raison que L S-06.
- Aucune autre exigence du lot n'est laissée de côté. Aucune nouvelle table, `DB_VERSION` reste à 13.

## Lot S-bis — 3 défauts corrigés (v10.89 inchangée)

Trois commits sur la même branche `lot-s-essais-branches`, sans nouvelle version, sans nouvelle table (`DB_VERSION` reste 13), sans toucher `modules/ex-next.js` ni `modules/widgets.js` :

1. **Défaut 1 — La sonde d'entretien arrive après l'échauffement, parfois sur la même cible.** `4fbe556` — Dans `modules/trial-engine.js`, le jour où une sonde d'entretien est due, elle est servie en tout premier essai du jour, avant le transfert et l'échauffement ; elle porte sur une cible déjà réussie. L'échauffement du jour exclut la cible sondée. La sonde de généralisation garde sa place après l'échauffement et sa cible est aussi exclue de l'échauffement. S'il ne reste aucune autre cible déjà réussie, l'échauffement est sauté. Ordre final : sonde d'entretien due > transfert dû > échauffement > sonde de généralisation > révision > rotation. Sans sonde due, l'ordre précédent ne change pas. Tests ajoutés dans `tools/test-lot-s.mjs` : sonde d'entretien due → premier `planNextTrial` du jour renvoie `probe-maintien` ; aucun échauffement du même jour ne porte sur la cible sondée ; échauffement sauté quand la seule cible réussie est sondée ; sonde de généralisation servie après l'échauffement ; ordre inchangé sans sonde due.
2. **Défaut 2 — Le prénom casse l'accord des verbes en darija.** `45dce59` — Dans `modules/section-i18n.js`, `modules/ex-i18n.js` et `modules/atelier-miroir.js`, le prénom n'est plus mis dans les phrases darija : mot neutre fixe `ttfel` (darija latine) et `الطفل` (darija en lettres arabes), masculin générique normal pour « l'enfant ». `childDisplayName` et `NAME_KEYS` sont supprimés ; aucun texte affiché ne contient `{name}`, `lwld` ni `الولد`. Le français et l'arabe standard gardent leur forme actuelle. Tableau avant/après pour relecture native plus haut (L S-11). Tests ajoutés : avec un profil qui a un prénom (`Lina`), les phrases darija gardent `ttfel` / `الطفل` et refusent `Lina`, `{name}`, `lwld`, `الولد` ; E2E « mouvement réduit » adapté pour vérifier l'absence de `lwld` / `الولد` / `{name}` et la présence de `ttfel` / `الطفل` avec un prénom.
3. **Défaut 3 — Le transfert réussi seul ne donne pas l'étoile.** `5a1abfe` — Dans `modules/choice-trial.js`, `boardAwardsStar` donne l'étoile cumulée pour une réussite seule (`firstTry`) de type `target` ou `transfer`. Le transfert reste exclu des portes de niveau et d'étape et de la descente (`NON_COUNTED_KINDS` et `scored()` inchangés). Échauffement, révision et sondes : toujours aucune étoile. Tests ajoutés dans `tools/test-lot-s.mjs` : transfert réussi seul → étoile, essai absent des portes de niveau et de palier ; transfert réussi avec aide ou après erreur → pas d'étoile ; `target`, `warmup`, `review`, `probe-maintien`, `probe-generalisation` vérifiés.
4. **Petit point facultatif — tirage du transfert reproductible.** Dans `modules/choice-trial.js`, le tirage graine du jeu (`rand`) est conservé par cible dans `trialRands` lors de `pickTarget`, puis transmis à `scheduleTransfer` dans `observeRecordedTrial` ; `resetChoiceTrialCache` vide aussi `trialRands`. Test ajouté : même graine du jeu = même `pendingTransfer` programmable.

## Tests lancés et résultat

### `npm test > test.log 2>&1`

Résultat après Lot S-bis : code de sortie 0. `test-lot-s : OK` (26 contrôles), `test-lot-r : OK`. `audit-zero-red.mjs` : `Rouges non autorisés : 0`.

Dernières 20 lignes réelles de `test.log` (après Lot S-bis, défaut 3) :

```text
✓ générateurs : wiring pickTarget/exInstruction/exPraise et aucun Math.random dans ex-next/ex-online
✓ pickTarget/planNextTrial exposés ; pickTarget + prepareBoardChoices n’appellent pas Math.random
✓ voix carte CAA : findCardForTarget (id/vkey/fr), sayTargetWord → sayCard câblé dans speech.js et widgets.js
✓ étape 6 : aide immédiate cible nouvelle, aucune aide automatique cible connue
✓ taille des modules modifiés : aucun fichier au-delà de 800 lignes
test-lot-s : OK
(node:11400) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)

1001 couleurs hexadécimales analysées dans 217 fichiers.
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

Le code de sortie de la commande (`echo NPM_EXIT:$?`) est `NPM_EXIT:0` (affiché dans le terminal, pas dans `test.log`).

### Autres contrôles Node

- `node tools/audit-global.mjs` : 11 contrôles réussis, 0 avertissement, 2 erreurs déjà présentes avant ce lot dans des fichiers non touchés par le Lot S (`modules/lexique-import.js` → `./lexique-words-${index + 1}.js` introuvable, et appels réseau dans `modules/net-fetch.js`, `modules/obf-ui.js`, `modules/pro-auth.js`, `modules/pro-backend.js`). Ces deux erreurs restent à traiter hors de ce lot.
- `npx playwright test --list` : avant le lot, 804 tests dans 30 fichiers ; après le lot, 828 tests dans 31 fichiers (les 6 nouveaux tests du Lot S et les tests existants).
- Contrôle adulte ponctuel dans le navigateur (Chromium sans affichage) : 7 interrupteurs présents (les 6 par jeu + « Bravo égal », décoché par défaut), raison de « Bravo égal » affichée, 134 objectifs dans la liste, repère de changement et sondes séparées visibles dans le graphique SVG, suggestion « Revoir l’étape X ? » affichée une seule fois avec son bouton.

### Tests navigateur complets (Playwright)

Commande : `npm run test:e2e > e2e.log 2>&1; echo "E2E_EXIT:$?" >> e2e.log` (port 4173 par défaut, les 4 profils).

Résultat réel final après Lot S-bis : 828 tests, 753 réussis, 75 sautés, 0 échec, durée 1,4 h, code de sortie `E2E_EXIT=0`.

```text
  75 skipped
  753 passed (1.4h)
E2E_EXIT=0
```

Avant le lot : 804 tests dans 30 fichiers. Après le lot : 828 tests dans 31 fichiers. Les 24 tests ajoutés (6 tests du Lot S × 4 profils) passent tous ; les 75 tests sautés sont ceux déjà sautés avant le lot (mêmes conditions et profils existants, notamment sur `iphone-13-safari-reel`).

Contrôles ciblés complémentaires :
- `npx playwright test tools/e2e/lot-s-essais-branches.spec.mjs --reporter=line` après Lot S-bis : 24 réussis (4,4 min), 0 échec, sur les 4 profils.
- Avant Lot S-bis : `npx playwright test tools/e2e/lot-s-essais-branches.spec.mjs -g "mouvement réduit" --reporter=line` : 4 réussis (13,4 s) pour le défaut 2.
- Plus tôt dans le Lot S : 29 réussis puis 1 échec (L Q-03) corrigé en gardant toutes les cibles connues dans l'état de test (plafond de 200 cibles), puis 8 réussis sur les 4 profils pour « L Q-03 ».

## Vérifié sur quels appareils

- Tests Playwright automatisés sur les profils `iphone-13-webkit` (WebKit, iPhone 13 simulé), `pixel-5-chromium` (Chromium, Pixel 5 simulé), `chromium-sans-caches` (Chromium sans Cache API) et `iphone-13-safari-reel` (WebKit, iPhone 13 simulé, format 390×664, sans les tests de latence). Les résultats réels sont dans la section précédente.
- Contrôle adulte ponctuel dans Chromium sans affichage.
- Aucun vrai téléphone physique n'a été utilisé dans ce lot : le mode avion réel, le mode silencieux réel d'un iPhone et la voix enregistrée réelle restent à vérifier sur les appareils de la famille. Les tests navigateur couvrent le hors ligne simulé, l'absence de `window.caches`, la synthèse vocale absente et la voix de carte CAA par le code.

## Questions pour Aziz

1. Mot neutre sans prénom en darija (Lot S-bis) : `ttfel` / `الطفل` convient-il pour relire les phrases du tableau L S-11, ou préférez-vous une autre tournure ?
2. Les 5 textes de fin de séance proposés (tableau S-12 : « Salina lyoum », « {n} mo7awalat m3a b3dna », « Zid merra », « Salina », « Ba9i {n} mo7awalat w nweqfo » et leurs équivalents en lettres arabes) vous conviennent-ils ?
3. Révisions : garder au maximum 1 essai sur 5 (20 %) ou descendre à moins ?
4. Parmi les jeux non branchés listés plus haut, lesquels garder en priorité pour un prochain lot ?
