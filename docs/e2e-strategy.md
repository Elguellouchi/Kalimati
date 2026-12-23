# Stratégie E2E & Non-Régression — Kalimati v11

*Document d'extension du cahier des charges v11. Ce document ne remplace rien : il précise, complète et rend mesurables les exigences de test E2E pour tous les lots (L0 à L9).*

---

## 1. Objectifs & Périmètre

| Objectif | Mesure de réussite |
|---|---|
| **Couverture critiques** | 100 % des scénarios obligatoires (tableau §3) passent sur les 4 profils |
| **Vitesse feedback** | Suite E2E complète < 10 min sur CI (timeout 5 min/test, workers=1) |
| **Fiabilité** | Taux de flakiness < 5 % (relance auto 2x, quarantaine auto) |
| **Diagnostique** | Artefacts (trace, screenshot, vidéo) uploadés sur échec GitHub Actions |
| **Non-régression données** | Migration v10→v11 : 93 cartes + 1 photo + 1 voix + 5 essais intacts (tests L4/L5) |

---

## 2. Matrice Scénarios Obligatoires par Lot

Chaque scénario ci-dessous DOIT exister en tant que test Playwright dans `tools/e2e/*.spec.mjs`.  
Le nom du test commence par le code d'exigence (ex: `L2-04 — ajouter une carte prend la première case libre`).

| Lot | # Scénarios | Codes d'exigences couverts | Fichier de test cible |
|---|---|---|---|
| **L0** | 5 | L0-03 (a,b,c,d,e) | `critical-flows.spec.mjs` |
| **L1** | 10 | L1-01, L1-02, L1-03, L1-04, L1-05, L1-06, L1-07, L1-08, L1-09, L1-10 | `lot1.spec.mjs` |
| **L2** | 12 | L2-01 → L2-13 (migration, positions, wordId, fingerprint, relayout, backup, sync) | `lot2-motor-plan.spec.mjs` *(à créer)* |
| **L3** | 10 | L3-01 → L3-14 (import CSV, statuts, pastilles, filtre, fusion, voix, teintes, fonction) | `lot3-lexique.spec.mjs` |
| **L4** | 11 | L4-01 → L4-12 (écriture, source modèle, exclusions, batch, purge, confidentialité, stats, graphique, CSV/PDF, sauvegarde opt-in, fonctions) | `utterance-log.spec.mjs` |
| **L5** | 8 | L5-01 → L5-09 (démarrage, minuteur, session tag, table, fin, page séances, activité/lieu, exclusion) | `measure-session.spec.mjs` |
| **L6** | 7 | L6-01 → L6-07 (bouton, @media print A4, cases 3cm, découpage, pied de page, photos locales, E2E pdf) | `print.spec.mjs` *(à créer)* |
| **L7** | 2 | L7-01 → L7-09 (fiche, visibilité non relue, encart parent, mot éclairé, compteur, choix, pas de notification, vos questions, vidéo locale) | `word-of-week.spec.mjs` |
| **L8** | 5 | L8-01 → L8-05 (mode étude, espaces, pas de récompense, options éteintes, test) | `study-mode.spec.mjs` *(à créer)* |
| **L9** | 12 | L9-01 → L9-14 (thème doux, saturation, zonage, mat, teintes, rouge, filtre, défaut, historique, contraste, CSV, isolation, impression) | `theme-doux.spec.mjs` |

**Total : 82 scénarios obligatoires minimum.**

---

## 3. Profils Devices (4 configurations obligatoires)

| Profil Playwright | Device simulé | Navigateur | Particularité | Lots concernés |
|---|---|---|---|---|
| `iphone-13-webkit` | iPhone 13 (390×844) | **WebKit** | Pas de persistance Blob, pas de SW offline | Tous (sauf offline) |
| `pixel-5-chromium` | Pixel 5 (393×851) | **Chromium** | Support complet SW, caches, Blob | Tous |
| `chromium-sans-caches` | Desktop Chrome | **Chromium** | `window.caches` supprimé, SW register rejeu | L0-03d, L1-10, migrations |
| `ipad-10` *(optionnel)* | iPad 10" (820×1180) | **WebKit** | Grille large, orientation paysage | L2, L6, L9 |

