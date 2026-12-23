// lexique-import.js — outillage du lexique : lecture CSV, validation, génération des morceaux et import.
// v10.68 (vague 6) : séparé de lexique-core.js. Aucun écran ne l'importe : seuls les outils
// (tools/import-lexique.mjs, tools/test-lexique.mjs) chargent ce fichier. Les règles pures de la
// grille et de la relecture restent dans lexique-core.js, sur le chemin du premier écran.
// Dépendances : ./lexique-core.js (constantes et relecture), ./lexique-forms-data.js, ./lexique-voices.js.
// API exportée : parseCsv, validateCategoriesCsv, validateLexiqueCsv, canonicalRevision, buildLexiqueData,
//   renderLexiqueBundle, renderLexiqueModule, renderMissingVoices, importLexique, LEXIQUE_CHUNKS.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lexique.mjs.
import { FORM_COLUMNS, formProblems } from './lexique-forms-data.js';
import { FUNCTIONS, LEVELS, ROLES, computeReviewStatus, legacyIdOf, textProblem } from './lexique-core.js';
import { renderMissingVoices } from './lexique-voices.js';

export { renderMissingVoices };

const REQUIRED_COLUMNS = 'wordId;niveau;palier;categorie;role;emoji;fr;dr_lat;dr_ar;pos_2;pos_3;pos_4;pos_5;relecteur_fr;relecteur_dr;date_relecture'.split(';');
// Lot 16 (L16-02) : les formes darija (pluriel, passé) sont facultatives pour rester compatibles
// avec les CSV du Lot 3 déjà relus.
const OPTIONAL_COLUMNS = ['ar', 'note', 'fonction', ...FORM_COLUMNS];
const COLUMNS = [...REQUIRED_COLUMNS.slice(0, 9), 'ar', ...FORM_COLUMNS, ...REQUIRED_COLUMNS.slice(9), 'note', 'fonction'];
const CATEGORY_COLUMNS = ['id', 'fr', 'dr', 'ar', 'emoji', 'color'];
const TEXT_FIELDS = ['fr', 'dr_lat', 'dr_ar', 'ar'];

function failure(line, field, reason, column = 1) {
  return { line, column, field, reason };
}

export function parseCsv(text, expectedHeader) {
  const source = String(text ?? '').replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const errors = [];
  const rows = [];
  let cells = [];
  let field = '';
  let quoted = false;
  let afterQuote = false;
  let rowHasContent = false;
  let rowLine = 1;
  let quoteLine = 1;
  let line = 1;
  let i = 0;

  const finishRow = () => {
    // Lot AL (A06-25) : une ligne d'espaces ne laisse plus rien derrière elle (la ligne suivante, si elle commençait par un guillemet, était mal lue).
    if (!rowHasContent) { cells = []; field = ''; afterQuote = false; return; }
    cells.push(field);
    rows.push({ line: rowLine, column: 1, cells });
    cells = [];
    field = '';
    rowHasContent = false;
    afterQuote = false;
  };

  while (i < source.length) {
    const char = source[i];
    if (quoted) {
      if (char === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 2;
          continue;
        }
        quoted = false;
        afterQuote = true;
      } else {
        field += char;
        if (char === '\n') line += 1;
      }
      i += 1;
      continue;
    }
    if (char === '"' && !field.trim() && !afterQuote) {
      field = '';
      quoted = true;
      quoteLine = line;
      if (!rowHasContent) rowLine = line;
      rowHasContent = true;
    } else if (char === ';') {
      cells.push(field);
      field = '';
      afterQuote = false;
      if (!rowHasContent) rowLine = line;
      rowHasContent = true;
    } else if (char === '\n') {
      finishRow();
      line += 1;
      if (!rowHasContent) rowLine = line;
    } else if (afterQuote) {
      if (!/\s/.test(char)) errors.push(failure(line, '', 'caractere_apres_guillemet'));
      else field += char;
    } else {
      field += char;
      if (!/\s/.test(char)) {
        if (!rowHasContent) rowLine = line;
        rowHasContent = true;
      }
    }
    i += 1;
  }
  if (quoted) errors.push(failure(quoteLine, '', 'guillemet_non_ferme')); // la ligne où il a été ouvert, pas la fin du fichier
  else finishRow();

  const header = rows.shift()?.cells ?? [];
  if (expectedHeader) {
    const expected = Array.isArray(expectedHeader) ? expectedHeader : String(expectedHeader).split(';');
    if (expected.length !== header.length || expected.some((name, index) => name !== header[index])) {
      errors.push(failure(1, '', 'en_tete_invalide'));
    }
  }
  return { header, rows, errors };
}

