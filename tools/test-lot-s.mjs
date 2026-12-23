// test-lot-s.mjs — Tests Node du Lot S (essais branchés : transfert, échauffement, révisions, sondes,
// bravo égal, interrupteurs, journal daté, textes adaptés à l'étape et générateurs branchés).
// Aucune base réelle, aucun DOM : on teste les fonctions pures et les contrats de source ciblés.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  defaultTrialState, normalizeTrialState, planNextTrial, scheduleTransfer, applyTrial,
  celebrationFor, levelGate, stageGate, stageReviewSuggestion,
  helpDelayFor, daysBetween,
} from '../modules/trial-engine.js';
import * as exI18n from '../modules/ex-i18n.js';
import * as i18n from '../modules/section-i18n.js';
import * as lang from '../modules/languages.js';
import * as charts from '../modules/goal-charts.js';
import { GENRES_NON_COMPTES } from '../modules/essais-comptes.js';
import * as speech from '../speech.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const lineCount = (rel) => read(rel).split('\n').length - 1;
const stripComments = (src) => String(src || '')
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '')
  .replace(/([^:])\/\/.*$/gm, '$1');
const seeded = (n) => { let a = n >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; };
const load = async (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

// Lot AL (A10-33) : ces contrôles passaient par des fonctions que l'application n'appelait jamais (nextTarget, isNewTarget,
// reviewDue, probeDue). Ils passent maintenant par planNextTrial et helpDelayFor, le vrai chemin des jeux.
const horsEchauffement = (s, day) => ({ ...s, session: { ...s.session, day, warmup: 2, planned: 0, probeDay: null, probeTarget: null, lastReviewPlanned: null } });
const auCalme = (s, day) => ({ ...horsEchauffement(s, day), pendingTransfer: null, pendingGeneralisation: null, recentOutcomes: [] });
const reviewDue = (s, day) => {
  const r = planNextTrial(auCalme(s, day), Object.keys(s.targets), { rand: () => 0, day, settings: { probes: false } });
  return r.kind === 'review' ? r.targetId : null;
};
const probeDue = (s, day) => {
  const r = planNextTrial(auCalme(s, day), Object.keys(s.targets), { rand: () => 0, day, settings: { stage: 3, reviews: false } });
  return r.kind.startsWith('probe-') ? { kind: r.kind, targetId: r.targetId } : null;
};

const results = { pass: 0, fail: 0, failures: [] };
async function check(name, fn) {
  try {
    await fn();
    results.pass += 1;
    console.log(`✓ ${name}`);
  } catch (e) {
    results.fail += 1;
    results.failures.push({ name, message: e.message });
    console.log(`ÉCHEC ${name} — ${e.message}`);
  }
}

// État vierge avec une cible acquise par 3 réussites seules le jour donné.
function acquiredState(id = 'x', day = '2026-12-01', stage = 1) {
  let s = defaultTrialState();
  s.stage = stage;
  for (let i = 0; i < 3; i += 1) {
    ({ state: s } = applyTrial(s, { targetId: id, result: 'plus', day, kind: 'target' }));
  }
  return s;
}

// Avance de deux essais d'échauffement sur le jour donné, puis rend l'état.
function afterWarmup(state, pool, day, opts = {}) {
  const settings = { probes: false, reviews: false, ...(opts.settings || {}) };
  const rand = opts.rand || seeded(11);
  let s = state;
  for (let i = 0; i < 2; i += 1) s = planNextTrial(s, pool, { rand, day, settings }).state;
  return s;
}

// 1. planNextTrial : rotation 200 tirages, jamais 3 fois de suite, écart ≤ 2 par 12, même graine = même séquence.
await check('planNextTrial : 200 tirages, jamais 3 fois de suite, écart ≤ 2 par 12, même graine', async () => {
  for (const size of [3, 4, 6]) {
    const pool = Array.from({ length: size }, (_, i) => String.fromCharCode(97 + i));
    const run = (seed) => {
      let s = defaultTrialState();
      const draws = [];
      const rand = seeded(seed);
      for (let i = 0; i < 200; i += 1) {
        const r = planNextTrial(s, pool, { rand, day: '2026-12-16', settings: { probes: false, reviews: false } });
        s = r.state;
        assert.ok(pool.includes(r.targetId), 'cible prise dans le pool');
        assert.equal(r.kind, 'target', 'journée sans cible acquise : rotation normale');
        draws.push(r.targetId);
      }
      return draws;
    };
    const a = run(7);
    const b = run(7);
    assert.deepEqual(a, b, `pool ${size} : même graine = même séquence`);
    for (let i = 2; i < a.length; i += 1) {
      assert.ok(!(a[i] === a[i - 1] && a[i - 1] === a[i - 2]), `pool ${size} : jamais 3 fois de suite (index ${i})`);
    }
    for (let start = 0; start + 12 <= a.length; start += 1) {
      const counts = pool.map((p) => a.slice(start, start + 12).filter((x) => x === p).length);
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 2, `pool ${size} : écart ≤ 2 fenêtre ${start}`);
    }
  }
});

// 2. Priorité du plan (Lot S-bis défaut 1) : sonde d'entretien > transfert > échauffement >
// généralisation > révision > rotation. La cible sondée est exclue de l'échauffement du jour.
await check('planNextTrial : sonde d’entretien > transfert > échauffement > sonde de généralisation > révision > rotation', async () => {
  const settings = { probes: true, reviews: false };
  const s0 = acquiredState('a', '2026-12-01', 3);
  s0.pendingGeneralisation = null;
  const dueDay = '2026-12-08';
  // Sonde d'entretien due : servie en tout premier essai du jour, même avec un transfert dû.
  const withProbeAndTransfer = { ...s0, pendingTransfer: { targetId: 'b', dueIn: 1 } };
  const p1 = planNextTrial(withProbeAndTransfer, ['a', 'b'], { day: dueDay, rand: seeded(2), settings });
  assert.equal(p1.kind, 'probe-maintien', 'sonde d’entretien due : premier essai du jour');
  assert.equal(p1.targetId, 'a');
  const p2 = planNextTrial(p1.state, ['a', 'b'], { day: dueDay, rand: seeded(2), settings });
  assert.equal(p2.kind, 'transfer', 'le transfert dû vient après la sonde, avant l’échauffement');
  assert.equal(p2.targetId, 'b');
  // Deux cibles réussies : la cible sondée est exclue de l'échauffement du jour.
  let two = acquiredState('a', '2026-12-01', 3);
  for (let i = 0; i < 3; i += 1) ({ state: two } = applyTrial(two, { targetId: 'b', result: 'plus', day: '2026-12-01', kind: 'target' }));
  two.pendingGeneralisation = null;
  const first = planNextTrial(two, ['a', 'b'], { day: dueDay, rand: seeded(2), settings });
  assert.equal(first.kind, 'probe-maintien');
  const probedId = first.targetId;
  const w1 = planNextTrial(first.state, ['a', 'b'], { day: dueDay, rand: seeded(2), settings });
  assert.equal(w1.kind, 'warmup', 'échauffement servi après la sonde');
  assert.notEqual(w1.targetId, probedId, 'aucun échauffement du jour sur la cible sondée');
  const w2 = planNextTrial(w1.state, ['a', 'b'], { day: dueDay, rand: seeded(2), settings });
  assert.equal(w2.kind, 'warmup');
  assert.notEqual(w2.targetId, probedId, '2e échauffement hors cible sondée');
  // Une seule cible réussie, sondée : plus aucune cible pour l'échauffement, il est sauté.
  const lone = planNextTrial(first.state, [probedId], { day: dueDay, rand: seeded(2), settings: { ...settings, probes: true } });
  assert.notEqual(lone.kind, 'warmup', 'sans autre cible réussie, l’échauffement est sauté');
  assert.equal(lone.state.session.warmup, 2);
  // Sans sonde due : l'ordre actuel ne change pas (transfert dû > échauffement).
  const noProbeDay = '2026-12-02';
  const withTransfer = { ...s0, pendingTransfer: { targetId: 'b', dueIn: 1 } };
  const t1 = planNextTrial(withTransfer, ['a', 'b'], { day: noProbeDay, rand: seeded(1), settings: { probes: false, reviews: false } });
  assert.equal(t1.kind, 'transfer', 'sans sonde due, le transfert dû passe avant l’échauffement');
  assert.equal(t1.targetId, 'b');
  const t2 = planNextTrial(t1.state, ['a', 'b'], { day: noProbeDay, rand: seeded(1), settings: { probes: false, reviews: false } });
  assert.equal(t2.kind, 'warmup', 'sans sonde due, l’échauffement suit le transfert');
  // Échauffement puis sonde de généralisation puis révision, tous dus le même jour.
  const sDue = { ...s0, targets: { ...s0.targets, a: { ...s0.targets.a, nextReviewDay: '2026-12-02', acquiredDay: '2026-12-01', probeDueDay: '2026-12-20' } } };
  const gDay = '2026-12-08';
  const g1 = planNextTrial(sDue, ['a'], { day: gDay, rand: seeded(2), settings: { probes: true, reviews: true } });
  assert.equal(g1.kind, 'probe-generalisation', 'généralisation due : seule cible réussie exclue de l’échauffement, servie tout de suite');
  const gWarm = afterWarmup(
    { ...sDue, targets: { ...sDue.targets, a: { ...sDue.targets.a, acquiredDay: '2026-12-05' } } },
    ['a'], gDay, { settings: { probes: true, reviews: true } },
  );
  const gAfterWarm = planNextTrial(gWarm, ['a'], { day: gDay, rand: seeded(2), settings: { probes: true, reviews: true } });
  assert.equal(gAfterWarm.kind, 'review', 'sans sonde due (acquisition récente), révision due après l’échauffement');
});

// 3. Petits pools 1 et 2 : le plan ne bloque pas et ne renvoie jamais null.
await check('planNextTrial : pools de 1 et 2 cibles ne bloquent pas et ne renvoient jamais null', async () => {
  let s = defaultTrialState();
  for (let i = 0; i < 10; i += 1) {
    const r = planNextTrial(s, ['a'], { day: '2026-12-16', rand: seeded(3), settings: { probes: false, reviews: false } });
    s = r.state;
    assert.equal(r.targetId, 'a', 'pool 1 : toujours la seule cible');
    assert.equal(r.kind, 'target');
  }
  let s2 = defaultTrialState();
  const draws = [];
  for (let i = 0; i < 12; i += 1) {
    const r = planNextTrial(s2, ['a', 'b'], { day: '2026-12-16', rand: seeded(4), settings: { probes: false, reviews: false } });
    s2 = r.state;
    assert.ok(r.targetId === 'a' || r.targetId === 'b', 'pool 2 : jamais null');
    draws.push(r.targetId);
  }
  for (let i = 2; i < draws.length; i += 1) {
    assert.ok(!(draws[i] === draws[i - 1] && draws[i - 1] === draws[i - 2]), 'pool 2 : jamais 3 fois de suite');
  }
  const empty = planNextTrial(defaultTrialState(), [], { day: '2026-12-16', settings: {} });
  assert.equal(empty.targetId, null, 'pool vide : null sans casser');
});

