// Fichier : modules/obf.js
// Rôle : format ouvert Open Board Format (OBF 0.1 / .obf et .obz) — export et import 100 % locaux d'une grille,
//        sans jamais inclure les photos personnelles ni les voix enregistrées par la famille.
// Version : v10.63 (Lot 13) — écriture et lecture zip en JavaScript pur, sans dépendance ni CDN.
// Dépendances : aucune (fonctions pures, testables dans Node).
// API exportée : OBF_FORMAT, limites et licences, slugKey, cleanTextValue, cardPlace, buildObfBoard,
//        serializeObf, buildObzBytes, readZip, readObfFile, parseObfBoard, cardsFromBoard,
//        isExportableImageSource, gridCategoriesForCards, savedGridEntries, obfText.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-obf-privacy.mjs, tools/test-obf-roundtrip.mjs, tools/e2e/obf.spec.mjs.
//
// Règles de vie privée tenues ici :
// - le constructeur ne lit jamais card.photo, card.video ni card.audios : seules les images fournies
//   par `imageFor` (pictogrammes de la base ou ARASAAC libres) peuvent entrer dans le fichier ;
// - aucune URL distante n'est écrite comme image chargeable : les images sont soit embarquées (data:),
//   soit des fichiers relatifs du zip ;
// - l'import ne lit que du JSON et des entrées du zip : rien n'est exécuté, rien n'est envoyé.

export const OBF_FORMAT = 'open-board-0.1';
export const OBF_MAX_FILE_BYTES = 20 * 1024 * 1024;
export const OBF_MAX_BUTTONS = 500;
export const OBF_MAX_ROWS = 100;
export const OBF_MAX_COLUMNS = 20;
export const OBF_LABEL_MAX = 60;
export const OBF_CARD_LABEL_MAX = 40;
export const OBF_ID_MAX = 120;

// Licences des images libres exportées (L13-04).
export const ARASAAC_LICENSE = Object.freeze({
  type: 'CC BY-NC-SA 4.0',
  author: 'Sergio Palao',
  source: 'ARASAAC',
  url: 'https://arasaac.org',
});
export const MULBERRY_LICENSE = Object.freeze({
  type: 'CC BY-SA 4.0',
  author: 'Steve Lee',
  source: 'Mulberry Symbols',
  url: 'https://mulberrysymbols.org',
});
export const OPENMOJI_LICENSE = Object.freeze({
  type: 'CC BY-SA 4.0',
  author: 'OpenMoji',
  source: 'OpenMoji',
  url: 'https://openmoji.org',
});
export const OBF_USAGE_NOTE = 'Usage non commercial. Les pictogrammes ARASAAC (CC BY-NC-SA, Sergio Palao) '
  + 'et les images Mulberry / OpenMoji (CC BY-SA) gardent la licence indiquée sur chaque image.';

