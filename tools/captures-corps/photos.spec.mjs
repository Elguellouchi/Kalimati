import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'photos');
const TALK = '.home-grid .tile-talk';
async function start(page, lang) {
  const now = new Date();
  await page.clock.setSystemTime(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 10, 0, 0)));
  await page.goto('/');
  await expect(page.locator(TALK)).toBeVisible();
  await page.evaluate(async (l) => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', l); await db.setSetting('lotADemosSeen', { 'B.1': true, 'C.2': true, 'L.3': true, 'C.1': true }); }, lang);
  await page.reload();
  await expect(page.locator(TALK)).toBeVisible();
}
async function unlock(page) {
  await page.locator('#lock').focus(); await page.keyboard.down('Space'); await page.waitForTimeout(3100); await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}
async function shot(page, info, lang, name) {
  const dir = path.join(OUT, info.project.name, lang); mkdirSync(dir, { recursive: true });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(dir, `${name}.png`), animations: 'disabled' });
  const boxes = await page.evaluate(() => [...document.querySelectorAll('button, h1, h2, h3, p, .visual, .choices, .rating, main, header, nav')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return [e.tagName, e.className, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), s.fontSize, s.fontWeight, s.color, s.backgroundColor, s.borderTopColor, s.borderTopWidth, s.borderTopLeftRadius, (e.innerText || '').slice(0, 60)].join(' | '); }));
  writeFileSync(path.join(dir, `${name}.txt`), boxes.join('\n'));
}
async function openGoal(page, lang, id) {
  const titre = await page.evaluate(async ([g, l]) => { const goals = await import(new URL('modules/goals.js', location.href).href); const i = await import(new URL('modules/section-i18n.js', location.href).href); return i.goalTitle(goals.goalById(g), l); }, [id, lang]);
  await page.locator('#spaces [data-space="session"]').click();
  const n = await page.locator('.kid-groups .kid-tile').count();
  for (let k = 0; k < n; k += 1) {
    await page.locator('.kid-groups .kid-tile').nth(k).click();
    await page.waitForTimeout(250);
    const row = page.locator('.goal-row.kid-goal').filter({ has: page.getByText(titre, { exact: true }) });
    if (await row.count()) { await row.first().click(); return true; }
    await page.locator('#spaces [data-space="session"]').click();
    await page.waitForTimeout(150);
  }
  return false;
}
for (const lang of ['fr', 'dr']) {
  test(`${lang} accueil et jeux`, async ({ page }, info) => {
    await start(page, lang); await shot(page, info, lang, '01-accueil');
    await page.locator('#spaces [data-space="session"]').click(); await shot(page, info, lang, '02-jeux');
    await page.locator('.kid-groups .kid-tile').nth(4).click(); await shot(page, info, lang, '03-avec-les-autres');
  });
  test(`${lang} jeu B.1`, async ({ page }, info) => {
    await start(page, lang); expect(await openGoal(page, lang, 'B.1')).toBe(true);
    await shot(page, info, lang, '10-jeu-question');
    await page.waitForTimeout(6500); await shot(page, info, lang, '11-jeu-aide');
    const bons = page.locator('.choices button.choice');
    const nb = await bons.count();
    for (let i = 0; i < nb; i += 1) { const c = await bons.nth(i).getAttribute('class').catch(() => ''); if (/hint/.test(c || '')) { await bons.nth(i).click(); break; } }
    await page.waitForTimeout(250); await shot(page, info, lang, '12-jeu-reussi');
  });
  test(`${lang} jeu C.2 erreur`, async ({ page }, info) => {
    await start(page, lang); expect(await openGoal(page, lang, 'C.2')).toBe(true);
    await shot(page, info, lang, '20-fonction');
    await page.locator('.choices button.choice').first().click(); await page.waitForTimeout(400); await shot(page, info, lang, '21-apres-un-toucher');
  });
  test(`${lang} a qui le tour`, async ({ page }, info) => {
    await start(page, lang); expect(await openGoal(page, lang, 'L.3')).toBe(true); await shot(page, info, lang, '30-a-qui-le-tour');
  });
  test(`${lang} consigne adulte`, async ({ page }, info) => {
    await start(page, lang); await unlock(page); expect(await openGoal(page, lang, 'C.1')).toBe(true); await shot(page, info, lang, '40-consigne-parent');
    await page.evaluate(() => document.querySelector('.rating')?.scrollIntoView({ block: 'center' })); await shot(page, info, lang, '41-consigne-boutons');
  });
  test(`${lang} ou j ai mal`, async ({ page }, info) => {
    await start(page, lang);
    await page.evaluate(async (l) => { const m = await import(new URL('modules/clinique.js', location.href).href); const db = await import(new URL('db.js', location.href).href); const node = await m.clinicHome({ lang: l, cards: await db.getAllCards(), parent: false, onlyReviewed: false }); const main = document.querySelector('main'); main.replaceChildren(node); }, lang);
    await page.waitForTimeout(500); await shot(page, info, lang, '50-ateliers');
    await page.locator('.clinic-tile').nth(5).click(); await shot(page, info, lang, '51-ou-j-ai-mal');
    await page.locator('.clinic-card').nth(1).click(); await shot(page, info, lang, '52-combien');
    await page.locator('.clinic-face').nth(2).click(); await shot(page, info, lang, '53-dit');
  });
}
