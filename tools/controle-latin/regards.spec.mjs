// Contrôle à l'œil, jamais fusionné : chaque jeu et chaque écran d'adulte, dans les trois écritures ; mots coupés ou sortis de l'écran, et une image.
import { mkdirSync, appendFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { unlockParent } from '../e2e/support.mjs';
const V = process.env.VERSION_PHOTO || 'apres'; const D = process.env.DOSSIER_PHOTOS || 'photos';
test.use({ serviceWorkers: 'block', viewport: { width: 360, height: 640 }, deviceScaleFactor: 1 });
const ouvrir = async (page, reglages) => {
  await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.evaluate(async (r) => { const db = await import('/db.js'); for (const [k, v] of Object.entries(r)) await db.setSetting(k, v); }, reglages);
  await page.reload(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible(); await page.waitForTimeout(600);
};
// Un texte est « coupé » si un de ses mots n'est pas entièrement dans tous les cadres qui coupent autour de lui, ou s'il sort de la largeur de l'écran.
const coupes = (page, zone) => page.evaluate((sel) => {
  const racine = document.querySelector(sel); const out = new Set(); if (!racine) return [];
  const w = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const el = w.currentNode.parentElement; if (!el || el.closest('style,script,.sr-only,.visually-hidden') || !el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
    const cadres = []; for (let p = el; p && p !== document.documentElement; p = p.parentElement) { const s = getComputedStyle(p); if (s.position === 'fixed' && p === racine) break; const x = s.overflowX !== 'visible', y = s.overflowY === 'hidden' || s.overflowY === 'clip'; if ((x && !/auto|scroll/.test(s.overflowX)) || y) cadres.push([p.getBoundingClientRect(), x && !/auto|scroll/.test(s.overflowX), y]); if (/auto|scroll/.test(s.overflowX) && p.scrollWidth > p.clientWidth + 1) { cadres.length = 0; break; } }
    for (const m of w.currentNode.data.matchAll(/\S+/g)) {
      const r = document.createRange(); r.setStart(w.currentNode, m.index); r.setEnd(w.currentNode, m.index + m[0].length); const b = r.getBoundingClientRect(); if (!b.width || !/\p{L}/u.test(m[0])) continue;
      if (b.width <= 2 || b.height <= 2) continue;
      const mal = cadres.some(([c, x, y]) => (x && (b.left < c.left - 2 || b.right > c.right + 2)) || (y && (b.top < c.top - 4 || b.bottom > c.bottom + 5))) || b.right > innerWidth + 2 || b.left < -2;
      if (mal && !cadres.some(([c]) => c.width <= 2 || c.height <= 2)) { out.add(`${m[0]} (${w.currentNode.data.trim().slice(0, 40)})`); break; }
    }
  }
  return [...out];
}, zone);
const ECRITURES = [['latin', { lang: 'dr', darijaScript: 'latin' }], ['arabe', { lang: 'dr', darijaScript: 'arabe' }], ...(V === 'avant' ? [['fr', { lang: 'fr' }]] : [])];
for (const [nom, reglages] of ECRITURES) {
  for (const part of [0, 1]) test(`jeux ${nom} ${part}`, async ({ page }, info) => {
    test.setTimeout(400_000); const T = `${V}-${info.project.name}-${nom}`; mkdirSync(`${D}/${T}`, { recursive: true });
    await ouvrir(page, reglages);
    const jeux = await page.evaluate(async (p) => { const { REGISTRY } = await import('/modules/spaces.js'); const { NEXT_EXERCISES } = await import('/modules/ex-next.js'); return Object.keys({ ...REGISTRY, ...NEXT_EXERCISES }).filter((_, i) => i % 2 === p); }, part);
    for (const id of jeux) {
      await page.evaluate(async ([jeu, lang]) => {
        let g = [...jeu].reduce((n, c) => (Math.imul(n, 31) + c.codePointAt(0)) | 0, 7); Math.random = () => { g = (g + 0x6D2B79F5) | 0; let t = Math.imul(g ^ (g >>> 15), 1 | g); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
        const spaces = await import('/modules/spaces.js'); const db = await import('/db.js'); (await import('/modules/widgets.js')).markGameDemoSeen(jeu, { persist: false });
        document.getElementById('essai')?.remove(); const b = document.createElement('div'); b.id = 'essai'; b.style.cssText = 'position:fixed;inset:0;overflow-y:auto;overflow-x:hidden;z-index:900;background:#fff;padding:8px'; document.body.append(b);
        window.cartes ||= await db.getAllCards();
        spaces.createNavigator({ container: b, state: { lang, parent: false, cards: window.cartes, onlyReviewed: false }, goHome() {}, renderAll() {}, renderAllTalk() {} }).openGoal(jeu);
      }, [id, reglages.lang]);
      await page.waitForTimeout(350);
      const mal = await coupes(page, '#essai'); if (mal.length) appendFileSync(`${D}/coupes-${T}.txt`, `${id} | ${mal.join(' ; ')}\n`);
      await page.screenshot({ path: `${D}/${T}/${id}.jpg`, type: 'jpeg', quality: 55 });
    }
  });
  test(`écrans ${nom}`, async ({ page }, info) => {
    test.setTimeout(300_000); const T = `${V}-${info.project.name}-${nom}`; mkdirSync(`${D}/${T}`, { recursive: true });
    await ouvrir(page, reglages);
    for (const parent of [false, true]) {
      if (parent) await unlockParent(page);
      for (const e of ['home', 'talk', 'session', 'routines', 'emotions', ...(parent ? ['progress'] : [])]) {
        await page.locator(`#spaces [data-space="${e}"]`).dispatchEvent('click'); await page.waitForTimeout(900);
        if (parent) await page.evaluate(() => document.querySelectorAll('main details').forEach((d) => { d.open = true; })); await page.waitForTimeout(300);
        const mal = await coupes(page, 'body'); if (mal.length) appendFileSync(`${D}/coupes-${T}.txt`, `écran ${e} ${parent ? 'adulte' : 'enfant'} | ${mal.join(' ; ')}\n`);
        await page.setViewportSize({ width: 360, height: 6400 }); await page.waitForTimeout(500);
        await page.screenshot({ path: `${D}/${T}/ecran-${parent ? 'adulte' : 'enfant'}-${e}.jpg`, type: 'jpeg', quality: 50 });
        await page.setViewportSize({ width: 360, height: 640 });
      }
    }
  });
}
