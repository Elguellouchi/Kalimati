#!/usr/bin/env node
// test-partie-2-b2.mjs — 02/01/2027, partie 2 du lot, « les notes de l'adulte passent sous le cadenas » : le sablier pour travailler (A.1, A.4), le groupe
// (M.1 à M.4), les sons /t/ /d/ /k/ (E.3), les repas (V.1 à V.3), les soins (W), les questions (H.1) et ce qui fait plaisir (A.2).
//   A : le sablier fini, cadenas fermé : ni réussi, ni raté, ni bravo ; compté nulle part ; puis la note de l'adulte le remplace, une seule fois ;
//   B : ouvrir ou fermer le cadenas change l'écran tout de suite, et l'enfant garde toujours quelque chose à toucher ;
//   C : l'enfant touche tout, cadenas fermé : aucune note d'adulte ; et un bouton d'adulte caché, touché quand même, n'écrit rien ;
//   D : le micro et l'étoile du tableau n'écrivent aucune note.
// Les vrais écrans sont ouverts et touchés dans la fausse page. Node seul. Enfant inventé, aucune donnée de famille.
// RACINE=/autre/copie essaie une autre version de l'application (celle d'avant doit être rouge). PARTIE=A,C n'essaie que ces parties.
import assert from 'node:assert/strict';
import path from 'node:path';
const { ROOT, journal, attendre, jusque, tables, rejets, avancerHeure } = await import('./fausse-page-j.mjs');
const M = (f) => import(path.join(ROOT, f));
// Les minuteurs de l'application sont comptés : « fini » et « repos » regardent un état, jamais une durée (même outil que test-securite-enfant.mjs).
const minuteurs = new Map(); const reveils = new Set(); const vrais = { setTimeout, clearTimeout, setInterval, clearInterval };
globalThis.setTimeout = (f, ms = 0, ...a) => { const id = vrais.setTimeout(() => { minuteurs.delete(id); f(...a); }, ms); minuteurs.set(id, ms); return id; };
globalThis.setInterval = (...a) => { const id = vrais.setInterval(...a); reveils.add(id); return id; };
globalThis.clearTimeout = (id) => { minuteurs.delete(id); reveils.delete(id); vrais.clearTimeout(id); }; globalThis.clearInterval = globalThis.clearTimeout;
const LIMITE = 60000; const voir = async (test, quoi) => { assert.ok(await jusque(test, LIMITE), quoi); };
const enRoute = () => { const n = process.getActiveResourcesInfo().filter((x) => !/Wrap$/.test(x)); return n.some((x) => x !== 'Timeout') || n.length > [...minuteurs.keys(), ...reveils].filter((t) => t.hasRef()).length; };
const fini = async () => { do await attendre(0); while (enRoute()); };
const repos = async () => { for (const fin = Date.now() + LIMITE; ;) { await fini(); if (!minuteurs.size) return; assert.ok(Date.now() < fin, `des minuteurs sans fin : ${[...minuteurs.values()].join()}`); } };
// Un faux micro : l'enfant appuie, parle, arrête ; un vrai petit fichier en sort.
navigator.mediaDevices = { getUserMedia: async () => ({ getTracks: () => [{ stop() {} }] }) };
globalThis.MediaRecorder = class { constructor() { this.state = 'inactive'; this.mimeType = 'audio/webm'; } start() { this.state = 'recording'; } stop() { this.state = 'inactive'; this.ondataavailable?.({ data: new Blob(['voix']) }); this.onstop?.(); } };

// Ce que fait style.css : « body:not(.parent) .rating-adult { display: none } ». La fausse page n'a pas de style : la même règle est écrite ici.
const cadenasOuvert = () => document.body.classList.contains('parent');
const cacheParStyle = (n) => !cadenasOuvert() && ['rating-adult', 'photo-btn'].some((c) => n.classList?.contains(c));
globalThis.getComputedStyle = (n) => ({ transform: 'none', getPropertyValue: () => '', display: cacheParStyle(n) ? 'none' : 'block' });
const visible = (n) => { for (let x = n; x; x = x.parentElement) if (x.hidden || cacheParStyle(x)) return false; return true; };
// Les textes et les boutons à l'écran. Un tiroir fermé compte : l'enfant peut l'ouvrir. Une ligne vide ne se voit pas.
const textes = (n) => (n.hidden || cacheParStyle(n) ? [] : n.childNodes.length ? n.childNodes.flatMap(textes) : [n.textContent]).filter((t) => t.trim());
const lu = (n) => textes(n).join(' | ');
const boutons = (n) => n.querySelectorAll('button').filter((b) => visible(b) && !b.disabled);

