// tools/e2e/lot-n5.spec.mjs — Lot N5 : effacement du relais serveur depuis l'écran Réseau.
// Ce scénario ouvre Progrès, puis l'écran Réseau, arme l'effacement, confirme, et vérifie :
// - qu'un seul toucher n'efface jamais rien ;
// - que « Annuler » désarme sans rien toucher ;
// - qu'en Mode équipe avec Internet, la copie serveur est effacée AVANT la clé locale
//   (le faux serveur relit la clé au moment de l'appel : elle doit être encore là) ;
// - que sans Internet, l'oubli local se fait et la phrase exacte s'affiche, sans requête ;
// - qu'après confirmation le téléphone revient au Socle clinique ;
// - que les données de l'enfant (cartes) restent intactes.
// Le marqueur FAMILY_KEY_MARKER ne doit apparaître ni dans le stockage restant, ni dans une URL.
// Le serveur Supabase est simulé par page.route : aucune requête réelle ne sort de la machine.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, HOME_TILE_TALK } from './support.mjs';

// Marqueur : une clé familiale factice, reconnaissable, qui ne doit jamais réapparaître.
const FAMILY_KEY_MARKER = 'KALI-SYNC-N5-E2E-FUITE-4321';

test.beforeEach(async ({ page }, testInfo) => {
  // Projet sans Cache API (Chrome sur iPhone) : le scénario doit tenir sans caches.
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

// Toute requête qui ne vise pas le serveur de test est notée : le retour au Socle clinique
// doit laisser la liste vide.
function watchNetwork(page) {
  const external = [];
  page.on('request', (request) => {
    let url;
    try { url = new URL(request.url()); } catch { return; }
    if (url.protocol === 'data:' || url.protocol === 'blob:') return;
    const local = url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '::1';
    if (!local) external.push(request.url());
  });
  return external;
}

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(3100);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
  await expect(page.locator('#lock')).toHaveAttribute('aria-pressed', 'true');
}

// Progrès → le détail « Réseau » → le bouton qui ouvre l'écran plein.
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
}

// Un ancien relais complet : configuration, salon, clé familiale, mode équipe enregistré.
async function seedRelay(page) {
  await page.evaluate(async (marker) => {
    const db = await import(new URL('db.js', location.href).href);
    await db.setSetting('cloudSyncConfig', {
      // Hôte en *.supabase.co : autorisé par la CSP et par la politique réseau de l'app.
      supabaseUrl: 'https://relais-n5.supabase.co',
      supabaseAnonKey: 'sb_publishable_n5',
      familyKey: marker,
      autoSyncWifi: false,
      includeMedia: false,
    });
    await db.setSetting('cloudSyncLastState', { lastSyncAt: Date.now(), roomHash: 'n5e2eroom', authorRole: 'Parent' });
    await db.setSetting('familyAesKey', marker);
    await db.setSetting('networkMode', 'team');
  }, FAMILY_KEY_MARKER);
}

// Le mode réseau est lu en mémoire au démarrage : on recharge une fois le relais écrit pour
// que l'écran voie le vrai état « équipe » (le mode parent, lui, se réouvre après le rechargement).
async function seedRelayAndReload(page) {
  // À l'ouverture d'une base neuve, le démarrage crée sa clé familiale dans une tâche lancée
  // après l'écran d'accueil. On attend qu'elle soit réellement écrite (une chaîne non vide :
  // au tout début, la valeur est encore absente) avant de semer. Sinon cette écriture tardive
  // remplace le marqueur par une clé générée (course observée sur WebKit).
  await expect.poll(async () => {
    const { familyKey } = await readRelay(page);
    return typeof familyKey === 'string' && familyKey.trim() !== '';
  }).toBe(true);
  await seedRelay(page);
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
}

async function readRelay(page) {
  return page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const [config, lastState, familyKey, networkMode] = await Promise.all([
      db.getSetting('cloudSyncConfig'),
      db.getSetting('cloudSyncLastState'),
      db.getSetting('familyAesKey'),
      db.getSetting('networkMode'),
    ]);
    return { config, lastState, familyKey, networkMode };
  });
}

async function countCards(page) {
  return page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    return (await db.getAllCards()).length;
  });
}

// Phrase exacte demandée par Aziz quand la copie serveur reste (pas d'Internet).
const OFFLINE_REMINDER = 'La copie sur le serveur reste. Effacez-la depuis Synchronisation dès que vous avez internet.';

