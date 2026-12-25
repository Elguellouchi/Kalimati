import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  MEASURE_TYPES,
  MEASURE_ACTIVITIES,
  MEASURE_PLACES,
  isMeasureSessionId,
  validateMeasureSession,
  initMeasureSession,
  getActiveMeasureSession,
  getActiveMeasureSessionId,
  onMeasureSessionChange,
  startMeasureSession,
  finishMeasureSession,
  abandonMeasureSession,
  calculateMeasureSummary,
  buildMeasureSessionSeries,
  findBaselineInterventionBoundary,
  buildMeasureSessionsCsv,
} from '../modules/measure-session.js';

let checks = 0;
async function check(name, fn) {
  await fn();
  checks += 1;
  console.log(`OK ${checks} — ${name}`);
}

const T = (hour, minute = 0, second = 0) => new Date(2026, 10, 30, hour, minute, second).getTime();

const makeSession = (overrides = {}) => ({
  id: 'ms-1764500400000-a1b2c3d4',
  type: 'baseline',
  startTs: T(10),
  endTs: T(10, 10),
  plannedMin: 10,
  observer: 'Az',
  notes: '',
  activity: 'repas',
  place: 'maison',
  ...overrides,
});

let entrySequence = 0;
const makeEntry = ({ session = null, ts = T(10, 1), source = 'enfant', wordIds = ['w-eau'], mode = 'carte' } = {}) => {
  entrySequence += 1;
  return {
    id: `u-${ts}-${entrySequence.toString(16).padStart(8, '0')}`,
    ts,
    day: '2026-11-30',
    wordIds,
    source,
    mode,
    lang: 'fr',
    page: mode === 'phrase' ? 'phrase' : 'base:manger',
    session,
  };
};

const parseCsv = (text) => {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  const source = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < source.length; i += 1) {
    const char = source[i];
    if (quoted) {
      if (char === '"' && source[i + 1] === '"') { cell += '"'; i += 1; }
      else if (char === '"') quoted = false;
      else cell += char;
    } else if (char === '"') quoted = true;
    else if (char === ';') { row.push(cell); cell = ''; }
    else if (char === '\r' && source[i + 1] === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; i += 1; }
    else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
};

const sessionA = makeSession({ id: 'ms-1764500400000-aaaaaaaa', startTs: T(10), endTs: T(10, 10) });
const sessionB = makeSession({ id: 'ms-1764503200000-bbbbbbbb', startTs: T(10, 20), endTs: T(10, 30), type: 'intervention', activity: 'jeu_libre' });
const sessionOpen = makeSession({ id: 'ms-1764511200000-cccccccc', startTs: T(11, 20), endTs: null });

await check('initMeasureSession reprend la séance ouverte et ignore les séances terminées', async () => {
  const open = makeSession({ id: 'ms-1764511200000-1234abcd', startTs: T(11), endTs: null });
  const storage = { async getAll() { return [sessionA, open]; } };
  const active = await initMeasureSession({ storage });
  assert.deepEqual(active, open);
  assert.deepEqual(getActiveMeasureSession(), open);
  assert.equal(getActiveMeasureSessionId(), open.id);
  assert.equal(getActiveMeasureSession().notes, '');
});

await check('initMeasureSession sans séance ouverte remet l’état actif à null', async () => {
  const active = await initMeasureSession({ storage: { async getAll() { return [sessionA, sessionB]; } } });
  assert.equal(active, null);
  assert.equal(getActiveMeasureSessionId(), null);
});

await check('les énumérations du schéma sont exactement celles de la Spec', () => {
  assert.deepEqual(MEASURE_TYPES, ['baseline', 'intervention', 'suivi']);
  assert.deepEqual(MEASURE_ACTIVITIES, ['repas', 'jeu_libre', 'livre', 'bain', 'autre']);
  assert.deepEqual(MEASURE_PLACES, ['maison', 'ecole', 'cabinet']);
});

await check('validateMeasureSession normalise exactement les neuf champs', () => {
  assert.deepEqual(validateMeasureSession(sessionA), sessionA);
});

