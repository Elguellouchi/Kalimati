// Lot S (v10.89) — « Essais branchés sur les études ».
// Vérifie dans le vrai navigateur les parcours réels : rotation sans 3 fois de suite, transfert
// après erreur, bravo égal sans étoile, fin de séance en darija latine et arabe, étape 6,
// voix de carte CAA câblée, absence de « lwld » / « الولد » et respect du mouvement réduit.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, HOME_TILE_TALK } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

async function boot(page) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
}

const SECTIONS = {
  B: 'B. Performance visuelle',
};

async function unlockParent(page) {
  await page.locator('#lock').focus();
  await page.keyboard.down('Space');
  await page.waitForTimeout(3100);
  await page.keyboard.up('Space');
  await expect(page.locator('body')).toHaveClass(/\bparent\b/);
}

async function openGoal(page, goalId) {
  await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
  const all = page.locator('.goal-filter[data-filter="all"]');
  await expect(all).toBeVisible();
  await all.click();
  const section = page.locator('details.dash-section').filter({ hasText: SECTIONS[goalId[0]] });
  await expect(section).toBeVisible();
  if (await section.getAttribute('open') === null) await section.locator('summary').click();
  const exactId = new RegExp(`^${goalId.replace('.', '\.')}$`);
  const row = section.locator('.dash-row').filter({ has: page.locator('strong', { hasText: exactId }) });
  await expect(row).toBeVisible();
  await row.click();
  await expect(page.locator('.exercise-body')).toBeVisible();
  await expect(page.locator('.level-bar')).toBeVisible();
}

async function trialsOf(page, goalId) {
  return page.evaluate(async (id) => {
    const db = await import(new URL('db.js', location.href).href);
    const rows = await db.getTrialsOf(id);
    return rows.sort((a, b) => (a.ts || 0) - (b.ts || 0)).map((t) => ({
      result: t.result, item: t.item, meta: t.meta || {},
    }));
  }, goalId);
}

async function cleanOverlays(page) {
  await page.evaluate(() => {
    document.querySelectorAll('.session-announce, .session-end-card, .level-toast').forEach((n) => n.remove());
  });
}

async function waitNextBoard(page) {
  // Le passage automatique remplace le plateau après 2 s (AUTO_NEXT_MS), et après la fin du mot et du bravo (Lot AF).
  await expect(page.locator('.exercise-body .choices .choice.right')).toHaveCount(0, { timeout: 12_000 });
}

async function dismissStickerPicker(page) {
  // À 5 étoiles cumulées, Nour offre un autocollant (comportement normal de l'appli).
  // On choisit un autocollant puis « Continuer » : les étoiles repartent à 0 pour la suite.
  const overlay = page.locator('.kid-overlay');
  if ((await overlay.count()) === 0) return;
  await overlay.locator('.theme-tile').first().click();
  await overlay.locator('.sticker-pick').first().click();
  await overlay.locator('button.ghost').last().click();
  await expect(overlay).toHaveCount(0, { timeout: 5000 });
}

const modelOf = (page) => page.locator('.exercise-body .model-card .concept-visual[data-concept]').first();
const correctChoiceOf = (page, target) => page.locator('.exercise-body .choices .choice')
  .filter({ has: page.locator(`.concept-visual[data-concept="${target}"]`) });

