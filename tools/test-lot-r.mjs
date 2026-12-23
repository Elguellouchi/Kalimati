// test-lot-r.mjs — Tests Node du Lot R (moteur pur des essais, portes, aides, célébrations).
// Aucune base, aucun réseau : on teste modules/trial-engine.js et les contrats purs des autres modules.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  defaultTrialState, normalizeTrialState, planNextTrial, balancedPosition, notePosition,
  helpDelayFor, FIRST_LOOK_MS, applyTrial, levelGate, stageGate, stepDown,
  errorlessOpacity, adjustErrorless, trialTargetId, countDistinctTargets, MAX_TARGETS,
} from '../modules/trial-engine.js';
import { setDefilement, attenteAcces } from '../modules/temps-acces.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ok = (m) => console.log(`✓ ${m}`);
const seeded = (n) => { let a = n >>> 0; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; };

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
const tirer = (s, pool, rand) => planNextTrial(s, pool, { rand, day: '2026-12-15', settings: { probes: false, reviews: false } });
const estNouvelle = (s, id) => helpDelayFor(s, id, { baseSec: 5, stage: 6 }) === FIRST_LOOK_MS; // étape 6 : seule une cible nouvelle est aidée

// 1. Déterminisme : même graine, même séquence ; état d'entrée jamais modifié.
{
  const pool = ['a', 'b', 'c', 'd', 'e'];
  const run = () => {
    let s = defaultTrialState();
    const out = [];
    const rand = seeded(42);
    for (let i = 0; i < 20; i += 1) {
      const r = tirer(s, pool, rand);
      s = r.state;
      out.push(r.targetId);
    }
    return out;
  };
  assert.deepEqual(run(), run(), 'même graine = même séquence');
  const base = defaultTrialState();
  const frozen = JSON.stringify(base);
  tirer(base, pool, seeded(1));
  assert.equal(JSON.stringify(base), frozen, 'planNextTrial ne modifie pas l’état reçu');
  ok('rotation déterministe : même graine = même séquence');
}

// 2. Rotation des cibles : 200 tirages, jamais 3 fois de suite, écart ≤ 2 sur chaque fenêtre de 12.
{
  let s = defaultTrialState();
  const pool = ['a', 'b', 'c', 'd', 'e', 'f'];
  const draws = [];
  const rand = seeded(7);
  for (let i = 0; i < 200; i += 1) {
    const r = tirer(s, pool, rand);
    s = r.state;
    draws.push(r.targetId);
  }
  assert.deepEqual([...new Set(draws)].sort(), pool, 'toutes les cibles sont servies');
  for (let i = 2; i < draws.length; i += 1) {
    assert.ok(!(draws[i] === draws[i - 1] && draws[i - 1] === draws[i - 2]), 'jamais 3 fois de suite');
  }
  for (let start = 0; start + 12 <= draws.length; start += 1) {
    const counts = pool.map((p) => draws.slice(start, start + 12).filter((x) => x === p).length);
    assert.ok(Math.max(...counts) - Math.min(...counts) <= 2, `écart ≤ 2 sur la fenêtre ${start}`);
  }
  ok('cibles : 200 tirages, jamais 3 fois de suite, écart ≤ 2 par 12');
}

// 3. Positions équilibrées : 200 plateaux de 2 à 6 images, jamais 3 fois de suite, écart ≤ 2 par 12.
{
  for (const n of [2, 3, 4, 5, 6]) {
    let s = defaultTrialState();
    const rand = seeded(100 + n);
    const picks = [];
    for (let i = 0; i < 200; i += 1) {
      const pos = balancedPosition(s, n, { rand });
      assert.ok(pos >= 0 && pos < n, 'position dans le plateau');
      picks.push(pos);
      s = notePosition(s, n, pos);
    }
    for (let i = 2; i < picks.length; i += 1) {
      assert.ok(!(picks[i] === picks[i - 1] && picks[i - 1] === picks[i - 2]), `n=${n} : jamais 3 fois de suite`);
    }
    for (let start = 0; start + 12 <= picks.length; start += 12) {
      const counts = Array.from({ length: n }, (_, k) => picks.slice(start, start + 12).filter((x) => x === k).length);
      assert.ok(Math.max(...counts) - Math.min(...counts) <= 2, `n=${n} : écart ≤ 2 fenêtre ${start}`);
    }
  }
  ok('positions : 200 plateaux par taille, jamais 3 fois de suite, écart ≤ 2 par 12');
}