await check('validateMeasureSession refuse les identifiants, énumérations, dates et durées invalides', () => {
  for (const patch of [
    { id: 'ms-1' },
    { id: 'u-1764500400000-a1b2c3d4' },
    { type: 'mesure' },
    { startTs: 1.5 },
    { startTs: '1764500400000' },
    { endTs: T(10) - 1 },
    { plannedMin: 7 },
    { plannedMin: '10' },
    { activity: 'toutes' },
    { place: 'exterieur' },
    { extra: true },
    { notes: null },
  ]) assert.equal(validateMeasureSession({ ...sessionA, ...patch }), null);
  assert.equal(validateMeasureSession(null), null);
  assert.equal(validateMeasureSession([]), null);
});

await check('validateMeasureSession accepte les initiales Unicode de 2 à 4 lettres et refuse le reste', () => {
  for (const observer of ['Az', 'Éa', 'Ğül', 'علي', 'abcd']) {
    assert.notEqual(validateMeasureSession({ ...sessionA, observer }), null, observer);
  }
  for (const observer of ['A', 'abcde', 'A1', 'A B', '', '  ']) {
    assert.equal(validateMeasureSession({ ...sessionA, observer }), null, observer);
  }
});

await check('validateMeasureSession accepte 500 notes et refuse 501 sans troncature', () => {
  const notes = 'x'.repeat(500);
  assert.deepEqual(validateMeasureSession({ ...sessionA, notes }), { ...sessionA, notes });
  assert.equal(validateMeasureSession({ ...sessionA, notes: 'x'.repeat(501) }), null);
});

await check('isMeasureSessionId n’accepte que le format neutre ms-<horodatage>-<8 hex>', () => {
  assert.equal(isMeasureSessionId('ms-1764500400000-a1b2c3d4'), true);
  assert.equal(isMeasureSessionId('ms-1764500400000-A1B2C3D4'), false);
  assert.equal(isMeasureSessionId('ms-176450040-a1b2c3d4'), false);
  assert.equal(isMeasureSessionId('session-1'), false);
  assert.equal(isMeasureSessionId(null), false);
});

await check('startMeasureSession écrit puis active une séance neutre et prévient les abonnés', async () => {
  const writes = [];
  const events = [];
  const unsubscribe = onMeasureSessionChange((active) => events.push(active));
  const started = await startMeasureSession(
    { type: 'intervention', plannedMin: 15, observer: 'Éa', activity: 'livre', place: 'cabinet' },
    { now: () => T(12), random: () => 0, storage: { async put(session) { writes.push(session); } } },
  );
  assert.deepEqual(started, {
    id: `ms-${T(12)}-00000000`,
    type: 'intervention',
    startTs: T(12),
    endTs: null,
    plannedMin: 15,
    observer: 'Éa',
    notes: '',
    activity: 'livre',
    place: 'cabinet',
  });
  assert.deepEqual(writes, [started]);
  assert.equal(getActiveMeasureSessionId(), started.id);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0], started);

  assert.equal(await startMeasureSession({ type: 'suivi', plannedMin: 5, observer: 'Az', activity: 'repas', place: 'maison' }, { storage: { async put() { assert.fail('écriture interdite'); } } }), null);
  assert.equal(writes.length, 1);

  await finishMeasureSession({ notes: '', endTs: T(12, 5) }, { storage: { async put(session) { writes.push(session); } } });
  assert.equal(events.length, 2);
  assert.equal(events[1], null);
  assert.equal(getActiveMeasureSession(), null);
  unsubscribe();
});

await check('startMeasureSession refuse une saisie invalide sans écrire', async () => {
  let writes = 0;
  for (const input of [
    { type: 'mesure', plannedMin: 10, observer: 'Az', activity: 'repas', place: 'maison' },
    { type: 'suivi', plannedMin: 7, observer: 'Az', activity: 'repas', place: 'maison' },
    { type: 'suivi', plannedMin: 5, observer: 'A', activity: 'repas', place: 'maison' },
    { type: 'suivi', plannedMin: 5, observer: 'Az', activity: 'repas', place: 'jardin' },
  ]) {
    assert.equal(await startMeasureSession(input, { storage: { async put() { writes += 1; } } }), null);
  }
  assert.equal(writes, 0);
});

await check('un échec d’écriture au démarrage laisse la séance inactive', async () => {
  await assert.rejects(
    startMeasureSession(
      { type: 'baseline', plannedMin: 5, observer: 'Az', activity: 'bain', place: 'maison' },
      { now: () => T(13), random: () => 0.25, storage: { async put() { throw new Error('écriture refusée'); } } },
    ),
    /écriture refusée/,
  );
  assert.equal(getActiveMeasureSessionId(), null);
});