// 1. Jeu branché B.1 : 12 essais réels, jamais 3 fois de suite la même cible, cibles enregistrées.
test('Lot S : jeu branché B.1 — 12 essais sans 3 fois la même cible et cibles enregistrées', async ({ page }) => {
  test.setTimeout(120_000);
  await boot(page);
  await unlockParent(page);
  await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    widgets.markGameDemoSeen('B.1', { persist: false });
    widgets.setHintDelaySec(0, { persist: false });
  });
  await openGoal(page, 'B.1');
  const shown = [];
  for (let i = 0; i < 12; i += 1) {
    const model = modelOf(page);
    await expect(model).toBeVisible();
    const target = await model.getAttribute('data-concept');
    expect(typeof target === 'string' && target.length > 0 && target !== '_').toBe(true);
    shown.push(target);
    // Anti-tremblement : attendre plus de 400 ms après l'affichage.
    await page.waitForTimeout(460);
    await correctChoiceOf(page, target).click();
    await expect.poll(async () => (await trialsOf(page, 'B.1')).length, { timeout: 8000 }).toBe(i + 1);
    // Retire seulement le toast transitoire de niveau pour ne pas gêner les essais suivants.
    await page.evaluate(() => document.querySelectorAll('.level-toast').forEach((n) => n.remove()));
    if (i < 11) {
      await waitNextBoard(page);
      await dismissStickerPicker(page);
    }
  }
  const trials = await trialsOf(page, 'B.1');
  expect(trials.length).toBe(12);
  const recorded = trials.map((t) => t.meta.target);
  expect(recorded).toEqual(shown);
  expect(recorded.every((id) => typeof id === 'string' && id.length > 0 && id !== '_')).toBe(true);
  for (let i = 2; i < recorded.length; i += 1) {
    const triple = recorded[i] === recorded[i - 1] && recorded[i - 1] === recorded[i - 2];
    expect(triple, `3 fois de suite la cible ${recorded[i]} aux essais ${i - 1}-${i + 1}`).toBe(false);
  }
  await cleanOverlays(page);
});

// 2. Après une erreur puis la bonne image, la même cible revient en transfert dans 1 à 3 essais.
test('Lot S : après une erreur puis la bonne image, la même cible revient en transfert dans 1 à 3 essais', async ({ page }) => {
  test.setTimeout(90_000);
  await boot(page);
  await unlockParent(page);
  await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    widgets.markGameDemoSeen('B.1', { persist: false });
    widgets.setHintDelaySec(0, { persist: false });
  });
  await openGoal(page, 'B.1');
  const shown = [];
  const clickAnswer = async (index, wrongFirst = false) => {
    const model = modelOf(page);
    await expect(model).toBeVisible();
    const target = await model.getAttribute('data-concept');
    shown.push(target);
    await page.waitForTimeout(460);
    if (wrongFirst) {
      const wrong = page.locator('.exercise-body .choices .choice')
        .filter({ hasNot: page.locator(`.concept-visual[data-concept="${target}"]`) }).first();
      await wrong.click();
      await page.waitForTimeout(30);
    }
    await correctChoiceOf(page, target).click();
    await expect.poll(async () => (await trialsOf(page, 'B.1')).length, { timeout: 8000 }).toBe(index + 1);
    await page.evaluate(() => document.querySelectorAll('.level-toast').forEach((n) => n.remove()));
  };
  // Essai 1 : erreur volontaire puis bonne image.
  await clickAnswer(0, true);
  await waitNextBoard(page);
  // 4 essais suivants réussis pour laisser le transfert arriver et vérifier qu'il n'y en a qu'un.
  for (let i = 1; i <= 4; i += 1) {
    await clickAnswer(i);
    if (i < 4) await waitNextBoard(page);
  }
  const trials = await trialsOf(page, 'B.1');
  expect(trials.length).toBe(5);
  const first = trials[0];
  const t0 = shown[0];
  expect(first.result).toBe('minus');
  expect(first.meta.target).toBe(t0);
  expect(first.meta.erred).toBe(true);
  expect(first.meta.status).toBe('apres_erreur');
  expect(first.meta.kind).toBe('target');
  const following = trials.slice(1).map((t, idx) => ({ ...t, offset: idx + 1 }));
  const transfers = following.filter((t) => t.meta.kind === 'transfer');
  expect(transfers.length).toBe(1);
  const tr = transfers[0];
  expect(tr.offset).toBeGreaterThanOrEqual(1);
  expect(tr.offset).toBeLessThanOrEqual(3);
  expect(tr.meta.target).toBe(t0);
  expect(tr.result).toBe('plus');
  // Jamais en chaîne : aucun second transfert de la même cible après celui-ci.
  expect(following.filter((t) => t.offset > tr.offset && t.meta.kind === 'transfer')).toEqual([]);
  await cleanOverlays(page);
});

