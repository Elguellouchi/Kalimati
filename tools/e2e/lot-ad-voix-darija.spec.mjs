// Lot AD (v10.98) — en darija, le jeu « Trouve le même » montre et dit le mot darija (« كاس »),
// avec la voix arabe ; en français, « verre » avec la voix française. Jamais un mot français lu par
// la voix arabe, jamais une consigne darija lue par la voix française. Voix du navigateur simulée.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, HOME_TILE_TALK } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

test('Lot AD : « Trouve le même » en darija dit « كاس » (voix arabe), en français « verre » (voix française)', async ({ page }) => {
  // Lot AD (voix Shimmer) : en darija, le mot peut être dit par le son livré voix/dr/jeu-verre.mp3.
  const mp3 = [];
  page.on('request', (r) => { if (r.url().includes('/voix/dr/jeu-verre.mp3')) mp3.push(r.url()); });
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  const res = await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    const i18n = await import(new URL('modules/section-i18n.js', location.href).href);
    const lang = await import(new URL('modules/languages.js', location.href).href);
    const speech = await import(new URL('speech.js', location.href).href);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const said = [];
    const fake = {
      speaking: false, pending: false,
      getVoices: () => [],
      resume() {}, cancel() {}, addEventListener() {},
      speak(u) { said.push({ text: u.text, lang: String(u.lang || '') }); setTimeout(() => { if (u.onend) u.onend(); }, 0); },
    };
    Object.defineProperty(window, 'speechSynthesis', { value: fake, configurable: true });
    widgets.setLevelChoiceProvider((goalId) => (String(goalId).startsWith('LAD-') ? { level: 1, choices: 2 } : null));
    const originalLang = i18n.getActiveLang();
    const originalScript = lang.getDarijaScript();
    const play = async (gameId, code) => {
      i18n.setActiveLang(code);
      widgets.markGameDemoSeen(gameId, { persist: false });
      const pic = (t) => () => { const s = document.createElement('span'); s.dataset.t = t; return s; };
      const board = widgets.choiceBoard({
        gameId, targetId: 'verre', targetWord: 'verre', cols: 2, praise: 'Bravo !',
        choices: [
          { correct: true, targetId: 'verre', word: 'verre', render: pic('verre') },
          { correct: false, targetId: 'assiette', word: 'assiette', render: pic('assiette') },
        ],
        onAnswer: () => {},
      });
      document.body.append(board);
      await wait(600);
      said.length = 0;
      board.querySelector('[data-t="verre"]').closest('.choice').click();
      await wait(900);
      const label = board.querySelector('.label.target-word');
      const out = { label: label ? label.textContent : null, said: said.slice() };
      board.cleanup?.();
      board.remove();
      document.querySelector('.session-announce')?.remove();
      document.querySelector('.session-end-card')?.remove();
      return out;
    };
    lang.setDarijaScript('arabe');
    const dr = await play('LAD-DR', 'dr');
    const shimmerUrl = speech.defaultVoiceUrl({ id: 'jeu-verre', fr: 'verre', ar: 'كاس' }, 'dr');
    const fr = await play('LAD-FR', 'fr');
    said.length = 0;
    await speech.speak('لقى لي كيف كيف');
    const ask = said.slice();
    i18n.setActiveLang(originalLang);
    lang.setDarijaScript(originalScript);
    return { dr, fr, ask, shimmerUrl };
  });
  // Darija : mot darija sous l'image, dit par la voix arabe ; aucun « verre » dit par la voix arabe.
  expect(res.dr.label).toBe('كاس');
  // Dit par le son Shimmer livré (index chargé et fichier demandé), sinon par la voix arabe du navigateur.
  // Lot AF : l'adresse porte l'empreinte du son ; la voix du téléphone n'est plus admise quand le son existe.
  const byShimmer = /^\.\/voix\/dr\/jeu-verre\.mp3\?h=[0-9a-f]{8}$/.test(res.shimmerUrl) && mp3.length > 0;
  const byPhone = res.dr.said.some((u) => u.text === 'كاس' && u.lang.startsWith('ar'));
  expect(byShimmer).toBe(true);
  expect(byPhone).toBe(false);
  expect(res.dr.said.some((u) => /[A-Za-z]/.test(u.text) && u.lang.startsWith('ar'))).toBe(false);
  // Français : « verre » par la voix française.
  expect(res.fr.label).toBe('verre');
  expect(res.fr.said.some((u) => u.text === 'verre' && u.lang.startsWith('fr'))).toBe(true);
  expect(res.fr.said.some((u) => /[\u0600-\u06FF]/.test(u.text) && !u.lang.startsWith('ar'))).toBe(false);
  // Consigne darija sans langue donnée : voix arabe.
  expect(res.ask).toHaveLength(1);
  expect(res.ask[0].lang.startsWith('ar')).toBe(true);
});