await check('finishMeasureSession sans séance active ne fait rien', async () => {
  let writes = 0;
  assert.equal(await finishMeasureSession({ notes: 'Note neutre', endTs: T(13) }, { storage: { async put() { writes += 1; } } }), null);
  assert.equal(writes, 0);
});

await check('finishMeasureSession refuse des notes trop longues ou une fin antérieure au début', async () => {
  const writes = [];
  await startMeasureSession(
    { type: 'suivi', plannedMin: 5, observer: 'Az', activity: 'repas', place: 'maison' },
    { now: () => T(14), random: () => 0.5, storage: { async put(session) { writes.push(session); } } },
  );
  assert.equal(await finishMeasureSession({ notes: 'x'.repeat(501), endTs: T(14, 5) }, { storage: { async put() { assert.fail('écriture interdite'); } } }), null);
  assert.equal(await finishMeasureSession({ notes: 'Note neutre', endTs: T(13, 59) }, { storage: { async put() { assert.fail('écriture interdite'); } } }), null);
  assert.equal(getActiveMeasureSessionId(), `ms-${T(14)}-80008000`);

  const finished = await finishMeasureSession({ notes: 'Note neutre', endTs: T(14, 5) }, { storage: { async put(session) { writes.push(session); } } });
  assert.equal(finished.endTs, T(14, 5));
  assert.equal(finished.notes, 'Note neutre');
  assert.equal(writes.length, 2);
  assert.equal(getActiveMeasureSessionId(), null);
});

await check('calculateMeasureSummary filtre par séance et par temps et compte enfant/modèle', () => {
  const entries = [
    makeEntry({ session: sessionA.id, ts: T(10, 1), source: 'enfant', wordIds: ['w-eau', 'w-pain'] }),
    makeEntry({ session: sessionA.id, ts: T(10, 5), source: 'enfant', wordIds: ['w-eau'], mode: 'phrase' }),
    makeEntry({ session: sessionA.id, ts: T(10, 6), source: 'modele', wordIds: ['w-eau', 'w-non'] }),
    makeEntry({ session: null, ts: T(10, 2), source: 'enfant', wordIds: ['w-ou'] }),
    makeEntry({ session: sessionB.id, ts: T(10, 3), source: 'enfant', wordIds: ['w-ou'] }),
    makeEntry({ session: sessionA.id, ts: T(9, 59), source: 'enfant', wordIds: ['w-ou'] }),
    makeEntry({ session: sessionA.id, ts: T(10, 11), source: 'enfant', wordIds: ['w-ou'] }),
  ];
  assert.deepEqual(calculateMeasureSummary(sessionA, entries), {
    messagesEnfant: 2,
    messagesModele: 1,
    motsDifferentsEnfant: 2,
    dureeReelleSec: 600,
  });
});

await check('calculateMeasureSummary plafonne une séance ouverte à l’instant fourni', () => {
  const open = makeSession({ id: 'ms-1764507600000-dddddddd', startTs: T(11), endTs: null });
  const entries = [
    makeEntry({ session: open.id, ts: T(11, 1), source: 'enfant', wordIds: ['w-eau'] }),
    makeEntry({ session: open.id, ts: T(11, 3), source: 'enfant', wordIds: ['w-eau'] }),
  ];
  assert.deepEqual(calculateMeasureSummary(open, entries, { now: T(11, 1, 30) }), {
    messagesEnfant: 1,
    messagesModele: 0,
    motsDifferentsEnfant: 1,
    dureeReelleSec: 90,
  });
});