**Règles de profils :**
- Les tests **offline / service worker** (`offline.spec.mjs`, `trial-offline.spec.mjs`, `lot3-lexique.spec.mjs` test 9) ne tournent **que sur `pixel-5-chromium`** (décision D-2).
- Les tests de **géométrie grille iPhone** (`critical-flows.spec.mjs` test `e`) ne tournent **que sur `iphone-13-webkit`**.
- Les tests de **migration Blob/photo/voix** (`lot4-migration.spec.mjs`, `lot5-migration.spec.mjs`, `lot3-lexique.spec.mjs` tests 2, 6, 11) sautent `iphone-13-webkit` (Playwright WebKit ne persiste pas les Blob).

---

## 4. Configuration Playwright (`playwright.config.js`)

```javascript
// Exigences minimales à maintenir
export default defineConfig({
  testDir: './tools/e2e',
  outputDir: './test-results',
  timeout: 45_000,           // 5 min max par test (CI timeout)
  expect: { timeout: 5_000 },
  workers: 1,                // Sérialisé : isolation IndexedDB / localStorage
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }]
  ],
  use: {
    baseURL: 'http://127.0.0.1:4173',
    trace: 'off',            // CI : trace off (taille). Local : trace on-first-retry
    video: 'off',            // CI : off. Local : on-first-retry
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'iphone-13-webkit',
      testIgnore: ['**/lot4-migration.spec.mjs', '**/lot5-migration.spec.mjs', '**/lot3-lexique.spec.mjs'],
      use: { ...devices['iPhone 13'], browserName: 'webkit' },
      grepInvert: /latence/, // Test de latence exclu WebKit (pas de médias réels)
    },
    {
      name: 'pixel-5-chromium',
      testIgnore: ['**/lot4-migration.spec.mjs', '**/lot5-migration.spec.mjs'],
      use: { ...devices['Pixel 5'] },
    },
    {
      name: 'chromium-sans-caches',
      use: { ...devices['Desktop Chrome'] },
    },
    // Optionnel : iPad pour L6/L9
    // { name: 'ipad-10', use: { ...devices['iPad (gen 10)'], browserName: 'webkit' } },
  ],
  webServer: {
    command: 'node tools/serve.mjs --artifact',
    url: 'http://127.0.0.1:4173',
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
```

**Points critiques :**
- `workers: 1` → isolation totale (chaque test nettoie IndexedDB, localStorage, sessionStorage, caches)
- `trace: 'off'` en CI → artefacts trop lourds. En local : `--trace on-first-retry`
- `video: 'off'` en CI. En local : `--video on-first-retry`
- `grepInvert: /latence/` sur WebKit → test de latence sonore exclut (pas de vrais médias)

---

## 5. Données de Test & Isolation

### 5.1 Base v10 de référence (fixture de migration)

Chaque test de migration (L2, L4, L5) part d'une base **v10 remplie** :

| Entité | Volume | Contenu |
|---|---|---|
| `cards` | 93 | 92 cartes neutres + 1 carte familiale (photo + voix) |
| `recordings` | 1+ | Voix parent / modèle |
| `visual_overrides` | 1+ | Photo familiale |
| `trials` | 5 | 5 essais (L5) |
| `settings` | — | `cols:4`, `lang:fr`, `seeded:true`, toutes migrations v2→v10.20 cochées |

Les fixtures sont injectées via une page HTML temporaire (`/__lot4_v11_fixture.html`, `/__lot5_v10_fixture.html`) qui crée la base **avant** le chargement de l'app.

### 5.2 Isolation entre tests (obligatoire)

