// Partie 2 : les vrais écrans, à comparer aux images acceptées. Enfant inventé, aucune donnée de famille. Chaque photo a ses mesures dans journal.txt.
import { mkdirSync, appendFileSync } from 'node:fs';
import { test, expect } from '@playwright/test';
import { unlockParent } from '../e2e/support.mjs';
const D = process.env.DOSSIER_PHOTOS || '/tmp/out';
test.use({ serviceWorkers: 'block' });
const LANGUES = [['fr', { lang: 'fr' }], ['dr', { lang: 'dr', darijaScript: 'arabe' }], ['dl', { lang: 'dr', darijaScript: 'latin' }]];
// Ce qu'une photo ne dit pas bien : ce qui dépasse, ce qui est coupé, ce qui est trop petit sous le doigt, ce qui se recouvre.
const MESURER = () => {
  const vu = (n) => n.getClientRects().length && getComputedStyle(n).visibility !== 'hidden'; const court = (n) => `${n.className || n.tagName} « ${(n.textContent || n.getAttribute('aria-label') || '').trim().slice(0, 40)} »`;
  const dehors = []; const coupes = []; const petits = []; const recouverts = []; const zone = document.querySelector('.carte-editeur, dialog[open], .overlay') || document.body;
  for (const n of zone.querySelectorAll('button, select, input, textarea, p, h1, h2, h3, strong, .note, .label, .goal-title')) {
    if (!vu(n)) continue; const r = n.getBoundingClientRect(); if (r.width < 1 || r.height < 1) continue;
    if (r.right > innerWidth + 1 || r.left < -1) { let p = n.parentElement; let glisse = false; while (p) { if (/auto|scroll/.test(getComputedStyle(p).overflowX)) glisse = true; p = p.parentElement; } if (!glisse) dehors.push(court(n)); }
    if ((n.scrollWidth > n.clientWidth + 2 || n.scrollHeight > n.clientHeight + 6) && /hidden|clip/.test(getComputedStyle(n).overflow) && n.clientWidth) coupes.push(court(n));
    if (n.tagName === 'BUTTON' && !n.disabled && (r.width < 44 || r.height < 44)) petits.push(`${court(n)} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const b = [...document.querySelectorAll('.exercise-body button, .reminder-tete ~ * button, #reminder button')].filter(vu).map((n) => [n, n.getBoundingClientRect()]);
  for (let i = 0; i < b.length; i += 1) for (let j = i + 1; j < b.length; j += 1) { const [x, p] = b[i]; const [y, q] = b[j]; if (x.contains(y) || y.contains(x)) continue; const w = Math.min(p.right, q.right) - Math.max(p.left, q.left); const k = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top); if (w > 3 && k > 3) recouverts.push(`${court(x)} / ${court(y)}`); }
  return { large: document.documentElement.scrollWidth - innerWidth, dehors, coupes, petits: [...new Set(petits)], recouverts };
};
// Le premier bouton de l'enfant (ou la grande carte de L.2) : se voit-il en entier, au-dessus de la barre du bas, sans faire glisser ?
const A_LA_VUE = () => {
  const n = document.querySelector('.exercise-body .premier-geste') || document.querySelector('.exercise-body .viens-jouer .label'); if (!n || !n.getClientRects().length) return 'rien à chercher';
  const r = n.getBoundingClientRect(); const v = document.getElementById('view').getBoundingClientRect(); const bas = Math.min(innerHeight, v.bottom); const x = r.left + r.width / 2; const dessus = document.elementFromPoint(x, r.bottom - 3);
  return `« ${n.textContent.trim().slice(0, 20)} » de ${Math.round(r.top)} à ${Math.round(r.bottom)}, l’écran finit à ${Math.round(bas)} : ${r.top >= 0 && r.bottom <= bas + 1 && (dessus === n || n.contains(dessus) || dessus?.contains(n)) ? 'oui' : 'NON'}`;
};
for (const [l, reglages] of LANGUES) {
  const ici = (info) => { const d = `${D}/${info.project.name}-${l}`; mkdirSync(d, { recursive: true }); return d; };
  const noter = (info, mot) => appendFileSync(`${ici(info)}/journal.txt`, `${mot}\n`);
  const photo = async (page, info, nom, { entiere = true } = {}) => {
    await page.waitForTimeout(450); const taille = page.viewportSize();
    await page.screenshot({ path: `${ici(info)}/${nom}${entiere ? '-ecran' : ''}.png` }); noter(info, `${nom} | à la vue : ${await page.evaluate(A_LA_VUE)}`);
    if (entiere) {
      const plus = await page.evaluate(() => { const v = document.getElementById('view'); return v ? Math.max(0, v.scrollHeight - v.clientHeight) : 0; });
      if (plus > 2) { await page.setViewportSize({ width: taille.width, height: Math.min(4000, taille.height + plus + 4) }); await page.waitForTimeout(250); }
      await page.screenshot({ path: `${ici(info)}/${nom}.png` }); if (plus > 2) { await page.setViewportSize(taille); await page.waitForTimeout(150); }
    }
    const m = await page.evaluate(MESURER); const defauts = Object.entries(m).filter(([, v]) => (Array.isArray(v) ? v.length : v > 0)).map(([k, v]) => `${k} : ${Array.isArray(v) ? v.join(' ; ') : v}`);
    noter(info, `${nom} | ${defauts.join(' || ') || 'rien'}`);
  };
  const ouvrir = async (page, info) => {
    page.on('pageerror', (e) => noter(info, `ERREUR DE PAGE ${e.message}`));
    await page.addInitScript((grand) => { if (grand) { try { localStorage.setItem('kalimati-large-text', '1'); } catch { /* rien */ } } }, info.project.name === 'grand');
    await page.goto('/'); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 40_000 });
    await page.evaluate(async (r) => { const db = await import('/db.js'); for (const [k, v] of Object.entries(r)) await db.setSetting(k, v); }, reglages);
    await page.reload(); await expect(page.locator('.home-grid .tile-talk')).toBeVisible({ timeout: 40_000 }); await page.waitForTimeout(900);
  };
  const un = (nom, fn) => test(`${nom} ${l}`, async ({ page }, info) => { await ouvrir(page, info); await fn(page, info); });
  const regler = (page, cle, valeur) => page.evaluate(async ([k, v]) => { const db = await import('/db.js'); await db.setSetting(k, v); document.dispatchEvent(new CustomEvent('kalimati-rappel')); }, [cle, valeur]);
  const jeux = async (page) => { await page.locator('#spaces [data-space="session"]').dispatchEvent('click'); await expect(page.locator('.kid-tile').first()).toBeVisible(); await page.waitForTimeout(300); };
  const groupe = async (page, emoji) => { await jeux(page); await page.locator('.kid-tile').filter({ hasText: emoji }).first().click(); await expect(page.locator('.kid-goal, .goal-row').first()).toBeVisible(); };
  const jeu = async (page, id) => {
    await page.evaluate(async (g) => (await import('/modules/widgets.js')).markGameDemoSeen(g, { persist: false }), id).catch(() => {});
    const titre = await page.evaluate(async ([g, lang]) => { const { goalById } = await import('/modules/goals.js'); return (await import('/modules/ecrans-adulte.js')).titreDuJeu(goalById(g), lang, document.body.classList.contains('parent')); }, [id, reglages.lang]);
    await jeux(page); const sansMots = (t) => t.replace(/\u2060/g, '').replace(/\u00a0/g, ' ').trim().toLowerCase();
    const attendu = await page.evaluate(async (t) => (await import('/modules/ecran-arabe.js')).texteEcran?.(t) ?? t, titre).catch(() => titre);
    for (let t = 0; t < await page.locator('.kid-tile').count(); t += 1) {
      await page.locator('.kid-tile').nth(t).click(); await expect(page.locator('.goal-row').first()).toBeVisible(); const lignes = (await page.locator('.goal-row .goal-title').allTextContents()).map(sansMots);
      const rang = lignes.findIndex((x) => [titre, attendu].map(sansMots).includes(x));
      if (rang >= 0) { await page.locator('.goal-row').nth(rang).click(); await expect(page.locator('.exercise-body')).toBeVisible(); await page.waitForTimeout(1100); return; }
      await jeux(page);
    }
    throw new Error(`${id} « ${titre} » introuvable`);
  };
  const jour = (page) => page.evaluate(async () => (await import('/modules/util.js')).dayKey(new Date()));

  un('1 rappel enfant', async (page, info) => {
    await groupe(page, '🍽️'); await regler(page, 'toiletReminder', { interval: 90, next: Date.now() - 2000 }); await expect(page.locator('#reminder')).toBeVisible(); await page.waitForTimeout(1300);
    await photo(page, info, '1-rappel-enfant'); await photo(page, info, '1-rappel-enfant-ecran', { entiere: false });
    await page.locator('#reminder .reminder-carte').nth(2).click(); await page.screenshot({ path: `${ici(info)}/1-carte-touchee.png` }); await expect(page.locator('#reminder')).toBeHidden(); await photo(page, info, '1-apres-non', { entiere: false });
    await unlockParent(page); await expect(page.locator('#reminder')).toBeVisible(); await photo(page, info, '2-apres-non-adulte', { entiere: false });
  });
  un('2 rappel adulte', async (page, info) => {
    await unlockParent(page); await jeu(page, 'X.3'); const t = Date.now(); await regler(page, 'toiletReminder', { interval: 90, next: t - 2000 }); await expect(page.locator('#reminder')).toBeVisible(); await photo(page, info, '2-a-l-heure');
    const j = await jour(page); const heure = await page.evaluate(() => new Date().setHours(14, 10, 0, 0)); await regler(page, 'toiletReminder', { interval: 90, next: t + 3600000, attente: { id: heure, heure, jour: j, mot: 'fini' } }); await page.waitForTimeout(500); await photo(page, info, '2-plus-tard');
    await page.locator('#reminder button').first().click(); await page.waitForTimeout(600); await photo(page, info, '2-note');
  });
  un('3 listes', async (page, info) => { await groupe(page, '🍽️'); await photo(page, info, '3-je-fais-seul'); await groupe(page, '🤝'); await photo(page, info, '3-avec-les-autres'); await unlockParent(page); await groupe(page, '🍽️'); await photo(page, info, '3-je-fais-seul-adulte'); });
  un('4 carnet', async (page, info) => {
    await page.evaluate(async () => {
      const db = await import('/db.js'); const { dayKey } = await import('/modules/util.js'); const t = Date.now(); const ids = Array.from({ length: 12 }, (_, i) => t - (12 - i) * 60000); await db.setSetting('toiletRappels', { v: 1, jours: { [dayKey(new Date())]: ids } });
      for (const i of [0, 1, 2, 3]) await db.addTrial({ id: `v${i}`, goalId: 'X.3', result: 'log', item: i ? 'dry' : 'accident', prompt: null, ts: ids[i], day: dayKey(new Date()), week: '2027-W01', meta: { kind: i ? 'dry' : 'accident', rappel: ids[i], cadenas: true }, intervenant: 'parents', environment: 'home', reinforcer: null });
      await db.addTrial({ id: 'vieux', goalId: 'L.2', result: 'plus', item: 'initiation', prompt: null, ts: t - 20 * 86400000, day: dayKey(new Date(t - 20 * 86400000)), week: '2026-W50', meta: {}, intervenant: 'parents', environment: 'home', reinforcer: null });
    });
    await unlockParent(page); for (const id of ['X.3', 'X.1', 'X.4', 'P.1', 'G.3', 'Z.1', 'L.2', 'Y.2', 'A.1', 'A.4', 'E.3', 'X.2', 'M.1', 'A.2', 'F.3']) { await jeu(page, id); await photo(page, info, `4-adulte-${id.replace('.', '')}`); }
  });
  un('5 jeux de l’enfant', async (page, info) => {
    for (const id of ['L.2', 'A.1', 'A.4', 'X.2', 'E.3', 'M.1', 'M.2', 'M.3', 'M.4', 'A.2', 'V.1', 'W.1', 'W.3', 'H.1', 'K.2']) { await jeu(page, id); await photo(page, info, `5-enfant-${id.replace('.', '')}`); }
    await jeu(page, 'Y.2'); const b = page.locator('.exercise-body button.primary').first(); for (let i = 0; i < 3; i += 1) { await b.click(); await page.waitForTimeout(700); } await photo(page, info, '6-ballon-3'); for (let i = 0; i < 7; i += 1) { await b.click(); await page.waitForTimeout(700); } await photo(page, info, '6-ballon-10');
    await jeu(page, 'L.2'); const avant = await page.locator('.exercise-body button:visible').count(); await unlockParent(page); await page.waitForTimeout(500); noter(info, `L.2, le cadenas s'ouvre sur l'écran : ${avant} bouton(s) puis ${await page.locator('.exercise-body button:visible').count()}`); await photo(page, info, '5-L2-cadenas-ouvert-sur-place');
  });
  un('9 conseil photo', async (page, info) => {
    await unlockParent(page); await page.locator('#spaces [data-space="talk"]').dispatchEvent('click'); await expect(page.locator('.talk')).toBeVisible();
    await page.evaluate(async () => { const { defaultCards, TOILET_CARD_ID: TOILET } = await import('/data.js'); const { openEditor } = await import('/editor.js'); const { getActiveLang } = await import('/modules/section-i18n.js'); openEditor(defaultCards().find((c) => c.id === TOILET) || defaultCards().find((c) => c.fr === 'Toilettes'), { defaultCat: 'besoins', onSave() {}, onDelete() {}, onRestore() {}, lang: getActiveLang(), cols: 4 }); });
    await page.waitForTimeout(900); await photo(page, info, '9-carte-toilettes', { entiere: false });
  });
}
