// Lot Q (v10.87) — « Une vraie difficulté dans chaque exercice ».
// Vérifie dans le vrai navigateur, en mode parent, que chaque jeu traité change avec le niveau :
// distracteurs proches, modèle caché avec « 👀 Revoir », aide plus tardive, consignes qui montent,
// et que les jeux hors ligne (L Q-21) suivent aussi le niveau. Aucun test n'est sauté ni affaibli.
import { test, expect } from '@playwright/test';
import { SANS_CACHES, disableOfflineCache, HOME_TILE_TALK, unlockParent, openGoal, trialsOf, expectJeuOuvert } from './support.mjs';

test.beforeEach(async ({ page }, testInfo) => {
  if (testInfo.project.name === SANS_CACHES) await page.addInitScript(disableOfflineCache);
});

const LEVELS = [1, 51, 151, 301, 501, 751];
const CONFUSABLE_LETTERS = [['B', 'D', 'P', 'Q'], ['M', 'N'], ['E', 'F'], ['O', 'Q']];
const CONFUSABLE_SOUNDS = [['B', 'P'], ['D', 'T'], ['F', 'V'], ['M', 'N']];

async function boot(page, { offline = false } = {}) {
  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  await unlockParent(page);
  await expect(page.locator('#lock')).toHaveAttribute('aria-pressed', 'true');
  if (offline) {
    // L'écran Progrès arrive par import dynamique : on l'ouvre une fois avant de couper le réseau
    // (en usage réel le Service Worker garde ces modules ; ce profil sans caches ne les a pas encore).
    await page.locator('#spaces .space-btn').filter({ hasText: 'Progrès' }).click();
    await expect(page.locator('.goal-filter[data-filter="all"]')).toBeVisible();
    await page.context().setOffline(true);
    expect(await page.evaluate(() => navigator.onLine)).toBe(false);
  }
}

async function setLevel(page, level) {
  const badge = page.locator('.level-badge');
  const current = (await badge.textContent()) || '';
  if (new RegExp(`Niveau ${level}\\b`).test(current)) return;
  const input = page.locator('.level-bar input[aria-label="Aller au niveau"]');
  await expect(input).toBeVisible();
  // Appelle directement le gestionnaire « change » du champ (un seul saut, un seul essai tiré).
  await input.evaluate((el, value) => { el.value = String(value); el.onchange(); }, level);
  await expect(badge).toHaveText(new RegExp(`Niveau ${level}\\b`));
}

// Saute à un niveau et mesure dans la page, depuis le saut, quand l'élément se montre ou se cache (en millisecondes).
// Une attente fixe suivie d'une attente automatique acceptait tout délai plus court, ou plus long de 5 secondes.
async function sauterEtMesurer(page, level, selecteur, quand) {
  const ms = await page.evaluate(async ({ niveau, sel, etat }) => {
    const visible = () => [...document.querySelectorAll(sel)].some((el) => el.getClientRects().length > 0);
    const champ = document.querySelector('.level-bar input[aria-label="Aller au niveau"]');
    const depart = performance.now();
    champ.value = String(niveau);
    champ.onchange();
    if (visible() !== (etat === 'se cache')) return -1; // déjà caché, ou déjà montré, dès l'ouverture
    while (performance.now() - depart < 15000) {
      if (visible() === (etat === 'se montre')) return Math.round(performance.now() - depart);
      await new Promise((ok) => { setTimeout(ok, 25); });
    }
    return 99999;
  }, { niveau: level, sel: selecteur, etat: quand });
  await expect(page.locator('.level-badge')).toHaveText(new RegExp(`Niveau ${level}\\b`));
  return ms;
}

function expectDelai(ms, attendu, quoi) {
  expect(ms, `${quoi} : pas avant ${attendu} ms`).toBeGreaterThanOrEqual(attendu - 100);
  expect(ms, `${quoi} : vers ${attendu} ms`).toBeLessThan(attendu + 1500);
}

// Regarde sans arrêt pendant ce temps et rend tout ce qui est apparu. « toHaveCount(0) » attend que l'élément s'en aille :
// il ne prouve pas que l'élément n'est jamais venu.
async function vusPendant(page, ms, selecteur) {
  return page.evaluate(async ({ duree, sel }) => {
    const vus = new Set();
    const noter = () => document.querySelectorAll(sel).forEach((el) => vus.add(el.className));
    noter();
    const oeil = new MutationObserver(noter);
    oeil.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    await new Promise((ok) => { setTimeout(ok, duree); });
    oeil.disconnect();
    return [...vus];
  }, { duree: ms, sel: selecteur });
}

const MODELE_A_REVOIR = '.exercise-body .model-memory .model-memory-model';

// La bonne réponse du plateau affiché, écrite par l'application (data-target-id).
const cibleDuPlateau = (page) => page.locator('.exercise-body .choices').getAttribute('data-target-id');

async function waitTrialCount(page, goalId, n) {
  await expect.poll(async () => (await trialsOf(page, goalId)).length).toBe(n);
}

async function choiceEmojis(page) {
  return page.locator('.exercise-body .choices .choice').evaluateAll((els) => els.map((el) => {
    const visual = el.querySelector('.visual');
    return (visual && visual.dataset.emoji) || el.textContent.trim();
  }));
}

async function clickChoiceByLabel(page, label) {
  const idx = await page.locator('.exercise-body .choices .choice .label').evaluateAll((els, wanted) => els.findIndex((el) => el.textContent.trim() === wanted), label);
  expect(idx).toBeGreaterThanOrEqual(0);
  // Lot R (L R-29) : au-delà des 400 ms anti-tremblement après l'affichage du plateau.
  await page.waitForTimeout(450);
  await page.locator('.exercise-body .choices .choice').nth(idx).click();
}

async function callWidgets(page, fn, ...args) {
  return page.evaluate(async ({ name, params }) => {
    const mod = await import(new URL('modules/widgets.js', location.href).href);
    return mod[name](...params);
  }, { name: fn, params: args });
}

async function familyByAnswer(page) {
  const pairs = await allPairs(page);
  // Comme le jeu : une seule paire par réponse (le premier doublon rencontré garde sa famille).
  const map = new Map();
  for (const p of pairs) if (!map.has(p.b)) map.set(p.b, p.fam);
  return map;
}

async function pairForGoal(page, goalId) {
  return page.evaluate(async (id) => {
    const content = await import(new URL('modules/content.js', location.href).href);
    // L S-06 : la cible vient maintenant du moteur (pickTarget), plus du tirage direct.
    // On lit la cible réellement affichée sur le plateau, puis sa paire dans le contenu.
    const board = document.querySelector('.exercise-body .choices');
    const targetId = board && board.dataset ? board.dataset.targetId : '';
    let pair = targetId ? content.PAIRS.find((p) => p.id === targetId) : null;
    if (!pair) {
      const label = document.querySelector('.exercise-body .model-card .label');
      const a = label ? label.textContent.trim() : '';
      pair = content.PAIRS.find((p) => p.a.fr === a) || null;
    }
    if (!pair) throw new Error(`paire introuvable pour ${id}`);
    return { id: pair.id, a: pair.a.fr, b: pair.b.fr, fam: pair.fam };
  }, goalId);
}

async function allPairs(page) {
  return page.evaluate(async () => {
    const content = await import(new URL('modules/content.js', location.href).href);
    return content.PAIRS.map((p) => ({ a: p.a.fr, b: p.b.fr, fam: p.fam }));
  });
}