Chaque test (`test()`) DOIT :
1. **Nettoyer** au `beforeEach` ou `afterEach` : `indexedDB.deleteDatabase('kalimati')`, `localStorage.clear()`, `sessionStorage.clear()`, `caches.keys().then(keys => keys.forEach(k => caches.delete(k)))`
2. **Ne pas partager** d'état entre tests (pas de `test.beforeAll` qui peuple la DB)
3. **Utiliser** des IDs uniques préfixés `e2e-` ou `test-` pour éviter les collisions

```javascript
// Pattern standard dans support.mjs
export async function cleanSlate(page) {
  await page.evaluate(async () => {
    await indexedDB.deleteDatabase('kalimati');
    await indexedDB.deleteDatabase('essai-kalimati');
    localStorage.clear();
    sessionStorage.clear();
    if (window.caches) {
      const keys = await caches.keys();
      await Promise.all(keys.map(k => caches.delete(k)));
    }
    // Service workers
    for (const reg of await navigator.serviceWorker.getRegistrations()) {
      await reg.unregister();
    }
  });
}
```

---

## 6. Budgets de Performance (E2E)

| Budget | Seuil | Mesure E2E | Fichier |
|---|---|---|---|
| **Ouverture à froid** | < 3 000 ms | `performance.now()` : navigation → grille Parler visible | `critical-flows.spec.mjs` (test `a`) |
| **Ouverture warm (offline)** | < 1 500 ms | Même mesure, 2e ouverture | `lot1.spec.mjs` (L1-04) |
| **Son : toucher → `playing`** | < 300 ms (cible) / < 800 ms (alerte) | Event `playing` sur `<audio>` | `lot1.spec.mjs` (L1-05), `utterance-log.spec.mjs` (latence) |
| **Layout shift (CLS)** | < 0.1 | `PerformanceObserver('layout-shift')` cumulatif | `theme-doux.spec.mjs` (L9) |
| **Réseau coupé → grille** | < 20 000 ms | Reload offline → carte visible | `offline.spec.mjs` (test `e`) |

**Tout dépassement** écrit une entrée `UX_FRICTION` ou `AUDIO_SILENT` dans `modules/error-log.js` (vérifié par `tools/test-error-log.mjs`).

---

## 7. Artefacts & CI (GitHub Actions)

### 7.1 Workflow `tests.yml` (existant, à maintenir)

```yaml
# Extrait pertinent
e2e:
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@v4
      with: { fetch-depth: 0 }
    - uses: actions/setup-node@v4
      with: { node-version: 22, cache: npm }
    - run: npm ci
    - run: npx playwright install --with-deps webkit chromium
    - run: npm run test:e2e -- --trace off
    - if: failure()
      uses: actions/upload-artifact@v4
      with:
        name: playwright-report
        path: |
          playwright-report/
          test-results/
        retention-days: 7
```

### 7.2 Artefacts uploadés sur **échec seulement**

| Artefact | Contenu | Rétention |
|---|---|---|
| `playwright-report/` | Rapport HTML complet (traces, screenshots, vidéos) | 7 jours |
| `test-results/` | Dossiers par test : `test-failed-1.png`, `trace.zip`, `video.webm` | 7 jours |

**Local (développeur) :**
```bash
# Avec traces et vidéos sur premier échec
npx playwright test --trace on-first-retry --video on-first-retry

# Voir le rapport
npx playwright show-report
```

---

## 8. Gestion des Tests Flaky (Quarantaine Automatique)

### 8.1 Détection
- Exécution locale : `npx playwright test --repeat-each=10` (10 passages)
- CI : tout test qui échoue 1 fois sur 3 runs consécutifs = **flaky suspect**

### 8.2 Quarantaine (code)