// 4. Délais d'aide (Lot AD : jamais à 0 s) : 3 s, 3 s, 3 s, 4 s, puis délai de base ; étape 6 sans aide sauf cible nouvelle.
{
  let s = defaultTrialState();
  const id = 'chat';
  assert.equal(helpDelayFor(s, id, { baseSec: 5, stage: 1 }), 3000, '1re présentation : 3 s pour essayer');
  ({ state: s } = applyTrial(s, { targetId: id, result: 'prompt', day: '2026-12-15', kind: 'target' }));
  assert.equal(helpDelayFor(s, id, { baseSec: 5, stage: 1 }), 3000, '2e présentation : 3 s');
  ({ state: s } = applyTrial(s, { targetId: id, result: 'prompt', day: '2026-12-15', kind: 'target' }));
  assert.equal(helpDelayFor(s, id, { baseSec: 5, stage: 1 }), 3000, '3e : 3 s');
  ({ state: s } = applyTrial(s, { targetId: id, result: 'prompt', day: '2026-12-15', kind: 'target' }));
  assert.equal(helpDelayFor(s, id, { baseSec: 5, stage: 1 }), 4000, '4e : 4 s');
  ({ state: s } = applyTrial(s, { targetId: id, result: 'prompt', day: '2026-12-15', kind: 'target' }));
  assert.equal(helpDelayFor(s, id, { baseSec: 5, stage: 1 }), 5000, '5e : délai de base');
  assert.equal(helpDelayFor(s, id, { baseSec: 0, stage: 1 }), null, 'pas d’aide');
  assert.equal(helpDelayFor(s, id, { baseSec: null, stage: 1 }), null, 'base nulle : pas d’aide');
  assert.equal(helpDelayFor(s, id, { baseSec: 5, stage: 6 }), null, 'étape 6 : plus d’aide automatique');
  assert.equal(helpDelayFor(s, 'nouveau', { baseSec: 5, stage: 6 }), 3000, 'étape 6 : cible nouvelle aidée après 3 s');
  // Lot AL (A10-06) : avec des contacteurs, le jeu ajoute un tour complet de défilement au délai (avant : « scanning », jamais transmis).
  setDefilement({ enabled: true, delayMs: 1500 });
  assert.equal(attenteAcces(3), 6000, 'contacteurs : un tour de 3 images et une de plus');
  setDefilement(null);
  assert.equal(attenteAcces(3), 0, 'au doigt : rien en plus');
  assert.equal(estNouvelle(s, 'jamais-vu'), true);
  assert.equal(estNouvelle(s, id), false);
  ok('délais d’aide : 3 s, 3 s, 3 s, 4 s, base ; pas d’aide et étape 6 respectés');
}

// 5. Deux erreurs consécutives : la cible repart comme neuve (aide après 3 s, Lot AD).
{
  let s = defaultTrialState();
  const id = 'chien';
  ({ state: s } = applyTrial(s, { targetId: id, result: 'plus', day: '2026-12-15' }));
  ({ state: s } = applyTrial(s, { targetId: id, result: 'plus', day: '2026-12-15' }));
  ({ state: s } = applyTrial(s, { targetId: id, result: 'minus', day: '2026-12-15' }));
  assert.equal(s.targets[id].consecutiveErrors, 1);
  ({ state: s } = applyTrial(s, { targetId: id, result: 'minus', day: '2026-12-15' }));
  assert.equal(s.targets[id].presentations, 0, 'reset après 2 erreurs');
  assert.equal(estNouvelle(s, id), true);
  ok('deux erreurs consécutives : cible remise à neuf');
}

// 6. Généralisation (generalisationDue, ex-« transfert » d'acquisition) : proposée une seule fois,
// dans 1 à 3 essais, après 3 réussites seules consécutives. Ce n'est pas l'essai après erreur (L R-07).
{
  let s = defaultTrialState();
  const id = 'chat';
  for (let i = 0; i < 3; i += 1) {
    const r = applyTrial(s, { targetId: id, result: 'plus', day: '2026-12-15', kind: 'target', stage: 1 });
    s = r.state;
    if (i < 2) assert.equal(r.generalisationDue, false);
    else {
      assert.equal(r.generalisationDue, true);
      assert.ok(r.generalisationDueIn >= 1 && r.generalisationDueIn <= 3);
    }
  }
  assert.ok(s.pendingGeneralisation && s.pendingGeneralisation.targetId === id);
  let served = null;
  s = horsEchauffement(s, '2026-12-15'); // l'image vient d'être acquise : l'échauffement du jour est déjà passé
  for (let i = 0; i < 4 && !served; i += 1) {
    const r = tirer(s, ['chat', 'chien', 'oiseau'], seeded(3));
    if (r.kind === 'generalisation') served = r;
    else {
      s = r.state;
      ({ state: s } = applyTrial(s, { targetId: 'chien', result: 'plus', day: '2026-12-15' }));
    }
  }
  assert.ok(served && served.targetId === id, 'généralisation servie dans 1 à 3 essais');
  assert.equal(served.state.pendingGeneralisation, null, 'une seule généralisation à la fois');
  const encore = applyTrial(served.state, { targetId: id, result: 'plus', day: '2026-12-15', kind: 'target', stage: 1 });
  assert.equal(encore.generalisationDue, false, 'image déjà acquise : pas proposée une deuxième fois');
  // Ancien état déjà enregistré sur un téléphone : pendingTransfer relu sans perte.
  const oldState = normalizeTrialState({ targets: {}, pendingTransfer: { targetId: 'chat', dueIn: 0, form: 'photo' } });
  assert.equal(oldState.pendingGeneralisation.targetId, 'chat');
  assert.equal(oldState.pendingGeneralisation.dueIn, 0);
  assert.equal(oldState.pendingGeneralisation.form, 'photo');
  assert.equal(Object.prototype.hasOwnProperty.call(oldState, 'pendingTransfer'), false);
  ok('generalisationDue : une seule, dans 1 à 3 essais, après 3 réussites seules, ancien nom relu');
}