function forbiddenList(names) {
  if (Array.isArray(names)) return names;
  return String(names ?? '').split(/\r?\n/).filter((name) => name.trim() && !name.trimStart().startsWith('#'));
}

function dateError(value, today) {
  if (!value) return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'date_invalide';
  const parsed = new Date(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) return 'date_invalide';
  return value > today ? 'date_future' : '';
}

// Lot AL (A06-27) : toute la cellule est faite d'emojis. Avant, « chat 🐱 » passait.
function validEmoji(value) {
  return /^(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|\u200d|\ufe0f|\u20e3|[0-9#*])+$/u.test(value)
    && (/\p{Extended_Pictographic}|\u20e3/u.test(value) || /\p{Regional_Indicator}{2}/u.test(value));
}

function headerErrors(header, required, optional = [], order = [...required, ...optional]) {
  const errors = [];
  const seen = new Set();
  for (const name of header) {
    if (seen.has(name)) errors.push(failure(1, '', 'colonne_dupliquee', header.indexOf(name) + 1));
    seen.add(name);
  }
  for (const name of required) {
    if (!seen.has(name)) errors.push(failure(1, name, 'colonne_manquante', 1));
  }
  for (const name of header) {
    if (!required.includes(name) && !optional.includes(name)) {
      errors.push(failure(1, '', 'colonne_inconnue', header.indexOf(name) + 1));
    }
  }
  const positions = header.map((name) => order.indexOf(name));
  if (positions.some((position, index) => index > 0 && position <= positions[index - 1])) {
    errors.push(failure(1, '', 'ordre_colonnes_invalide'));
  }
  return errors;
}

export function validateCategoriesCsv(text, { baseCategories = [], forbiddenNames = [] } = {}) {
  const parsed = parseCsv(text);
  const errors = [...parsed.errors, ...headerErrors(parsed.header, CATEGORY_COLUMNS, ['colorSoft'])];
  for (const row of parsed.rows) {
    if (row.cells.length !== parsed.header.length) errors.push(failure(row.line, '', 'nombre_cellules_incorrect', parsed.header.length + 1));
  }
  const names = forbiddenList(forbiddenNames);
  const categories = [];
  const seenIds = new Set();
  const baseIds = new Set(baseCategories.map((category) => category.id));
  for (const row of parsed.rows) {
    const values = Object.fromEntries(parsed.header.map((name, index) => [name, (row.cells[index] ?? '').trim()]));
    for (const field of CATEGORY_COLUMNS) {
      if (!values[field]) errors.push(failure(row.line, field, 'champ_obligatoire_vide', parsed.header.indexOf(field) + 1));
    }
    if (values.id && baseIds.has(values.id)) errors.push(failure(row.line, 'id', 'categorie_base_interdite', 1));
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(values.id || '')) errors.push(failure(row.line, 'id', 'id_invalide', 1));
    if (values.id && seenIds.has(values.id)) errors.push(failure(row.line, 'id', 'id_duplique', 1));
    seenIds.add(values.id);
    for (const field of ['fr', 'dr', 'ar']) {
      const value = values[field] || '';
      if (Array.from(value).length > 40) errors.push(failure(row.line, field, 'texte_trop_long', parsed.header.indexOf(field) + 1));
      const problem = textProblem(value, names);
      if (problem) errors.push(failure(row.line, field, problem, parsed.header.indexOf(field) + 1));
    }
    if (!validEmoji(values.emoji || '')) errors.push(failure(row.line, 'emoji', 'emoji_invalide', parsed.header.indexOf('emoji') + 1));
    if ((values.emoji || '').length > 32) errors.push(failure(row.line, 'emoji', 'emoji_trop_long', parsed.header.indexOf('emoji') + 1));
    if (!/^#[0-9a-f]{6}$/i.test(values.color || '')) errors.push(failure(row.line, 'color', 'couleur_invalide', parsed.header.indexOf('color') + 1));
    if (values.colorSoft && !/^#[0-9a-f]{6}$/i.test(values.colorSoft)) errors.push(failure(row.line, 'colorSoft', 'couleur_invalide', parsed.header.indexOf('colorSoft') + 1));
    categories.push({
      id: values.id || '', fr: values.fr || '', dr: values.dr || '', ar: values.ar || '',
      emoji: values.emoji || '', color: values.color || '', colorSoft: values.colorSoft || '', base: baseIds.has(values.id),
    });
  }
  return { categories, errors };
}

function parsePosition(value, cols) {
  const match = /^([1-9]\d*):([1-9]\d*)$/.exec(value || '');
  if (!match || Number(match[2]) > cols) return null;
  return { row: Number(match[1]), col: Number(match[2]) };
}

export function validateLexiqueCsv(text, { categories = [], defaultCards = [], forbiddenNames = [], today = new Date().toISOString().slice(0, 10) } = {}) {
  const parsed = parseCsv(text);
  // Lot AL (A06-26) : la colonne annoncée est celle du fichier lu, où les colonnes facultatives peuvent manquer.
  const colonne = (field) => (parsed.header.indexOf(field) + 1) || 1;
  const errors = [...parsed.errors, ...headerErrors(parsed.header, REQUIRED_COLUMNS, OPTIONAL_COLUMNS, COLUMNS)];
  for (const row of parsed.rows) {
    if (row.cells.length !== parsed.header.length) errors.push(failure(row.line, '', 'nombre_cellules_incorrect', parsed.header.length + 1));
  }
  const names = forbiddenList(forbiddenNames);
  const categoryIds = new Set(categories.map((category) => category.id));
  const defaults = new Map(defaultCards.map((card) => [card.id, card]));
  const words = [];
  const seenWords = new Set();
  const seenPlaces = new Set();

  for (const row of parsed.rows) {
    const values = Object.fromEntries(parsed.header.map((name, index) => [name, (row.cells[index] ?? '').trim()]));
    const wordId = values.wordId || '';
    if (!/^w-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(wordId) || wordId.length > 80) {
      errors.push(failure(row.line, 'wordId', 'wordId_invalide', colonne('wordId')));
    }
    if (wordId && seenWords.has(wordId)) errors.push(failure(row.line, 'wordId', 'wordId_duplique', colonne('wordId')));
    seenWords.add(wordId);
    if (!LEVELS.includes(values.niveau)) errors.push(failure(row.line, 'niveau', 'valeur_invalide', colonne('niveau')));
    if (!['1', '2', '3', '4'].includes(values.palier)) errors.push(failure(row.line, 'palier', 'valeur_invalide', colonne('palier')));
    if (!categoryIds.has(values.categorie)) errors.push(failure(row.line, 'categorie', 'categorie_invalide', colonne('categorie')));
    if (!ROLES.includes(values.role)) errors.push(failure(row.line, 'role', 'valeur_invalide', colonne('role')));
    if (!validEmoji(values.emoji || '')) errors.push(failure(row.line, 'emoji', 'emoji_invalide', colonne('emoji')));
    if ((values.emoji || '').length > 32) errors.push(failure(row.line, 'emoji', 'emoji_trop_long', colonne('emoji')));

    for (const field of TEXT_FIELDS) {
      const value = values[field] || '';
      if (field !== 'ar' && !value) errors.push(failure(row.line, field, 'champ_obligatoire_vide', colonne(field)));
      if (Array.from(value).length > 40) errors.push(failure(row.line, field, 'texte_trop_long', colonne(field)));
      const problem = textProblem(value, names);
      if (problem) errors.push(failure(row.line, field, problem, colonne(field)));
    }

    const positions = {};
    for (const cols of [2, 3, 4, 5]) {
      const field = `pos_${cols}`;
      const position = parsePosition(values[field], cols);
      if (!position) errors.push(failure(row.line, field, 'position_invalide', colonne(field)));
      else {
        positions[String(cols)] = position;
        const key = `${values.categorie}|${cols}|${position.row}:${position.col}`;
        if (seenPlaces.has(key)) errors.push(failure(row.line, field, 'position_dupliquee', colonne(field)));
        seenPlaces.add(key);
      }
    }

    // L16-02 : formes darija facultatives, vérifiées comme les autres textes (taille, noms interdits).
    for (const problem of formProblems(values, textProblem, names)) {
      errors.push(failure(row.line, problem.field, problem.reason, colonne(problem.field)));
    }

    for (const field of ['relecteur_fr', 'relecteur_dr']) {
      if (values[field] && !/^[A-Z]{2,4}$/.test(values[field])) {
        errors.push(failure(row.line, field, 'relecteur_invalide', colonne(field)));
      }
    }
    const dateProblem = dateError(values.date_relecture || '', today);
    if (dateProblem) errors.push(failure(row.line, 'date_relecture', dateProblem, colonne('date_relecture')));

    let secondVoice = '';
    const note = values.note || '';
    if (note) {
      const match = /^2e_voix\s*=\s*([A-Z]{2,4})$/.exec(note);
      if (!match) errors.push(failure(row.line, 'note', 'note_invalide', colonne('note')));
      else secondVoice = match[1];
    }
    if (secondVoice && [values.relecteur_fr, values.relecteur_dr].includes(secondVoice)) {
      errors.push(failure(row.line, 'note', 'seconde_voix_identique', colonne('note')));
    }
    if (!FUNCTIONS.includes(values.fonction || '')) errors.push(failure(row.line, 'fonction', 'valeur_invalide', colonne('fonction')));

    const legacyId = legacyIdOf(wordId);
    words.push({
      wordId,
      niveau: values.niveau || '',
      palier: Number(values.palier) || 0,
      categorie: values.categorie || '',
      role: values.role || '',
      emoji: values.emoji || '',
      fr: values.fr || '',
      drLat: values.dr_lat || '',
      drAr: values.dr_ar || '',
      arStandard: values.ar || '',
      drLatPluriel: values.dr_lat_pluriel || '',
      drLatPasse: values.dr_lat_passe || '',
      drArPluriel: values.dr_ar_pluriel || '',
      drArPasse: values.dr_ar_passe || '',
      positions,
      relecteurFr: values.relecteur_fr || '',
      relecteurDr: values.relecteur_dr || '',
      dateRevision: values.date_relecture || '',
      secondVoice,
      fonction: values.fonction || '',
      status: computeReviewStatus({ relecteurFr: values.relecteur_fr, relecteurDr: values.relecteur_dr, dateRevision: values.date_relecture, secondVoice }),
      legacyId: defaults.has(legacyId) ? legacyId : '',
    });
  }
  return { words, errors };
}

const SHA_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

function sha256(text) {
  const bytes = new TextEncoder().encode(text);
  const bitLength = bytes.length * 8;
  const paddedLength = Math.ceil((bytes.length + 9) / 64) * 64;
  const data = new Uint8Array(paddedLength);
  data.set(bytes);
  data[bytes.length] = 0x80;
  const view = new DataView(data.buffer);
  view.setUint32(paddedLength - 8, Math.floor(bitLength / 0x100000000));
  view.setUint32(paddedLength - 4, bitLength >>> 0);
  const hash = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const rotate = (value, count) => (value >>> count) | (value << (32 - count));
  for (let offset = 0; offset < paddedLength; offset += 64) {
    const words = new Uint32Array(64);
    for (let i = 0; i < 16; i += 1) words[i] = view.getUint32(offset + i * 4);
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotate(words[i - 15], 7) ^ rotate(words[i - 15], 18) ^ (words[i - 15] >>> 3);
      const s1 = rotate(words[i - 2], 17) ^ rotate(words[i - 2], 19) ^ (words[i - 2] >>> 10);
      words[i] = (words[i - 16] + s0 + words[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = hash;
    for (let i = 0; i < 64; i += 1) {
      const s1 = rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25);
      const choice = (e & f) ^ (~e & g);
      const temp1 = (h + s1 + choice + SHA_K[i] + words[i]) >>> 0;
      const s0 = rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (s0 + majority) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    hash[0] = (hash[0] + a) >>> 0; hash[1] = (hash[1] + b) >>> 0;
    hash[2] = (hash[2] + c) >>> 0; hash[3] = (hash[3] + d) >>> 0;
    hash[4] = (hash[4] + e) >>> 0; hash[5] = (hash[5] + f) >>> 0;
    hash[6] = (hash[6] + g) >>> 0; hash[7] = (hash[7] + h) >>> 0;
  }
  return hash.map((value) => value.toString(16).padStart(8, '0')).join('');
}

function canonicalCategory(category) {
  return { id: category.id, fr: category.fr, dr: category.dr, ar: category.ar, emoji: category.emoji, color: category.color, colorSoft: category.colorSoft || '' };
}

function canonicalWord(word) {
  return {
    wordId: word.wordId, niveau: word.niveau, palier: word.palier, categorie: word.categorie,
    role: word.role, emoji: word.emoji, fr: word.fr, drLat: word.drLat, drAr: word.drAr,
    arStandard: word.arStandard,
    drLatPluriel: word.drLatPluriel || '', drLatPasse: word.drLatPasse || '',
    drArPluriel: word.drArPluriel || '', drArPasse: word.drArPasse || '',
    positions: Object.fromEntries(['2', '3', '4', '5'].map((cols) => [cols, { row: word.positions[cols].row, col: word.positions[cols].col }])),
    relecteurFr: word.relecteurFr, relecteurDr: word.relecteurDr, dateRevision: word.dateRevision,
    secondVoice: word.secondVoice, fonction: word.fonction, status: word.status, legacyId: word.legacyId,
  };
}

export function canonicalRevision(categories, words) {
  return sha256(JSON.stringify({
    categories: categories.map(canonicalCategory),
    words: words.map(canonicalWord),
  }));
}

export function buildLexiqueData({ categories, words }) {
  const normalizedCategories = categories.map(canonicalCategory);
  const normalizedWords = words.map(canonicalWord);
  return {
    schema: 1,
    revision: canonicalRevision(normalizedCategories, normalizedWords),
    categories: normalizedCategories,
    words: normalizedWords,
  };
}

// v10.69 : le lexique (~1 000 mots, 482 Ko) est découpé en morceaux. Seuls la révision et les
// catégories restent sur le chemin du premier écran ; les mots sont assemblés à la demande.
// Chaque fichier reste compact (une seule ligne de données) pour tenir sous la limite du Lot 17.
export const LEXIQUE_CHUNKS = 6;
const GENERATED_HEADER = '// Fichier généré par tools/import-lexique.mjs — ne pas modifier à la main.\n';

export function renderLexiqueBundle(data) {
  const size = Math.ceil(data.words.length / LEXIQUE_CHUNKS);
  const chunks = Array.from({ length: LEXIQUE_CHUNKS }, (_, index) => data.words.slice(index * size, (index + 1) * size));
  const files = new Map();
  files.set('lexique-categories.js', `${GENERATED_HEADER}// Catégories et empreinte : nécessaires à l'accueil, sans charger un seul mot.\nexport const LEXIQUE_SCHEMA = ${JSON.stringify(data.schema)};\nexport const LEXIQUE_REVISION = ${JSON.stringify(data.revision)};\nexport const LEXIQUE_CATEGORIES = ${JSON.stringify(data.categories)};\n`);
  chunks.forEach((words, index) => {
    files.set(`lexique-words-${index + 1}.js`, `${GENERATED_HEADER}export const LEXIQUE_WORDS_${index + 1} = ${JSON.stringify(words)};\n`);
  });
  const imports = chunks.map((_, index) => `import { LEXIQUE_WORDS_${index + 1} } from './lexique-words-${index + 1}.js';`).join('\n');
  const words = chunks.map((_, index) => `...LEXIQUE_WORDS_${index + 1}`).join(', ');
  files.set('lexique-data.js', `${GENERATED_HEADER}// Assemblage à la demande : un écran sans lexique ne charge aucun mot.\nimport { LEXIQUE_CATEGORIES, LEXIQUE_SCHEMA, LEXIQUE_REVISION } from './lexique-categories.js';\n${imports}\nexport const LEXIQUE = { schema: LEXIQUE_SCHEMA, revision: LEXIQUE_REVISION, categories: LEXIQUE_CATEGORIES, words: [${words}] };\n`);
  return files;
}

export function renderLexiqueModule(data) {
  return renderLexiqueBundle(data).get('lexique-data.js');
}

export function importLexique({ sourceText, categoriesText, forbiddenNames = [], today = new Date().toISOString().slice(0, 10), baseCategories = [], defaultCards = [], voiceIndex = {}, voiceFiles = null }) {
  const categoryResult = validateCategoriesCsv(categoriesText, { baseCategories, forbiddenNames });
  const wordResult = validateLexiqueCsv(sourceText, { categories: [...baseCategories, ...categoryResult.categories], defaultCards, forbiddenNames, today });
  const errors = [...categoryResult.errors, ...wordResult.errors];
  if (errors.length) return { data: null, missingCsv: null, errors };
  const data = buildLexiqueData({ categories: categoryResult.categories, words: wordResult.words });
  return { data, missingCsv: renderMissingVoices(data.words, voiceIndex, voiceFiles), errors: [] };
}
