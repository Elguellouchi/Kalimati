#!/usr/bin/env node
// test-lot-al-a17.mjs — Lot AL, groupe A17 : journal d'erreurs, mots dits, séances de mesure, résumé 60 s, fiche de suivi.
// Sans navigateur ni dépendance : une petite mémoire de téléphone simulée, et des essais chiffrés.
import assert from 'node:assert/strict';

for (const name of ['Element', 'DocumentFragment', 'Document']) if (!globalThis[name]) globalThis[name] = class {};
const pause = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const ok = (message) => console.log(`✅ ${message}`);

// ---------- Mémoire du téléphone simulée (réglages seulement) ----------
globalThis.IDBRequest = class {};
const memoire = { kept: new Map(), slow: 0, broken: false };
const demande = (work) => { const r = new IDBRequest(); queueMicrotask(() => { r.result = work(); r.onsuccess?.(); }); return r; };
globalThis.indexedDB = { open() {
  const r = new IDBRequest();
  setTimeout(() => {
    if (memoire.broken) { r.error = Object.assign(new Error('x'), { name: 'AbortError' }); r.onerror?.(); return; }
    r.result = { close() {}, transaction() {
      const t = { objectStore: () => ({
        get: (k) => demande(() => structuredClone(memoire.kept.get(k))),
        put: (v, k) => demande(() => { memoire.kept.set(k, structuredClone(v)); return k; }),
        delete: (k) => demande(() => { memoire.kept.delete(k); }),
      }), abort() {} };
      setTimeout(() => t.oncomplete?.(), 2);
      return t;
    } };
    r.onsuccess?.();
  }, memoire.slow);
  return r;
} };

// ---------- 1. Journal d'erreurs ----------
{
  const vieux = Array.from({ length: 20 }, (_, i) => ({ type: 'JS_RUNTIME', detail: `ancien_${'abcdefghijklmnopqrst'[i]}`, ctx: { lang: 'dr' } }));
  memoire.kept.set('diagnosticLog', [...vieux, null]);
  memoire.broken = true;
  const log = await import('../modules/error-log.js');
  log.logDiagnostic('JS_RUNTIME', 'premiere_erreur');
  await pause(450);
  assert.equal(memoire.kept.get('diagnosticLog').length, 21, 'A17-24 : lecture refusée, l’ancien journal n’est pas écrasé');
  memoire.broken = false;
  await Promise.all([log.loadErrorLog(), log.loadErrorLog()]);
  await log.flushErrorLogNow();
  const garde = memoire.kept.get('diagnosticLog');
  assert.equal(garde.length, 21, 'A17-24 : 20 anciennes entrées et la nouvelle');
  assert.ok(garde.every((e) => e.count === 1), 'A17-24 : deux lectures en même temps ne doublent rien');

  for (const name of ['Zoé', 'Élie', 'ياسين', 'Lina']) assert.ok(!log.sanitizeText(`Bonjour ${name} ça va`, [name]).includes(name), `A17-01 : ${name} masqué`);
  assert.ok(!log.sanitizeText('كنلعبو مع وياسين اليوم', ['ياسين']).includes('ياسين'), 'A17-01 : prénom arabe collé à « و »');
  assert.equal(log.sanitizeText('Linage', ['Lina']), 'Linage', 'un mot plus long n’est pas coupé');
  let sister = '';
  log.setDiagnosticForbiddenNames(() => ['Zoé El Amrani', sister]);
  log.logDiagnostic('JS_RUNTIME', 'phrase avec Salma');
  sister = 'Salma';
  const sorti = log.exportDiagnosticFile().json;
  assert.ok(!sorti.includes('Salma'), 'A17-01 : un prénom ajouté au profil est aussi masqué dans les anciennes lignes');
  assert.ok(!log.sanitizeText('erreur pour zoé').includes('zoé'), 'A17-01 : prénom seul d’un nom complet');
  assert.equal(log.sanitizeCardId('w-eau'), 'w-eau', 'A17-26');
  assert.equal(log.sanitizeCardId('req-aide'), 'req-aide');
  assert.equal(log.sanitizeCardId('u-123'), 'card:custom');
  assert.equal(log.sanitizeCardId('w-chez-salma'), 'card:personal');
  assert.equal(log.sanitizeCardId(log.sanitizeCardId('c-personnes-moi')), 'card:personal', 'une entrée relue reste « personnelle »');

  await log.clearErrorLog();
  for (const type of ['utterance_log_flush_failed', 'utterance_log_clear_failed']) log.logDiagnostic(type, 'journal_local');
  assert.deepEqual(log.getErrorLogSnapshot().map((e) => e.detail), ['utterance_log_flush_failed:journal_local', 'utterance_log_clear_failed:journal_local'], 'A17-22');
  await log.clearErrorLog();
  for (let i = 0; i < 200; i += 1) log.logDiagnostic('AUDIO_SILENT', `audio_slow:${1000 + i}ms`, { cardId: 'c-manger-pain' });
  assert.equal(log.getErrorLogSnapshot().length, 1, 'A17-23 : 200 sons lents, une ligne');
  assert.equal(log.getErrorLogSnapshot()[0].detail, 'audio_slow:1199ms', 'la plus longue durée est gardée');
  const { totals } = log.buildPreImprovementReport();
  assert.equal(totals.silentCards, 0); assert.equal(totals.slowSounds, 1);
  await log.clearErrorLog();
  log.logDiagnostic('STORAGE_QUOTA', 'idb_quota_cards');
  await log.flushErrorLogNow();
  assert.equal(memoire.kept.get('diagnosticLog').length, 1, 'A17-25 : l’alerte « mémoire pleine » est écrite');
  await log.clearErrorLog();
  for (let i = 0; i < 4; i += 1) log.recordRejectedTap({ cardId: 'c-manger-pain', reason: 'glisse' });
  assert.equal(log.getErrorLogSnapshot()[0].detail, 'tap_rejected_glisse', 'A17-42');
  ok('journal d’erreurs : prénoms, anciennes lignes, sons lents, mémoire pleine');
}

