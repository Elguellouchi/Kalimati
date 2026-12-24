// tools/e2e/lot-t-compteur.spec.mjs — Lot T (v10.90) : compteur anonyme d'installations.
// Toutes les requêtes Supabase sont interceptées : aucune requête réelle ne sort de la machine.
// L'horloge Playwright (page.clock) est installée et gelée avant l'ouverture : le délai de 20 s
// est avancé sans attente réelle. Le seam de test (globalThis.__KALIMATI_INSTALL_COUNT_TEST__)
// remplace seulement le nom d'hôte (127.0.0.1 → app.kalimati.ma) et lève la garde webdriver.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, HOME_TILE_TALK } from './support.mjs';

const RPC_URL = 'https://ytemnsbigymgvogarzzp.supabase.co/rest/v1/rpc/kalimati_install_ping';
const EXPECTED_KEYS = ['p_day', 'p_kind', 'p_origin', 'p_platform'];

const EXACT_NOTE = 'Une seule fois, Kalimati envoie un « +1 » : le jour, le type d\'appareil et l\'adresse utilisée. Jamais de prénom, de photo, de voix ni de donnée de l\'enfant. Aucun identifiant de l\'appareil.';

// Sur WebKit, Playwright n'intercepte pas un fetch vers un autre domaine quand un service worker
// contrôle la page (même si celui-ci laisse passer). Le compteur ne dépend pas du service worker :
// on le bloque ici pour que le faux serveur Supabase reçoive réellement tous les appels.
test.use({ serviceWorkers: 'block' });

test.beforeEach(async ({ page }, testInfo) => {
  // Projet sans Cache API (Chrome sur iPhone) : le scénario doit tenir sans caches.
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

// Seam de test du compteur : hôte autorisé simulé, et mode « écran d'accueil » simulé si demandé.
function counterSeam(options) {
  globalThis.__KALIMATI_INSTALL_COUNT_TEST__ = true;
  globalThis.__KALIMATI_INSTALL_COUNT_TEST_HOST__ = 'app.kalimati.ma';
  if (options && options.standalone) {
    const original = window.matchMedia.bind(window);
    window.matchMedia = (query) => {
      if (typeof query === 'string' && query.includes('display-mode: standalone')) {
        return {
          matches: true, media: query, onchange: null,
          addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {},
          dispatchEvent() { return false; },
        };
      }
      return original(query);
    };
  }
}

// Faux serveur Supabase : intercepte tout *.supabase.co et note chaque POST sur le RPC.
async function setupCounterRoutes(context, { status = 200, body = 'null' } = {}) {
  const calls = [];
  const unexpected = [];
  const response = { status, body };
  // Filtre sur l'URL complète : WebKit ne fait pas correspondre les motifs `**/` de façon fiable.
  // Tout le reste passe normalement (fallback).
  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': 'POST, OPTIONS',
  };
  await context.route('**/*', async (route) => {
    const request = route.request();
    const rawUrl = request.url();
    let hostname;
    try { hostname = new URL(rawUrl).hostname; } catch { hostname = ''; }
    if (!hostname.endsWith('.supabase.co')) {
      await route.fallback();
      return;
    }
    const method = request.method();
    const headers = {};
    for (const [key, value] of Object.entries(request.headers())) headers[key.toLowerCase()] = value;
    // Le prévol OPTIONS n'est pas un ping : on ne le compte pas.
    if (method === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    if (!rawUrl.startsWith(RPC_URL) && !rawUrl.endsWith('/rest/v1/rpc/kalimati_install_ping')) {
      unexpected.push({ url: rawUrl, method });
      await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: 'null' });
      return;
    }
    const rawBody = request.postData() || '';
    let parsed;
    try { parsed = JSON.parse(rawBody); } catch { parsed = null; }
    calls.push({ url: rawUrl, method, headers, rawBody, body: parsed });
    await route.fulfill({
      status: response.status,
      headers: { ...cors, 'content-type': 'application/json' },
      body: response.body,
    });
  });
  return {
    calls,
    unexpected,
    setResponse(next) { response.status = next.status; response.body = next.body ?? 'null'; },
  };
}