async function childName(page) {
  return page.evaluate(async () => {
    const aba = await import(new URL('modules/aba.js', location.href).href);
    return aba.childName();
  });
}

test('L Q-10 — B.1 : dessin, puis picto, puis photo, et pièges proches dès l’étape 3', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'B.1');

  const targetConcept = async () => {
    const el = page.locator('.exercise-body .model-card .concept-visual[data-concept]').first();
    await expect(el).toBeVisible();
    return el.getAttribute('data-concept');
  };
  const answer = async (mode, stage) => {
    const id = await targetConcept();
    const expectedCount = (await trialsOf(page, 'B.1')).length + 1;
    // Lot R (L R-29) : respecter le délai anti-tremblement de 400 ms après l'affichage.
    await page.waitForTimeout(450);
    await page.locator('.exercise-body .choices .choice').filter({ has: page.locator(`.concept-visual[data-concept="${id}"]`) }).click();
    await waitTrialCount(page, 'B.1', expectedCount);
    const trials = await trialsOf(page, 'B.1');
    expect(trials[trials.length - 1].meta.mode).toBe(mode);
    expect(trials[trials.length - 1].meta.form).toBe({ dessin: 'drawing', picto: 'picto2', photo: 'picto' }[mode]); // l'image des réponses
    expect(trials[trials.length - 1].meta.stage).toBe(stage);
  };

  // Étape 1 : dessin ↔ dessin.
  await answer('dessin', 1);
  // Étape 2 : pictogramme ↔ autre pictogramme.
  await setLevel(page, 51);
  await answer('picto', 2);
  // Étape 3 : photo ↔ pictogramme, avec au moins un distracteur de la même famille que la cible.
  await setLevel(page, 151);
  const targetId = await targetConcept();
  const choiceIds = await page.locator('.exercise-body .choices .choice .concept-visual[data-concept]').evaluateAll((els) => els.map((el) => el.dataset.concept));
  expect(choiceIds.length).toBe(4);
  const cats = await page.evaluate(async (ids) => {
    const catalog = await import(new URL('modules/catalog.js', location.href).href);
    const map = Object.fromEntries(catalog.CATALOG.map((c) => [c.id, c.cat]));
    return ids.map((id) => map[id] || null);
  }, choiceIds);
  const targetCat = cats[choiceIds.indexOf(targetId)];
  const closeCats = choiceIds.filter((id, i) => id !== targetId && cats[i] === targetCat).length;
  expect(closeCats).toBeGreaterThanOrEqual(1);
  await answer('photo', 3);
});

test('L Q-01 — les distracteurs proches arrivent étape 3, moitié étape 4, tous étape 5-6 (B.4)', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'B.4');
  const familyByB = await familyByAnswer(page);
  const closeForLevel = async (level, expectedAtLeast) => {
    await setLevel(page, level);
    const labels = await page.locator('.exercise-body .model-card .label').first().textContent();
    const pair = await pairForGoal(page, 'B.4');
    expect(labels.trim()).toBe(pair.a);
    const choices = await page.locator('.exercise-body .choices .choice .label').evaluateAll((els) => els.map((e) => e.textContent.trim()));
    const shown = choices.length;
    const close = choices.filter((b) => b !== pair.b && familyByB.get(b) === pair.fam).length;
    if (expectedAtLeast === 'all-available') {
      // Les réponses de la même famille que le jeu a le droit de proposer : jamais une image qui irait aussi avec le départ
      // (Lot AL, A11-17, A15-03). Sans cette règle, l'attente était fausse pour 15 paires sur 80.
      const possibles = await page.evaluate(async (paireId) => {
        const { PAIRS } = await import(new URL('modules/content.js', location.href).href);
        const { autresReponses } = await import(new URL('modules/ex-visual.js', location.href).href);
        const { vaAussi } = await import(new URL('modules/jeux-outils.js', location.href).href);
        const paire = PAIRS.find((p) => p.id === paireId);
        return autresReponses(paire, PAIRS).filter((x) => !vaAussi(paire.a, x.b)).map((x) => x.b.fr);
      }, pair.id);
      const memeFamille = new Set(possibles.filter((b) => b !== pair.b && familyByB.get(b) === pair.fam));
      expect(memeFamille.size).toBeGreaterThan(0);
      expect(close).toBe(Math.min(shown - 1, memeFamille.size));
    } else if (expectedAtLeast === 'aucun') {
      expect(close).toBe(0);
    } else if (expectedAtLeast === 'half') {
      expect(close).toBeGreaterThanOrEqual(Math.ceil((shown - 1) / 2));
    } else {
      expect(close).toBeGreaterThanOrEqual(expectedAtLeast);
    }
    return { pair, choices, close };
  };

  await closeForLevel(1, 'aucun'); // « au moins 0 » était toujours vrai
  await closeForLevel(51, 'aucun');
  await closeForLevel(151, 1);
  await closeForLevel(301, 'half');
  await closeForLevel(501, 'all-available');
  await closeForLevel(751, 'all-available');
});

test('L Q-02 — modèle caché 5 s / 3 s / 2 s et « 👀 Revoir » compte comme aide sans étoile', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'B.1');

  // Étape 4 (301) : modèle visible 5 s, puis caché ; « 👀 Revoir » le réaffiche.
  const model = page.locator('.exercise-body .model-memory .model-card');
  expectDelai(await sauterEtMesurer(page, 301, MODELE_A_REVOIR, 'se cache'), 5000, 'étape 4, modèle caché');
  await expect(model).toBeHidden();
  const reveal = page.locator('.exercise-body .model-memory .model-reveal');
  await expect(reveal).toBeVisible();
  await expect(reveal).toHaveText('👀 Revoir');
  await reveal.click();
  await expect(model).toBeVisible();

  // Répondre juste après « Revoir » = avec aide, pas d'étoile.
  const id = await page.locator('.exercise-body .model-memory .model-card .concept-visual[data-concept]').getAttribute('data-concept');
  await page.locator('.exercise-body .choices .choice').filter({ has: page.locator(`.concept-visual[data-concept="${id}"]`) }).click();
  await waitTrialCount(page, 'B.1', 1);
  const trial = (await trialsOf(page, 'B.1'))[0];
  expect(trial.result).toBe('prompt');
  expect(trial.prompt).toBe('aide-visuelle');
  expect(trial.meta.aide).toBe('avec_aide');
  expect(trial.meta.score).toBe(0.5);
  await expect(page.locator('.star-bar .kid-star.on')).toHaveCount(0);

  // Étape 5 (501) : 3 s.
  expectDelai(await sauterEtMesurer(page, 501, MODELE_A_REVOIR, 'se cache'), 3000, 'étape 5, modèle caché');
  await expect(model).toBeHidden();
  await expect(reveal).toBeVisible();

  // Étape 6 (751) : 2 s.
  expectDelai(await sauterEtMesurer(page, 751, MODELE_A_REVOIR, 'se cache'), 2000, 'étape 6, modèle caché');
  await expect(model).toBeHidden();
  await expect(reveal).toBeVisible();
});

