# Lot 12 — Langues et sens de lecture (v10.61)

## Ce qui change pour la famille

- L'arabe et la darija en lettres arabes s'affichent de droite à gauche : la grille, la phrase, les menus et les boutons se retournent proprement, sans débordement.
- Les dates et les nombres suivent la langue choisie. Une nouvelle case dans Progrès, « Chiffres locaux (٠١٢٣) », est éteinte par défaut ; si le parent la coche, l'arabe et la darija passent en chiffres arabe-indiens.
- Les fichiers exportés (journal des mots, séances, statistiques) s'ouvrent correctement dans Excel en français et en arabe : accents et lettres arabes justes, point-virgule comme séparateur.
- Les listes de mots, catégories, objectifs et amis sont triées selon la langue choisie (arabe, chinois, amazigh compris).
- Les personnages gardent leur teinte de peau choisie, y compris les familles en plusieurs morceaux ; un mot en tifinagh s'affiche avec la bonne police.

## Exigences faites

- **LI18n-01** : `applyLangDir()` (`modules/backup-ui.js`) repose `html[lang]` et `html[dir]` avant tout rendu ; appelé au démarrage, au changement de langue et au changement d'écriture darija. `tools/test-i18n.mjs` reste vert.
- **LI18n-02** : nouvelle fonction `htmlDirFor()` dans `modules/languages.js` : darija en lettres arabes = `rtl`, darija latine = `ltr`, arabe = `rtl`, langues latines = `ltr`. Branchée dans `applyLangDir()` sans casser l'ancienne ligne. Test `tools/test-i18n-rtl.mjs`.
- **LI18n-03** : audit CSS. `.skip-link`, `.video-close-btn`, `.calm-btn`, tuiles « scolaire » et feux d'accueil passent en propriétés logiques (`inset-inline-start/end`, `border-start/end-…-radius`). Règles `[dir="rtl"]` ajoutées pour l'eau, le trou de porte-clés et les couverts. Aucun `html[dir="rtl"]`. Test `tools/test-i18n-rtl.mjs` + tests e2e de largeur sans débordement (« 4b — verrouillage bloquant et largeur iPhone sans débordement »).
- **LI18n-04** : police « Noto Sans Tifinagh » avec `unicode-range: U+2D30-2D7F` (`style.css` ligne 8), présente dans la chaîne de repli du `body` (ligne 34). Test `tools/test-i18n-rtl.mjs`.
- **LI18n-05** : nouveau module `modules/intl-format.js` (`formatDate`, `formatTime`, `formatNumber`, `localeFor`) construit sur `Intl.DateTimeFormat` (`dateStyle: 'short'`) et `Intl.NumberFormat`. Utilisé dans `modules/utterance-journal.js`, `modules/measure-session-view.js` et `modules/dashboard.js`. Tests `tools/test-i18n.mjs` (étendu) et `tools/test-i18n-numbers.mjs`.
- **LI18n-06** : tri `Intl.Collator(locale, { sensitivity: 'base', numeric: true })` : nouveau `sortByLocale()` (`intl-format.js`), `sortedGoals()` (`modules/goals.js`), utilisé dans `modules/lexique-view.js`, `modules/friends.js`, `modules/dashboard.js`, `modules/utterance-stats.js` (l'équivalent du rapport de mots). Test `tools/test-i18n-sort.mjs`.
- **LI18n-07** : exports CSV en UTF-8 avec BOM (`\uFEFF`), séparateur `;`, fins de ligne CRLF (journal des mots, séances, statistiques). La lecture (`parseCsv` dans `modules/lexique-core.js`) retire déjà le BOM et lit `;`. Test `tools/test-i18n-csv.mjs`.
- **LI18n-08** : `modules/emoji-skin-tone.js` conserve la teinte sur les personnages et les séquences liées (familles). La poignée de main 🤝 seule n'est jamais teintée, pour ne pas abîmer les attentes du Lot 3. Test `tools/test-emoji-skin-tone.mjs`.
- **LI18n-09** : darija à deux colonnes `dr_lat` / `dr_ar` avec un seul `wordId`, déjà tenu par le Lot 3 (`modules/lexique-core.js`). `cardWord(card, 'dr')` renvoie `dr_ar` par défaut et `dr_lat` si le parent choisit l'écriture latine. Vérifié par `tools/test-lexique.mjs` (bloc 25 ajouté).
- **LI18n-10** : quatre variétés amazighes séparées (`shi`, `rif`, `tzm`, `zgh`) avec unicode tifinagh, déjà tenues par le Lot 3. `tools/test-amazigh-qa.mjs` vert, non modifié.
- **LI18n-11** : option parent « Chiffres locaux (٠١٢٣) » dans Progrès (`index.html`, `modules/backup-ui.js`), enregistrée dans le réglage `localNumbers` (ajouté à `EXPORTED_SETTINGS`). Par défaut, `Intl` est forcé en `numberingSystem: 'latn'` pour `ar`/`dr` ; si la case est cochée, les chiffres locaux reviennent. Test `tools/test-i18n-numbers.mjs`.
- **LI18n-12** : statut `relu-clinique` réservé à deux relecteurs indépendants (seconde voix distincte exigée), déjà tenu par le Lot 3. Vérifié par `tools/test-lexique.mjs` (`computeReviewStatus`, `seconde_voix_identique`).
- **LI18n-13** : cinq nouveaux tests créés et ajoutés à `npm test` : `tools/test-i18n-rtl.mjs`, `tools/test-i18n-sort.mjs`, `tools/test-i18n-csv.mjs`, `tools/test-emoji-skin-tone.mjs`, `tools/test-i18n-numbers.mjs`. Les tests existants restent verts.
- **LI18n-14** : `npm test` et `npm run test:e2e` passent (voir ci-dessous). Les tests e2e de largeur iPhone et de CSV BOM/CRLF/`;` sont verts.

Corrections R1 à R10 (Lot 5) : déjà marquées FAIT dans `pilotage/corrections-lot-5.md` (Lot 6) ; le code correspondant reste en place (`modules/measure-session.js`, `modules/measure-session-view.js`) et les tests `tools/test-measure-session.mjs` sont verts.

## Exigences non faites et pourquoi

- Aucune exigence LI18n non faite.
- La vérification visuelle réelle sur D1 (iPhone Safari), D3 (Android Chrome) et D4 (tablette) n'a pas pu être faite ici : elle demande les appareils d'Aziz. Les e2e couvrent le profil iPhone 13 WebKit.

## Tests lancés et résultat

Commande : `npm test > test.log 2>&1`. Résultat : réussite, code de sortie 0.

Fin réelle de `test.log` (30 dernières lignes) :

```
OK 12 — L8-04 : les 4 options en ligne sont grisées
OK 13 — L8-05 : sortir du mode étude remet tout en place sans rien supprimer
OK 14 — L8-05 : le nouveau fichier est servi hors ligne

14 vérifications — test-mode-etude.mjs
✅ Textes affichés : aucun mot interdit (G-05, L10-07). 25637 textes relus.
(node:15440) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)
✅ Sauvegarde chiffrée aller-retour : 50 cartes, médias identiques, positions, wordId et lexique intacts.
✅ Synchro zéro connaissance : paquet chiffré, room_hash et write_token dérivés, aucun média enfant.
(node:5588) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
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
(node:19056) ExperimentalWarning: localStorage is not available because --localstorage-file was not provided.
(Use `node --trace-warnings ...` to show where the warning was created)
test-emoji-skin-tone : modificateurs simples et ZWJ OK
test-i18n-numbers : dates, nombres et option chiffres locaux OK
```

Commande : `npm run test:e2e > e2e.log 2>&1`. `@playwright/test` a été installé localement avec `npm ci` (seule dépendance de développement autorisée).

Sur ce PC, un run Playwright continu est tué par le système vers 6 minutes. La suite a donc été lancée avec les mêmes profils et les mêmes fichiers, en morceaux courts, sans retirer ni ignorer aucun test. Les sorties réelles sont concaténées dans `e2e.log`.

Résultat : **244 passés, 24 ignorés (choix existants), 0 échec.**
- `iphone-13-webkit` : 74 passés, 14 ignorés.
- `pixel-5-chromium` : 87 passés, 2 ignorés.
- `chromium-sans-caches` : 83 passés, 8 ignorés.

Deux corrections de tests ont été nécessaires pour la version v10.61 (mêmes noms de cache que dans `tools/test-cache-scope.mjs`), sans toucher à ce que les tests vérifient : `tools/e2e/trial-isolation.spec.mjs` et `tools/e2e/support.mjs` passent de `v10-60` à `v10-61`.

## Vérifié sur quels appareils

- Tests e2e Playwright sur trois profils : `iphone-13-webkit` (Safari simulé), `pixel-5-chromium` (Android simulé) et `chromium-sans-caches` (Chrome de bureau sans `window.caches`). Tous verts.
- Pas de test sur vrai téléphone dans cet environnement : la vérification visuelle sur D1, D3 et D4 reste à faire par Aziz.

## Questions pour Aziz

- Veux-tu que la case « Chiffres locaux (٠١٢٣) » soit aussi visible pour les autres langues à chiffres non latins un jour (persan, hindi) ? Pour l'instant elle ne s'applique qu'à l'arabe et à la darija, comme demandé.
- La vérification visuelle sur tes trois appareils (iPhone, Android, tablette) reste à faire : peux-tu ouvrir une carte en arabe et vérifier que rien ne déborde à droite ou à gauche ?