function watchExternal(page) {
  const external = [];
  page.on('request', (request) => {
    let url;
    try { url = new URL(request.url()); } catch { return; }
    if (['data:', 'blob:', 'about:'].includes(url.protocol)) return;
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '::1') return;
    external.push(request.url());
  });
  return external;
}

// Horloge gelée à 10 h 00 le 17/12/2026, seam posé, puis ouverture de l'application.
async function startWithClock(page, { path = '/', standalone = false, freeze = true } = {}) {
  const start = new Date(2026, 11, 17, 10, 0, 0);
  await page.addInitScript(counterSeam, { standalone });
  await page.clock.install({ time: start });
  if (freeze) await page.clock.pauseAt(start);
  await page.goto(path);
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.kalimatiStarted), { timeout: 15_000 }).toBe('1');
}

async function bootAfterReload(page) {
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 15_000 });
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.kalimatiStarted), { timeout: 15_000 }).toBe('1');
}

// L'état qui compte : la clé du téléphone, commune à tous les enfants (Lot AL, A04-08). Lire seulement la copie de la base
// laissait passer un refus jamais gardé sur le téléphone.
async function readInstallState(page) {
  return page.evaluate(() => {
    const kept = globalThis.KalimatiStorage.getItem('kalimati-install-count');
    return kept ? JSON.parse(kept) : null;
  });
}

// La copie rangée avec l'enfant ouvert, dans IndexedDB.
async function readInstallCopy(page) {
  return page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const value = await db.getSetting('installCount');
    return value === undefined ? null : value;
  });
}

// Écrit un état installCount : la clé du téléphone (Lot AL, A04-08 : un seul compteur pour tous les enfants) et sa copie dans IndexedDB.
async function seedInstallState(page, state) {
  await page.evaluate(async (value) => {
    globalThis.KalimatiStorage.setItem('kalimati-install-count', JSON.stringify(value));
    const db = await import(new URL('db.js', location.href).href);
    await db.setSetting('installCount', value);
  }, state);
}

// État de départ d'un test d'expiration : ouverture encore à envoyer, jour stocké donné.
function pendingSeed(day) {
  return {
    refused: false,
    ouverture: { status: 'a_envoyer', day, tries: 0, lastTryDay: '' },
    ecranAccueil: { status: 'aucun', day: '', tries: 0, lastTryDay: '' },
  };
}

// Remplace window.fetch uniquement pour le RPC du compteur par une promesse sans fin,
// rejetée seulement quand le signal est annulé (délai maximum de fetchWithTimeout).
async function installHangingFetch(page) {
  await page.addInitScript(() => {
    window.__installAttempts = 0;
    const originalFetch = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = typeof input === 'string' ? input : (input && input.url) || '';
      if (!url.includes('/rest/v1/rpc/kalimati_install_ping')) return originalFetch(input, init);
      window.__installAttempts += 1;
      return new Promise((resolve, reject) => {
        const signal = init && init.signal;
        if (!signal) return;
        const fail = () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
        if (signal.aborted) { fail(); return; }
        signal.addEventListener('abort', fail, { once: true });
      });
    };
  });
}

async function readErrorLog(page) {
  return page.evaluate(async () => {
    const errorLog = await import(new URL('modules/error-log.js', location.href).href);
    const entries = await errorLog.loadErrorLog();
    return entries.map((entry) => ({
      type: entry.type, detail: entry.detail, module: entry.module || null, fp: entry.fp,
    }));
  });
}

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  await page.clock.runFor(3200);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
  await expect(page.locator('#lock')).toHaveAttribute('aria-pressed', 'true');
}

async function openNetworkScreen(page) {
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  const summary = page.locator('summary').filter({ hasText: 'Réseau : Socle Clinique strict' });
  await expect(summary).toBeVisible();
  const details = summary.locator('..');
  if (await details.getAttribute('open') === null) await summary.click();
  await expect(details).toHaveAttribute('open', '');
  await page.locator('#network-open').click();
  await expect(page.locator('.net-screen')).toBeVisible();
  await expect(page.locator('.net-screen h2')).toHaveText('Réseau');
  await expect(page.locator('.net-screen .net-body')).not.toHaveAttribute('aria-busy', 'true');
  await expect(page.locator('.net-screen .net-install-count')).toBeVisible();
}