test('L Q-03 — aide de l’adulte +2 s étape 4, +4 s étape 5 (base 3 s)', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'B.1');
  await callWidgets(page, 'setHintDelaySec', 3, { persist: false });
  await callWidgets(page, 'markGameDemoSeen', 'B.1'); // Lot AL (A11-50) : la démonstration n'est « vue » que montrée ; ici on mesure l'aide seule
  const MAIN = '.exercise-body .choice-hand-hint.help-hand';

  // Lot R (L R-05) puis Lot AD : sur une cible nouvelle, la main arrive après 3 s (plus jamais à 0 s).
  expectDelai(await sauterEtMesurer(page, 301, MAIN, 'se montre'), 3000, 'cible nouvelle, main');

  // Cible déjà vue 4 fois : les délais de l'adulte s'appliquent (+2 s étape 4, +4 s étape 5).
  // L S-06 : la cible vient du moteur ; on marque comme connues toutes les cibles possibles de B.1.
  await page.evaluate(async () => {
    const catalog = await import(new URL('modules/catalog.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const targets = {};
    catalog.CATALOG.forEach((c) => { targets[c.id] = { presentations: 4 }; });
    ct.setTrialState('B.1', { targets, targetOrder: [], trialCount: 4 });
  });

  // Étape 4 : 3 s + 2 s = 5 s. Étape 5 : 3 s + 4 s = 7 s.
  expectDelai(await sauterEtMesurer(page, 302, MAIN, 'se montre'), 5000, 'étape 4, main');
  expectDelai(await sauterEtMesurer(page, 501, MAIN, 'se montre'), 7000, 'étape 5, main');
});

test('L Q-03 — étape 6 sans main automatique et « Pas d’aide » ne montre jamais la main', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'B.1');
  await callWidgets(page, 'setHintDelaySec', 3, { persist: false });

  // Étape 6, comme première ouverture (démo remise à zéro) : ni démo, ni main pour une cible connue, même au-delà de 7 s.
  // L S-10 : l'aide immédiate reste permise pour une cible vraiment nouvelle (2 premières présentations),
  // cas couvert par le test Lot S dédié ; ici la cible est marquée connue.
  await setLevel(page, 751);
  await callWidgets(page, 'resetGameDemos', 'B.1');
  await page.evaluate(async () => {
    const catalog = await import(new URL('modules/catalog.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const targets = {};
    catalog.CATALOG.forEach((c) => { targets[c.id] = { presentations: 4 }; });
    ct.setTrialState('B.1', { targets, targetOrder: [], trialCount: 4 });
  });
  const AIDES = '.exercise-body .choice-hand-hint, .exercise-body .choice-demo, .exercise-body .choice-hint';
  await setLevel(page, 760);
  expect(await vusPendant(page, 7300, AIDES), 'étape 6 : ni démonstration, ni main').toEqual([]);

  // « Pas d'aide » (0) : même à l'étape 1, aucune main n'apparaît, à aucun moment. La démonstration muette du premier lancement
  // est un autre réglage : elle est marquée vue ici (sinon sa main se montre de 3 s à 5,5 s, même avec « Pas d'aide »).
  await callWidgets(page, 'setHintDelaySec', 0, { persist: false });
  await callWidgets(page, 'markGameDemoSeen', 'B.1');
  await setLevel(page, 1);
  expect(await vusPendant(page, 7000, AIDES), '« Pas d’aide » : aucune main').toEqual([]);
});

test('L Q-11 — B.2 puzzle : 4, 6, 9, 12, 16, 20 pièces et aperçu caché étape 4+', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'B.2');
  const pieces = [4, 6, 9, 12, 16, 20];
  for (let i = 0; i < LEVELS.length; i += 1) {
    const level = LEVELS[i];
    await setLevel(page, level);
    await expect.poll(() => page.locator('.exercise-body .puzzle-piece').count()).toBe(pieces[i]);
    if (level < 301) {
      await expect(page.locator('.exercise-body .model-card')).toBeVisible();
      await expect(page.locator('.exercise-body .model-memory')).toHaveCount(0);
    } else {
      await expect(page.locator('.exercise-body .model-memory .model-card')).toBeVisible();
      await expect(page.locator('.exercise-body .model-memory .model-reveal')).toHaveCount(1);
    }
  }
  // Étape 6 : l'aperçu se cache vraiment (2 s), et « Revoir » apparaît.
  await expect(page.locator('.exercise-body .model-memory .model-card')).toBeHidden();
  await expect(page.locator('.exercise-body .model-memory .model-reveal')).toBeVisible();
});

test('L Q-12 — B.3 cubes : modèle visible étape 4, caché étape 5+ et « Revoir » = aide', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'B.3');
  await setLevel(page, 301);
  await expect(page.locator('.exercise-body .model-memory')).toHaveCount(0);
  await expect(page.locator('.exercise-body .model-reveal')).toHaveCount(0);
  await expect(page.locator('.exercise-body .model-stage .tower, .exercise-body .model-stage .cube-row, .exercise-body .model-stage .pyramid').first()).toBeVisible();

  expectDelai(await sauterEtMesurer(page, 501, MODELE_A_REVOIR, 'se cache'), 3000, 'étape 5, cubes cachés');
  await expect(page.locator('.exercise-body .model-memory .model-hidden')).toHaveCount(1);
  await page.locator('.exercise-body .model-memory .model-reveal').click();
  await expect(page.locator('.exercise-body .model-memory .model-hidden')).toHaveCount(0);
  await page.locator('.exercise-body .rating .rate-plus').click();
  await waitTrialCount(page, 'B.3', 1);
  const trial = (await trialsOf(page, 'B.3'))[0];
  expect(trial.result).toBe('prompt');
  expect(trial.meta.aide).toBe('avec_aide');

  expectDelai(await sauterEtMesurer(page, 751, MODELE_A_REVOIR, 'se cache'), 2000, 'étape 6, cubes cachés');
  await expect(page.locator('.exercise-body .model-memory .model-hidden')).toHaveCount(1);
  await expect(page.locator('.exercise-body .model-memory .model-reveal')).toBeVisible();
});

test('L Q-13 — C.4 étape 4 : plus d’image ni de texte du mot, 🔊 ne compte pas comme aide', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'C.4');

  // Étape 3 : image de départ visible + distracteurs proches.
  await setLevel(page, 151);
  const pair3 = await pairForGoal(page, 'C.4');
  const model = page.locator('.exercise-body .model-card');
  await expect(model).toBeVisible();
  await expect(model.locator('.label')).toHaveText(pair3.a);
  const choices3 = await page.locator('.exercise-body .choices .choice .label').evaluateAll((els) => els.map((e) => e.textContent.trim()));
  const famByB = await familyByAnswer(page);
  expect(choices3.filter((b) => b !== pair3.b && famByB.get(b) === pair3.fam).length).toBeGreaterThanOrEqual(1);

  // Lot R (L R-05) : pour vérifier que 🔊 n'est pas une aide, la cible ne doit pas être « nouvelle »
  // (sinon la main d'aide arrive tout de suite). On marque déjà vues 4 fois toutes les paires au niveau 301.
  await page.evaluate(async () => {
    const content = await import(new URL('modules/content.js', location.href).href);
    const ct = await import(new URL('modules/choice-trial.js', location.href).href);
    const targets = {};
    content.PAIRS.forEach((p) => { targets[p.id] = { presentations: 4 }; });
    ct.setTrialState('C.4', { targets, targetOrder: [], trialCount: 4 });
  });

  // Étape 4 (301) : aucune image de départ, aucun texte du mot, le bouton 🔊 reste.
  await setLevel(page, 301);
  const pair4 = await pairForGoal(page, 'C.4');
  await expect(page.locator('.exercise-body .model-card')).toHaveCount(0);
  await expect(page.locator('.exercise-body .model-memory')).toHaveCount(0);
  const ask = page.locator('.exercise-body .ask');
  await expect(ask.locator('button', { hasText: '🔊' })).toBeVisible();
  const askText = await ask.innerText();
  expect(askText).not.toContain(pair4.a);
  expect(askText).not.toContain('Montre-moi');

  // Cliquer 🔊 puis la bonne réponse : l'essai reste « premier coup » (pas une aide).
  await ask.locator('button', { hasText: '🔊' }).click();
  await clickChoiceByLabel(page, pair4.b);
  await waitTrialCount(page, 'C.4', 1);
  const trial = (await trialsOf(page, 'C.4'))[0];
  expect(trial.result).toBe('plus');
  expect(trial.meta.aide).toBeUndefined();
});