// 7. Célébration : plein / demie (étapes 5–6) / sobre / aucune.
{
  let s = defaultTrialState();
  const early = applyTrial(s, { targetId: 'a', result: 'plus', day: '2026-12-15', stage: 2 });
  assert.equal(early.celebration.type, 'full');
  assert.equal(early.celebration.star, true);
  assert.equal(early.celebration.confetti, 18);
  const late = applyTrial(s, { targetId: 'a', result: 'plus', day: '2026-12-15', stage: 5 });
  assert.equal(late.celebration.type, 'half');
  assert.equal(late.celebration.star, true);
  assert.ok(late.celebration.confetti <= 9, 'moitié des confettis aux étapes 5–6');
  const helped = applyTrial(s, { targetId: 'a', result: 'prompt', day: '2026-12-15', stage: 2 });
  assert.equal(helped.celebration.type, 'soft');
  assert.equal(helped.celebration.star, false);
  assert.equal(helped.celebration.confetti, 0);
  const failed = applyTrial(s, { targetId: 'a', result: 'minus', day: '2026-12-15', stage: 2 });
  assert.equal(failed.celebration.type, 'none');
  assert.equal(failed.celebration.star, false);
  const afterError = applyTrial(s, { targetId: 'a', result: 'plus', day: '2026-12-15', stage: 2, hadError: true });
  assert.equal(afterError.celebration.type, 'soft');
  assert.equal(afterError.celebration.star, false);
  ok('célébrations : plein, demie aux étapes 5–6, sobre avec aide/après erreur, aucune si raté');
}

// 8. Porte de niveau 80 % sur 10 essais, jours difficiles exclus.
{
  const fit = Array.from({ length: 10 }, (_, i) => ({ result: i < 8 ? 'plus' : 'minus' }));
  assert.equal(levelGate(fit).canFinishLevel, true);
  assert.equal(levelGate(fit).accuracy, 0.8);
  const notFit = Array.from({ length: 10 }, (_, i) => ({ result: i < 7 ? 'plus' : 'minus' }));
  assert.equal(levelGate(notFit).canFinishLevel, false);
  const hard = fit.map((t, i) => (i < 3 ? { ...t, meta: { hardDay: true } } : t));
  // Après retrait des 3 jours difficiles, il ne reste que 7 essais : pas de fin de niveau.
  assert.equal(levelGate(hard).canFinishLevel, false);
  const withHelp = Array.from({ length: 10 }, (_, i) => ({ result: i < 9 ? 'plus' : 'prompt' }));
  assert.equal(levelGate(withHelp).canFinishLevel, true, '9 seuls sur 10 = 90 %');
  assert.equal(levelGate(withHelp.slice(0, 5)).canFinishLevel, false, 'moins de 10 essais : attendre');
  ok('porte de niveau : 80 % sur 10 essais, jours difficiles exclus');
}

// 9. Porte de palier 90 % sur 2 jours différents, premier essai du jour par cible, minimum de cibles.
{
  const dayGood = (day, n = 5) => Array.from({ length: n }, (_, i) => ({
    day, ts: i + 1, goalId: 'B.1', item: `c${i}`, result: i === 0 ? 'minus' : 'plus', // 4/5 = 80 % → jour non compté
  }));
  assert.equal(stageGate({ '2026-12-14': dayGood('2026-12-14'), '2026-12-15': dayGood('2026-12-15') }, { targetsInGame: 5 }).canChangeStage, false);
  const dayOk = (day, n = 10) => Array.from({ length: n }, (_, i) => ({ day, ts: i + 1, goalId: 'B.1', item: `c${i}`, result: i === 0 ? 'minus' : 'plus' }));
  // 9/10 = 90 % le premier essai du jour par cible (les essais suivants de la même cible ne comptent pas).
  const repeated = dayOk('2026-12-14').concat(dayOk('2026-12-14').map((t) => ({ ...t, ts: t.ts + 100, result: 'plus' })));
  assert.equal(stageGate({ '2026-12-14': repeated }, { targetsInGame: 5 }).canChangeStage, false, 'un seul jour');
  const two = { '2026-12-14': dayOk('2026-12-14'), '2026-12-15': dayOk('2026-12-15') };
  assert.equal(stageGate(two, { targetsInGame: 5 }).canChangeStage, true);
  assert.equal(stageGate(two, { targetsInGame: 12 }).canChangeStage, true, 'minimum = min(5, 12) = 5 cibles');
  // Exactement 5 cibles vues, toutes réussies : assez, même si le jeu en a 12.
  const cinq = (day) => dayOk(day, 5).map((t) => ({ ...t, result: 'plus' }));
  assert.equal(stageGate({ '2026-12-14': cinq('2026-12-14'), '2026-12-15': cinq('2026-12-15') }, { targetsInGame: 12 }).canChangeStage, true, '5 cibles vues suffisent');
  // Seul le PREMIER essai du jour de chaque cible compte, dans les deux sens.
  const matinPuisSoir = (day, matin, soir) => Array.from({ length: 10 }, (_, i) => [
    { day, ts: 100 + i, goalId: 'B.1', item: `c${i}`, result: soir }, // écrit avant dans la liste, mais fait après
    { day, ts: i + 1, goalId: 'B.1', item: `c${i}`, result: matin },
  ]).flat();
  const deuxJours = (matin, soir) => stageGate({ '2026-12-14': matinPuisSoir('2026-12-14', matin, soir), '2026-12-15': matinPuisSoir('2026-12-15', matin, soir) }, { targetsInGame: 5 }).canChangeStage;
  assert.equal(deuxJours('minus', 'plus'), false, 'raté le matin, réussi le soir : le jour ne compte pas');
  assert.equal(deuxJours('plus', 'minus'), true, 'réussi le matin, raté le soir : le jour compte');
  const few = { '2026-12-14': dayOk('2026-12-14', 3), '2026-12-15': dayOk('2026-12-15', 3) };
  assert.equal(stageGate(few, { targetsInGame: 12 }).canChangeStage, false, 'trop peu de cibles vues');
  ok('porte de palier : 90 % sur 2 jours, premier essai du jour par cible, minimum de cibles');
}

