# Lot 17 — Nettoyage du code (v10.62), tour 3

## Ce qui change pour la famille

- Rien ne change à l'écran : les cartes, les voix et les places restent identiques.
- Aucune donnée du téléphone n'est effacée, déplacée ni écrasée.
- Le code est plus rangé : plusieurs grosses fonctions ont été découpées en petits morceaux lisibles.
- Les erreurs vont dans le journal local, jamais à l'écran de l'enfant.
- Les tests automatiques passent et les parcours essentiels ont été vérifiés.

## Exigences faites

- **L17-01 (LCode-01)** : `app.js` fait 593 lignes (plafond 800, visé 600). Aucun module n'importe `app.js` ; pas d'import circulaire.
- **L17-03 (LCode-04)** : 0 `catch` vide (sauf les 2 de `error-log.js`, qui ne peut pas se journaliser lui-même, par conception). Les erreurs attrapées passent par `logDiagnostic` avec `module` et `sev`.
- **L17-04 (LCode-05)** : 0 `console.*` dans le code servi.
- **L17-06 (LCode-18), description rectifiée** : **tous les `fetch` sont gardés** (délai maximum + `AbortController` + `clearTimeout` en `finally`, via `modules/net-fetch.js` et les emballages locaux de `cloud-sync.js` et `voice-packs.js`) ; **les minuteurs sont nettoyés** sur les chemins de sortie (`clearTimeout`/`clearInterval`, `pagehide`, `onCleanup`). Aucun nouveau motif risqué introduit.
- **L17-07 (LCode-19)** : `tools/test-lot4-qualite.mjs` est dans `npm test` ; `npm test` finit avec le code 0.
- **Cette passe (découpages réels, comportement identique)** :
  - `modules/app-boot.js` : `seedOrMigrateCards`, `addCardsV7`, `addCardsV92`, `renamePersonCards` sortis au niveau module ; même ordre de migrations et même audit d'empreinte.
  - `app.js` : `bindStartupListeners`, `warmVisuals`, `refreshAfterDataUpdate`, `handleUrlEntry`, `enableAmazighPackSoon` sortis de `loadInitialState`/`init`.
  - `modules/error-log.js` : `groupEntriesByType`, `blockerRowsForType`, `buildBlockers`, `kpiLineFor`, `priorityListFor`, `actionButtons`.
  - `modules/followup.js` : `autonomyDaysOf`, `activityDaysOf`, `promptsOf`, `goalsOf`, `routinesSummary`, `atecSummary`.
  - `modules/lexique-view.js` : `applyReportNodes`, `wordsList`, `toneChoicesFor`.
  - `modules/atec.js` : `atecHistorySection`, `atecFormSections`, `atecSaveButton`.
  - `modules/visuals.js` : `photoPickerSources`.

## Exigences non faites et pourquoi

- **L17-02 (LCode-03), partiel** : les seuils durs sont verts (0 fichier > 800 l., 0 imbrication > 4), mais **54 fonctions font encore plus de 50 lignes** (contre 60 au tour 2). Liste complète dans `pilotage/RAPPORT_QODER.md` (section C1). Ce sont surtout des écrans-fabriques et des ateliers à état local ; les découper sans changer le comportement demande du temps et des tests dédiés, impossible à finir sans risque dans ce dernier tour.
- **L17-05 (LCode-17), partiel** : seuils durs verts (0 fichier > 800, 0 imbrication > 4, 0 `console.*`, 0 `catch` vide). Cibles « visées vertes » non atteintes : **34 modules > 400 lignes**, **54 fonctions > 50** et **82 > 40**. La couverture ≥ 85 % n'est pas mesurable : aucun outil de couverture installé, dépendance interdite.
- **L17-08 (LCode-20), partiel** : 130 des 139 fichiers `modules/*.js` ont l'en-tête. Les 9 restants sont des fichiers de données/traductions générés (`clinic-i18n-ar/dr-ar/dr`, `i18n-en`, `i18n-es`, `locales-data`, `section-i18n-ar/dr-ar/dr`) : un en-tête écrit à la main serait effacé à la prochaine génération.

## Tests lancés et résultat

`npm test > test.log 2>&1` : **réussi (code 0)**. 20 dernières lignes réelles :

```
(node:32684) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)
✅ Isolation des médias de l’enfant : voix, cahier de vie et journal jamais sauvegardés ni synchronisés.
✅ la base s'ouvre en v13 et crée les magasins
✅ carte : photo et voix chiffrées, texte et place en clair
✅ relecture : les Blobs reviennent identiques, octet pour octet
✅ voix enregistrées (recordings) : chiffrées et relues
✅ photos personnalisées et cahier de vie : chiffrés et relus
✅ ancienne donnée en clair : chiffrée une seule fois, sans perte
✅ renouvellement de clé : la clé change, les données restent lisibles
✅ mauvaise clé : erreur claire, jamais une donnée abîmée

8 vérifications — test-idb-encryption.mjs
test-i18n-rtl : sens de lecture, CSS logique et police tifinagh OK
test-i18n-sort : tri AR, ZH, SHI et objectifs OK
test-i18n-csv : BOM, point-virgule et aller-retour arabe/tifinagh OK
(node:5548) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)
test-emoji-skin-tone : modificateurs simples et ZWJ OK
test-i18n-numbers : dates, nombres et option chiffres locaux OK
```

Métriques LCode-17 (vraie sortie `node tools/test-lot4-qualite.mjs`) :

```
✓ métriques LCode-17 : 0 fichier > 800 l., 0 fonction imbriquée > 4, 0 console.*, 0 catch vide (1352 fonctions analysées)
  (visé vert) modules > 400 l. : 34 · fonctions > 50 l. : 54 · fonctions > 40 l. : 82
test-lot4-qualite : OK
```

`npm run test:e2e` : la suite complète **n'a pas été lancée dans ce tour**, sur consigne (le script pilote la lance juste après et ses journaux font foi). Tests Playwright ciblés lancés au premier plan : `critical-flows` (projets Pixel 5 et Chromium sans caches), `measure-session` et `word-of-week`. Total : **25 réussis, 2 sautés, 0 échec**.

## Vérifié sur quels appareils

- Ordinateur du dépôt (Windows) : `npm test` complet (code 0), `test-lot4-qualite.mjs` vert, `test-version.mjs` vert.
- Navigateur Playwright : Pixel 5 (Chromium) et Chromium de bureau sans `window.caches` pour les tests ciblés.
- Non revérifié ce tour : iPhone 13 (WebKit), pas de changement dans ces chemins ; à confirmer par la suite e2e complète du script pilote.

## Questions pour Aziz

- **Décision de blocage** : le découpage n'atteint pas 0 (54 fonctions > 50 l., 34 modules > 400 l.). Préférez-vous **publier l'état actuel** (tout fonctionne, les seuils durs sont verts) ou **ouvrir un lot dédié au découpage** ?
- 9 fichiers de traductions/données générés n'ont pas d'en-tête à la main. Acceptez-vous cette exemption, ou faut-il produire ces en-têtes automatiquement à la génération ?
- La couverture ≥ 85 % n'est pas mesurable sans installer un outil (dépendance interdite). Acceptez-vous qu'elle reste non mesurée ?
