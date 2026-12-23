// Lot R (v10.88) — « Des exercices construits comme dans les études sérieuses ».
// Vérifie dans le vrai navigateur : toucher involontaire ignoré, célébrations adaptées,
// fin de séance avec Encore / Fini, consignes traduites en arabe, et absence de confettis en mode calme.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, HOME_TILE_TALK, unlockParent, openGoal, trialsOf } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

async function boot(page) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
}

test('Lot R-bis défaut 1 : 5 essais B.1 enregistrent la vraie cible affichée, jamais « _ »', async ({ page }) => {
  await boot(page);
  await unlockParent(page);
  await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    widgets.markGameDemoSeen('B.1', { persist: false });
    widgets.setHintDelaySec(0, { persist: false });
  });
  await openGoal(page, 'B.1');
  const shown = [];
  for (let i = 0; i < 5; i += 1) {
    const model = page.locator('.exercise-body .model-card .concept-visual[data-concept]').first();
    await expect(model).toBeVisible();
    const target = await model.getAttribute('data-concept');
    shown.push(target);
    // Anti-tremblement (L R-29) : attendre plus de 400 ms après l'affichage.
    await page.waitForTimeout(460);
    await page.locator('.exercise-body .choices .choice').filter({ has: page.locator(`.concept-visual[data-concept="${target}"]`) }).click();
    await expect.poll(async () => (await trialsOf(page, 'B.1')).length).toBe(i + 1);
    if (i < 4) {
      // Le jeu suivant arrive après 2 s, et après la fin du mot et du bravo (Lot AF).
      await expect(page.locator('.exercise-body .choices .choice.right')).toHaveCount(0, { timeout: 12_000 });
    }
  }
  const trials = await trialsOf(page, 'B.1');
  expect(trials.length).toBe(5);
  const recorded = trials.map((t) => t.meta.target);
  expect(recorded).toEqual(shown);
  expect(recorded.every((id) => typeof id === 'string' && id.length > 0 && id !== '_')).toBe(true);
});

test('Lot R-bis défaut 1 : une nouvelle cible reçoit la main après 3 s (Lot AD) après 10 essais d’autres cibles', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    widgets.setHintDelaySec(3, { persist: false });
    widgets.markGameDemoSeen('R-HAND', { persist: false });
    const targets = {};
    for (let i = 0; i < 10; i += 1) targets[`cible-${i}`] = { presentations: 8, errorless: 2 };
    // Ancien défaut : toutes les cibles partageaient « _ » déjà vu 8 fois.
    targets._ = { presentations: 8, errorless: 2 };
    ct.setTrialState('R-HAND', { targets, trialCount: 10 });
    const board = widgets.choiceBoard({
      gameId: 'R-HAND',
      targetId: 'nouvelle-cible',
      cols: 2,
      choices: [
        { correct: true, render: () => document.createElement('span') },
        { correct: false, render: () => document.createElement('span') },
      ],
      onAnswer: () => {},
    });
    document.body.append(board);
    const start = performance.now();
    let elapsed = null;
    for (let i = 0; i < 250; i += 1) { // Lot AD : aide après 3 s
      if (board.querySelector('.choice-hand-hint.help-hand')) { elapsed = performance.now() - start; break; }
      await new Promise((r) => setTimeout(r, 20));
    }
    board.cleanup?.();
    board.remove();
    return { elapsed, state: ct.getTrialState('R-HAND') };
  });
  expect(res.elapsed).not.toBeNull();
  expect(res.elapsed).toBeGreaterThanOrEqual(2800); // Lot AD : 3 s pour essayer, jamais à 0 s
  expect(res.elapsed).toBeLessThan(4500);
});