```javascript
// Dans le fichier .spec.mjs concerné
test('L2-04 — ajouter une carte prend la première case libre', async ({ page }) => {
  test.fixme(true, 'Flaky détecté — Issue #123 : race condition relayout vs grid paint');
  // ... corps du test
});

// Ou skip temporaire avec raison tracée
test.skip('L6-03 — impression A4 3cm', 'Flaky WebKit print — en attente fix Playwright #456');
```

### 8.3 Rapport de flakiness (généré à chaque run CI)

Fichier `playwright-report/flakiness-report.json` (généré par script post-test) :

```json
{
  "run": "2026-12-01T14:30:00Z",
  "totalTests": 80,
  "flaky": [
    { "title": "L2-04 — ajouter une carte...", "file": "lot2-motor-plan.spec.mjs", "failRate": 0.12, "issue": "#123" }
  ],
  "quarantined": ["L2-04", "L6-03"],
  "passRate": 0.97
}
```

**Règle :** Un test quarantainé **bloque la merge** jusqu'à correction ou suppression justifiée dans le compte-rendu.

---

## 9. Exigences Spécifiques par Lot (LE2E-XX)

Ces exigences **complètent** le cahier v11. Elles sont numérotées `LE2E-` pour ne pas confluer avec `LN-XX`.

### 9.1 Lot 0 — Socle E2E (existant, à verrouiller)

| Code | Exigence |
|---|---|
| **LE2E-01** | `npm run test:e2e` lance les 5 scénarios L0-03 (a→e) sur les 3 profils CI. |
| **LE2E-02** | Timeout global 45 s/test, 5 min/workflow. Workers=1. |
| **LE2E-03** | Artefacts (trace, screenshot, video) uploadés **seulement sur échec**. |
| **LE2E-04** | `webServer` sert sur port 4173 avec en-têtes `application/javascript` pour `.js` (identique GitHub Pages). |
| **LE2E-05** | Version d'essai `/essai/` testée : isolation IndexedDB (`essai-kalimati`), cache SW distinct (`kalimati-essai-…`), badge « Version d'essai » en mode parent. |

### 9.2 Lot 1 — Fiabilité

| Code | Exigence |
|---|---|
| **LE2E-10** | Test `L1-07` : IndexedDB bloquée → grille `defaultCards()` visible, voix fonctionnelle, message parent « Mode secours ». |
| **LE2E-11** | Test `L1-10` : 4 sous-tests (base bloquée, sans caches, synthèse absente, espace >85 %) → tous verts sur Chromium ; 3/4 sur WebKit (espace simulé Chromium only). |
| **LE2E-12** | Mesure L1-04 (démarrage < 1.5s warm / < 4s cold 4G) et L1-05 (son < 300ms) **relevées et loguées** dans le rapport E2E (console.log JSON). |

### 9.3 Lot 2 — Plan Moteur

| Code | Exigence |
|---|---|
| **LE2E-20** | Migration v10→v11 : 93 cartes conservées, `positions` créé pour taille active, autres tailles calculées une fois (L2-01, L2-03). |
| **LE2E-21** | Changer `#cols` (2→5→3→2) : **aucune** `gridRow`/`gridCol`/`positions` modifiée (L2-02). |
| **LE2E-22** | Ajouter carte → première case libre dans **chaque** taille, autres cartes immobiles (L2-04). |
| **LE2E-23** | Cacher carte → case réservée vide dans toutes tailles (L2-05). |
| **LE2E-24** | Supprimer carte → case vide, pas réattribuée sauf ajout suivant (L2-06). |
| **LE2E-25** | Glisser-déposer parent : confirmation 2 touchers, seul chemin vers `relayout()` (L2-07, L2-08). |
| **LE2E-26** | `layoutFingerprint` : SHA-256 cohérent après action adulte ; alerte `UX_FRICTION` si changement sans action (L2-10, L2-11). |
| **LE2E-27** | Backup/restore : `positions` et `wordId` transportés ; restore v10 sans positions → recalcul L2-01 (L2-13). |
| **LE2E-28** | Sync cloud : `positions` et `wordId` dans payload, jamais recalculés côté serveur (L2-12e). |

