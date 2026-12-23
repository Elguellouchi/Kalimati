import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  localDay,
  retentionCutoff,
  validateUtteranceLogEntry,
  buildUtteranceEntry,
  createUtteranceLogController,
} from '../modules/utterance-log.js';

let checks = 0;
async function check(name, fn) {
  await fn();
  checks += 1;
  console.log(`OK ${checks} — ${name}`);
}

const settle = async () => {
  for (let i = 0; i < 5; i += 1) await Promise.resolve();
};

function harness(overrides = {}) {
  let now = new Date(2026, 10, 28, 12, 0, 0).getTime();
  let timerId = 0;
  const timers = new Map();
  const writes = [];
  const clears = [];
  const purges = [];
  const settings = [];
  const diagnostics = [];
  let failWrite = false;
  const listeners = new Map();
  const target = {
    visibilityState: 'visible',
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
    dispatch(type) {
      if (type === 'visibilitychange') target.visibilityState = 'hidden';
      for (const fn of listeners.get(type) || []) fn({ type });
    },
  };
  const storage = {
    async putLogs(entries) {
      if (failWrite) throw new Error('write failed');
      writes.push(entries.map((entry) => ({ ...entry, wordIds: [...entry.wordIds] })));
    },
    async clearLogs() { clears.push(now); },
    async purgeBefore(day) { purges.push(day); },
  };
  let randomStep = 1;
  const controller = createUtteranceLogController({
    storage,
    now: () => now,
    date: () => new Date(now),
    random: () => (randomStep++ % 1000) / 1000,
    setTimer(fn, ms) { const id = ++timerId; timers.set(id, { fn, due: now + ms }); return id; },
    clearTimer(id) { timers.delete(id); },
    saveEnabled: async (enabled) => { settings.push(enabled); },
    visibilityTarget: target,
    onDiagnostic: (...args) => diagnostics.push(args),
    flushMs: 5000,
    ...overrides,
  });
  return {
    controller, storage, writes, clears, purges, settings, diagnostics, target, timers,
    setNow(value) { now = value; },
    setFailWrite(value) { failWrite = value; },
    advance(ms) {
      const end = now + ms;
      while (true) {
        const due = [...timers.entries()].filter(([, timer]) => timer.due <= end).sort((a, b) => a[1].due - b[1].due)[0];
        if (!due) break;
        const [id, timer] = due;
        timers.delete(id);
        now = timer.due;
        timer.fn();
      }
      now = end;
    },
  };
}

function parseCsv(text) {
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
}

const card = (id = 'w-eau', wordId = id, extra = false) => ({ id, wordId, extra, fr: 'texte-neutre' });

let statSequence = 0;
const statEntry = (day, source, mode, wordIds) => {
  statSequence += 1;
  const ts = new Date(`${day}T12:00:00`).getTime();
  return {
    id: `u-${ts}-${statSequence.toString(16).padStart(8, '0')}`,
    ts,
    day,
    wordIds,
    source,
    mode,
    lang: 'dr',
    page: mode === 'phrase' ? 'phrase' : 'base:manger',
    session: null,
  };
};

const statCards = [
  { id: 'c-stat-eau', wordId: 'w-eau', fr: 'Libellé neutre eau', lexicon: { wordId: 'w-eau', fr: 'Libellé neutre eau', fonction: 'commentaire' } },
  { id: 'c-stat-vouloir', wordId: 'w-vouloir', fr: 'Libellé neutre vouloir', lexicon: { wordId: 'w-vouloir', fr: 'Libellé neutre vouloir', fonction: 'demande' } },
  { id: 'c-stat-pain', wordId: 'w-pain', fr: 'Libellé neutre pain', lexicon: { wordId: 'w-pain', fr: 'Libellé neutre pain', fonction: 'demande' } },
  { id: 'c-stat-non', wordId: 'w-non', fr: 'Libellé neutre non', lexicon: { wordId: 'w-non', fr: 'Libellé neutre non', fonction: 'refus' } },
  { id: 'c-stat-bonjour', wordId: 'w-bonjour', fr: 'Libellé neutre bonjour', lexicon: { wordId: 'w-bonjour', fr: 'Libellé neutre bonjour', fonction: 'social' } },
  { id: 'c-stat-ou', wordId: 'w-ou', fr: 'Libellé neutre ou', lexicon: { wordId: 'w-ou', fr: 'Libellé neutre ou', fonction: 'question' } },
  { id: 'c-stat-dormir', wordId: 'w-dormir', fr: 'Libellé neutre dormir', lexicon: { wordId: 'w-dormir', fr: 'Libellé neutre dormir', fonction: 'commentaire' } },
  { id: 'c-stat-perdu', wordId: 'w-perdu', fr: 'Libellé neutre perdu', lexicon: { wordId: 'w-perdu', fr: 'Libellé neutre perdu', fonction: 'demande' } },
  { id: 'w-eau', wordId: 'w-eau', fr: 'Conflit neutre', fonction: 'refus' },
  { id: 'c-stat-local', wordId: 'w-local', fr: 'Libellé neutre local' },
];