// 3. Bravo égal : même bravo plein pour aide et après erreur, sans étoile ; étoile réservée au seul.
test('Lot S : bravo égal — même fête sans étoile pour aide et après erreur, étoile réservée au seul', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const rk = await import(new URL('modules/rewards-kids.js', location.href).href);
    const charts = await import(new URL('modules/goal-charts.js', location.href).href);
    const db = await import(new URL('db.js', location.href).href);
    const { dayKey } = await import(new URL('modules/util.js', location.href).href);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    widgets.setHintDelaySec(3, { persist: false });
    const runBoard = async (gameId, { targetId = 'cible', helpType = 'main', state, afterError = false }) => {
      ct.setHelpTypeFor(gameId, helpType, { persist: false });
      widgets.markGameDemoSeen(gameId, { persist: false });
      ct.setTrialState(gameId, state);
      let outcome = null;
      const board = widgets.choiceBoard({
        gameId, targetId, cols: 2,
        choices: [
          { correct: true, label: 'Bon', targetId },
          { correct: false, label: 'Trap', targetId: 'trap' },
        ],
        onAnswer: (first, choice, o) => { outcome = o; },
      });
      document.body.append(board);
      const buttons = Array.from(board.querySelectorAll('.choice'));
      const trap = buttons.find((b) => (b.textContent || '').includes('Trap'));
      const good = buttons.find((b) => (b.textContent || '').includes('Bon'));
      await wait(460);
      if (afterError) {
        trap.click();
        await wait(20);
      }
      good.click();
      await wait(30);
      const celebration = { ...(globalThis.__kaliCelebration || {}) };
      const reward = rk.rewardState();
      board.cleanup?.();
      board.remove();
      document.querySelector('.session-announce')?.remove();
      document.querySelector('.session-end-card')?.remove();
      return { outcome, celebration, reward };
    };
    // Désactivé par défaut : aide = bravo doux, après erreur = aucun bravo, aucune étoile.
    await ct.setEqualPraise(false, { persist: false });
    const total0 = rk.rewardState().total;
    const helpedOff = await runBoard('LS-BE-1', {
      targetId: 'cible', helpType: 'sans-erreur',
      state: { targets: { cible: { presentations: 4, errorless: 0 } }, trialCount: 4 },
    });
    const errOff = await runBoard('LS-BE-2', {
      targetId: 'cible', helpType: 'main', afterError: true,
      state: { targets: { cible: { presentations: 4, errorless: 2 } }, trialCount: 4 },
    });
    const totalOff = rk.rewardState().total;
    // Activé et enregistré : même fête pleine que la réussite seule, mais sans étoile.
    await ct.setEqualPraise(true, { persist: true });
    const switches = await ct.refreshTrialSwitches();
    const storedEq = await db.getSetting('equalPraise');
    const total1 = rk.rewardState().total;
    const helpedOn = await runBoard('LS-BE-3', {
      targetId: 'cible', helpType: 'sans-erreur',
      state: { targets: { cible: { presentations: 4, errorless: 0 } }, trialCount: 4 },
    });
    const errOn = await runBoard('LS-BE-4', {
      targetId: 'cible', helpType: 'main', afterError: true,
      state: { targets: { cible: { presentations: 4, errorless: 2 } }, trialCount: 4 },
    });
    const total2 = rk.rewardState().total;
    // Réussite seule (cible connue, aide à 2 s non déclenchée avant 460 ms) : étoile cumulée +1.
    const soloOn = await runBoard('LS-BE-5', {
      targetId: 'cible', helpType: 'main',
      state: { targets: { cible: { presentations: 2, errorless: 2 } }, trialCount: 2 },
    });
    const total3 = rk.rewardState().total;
    const day = dayKey();
    const log = await charts.switchLog(db);
    const lastEq = log[log.length - 1] || null;
    await ct.setTrialSwitchFor('LS-SW-LOG', 'reviews', false, { persist: true });
    const log2 = await charts.switchLog(db);
    const lastSwitch = log2[log2.length - 1] || null;
    await ct.setEqualPraise(false, { persist: false });
    return {
      total0, totalOff, total1, total2, total3,
      helpedOff, errOff, helpedOn, errOn, soloOn,
      switches, storedEq, lastEq, lastSwitch, day,
    };
  });
  expect(res.helpedOff.outcome.status).toBe('avec_aide');
  expect(res.helpedOff.outcome.helped).toBe(true);
  expect(res.helpedOff.celebration).toEqual({ type: 'soft', star: false, banner: false, confetti: 0 });
  expect(res.errOff.outcome.status).toBe('apres_erreur');
  expect(res.errOff.outcome.erred).toBe(true);
  expect(res.errOff.celebration).toEqual({ type: 'none', star: false, banner: false, confetti: 0 });
  expect(res.totalOff).toBe(res.total0);

  expect(res.switches.equalPraise).toBe(true);
  expect(res.storedEq).toBe(true);
  expect(res.helpedOn.outcome.status).toBe('avec_aide');
  expect(res.helpedOn.celebration).toEqual({ type: 'full', star: false, banner: true, confetti: 18 });
  expect(res.errOn.outcome.status).toBe('apres_erreur');
  expect(res.errOn.celebration).toEqual({ type: 'full', star: false, banner: true, confetti: 18 });
  expect(res.total2).toBe(res.total1);
  expect(res.soloOn.outcome.firstTry).toBe(true);
  expect(res.soloOn.celebration).toEqual({ type: 'full', star: true, banner: true, confetti: 18 });
  expect(res.total3).toBe(res.total2 + 1);
  expect(res.lastEq).toMatchObject({ name: 'bravo-egal', value: true, day: res.day });
  expect(typeof res.lastEq.ts).toBe('number');
  expect(res.lastSwitch).toMatchObject({ name: 'revisions:LS-SW-LOG', value: false, day: res.day });
});