function expectPingShape(call) {
  expect(call.method).toBe('POST');
  expect(call.url).toBe(RPC_URL);
  expect(call.body).toBeTruthy();
  expect(Object.keys(call.body).sort()).toEqual(EXPECTED_KEYS);
  expect(['ouverture', 'ecran_accueil']).toContain(call.body.p_kind);
  expect(['ios', 'android', 'ordinateur', 'autre']).toContain(call.body.p_platform);
  expect(['kalimati_ma', 'github', 'apercu']).toContain(call.body.p_origin);
  expect(call.body.p_day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  // Aucun jeton de connexion, la clé publique seulement, un corps JSON.
  expect(call.headers.authorization).toBeUndefined();
  expect(call.headers.apikey).toBeTruthy();
  expect(call.headers['content-type']).toContain('application/json');
  expect(call.rawBody).not.toMatch(/Mozilla|AppleWebKit|Chrome|Safari|Firefox/);
}

test('LT-14 ouverture : rien pendant 15 s, puis un seul ping de 4 champs anonymes', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  const external = watchExternal(page);
  await startWithClock(page);

  // 15 premières secondes : aucun appel.
  await page.clock.runFor(15000);
  await page.waitForTimeout(250);
  expect(counter.calls.length).toBe(0);

  // Échéance de 20 s + tâche de repos : exactement un appel.
  await page.clock.runFor(10000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(1);
  await page.clock.runFor(10000);
  await page.waitForTimeout(250);
  expect(counter.calls.length).toBe(1);

  const call = counter.calls[0];
  expectPingShape(call);
  expect(call.body.p_kind).toBe('ouverture');
  expect(call.body.p_origin).toBe('kalimati_ma');
  expect(call.body.p_day).toBe('2026-12-17');
  expect(counter.unexpected).toEqual([]);
  expect(external.filter((url) => !url.includes('/rest/v1/rpc/kalimati_install_ping'))).toEqual([]);

  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.status)).toBe('envoye');
  await expect.poll(() => readInstallCopy(page)).toEqual(await readInstallState(page));
});

test('LT-14 rechargement : toujours un seul envoi au total', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await page.clock.runFor(25000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(1);
  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.status)).toBe('envoye');

  await page.reload();
  await bootAfterReload(page);
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(1);
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 hors ligne : rien ne part ; le retour en ligne déclenche l’envoi', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await context.setOffline(true);
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(0);
  const before = await readInstallState(page);
  expect(before?.ouverture?.status).toBe('a_envoyer');

  await context.setOffline(false);
  // L'horloge est gelée : on l'avance jusqu'à ce que le retour en ligne soit vu, sinon l'envoi peut rester en attente.
  await expect.poll(async () => { await page.clock.runFor(1000); return counter.calls.length; }, { timeout: 8000 }).toBe(1);
  await page.clock.runFor(25000);
  await page.waitForTimeout(250);
  expect(counter.calls.length).toBe(1);
  expectPingShape(counter.calls[0]);
  expect(counter.calls[0].body.p_kind).toBe('ouverture');
  expect(counter.calls[0].body.p_day).toBe('2026-12-17');
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 réponse 500 : un seul essai ce jour-là, statut gardé, code court dans le journal', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context, { status: 500, body: '{"error":"boom"}' });
  await startWithClock(page);
  await page.clock.runFor(25000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(1);
  // Le jour est écrit AVANT l'envoi (réservation), le nombre d'essais APRÈS la réponse : on attend donc le second.
  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.tries)).toBe(1);

  const after = await readInstallState(page);
  expect(after.ouverture.status).toBe('a_envoyer');
  expect(after.ouverture.tries).toBe(1);
  expect(after.ouverture.lastTryDay).toBe('2026-12-17');

  // Second essai le même jour : interdit.
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(1);

  const entries = await readErrorLog(page);
  const hit = entries.find((entry) => entry.detail === 'install_count_http_500');
  expect(hit, 'entrée install_count_http_500 attendue dans le journal').toBeTruthy();
  const serialized = JSON.stringify(hit);
  expect(serialized).not.toContain('supabase.co');
  expect(serialized).not.toContain('boom');
  expect(serialized).not.toContain('Mozilla');
});