### 9.4 Lot 3 — Lexique

| Code | Exigence |
|---|---|
| **LE2E-30** | Import `lexique-exemple.csv` (21 mots) : 0 erreur, statuts `brouillon`, pastilles parent visibles. |
| **LE2E-31** | CSV avec 2 mots même place → refus import, message clair (L3-02). |
| **LE2E-32** | Fusion : mot existant `wordId` → textes+statut mis à jour, **jamais** photo/voix/hidden/positions (L3-06). |
| **LE2E-33** | Cartes famille (pas de `wordId` lexique) → jamais supprimées (L3-07). |
| **LE2E-34** | Page Lexique parent : compteurs par statut/palier/catégorie exacts (L3-08). |
| **LE2E-35** | Teintes peau : 6 choix, personnes+ZWJ rendus, photos inchangées (L3-13). |
| **LE2E-36** | Voix : `voix-manquantes.csv` généré, fallback `speech.js` fonctionnel (L3-11). |

### 9.5 Lot 4 — Journal Mots Dits

| Code | Exigence |
|---|---|
| **LE2E-40** | 50 touchers → 50 entrées `source:enfant, mode:carte` ; double-clic rejeté (anti-tremblement) ; `play` bande → `mode:phrase` (L4-01, L4-02). |
| **LE2E-41** | Mode parent / jeux / Explorer / secours / picto / lieux extra → **aucune** entrée (L4-02, test `parent, Explorer, secours...`). |
| **LE2E-42** | Batch 5s / `visibilitychange` : pas d'attente avant de parler (L4-03). |
| **LE2E-43** | Purge 400 jours au démarrage (L4-04). |
| **LE2E-44** | Confidentialité : journal **absent** de sync Supabase, **absent** de backup par défaut, case opt-in pour backup (L4-05). |
| **LE2E-45** | Page « Mots dits » : stats 7j/30j/tout, top 20, mots nouveaux, jamais dits 30j — comptes séparés enfant/modèle (L4-07). |
| **LE2E-46** | Graphique SVG barres/semaine : 0 rouge, accessible (role=img, desc) (L4-08). |
| **LE2E-47** | Export CSV : BOM UTF-8, CRLF, colonnes exactes, `wordIds` séparés par `|`, textes fr/dr joints (L4-09). |
| **LE2E-48** | Export PDF : `@media print`, feuille temporaire, titre générique, nettoyage afterprint (L4-09). |
| **LE2E-49** | Répartition par `fonction` (demande, commentaire, refus, social, question, non classé) visible (L4-12). |
| **LE2E-50** | Latence son inchangée ±20 ms avec journal actif (L4-11 + L1-05). |

### 9.6 Lot 5 — Séance Mesure

| Code | Exigence |
|---|---|
| **LE2E-55** | Démarrage séance : type/durée/observateur/activité/lieu → minuteur discret adulte seulement (L5-01, L5-02, L5-09). |
| **LE2E-56** | Entrées journal pendant séance → même `session` id (L5-03). |
| **LE2E-57** | Table `measure_sessions` : id, type, startTs, endTs, plannedMin, observer, notes, activity, place (L5-04, L5-09). |
| **LE2E-58** | Fin : résumé + notes 500 car, liste chrono, graphique barres/séance + ligne verticale base/intervention, CSV export (L5-05, L5-06). |
| **LE2E-59** | Exclusion sync/backup : aucune donnée séance ne sort (L5-07). |
| **LE2E-60** | Rechargement pendant séance : minuteur reprend, `session` id conservé (test `reprise`). |

### 9.7 Lot 6 — Grille Imprimer

