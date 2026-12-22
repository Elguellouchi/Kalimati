// Lot N2 — défilement automatique pour contacteurs.
// Un contacteur : Espace choisit l'image entourée. Deux contacteurs : Espace avance, Entrée choisit.
// Ces tests pilotent le vrai clavier de la page : aucun bouchon, aucune API de test ajoutée au produit.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, HOME_TILE_TALK, stripCards, visibleCards } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

const SCAN_SETTING = 'switchScan';

async function start(page) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
}

async function setScan(page, settings) {
  await page.evaluate(async ([key, value]) => {
    const db = await import(new URL('db.js', location.href).href);
    await db.setSetting(key, value);
  }, [SCAN_SETTING, settings]);
  await page.reload();
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
}

async function openTalk(page) {
  await page.locator(HOME_TILE_TALK).dispatchEvent('click');
  await expect(visibleCards(page).first()).toBeVisible({ timeout: 5000 });
}

const focusedCardId = (page) => page.locator('.scan-focus').first().getAttribute('data-card-id');

test('N2-a : sans réglage, aucun anneau et le clavier ne choisit pas', async ({ page }) => {
  await start(page);
  await openTalk(page);
  await expect(page.locator('.scan-focus')).toHaveCount(0);
  await page.keyboard.press('Space');
  await page.waitForTimeout(300);
  await expect(stripCards(page)).toHaveCount(0);
});

test('N2-b : un contacteur, Espace choisit l’image entourée', async ({ page }) => {
  await start(page);
  await setScan(page, { enabled: true, switches: 1, delayMs: 5000, sound: false });
  await openTalk(page);

  // L'anneau se pose sur une carte de la grille, une seule à la fois.
  await expect(page.locator('.scan-focus')).toHaveCount(1, { timeout: 5000 });
  await expect(page.locator('[data-scan-scope="talk"] .scan-focus')).toHaveCount(1);
  const target = await focusedCardId(page);
  expect(target).toBeTruthy();

  // L'anneau est un vrai contour visible, pas un clignotement.
  const outline = await page.locator('.scan-focus').first().evaluate((el) => {
    const style = window.getComputedStyle(el);
    return { width: style.outlineWidth, styleName: style.outlineStyle, animation: style.animationName };
  });
  expect(outline.styleName).toBe('solid');
  expect(outline.width).toBe('3px');
  expect(outline.animation === 'none' || outline.animation === '').toBe(true);

  // Un appui choisit : la carte entourée arrive dans la phrase.
  await page.keyboard.press('Space');
  await expect(stripCards(page)).toHaveCount(1);
  await expect(stripCards(page).first()).toHaveAttribute('data-card-id', target);
});

test('N2-c : deux contacteurs, Espace avance puis Entrée choisit', async ({ page }) => {
  await start(page);
  await setScan(page, { enabled: true, switches: 2, delayMs: 5000, sound: false });
  await openTalk(page);

  await expect(page.locator('.scan-focus')).toHaveCount(1, { timeout: 5000 });
  await page.waitForTimeout(250); // l'anneau se replace une fois (80 ms) après l'ouverture de l'écran
  const first = await focusedCardId(page);
  expect(first).toBeTruthy();

  // Espace avance d'une cible, sans rien poser dans la phrase.
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  const second = await focusedCardId(page);
  expect(second).not.toBe(first);
  await expect(stripCards(page)).toHaveCount(0);

  // Encore un pas, puis Entrée choisit la cible entourée.
  await page.keyboard.press('Space');
  await page.waitForTimeout(150);
  const third = await focusedCardId(page);
  expect(third).not.toBe(second);
  await page.keyboard.press('Enter');
  await expect(stripCards(page)).toHaveCount(1);
  await expect(stripCards(page).first()).toHaveAttribute('data-card-id', third);
});