// 10. Retour en arrière doux : conditions, délai de 10 essais, pas sous le début d'étape, pas juste après retrait d'image.
{
  const weak = [
    ...Array.from({ length: 4 }, (_, i) => ({ result: 'plus', ts: i })),
    ...Array.from({ length: 6 }, (_, i) => ({ result: 'minus', ts: 10 + i })),
  ];
  assert.equal(stepDown(weak, { currentLevel: 80, stageStart: 51, trialsSinceChange: 12 }).down, true);
  assert.equal(stepDown(weak, { currentLevel: 80, stageStart: 51, trialsSinceChange: 12 }).to, 79, 'R-bis défaut 4 : descente d’un seul niveau');
  assert.equal(stepDown(weak, { currentLevel: 55, stageStart: 51, trialsSinceChange: 12 }).to, 54);
  assert.equal(stepDown(weak, { currentLevel: 51, stageStart: 51, trialsSinceChange: 12 }).down, false, 'jamais sous le début d’étape');
  assert.equal(stepDown(weak, { currentLevel: 80, stageStart: 51, trialsSinceChange: 4 }).down, false, 'délai de 10 essais');
  assert.equal(stepDown(weak, { currentLevel: 80, stageStart: 51, trialsSinceChange: 12, afterImageWithdrawal: true }).down, false);
  const melange = (plus, prompt, minus) => [...Array(plus).fill('plus'), ...Array(prompt).fill('prompt'), ...Array(minus).fill('minus')].map((result, i) => ({ result, ts: i }));
  const ctx = { currentLevel: 80, stageStart: 51, trialsSinceChange: 12 };
  assert.equal(stepDown(melange(5, 0, 5), ctx).down, false, 'la moitié réussie seul : on reste');
  assert.equal(stepDown(melange(3, 4, 3), ctx).down, false, 'moins de 4 échecs : on reste');
  assert.equal(stepDown(melange(3, 0, 6), ctx).down, false, 'moins de 10 essais : on attend');
  const hardWeak = weak.map((t) => ({ ...t, meta: { hardDay: true } }));
  assert.equal(stepDown(hardWeak, { currentLevel: 80, stageStart: 51, trialsSinceChange: 12 }).down, false, 'jours difficiles exclus');
  ok('retour en arrière doux : conditions, délai, plancher d’étape, retrait d’image');
}

// 11. Révision (1, 3, 7 jours) et sondes (maintien, généralisation) sans étoile ni niveau.
{
  let s = defaultTrialState();
  for (let i = 0; i < 3; i += 1) ({ state: s } = applyTrial(s, { targetId: 'chat', result: 'plus', day: '2026-12-10' }));
  assert.equal(reviewDue(s, '2026-12-10'), null);
  assert.equal(reviewDue(s, '2026-12-11'), 'chat');
  const rev = applyTrial(s, { targetId: 'chat', result: 'plus', day: '2026-12-11', kind: 'review', stage: 2 });
  assert.equal(rev.celebration.star, false, 'révision : pas d’étoile');
  assert.equal(rev.celebration.type, 'soft');
  s = rev.state;
  assert.equal(reviewDue(s, '2026-12-12'), null);
  assert.equal(reviewDue(s, '2026-12-14'), 'chat', 'puis 3 jours');
  assert.equal(probeDue(s, '2026-12-13'), null);
  const probe = probeDue(s, '2026-12-17');
  assert.ok(probe && probe.kind === 'probe-maintien');
  const pr = applyTrial(s, { targetId: 'chat', result: 'plus', day: '2026-12-17', kind: 'probe-maintien' });
  assert.equal(pr.celebration.star, false, 'sonde : pas d’étoile');
  s = pr.state;
  const gen = probeDue(s, '2026-12-18');
  assert.ok(gen && gen.kind === 'probe-generalisation');
  // Révision suivante réussie à 3 jours : la prochaine est 7 jours plus tard.
  const rev2 = applyTrial(rev.state, { targetId: 'chat', result: 'plus', day: '2026-12-14', kind: 'review', stage: 2 }).state;
  assert.equal(reviewDue(rev2, '2026-12-20'), null);
  assert.equal(reviewDue(rev2, '2026-12-21'), 'chat', 'puis 7 jours');
  for (const kind of ['review', 'probe-maintien', 'probe-generalisation']) {
    assert.equal(levelGate(Array.from({ length: 10 }, () => ({ result: 'plus', meta: { kind } }))).total, 0, `${kind} : ne fait pas monter de niveau`);
  }
  ok('révision 1/3/7 jours et sondes maintien/généralisation, sans étoile ni niveau');
}