| Code | Exigence |
|---|---|
| **LE2E-65** | Bouton « Imprimer la grille » sur chaque catégorie (L6-01). |
| **LE2E-66** | `@media print` A4 portrait : places = `positions` taille active, cases vides gardées (L6-02). |
| **LE2E-67** | Case : image (photo/emoji) + mot langue active + option 2e langue petit + bordure couleur rôle (L6-03). |
| **LE2E-68** | Taille case ≥ 3 cm × 3 cm ; découpage multi-feuilles avec « page N/M » (L6-04). |
| **LE2E-69** | Pied de page : `Kalimati – grille [catégorie] – [date]`, sans prénom (L6-05). |
| **LE2E-70** | Photos famille : depuis téléphone, jamais envoyées (L6-06). |
| **LE2E-71** | **E2E Playwright** : `page.pdf()` pour 2, 4, 5 colonnes + français + arabe (RTL) → PDF valides, tailles cases respectées (L6-07). |

### 9.7 bis Lot 7 — Mot de la semaine

| Code | Exigence |
|---|---|
| **LE2E-72** | Accueil parent : encart « Mot de la semaine » (mot, 3 jeux, 3 phrases), encart caché tant qu'aucune fiche n'est relue, compteur du journal de la semaine, « Je montre ce mot » éclaire la case (contour 3 px, couleur du rôle, sans clignotement), choix dans la liste et « Mot suivant » (L7-02, L7-03, L7-04, L7-05, L7-06). |
| **LE2E-73** | Page « Vos questions » : 4 réponses courtes avec citation complète et lien PubMed/DOI ; aucun rappel serveur ; vidéo de jeu proposée et gardée dans le téléphone (L7-07, L7-08, L7-09). |

### 9.8 Lot 8 — Mode Étude

| Code | Exigence |
|---|---|
| **LE2E-75** | Réglage « Mode étude » : désactivé par défaut, auto si `?etude=1` (L8-01). |
| **LE2E-76** | Espaces enfant : Parler, Ma journée, Émotions **seuls** ; Jeux, jardin, boutique, étoiles, masque, ballon cachés (L8-02). |
| **LE2E-77** | **Tous modes** : Parler → 0 étoile, 0 confetti, 0 bravo (L8-03). |
| **LE2E-78** | Mode étude : 4 options en ligne (sync, ARASAAC, Google STT, packs voix) forcées OFF + grisées (L8-04). |
| **LE2E-79** | Sortie mode étude : tout revient complet (L8-05). |

### 9.9 Lot 9 — Thème Doux

| Code | Exigence |
|---|---|
| **LE2E-85** | Thème `doux` : saturation HSL ≤ 45% (>48px), ≤ 60% (petites touches), 0 jaune pur, 0 fluo, 0 #FFFFFF grande surface (L9-02). |
| **LE2E-86** | Clé grammaticale par teinte conservée ; `colorSoft` à côté de `color` dans `data.js` (L9-03). |
| **LE2E-87** | Zonage : bande/bord 4-6px + onglet catégorie ; seul actif coloré ; cohérent Parler/porte-clés/impression/Lexique (L9-04). |
| **LE2E-88** | Mat : 0 dégradé brillant, 0 reflet, ombres flou≤4px opacité≤12% ; confettis/animations éteints (L9-05). |
| **LE2E-89** | Écou Parler ≤ 6 teintes non neutres + neutres (L9-06). |
| **LE2E-90** | 0 rouge dans Doux (L9-07). |
| **LE2E-91** | Filtre lecture : 4 choix + Aucun ; calque 12% opacity, `pointer-events:none`, `aria-hidden=true`, masqué print, 0 mutation données (L9-08). |
| **LE2E-92** | Thème « Couleurs vives » conservé, renommé (L9-09). |
| **LE2E-93** | Défaut : neuf → Doux ; installé → thème inchangé ; détecté via clés `kalimati-*` + IndexedDB ; notice unique parent « Essayer / Plus tard » (L9-10). |
| **LE2E-94** | `themeHistory` : 50 entrées max, dates sous graphique Mots dits, 0 entrée pour « Plus tard »/auto (L9-11). |
| **LE2E-95** | Contraste texte ≥ 4.5:1 (WCAG AA) dans Doux ; `tools/test-theme.mjs` étendu (L9-12). |
| **LE2E-96** | Changement thème/filtre : 0 carte bouge, 0 photo/voix/hidden/position touchée (L9-13). |
| **LE2E-97** | Thème/filtre/historique/notice : **locaux seulement** (pas sync, pas backup) (L9-14). |
| **LE2E-98** | 390px sans débordement horizontal sur les 6 espaces (iPhone 13 WebKit + Pixel 5 Chromium) (L9-08 critère). |