await check('buildMeasureSessionSeries garde une activité, les séances terminées, triées', () => {
  const entries = [
    makeEntry({ session: sessionA.id, ts: T(10, 1), source: 'enfant' }),
    makeEntry({ session: sessionA.id, ts: T(10, 2), source: 'enfant' }),
    makeEntry({ session: sessionA.id, ts: T(10, 3), source: 'modele' }),
    makeEntry({ session: sessionB.id, ts: T(10, 21), source: 'enfant' }),
    makeEntry({ session: sessionB.id, ts: T(10, 22), source: 'enfant' }),
    makeEntry({ session: sessionB.id, ts: T(10, 23), source: 'enfant' }),
    makeEntry({ session: sessionB.id, ts: T(10, 24), source: 'enfant' }),
    makeEntry({ session: sessionB.id, ts: T(10, 25), source: 'enfant' }),
  ];
  const intervention = makeSession({ id: 'ms-1764507600000-eeeeeeee', type: 'intervention', startTs: T(11), endTs: T(11, 10), activity: 'repas' });
  entries.push(
    makeEntry({ session: intervention.id, ts: T(11, 1), source: 'enfant' }),
    makeEntry({ session: intervention.id, ts: T(11, 2), source: 'enfant' }),
    makeEntry({ session: intervention.id, ts: T(11, 3), source: 'enfant' }),
  );
  const followup = makeSession({ id: 'ms-1764514800000-ffffffff', type: 'suivi', startTs: T(12), endTs: T(12, 10), activity: 'repas' });
  entries.push(makeEntry({ session: followup.id, ts: T(12, 1), source: 'enfant' }));

  const series = buildMeasureSessionSeries([followup, sessionOpen, sessionB, intervention, sessionA], entries, { activity: 'repas', now: T(13) });
  assert.deepEqual(series.map((point) => point.id), [sessionA.id, intervention.id, followup.id]);
  assert.deepEqual(series.map((point) => point.messagesEnfant), [2, 3, 1]);
  assert.deepEqual(series.map((point) => point.type), ['baseline', 'intervention', 'suivi']);
  assert.equal(findBaselineInterventionBoundary(series), 1);
  assert.throws(() => buildMeasureSessionSeries([sessionA], entries, {}), TypeError);
});

await check('findBaselineInterventionBoundary ne trace rien sans passage baseline → intervention', () => {
  assert.equal(findBaselineInterventionBoundary([]), null);
  assert.equal(findBaselineInterventionBoundary([{ type: 'baseline' }]), null);
  assert.equal(findBaselineInterventionBoundary([{ type: 'baseline' }, { type: 'baseline' }, { type: 'suivi' }]), null);
  assert.equal(findBaselineInterventionBoundary([{ type: 'intervention' }, { type: 'baseline' }]), null);
  assert.equal(findBaselineInterventionBoundary([{ type: 'baseline' }, { type: 'suivi' }, { type: 'intervention' }]), null);
  assert.equal(findBaselineInterventionBoundary([{ type: 'baseline' }, { type: 'baseline' }, { type: 'intervention' }]), 2);
});

await check('buildMeasureSessionsCsv trie les séances terminées et exclut notes, initiales et mots', () => {
  const notes = 'Note locale à ne pas exporter';
  const exportsA = makeSession({ ...sessionA, observer: 'Qz', notes });
  const exportsFollowup = makeSession({
    id: 'ms-1764514800000-99999999',
    type: 'suivi',
    startTs: T(12),
    endTs: T(12, 15),
    plannedMin: 15,
    observer: 'Qz',
    notes,
    activity: 'jeu_libre',
    place: 'ecole',
  });
  const entries = [
    makeEntry({ session: sessionA.id, ts: T(10, 1), source: 'enfant', wordIds: ['w-eau'] }),
    makeEntry({ session: sessionA.id, ts: T(10, 2), source: 'modele', wordIds: ['w-pain'] }),
    makeEntry({ session: exportsFollowup.id, ts: T(12, 1), source: 'enfant', wordIds: ['w-ou'] }),
  ];
  const csv = buildMeasureSessionsCsv([exportsFollowup, sessionOpen, exportsA], entries, { date: new Date(2026, 10, 30) });
  assert.equal(csv.filename, 'kalimati-seances-2026-11-30.csv');
  assert.equal(csv.content.startsWith('\uFEFF'), true);
  assert.equal(csv.content.includes('\r\n'), true);
  const rows = parseCsv(csv.content);
  assert.deepEqual(rows[0], ['id', 'type', 'startTs', 'endTs', 'plannedMin', 'activity', 'place', 'duree_reelle_sec', 'messages_enfant', 'messages_modele', 'mots_differents_enfant']);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[1], [
    exportsA.id, 'baseline', String(exportsA.startTs), String(exportsA.endTs), '10', 'repas', 'maison', '600', '1', '1', '1',
  ]);
  assert.deepEqual(rows[2], [
    exportsFollowup.id, 'suivi', String(exportsFollowup.startTs), String(exportsFollowup.endTs), '15', 'jeu_libre', 'ecole', '900', '1', '0', '1',
  ]);
  for (const forbidden of [notes, 'Qz', 'w-eau', 'w-pain', 'w-ou', 'observer', 'notes']) {
    assert.equal(csv.content.includes(forbidden), false, forbidden);
  }
});

