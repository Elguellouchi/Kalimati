#!/usr/bin/env node
// Lot X (v10.95) — outils pour les professionnels : carnet du jour, type d'aide, résumé 60 s, objectifs de période.
// Tests sans navigateur : logique pure, textes, sauvegarde, synchro, envoi Espace Pro, SQL non exécuté.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

for (const name of ['Element', 'DocumentFragment', 'Document']) if (!globalThis[name]) globalThis[name] = class {};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const ok = (message) => console.log(`✅ ${message}`);

const carnet = await load('modules/carnet.js');
const focus = await load('modules/focus-goals.js');
const tips = await load('modules/tips-cards.js');
const plan = await load('modules/plan-file.js');
const brief = await load('modules/brief-data.js');
const schema = await load('modules/followup-schema.js');
const i18nBase = await load('modules/lot-x-i18n.js');
const carnetText = await load('modules/carnet-i18n.js');
const briefText = await load('modules/brief-i18n.js');
const backup = await load('backup.js');
const cloudSync = await load('modules/cloud-sync.js');
const pro = await load('modules/pro-backend.js');
const goals = await load('modules/goals.js');

const DAY = '2026-12-18';

// L X-01 / L X-02 : carnet, tags exacts, note facultative bornée, suppression douce, fusion.
const tagLabels = {
  sommeil_bien: 'Bien dormi', sommeil_dur: 'Nuit difficile', moment_difficile: 'Moment difficile',
  nouveau_mot: 'Nouveau mot', echange: 'Bel échange', ecole: 'École', repas: 'Repas', sante: 'Santé',
};
const markLabels = {
  repere_sante: 'Changement santé (médicament, rythme)',
  repere_ecole: 'Changement école (rentrée, nouvelle AVS)',
  repere_maison: 'Changement maison (déménagement, naissance, voyage)',
  repere_vacances: 'Vacances', repere_autre: 'Autre changement',
};
assert.deepEqual(carnet.CARNET_TAGS, Object.keys(tagLabels));
assert.deepEqual(carnet.CARNET_MARKS, Object.keys(markLabels));
for (const [id, label] of Object.entries(tagLabels)) assert.equal(carnetText.CARNET_TEXT[`tag_${id}`].fr, label);
for (const [id, label] of Object.entries(markLabels)) assert.equal(carnetText.CARNET_TEXT[`mark_${id}`].fr, label);
assert.equal(carnetText.CARNET_TEXT.quickBtn.fr, '＋ Noter');
assert.equal(carnetText.CARNET_TEXT.saved.fr, 'Noté.');
assert.equal(carnetText.CARNET_TEXT.addWord.fr, 'Ajouter un mot ?');
assert.equal(carnetText.CARNET_TEXT.abcLink.fr, 'Remplir l’ABC complet');
assert.equal(carnetText.CARNET_TEXT.includeNotes.fr, 'Inclure les notes');
assert.match(carnetText.CARNET_TEXT.maxDays.fr, /120/);
let list = carnet.addEntry([], { id: 'e1', tag: 'ecole', note: '  Bonjour\u0000 le monde  ', who: 'psy' }, { day: DAY, ts: 1000 });
assert.equal(list.length, 1);
assert.equal(list[0].note, 'Bonjour  le monde');
assert.equal(list[0].who, 'psy');
assert.equal(carnet.addEntry(list, { id: 'x', tag: 'inconnu' }, { day: DAY, ts: 1001 }).length, 1, 'tag inconnu refusé');
const longNote = 'a'.repeat(300);
list = carnet.addEntry(list, { id: 'e2', tag: 'repas', note: longNote }, { day: DAY, ts: 1002 });
assert.equal(list.find((e) => e.id === 'e2').note.length, 140, 'note coupée à 140 caractères');
list = carnet.addEntry(list, { id: 'e3', tag: 'sommeil_bien' }, { day: DAY, ts: 1003 });
assert.equal('note' in list.find((e) => e.id === 'e3'), false, 'note absente si vide');
list = carnet.removeEntry(list, 'e1', { ts: 2000 });
assert.deepEqual(list.find((e) => e.id === 'e1'), { id: 'e1', deleted: true, updatedAt: 2000 });
const many = Array.from({ length: 700 }, (_, i) => ({
  id: `m${i}`, day: `2026-${String((i % 12) + 1).padStart(2, '0')}-${String((i % 28) + 1).padStart(2, '0')}`,
  ts: i + 1, tag: 'ecole', updatedAt: i + 1,
}));
// Lot AL (A21-11) : l'ancienne borne de 600 effaçait les notes des parents ; seules les traces de suppression restent bornées.
assert.equal(carnet.normalizeCarnet(many).length, 700, 'aucune note écrite n’est jetée');
const traces = Array.from({ length: carnet.CARNET_JETONS_MAX + 50 }, (_, i) => ({ id: `t${i}`, deleted: true, updatedAt: i + 1 }));
assert.equal(carnet.normalizeCarnet([...many, ...traces]).length, 700 + carnet.CARNET_JETONS_MAX, 'traces de suppression bornées, notes gardées');
ok('L X-01/L X-02 — carnet : 8 tags, 5 repères, note 140 max, suppression douce, notes toutes gardées');