// 4. Fin de séance en darija latine et en darija arabe : les 5 textes sont les mêmes mots, ton doux.
test('Lot S : fin de séance en darija latine et arabe — mêmes 5 textes, Fini doux, arabe standard inchangé', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const sp = await import(new URL('modules/session-plan.js', location.href).href);
    const i18n = await import(new URL('modules/section-i18n.js', location.href).href);
    const lang = await import(new URL('modules/languages.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const { defaultTrialState } = await import(new URL('modules/trial-engine.js', location.href).href);
    const { dayKey } = await import(new URL('modules/util.js', location.href).href);
    const exI18n = await import(new URL('modules/ex-i18n.js', location.href).href);
    const originalScript = lang.getDarijaScript();
    const keys = ['sessionEnd', 'sessionDoneNote', 'sessionEncore', 'sessionFini', 'sessionRemaining'];
    const read = (code) => Object.fromEntries(keys.map((k) => [k, i18n.tx(k, code,
      k === 'sessionDoneNote' ? { n: 3 } : (k === 'sessionRemaining' ? { n: 2 } : undefined))]));
    const cardInfo = (card) => {
      const buttons = card ? Array.from(card.querySelectorAll('button')) : [];
      const fini = buttons.find((b) => b.classList.contains('ghost')) || buttons[1] || null;
      return {
        title: card?.querySelector('.session-end-title')?.textContent || '',
        note: card?.querySelector('.note')?.textContent || '',
        labels: buttons.map((b) => b.textContent),
        finiClass: fini ? fini.className : '',
        text: card?.innerText || '',
      };
    };
    const out = {
      latin: {}, arabe: {}, ar: {}, cards: {}, announce: {}, ex: {},
      finiEvent: false, lwldFound: [],
    };
    const scan = (label, text) => {
      if (text && (/lwld/i.test(text) || text.includes('الولد'))) out.lwldFound.push(label);
    };
    try {
      // --- Darija latine ---
      lang.setDarijaScript('latin');
      out.latin = read('dr');
      keys.forEach((k) => scan(`tx latin ${k}`, out.latin[k]));
      out.ex.drAskLatin = exI18n.exTx('Trouve le même :', 'dr');
      const cardL = sp.sessionEndCard({ length: 3, lang: 'dr', onEncore: () => {}, onFini: () => {} });
      document.body.append(cardL);
      out.cards.latin = cardInfo(cardL);
      scan('card latin', out.cards.latin.text);
      cardL.remove();
      await ct.setSessionLengthFor(12);
      const stRem = defaultTrialState();
      stRem.session = { day: dayKey(), n: 10 };
      ct.setTrialState('LS-REM-DR', stRem);
      const infoRemL = sp.maybeSessionUI('LS-REM-DR', 'dr');
      const annL = document.querySelector('.session-announce');
      out.announce.latin = { text: annL ? annL.textContent : null, info: infoRemL };
      scan('announce latin', out.announce.latin.text);
      annL?.remove();
      await ct.setSessionLengthFor(3);
      const stL = defaultTrialState();
      stL.session = { day: dayKey(), n: 3 };
      ct.setTrialState('LS-SESS-DR', stL);
      const infoL = sp.maybeSessionUI('LS-SESS-DR', 'dr');
      const cardMaybeL = document.querySelector('.session-end-card');
      out.cards.maybeLatin = { ...cardInfo(cardMaybeL), exists: !!cardMaybeL, info: infoL };
      scan('card maybe latin', out.cards.maybeLatin.text);
      cardMaybeL?.remove();

      // --- Darija arabe ---
      lang.setDarijaScript('arabe');
      out.arabe = read('dr');
      keys.forEach((k) => scan(`tx arabe ${k}`, out.arabe[k]));
      out.ex.drAskArabe = exI18n.exTx('Trouve le même :', 'dr');
      const cardA = sp.sessionEndCard({ length: 3, lang: 'dr', onEncore: () => {}, onFini: () => {} });
      document.body.append(cardA);
      out.cards.arabe = cardInfo(cardA);
      scan('card arabe', out.cards.arabe.text);
      cardA.remove();
      await ct.setSessionLengthFor(12);
      const stRemA = defaultTrialState();
      stRemA.session = { day: dayKey(), n: 10 };
      ct.setTrialState('LS-REM-DR-A', stRemA);
      sp.maybeSessionUI('LS-REM-DR-A', 'dr');
      const annA = document.querySelector('.session-announce');
      out.announce.arabe = annA ? annA.textContent : null;
      scan('announce arabe', out.announce.arabe);
      annA?.remove();
      await ct.setSessionLengthFor(3);
      const stA = defaultTrialState();
      stA.session = { day: dayKey(), n: 3 };
      ct.setTrialState('LS-SESS-DR-A', stA);
      let fired = false;
      const onFini = () => { fired = true; };
      document.addEventListener('kalimati-session-fini', onFini, { once: true });
      const infoA = sp.maybeSessionUI('LS-SESS-DR-A', 'dr');
      const cardMaybeA = document.querySelector('.session-end-card');
      const titlesA = cardMaybeA ? cardInfo(cardMaybeA) : null;
      const finiBtn = cardMaybeA ? Array.from(cardMaybeA.querySelectorAll('button')).find((b) => b.textContent === 'سالينا') : null;
      if (finiBtn) finiBtn.click();
      out.finiEvent = fired;
      out.cards.maybeArabe = {
        ...(titlesA || { title: '', note: '', labels: [], finiClass: '', text: '' }),
        exists: !!cardMaybeA, info: infoA, gone: !document.querySelector('.session-end-card'),
      };
      document.removeEventListener('kalimati-session-fini', onFini);
      document.querySelector('.session-end-card')?.remove();

      // --- Arabe standard inchangé ---
      out.ar = read('ar');
      out.ex.arAsk = exI18n.exTx('Trouve le même :', 'ar');
    } finally {
      lang.setDarijaScript(originalScript);
      await ct.setSessionLengthFor(12);
      document.querySelectorAll('.session-announce, .session-end-card').forEach((n) => n.remove());
    }
    return out;
  });
  expect(res.latin).toEqual({
    sessionEnd: 'Salina lyoum', sessionDoneNote: '3 mo7awalat m3a b3dna',
    sessionEncore: 'Zid merra', sessionFini: 'Salina', sessionRemaining: 'Ba9i 2 mo7awalat w nweqfo',
  });
  expect(res.arabe).toEqual({
    sessionEnd: 'سالينا ليوم', sessionDoneNote: '3 محاولات مع بعضنا',
    sessionEncore: 'زيد مرة', sessionFini: 'سالينا', sessionRemaining: 'باقي 2 محاولات ونوقفو',
  });
  expect(res.ar).toEqual({
    sessionEnd: 'انتهينا لهذا اليوم', sessionDoneNote: '3 محاولات معاً',
    sessionEncore: 'مرة أخرى', sessionFini: 'انتهى', sessionRemaining: 'بقيت 2 محاولات ثم نتوقف',
  });
  // Cartes rendues : darija latine puis arabe, mêmes 5 mots au bon endroit.
  expect(res.cards.latin.title).toBe('🌙 Salina lyoum');
  expect(res.cards.latin.note).toBe('3 mo7awalat m3a b3dna');
  expect(res.cards.latin.labels).toEqual(['Zid merra', 'Salina']);
  expect(res.cards.latin.finiClass).toContain('ghost');
  expect(res.cards.latin.finiClass).not.toMatch(/danger|error|rouge/i);
  expect(res.cards.arabe.title).toBe('🌙 سالينا ليوم');
  expect(res.cards.arabe.note).toBe('3 محاولات مع بعضنا');
  expect(res.cards.arabe.labels).toEqual(['زيد مرة', 'سالينا']);
  expect(res.cards.arabe.finiClass).toContain('ghost');
  expect(res.cards.arabe.finiClass).not.toMatch(/danger|error|rouge/i);
  // Annonce « il reste 2 essais » rendue dans les deux écritures.
  expect(res.announce.latin.text).toBe('Ba9i 2 mo7awalat w nweqfo');
  expect(res.announce.latin.info).toMatchObject({ remaining: 2, announceEnd: true, finished: false });
  expect(res.announce.arabe).toBe('باقي 2 محاولات ونوقفو');
  // Carte de fin réelle via maybeSessionUI, puis bouton Fini doux.
  expect(res.cards.maybeLatin.exists).toBe(true);
  expect(res.cards.maybeLatin.title).toBe('🌙 Salina lyoum');
  expect(res.cards.maybeLatin.note).toBe('3 mo7awalat m3a b3dna');
  expect(res.cards.maybeLatin.labels).toEqual(['Zid merra', 'Salina']);
  expect(res.cards.maybeLatin.finiClass).toContain('ghost');
  expect(res.cards.maybeLatin.info).toMatchObject({ finished: true, remaining: 0 });
  expect(res.cards.maybeArabe.exists).toBe(true);
  expect(res.cards.maybeArabe.title).toBe('🌙 سالينا ليوم');
  expect(res.cards.maybeArabe.note).toBe('3 محاولات مع بعضنا');
  expect(res.cards.maybeArabe.labels).toEqual(['زيد مرة', 'سالينا']);
  expect(res.cards.maybeArabe.finiClass).toContain('ghost');
  expect(res.cards.maybeArabe.gone).toBe(true);
  expect(res.finiEvent).toBe(true);
  // Arabe standard et darija des consignes inchangés d'un test Lot R à l'autre.
  expect(res.ex.arAsk).toBe('اعثر على نفس الشيء:');
  expect(res.ex.drAskLatin).toBe('L9a li kif kif :');
  expect(res.ex.drAskArabe).toBe('لقى لي كيف كيف :');
  expect(res.lwldFound).toEqual([]);
});