const fixtureEntries = [
  statEntry('2026-10-20', 'enfant', 'carte', ['w-dormir']),
  statEntry('2026-10-20', 'modele', 'carte', ['w-dormir']),
  statEntry('2026-11-10', 'enfant', 'phrase', ['w-eau']),
  statEntry('2026-11-15', 'enfant', 'carte', ['w-pain']),
  statEntry('2026-10-01', 'enfant', 'carte', ['w-perdu']),
  statEntry('2026-11-10', 'modele', 'carte', ['w-vouloir']),
  statEntry('2026-11-05', 'enfant', 'carte', ['w-absent']),
  statEntry('2026-11-22', 'enfant', 'carte', ['w-eau']),
  statEntry('2026-11-22', 'enfant', 'phrase', ['w-vouloir', 'w-eau']),
  statEntry('2026-11-23', 'enfant', 'carte', ['w-pain']),
  statEntry('2026-11-24', 'enfant', 'phrase', ['w-vouloir', 'w-pain']),
  statEntry('2026-11-25', 'enfant', 'carte', ['w-non']),
  statEntry('2026-11-26', 'enfant', 'phrase', ['w-bonjour', 'w-eau']),
  statEntry('2026-11-27', 'enfant', 'carte', ['w-ou']),
  statEntry('2026-11-28', 'enfant', 'phrase', ['w-vouloir', 'w-ou']),
  statEntry('2026-11-28', 'enfant', 'carte', ['w-absent']),
  statEntry('2026-11-22', 'modele', 'carte', ['w-vouloir']),
  statEntry('2026-11-23', 'modele', 'phrase', ['w-bonjour', 'w-pain']),
  statEntry('2026-11-25', 'modele', 'carte', ['w-non']),
  statEntry('2026-11-27', 'modele', 'phrase', ['w-vouloir', 'w-eau']),
];


await check('le schéma supprime les champs inconnus et conserve exactement les neuf champs', () => {
  const raw = {
    id: 'u-1764000000000-a1b2c3d4', ts: 1764000000000, day: '2026-11-24',
    wordIds: ['w-vouloir', 'w-eau'], source: 'enfant', mode: 'phrase', lang: 'dr',
    page: 'phrase', session: null, text: 'à supprimer', childName: 'à supprimer', audio: new Blob(['x']),
  };
  assert.deepEqual(validateUtteranceLogEntry(raw), {
    id: raw.id, ts: raw.ts, day: raw.day, wordIds: raw.wordIds,
    source: raw.source, mode: raw.mode, lang: raw.lang, page: raw.page, session: null,
  });
});

await check('le jour et la rétention utilisent le calendrier local', () => {
  // Le serveur qui lance les tests est à l'heure UTC : sans fuseau choisi ici, une erreur « jour UTC » ne se voyait pas.
  const depart = process.env.TZ;
  try {
    for (const zone of ['UTC', 'Africa/Casablanca', 'America/Los_Angeles', 'Pacific/Auckland']) {
      process.env.TZ = zone;
      assert.equal(localDay(new Date(2026, 0, 2, 0, 30)), '2026-01-02', zone);
      assert.equal(localDay(new Date(2026, 11, 31, 23, 59)), '2026-12-31', zone);
      assert.equal(retentionCutoff(new Date(2026, 10, 28, 23, 59)), '2025-10-25', zone);
      assert.equal(retentionCutoff(new Date(2026, 10, 28, 0, 1)), '2025-10-25', zone);
    }
  } finally {
    if (depart === undefined) delete process.env.TZ; else process.env.TZ = depart;
  }
});