const speech = await M('speech.js'); const S = await M('modules/section-i18n.js'); const E = await M('modules/ecran-arabe.js'); const db = await M('db.js');
const langues = await M('modules/languages.js'); const niveaux = await M('modules/levels.js'); const { defaultCards } = await M('data.js'); const W = await M('modules/widgets.js');
const { createNavigator, evaluateAll } = await M('modules/spaces.js'); const { h, dayKey } = await M('modules/util.js'); const aba = await M('modules/aba.js');
const { evaluate } = await M('modules/progress.js'); const { goalById } = await M('modules/goals.js'); const images = await M('modules/choice-trial.js');
const recompenses = await M('modules/rewards-kids.js'); const { perChildKey } = await M('modules/child-profiles.js'); const soins = await M('modules/ex-hygiene.js');
const cards = defaultCards(); speech.setCardCatalog(cards); await aba.loadContext(); await niveaux.loadLevels();
const vue = h('main', {}); document.body.append(vue);
const state = { lang: 'fr', parent: false, cards, onlyReviewed: false, space: 'session' };
const nav = createNavigator({ container: vue, state, goHome() {} });
const LANGUES = [['fr', 'arabe'], ['dr', 'arabe'], ['dr', 'latin'], ['ar', 'arabe']];
const langue = async (l, ecriture = 'arabe') => { langues.setDarijaScript(ecriture); S.setActiveLang(l); state.lang = l; await E.syncArabicScreen(l); await speech.loadDefaultVoices(); };
// Le cadenas, comme app.js (renderAll) : la marque sur la page, puis l'événement. Le jeu en cours n'est pas relancé.
const cadenas = (ouvert) => { state.parent = ouvert; document.body.classList.toggle('parent', ouvert); document.dispatchEvent(Object.assign(new Event('kalimati-parent'), { detail: { parent: ouvert, lang: state.lang } })); };
const ouvrir = async (id, { parent = false } = {}) => { nav.leave(); cadenas(parent); nav.openGoal(id); await voir(() => vue.querySelector('.exercise-body'), `${id} s’ouvre`); await fini(); journal.length = 0; };
const corps = () => vue.querySelector('.exercise-body') || vue;
const bouton = (re, ou = corps()) => ou.querySelectorAll('button').find((b) => re.test(b.textContent));
const toucher = async (b) => { assert.ok(b, 'le bouton existe'); await voir(() => !b.disabled, 'le bouton se touche'); avancerHeure(2000); if (b.classList.contains('choice') && b.onclick) b.onclick({ currentTarget: b, target: b, preventDefault() {} }); else b.click(); await fini(); };
const essais = async (id) => (await db.getAllTrials()).filter((t) => !id || t.goalId === id).sort((a, b) => a.ts - b.ts);
const choisirAutocollant = async () => { await repos(); const f = document.body.querySelector('.kid-overlay'); if (!f) return; for (const c of ['.theme-tile', '.sticker-pick']) await toucher(f.querySelector(c)); await toucher(f.querySelectorAll('.picker-body button').at(-1)); await repos(); };
const vider = async () => {
  nav.leave(); W.stopAllChoiceTimers(); await choisirAutocollant(); for (const t of tables.values()) t.clear(); cadenas(false);
  globalThis.KalimatiStorage.setItem(perChildKey('kalimati-rewards-v1'), '{}'); images.resetChoiceTrialCache(); await niveaux.loadLevels(); await langue('fr'); journal.length = 0;
};

const parties = (process.env.PARTIE || 'A,B,C,D').split(','); let bons = 0; const rates = [];
async function essai(partie, nom, fn) {
  if (!parties.includes(partie)) return;
  await vider();
  try { await fn(); bons += 1; console.log(`✅ ${partie} ${nom}`); } catch (e) { rates.push(nom); console.log(`❌ ${partie} ${nom}\n   ${String(e?.stack || e).split('\n').slice(0, Number(process.env.LIGNES) || 6).join('\n   ')}`); }
}

// ==================== A. Le sablier fini ====================
const SABLIERS = { 'A.1': 10, 'A.4': 3 };
const MERCI = 'Merci, la séance est finie.'; const SON_MERCI = 'dit-a98c50b8'; // « شكرا، سالات الحصة. », accepté (tools/sons-valides.json)
const MERCI_LA = { fr: [['téléphone fr-FR', MERCI]], dr: [['dr', 'شكرا، سالات الحصة.']], ar: [['téléphone ar-SA', 'شكرا، انتهت الحصة']] };
const departDuSablier = () => corps().querySelector('.timer .btn');
const regler = (minutes) => { const s = corps().querySelector('.timer select'); s.value = String(minutes); s.onchange({ target: s }); };
const lancer = async (minutes) => { if (minutes) regler(minutes); const repose = departDuSablier().textContent; departDuSablier().click(); await attendre(3); assert.notEqual(departDuSablier().textContent, repose, 'le sablier tourne'); return repose; };
// Le sablier va jusqu'au bout tout seul : il s'arrête, et tout ce qu'il a lancé est fini.
const jusquAuBout = async (minutes) => { const repose = await lancer(minutes); avancerHeure(minutes * 60000 + 500); await voir(() => departDuSablier().textContent === repose, 'le sablier se vide'); await repos(); };
const dit = () => journal.map((x) => [x.voix, x.texte]);
const compteurSansNote = () => corps().querySelectorAll('.rating-adult').map((n) => n.textContent).find((t) => /^Sabliers finis, sans note : \d+$/.test(t)) || '';
const NOTER = { 'A.1': /Terminer et enregistrer|ساليو وسجلو|أنهينا/, 'A.4': /A travaillé sans aide/ };

