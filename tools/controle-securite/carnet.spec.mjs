// 01/01/2027, défaut n° 38 : le carnet avec « Douleur », la raison qu'on enlève, ce que lit le professionnel, et « Se sécher » dans « Ma journée ». Enfant inventé.
import { mkdirSync, appendFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { unlockParent } from '../e2e/support.mjs';
const V = process.env.VERSION_PHOTO || 'apres'; const D = process.env.DOSSIER_PHOTOS || '/tmp/out';
test.use({ serviceWorkers: 'block' });
const LANGUES = [['fr', { lang: 'fr' }], ['dr', { lang: 'dr', darijaScript: 'arabe' }], ['dl', { lang: 'dr', darijaScript: 'latin' }]];
const ETAPE = { fr: [1, 'Se sécher', 'Se laver les mains'], dr: [3, 'نلبس البيجامة', 'نغسل يديا'], dl: [2, 'Nnechef mzyan', 'Nghsel yeddi'] };
for (const [l, reglages] of LANGUES) {
  const ici = (info) => { const d = `${D}/${V}/${info.project.name}-${l}`; mkdirSync(d, { recursive: true }); return d; };
  const noter = (info, mot) => appendFileSync(`${ici(info)}/journal.txt`, `${mot}\n`);
  const photo = async (page, info, nom) => { await page.waitForTimeout(300); await page.screenshot({ path: `${ici(info)}/${nom}.png` }); noter(info, `photo ${nom}`); };
  const ouvrir = async (page, info) => {
    page.on('pageerror', (e) => noter(info, `ERREUR DE PAGE ${e.message}`));
    await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 });
    await page.evaluate(async (r) => { const db = await import('/db.js'); for (const [k, v] of Object.entries(r)) await db.setSetting(k, v); }, reglages);
    await page.reload(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 }); await page.waitForTimeout(800); await unlockParent(page);
  };
  const carnet = async (page) => { await page.evaluate(async () => { const abc = await import('/modules/ex-abc.js'); const z = document.querySelector('#view') || document.querySelector('main'); z.replaceChildren(await abc.abcScreen({ back() {} })); }); await page.waitForTimeout(900); };
  const puce = (page, t) => { const l = page.locator('.abc-chip').filter({ hasText: t }); return t === '🗣️' ? l.nth(1) : l.first(); }; // « 🗣️ Orthophoniste » est avant « 🗣️ Cris »
  const poser = async (page, ...l2) => { for (const t of l2) { await puce(page, t).click(); await page.waitForTimeout(700); } };
  const raisons = async (page, info, nom) => {
    const s = puce(page, /^S · /); noter(info, `${nom}, coché : ${(await page.locator('.abc-chip.on').allTextContents()).join(' | ')}`); noter(info, `${nom}, la phrase : ${await s.evaluate((el) => el.parentElement.previousElementSibling.textContent)}`);
    await s.evaluate((el) => el.parentElement.scrollIntoView({ block: 'center' })); await photo(page, info, nom);
  };
  const un = (nom, fn) => test(`${nom} ${l}`, async ({ page }, info) => { if (info.project.name === 'android') test.skip(); await ouvrir(page, info); await fn(page, info); });
  un('carnet, douleur', async (page, info) => {
    await carnet(page); await poser(page, '🤕', '🗣️', '💬'); await puce(page, '🤕').evaluate((el) => el.scrollIntoView({ block: 'center' })); await photo(page, info, '100-carnet-case'); await raisons(page, info, '101-carnet-douleur');
    await page.locator('.abc-chip').filter({ hasText: /^2 · / }).first().click();
    const enregistrer = page.locator('button', { has: page.locator('path[d="m16 9-5.5 5.5L8 12"]') }).last(); noter(info, `bouton touché : ${await enregistrer.textContent()}`); await enregistrer.click(); await page.waitForTimeout(1200);
    const note = await page.evaluate(async () => (await (await import('/db.js')).getAllAbcLogs()).map((x) => [x.behavior, x.setting, x.consequences, x.fn])); noter(info, `la note gardée : ${JSON.stringify(note)}`); expect(note.length).toBe(1);
    await page.evaluate(async () => {
      const [{ detailPsy }, { comportementsTab }, { h, dayKey }, db] = await Promise.all([import('/modules/fiche-detail.js'), import('/modules/cabinet-psy.js'), import('/modules/util.js'), import('/db.js')]);
      const detail = detailPsy({ abcLogs: await db.getAllAbcLogs(), day: dayKey() }); const z = document.querySelector('#view') || document.querySelector('main');
      z.replaceChildren(h('div', { class: 'screen' }, comportementsTab({ record: () => ({ id: 'enfant-invente' }), card: { abc: { detail: { ...detail, compare: { abc: false, carnet: false } } }, brief: null }, garderPro: async () => {} })));
    }); await page.waitForTimeout(700); const c = page.locator('.esp-comportement').first(); await c.evaluate((el) => { const bas = [...el.querySelectorAll('*')].find((x) => x.childElementCount === 0 && /✍️/.test(x.textContent)) || [...el.querySelectorAll('*')].filter((x) => /✍️/.test(x.textContent)).at(-1) || el; bas.scrollIntoView({ block: 'center' }); }); noter(info, `ce que lit le professionnel : ${(await c.innerText()).replace(/\s+/g, ' ')}`); await photo(page, info, '102-professionnel');
  });
  un('carnet, enlever', async (page, info) => { await carnet(page); await poser(page, '🗣️', '💬'); await raisons(page, info, '103-carnet-proposee'); await poser(page, /^A · /); await raisons(page, info, '104-carnet-enlevee'); });
  un('journée, se sécher', async (page, info) => {
    await page.locator('#spaces [data-space="day"], #spaces [data-space="schedule"], #spaces [data-space="routines"]').first().dispatchEvent('click'); await expect(page.locator('.sched-tab').first()).toBeVisible();
    await page.locator('.sched-parent .row button').nth(1).click(); await page.waitForTimeout(900); const [rang, ...mots] = ETAPE[l];
    for (const [n, mot] of mots.entries()) {
      const champs = page.locator('.ed-step').nth(n).locator('.ed-grid input'); await champs.nth(0).fill(n ? '🫧' : '🧺'); for (const i of [1, 2, 3]) await champs.nth(i).fill(''); await champs.nth(rang).fill(mot); await page.waitForTimeout(400);
      noter(info, `« ${mot} » : ${await page.locator('.ed-step').nth(n).locator('.visual').first().evaluate((x) => `${x.dataset.vkey} ${x.querySelector('.photo-btn')?.textContent || 'sans bouton'}`)}`);
    }
    await page.evaluate(() => document.activeElement?.blur()); await page.locator('.ed-step').first().locator('.ed-grid input').nth(0).evaluate((el) => el.scrollIntoView({ block: 'center' })); await photo(page, info, '105-journee-se-secher'); await page.setViewportSize({ width: 390, height: 1500 }); const carte = page.locator('.ed-step').first(); await carte.evaluate((el) => el.scrollIntoView({ block: 'center' })); await page.waitForTimeout(500);
    const r = await carte.boundingBox(); await page.screenshot({ path: `${ici(info)}/105c-journee-carte.png`, clip: { x: 0, y: r.y - 12, width: 390, height: r.height + 24 } }); noter(info, `photo 105c, carte ${Math.round(r.y)} ${Math.round(r.height)}`);
  });
  // 01/01/2027 : les quatre consignes neuves. Ce que l'écran écrit, le son demandé, et aucune voix du téléphone.
  un('consignes neuves', async (page, info) => {
    const sons = []; page.on('request', (r) => { const m = r.url().match(/voix\/([a-z]+\/[^?]+\.mp3)/); if (m) sons.push(m[1]); });
    await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'onLine', { configurable: true, get: () => !globalThis.__coupe }); globalThis.__telephone = []; const s = globalThis.speechSynthesis; if (s) { const vrai = s.speak.bind(s); s.speak = (u) => { globalThis.__telephone.push(u.text); return vrai(u); }; } });
    await page.reload(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 30_000 }); await page.waitForTimeout(800);
    const jeu = async (id) => {
      await page.evaluate(async (g) => (await import('/modules/widgets.js')).markGameDemoSeen(g, { persist: false }), id).catch(() => {});
      await page.locator('#spaces [data-space="session"]').dispatchEvent('click'); await page.locator('.kid-tile').filter({ hasText: '👀' }).first().click(); await expect(page.locator('.kid-goal').first()).toBeVisible();
      const titre = await page.evaluate(async ([g, lang]) => { const { goalById } = await import('/modules/goals.js'); return (await import('/modules/section-i18n.js')).goalTitle(goalById(g), lang); }, [id, reglages.lang]);
      const lignes = await page.locator('.kid-goal .goal-title').allTextContents(); const rang = lignes.findIndex((t) => t.trim() === titre.trim()); if (rang < 0) throw new Error(`${id} « ${titre} » pas dans ${lignes.join(' | ')}`);
      await page.locator('.kid-goal').nth(rang).click(); await expect(page.locator('.exercise-body')).toBeVisible(); await page.waitForTimeout(900);
    };
    const relever = async (nom, texte) => { await page.waitForTimeout(1500); noter(info, `${nom} : « ${texte} » ; son demandé : ${sons.join(' ') || 'aucun'} ; voix du téléphone : ${JSON.stringify(await page.evaluate(() => globalThis.__telephone))}`); sons.length = 0; await page.evaluate(() => { globalThis.__telephone.length = 0; }); };
    await jeu('C.1'); if (!(await page.locator('.exercise-body select').first().isVisible())) await unlockParent(page); const liste = page.locator('.exercise-body select').first(); const numeros = await liste.locator('option').evaluateAll((o) => o.map((x) => x.value)); noter(info, `C.1, ${numeros.length} consignes, les dernières : ${numeros.slice(-4).join(' ')} ; cmd32 « Donne la main » ${numeros.includes('cmd32') ? 'dans la liste' : 'partie'}`);
    await page.locator('.exercise-body .row.center button').first().click(); sons.length = 0;
    for (const [i, id] of (numeros.includes('cmd51') ? ['cmd51', 'cmd52', 'cmd53'] : ['cmd32']).entries()) {
      await liste.selectOption(id); await relever(`C.1 ${id}`, (await page.locator('.exercise-body .adult-text').first().textContent()).trim()); await photo(page, info, `${106 + i}-C1-${id}`);
    }
    await jeu('C.3'); noter(info, `C.3 avec internet, onglet « En vrai » : ${await page.locator('.exercise-body .seg button').count() ? 'là' : 'absent'}`); await page.evaluate(() => { globalThis.__coupe = true; }); await jeu('C.3'); await page.locator('.exercise-body .seg button').nth(1).click(); await page.waitForTimeout(400);
    const deux = page.locator('.exercise-body select').first(); const n = await deux.locator('option').count(); noter(info, `C.3, ${n} consignes : ${(await deux.locator('option').allTextContents()).join(' | ')}`);
    await deux.selectOption({ index: n - 1 }); sons.length = 0; await page.locator('.exercise-body .row.center button.primary').first().click(); await relever('C.3 la dernière', (await deux.locator('option').nth(n - 1).textContent()).trim()); await photo(page, info, '109-C3-en-vrai');
  });
}