// 12. Apprentissage sans erreur : 35 %, 65 %, 100 % et baisse d'un niveau.
{
  assert.deepEqual([0, 1, 2].map(errorlessOpacity), [0.35, 0.65, 1]);
  let s = defaultTrialState();
  s = adjustErrorless(s, 'chat', +1);
  s = adjustErrorless(s, 'chat', +1);
  s = adjustErrorless(s, 'chat', +1);
  assert.equal(s.targets.chat.errorless, 2);
  s = adjustErrorless(s, 'chat', -1);
  assert.equal(s.targets.chat.errorless, 1);
  ok('apprentissage sans erreur : 35 %, 65 %, 100 %, baisse après erreur/hésitation');
}

// 13. Mémoire bornée (MAX_TARGETS cibles) et normalisation d'un ancien état.
{
  let s = defaultTrialState();
  for (let i = 0; i < MAX_TARGETS + 10; i += 1) s = applyTrial(s, { targetId: `c${i}`, result: 'plus', day: '2026-12-15' }).state;
  assert.equal(Object.keys(s.targets).length, MAX_TARGETS, 'pleine, mais pas plus');
  assert.ok(s.targets[`c${MAX_TARGETS + 9}`], 'la dernière image vue est gardée');
  const old = normalizeTrialState({ targets: { a: { presentations: 4 } }, inconnu: 7 });
  assert.equal(old.targets.a.aloneStreak, 0);
  assert.equal(old.inconnu, 7, 'garde les champs inconnus');
  const ignored = applyTrial(defaultTrialState(), { targetId: 'a', result: 'plus', day: '2026-12-15', ignored: true });
  assert.equal(ignored.state.trialCount, 0, 'toucher ignoré ne compte pas');
  ok('mémoire bornée, ancien état normalisé, essai ignoré sans effet');
}

// 14. Contrats de source : l'essai lit le résultat du plateau, l'export CSV a une valeur pour chaque titre de colonne.
{
  const aba = read('modules/aba.js');
  assert.match(aba, /consumeLastChoiceOutcome\(goalId\)/, 'contrat skipOutcome conservé');
  const dash = read('modules/dashboard.js');
  const titres = dash.match(/const header = \[([^\]]+)\]/)[1].split(',').map((t) => t.trim().replace(/'/g, ''));
  for (const c of ['cible', 'position', 'latence_ms', 'erreurs', 'aide_type', 'aide_delai_ms', 'seance', 'jour_difficile', 'moteur']) assert.ok(titres.includes(c), `export CSV : colonne ${c}`);
  const ligne = dash.match(/return \[(t\.day, [^\n]+), qui\(m\)\]; \}\)/)[1];
  let niveau = 0;
  const valeurs = [...ligne].reduce((n, c) => { if ('(['.includes(c)) niveau += 1; else if (')]'.includes(c)) niveau -= 1; return n + (c === ',' && niveau === 0 ? 1 : 0); }, 2); // + « qui(m) »
  assert.equal(valeurs, titres.length, 'export CSV : autant de valeurs que de titres');
  ok('contrats de source conservés');
}

// 15. Fichiers servis : plafond 800 lignes.
{
  // locales-data.js et lexique-data.js sont des dictionnaires générés (comme la liste de voix) : hors plafond.
  const files = fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => f.endsWith('.js') && f !== 'locales-data.js' && f !== 'lexique-data.js');
  assert.ok(files.length > 200, 'le dossier modules est bien lu');
  for (const f of files) {
    const lines = read(`modules/${f}`).split('\n').length;
    assert.ok(lines <= 800, `${f} : ${lines} lignes (plafond 800)`);
  }
  ok('aucun fichier modules/*.js au-delà de 800 lignes');
}