test('Lot R-bis défaut 2 : sans erreur à 35 %, la bonne réponse = avec aide, bravo doux sans étoile', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const ar = await import(new URL('modules/auto-rating.js', location.href).href);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    widgets.setHintDelaySec(0, { persist: false });
    ct.setHelpTypeFor('R-SE1', 'sans-erreur', { persist: false });
    widgets.markGameDemoSeen('R-SE1', { persist: false });
    ct.setTrialState('R-SE1', { targets: { cible: { presentations: 4, errorless: 0 } }, trialCount: 4 });
    let outcome = null;
    const board = widgets.choiceBoard({
      gameId: 'R-SE1', targetId: 'cible', cols: 2,
      choices: [
        { correct: true, label: 'Bon', targetId: 'cible' },
        { correct: false, label: 'Trap', targetId: 'trap' },
      ],
      onAnswer: (first, choice, o) => { outcome = o; },
    });
    document.body.append(board);
    const buttons = Array.from(board.querySelectorAll('.choice'));
    const trap = buttons.find((b) => (b.textContent || '').includes('Trap'));
    const good = buttons.find((b) => (b.textContent || '').includes('Bon'));
    const opacity = trap.style.opacity;
    await wait(460);
    good.click();
    const celebration = { ...(globalThis.__kaliCelebration || {}) };
    const trial = await ar.rateFromOutcome('R-SE1', outcome, { item: 'cible' });
    board.cleanup?.();
    board.remove();
    document.querySelector('.session-announce')?.remove();
    document.querySelector('.session-end-card')?.remove();
    return { opacity, outcome, celebration, trial: { result: trial.result, meta: trial.meta } };
  });
  expect(res.opacity).toBe('0.35');
  expect(res.outcome.helped).toBe(true);
  expect(res.outcome.erred).toBe(false);
  expect(res.outcome.firstTry).toBe(false);
  expect(res.outcome.status).toBe('avec_aide');
  expect(res.outcome.helpType).toBe('sans-erreur');
  expect(res.celebration.type).toBe('soft');
  expect(res.celebration.star).toBe(false);
  expect(res.celebration.confetti).toBe(0);
  expect(res.trial.result).toBe('prompt');
  expect(res.trial.meta.helpType).toBe('sans-erreur');
  expect(res.trial.meta.aide).toBe('avec_aide');
});

test('Lot R-bis défaut 2 : sans erreur à 100 %, toucher le piège puis réussir = non réussi, sans signal négatif', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const ar = await import(new URL('modules/auto-rating.js', location.href).href);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    widgets.setHintDelaySec(0, { persist: false });
    ct.setHelpTypeFor('R-SE2', 'sans-erreur', { persist: false });
    widgets.markGameDemoSeen('R-SE2', { persist: false });
    ct.setTrialState('R-SE2', { targets: { cible: { presentations: 4, errorless: 2 } }, trialCount: 4 });
    let outcome = null;
    const board = widgets.choiceBoard({
      gameId: 'R-SE2', targetId: 'cible', cols: 2,
      choices: [
        { correct: true, label: 'Bon', targetId: 'cible' },
        { correct: false, label: 'Trap', targetId: 'trap' },
      ],
      onAnswer: (first, choice, o) => { outcome = o; },
    });
    document.body.append(board);
    const buttons = Array.from(board.querySelectorAll('.choice'));
    const trap = buttons.find((b) => (b.textContent || '').includes('Trap'));
    const good = buttons.find((b) => (b.textContent || '').includes('Bon'));
    const opacity = trap.style.opacity;
    await wait(460);
    trap.click();
    const negativeUi = board.querySelectorAll('.choice.error, .choice.wrong, .choice.shake').length;
    const trapHasNegativeClass = /error|wrong|shake/.test(trap.className);
    await wait(10);
    good.click();
    const celebration = { ...(globalThis.__kaliCelebration || {}) };
    const trial = await ar.rateFromOutcome('R-SE2', outcome, { item: 'cible' });
    board.cleanup?.();
    board.remove();
    document.querySelector('.session-announce')?.remove();
    document.querySelector('.session-end-card')?.remove();
    return { opacity, negativeUi, trapHasNegativeClass, outcome, celebration, trial: { result: trial.result, meta: trial.meta } };
  });
  expect(res.opacity).toBe('1');
  expect(res.negativeUi).toBe(0);
  expect(res.trapHasNegativeClass).toBe(false);
  expect(res.outcome.erred).toBe(true);
  expect(res.outcome.helped).toBe(false);
  expect(res.outcome.status).toBe('apres_erreur');
  expect(res.celebration.type).toBe('none');
  expect(res.celebration.star).toBe(false);
  expect(res.trial.result).toBe('minus');
  expect(res.trial.meta.status).toBe('apres_erreur');
});