await check('la validation refuse les types, énumérations, jours, pages et séances invalides', () => {
  const valid = {
    id: 'u-1764000000000-a1b2c3d4', ts: 1764000000000, day: '2026-11-24',
    wordIds: ['w-eau'], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger', session: null,
  };
  assert.ok(validateUtteranceLogEntry(valid), 'la fiche de départ est valide : chaque refus vient bien du champ changé');
  for (const patch of [
    { id: 'x-1' }, { ts: 1.5 }, { day: '2026-02-30' }, { wordIds: [] },
    { source: 'parent' }, { mode: 'jeu' }, { lang: 'français' },
    { page: 'texte libre' }, { session: 'session-1' }, { session: 'ms-1-abcdef01' },
    { session: 'ms-1764000000000-ABCDEF01' }, { session: 42 }, { session: undefined },
  ]) assert.equal(validateUtteranceLogEntry({ ...valid, ...patch }), null);
  // Une phrase a 64 mots au plus ; une carte a un seul mot.
  const phrase = { ...valid, mode: 'phrase', page: 'phrase' };
  assert.ok(validateUtteranceLogEntry({ ...phrase, wordIds: Array(64).fill('w-eau') }));
  assert.equal(validateUtteranceLogEntry({ ...phrase, wordIds: Array(65).fill('w-eau') }), null);
  assert.equal(validateUtteranceLogEntry({ ...valid, wordIds: ['w-eau', 'w-pain'] }), null);
  assert.equal(validateUtteranceLogEntry({ ...valid, wordIds: ['mot avec texte'] }), null);
});

await check('la validation accepte et conserve une séance de mesure valide', () => {
  const session = 'ms-1764000000000-abcdef01';
  const entry = validateUtteranceLogEntry({
    id: 'u-1764000000000-a1b2c3d4', ts: 1764000000000, day: '2026-11-24',
    wordIds: ['w-eau'], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger', session,
  });
  assert.equal(entry.session, session);
  assert.deepEqual(Object.keys(entry).sort(), ['day', 'id', 'lang', 'mode', 'page', 'session', 'source', 'ts', 'wordIds']);
});

