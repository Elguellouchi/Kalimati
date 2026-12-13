// tools/e2e/lot-n5.spec.mjs — Lot N5 : effacement du relais serveur depuis l'écran Réseau.
// Ce scénario ouvre Progrès, puis l'écran Réseau, arme l'effacement, confirme, et vérifie :
// - qu'un seul toucher n'efface jamais rien ;
// - que « Annuler » désarme sans rien toucher ;
// - qu'après confirmation le téléphone revient au Socle clinique, sans requête réseau ;
// - que les données de l'enfant (cartes) restent intactes.
// Le marqueur FAMILY_KEY_MARKER ne doit apparaître ni dans le stockage restant, ni dans une URL.
// Aucune fixture réseau n'est installée : si l'écran osait appeler le serveur, la requête sortirait.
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
      supabaseUrl: 'https://relais-n5.invalid',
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
  await expect(page.getByText(/Encore un toucher et ce téléphone oublie la clé familiale/)).toBeVisible();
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

test('Lot N5 — le second toucher efface le relais, revient au Socle clinique, sans réseau', async ({ page }) => {
  const external = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes(FAMILY_KEY_MARKER)) external.push(`marqueur:${url}`);
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'data:' || parsed.protocol === 'blob:') return;
      const local = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost' || parsed.hostname === '::1';
      if (!local) external.push(url);
    } catch { /* URL illisible : ignorée */ }
  });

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

  // Retour visible au Socle clinique, avec un message doux (jamais de rouge).
  await expect(page.locator('.net-screen [role="status"]')).toContainText('Relais effacé de ce téléphone');
  await expect(page.locator('.net-screen .pro-sub')).toContainText('Socle clinique · aucune requête réseau');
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

  // Aucune requête n'est sortie du téléphone pendant l'effacement.
  expect(external).toEqual([]);
});