test('L Q-14 — B.5/B.6 tri : 2..5 boîtes, 2..4 objets par boîte, boîtes voisines étape 3+', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'B.5');
  const boxes = [2, 3, 3, 4, 4, 5];
  const perBox = [2, 3, 3, 4, 4, 4];
  for (let i = 0; i < LEVELS.length; i += 1) {
    await setLevel(page, LEVELS[i]);
    await expect(page.locator('.exercise-body .sorter .bin')).toHaveCount(boxes[i]);
    await expect(page.locator('.exercise-body .sorter .sort-item')).toHaveCount(boxes[i] * perBox[i]);
  }
  // Étape 3 : les boîtes se suivent dans la liste des boîtes voisines (en boucle). Lot AL (A11-22, A15-01) : une boîte n'est sautée
  // que si elle se mélange avec une boîte déjà prise (« ouvrir » et « ranger » : la porte et l'armoire iraient dans les deux).
  const neighborOk = async (goalId) => page.evaluate(async (id) => {
    const catalog = await import(new URL('modules/catalog.js', location.href).href);
    const engine = await import(new URL('modules/level-engine.js', location.href).href);
    const outils = await import(new URL('modules/jeux-outils.js', location.href).href);
    const params = engine.levelParams(151);
    const order = id === 'B.5'
      ? ['manger', 'boire', 'cuire', 'laver', 'brosser', 'coiffer', 'essuyer', 'dormir', 's’asseoir', 'ouvrir', 'ranger', 'jouer', 'écrire', 'peindre', 'couper', 'rouler', 'voler', 'naviguer', 'nager']
      : ['fruits', 'legumes', 'repas', 'tag-boisson', 'ferme', 'sauvages', 'tag-marin', 'nature', 'tag-insecte', 'corps', 'vetements', 'tag-pieds', 'maison', 'tag-meuble', 'cuisine', 'hygiene', 'ecole', 'jouets', 'tag-musique', 'formes', 'vehicules', 'tag-ciel', 'tag-secours', 'metiers', 'lieux'];
    const source = id === 'B.5' ? catalog.FUNCTIONS : catalog.GROUPS;
    const ordered = order.map((x) => source.find((g) => g.id === x)).filter(Boolean);
    let eligible = ordered.filter((g) => g.items.length >= params.perBox);
    if (eligible.length < params.boxes) eligible = ordered.filter((g) => g.items.length >= Math.min(params.perBox, 2));
    if (eligible.length < params.boxes) eligible = ordered.filter((g) => g.items.length >= 2);
    if (!eligible.length) eligible = ordered;
    const chosen = [...document.querySelectorAll('.exercise-body .sorter .bins .bin')].map((el) => el.dataset.id);
    const depart = eligible.findIndex((g) => g.id === chosen[0]);
    const liste = [...eligible.slice(depart), ...eligible.slice(0, depart)];
    const prises = [];
    const sauteesSansRaison = [];
    for (const g of liste) {
      if (prises.length === chosen.length) break;
      if (g.id === chosen[prises.length]) { prises.push(g); continue; }
      const ensemble = [...prises, g];
      if (ensemble.every((x) => outils.imagesPropres(x, ensemble).length >= params.perBox)) sauteesSansRaison.push(g.id);
    }
    return { seSuivent: prises.length === chosen.length, sauteesSansRaison, allKnown: chosen.every((cid) => source.some((g) => g.id === cid)), chosen };
  }, goalId);

  await setLevel(page, 151);
  expect(await neighborOk('B.5')).toMatchObject({ seSuivent: true, sauteesSansRaison: [], allKnown: true });

  await openGoal(page, 'B.6');
  for (let i = 0; i < LEVELS.length; i += 1) {
    await setLevel(page, LEVELS[i]);
    await expect(page.locator('.exercise-body .sorter .bin')).toHaveCount(boxes[i]);
    await expect(page.locator('.exercise-body .sorter .sort-item')).toHaveCount(boxes[i] * perBox[i]);
  }
  await setLevel(page, 151);
  expect(await neighborOk('B.6')).toMatchObject({ seSuivent: true, sauteesSansRaison: [], allKnown: true });
});