// Faux serveur Supabase : intercepte uniquement l'appel de suppression (aucune requête réelle).
// Au moment de l'appel, la clé familiale doit encore être dans le téléphone : c'est la preuve
// que la copie serveur part avant l'oubli local.
async function fakeRelayServer(page) {
  const calls = [];
  // Sentinelle : distingue « clé pas encore lue » de « clé déjà effacée » (chaîne vide).
  const state = { keyAtCall: 'pas-encore-lu' };
  // On filtre sur l'URL complète : WebKit ne fait pas correspondre les motifs `**/`
  // de façon fiable. Tout le reste passe normalement (fallback).
  await page.context().route('**/*', async (route) => {
    const request = route.request();
    if (!request.url().includes('kalimati_relay_delete')) {
      await route.fallback();
      return;
    }
    // Réponse CORS réaliste (WebKit refuse un POST JSON sans ces en-têtes).
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-headers': '*',
      'access-control-allow-methods': 'POST, OPTIONS',
    };
    // Le prévol OPTIONS n'est pas l'appel d'effacement : on ne le compte pas.
    if (request.method() !== 'POST') {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    // Lire la clé d'abord, puis seulement compter l'appel : sinon le test peut lire
    // la valeur de départ avant que la lecture WebKit soit finie.
    state.keyAtCall = await page.evaluate(async () => {
      const db = await import(new URL('db.js', location.href).href);
      return db.getSetting('familyAesKey');
    });
    calls.push({ url: request.url(), body: request.postDataJSON() });
    await route.fulfill({ status: 200, headers: { ...cors, 'content-type': 'application/json' }, body: 'true' });
  });
  return { calls, state };
}

const armButton = (page) => page.getByRole('button', { name: 'Effacer le relais serveur', exact: true });
const confirmButton = (page) => page.getByRole('button', { name: 'Oui, effacer le relais', exact: true });
const cancelButton = (page) => page.getByRole('button', { name: 'Annuler', exact: true });

test('Lot N5 — un seul toucher arme sans effacer, et Annuler désarme', async ({ page }) => {
  const external = watchNetwork(page);
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await seedRelayAndReload(page);
  await openNetworkScreen(page);

  // Le mode équipe enregistré est bien relu : la carte Socle affiche « désactivé ».
  await expect(page.locator('.net-socle .pro-chip')).toContainText('désactivé');
  await expect(page.getByRole('checkbox', { name: /Partager les dossiers avec l’équipe/ })).toBeChecked();

  // Premier toucher : armement seul, la configuration reste en place.
  await armButton(page).click();
  await expect(confirmButton(page)).toBeVisible();
  await expect(cancelButton(page)).toBeVisible();
  await expect(armButton(page)).toBeHidden();
  await expect(page.getByText(/Encore un toucher : la copie du serveur est effacée d’abord/)).toBeVisible();
  const apresArmement = await readRelay(page);
  expect(apresArmement.familyKey).toBe(FAMILY_KEY_MARKER);
  expect(apresArmement.config?.familyKey).toBe(FAMILY_KEY_MARKER);
  expect(apresArmement.lastState?.roomHash).toBe('n5e2eroom');
  expect(apresArmement.networkMode).toBe('team');

  // Annuler referme la confirmation et rend le bouton d'armement.
  await cancelButton(page).click();
  await expect(armButton(page)).toBeVisible();
  await expect(confirmButton(page)).toBeHidden();
  const apresAnnulation = await readRelay(page);
  expect(apresAnnulation.familyKey).toBe(FAMILY_KEY_MARKER);
  expect(apresAnnulation.networkMode).toBe('team');

  expect(external).toEqual([]);
});

