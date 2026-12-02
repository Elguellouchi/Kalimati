# Cahier des charges développeur — Kalimati v11 « Socle clinique »

## Annexe : Performance & Budgets (LPerf)

> Ce document enrichit le cahier v11. Il ne remplace aucune exigence existante ; il les rend mesurables et testables.
> Chaque exigence porte un numéro `LPerf-XX`. Les seuils sont contraignants sur les 4 appareils de la section 4 (D1–D4).

---

### 1. Budgets temps (Core Web Vitals adaptés PWA offline-first)

| N° | Métrique | Seuil | Appareil | Mesure | Journal si dépassement |
|---|---|---|---|---|---|
| **LPerf-01** | **Ouverture à froid (offline, données en place)** | ≤ **1 500 ms** | D3 (Android 2 Go) | `performance.now()` entre `markStartupStart()` et `recordFirstRender()` dans `modules/startup-timing.js` | `UX_FRICTION` `startup_slow:Xms` |
| **LPerf-02** | **Ouverture à froid (online, 4G)** | ≤ **4 000 ms** | D1, D2, D4 | Idem, réseau détecté via `navigator.onLine` | `UX_FRICTION` `startup_slow:Xms` |
| **LPerf-03** | **Grille « Parler » interactive (TTI visuel)** | ≤ **1 500 ms** | D3 | Premier `renderTalk()` complet + `recordFirstRender()` | `UX_FRICTION` `startup_slow:Xms` |
| **LPerf-04** | **Son : toucher → `playing` (voix mp3 cache ou voix parent)** | ≤ **300 ms** | D1–D4 | `markAudioStart(cardId)` au toucher, `recordAudioPlaying(cardId)` sur `audio.onplaying` | `UX_FRICTION` `audio_slow:Xms` |
| **LPerf-05** | **Son : seuil « carte muette »** | > **800 ms** | D1–D4 | Idem LPerf-04 | `AUDIO_SILENT` `audio_slow:Xms` |
| **LPerf-06** | **Changement de catégorie / onglet (grille déjà montée)** | ≤ **100 ms** | D1–D4 | `performance.now()` autour de `renderTalk()` seul | `UX_FRICTION` `tab_switch_slow:Xms` |
| **LPerf-07** | **Ouverture panneau parent (cadenas 3 s exclu)** | ≤ **200 ms** | D1–D4 | `performance.now()` sur `renderAll()` après `state.parent = true` | `UX_FRICTION` `parent_panel_slow:Xms` |
| **LPerf-08** | **Export CSV (journal mots / séances)** | ≤ **500 ms** | D1–D4 | `performance.now()` autour de `buildMeasureSessionsCsv` / `buildUtteranceCsv` | `UX_FRICTION` `export_slow:Xms` |
| **LPerf-09** | **Sauvegarde complète (fusion, chiffrement, écriture)** | ≤ **2 000 ms** | D3 | `performance.now()` dans `buildBackupFile` + `deliverBackup` | `UX_FRICTION` `backup_slow:Xms` |
| **LPerf-10** | **Migration IndexedDB (v10 → v13, 93 cartes + médias)** | ≤ **3 000 ms** | D3 | `performance.now()` dans `db.js` upgrade | `JS_RUNTIME` `migration_slow:Xms` |

> **Règle** : tout dépassement écrit dans le journal d'erreurs (type `UX_FRICTION` ou `AUDIO_SILENT`) avec le millième de seconde. Aucune alerte visuelle, aucun son, aucun rouge en mode enfant.

---

### 2. Budgets taille (poids livré au navigateur)

| N° | Poste | Budget | Mesure | Outil |
|---|---|---|---|---|
| **LPerf-11** | **JS total (gzippé, hors voix / images / polices)** | ≤ **50 KB** | `gzip-size` sur `FILEs` de `sw.js` moins `./voix/`, `./assets/`, `./icons/` | `tools/test-bundle-size.mjs` |
| **LPerf-12** | **CSS (gzippé)** | ≤ **15 KB** | `gzip-size` sur `style.css` | idem |
| **LPerf-13** | **HTML + manifest (gzippé)** | ≤ **5 KB** | `gzip-size` sur `index.html` + `manifest.webmanifest` | idem |
| **LPerf-14** | **Police variable (woff2, subset latin + tifinagh)** | ≤ **60 KB** | Taille des 2 fichiers `AtkinsonHyperlegibleNext-*.woff2` + `NotoSansTifinagh-Regular.woff2` | idem |
| **LPerf-15** | **Voix mp3 par défaut (fr + dr, 93 cartes)** | ≤ **3 MB** | Somme `./voix/fr/*.mp3` + `./voix/dr/*.mp3` (index.json) | idem |
| **LPerf-16** | **Images (SVG icônes, emojis, amis)** | ≤ **500 KB** | Somme `./assets/`, `./icons/`, `./assets/amis/` | idem |

