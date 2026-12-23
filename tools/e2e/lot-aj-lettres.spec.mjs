// Lot AJ : règle des lettres d'Aziz, jouée dans les vrais jeux. Nom quand l'enfant épelle ou montre une lettre, son tenu dans Q.2.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache } from './support.mjs';

test.use({ serviceWorkers: 'block' });
test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});
const JEUX = ['Q.1', 'Q.2', 'Q.3', 'Q.4', 'Q.5', 'T.2', 'T.3'];

const jouer = async (page, lang) => {
  await page.addInitScript(() => {
    window.voix = [];
    const fake = { speaking: false, pending: false, getVoices: () => [], resume() {}, cancel() {}, pause() {}, addEventListener() {}, removeEventListener() {}, speak(u) { if (/\p{L}/u.test(u.text || '')) window.voix.push(`téléphone:${u.text}`); setTimeout(() => u.onend?.(), 5); } };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
    window.AudioContext = undefined; window.webkitAudioContext = undefined;
    window.Audio = class { constructor(url = '') { this.src = url; } load() {} addEventListener() {} removeEventListener() {} play() { const m = /voix\/(\w+\/[^?]+)\.mp3/.exec(this.src || ''); if (m) window.voix.push(m[1]); setTimeout(() => this.onended?.(), 5); return Promise.resolve(); } pause() {} };
  });
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.evaluate(async (code) => { const db = await import('/db.js'); await db.setSetting('lang', code); await db.setSetting('darijaScript', 'arabe'); }, lang);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.waitForTimeout(500);
  return page.evaluate(async ([jeux, code]) => {
    const W = (ms) => new Promise((r) => { setTimeout(r, ms); });
    const sp = await import('/modules/spaces.js'); const db = await import('/db.js'); const w = await import('/modules/widgets.js'); const lv = await import('/modules/levels.js');
    const { stopSpeaking } = await import('/speech.js');
    const index = (await (await fetch('/voix/index.json')).json()).dr;
    const out = {};
    for (const id of jeux) for (const niveau of [1, 200]) {
      lv.setLevel(id, niveau); w.markGameDemoSeen(id, { persist: false });
      window.voix.length = 0;
      const boite = document.createElement('div'); boite.style.cssText = 'position:fixed;inset:0;overflow:auto;background:#fff;z-index:99999'; document.body.append(boite);
      const nav = sp.createNavigator({ container: boite, state: { lang: code, parent: true, cards: await db.getAllCards(), onlyReviewed: false }, goHome() {}, renderAll() {}, renderAllTalk() {} });
      nav.openGoal(id); await W(900);
      const corps = boite.querySelector('.exercise-body') || boite;
      const consigne = (corps.querySelector('.ask') || {}).textContent || '';
      // Tout toucher, plusieurs fois : les bonnes lettres avancent dans l'ordre, les autres ne font rien.
      for (let tour = 0; tour < 8; tour += 1) for (const el of corps.querySelectorAll('.magnet,.letter-card,.choice')) if (el.offsetParent && el.style.visibility !== 'hidden') { el.click(); await W(40); }
      await W(700);
      out[`${id}@${niveau}`] = { consigne, dit: window.voix.map((s) => (s.startsWith('téléphone:') ? s : index[s.replace('dr/', '')] || s)) };
      boite.remove(); await W(1200); // l’essai suivant déjà prêt ne parle pas dans le jeu d’après
      stopSpeaking(); await W(100);
      document.querySelectorAll('.kid-overlay').forEach((el) => el.remove());
    }
    return out;
  }, [JEUX, lang]);
};
const mots = (e) => e.dit.map((d) => d.replace('téléphone:', '')).join(' | ');
const NOM = /حرف ال|تاء مربوطة|ألف مقصورة/;

