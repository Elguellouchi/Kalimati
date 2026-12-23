// lexique.spec.mjs — Lot 16 (L16-11) : lexique réel, formes en mode parent, statut de relecture,
// changement de langue et respect de « mouvement réduit ». Pas de rouge, pas de son d'échec.
import { test, expect } from '@playwright/test';
import { disableOfflineCache, HOME_TILE_TALK, SANS_CACHES } from './support.mjs';

// L'application du lexique réel écrit ~940 cartes : WebKit peut dépasser 45 s sur un PC lent.
test.describe.configure({ timeout: 90_000 });

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(3100);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}

async function openParentLexique(page) {
  await unlockParent(page);
  await page.locator('.space-btn').filter({ hasText: 'Progrès' }).click();
  await expect(page.locator('#lexique')).toBeVisible();
}

// Lot K (K3) : le bouton d'application est maintenant dans « Détails pour les pros »,
// fermé par défaut. Le contrôle et le libellé restent identiques.
async function openPros(page) {
  // Lot AL (A06-13) : « Appliquer le lexique » demande maintenant une confirmation avant d'ajouter des cartes.
  page.on('dialog', (dialog) => dialog.accept().catch(() => {}));
  const pros = page.locator('#lexique-pros');
  if (!(await pros.evaluate((element) => element.open))) {
    await page.locator('#lexique-pros > summary').click();
  }
  await expect(pros).toHaveJSProperty('open', true);
}

async function openTalkCategory(page, category) {
  if (!(await page.locator(HOME_TILE_TALK).isVisible())) {
    await page.locator('.space-btn').filter({ hasText: 'Accueil' }).click();
  }
  await page.locator(HOME_TILE_TALK).click();
  await page.locator(`.talk-cat[data-cat="${category}"]`).click();
}

test('1 — lexique réel : ~1 000 mots, aucun relu clinique, fonctions et changement de langue', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await openParentLexique(page);
  const number = async (selector) => Number((await page.locator(selector).textContent()).replace(/\D/g, ''));
  const total = await number('[data-stat="total"]');
  expect(total).toBeGreaterThanOrEqual(1000);
  expect(await number('[data-stat="status-relu-clinique"]')).toBe(0);
  expect(await number('[data-stat="status-brouillon"]')).toBe(total);
  for (const key of ['demande', 'social', 'question', 'non-classe']) {
    expect(await number(`[data-stat="fonction-${key}"]`)).toBeGreaterThan(0);
  }
  await expect(page.locator('#lexique')).not.toContainText('thérapie');

  // Changement de langue : le même écran lit le nom de la catégorie en darija (lettres arabes).
  const arabic = await page.evaluate(async () => {
    const { allCategories } = await import('/modules/lexique-rules.js');
    const { categoryName, setDarijaScript } = await import('/modules/languages.js');
    setDarijaScript('arabe');
    return categoryName(allCategories.find((category) => category.id === 'animaux'), 'dr');
  });
  expect(arabic).toContain('الحيوانات');
});

test('2 — formes darija : bouton et fiche en mode parent seulement, arabe de droite à gauche', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await openParentLexique(page);
  await openPros(page);
  await page.locator('#lexique-apply').click();
  await expect(page.locator('[data-stat="applied"]')).not.toHaveText('0', { timeout: 30_000 });

  await openTalkCategory(page, 'actions');
  const badge = page.locator('.forms-badge').first();
  await expect(badge).toBeVisible();
  await badge.click();
  const sheet = page.locator('.forms-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('span[dir="rtl"]').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  await page.waitForTimeout(1600);
  await page.locator('#lock').click();
  await expect(page.locator('body')).not.toHaveClass(/\bparent\b/);
  await expect(page.locator('.forms-badge')).toHaveCount(0);
});

test('3 — garde-fou : une catégorie de mots neufs reste invisible pour l’enfant', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await openParentLexique(page);
  await openPros(page);
  await page.locator('#lexique-apply').click();
  await expect(page.locator('[data-stat="applied"]')).not.toHaveText('0', { timeout: 30_000 });

  await page.waitForTimeout(1600);
  await page.locator('#lock').click();
  await expect(page.locator('body')).not.toHaveClass(/\bparent\b/);
  await openTalkCategory(page, 'animaux');
  await expect(page.locator('main .grid button.card[data-card-id]').filter({ visible: true })).toHaveCount(0);
});

test('4 — mouvement réduit : la fiche des formes s’ouvre sans animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await openParentLexique(page);
  await openPros(page);
  await page.locator('#lexique-apply').click();
  await expect(page.locator('[data-stat="applied"]')).not.toHaveText('0', { timeout: 30_000 });
  await openTalkCategory(page, 'actions');
  await page.locator('.forms-badge').first().click();
  const sheet = page.locator('.forms-sheet');
  await expect(sheet).toBeVisible();
  expect(await sheet.evaluate((element) => getComputedStyle(element).transitionDuration)).toBe('0s');
});