> **Règle** : tout ajout de fichier servi au navigateur DOIT être ajouté à `FILES` dans `sw.js` ET faire l'objet d'une vérification dans `tools/test-bundle-size.mjs`. Un commit qui fait grossir le JS gzippé de > 2 KB sans justification documentée est bloqué.

---

### 3. Budgets exécution (main thread & mémoire)

| N° | Contrainte | Seuil | Vérification |
|---|---|---|---|
| **LPerf-17** | **Toute tâche longue (Long Task > 50 ms)** | 0 sur le parcours « toucher 10 cartes » | Chrome DevTools Performance / `PerformanceObserver('longtask')` en test E2E |
| **LPerf-18** | **IndexedDB : aucune opération bloquante > 16 ms** | Lectures groupées (`getAll`), curseurs, pas de `get` en boucle | `tools/test-idb-timing.mjs` (mock `IDBRequest` avec `performance.now()`) |
| **LPerf-19** | **Web Worker pour calculs lourds** | SHA-256 `layoutFingerprint`, export CSV > 1 000 lignes | `modules/workers/fingerprint-worker.js`, `modules/workers/csv-worker.js` |
| **LPerf-20** | **Mémoire JS (heap) après 30 min d'usage typique** | ≤ **30 MB** (D3) | `performance.memory.usedJSHeapSize` échantillonné, écrit dans le journal toutes les 5 min |
| **LPerf-21** | **Fuites mémoire (detached DOM, listeners, closures)** | 0 après navigation Home → Parler → Progrès → Home × 10 | Test E2E Playwright + `page.evaluate(() => performance.memory)` + comparaison heap snapshots |
| **LPerf-22** | **Préchargement voix page visible** | ≤ **40 cartes** (L1-06), asynchrone, `requestIdleCallback` | `modules/voice-preload.js` + test `test-voice-preload.mjs` |
| **LPerf-23** | **Service Worker : temps d'installation** | ≤ **2 000 ms** (cache-first assets) | `sw.js` `install` event, `caches.open().addAll()` |

---

### 4. Règles d'implémentation (patterns obligatoires)