for (const lang of ['dr', 'ar']) {
  test(`${lang} : la voix dit le nom de la lettre, la syllabe d’un coup, ou le son tenu`, async ({ page }) => {
    test.setTimeout(150000);
    const jeux = await jouer(page, lang);
    if (process.env.LISTE) console.log(JSON.stringify(jeux, null, 1));
    for (const [id, e] of Object.entries(jeux)) {
      if (id !== 'Q.3@1') expect.soft(e.dit.length, `${id} parle`).toBeGreaterThan(0); // Q.3 au début : l’enfant glisse, sans consigne parlée
      for (const d of e.dit) expect.soft(d.replace('téléphone:', '').trim(), `${id} : lettre nue`).not.toMatch(/^[\u0621-\u064A][\u064B-\u0652]?$/);
      if (/^(Q\.4|T\.2|T\.3)/.test(id) || id === 'Q.1@1') expect.soft(mots(e), `${id} : nom de lettre`).toMatch(NOM);
      if (/^Q\.2/.test(id)) { expect.soft(mots(e), `${id} : son tenu`).toMatch(/([\u0621-\u064A])\1{2}|([بتدك])ْ \2ْ \2ْ/); expect.soft(mots(e)).not.toMatch(NOM); }
      if (lang === 'dr' && /^Q\.4/.test(id)) expect.soft(e.consigne).toMatch(/^فين حرف/);
    }
  });
}

test('une carte déjà rangée prend le mot corrigé, une carte changée par la famille reste comme elle est', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  const { MOTS } = await page.evaluate(async () => { const { MOTS_CORRIGES } = await import('/modules/mots-corriges.js'); return { MOTS: MOTS_CORRIGES }; });
  expect(MOTS.length).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  await page.evaluate(async (mots) => {
    const db = await import('/db.js'); const [modele] = await db.getAllCards();
    await db.putCards(mots.map((m) => ({ ...modele, id: m.id, fr: m.fr, dr: m.de[0], ar: m.de[1] })));
  }, MOTS);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  const lire = () => page.evaluate(async (mots) => { const db = await import('/db.js'); const cartes = await db.getAllCards(); return mots.map((m) => { const c = cartes.find((x) => x.id === m.id); return [c.dr, c.ar]; }); }, MOTS);
  await expect.poll(lire).toEqual(MOTS.map((m) => m.vers));
  await page.evaluate(async (id) => { const db = await import('/db.js'); const c = (await db.getAllCards()).find((x) => x.id === id); await db.putCards([{ ...c, dr: 'mot de la famille', ar: 'كلمة العائلة' }]); }, MOTS[0].id);
  await page.reload();
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  await page.waitForTimeout(800);
  expect((await lire())[0]).toEqual(['mot de la famille', 'كلمة العائلة']);
});

test('texte et son vont ensemble : casser, sauter, dessin, puzzle, trampoline, aussi pour une activité déjà choisie', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('.home-grid .tile-talk')).toBeVisible();
  const vu = await page.evaluate(async () => {
    const db = await import('/db.js'); const { motAJour } = await import('/modules/ex-schedule.js'); const { GAME_WORDS_DR } = await import('/modules/game-words-dr.js');
    const speech = await import('/speech.js'); await speech.loadDefaultVoices(); const index = (await (await fetch('/voix/index.json')).json()).dr;
    const son = (o) => index[(speech.defaultVoiceUrl(o, 'dr') || '').replace(/.*\/|\.mp3.*/g, '')] || 'aucun son';
    const etapes = ['نلعب البوزل فالدار', 'نرسم ونلون', 'ننكز فالترامبولين', 'نغسل وجهي'].map((ar) => motAJour({ id: 'x', fr: 'essai', dr: 'x', ar }));
    const sauter = (await db.getAllCards()).find((c) => c.id === 'c-actions-sauter');
    return { etapes: etapes.map((e) => [e.ar, son({ fr: 'essai', ar: e.ar })]), casser: [GAME_WORDS_DR.casser[0], son({ fr: 'x', ar: GAME_WORDS_DR.casser[0] })], sauter: [sauter.ar, son(sauter)] };
  });
  expect(vu.etapes).toEqual([['نلعبو البوزل فالدار', 'نلعبو البوزل فالدار'], ['نرسمو ونلونو', 'نرسمو ونلونو'], ['ننقز فالترامبولين', 'ننقز فالترامبولين'], ['نغسل وجهي', 'نغسل وجهي']]);
  expect(vu.casser).toEqual(['نهرّس', 'نهرّس']);
  expect(vu.sauter).toEqual(['ننقز', 'ننقز']);
});