test('L Q-15 — C.2 : catégorie/fonction, couleur, négation, 2 critères, lieu', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'C.2');
  const askText = async () => (await page.locator('.exercise-body .ask').innerText()).replace(/🔊|🎙️/gu, '').replace(/\s+/g, ' ').trim();
  const choiceCount = () => page.locator('.exercise-body .choices .choice').count();
  const forbidden = /de couleur|ne se mange pas|ce qu'on trouve/;

  // Étapes 1-2 : catégorie ou fonction seulement.
  for (const [level, count] of [[1, 2], [51, 3]]) {
    await setLevel(page, level);
    expect(await choiceCount()).toBe(count);
    const ask = await askText();
    expect(ask).toMatch(/^Montre-moi /);
    expect(ask).not.toMatch(forbidden);
  }

  // Étape 3 (151) : catégorie, fonction ou couleur (la couleur apparaît dans la palette d'essais).
  await setLevel(page, 151);
  expect(await choiceCount()).toBe(4);
  expect(await askText()).toMatch(/^Montre-moi /);
  expect(await askText()).not.toMatch(/ne se mange pas|ce qu'on trouve/);
  let sawColor3 = false;
  for (let level = 151; level <= 170 && !sawColor3; level += 1) {
    await setLevel(page, level);
    const ask = await askText();
    expect(ask).not.toMatch(/ne se mange pas|ce qu'on trouve/);
    if (/^Montre-moi quelque chose de couleur /.test(ask)) sawColor3 = true;
  }
  expect(sawColor3).toBe(true);

  // Étape 4 (301) : consigne négative présente, avec une seule image qui ne se mange pas.
  await setLevel(page, 301);
  expect(await choiceCount()).toBe(5);
  let negativeFound = false;
  for (let level = 301; level <= 340 && !negativeFound; level += 1) {
    await setLevel(page, level);
    const ask = await askText();
    if (ask === 'Montre-moi ce qui ne se mange pas') {
      negativeFound = true;
      expect(await choiceCount()).toBe(5);
      const ids = await page.locator('.exercise-body .choices .choice .concept-visual[data-concept]').evaluateAll((els) => els.map((el) => el.dataset.concept));
      const nonFood = await page.evaluate(async (idsNow) => {
        const catalog = await import(new URL('modules/catalog.js', location.href).href);
        const map = new Map(catalog.CATALOG.map((c) => [c.id, c]));
        const edible = (c) => ['fruits', 'legumes', 'repas'].includes(c.cat) && c.fn !== 'boire';
        return idsNow.filter((id) => { const c = map.get(id); return c && !edible(c); }).length;
      }, ids);
      expect(nonFood).toBe(1);
    } else {
      // Étape 4 : catégorie (« Montre-moi quelque chose de la nature »), fonction ou couleur, sans lieu.
      expect(ask).toMatch(/^Montre-moi /);
      expect(ask).not.toMatch(/ce qu'on trouve|ne se mange pas/);
    }
  }
  expect(negativeFound).toBe(true);

  // Étape 5 (501) : deux critères, catégorie + couleur.
  await setLevel(page, 501);
  expect(await choiceCount()).toBe(6);
  expect(await askText()).toMatch(/^Montre-moi .+ de couleur \S+/);
  expect(await askText()).not.toContain('quelque chose de couleur');

  // Étape 6 (751) : lieu (ou deux critères), jamais de consigne simple.
  await setLevel(page, 751);
  expect(await choiceCount()).toBe(8);
  let sawPlace6 = false;
  let sawTwoCriteria6 = false;
  for (let level = 751; level <= 790; level += 1) {
    await setLevel(page, level);
    const ask = await askText();
    if (/ce qu'on trouve /.test(ask)) sawPlace6 = true;
    else if (/^Montre-moi .+ de couleur \S+/.test(ask)) sawTwoCriteria6 = true;
    else expect(ask).toMatch(/ce qu'on trouve |de couleur/);
    expect(ask).toMatch(/ce qu'on trouve (dans|à|dehors)|de couleur/);
    if (sawPlace6 && sawTwoCriteria6) break;
  }
  expect(sawPlace6).toBe(true);
  expect(sawTwoCriteria6).toBe(true);
});

test('L Q-16 — C.3 : 2 à 4 éléments dans l’ordre, grille 4/6/8, consigne cachée étape 5+', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'C.3');
  const grids = [4, 4, 6, 6, 8, 8];
  const steps = [2, 2, 2, 3, 3, 4];
  for (let i = 0; i < LEVELS.length; i += 1) {
    await setLevel(page, LEVELS[i]);
    await expect(page.locator('.exercise-body .choices .choice')).toHaveCount(grids[i]);
    const ask = page.locator('.exercise-body .ask');
    const text = await ask.innerText();
    if (LEVELS[i] < 501) {
      expect(text).toContain('Montre d\'abord');
      const quotes = (text.match(/«/g) || []).length;
      expect(quotes).toBe(steps[i]);
    } else {
      expect(text).not.toContain('Montre');
      expect(text).not.toContain('«');
      await expect(ask.locator('button', { hasText: '🔊' })).toBeVisible();
    }
  }
  // Étape 5 (501) puis étape 6 (751) : toucher n'importe quelles images enregistre l'essai avec 3 puis 4 éléments.
  for (const [level, expectedSteps] of [[501, 3], [751, 4]]) {
    await setLevel(page, level);
    const before = (await trialsOf(page, 'C.3')).length;
    const choices = page.locator('.exercise-body .choices .choice');
    for (let k = 0; k < expectedSteps; k += 1) await choices.nth(k).click();
    await waitTrialCount(page, 'C.3', before + 1);
    const trial = (await trialsOf(page, 'C.3'))[before];
    expect(trial.meta.steps).toBe(expectedSteps);
    expect(trial.meta.stage).toBe(expectedSteps === 3 ? 5 : 6);
  }
  // L'ordre compte : les trois images dans l'ordre de la consigne = réussi, les mêmes à l'envers = non réussi (étape 4, consigne écrite).
  for (const [level, envers] of [[301, false], [302, true]]) {
    await setLevel(page, level);
    const consigne = await page.locator('.exercise-body .ask').innerText();
    const mots = [...consigne.matchAll(/«\s*([^»]+?)\s*»/g)].map((m) => m[1]);
    expect(mots).toHaveLength(3);
    const ids = await page.evaluate(async (demandes) => {
      const { CATALOG } = await import(new URL('modules/catalog.js', location.href).href);
      const affichees = [...document.querySelectorAll('.exercise-body .choices .concept-visual')].map((el) => el.dataset.concept);
      return demandes.map((mot) => affichees.find((id) => CATALOG.find((c) => c.id === id)?.fr === mot) || null);
    }, mots);
    expect(ids).not.toContain(null);
    const before = (await trialsOf(page, 'C.3')).length;
    for (const id of envers ? [...ids].reverse() : ids) {
      await page.locator('.exercise-body .choices .choice').filter({ has: page.locator(`.concept-visual[data-concept="${id}"]`) }).click();
    }
    await waitTrialCount(page, 'C.3', before + 1);
    expect((await trialsOf(page, 'C.3'))[before].result, consigne).toBe(envers ? 'minus' : 'plus');
  }
});

test('L Q-17 — G.1 : mot, verbe, catégorie, petite phrase selon l’étape', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'G.1');
  const summary = () => page.locator('.exercise-body details summary').innerText();
  const expected = () => page.locator('.exercise-body details .adult-text').textContent();

  await setLevel(page, 1);
  expect(await summary()).toBe('Mot attendu (pour l’adulte)');
  expect((await expected()).trim().length).toBeGreaterThan(0);
  await expect(page.locator('.exercise-body .big-card')).toBeVisible();
  await expect(page.locator('.exercise-body details')).not.toHaveAttribute('open');

  await setLevel(page, 51);
  expect(await summary()).toBe('Mot attendu (pour l’adulte)');
  expect((await expected()).trim().length).toBeGreaterThan(0);

  await setLevel(page, 151);
  expect(await summary()).toBe('Mot attendu (pour l’adulte)');
  expect((await expected()).trim().length).toBeGreaterThan(0);

  await setLevel(page, 301);
  expect(await summary()).toBe('Verbe attendu (pour l’adulte)');
  const verbText = (await expected()).trim();
  const verbs = await page.evaluate(async () => {
    const content = await import(new URL('modules/content.js', location.href).href);
    return content.VERBS.map((v) => v.fr);
  });
  expect(verbs).toContain(verbText);
  await expect(page.locator('.exercise-body .big-card').locator('.emoji, img, svg').first()).toBeVisible(); // Lot AL (A12) : le dessin de l'action, comme hors ligne

  await setLevel(page, 501);
  expect(await summary()).toBe('Catégorie attendue (pour l’adulte)');
  expect((await expected()).trim()).toMatch(/^(un|une|le|la|les|des|du|de|l’|l')\s?/i);

  await setLevel(page, 751);
  expect(await summary()).toBe('Phrase attendue (pour l’adulte)');
  const phrase = (await expected()).trim();
  const words = phrase.split(/\s+/);
  expect(words.length).toBeGreaterThanOrEqual(2);
  expect(words.length).toBeLessThanOrEqual(3);
  expect(phrase).toMatch(/^(le|la|l’|l')/);
});

test('L Q-18 — Q.1 : lettres proches étape 3, minuscules étape 4, casses opposées étape 5+', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'Q.1');
  const askLetter = async () => {
    const text = await page.locator('.exercise-body .ask').innerText();
    const m = text.match(/Montre le ([A-Za-z])/);
    return m ? m[1] : null;
  };

  // Étape 3 (151) : trouver un niveau où la lettre a des proches (b/d/p/q, m/n, e/f, o/q).
  let foundClose = false;
  for (let level = 151; level <= 190 && !foundClose; level += 1) {
    await setLevel(page, level);
    const letter = await askLetter();
    if (!letter) continue;
    const group = CONFUSABLE_LETTERS.find((g) => g.includes(letter.toUpperCase()));
    if (!group) continue;
    const emojis = await choiceEmojis(page);
    expect(emojis.length).toBe(4);
    const close = emojis.map((e) => e.toUpperCase()).filter((e) => e !== letter.toUpperCase() && group.includes(e));
    expect(close.length).toBeGreaterThanOrEqual(1);
    foundClose = true;
  }
  expect(foundClose).toBe(true);

  // Étape 4 (301) : consigne et réponses en minuscules (on évite le tirage « initiale » sans casse).
  let stage4 = false;
  for (let level = 301; level <= 330 && !stage4; level += 1) {
    await setLevel(page, level);
    const letter = await askLetter();
    if (!letter) continue;
    expect(letter).toBe(letter.toLowerCase());
    const emojis = await choiceEmojis(page);
    expect(emojis.every((e) => e === e.toLowerCase())).toBe(true);
    expect(emojis.some((e) => e.toUpperCase() === letter.toUpperCase())).toBe(true);
    stage4 = true;
  }
  expect(stage4).toBe(true);

  // Étapes 5-6 (501, 751) : la réponse est dans la casse opposée au modèle.
  for (const startLevel of [501, 751]) {
    let checked = false;
    for (let level = startLevel; level <= startLevel + 30 && !checked; level += 1) {
      await setLevel(page, level);
      const letter = await askLetter();
      if (!letter) continue;
      const emojis = await choiceEmojis(page);
      const modelLower = letter === letter.toLowerCase();
      expect(emojis.every((e) => (e === e.toLowerCase()) !== modelLower)).toBe(true);
      expect(emojis.some((e) => e.toUpperCase() === letter.toUpperCase())).toBe(true);
      checked = true;
    }
    expect(checked).toBe(true);
  }
});

test('L Q-19 — R.1 : maximum 3..20, éparpillés étape 3, intrus étape 4+', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'R.1');
  const maxima = [3, 5, 7, 10, 15, 20];
  const expectedAt = (level) => page.evaluate(async (lvl) => {
    const levels = await import(new URL('modules/levels.js', location.href).href);
    const engine = await import(new URL('modules/level-engine.js', location.href).href);
    const p = engine.levelParams(lvl);
    const rand = levels.seeded(`R.1|${lvl}|0`);
    const max = Math.min(20, p.maxCount);
    return { n: levels.rInt(rand, 1, max), max, stage: p.stage };
  }, level);
  for (let i = 0; i < LEVELS.length; i += 1) {
    const level = LEVELS[i];
    await setLevel(page, level);
    const mat = page.locator('.exercise-body .count-mat');
    await expect(mat).toBeVisible();
    if (level >= 151) await expect(mat).toHaveClass(/scattered/);
    else await expect(mat).not.toHaveClass(/scattered/);
    const expected = await expectedAt(level);
    expect(expected.max).toBe(maxima[i]);
    const targetCount = await page.locator('.exercise-body .count-token:not(.count-other)').count();
    expect(targetCount).toBe(expected.n);
    expect(targetCount).toBeLessThanOrEqual(maxima[i]);
    const otherCount = await page.locator('.exercise-body .count-token.count-other').count();
    const ask = page.locator('.exercise-body .ask');
    await expect(ask).toBeVisible();
    if (level >= 301) {
      expect(await ask.innerText()).toMatch(/Compte seulement les /);
      expect(otherCount).toBeGreaterThanOrEqual(1);
      expect(otherCount).toBeLessThanOrEqual(2);
    } else {
      expect(await ask.innerText()).toMatch(/^Compte les /);
      expect(otherCount).toBe(0);
    }
    // Un niveau de l'étape atteint vraiment le maximum de l'étape (3, 5, 7, 10, 15, 20).
    const levelMax = await page.evaluate(async ({ stageIndex, goalMax }) => {
      const levels = await import(new URL('modules/levels.js', location.href).href);
      const engine = await import(new URL('modules/level-engine.js', location.href).href);
      const starts = [1, 51, 151, 301, 501, 751];
      const end = stageIndex === 5 ? 1000 : starts[stageIndex + 1] - 1;
      for (let lvl = starts[stageIndex]; lvl <= end; lvl += 1) {
        const p = engine.levelParams(lvl);
        const rand = levels.seeded(`R.1|${lvl}|0`);
        if (levels.rInt(rand, 1, Math.min(20, p.maxCount)) === goalMax) return lvl;
      }
      return null;
    }, { stageIndex: i, goalMax: maxima[i] });
    expect(levelMax).toBeTruthy();
    await setLevel(page, levelMax);
    await expect(page.locator('.exercise-body .count-token:not(.count-other)')).toHaveCount(maxima[i]);
  }
});