await check('le CSV neutralise une cellule qui ressemble à une formule de tableur', async () => {
  // Lecture T08 : la vraie fonction csvCell est exécutée. Avant, seul son texte était cherché dans le fichier.
  const source = (await readFile(new URL('../modules/measure-session.js', import.meta.url), 'utf8')).replace(/\r\n/g, '\n');
  const code = /^function csvCell\(value\) \{\n[\s\S]*?\n\}$/m.exec(source);
  assert.ok(code, 'csvCell introuvable dans measure-session.js');
  const csvCell = new Function(`${code[0]}; return csvCell;`)();
  for (const start of ['=', '+', '-', '@']) assert.equal(csvCell(`${start}1+1`), `'${start}1+1`, `« ${start} » en tête`);
  assert.equal(csvCell('\t=1'), "'\t=1", 'tabulation en tête');
  assert.equal(csvCell('\r=1'), '"\'\r=1"', 'retour chariot en tête');
  assert.equal(csvCell('a;"b"'), '"a;""b"""', 'séparateur et guillemets protégés');
  assert.equal(csvCell('repas'), 'repas');
  assert.match(source, /\]\.map\(csvCell\)\.join\(';'\)/, 'chaque ligne exportée passe par csvCell');
});

await check('R1 — la fin fige les comptes dans la fiche et le journal effacé ne les remet pas à zéro', async () => {
  const writes = [];
  const storage = { async put(session) { writes.push(session); } };
  const start = T(15);
  const id = `ms-${start}-00000000`;
  await startMeasureSession(
    { type: 'baseline', plannedMin: 10, observer: 'Az', activity: 'repas', place: 'maison' },
    { now: () => start, random: () => 0, storage },
  );
  const entries = [
    makeEntry({ session: id, ts: start + 60000, source: 'enfant', wordIds: ['w-eau', 'w-pain'] }),
    makeEntry({ session: id, ts: start + 240000, source: 'enfant', wordIds: ['w-eau'], mode: 'phrase' }), // 11.11 : trois minutes après le toucher, c'est un nouveau message
    makeEntry({ session: id, ts: start + 180000, source: 'modele', wordIds: ['w-eau'] }),
  ];
  const finished = await finishMeasureSession({ notes: '', endTs: start + 600000 }, { entries, storage });
  assert.equal(finished.messagesEnfant, 2);
  assert.equal(finished.messagesModele, 1);
  assert.equal(finished.motsDifferentsEnfant, 2);
  assert.equal(finished.dureeReelleSec, 600);
  assert.deepEqual(validateMeasureSession(finished), finished);
  // Journal effacé : les comptes figés restent ceux de la séance.
  assert.deepEqual(calculateMeasureSummary(finished, [], { now: start + 999999 }), {
    messagesEnfant: 2,
    messagesModele: 1,
    motsDifferentsEnfant: 2,
    dureeReelleSec: 600,
  });
  // Un résumé partiel ou négatif est refusé.
  const partial = { ...finished };
  delete partial.messagesEnfant;
  assert.equal(validateMeasureSession(partial), null);
  assert.equal(validateMeasureSession({ ...finished, messagesEnfant: -1 }), null);
});

await check('R3 — abandonMeasureSession ferme la séance même si l’horloge recule sous le début', async () => {
  const writes = [];
  const storage = { async put(session) { writes.push(session); } };
  const start = T(16);
  await startMeasureSession(
    { type: 'suivi', plannedMin: 5, observer: 'Az', activity: 'repas', place: 'maison' },
    { now: () => start, random: () => 0, storage },
  );
  assert.equal(getActiveMeasureSessionId(), `ms-${start}-00000000`);
  const abandoned = await abandonMeasureSession({ now: () => T(15), storage });
  assert.notEqual(abandoned, null);
  assert.equal(abandoned.endTs, start);
  assert.equal(abandoned.abandonnee, true, 'la séance abandonnée porte sa marque : elle ne comptera dans aucune mesure');
  assert.equal(getActiveMeasureSessionId(), null);
  // Une nouvelle séance peut démarrer après l'abandon.
  const next = await startMeasureSession(
    { type: 'suivi', plannedMin: 5, observer: 'Az', activity: 'repas', place: 'maison' },
    { now: () => T(17), random: () => 0, storage },
  );
  assert.notEqual(next, null);
  await abandonMeasureSession({ now: () => T(18), storage });
});

console.log(`\n${checks} vérifications — test-measure-session.mjs`);