// ---------- 2. Journal des mots ----------
const { createUtteranceLogController } = await import('../modules/utterance-log.js');
const mot = (c, id) => c.record({ cards: [{ id }], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:base' });
{
  const ecrits = []; const ouvre = [];
  const c = createUtteranceLogController({ visibilityTarget: null, storage: { putLogs: (l) => new Promise((r) => { ouvre.push(() => { ecrits.push(...l); r(); }); }) } });
  mot(c, 'a1'); void c.flush(); await pause(); mot(c, 'a2');
  const fin = c.flush(); ouvre[0](); await pause(); ouvre[1]();
  assert.equal(await fin, true); assert.equal(ecrits.length, 2, 'A17-38 : le mot dit pendant l’écriture est écrit aussi'); assert.equal(c.queueSize(), 0);
}
{
  const attentes = []; const pannes = []; let plein = true;
  const c = createUtteranceLogController({ visibilityTarget: null, flushMs: 5000, setTimer: (fn, ms) => { attentes.push({ fn, ms }); return attentes.length; }, clearTimer() {}, onDiagnostic: (p) => pannes.push(p),
    storage: { putLogs: async () => { if (plein) throw new Error('plein'); }, clearLogs: async () => { if (plein) throw new Error('non'); }, purgeBefore: async () => undefined }, saveEnabled: async () => { if (plein) throw new Error('plein'); } });
  mot(c, 'a');
  for (let i = 0; i < 9; i += 1) { attentes.at(-1).fn(); await pause(); }
  assert.deepEqual(attentes.map((a) => a.ms / 1000), [5, 10, 20, 40, 80, 160, 300, 300, 300, 300], 'A17-39 : essais de plus en plus espacés');
  assert.equal(await c.flush(), false); assert.equal(c.queueSize(), 1);
  await assert.rejects(c.setEnabled(false), /plein/, 'A17-28 : choix non gardé, l’écran le sait');
  assert.equal(c.enabled(), false, 'A17-28 : la pause vaut quand même'); assert.equal(mot(c, 'b'), null);
  assert.equal(await c.clear(), false, 'A17-27 : effacement raté'); plein = false; pannes.length = 0;
  assert.equal(await c.clear(), true, 'A17-27 : effacement réussi'); assert.equal(await c.purge(), true); assert.deepEqual(pannes, []);
}
{ // A17-40 : réglage illisible au démarrage
  const ecrits = []; let reponse = null;
  const faire = () => createUtteranceLogController({ visibilityTarget: null, setTimer: () => 1, clearTimer() {}, readEnabled: async () => { if (reponse === null) throw new Error('illisible'); return reponse; }, storage: { putLogs: async (l) => { ecrits.push(...l); } } });
  let c = faire(); mot(c, 'a'); assert.equal(await c.flush(), false); assert.equal(ecrits.length, 0); assert.equal(c.queueSize(), 1);
  reponse = false; assert.equal(await c.flush(), true); assert.equal(ecrits.length, 0, 'journal en pause : rien n’est gardé'); assert.equal(c.enabled(), false);
  reponse = null; c = faire(); mot(c, 'a'); reponse = undefined; await c.flush(); assert.equal(ecrits.length, 1, 'journal actif : le mot est écrit');
}
{
  const us = await import('../modules/utterance-stats.js');
  const { defaultCards } = await import('../data.js');
  let n = 0; const dit = (id, k) => Array.from({ length: k }, () => { n += 1; const ts = 1798000000000 + n; return { id: `u-${ts}-${n.toString(16).padStart(8, '0')}`, ts, day: '2026-12-22', wordIds: [id], source: 'enfant', mode: 'carte', lang: 'dr', page: 'phrase', session: null }; });
  const entries = [...dit('req-aide', 5), ...dit('emotion-colere', 3), ...dit('c-manger-pain', 2), ...dit('c-base-non', 1)];
  const lire = (lang, script) => us.calculateUtteranceStats(entries, { cards: defaultCards(), lang, script, period: 'all', date: new Date(2026, 11, 23) }).enfant;
  assert.deepEqual(lire('fr').topWords.map((w) => `${w.label}×${w.count}`), ['Aide×5', 'En colère×3', 'Pain×2', 'Non×1'], 'A17-29');
  assert.deepEqual(lire('dr').topWords.map((w) => w.label), ['عاوني', 'مقلق', 'خبز', 'لا'], 'A17-31 : darija en lettres arabes ; 11.07 (réponse 9) : « en colère » = مقلق');
  assert.equal(lire('dr', 'latin').topWords[2].label, 'Khobz');
  assert.deepEqual(lire('fr').functions, { demande: 5, commentaire: 3, refus: 1, social: 0, question: 0, 'non classé': 2 }, 'A17-30');
  assert.equal(us.functionsReadable({ enfant: { occurrences: 10, functions: { 'non classé': 9 } } }), false);
  assert.equal(us.functionsReadable({ enfant: lire('fr') }), true);
}
ok('mots dits : rien de perdu, pause respectée, mots lisibles dans la langue choisie');

// ---------- 3. Séances de mesure ----------
{
  const ms = await import('../modules/measure-session.js');
  const rows = new Map(); const storage = { put: async (s) => rows.set(s.id, s) };
  let t = Date.parse('2026-12-20T10:00:00Z');
  const demarrer = () => ms.startMeasureSession({ type: 'baseline', plannedMin: 10, observer: 'TST', activity: 'repas', place: 'maison' }, { storage, now: () => t });
  const s = await demarrer();
  const entries = Array.from({ length: 40 }, (_, i) => ({ session: s.id, ts: t + i * 120000, wordIds: [`c-${i}`], source: 'enfant' }));
  assert.equal(ms.measureSessionIsLate(s, t + 15 * 60000), false); assert.equal(ms.measureSessionIsLate(s, t + 26 * 3600000), true, 'A17-04');
  const fin = await ms.finishMeasureSession({ endTs: ms.plannedEndOf(s) }, { storage, entries });
  assert.equal(fin.messagesEnfant, 6, 'A17-04 : seulement les 10 minutes prévues'); assert.equal(fin.dureeReelleSec, 600);
  t += 86400000; await demarrer();
  const ratee = await ms.abandonMeasureSession({ storage, now: () => t + 60000, notes: 'note' });
  assert.equal(ratee.abandonnee, true); assert.equal(ratee.notes, 'note');
  const lignes = () => ms.buildMeasureSessionsCsv([...rows.values()], entries).content.trim().split('\r\n').length - 1;
  const barres = () => ms.buildMeasureSessionSeries([...rows.values()], entries, { activity: 'repas' }).length;
  assert.equal(lignes(), 1, 'A17-02 : la séance abandonnée n’est pas dans le CSV'); assert.equal(barres(), 1);
  await ms.setMeasureSessionAside(fin, true, { storage, entries: [] }); assert.equal(lignes(), 0);
  await ms.setMeasureSessionAside(rows.get(fin.id), false, { storage }); assert.equal(lignes(), 1); assert.deepEqual(rows.get(fin.id), fin, 'remise à l’identique');
  assert.equal(ms.validateMeasureSession({ ...fin, abandonnee: false }), null);
  assert.deepEqual(ms.validateMeasureSession(fin), fin, 'les séances déjà gardées restent lisibles');
  ok('séances : abandon hors des mesures, séance oubliée ramenée à sa durée prévue');
}

// ---------- 4. Résumé 60 secondes ----------
{
  const b = await import('../modules/brief-data.js');
  const { evaluate } = await import('../modules/progress.js');
  const { GOALS } = await import('../modules/goals.js');
  const { briefT } = await import('../modules/brief-i18n.js');
  let id = 0; const T = (goalId, day, result, more = {}) => ({ id: `t${id += 1}`, goalId, day, week: b.weekKeyOfDay(day), ts: Date.parse(`${day}T10:00:00Z`) + id, result, ...more });
  const jour = (n) => new Date(Date.UTC(2026, 11, 21 - n)).toISOString().slice(0, 10); // n jours avant le lundi 21/12
  const goal = GOALS.find((g) => g.rule.type === 'ratio');
  const essais = [...['2026-09-10', '2026-09-11', '2026-09-12'].flatMap((d) => Array.from({ length: 4 }, () => T(goal.id, d, 'plus'))), T(goal.id, '2026-12-20', 'plus')];
  const results = new Map([[goal.id, evaluate(goal, essais, essais)]]);
  assert.deepEqual(b.buildBrief({ trials: essais, goalResults: results, day: '2026-12-21', evaluate }).milestones, [{ goalId: goal.id, day: '2026-09-11' }], 'A17-06 : jour où 4 essais sur 5 ont été réussis');
  assert.deepEqual(b.buildBrief({ trials: essais, goalResults: results, day: '2026-12-21' }).milestones, [], 'sans jour sûr, aucune date inventée');
  const prompts = (trial) => b.buildBrief({ trials: [trial], day: '2026-12-21' }).weeks.at(-1).prompts;
  assert.equal(prompts(T('D.1', '2026-12-21', 'prompt', { prompt: 'physique', meta: { auto: true, aide: 'avec_aide', corrige: true } })).physique, 1, 'A17-09');
  assert.equal(prompts(T('D.1', '2026-12-21', 'prompt', { prompt: null, meta: {} })).appli, 0, 'A17-09 : aide de l’adulte sans type');
  assert.equal(prompts(T('D.1', '2026-12-21', 'prompt', { prompt: 'aide-visuelle', meta: { auto: true } })).appli, 1);
  const soir = Date.parse('2026-12-21T20:05:00Z'); const abc = [0, 1, 2].map((i) => ({ id: `a${i}`, day: '2026-12-21', ts: soir + i * 240000 }));
  const durs = (abcLogs, carnet = []) => b.buildBrief({ abcLogs, carnet, day: '2026-12-21' }).weeks.at(-1).difficult;
  const note = (i, ts) => ({ id: `c${i}`, day: '2026-12-21', ts, tag: 'moment_difficile', updatedAt: 1 });
  assert.equal(durs(abc), 3, 'A17-10 : trois fiches ABC le même soir = 3');
  assert.equal(durs([abc[0]], [note(1, soir - 300000)]), 1, 'A17-10 : le même moment noté deux fois = 1');
  assert.equal(durs([abc[0]], [note(1, soir - 300000), note(2, soir - 7200000)]), 2);
  assert.deepEqual(b.watchGoals([...Array.from({ length: 9 }, () => T('D.1', jour(8), 'plus')), T('D.1', jour(8), 'minus')], { 'D.1': { status: 'progress' } }, { day: '2026-12-21' }), [], 'A17-07');
  const semaine = Array.from({ length: 7 }, (_, i) => T('D.1', jour(i + 1), 'plus'));
  const lundi = b.buildBrief({ trials: semaine, day: '2026-12-21' });
  assert.deepEqual(lundi.last7, { activeDays: 6, plus: 6, prompt: 0, minus: 0, difficult: 0 }, 'A17-11 : 7 derniers jours, aujourd’hui compris');
  assert.equal('last7' in b.normalizeBrief(lundi), false, 'rien de plus ne part dans la fiche');
  const aide = (n) => Array.from({ length: 56 }, (_, i) => Array.from({ length: n(i + 1) }, () => T('D.1', jour(i + 1), 'prompt', { prompt: 'verbal' }))).flat();
  const tendance = (trials) => b.promptTrend(b.buildBrief({ trials, day: '2026-12-21' }).weeks, { day: '2026-12-21' });
  assert.equal(tendance(aide(() => 2)).sentence, null, 'A17-12 : rythme stable, un lundi');
  assert.equal(tendance(aide((i) => (i <= 10 ? 3 : 0))).sentence, null, 'A17-12 : famille installée depuis 10 jours');
  assert.equal(b.promptTrend(b.helpWeeksFor(aide(() => 2), 'D.1', { day: '2026-12-21' })).sentence, null, 'même règle dans « Progrès par objectif »');
  assert.deepEqual(tendance(aide((i) => (i <= 28 ? 2 : 1))).changes.map((c) => [c.key, c.from, c.to]), [['verbal', 9, 14]]);
  for (const [lang, script] of [['dr', 'arabe'], ['dr', 'latin']]) assert.ok(!/نقصت|n9esset/.test(briefT('trendSentence', lang, script, { help: 'x', from: 0, to: 9 })), 'A17-08 : phrase neutre');
  assert.equal(b.weekStartOf('2026-W01'), '2025-12-29'); assert.equal(b.weekKeyOfDay(b.weekStartOf('2026-W53')), '2026-W53');
  ok('résumé : dates d’atteinte, types d’aide, moments difficiles, 7 derniers jours, tendance');
}

// ---------- 5. Fiche de suivi ----------
{
  const s = await import('../modules/followup-schema.js');
  const f = await import('../modules/followup.js');
  const base = { kind: s.FOLLOWUP_KIND, v: 1, code: 'KALI-7Q4M', day: '2026-12-21', goals: [], days: [] };
  const vide = s.normalizeFollowup({ ...base, autonomy: null, totals: { scored: 0 } });
  const bon = s.normalizeFollowup({ ...base, autonomy: 80, totals: { scored: 10, plus: 8 } });
  assert.equal(vide.autonomy, null, 'A17-20'); assert.equal(s.normalizeFollowup({ ...base, autonomy: 0, totals: { scored: 0 } }).autonomy, null, 'ancienne fiche');
  assert.equal(s.normalizeFollowup({ ...base, autonomy: 0, totals: { scored: 5 } }).autonomy, 0, 'un vrai 0 % reste 0 %');
  assert.equal(s.collectiveKpis([{ snapshots: [vide] }, { snapshots: [bon] }], '2026-12-21').autonomy, 80, 'A17-20 : moyenne du cabinet');
  assert.deepEqual(s.normalizeFollowup(JSON.parse(JSON.stringify(bon))), bon, 'une fiche du format actuel est relue à l’identique');
  assert.throws(() => s.normalizeFollowup({ ...base, day: '2026-02-30' }), /Date/, 'A05-31');
  assert.deepEqual(['30 mois', '2 ans 6 mois', '2 years 6 months', '6', '9 ans', '٧ سنوات', '14 ans', '2019', ''].map(s.ageBandOf), ['moins de 4 ans', 'moins de 4 ans', 'moins de 4 ans', '4 à 6 ans', '7 à 9 ans', '7 à 9 ans', '13 ans et plus', null, null], 'A17-21');
  memoire.kept.clear();
  const [a, c] = await Promise.all([f.getFollowupCode(), f.getFollowupCode()]);
  assert.equal(a, c, 'A17-16 : un seul code'); assert.equal(memoire.kept.get('followupCode'), a);
  assert.equal(await f.cardCode(), a); await f.setTherapistCode('KALI-AAAA'); assert.equal(await f.cardCode(), 'KALI-AAAA', 'A17-15');
  assert.deepEqual(['', 'KALI-7Q4M', 'KALI-BB', 'KALI-7O41'].map(f.codeProblem), ['', '', 'incomplet', 'interdit'], 'A17-17');
  ok('fiche de suivi : un seul code, pas de faux 0 %, âge en mois, format actuel relu');
}
// ---------- 6. Impression ----------
{
  const { imprimerFeuille } = await import('../modules/feuille-impression.js');
  const zone = { childNodes: ['avant'], aria: 'true', replaceChildren(...c) { this.childNodes = c; }, getAttribute() { return this.aria; }, setAttribute(_, v) { this.aria = v; }, removeAttribute() { this.aria = null; } };
  const vrais = [globalThis.setTimeout, globalThis.document, globalThis.window]; const filets = []; let demandes = 0; let casse = false;
  globalThis.setTimeout = (fn, ms) => { filets.push({ fn, ms }); return filets.length; };
  globalThis.document = { title: 'Kalimati', getElementById: () => zone };
  globalThis.window = { print() { demandes += 1; if (casse) throw new Error('non'); }, addEventListener() {}, removeEventListener() {} };
  assert.equal(imprimerFeuille('feuille', { titre: 'Mots dits' }), true); assert.deepEqual(zone.childNodes, ['feuille']);
  assert.equal(imprimerFeuille('feuille 2', { titre: 'Mots dits' }), true, 'A17-32 : un deuxième toucher n’est pas bloqué'); assert.deepEqual(zone.childNodes, ['feuille 2']);
  assert.equal(filets.at(-1).ms, 60000); filets.at(-1).fn();
  assert.deepEqual([zone.childNodes, zone.aria, document.title], [['avant'], 'true', 'Kalimati'], 'A17-32 : sans réponse du téléphone, la page est remise en ordre');
  casse = true; assert.equal(imprimerFeuille('x'), false); assert.deepEqual(zone.childNodes, ['avant']); casse = false;
  globalThis.window.Capacitor = { isNativePlatform: () => true }; globalThis.Capacitor = window.Capacitor; demandes = 0;
  assert.equal(imprimerFeuille('x'), false, 'application des stores : pas d’impression muette'); assert.equal(demandes, 0);
  [globalThis.setTimeout, globalThis.document, globalThis.window] = vrais;
  ok('impression : jamais bloquée, page remise en ordre');
}
process.exit(0);