// Libellés d'interface : français, darija (lettres arabes) et arabe. Les autres langues retombent sur le français.
const STRINGS = {
  fr: {
    exportJson: '🌍 Exporter la grille (.obf)',
    exportZip: '🗂️ Exporter avec les images (.obz)',
    importLabel: '📥 Importer une grille (format ouvert)',
    preparing: '⏳ Préparation de la grille…',
    exported: '✅ Grille exportée. Le fichier reste sur ce téléphone.',
    exportEmpty: 'Cette grille n’a pas encore de carte à exporter.',
    exportError: 'La grille n’a pas pu être préparée. Réessayez.',
    imported: '✅ Grille importée et ajoutée. Rien n’a été effacé.',
    importError: 'Ce fichier n’a pas pu être lu. La grille n’a pas été ajoutée.',
    tooBig: 'Ce fichier est trop volumineux (maximum 20 Mo).',
    noCards: 'Cette grille ne contient aucune carte lisible.',
    confirm: 'Ajouter la grille « %name% » (%count% cartes) ?\n\nRien n’est effacé : les cartes du téléphone restent en place.',
  },
  dr: {
    exportJson: '🌍 صدّر الشبكة (.obf)',
    exportZip: '🗂️ صدّر مع الصور (.obz)',
    importLabel: '📥 دخّل شبكة (صيغة مفتوحة)',
    preparing: '⏳ كنجهزو الشبكة…',
    exported: '✅ تصدّرت الشبكة. الملف كيبقى فالتليفون.',
    exportEmpty: 'هاد الشبكة مازال ما فيها حتى كارطة.',
    exportError: 'ما قدرناش نجهزو الشبكة. عاود جرّب.',
    imported: '✅ دخّلت الشبكة وتزادت. حتى شي حاجة ما تمسحات.',
    importError: 'ما قدرناش نقراو هاد الملف. الشبكة ما تزادتش.',
    tooBig: 'هاد الملف كبير بزاف (20 ميغا فالأقصى).',
    noCards: 'هاد الشبكة ما فيها حتى كارطة مقروءة.',
    confirm: 'نزيدو الشبكة « %name% » (%count% كارطات)؟\n\nحتى شي حاجة ما كتمسح: الكارطات اللي فالتليفون كيبقاو بلاصتهم.',
  },
  ar: {
    exportJson: '🌍 تصدير الشبكة (.obf)',
    exportZip: '🗂️ تصدير مع الصور (.obz)',
    importLabel: '📥 استيراد شبكة (صيغة مفتوحة)',
    preparing: '⏳ جارٍ تجهيز الشبكة…',
    exported: '✅ تم تصدير الشبكة. الملف يبقى في هذا الهاتف.',
    exportEmpty: 'لا توجد بعد أي بطاقة في هذه الشبكة.',
    exportError: 'تعذّر تجهيز الشبكة. أعد المحاولة.',
    imported: '✅ تم استيراد الشبكة وإضافتها. لم يُحذف شيء.',
    importError: 'تعذّرت قراءة هذا الملف. لم تُضف الشبكة.',
    tooBig: 'هذا الملف كبير جدًا (20 ميغابايت كحد أقصى).',
    noCards: 'لا تحتوي هذه الشبكة أي بطاقة قابلة للقراءة.',
    confirm: 'إضافة الشبكة « %name% » (%count% بطاقات)؟\n\nلن يُحذف شيء: بطاقات الهاتف تبقى في مكانها.',
  },
};

export function obfText(code) {
  return STRINGS[code] || STRINGS.fr;
}

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

// ---------- 1. Texte et identifiants propres ----------
const CONTROL_CHARS = /[\u0000-\u001F\u007F]/g;

export function cleanTextValue(value, max = OBF_LABEL_MAX) {
  return String(value ?? '').replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

// Même clé que modules/visuals.js (slugKey) : sert à retrouver le pictogramme de la base.
export const slugKey = (text) => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036F]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function cleanIdentifier(value) {
  const clean = String(value ?? '').trim();
  return /^[\w.:-]{1,120}$/.test(clean) ? clean : '';
}

function obfError(message) {
  const error = new Error(message);
  error.obf = true;
  return error;
}

function assertWithinSize(bytes) {
  const size = bytes && typeof bytes.byteLength === 'number' ? bytes.byteLength : 0;
  if (size > OBF_MAX_FILE_BYTES) throw obfError(obfText('fr').tooBig);
}

// ---------- 2. Place d'une carte dans la grille (même règle que print-grid.js) ----------
function validPlace(place, cols) {
  return Boolean(place) && Number.isInteger(place.row) && Number.isInteger(place.col)
    && place.row >= 1 && place.row <= OBF_MAX_ROWS && place.col >= 1 && place.col <= cols;
}

export function cardPlace(card, cols) {
  const sizeKey = String(cols);
  const saved = card && card.positions && typeof card.positions === 'object' ? card.positions[sizeKey] : null;
  if (validPlace(saved, cols)) return { row: saved.row, col: saved.col };
  if (validPlace({ row: card?.gridRow, col: card?.gridCol }, cols)) return { row: card.gridRow, col: card.gridCol };
  return null;
}