await essai('A', 'le sablier va au bout, cadenas fermé, dans chaque langue : la voix dit seulement merci, rien ne s’écrit à l’écran, et Kalimati garde un sablier fini, ni réussi ni raté', async () => {
  for (const [l, ecriture] of LANGUES) for (const [id, minutes] of Object.entries(SABLIERS)) {
    await vider(); await langue(l, ecriture); await ouvrir(id); const avant = lu(vue);
    await jusquAuBout(minutes); const dire = `${id} en ${l} ${ecriture}`;
    assert.deepEqual(dit(), MERCI_LA[l], `${dire} : merci, une fois, jamais bravo`); if (l === 'dr') assert.equal(journal[0].id, SON_MERCI, 'le son accepté, pas la voix du téléphone');
    assert.equal(lu(vue), avant, `${dire} : aucun texte neuf`);
    const gardes = await essais(); assert.equal(gardes.length, 1, `${dire} : un sablier fini`); const [t] = gardes;
    assert.equal(t.goalId, id); assert.equal(t.result, 'log', `${dire} : ni réussi, ni raté`); assert.equal(t.meta.sablierFini, true, 'une marque claire'); assert.equal(t.meta.minutes, minutes); assert.ok(!('faite' in t.meta) && !('valid' in t.meta), `${dire} : ni « faite », ni « valide »`);
  }
});

await essai('A', 'un sablier fini n’entre dans aucun taux, aucun objectif, aucune étoile, aucun niveau, aucun total, aucune « séance courte faite » : Progrès, fiche du professionnel, courbes, séance du jour', async () => {
  const { septJours } = await M('modules/progres-chiffres.js'); const { topGoals } = await M('modules/goal-report.js'); const { goalChartData } = await M('modules/goal-charts.js');
  const { buildFollowupCard } = await M('modules/followup.js'); const { buildBrief, activityDaysOf } = await M('modules/brief-data.js'); const { computeClinicalCohortMetrics } = await M('modules/cloud-cohort.js');
  const chiffres = async (id) => {
    const { all, results } = await evaluateAll(); const fiche = await buildFollowupCard(); const suivi = await computeClinicalCohortMetrics(); const { daysSinceLastAtec, generatedAt, cohortId, activeDays, ...etude } = suivi; const { lastDay, activeDays: jours, trials, ...totaux } = fiche.totals;
    const brief = buildBrief({ trials: all, goalResults: results, day: dayKey(), evaluate });
    // « activeDays » (les jours où l'enfant a fait quelque chose) bouge, exprès : regardé à part, juste après.
    return JSON.parse(JSON.stringify({ but: results.get(id), tous: [...results.values()].filter((r) => r.status !== 'todo').length, sept: septJours(all, dayKey()), sujets: topGoals(all, dayKey()), courbe: goalChartData(all, id, { today: dayKey() }),
      fiche: { ...fiche, totals: totaux, code: '' }, etude, brief, niveau: niveaux.levelOf(id), seance: images.currentSessionCount(id), etoiles: recompenses.rewardState().total, ami: Boolean(vue.querySelector('.friend-reward-slot')?.firstChild), jourActif: activityDaysOf(all).size > 0 }, (cle, v) => (cle === 'activeDays' ? undefined : v)));
  };
  for (const [id, minutes] of Object.entries(SABLIERS)) {
    await vider(); await ouvrir(id); const { jourActif: avant, ...sans } = await chiffres(id); assert.equal(sans.but.status, 'todo'); assert.equal(avant, false);
    for (let i = 0; i < 6; i += 1) await jusquAuBout(minutes);
    assert.equal((await essais(id)).length, 6, `${id} : six sabliers finis`); const { jourActif, ...avec } = await chiffres(id); assert.deepEqual(avec, sans, `${id} : aucun chiffre ne bouge`);
    assert.equal(jourActif, true, 'le jour reste un jour d’activité, comme pour tout ce que l’enfant fait');
    assert.doesNotMatch(avec.but.detail, /courtes/, 'pas une séance courte faite');
  }
});

await essai('A', 'un enfant seul, quatre jours de suite : l’objectif n’est plus « atteint », et il ne redescend pas non plus s’il l’était', async () => {
  for (const [id, minutes] of Object.entries(SABLIERS)) {
    await vider(); const JOUR = 86400000; const jourDe = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    await ouvrir(id); await jusquAuBout(minutes); const [modele] = await essais(id); const tous = [4, 3, 2, 1].map((j) => ({ ...modele, id: `s${j}`, ts: modele.ts - j * JOUR, day: jourDe(modele.ts - j * JOUR) })).concat(modele);
    const seul = evaluate(goalById(id), tous, tous); assert.equal(seul.status, 'todo', `${id} : ${seul.detail}`); assert.equal(seul.count, 0); assert.equal(seul.pct, 0);
    // Quatre séances réussies avec l'adulte, et des sabliers finis au milieu et à la fin : la série ne casse pas.
    const reussies = tous.slice(0, 4).map((t, i) => ({ ...t, id: `r${i}`, ts: t.ts - 1000, result: 'plus', meta: { minutes, valid: true } })); const melange = [...reussies, ...tous];
    const ensemble = evaluate(goalById(id), melange, melange); assert.equal(ensemble.status, 'done'); assert.equal(ensemble.count, 4);
  }
});