// Fusion du carnet : union par id, le plus récent gagne, une suppression récente reste gagnante.
const localCarnet = [
  { id: 'n1', day: DAY, ts: 10, tag: 'nouveau_mot', note: 'note locale', who: 'parents', updatedAt: 10 },
  { id: 'n2', day: DAY, ts: 20, tag: 'ecole', updatedAt: 20 },
  { id: 'n3', deleted: true, updatedAt: 50 },
];
const remoteCarnet = [
  { id: 'n1', day: DAY, ts: 10, tag: 'nouveau_mot', note: 'note distante plus récente', who: 'teacher', updatedAt: 30 },
  { id: 'n2', day: DAY, ts: 20, tag: 'ecole', updatedAt: 20 },
  { id: 'n3', day: DAY, ts: 15, tag: 'repas', updatedAt: 15 },
  { id: 'n4', day: DAY, ts: 40, tag: 'sante', updatedAt: 40 },
];
const mergedCarnet = carnet.mergeCarnet(localCarnet, remoteCarnet);
assert.equal(mergedCarnet.find((e) => e.id === 'n1').note, 'note distante plus récente');
assert.equal(mergedCarnet.find((e) => e.id === 'n3').deleted, true, 'suppression douce récente conservée');
assert.ok(mergedCarnet.find((e) => e.id === 'n4'), 'entrée distante ajoutée');
const marks = carnet.marksOf([
  { id: 'm1', day: '2026-12-10', ts: 1, tag: 'repere_ecole', note: 'texte secret', who: 'psy', updatedAt: 1 },
  { id: 'm2', day: '2026-10-01', ts: 2, tag: 'repere_vacances', updatedAt: 2 },
  { id: 'm3', day: '2026-12-11', ts: 3, tag: 'ecole', updatedAt: 3 },
], { from: '2026-12-01', to: DAY });
assert.deepEqual(marks, [{ day: '2026-12-10', kind: 'repere_ecole' }]);
assert.equal(JSON.stringify(marks).includes('secret'), false);
assert.equal(JSON.stringify(marks).includes('psy'), false);
const counts = carnet.tagCountsOf([
  { id: 't1', day: DAY, ts: 1, tag: 'ecole', note: 'secret', who: 'psy', updatedAt: 1 },
  { id: 't2', day: '2026-11-01', ts: 2, tag: 'ecole', updatedAt: 2 },
  { id: 't3', deleted: true, updatedAt: 3 },
], { from: '2026-12-01', to: DAY });
assert.equal(counts.ecole, 1);
assert.equal(JSON.stringify(counts).includes('secret'), false);
ok('L X-04 — fusion du carnet avec notes, repères et comptes sans texte ni auteur');

// L X-12/L X-13 : objectifs de période et fiches conseils.
let fList = [];
const knownGoal = goals.GOALS[0].id;
fList = focus.setFocus(fList, { goalId: knownGoal, freq: '1_jour', place: 'maison', since: DAY }, { ts: 1 });
assert.equal(fList.length, 1);
fList = focus.setFocus(fList, { goalId: knownGoal, freq: '3_jour', place: 'ecole' }, { ts: 2 });
assert.equal(focus.activeFocus(fList).length, 1);
assert.equal(focus.activeFocus(fList)[0].freq, '3_jour');
assert.equal(focus.setFocus([], { goalId: 'Z.99', freq: '1_jour', place: 'maison' }, { ts: 1 }).length, 0, 'objectif inconnu refusé');
assert.equal(focus.setFocus([], { goalId: knownGoal, freq: 'jamais', place: 'maison' }, { ts: 1 }).length, 0, 'fréquence inconnue refusée');
for (const goal of goals.GOALS.slice(0, 3)) fList = focus.setFocus(fList, { goalId: goal.id, freq: '1_jour', place: 'partout' }, { ts: 5 });
assert.equal(focus.activeFocus(fList).length, 3);
const before4 = focus.activeFocus(fList).length;
fList = focus.setFocus(fList, { goalId: goals.GOALS[3].id, freq: '1_jour', place: 'partout' }, { ts: 6 });
assert.equal(focus.activeFocus(fList).length, before4, 'quatrième objectif refusé');
fList = focus.removeFocus(fList, knownGoal, { ts: 9 });
assert.equal(focus.activeFocus(fList).length, 2);
assert.ok(fList.find((e) => e.goalId === knownGoal && e.deleted === true), 'retrait doux conservé');
const mergedFocus = focus.mergeById(
  [{ goalId: knownGoal, freq: '1_jour', place: 'maison', updatedAt: 1 }],
  [{ goalId: knownGoal, freq: '3_jour', place: 'ecole', updatedAt: 2 }],
);
assert.equal(focus.activeFocus(mergedFocus)[0].freq, '3_jour');
let pList = [];
for (const id of tips.TIP_IDS.slice(0, 3)) pList = focus.pinTip(pList, id, { ts: 1 });
assert.equal(focus.activePinned(pList).length, 3);
pList = focus.pinTip(pList, tips.TIP_IDS[4], { ts: 2 });
assert.equal(focus.activePinned(pList).length, 3, 'quatrième fiche refusée');
assert.equal(focus.pinTip([], 'inconnue', { ts: 1 }).length, 0, 'fiche inconnue refusée');
pList = focus.unpinTip(pList, tips.TIP_IDS[0], { ts: 3 });
assert.equal(focus.activePinned(pList).length, 2);
assert.equal(tips.TIP_IDS.length, 8);
assert.deepEqual(tips.TIP_IDS, ['montrer', 'attendre', 'feliciter', 'ajouter_mot', 'prevenir', 'moment_difficile', 'meme_mot', 'une_langue']);
for (const id of tips.TIP_IDS) {
  const tip = tips.tipById(id);
  for (const langKey of ['fr', 'dr', 'dr-ar', 'ar']) {
    const text = tips.tipText(tip, langKey);
    assert.ok(text.title && text.points?.length && text.example, `fiche ${id} complète en ${langKey}`);
  }
}
ok('L X-12/L X-13 — 3 objectifs et 3 fiches au plus, refus du 4e et des inconnus, retrait doux');