// 16. Séance : 12 par défaut, 8 / 20 / illimité, annonce 2 avant, carte Encore / Fini.
{
  const src = read('modules/session-plan.js');
  const sp = await import(pathToFileURL(path.join(ROOT, 'modules/session-plan.js')).href);
  assert.deepEqual(sp.SESSION_LENGTHS, [8, 12, 20, 0]);
  assert.equal(sp.sessionLength({}), 12);
  assert.equal(sp.sessionLength({ sessionLength: 8 }), 8);
  assert.equal(sp.sessionLength({ sessionLength: 20 }), 20);
  assert.equal(sp.sessionLength({ sessionLength: 0 }), 0);
  assert.equal(sp.sessionLength({ sessionLength: '' }), 12, 'valeur vide : 12, pas « sans limite »');
  const i10 = sp.sessionInfo(10, 12);
  assert.equal(i10.announceEnd, true, 'annonce à 2 essais de la fin');
  assert.equal(i10.finished, false);
  assert.equal(sp.sessionInfo(9, 12).announceEnd, false);
  assert.equal(sp.sessionInfo(12, 12).finished, true);
  assert.equal(sp.sessionInfo(50, 0).finished, false, 'sans limite : jamais fini');
  assert.match(src, /export function sessionEndCard/);
  assert.match(src, /sessionEncore/);
  assert.match(src, /sessionFini/);
  ok('séance : 12 par défaut, 8/20/sans limite, annonce 2 avant, carte de fin');
}

// 17. Graphiques par objectif : filtres lieu/intervenant, ligne moteur R1, jours difficiles, conseils sans mot banni.
{
  const gc = await import(pathToFileURL(path.join(ROOT, 'modules/goal-charts.js')).href);
  const trials = [
    { goalId: 'A', day: '2026-12-14', result: 'plus', environment: 'home', intervenant: 'parents', meta: { engine: 'R1' } },
    { goalId: 'A', day: '2026-12-15', result: 'minus', environment: 'clinic', intervenant: 'psy', meta: { hardDay: true } },
    { goalId: 'A', day: '2026-12-15', result: 'prompt', environment: 'home', intervenant: 'parents' },
  ];
  const all = gc.goalChartData(trials, 'A', { days: 2, today: '2026-12-15' });
  assert.equal(all.total, 3);
  assert.equal(all.days[1].hardDay, true);
  assert.equal(all.r1Day, '2026-12-14');
  const home = gc.goalChartData(trials, 'A', { days: 2, today: '2026-12-15', environment: 'home', intervenant: 'parents' });
  assert.equal(home.total, 2, 'filtres lieu et intervenant');
  const svg = gc.goalChartSvg(all);
  assert.match(svg, /nouveau calcul/); // Lot AL (A16-42) : « moteur R1 » ne disait rien à une famille
  assert.match(svg, /aria-label/);
  assert.match(svg, /journée difficile/);
  // Tous les conseils possibles sont lus, pas un seul. Le mot est cherché entre deux « non-lettres » : \b ne voit pas la fin de « validé ».
  const dix = (plus, prompt, minus, meta) => [...Array(plus).fill('plus'), ...Array(prompt).fill('prompt'), ...Array(minus).fill('minus')].map((result, i) => ({ goalId: 'A', ts: i, day: '2026-12-15', result, meta }));
  const cas = [trials, [], dix(9, 1, 0), dix(6, 1, 3), dix(3, 2, 5), dix(4, 6, 0), dix(2, 0, 0, { hardDay: true })];
  const tips = new Set(cas.flatMap((liste) => [false, true].flatMap((hardDay) => gc.decisionTips(liste, { goalId: 'A', hardDay }))));
  assert.equal(tips.size, 9, 'les 9 conseils possibles sont tous relus');
  const BANNI = /(?<!\p{L})(valid(?:é|ée|és|ées)|soigne|diagnostic|thérapie)(?!\p{L})/iu;
  assert.ok(BANNI.test('Un test validé par nous.'), 'le filtre voit bien « validé »');
  for (const t of tips) assert.ok(!BANNI.test(t), `mot banni dans un conseil : ${t}`);
  assert.equal(gc.SWITCH_NAMES.includes('duree-seance'), true);
  ok('graphiques par objectif : filtres, ligne moteur R1, jour difficile, conseils sans mot banni');
}

// 18. Lettres dans un ordre fixe et modèle G.1 différé selon les présentations.
{
  const lr = await import(pathToFileURL(path.join(ROOT, 'modules/lot-r-exercices.js')).href);
  assert.equal(lr.LETTER_ORDER[0], 'a');
  assert.deepEqual(lr.letterPoolForLevel(1), ['a', 'm', 's', 'i', 'r']);
  assert.deepEqual(lr.letterPoolForLevel(50), ['a', 'm', 's', 'i', 'r']);
  assert.ok(lr.letterPoolForLevel(60).length > 5);
  assert.equal(lr.letterPoolForLevel(1000).length, 26);
  for (const [avant, apres] of [[1, 60], [60, 151], [151, 301], [301, 501]]) {
    const vues = lr.letterPoolForLevel(avant);
    assert.deepEqual(lr.letterPoolForLevel(apres).slice(0, vues.length), vues, `niveau ${apres} : reprend les lettres du niveau ${avant}`);
  }
  assert.equal(lr.g1ModelDelayMs(0), 0);
  assert.equal(lr.g1ModelDelayMs(1), 0);
  assert.equal(lr.g1ModelDelayMs(2), 2000);
  assert.equal(lr.g1ModelDelayMs(3), 4000);
  assert.equal(lr.g1ModelDelayMs(6), 5000);
  ok('lettres : ordre fixe et révision ; modèle G.1 : 0/0/2 s/4 s/5 s');
}