const CHOIX = {
  'A.1': [['la séance entière', async () => {}, NOTER['A.1'], 10, 'plus', { valid: true, ruptures: 0 }], ['une rupture vue par l’adulte', () => toucher(bouton(/Rupture/)), NOTER['A.1'], 10, 'minus', { valid: false, ruptures: 1 }],
    ['un sablier de cinq minutes', async () => {}, NOTER['A.1'], 5, 'log', { faite: true, ruptures: 0 }]],
  'A.4': [['sans aide', async () => {}, NOTER['A.4'], 3, 'plus', { valid: true }], ['avec l’adulte', async () => {}, /A eu besoin de l’adulte/, 3, 'minus', { valid: false }]],
};
await essai('A', 'l’adulte ouvre le cadenas sur ce même écran : ses boutons servent encore, et sa note remplace le sablier fini, une seule fois', async () => {
  for (const [id, choix] of Object.entries(CHOIX)) for (const [nom, avant, boutonNote, minutes, resultat, meta] of choix) for (const retour of [false, true]) {
    await vider(); await ouvrir(id); await jusquAuBout(minutes); const [fini1] = await essais(id); assert.equal(fini1.meta.sablierFini, true); journal.length = 0;
    if (retour) await toucher(corps().querySelectorAll('.timer .btn')[1]); // l'enfant touche ↺ juste après : le disque revient au départ
    assert.equal(visible(bouton(boutonNote)), false); cadenas(true); const dire = `${id}, ${nom}${retour ? ', après ↺' : ''}`;
    assert.equal(visible(bouton(boutonNote)), true, `${dire} : le bouton arrive`); assert.equal(compteurSansNote(), 'Sabliers finis, sans note : 1', dire);
    await avant(); await toucher(bouton(boutonNote)); const apres = await essais(id); assert.equal(apres.length, 1, `${dire} : un seul essai, pas deux`); const [t] = apres;
    assert.equal(t.id, fini1.id, 'le même, à la même heure'); assert.equal(t.ts, fini1.ts); assert.equal(t.day, fini1.day); assert.equal(t.result, resultat, dire); assert.ok(!t.meta.sablierFini && !t.meta.auto, 'c’est la note de l’adulte'); assert.equal(t.meta.minutes, minutes);
    for (const [k, v] of Object.entries(meta)) assert.equal(t.meta[k], v, `${dire} : ${k}`); assert.ok(t.updatedAt > fini1.ts, 'la synchro garde la note, pas le sablier');
    assert.deepEqual(dit().filter(([, x]) => /Bravo/.test(x)), [], `${dire} : pas de bravo`); assert.equal(compteurSansNote(), '', `${dire} : plus de sablier sans note, donc plus de phrase`);
    await toucher(bouton(boutonNote)); if (id === 'A.4') await toucher(bouton(/A eu besoin/)); assert.deepEqual(await essais(id), apres, `${dire} : un deuxième toucher ne change rien`);
    const r = evaluate(goalById(id), apres, apres); assert.equal(r.count, 1); assert.match(r.detail, resultat === 'plus' ? /^1\/4/ : /^0\/4/);
  }
});

await essai('A', 'l’adulte ouvre et touche à la seconde où le sablier finit, deux fois vite : un seul essai, et c’est sa note', async () => {
  for (const id of Object.keys(SABLIERS)) for (let i = 0; i < 5; i += 1) {
    await vider(); await ouvrir(id); const repose = await lancer(SABLIERS[id]); avancerHeure(SABLIERS[id] * 60000 + 500); await voir(() => departDuSablier().textContent === repose, 'le sablier se vide');
    cadenas(true); bouton(NOTER[id]).click(); bouton(NOTER[id]).click(); await repos(); const t = await essais(id); assert.equal(t.length, 1, id); assert.equal(t[0].result, 'plus'); assert.ok(!t[0].meta.sablierFini); assert.equal(compteurSansNote(), '');
  }
});

await essai('A', 'la note qui remplace compte comme une note ordinaire : même étoile de niveau que sans sablier fini avant elle', async () => {
  for (const id of Object.keys(SABLIERS)) {
    const vus = []; for (const ferme of [false, true]) {
      await vider(); await ouvrir(id, { parent: !ferme }); await jusquAuBout(SABLIERS[id]); if (ferme) { cadenas(true); await toucher(bouton(NOTER[id])); }
      await fini(); const { debutJour, ...etat } = niveaux.levelOf(id); vus.push(JSON.parse(JSON.stringify({ etat, n: (await essais(id)).length, r: (await essais(id))[0].result })));
    }
    assert.equal(vus[0].r, 'plus'); assert.equal(vus[0].etat.starsInLevel, 1); assert.deepEqual(vus[1], vus[0], id);
  }
});

