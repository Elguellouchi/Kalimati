// Lot P (v10.86) — « Des niveaux qui changent vraiment (moteur) ».
// Vérifie dans le vrai navigateur, en mode parent :
// 1. Le menu « Palier » montre les six débuts de palier exacts. Choisir 501 sur B.4
//    relance le jeu avec au moins 6 images (le niveau décide du nombre d'images).
// 2. Un jeu qui ne suit pas encore le niveau (C.1) garde ses étoiles mais remplace
//    les outils de saut par la phrase exacte.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, HOME_TILE_TALK } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(3100);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
  await expect(page.locator('#lock')).toHaveAttribute('aria-pressed', 'true');
}

async function openGoalFromProgress(page, goalId) {
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  const all = page.locator('.goal-filter[data-filter="all"]');
  await expect(all).toBeVisible();
  await all.click();
  const sectionName = goalId.startsWith('B.') ? 'B. Performance visuelle' : 'C. Langage réceptif';
  const section = page.locator('details.dash-section').filter({ hasText: sectionName });
  await expect(section).toBeVisible();
  if (await section.getAttribute('open') === null) await section.locator('summary').click();
  // Le numéro est comparé en entier : C.1 ne doit pas prendre la ligne C.10.
  const exactId = new RegExp(`^${goalId.replace('.', '\\.')}$`);
  const row = section.locator('.dash-row').filter({ has: page.locator('strong', { hasText: exactId }) });
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.locator('.exercise-body')).toBeVisible();
  await expect(page.locator('.level-bar')).toBeVisible();
}

test('Lot P — le menu Palier a 6 paliers et le niveau 501 donne au moins 6 images à B.4', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  await openGoalFromProgress(page, 'B.4');

  const select = page.locator('.level-bar select[aria-label="Paliers"]');
  await expect(select).toBeVisible();
  const options = await select.locator('option').evaluateAll((els) => els
    .filter((el) => el.value !== '')
    .map((el) => ({ value: el.value, label: el.textContent.trim() })));
  expect(options).toEqual([
    { value: '1', label: '1 · Initiation' },
    { value: '51', label: '51 · Exploration' },
    { value: '151', label: '151 · Consolidation' },
    { value: '301', label: '301 · Discrimination fine' },
    { value: '501', label: '501 · Généralisation avancée' },
    { value: '751', label: '751 · Maîtrise' },
  ]);
  await expect(page.locator('.level-bar button', { hasText: '◀ Palier précédent' })).toBeVisible();
  await expect(page.locator('.level-bar button', { hasText: 'Palier suivant ▶' })).toBeVisible();
  await expect(page.locator('.level-bar input[aria-label="Aller au niveau"]')).toBeVisible();

  // Choisir le palier 501 : le jeu B.4 est relancé et le plateau montre au moins 6 images.
  await select.selectOption('501');
  await expect(page.locator('.level-badge')).toContainText('Niveau 501');
  await expect.poll(() => page.locator('.exercise-body .choices .choice').count()).toBeGreaterThanOrEqual(6);
  // Les cibles tactiles restent grandes (au moins 96 px de côté utile).
  const sizes = await page.locator('.exercise-body .choices .choice').evaluateAll((els) => els.map((el) => {
    const r = el.getBoundingClientRect();
    return { w: r.width, h: r.height };
  }));
  for (const s of sizes) {
    expect(s.w).toBeGreaterThanOrEqual(96);
    expect(s.h).toBeGreaterThanOrEqual(96);
  }
});

test('Lot P — un jeu hors liste (C.1) dit clairement qu’il ne suit pas encore le niveau', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  await openGoalFromProgress(page, 'C.1');

  const bar = page.locator('.level-bar');
  await expect(bar.locator('.level-not-following')).toHaveText('Ce jeu ne change pas encore avec le niveau.');
  await expect(bar.locator('.level-stars')).toBeVisible();
  await expect(bar.locator('select[aria-label="Paliers"]')).toHaveCount(0);
  await expect(bar.locator('input[aria-label="Aller au niveau"]')).toHaveCount(0);
  await expect(bar.getByRole('button', { name: '◀ Palier précédent', exact: true })).toHaveCount(0);
  await expect(bar.getByRole('button', { name: 'Palier suivant ▶', exact: true })).toHaveCount(0);
});