test('Lot R-bis défaut 4 : en mode enfant, la descente d’un niveau ne montre aucun message', async ({ page }) => {
  await boot(page);
  // Le jeu est ouvert par l'enfant pendant la descente : sur l'accueil, aucun message de jeu ne pouvait se voir.
  const titre = await page.evaluate(async () => {
    const levels = await import(new URL('modules/levels.js', location.href).href);
    const goals = await import(new URL('modules/goals.js', location.href).href);
    const i18n = await import(new URL('modules/section-i18n.js', location.href).href);
    levels.setLevel('B.1', 200);
    return i18n.goalTitle(goals.goalById('B.1'), 'fr');
  });
  await page.locator('#spaces [data-space="session"]').click();
  await page.locator('.kid-groups .kid-tile', { hasText: 'Je regarde' }).click();
  await page.locator('.goal-row.kid-goal').filter({ has: page.getByText(titre, { exact: true }) }).click();
  await expect(page.locator('.exercise-body .choices')).toBeVisible();
  await expect(page.locator('.kid-level-name')).toHaveText('Niveau 200');
  const res = await page.evaluate(async () => {
    const levels = await import(new URL('modules/levels.js', location.href).href);
    const aba = await import(new URL('modules/aba.js', location.href).href);
    const meta = { kind: 'target', target: 'cible-descente', stage: 4 };
    for (let i = 0; i < 10; i += 1) {
      await aba.recordTrial('B.1', 'plus', { item: null, meta, skipOutcome: true });
      await aba.recordTrial('B.1', 'minus', { item: null, meta, skipOutcome: true });
    }
    for (let i = 0; i < 3; i += 1) {
      await aba.recordTrial('B.1', 'minus', { item: null, meta, skipOutcome: true });
    }
    await aba.recordTrial('B.1', 'plus', { item: null, meta, skipOutcome: true });
    await new Promise((r) => setTimeout(r, 60));
    const state = levels.levelOf('B.1');
    return {
      parent: document.body.classList.contains('parent'),
      level: state.currentLevel,
      returnedTo: state.returnedTo,
      toasts: document.querySelectorAll('.level-toast').length,
    };
  });
  expect(res.parent).toBe(false);
  expect(res.level).toBe(199);
  expect(res.returnedTo).toBe(199);
  expect(res.toasts).toBe(0);
  // Seul le petit « Niveau 199 » change ; la phrase « Retour au niveau 199 pour consolider. » reste réservée à l'adulte.
  await expect(page.locator('.kid-level-name')).toHaveText('Niveau 199');
  await expect(page.locator('.level-return-note, .level-bar, .level-toast')).toHaveCount(0);
  await expect(page.locator('body')).not.toContainText('Retour au niveau');
});