await essai('A', 'un sablier, un deuxième, puis l’adulte : sa note remplace le dernier ; les deux phrases comptent juste, et le compteur ne se voit que s’il y en a', async () => {
  for (const id of Object.keys(SABLIERS)) {
    await vider(); await ouvrir(id, { parent: true }); assert.equal(compteurSansNote(), '', `${id} : zéro ne s’écrit pas`); cadenas(false);
    await jusquAuBout(SABLIERS[id]); await jusquAuBout(SABLIERS[id]); const deux = await essais(id); assert.equal(deux.length, 2); cadenas(true); assert.equal(compteurSansNote(), 'Sabliers finis, sans note : 2');
    await toucher(bouton(NOTER[id])); const apres = await essais(id); assert.deepEqual(apres.map((t) => t.result), ['log', 'plus'], id); assert.equal(apres[1].id, deux[1].id); assert.equal(compteurSansNote(), 'Sabliers finis, sans note : 1');
    await ouvrir(id, { parent: true }); assert.equal(compteurSansNote(), 'Sabliers finis, sans note : 1', 'et à la prochaine ouverture');
    for (const [l, ecriture, attendu] of [['ar', 'arabe', 'ساعات رملية انتهت بدون ملاحظة: 1'], ['dr', 'arabe', 'الساعة الرملية سالات بلا ملاحظة: 1']]) { await langue(l, ecriture); assert.equal(E.texteEcran(compteurSansNote()), attendu, 'la phrase n° 709'); }
    await langue('fr');
  }
});

await essai('A', 'cadenas ouvert pendant le sablier : comme avant la partie 2', async () => {
  for (const [l, bravo] of [['fr', [['téléphone fr-FR', 'Bravo, belle séance !']]], ['dr', [['dr', 'برافو، حصة زوينة!']]]]) for (const id of Object.keys(SABLIERS)) {
    await vider(); await langue(l); await ouvrir(id, { parent: true }); await jusquAuBout(SABLIERS[id]); const [t] = await essais(id); assert.equal(t.result, 'plus'); assert.equal(t.meta.valid, true); assert.ok(!t.meta.sablierFini);
    assert.deepEqual(dit(), id === 'A.1' ? bravo : [], id); assert.match(lu(corps()), id === 'A.1' ? (l === 'fr' ? /Séance valide enregistrée/ : /✅/) : /Séance valide enregistrée/); assert.equal(compteurSansNote(), '');
  }
  // Fermé au milieu, ouvert à la fin ; ouvert au milieu, fermé à la fin : c'est l'état à la fin qui compte.
  for (const [debut, fin, resultat] of [[false, true, 'plus'], [true, false, 'log']]) { await vider(); await ouvrir('A.1', { parent: debut }); await lancer(10); cadenas(fin); avancerHeure(600500); await voir(async () => (await essais('A.1')).length === 1, 'noté'); await fini(); assert.equal((await essais('A.1'))[0].result, resultat); }
});

await essai('A', 'la mémoire du téléphone refuse : l’enfant entend merci, et l’adulte peut encore noter', async () => {
  for (const id of Object.keys(SABLIERS)) {
    await vider(); await ouvrir(id); const t = tables.get('trials') || (await db.getAllTrials(), tables.get('trials')); const vrai = t.set; t.set = () => { throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); };
    try { await jusquAuBout(SABLIERS[id]); } finally { t.set = vrai; }
    assert.deepEqual(dit(), MERCI_LA.fr, id); assert.deepEqual(await essais(), []); cadenas(true); assert.equal(compteurSansNote(), ''); await toucher(bouton(NOTER[id])); const [note] = await essais(id); assert.equal(note.result, 'plus', `${id} : la note de l’adulte n’est pas perdue`);
  }
});

await essai('A', 'deux téléphones : la note de l’adulte gagne sur le sablier fini, dans les deux sens ; la sauvegarde garde la marque', async () => {
  const { fusionnerJournal } = await M('modules/sync-fusion.js'); const { buildBackupFile, readBackup } = await M('backup.js');
  await ouvrir('A.1'); await jusquAuBout(10); const [sablier] = await essais('A.1'); const fichier = await buildBackupFile({ cards: [], trials: [sablier], settings: {} });
  cadenas(true); await toucher(bouton(NOTER['A.1'])); const [note] = await essais('A.1'); assert.equal(note.id, sablier.id);
  for (const [ici, la] of [[[sablier], [note]], [[note], [sablier]]]) { const { puts } = fusionnerJournal('trials', ici, la); const reste = [...puts.values()].find((t) => t.id === note.id) || ici[0]; assert.equal(reste.result, 'plus'); assert.ok(!reste.meta.sablierFini); }
  const rendue = (await readBackup(await buildBackupFile({ cards: [], trials: [note], settings: {} }))).trials[0]; const { puts } = fusionnerJournal('trials', [sablier], [rendue]); assert.equal(puts.find((t) => t.id === note.id)?.result, 'plus', 'rendue par une sauvegarde, la note gagne encore');
  const lue = await readBackup(fichier); assert.deepEqual(lue.trials[0].meta, JSON.parse(JSON.stringify(sablier.meta)), 'la sauvegarde rend le sablier fini tel quel');
});