// 4. Échauffement : 2 premiers essais du jour sur des cibles déjà réussies seules, puis rotation, reset le lendemain.
await check('échauffement : 2 premiers essais du jour, puis rotation, remis à zéro le lendemain', async () => {
  let s = defaultTrialState();
  ({ state: s } = applyTrial(s, { targetId: 'a', result: 'plus', day: '2026-12-01', kind: 'target' }));
  const settings = { probes: false, reviews: false };
  const day1 = '2026-12-02';
  const r1 = planNextTrial(s, ['a', 'b'], { day: day1, rand: seeded(5), settings });
  assert.equal(r1.kind, 'warmup');
  assert.equal(r1.targetId, 'a', 'cible déjà réussie seule');
  const r2 = planNextTrial(r1.state, ['a', 'b'], { day: day1, rand: seeded(5), settings });
  assert.equal(r2.kind, 'warmup');
  assert.equal(r2.targetId, 'a');
  const r3 = planNextTrial(r2.state, ['a', 'b'], { day: day1, rand: seeded(5), settings });
  assert.equal(r3.kind, 'target', 'après 2 échauffements : rotation normale');
  assert.ok(['a', 'b'].includes(r3.targetId));
  const rNextDay = planNextTrial(r3.state, ['a', 'b'], { day: '2026-12-03', rand: seeded(5), settings });
  assert.equal(rNextDay.kind, 'warmup', 'nouveau jour : échauffement remis à zéro');
  assert.equal(rNextDay.targetId, 'a');
});

// 5. Transfert : un seul transfert, même cible, dueIn entre 1 et 3, jamais en chaîne, servi par le plan puis effacé.
await check('scheduleTransfer : dueIn 1..3, même cible, jamais remplacé ni en chaîne, plan le sert et l’efface', async () => {
  const base = defaultTrialState();
  const frozen = JSON.stringify(base);
  for (const v of [0, 0.2, 0.4, 0.8, 0.999]) {
    const out = scheduleTransfer(base, 'x', { rand: () => v });
    assert.equal(JSON.stringify(base), frozen, 'scheduleTransfer ne modifie pas l’état reçu');
    assert.equal(out.pendingTransfer.targetId, 'x');
    assert.ok(Number.isInteger(out.pendingTransfer.dueIn), 'dueIn entier');
    assert.ok(out.pendingTransfer.dueIn >= 1 && out.pendingTransfer.dueIn <= 3, `dueIn entre 1 et 3 (reçu ${out.pendingTransfer.dueIn})`);
  }
  const first = scheduleTransfer(base, 'x', { rand: () => 0.2 });
  const second = scheduleTransfer(first, 'y', { rand: () => 0.8 });
  assert.equal(second.pendingTransfer.targetId, 'x', 'un transfert en attente n’est jamais remplacé');
  assert.equal(second.pendingTransfer.dueIn, first.pendingTransfer.dueIn);
  // Service par le plan : dueIn = nombre d'essais avant le transfert.
  for (const [v, expectedDue] of [[0, 1], [0.4, 2], [0.8, 3]]) {
    const scheduled = scheduleTransfer(defaultTrialState(), 'x', { rand: () => v });
    assert.equal(scheduled.pendingTransfer.dueIn, expectedDue);
    let s = scheduled;
    let servedAt = null;
    for (let i = 1; i <= 5; i += 1) {
      const r = planNextTrial(s, ['x', 'y'], { day: '2026-12-16', rand: seeded(6), settings: { probes: false, reviews: false } });
      s = r.state;
      if (r.kind === 'transfer') {
        assert.equal(r.targetId, 'x', 'le transfert porte la même cible');
        servedAt = i;
        assert.equal(s.pendingTransfer, null, 'transfert effacé après service');
        break;
      }
    }
    assert.equal(servedAt, expectedDue, `dueIn ${expectedDue} : transfert servi à l’essai ${expectedDue}`);
    const after = planNextTrial(s, ['x', 'y'], { day: '2026-12-16', rand: seeded(6), settings: { probes: false, reviews: false } });
    assert.notEqual(after.kind, 'transfer', 'jamais de transfert en chaîne');
  }
});

// 6. Interrupteur errorBlock : coupé, aucun transfert (plan et enregistrement d'une erreur).
await check('interrupteur errorBlock : coupé, aucun transfert ; actif, transfert après erreur', async () => {
  const pending = { ...defaultTrialState(), pendingTransfer: { targetId: 'x', dueIn: 0 } };
  const off = planNextTrial(pending, ['x', 'y'], { day: '2026-12-16', rand: seeded(8), settings: { errorBlock: false, probes: false, reviews: false } });
  assert.notEqual(off.kind, 'transfer', 'errorBlock false : le plan ne sert pas le transfert');
  assert.equal(off.kind, 'target', 'rotation normale à la place');
  assert.ok(['x', 'y'].includes(off.targetId), 'cible de rotation dans le pool');
  assert.deepEqual(off.state.pendingTransfer, { targetId: 'x', dueIn: 0 }, 'transfert en attente conservé quand coupé');
  const on = planNextTrial(pending, ['x', 'y'], { day: '2026-12-16', rand: seeded(8), settings: { errorBlock: true, probes: false, reviews: false } });
  assert.equal(on.kind, 'transfer');
  assert.equal(on.targetId, 'x');
  assert.equal(on.state.pendingTransfer, null);
  // Chemin réel : observeRecordedTrial d'une erreur dans un jeu.
  const ct = await load('modules/choice-trial.js');
  ct.resetChoiceTrialCache();
  await ct.setTrialSwitchFor('LS-EB-OFF', 'errorBlock', false, { persist: false });
  ct.setTrialState('LS-EB-OFF', defaultTrialState());
  ct.observeRecordedTrial({ goalId: 'LS-EB-OFF', result: 'minus', day: '2026-12-16', meta: { target: 't', kind: 'target', erred: true, status: 'apres_erreur' } });
  assert.equal(ct.getTrialState('LS-EB-OFF').pendingTransfer, null, 'errorBlock coupé : aucune erreur ne programme de transfert');
  await ct.setTrialSwitchFor('LS-EB-ON', 'errorBlock', true, { persist: false });
  ct.setTrialState('LS-EB-ON', defaultTrialState());
  ct.observeRecordedTrial({ goalId: 'LS-EB-ON', result: 'minus', day: '2026-12-16', meta: { target: 't', kind: 'target', erred: true, status: 'apres_erreur' } });
  const pt = ct.getTrialState('LS-EB-ON').pendingTransfer;
  assert.ok(pt && pt.targetId === 't' && pt.dueIn >= 1 && pt.dueIn <= 3, 'errorBlock actif : transfert programmé dans 1 à 3 essais');
  ct.resetChoiceTrialCache();
});

// 7. Relecture d'un état v10.88 rempli sans perte + ancien pendingTransfer (avec form) relu en généralisation.
await check('v10.88 : état rempli relu sans perte, ancien pendingTransfer avec form = généralisation, nouveau distinct', async () => {
  const raw = defaultTrialState();
  raw.targets = {
    x: {
      presentations: 7, aloneStreak: 3, aloneTotal: 9, errorStreak: 1, consecutiveErrors: 0,
      acquired: true, acquiredDay: '2026-12-01', forms: ['photo', 'dessin'], lastSeenDay: '2026-12-10',
      reviewStage: 2, nextReviewDay: '2026-12-13', lastProbeDay: '2026-12-08', probeDueDay: '2026-12-15',
      generalisationDone: true, errorless: 2, hardDayTouched: '2026-12-09',
    },
  };
  raw.targetOrder = ['x'];
  raw.recentTargets = ['x', 'y', 'x'];
  raw.recentPositions = [{ n: 2, pos: 1 }, { n: 4, pos: 0 }];
  raw.pendingGeneralisation = { targetId: 'x', dueIn: 2, form: 'dessin' };
  raw.pendingTransfer = null;
  raw.recentOutcomes = [{ day: '2026-12-10', result: 'plus', kind: 'target', targetId: 'x', ts: 123, hardDay: false, alone: true }];
  raw.session = { day: '2026-12-10', n: 4, warmup: 1, probeDay: '2026-12-08', planned: 7, lastReviewPlanned: 5 };
  raw.trialCount = 12;
  raw.stagePassDays = ['2026-12-09', '2026-12-10'];
  raw.stagePassedDay = '2026-12-10';
  raw.hardDay = false;
  raw.celebrationCount = 3;
  raw.stage = 3;
  raw.probeFailStreak = 1;
  raw.stageReviewSuggestion = { stage: 2, day: '2026-12-09' };
  const norm = normalizeTrialState(JSON.parse(JSON.stringify(raw)));
  assert.deepEqual(norm, raw, 'état v10.88 rempli relu à l’identique (aucune perte)');
  // Ancien pendingTransfer avec form : relu comme généralisation, sans laisser de transfert vide.
  const old = { ...JSON.parse(JSON.stringify(raw)), pendingGeneralisation: null, pendingTransfer: { targetId: 'g', dueIn: 0, form: 'photo' } };
  const oldNorm = normalizeTrialState(old);
  assert.deepEqual(oldNorm.pendingGeneralisation, { targetId: 'g', dueIn: 0, form: 'photo' }, 'ancien pendingTransfer relu en pendingGeneralisation');
  assert.equal('pendingTransfer' in oldNorm, false, 'l’ancien champ pendingTransfer converti disparaît');
  const genPlan = planNextTrial(oldNorm, ['g'], { day: '2026-12-16', rand: seeded(9), settings: { probes: false, reviews: false } });
  assert.equal(genPlan.kind, 'generalisation', 'le plan sert bien la généralisation relue');
  assert.equal(genPlan.state.pendingGeneralisation, null);
  // Nouveau pendingTransfer distinct de pendingGeneralisation : les deux coexistent.
  const both = { ...JSON.parse(JSON.stringify(raw)), pendingTransfer: { targetId: 't', dueIn: 2 } };
  const bothNorm = normalizeTrialState(both);
  assert.deepEqual(bothNorm.pendingGeneralisation, { targetId: 'x', dueIn: 2, form: 'dessin' });
  assert.deepEqual(bothNorm.pendingTransfer, { targetId: 't', dueIn: 2 });
  const afterT = planNextTrial(bothNorm, ['t', 'x'], { day: '2026-12-16', rand: seeded(9), settings: { probes: false, reviews: false } });
  assert.notEqual(afterT.kind, 'transfer');
  const afterT2 = planNextTrial(afterT.state, ['t', 'x'], { day: '2026-12-16', rand: seeded(9), settings: { probes: false, reviews: false } });
  assert.equal(afterT2.kind, 'transfer');
  assert.equal(afterT2.targetId, 't');
  assert.deepEqual(afterT2.state.pendingGeneralisation, { targetId: 'x', dueIn: 2, form: 'dessin' }, 'la généralisation en attente reste distincte et intacte');
});

