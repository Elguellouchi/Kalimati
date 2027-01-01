// 01/01/2027, défauts n° 52 et 53 : le carnet (toucher une raison la garde, « Je ne sais pas » la vide), et C.3 et Q.1 avec et sans internet. Enfant inventé.
import { mkdirSync, appendFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { unlockParent } from '../e2e/support.mjs';
const V = process.env.VERSION_PHOTO || 'apres'; const D = process.env.DOSSIER_PHOTOS || '/tmp/out';
test.use({ serviceWorkers: 'block' });
const LANGUES = [['fr', { lang: 'fr' }], ['dr', { lang: 'dr', darijaScript: 'arabe' }], ['dl', { lang: 'dr', darijaScript: 'latin' }]];
for (const [l, reglages] of LANGUES) {
  const ici = (info) => { const d = `${D}/${V}/${info.project.name}-${l}`; mkdirSync(d, { recursive: true }); return d; };
  const noter = (info, mot) => appendFileSync(`${ici(info)}/journal.txt`, `${mot}\n`);
  const photo = async (page, info, nom) => { await page.waitForTimeout(400); await page.screenshot({ path: `${ici(info)}/${nom}.png` }); noter(info, `photo ${nom}`); };
  const ouvrir = async (page, info, { adulte }) => {
    page.on('pageerror', (e) => noter(info, `ERREUR DE PAGE ${e.message}`));
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => !globalThis.__coupe }); globalThis.__telephone = []; const s = globalThis.speechSynthesis; if (s) { const vrai = s.speak.bind(s); s.speak = (u) => { globalThis.__telephone.push(u.text); vrai(u); }; } });
    await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(async (r) => { const db = await import('/db.js'); for (const [k, v] of Object.entries(r)) await db.setSetting(k, v); }, reglages);
    await page.reload(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 }); await page.waitForTimeout(800); if (adulte) await unlockParent(page);
  };
  const un = (nom, options, fn) => test(`${nom} ${l}`, async ({ page }, info) => { await ouvrir(page, info, options); await fn(page, info); });
  // ---------- Le carnet ----------
  const puce = (page, t) => { const x = page.locator('.abc-chip').filter({ hasText: t }); return t === '🗣️' ? x.nth(1) : x.first(); }; // « 🗣️ Orthophoniste » est avant « 🗣️ Cris »
  const poser = async (page, ...liste) => { for (const t of liste) { await puce(page, t).click(); await page.waitForTimeout(750); } };
  const raisons = async (page, info, nom) => {
    const s = puce(page, /^S · /); const boite = s.locator('xpath=..');
    noter(info, `${nom} : boutons [${(await boite.locator('button').allTextContents()).join(' | ')}] ; allumé [${(await boite.locator('button.on').allTextContents()).join(' | ')}] ; phrase « ${await s.evaluate((el) => el.parentElement.previousElementSibling.textContent)} »`);
    await s.evaluate((el) => el.parentElement.scrollIntoView({ block: 'center' })); await photo(page, info, nom);
  };
  const ouvrirCarnet = async (page) => { await page.evaluate(async () => { const abc = await import('/modules/ex-abc.js'); const z = document.querySelector('#view') || document.querySelector('main'); z.replaceChildren(await abc.abcScreen({ back() {} })); }); await page.waitForTimeout(900); };
  const saitPas = async (page) => { const b = puce(page, /^S · /).locator('xpath=..').locator('button').nth(4); if (await b.count()) { await b.click(); await page.waitForTimeout(700); return true; } return false; };
  un('carnet', { adulte: true }, async (page, info) => {
    await ouvrirCarnet(page); await poser(page, '🗣️', '💬'); await raisons(page, info, '201-proposee');
    await poser(page, /^A · /); await raisons(page, info, '202-raison-touchee'); await poser(page, /^A · /); await raisons(page, info, '202b-touchee-encore');
    noter(info, `« Je ne sais pas » : ${await saitPas(page) ? 'là' : 'absent'}`); await raisons(page, info, '203-je-ne-sais-pas');
    await ouvrirCarnet(page); await poser(page, '🤕', '🗣️', '💬'); await raisons(page, info, '204-douleur'); await saitPas(page); await raisons(page, info, '205-douleur-je-ne-sais-pas');
    const larges = await page.evaluate(() => [...document.querySelectorAll('.abc-chip')].filter((b) => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth + 1).map((b) => b.textContent)); noter(info, `boutons coupés ou hors de l’écran : ${larges.length} ${larges.join(' | ')}`);
  });
  // ---------- Les jeux ----------
  const jeu = async (page, id) => {
    await page.evaluate(async (g) => (await import('/modules/widgets.js')).markGameDemoSeen(g, { persist: false }), id).catch(() => {});
    await page.locator('#spaces [data-space="session"]').dispatchEvent('click'); await page.waitForTimeout(500);
    const titre = await page.evaluate(async ([g, lang]) => { const { goalById } = await import('/modules/goals.js'); return (await import('/modules/section-i18n.js')).goalTitle(goalById(g), lang); }, [id, reglages.lang]);
    for (let t = 0; t < await page.locator('.kid-tile').count(); t += 1) {
      await page.locator('.kid-tile').nth(t).click(); await expect(page.locator('.kid-goal').first()).toBeVisible(); const lignes = await page.locator('.kid-goal .goal-title').allTextContents(); const rang = lignes.findIndex((x) => x.trim() === titre.trim());
      if (rang >= 0) { await page.locator('.kid-goal').nth(rang).click(); await expect(page.locator('.exercise-body')).toBeVisible(); await page.waitForTimeout(1200); return; }
      await page.locator('#spaces [data-space="session"]').dispatchEvent('click'); await page.waitForTimeout(400);
    }
    throw new Error(`${id} « ${titre} » introuvable`);
  };
  const onglets = (page) => page.locator('.exercise-body .seg button');
  for (const adulte of [false, true]) un(`jeux, cadenas ${adulte ? 'ouvert' : 'fermé'}`, { adulte }, async (page, info) => {
    const sons = []; page.on('request', (r) => { const m = r.url().match(/voix\/([a-z]+\/[^?]+\.mp3)/); if (m) sons.push(m[1]); });
    for (const [coupe, suffixe] of [[false, 'avec'], [true, 'sans']]) for (const id of ['C.3', 'Q.1']) {
      await page.evaluate((c) => { globalThis.__coupe = c; }, coupe); await jeu(page, id); const nom = `${adulte ? 22 : 21}${id === 'C.3' ? 1 : 2}-${id.replace('.', '')}-${suffixe}-internet`; const noms = await onglets(page).allTextContents();
      noter(info, `${nom}, cadenas ${adulte ? 'ouvert' : 'fermé'} : onglets [${noms.join(' | ')}]`); await photo(page, info, `${nom}-1`); if (!noms.length) continue;
      await onglets(page).nth(1).click(); await page.waitForTimeout(500);
      if (id === 'C.3') {
        const liste = page.locator('.exercise-body select').first(); const n = await liste.locator('option').count(); noter(info, `${nom}, « En vrai », ${n} consignes : ${(await liste.locator('option').allTextContents()).join(' | ')}`);
        await liste.selectOption({ index: n - 1 }); sons.length = 0; await page.evaluate(() => { globalThis.__telephone.length = 0; }); await page.locator('.exercise-body .row.center button.primary').first().click(); await page.waitForTimeout(1500);
        noter(info, `${nom}, la dernière consigne : son demandé ${sons.join(' ') || 'aucun'} ; voix du téléphone ${JSON.stringify(await page.evaluate(() => globalThis.__telephone))}`);
      }
      await onglets(page).nth(1).evaluate((el) => el.scrollIntoView({ block: 'center' })); await photo(page, info, `${nom}-2`);
      if (adulte && !coupe) { // dix réussites notées par l'adulte : le niveau monte, et son onglet reste ouvert
        for (let i = 0; i < 12; i += 1) { await page.locator('.exercise-body .rating-adult .rate-plus').first().click(); await page.waitForTimeout(900); const fete = page.locator('.kid-overlay'); if (await fete.count()) { await page.evaluate(() => document.querySelectorAll('.kid-overlay').forEach((x) => x.remove())); } }
        await page.waitForTimeout(2500); noter(info, `${nom}, après douze réussites : onglet ouvert « ${await page.locator('.exercise-body .seg button.active').textContent()} », niveau ${await page.evaluate(async (g) => (await import('/modules/levels.js')).levelOf(g).currentLevel, id)}`);
      }
    }
  });
}
