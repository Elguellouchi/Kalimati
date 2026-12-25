// Le site en ligne : son numéro, et une phrase en darija lue en entier, du début à la fin.
import { test, expect } from '@playwright/test';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import { FILES } from '../site-files.mjs';
test.use({ serviceWorkers: 'allow' });
const md5 = (octets) => createHash('md5').update(octets).digest('hex');
test('en ligne — la version 11.11 est servie partout', async ({ page, request }) => {
  await page.goto('/');
  await expect(page.locator('meta[name="kalimati-version"]')).toHaveAttribute('content', 'v11.11');
  await expect(page.getByText(/Kalimati v11\.11/)).toBeVisible();
  expect(await (await request.get('/sw.js')).text()).toContain("CACHE_VERSION = 'v11-11'");
  for (const f of ['modules/cabinet-psy.js', 'modules/cabinet-ortho.js', 'modules/plan-famille.js', 'css/lot-am-espaces.css', 'modules/textes-ar-12.js', 'modules/ortho-sons.js', 'modules/compte-messages.js', 'modules/mot-entier.js']) expect((await request.get(`/${f}`)).status(), f).toBe(200);
});
test('en ligne — trois phrases en darija sont lues en entier', async ({ page }) => {
  await page.goto('/');
  const lues = await page.evaluate(async () => {
    const index = await (await fetch('voix/index.json')).json();
    const dits = Object.keys(index.dr).filter((id) => id.startsWith('dit-')).map((id) => `voix/dr/${id}.mp3`); const choix = [0, Math.floor(dits.length / 2), dits.length - 1].map((i) => dits[i]);
    const out = [];
    for (const f of choix) { const url = f; const a = new Audio(url); a.muted = true; const r = await new Promise((ok) => { a.onended = () => ok({ url, fin: a.currentTime, duree: a.duration }); a.onerror = () => ok({ url, erreur: a.error?.code }); a.play().catch((e) => ok({ url, erreur: e.name })); setTimeout(() => ok({ url, erreur: 'attente', fin: a.currentTime, duree: a.duration }), 20000); }); out.push(r); }
    return { total: dits.length, out };
  });
  console.log(JSON.stringify(lues));
  for (const r of lues.out) { expect(r.erreur, JSON.stringify(r)).toBeUndefined(); expect(Math.abs(r.fin - r.duree)).toBeLessThan(0.3); }
});

test('en ligne — le code, les styles et les textes servis sont, octet pour octet, ceux de la 11.11 essayée', async ({ request }, info) => {
  test.skip(info.project.name !== 'pixel-5-chromium', 'une seule fois suffit');
  test.setTimeout(300_000);
  const noms = [...FILES];
  for (const dossier of ['modules', 'css', 'contenu', 'icons', 'decouvrir', 'assets']) for (const e of await readdir(dossier, { recursive: true, withFileTypes: true })) if (e.isFile()) noms.push(`${e.parentPath || e.path}/${e.name}`);
  const sons = JSON.parse(await readFile('voix/index.json', 'utf8')); noms.push('voix/index.json');
  for (const l of ['fr', 'dr']) { const ids = Object.keys(sons[l]); for (let i = 0; i < ids.length; i += Math.ceil(ids.length / 25)) noms.push(`voix/${l}/${ids[i]}.mp3`); }
  const differents = []; let lus = 0; const file = [...noms];
  await Promise.all(Array.from({ length: 6 }, async () => { while (file.length) { const nom = file.shift(); const r = await request.get(`/${nom.split('/').map(encodeURIComponent).join('/')}`); lus += 1; const ici = await readFile(nom); if (r.status() !== 200 || md5(await r.body()) !== md5(/\.(m?js|css|html|json|svg|webmanifest|txt|csv)$/.test(nom) ? Buffer.from(ici.toString('utf8').replace(/\r\n/g, '\n')) : ici)) differents.push(`${nom} (${r.status()})`); } }));
  console.log(`FICHIERS EN LIGNE : ${lus} lus, ${differents.length} différents ${differents.slice(0, 10).join(', ')}`);
  expect(differents).toEqual([]);
});
test('en ligne — sans internet, la 11.11 s’ouvre encore et dit une phrase', async ({ page, context }, info) => {
  test.skip(info.project.name !== 'pixel-5-chromium', 'Safari simulé ne sait pas couper internet avec un cache');
  test.setTimeout(240_000);
  await page.goto('/');
  let avant = -1;
  await expect.poll(async () => { const n = await page.evaluate(async () => (await caches.has('kalimati-v11-11')) ? (await (await caches.open('kalimati-v11-11')).keys()).length : 0); const stable = n > 100 && n === avant; avant = n; return stable && await page.evaluate(() => Boolean(navigator.serviceWorker.controller)); }, { timeout: 180_000, intervals: [3000] }).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText(/Kalimati v11\.11/)).toBeVisible();
  await page.getByRole('button', { name: /^Parler/ }).first().click();
  await page.locator('main .grid button.card[data-card-id="c-base-je-veux"]').click();
  await page.locator('.talk-cat').filter({ hasText: 'Jouer' }).first().click();
  await page.locator('main .grid button.card').filter({ hasText: 'Trampoline' }).first().click();
  await expect(page.locator('#strip-cards .ligne')).toHaveText(['jouer au', 'trampoline']);
  console.log(`SANS INTERNET : ${avant} fichiers gardés, la phrase s'écrit.`);
  await context.setOffline(false);
});