// 8. Révisions : délais après applyTrial (1, puis 3, puis 7 jours), due servie, échec → lendemain.
await check('révisions : dues servies après 1, 3 puis 7 jours, échec → lendemain', async () => {
  let s = acquiredState('x', '2026-12-01');
  assert.equal(s.targets.x.acquired, true);
  assert.equal(s.targets.x.acquiredDay, '2026-12-01');
  assert.equal(s.targets.x.nextReviewDay, '2026-12-02', 'acquisition : révision due le lendemain (+1)');
  s.pendingGeneralisation = null;
  const settings = { probes: false, reviews: true };
  // Jour +1 : 2 échauffements puis révision.
  const d1 = '2026-12-02';
  const w1 = afterWarmup(s, ['x'], d1, { settings });
  const r1 = planNextTrial(w1, ['x'], { day: d1, rand: seeded(10), settings });
  assert.equal(r1.kind, 'review');
  assert.equal(r1.targetId, 'x');
  assert.equal(reviewDue(s, '2026-12-01'), null, 'pas de révision le jour même de l’acquisition');
  assert.equal(reviewDue(w1, '2026-12-02'), 'x', 'révision due à +1 jour');
  let a1;
  ({ state: a1 } = applyTrial(r1.state, { targetId: 'x', result: 'plus', day: d1, kind: 'review' }));
  assert.equal(a1.targets.x.reviewStage, 1);
  assert.equal(a1.targets.x.nextReviewDay, '2026-12-05', 'après réussite : +3 jours');
  assert.equal(daysBetween(d1, a1.targets.x.nextReviewDay), 3);
  // Les essais écoulés depuis la révision précédente ne doivent plus bloquer la suivante (règle 1 sur 5).
  const a1Clean = { ...a1, recentOutcomes: [] };
  // Jour +3 (2026-12-05) : due ; la veille 2026-12-04 ne l'est pas.
  const dEarly = '2026-12-04';
  const wEarly = afterWarmup(a1Clean, ['x'], dEarly, { settings });
  const rEarly = planNextTrial(wEarly, ['x'], { day: dEarly, rand: seeded(10), settings });
  assert.notEqual(rEarly.kind, 'review', 'pas de révision avant l’échéance');
  const d2 = '2026-12-05';
  const w2 = afterWarmup(a1Clean, ['x'], d2, { settings });
  const r2 = planNextTrial(w2, ['x'], { day: d2, rand: seeded(10), settings });
  assert.equal(r2.kind, 'review', 'révision due à +3 jours servie');
  let a2;
  ({ state: a2 } = applyTrial(r2.state, { targetId: 'x', result: 'plus', day: d2, kind: 'review' }));
  assert.equal(a2.targets.x.reviewStage, 2);
  assert.equal(a2.targets.x.nextReviewDay, '2026-12-12', 'après 2e réussite : +7 jours');
  assert.equal(daysBetween(d2, a2.targets.x.nextReviewDay), 7);
  const a2Clean = { ...a2, recentOutcomes: [] };
  const d3 = '2026-12-12';
  const w3 = afterWarmup(a2Clean, ['x'], d3, { settings });
  const r3 = planNextTrial(w3, ['x'], { day: d3, rand: seeded(10), settings });
  assert.equal(r3.kind, 'review', 'révision due à +7 jours servie');
  // Échec (non réussi ou avec aide) : prochaine révision le lendemain, cible toujours acquise.
  for (const result of ['minus', 'prompt']) {
    let z = acquiredState('z', '2026-12-01');
    z.pendingGeneralisation = null;
    const dz = '2026-12-02';
    const wz = afterWarmup(z, ['z'], dz, { settings });
    const rz = planNextTrial(wz, ['z'], { day: dz, rand: seeded(10), settings });
    assert.equal(rz.kind, 'review');
    const resFail = applyTrial(rz.state, { targetId: 'z', result, day: dz, kind: 'review' });
    assert.equal(resFail.state.targets.z.nextReviewDay, '2026-12-03', `révision ${result} : revue le lendemain`);
    assert.equal(resFail.state.targets.z.acquired, true, 'la cible reste acquise');
    assert.equal(reviewDue(resFail.state, '2026-12-03'), 'z');
  }
});

// 9. Révisions : au plus 1 sur 5 essais, coupées par l'interrupteur, sans étoile ni porte.
await check('révisions : au plus 1 sur 5, interrupteur reviews, ni étoile ni porte', async () => {
  const base = acquiredState('x', '2026-12-01');
  base.pendingGeneralisation = null;
  const day = '2026-12-02';
  const due = {
    ...base,
    targets: { ...base.targets, x: { ...base.targets.x, nextReviewDay: day } },
    session: { day, n: 0, warmup: 2, probeDay: null, planned: 0, lastReviewPlanned: null },
    recentOutcomes: [],
  };
  let s = due;
  const indices = [];
  for (let i = 0; i < 16; i += 1) {
    const r = planNextTrial(s, ['x'], { day, rand: seeded(12), settings: { probes: false, reviews: true } });
    s = r.state;
    if (r.kind === 'review') indices.push(i);
  }
  assert.ok(indices.length >= 2, 'plusieurs révisions servies');
  assert.equal(indices[0], 0, 'révision servie dès qu’elle est due');
  for (let k = 1; k < indices.length; k += 1) {
    assert.ok(indices[k] - indices[k - 1] >= 5, `écart ≥ 5 essais entre deux révisions (reçu ${indices[k] - indices[k - 1]})`);
  }
  for (let start = 0; start + 5 <= 16; start += 1) {
    const inWindow = indices.filter((i) => i >= start && i < start + 5).length;
    assert.ok(inWindow <= 1, `au plus 1 révision sur 5 essais (fenêtre ${start})`);
  }
  // Derniers 5 résultats : une révision récente bloque ; une révision plus ancienne ne bloque pas.
  const recentReview = {
    ...due,
    recentOutcomes: [
      { result: 'plus', kind: 'target' }, { result: 'plus', kind: 'target' },
      { result: 'plus', kind: 'target' }, { result: 'plus', kind: 'target' },
      { result: 'plus', kind: 'review' },
    ],
  };
  const blocked = planNextTrial(recentReview, ['x'], { day, rand: seeded(12), settings: { probes: false, reviews: true } });
  assert.notEqual(blocked.kind, 'review', 'révision dans les 5 derniers essais : bloquée');
  assert.equal(blocked.state.session.lastReviewPlanned, null);
  const metaReview = {
    ...due,
    recentOutcomes: [
      { result: 'plus', kind: 'target' }, { result: 'plus', kind: 'target' },
      { result: 'plus', kind: 'target' }, { result: 'plus', kind: 'target' },
      { result: 'plus', kind: 'target', meta: { kind: 'review' } },
    ],
  };
  const blockedMeta = planNextTrial(metaReview, ['x'], { day, rand: seeded(12), settings: { probes: false, reviews: true } });
  assert.notEqual(blockedMeta.kind, 'review', 'meta.kind review dans les 5 derniers : bloquée');
  const olderReview = {
    ...due,
    recentOutcomes: [
      { result: 'plus', kind: 'review' },
      { result: 'plus', kind: 'target' }, { result: 'plus', kind: 'target' },
      { result: 'plus', kind: 'target' }, { result: 'plus', kind: 'target' },
      { result: 'plus', kind: 'target' },
    ],
  };
  const allowed = planNextTrial(olderReview, ['x'], { day, rand: seeded(12), settings: { probes: false, reviews: true } });
  assert.equal(allowed.kind, 'review', 'révision sortie des 5 derniers essais : de nouveau permise');
  // Interrupteur reviews coupé : aucune révision, aucun compteur modifié.
  const off = planNextTrial(due, ['x'], { day, rand: seeded(12), settings: { probes: false, reviews: false } });
  assert.notEqual(off.kind, 'review', 'reviews false : pas de révision');
  assert.equal(off.state.session.lastReviewPlanned, null);
  assert.equal(off.state.session.probeDay, null);
  assert.equal(off.state.targets.x.nextReviewDay, day);
  // Ni étoile, ni porte de niveau/palier pour une révision.
  for (const kind of ['review', 'probe-maintien', 'probe-generalisation']) {
    const cel = celebrationFor('plus', 2, { kind });
    assert.equal(cel.type, 'soft', `${kind} : bravo doux`);
    assert.equal(cel.star, false, `${kind} : aucune étoile`);
    assert.equal(cel.banner, false);
    assert.equal(cel.confetti, 0);
  }
  const reviewTrials = Array.from({ length: 10 }, (_, i) => ({ day: '2026-12-02', ts: i + 1, result: 'plus', meta: { target: `t${i}`, kind: 'review' } }));
  assert.equal(levelGate(reviewTrials).total, 0, 'révisions exclues de la porte de niveau');
  assert.equal(levelGate(reviewTrials).canFinishLevel, false);
  const sg = stageGate({ '2026-12-14': reviewTrials, '2026-12-15': reviewTrials }, { targetsInGame: 5 });
  assert.equal(sg.canChangeStage, false, 'révisions exclues de la porte de palier');
});