test('LT-14 case décochée avant l’envoi : textes exacts, refus enregistré, aucun appel', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await unlockParent(page);
  await openNetworkScreen(page);

  const card = page.locator('.net-screen .net-install-count');
  await expect(card).toBeVisible();
  await expect(card.locator('.net-card-title')).toHaveText('Compteur d\'installations');
  await expect(card.locator('label.check')).toContainText('Compter cette installation (anonyme)');
  await expect(card.locator('.pro-note').first()).toHaveText(EXACT_NOTE);
  await expect(card.locator('.install-count-toggle')).toBeChecked();
  await expect(card.locator('.net-install-status')).toHaveText('En attente d\'Internet.');

  await card.locator('.install-count-toggle').click();
  await expect(page.locator('.net-screen .net-install-count .install-count-toggle')).not.toBeChecked();
  await expect(page.locator('.net-screen .net-install-count .net-install-status')).toHaveText('Arrêté. Rien ne part.');
  await expect.poll(() => readInstallState(page).then((state) => state?.refused)).toBe(true);

  const state = await readInstallState(page);
  expect(state.ouverture.status).toBe('a_envoyer');
  expect(state.ecranAccueil.status).toBe('aucun');
  await expect.poll(() => readInstallCopy(page)).toEqual(state);

  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(0);
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 re-cocher la case relance l’envoi en attente', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await unlockParent(page);
  await openNetworkScreen(page);

  await page.locator('.net-screen .net-install-count .install-count-toggle').click();
  await expect(page.locator('.net-screen .net-install-count .net-install-status')).toHaveText('Arrêté. Rien ne part.');
  await page.clock.runFor(25000);
  await page.waitForTimeout(300);
  expect(counter.calls.length).toBe(0);

  await page.locator('.net-screen .net-install-count .install-count-toggle').click();
  await expect(page.locator('.net-screen .net-install-count .install-count-toggle')).toBeChecked();
  await expect(page.locator('.net-screen .net-install-count .net-install-status')).toHaveText('En attente d\'Internet.');
  await expect.poll(() => readInstallState(page).then((state) => state?.refused)).toBe(false);
  await page.clock.runFor(1000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(1);
  expectPingShape(counter.calls[0]);
  expect(counter.calls[0].body.p_kind).toBe('ouverture');
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 /essai/ : aucun appel et aucun réglage installCount écrit', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  const external = watchExternal(page);
  await startWithClock(page, { path: '/essai/' });
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(0);
  expect(counter.unexpected).toEqual([]);
  expect(external).toEqual([]);
  expect(await readInstallState(page)).toBeNull();
  expect(await readInstallCopy(page)).toBeNull();
});

test('LT-14 écran d’accueil : un seul ping ecran_accueil, jamais renvoyé après rechargement', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page, { standalone: true });
  await page.clock.runFor(25000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(2);

  const kinds = counter.calls.map((call) => call.body.p_kind).sort();
  expect(kinds).toEqual(['ecran_accueil', 'ouverture']);
  const homePings = counter.calls.filter((call) => call.body.p_kind === 'ecran_accueil');
  expect(homePings.length).toBe(1);
  expectPingShape(homePings[0]);
  expect(homePings[0].body.p_day).toBe('2026-12-17');
  expect(homePings[0].body.p_origin).toBe('kalimati_ma');
  for (const call of counter.calls) expectPingShape(call);
  await expect.poll(() => readInstallState(page).then((state) => state?.ecranAccueil?.status)).toBe('envoye');

  await page.reload();
  await bootAfterReload(page);
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.filter((call) => call.body.p_kind === 'ecran_accueil').length).toBe(1);
  expect(counter.calls.length).toBe(2);
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 premier écran enfant : aucun texte, aucune alerte du compteur', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  const dialogs = [];
  page.on('dialog', (dialog) => { dialogs.push(dialog.message()); dialog.dismiss().catch(() => {}); });
  await startWithClock(page);
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();

  const rienALEcran = async () => {
    const bodyText = await page.locator('body').innerText();
    for (const forbidden of ['Compteur d\'installations', 'Compter cette installation', 'Déjà compté', 'En attente d\'Internet', 'Une seule exception']) {
      expect(bodyText).not.toContain(forbidden);
    }
    await expect(page.locator('.net-install-count')).toHaveCount(0);
    await expect(page.locator('.fatal-screen')).toHaveCount(0);
    expect(dialogs).toEqual([]);
  };
  await rienALEcran();
  expect(counter.calls.length).toBe(0);

  // Toujours rien à l'écran une fois l'envoi parti : c'est à ce moment qu'un message pourrait se montrer.
  await page.clock.runFor(25000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(1);
  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.status)).toBe('envoye');
  await rienALEcran();
});

