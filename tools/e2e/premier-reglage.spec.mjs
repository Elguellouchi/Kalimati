// Lot 14 (L14-07) : dans un vrai navigateur — accueil guidé en 3 étapes, fiche de réglage PDF,
// lien de partage et import comme NOUVELLE grille. Aucun rouge, aucun son d'échec,
// mouvement réduit respecté. Tout reste sur le téléphone.
import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { decodeShare, shareCodeFromHash } from '../../modules/share-link.js';
import { HOME_TILE_TALK, openTalkGrid } from './support.mjs';

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(3100);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}

async function openParentBar(page) {
  const toggle = page.locator('#pb-toggle');
  if (await toggle.getAttribute('aria-expanded') !== 'true') await toggle.click();
  await expect(page.locator('#setting-sheet-btn')).toBeVisible();
}

const RED = /rgb\(\s*2[0-5]\d,\s*[0-9]{1,2},\s*[0-9]{1,2}\s*\)/;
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
  expect(color).not.toMatch(RED);

  // La proposition ne revient pas une fois la grille faite.
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('.onboarding-callout')).toHaveCount(0);
});

test('L14-07 b — fiche de réglage : un vrai PDF A4, fabriqué sans réseau', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openTalkGrid(page);
  await unlockParent(page);
  await openParentBar(page);

  const pending = page.waitForEvent('download');
  await page.locator('#setting-sheet-btn').click();
  const download = await pending;
  expect(download.suggestedFilename()).toMatch(/\.pdf$/);
  const text = readFileSync(await download.path()).toString('latin1');
  expect(text.startsWith('%PDF-')).toBe(true);
  expect(text).toContain('Fiche de réglage');
  expect(text).toContain('Date :');
  expect(text).toContain('Langue : Français');
  expect(text).toContain('Taille des cases');
  expect(text).toContain('Mode étude');
  // Le PDF ramène la ponctuation typographique à un caractère simple (WinAnsi).
  expect(text).toContain("Aucune donnée de l'enfant n'a été envoyée");
  await expect(page.locator('#share-status')).toContainText('Fiche prête');
  const color = await page.locator('#share-status').evaluate((element) => getComputedStyle(element).color);
  expect(color).not.toMatch(RED);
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
  expect(statusColor).not.toMatch(RED);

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
  expect(bodyColor).not.toMatch(RED);
  await expect(page.locator('body')).not.toHaveClass(/\berror\b/);

  // La grille importée revient au démarrage suivant.
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.locator(HOME_TILE_TALK).click();
  await expect(page.locator('.talk-cat', { hasText: 'Grille partagée' })).toBeVisible();
  await page.locator('.talk-cat', { hasText: 'Grille partagée' }).click();
  await expect(realCards(page)).toHaveCount(structure.buttons.length);
});