// 10. Sondes : maintien 7 jours, généralisation à partir de l'étape 3, une seule par jour et par jeu.
await check('sondes : maintien 7 jours, généralisation étape ≥ 3, une seule par jour', async () => {
  let s = acquiredState('x', '2026-12-01');
  s.pendingGeneralisation = null;
  assert.equal(s.targets.x.probeDueDay, '2026-12-08', 'sonde de maintien due à +7 jours');
  const settings = { probes: true, reviews: false };
  // Avant l'échéance : pas de sonde de maintien.
  const dBefore = '2026-12-07';
  const wBefore = afterWarmup({ ...s, session: { ...s.session, day: dBefore, warmup: 0 } }, ['x'], dBefore, { settings });
  const before = planNextTrial(wBefore, ['x'], { day: dBefore, rand: seeded(14), settings });
  assert.ok(!String(before.kind).startsWith('probe'), 'pas de sonde avant +7 jours');
  // Au 7e jour : sonde de maintien servie en tout premier essai, avant l'échauffement.
  const d7 = '2026-12-08';
  assert.notEqual(probeDue(s, '2026-12-07') && probeDue(s, '2026-12-07').kind, 'probe-maintien', 'pas de sonde de maintien avant +7 jours');
  assert.deepEqual(probeDue(s, d7), { kind: 'probe-maintien', targetId: 'x' });
  const p7 = planNextTrial({ ...s, session: { ...s.session, day: d7, warmup: 0, planned: 0 } }, ['x'], { day: d7, rand: seeded(14), settings });
  assert.equal(p7.kind, 'probe-maintien');
  assert.equal(p7.targetId, 'x');
  assert.equal(p7.state.session.probeDay, d7);
  const beforeProbe = p7.state.targets.x;
  const probePlus = applyTrial(p7.state, { targetId: 'x', result: 'plus', day: d7, kind: 'probe-maintien' });
  const after = probePlus.state.targets.x;
  assert.equal(after.acquired, true, 'la sonde ne touche pas à l’acquisition');
  assert.equal(after.acquiredDay, beforeProbe.acquiredDay);
  assert.equal(after.aloneStreak, beforeProbe.aloneStreak, 'la sonde ne touche pas à la série seule');
  assert.equal(after.aloneTotal, beforeProbe.aloneTotal);
  assert.equal(after.reviewStage, beforeProbe.reviewStage, 'la sonde ne touche pas aux révisions');
  assert.equal(after.nextReviewDay, beforeProbe.nextReviewDay);
  assert.equal(after.errorStreak, beforeProbe.errorStreak);
  assert.equal(after.probeDueDay, '2026-12-15', 'sonde de maintien suivante +7 jours');
  assert.equal(probePlus.celebration.type, 'soft', 'sonde réussie : bravo doux');
  assert.equal(probePlus.celebration.star, false);
  assert.equal(probePlus.celebration.banner, false);
  assert.equal(probePlus.celebration.confetti, 0);
  // Généralisation : pas avant 5 jours ni avant l'étape 3 ; servie à l'étape 3 après 5 jours.
  let g = acquiredState('x', '2026-12-01', 3);
  g.pendingGeneralisation = null;
  assert.deepEqual(probeDue(g, '2026-12-06'), { kind: 'probe-generalisation', targetId: 'x' });
  const dGen = '2026-12-06';
  const w4 = afterWarmup({ ...g, session: { ...g.session, day: '2026-12-05', warmup: 0 } }, ['x'], '2026-12-05', { settings });
  const r4 = planNextTrial(w4, ['x'], { day: '2026-12-05', rand: seeded(14), settings });
  assert.ok(!String(r4.kind).startsWith('probe'), 'généralisation : pas à +4 jours');
  const gen = planNextTrial({ ...g, session: { ...g.session, day: dGen, warmup: 0, planned: 0 } }, ['x'], { day: dGen, rand: seeded(14), settings });
  assert.equal(gen.kind, 'probe-generalisation', 'généralisation servie à l’étape 3 après 5 jours');
  assert.equal(gen.targetId, 'x');
  // Généralisation avec une autre cible réussie : l'échauffement passe d'abord, hors cible sondée.
  let gTwo = { ...g };
  for (let i = 0; i < 3; i += 1) ({ state: gTwo } = applyTrial(gTwo, { targetId: 'y', result: 'plus', day: '2026-12-01', kind: 'target' }));
  gTwo.pendingGeneralisation = null;
  const gs = { ...gTwo, session: { ...gTwo.session, day: dGen, warmup: 0, planned: 0 } };
  const gw1 = planNextTrial(gs, ['x', 'y'], { day: dGen, rand: seeded(14), settings });
  assert.equal(gw1.kind, 'warmup');
  assert.notEqual(gw1.targetId, 'x', 'la cible de généralisation est exclue de l’échauffement');
  const gw2 = planNextTrial(gw1.state, ['x', 'y'], { day: dGen, rand: seeded(14), settings });
  assert.equal(gw2.kind, 'warmup');
  assert.notEqual(gw2.targetId, 'x');
  const gw3 = planNextTrial(gw2.state, ['x', 'y'], { day: dGen, rand: seeded(14), settings });
  assert.equal(gw3.kind, 'probe-generalisation', 'généralisation servie après l’échauffement');
  assert.equal(gw3.targetId, 'x');
  const genPlus = applyTrial(gen.state, { targetId: 'x', result: 'plus', day: dGen, kind: 'probe-generalisation' });
  assert.equal(genPlus.state.targets.x.generalisationDone, true, 'généralisation faite une seule fois');
  assert.equal(genPlus.state.targets.x.acquired, true);
  assert.equal(genPlus.state.targets.x.nextReviewDay, g.targets.x.nextReviewDay);
  const dNext = '2026-12-07';
  const wNext = afterWarmup({ ...genPlus.state, session: { ...genPlus.state.session, day: dNext, warmup: 0 } }, ['x'], dNext, { settings });
  const nextDay = planNextTrial(wNext, ['x'], { day: dNext, rand: seeded(14), settings });
  assert.ok(!String(nextDay.kind).startsWith('probe'), 'généralisation non refaite le lendemain');
  // Étape 2 : jamais de sonde de généralisation.
  let g2 = acquiredState('x', '2026-12-01', 2);
  g2.pendingGeneralisation = null;
  const wStage2 = afterWarmup({ ...g2, session: { ...g2.session, day: dGen, warmup: 0 } }, ['x'], dGen, { settings });
  const stage2 = planNextTrial(wStage2, ['x'], { day: dGen, rand: seeded(14), settings });
  assert.ok(!String(stage2.kind).startsWith('probe'), 'étape 2 : pas de sonde de généralisation');
  // Deux cibles dues : une seule sonde par jour ; le lendemain, l'autre cible est sondée.
  let two = acquiredState('x', '2026-12-01', 3);
  for (let i = 0; i < 3; i += 1) ({ state: two } = applyTrial(two, { targetId: 'y', result: 'plus', day: '2026-12-01', kind: 'target' }));
  two.pendingGeneralisation = null;
  const startTwo = { ...two, session: { ...two.session, day: d7, warmup: 0, probeDay: null, planned: 0 } };
  const pFirst = planNextTrial(startTwo, ['x', 'y'], { day: d7, rand: seeded(14), settings });
  assert.equal(pFirst.kind, 'probe-maintien');
  const firstTarget = pFirst.targetId;
  let pState = pFirst.state;
  let extraProbes = 0;
  for (let i = 0; i < 4; i += 1) {
    const r = planNextTrial(pState, ['x', 'y'], { day: d7, rand: seeded(14), settings });
    if (r.kind === 'warmup') assert.notEqual(r.targetId, firstTarget, 'échauffement hors cible sondée');
    pState = r.state;
    if (String(r.kind).startsWith('probe')) extraProbes += 1;
  }
  assert.equal(extraProbes, 0, 'une seule sonde par jour et par jeu');
  const afterFirst = applyTrial(pState, { targetId: firstTarget, result: 'plus', day: d7, kind: 'probe-maintien' }).state;
  const d8 = '2026-12-09';
  const pSecond = planNextTrial({ ...afterFirst, session: { ...afterFirst.session, day: d8, warmup: 0, probeDay: null, planned: 0 } }, ['x', 'y'], { day: d8, rand: seeded(14), settings });
  assert.equal(pSecond.kind, 'probe-maintien', 'le lendemain, l’autre cible due est sondée');
  assert.notEqual(pSecond.targetId, firstTarget, 'l’autre cible (la première n’est plus due)');
  // Interrupteur probes coupé : aucune sonde, dates inchangées.
  const off = planNextTrial(
    { ...s, session: { ...s.session, day: d7, warmup: 2, probeDay: null, planned: 0 } },
    ['x'], { day: d7, rand: seeded(14), settings: { probes: false, reviews: false } },
  );
  assert.ok(!String(off.kind).startsWith('probe'), 'probes false : aucune sonde');
  assert.equal(off.state.session.probeDay, null);
  assert.equal(off.state.targets.x.probeDueDay, '2026-12-08');
});

// 11. Sondes : échec sans signal, 2 échecs de maintien hors jour difficile = suggestion adulte seulement.
await check('sondes : échec doux, 2 échecs de maintien hors jour difficile → suggestion adulte sans changement auto', async () => {
  const s0 = acquiredState('x', '2026-12-01', 3);
  s0.pendingGeneralisation = null;
  const before = s0.targets.x;
  const f1 = applyTrial(s0, { targetId: 'x', result: 'minus', day: '2026-12-08', kind: 'probe-maintien' });
  assert.equal(f1.celebration.type, 'none', 'échec de sonde : aucun signal');
  assert.equal(f1.celebration.star, false);
  assert.equal(f1.celebration.banner, false);
  assert.equal(f1.celebration.confetti, 0);
  assert.equal(f1.state.probeFailStreak, 1);
  assert.equal(f1.state.stageReviewSuggestion, null, 'un seul échec : pas encore de suggestion');
  assert.equal(f1.state.stage, 3);
  assert.equal(f1.state.targets.x.acquired, true);
  const f2 = applyTrial(f1.state, { targetId: 'x', result: 'minus', day: '2026-12-09', kind: 'probe-maintien' });
  assert.equal(f2.state.probeFailStreak, 2);
  assert.deepEqual(f2.state.stageReviewSuggestion, { stage: 3, day: '2026-12-09' }, '2 échecs : suggestion pour l’adulte');
  assert.deepEqual(stageReviewSuggestion(f2.state), { stage: 3, day: '2026-12-09' });
  const copy = stageReviewSuggestion(f2.state);
  copy.stage = 1;
  assert.equal(stageReviewSuggestion(f2.state).stage, 3, 'la suggestion est une copie, l’état n’est pas modifié');
  assert.equal(f2.state.stage, 3, 'aucun changement automatique d’étape');
  assert.equal(f2.state.targets.x.acquired, true, 'aucune perte d’acquisition');
  assert.equal(f2.state.targets.x.nextReviewDay, before.nextReviewDay, 'aucune date de révision modifiée');
  assert.equal(f2.state.targets.x.errorStreak, before.errorStreak, 'aucune pénalité d’erreur sur la cible');
  // Jour difficile : l'échec ne compte pas.
  const hard = applyTrial(s0, { targetId: 'x', result: 'minus', day: '2026-12-08', kind: 'probe-maintien', hardDay: true });
  assert.equal(hard.state.probeFailStreak, 0, 'jour difficile : échec de sonde non compté');
  assert.equal(hard.state.stageReviewSuggestion, null);
  // Une réussite remet le compteur et la suggestion à zéro.
  const reset = applyTrial(f2.state, { targetId: 'x', result: 'plus', day: '2026-12-10', kind: 'probe-maintien' });
  assert.equal(reset.state.probeFailStreak, 0, 'réussite : compteur remis à zéro');
  assert.equal(reset.state.stageReviewSuggestion, null, 'réussite : suggestion effacée');
  assert.equal(reset.state.stage, 3);
  // Les sondes n'entrent ni dans la porte de niveau ni dans la porte de palier.
  const probeTrials = Array.from({ length: 10 }, (_, i) => ({ day: '2026-12-08', ts: i + 1, result: 'plus', meta: { target: `p${i}`, kind: i % 2 ? 'probe-maintien' : 'probe-generalisation' } }));
  assert.equal(levelGate(probeTrials).total, 0, 'sondes exclues de la porte de niveau');
  assert.equal(levelGate(probeTrials).canFinishLevel, false);
  assert.equal(stageGate({ '2026-12-14': probeTrials, '2026-12-15': probeTrials }, { targetsInGame: 5 }).canChangeStage, false);
});

// 12. Célébrations : étapes 1–4 inchangées, étapes 5–6 une réussite seule sur deux par compteur d'état, sans hasard.
await check('celebrationFor : étapes 1–4 inchangées ; étapes 5–6 une réussite seule sur deux par compteur, sans Math.random', async () => {
  for (const stage of [1, 2, 3, 4]) {
    assert.deepEqual(celebrationFor('plus', stage, { kind: 'target' }), { type: 'full', star: true, banner: true, confetti: 18 }, `étape ${stage} : réussite seule = pleine fête`);
    assert.deepEqual(celebrationFor('prompt', stage, { kind: 'target' }), { type: 'soft', star: false, banner: false, confetti: 0 }, `étape ${stage} : avec aide = bravo doux`);
    assert.deepEqual(celebrationFor('plus', stage, { kind: 'target', hadError: true }), { type: 'soft', star: false, banner: false, confetti: 0 }, `étape ${stage} : après erreur = doux`);
    assert.deepEqual(celebrationFor('minus', stage, { kind: 'target' }), { type: 'none', star: false, banner: false, confetti: 0 });
  }
  for (const stage of [5, 6]) {
    assert.deepEqual(celebrationFor('plus', stage, { kind: 'target', nthAlone: 1 }), { type: 'half', star: true, banner: true, confetti: 9 }, `étape ${stage} : 1re réussite seule = demi-fête`);
    assert.deepEqual(celebrationFor('plus', stage, { kind: 'target', nthAlone: 2 }), { type: 'none', star: true, banner: false, confetti: 0 }, `étape ${stage} : 2e réussite seule = sans fête`);
    assert.deepEqual(celebrationFor('plus', stage, { kind: 'target', nthAlone: 3 }), { type: 'half', star: true, banner: true, confetti: 9 });
    assert.deepEqual(celebrationFor('plus', stage, { kind: 'target', nthAlone: 4 }), { type: 'none', star: true, banner: false, confetti: 0 });
  }
  const originalRandom = Math.random;
  Math.random = () => { throw new Error('Math.random interdit pour les célébrations'); };
  try {
    let s = defaultTrialState();
    s.stage = 5;
    const c1 = applyTrial(s, { targetId: 'x', result: 'plus', day: '2026-12-16', kind: 'target', stage: 5 });
    assert.equal(c1.state.celebrationCount, 1);
    assert.deepEqual(c1.celebration, { type: 'half', star: true, banner: true, confetti: 9 }, '1re réussite seule à l’étape 5 : demi-fête');
    const c2 = applyTrial(c1.state, { targetId: 'x', result: 'plus', day: '2026-12-16', kind: 'target', stage: 5 });
    assert.equal(c2.state.celebrationCount, 2);
    assert.deepEqual(c2.celebration, { type: 'none', star: true, banner: false, confetti: 0 }, '2e réussite seule à l’étape 5 : sans fête');
    const c3 = applyTrial(c2.state, { targetId: 'x', result: 'plus', day: '2026-12-16', kind: 'target', stage: 5 });
    assert.equal(c3.state.celebrationCount, 3);
    assert.deepEqual(c3.celebration, { type: 'half', star: true, banner: true, confetti: 9 }, '3e réussite seule : demi-fête');
    const direct = celebrationFor('plus', 6, { kind: 'target', nthAlone: 2 });
    assert.equal(direct.type, 'none');
  } finally {
    Math.random = originalRandom;
  }
});

