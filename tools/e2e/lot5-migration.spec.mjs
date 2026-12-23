import { test, expect } from '@playwright/test';
import { disableOfflineCache, HOME_TILE_TALK } from './support.mjs';

const FIXTURE_PATH = '/__lot5_v10_fixture.html';

const fixtureHtml = `<!doctype html>
<meta charset="utf-8">
<title>Fixture IndexedDB v10</title>
<body data-ready="no">Amorçage natif v10…
<script>
const stores = {
  cards: { keyPath: 'id', indexes: [] },
  settings: { keyPath: null, indexes: [] },
  pei_goals: { keyPath: 'id', indexes: [] },
  trials: { keyPath: 'id', indexes: ['goalId', 'day'] },
  recordings: { keyPath: 'id', indexes: ['key'] },
  visual_overrides: { keyPath: 'key', indexes: [] },
  online_cache: { keyPath: 'key', indexes: [] },
  schedule_logs: { keyPath: 'id', indexes: ['day', 'routineId', 'stepId', 'autonomy'] },
  schedule_config: { keyPath: 'id', indexes: [] },
  abc_logs: { keyPath: 'id', indexes: ['day', 'behavior', 'fn', 'place'] },
  ortho_logs: { keyPath: 'id', indexes: ['day', 'protocol', 'fn', 'phoneme'] },
  life_book: { keyPath: 'slot', indexes: [] },
  followups: { keyPath: 'code', indexes: ['updatedDay'] },
};
window.__lot5Trace = [];
const trace = (step, detail = {}) => {
  const event = { step, ...detail };
  window.__lot5Trace.push(event);
  console.log('[lot5-fixture]', JSON.stringify(event));
};
const requestResult = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});
const transactionDone = (transaction) => new Promise((resolve, reject) => {
  transaction.oncomplete = () => { trace('transaction-complete'); resolve(); };
  transaction.onerror = () => { trace('transaction-error', { message: String(transaction.error?.message || transaction.error) }); reject(transaction.error); };
  transaction.onabort = () => { trace('transaction-abort', { message: String(transaction.error?.message || transaction.error) }); reject(transaction.error); };
});
const openV10 = () => new Promise((resolve, reject) => {
  trace('open-v10-request');
  const request = indexedDB.open('kalimati', 10);
  request.onupgradeneeded = () => {
    trace('open-v10-upgrade', { oldVersion: request.transaction.oldVersion });
    const db = request.result;
    for (const [name, schema] of Object.entries(stores)) {
      const store = db.createObjectStore(name, schema.keyPath ? { keyPath: schema.keyPath } : undefined);
      for (const index of schema.indexes) store.createIndex(index, index);
    }
  };
  request.onblocked = () => trace('open-v10-blocked');
  request.onsuccess = () => { trace('open-v10-success', { version: request.result.version }); resolve(request.result); };
  request.onerror = () => { trace('open-v10-error', { message: String(request.error?.message || request.error) }); reject(request.error); };
});
const descriptor = async (blob) => {
  if (!blob) return null;
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return {
    type: blob.type,
    size: blob.size,
    sha256: Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join(''),
  };
};
const clean = async (value) => {
  if (value instanceof Blob) return descriptor(value);
  if (Array.isArray(value)) return Promise.all(value.map(clean));
  if (value && typeof value === 'object') {
    return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await clean(item)])));
  }
  return value ?? null;
};
window.__lot5Snapshot = async () => {
  trace('snapshot-start');
  const db = await openV10();
  const names = Object.keys(stores);
  const transaction = db.transaction(names, 'readonly');
  const reads = names.map((name) => requestResult(transaction.objectStore(name).getAll()));
  // Lot AL (T03) : le nom d'un réglage est sa clé, pas un champ de la fiche. Avant, « key » et « value » étaient lus dans la valeur : la
  // comparaison des réglages portait toujours sur « rien » et ne pouvait pas échouer.
  const [settingNames, ...rows] = await Promise.all([requestResult(transaction.objectStore('settings').getAllKeys()), ...reads]);
  const values = Object.fromEntries(names.map((name, index) => [name, rows[index]]));
  await transactionDone(transaction);
  const settings = Object.fromEntries(settingNames.map((name, index) => [name, values.settings[index]]));
  const snapshot = {
    version: db.version,
    stores: Array.from(db.objectStoreNames).sort(),
    cards: (await Promise.all(values.cards.map(clean))).sort((a, b) => a.id.localeCompare(b.id)),
    settings: await clean(settings),
    sentinels: await clean(Object.fromEntries(names.filter((name) => name !== 'cards' && name !== 'settings').map((name) => [name, values[name]]))),
  };
  db.close();
  trace('snapshot-complete', { cards: snapshot.cards.length });
  return snapshot;
};
(async () => {
  trace('bootstrap-start');
  try {
    const db = await openV10();
    trace('seed-open-ready', { version: db.version });
    const placeFor = (index) => ({ row: Math.floor(index / 4) + 1, col: (index % 4) + 1 });
    const cards = Array.from({ length: 92 }, (_, index) => {
      const place = placeFor(index);
      return {
        id: 'c-migration-' + String(index).padStart(3, '0'),
        wordId: 'w-migration-' + String(index).padStart(3, '0'),
        cat: 'manger',
        fr: 'Carte neutre ' + index,
        dr: 'Carte neutre ' + index,
        ar: '',
        emoji: '🙂',
        gram: 'noun',
        sub: '',
        sayFr: '',
        sayAr: '',
        hidden: index % 17 === 0,
        order: index,
        gridRow: place.row,
        gridCol: place.col,
        visualKey: null,
        photo: null,
        audios: {},
        audioFr: null,
        audioDr: null,
      };
    });
    const familyPlace = placeFor(92);
    cards.push({
      id: 'u-migration-famille',
      wordId: 'u-migration-famille',
      cat: 'personnes',
      fr: 'Carte familiale neutre',
      dr: 'Carte familiale neutre',
      ar: '',
      emoji: '🙂',
      gram: 'noun',
      sub: '',
      sayFr: '',
      sayAr: '',
      hidden: false,
      order: 92,
      gridRow: familyPlace.row,
      gridCol: familyPlace.col,
      visualKey: null,
      photo: new Blob(['photo-famille-fixture'], { type: 'image/png' }),
      audios: { fr: new Blob(['voix-fr-famille-fixture'], { type: 'audio/webm' }) },
      audioFr: null,
      audioDr: null,
    });
    const settings = {
      cols: 4,
      lang: 'fr',
      seeded: true,
      v2migrated: true,
      v3migrated: true,
      v7migrated: true,
      v92migrated: true,
      'v10.20migrated': true,
      onlyReviewed: false,
      migrationSentinel: 'v10-conserve',
    };
    const trials = Array.from({ length: 5 }, (_, index) => ({
      id: 'trial-sentinel-' + index,
      goalId: 'migration-sentinel',
      day: '2026-11-28',
      result: index % 2 ? 'approx' : 'exact',
      ts: 1764300000000 + index,
    }));
    const sentinels = {
      pei_goals: { id: 'migration-sentinel', label: 'Sentinelle neutre', status: 'todo', updatedAt: null },
      recordings: { id: 'migration-sentinel', key: 'migration-sentinel', blob: new Blob(['audio-sentinelle'], { type: 'audio/webm' }) },
      visual_overrides: { key: 'migration-sentinel', blob: new Blob(['image-sentinelle'], { type: 'image/png' }), meta: {}, ts: 1 },
      online_cache: { key: 'migration-sentinel', pictos: [], photo: null, ts: 1 },
      schedule_logs: { id: 'migration-sentinel', day: '2026-11-28', routineId: 'migration', stepId: 'migration', autonomy: 'seule' },
      schedule_config: { id: 'migration-sentinel', label: 'Sentinelle neutre' },
      abc_logs: { id: 'migration-sentinel', day: '2026-11-28', behavior: 'migration', fn: 'migration', place: 'migration' },
      ortho_logs: { id: 'migration-sentinel', day: '2026-11-28', protocol: 'migration', fn: 'migration', phoneme: '' },
      life_book: { slot: 'migration-sentinel', day: '2026-11-28', updatedAt: 1, text: 'Sentinelle neutre' },
      followups: { code: 'migration-sentinel', label: 'Sentinelle neutre', emoji: '🙂', createdDay: '2026-11-28', updatedDay: '2026-11-28', snapshots: [] },
    };
    const transaction = db.transaction(Object.keys(stores), 'readwrite');
    trace('seed-transaction-ready');
    const put = (name, value, key, label) => {
      const request = key === undefined ? transaction.objectStore(name).put(value) : transaction.objectStore(name).put(value, key);
      request.onerror = () => trace('put-error', { label, error: String(request.error && request.error.name), message: String(request.error && request.error.message) });
    };
    for (const card of cards) put('cards', card, undefined, card.id);
    for (const [key, value] of Object.entries(settings)) put('settings', value, key, 'settings:' + key);
    for (const trial of trials) put('trials', trial, undefined, trial.id);
    for (const [name, value] of Object.entries(sentinels)) put(name, value, undefined, 'sentinels:' + name);
    trace('seed-puts-issued', { cards: cards.length, trials: trials.length, settings: Object.keys(settings).length, sentinels: Object.keys(sentinels).length });
    await transactionDone(transaction);
    trace('seed-puts-committed');
    db.close();
    trace('seed-connection-closed');
    window.__lot5Before = await window.__lot5Snapshot();
    document.body.dataset.ready = 'yes';
  } catch (error) {
    trace('bootstrap-error', { message: String(error && error.message || error) });
    document.body.dataset.error = String(error && error.message || error);
    document.body.dataset.ready = 'error';
  }
})();
</script>
</body>`;

