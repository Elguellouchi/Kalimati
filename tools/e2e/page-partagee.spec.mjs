// 11.19 (retour d'une orthophoniste, 30/12/2026) : la page de l'Espace orthophoniste, partagée depuis l'application Android, puis ouverte seule.
// La vraie application, un enfant inventé, un faux partage de téléphone. Avant : le fichier se lisait de gauche à droite et mélangeait deux arabes.
import { test, expect } from '@playwright/test';
import { semerEspaces } from './graine-espaces.mjs';
import { HOME_TILE_TALK, openTalkGrid, SANS_CACHES, disableOfflineCache, unlockParent } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
  await page.addInitScript(() => {
    window.appels = [];
    window.Capacitor = {
      isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: (nom) => ['Filesystem', 'Share'].includes(nom),
      nativePromise: async (nom, action, options) => { window.appels.push({ nom, action, ...options }); return action === 'writeFile' ? { uri: `file:///cache/${options.path}` } : {}; },
    };
  });
});

const DARIJA = /درّي|ديال|كايناش|مازال|بلا مساعدة|فالأول|هاد |اللي /;

test('11.19 — la page partagée en darija se lit de droite à gauche, avec un seul arabe, et tient sur un petit téléphone', async ({ page }) => {
  await openTalkGrid(page);
  await page.evaluate(semerEspaces, { motDeLaFamille: 'دبدوب' });
  await page.evaluate(async () => { const db = await import(new URL('db.js', location.href).href); await db.setSetting('lang', 'dr'); });
  await page.reload(); await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  await unlockParent(page);
  await page.evaluate(async () => {
    const charger = (p) => import(new URL(p, location.href).href);
    const [db, { buildFollowupCard }, { normalizeFollowup }] = await Promise.all([charger('db.js'), charger('modules/followup.js'), charger('modules/followup-schema.js')]);
    const card = normalizeFollowup({ ...JSON.parse(JSON.stringify(await buildFollowupCard({ pour: 'deux' }))), code: 'KALI-7Q4M' });
    await db.putFollowup({ code: card.code, label: '', emoji: '🦊', createdDay: card.day, updatedDay: card.day, snapshots: [card] });
  });
  await page.locator('#spaces [data-space="home"]').click();
  await expect(page.locator('.period-home-card')).toBeVisible();
  await page.locator('.home-therapist').click();
  await page.locator('.cab-patient').click();
  await page.locator('.esp-bascule-btn[data-espace="ortho"]').click();
  await expect.poll(() => page.locator('.screen.cabinet').evaluate((box) => box.textContent)).not.toMatch(DARIJA);
  await page.evaluate(() => window.appels.splice(0));
  await page.locator('.esp-imprimer').click();
  await expect.poll(() => page.evaluate(() => window.appels.at(-1)?.action)).toBe('share');
  const [fichier, envoi] = await page.evaluate(() => window.appels.slice(-2));
  expect(envoi.title).toBe('فضاء أخصائي النطق · KALI-7Q4M');
  const feuille = Buffer.from(fichier.data, 'base64').toString('utf8');
  expect(feuille).toMatch(/<html lang="ar-MA" dir="rtl">/);

  const seule = await page.context().newPage();
  await seule.setViewportSize({ width: 360, height: 740 });
  await seule.setContent(feuille);
  expect(await seule.evaluate(() => getComputedStyle(document.body).direction)).toBe('rtl');
  expect(await seule.locator('body').innerText()).not.toMatch(DARIJA);
  // Le nom de la ligne est à droite, les nombres à sa gauche ; le titre commence à droite ; rien ne dépasse de l'écran.
  const table = await seule.locator('table').first().evaluate((t) => { const [nom, nombre] = [...t.rows[1].cells].map((c) => c.getBoundingClientRect()); return { nom: nom.left, nombre: nombre.left, large: t.getBoundingClientRect() }; });
  expect(table.nom).toBeGreaterThan(table.nombre);
  const titre = await seule.locator('h1').evaluate((el) => { const r = document.createRange(); r.selectNodeContents(el); const [a, b] = [r.getBoundingClientRect(), el.getBoundingClientRect()]; return { aDroite: b.right - a.right, aGauche: a.left - b.left }; });
  expect(titre.aDroite).toBeLessThan(titre.aGauche);
  expect(await seule.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  await seule.close();
});
