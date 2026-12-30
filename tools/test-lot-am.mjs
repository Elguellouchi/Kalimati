#!/usr/bin/env node
/**
 * Lot AM (v11.09) : Espace Psy, Espace orthophoniste, et le partage par une fiche pseudonymisée (un seul code KALI par enfant).
 * Les nombres attendus sont comptés à la main sur un petit enfant inventé. Aucun écran ici : ils sont ouverts dans tools/e2e/lot-am-espaces.spec.mjs.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
const lire = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const ok = (texte) => console.log(`✅ ${texte}`);

const D = await mod('modules/fiche-detail.js');
const P = await mod('modules/plan-pro.js');
const S = await mod('modules/followup-schema.js');
const F = await mod('modules/pro-fiches.js');
const PF = await mod('modules/plan-file.js');
const PD = await mod('modules/plan-draft.js');
const ABC = await mod('modules/ex-abc.js');
const { motsDeLaFiche, lirePourQui } = await mod('modules/fiche-famille.js');
const { chargerMotsConnus, nomDuMot } = await mod('modules/mots-connus.js');
const { noterMarche } = await mod('modules/cabinet-echelle.js');
const { separerDossier } = await mod('modules/meme-enfant.js');
const { SECTIONS: _s, GOALS } = await mod('modules/goals.js');

const JOUR = '2026-12-24';
const il = (n) => D.decaler(JOUR, -n);
const ts = (jour, heure) => new Date(`${jour}T${String(heure).padStart(2, '0')}:20:00`).getTime();

// ---------- 1. Les listes sont celles des écrans de la famille ----------
{
  const ids = (liste) => liste.map((item) => item.id);
  assert.deepEqual([...D.COMPORTEMENTS].sort(), ids(ABC.BEHAVIORS).sort());
  assert.deepEqual([...D.AVANT].sort(), ids(ABC.ANTECEDENTS).sort());
  assert.deepEqual([...D.APRES].sort(), ids(ABC.CONSEQUENCES).sort());
  assert.deepEqual([...D.CONTEXTES].sort(), ids(ABC.SETTING_EVENTS).sort());
  assert.deepEqual([...D.REMPLACEMENTS].sort(), ids(ABC.REPLACEMENTS).filter((id) => id !== 'none').sort());
  assert.deepEqual(D.LECTURES, ids(ABC.FUNCTIONS_SEAT));
  const ortho = lire('modules/ex-ortho.js') + lire('modules/ortho-sons.js'); // 11.11 : les sons ont leur propre fichier
  for (const id of D.SITUATIONS) assert.ok(new RegExp(`id: '${id}'`).test(ortho), `situation ${id}`);
  for (const son of D.SONS) assert.ok(ortho.includes(son) || lire('modules/ortho-mots-arabe.js').includes(son), `son ${son}`);
  ok('L AM-01 — comportements, situations et sons : les mêmes listes que le journal ABC et l’atelier Orthophonie');
}

// ---------- 2. Espace Psy : compté à la main ----------
const abcLogs = [
  { day: il(0), ts: ts(il(0), 8), behavior: 'scream', antecedents: ['demand', 'demand', 'inconnu'], consequences: ['escape_given'], setting: ['fatigue'], intensity: 2, durationSec: 60, replacement: 'help', fn: 'E', place: 'home', note: 'SECRETNOTE' },
  { day: il(3), ts: ts(il(3), 13), behavior: 'scream', antecedents: ['demand'], consequences: [], setting: [], intensity: 3, durationSec: 0, replacement: 'none', fn: null, place: 'school' },
  { day: il(27), ts: ts(il(27), 19), behavior: 'throw', antecedents: ['denied'], consequences: ['redirect'], setting: ['noise'], intensity: 1, durationSec: 30, replacement: null, fn: 'T', place: 'home' },
  { day: il(28), ts: ts(il(28), 10), behavior: 'scream', antecedents: ['waiting'], consequences: [], setting: [], intensity: 1, durationSec: 10, replacement: 'break' },
  { day: il(55), ts: ts(il(55), 10), behavior: 'elope', antecedents: [], consequences: [], setting: [], intensity: 4, durationSec: 5 },
  { day: il(56), ts: ts(il(56), 10), behavior: 'elope' }, // hors des deux périodes
  { day: D.decaler(JOUR, 1), ts: ts(JOUR, 10), behavior: 'elope' }, // date du futur : jamais comptée
];
const carnet = [
  { id: 'a', day: il(1), ts: 1, tag: 'sommeil_dur', who: 'parents', updatedAt: 1, note: 'SECRETCARNET' },
  { id: 'b', day: il(30), ts: 1, tag: 'sommeil_dur', who: 'parents', updatedAt: 1 },
  { id: 'c', day: il(2), ts: 1, tag: 'moment_difficile', who: 'parents', updatedAt: 1 },
];
{
  const d = D.detailPsy({ abcLogs, carnet, plan: { day: il(5) }, reponses: { [il(6)]: 'oui', [il(5)]: 'oui', [il(2)]: 'peu', [il(1)]: 'non', [JOUR]: 'peut-être' }, day: JOUR });
  assert.deepEqual(d.maintenant, { n: 3, jours: 3, remplace: 1, dits: 2, carnet: 1, nuits: 1, sante: 0 });
  assert.deepEqual(d.avant, { n: 2, jours: 2, remplace: 1, dits: 1, carnet: 0, nuits: 1, sante: 0 });
  const cris = d.comportements.find((row) => row.id === 'scream');
  assert.deepEqual([cris.n, cris.avantN, cris.duree, cris.durees], [2, 1, 60, 1], 'une durée à zéro n’est pas une durée');
  assert.deepEqual(cris.force, [0, 1, 1, 0]);
  assert.deepEqual(cris.juste, { demand: 2 }, 'une cause notée deux fois dans la même note compte une fois ; une cause inconnue est écartée');
  assert.deepEqual([cris.apres, cris.contexte, cris.remplace, cris.famille], [{ escape_given: 1 }, { fatigue: 1 }, { help: 1 }, { E: 1 }]);
  assert.equal(d.comportements[0].id, 'scream', 'le plus noté d’abord');
  assert.deepEqual(d.moments, { morning: 1, noon: 1, evening: 1 });
  assert.deepEqual(d.lieux, { home: 2, school: 1 });
  assert.deepEqual(d.plan, { depuis: il(5), oui: 1, peu: 1, non: 1 }, 'les réponses d’avant ce plan et les réponses inconnues ne comptent pas');
  assert.equal(d.semaines.length, 8);
  assert.equal(d.semaines.reduce((n, row) => n + row.n, 0), abcLogs.filter((log) => log.day <= JOUR && log.day >= '2026-11-02').length);
  assert.deepEqual([D.comparer(10, 14), D.comparer(14, 10), D.comparer(10, 11), D.comparer(2, 1), D.comparer(3, null)], ['moins', 'plus', 'autant', 'peu', 'inconnu']);
  ok('L AM-02 — Espace Psy : 28 jours, 28 jours d’avant, durées, forces, moments, lieux et réponses au plan comptés juste');
}

// ---------- 3. Espace orthophoniste : compté à la main ----------
const { LEXIQUE } = await mod('modules/lexique-data.js');
const { defaultCards } = await mod('data.js');
const carteFamille = { id: 'perso-1', fr: 'Zouzoubidule', dr: 'x', categoryId: 'famille', emoji: '🧸', isCustom: true };
const eau = defaultCards().find((card) => card.id === 'c-boire-eau');
const renommee = { ...defaultCards().find((card) => card.id === 'c-manger-pain'), fr: 'Pizzadedomi' };
const cartes = [...defaultCards().filter((card) => card.id !== 'c-manger-pain'), renommee, carteFamille];
const mots = motsDeLaFiche(cartes, LEXIQUE.words);
// Une carte supprimée par la famille : ses anciens messages gardent leur fonction (« Encore » reste une demande).
{
  const avec = motsDeLaFiche(defaultCards(), LEXIQUE.words); const sans = motsDeLaFiche([], LEXIQUE.words);
  for (const { id } of defaultCards()) assert.equal(sans.get(id)?.fonction, avec.get(id)?.fonction, `fonction de ${id} sans sa carte`);
  assert.equal(sans.get('c-base-encore').fonction, 'demande'); assert.equal(sans.get('c-base-non').fonction, 'refus');
}
let rang = 0;
const dit = (jour, wordIds, source = 'enfant') => ({ id: `u-${1700000000000 + rang}-0000000${(rang += 1) % 10}`, ts: ts(jour, 9), day: jour, wordIds, source, mode: wordIds.length > 1 ? 'phrase' : 'carte', lang: 'fr', page: 'base:favoris', session: null });
const entrees = [
  dit(il(0), ['c-boire-eau']), dit(il(0), ['w-boire-eau']), dit(il(0), ['c-base-je-veux', 'c-boire-eau']), dit(il(1), ['c-base-encore'], 'modele'), dit(il(1), ['perso-1']), dit(il(2), ['c-manger-pain']),
  dit(il(40), ['c-boire-eau']), dit(il(41), ['c-base-non']),
  dit(il(60), ['c-base-non']), // 11.11 : la famille notait déjà avant les deux périodes ; sans cela, rien n'est comparé
];
const orthoLogs = [
  { day: il(1), protocol: 'dttc', phoneme: '/m/', position: 'debut', result: 'exact' }, { day: il(1), protocol: 'dttc', phoneme: '/m/', position: 'debut', result: 'fail' },
  { day: il(50), protocol: 'dttc', phoneme: '/m/', result: 'approx' }, { day: il(60), protocol: 'dttc', phoneme: '/m/', position: 'fin', result: 'exact' },
  { day: il(2), protocol: 'pragmatic', fn: 'mand', spontaneous: true }, { day: il(2), protocol: 'pragmatic', fn: 'mand', spontaneous: false }, { day: il(2), protocol: 'dttc', phoneme: '/x/', result: 'exact' },
];
{
  const d = D.detailOrtho({ entrees, orthoLogs, mots, langue: 'fr', day: JOUR });
  assert.deepEqual(d.maintenant, { jours: 3, enfant: 5, adulte: 1, mots: 4 }, 'un même mot sous deux numéros (c-, w-) est un seul mot');
  assert.deepEqual(d.avant, { jours: 2, enfant: 2, adulte: 0, mots: 2 });
  assert.deepEqual(d.mots.top, [{ id: 'c-boire-eau', n: 3 }, { id: 'c-base-je-veux', n: 1 }]);
  assert.equal(d.mots.famille, 2, 'une carte ajoutée et une carte renommée par la famille : comptées, jamais nommées');
  assert.equal(d.mots.nouveaux, 3);
  assert.deepEqual(d.phrases, { n: 1, moyenne: 2, max: 2 });
  assert.deepEqual(d.situations, { mand: { seul: 1, aide: 1 } });
  assert.deepEqual(d.sons, [{ son: '/m/', place: 'debut', exact: 1, approx: 0, prompt: 0, fail: 1 }, { son: '/m/', place: 'mot', exact: 0, approx: 1, prompt: 0, fail: 0 }]);
  assert.equal(D.detailOrtho({ entrees, mots, avecMots: false, day: JOUR }).mots.top.length, 0, 'la famille a retiré la liste des mots');
  assert.equal(D.detailOrtho({ entrees: entrees.slice(0, 6), mots, day: JOUR }).mots.nouveaux, null, 'sans rien avant, « nouveau » n’a pas de sens');
  assert.equal(D.detailOrtho({ entrees, mots, journal: false, day: JOUR }).journal, false);
  assert.equal(mots.get('c-boire-eau').famille, false); assert.ok(eau);
  ok('L AM-03 — Espace orthophoniste : messages, mots, phrases, situations et sons comptés juste ; un mot de la famille n’est jamais nommé');
}

// ---------- 4. La fiche : rien de privé ne sort, rien d'inconnu n'entre ----------
const ficheDe = (detail = {}) => S.normalizeFollowup({
  kind: S.FOLLOWUP_KIND, v: 1, code: 'KALI-ABCD', day: JOUR, ageBand: '4 à 6 ans', totals: { trials: 3, scored: 3, plus: 2, prompt: 1, minus: 0, activeDays: 1, lastDay: JOUR }, autonomy: 67,
  goals: [], days: [], intervenants: [], environments: [], prompts: {}, routines: {}, abc: { total: 5, last30: 3, detail: detail.psy }, ortho: { total: 7, last30: 5, mlu: null, detail: detail.ortho }, atec: null,
});
const psy = D.detailPsy({ abcLogs, carnet, day: JOUR });
const ortho = D.detailOrtho({ entrees, orthoLogs, mots, langue: 'fr', day: JOUR });
{
  const fiche = ficheDe({ psy, ortho });
  const texte = JSON.stringify(fiche);
  for (const interdit of ['SECRET', 'Zouzou', 'zouzou', 'Pizza', 'perso-1', String(ts(il(0), 8)), String(ts(il(0), 9)), 'famille:']) assert.ok(!texte.includes(interdit), `« ${interdit} » ne doit pas être dans la fiche`);
  assert.deepEqual(fiche.abc.detail, psy, 'relire ne change rien');
  assert.deepEqual(fiche.ortho.detail, ortho);
  assert.deepEqual(Object.keys(ficheDe()).sort(), Object.keys(fiche).sort(), 'aucune nouvelle clé au premier niveau : le serveur n’a rien à apprendre');
  assert.ok(!('detail' in ficheDe().abc) && !('detail' in ficheDe().ortho), 'sans choix de la famille, la fiche reste celle d’avant');
  const piege = ficheDe({
    psy: { ...psy, note: 'texte', comportements: [{ id: '<img onerror=1>', n: 4 }, { id: 'scream', n: '1e999', force: 'x', juste: { __proto__: 1, demand: -4, autre: 9 }, nom: 'X' }], semaines: [{ week: 'x', n: 2 }], moments: { minuit: 4 } },
    ortho: { ...ortho, langue: 'klingon', mots: { top: [{ id: 'prénom', n: 3 }, { id: 'c-boire-eau', n: 2 }], famille: -1 }, sons: [{ son: '/x/', place: 'debut', exact: 1 }], mesures: [{ day: '2026-02-31', type: 'baseline' }] },
  });
  assert.equal(JSON.stringify(piege).includes('img'), false);
  assert.equal(piege.abc.detail.note, undefined);
  assert.deepEqual(piege.abc.detail.semaines, []); assert.deepEqual(piege.abc.detail.moments, {});
  assert.deepEqual([piege.ortho.detail.langue, piege.ortho.detail.mots.top, piege.ortho.detail.sons, piege.ortho.detail.mesures], [null, [{ id: 'c-boire-eau', n: 2 }], [], []]);
  assert.equal(D.lireDetailPsy({ v: 2 }), null, 'un détail d’une version plus récente est ignoré, pas mal lu');
  ok('L AM-04 — la fiche : ni note écrite, ni heure, ni mot de la famille ; un champ ou un mot inconnu est écarté ; même premier niveau qu’avant');
}
{ // Fiche la plus lourde possible : elle doit rester sous la limite du serveur (64 Ko).
  const plein = (cles) => Object.fromEntries(cles.map((cle) => [cle, 99999]));
  const lourde = ficheDe({
    psy: { v: 1, semaines: psy.semaines.map((row) => ({ ...row, n: 99999, remplace: 99999, par: plein(D.COMPORTEMENTS) })), maintenant: {}, avant: {}, moments: plein(D.MOMENTS), lieux: plein(D.LIEUX), plan: { depuis: JOUR, oui: 400, peu: 400, non: 400 },
      comportements: D.COMPORTEMENTS.map((id) => ({ id, n: 99999, avantN: 99999, duree: 86400, durees: 99999, force: [99999, 99999, 99999, 99999], juste: plein(D.AVANT), apres: plein(D.APRES), contexte: plein(D.CONTEXTES), remplace: plein(D.REMPLACEMENTS), famille: plein(D.LECTURES) })) },
    ortho: { ...ortho, sons: D.SONS.flatMap((son) => D.PLACES_SON.map((place) => ({ son, place, ...plein(D.RESULTATS_SON) }))), mots: { famille: 9999, nouveaux: 9999, top: [...mots].filter(([id, m]) => !m.famille && /^c-/.test(id)).slice(0, 12).map(([id]) => ({ id, n: 99999 })) }, mesures: Array.from({ length: 20 }, () => ({ day: JOUR, type: 'intervention', lieu: 'cabinet', activite: 'jeu_libre', secondes: 7200, enfant: 99999, adulte: 99999, mots: 999 })) },
  });
  assert.equal(lourde.ortho.detail.sons.length, 40); assert.equal(lourde.ortho.detail.mesures.length, 8);
  const poids = Buffer.byteLength(JSON.stringify(F.snapshotOfCard(lourde)));
  assert.ok(poids < 24000, `détail le plus lourd : ${poids} octets`);
  ok(`L AM-05 — détail le plus lourd possible : ${poids} octets, loin de la limite de 65 536`);
}

// ---------- 5. Deux métiers, un seul dossier ----------
{
  const [pourPsy, pourOrtho] = [ficheDe({ psy }), ficheDe({ ortho })];
  let record = F.mergeSnapshotIntoRecord({ code: 'KALI-ABCD', snapshots: [], pro: { lectures: { scream: { fonction: 'E' } } } }, pourPsy);
  record = F.mergeSnapshotIntoRecord(record, pourOrtho);
  assert.equal(record.snapshots.length, 1);
  assert.deepEqual([record.snapshots[0].abc.detail, record.snapshots[0].ortho.detail], [psy, ortho], 'le même jour, la deuxième fiche n’efface pas la première');
  const demain = { ...pourOrtho, day: D.decaler(JOUR, 1) };
  const deux = { snapshots: [pourPsy, { ...demain, day: JOUR }].map((card, i) => ({ ...card, day: i ? '2026-12-23' : '2026-12-20' })) };
  assert.equal(S.cardDeLEspace(deux, 'psy').day, '2026-12-20'); assert.equal(S.cardDeLEspace(deux, 'ortho').day, '2026-12-23');
  assert.equal(S.cardDeLEspace({ snapshots: [ficheDe()] }, 'psy'), null);
  assert.deepEqual(record.pro, { lectures: { scream: { fonction: 'E' } } }, 'les notes du professionnel restent dans le dossier');
  assert.ok(!JSON.stringify(F.snapshotOfCard({ ...record.snapshots[0], pro: record.pro })).includes('lectures'), 'et ne partent jamais avec une fiche');
  const rangement = new Map([['KALI-ABCD', record]]);
  const separe = await separerDossier({ getAllFollowups: async () => [...rangement.values()], putFollowup: async (un) => rangement.set(un.code, un), deleteFollowup: async (code) => rangement.delete(code) }, 'KALI-ABCD');
  assert.deepEqual(separe.pro, record.pro, 'changer de code garde les notes');
  const pro = [['2026-12-01', 0], ['2026-12-08', 1], ['2026-12-08', 2]].reduce((avant, [day, niveau]) => noterMarche(avant, 'D.1', niveau, day), record.pro);
  assert.deepEqual(pro.echelles['D.1'], [{ day: '2026-12-01', niveau: 0 }, { day: '2026-12-08', niveau: 2 }], 'une marche par jour, la dernière');
  assert.deepEqual(pro.lectures, record.pro.lectures);
  assert.deepEqual([lirePourQui('psy'), lirePourQui('ortho'), lirePourQui('deux'), lirePourQui('autre')], ['psy', 'ortho', 'deux', null]);
  ok('L AM-06 — un seul code et un seul dossier par enfant ; les notes du professionnel restent sur son appareil');
}

// ---------- 6. Le plan de retour ----------
const focus = [{ goalId: GOALS[0].id, freq: 'jour1', place: 'maison', since: JOUR, updatedAt: 5 }].map((item) => item);
const { FOCUS_FREQ, FOCUS_PLACE } = await mod('modules/focus-goals.js');
focus[0].freq = FOCUS_FREQ[0]; focus[0].place = FOCUS_PLACE[0];
{
  const sans = PF.buildPlan({ focus, pinned: [], day: JOUR, par: 'psy', pro: { message: 'inconnu', avant: [] } });
  assert.deepEqual(Object.keys(sans), ['kind', 'v', 'day', 'focus', 'pinned']); assert.equal(sans.v, 1, 'sans ajout, un téléphone pas encore à jour lit toujours le plan');
  const plan = PF.buildPlan({ focus, pinned: [], day: JOUR, par: 'psy', pro: { message: 'break', avant: ['choix', 'bruit', 'corps'], apres: ['rester', 'x'], observer: 'scream', revoir: '2027-01-21', mots: ['c-boire-eau'], texte: 'libre' } });
  assert.deepEqual([plan.v, plan.par, plan.pro], [2, 'psy', { message: 'break', avant: ['choix', 'bruit'], apres: ['rester'], observer: 'scream', revoir: '2027-01-21' }]);
  assert.deepEqual(PF.readPlan(JSON.stringify(plan)), plan);
  assert.throws(() => PF.readPlan({ ...plan, pro: { ...plan.pro, texte: 'libre' } }), /Champ inconnu/);
  assert.throws(() => PF.readPlan({ ...plan, par: 'voisin' }), /professionnel/);
  assert.throws(() => PF.readPlan({ ...plan, v: 3, nouveau: 1 }), /Version de plan/, 'un plan plus récent dit de mettre à jour');
  assert.throws(() => PF.readPlan({ ...sans, pro: {} }), /Champ inconnu/);
  const exo = PF.buildPlan({ day: JOUR, par: 'ortho', pro: { mots: ['c-boire-eau', 'c-base-encore', 'c-boire-eau', 'perso-1', '<b>'], son: { son: '/m/', place: 'debut', fois: 9, min: 7 } } });
  assert.deepEqual(exo.pro, { mots: ['c-boire-eau', 'c-base-encore'], son: { son: '/m/', place: 'debut', fois: 3, min: 5 } });
  const autres = [{ goalId: GOALS[1].id, freq: focus[0].freq, place: focus[0].place, since: JOUR, updatedAt: 3 }, { goalId: GOALS[2].id, freq: focus[0].freq, place: focus[0].place, since: JOUR, updatedAt: 3 }];
  const actifs = (r) => r.focus.filter((item) => !item.deleted).map((item) => item.goalId).sort();
  assert.deepEqual(actifs(PF.applyPlanLists(autres, [], plan, { ts: 10 })), [GOALS[0].id], 'comme avant : le plan remplace');
  assert.deepEqual(actifs(PF.applyPlanLists(autres, [], plan, { ts: 10, garder: { focus: [GOALS[1].id], pinned: [] } })), [GOALS[0].id, GOALS[1].id].sort(), 'les objectifs de l’autre professionnel restent');
  assert.deepEqual(actifs(PF.applyPlanLists(autres, [], plan, { ts: 10, garder: 'tout' })), [GOALS[0].id, GOALS[1].id, GOALS[2].id].sort());
  const brouillons = PD.setDraft({}, 'KALI-ABCD', { focus, pinned: [], pro: { psy: plan.pro, ortho: exo.pro } }, 7);
  assert.deepEqual(PD.draftFor(brouillons, 'KALI-ABCD').pro, { psy: plan.pro, ortho: exo.pro });
  assert.ok(!('pro' in PD.draftFor(PD.setDraft({}, 'KALI-ABCD', { focus, pinned: [] }, 7), 'KALI-ABCD')), 'un ancien brouillon ne change pas');
  ok('L AM-07 — le plan : version 1 sans ajout, version 2 avec ; listes fermées ; le plan d’un métier n’enlève pas les objectifs de l’autre');
}
{
  const plans = P.normalizePlansPro({ psy: { day: JOUR, focus: ['D.1'], pinned: [], pro: { observer: 'throw' } }, ortho: { day: '31/12', pro: {} }, voisin: { day: JOUR } });
  assert.deepEqual(Object.keys(plans), ['psy']); assert.equal(P.finObservation(plans.psy), D.decaler(JOUR, 14));
  let r = P.garderReponse({}, 'psy', JOUR, 'oui'); r = P.garderReponse(r, 'psy', JOUR, 'peu'); r = P.garderReponse(r, 'ortho', JOUR, 'oui'); r = P.garderReponse(r, 'psy', JOUR, 'jamais');
  assert.deepEqual(r, { psy: { [JOUR]: 'peu' }, ortho: { [JOUR]: 'oui' } });
  for (const [cle, ligne] of Object.entries(P.PLAN_PRO_TEXT)) {
    assert.deepEqual(Object.keys(ligne), ['fr', 'dr', 'dr-ar', 'ar'], cle);
    for (const langue of ['dr-ar', 'ar']) assert.ok(!/[A-Za-zÀ-ÿ]/.test(ligne[langue].replace(/\{\w+\}/g, '')), `${cle} (${langue}) : lettres latines`);
    const trous = (t) => [...t.matchAll(/\{\w+\}/g)].map(String).sort().join();
    for (const langue of ['dr', 'dr-ar', 'ar']) assert.equal(trous(ligne[langue]), trous(ligne.fr), `${cle} (${langue}) : mêmes trous`);
  }
  for (const cle of [...P.MESSAGES.map((id) => `msg_${id}`), ...P.AIDES_AVANT.map((id) => `av_${id}`), ...P.AIDES_APRES.map((id) => `ap_${id}`), ...D.COMPORTEMENTS.map((id) => `obs_${id}`), ...D.PLACES_SON.map((id) => `place_${id}`), ...D.REPONSES_PLAN.map((id) => `rep_${id}`)]) assert.ok(P.PLAN_PRO_TEXT[cle], `texte manquant : ${cle}`);
  const connus = await chargerMotsConnus();
  for (const [id] of connus) for (const [langue, script] of [['fr'], ['dr', 'arabe'], ['dr', 'latin'], ['ar']]) assert.ok(nomDuMot(connus, id, langue, script)?.trim(), `${id} sans nom (${langue})`);
  assert.equal(nomDuMot(connus, 'c-inconnu-demain'), null);
  ok(`L AM-08 — réponses de la famille, textes en quatre écritures, ${connus.size} mots nommés`);
}

// ---------- 7. Règles d'Aziz, lues dans le code ----------
{
  const nouveaux = ['fiche-detail', 'fiche-famille', 'plan-pro', 'plan-famille', 'mots-connus', 'cabinet-espaces', 'cabinet-psy', 'cabinet-ortho', 'cabinet-plan-ajout', 'cabinet-echelle', 'cabinet-feuille', 'ortho-sons', 'compte-messages'];
  const sw = lire('sw.js');
  for (const nom of nouveaux) {
    const code = lire(`modules/${nom}.js`);
    assert.ok(sw.includes(`'./modules/${nom}.js'`), `${nom}.js : hors ligne`);
    assert.ok(!/\bfetch\(|XMLHttpRequest|sendBeacon|https?:\/\/(?!www\.w3\.org)/.test(code), `${nom}.js : aucune requête`);
    assert.ok(!/console\.|innerHTML/.test(code), `${nom}.js`);
    const textes = [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|`([^`]*)`/g)].map((m) => m[1] ?? m[2]).join('\n');
    assert.ok(!/\bpatients?\b|diagnosti|dépistage|traitement|thérapie|biomarqueur|score|sévérité|gravité|prescri|validé|soign/i.test(textes), `${nom}.js : un mot interdit est affiché`);
  }
  assert.ok(sw.includes("'./css/lot-am-espaces.css'") && lire('index.html').includes('css/lot-am-espaces.css'));
  const css = lire('css/lot-am-espaces.css');
  for (const [, r, g, b] of css.matchAll(/#([0-9A-F]{2})([0-9A-F]{2})([0-9A-F]{2})\b/gi)) assert.ok(!(parseInt(r, 16) > 150 && parseInt(g, 16) < 90 && parseInt(b, 16) < 90), `rouge #${r}${g}${b}`);
  assert.ok(/state\.parent \? plansProBox\(\) : null/.test(lire('modules/views-home.js')), 'les plans ne sont montrés qu’à l’adulte');
  assert.ok(!/getAllCards|getRecording/.test(lire('modules/followup.js')), 'la fiche ne lit pas les cartes elle-même');
  ok('L AM-09 — hors ligne, aucune requête, aucun mot médical, aucun rouge, rien dans l’écran de l’enfant');
}
console.log('✅ Lot AM : Espace Psy, Espace orthophoniste et partage par un seul code.');