// 5. Étape 6 : main secourable pour une cible nouvelle, aucune aide automatique pour une cible connue.
test('Lot S : étape 6 — main pour une cible nouvelle, aucune aide pour une cible connue ; voix CAA câblée', async ({ page }) => {
  await boot(page);
  const res = await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const speech = await import(new URL('speech.js', location.href).href);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    widgets.setLevelChoiceProvider((goalId) => (String(goalId).startsWith('LS-') ? { level: 751, choices: 2 } : null));
    widgets.setHintDelaySec(3, { persist: false });
    const runBoard = async (gameId, targetId, presentations) => {
      ct.setTrialState(gameId, { targets: { [targetId]: { presentations, errorless: 2 } }, trialCount: 4 });
      widgets.markGameDemoSeen(gameId, { persist: false });
      const board = widgets.choiceBoard({
        gameId, targetId, cols: 2,
        choices: [
          { correct: true, targetId, render: () => document.createElement('span') },
          { correct: false, targetId: 'autre', render: () => document.createElement('span') },
        ],
        onAnswer: () => {},
      });
      document.body.append(board);
      const start = performance.now();
      let helpAt = null;
      for (let i = 0; i < 250; i += 1) { // Lot AD : l'aide arrive après 3 s, plus jamais à 0 s
        if (board.querySelector('.choice-hand-hint.help-hand')) {
          helpAt = Math.round(performance.now() - start);
          break;
        }
        await wait(20);
      }
      const helpHand = board.querySelectorAll('.choice-hand-hint.help-hand').length;
      const hintOnCorrect = board.querySelectorAll('.choice.hint .choice-hand-hint.help-hand').length;
      board.cleanup?.();
      board.remove();
      document.querySelector('.session-announce')?.remove();
      document.querySelector('.session-end-card')?.remove();
      return { helpAt, helpHand, hintOnCorrect };
    };
    const fresh = await runBoard('LS-HAND6', 'nouvelle', 1);
    const known = await runBoard('LS-HAND6K', 'connue', 8);
    // Voix de carte CAA : recherche par id, vkey ou mot, catalogue actif, exports câblés.
    const card = { id: 'c-ls-chien', fr: 'Chien', vkey: 'v-ls-chien' };
    speech.setCardCatalog([card]);
    const byId = speech.findCardForTarget('c-ls-chien', '', []);
    const byVkey = speech.findCardForTarget('', 'v-ls-chien', []);
    const byWord = speech.findCardForTarget('', 'Chien', []);
    const unknown = speech.findCardForTarget('inconnu', '', []);
    speech.setCardCatalog([]);
    return {
      fresh, known,
      byId: byId && byId.id, byVkey: byVkey && byVkey.id, byWord: byWord && byWord.id,
      unknown: unknown ? unknown.id : null,
      hasSayTargetWord: typeof speech.sayTargetWord === 'function',
      hasSayCard: typeof speech.sayCard === 'function',
    };
  });
  expect(res.fresh.helpAt).not.toBeNull();
  expect(res.fresh.helpAt).toBeGreaterThanOrEqual(2800); // Lot AD : l'enfant a 3 s pour essayer
  expect(res.fresh.helpAt).toBeLessThan(4500);
  expect(res.fresh.helpHand).toBe(1);
  expect(res.fresh.hintOnCorrect).toBe(1);
  expect(res.known.helpAt).toBeNull();
  expect(res.known.helpHand).toBe(0);
  expect(res.byId).toBe('c-ls-chien');
  expect(res.byVkey).toBe('c-ls-chien');
  expect(res.byWord).toBe('c-ls-chien');
  expect(res.unknown).toBeNull();
  expect(res.hasSayTargetWord).toBe(true);
  expect(res.hasSayCard).toBe(true);
});