// ---------- 3. Export : carte(s) → grille OBF ----------
function registerImage(media, images, imageIdByKey) {
  const key = media.key || `image-${images.length + 1}`;
  if (imageIdByKey.has(key)) return imageIdByKey.get(key);
  const id = `image-${images.length + 1}`;
  const ext = extensionForMime(media.mime);
  images.push({
    id,
    key,
    mime: media.mime || 'image/png',
    fileName: `${id}.${ext}`,
    bytes: media.bytes,
    license: media.license || MULBERRY_LICENSE,
  });
  imageIdByKey.set(key, id);
  return id;
}

function entryForCard(card, cols) {
  const place = cardPlace(card, cols);
  if (!place) return null;
  const label = cleanTextValue(card.fr, OBF_LABEL_MAX);
  if (!label) return null;
  return { card, label, row: place.row, col: place.col };
}

async function buttonForEntry(entry, images, imageIdByKey, imageFor) {
  const buttonId = cleanIdentifier(entry.card.id) || `button-${entry.row}-${entry.col}`;
  const button = { id: buttonId, label: entry.label, _row: entry.row, _col: entry.col };
  const spoken = cleanTextValue(entry.card.sayFr, OBF_LABEL_MAX);
  if (spoken && spoken !== entry.label) button.vocalization = spoken;
  const media = imageFor ? await imageFor(entry.card) : null;
  if (media && media.bytes && media.bytes.byteLength) button.image_id = registerImage(media, images, imageIdByKey);
  button.grid = { rows: 1, columns: 1, order: [[buttonId]] };
  return button;
}

export async function buildObfBoard({ id, name, locale = 'fr', cols = 4, cards = [], imageFor = null } = {}) {
  const entries = (Array.isArray(cards) ? cards : []).map((card) => entryForCard(card, cols)).filter(Boolean);
  entries.sort((a, b) => a.row - b.row || a.col - b.col);
  const images = [];
  const imageIdByKey = new Map();
  const used = new Set();
  const buttons = [];
  for (const entry of entries) {
    const button = await buttonForEntry(entry, images, imageIdByKey, imageFor);
    while (used.has(button.id)) button.id = `${button.id}-${buttons.length + 1}`;
    used.add(button.id);
    button.grid.order = [[button.id]];
    buttons.push(button);
  }
  const rows = buttons.reduce((max, button) => Math.max(max, button._row), 1);
  const order = Array.from({ length: rows }, () => Array.from({ length: cols }, () => null));
  for (const button of buttons) if (button._col <= cols) order[button._row - 1][button._col - 1] = button.id;
  const board = {
    format: OBF_FORMAT,
    id: cleanIdentifier(id) || `kalimati-${Date.now().toString(36)}`,
    name: cleanTextValue(name, 40) || 'Kalimati',
    locale,
    buttons,
    grid: { rows, columns: cols, order },
  };
  return { board, images };
}

function publicButton(button) {
  const out = { id: button.id, label: button.label };
  if (button.vocalization) out.vocalization = button.vocalization;
  if (button.image_id) out.image_id = button.image_id;
  out.grid = button.grid;
  return out;
}

// `embedImages` : .obf seul (images en data:) ou .obz (images en fichiers relatifs).
export function serializeObf(board, images = [], { embedImages = true } = {}) {
  const plainImages = images.map((image) => (embedImages
    ? { id: image.id, data_url: `data:${image.mime};base64,${bytesToBase64(image.bytes)}`, license: image.license }
    : { id: image.id, url: `images/${image.fileName}`, license: image.license }));
  const copy = {
    format: OBF_FORMAT,
    id: board.id,
    name: board.name,
    locale: board.locale,
    buttons: board.buttons.map(publicButton),
    images: plainImages,
    grid: board.grid,
  };
  return JSON.stringify(copy, null, 2);
}

export function buildObzBytes(board, images = []) {
  const boardPath = `boards/${board.id}.obf`;
  const manifest = {
    format: OBF_FORMAT,
    root: boardPath,
    paths: { boards: [boardPath], images: images.map((image) => `images/${image.fileName}`) },
    source: 'Kalimati',
    license: OBF_USAGE_NOTE,
  };
  const files = [
    { name: 'manifest.json', data: utf8ToBytes(JSON.stringify(manifest, null, 2)) },
    { name: boardPath, data: utf8ToBytes(serializeObf(board, images, { embedImages: false })) },
    ...images.map((image) => ({ name: `images/${image.fileName}`, data: image.bytes })),
  ];
  return zipStore(files);
}

