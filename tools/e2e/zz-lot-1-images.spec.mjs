// Contrôle (jamais à fusionner) : deux images prises sur le site, taille de l'iPhone d'Aziz, appareil vide.
import { BASE } from './zz-adresse.mjs'; import fs from 'node:fs';
import { test, expect } from '@playwright/test';
import { HOME_TILE_TALK } from './support.mjs';
test('images : Parler avec « Je veux », et un ancien lien d’équipe', async ({ browser, browserName }) => {
  test.skip(browserName !== 'webkit'); fs.mkdirSync('/tmp/images', { recursive: true }); const { host } = new URL(BASE);
  const contexte = await browser.newContext({ viewport: { width: 402, height: 874 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, baseURL: BASE, reducedMotion: 'reduce', locale: 'fr-FR' });
  await contexte.route((u) => u.host !== host && /^https?:$/.test(u.protocol), (r) => r.abort());
  const page = await contexte.newPage(); await page.goto('/'); await expect(page.locator(HOME_TILE_TALK)).toBeVisible({ timeout: 90_000 });
  expect(await page.evaluate(() => document.querySelector('meta[name="kalimati-version"]').content)).toBe(process.env.ZZ_NEUVE);
  await page.waitForTimeout(1500); await page.screenshot({ path: '/tmp/images/1-accueil.png' });
  await page.locator(HOME_TILE_TALK).dispatchEvent('click'); await page.locator('main .grid button.card[data-card-id="c-base-je-veux"]').first().click(); await expect(page.locator('#strip-cards button.card')).toHaveCount(1); await page.waitForTimeout(2500);
  await page.screenshot({ path: '/tmp/images/2-parler-je-veux.png' });
  await page.goto('/?team=KALI-7Q4M-ORT-X9B4'); await page.waitForTimeout(6000); await page.screenshot({ path: '/tmp/images/3-ancien-lien-equipe.png' });
  console.log('LIGNE images prises, version', await page.evaluate(() => document.querySelector('meta[name="kalimati-version"]').content)); await contexte.close();
});