test('L Q-19 — R.2 : maximum par étape, addition étape 5, « Il en reste combien ? » étape 6', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'R.2');
  // 11.07 (réponse 5 d'Aziz) : la question est dite, et un bouton 🔊 la redit. On lit la question sans le bouton.
  const askText = async () => (await page.locator('.exercise-body .ask').innerText()).replace(/🔊|🎙️/gu, '').replace(/\s+/g, ' ').trim();
  await expect(page.locator('.exercise-body .ask button:not(.voix-btn)')).toHaveText('🔊'); // 11.19 : à côté, le 🎙️ de l'adulte (voix-dans-les-jeux.spec.mjs)
  const basic = [[1, 3, 2], [51, 5, 3], [151, 7, 4], [301, 10, 5]];
  for (const [level, max, choices] of basic) {
    await setLevel(page, level);
    expect(await askText()).toBe('Combien ?');
    await expect(page.locator('.exercise-body .choices .choice')).toHaveCount(choices);
    const dots = await page.locator('.exercise-body .object-group > span').count();
    expect(dots).toBeGreaterThanOrEqual(1);
    expect(dots).toBeLessThanOrEqual(max);
    expect(await cibleDuPlateau(page)).toBe(String(dots)); // la bonne réponse est bien le nombre d'objets montrés
    await expect(page.locator('.exercise-body .addition')).toHaveCount(0);
    await expect(page.locator('.exercise-body .count-gone')).toHaveCount(0);
  }

  // Étape 5 (501) : addition « Combien en tout ? ».
  let additionFound = false;
  for (let level = 501; level <= 540 && !additionFound; level += 1) {
    await setLevel(page, level);
    if (await askText() === 'Combien en tout ?') {
      additionFound = true;
      await expect(page.locator('.exercise-body .addition .op')).toHaveText('+');
      await expect(page.locator('.exercise-body .addition .object-group')).toHaveCount(2);
      const total = await page.locator('.exercise-body .addition .object-group > span').count();
      expect(total).toBeGreaterThanOrEqual(2);
      expect(total).toBeLessThanOrEqual(15);
      expect(await cibleDuPlateau(page)).toBe(String(total));
      await expect(page.locator('.exercise-body .choices .choice')).toHaveCount(6);
    }
  }
  expect(additionFound).toBe(true);

  // Étape 6 (751) : « Il en reste combien ? », objets restants barrés en gris (jamais rouges).
  await setLevel(page, 751);
  expect(await askText()).toBe('Il en reste combien ?');
  await expect(page.locator('.exercise-body .addition')).toHaveCount(0);
  // R.2 garde 5 nombres proches au plus (6 images) même quand le niveau demande 8 choix.
  await expect(page.locator('.exercise-body .choices .choice')).toHaveCount(6);
  const gone = await page.locator('.exercise-body .object-group .count-gone.count-crossed').count();
  const remaining = await page.locator('.exercise-body .object-group > span:not(.count-gone)').count();
  const total6 = gone + remaining;
  expect(gone).toBeGreaterThanOrEqual(1);
  expect(remaining).toBeGreaterThanOrEqual(1);
  expect(total6).toBeLessThanOrEqual(20);
  expect(await cibleDuPlateau(page)).toBe(String(remaining));
});