test('migration native v10 → v13 : 93 cartes, photo, voix, cinq essais et sentinelles intactes', async ({ page }) => {
  test.setTimeout(60_000);
  await page.addInitScript(disableOfflineCache);
  await page.route(`**${FIXTURE_PATH}`, (route) => route.fulfill({
    status: 200,
    contentType: 'text/html; charset=utf-8',
    body: fixtureHtml,
  }));
  const fixtureErrors = [];
  const fixtureConsole = [];
  page.on('pageerror', (error) => fixtureErrors.push({ message: error.message, stack: error.stack }));
  page.on('console', (message) => fixtureConsole.push({ type: message.type(), text: message.text() }));
  await page.goto(FIXTURE_PATH);
  await page.waitForFunction(() => document.body.dataset.ready !== 'no', null, { timeout: 10_000 }).catch(() => {});
  const fixtureState = await page.evaluate(() => ({
    ready: document.body.dataset.ready,
    error: document.body.dataset.error || null,
    trace: window.__lot5Trace,
  }));
  expect(fixtureErrors).toEqual([]);
  expect(fixtureConsole.filter((message) => message.type === 'error')).toEqual([]);
  expect(fixtureState.ready, JSON.stringify({ fixtureState, fixtureErrors, fixtureConsole })).toBe('yes');
  expect(fixtureState.error).toBeNull();
  const before = await page.evaluate(() => window.__lot5Before);
  expect(before.version).toBe(10);
  expect(before.cards).toHaveLength(93);
  // Les réglages semés sont vraiment lus : sans cette ligne, comparer « rien » à « rien » serait toujours vrai.
  expect(before.settings).toEqual({
    cols: 4, lang: 'fr', seeded: true, v2migrated: true, v3migrated: true, v7migrated: true, v92migrated: true, 'v10.20migrated': true,
    onlyReviewed: false, migrationSentinel: 'v10-conserve',
  });
  const familyCard = before.cards.find((card) => card.id === 'u-migration-famille');
  expect(familyCard?.photo?.sha256).toBeTruthy();
  expect(familyCard?.audios.fr?.sha256).toBeTruthy();
  expect(before.cards.every((card) => Object.hasOwn(card, 'positions') === false)).toBe(true);
  expect(before.sentinels.trials).toHaveLength(5);
  expect(before.stores).not.toContain('utterance_log');
  expect(before.stores).not.toContain('measure_sessions');

  await page.goto('/');
  await expect(page.locator(HOME_TILE_TALK)).toBeVisible();
  const after = await page.evaluate(async () => {
    const db = await import('/db.js');
    const request = indexedDB.open('kalimati', 13);
    const opened = await new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const transaction = opened.transaction(['cards', 'settings', 'pei_goals', 'trials', 'recordings', 'visual_overrides', 'online_cache', 'schedule_logs', 'schedule_config', 'abc_logs', 'ortho_logs', 'life_book', 'followups'], 'readonly');
    const answer = (read) => new Promise((resolve, reject) => {
      read.onsuccess = () => resolve(read.result);
      read.onerror = () => reject(read.error);
    });
    const names = Array.from(transaction.objectStoreNames);
    const [settingNames, ...rows] = await Promise.all([
      answer(transaction.objectStore('settings').getAllKeys()),
      ...names.map((name) => answer(transaction.objectStore(name).getAll())),
    ]);
    const values = Object.fromEntries(names.map((name, index) => [name, rows[index]]));
    const done = new Promise((resolve, reject) => {
      transaction.oncomplete = resolve;
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error);
    });
    const descriptor = async (blob) => {
      if (!blob) return null;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      return { type: blob.type, size: blob.size, sha256: Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('') };
    };
    const clean = async (value) => {
      if (value instanceof Blob) return descriptor(value);
      if (Array.isArray(value)) return Promise.all(value.map(clean));
      if (value && typeof value === 'object') return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([key, item]) => [key, await clean(item)])));
      return value ?? null;
    };
    await done;
    const settings = Object.fromEntries(settingNames.map((name, index) => [name, values.settings[index]]));
    // Lot 11 : photo et voix sont chiffrées au repos. On relit le contenu déchiffré pour comparer
    // exactement les mêmes octets qu'avant la migration (la garantie est inchangée).
    const idbCrypto = await import('/modules/idb-crypto.js');
    const localKey = await db.getSetting('idbFamilyKey');
    if (localKey) {
      for (const name of idbCrypto.SENSITIVE_STORES) {
        if (Array.isArray(values[name])) {
          values[name] = await Promise.all(values[name].map((record) => idbCrypto.decryptRecord(name, record, localKey)));
        }
      }
    }
    const snapshot = {
      version: opened.version,
      stores: Array.from(opened.objectStoreNames).sort(),
      cards: (await Promise.all(values.cards.map(clean))).sort((a, b) => a.id.localeCompare(b.id)),
      settings: await clean(settings),
      sentinels: await clean(Object.fromEntries(names.filter((name) => name !== 'cards' && name !== 'settings').map((name) => [name, values[name]]))),
    };
    const utteranceSchema = opened.transaction('utterance_log', 'readonly').objectStore('utterance_log');
    snapshot.utteranceIndexes = Array.from(utteranceSchema.indexNames).sort();
    snapshot.utteranceCount = await db.getAllUtteranceLogs().then((entries) => entries.length);
    snapshot.sessionIndexed = await db.getUtteranceLogsBySession('ms-1764500400000-aaaaaaaa').then((entries) => entries.length);
    const measureSchema = opened.transaction('measure_sessions', 'readonly').objectStore('measure_sessions');
    snapshot.measureIndexes = Array.from(measureSchema.indexNames).sort();
    snapshot.measureCount = await db.getAllMeasureSessions().then((sessions) => sessions.length);
    opened.close();
    return snapshot;
  });

  expect(after.version).toBe(13);
  expect(after.stores).toEqual(expect.arrayContaining([...before.stores, 'utterance_log', 'measure_sessions']));
  expect(after.stores).toHaveLength(before.stores.length + 2);
  const stripped = after.cards.map(({ positions, ...rest }) => rest);
  expect(stripped).toEqual(before.cards);
  for (const card of after.cards) {
    expect(card.positions, `places de ${card.id}`).toEqual({ 4: { row: card.gridRow, col: card.gridCol } });
  }
  expect(after.cards.find((card) => card.id === 'u-migration-famille')).toEqual({
    ...familyCard,
    positions: { 4: { row: familyCard.gridRow, col: familyCard.gridCol } },
  });
  for (const key of ['cols', 'lang', 'seeded', 'v2migrated', 'v3migrated', 'v7migrated', 'v92migrated', 'v10.20migrated', 'onlyReviewed', 'migrationSentinel']) {
    expect(after.settings[key], `réglage ${key}`).toEqual(before.settings[key]);
  }
  expect(after.sentinels).toEqual(before.sentinels);
  expect(after.utteranceIndexes).toEqual(['day', 'session', 'ts']);
  expect(after.utteranceCount).toBe(0);
  expect(after.sessionIndexed).toBe(0);
  expect(after.measureIndexes).toEqual(['activity', 'startTs', 'type']);
  expect(after.measureCount).toBe(0);
});
