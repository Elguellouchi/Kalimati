// Lot AF (v11.01) — bonne réponse : le mot est dit en entier, puis vient le bravo. Aucun son n'en couvre un autre,
// en darija, en français et en arabe, même quand l'enfant va très vite. Voix du navigateur simulée, sons réels.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, HOME_TILE_TALK } from './support.mjs';

// Note le début et la fin de chaque son, quel que soit le chemin (Web Audio, lecteur audio, voix du téléphone).
function ecouter() {
  window.__sons = [];
  const note = (nom, qui) => { const e = { nom, qui, debut: performance.now(), fin: null }; window.__sons.push(e); return e; };
  const start = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function demarrer(...args) {
    if (this.buffer && this.buffer.length > 2) { const e = note('mp3', 'enregistré'); this.addEventListener('ended', () => { e.fin = performance.now(); }); }
    return start.apply(this, args);
  };
  const osc = OscillatorNode.prototype.start;
  OscillatorNode.prototype.start = function note1(when = 0, ...args) {
    const e = note('musique', 'note'); e.debut += Math.max(0, (when - this.context.currentTime) * 1000);
    this.addEventListener('ended', () => { e.fin = performance.now(); });
    return osc.call(this, when, ...args);
  };
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function jouer(...args) {
    let e = null;
    this.addEventListener('playing', () => { e = note('mp3', 'enregistré'); }, { once: true });
    this.addEventListener('ended', () => { if (e) e.fin = performance.now(); }, { once: true });
    return play.apply(this, args);
  };
  const file = []; let cours = false;
  const suite = () => {
    if (cours || !file.length) return;
    cours = true; const u = file.shift(); const e = u.volume === 0 ? null : note(u.text, 'téléphone');
    setTimeout(() => { cours = false; if (e) e.fin = performance.now(); if (u.onend) u.onend(); suite(); }, u.volume === 0 ? 0 : 350);
  };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speaking: false, pending: false, getVoices: () => [], resume() {}, addEventListener() {}, cancel() { file.length = 0; }, speak(u) { file.push(u); suite(); } } });
}

test.beforeEach(async ({ page }, testInfo) => {
  await page.addInitScript(ecouter);
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

test('Lot AF : le mot en entier, puis le bravo, en darija, en français et en arabe', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await page.mouse.click(4, 4); // premier toucher : le téléphone autorise le son
  const res = await page.evaluate(async () => {
    const at = (p) => import(new URL(p, location.href).href);
    const [widgets, i18n, media, speech, file] = await Promise.all(['modules/widgets.js', 'modules/section-i18n.js', 'media.js', 'speech.js', 'modules/file-voix.js'].map(at));
    widgets.setLevelChoiceProvider((id) => (String(id).startsWith('LAF-') ? { level: 1, choices: 2 } : null));
    const avant = i18n.getActiveLang();
    const ecran = await at('modules/ecran-arabe.js');
    await Promise.all(['dr', 'ar'].map((l) => ecran.arabicScreenReady(l, 8000))); // textes arabes chargés, comme à l'ouverture de l'application
    const out = {};
    for (const code of ['dr', 'fr', 'ar']) {
      i18n.setActiveLang(code);
      widgets.markGameDemoSeen(`LAF-${code}`, { persist: false });
      const board = widgets.choiceBoard({
        gameId: `LAF-${code}`, targetId: 'pomme', targetWord: 'pomme', praise: 'Bravo !',
        choices: [{ correct: true, targetId: 'pomme', word: 'pomme' }, { correct: false, targetId: 'chaise', word: 'chaise' }],
        onAnswer: () => { media.playClap(); speech.speak('Bravo !'); }, // comme les jeux : musique et bravo demandés tout de suite
      });
      document.body.append(board);
      await new Promise((r) => setTimeout(r, 700)); // un toucher trop tôt après l'affichage est ignoré
      speech.stopSpeaking(); window.__sons.length = 0;
      const juste = [...board.querySelectorAll('.choice')];
      juste.forEach((b) => b.click()); juste.forEach((b) => b.click()); // l'enfant touche tout, très vite
      await file.attendreSilence(12000); await new Promise((r) => setTimeout(r, 900));
      out[code] = window.__sons.map((s) => ({ ...s }));
      board.cleanup?.(); board.remove();
      document.querySelector('.session-announce')?.remove(); document.querySelector('.session-end-card')?.remove();
    }
    i18n.setActiveLang(avant);
    return out;
  });
  for (const [code, sons] of Object.entries(res)) {
    const voix = sons.filter((s) => s.qui !== 'note');
    expect(voix.length, `${code} : le mot et un seul bravo`).toBe(2);
    const [mot, bravo] = voix;
    expect(mot.fin, `${code} : le mot est dit jusqu'au bout`).not.toBeNull();
    expect(bravo.debut, `${code} : le bravo attend la fin du mot`).toBeGreaterThanOrEqual(mot.fin - 60);
    const notes = sons.filter((s) => s.qui === 'note');
    expect(notes.length, `${code} : la petite musique est jouée`).toBeGreaterThan(0); // Lot AL (T01) : sans musique, la ligne suivante ne vérifiait rien
    for (const n of notes) expect(n.debut, `${code} : la musique attend la fin du mot`).toBeGreaterThanOrEqual(mot.fin - 60);
    if (code === 'dr') expect(voix.map((s) => s.qui), 'darija : la vraie voix, pas celle du téléphone').toEqual(['enregistré', 'enregistré']);
  }
});