test('L Q-20 — T.2/T.3 : lettres pièges et modèle écrit caché', async ({ page }) => {
  await boot(page);
  await openGoal(page, 'T.2');
  // T.2 étape 1 : aucun piège, modèle écrit visible, copie sous le modèle.
  await setLevel(page, 1);
  await expect(page.locator('.exercise-body .magnet.trap')).toHaveCount(0);
  await expect(page.locator('.exercise-body .model-memory')).toHaveCount(0);
  await expect(page.locator('.exercise-body .model-word').first()).toBeVisible();
  await expect(page.locator('.exercise-body details summary')).toHaveCount(1);

  // Étape 3 (151) : 1 ou 2 lettres pièges, modèle visible, copie présente.
  await setLevel(page, 151);
  const traps3 = await page.locator('.exercise-body .magnet.trap').count();
  expect(traps3).toBeGreaterThanOrEqual(1);
  expect(traps3).toBeLessThanOrEqual(2);
  await expect(page.locator('.exercise-body .model-memory')).toHaveCount(0);
  await expect(page.locator('.exercise-body .model-word').first()).toBeVisible();
  await expect(page.locator('.exercise-body details')).toHaveCount(1);

  // Étape 4 (301) : modèle écrit caché après 5 s avec « 👀 Revoir », plus de copie.
  expectDelai(await sauterEtMesurer(page, 301, '.exercise-body .model-memory .model-word', 'se cache'), 5000, 'T.2 étape 4, mot caché');
  await expect(page.locator('.exercise-body details')).toHaveCount(0);
  await expect(page.locator('.exercise-body .magnet.trap')).toHaveCount(2);
  await expect(page.locator('.exercise-body .model-memory .model-word')).toBeHidden();
  await expect(page.locator('.exercise-body .model-memory .model-reveal')).toBeVisible();
  await expect(page.locator('.exercise-body .big-card').first()).toBeVisible();

  // Étape 5 (501) et étape 6 (751) : aucun modèle écrit, image seule, 3 lettres pièges.
  for (const level of [501, 751]) {
    await setLevel(page, level);
    await expect(page.locator('.exercise-body .model-word')).toHaveCount(0);
    await expect(page.locator('.exercise-body .model-memory')).toHaveCount(0);
    await expect(page.locator('.exercise-body .magnet.trap')).toHaveCount(3);
    await expect(page.locator('.exercise-body .big-card').first()).toBeVisible();
  }

  // T.3 : même progression sur le modèle écrit et les lettres pièges.
  await openGoal(page, 'T.3');
  await setLevel(page, 1);
  await expect(page.locator('.exercise-body .letter-card.small.trap')).toHaveCount(0);
  await expect(page.locator('.exercise-body .model-word')).toHaveCount(1);
  await expect(page.locator('.exercise-body .model-word')).toBeVisible();
  await setLevel(page, 151);
  const t3Traps3 = await page.locator('.exercise-body .letter-card.small.trap').count();
  expect(t3Traps3).toBeGreaterThanOrEqual(1);
  expect(t3Traps3).toBeLessThanOrEqual(2);
  await expect(page.locator('.exercise-body .model-memory')).toHaveCount(0);
  await expect(page.locator('.exercise-body .model-word')).toHaveCount(1);
  await expect(page.locator('.exercise-body .model-word')).toBeVisible();
  expectDelai(await sauterEtMesurer(page, 301, '.exercise-body .model-memory .model-word', 'se cache'), 5000, 'T.3 étape 4, mot caché');
  await expect(page.locator('.exercise-body .letter-card.small.trap')).toHaveCount(2);
  await expect(page.locator('.exercise-body .model-memory .model-word')).toBeHidden();
  await expect(page.locator('.exercise-body .model-memory .model-reveal')).toBeVisible();
  for (const level of [501, 751]) {
    await setLevel(page, level);
    await expect(page.locator('.exercise-body .model-word')).toHaveCount(0);
    await expect(page.locator('.exercise-body .model-memory')).toHaveCount(0);
    await expect(page.locator('.exercise-body .letter-card.small.trap')).toHaveCount(3);
    await expect(page.locator('.exercise-body .big-card').first()).toBeVisible();
  }
});

test('L Q-21 — T.1 prénom : 2, 2, 3, 4, 5, 5 distracteurs proches dès l’étape 3', async ({ page }) => {
  await boot(page, { offline: true });
  await openGoal(page, 'T.1');
  const name = await childName(page);
  const counts = [3, 3, 4, 5, 6, 6];
  for (let i = 0; i < LEVELS.length; i += 1) {
    const level = LEVELS[i];
    await setLevel(page, level);
    const options = await choiceEmojis(page);
    expect(options.length).toBe(counts[i]);
    expect(options.filter((x) => x.toUpperCase() === name.toUpperCase()).length).toBe(1);
    const distractors = options.filter((x) => x.toUpperCase() !== name.toUpperCase());
    expect(distractors.length).toBe(counts[i] - 1);
    if (level >= 151) {
      for (const d of distractors) {
        const near = d[0] === name[0] || d.length === name.length;
        expect(near, `distracteur proche de ${name} : ${d}`).toBe(true);
      }
    }
  }
});

test('L Q-21 — Q.2 sons : nombre d’images par niveau et sons proches étape 3+', async ({ page }) => {
  await boot(page, { offline: true });
  await openGoal(page, 'Q.2');
  const counts = [2, 3, 4, 5, 6, 8];
  for (let i = 0; i < LEVELS.length; i += 1) {
    await setLevel(page, LEVELS[i]);
    const emojis = await choiceEmojis(page);
    expect(emojis.length).toBe(counts[i]);
    const target = (await cibleDuPlateau(page)).toUpperCase();
    expect(emojis.map((e) => e.toUpperCase())).toContain(target);
    if (LEVELS[i] < 151) expect(['A', 'M', 'S', 'I', 'R']).toContain(target); // étapes 1-2 : les 5 premiers sons seulement
    if (LEVELS[i] >= 151) {
      const group = CONFUSABLE_SOUNDS.find((g) => g.includes(target));
      if (group) {
        const close = emojis.map((e) => e.toUpperCase()).filter((e) => e !== target && group.includes(e));
        expect(close.length).toBeGreaterThanOrEqual(1);
      }
    }
  }
  // S'assure d'avoir vu au moins un son avec un proche disponible à l'étape 3.
  let sawClose = false;
  for (let level = 151; level <= 180 && !sawClose; level += 1) {
    await setLevel(page, level);
    const target = (await cibleDuPlateau(page)).toUpperCase();
    const group = CONFUSABLE_SOUNDS.find((g) => g.includes(target));
    if (!group) continue;
    const emojis = await choiceEmojis(page);
    const close = emojis.map((e) => e.toUpperCase()).filter((e) => e !== target && group.includes(e));
    expect(close.length).toBeGreaterThanOrEqual(1);
    sawClose = true;
  }
  expect(sawClose).toBe(true);
});