// ---------- 4. Import : lecture et validation stricte ----------
function numberInRange(value, min, max) {
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : null;
}

function orderPositions(order) {
  const map = new Map();
  if (!Array.isArray(order)) return map;
  order.forEach((row, rowIndex) => {
    if (!Array.isArray(row)) return;
    row.forEach((buttonId, colIndex) => {
      const id = cleanIdentifier(buttonId);
      if (id && !map.has(id)) map.set(id, { row: rowIndex + 1, col: colIndex + 1 });
    });
  });
  return map;
}

function normalizedButtons(rawButtons, positions) {
  const buttons = [];
  const seen = new Set();
  let cursor = 0;
  for (const raw of rawButtons) {
    if (buttons.length >= OBF_MAX_BUTTONS) break;
    const id = cleanIdentifier(raw && raw.id);
    const label = cleanTextValue(raw && raw.label, OBF_LABEL_MAX);
    if (!id || !label || seen.has(id)) continue;
    seen.add(id);
    const position = positions.get(id) || null;
    buttons.push({
      id,
      label,
      vocalization: cleanTextValue(raw.vocalization, OBF_LABEL_MAX) || '',
      position,
      fallbackIndex: cursor,
    });
    cursor += 1;
  }
  return buttons;
}

export function parseObfBoard(text) {
  let data;
  try {
    data = JSON.parse(String(text ?? ''));
  } catch {
    throw obfError('Ce fichier n’est pas une grille au format ouvert (OBF).');
  }
  if (!data || typeof data !== 'object' || data.format !== OBF_FORMAT) {
    throw obfError('Ce fichier n’est pas une grille au format ouvert (OBF).');
  }
  const rawButtons = Array.isArray(data.buttons) ? data.buttons : [];
  if (rawButtons.length > OBF_MAX_BUTTONS) throw obfError('Cette grille contient trop de boutons (maximum 500).');
  const grid = data.grid && typeof data.grid === 'object' ? data.grid : {};
  const columns = numberInRange(grid.columns, 1, 99);
  if (columns && columns > OBF_MAX_COLUMNS) throw obfError('Cette grille est trop large pour Kalimati.');
  const rows = numberInRange(grid.rows, 1, OBF_MAX_ROWS);
  if (Number(grid.rows) > OBF_MAX_ROWS) throw obfError('Cette grille est trop grande pour Kalimati.');
  const buttons = normalizedButtons(rawButtons, orderPositions(grid.order));
  return {
    id: cleanIdentifier(data.id) || 'imported-board',
    name: cleanTextValue(data.name, 40) || 'Grille importée',
    locale: cleanTextValue(data.locale, 12) || 'fr',
    rows: rows || 1,
    columns: columns || 4,
    buttons,
  };
}

export async function readObfFile({ bytes, fileName = '' } = {}) {
  assertWithinSize(bytes);
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const zip = isZip(data);
  if (zip) return readObz(data);
  if (/\.obz$/i.test(fileName) && !zip) throw obfError('Ce fichier .obz ne contient aucune grille.');
  return { board: parseObfBoard(utf8Decoder.decode(data)), images: [] };
}