test('Lot R : toucher < 400 ms ignoré, réussite seule = célébration pleine, après erreur = sobre sans étoile', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const mk = (goalId) => {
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
    // Cible déjà vue deux fois : l'aide n'arrive pas avant 3 s, donc la réussite est bien seule.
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
    return { afterQuick, first, cel1, afterError };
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
    const finis = [];
    document.addEventListener('kalimati-session-fini', (e) => { finis.push(e.detail.goalId); });
    const info = sp.maybeSessionUI('R-SESSION', 'ar');
    const card = document.querySelector('.session-end-card');
    const labels = card ? Array.from(card.querySelectorAll('button')).map((b) => b.textContent) : [];
    const encore = card ? Array.from(card.querySelectorAll('button')).find((b) => b.textContent === 'مرة أخرى') : null;
    if (encore) encore.click();
    const cardGone = !document.querySelector('.session-end-card');
    const apresEncore = { essais: ct.currentSessionCount('R-SESSION'), finis: [...finis] }; // « Encore » : une séance neuve
    // Douze essais de plus, puis « Fini » : la carte s'en va, l'application est prévenue, la carte ne revient pas ce jour-là.
    ct.setTrialState('R-SESSION', { ...state, session: { day: dayKey(), n: 12 } });
    sp.maybeSessionUI('R-SESSION', 'ar');
    const fini = Array.from(document.querySelectorAll('.session-end-card button')).find((b) => b.textContent === 'انتهى');
    if (fini) fini.click();
    const apresFini = { bouton: Boolean(fini), carte: Boolean(document.querySelector('.session-end-card')), finis: [...finis] };
    sp.maybeSessionUI('R-SESSION', 'ar');
    const revenue = Boolean(document.querySelector('.session-end-card'));
    const exI18n = await import(new URL('modules/ex-i18n.js', location.href).href);
    const arAsk = exI18n.exTx('Trouve le même :', 'ar');
    document.querySelector('.session-announce')?.remove();
    document.querySelector('.session-end-card')?.remove();
    return { info, labels, cardGone, apresEncore, apresFini, revenue, arAsk };
  });
  expect(res.info.finished).toBe(true);
  expect(res.info.remaining).toBe(0);
  expect(res.labels).toContain('مرة أخرى');
  expect(res.labels).toContain('انتهى');
  expect(res.cardGone).toBe(true);
  expect(res.apresEncore).toEqual({ essais: 0, finis: [] });
  expect(res.apresFini).toEqual({ bouton: true, carte: false, finis: ['R-SESSION'] });
  expect(res.revenue).toBe(false);
  expect(res.arAsk).toBe('نبحث عن نفس الشيء:'); // 11.07 (réponse 28)
});

test('Lot R : célébration sobre sans confettis en mode calme, graphiques par objectif présents', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    // Le thème par défaut cache déjà les confettis : on prend un thème qui les montre, sinon l'essai ne prouve rien.
    document.documentElement.dataset.theme = 'scolaire';
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    const pleine = widgets.autoNext(() => {}, { delay: 60000, celebration: { type: 'full', star: true, banner: true, confetti: 18 } });
    document.body.append(pleine);
    const vus = () => getComputedStyle(pleine.querySelector('.auto-next-confetti')).display !== 'none';
    const confettis = { normal: vus() };
    widgets.setCalmMode(true, { persist: false });
    confettis.calme = vus();
    widgets.setCalmMode(false, { persist: false });
    pleine.remove();
    const wrap = document.createElement('div');
    wrap.innerHTML = '<div class="auto-next auto-next-none"><span class="auto-next-confetti">x</span><span class="auto-next-stars">★</span></div>';
    document.body.append(wrap);
    const conf = wrap.querySelector('.auto-next-confetti');
    const stars = wrap.querySelector('.auto-next-stars');
    const hidden = getComputedStyle(conf).display === 'none' && getComputedStyle(stars).display === 'none';
    wrap.remove();
    const gc = await import(new URL('modules/goal-charts.js', location.href).href);
    const svg = gc.goalChartSvg(gc.goalChartData([], 'A', { days: 3, today: '2026-12-15' }));
    return { confettis, hidden, hasSvg: svg.includes('<svg') && svg.includes('Pas encore d’essai') };
  });
  expect(res.confettis).toEqual({ normal: true, calme: false });
  expect(res.hidden).toBe(true);
  expect(res.hasSvg).toBe(true);
});