// L X-14 : fichier plan strict, nom de fichier, application avec suppressions douces.
const built = plan.buildPlan({
  focus: [{ goalId: knownGoal, freq: '1_jour', place: 'maison', since: DAY }],
  pinned: [{ tipId: 'montrer' }],
  day: DAY,
});
assert.equal(built.kind, 'kalimati-plan');
assert.deepEqual(built.pinned, ['montrer']);
assert.deepEqual(plan.readPlan(JSON.stringify(built)), built);
// Le résumé 60 secondes donne de simples identifiants de fiches : buildPlan les accepte aussi.
const builtStrings = plan.buildPlan({ focus: [{ goalId: knownGoal, freq: '1_jour', place: 'maison', since: DAY }], pinned: ['montrer', 'attendre', 'feliciter', 'prevenir'], day: DAY });
assert.deepEqual(builtStrings.pinned, ['montrer', 'attendre', 'feliciter']);
assert.throws(() => plan.readPlan({ ...built, extra: 'texte libre' }), /Champ inconnu/);
assert.throws(() => plan.readPlan({ ...built, focus: [{ goalId: knownGoal, freq: '1_jour', place: 'maison', since: DAY, note: 'libre' }] }), /Champ libre/);
assert.throws(() => plan.readPlan({ ...built, focus: [{ goalId: 'Z.99', freq: '1_jour', place: 'maison' }] }), /Objectif inconnu/);
assert.throws(() => plan.readPlan({ ...built, focus: [
  { goalId: knownGoal, freq: '1_jour', place: 'maison' }, { goalId: knownGoal, freq: '3_jour', place: 'ecole' },
] }), /double/);
assert.throws(() => plan.readPlan({ ...built, pinned: ['inconnue'] }), /Fiche inconnue/);
assert.throws(() => plan.readPlan({ ...built, pinned: ['montrer', 'montrer'] }), /double/);
assert.equal(plan.planFileName('KALI-7Q4M', DAY), 'plan-KALI-7Q4M-2026-12-18.json');
assert.equal(plan.planFileName('<script>', 'pas-un-jour'), `plan-KALI-XXXX-${(await load('modules/util.js')).dayKey()}.json`); // Lot AL (A11-36) : jour du téléphone
const otherGoal = goals.GOALS[1].id;
const applied = plan.applyPlanLists(
  [{ goalId: otherGoal, freq: '1_jour', place: 'maison', updatedAt: 10 }, { goalId: knownGoal, freq: '3_jour', place: 'ecole', updatedAt: 10 }],
  [{ tipId: 'attendre', updatedAt: 10 }],
  built,
  { ts: 5 },
);
const appliedFocus = focus.activeFocus(applied.focus);
assert.equal(appliedFocus.length, 1);
assert.equal(appliedFocus[0].goalId, knownGoal);
assert.equal(appliedFocus[0].freq, '1_jour');
assert.ok(applied.focus.find((e) => e.goalId === otherGoal && e.deleted === true), 'ancien objectif retiré en douceur');
const appliedPinned = focus.activePinned(applied.pinned);
assert.deepEqual(appliedPinned.map((e) => e.tipId), ['montrer'], 'le plan remplace les fiches actives');
assert.ok(applied.pinned.find((e) => e.tipId === 'attendre' && e.deleted === true));
ok('L X-14 — plan strict sans texte libre, nom plan-KALI-XXXX-AAAA-MM-JJ.json, application sans perte');