await check('la construction rattache la séance valide et reste sans séance sinon', () => {
  const session = 'ms-1764000000000-abcdef01';
  const context = { cards: [card()], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' };
  const stamp = { now: () => 1764000000000, date: () => new Date(2026, 10, 24, 12), random: () => 0.5 };
  assert.equal(buildUtteranceEntry(context, { ...stamp, session }).session, session);
  assert.equal(buildUtteranceEntry(context, stamp).session, null);
  assert.equal(buildUtteranceEntry(context, { ...stamp, session: 'session-1' }).session, null);
});

await check('la construction résout wordId, exclut extra et ne conserve aucun texte de mot', () => {
  const entry = buildUtteranceEntry({
    cards: [card('c-local', 'w-vouloir'), card('mot:libre', null, true)],
    source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger',
  }, { now: () => 1764000000000, date: () => new Date(2026, 10, 24, 12), random: () => 0.5 });
  assert.deepEqual(entry.wordIds, ['w-vouloir']);
  assert.equal(entry.day, '2026-11-24');
  assert.match(entry.id, /^u-1764000000000-[a-f0-9]{8}$/);
  assert.equal(JSON.stringify(entry).includes('texte-neutre'), false);
  assert.equal(buildUtteranceEntry({ cards: [card('x', 'x', true)], source: 'enfant', mode: 'carte', lang: 'fr', page: 'toilet' }), null);
});

await check('une phrase conserve les doublons et est limitée à 64 identifiants', () => {
  const cards = Array.from({ length: 65 }, (_, i) => card(`w-mot-${i}`));
  const entry = buildUtteranceEntry({ cards, source: 'modele', mode: 'phrase', lang: 'dr', page: 'phrase' });
  assert.equal(entry.wordIds.length, 64);
  const repeated = buildUtteranceEntry({ cards: [card(), card()], source: 'enfant', mode: 'phrase', lang: 'fr', page: 'phrase' });
  assert.deepEqual(repeated.wordIds, ['w-eau', 'w-eau']);
});

await check('50 appels synchrones produisent 50 entrées sans écriture préalable ni déduplication', () => {
  const h = harness();
  for (let i = 0; i < 50; i += 1) h.controller.record({ cards: [card(`w-mot-${i}`)], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  assert.equal(h.controller.queueSize(), 50);
  assert.equal(new Set(h.controller.queueEntries().map((entry) => entry.id)).size, 50);
  assert.equal(h.writes.length, 0);
});

await check('le contrôleur lit la séance au moment de chaque parole, sans la stocker', () => {
  let active = null;
  const h = harness({ getSession: () => active });
  h.controller.record({ cards: [card()], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  active = 'ms-1764000000000-abcdef01';
  h.controller.record({ cards: [card()], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  const [before, after] = h.controller.queueEntries();
  assert.equal(before.session, null);
  assert.equal(after.session, active);
});

await check('une séance absente, invalide ou en erreur ne fait jamais perdre une parole', () => {
  const throwing = harness({ getSession: () => { throw new Error('indisponible'); } });
  throwing.controller.record({ cards: [card('w-pain')], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  assert.equal(throwing.controller.queueSize(), 1);
  assert.equal(throwing.controller.queueEntries()[0].session, null);
  const invalid = harness({ getSession: () => 'session-1' });
  invalid.controller.record({ cards: [card('w-pain')], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  assert.equal(invalid.controller.queueEntries()[0].session, null);
});

await check('sans contrôleur de séance, les entrées restent sans séance', () => {
  const h = harness();
  h.controller.record({ cards: [card()], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  assert.equal(h.controller.queueEntries()[0].session, null);
});

await check('le flush est groupé après 5 secondes puis au passage en arrière-plan', async () => {
  const h = harness();
  h.controller.record({ cards: [card()], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  h.advance(4999);
  await settle();
  assert.equal(h.writes.length, 0);
  h.advance(1);
  await settle();
  assert.equal(h.writes.length, 1);
  assert.equal(h.writes[0].length, 1);
  h.controller.record({ cards: [card('w-pain')], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  h.target.dispatch('visibilitychange');
  await settle();
  assert.equal(h.writes.length, 2);
  assert.equal(h.writes[1][0].wordIds[0], 'w-pain');
});

await check('les écritures qui se chevauchent ne créent pas deux transactions', async () => {
  let release;
  let calls = 0;
  const h = harness({ storage: {
    putLogs: () => { calls += 1; return new Promise((resolve) => { release = resolve; }); },
    clearLogs: async () => {}, purgeBefore: async () => {},
  } });
  h.controller.record({ cards: [card()], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  const first = h.controller.flush();
  await settle();
  const second = h.controller.flush();
  assert.equal(calls, 1);
  release();
  await Promise.all([first, second]);
  assert.equal(h.controller.queueSize(), 0);
});

await check('un échec conserve la file, permet une reprise et produit un diagnostic anonyme', async () => {
  const h = harness();
  h.controller.record({ cards: [card('w-vouloir')], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  h.setFailWrite(true);
  await h.controller.flush();
  assert.equal(h.controller.queueSize(), 1);
  assert.equal(h.diagnostics.length, 1);
  assert.equal(JSON.stringify(h.diagnostics).includes('w-vouloir'), false);
  assert.equal(JSON.stringify(h.diagnostics).includes('u-'), false);
  h.setFailWrite(false);
  await h.controller.flush();
  assert.equal(h.controller.queueSize(), 0);
});

await check('désactiver écrit la file acceptée sans effacer l’historique, réactiver reprend', async () => {
  const h = harness();
  h.controller.record({ cards: [card()], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  await h.controller.setEnabled(false);
  assert.equal(h.settings.at(-1), false);
  assert.equal(h.writes.length, 1);
  assert.equal(h.controller.queueSize(), 0);
  h.controller.record({ cards: [card('w-pain')], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  assert.equal(h.controller.queueSize(), 0);
  assert.equal(h.clears.length, 0);
  await h.controller.setEnabled(true);
  h.controller.record({ cards: [card('w-pain')], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  assert.equal(h.controller.queueSize(), 1);
});

await check('la purge conserve J−399 et supprime strictement avant J−399', async () => {
  const h = harness();
  await h.controller.purge();
  assert.deepEqual(h.purges, ['2025-10-25']);
});

await check('l’effacement coordonne l’écriture en cours et conserve les entrées post-effacement', async () => {
  let releaseWrite;
  let calls = 0;
  const ecrits = [];
  const h = harness({ storage: {
    putLogs: (entries) => {
      calls += 1;
      ecrits.push(entries.flatMap((entry) => entry.wordIds));
      if (calls === 1) return new Promise((resolve) => { releaseWrite = () => resolve(entries); });
      return Promise.resolve(entries);
    },
    clearLogs: async () => { h.clears.push(1); },
    purgeBefore: async () => {},
  } });
  h.controller.record({ cards: [card('w-avant')], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  const writing = h.controller.flush();
  await settle();
  const clearing = h.controller.clear();
  h.controller.record({ cards: [card('w-apres')], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  assert.equal(h.controller.queueSize(), 1);
  releaseWrite();
  await writing;
  await clearing;
  assert.equal(h.clears.length, 1);
  await h.controller.flush();
  assert.equal(h.controller.queueSize(), 0);
  assert.equal(calls, 2);
  assert.deepEqual(ecrits, [['w-avant'], ['w-apres']], 'après l’effacement, seul le mot dit ensuite est écrit');
});

await check('recordUtterance ne dépend jamais de la résolution du stockage', async () => {
  let appels = 0;
  const h = harness({ storage: {
    putLogs: () => { appels += 1; return new Promise(() => {}); }, clearLogs: async () => {}, purgeBefore: async () => {},
  } });
  // Pas de chronomètre : la fiche est rendue tout de suite (pas une promesse), avant tout appel au stockage.
  const returned = h.controller.record({ cards: [card()], source: 'enfant', mode: 'carte', lang: 'fr', page: 'base:manger' });
  assert.deepEqual(returned.wordIds, ['w-eau']);
  assert.equal(appels, 0, 'aucune écriture pendant le toucher');
  const pending = h.controller.flush();
  await settle();
  assert.equal(h.controller.flushing(), true);
  assert.ok(pending instanceof Promise);
});

// a est écrit avant b, et les deux existent (sans cela, un texte absent donnait −1, donc « avant »).
const avant = (source, a, b) => {
  const [i, j] = [source.indexOf(a), source.indexOf(b)];
  assert.ok(i >= 0, `texte introuvable : ${a}`);
  assert.ok(j > i, `« ${b} » doit venir après « ${a} »`);
};

await check('les frontières de parole gardent la parole avant le journal et excluent le parent', async () => {
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const strip = await readFile(new URL('../modules/strip-controller.js', import.meta.url), 'utf8');
  const speech = await readFile(new URL('../speech.js', import.meta.url), 'utf8');
  assert.ok(app.includes("from './modules/utterance-log.js'"));
  assert.ok(strip.includes('const speaking = sayCards(state.strip'));
  const phraseSetup = strip.slice(strip.indexOf('function setupStrip'));
  avant(phraseSetup, 'const speaking = sayCards(state.strip', 'recordUtterance({ cards: state.strip');
  assert.equal(speech.includes('recordUtterance'), false);
  const cardTap = app.slice(app.indexOf('function onCardTap'), app.indexOf('const tappableCard'));
  const parentReturn = cardTap.indexOf('if (state.parent)');
  const journal = cardTap.indexOf('recordUtterance(');
  assert.ok(parentReturn >= 0 && journal > parentReturn);
  // Dans le toucher de l'enfant lui-même : la carte parle, puis le mot est noté (cherché dans tout app.js, le premier « sayCard » était ailleurs).
  avant(cardTap, 'earlyVoice.confirm(element, () => { tapFeedback(element); stopSpeaking(); sayCard(card, state.lang); });', 'recordUtterance({ cards: [journalCard]');
  assert.ok(cardTap.includes('const journalCard = isFallbackMode() ? null : stableJournalCard(card);'));
  assert.ok(cardTap.includes("if (journalCard) recordUtterance({ cards: [journalCard], source: state.modeling ? 'modele' : 'enfant'"));
  assert.ok(strip.includes('if (!state.parent && !isFallbackMode()) recordUtterance({ cards: state.strip'));
});

await check('Supabase et la sauvegarde par défaut excluent le journal et son réglage', async () => {
  const cloud = await readFile(new URL('../modules/cloud-sync.js', import.meta.url), 'utf8');
  const backupUi = await readFile(new URL('../modules/backup-ui.js', import.meta.url), 'utf8');
  const app = await readFile(new URL('../app.js', import.meta.url), 'utf8');
  const { buildBackupFile } = await import('../backup.js');
  const settings = { lang: 'fr', utteranceJournalEnabled: false };
  const file = await buildBackupFile({ cards: [], settings });
  const payload = JSON.parse(await file.text());
  assert.equal(/utterance[_A-Z]|utteranceLog/i.test(cloud), false);
  assert.equal(Object.hasOwn(payload, 'utteranceLogs'), false);
  assert.equal(JSON.stringify(payload).includes('utteranceJournalEnabled'), false);
  assert.equal(cloud.includes('utteranceJournalEnabled'), false);
  assert.equal(app.includes('utteranceJournalEnabled'), false);
  assert.equal(backupUi.includes('utteranceJournalEnabled'), false);
  assert.deepEqual(settings, { lang: 'fr', utteranceJournalEnabled: false });
});

await check('la base cible est v13 avec store utterance_log, index day/ts/session et measure_sessions', async () => {
  const db = await readFile(new URL('../db.js', import.meta.url), 'utf8');
  assert.match(db, /const DB_VERSION = 13;/);
  assert.match(db, /createObjectStore\('utterance_log', \{ keyPath: 'id' \}\)/);
  assert.match(db, /createIndex\('day', 'day'\)/);
  assert.match(db, /createIndex\('ts', 'ts'\)/);
  assert.match(db, /createIndex\('session', 'session'\)/);
  assert.match(db, /createObjectStore\('measure_sessions', \{ keyPath: 'id' \}\)/);
  const measureStore = db.slice(db.indexOf("createObjectStore('measure_sessions'"));
  for (const index of ['startTs', 'activity', 'type']) {
    assert.match(measureStore, new RegExp(`createIndex\\('${index}', '${index}'\\)`), `index ${index} absent de measure_sessions`);
  }
  avant(db, 'if (oldVersion < 11 && transaction)', "createObjectStore('utterance_log'");
});

await check('4b — état du réglage lisible sans changer la file', async () => {
  const h = harness();
  assert.equal(h.controller.enabled(), true);
  await h.controller.setEnabled(false);
  assert.equal(h.controller.enabled(), false);
  await h.controller.setEnabled(true);
  assert.equal(h.controller.enabled(), true);
});

let statsApi;
await check('4b — périodes 7, 30 et Tout sur le calendrier local', async () => {
  statsApi = await import('../modules/utterance-stats.js');
  const date = new Date(2026, 10, 28, 12);
  assert.deepEqual(statsApi.periodBounds('7', date), { startDay: '2026-11-22', endDay: '2026-11-28' });
  assert.deepEqual(statsApi.periodBounds('30', date), { startDay: '2026-10-30', endDay: '2026-11-28' });
  assert.deepEqual(statsApi.periodBounds('all', date), { startDay: null, endDay: '2026-11-28' });
});

const statDate = new Date(2026, 10, 28, 12);
const fixedStats = () => statsApi.calculateUtteranceStats(fixtureEntries, { period: '7', date: statDate, cards: statCards });

await check('4b — jeu fixe enfant : messages, cartes, phrases, distincts, nouveaux et occurrences', () => {
  const stats = fixedStats();
  assert.equal(stats.startDay, '2026-11-22');
  assert.equal(stats.endDay, '2026-11-28');
  assert.deepEqual({
    messages: stats.enfant.messages,
    cards: stats.enfant.cards,
    phrases: stats.enfant.phrases,
    distinct: stats.enfant.distinct,
    newWords: stats.enfant.newWords,
    occurrences: stats.enfant.occurrences,
  }, { messages: 9, cards: 5, phrases: 4, distinct: 7, newWords: 4, occurrences: 13 });
});

await check('4b — jeu fixe modèle : messages, cartes, phrases, distincts, nouveaux et occurrences', () => {
  const stats = fixedStats();
  assert.deepEqual({
    messages: stats.modele.messages,
    cards: stats.modele.cards,
    phrases: stats.modele.phrases,
    distinct: stats.modele.distinct,
    newWords: stats.modele.newWords,
    occurrences: stats.modele.occurrences,
  }, { messages: 4, cards: 2, phrases: 2, distinct: 5, newWords: 4, occurrences: 6 });
});

await check('4b — top enfant trié par occurrences puis identifiant', () => {
  const top = fixedStats().enfant.topWords.map(({ wordId, count }) => [wordId, count]);
  assert.deepEqual(top, [
    ['w-eau', 3], ['w-vouloir', 3], ['w-ou', 2], ['w-pain', 2],
    ['w-absent', 1], ['w-bonjour', 1], ['w-non', 1],
  ]);
});

await check('4b — top modèle trié par occurrences puis identifiant', () => {
  const top = fixedStats().modele.topWords.map(({ wordId, count }) => [wordId, count]);
  assert.deepEqual(top, [
    ['w-vouloir', 2], ['w-bonjour', 1], ['w-eau', 1], ['w-non', 1], ['w-pain', 1],
  ]);
});

await check('4b — mots non dits depuis au moins 30 jours, séparément par source', () => {
  const stats = fixedStats();
  assert.deepEqual(stats.enfant.unusedWords.map((word) => word.wordId), ['w-dormir', 'w-perdu']);
  assert.deepEqual(stats.modele.unusedWords.map((word) => word.wordId), ['w-dormir']);
});

await check('4b — fonctions enfant comptées par occurrence', () => {
  assert.deepEqual(fixedStats().enfant.functions, {
    demande: 5, commentaire: 3, refus: 1, social: 1, question: 2, 'non classé': 1,
  });
});

await check('4b — fonctions modèle comptées par occurrence', () => {
  assert.deepEqual(fixedStats().modele.functions, {
    demande: 3, commentaire: 1, refus: 1, social: 1, question: 0, 'non classé': 0,
  });
});

await check('4b — huit barres enfant du lundi, semaine courante incluse', () => {
  const stats = fixedStats();
  assert.deepEqual(stats.weeks.map((week) => week.startDay), [
    '2026-10-05', '2026-10-12', '2026-10-19', '2026-10-26',
    '2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23',
  ]);
  assert.deepEqual(stats.weeks.map((week) => week.count), [0, 0, 1, 0, 1, 2, 2, 7]);
  assert.deepEqual(statsApi.weeklyUtteranceBars(fixtureEntries, statDate).map((week) => week.count), [0, 0, 1, 0, 1, 2, 2, 7]);
  for (const week of stats.weeks) assert.equal(new Date(`${week.startDay}T12:00:00`).getDay(), 1);
});

await check('4b — frontière 30 jours et seuil strict des mots inactifs', () => {
  const entries = [
    statEntry('2026-10-29', 'enfant', 'carte', ['w-ancien']),
    statEntry('2026-10-30', 'enfant', 'carte', ['w-seuil']),
    statEntry('2026-11-28', 'enfant', 'carte', ['w-courant']),
  ];
  const stats = statsApi.calculateUtteranceStats(entries, { period: '30', date: statDate, cards: statCards });
  assert.equal(stats.startDay, '2026-10-30');
  assert.equal(stats.enfant.messages, 2);
  assert.deepEqual(stats.enfant.unusedWords.map((word) => word.wordId), ['w-ancien']);
  assert.equal(stats.enfant.topWords.some((word) => word.wordId === 'w-ancien'), false);
});

await check('4b — Tout traite chaque mot distinct retenu comme une première apparition', () => {
  const stats = statsApi.calculateUtteranceStats(fixtureEntries, { period: 'all', date: statDate, cards: statCards });
  assert.equal(stats.enfant.newWords, 9);
  assert.equal(stats.modele.newWords, 6);
  assert.equal(stats.enfant.messages, 14);
  assert.equal(stats.modele.messages, 6);
});

await check('4b — top limité à 20 avec départage alphabétique', () => {
  const ids = Array.from({ length: 22 }, (_, i) => `w-top-${String(22 - i).padStart(2, '0')}`);
  const stats = statsApi.calculateUtteranceStats([
    statEntry('2026-11-28', 'enfant', 'phrase', ids),
  ], { period: '7', date: statDate, cards: [] });
  assert.equal(stats.enfant.topWords.length, 20);
  assert.deepEqual(
    stats.enfant.topWords.map((word) => word.wordId),
    Array.from({ length: 20 }, (_, i) => `w-top-${String(i + 1).padStart(2, '0')}`),
  );
});

await check('4b — résolution lexicale prioritaire, repli local et carte supprimée', () => {
  const resolved = statsApi.resolveWordCards(statCards);
  assert.equal(resolved.get('w-eau').label, 'Libellé neutre eau');
  assert.equal(resolved.get('w-eau').fonction, 'commentaire');
  assert.equal(resolved.get('w-eau').available, true);
  assert.equal(resolved.get('w-local').label, 'Libellé neutre local');
  assert.equal(resolved.get('w-local').fonction, 'non classé');
  const deleted = fixedStats().enfant.topWords.find((word) => word.wordId === 'w-absent');
  assert.equal(deleted.label, 'carte indisponible');
  assert.equal(deleted.fonction, 'non classé');
  assert.equal(deleted.available, false);
});

await check('4b — les entrées invalides ne modifient aucun agrégat', () => {
  const invalid = { ...fixtureEntries[0], id: 'u-1764000000000-ffffffff', ts: 1764000000000, source: 'parent' };
  const options = { period: '7', date: statDate, cards: statCards };
  assert.deepEqual(
    statsApi.calculateUtteranceStats([...fixtureEntries, invalid], options),
    statsApi.calculateUtteranceStats(fixtureEntries, options),
  );
});

await check('4b — une entrée future ne compte pas et ne masque pas un mot inactif', () => {
  const entries = [
    statEntry('2026-10-29', 'enfant', 'carte', ['w-ancien']),
    statEntry('2026-11-29', 'enfant', 'carte', ['w-ancien']),
  ];
  const stats = statsApi.calculateUtteranceStats(entries, { period: '30', date: statDate, cards: statCards });
  assert.equal(stats.enfant.messages, 0);
  assert.deepEqual(stats.enfant.unusedWords.map((word) => word.wordId), ['w-ancien']);
  assert.deepEqual(stats.weeks.map((week) => week.count), [0, 0, 0, 1, 0, 0, 0, 0]);
});

await check('4c — les lignes d’export sont valides, filtrées, triées et sans texte inconnu', () => {
  const future = statEntry('2026-11-29', 'enfant', 'carte', ['w-absent']);
  const invalid = { ...future, source: 'parent', fr: 'texte interdit' };
  const rows = statsApi.utteranceExportRows([...fixtureEntries, future, invalid], {
    period: '7', date: statDate, cards: statCards,
  });
  assert.equal(rows.length, 13);
  assert.equal(rows[0].entry.day, '2026-11-22');
  assert.equal(rows.at(-1).entry.day, '2026-11-28');
  assert.deepEqual(rows.map((row) => row.entry.ts), [...rows.map((row) => row.entry.ts)].sort((a, b) => a - b));
  assert.equal(rows.some((row) => row.entry.day === '2026-11-29'), false);
  assert.equal(JSON.stringify(rows).includes('texte interdit'), false);
});

await check('4c — CSV : colonnes exactes, échappement, cartes supprimées, BOM, CRLF et nom générique', () => {
  const cards = [
    // Lot AL (A17-31) : le mot est sur la carte ; « lexicon » ne porte jamais fr ni dr (modules/lexique-core.js, lexiconMetadata).
    { id: 'c-csv-eau', wordId: 'w-eau', fr: 'Libellé, "apaisant"', dr: 'Libellé neutre DR', lexicon: { wordId: 'w-eau' } },
    { id: 'c-csv-vouloir', wordId: 'w-vouloir', fr: 'Vouloir neutre', dr: 'Vouloir neutre DR' },
  ];
  const csv = statsApi.buildUtteranceCsv(fixtureEntries, { period: '7', date: statDate, cards });
  assert.equal(csv.filename, 'kalimati-mots-2026-11-28.csv');
  assert.equal(csv.content.charCodeAt(0), 0xFEFF);
  assert.equal(csv.content.replaceAll('\r\n', '').includes('\n'), false);
  const [header, ...rows] = parseCsv(csv.content);
  assert.deepEqual(header, ['id', 'ts', 'day', 'wordIds', 'source', 'mode', 'lang', 'page', 'session', 'mots_fr', 'mots_dr', 'phrase_fr', 'phrase_dr']); // 11.07 (réponse 52)
  assert.equal(rows.length, 13);
  // 11.07 (réponse 52) : ces lignes d'avant n'ont pas de moment noté : leurs mots restent, aucune phrase n'est ajoutée.
  for (const row of rows) { assert.equal(row.length, 13); assert.deepEqual(row.slice(11), ['', '']); }
  const phrase = rows.find((row) => row[2] === '2026-11-22' && row[3] === 'w-vouloir|w-eau');
  assert.equal(phrase[9], 'Vouloir neutre | Libellé, "apaisant"');
  assert.equal(phrase[10], 'Vouloir neutre DR | Libellé neutre DR');
  const deleted = rows.find((row) => row[2] === '2026-11-28' && row[3] === 'w-absent');
  assert.equal(deleted[9], '');
  assert.equal(deleted[10], '');
  assert.equal(csv.content.includes('Libellé, ""apaisant""'), true);
});

await check('4c — CSV : les préfixes de formules de tableur sont neutralisés', () => {
  const labels = ['=1+1', '+2', '-3', '@nom', '\ttexte', '\nligne'];
  const wordIds = labels.map((_, index) => `w-formule-${index}`);
  const cards = wordIds.map((wordId, index) => ({
    id: `c-formule-${index}`, wordId, fr: labels[index], dr: `Darija neutre ${index}`,
  }));
  const csv = statsApi.buildUtteranceCsv([
    statEntry('2026-11-28', 'enfant', 'phrase', wordIds),
  ], { period: '7', date: statDate, cards });
  const row = parseCsv(csv.content)[1];
  assert.equal(row[9], `'${labels.join(' | ')}`);
  assert.equal(row[10], labels.map((_, index) => `Darija neutre ${index}`).join(' | '));
});

console.log(`\n${checks} vérifications du journal : OK`);