// WebKit ne laisse pas Playwright intercepter les requêtes d'une page contrôlée par le
// Service Worker. Ce scénario vérifie l'ordre des appels, pas le hors-ligne : on bloque
// le Service Worker uniquement ici. L'application doit fonctionner sans lui.
test.describe('effacement avec faux serveur', () => {
  test.use({ serviceWorkers: 'block' });

  test('Lot N5 — le second toucher efface d’abord la copie serveur, puis la clé locale', async ({ page }) => {
  const external = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes(FAMILY_KEY_MARKER)) external.push(`marqueur:${url}`);
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'data:' || parsed.protocol === 'blob:') return;
      const local = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
      // Le seul hôte extérieur autorisé est le faux relais, intercepté ci-dessous.
      const fakeRelay = parsed.hostname === 'relais-n5.supabase.co';
      if (!local && !fakeRelay) external.push(url);
    } catch { /* URL illisible : ignorée */ }
  });
  const server = await fakeRelayServer(page);

  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await seedRelayAndReload(page);
  const cartesAvant = await countCards(page);
  await openNetworkScreen(page);

  // On reproduit l'état « équipe » réel : l'écran relit le réglage enregistré.
  await expect(page.getByRole('checkbox', { name: /Partager les dossiers avec l’équipe/ })).toBeChecked();

  await armButton(page).click();
  await expect(confirmButton(page)).toBeVisible();
  await confirmButton(page).click();

  // Le faux serveur a bien reçu un unique appel, avec des empreintes (jamais la clé).
  await expect.poll(() => server.calls.length).toBe(1);
  const [appel] = server.calls;
  expect(appel.url).toContain('kalimati_relay_delete');
  expect(appel.url).not.toContain(FAMILY_KEY_MARKER);
  expect(appel.body.p_room_hash).toMatch(/^[0-9a-f]{64}$/);
  expect(appel.body.p_write_token).toMatch(/^[0-9a-f]{64}$/);
  expect(JSON.stringify(appel.body)).not.toContain(FAMILY_KEY_MARKER);

  // Preuve d'ordre : au moment de l'appel serveur, la clé était encore sur le téléphone.
  expect(server.state.keyAtCall).toBe(FAMILY_KEY_MARKER);

  // Retour visible au Socle clinique, avec un message doux (jamais de rouge).
  await expect(page.locator('.net-screen [role="status"]'))
    .toHaveText('Relais effacé du serveur et de ce téléphone. Socle clinique actif : seul le compteur anonyme d’installations peut encore partir.');
  await expect(page.locator('.net-screen .pro-sub')).toContainText('Socle clinique · une seule exception');
  await expect(page.locator('.net-socle .pro-chip')).toContainText('actif');
  await expect(page.locator('.net-socle')).toHaveClass(/is-cut/);
  await expect(page.getByRole('checkbox', { name: /Partager les dossiers avec l’équipe/ })).not.toBeChecked();
  await expect(armButton(page)).toBeVisible();
  await expect(confirmButton(page)).toBeHidden();
  await expect(page.getByText(/aucun salon gardé ici/)).toBeVisible();

  // La clé familiale, le salon et le dernier envoi ont quitté le téléphone.
  const relais = await readRelay(page);
  expect(relais.familyKey).toBe('');
  expect(relais.config?.familyKey).toBe('');
  expect(relais.config?.supabaseUrl).toBe('');
  expect(relais.config?.supabaseAnonKey).toBe('');
  expect(relais.config?.autoSyncWifi).toBe(false);
  expect(relais.lastState).toBeNull();
  expect(relais.networkMode).toBe('clinic');

  // Les cartes de l'enfant sont intactes : aucune donnée locale n'a été touchée.
  expect(await countCards(page)).toBe(cartesAvant);
  const reste = await page.evaluate(async () => JSON.stringify(await Promise.all([
    (await import(new URL('db.js', location.href).href)).getSetting('cloudSyncConfig'),
    (await import(new URL('db.js', location.href).href)).getSetting('familyAesKey'),
    (await import(new URL('db.js', location.href).href)).getSetting('cloudSyncLastState'),
  ])));
  expect(reste).not.toContain(FAMILY_KEY_MARKER);

  // Aucune autre requête n'est sortie du téléphone pendant l'effacement.
  expect(external).toEqual([]);
  });
});

test('Lot N5 — sans Internet, l’oubli local se fait et la phrase exacte s’affiche', async ({ page }) => {
  const tentatives = [];
  page.on('request', (request) => {
    if (request.url().includes('relais-n5.supabase.co')) tentatives.push(request.url());
  });

  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await seedRelayAndReload(page);
  await openNetworkScreen(page);

  // Téléphone sans Internet : le navigateur le dit, et le serveur ne doit pas être tenté.
  await page.context().setOffline(true);
  try {
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
    await armButton(page).click();
    await expect(confirmButton(page)).toBeVisible();
    await confirmButton(page).click();

    // Phrase exacte demandée par Aziz.
    await expect(page.locator('.net-screen [role="status"]')).toHaveText(OFFLINE_REMINDER);
    await expect(page.locator('.net-screen .pro-sub')).toContainText('Socle clinique · une seule exception');
    await expect(page.locator('.net-socle .pro-chip')).toContainText('actif');
    await expect(page.locator('.net-socle')).toHaveClass(/is-cut/);
    await expect(armButton(page)).toBeVisible();
    await expect(confirmButton(page)).toBeHidden();
  } finally {
    await page.context().setOffline(false);
  }

  // L'oubli local est complet, et aucune tentative serveur n'est partie.
  const relais = await readRelay(page);
  expect(relais.familyKey).toBe('');
  expect(relais.config?.familyKey).toBe('');
  expect(relais.config?.supabaseUrl).toBe('');
  expect(relais.lastState).toBeNull();
  expect(relais.networkMode).toBe('clinic');
  expect(tentatives).toEqual([]);
});