// 13. Bravo égal : même fête pour aide / après erreur, sans étoile ; étoile réservée aux réussites seules.
await check('celebrationFor : bravo égal (aide et après erreur) = même fête sans étoile ; étoile réservée aux réussites seules', async () => {
  assert.deepEqual(celebrationFor('prompt', 2, { kind: 'target', equalPraise: true }), { type: 'full', star: false, banner: true, confetti: 18 }, 'avec aide + bravo égal : fête pleine sans étoile');
  assert.deepEqual(celebrationFor('plus', 2, { kind: 'target', hadError: true, equalPraise: true }), { type: 'full', star: false, banner: true, confetti: 18 }, 'réussi après erreur + bravo égal : fête pleine sans étoile');
  assert.deepEqual(celebrationFor('minus', 2, { kind: 'target', hadError: true, equalPraise: true }), { type: 'full', star: false, banner: true, confetti: 18 }, 'bonne image après erreur + bravo égal : fête pleine sans étoile');
  assert.deepEqual(celebrationFor('prompt', 2, { kind: 'target', equalPraise: false }), { type: 'soft', star: false, banner: false, confetti: 0 }, 'bravo égal coupé : avec aide reste doux');
  assert.deepEqual(celebrationFor('plus', 2, { kind: 'target', hadError: true, equalPraise: false }), { type: 'soft', star: false, banner: false, confetti: 0 });
  assert.deepEqual(celebrationFor('minus', 2, { kind: 'target', hadError: true, equalPraise: false }), { type: 'none', star: false, banner: false, confetti: 0 });
  // Étapes 5–6 avec bravo égal : même rythme une fête sur deux, jamais d'étoile pour aide/erreur.
  assert.deepEqual(celebrationFor('prompt', 5, { kind: 'target', equalPraise: true, nthAlone: 1 }), { type: 'half', star: false, banner: true, confetti: 9 });
  assert.deepEqual(celebrationFor('prompt', 5, { kind: 'target', equalPraise: true, nthAlone: 2 }), { type: 'none', star: false, banner: false, confetti: 0 });
  assert.deepEqual(celebrationFor('plus', 5, { kind: 'target', hadError: true, equalPraise: true, nthAlone: 1 }), { type: 'half', star: false, banner: true, confetti: 9 });
  // Échauffement : bravo normal mais jamais d'étoile. Transfert réussi seul : grand bravo avec étoile.
  assert.equal(celebrationFor('plus', 1, { kind: 'warmup' }).star, false, 'échauffement : pas d’étoile');
  assert.equal(celebrationFor('plus', 1, { kind: 'warmup' }).type, 'full', 'échauffement : bravo normal');
  assert.deepEqual(celebrationFor('plus', 1, { kind: 'transfer' }), { type: 'full', star: true, banner: true, confetti: 18 }, 'transfert réussi seul : grand bravo');
  assert.equal(celebrationFor('prompt', 1, { kind: 'transfer', equalPraise: true }).star, false, 'transfert aidé : pas d’étoile');
  // Balayage systématique : star true seulement pour une réussite seule hors types sans étoile.
  const noStarKinds = ['warmup', 'review', 'probe-maintien', 'probe-generalisation'];
  for (const result of ['plus', 'prompt', 'minus']) {
    for (const stage of [1, 5]) {
      for (const kind of ['target', 'warmup', 'transfer', 'review', 'probe-maintien', 'probe-generalisation']) {
        for (const hadError of [false, true]) {
          for (const equalPraise of [false, true]) {
            for (const nthAlone of [1, 2]) {
              const cel = celebrationFor(result, stage, { kind, hadError, equalPraise, nthAlone });
              if (cel.star) {
                assert.ok(result === 'plus' && !hadError && !noStarKinds.includes(kind), `étoile interdite ici : ${JSON.stringify({ result, stage, kind, hadError, equalPraise, cel })}`);
              }
              if ((result === 'prompt' || (hadError && result !== 'plus'))) {
                assert.equal(cel.star, false, 'aide ou erreur : jamais d’étoile');
              }
            }
          }
        }
      }
    }
  }
  // applyTrial avec bravo égal : le compteur avance et l'étoile reste fausse pour un essai aidé.
  let s = defaultTrialState();
  s.stage = 5;
  const p1 = applyTrial(s, { targetId: 'x', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 5, equalPraise: true });
  assert.equal(p1.state.celebrationCount, 1);
  assert.deepEqual(p1.celebration, { type: 'half', star: false, banner: true, confetti: 9 }, 'aide + bravo égal étape 5 : demi-fête sans étoile');
  const p2 = applyTrial(p1.state, { targetId: 'x', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 5, equalPraise: true });
  assert.equal(p2.state.celebrationCount, 2);
  assert.deepEqual(p2.celebration, { type: 'none', star: false, banner: false, confetti: 0 });
});

// 14. Étoile cumulée (Lot S-bis défaut 3) : réussite seule de type target ou transfer ;
// échauffement, révision et sondes sans étoile ; transfert toujours exclu des portes.
await check('boardAwardsStar : étoile pour target ou transfer réussi seul, transfert exclu des portes', async () => {
  const ct = await load('modules/choice-trial.js');
  const choices = [{ targetId: 'a', correct: true }, { targetId: 'b', correct: false }];
  for (const kind of ['warmup', 'review', 'probe-maintien', 'probe-generalisation']) {
    ct.prepareBoardChoices(`LS-STAR-${kind}`, choices, 0, { kind, assessment: true });
    assert.equal(ct.boardKind(`LS-STAR-${kind}`), kind);
    assert.equal(ct.boardAwardsStar(`LS-STAR-${kind}`, true), false, `${kind} : aucune étoile cumulée`);
    assert.equal(ct.boardAwardsStar(`LS-STAR-${kind}`, false), false);
  }
  ct.prepareBoardChoices('LS-STAR-target', choices, 0, { kind: 'target', assessment: true });
  assert.equal(ct.boardAwardsStar('LS-STAR-target', true), true, 'target réussi seul : étoile cumulée');
  assert.equal(ct.boardAwardsStar('LS-STAR-target', false), false, 'target avec aide : pas d’étoile');
  ct.prepareBoardChoices('LS-STAR-transfer', choices, 0, { kind: 'transfer', assessment: true });
  assert.equal(ct.boardAwardsStar('LS-STAR-transfer', true), true, 'transfert réussi seul : étoile cumulée');
  assert.equal(ct.boardAwardsStar('LS-STAR-transfer', false), false, 'transfert avec aide ou après erreur : pas d’étoile');
  const transferTrials = Array.from({ length: 10 }, (_, i) => ({
    day: '2026-12-16', ts: i + 1, result: 'plus', meta: { target: `t${i}`, kind: 'transfer' },
  }));
  assert.equal(levelGate(transferTrials).total, 0, 'transfert exclu de la porte de niveau');
  assert.equal(levelGate(transferTrials).canFinishLevel, false);
  const sg = stageGate({ '2026-12-15': transferTrials, '2026-12-16': transferTrials }, { targetsInGame: 5 });
  assert.equal(sg.canChangeStage, false, 'transfert exclu de la porte de palier');
  // Petit point Lot S-bis : le transfert reprend le tirage graine du jeu, même graine = même délai.
  const runSeededTransfer = () => {
    ct.resetChoiceTrialCache();
    ct.setTrialState('LS-SEED-TR', defaultTrialState());
    ct.pickTarget('LS-SEED-TR', ['a', 'b'], seeded(42));
    ct.prepareBoardChoices('LS-SEED-TR', choices, 0, { kind: 'target' });
    ct.observeRecordedTrial({ goalId: 'LS-SEED-TR', result: 'minus', day: '2026-12-16', meta: { target: 'a', kind: 'target', erred: true, status: 'apres_erreur' } });
    return ct.getTrialState('LS-SEED-TR').pendingTransfer;
  };
  // Sans hasard du téléphone : avec un seul essai comparé, un tirage au hasard donnait le même délai une fois sur trois.
  const hasard = Math.random;
  Math.random = () => { throw new Error('Math.random interdit pour programmer le transfert'); };
  try {
    const seededOne = runSeededTransfer();
    const seededTwo = runSeededTransfer();
    assert.deepEqual(seededOne, seededTwo, 'même graine du jeu : même transfert programmé');
    assert.equal(seededOne && seededOne.targetId, 'a');
  } finally {
    Math.random = hasard;
  }
  ct.resetChoiceTrialCache();
});