// 19. Nombre d'images (L R-27) et jour difficile qui bloque aussi le filet de sécurité.
{
  const le = await import(pathToFileURL(path.join(ROOT, 'modules/level-engine.js')).href);
  assert.equal(le.effectiveChoices(1, 2), 2);
  assert.equal(le.effectiveChoices(10, 2), 2);
  assert.equal(le.effectiveChoices(11, 2), 3);
  assert.equal(le.effectiveChoices(50, 2), 3);
  assert.equal(le.effectiveChoices(150, 4), 4);
  let st = le.defaultLevelState();
  st = { ...st, currentLevel: 12, safety: { active: true, fromLevel: 11, seen: 0, nonAlone: 0 } };
  let out = null;
  for (let i = 0; i < 3; i += 1) out = le.applyLevelTrial(out ? out.state : st, 'minus', { fastClimb: true, hardDay: true });
  assert.notEqual(out.event, 'return', 'jour difficile : le filet ne fait pas baisser le niveau');
  assert.equal(out.state.currentLevel, 12, 'jour difficile : le niveau reste 12');
  let normal = st;
  for (let i = 0; i < 3; i += 1) normal = le.applyLevelTrial(normal, 'minus', { fastClimb: true }).state;
  assert.equal(normal.currentLevel, 11, 'hors jour difficile, le filet ramène au niveau d’avant');
  const lvSrc = read('modules/levels.js');
  assert.match(lvSrc, /applyLevelTrial\(current, result, \{[^}]*hardDay:/, 'le parcours normal transmet hardDay');
  assert.match(read('modules/spaces.js'), /effectiveChoices\(level, levelParams\(level\)\.choices\)/);
  assert.match(read('modules/widgets.js'), /ctx\.level <= 50 && Number\(ctx\.choices\) <= 3\) return effectiveChoices/, 'les niveaux 1 à 50 ne prennent pas de marge adaptative');
  ok('choix effectifs : 2 jusqu’à 10, 3 de 11 à 50 ; jour difficile sans baisse de niveau');
}

// 20. Traductions des consignes d'exercice (arabe/darija) : modèles « Montre le … » et suite « , puis … ».
{
  const { exTx } = await import(pathToFileURL(path.join(ROOT, 'modules/ex-i18n.js')).href);
  assert.match(exTx('Montre le A', 'ar'), /^نشير إلى A$/); // 11.07 (réponse 28) : forme neutre en arabe
  assert.match(exTx('Montre le A', 'dr'), /^وري A$/);
  const ar = exTx("Touche d'abord l'image « a », puis « chien »", 'ar');
  assert.ok(!/, puis|Touche/.test(ar) && /ثم «chien»$/.test(ar), 'arabe : le début et la suite sont traduits');
  const dr = exTx("Touche d'abord l'image « a », puis « chien »", 'dr');
  assert.ok(!/, puis|Touche/.test(dr) && /من بعد «chien»$/.test(dr), 'darija : le début et la suite sont traduits');
  ok('consignes : « Montre le … » et « , puis … » traduits');
}

// 21. R-bis défaut 1 : une cible inconnue vaut null, jamais « _ » ; le plateau transmet targetId.
{
  const ct = await import(pathToFileURL(path.join(ROOT, 'modules/choice-trial.js')).href);
  const render = () => {};
  assert.equal(ct.targetKeyOf({ correct: true, render }), null, 'sans identifiant : null');
  assert.equal(ct.targetKeyOf({ correct: true, targetId: '_', render }), null, '« _ » refusé');
  assert.equal(ct.targetKeyOf({ correct: true, render }, 'cible-1'), 'cible-1', 'cible du plateau reprise');
  assert.equal(ct.targetKeyOf({ id: 'a', correct: true }), 'a');
  assert.equal(ct.targetKeyOf({ vkey: 'v', correct: true, targetId: '_' }, 'b'), 'b', '« _ » remplacé par la cible du plateau');
  assert.equal(ct.cleanTargetId('  _  '), null);
  assert.equal(ct.cleanTargetId(''), null);
  const online = read('modules/ex-online.js');
  assert.match(online, /gameId: 'B\.1', targetId: target\.id/);
  assert.match(online, /gameId: 'C\.2', targetId: target\.id/);
  const next = read('modules/jeux-outils.js'); // Lot AL (A12) : choiceGame est sorti de ex-next.js
  assert.match(next, /gameId: goalId, targetId: target/);
  assert.match(next, /c\.targetId === undefined && target \? \{ \.\.\.c, targetId: target \}/);
  ok('cible : jamais « _ » ; choiceBoard, choiceGame et les jeux en ligne reçoivent targetId');
}

