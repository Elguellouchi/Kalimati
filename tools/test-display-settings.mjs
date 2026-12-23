import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILTER_FILE = path.join(ROOT, 'modules/reading-filter.js');
const HISTORY_FILE = path.join(ROOT, 'modules/theme-history.js');
assert.ok(fs.existsSync(FILTER_FILE), 'modules/reading-filter.js doit exister');
assert.ok(fs.existsSync(HISTORY_FILE), 'modules/theme-history.js doit exister');

const { READING_FILTERS, READING_FILTER_KEY, READING_FILTER_OPACITY, normalizeReadingFilter, currentReadingFilter, applyReadingFilter } = await import(pathToFileURL(FILTER_FILE).href);
const { THEME_HISTORY_KEY, THEME_NOTICE_KEY, MAX_THEME_HISTORY, readThemeHistory, recordDisplayChange, dismissDouxNotice, shouldShowDouxNotice } = await import(pathToFileURL(HISTORY_FILE).href);

function memoryStore(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => { values.set(key, String(value)); return true; },
  };
}

assert.equal(READING_FILTER_OPACITY, 0.12, 'le filtre de lecture reste exactement à 12 %');
assert.deepEqual(READING_FILTERS.map((entry) => entry.id), ['none', 'blue', 'green', 'grey', 'beige']);
assert.deepEqual(READING_FILTERS.map((entry) => entry.label), ['Aucun', 'Bleu pâle', 'Vert doux', 'Gris', 'Beige']);
assert.equal(normalizeReadingFilter('blue'), 'blue');
assert.equal(normalizeReadingFilter('inconnu'), 'none');
assert.equal(normalizeReadingFilter(null), 'none');

const filterStore = memoryStore();
const overlay = { hidden: true };
const previousDocument = globalThis.document;
globalThis.document = {
  documentElement: { dataset: {} },
  getElementById: (id) => id === 'reading-filter' ? overlay : null,
};
try {
  assert.equal(currentReadingFilter(filterStore), 'none');
  const first = applyReadingFilter('blue', { storage: filterStore });
  assert.equal(first.filter, 'blue');
  assert.equal(first.changed, true);
  assert.equal(globalThis.document.documentElement.dataset.readingFilter, 'blue');
  assert.equal(filterStore.getItem('kalimati-reading-filter'), 'blue');
  assert.equal(overlay.hidden, false);
  assert.equal(applyReadingFilter('blue', { storage: filterStore }).changed, false);
  assert.equal(applyReadingFilter('none', { storage: filterStore }).changed, true);
  assert.equal(overlay.hidden, true);
} finally {
  globalThis.document = previousDocument;
}

const historyStore = memoryStore();
const namedHistoryStore = memoryStore();
recordDisplayChange('theme', 'doux', { storage: namedHistoryStore, at: '2026-11-29T09:00:00.000Z' });
assert.equal(namedHistoryStore.getItem('kalimati-themeHistory'), JSON.stringify([{ at: '2026-11-29T09:00:00.000Z', kind: 'theme', value: 'doux' }]), 'un changement réel utilise la clé locale kalimati-themeHistory');
assert.deepEqual(readThemeHistory(historyStore), []);
const at = '2026-11-29T10:00:00.000Z';
recordDisplayChange('theme', 'doux', { storage: historyStore, at });
recordDisplayChange('theme', 'doux', { storage: historyStore, at: '2026-11-29T10:01:00.000Z' });
recordDisplayChange('filter', 'blue', { storage: historyStore, at: '2026-11-29T10:02:00.000Z' });
let history = readThemeHistory(historyStore);
assert.equal(history.length, 2, 'un choix identique ne crée pas de seconde entrée');
assert.deepEqual(history[0], { at, kind: 'theme', value: 'doux' });
assert.deepEqual(history[1], { at: '2026-11-29T10:02:00.000Z', kind: 'filter', value: 'blue' });
for (let index = 0; index < 60; index += 1) {
  recordDisplayChange('theme', index % 2 ? 'scolaire' : 'doux', { storage: historyStore, at: new Date(Date.UTC(2026, 10, 29, 11, index)).toISOString() });
}
history = readThemeHistory(historyStore);
assert.equal(history.length, MAX_THEME_HISTORY, 'l’historique est limité à 50 entrées');
assert.equal(MAX_THEME_HISTORY, 50);
assert.equal(history.at(-1).value, 'scolaire');
assert.equal(historyStore.getItem(THEME_HISTORY_KEY), JSON.stringify(history));

const corruptStore = memoryStore({ [THEME_HISTORY_KEY]: '{pas du json' });
assert.deepEqual(readThemeHistory(corruptStore), [], 'un historique corrompu ne bloque pas l’application');
assert.equal(recordDisplayChange('theme', 'inconnu', { storage: corruptStore, at }).length, 0, 'une valeur de thème inconnue n’est pas enregistrée');
assert.equal(recordDisplayChange('filter', 'inconnu', { storage: corruptStore, at }).length, 0, 'un filtre inconnu n’est pas enregistré');

const noticeStore = memoryStore();
assert.equal(shouldShowDouxNotice({ storage: noticeStore, theme: 'scolaire' }), true);
assert.equal(shouldShowDouxNotice({ storage: noticeStore, theme: 'doux' }), false);
dismissDouxNotice('later', { storage: noticeStore });
assert.equal(shouldShowDouxNotice({ storage: noticeStore, theme: 'scolaire' }), false);
assert.deepEqual(readThemeHistory(noticeStore), [], '« Plus tard » ne crée aucune entrée d’historique');

// Lot AL (A06-05) : la liste des réglages sauvegardés a quitté app.js ; elle doit exister, sinon ce contrôle ne vérifierait plus rien.
const app = fs.readFileSync(path.join(ROOT, 'modules/donnees-famille.js'), 'utf8');
assert.match(app, /const EXPORTED_SETTINGS = \[/);
const exported = app.match(/const EXPORTED_SETTINGS = \[([\s\S]*?)\];/)?.[1] || '';
for (const key of ['themeHistory', 'readingFilter', 'kalimati-theme', 'theme-doux-notice']) {
  assert.equal(exported.includes(key), false, `${key} reste hors de la sauvegarde par défaut`);
}
// La vraie règle, avec les vraies clés : un réglage d'affichage propre à ce téléphone n'entre ni dans une sauvegarde ni dans une restauration.
const { exportedKeys, isExportedKey } = await import(pathToFileURL(path.join(ROOT, 'modules/donnees-famille.js')).href);
assert.equal(isExportedKey('lang'), true, 'la règle doit répondre oui pour un réglage sauvegardé');
for (const key of [READING_FILTER_KEY, THEME_HISTORY_KEY, THEME_NOTICE_KEY, 'kalimati-theme', 'readingFilter', 'themeHistory']) {
  assert.equal(isExportedKey(key), false, `${key} : jamais repris d’une sauvegarde`);
  assert.equal(exportedKeys([key]).includes(key), false, `${key} : jamais mis dans une sauvegarde`);
}
// Lot AL : la synchro et la restauration ont maintenant plusieurs fichiers.
for (const file of ['backup.js', 'modules/backup-ui.js', 'modules/restauration.js', 'modules/cloud-sync.js', 'modules/sync-fusion.js']) {
  const source = fs.readFileSync(path.join(ROOT, file), 'utf8');
  for (const key of ['themeHistory', 'kalimati-reading-filter', 'kalimati-theme', 'theme-doux-notice']) {
    assert.equal(source.includes(key), false, `${file} ne transporte pas ${key}`);
  }
}

console.log('test-display-settings : OK');