async function readObz(bytes) {
  const files = await readZip(bytes);
  const manifest = manifestOf(files);
  const boards = files.filter((file) => /\.obf$/i.test(file.name));
  const root = manifest && typeof manifest.root === 'string' ? manifest.root : '';
  const boardFile = files.find((file) => file.name === root) || boards[0];
  if (!boardFile) throw obfError('Ce fichier .obz ne contient aucune grille.');
  return {
    board: parseObfBoard(utf8Decoder.decode(boardFile.data)),
    images: files.filter((file) => /^images\//i.test(file.name)),
    manifest,
  };
}

function manifestOf(files) {
  const file = files.find((entry) => entry.name === 'manifest.json');
  if (!file) return null;
  try {
    return JSON.parse(utf8Decoder.decode(file.data));
  } catch {
    return null;
  }
}

// Une image n'est exportée que si elle vient d'une banque libre choisie dans l'app (ARASAAC).
// Jamais une photo prise ou choisie par le parent (source « camera » / « gallery »).
export function isExportableImageSource(source) {
  return source === 'arasaac';
}

// Une grille importée devient une nouvelle grille (nouvelle catégorie), sans toucher aux autres.
function looksArabic(text) {
  return /[\u0600-\u06FF]/.test(String(text || ''));
}

export function cardsFromBoard(board, { cat, cols = 4, now = Date.now() } = {}) {
  const category = cleanIdentifier(cat) || `obf-${Date.now().toString(36)}`;
  const stamp = Number(now) || Date.now();
  const cards = [];
  const occupied = new Set();
  const buttons = Array.isArray(board && board.buttons) ? board.buttons : [];
  for (const button of buttons) {
    const label = cleanTextValue(button.label, OBF_CARD_LABEL_MAX);
    if (!label) continue;
    const place = nextPlace(button.position, cols, occupied);
    occupied.add(`${place.row}:${place.col}`);
    const id = `obf-${stamp.toString(36)}-${cards.length + 1}`;
    const card = {
      id, wordId: id, cat: category, fr: label, sub: '', dr: '', ar: '', emoji: '',
      gram: 'noun', visualKey: null, sayFr: '', sayAr: '', photo: null, video: null,
      audios: {}, order: cards.length, gridRow: place.row, gridCol: place.col, positions: {}, hidden: false,
    };
    if (looksArabic(button.vocalization || label)) card.sayAr = cleanTextValue(button.vocalization, OBF_LABEL_MAX);
    else card.sayFr = cleanTextValue(button.vocalization, OBF_LABEL_MAX);
    if (place.col <= cols) card.positions[String(cols)] = { row: place.row, col: place.col };
    cards.push(card);
  }
  return { cards, name: cleanTextValue(board && board.name, OBF_CARD_LABEL_MAX) || 'Grille importée' };
}

function nextPlace(position, cols, occupied) {
  if (position && position.row <= OBF_MAX_ROWS && position.col <= cols && !occupied.has(`${position.row}:${position.col}`)) {
    return { row: position.row, col: position.col };
  }
  const limit = OBF_MAX_ROWS * cols;
  for (let index = 0; index < limit; index += 1) {
    const row = Math.floor(index / cols) + 1;
    const col = (index % cols) + 1;
    if (!occupied.has(`${row}:${col}`)) return { row, col };
  }
  return { row: OBF_MAX_ROWS, col: cols };
}

// Réglages des grilles importées : [{ id: 'obf-…', name: '…' }].
export function savedGridEntries(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of value) {
    const id = cleanIdentifier(entry && entry.id);
    const name = cleanTextValue(entry && entry.name, OBF_CARD_LABEL_MAX);
    if (!/^obf-[a-z0-9]+$/.test(id) || !name || seen.has(id)) continue;
    seen.add(id);
    out.push({ id, name });
  }
  return out;
}

export function gridCategoriesForCards(cards, saved) {
  const savedNames = new Map(savedGridEntries(saved).map((entry) => [entry.id, entry.name]));
  const ids = new Set((Array.isArray(cards) ? cards : []).map((card) => card && card.cat).filter((id) => /^obf-[a-z0-9]+$/.test(String(id || ''))));
  return [...ids].map((id) => {
    const name = savedNames.get(id);
    return {
      id,
      fr: name || 'Grille importée',
      dr: name || 'Grille importée',
      ar: name || 'شبكة مستوردة',
      emoji: '📥',
      color: '#6B8E7B',
      colorSoft: '#A9C3B3',
    };
  });
}

// ---------- 5. Encodage / décodage sans dépendance ----------
export function utf8ToBytes(text) {
  return utf8Encoder.encode(String(text ?? ''));
}

export function bytesToUtf8(bytes) {
  return utf8Decoder.decode(bytes);
}

export function bytesToBase64(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  let binary = '';
  for (let i = 0; i < data.length; i += 0x8000) binary += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(binary);
}

