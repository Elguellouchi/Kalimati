// Photos des écrans d'adulte, cadenas ouvert : l'en-tête, le menu et l'onglet allumé, pour dessiner dans le même style.
import { test, expect } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'photos');
const TALK = '.home-grid .tile-talk';
async function start(page, lang) {
  await page.goto('/');
  await expect(page.locator(TALK)).toBeVisible();
  await page.evaluate(async (l) => {
    const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', l);
    const p = await import(new URL('modules/profile-data.js', location.href).href); p.writeUsageProfile('ortho');
  }, lang);
  await page.reload();
  await expect(page.locator(TALK)).toBeVisible();
  await page.waitForTimeout(400);
  await page.locator('#lock').focus(); await page.keyboard.down('Space'); await page.waitForTimeout(3100); await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}
async function shot(page, info, lang, name) {
  const dir = path.join(OUT, info.project.name, lang); mkdirSync(dir, { recursive: true });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(dir, `${name}.png`), animations: 'disabled' });
  const boxes = await page.evaluate(() => [...document.querySelectorAll('button, h1, h2, h3, p, main, header, nav')].filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return [e.tagName, e.className, Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height), (e.innerText || '').slice(0, 80).replace(/\n/g, ' ')].join(' | '); }));
  writeFileSync(path.join(dir, `${name}.txt`), boxes.join('\n'));
}
for (const lang of ['fr', 'dr']) {
  test(`${lang} adulte`, async ({ page }, info) => {
    await start(page, lang);
    await page.locator('#spaces [data-space="home"]').click(); await shot(page, info, lang, '60-accueil-ouvert');
    await page.locator('#spaces [data-space="session"]').click(); await shot(page, info, lang, '61-jeux-ouvert');
    await page.locator('#spaces button').last().click(); await shot(page, info, lang, '62-progres-ouvert');
    await page.locator('#spaces [data-space="home"]').click(); await page.locator('.home-therapist').click();
    await expect(page.locator('.screen.cabinet')).toBeVisible(); await shot(page, info, lang, '63-cabinet');
  });
}