// 6. Mouvement réduit : la main d'aide reste fixe ; aucun texte « lwld » / « الولد »,
// aucun {name} affiché, et les phrases darija gardent ttfel / الطفل même avec un prénom de profil.
test('Lot S : mouvement réduit — main fixe, sans « lwld » / « الولد » ni {name}, ttfel / الطفل avec prénom', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page);
  const res = await page.evaluate(async () => {
    const widgets = await import(new URL('modules/widgets.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const sp = await import(new URL('modules/session-plan.js', location.href).href);
    const i18n = await import(new URL('modules/section-i18n.js', location.href).href);
    const lang = await import(new URL('modules/languages.js', location.href).href);
    const exI18n = await import(new URL('modules/ex-i18n.js', location.href).href);
    const aba = await import(new URL('modules/aba.js', location.href).href);
    const mirror = await import(new URL('modules/atelier-miroir.js', location.href).href);
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const reduced = widgets.isReducedMotion();
    widgets.setHintDelaySec(3, { persist: false });
    widgets.markGameDemoSeen('LS-RM', { persist: false });
    ct.setTrialState('LS-RM', { targets: { nouvelle: { presentations: 1, errorless: 2 } }, trialCount: 1 });
    const board = widgets.choiceBoard({
      gameId: 'LS-RM', targetId: 'nouvelle', cols: 2,
      choices: [
        { correct: true, targetId: 'nouvelle', render: () => document.createElement('span') },
        { correct: false, targetId: 'autre', render: () => document.createElement('span') },
      ],
      onAnswer: () => {},
    });
    document.body.append(board);
    let hand = null;
    for (let i = 0; i < 250; i += 1) { // Lot AD : aide après 3 s
      hand = board.querySelector('.choice-hand-hint.help-hand');
      if (hand) break;
      await wait(20);
    }
    const staticHand = !!hand && hand.classList.contains('choice-hand-static');
    const movingHand = board.querySelectorAll('.choice-hand-moving').length;
    board.cleanup?.();
    board.remove();
    // Textes rendus ou générés avec un prénom de profil : les mots darija restent neutres.
    const original = lang.getDarijaScript();
    const originalName = aba.profile.name;
    const texts = [];
    const targets = [];
    const add = (label, text) => { if (text) texts.push({ label, text: String(text) }); };
    const addTarget = (label, text, word) => {
      add(label, text);
      targets.push({ label, text: String(text || ''), word });
    };
    add('body', document.body.innerText || '');
    let mirrorCleanup = null;
    let mirrorRoot = null;
    try {
      aba.profile.name = 'Lina';
      for (const script of ['latin', 'arabe']) {
        lang.setDarijaScript(script);
        const word = script === 'latin' ? 'ttfel' : 'الطفل';
        for (const key of ['exCloudCount', 'exPointLetters', 'exMirrorNote']) {
          addTarget(`tx ${script} ${key}`, i18n.tx(key, 'dr'), word);
        }
        addTarget(`ask ${script}`, exI18n.exTx('Ne posez pas de question : attendez que l’enfant nomme l’image.', 'dr'), word);
        addTarget(`ask prénom ${script}`, exI18n.exTx('Ne posez pas de question : attendez que l’enfant nomme l’image.', 'dr', { name: 'Lina' }), word);
      }
      mirrorRoot = mirror.mirrorWorkshop({ lang: 'dr', parent: false, onCleanup: (fn) => { mirrorCleanup = fn; } });
      document.body.append(mirrorRoot);
      const mirrorNotes = Array.from(mirrorRoot.querySelectorAll('.atelier-adult .n4-consigne-dr')).map((n) => n.textContent);
      for (let i = 0; i < mirrorNotes.length; i += 1) addTarget(`mirror note ${i}`, mirrorNotes[i], 'الطفل');
      add('ask ar', exI18n.exTx('Trouve le même :', 'ar'));
      // Textes de séance inchangés.
      for (const key of ['sessionEnd', 'sessionDoneNote', 'sessionEncore', 'sessionFini', 'sessionRemaining']) {
        add(`session ${key}`, i18n.tx(key, 'dr', { n: 3 }));
      }
      const card = sp.sessionEndCard({ length: 3, lang: 'dr' });
      add('card', card.innerText);
    } finally {
      if (typeof mirrorCleanup === 'function') mirrorCleanup();
      mirrorRoot?.remove();
      aba.profile.name = originalName;
      lang.setDarijaScript(original);
    }
    const bad = texts.filter(({ text }) => /lwld/i.test(text) || text.includes('الولد') || /\{name\}/.test(text));
    const neutralBad = targets.filter(({ text, word }) => !text.includes(word) || text.includes('Lina') || /\{name\}/.test(text));
    document.querySelectorAll('.session-announce, .session-end-card').forEach((n) => n.remove());
    return { reduced, staticHand, movingHand, bad, neutralBad, count: texts.length, targetCount: targets.length };
  });
  expect(res.reduced).toBe(true);
  expect(res.staticHand).toBe(true);
  expect(res.movingHand).toBe(0);
  expect(res.bad).toEqual([]);
  expect(res.neutralBad).toEqual([]);
  expect(res.count).toBeGreaterThan(6);
  expect(res.targetCount).toBeGreaterThanOrEqual(11);
});