---

## 10. Checklist de Validation (Definition of Done E2E)

Avant de marquer un lot « terminé » :

- [ ] Tous les scénarios `LE2E-XX` du lot implémentés et verts sur **les 4 profils** (ou profils applicables)
- [ ] `npm test` **et** `npm run test:e2e` verts sur GitHub Actions (CI)
- [ ] Taux de flakiness < 5 % (rapport `flakiness-report.json`)
- [ ] Artefacts uploadés sur échec (vérifier un run CI rouge)
- [ ] Budgets performance respectés (logs console JSON dans le rapport)
- [ ] Migration v10→v11 testée : 93 cartes + 1 photo + 1 voix + 5 essais intacts
- [ ] Isolation données : chaque test nettoie IndexedDB, localStorage, sessionStorage, caches, SW
- [ ] Aucun test `test.skip()` ou `test.fixme()` sans Issue GitHub liée et datée
- [ ] Compte-rendu lot déposé dans `docs/comptes-rendus/lot-N.md` avec section « Tests E2E » (scénarios, profils, budgets, flakiness)

---

## 11. Commandes Utiles (Référence Rapide)

```bash
# Suite complète (CI-like)
npm run test:e2e -- --trace off

# Local avec diagnostique
npx playwright test --trace on-first-retry --video on-first-retry --headed

# Un seul fichier / lot
npx playwright test tools/e2e/lot3-lexique.spec.mjs

# Un seul test par nom
npx playwright test -g "L3-05"

# Répétition pour flakiness
npx playwright test --repeat-each=10

# Rapport HTML
npx playwright show-report

# Générer flakiness report (script à ajouter dans package.json)
node tools/generate-flakiness-report.mjs
```

---

## 12. Fichiers à Créer / Modifier (Récapitulatif)

| Fichier | Action | Lot(s) |
|---|---|---|
| `tools/e2e/lot2-motor-plan.spec.mjs` | **Créer** : 12 scénarios L2 | L2 |
| `tools/e2e/print.spec.mjs` | **Créer** : 7 scénarios L6 (dont `page.pdf()`) | L6 |
| `tools/e2e/study-mode.spec.mjs` | **Créer** : 5 scénarios L8 | L8 |
| `tools/e2e/theme-doux.spec.mjs` | **Étendre** : 12 scénarios L9 (existants + LE2E-85→98) | L9 |
| `tools/e2e/support.mjs` | **Étendre** : helpers `cleanSlate`, `measureLatency`, `assertNoLayoutShift` | Tous |
| `playwright.config.js` | **Maintenir** : profils, timeouts, artefacts | Tous |
| `.github/workflows/tests.yml` | **Maintenir** : upload artefacts échec, Node 22 | Tous |
| `tools/generate-flakiness-report.mjs` | **Créer** : rapport JSON post-CI | Tous |
| `tools/test-motor-plan.mjs` | Existant → intégré à `npm test` | L2 |
| `tools/test-mode-etude.mjs` | **Créer** : test Node L8 | L8 |
| `tools/test-theme.mjs` | **Étendre** : thème Doux (contraste, saturation, rouge) | L9 |

---

*Fin du document — Stratégie E2E & Non-Régression Kalimati v11*