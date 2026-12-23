// Lot AI : en darija, chaque étape de chaque routine s'affiche en darija et se dit avec le même texte (capture d'Aziz du 22/12/2026 : les dents).
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache } from './support.mjs';

const etapes = async (page, lang) => {
  await page.addInitScript(() => {
    window.voix = [];
    const fake = { speaking: false, pending: false, getVoices: () => [], resume() {}, cancel() {}, pause() {}, addEventListener() {}, removeEventListener() {}, speak(u) { if (/\p{L}/u.test(u.text || '')) window.voix.push(`téléphone ${u.text}`); setTimeout(() => u.onend && u.onend(), 0); } };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
    window.AudioContext = undefined; window.webkitAudioContext = undefined;
    window.Audio = class { constructor(url = '') { this.src = url; } load() {} addEventListener() {} removeEventListener() {} play() { const m = /voix\/(\w+\/[^?]+)\.mp3/.exec(this.src || ''); if (m) window.voix.push(m[1]); setTimeout(() => this.onended && this.onended(), 0); return Promise.resolve(); } pause() {} };
  });
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.evaluate(async (code) => { const db = await import('/db.js'); await db.setSetting('lang', code); await db.setSetting('darijaScript', 'arabe'); }, lang);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.waitForTimeout(500);
  return page.evaluate(async () => {
    const { DEFAULT_ROUTINES } = await import('/modules/ex-schedule.js');
    const { sequenceBoard } = await import('/modules/widgets.js');
    const { phraseDarija } = await import('/modules/phrases-darija.js');
    const index = (await (await fetch('/voix/index.json')).json()).dr;
    const vues = new Set(); const out = [];
    for (const step of DEFAULT_ROUTINES().flatMap((r) => r.steps)) for (const one of step.sub || []) {
      if (vues.has(one[1] + (one[2] ? 't' : ''))) continue; // une étape partagée ne se joue qu'une fois
      vues.add(one[1] + (one[2] ? 't' : ''));
      const board = sequenceBoard([one]); board.element.style.cssText = 'position:fixed;inset:0;z-index:900;background:#fff';
      document.body.append(board.element);
      window.voix.length = 0;
      board.element.querySelector('.step').click();
      for (let i = 0; i < 40 && !window.voix.length; i += 1) await new Promise((r) => { setTimeout(r, 50); });
      await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); }); // l'écran se traduit juste après l'affichage
      const son = window.voix[0] || '';
      out.push({ fr: one[1], vu: board.element.querySelector('.label').textContent, darija: (one[2] && one[2].ar) || phraseDarija(one[1]), son, dit: index[son.replace('dr/', '')] || son.replace('téléphone ', '') });
      board.element.remove();
      document.querySelectorAll('.kid-overlay').forEach((el) => el.remove());
    }
    return out;
  });
};
const nu = (t) => String(t).replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"()]/g, ' ').replace(/\s+/g, ' ').trim();

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

test('darija : chaque étape des routines s’affiche et se dit en darija quand elle existe', async ({ page }) => {
  test.setTimeout(120000);
  const liste = await etapes(page, 'dr');
  expect(liste.length).toBeGreaterThan(45);
  if (process.env.LISTE) console.log(JSON.stringify(liste, null, 1));
  for (const e of liste) {
    if (e.darija) expect.soft(e.vu, e.fr).toBe(e.darija);
    expect.soft(e.vu, `${e.fr} : français`).not.toMatch(/[A-Za-z\u00C0-\u024F]{2}/);
    if (e.son.startsWith('dr/dit-') || e.son.startsWith('téléphone')) expect.soft(nu(e.dit), `${e.fr} : le son suit le texte`).toBe(nu(e.vu));
  }
  const dents = liste.filter((e) => /dent|brosse à dents|Cracher|Rincer la b/.test(e.fr));
  expect(dents.length).toBeGreaterThanOrEqual(7);
  for (const e of dents) expect.soft(e.son, `${e.fr} : voix enregistrée`).toMatch(/^dr\//);
});

test('arabe : les étapes restent en arabe classique', async ({ page }) => {
  test.setTimeout(120000);
  const liste = await etapes(page, 'ar');
  const { STEPS_AR } = await import('../../modules/arabe-repli.js');
  expect(liste.length).toBeGreaterThan(45);
  // Lot AL (T01) : si les noms français des étapes changent, plus aucune étape n'était comparée et l'essai restait vert.
  expect(liste.filter((e) => STEPS_AR[e.fr]).length).toBeGreaterThan(45);
  for (const e of liste) {
    if (STEPS_AR[e.fr]) expect.soft(e.vu, e.fr).toBe(STEPS_AR[e.fr]);
    expect.soft(e.vu, `${e.fr} : français`).not.toMatch(/[A-Za-z\u00C0-\u024F]{2}/);
    if (e.son.startsWith('téléphone')) expect.soft(nu(e.dit), `${e.fr} : le son suit le texte`).toBe(nu(e.vu));
  }
});
