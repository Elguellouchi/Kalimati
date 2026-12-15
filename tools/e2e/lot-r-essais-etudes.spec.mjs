// Lot R (v10.88) — « Des exercices construits comme dans les études sérieuses ».
// Vérifie dans le vrai navigateur : toucher involontaire ignoré, célébrations adaptées,
// fin de séance avec Encore / Fini, consignes traduites en arabe, et absence de confettis en mode calme.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, HOME_TILE_TALK } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

async function boot(page) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
}

test('Lot R : toucher < 400 ms ignoré, réussite seule = célébration pleine, après erreur = sobre sans étoile', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const mk = (goalId, correctFirst = true) => {
      const answers = [];
      const choices = [
        { id: 'a', label: 'Pomme', emoji: '🍎', correct: true },
        { id: 'b', label: 'Banane', emoji: '🍌', correct: false },
      ];
      const board = widgets.choiceBoard({ gameId: goalId, cols: 2, choices, onAnswer: (first) => answers.push(first) });
      document.body.append(board);
      return { board, answers };
    };
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    // Cible déjà vue deux fois : l'aide n'arrive qu'après 2 s, donc la réussite est bien seule.
    ct.setTrialState('R-TEST-1', { targets: { a: { presentations: 2 } }, trialCount: 1 });
    widgets.markGameDemoSeen('R-TEST-1', { persist: false });
    widgets.markGameDemoSeen('R-TEST-2', { persist: false });
    const quick = mk('R-TEST-1');
    const right = Array.from(quick.board.querySelectorAll('.choice')).find((b) => (b.textContent || '').includes('Pomme'));
    // Le premier toucher, immédiatement après l'affichage, est ignoré.
    right.click();
    const afterQuick = quick.answers.length;
    await wait(460);
    right.click();
    await wait(20);
    const first = quick.answers[0];
    const cel1 = { ...(globalThis.__kaliCelebration || {}) };
    quick.board.remove();
    // Deuxième plateau : erreur volontaire puis bonne réponse.
    const err = mk('R-TEST-2');
    const buttons = Array.from(err.board.querySelectorAll('.choice'));
    const wrong = buttons.find((b) => (b.textContent || '').includes('Banane'));
    const good = buttons.find((b) => (b.textContent || '').includes('Pomme'));
    await wait(460);
    wrong.click();
    good.click();
    await wait(20);
    const afterError = { first: err.answers[0], cel: { ...(globalThis.__kaliCelebration || {}) } };
    err.board.remove();
    document.querySelector('.session-announce')?.remove();
    document.querySelector('.session-end-card')?.remove();
    return { afterQuick, first, cel1, afterError, type: typeof ct.ignoreBoardTap };
  });
  expect(res.afterQuick).toBe(0);
  expect(res.first).toBe(true);
  expect(res.cel1.type).toBe('full');
  expect(res.cel1.star).toBe(true);
  expect(res.afterError.first).toBe(false);
  expect(res.afterError.cel.type).toBe('none');
  expect(res.afterError.cel.star).toBe(false);
});

test('Lot R : fin de séance à 12 essais avec Encore et Fini, carte traduite en arabe', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const sp = await import(new URL('modules/session-plan.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const { dayKey } = await import(new URL('modules/util.js', location.href).href);
    const { defaultTrialState } = await import(new URL('modules/trial-engine.js', location.href).href);
    const state = defaultTrialState();
    state.session = { day: dayKey(), n: 12 };
    ct.setTrialState('R-SESSION', state);
    let clicked = null;
    document.addEventListener('kalimati-session-fini', () => { clicked = 'fini'; }, { once: true });
    const info = sp.maybeSessionUI('R-SESSION', 'ar');
    const card = document.querySelector('.session-end-card');
    const labels = card ? Array.from(card.querySelectorAll('button')).map((b) => b.textContent) : [];
    const encore = card ? Array.from(card.querySelectorAll('button')).find((b) => b.textContent === 'مرة أخرى') : null;
    if (encore) encore.click();
    const cardGone = !document.querySelector('.session-end-card');
    const exI18n = await import(new URL('modules/ex-i18n.js', location.href).href);
    const arAsk = exI18n.exTx('Trouve le même :', 'ar');
    document.querySelector('.session-announce')?.remove();
    document.querySelector('.session-end-card')?.remove();
    return { info, labels, cardGone, arAsk };
  });
  expect(res.info.finished).toBe(true);
  expect(res.info.remaining).toBe(0);
  expect(res.labels).toContain('مرة أخرى');
  expect(res.labels).toContain('انتهى');
  expect(res.cardGone).toBe(true);
  expect(res.arAsk).toBe('اعثر على نفس الشيء:');
});

test('Lot R : célébration sobre sans confettis en mode calme, graphiques par objectif présents', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const wrap = document.createElement('div');
    wrap.innerHTML = '<div class="auto-next auto-next-none"><span class="auto-next-confetti">x</span><span class="auto-next-stars">★</span></div>';
    document.body.append(wrap);
    const conf = wrap.querySelector('.auto-next-confetti');
    const stars = wrap.querySelector('.auto-next-stars');
    const hidden = getComputedStyle(conf).display === 'none' && getComputedStyle(stars).display === 'none';
    wrap.remove();
    const gc = await import(new URL('modules/goal-charts.js', location.href).href);
    const svg = gc.goalChartSvg(gc.goalChartData([], 'A', { days: 3, today: '2026-12-15' }));
    return { hidden, hasSvg: svg.includes('<svg') && svg.includes('Pas encore d’essai') };
  });
  expect(res.hidden).toBe(true);
  expect(res.hasSvg).toBe(true);
});