test('L Q-21 — H.2/H.3 compléter : le nombre d’images du mode choix suit le niveau', async ({ page }) => {
  await boot(page, { offline: true });
  await openGoal(page, 'H.2');
  const counts = [2, 3, 4, 5, 6, 8];
  for (let i = 0; i < LEVELS.length; i += 1) {
    await setLevel(page, LEVELS[i]);
    const tab = page.locator('.exercise-body .seg button').filter({ hasText: 'Je choisis' });
    await expect(tab).toBeVisible();
    await tab.click();
    await expect(page.locator('.exercise-body .choices .choice')).toHaveCount(counts[i]);
  }
  await openGoal(page, 'H.3');
  for (const [level, count] of [[1, 2], [301, 5], [751, 8]]) {
    await setLevel(page, level);
    await page.locator('.exercise-body .seg button').filter({ hasText: 'Je choisis' }).click();
    await expect(page.locator('.exercise-body .choices .choice')).toHaveCount(count);
  }
});

test('L Q-21 — R.3 comptine : 10, 20, départ au hasard, compte à rebours', async ({ page }) => {
  await boot(page, { offline: true });
  await openGoal(page, 'R.3');
  const clouds = () => page.locator('.exercise-body .cloud');
  // Étapes 1 à 3 : jusqu'à 10.
  for (const level of [1, 51, 151]) {
    await setLevel(page, level);
    await expect(clouds()).toHaveCount(10);
  }
  // Étape 4 (301) : jusqu'à 20.
  await setLevel(page, 301);
  await expect(clouds()).toHaveCount(20);
  // Étape 5 (501) : départ au hasard puis jusqu'à 20.
  await setLevel(page, 501);
  const ask5 = (await page.locator('.exercise-body .ask').innerText()).trim();
  const m = ask5.match(/^Commence à (\d+)\b/);
  expect(m).toBeTruthy();
  const start = Number(m[1]);
  expect(start).toBeGreaterThanOrEqual(2);
  expect(start).toBeLessThanOrEqual(18);
  await expect(clouds()).toHaveCount(21 - start);
  for (let k = 0; k < 21 - start; k += 1) await page.locator('.exercise-body .cloud.next').click();
  const opened5 = await page.locator('.exercise-body .cloud.open').allInnerTexts();
  expect(opened5.map((x) => Number(x.trim()))).toEqual(Array.from({ length: 21 - start }, (_, i) => start + i));
  await expect(page.locator('.exercise-body .praise')).toContainText('Jusqu’à 20 !');

  // Étape 6 (751) : compte à rebours de 10 à 1.
  await setLevel(page, 751);
  expect((await page.locator('.exercise-body .ask').innerText()).trim()).toMatch(/^Compte à rebours depuis 10\b/);
  await expect(clouds()).toHaveCount(10);
  for (let k = 0; k < 10; k += 1) await page.locator('.exercise-body .cloud.next').click();
  const opened6 = await page.locator('.exercise-body .cloud.open').allInnerTexts();
  expect(opened6.map((x) => Number(x.trim()))).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  await expect(page.locator('.exercise-body .praise')).toContainText('Compte à rebours terminé !');
});

test('L Q-21 — Q.3 syllabes : jeu libre étapes 1-2, consigne « Fais … » étape 3+', async ({ page }) => {
  await boot(page, { offline: true });
  await openGoal(page, 'Q.3');
  for (const level of [1, 51]) {
    await setLevel(page, level);
    await expect(page.locator('.exercise-body .ask')).toHaveCount(0);
    await expect(page.locator('.exercise-body .magnet.consonant')).not.toHaveCount(0);
    await expect(page.locator('.exercise-body .magnet.vowel')).not.toHaveCount(0);
  }
  await setLevel(page, 151);
  const ask = page.locator('.exercise-body .ask');
  const text = (await ask.innerText()).replace(/\s+/g, ' ').trim();
  const m = text.match(/Fais ([MPSLR][AIOU])/);
  expect(m).toBeTruthy();
  const target = m[1];
  // Une mauvaise combinaison n'ouvre pas la cotation ; la bonne syllabe l'ouvre.
  const wrongC = target[0] === 'M' ? 'P' : 'M';
  await page.locator(`.exercise-body .magnet.consonant[data-c="${wrongC}"]`).click();
  await page.locator(`.exercise-body .magnet.vowel[data-v="${target[1]}"]`).click();
  await expect(page.locator('.exercise-body .rating')).toHaveCount(0);
  await page.locator(`.exercise-body .magnet.consonant[data-c="${target[0]}"]`).click();
  await page.locator(`.exercise-body .magnet.vowel[data-v="${target[1]}"]`).click();
  await expect(page.locator('.exercise-body .ask.big')).toHaveText(target);
  await expect(page.locator('.exercise-body .rating')).toBeVisible();
  for (const level of [301, 501, 751]) {
    await setLevel(page, level);
    const t = (await page.locator('.exercise-body .ask').innerText()).replace(/\s+/g, ' ').trim();
    expect(t).toMatch(/Fais [MPSLR][AIOU]/);
  }
});

test('L Q-04 / hors ligne — les 21 jeux traités s’ouvrent sans erreur à chaque étape (B.1 à C.2)', async ({ page }) => {
  await boot(page, { offline: true });
  for (const goalId of ['B.1', 'B.2', 'B.3', 'B.4', 'B.5', 'B.6', 'C.2']) {
    await openGoal(page, goalId);
    for (const level of LEVELS) {
      await setLevel(page, level);
      await expectJeuOuvert(page);
    }
  }
});

test('L Q-04 / hors ligne — les 21 jeux traités s’ouvrent sans erreur à chaque étape (C.3, C.4, G.1, Q.1, R.1, R.2, T.1)', async ({ page }) => {
  await boot(page, { offline: true });
  for (const goalId of ['C.3', 'C.4', 'G.1', 'Q.1', 'R.1', 'R.2', 'T.1']) {
    await openGoal(page, goalId);
    for (const level of LEVELS) {
      await setLevel(page, level);
      await expectJeuOuvert(page);
    }
  }
});

test('L Q-04 / hors ligne — les jeux L Q-21 suivent le niveau et affichent le menu Palier (T.2 à H.3)', async ({ page }) => {
  await boot(page, { offline: true });
  for (const goalId of ['T.2', 'T.3', 'Q.2', 'Q.3', 'R.3', 'H.2', 'H.3']) {
    await openGoal(page, goalId);
    for (const level of LEVELS) {
      await setLevel(page, level);
      await expectJeuOuvert(page);
      await expect(page.locator('.level-bar select[aria-label="Paliers"]')).toBeVisible();
      await expect(page.locator('.level-bar .level-not-following')).toHaveCount(0);
    }
  }
});