// ==================== B. En direct ====================
// Pour chaque écran : ce que seul l'adulte doit voir, et ce que l'enfant garde.
const faire = (re) => async () => toucher(bouton(re));
const ongletDit = (re) => async () => toucher(corps().querySelectorAll('.seg button').find((b) => re.test(b.textContent)));
const auBoutDuSoin = async () => { await ongletDit(/En vrai/)(); for (let i = 0; i < 14 && bouton(/C’est fait/); i += 1) await toucher(bouton(/C’est fait/)); await repos(); };
const ECRANS = [
  ['A.1', 'travailler avec l’adulte', null, [/Rupture \/ opposition/, /Ruptures :/, /Terminer et enregistrer la séance/], [/Commencer/, /Donner une étoile/, /↺/]],
  ['A.4', 'travailler sans aide', null, [/L’adulte s’éloigne/, /A travaillé sans aide/, /A eu besoin de l’adulte/], [/Commencer/, /↺/]],
  ['M.1', 'le groupe', null, [/M\.1 Consigne collective/, /M\.3 Imiter un pair/, /Noter M\.2 sans le timer/, /A suivi avec le groupe/], [/Commencer/]],
  ['M.2', 'le groupe', null, [/Noter M\.2 sans le timer/], [/Commencer/]], ['M.3', 'le groupe', null, [/M\.3 Imiter un pair/], [/Commencer/]],
  ['M.4', 'écouter en groupe', null, [/Noter sans le sablier/, /Autonome/], [/Commencer/]],
  ['E.3', 'le son t', null, [/Net/, /Approximatif/, /Substitué \/ omis/, /Progrès relu par l’orthophoniste/], [/🔊/, /🎙️/, /tasse/]],
  ['E.3', 'le son k', ongletDit(/k/), [/Net/, /Approximatif/, /Substitué \/ omis/, /Progrès relu par l’orthophoniste/], [/🔊/, /🎙️/]],
  ['V.1', 'la cuillère', null, [/Note de l’adulte/, /Repas à la cuillère, sans les doigts/], [/Sablier du repas/]], ['V.2', 'la fourchette', null, [/Note de l’adulte/], [/Sablier du repas/]], ['V.3', 'le verre', null, [/Note de l’adulte/], [/Renversé/]],
  ['W.1', 'les mains, à la fin', auBoutDuSoin, [/Note de l’adulte/, /Sans aide/], [/Recommencer la routine/]], ['W.2', 'le visage, à la fin', auBoutDuSoin, [/Note de l’adulte/], [/Recommencer la routine/]], ['W.3', 'les dents, à la fin', auBoutDuSoin, [/Note de l’adulte/], [/Recommencer la routine/]],
  ['W.3', 'le minuteur des dents', ongletDit(/Minuteur/), [/En mode parent, filmez/, /Filmer le modèle/, /Autonome/], [/Lancer le minuteur/]],
  ['H.1', 'les questions', null, [/Remplissez le profil/, /Autonome/], [/🔊/]],
  ['A.2', 'ce qui fait plaisir', null, [/Efficacité/, /🤗 Sociaux/, /🎁 Tangibles/, /renforçateur actif/i, /Retirer le renforçateur actif/], [/Qu'est-ce qui te fait plaisir/, /\p{L}/u]],
];
await essai('B', 'ouvrir, fermer, rouvrir le cadenas sur l’écran ouvert : tout ce qui est à l’adulte s’en va et revient, et l’enfant garde son jeu', async () => {
  for (const [id, nom, aller, adulte, enfant] of ECRANS) for (const depart of [false, true]) {
    await ouvrir(id, { parent: depart }); if (aller) await aller(); const dire = `${id}, ${nom}, ouvert cadenas ${depart ? 'ouvert' : 'fermé'}`;
    for (const ouvert of [depart, !depart, depart, !depart]) {
      if (cadenasOuvert() !== ouvert) cadenas(ouvert); const ecran = lu(corps());
      for (const re of adulte) assert.equal(re.test(ecran), ouvert, `${dire} : ${re} ${ouvert ? 'arrive' : 's’en va'}\n${ecran}`);
      for (const re of enfant) assert.match(ecran, re, `${dire} : ${re} reste`);
      assert.ok(boutons(corps()).length, `${dire} : jamais un écran sans rien à toucher`);
    }
  }
});

await essai('B', 'les dix soins, menés jusqu’au bout cadenas fermé : pas de tiroir vide ; cadenas ouvert ensuite : la note est là, ouverte', async () => {
  assert.equal(soins.HYGIENE_ROUTINES.length, 10);
  for (const routine of soins.HYGIENE_ROUTINES) {
    await vider(); vue.replaceChildren(soins.hygieneRoutineView(routine.id, { lang: 'fr', parent: false, onCleanup() {} })); await auBoutDuSoin();
    assert.doesNotMatch(lu(vue), /Note de l’adulte/, routine.id); assert.ok(bouton(/Recommencer/, vue)); cadenas(true); assert.match(lu(vue), /Note de l’adulte/); const tiroir = vue.querySelectorAll('details').find((d) => /Note de l’adulte/.test(d.textContent)); assert.ok(tiroir.hasAttribute('open') || tiroir.open === true, `${routine.id} : le tiroir est ouvert`);
  }
});

await essai('B', 'les sabliers du groupe finissent cadenas fermé : aucune question à l’écran ; l’adulte ouvre, et la trouve', async () => {
  for (const [l, ecriture] of LANGUES) for (const [id, minutes, question] of [['M.1', 5, /rest/], ['M.2', 3, /rest/], ['M.3', 5, /rest/], ['M.4', 10, /10 minutes d’attention/]]) {
    await vider(); await langue(l, ecriture); await ouvrir(id); const avant = lu(vue); await jusquAuBout(minutes); assert.equal(lu(vue), avant, `${id} en ${l} : aucun texte neuf`);
    assert.deepEqual(dit(), MERCI_LA[l], `${id} en ${l} : merci, comme les autres sabliers`); assert.deepEqual(await essais(), []);
    cadenas(true); assert.match(lu(corps()), question, id); const panneau = corps().querySelector('.rating .rate-plus'); await toucher(panneau); const [note] = await essais(); assert.equal(note.goalId, id === 'M.4' ? 'M.4' : 'M.2'); assert.equal(note.item, id === 'M.4' ? 'groupe-10min' : `regroupement-${minutes}min`);
  }
  await vider(); await ouvrir('M.1', { parent: true }); await jusquAuBout(5); assert.deepEqual(dit(), [['téléphone fr-FR', 'Le regroupement est fini.']], 'cadenas ouvert : comme avant'); await vider(); await ouvrir('M.4', { parent: true }); await jusquAuBout(10); assert.deepEqual(dit(), [], 'M.4, cadenas ouvert : comme avant');
});

await essai('B', 'la voix de l’enfant, dans le jeu des sons : il la réécoute toujours, et l’effacer est à l’adulte', async () => {
  for (const depart of [false, true]) {
    await vider(); await db.putRecording({ id: 'v1', key: 'e3:t:tasse', ts: Date.now(), kind: 'child-voice', blob: new Blob(['voix']) }); await ouvrir('E.3', { parent: depart }); await voir(() => bouton(/▶/), 'la voix est là');
    for (const ouvert of [depart, !depart, depart]) { if (cadenasOuvert() !== ouvert) cadenas(ouvert); assert.match(lu(corps()), /▶/); assert.equal(/🗑️/.test(lu(corps())), ouvert, `départ ${depart}, cadenas ${ouvert}`); }
    cadenas(false); const poubelle = bouton(/🗑️/); if (poubelle) for (let i = 0; i < 3; i += 1) await toucher(poubelle); assert.equal((await db.getRecordingsOf('e3:t:tasse')).length, 1, 'cadenas fermé, rien ne s’efface');
  }
});

// ==================== C. L'enfant touche tout ====================
const MIENS = ['A.1', 'A.2', 'A.4', 'E.3', 'H.1', 'M.1', 'M.2', 'M.3', 'M.4', 'V.1', 'V.2', 'V.3', 'W.1', 'W.2', 'W.3', 'W.4'];
await essai('C', 'seize jeux, cadenas fermé : l’enfant touche tout ce qu’il voit, plusieurs fois, et laisse passer le temps ; aucune note d’adulte ne s’écrit', async () => {
  for (const id of MIENS) {
    await vider(); await ouvrir(id); let touches = 0;
    for (let tour = 0; tour < 3; tour += 1) for (let i = 0; i < 40; i += 1) {
      const la = boutons(corps()); if (i >= la.length) break; assert.ok(la.length); avancerHeure(700); const b = la[i]; if (b.classList.contains('choice') && b.onclick) b.onclick({ currentTarget: b, target: b, preventDefault() {} }); else b.click(); touches += 1; await attendre(1);
      if (i % 7 === 6) { avancerHeure(16 * 60000); await attendre(6); }
      for (const a of [/✅ Sans aide/, /A travaillé/, /Autonome/, /Net$/, /Terminer et/, /Rupture/]) assert.ok(!boutons(corps()).some((x) => a.test(x.textContent)), `${id} : ${a}`);
      assert.ok(boutons(corps()).length, `${id} : jamais un écran sans rien à toucher`);
    }
    avancerHeure(20 * 60000); await attendre(8); nav.leave(); await choisirAutocollant(); assert.ok(touches >= 3, `${id} : ${touches} touchers`);
    const fautes = (await essais()).filter((t) => t.meta.auto !== true && !(t.goalId === 'A.2' && t.result === 'log')); assert.deepEqual(fautes.map((t) => [t.goalId, t.result, t.meta]), [], `${id} : seul le jeu écrit, jamais à la place de l’adulte`);
    if (!/^W/.test(id)) assert.deepEqual((await essais()).filter((t) => t.result !== 'log').map((t) => t.result), [], `${id} : rien de noté`);
  }
});

await essai('C', 'un toucher parti juste avant la fermeture du cadenas : le bouton caché n’écrit rien', async () => {
  for (const id of MIENS) {
    await vider(); await ouvrir(id, { parent: true }); if (/^W\.[12]$/.test(id)) await auBoutDuSoin(); if (/^A\.[14]$/.test(id)) { await lancer(SABLIERS[id]); avancerHeure(70000); await attendre(3); }
    if (id === 'W.4') { await toucher(corps().querySelector('.section-tile')); await auBoutDuSoin(); }
    const avantTout = await essais(); const actif = aba.clinic.reinforcer; const caches = corps().querySelectorAll('button').filter((b) => { cadenas(false); return !visible(b); }); assert.ok(caches.length, `${id} : des boutons d’adulte`); if (!/^A\.[14]$/.test(id)) await repos(); journal.length = 0;
    for (const b of caches) for (let i = 0; i < 2; i += 1) { avancerHeure(700); b.click(); await attendre(2); }
    await attendre(5); assert.deepEqual(await essais(), avantTout, `${id} : rien d’écrit`); assert.equal(aba.clinic.reinforcer, actif); assert.deepEqual(dit(), [], `${id} : rien de dit`);
    nav.leave();
  }
});

await essai('C', 'cadenas ouvert, les notes de l’adulte s’écrivent comme avant', async () => {
  for (const [texte, resultat] of [['Net', 'plus'], ['Approximatif', 'prompt'], ['Substitué / omis', 'minus']]) { await vider(); await ouvrir('E.3', { parent: true }); await toucher(bouton(new RegExp(`^${texte}$`))); const [t] = await essais('E.3'); assert.deepEqual([t.result, t.item], [resultat, 't:tasse']); }
  await vider(); await ouvrir('E.3', { parent: true }); const relu = () => bouton(/orthophoniste/); await toucher(relu()); await toucher(relu()); const [v] = await essais('E.3'); assert.equal(v.meta.validated, true); assert.equal(v.meta.phoneme, 't');
  for (const id of ['V.1', 'V.2', 'V.3', 'H.1', 'M.1', 'M.4']) { await vider(); await ouvrir(id, { parent: true }); await toucher(corps().querySelector('.rating .rate-minus')); const [t] = await essais(id); assert.equal(t?.result, 'minus', id); }
  await vider(); await ouvrir('A.2'); await toucher(corps().querySelector('.choice')); assert.ok(aba.clinic.reinforcer); cadenas(true); await toucher(bouton(/Retirer/)); assert.equal(aba.clinic.reinforcer, null);
});

// ==================== D. Le micro et l'étoile du tableau ====================
await essai('D', 'E.3 : l’enfant seul s’enregistre sur chaque mot ; sa voix est gardée, aucune note ne s’écrit', async () => {
  await ouvrir('E.3'); const micros = boutons(corps()).filter((b) => /🎙️/.test(b.textContent)); assert.equal(micros.length, 5);
  for (const m of micros) { await toucher(m); await voir(() => /⏹/.test(m.textContent), 'le micro écoute'); await toucher(m); await voir(() => /🎙️/.test(m.textContent), 'la voix est rangée'); await fini(); }
  const voix = [...(tables.get('recordings')?.values() || [])]; assert.equal(voix.length, 5); assert.deepEqual(await essais(), [], 'aucune note à la place de l’adulte');
});

await essai('D', 'A.1 : « Donner une étoile » remplit seulement le tableau : ni note, ni étoile de Kalimati, ni niveau, ni ami', async () => {
  for (const parent of [false, true]) {
    await vider(); await ouvrir('A.1', { parent }); const avant = JSON.stringify(niveaux.levelOf('A.1')); const etoile = bouton(/Donner une étoile/); assert.ok(visible(etoile));
    for (let i = 0; i < 7; i += 1) await toucher(etoile); await repos(); assert.equal(corps().querySelectorAll('.token.on').length, 5, 'le tableau est plein');
    assert.deepEqual(await essais(), []); assert.equal(recompenses.rewardState().total, 0); assert.equal(JSON.stringify(niveaux.levelOf('A.1')), avant); assert.ok(!vue.querySelector('.friend-reward-slot')?.firstChild); assert.ok(!document.body.querySelector('.kid-overlay'));
    await toucher(corps().querySelector('.token-board').querySelectorAll('.btn')[1]); assert.equal(corps().querySelectorAll('.token.on').length, 0, '↺ vide le tableau');
  }
});

nav.leave(); W.stopAllChoiceTimers(); assert.deepEqual(rejets.map(String), [], 'aucune panne cachée');
console.log(`${bons} essais bons, ${rates.length} ratés`); process.exit(rates.length ? 1 : 0);