// L X-08/L X-09/L X-10 : résumé 8 semaines, activité partagée, moments difficiles, veille, tendance.
const followup = await load('modules/followup.js');
const weekday = '2026-12-18';
const weekKeys = [];
for (let i = 0; i < 8; i += 1) {
  const d = new Date(2026, 11, 18 - 7 * i);
  weekKeys.unshift(brief.weekKeyOfDay(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`));
}
// Valeurs du calendrier, écrites à la main : le test compare à une vraie semaine, pas à la fonction elle-même.
assert.equal(brief.weekKeyOfDay(weekday), '2026-W51');
assert.equal(brief.weekKeyOfDay('2026-12-13'), '2026-W50', 'le dimanche finit la semaine');
assert.equal(brief.weekKeyOfDay('2027-01-01'), '2026-W53', 'le 1er janvier 2027 est encore dans la dernière semaine de 2026');
assert.equal(brief.weekKeyOfDay('2024-12-30'), '2025-W01', 'le 30 décembre 2024 est déjà dans la première semaine de 2025');
const trialsForBrief = [
  { id: 't1', goalId: knownGoal, day: '2026-12-18', ts: 100, result: 'plus' },
  { id: 't2', goalId: knownGoal, day: '2026-12-18', ts: 101, result: 'prompt', prompt: 'gestuel' },
  { id: 't3', goalId: knownGoal, day: '2026-12-18', ts: 102, result: 'prompt', prompt: 'aide-visuelle', meta: { auto: true } },
  { id: 't4', goalId: knownGoal, day: '2026-12-17', ts: 103, result: 'minus' },
  { id: 't5', goalId: knownGoal, day: '2026-12-18', ts: 104, result: 'log' },
];
const orthoLogs = [{ id: 'o1', day: '2026-12-16', ts: 1 }, { id: 'o2', day: '2026-12-15', ts: 2 }];
const abcLogs = [{ id: 'a1', day: '2026-12-18', ts: 3600000 * 10 }];
const scheduleLogs = [{ id: 's1', day: '2026-12-13' }, { id: 's2', day: '2026-12-14' }, { id: 's3', day: '2026-12-18' }];
const activity = brief.activityDaysOf(trialsForBrief, orthoLogs, abcLogs, scheduleLogs);
assert.equal(activity.size, 6, 'jours distincts : essais, ortho, ABC, routines ; même jour compté une fois');
assert.deepEqual(
  [...followup.activityDaysOf(trialsForBrief, orthoLogs, abcLogs, scheduleLogs)].sort(),
  [...activity].sort(),
  'même définition des jours actifs pour Progrès et le résumé',
);
const briefCarnet = [
  { id: 'c1', day: '2026-12-18', ts: 3600000 * 10 + 5000, tag: 'moment_difficile', note: 'secret enfant', who: 'psy', updatedAt: 1 },
  { id: 'c2', day: '2026-12-18', ts: 3600000 * 12, tag: 'moment_difficile', updatedAt: 2 },
  { id: 'c3', day: '2026-12-18', ts: 3600000 * 12 + 10, tag: 'ecole', note: 'secret ecole', updatedAt: 3 },
  { id: 'c4', day: '2026-11-01', ts: 1, tag: 'ecole', updatedAt: 4 },
  { id: 'c5', day: '2026-12-10', ts: 5, tag: 'repere_ecole', note: 'secret repere', updatedAt: 5 },
  { id: 'c6', day: '2026-08-01', ts: 6, tag: 'repere_sante', updatedAt: 6 },
];
const b = brief.buildBrief({
  trials: trialsForBrief, abcLogs, carnet: briefCarnet, orthoLogs, scheduleLogs,
  focus: [{ goalId: knownGoal, freq: '1_jour', place: 'maison', since: DAY, updatedAt: 1 }],
  pinned: [{ tipId: 'montrer', updatedAt: 1 }],
  day: weekday,
});
assert.equal(b.v, 1);
assert.equal(b.weeks.length, 8);
assert.deepEqual(b.weeks.map((w) => w.week), [...new Set(weekKeys)].sort().slice(-8), '8 semaines de la plus ancienne à la plus récente');
assert.equal(b.weeks.at(-1).week, brief.weekKeyOfDay(weekday));
assert.equal(b.weeks.at(-1).activeDays, 5, '5 jours actifs dans la semaine du 14 au 18 (le dimanche 13 est la semaine précédente)');
assert.equal(b.weeks.at(-1).trials, 4, 'seuls les essais cotés comptent');
assert.equal(b.weeks.at(-1).plus, 1);
assert.equal(b.weeks.at(-1).prompt, 2);
assert.equal(b.weeks.at(-1).minus, 1);
assert.equal(b.weeks.at(-1).prompts.gestuel, 1);
assert.equal(b.weeks.at(-1).prompts.appli, 1);
assert.equal(b.weeks.at(-1).difficult, 2, 'ABC et carnet même heure = 1, autre heure = 2');
assert.equal(b.weeks[0].activeDays, 0, 'semaine vide reste à 0, jamais inventée');
assert.deepEqual(b.marks, [{ day: '2026-12-10', kind: 'repere_ecole' }]);
assert.deepEqual(b.tags28, { moment_difficile: 2, ecole: 1 });
assert.deepEqual(b.focus.map((f) => f.goalId), [knownGoal]);
assert.deepEqual(b.pinned, ['montrer']);
const briefJson = JSON.stringify(b);
assert.equal(/secret|enfant|psy/.test(briefJson), false, 'aucun texte libre ni auteur dans le résumé');
assert.equal(briefJson.includes('"who"'), false);
assert.equal(briefJson.includes('"note"'), false);

const manyMarks = Array.from({ length: 35 }, (_, i) => {
  const d = new Date(2026, 11, 18 - i);
  return {
    id: `mk${i}`, day: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
    ts: i, tag: 'repere_ecole', updatedAt: i,
  };
});
const briefMarks = brief.buildBrief({ day: weekday, carnet: [...manyMarks, { id: 'old', day: '2026-07-01', ts: 1, tag: 'repere_sante', updatedAt: 1 }] });
assert.equal(briefMarks.marks.length, 30, 'repères des 120 derniers jours, 30 au plus');
assert.equal(briefMarks.marks.some((m) => m.day === '2026-07-01'), false);

const watchTrials = [];
const addTrials = (goalId, dayList, result, extra = {}) => {
  dayList.forEach((d, i) => watchTrials.push({ id: `${goalId}-${d}-${i}-${result}`, goalId, day: d, ts: i, result, ...extra }));
};
const lastWeekDays = ['2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15'];
const prevWeekDays = ['2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08'];
const firstGoal = goals.GOALS[0].id;
const secondGoal = goals.GOALS[1].id;
const thirdGoal = goals.GOALS[2].id;
const fourthGoal = goals.GOALS[3].id;
addTrials(firstGoal, prevWeekDays, 'plus');
addTrials(firstGoal, lastWeekDays, 'minus');
addTrials(secondGoal, prevWeekDays, 'plus');
addTrials(secondGoal, lastWeekDays, 'minus');
addTrials(secondGoal, [...prevWeekDays, ...lastWeekDays], 'minus'); // 16 essais : le plus travaillé
addTrials(thirdGoal, prevWeekDays, 'plus');
addTrials(thirdGoal, lastWeekDays, 'minus');
addTrials(fourthGoal, ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17'], 'minus');
addTrials(fourthGoal, ['2026-12-06', '2026-12-07', '2026-12-08'], 'plus');
watchTrials.push({ id: 'hd', goalId: fourthGoal, day: '2026-12-18', ts: 9, result: 'minus', meta: { hardDay: true } });
const watch = brief.watchGoals(watchTrials, { [firstGoal]: { status: 'progress' }, [secondGoal]: { status: 'done' }, [thirdGoal]: { status: 'progress' }, [fourthGoal]: { status: 'progress' } }, { day: weekday });
assert.ok(watch.includes(firstGoal));
assert.equal(watch.includes(secondGoal), false, 'objectif atteint exclu');
assert.equal(watch.includes(fourthGoal), false, '8 essais hors journée difficile requis');
assert.deepEqual(watch, [firstGoal, thirdGoal].sort(), 'les deux objectifs sans avancée');
const watchTrois = brief.watchGoals(watchTrials, { [firstGoal]: { status: 'progress' }, [secondGoal]: { status: 'progress' }, [thirdGoal]: { status: 'progress' } }, { day: weekday });
assert.equal(watchTrois.length, 2, 'trois objectifs sans avancée : 2 au plus');
assert.equal(watchTrois[0], secondGoal, 'le plus travaillé d’abord');
assert.equal(briefText.BRIEF_TEXT.watchLine.fr, 'Peu d’avancée ces 2 semaines : à regarder ensemble.');
assert.equal(briefText.BRIEF_TEXT.sheetMade.fr, 'Résumé fait sur l’appareil avec Kalimati. Rien n’a été envoyé sur internet.');
assert.equal(briefText.BRIEF_TEXT.printUnavailable.fr, 'L’impression n’est pas disponible ici. Utilisez la fiche de suivi.');
// Lot AL (A16-37) : le chiffre compte les 7 derniers jours glissants, pas la semaine en cours.
assert.equal(briefText.BRIEF_TEXT.regularityLine.fr, 'Régularité : {n} jours sur les 7 derniers');
// Lot AL (A17-34) : c'est le jour où la fiche a été faite ; le jour de réception n'est gardé nulle part.
assert.equal(briefText.BRIEF_TEXT.sheetFrom.fr, 'Fiche du {day}.');

const same = [{ prompts: { verbal: 2, gestuel: 1, partiel: 0, physique: 0, appli: 0 } }];
assert.equal(brief.promptTrend(same).sentence, null, 'une seule semaine : pas assez pour parler de tendance');
assert.equal(brief.promptTrend(Array(8).fill(same[0])).sentence, null, 'huit semaines pareilles : aucune phrase quand rien ne change');
const changed = [
  { prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 1 } },
  { prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 1 } },
  { prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 1 } },
  { prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 1 } },
  { prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 5 } },
  { prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 5 } },
  { prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 5 } },
  { prompts: { verbal: 0, gestuel: 0, partiel: 0, physique: 0, appli: 5 } },
];
const trend = brief.promptTrend(changed);
assert.equal(trend.from.appli, 1);
assert.equal(trend.to.appli, 5);
assert.ok(trend.sentence && trend.sentence.includes('appli') && trend.sentence.includes('5'));
const helpWeeks = brief.helpWeeksFor(trialsForBrief, knownGoal, { day: weekday });
assert.equal(helpWeeks.length, 8);
assert.equal(helpWeeks.at(-1).plus, 1);
assert.equal(helpWeeks.at(-1).gestuel, 1);
assert.equal(helpWeeks.at(-1).appli, 1);
ok('L X-08/L X-09/L X-10 — résumé 8 semaines, activité partagée, veille 2 max, tendance conditionnelle');

// L X-16 : normalisation stricte du résumé reçu, rejet des champs libres.
const dirtyMarkVariants = ['repere_sante', 'repere_ecole', 'repere_maison', 'repere_vacances', 'repere_autre'];
const dirty = {
  v: 1, name: 'PRENOMTEST', libre: 'bonjour',
  weeks: Array.from({ length: 10 }, (_, i) => ({ week: `2026-W${String(i + 1).padStart(2, '0')}`, activeDays: 9, trials: 3, note: 'libre' })),
  marks: Array.from({ length: 35 }, (_, i) => ({ day: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), kind: dirtyMarkVariants[i % dirtyMarkVariants.length] })),
  tags28: { ecole: 2, inconnu: 9 },
  milestones: [{ goalId: firstGoal, day: weekday }, { goalId: 'Z.9', day: weekday }],
  watch: [firstGoal, secondGoal, thirdGoal],
  focus: [{ goalId: firstGoal, freq: '1_jour', place: 'maison' }, { goalId: secondGoal, freq: 'x', place: 'maison' }],
  pinned: ['montrer', 'inconnue', 'attendre'],
};
const clean = brief.normalizeBrief(dirty);
assert.ok(clean);
assert.deepEqual(Object.keys(clean).sort(), ['focus', 'marks', 'milestones', 'pinned', 'tags28', 'v', 'watch', 'weeks']);
assert.equal(clean.weeks.length, 8);
assert.equal(clean.weeks[0].activeDays, 7);
assert.equal(clean.weeks.some((w) => 'note' in w), false);
assert.equal(clean.marks.length, 30);
assert.deepEqual(clean.tags28, { ecole: 2 });
assert.equal(clean.milestones.length, 1);
assert.equal(clean.watch.length, 2);
assert.equal(clean.focus.length, 1);
assert.deepEqual(clean.pinned, ['montrer', 'attendre']);
const cleanJson = JSON.stringify(clean);
assert.equal(/PRENOMTEST|bonjour|libre/.test(cleanJson), false);
const trop = brief.normalizeBrief({ v: 1, focus: goals.GOALS.slice(0, 5).map((g) => ({ goalId: g.id, freq: '1_jour', place: 'maison' })), pinned: tips.TIP_IDS, milestones: goals.GOALS.slice(0, 5).map((g) => ({ goalId: g.id, day: weekday })) });
assert.deepEqual([trop.focus.length, trop.pinned.length, trop.milestones.length], [3, 3, 3], '3 objectifs, 3 fiches et 3 réussites au plus, même si la fiche reçue en contient plus');
assert.equal(brief.normalizeBrief({ ...dirty, v: 2 }), null);
ok('L X-16 — résumé reçu nettoyé : texte libre jeté, bornes 8 semaines / 30 repères / 3 objectifs');

// L X-04 : fiche de suivi avec ou sans résumé, taille bornée, sauvegarde v10.91 lisible.
const baseCard = {
  kind: schema.FOLLOWUP_KIND, v: 1, code: 'KALI-7Q4M', day: DAY, ageBand: '7 à 9 ans',
  totals: { trials: 10, scored: 10, plus: 5, prompt: 3, minus: 2, activeDays: 4, lastDay: DAY },
  autonomy: 50, goals: [{ id: firstGoal, status: 'progress', pct: 50, count: 10 }], days: [{ day: DAY, trials: 10, autonomy: 50 }],
};
const withoutBrief = schema.normalizeFollowup(baseCard);
assert.equal('brief' in withoutBrief, false, 'fiche sans résumé reste identique');
const withBrief = schema.normalizeFollowup({ ...baseCard, brief: b });
assert.equal(withBrief.brief.v, 1);
assert.deepEqual(withBrief.brief.marks, b.marks);
const hugeCarnet = Array.from({ length: 600 }, (_, i) => ({
  id: `h${i}`, day: DAY, ts: Date.now() + i, tag: i % 2 ? 'moment_difficile' : 'ecole',
  note: 'x'.repeat(140), who: 'psy', updatedAt: i + 1,
}));
const bigBrief = brief.buildBrief({ day: weekday, carnet: hugeCarnet });
const bigCard = schema.normalizeFollowup({ ...baseCard, brief: bigBrief });
const bigText = JSON.stringify(bigCard);
// Le serveur compte des octets (une lettre arabe ou accentuée en vaut 2) et ajoute une espace après chaque « : » et « , ».
const bigOctets = Buffer.byteLength(bigText.replace(/[:,]/g, '$& '), 'utf8');
assert.ok(bigOctets < 65536, `fiche avec résumé sous 64 Ko (${bigOctets} octets)`);
assert.equal(bigText.includes('xxxx'), false);

const localBackupCarnet = [{ id: 'b1', day: DAY, ts: 1, tag: 'ecole', note: 'note locale', updatedAt: 1 }];
const incomingBackupCarnet = [{ id: 'b1', day: DAY, ts: 1, tag: 'ecole', note: 'note backup', updatedAt: 2 }, { id: 'b2', day: DAY, ts: 2, tag: 'repas', updatedAt: 2 }];
const mergedCarnetBackup = backup.mergeBackupSetting('carnetJour', localBackupCarnet, incomingBackupCarnet);
assert.equal(mergedCarnetBackup.length, 2);
assert.equal(mergedCarnetBackup.find((e) => e.id === 'b1').note, 'note backup');
const mergedFocusBackup = backup.mergeBackupSetting('focusGoals',
  [{ goalId: firstGoal, freq: '1_jour', place: 'maison', updatedAt: 1 }],
  [{ goalId: firstGoal, freq: '3_jour', place: 'ecole', updatedAt: 2 }, { goalId: secondGoal, freq: '1_jour', place: 'maison', updatedAt: 2 }]);
assert.equal(focus.activeFocus(mergedFocusBackup).length, 2);
assert.equal(focus.activeFocus(mergedFocusBackup).find((e) => e.goalId === firstGoal).freq, '3_jour');
const mergedPinnedBackup = backup.mergeBackupSetting('pinnedTips', [{ tipId: 'montrer', updatedAt: 1 }], [{ tipId: 'attendre', updatedAt: 2 }]);
assert.equal(focus.activePinned(mergedPinnedBackup).length, 2);
assert.deepEqual(backup.mergeBackupSetting('carnetJour', localBackupCarnet, undefined), carnet.normalizeCarnet(localBackupCarnet), 'sauvegarde v10.91 sans clé carnet garde le carnet local');
assert.equal(focus.activeFocus(backup.mergeBackupSetting('focusGoals', [{ goalId: firstGoal, freq: '1_jour', place: 'maison', updatedAt: 1 }], undefined)).length, 1);
const backupFile = await backup.buildBackupFile({
  cards: [],
  settings: { lang: 'fr', carnetJour: localBackupCarnet, focusGoals: [{ goalId: firstGoal, freq: '1_jour', place: 'maison', updatedAt: 1 }], pinnedTips: [{ tipId: 'montrer', updatedAt: 1 }] },
});
const backupText = await backupFile.text();
assert.ok(backupText.includes('note locale'), 'sauvegarde contient le carnet');
const restored = await backup.readBackup(new File([backupText], 'lot-x.json', { type: 'application/json' }));
assert.equal(restored.settings.carnetJour[0].note, 'note locale');
assert.equal(restored.settings.focusGoals.length, 1);
assert.equal(restored.settings.pinnedTips.length, 1);
const oldBackup = JSON.parse(backupText);
delete oldBackup.settings.carnetJour;
delete oldBackup.settings.focusGoals;
delete oldBackup.settings.pinnedTips;
const oldFile = await backup.readBackup(new File([JSON.stringify(oldBackup)], 'v1091.json', { type: 'application/json' }));
assert.equal('carnetJour' in oldFile.settings, false);
assert.deepEqual(backup.mergeBackupSetting('carnetJour', localBackupCarnet, oldFile.settings.carnetJour), carnet.normalizeCarnet(localBackupCarnet));
ok('L X-04 — fiche avec résumé sous 64 Ko, sauvegarde et restauration du carnet, v10.91 sans perte');

// L X-04/L X-14 : fusion de synchro sans perte par clé.
const syncCarnet = cloudSync.mergeSyncedSetting('carnetJour', localCarnet, remoteCarnet);
assert.equal(syncCarnet.find((e) => e.id === 'n1').note, 'note distante plus récente');
assert.equal(syncCarnet.find((e) => e.id === 'n3').deleted, true);
const syncFocus = cloudSync.mergeSyncedSetting('focusGoals',
  [{ goalId: firstGoal, freq: '1_jour', place: 'maison', updatedAt: 1 }],
  [{ goalId: firstGoal, freq: 'chaque_repas', place: 'ecole', updatedAt: 2 }]);
assert.equal(focus.activeFocus(syncFocus)[0].freq, 'chaque_repas');
const syncPinned = cloudSync.mergeSyncedSetting('pinnedTips', [{ tipId: 'montrer', updatedAt: 1 }], [{ tipId: 'attendre', updatedAt: 2 }]);
assert.equal(focus.activePinned(syncPinned).length, 2);
// Lot AL (A04-02) : ce test figeait l'erreur. Un réglage déjà choisi ici n'est plus remplacé par celui d'un paquet dont on ne sait pas l'âge.
assert.equal(cloudSync.mergeSyncedSetting('autreCle', 'local', 'distant'), 'local');
assert.equal(cloudSync.mergeSyncedSetting('autreCle', undefined, 'distant'), 'distant');
assert.equal(cloudSync.mergeSyncedSetting('autreCle', 'avant', 'distant', { base: { autreCle: 'avant' }, suivi: true }), 'distant', 'changé là-bas depuis la dernière synchro');
ok('L X-04/L X-14 — synchro : carnet, objectifs et fiches fusionnés par identifiant');

// L X-14 : envoi Espace Pro, refus « champ de fiche non autorisé » → un seul essai sans résumé.
const batch = [{ child_id: '00000000-0000-0000-0000-000000000001', day: DAY, snapshot: { ...baseCard, brief: b } }];
const calls = [];
const logs = [];
const refusal = new Error('requête refusée');
refusal.serverMessage = 'champ de fiche non autorisé';
const fakeRpc = async (name, args) => {
  calls.push(JSON.parse(JSON.stringify(args.p_items)));
  if (calls.length === 1) throw refusal;
  return 1;
};
const sent = await pro.pushFollowupBatch(batch, { call: fakeRpc, onLog: (event) => logs.push(event) });
assert.equal(sent, 1);
assert.equal(calls.length, 2, 'un seul nouvel essai');
assert.ok(calls[0][0].snapshot.brief, 'premier envoi avec résumé');
assert.equal('brief' in calls[1][0].snapshot, false, 'second envoi sans résumé');
assert.ok(batch[0].snapshot.brief, 'lot d’origine non modifié');
assert.deepEqual(logs, ['lot_x_pro_brief_refuse']);
assert.equal(pro.isBriefRefusal(refusal), true);
assert.equal(pro.isBriefRefusal(new Error('autre erreur')), false);
let retries = 0;
await assert.rejects(() => pro.pushFollowupBatch(batch, {
  call: async () => { retries += 1; const e = new Error('serveur indisponible'); e.serverMessage = ''; throw e; },
}), /serveur indisponible/);
assert.equal(retries, 1, 'autre erreur : aucun nouvel essai');
const noBriefBatch = [{ child_id: '00000000-0000-0000-0000-000000000001', day: DAY, snapshot: baseCard }];
let refusedCalls = 0;
await assert.rejects(() => pro.pushFollowupBatch(noBriefBatch, {
  call: async () => { refusedCalls += 1; throw refusal; },
}), /requête refusée/);
assert.equal(refusedCalls, 1, 'sans résumé : refus transmis sans nouvel essai');
let okCalls = 0;
assert.equal(await pro.pushFollowupBatch(noBriefBatch, { call: async () => { okCalls += 1; return 1; } }), 1);
assert.equal(okCalls, 1);
ok('L X-14 — Espace Pro : refus du résumé, un nouvel essai sans résumé, événement journalisé');

// L X-14 : SQL écrit pour plus tard, 'brief' ajouté seulement dans v_allowed, jamais exécuté ici.
const sql = read('supabase/migrations/20261219090000_lot_x_fiche_resume.sql');
assert.match(sql, /v_allowed text\[\] := array\[[\s\S]*'atec', 'brief'[\s\S]*\];/);
assert.match(sql, /À exécuter par Aziz uniquement/);
assert.doesNotMatch(sql, /drop\s+table|disable\s+row\s+level|grant\s+/i);
assert.equal((sql.match(/'brief'/g) || []).length, 1);
// « Aucun autre changement » : la fonction entière est comparée à celle de l'Espace Pro.
const fonctionDe = (texte) => {
  const debut = texte.indexOf('create or replace function public.kalimati_pro_followup_put_many');
  assert.ok(debut >= 0, 'fonction kalimati_pro_followup_put_many trouvée');
  return texte.slice(debut, texte.indexOf('$$;', debut) + 3).replace(/\r\n/g, '\n');
};
assert.equal(fonctionDe(sql).replace(", 'brief'", ''), fonctionDe(read('supabase/migrations/20261205090000_lot_pro_backend.sql')), 'fonction recopiée à l’identique, « brief » en plus');
ok('L X-14 — SQL Lot X : seul « brief » ajouté à v_allowed, aucun autre changement');

// L X-05 : cotation détaillée, 6 choix exacts, un toucher = un essai, parent garde le défaut simple.
const abaSource = read('modules/aba.js');
const detailBlock = abaSource.slice(abaSource.indexOf('export const DETAIL_RATING'), abaSource.indexOf('export const defaultRatingDetail'));
const expectedRatings = ['✅ Seul', '🗣️ Aide verbale', '👋 Aide gestuelle', '✋ Aide partielle', '🤲 Aide physique', '🌱 Pas encore'];
for (const label of expectedRatings) assert.ok(abaSource.includes(label), `cotation détaillée : ${label}`);
for (const pair of ["id: 'seul'", "result: 'plus', prompt: null", "prompt: 'verbal'", "prompt: 'gestuel'", "prompt: 'partiel'", "prompt: 'physique'", "id: 'pas_encore'", "result: 'minus'"]) {
  assert.ok(detailBlock.includes(pair), `cotation détaillée : ${pair}`);
}
assert.match(abaSource, /readUsageProfile\(\) !== 'parent'/);
assert.equal(abaSource.match(/rating-row rating-detail-row/g)?.length, 1, 'une seule rangée détaillée');
assert.match(abaSource, /rowsBox\.replaceChildren\(wanted\)/, 'une seule rangée active à la fois');
assert.match(abaSource, /helpFix/);
assert.match(abaSource, /n1-fix-plus/);
assert.ok(read('modules/aba.js').split('\n').length < 800);
ok('L X-05 — cotation détaillée : 6 boutons, un toucher = un essai, défaut pro, correction Lot O conservée');

// L X-06/L X-07 : barres d'aide empilées 8 semaines et repères lisibles.
const reportSource = read('modules/goal-report.js');
assert.match(reportSource, /goal-help-bars/);
assert.match(reportSource, /goal-help-legend/);
assert.match(reportSource, /helpWeeksFor/);
assert.match(reportSource, /promptTrend/);
const chartSource = read('modules/goal-charts.js');
assert.match(chartSource, /goal-carnet-marks/);
assert.match(chartSource, /goal-switch-marks/);
ok('L X-06/L X-07 — barres d’aide empilées, légende écrite, repères distincts sur les graphiques');

// L X-17 : quatre langues complètes, repli français, aucune formulation interdite.
const tables = { CARNET_TEXT: carnetText.CARNET_TEXT, BRIEF_TEXT: briefText.BRIEF_TEXT };
for (const [name, table] of Object.entries(tables)) {
  for (const [key, row] of Object.entries(table)) {
    for (const variant of ['fr', 'dr', 'dr-ar', 'ar']) {
      assert.ok(typeof row[variant] === 'string' && row[variant].trim(), `${name}.${key}.${variant} non vide`);
    }
    assert.equal(/[؀-ۿ]/.test(row.dr), false, `${name}.${key}.dr : darija latine en lettres latines`);
    assert.match(row.dr, /[A-Za-z]/, `${name}.${key}.dr : darija latine lisible`);
  }
}
for (const tip of tips.TIPS) {
  assert.equal(/[؀-ۿ]/.test(tip.title.dr), false, `tip ${tip.id} : titre darija latine`);
  assert.equal(/[؀-ۿ]/.test(tip.example.dr), false, `tip ${tip.id} : exemple darija latine`);
  for (const point of tip.points.dr) assert.equal(/[؀-ۿ]/.test(point), false, `tip ${tip.id} : point darija latine`);
}
// Aucune lettre latine dans les textes darija arabe et arabe, sauf jetons autorisés.
const allowedLatin = /\{[^}]*\}|\b(?:ABC|CSV|PDF|A4|KALI)\b/g;
const assertNoLatin = (label, value) => {
  assert.equal(typeof value, 'string', `${label} : texte attendu`);
  assert.equal(/[A-Za-z]/.test(value.replace(allowedLatin, '')), false, `${label} : lettre latine interdite (${value})`);
};
for (const tip of tips.TIPS) {
  for (const variant of ['dr-ar', 'ar']) {
    assertNoLatin(`tip ${tip.id}.title.${variant}`, tip.title[variant]);
    assertNoLatin(`tip ${tip.id}.example.${variant}`, tip.example[variant]);
    tip.points[variant].forEach((point, i) => assertNoLatin(`tip ${tip.id}.points.${variant}[${i}]`, point));
  }
}
for (const [name, table] of Object.entries(tables)) {
  for (const [key, row] of Object.entries(table)) {
    assertNoLatin(`${name}.${key}.dr-ar`, row['dr-ar']);
    assertNoLatin(`${name}.${key}.ar`, row.ar);
  }
}
assert.equal(i18nBase.variantFor('dr', 'latin'), 'dr');
assert.equal(i18nBase.variantFor('dr', 'arabe'), 'dr-ar');
assert.equal(i18nBase.variantFor('ar'), 'ar');
assert.equal(i18nBase.variantFor('fr'), 'fr');
assert.equal(i18nBase.formatVars('Régularité : {n} jours', { n: 4 }), 'Régularité : 4 jours');
const partialT = i18nBase.makeText({ hello: { fr: 'Bonjour', dr: 'Salam' } }, 'test');
assert.equal(partialT('hello', 'ar'), 'Bonjour', 'traduction manquante : repli français');
assert.equal(partialT('inconnue', 'fr'), 'inconnue', 'clé absente : nom de clé, jamais vide');
const allLotXText = JSON.stringify(tables) + JSON.stringify(tips.TIPS);
assert.equal(/\blwld\b/i.test(allLotXText), false, 'jamais « lwld »');
assert.equal(/الولد/.test(allLotXText), false, 'jamais « الولد » seul');
assert.equal(/بّا/.test(allLotXText), false, 'darija arabe : « أب », jamais « بّا »');
assert.ok(carnetText.CARNET_TEXT.abcLink.dr && carnetText.CARNET_TEXT.abcLink['dr-ar']);

const forbidden = ['dia' + 'gnostic', 'dép' + 'istage', 'soi' + 'gne', 'thé' + 'rapie', 'traite' + 'ment', 'pati' + 'ent', 'pres' + 'crire', 'obser' + 'vance', 'régres' + 'sion', 'é' + 'chec', 'cri' + 'se'];
const newRuntimeFiles = [
  'modules/carnet.js', 'modules/carnet-ui.js', 'modules/carnet-i18n.js',
  'modules/brief-data.js', 'modules/brief-view.js', 'modules/brief-i18n.js',
  'modules/focus-goals.js', 'modules/focus-goals-ui.js', 'modules/tips-cards.js',
  'modules/plan-file.js', 'modules/cabinet-plan.js', 'modules/cabinet-plan-picker.js', 'modules/plan-draft.js', 'modules/lot-x-i18n.js',
  'css/lot-x-carnet.css', 'css/lot-x-resume.css', 'css/lot-x-periode.css',
];
for (const file of newRuntimeFiles) {
  const text = read(file);
  for (const word of forbidden) {
    // « \b » ne marche pas devant une lettre accentuée : « échec » n'était jamais cherché.
    assert.equal(new RegExp(`(?<!\\p{L})${word}`, 'iu').test(text), false, `${file} ne doit pas contenir « ${word} »`);
  }
  assert.equal(text.split('\n').length < 800, true, `${file} fait moins de 800 lignes`);
}
assert.equal(/\bred\b/i.test(read('css/lot-x-carnet.css') + read('css/lot-x-resume.css') + read('css/lot-x-periode.css')), false, 'aucun rouge dans les nouveaux styles');
for (const css of ['carnet', 'resume', 'periode']) assert.doesNotMatch(read(`css/lot-x-${css}.css`), /text-align:\s*(left|right)/, `${css} : pas de gauche/droite en dur`);
ok('L X-17 — textes fr / darija latine / darija arabe / arabe complets, repli français, mots interdits absents');

// L X-18 : branchements, précache, version, feuille de style, app.js sous 700 lignes.
const sw = read('sw.js');
for (const file of newRuntimeFiles) {
  const rel = `./${file}`;
  assert.ok(sw.includes(`'${rel}'`), `${rel} dans le précache`);
}
const indexHtml = read('index.html');
for (const css of ['css/lot-x-carnet.css', 'css/lot-x-resume.css', 'css/lot-x-periode.css']) {
  assert.ok(indexHtml.includes(css), `${css} chargé dans index.html`);
}
assert.ok(indexHtml.includes('v11.06'));
const version = await load('modules/version.js');
assert.equal(version.APP_VERSION, 'v11.06');
assert.match(read('sw.js'), /CACHE_VERSION = 'v11-06'/);
assert.ok(read('app.js').split('\n').length < 700, 'app.js sous 700 lignes');
assert.ok(read('modules/dashboard.js').split('\n').length <= 800);
assert.ok(read('modules/cabinet.js').split('\n').length <= 800);
assert.match(read('modules/views-home.js'), /periodHomeCard/);
assert.match(read('modules/parent-hub.js'), /openCarnetScreen/);
assert.match(read('modules/parent-hub.js'), /planImportBox/);
assert.match(read('modules/cabinet.js'), /planPanel\(/);
assert.match(read('modules/cabinet-plan-picker.js'), /import \{ sendPlanButton \} from '\.\/cabinet-plan\.js'/);
assert.match(read('modules/cabinet-plan-picker.js'), /sendPlanButton\(\{/);
assert.match(read('modules/cabinet-patient.js'), /briefSummaryCard/);
assert.match(read('modules/profile-data.js'), /dest_resume/);
const packageJson = JSON.parse(read('package.json'));
assert.ok(packageJson.scripts.test.includes('tools/test-lot-x.mjs'));
ok(`L X-18 — fichiers branchés, précachés, version ${version.APP_VERSION} alignée, app.js sous 700 lignes`);

console.log('✅ Lot X : carnet, cotation détaillée, résumé 60 secondes, période et fiches vérifiés.');