test('LT-14 réponse 422 : le compteur abandonne et ne réessaie plus', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context, { status: 422, body: '{"error":"bad"}' });
  await startWithClock(page);
  await page.clock.runFor(25000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(1);
  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.status)).toBe('abandonne');
  const after = await readInstallState(page);
  expect(after.ouverture.lastTryDay).toBe('2026-12-17');

  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(1);
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 réponse 400 : abandon, journal install_count_http_400, plus aucun essai', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context, { status: 400, body: '{"error":"bad"}' });
  await startWithClock(page);
  await page.clock.runFor(25000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(1);
  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.status)).toBe('abandonne');
  const after = await readInstallState(page);
  expect(after.ouverture.lastTryDay).toBe('2026-12-17');

  const entries = await readErrorLog(page);
  const hit = entries.find((entry) => entry.detail === 'install_count_http_400');
  expect(hit, 'entrée install_count_http_400 attendue dans le journal').toBeTruthy();
  const serialized = JSON.stringify(hit);
  expect(serialized).not.toContain('supabase.co');
  expect(serialized).not.toContain('bad');

  // Ni l'événement online ni un rechargement ne relancent l'envoi abandonné.
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(1);

  await page.reload();
  await bootAfterReload(page);
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(1);
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 expiration 30 jours : l’ouverture abandonne sans aucun appel', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await expect.poll(() => readInstallState(page).then((state) => Boolean(state)), { timeout: 8000 }).toBe(true);
  // 2026-11-17 = exactement 30 jours avant le 17/12/2026.
  await seedInstallState(page, pendingSeed('2026-11-17'));
  await page.reload();
  await bootAfterReload(page);
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(0);
  const state = await readInstallState(page);
  expect(state.ouverture.status).toBe('abandonne');

  // Même après un retour en ligne : plus aucun essai, aucun appel.
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(0);
  const after = await readInstallState(page);
  expect(after.ouverture.status).toBe('abandonne');
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 29 jours : l’ouverture n’abandonne pas et envoie bien', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await expect.poll(() => readInstallState(page).then((state) => Boolean(state)), { timeout: 8000 }).toBe(true);
  // 2026-11-18 = 29 jours avant le 17/12/2026 : encore dans la fenêtre des 30 jours.
  await seedInstallState(page, pendingSeed('2026-11-18'));
  await page.reload();
  await bootAfterReload(page);
  await page.clock.runFor(25000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(1);
  expectPingShape(counter.calls[0]);
  expect(counter.calls[0].body.p_kind).toBe('ouverture');
  expect(counter.calls[0].body.p_day).toBe('2026-11-18');
  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.status)).toBe('envoye');
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 appinstalled : un seul ping ecran_accueil, une seule fois pour toujours', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect.poll(() => readInstallState(page).then((state) => state?.ecranAccueil?.status)).toBe('a_envoyer');

  await page.clock.runFor(25000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(2);
  const kinds = counter.calls.map((call) => call.body.p_kind).sort();
  expect(kinds).toEqual(['ecran_accueil', 'ouverture']);
  const homePings = counter.calls.filter((call) => call.body.p_kind === 'ecran_accueil');
  expect(homePings.length).toBe(1);
  expectPingShape(homePings[0]);
  expect(Object.keys(homePings[0].body).sort()).toEqual(EXPECTED_KEYS);
  expect(homePings[0].body.p_day).toBe('2026-12-17');
  await expect.poll(() => readInstallState(page).then((state) => state?.ecranAccueil?.status)).toBe('envoye');

  // Deuxième événement appinstalled : aucun nouvel envoi, toujours 2 appels au total.
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(2);
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 délai d’attente : un essai, statut gardé, journal install_count_timeout', async ({ page, context }) => {
  await installHangingFetch(page);
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await page.clock.runFor(25000);
  // La tentative part après le délai de 20 s (tâche de repos) : on l'attend avant d'avancer le délai de 8 s.
  await expect.poll(() => page.evaluate(() => window.__installAttempts), { timeout: 8000 }).toBe(1);
  await page.clock.runFor(9000);
  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.tries), { timeout: 8000 }).toBe(1);
  const state = await readInstallState(page);
  expect(state.ouverture.status).toBe('a_envoyer');
  expect(state.ouverture.lastTryDay).toBe('2026-12-17');

  const entries = await readErrorLog(page);
  const hit = entries.find((entry) => entry.detail === 'install_count_timeout');
  expect(hit, 'entrée install_count_timeout attendue dans le journal').toBeTruthy();
  expect(JSON.stringify(hit)).not.toContain('supabase.co');

  // Pas de second essai le même jour après online.
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => window.__installAttempts)).toBe(1);
  expect(counter.calls.length).toBe(0);
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 case décochée puis appinstalled : aucun appel, statuts conservés', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await unlockParent(page);
  await openNetworkScreen(page);
  const toggle = page.locator('.net-screen .net-install-count .install-count-toggle');
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(page.locator('.net-screen .net-install-count .net-install-status')).toHaveText('Arrêté. Rien ne part.');
  await expect.poll(() => readInstallState(page).then((state) => state?.refused)).toBe(true);

  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await page.waitForTimeout(200);
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(0);
  const state = await readInstallState(page);
  expect(state.refused).toBe(true);
  expect(state.ecranAccueil.status).toBe('aucun');
  expect(state.ouverture.status).toBe('a_envoyer');
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 envoi différé après minuit : p_day reste le jour de l’événement', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context, { status: 500, body: '{"error":"boom"}' });
  await startWithClock(page);
  await page.clock.runFor(25000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(1);
  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.tries)).toBe(1); // la réponse est rangée

  // Le lendemain, le serveur répond : le ping garde le jour de l'événement (17), pas celui de l'essai (18).
  counter.setResponse({ status: 200, body: 'null' });
  await page.clock.setSystemTime(new Date(2026, 11, 18, 9, 0, 0));
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await page.clock.runFor(5000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(2);
  const second = counter.calls[1];
  expectPingShape(second);
  expect(second.body.p_kind).toBe('ouverture');
  expect(second.body.p_day).toBe('2026-12-17');
  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.status)).toBe('envoye');
  const after = await readInstallState(page);
  expect(after.ouverture.lastTryDay).toBe('2026-12-18');
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 carte Réseau : « Déjà compté. Merci. » après un envoi réussi', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await page.clock.runFor(25000);
  await expect.poll(() => counter.calls.length, { timeout: 8000 }).toBe(1);
  await expect.poll(() => readInstallState(page).then((state) => state?.ouverture?.status)).toBe('envoye');
  await unlockParent(page);
  await openNetworkScreen(page);
  await expect(page.locator('.net-screen .net-install-count .net-install-status')).toHaveText('Déjà compté. Merci.');
  expect(counter.unexpected).toEqual([]);
});