// 15. Interrupteurs : 6 interrupteurs par défaut actifs, noms figés, chacun coupe sa règle.
await check('interrupteurs : 6 réglages par défaut actifs, noms figés, chacun coupe sa règle', async () => {
  const ct = await load('modules/choice-trial.js');
  assert.equal(Object.isFrozen(ct.TRIAL_SWITCHES), true);
  assert.deepEqual(ct.TRIAL_SWITCHES, {
    fadeHelp: 'aide-efface', errorBlock: 'apres-erreur', soloPraise: 'grand-bravo-seul',
    gates: 'portes-reussite', reviews: 'revisions', probes: 'sondes',
  }, 'les 6 interrupteurs et leurs noms du journal');
  const defaults = ct.trialSwitchesFor('LS-SW-DEFAULT');
  assert.deepEqual(defaults, { fadeHelp: true, errorBlock: true, soloPraise: true, gates: true, reviews: true, probes: true }, 'tous actifs par défaut');
  assert.deepEqual(ct.trialSwitchesFor('LS-SW-OTHER'), defaults, 'valeurs par défaut par objectif');
  assert.equal(await ct.setTrialSwitchFor('LS-SW-DEFAULT', 'inconnu', false, { persist: false }), false, 'clé inconnue refusée');
  await ct.setTrialSwitchFor('LS-SW-DEFAULT', 'reviews', false, { persist: false });
  assert.equal(ct.trialSwitchesFor('LS-SW-DEFAULT').reviews, false);
  assert.equal(ct.trialSwitchesFor('LS-SW-OTHER').reviews, true, 'réglage propre à l’objectif');
  await ct.setTrialSwitchFor('LS-SW-DEFAULT', 'reviews', true, { persist: false });
  // soloPraise désactivé : le grand bravo s'applique aussi aux réussites aidées (sans étoile).
  ct.resetChoiceTrialCache();
  await ct.setEqualPraise(false, { persist: false });
  await ct.setTrialSwitchFor('LS-SW-SP', 'soloPraise', true, { persist: false });
  ct.setTrialState('LS-SW-SP', defaultTrialState());
  const spOn = ct.previewCelebration('LS-SW-SP', { targetId: 'x', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 2 });
  assert.equal(spOn.type, 'soft', 'soloPraise actif : réussite aidée = bravo doux');
  await ct.setTrialSwitchFor('LS-SW-SP2', 'soloPraise', false, { persist: false });
  ct.setTrialState('LS-SW-SP2', defaultTrialState());
  const spOff = ct.previewCelebration('LS-SW-SP2', { targetId: 'x', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 2 });
  assert.deepEqual(spOff, { type: 'full', star: false, banner: true, confetti: 18 }, 'soloPraise coupé : réussite aidée = même bravo, sans étoile');
  await ct.setTrialSwitchFor('LS-SW-SP3', 'soloPraise', false, { persist: false });
  ct.setTrialState('LS-SW-SP3', defaultTrialState());
  // Lot AL (A10-11) : la fête d'un essai enregistré est renvoyée ; elle n'est plus posée en retard pour le jeu suivant.
  const reel = ct.observeRecordedTrial({ goalId: 'LS-SW-SP3', result: 'prompt', day: '2026-12-16', meta: { target: 'x', kind: 'target', stage: 2 } });
  assert.deepEqual(reel, { type: 'full', star: false, banner: true, confetti: 18 }, 'grand bravo réel enregistré sans étoile quand soloPraise est coupé');
  // equalPraise global : même effet pour tous les jeux.
  ct.resetChoiceTrialCache();
  await ct.setEqualPraise(true, { persist: false });
  ct.setTrialState('LS-SW-EQ', defaultTrialState());
  const eq = ct.previewCelebration('LS-SW-EQ', { targetId: 'x', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 2 });
  assert.deepEqual(eq, { type: 'full', star: false, banner: true, confetti: 18 }, 'bravo égal actif : réussite aidée = fête pleine sans étoile');
  await ct.setEqualPraise(false, { persist: false });
  ct.setTrialState('LS-SW-EQ2', defaultTrialState());
  const noEq = ct.previewCelebration('LS-SW-EQ2', { targetId: 'x', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 2 });
  assert.equal(noEq.type, 'soft', 'bravo égal coupé : bravo doux');
  // gates : la règle lit l'interrupteur gates et exclut les types non comptés (source ciblée, comportement DOM).
  const levelsCode = stripComments(read('modules/levels.js'));
  assert.match(levelsCode, /trialSwitchesFor\(goalId\)\.gates\s*!==\s*false/, 'levels.js lit l’interrupteur gates');
  // 11.07 (réponse 50) : la liste est commune aux étoiles, aux niveaux, aux objectifs et aux graphiques (essais-comptes.js).
  assert.match(levelsCode, /compteAuBut\(/, 'levels.js lit la liste commune');
  assert.deepEqual([...GENRES_NON_COMPTES], ['warmup', 'transfer', 'review', 'probe-maintien', 'probe-generalisation'], 'types non comptés déclarés');
  assert.match(levelsCode, /if \(!countsForLevel\(trial\)\) return;/, 'applyOne ignore les types non comptés');
  assert.match(levelsCode, /canFinishLevel:\s*gatesOn\s*\?\s*gate\.canFinishLevel\s*:\s*true/, 'porte de niveau coupée sans gates');
  assert.match(levelsCode, /if \(gatesOn && event === 'levelup'\)/, 'porte de palier coupée sans gates');
  // Lot AL (A10-04) : la descente est vérifiée après chaque essai ('trial' = essai sans étoile), sinon elle n'arrivait qu'après une réussite.
  assert.match(levelsCode, /if \(gatesOn && \(event === 'trial' \|\| event === 'star' \|\| event === 'hold' \|\| event === 'levelup'\)\)/, 'descente douce coupée sans gates, vérifiée après chaque essai');
  // fadeHelp : le délai du plateau change vraiment (image déjà vue 5 fois, aide de l'adulte à 5 s).
  const vueCinqFois = { targets: { a: { presentations: 5 } }, targetOrder: ['a'] };
  const delaiAvec = async (id, fadeHelp) => {
    await ct.setTrialSwitchFor(id, 'fadeHelp', fadeHelp, { persist: false });
    ct.setTrialState(id, vueCinqFois);
    ct.prepareBoardChoices(id, [{ targetId: 'a', correct: true }, { targetId: 'b' }], 0, { kind: 'target' });
    return ct.boardHelpDelay(id, { baseMs: 5000, stage: 2 });
  };
  assert.equal(await delaiAvec('LS-SW-FADE1', true), 5000, 'aide qui s’efface : délai de l’adulte');
  assert.equal(await delaiAvec('LS-SW-FADE2', false), 3000, 'interrupteur coupé : aide toujours après 3 s');
  // Sondes, révisions et retour après erreur : coupés un par un dans le vrai tirage du jeu (pickTarget, date du jour).
  const { dayKey } = await load('modules/util.js');
  const prete = (cible, plus = {}) => ({
    targets: { x: { presentations: 5, aloneTotal: 5, acquired: true, acquiredDay: '2020-01-01', generalisationDone: true, ...cible } },
    targetOrder: ['x'], session: { day: dayKey(), warmup: 2 }, ...plus,
  });
  for (const [cle, attendu, etat] of [
    ['probes', 'probe-maintien', prete({ probeDueDay: '2020-01-08' })],
    ['reviews', 'review', prete({ nextReviewDay: '2020-01-02' })],
    ['errorBlock', 'transfer', prete({}, { pendingTransfer: { targetId: 'x', dueIn: 1 } })],
  ]) {
    for (const actif of [true, false]) {
      const id = `LS-SW-${cle}-${actif}`;
      await ct.setTrialSwitchFor(id, cle, actif, { persist: false });
      ct.setTrialState(id, etat);
      assert.equal(ct.pickTarget(id, ['x', 'y'], seeded(3)).kind, actif ? attendu : 'target', `${cle} ${actif ? 'actif' : 'coupé'}`);
    }
  }
  ct.resetChoiceTrialCache();
});

// 16. Journal daté des décisions : source/entrée decisionSwitchLog, entrées datées, borne à 100.
await check('journal daté : recordSwitch/switchLog écrivent decisionSwitchLog avec date, valeur et ts, borne 100', async () => {
  assert.ok(charts.SWITCH_NAMES.includes('bravo-egal'), 'bravo-egal présent dans les noms du journal');
  for (const name of ['aide-efface', 'apres-erreur', 'grand-bravo-seul', 'portes-reussite', 'revisions', 'sondes']) {
    assert.ok(charts.SWITCH_NAMES.includes(name), `nom ${name} présent dans SWITCH_NAMES`);
  }
  const store = {};
  const fakeDb = {
    getSetting: async (key) => store[key],
    setSetting: async (key, val) => { store[key] = val; },
  };
  assert.deepEqual(await charts.switchLog(fakeDb), [], 'journal vide au départ');
  const e1 = await charts.recordSwitch(fakeDb, 'sondes:LS-J', true, '2026-12-16');
  assert.equal(e1.day, '2026-12-16');
  assert.equal(e1.name, 'sondes:LS-J');
  assert.equal(e1.value, true);
  assert.equal(typeof e1.ts, 'number');
  const e2 = await charts.recordSwitch(fakeDb, 'bravo-egal', false, '2026-12-16');
  assert.equal(e2.name, 'bravo-egal');
  assert.equal(e2.value, false);
  const logged = await charts.switchLog(fakeDb);
  assert.equal(logged.length, 2);
  assert.deepEqual(logged.map((x) => x.name), ['sondes:LS-J', 'bravo-egal'], 'entrées datées dans l’ordre');
  assert.ok(Array.isArray(store.decisionSwitchLog), 'stocké sous decisionSwitchLog');
  for (let i = 0; i < 105; i += 1) {
    await charts.recordSwitch(fakeDb, `essai-${i}`, i % 2 === 0, '2026-12-16');
  }
  const capped = await charts.switchLog(fakeDb);
  assert.equal(capped.length, 100, 'journal borné à 100 entrées');
  assert.equal(capped[capped.length - 1].name, 'essai-104', 'les plus récentes sont gardées');
  assert.equal(capped[0].name, 'essai-5', 'les plus anciennes sont retirées');
});

// 17. Textes de fin de séance : darija latine et darija arabe (5 clés identiques), arabe standard inchangé.
await check('fin de séance : darija latine et arabe (5 textes identiques), arabe standard inchangé, ton doux', async () => {
  const originalScript = lang.getDarijaScript();
  try {
    const keys = ['sessionEnd', 'sessionDoneNote', 'sessionEncore', 'sessionFini', 'sessionRemaining'];
    const varsNote = { n: 3 };
    const varsRem = { n: 2 };
    const expected = {
      fr: {
        sessionEnd: 'C’est fini pour aujourd’hui', sessionDoneNote: '3 essais faits ensemble',
        sessionEncore: 'Encore', sessionFini: 'Fini', sessionRemaining: 'Encore 2 essais et on s’arrête',
      },
      drLatin: {
        sessionEnd: 'Salina lyoum', sessionDoneNote: '3 mo7awalat m3a b3dna',
        sessionEncore: 'Zid merra', sessionFini: 'Salina', sessionRemaining: 'Ba9i 2 mo7awalat w nweqfo',
      },
      drArabe: {
        sessionEnd: 'سالينا ليوم', sessionDoneNote: '3 محاولات مع بعضنا',
        sessionEncore: 'زيد مرة', sessionFini: 'سالينا', sessionRemaining: 'باقي 2 محاولات ونوقفو',
      },
      ar: {
        sessionEnd: 'انتهينا لهذا اليوم', sessionDoneNote: '3 محاولات معاً',
        sessionEncore: 'مرة أخرى', sessionFini: 'انتهى', sessionRemaining: 'بقيت 2 محاولات ثم نتوقف',
      },
    };
    const readAll = (code) => Object.fromEntries(keys.map((k) => [k, i18n.tx(k, code, k === 'sessionDoneNote' ? varsNote : (k === 'sessionRemaining' ? varsRem : undefined))]));
    assert.deepEqual(readAll('fr'), expected.fr);
    lang.setDarijaScript('latin');
    const drLatin = readAll('dr');
    assert.deepEqual(drLatin, expected.drLatin, 'textes darija latine exacts');
    lang.setDarijaScript('arabe');
    const drArabe = readAll('dr');
    assert.deepEqual(drArabe, expected.drArabe, 'textes darija arabe exacts');
    assert.deepEqual(Object.keys(drLatin), Object.keys(drArabe), 'les 5 mêmes clés dans les deux écritures');
    for (const k of keys) assert.ok(drLatin[k] && drArabe[k], `texte non vide pour ${k}`);
    assert.deepEqual(readAll('ar'), expected.ar, 'arabe standard inchangé');
    // Ton doux : bouton Fini en style « ghost », jamais rouge / danger.
    const spCode = read('modules/session-plan.js');
    assert.match(spCode, /btn\(tx\('sessionFini', lang\)[\s\S]{0,240}'ghost'\)/, 'bouton Fini doux (ghost)');
    const spExec = stripComments(spCode).replace(/^\s*import .*$/gm, '');
    assert.ok(!/danger|error|rouge/i.test(spExec), 'aucun style d’échec dans la carte de fin de séance');
    for (const code of ['fr', 'dr', 'ar']) {
      const texts = Object.values(readAll(code)).join(' ');
      assert.ok(!/lwld/i.test(texts) && !texts.includes('الولد'), `aucun mot « lwld » / « الولد » (${code})`);
    }
  } finally {
    lang.setDarijaScript(originalScript);
  }
});

// 18. Lot S-bis défaut 2 : mots neutres ttfel / الطفل, jamais {name}, même avec un prénom dans le profil.
await check('exTx et tx darija : ttfel / الطفل, jamais {name} ni lwld/الولد, même avec un prénom', async () => {
  const originalScript = lang.getDarijaScript();
  const aba = await load('modules/aba.js');
  const originalName = aba.profile.name;
  try {
    aba.profile.name = 'PRENOMTEST'; // nom inventé, jamais un vrai prénom
    assert.equal(exI18n.exTx('Trouve le même :', 'fr'), 'Trouve le même :', '2 arguments en français');
    assert.equal(exI18n.exTx('Trouve le même :', 'ar'), 'نبحث عن نفس الشيء:', '11.07 (réponse 28) : arabe, « nous » pour tous');
    assert.equal(exI18n.exTx('Trouve le même', 'ar'), 'نبحث عن نفس الشيء');
    lang.setDarijaScript('latin');
    assert.equal(exI18n.exTx('Trouve le même :', 'dr'), 'Nel9aw li kif kif :', 'darija latine');
    lang.setDarijaScript('arabe');
    assert.equal(exI18n.exTx('Trouve le même :', 'dr'), 'نلقاو لي كيف كيف :', 'darija arabe');
    const key = 'Ne posez pas de question : attendez que l’enfant nomme l’image.';
    for (const script of ['latin', 'arabe']) {
      lang.setDarijaScript(script);
      const expectedWord = script === 'latin' ? 'ttfel' : 'الطفل';
      for (const args of [[], [{ name: 'PRENOMTEST' }]]) {
        const text = exI18n.exTx(key, 'dr', ...args);
        assert.ok(text.includes(expectedWord), `mot neutre ${expectedWord} (${script})`);
        assert.ok(!text.includes('PRENOMTEST') && !/\{name\}/.test(text), 'ni prénom ni {name}');
        assert.ok(!/lwld/i.test(text) && !text.includes('الولد'), `pas de lwld/الولد (${script})`);
      }
      for (const k of ['exCloudCount', 'exPointLetters', 'exMirrorNote']) {
        const text = i18n.tx(k, 'dr');
        assert.ok(text.includes(expectedWord), `${k} : ${expectedWord} (${script})`);
        assert.ok(!text.includes('PRENOMTEST') && !/\{name\}/.test(text), `${k} : ni prénom ni {name}`);
        assert.ok(!/lwld/i.test(text) && !text.includes('الولد'), `${k} : pas de lwld/الولد`);
      }
      // 11.07 (réponse 3 d'Aziz) : « كبسي على » parlait à une fille ; « نكبسو على » parle à tous.
      assert.equal(i18n.tx('exCloudCount', 'dr'), script === 'latin'
        ? 'Nkebsou 3la s7aba li jaya m3a kol ra9m kaygolo ttfel.'
        : 'نكبسو على السحابة لي جاية مع كل رقم كيڭولو الطفل.', `exCloudCount exact (${script})`);
      assert.equal(i18n.tx('exPointLetters', 'dr'), script === 'latin'
        ? 'ttfel kaychir 3la kol 7arf w kaygolo.'
        : 'الطفل كيشير على كل حرف وكيڭولو.', `exPointLetters exact (${script})`);
      assert.equal(i18n.tx('exMirrorNote', 'dr'), script === 'latin'
        ? 'Lmraya kaywri ttfel rasso. Ma kaytsjjel walo.'
        : 'المرايا كتوري الطفل راسو. ما كيتسجل والو.', `exMirrorNote exact (${script})`);
    }
    const ar = exI18n.exTx(key, 'ar');
    assert.equal(ar, 'لا تسألوا: انتظروا أن يسمي الطفل الصورة.', '11.07 (réponse 28) : arabe, l’adulte au pluriel comme en français');
  } finally {
    aba.profile.name = originalName;
    lang.setDarijaScript(originalScript);
  }
});

// 19. exInstruction / exPraise : étapes 1–2 courtes identiques, 3–4 normales, 5–6 trois formulations qui tournent (darija + arabe).
await check('exInstruction/exPraise : étapes 1–2, 3–4, 5–6 en darija latine, darija arabe et arabe', async () => {
  const originalScript = lang.getDarijaScript();
  try {
    const cases = [
      {
        lang: 'dr', script: 'latin',
        instrKey: 'Trouve le même',
        instr: { short: 'Nel9aw li kif kif', normal: 'Nel9aw li kif kif :', long: ['N9elbou 3la nafs tsawra', 'Wri liya nafs tsawra', 'Fin kayna nafs tsawra ?'] },
        praiseKey: 'Bravo !',
        praise: { short: 'Bravo !', normal: 'Bravo !', long: ['Bravo, mzyan !', 'Mzyan bzzaf !', 'Zwin !'] },
      },
      {
        lang: 'dr', script: 'arabe',
        instrKey: 'Trouve le même',
        instr: { short: 'نلقاو لي كيف كيف', normal: 'نلقاو لي كيف كيف :', long: ['نقلبو على نفس التصويرة', 'وري ليا نفس التصويرة', 'فين كاينة نفس التصويرة؟'] },
        praiseKey: 'Bravo !',
        praise: { short: 'برافو!', normal: 'برافو!', long: ['برافو، مزيان!', 'مزيان بزاف!', 'زوين!'] },
      },
      {
        lang: 'ar', script: 'arabe',
        instrKey: 'Trouve le même',
        instr: { short: 'نبحث عن نفس الشيء', normal: 'نبحث عن نفس الشيء:', long: ['نبحث عن الصورة نفسها', 'نشير إلى الصورة نفسها', 'أين الصورة نفسها؟'] }, // 11.07 (réponse 28)
        praiseKey: 'Bravo !',
        praise: { short: 'أحسنت!', normal: 'أحسنت!', long: ['أحسنت، هذا جيد!', 'ممتاز!', 'رائع!'] },
      },
    ];
    for (const c of cases) {
      lang.setDarijaScript(c.script);
      const shortI1 = exI18n.exInstruction(c.instrKey, c.lang, { stage: 1, turn: 0 });
      const shortI2 = exI18n.exInstruction(c.instrKey, c.lang, { stage: 2, turn: 0 });
      assert.equal(shortI1, c.instr.short, `${c.lang}/${c.script} : consigne étape 1 courte`);
      assert.equal(shortI2, shortI1, `${c.lang}/${c.script} : étapes 1 et 2 identiques`);
      const normalI1 = exI18n.exInstruction(c.instrKey, c.lang, { stage: 3, turn: 0 });
      const normalI2 = exI18n.exInstruction(c.instrKey, c.lang, { stage: 4, turn: 0 });
      assert.equal(normalI1, c.instr.normal, `${c.lang}/${c.script} : consigne étape 3 normale`);
      assert.equal(normalI2, normalI1, `${c.lang}/${c.script} : étapes 3 et 4 identiques`);
      const turnsI = Array.from({ length: 6 }, (_, t) => exI18n.exInstruction(c.instrKey, c.lang, { stage: 5, turn: t }));
      assert.deepEqual(turnsI.slice(0, 3), c.instr.long, `${c.lang}/${c.script} : consigne étape 5, trois formulations`);
      assert.deepEqual(turnsI.slice(3), turnsI.slice(0, 3), `${c.lang}/${c.script} : consigne étape 6 tourne sur les mêmes trois`);
      assert.equal(new Set(turnsI).size, 3, `${c.lang}/${c.script} : trois formulations distinctes`);
      const shortP1 = exI18n.exPraise(c.praiseKey, c.lang, { stage: 1, turn: 0 });
      const shortP2 = exI18n.exPraise(c.praiseKey, c.lang, { stage: 2, turn: 0 });
      assert.equal(shortP1, c.praise.short, `${c.lang}/${c.script} : bravo étape 1 court`);
      assert.equal(shortP2, shortP1, `${c.lang}/${c.script} : bravo étapes 1 et 2 identiques`);
      const normalP1 = exI18n.exPraise(c.praiseKey, c.lang, { stage: 3, turn: 0 });
      const normalP2 = exI18n.exPraise(c.praiseKey, c.lang, { stage: 4, turn: 0 });
      assert.equal(normalP1, c.praise.normal, `${c.lang}/${c.script} : bravo étape 3 normal`);
      assert.equal(normalP2, normalP1, `${c.lang}/${c.script} : bravo étapes 3 et 4 identiques`);
      const turnsP = Array.from({ length: 6 }, (_, t) => exI18n.exPraise(c.praiseKey, c.lang, { stage: 6, turn: t }));
      assert.deepEqual(turnsP.slice(0, 3), c.praise.long, `${c.lang}/${c.script} : bravo étape 6, trois formulations`);
      assert.deepEqual(turnsP.slice(3), turnsP.slice(0, 3), `${c.lang}/${c.script} : bravo étape 6 tourne sur les mêmes trois`);
      assert.equal(new Set(turnsP).size, 3, `${c.lang}/${c.script} : trois bravos distincts`);
      // Compatibilité : sans étape ni tour, même résultat que l'étape 1 courte.
      assert.equal(exI18n.exInstruction(c.instrKey, c.lang), c.instr.short);
      assert.equal(exI18n.exPraise(c.praiseKey, c.lang), c.praise.short);
      // Alias avec deux-points de « Trouve le même : ».
      assert.equal(exI18n.exInstruction('Trouve le même :', c.lang, { stage: 3 }), c.instr.normal);
    }
  } finally {
    lang.setDarijaScript(originalScript);
  }
});

// 20. exInstruction / exPraise en français : étapes 3–4 normales et 5–6 trois formulations (spéc L S-13).
await check('exInstruction/exPraise : variantes françaises (étape 3–4 normale, étapes 5–6 trois formulations)', async () => {
  assert.equal(exI18n.exInstruction('Trouve le même', 'fr', { stage: 1 }), 'Trouve le même');
  assert.equal(exI18n.exInstruction('Trouve le même', 'fr', { stage: 3 }), 'Trouve le même :', 'français étape 3 : consigne normale');
  assert.equal(exI18n.exInstruction('Trouve le même', 'fr', { stage: 4 }), 'Trouve le même :', 'français étape 4 : consigne normale');
  const instrLong = Array.from({ length: 3 }, (_, t) => exI18n.exInstruction('Trouve le même', 'fr', { stage: 5, turn: t }));
  assert.deepEqual(instrLong, ['Cherche la même image', 'Montre-moi la même image', 'Où est la même image ?'], 'français étape 5 : trois formulations qui tournent');
  const instrLong6 = Array.from({ length: 3 }, (_, t) => exI18n.exInstruction('Trouve le même', 'fr', { stage: 6, turn: t }));
  assert.deepEqual(instrLong6, instrLong, 'français étape 6 : mêmes trois formulations');
  const praiseLong = Array.from({ length: 3 }, (_, t) => exI18n.exPraise('Bravo !', 'fr', { stage: 5, turn: t }));
  assert.deepEqual(praiseLong, ['Bravo, c’est bien !', 'Très bien !', 'Super !'], 'français étape 5 : trois bravos');
  const praiseLong6 = Array.from({ length: 3 }, (_, t) => exI18n.exPraise('Bravo !', 'fr', { stage: 6, turn: t }));
  assert.deepEqual(praiseLong6, praiseLong, 'français étape 6 : mêmes trois bravos');
});

// 21. Aucun « lwld » / « الولد » dans tous les modules ; aucun {name} dans les textes darija/arabes ciblés.
await check('aucun texte « lwld » / « الولد » ni {name} dans les textes darija/arabes ciblés', async () => {
  // Tous les fichiers servis, pas une liste : un texte déplacé dans un nouveau fichier reste contrôlé.
  const files = [...fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js')).map((f) => `modules/${f}`), 'speech.js', 'app.js', 'editor.js', 'media.js'];
  assert.ok(files.length > 200, 'le dossier modules est bien lu');
  const found = [];
  for (const rel of files) {
    const src = read(rel);
    if (/lwld/i.test(src) || src.includes('الولد') || /\bttfl\b/.test(src)) found.push(rel);
  }
  assert.deepEqual(found, [], `mots interdits trouvés dans : ${found.join(', ')}`);
  const i18nSrc = read('modules/section-i18n.js');
  assert.ok(!/ex(?:CloudCount|PointLetters|MirrorNote):[^\n]*\{name\}/.test(i18nSrc), 'aucun {name} dans les 3 consignes darija/arabe');
  const mirrorSrc = read('modules/atelier-miroir.js');
  assert.ok(!/NOTE_(?:ADULTE|CAMERA)_DR[^\n]*\{name\}/.test(mirrorSrc), 'aucun {name} dans les notes du miroir');
  const exSrc = read('modules/ex-i18n.js');
  assert.ok(!/Ne posez pas de question[^\n]*\{name\}/.test(exSrc), 'aucun {name} dans la consigne « Ne posez pas de question »');
  assert.ok(!/childDisplayName|NAME_KEYS/.test(i18nSrc + exSrc), 'childDisplayName et NAME_KEYS supprimés');
});

// 22. Générateurs branchés : pickTarget, exInstruction/exPraise, pas de Math.random dans ex-next/ex-online.
await check('générateurs : wiring pickTarget/exInstruction/exPraise et aucun Math.random dans ex-next/ex-online', async () => {
  // Lot AL (A12) : la cible du moteur est lue à un seul endroit, engineTarget de jeux-outils.js, pour les deux fichiers.
  const outils = read('modules/jeux-outils.js');
  assert.match(outils, /import\s*\{[^}]*\bpickTarget\b[^}]*\}\s*from\s*['"]\.\/choice-trial\.js['"]/, 'jeux-outils.js importe pickTarget');
  assert.match(outils, /pickTarget\(goalId,\s*ids,\s*rand\)/, 'jeux-outils.js transmet le hasard graine à pickTarget');
  assert.match(outils, /engineTarget\(goalId, ids\.map\(String\), rand, fallback\)/, 'choiceGame passe par engineTarget');
  for (const rel of ['modules/ex-next.js', 'modules/ex-next-ecole.js', 'modules/ex-online-mots.js', 'modules/jeux-outils.js', 'modules/ex-online.js']) assert.ok(!/Math\.random/.test(read(rel)), `${rel} : aucun Math.random`);
  assert.match(read('modules/ex-next.js'), /from '\.\/jeux-outils\.js'/);
  assert.ok((read('modules/ex-next.js').match(/pickSet\(pick, rand/g) || []).length >= 10, 'ex-next.js : la cible vient du moteur');
  assert.ok((read('modules/ex-online.js').match(/engineTarget\(/g) || []).length >= 4, 'ex-online.js : la cible vient du moteur');
  for (const rel of ['modules/jeux-outils.js', 'modules/ex-online.js']) {
    const src = read(rel);
    assert.match(src, /import\s*\{[^}]*\bexInstruction\b[^}]*\}\s*from\s*['"]\.\/ex-i18n\.js['"]/, `${rel} importe exInstruction`);
    assert.match(src, /import\s*\{[^}]*\bexPraise\b[^}]*\}\s*from\s*['"]\.\/ex-i18n\.js['"]/, `${rel} importe exPraise`);
    assert.ok((src.match(/exInstruction\(/g) || []).length >= 1, `${rel} appelle exInstruction`);
    assert.ok((src.match(/exPraise\(/g) || []).length >= 1, `${rel} appelle exPraise`);
  }
});

// 23. API et placement équilibré : pickTarget + prepareBoardChoices sans Math.random, même avec Math.random bloqué.
await check('pickTarget/planNextTrial exposés ; pickTarget + prepareBoardChoices n’appellent pas Math.random', async () => {
  const te = await load('modules/trial-engine.js');
  const ct = await load('modules/choice-trial.js');
  assert.equal(typeof te.planNextTrial, 'function', 'planNextTrial exporté');
  assert.equal(typeof ct.pickTarget, 'function', 'pickTarget exporté');
  assert.equal(typeof ct.prepareBoardChoices, 'function', 'prepareBoardChoices exporté');
  const ctCode = read('modules/choice-trial.js');
  assert.match(ctCode, /pendingRands\.get\(id\)/, 'prepareBoardChoices lit le hasard transmis par pickTarget');
  const originalRandom = Math.random;
  Math.random = () => { throw new Error('Math.random interdit pour placer la bonne réponse'); };
  try {
    ct.resetChoiceTrialCache();
    ct.setTrialState('LS-PLACE', defaultTrialState());
    const pick = ct.pickTarget('LS-PLACE', ['a', 'b', 'c', 'd'], seeded(21));
    assert.ok(['a', 'b', 'c', 'd'].includes(pick.targetId));
    assert.equal(pick.kind, 'target');
    const choices = [
      { targetId: 'a', label: 'A', correct: true },
      { targetId: 'b', label: 'B' },
      { targetId: 'c', label: 'C' },
      { targetId: 'd', label: 'D' },
    ];
    const ordered = ct.prepareBoardChoices('LS-PLACE', choices, 0, { kind: pick.kind, stage: 1 });
    assert.equal(ordered.length, 4);
    assert.equal(ordered.filter((c) => c && c.correct).length, 1, 'bonne réponse présente une fois');
    assert.equal(ct.boardKind('LS-PLACE'), 'target');
    // Placement équilibré : sur 24 questions, la bonne image passe autant à chaque place (la première question comprise).
    const places = [0, 0, 0, 0];
    places[ordered.findIndex((c) => c.correct)] += 1;
    for (let i = 1; i < 24; i += 1) {
      ct.pickTarget('LS-PLACE', ['a', 'b', 'c', 'd'], () => 0); // hasard figé : seule la mémoire des places peut équilibrer
      places[ct.prepareBoardChoices('LS-PLACE', choices, 0, { stage: 1 }).findIndex((c) => c.correct)] += 1;
    }
    assert.ok(Math.max(...places) - Math.min(...places) <= 2, `places équilibrées (reçu ${places.join(', ')})`);
  } finally {
    Math.random = originalRandom;
    ct.resetChoiceTrialCache();
  }
});

// 24. Voix de la carte CAA : findCardForTarget retrouve la carte (id, vkey, fr), sayTargetWord passe par sayCard.
await check('voix carte CAA : findCardForTarget (id/vkey/fr), sayTargetWord → sayCard câblé dans speech.js et widgets.js', async () => {
  const card = { id: 'c-chien', fr: 'Chien', vkey: 'v-chien' };
  assert.equal(speech.findCardForTarget('c-chien', '', [card]), card, 'retrouvée par id');
  assert.equal(speech.findCardForTarget('', 'v-chien', [card]), card, 'retrouvée par vkey');
  assert.equal(speech.findCardForTarget('', 'Chien', [card]), card, 'retrouvée par mot français');
  assert.equal(speech.findCardForTarget('inconnu', '', [card]), null, 'inconnue : null');
  speech.setCardCatalog([card]);
  assert.equal(speech.findCardForTarget('c-chien', '', []), card, 'retrouvée dans le catalogue CAA actif');
  speech.setCardCatalog([]);
  assert.equal(typeof speech.sayTargetWord, 'function', 'sayTargetWord exporté');
  assert.equal(typeof speech.sayCard, 'function', 'sayCard exporté');
  const speechCode = read('speech.js');
  assert.match(speechCode, /if \(card\) return sayCard\(card, lang\);/, 'sayTargetWord utilise sayCard quand la carte existe');
  const widgetsCode = read('modules/widgets.js');
  assert.match(widgetsCode, /import \{[^}]*\bsayTargetWord\b[^}]*\} from '\.\.\/speech\.js'/, 'widgets importe sayTargetWord');
  assert.match(widgetsCode, /sayTargetWord\(\s*errTargetId\s*,\s*String\((?:targetWord|spokenWord|sayWord)\)\s*,\s*(?:getActiveLang\(\)|words\.wordLang)\s*,\s*catalogCardsState\s*\)/, 'widgets appelle sayTargetWord avec le catalogue de cartes');
});

// 25. Étape 6 : aide après 3 s (Lot AD) pour une cible nouvelle, aucune aide automatique pour une cible connue.
await check('étape 6 : aide après 3 s cible nouvelle, aucune aide automatique cible connue', async () => {
  let s = defaultTrialState();
  for (let i = 0; i < 2; i += 1) ({ state: s } = applyTrial(s, { targetId: 'connue', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 6 }));
  ({ state: s } = applyTrial(s, { targetId: 'connue', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 6 }));
  assert.equal(helpDelayFor(s, 'connue', { baseSec: 3, stage: 6 }), null, 'cible connue (3 présentations) : plus d’aide auto à l’étape 6');
  assert.equal(helpDelayFor(s, 'nouvelle', { baseSec: 3, stage: 6 }), 3000, 'cible jamais vue : aide après 3 s à l’étape 6');
  let s1 = defaultTrialState();
  ({ state: s1 } = applyTrial(s1, { targetId: 'nouvelle', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 6 }));
  assert.equal(helpDelayFor(s1, 'nouvelle', { baseSec: 3, stage: 6 }), 3000, 'cible vue 1 fois (< 2 présentations) : aide après 3 s');
  const s2 = applyTrial(s1, { targetId: 'nouvelle', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 6 }).state;
  assert.equal(helpDelayFor(s2, 'nouvelle', { baseSec: 3, stage: 6 }), null, 'cible à 2 présentations : plus d’aide auto à l’étape 6');
});

// 26. Taille des fichiers modifiés : aucun au-delà de 800 lignes.
await check('taille des modules modifiés : aucun fichier au-delà de 800 lignes', async () => {
  const files = [
    'modules/trial-engine.js', 'modules/choice-trial.js', 'modules/levels.js',
    'modules/ex-next.js', 'modules/ex-next-ecole.js', 'modules/ex-online.js', 'modules/ex-online-mots.js', 'modules/jeux-outils.js', 'modules/goal-charts.js',
    'modules/goal-report.js', 'modules/section-i18n.js', 'modules/ex-i18n.js',
    'modules/atelier-miroir.js', 'modules/session-plan.js', 'modules/widgets.js', 'speech.js',
  ];
  const tooLong = files.map((rel) => ({ rel, lines: lineCount(rel) })).filter((x) => x.lines > 800);
  assert.deepEqual(tooLong, [], `fichiers > 800 lignes : ${tooLong.map((x) => `${x.rel}=${x.lines}`).join(', ')}`);
});

if (results.fail > 0) {
  console.log(`\ntest-lot-s : ${results.fail} échec(s) sur ${results.pass + results.fail}`);
  console.log(results.failures.map((f) => `- ${f.name} : ${f.message}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log('test-lot-s : OK');
}