// 22. R-bis défaut 2 : en mode sans erreur, pièges < 100 % = essai avec aide ; à 100 %, règle normale.
{
  const ar = await import(pathToFileURL(path.join(ROOT, 'modules/auto-rating.js')).href);
  const ct = await import(pathToFileURL(path.join(ROOT, 'modules/choice-trial.js')).href);
  const assisted = { firstTry: false, helped: true, erred: false, score: 0.5, status: 'avec_aide', helpType: 'sans-erreur' };
  const c1 = ar.cotationFromOutcome(assisted);
  assert.equal(c1.result, 'prompt', 'pièges 35/65 % : avec aide');
  assert.equal(c1.prompt, 'aide-visuelle');
  assert.equal(c1.meta.aide, 'avec_aide');
  assert.equal(c1.meta.score, 0.5);
  const cel = ct.previewCelebration('R-SE', { targetId: 'cible', result: 'prompt', day: '2026-12-16', kind: 'target', stage: 1 });
  assert.equal(cel.type, 'soft', 'bravo doux, sans confettis');
  assert.equal(cel.star, false, 'pas d’étoile');
  const erred = { firstTry: false, helped: false, erred: true, score: 0, status: 'apres_erreur' };
  const c2 = ar.cotationFromOutcome(erred);
  assert.equal(c2.result, 'minus', 'piège touché à 100 % : non réussi');
  assert.equal(c2.meta.erred, true);
  const widgets = read('modules/widgets.js');
  assert.match(widgets, /if \(op < 1\) \{ helped = true; markBoardHelped\(gId, 'sans-erreur'\); \}/);
  assert.match(widgets, /if \(!errless \|\| errless\.protected === false\) erred = true;/);
  assert.match(read('modules/choice-trial.js'), /export function markBoardHelped\(goalId, how = null\)/);
  ok('sans erreur : pièges 35/65 % = avec aide sans étoile ; 100 % = règle normale');
}

// 23. R-bis défaut 3 : porte d'étape sur meta.target, cibles vues sur 30 jours, premier essai du jour par cible.
{
  const dayMeta = (day, n = 10, failFirst = true) => Array.from({ length: n }, (_, i) => ({
    day, ts: i + 1, goalId: 'B.1', item: null,
    result: failFirst && i === 0 ? 'minus' : 'plus',
    meta: { target: `c${i}` },
  }));
  const onePerDay = (day) => [{ day, ts: 1, goalId: 'B.1', item: null, result: 'plus', meta: { target: 'c0' } }];
  assert.equal(stageGate({ '2026-12-14': onePerDay('2026-12-14'), '2026-12-15': onePerDay('2026-12-15') }, { targetsInGame: 8 }).canChangeStage, false, 'une seule cible sur 2 jours : refusé');
  const twoGood = { '2026-12-14': dayMeta('2026-12-14'), '2026-12-15': dayMeta('2026-12-15') };
  assert.equal(stageGate(twoGood, { targetsInGame: 8 }).canChangeStage, true, '10 cibles à 90 % sur 2 jours : permis');
  // meta.target prime sur item (sinon tous les essais automatiques finissaient sous une seule clé).
  const sameItem = (day) => dayMeta(day).map((t) => ({ ...t, item: 'meme-item' }));
  assert.equal(stageGate({ '2026-12-14': sameItem('2026-12-14'), '2026-12-15': sameItem('2026-12-15') }, { targetsInGame: 8 }).canChangeStage, true, 'groupement par meta.target');
  assert.equal(trialTargetId({ item: 'x', meta: { target: 'y' } }), 'y');
  assert.equal(trialTargetId({ item: 'x', meta: { target: '_' } }), 'x');
  const recent = [
    ...Array.from({ length: 8 }, (_, i) => ({ day: '2026-12-14', result: 'plus', item: null, meta: { target: `t${i}` } })),
    { day: '2026-11-01', result: 'plus', item: null, meta: { target: 'vieux' } },
  ];
  assert.equal(countDistinctTargets(recent, { days: 30, day: '2026-12-14' }), 8, 'cibles des 30 derniers jours seulement');
  assert.equal(countDistinctTargets([], { days: 30, day: '2026-12-14' }), 1, 'au moins 1');
  assert.match(read('modules/levels.js'), /countDistinctTargets\(list, \{ days: 30, day: trial\.day \|\| null \}\)/);
  const ct = await import(pathToFileURL(path.join(ROOT, 'modules/choice-trial.js')).href);
  ct.resetChoiceTrialCache();
  ct.setTrialState('R-FOD', {});
  assert.equal(ct.sessionMeta('R-FOD', '2026-12-16', 'a').firstOfDay, true, 'premier essai du jour pour a');
  ct.observeRecordedTrial({ goalId: 'R-FOD', result: 'plus', day: '2026-12-16', meta: { target: 'a' } });
  assert.equal(ct.sessionMeta('R-FOD', '2026-12-16', 'a').firstOfDay, false, 'deuxième essai du jour pour a');
  assert.equal(ct.sessionMeta('R-FOD', '2026-12-16', 'b').firstOfDay, true, 'premier essai du jour pour b');
  assert.equal(ct.sessionMeta('R-FOD', '2026-12-17', 'a').firstOfDay, true, 'nouveau jour pour a');
  assert.match(read('modules/aba.js'), /sessionMeta\(goalId, day, target\)/);
  ct.resetChoiceTrialCache();
  ok('porte d’étape : meta.target, 30 jours, premier essai du jour par cible');
}

console.log('test-lot-r : OK');
