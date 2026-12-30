// Lot 14 (L14-07) : dans un vrai navigateur — accueil guidé en 3 étapes, « Imprimer mes réglages » (PDF),
// lien de partage et import comme NOUVELLE grille. Aucun rouge, aucun son d'échec,
// mouvement réduit respecté. Tout reste sur le téléphone.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { decodeShare, shareCodeFromHash } from '../../modules/share-link.js';
import { estRouge, HOME_TILE_TALK, openTalkGrid, unlockParent } from './support.mjs';

async function openParentBar(page) {
  const toggle = page.locator('#pb-toggle');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await expect(page.locator('#setting-sheet-btn')).toBeVisible();
}

const realCards = (page) => page.locator('main .grid button.card[data-card-id]').filter({ visible: true });

test('L14-07 a — premier lancement : langue, 1 à 3 mots, grille prête', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');

  await expect(page.locator('.onboarding-callout')).toBeVisible();
  await expect(page.locator('.onboarding-tagline')).toContainText('premier mot ce soir');
  // Lot L (L6-e) : la promesse est dite en clair, sans jargon (« Aucune donnée » était
  // la formule du lot 14). Le contrôle reste le même : la promesse exacte est affichée.
  await expect(page.locator('.onboarding-privacy')).toContainText('Les photos et la voix de votre enfant restent dans ce téléphone. Sans compte.');
  await page.locator('.onboarding-start').click();

  await expect(page.locator('.screen.onboarding')).toHaveAttribute('data-step', '1');
  await page.locator('[data-onb-lang="fr"]').click();

  await expect(page.locator('.screen.onboarding')).toHaveAttribute('data-step', '2');
  const words = page.locator('[data-onb-word]');
  await expect(words).toHaveCount(6);
  await words.nth(0).click();
  await words.nth(1).click();
  await words.nth(2).click();
  await expect(words.nth(0)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.onboarding-count')).toContainText('3');
  await page.locator('#onb-next').click();

  await expect(page.locator('.screen.onboarding')).toHaveAttribute('data-step', '3');
  await expect(page.locator('.onboarding-chosen')).toContainText('Maman');
  await page.locator('#onb-finish').click();

  await expect(page.locator('.talk-cat', { hasText: 'Mes premiers mots' })).toBeVisible();
  await page.locator('.talk-cat', { hasText: 'Mes premiers mots' }).click();
  await expect(realCards(page)).toHaveCount(3);
  const labels = await realCards(page).evaluateAll((elements) => elements.map((element) => element.textContent.trim()));
  expect(labels.join(' ')).toContain('Maman');
  expect(labels.join(' ')).toContain('Manger');
  expect(labels.join(' ')).toContain('Boire');

  const saved = await page.evaluate(async () => (await (await import('/db.js')).getSetting('onboardingDone')));
  expect(saved).toBe(true);
  const color = await page.locator('body').evaluate((element) => getComputedStyle(element).color);
  expect(estRouge(color), color).toBe(false);

  // La proposition ne revient pas une fois la grille faite.
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('.onboarding-callout')).toHaveCount(0);
});

test('L14-07 b — « Imprimer mes réglages » : un vrai PDF A4, fabriqué sans réseau', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openTalkGrid(page);
  await unlockParent(page);
  await openParentBar(page);

  // Lot AL (T03) : « sans réseau » est vérifié : aucune demande ne part vers un autre serveur que celui de l'application.
  const dehors = [];
  const origine = new URL(page.url()).origin;
  page.on('request', (request) => { if (/^https?:/.test(request.url()) && new URL(request.url()).origin !== origine) dehors.push(request.url()); });
  const pending = page.waitForEvent('download');
  await page.locator('#setting-sheet-btn').click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const text = readFileSync(await download.path()).toString('latin1');
  expect(text.startsWith('%PDF-')).toBe(true);
  expect(download.suggestedFilename()).toMatch(/^kalimati-reglages-/); // lot 1 (1.c) : ne ressemble plus à la fiche du thérapeute
  expect(text).toContain('Mes réglages Kalimati');
  expect(text).toContain('ne contient pas de progrès');
  expect(text).toContain('Date :');
  expect(text).toContain('Langue : Français');
  expect(text).toContain('Taille des cases');
  expect(text).toContain('Mode étude');
  // Le PDF ramène la ponctuation typographique à un caractère simple (WinAnsi).
  expect(text).toContain("Aucune donnée de l'enfant n'a été envoyée");
  const resultat = page.locator('#setting-sheet-status'); // lot 1 (1.c) : sous son bouton, plus dans « Partage »
  await expect(resultat).toContainText(download.suggestedFilename());
  await expect(resultat).toContainText('Vérifiez qu’il est bien là');
  expect(dehors, 'aucune demande hors de l’application').toEqual([]);
  const color = await resultat.evaluate((element) => getComputedStyle(element).color);
  expect(estRouge(color), color).toBe(false);
});