| N° | Règle | Référence |
|---|---|---|
| **LPerf-30** | **Pas de framework, pas de bundler** : JS natif ES modules, `import`/`export` statique. | Section 2 |
| **LPerf-31** | **Service Worker** : `cache-first` pour assets statiques (JS, CSS, polices, voix par défaut), `network-first` pour voix ARASAAC / packs amazighs. | `sw.js` lignes 122–180 |
| **LPerf-32** | **Préchargement voix** : `preloadVisibleVoices(cards, lang, { getDefaultUrl })` appelé **après** `renderTalk()`, max 40 URLs, `fetch(url, { cache: 'force-cache' })` dans `requestIdleCallback`. | `modules/voice-preload.js` |
| **LPerf-33** | **Images** : WebP/AVIF pour photos utilisateur (redimensionnées côté client `resizePhoto` max 800 px), SVG pour icônes, lazy-load (`loading="lazy"`) hors écran. | `media.js`, `visuals.js` |
| **LPerf-34** | **Animations** : respect `prefers-reduced-motion: reduce` (désactive TOUTES les transitions/animations CSS), 60 fps visé, pas de layout thrashing (pas de lecture `offsetWidth`/`getBoundingClientRect()` suivie d'écriture de style dans la même frame). | `style.css` `@media (prefers-reduced-motion: reduce)`, `tap-engine.js` |
| **LPerf-35** | **IndexedDB** : lectures groupées (`getAll`, curseurs `IDBCursor`), écritures groupées (`put` en batch), **jamais** de boucle `for (card) await db.put(card)`. | `db.js`, `utterance-log.js` (file d'attente 5 s / `visibilitychange`) |
| **LPerf-36** | **Web Workers** : obligatoire pour `layoutFingerprint` (SHA-256 via `crypto.subtle.digest`) et export CSV > 1 000 lignes. Communication `postMessage` + `transferable` (ArrayBuffer). | `modules/workers/` (à créer) |
| **LPerf-37** | **Monitoring** : chaque budget temps (LPerf-01 à LPerf-10) a son point `performance.now()` dans le code, écriture **silencieuse** dans `error-log.js` (type `UX_FRICTION` ou `AUDIO_SILENT`). Aucune donnée personnelle. | `startup-timing.js`, `speech.js`, `measure-session.js` |
| **LPerf-38** | **Tests de régression** : Lighthouse CI dans GitHub Actions (`.github/workflows/lighthouse.yml`) avec budgets par device D1–D4. Échec si un seuil LPerf-01–LPerf-10 est dépassé. | Nouveau workflow |
| **LPerf-39** | **Bundle size gate** : `tools/test-bundle-size.mjs` dans `npm test`. Échec si JS gzippé > 50 KB ou CSS > 15 KB. | Nouveau test |

---

### 5. Outils de mesure (intégrés au repo)

| Outil | Commande | Ce qu'il mesure |
|---|---|---|
| `npm run test:perf` | `node tools/test-startup-timing.mjs && node tools/test-voice-preload.mjs && node tools/test-bundle-size.mjs && node tools/test-idb-timing.mjs` | Budgets temps LPerf-01–10, tailles LPerf-11–16, I/O LPerf-18 |
| `npm run test:e2e` | Playwright (WebKit iPhone 13, Chromium Pixel 5, Chromium sans `caches`) | Parcours complets + `performance.now()` points + heap memory |
| `npm run lighthouse:ci` | `npx lighthouse-ci --config=lighthouse.ci.json` | LCP, TBT, CLS, TTI simulés D1–D4 (throttling CPU 4×, network 3G/4G) |
| `tools/test-memory-leak.mjs` | Node + Puppeteer (optionnel, manuel) | Heap snapshots avant/après 10 nav Home→Parler→Progrès |

**Fichier `lighthouse.ci.json` (à créer) :**
```json
{
  "ci": {
    "collect": {
      "numberOfRuns": 3,
      "startServerCommand": "node tools/serve.mjs",
      "url": ["http://localhost:4173/", "http://localhost:4173/?essai=1"],
      "settings": {
        "preset": "desktop",
        "throttling": { "cpuSlowdownMultiplier": 4, "rttMs": 150, "throughputKbps": 1600 },
        "emulatedFormFactor": "mobile"
      }
    },
    "assert": {
      "assertions": {
        "categories:performance": ["error", { "minScore": 0.9 }],
        "first-contentful-paint": ["error", { "maxNumericValue": 1800 }],
        "largest-contentful-paint": ["error", { "maxNumericValue": 2500 }],
        "interactive": ["error", { "maxNumericValue": 3800 }],
        "cumulative-layout-shift": ["error", { "maxNumericValue": 0.1 }],
        "total-blocking-time": ["error", { "maxNumericValue": 200 }]
      }
    }
  }
}
```

---

### 6. Régressions à détecter (check-list par commit)

| Zone | Signal de régression | Action |
|---|---|---|
| **Démarrage** | `startup_slow` apparaît dans le journal sur D3 | Profiler `app.js` init, vérifier `loadVisuals`, `loadDefaultVoices`, `loadCards` parallélisés |
| **Son** | `audio_slow` > 300 ms ou `AUDIO_SILENT` > 800 ms | Vérifier `voice-preload.js` actif, `sw.js` cache `force-cache`, pas de `await` avant `audio.play()` |
| **Bundle** | JS gzippé +2 KB sans nouveau module justifié | `npm run test:perf` → identifier le module, tree-shaking manuel (pas de bundler) |
| **Main thread** | Long Task > 50 ms dans trace Playwright | Déplacer calcul dans Web Worker (`fingerprint-worker`, `csv-worker`) |
| **IndexedDB** | `migration_slow` ou `JS_RUNTIME` `idb_blocked` | Remplacer boucles `get` par `getAll` + curseurs, batch `put` |
| **Mémoire** | Heap +10 MB après 10 nav | Chercher listeners non nettoyés (`addEventListener` sans `remove`), closures retenant `state`, `photoUrls` Map non purgée |
| **SW** | Installation > 2 s ou `fetch` hors ligne échoue | Vérifier `FILES` complet, `warmOptionalAssets` non bloquant, `rangeFromCache` pour voix |

---

### 7. Matrice de validation par appareil (Definition of Done performance)

| Exigence | D1 iPhone Safari | D2 iPhone Chrome (no SW) | D3 Android 2 Go | D4 Tablette 10" |
|---|---|---|---|---|
| LPerf-01 (offline 1,5 s) | ✅ manuel | ✅ manuel | ✅ E2E + manuel | ✅ manuel |
| LPerf-02 (online 4 s) | ✅ E2E | ❌ (pas SW) | ✅ E2E | ✅ E2E |
| LPerf-03 (grille 1,5 s) | ✅ E2E | ✅ E2E | ✅ E2E | ✅ E2E |
| LPerf-04 (son 300 ms) | ✅ E2E | ✅ E2E | ✅ E2E | ✅ E2E |
| LPerf-05 (son 800 ms) | ✅ journal | ✅ journal | ✅ journal | ✅ journal |
| LPerf-11 (JS 50 KB) | ✅ CI | ✅ CI | ✅ CI | ✅ CI |
| LPerf-17 (0 Long Task) | ✅ trace | ✅ trace | ✅ trace | ✅ trace |
| LPerf-20 (heap 30 MB) | ✅ manuel | ✅ manuel | ✅ manuel | ✅ manuel |
| LPerf-38 (Lighthouse 90) | ✅ CI | ✅ CI (simulé) | ✅ CI | ✅ CI |

> **Note D2** : Chrome iOS n'a pas de Service Worker ni de Cache API. L'ouverture online (LPerf-02) n'est pas testée sur D2. Tout le reste doit passer sans SW.

---

### 8. Fichiers à créer / modifier pour cette annexe

| Fichier | Action |
|---|---|
| `tools/test-bundle-size.mjs` | **Créer** : mesure `gzip-size` de JS/CSS/HTML/fonts/voix/images, seuils LPerf-11–16 |
| `tools/test-idb-timing.mjs` | **Créer** : mock IndexedDB, vérifie pas de boucle `get`, batch `put`, curseurs |
| `tools/test-memory-leak.mjs` | **Créer (optionnel)** : Puppeteer, 10 nav, heap snapshots |
| `modules/workers/fingerprint-worker.js` | **Créer** : SHA-256 `layoutFingerprint` hors main thread |
| `modules/workers/csv-worker.js` | **Créer** : export CSV > 1k lignes hors main thread |
| `.github/workflows/lighthouse.yml` | **Créer** : Lighthouse CI avec budgets D1–D4 |
| `lighthouse.ci.json` | **Créer** : config seuils (voir §5) |
| `sw.js` | **Modifier** : ajouter `./modules/workers/fingerprint-worker.js`, `./modules/workers/csv-worker.js` à `FILES` |
| `modules/version.js` | **Modifier** : version bump quand workers ajoutés |
| `package.json` | **Modifier** : scripts `test:perf`, `lighthouse:ci`, devDeps `lighthouse`, `@lhci/cli` |
| `docs/comptes-rendus/lot-perf.md` | **Créer** : compte-rendu performance après validation |

---

### 9. Décisions par défaut (si doute)

| Question | Décision |
|---|---|
| Budget JS gzippé dépasse 50 KB pour une fonctionnalité clinique essentielle ? | Accepter **une fois** avec justification écrite dans le commit, sinon refactoriser (extraire en module lazy-loadé). |
| Long Task inévitable sur D3 (ex: migration v10→v13) ? | Autorisé **uniquement** pendant la migration (une fois au démarrage), journalisé `migration_slow`, jamais dans le parcours enfant. |
| Voix ARASAAC non cachées (network-first) : budget son dépassé ? | Accepter : voix ARASAAC sont **optionnelles** (réglage parent), le budget LPerf-04 ne s'applique qu'aux voix cache-first (mp3 livrés + voix parent). |
| Lighthouse CI échoue sur D2 (Chrome iOS simulé) ? | Tolérer : D2 n'a pas de SW, les métriques LCP/TTI sont indicatives. Bloquer seulement si régression > 20 % par rapport à la baseline. |

---

### 10. Références croisées avec le cahier v11

| Exigence v11 | LPerf associé |
|---|---|
| L1-04 (démarrage offline 1,5 s / online 4 s) | LPerf-01, LPerf-02 |
| L1-05 (son 300 ms / 800 ms) | LPerf-04, LPerf-05 |
| L1-06 (préchargement 40 voix) | LPerf-22 |
| L1-07 (mode secours 6 s) | LPerf-10 (migration) |
| L2-10 (empreinte SHA-256) | LPerf-19 (Web Worker) |
| L4-03 (écriture groupée journal 5 s) | LPerf-18 (IndexedDB batch) |
| L4-09 (export CSV/PDF) | LPerf-08, LPerf-19 |
| L5-05 (résumé séance) | LPerf-08 |
| L9-02 (saturation HSL ≤ 45 %) | Pas de coût perf (CSS statique) |
| G-02 (aucune requête réseau nouvelle) | LPerf-31 (SW network-first seulement ARASAAC/packs) |

---

**Fin de l'annexe Performance & Budgets.**  
Cette annexe fait partie intégrante du cahier des charges v11. Toute modification de seusils nécessite l'accord écrit d'Aziz et une mise à jour de version (`v10.57+`).