function extensionForMime(mime) {
  const map = { 'image/svg+xml': 'svg', 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
  return map[String(mime || '').toLowerCase()] || 'png';
}

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}

// ---------- 6. Zip « store » (aucune compression) : lisible partout, même hors ligne ----------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let k = 0; k < 8; k += 1) value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;
    table[n] = value >>> 0;
  }
  return table;
})();

function crc32(data) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i += 1) crc = CRC_TABLE[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function dosStamp(date) {
  const d = date || new Date();
  const year = Math.max(1980, d.getFullYear());
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

function localHeader({ name, crc, size, time, date }) {
  const header = new Uint8Array(30 + name.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x04034B50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0x0800, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, time, true);
  view.setUint16(12, date, true);
  view.setUint32(14, crc, true);
  view.setUint32(18, size, true);
  view.setUint32(22, size, true);
  view.setUint16(26, name.length, true);
  view.setUint16(28, 0, true);
  header.set(name, 30);
  return header;
}

function centralHeader({ name, crc, size, offset, time, date }) {
  const header = new Uint8Array(46 + name.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x02014B50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, 0x0800, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, time, true);
  view.setUint16(14, date, true);
  view.setUint32(16, crc, true);
  view.setUint32(20, size, true);
  view.setUint32(24, size, true);
  view.setUint16(28, name.length, true);
  view.setUint32(42, offset, true);
  header.set(name, 46);
  return header;
}

export function zipStore(files) {
  const locals = [];
  const centrals = [];
  const stamp = dosStamp(new Date());
  let offset = 0;
  for (const file of files) {
    const name = utf8ToBytes(file.name);
    const data = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data || []);
    const crc = crc32(data);
    const local = localHeader({ name, crc, size: data.length, time: stamp.time, date: stamp.date });
    centrals.push(centralHeader({ name, crc, size: data.length, offset, time: stamp.time, date: stamp.date }));
    locals.push(local, data);
    offset += local.length + data.length;
  }
  const central = concatBytes(centrals);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054B50, true);
  view.setUint16(8, centrals.length, true);
  view.setUint16(10, centrals.length, true);
  view.setUint32(12, central.length, true);
  view.setUint32(16, offset, true);
  return concatBytes([...locals, central, end]);
}

function isZip(bytes) {
  return bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4B && [3, 5, 7].includes(bytes[2]);
}

function viewOf(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function findEndOfCentralDirectory(view) {
  const limit = Math.max(0, view.byteLength - 22 - 0xFFFF);
  for (let i = view.byteLength - 22; i >= limit; i -= 1) {
    if (view.getUint32(i, true) === 0x06054B50) return i;
  }
  return -1;
}

export async function readZip(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  assertWithinSize(data);
  const view = viewOf(data);
  const end = findEndOfCentralDirectory(view);
  if (end < 0) throw obfError('Ce fichier .obz n’est pas une archive lisible.');
  const count = view.getUint16(end + 10, true);
  const offset = view.getUint32(end + 16, true);
  const files = [];
  let cursor = offset;
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > data.length || view.getUint32(cursor, true) !== 0x02014B50) break;
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = utf8Decoder.decode(data.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;
    const entry = await readZipEntry(data, view, localOffset, method, compressedSize);
    if (entry) files.push({ name, data: entry });
  }
  return files;
}

async function readZipEntry(data, view, localOffset, method, compressedSize) {
  if (localOffset + 30 > data.length || view.getUint32(localOffset, true) !== 0x04034B50) return null;
  const nameLength = view.getUint16(localOffset + 26, true);
  const extraLength = view.getUint16(localOffset + 28, true);
  const start = localOffset + 30 + nameLength + extraLength;
  const raw = data.slice(start, start + compressedSize);
  if (method === 0) return raw;
  if (method === 8) return inflateRaw(raw);
  throw obfError('Cette archive .obz utilise une compression non prise en charge.');
}

async function inflateRaw(data) {
  if (typeof DecompressionStream === 'undefined') {
    throw obfError('Cette archive .obz comprimée demande un navigateur plus récent.');
  }
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