test('L14-07 c — lien de partage : structure seule, import en nouvelle grille', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openTalkGrid(page);
  await unlockParent(page);
  await openParentBar(page);

  const before = await page.evaluate(async () => (await (await import('/db.js')).getAllCards()).length);
  await page.locator('#share-grid-btn').click();
  await expect(page.locator('#share-link-box')).toBeVisible();
  const link = await page.locator('#share-link-out').inputValue();
  // Lot AL (A18-01) : le lien ouvre l'adresse où l'application tourne, jamais une adresse qui n'est pas à Kalimati.
  expect(link.startsWith(`${new URL('/', page.url()).href}#grille=`)).toBe(true);
  const code = shareCodeFromHash(link.slice(link.indexOf('#')));
  expect(code.length).toBeGreaterThan(0);
  const structure = decodeShare(code);
  expect(Object.keys(structure)).toEqual(['v', 'cols', 'buttons']);
  expect(structure.buttons.length).toBeGreaterThanOrEqual(3);
  const raw = JSON.stringify(structure);
  for (const secret of ['photo', 'video', 'audio', 'sayFr', 'sayAr', 'data:', 'base64', 'journal', 'profile']) {
    expect(raw).not.toContain(secret);
  }
  await expect(page.locator('#share-status')).toContainText('Lien prêt');
  const statusColor = await page.locator('#share-status').evaluate((element) => getComputedStyle(element).color);
  expect(estRouge(statusColor), statusColor).toBe(false);

  const dialogs = [];
  page.on('dialog', async (dialog) => { dialogs.push(dialog.message()); await dialog.accept(); });
  // Comme un vrai lien reçu : la page se recharge entièrement avec le fragment #grille=….
  await page.goto('about:blank');
  await page.goto(`/#grille=${code}`);
  // Lot AL (A18-13) : mode parent fermé, l'enfant ne peut pas accepter. La grille attend l'adulte.
  await expect(page.locator('.session-announce')).toContainText('Une grille partagée vous attend');
  expect(dialogs).toEqual([]);
  expect(page.url()).toContain('grille=');
  await unlockParent(page);
  await expect.poll(() => dialogs.length, { timeout: 10_000 }).toBe(1);
  expect(dialogs[0]).toContain('nouvelle grille');
  await expect(page.locator('.talk-cat', { hasText: 'Grille partagée' })).toBeVisible();
  await page.locator('.talk-cat', { hasText: 'Grille partagée' }).click();
  await expect(realCards(page)).toHaveCount(structure.buttons.length);

  const after = await page.evaluate(async () => (await (await import('/db.js')).getAllCards()).length);
  expect(after).toBe(before + structure.buttons.length);
  await expect(page.locator('.talk-cat[data-cat="manger"]')).toBeVisible();
  expect(page.url()).not.toContain('grille=');
  const bodyColor = await page.locator('body').evaluate((element) => getComputedStyle(element).color);
  expect(estRouge(bodyColor), bodyColor).toBe(false);
  await expect(page.locator('body')).not.toHaveClass(/\bis-fatal\b/); // écran « Kalimati n'a pas pu s'ouvrir »

  // La grille importée revient au démarrage suivant.
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).click();
  await expect(page.locator('.talk-cat', { hasText: 'Grille partagée' })).toBeVisible();
  await page.locator('.talk-cat', { hasText: 'Grille partagée' }).click();
  await expect(realCards(page)).toHaveCount(structure.buttons.length);
});