test('LT-14 carte Réseau : « En attente d’Internet. » tant qu’un envoi reste dû, « Arrêté. Rien ne part. » si refusé', async ({ page, context }) => {
  const counter = await setupCounterRoutes(context);
  await startWithClock(page);
  await expect.poll(() => readInstallState(page).then((state) => Boolean(state)), { timeout: 8000 }).toBe(true);
  await seedInstallState(page, {
    refused: false,
    ouverture: { status: 'envoye', day: '2026-12-17', tries: 1, lastTryDay: '2026-12-17' },
    ecranAccueil: { status: 'a_envoyer', day: '2026-12-17', tries: 0, lastTryDay: '' },
  });
  await page.reload();
  await bootAfterReload(page);
  await unlockParent(page);
  await openNetworkScreen(page);
  const status = page.locator('.net-screen .net-install-count .net-install-status');
  await expect(status).toHaveText('En attente d\'Internet.');

  await page.locator('.net-screen .net-install-count .install-count-toggle').click();
  await expect(status).toHaveText('Arrêté. Rien ne part.');
  await expect.poll(() => readInstallState(page).then((state) => state?.refused)).toBe(true);
  await page.clock.runFor(25000);
  await page.waitForTimeout(400);
  expect(counter.calls.length).toBe(0);
  expect(counter.unexpected).toEqual([]);
});
