// Lot 12 (LI18n-07) : exports CSV en UTF-8 avec BOM et séparateur point-virgule.
import assert from 'node:assert/strict';
import { buildUtteranceCsv } from '../modules/utterance-stats.js';
import { buildMeasureSessionsCsv } from '../modules/measure-session.js';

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

const cards = [
  { id: 'c-ar', wordId: 'w-ar', fr: 'خبز ; pain', dr: 'ⴰⵖⵔⵓⵎ 😀' },
];
const entries = [{
  id: 'u-1764547200000-abcdef12',
  ts: 1764547200000,
  day: '2026-11-30',
  wordIds: ['w-ar'],
  source: 'enfant',
  mode: 'carte',
  lang: 'ar',
  page: 'base:manger',
  session: null,
}];

const csv = buildUtteranceCsv(entries, { period: 'all', date: new Date(2026, 11, 1), cards });
assert.equal(csv.content.charCodeAt(0), 0xFEFF, 'BOM UTF-8 en tête');
assert.equal(csv.content.includes('\r\n'), true, 'fins de ligne CRLF');
const [header, row, ...autres] = parseCsv(csv.content);
assert.equal(autres.length, 0, 'une ligne par message');
assert.deepEqual(row.slice(0, 9), ['u-1764547200000-abcdef12', '1764547200000', '2026-11-30', 'w-ar', 'enfant', 'carte', 'ar', 'base:manger', ''], 'chaque colonne à sa place');
assert.equal(header.join(';'), 'id;ts;day;wordIds;source;mode;lang;page;session;mots_fr;mots_dr;phrase_fr;phrase_dr'); // 11.07 (réponse 52) : la phrase entière, en plus des mots
assert.equal(row[9], 'خبز ; pain', 'arabe relu sans perte');
assert.equal(row[10], 'ⴰⵖⵔⵓⵎ 😀', 'tifinagh et emoji relus sans perte');
assert.ok(csv.content.includes('"خبز ; pain"'), 'la cellule contenant ; est protégée');

const sessions = [{
  id: 'ms-1764514800000-12345678',
  type: 'baseline',
  startTs: 1764514800000,
  endTs: 1764515400000,
  plannedMin: 10,
  observer: 'Qz',
  notes: '',
  activity: 'repas',
  place: 'maison',
}];
const paroles = [
  { ...entries[0], ts: 1764514860000, session: sessions[0].id },
  { ...entries[0], id: 'u-1764514890000-abcdef14', ts: 1764514890000, session: sessions[0].id },
  { ...entries[0], id: 'u-1764514920000-abcdef13', ts: 1764514920000, source: 'modele', session: sessions[0].id },
];
const measure = buildMeasureSessionsCsv(sessions, paroles);
assert.equal(measure.content.charCodeAt(0), 0xFEFF);
const [enTete, seance, ...reste] = parseCsv(measure.content);
assert.deepEqual(seance, ['ms-1764514800000-12345678', 'baseline', '1764514800000', '1764515400000', '10', 'repas', 'maison', '600', '2', '1', '1'], 'la séance de 10 min : 2 messages de l’enfant, 1 de l’adulte, 1 mot différent');
assert.equal(reste.length, 0, 'une ligne par séance');
assert.equal(enTete.join(';'), 'id;type;startTs;endTs;plannedMin;activity;place;duree_reelle_sec;messages_enfant;messages_modele;mots_differents_enfant');

console.log('test-i18n-csv : BOM, point-virgule et aller-retour arabe/tifinagh OK');
