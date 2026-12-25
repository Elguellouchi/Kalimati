// Fichier : modules/obf.js
// Rôle : format ouvert Open Board Format (OBF 0.1 / .obf et .obz) — export et import 100 % locaux d'une grille,
//        sans jamais inclure les photos personnelles ni les voix enregistrées par la famille.
// Version : v10.63 (Lot 13) — écriture et lecture zip en JavaScript pur, sans dépendance ni CDN.
// Dépendances : archive-zip.js, carte-partagee.js (fonctions pures, testables dans Node).
// API exportée : OBF_FORMAT, limites et licences, slugKey, buildObfBoard, serializeObf, buildObzBytes, readObfFile,
//        parseObfBoard, langueDuFichier, langueDesCartes, cardsFromBoard, imageDuBouton, imageSure, isExportableImageSource, gridCategoriesForCards,
//        savedGridEntries, REGARDS, obfText ; et, pour les autres modules : cleanTextValue, cardPlace, zipStore, readZip.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-obf-privacy.mjs, tools/test-obf-roundtrip.mjs, tools/test-lot-al-a18.mjs, tools/e2e/obf.spec.mjs.
//
// Règles de vie privée tenues ici :
// - le constructeur ne lit jamais card.photo, card.video ni card.audios : seules les images fournies
//   par `imageFor` (pictogrammes de la base ou ARASAAC libres) peuvent entrer dans le fichier ;
// - aucune URL distante n'est écrite comme image chargeable : les images sont soit embarquées (data:),
//   soit des fichiers relatifs du zip ;
// - l'import ne lit que du JSON et des entrées du zip : rien n'est exécuté, rien n'est envoyé.

import { isZip, readZip, zipStore } from './archive-zip.js';
import {
  GRILLE, cardPlace, carteRecue, cleanTextValue, creerCatalogue, emojiSur, ficheDuMot, lireFiche, placerCartes, placesRecues,
  safeVisualId, sansPrenom,
} from './carte-partagee.js';

export { cardPlace, cleanTextValue, readZip, zipStore };

export const OBF_FORMAT = 'open-board-0.1';
export const OBF_MAX_FILE_BYTES = 20 * 1024 * 1024;
export const OBF_MAX_BUTTONS = GRILLE.boutons;
export const OBF_MAX_ROWS = GRILLE.lignes;
export const OBF_MAX_COLUMNS = GRILLE.colonnes;
export const OBF_LABEL_MAX = 60;
export const OBF_CARD_LABEL_MAX = GRILLE.mot;

// Licences des images libres exportées (L13-04).
export const ARASAAC_LICENSE = Object.freeze({
  type: 'CC BY-NC-SA 4.0',
  author: 'Sergio Palao',
  source: 'ARASAAC',
  url: 'https://arasaac.org',
  notice: 'https://creativecommons.org/licenses/by-nc-sa/4.0/',
});
export const MULBERRY_LICENSE = Object.freeze({
  type: 'CC BY-SA 4.0',
  author: 'Steve Lee',
  source: 'Mulberry Symbols',
  url: 'https://mulberrysymbols.org',
  notice: 'https://creativecommons.org/licenses/by-sa/4.0/',
});
export const OPENMOJI_LICENSE = Object.freeze({
  type: 'CC BY-SA 4.0',
  author: 'OpenMoji',
  source: 'OpenMoji',
  url: 'https://openmoji.org',
  notice: 'https://creativecommons.org/licenses/by-sa/4.0/',
});
// Lot AN : dessins faits pour Kalimati (assets/kalimati). Beaucoup assemblent des images de Mulberry et d'OpenMoji : même licence.
export const KALIMATI_LICENSE = Object.freeze({
  type: 'CC BY-SA 4.0',
  author: 'Kalimati + Steve Lee (Mulberry Symbols) + OpenMoji',
  source: 'Kalimati',
  url: 'https://www.kalimati.ma',
  notice: 'https://creativecommons.org/licenses/by-sa/4.0/',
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
    shared: '✅ Grille exportée. Le fichier est parti là où vous l’avez choisi.',
    pret: '✅ Le fichier est prêt. Touchez « Envoyer le fichier ».',
    envoyer: '📤 Envoyer le fichier',
    sansImage: 'Cartes sans image dans le fichier : %n% (vos photos ne partent jamais).',
    langue: 'Langue de cette grille : %l%. Les mots seront ajoutés tels quels.',
    pages: 'Ce fichier contient %n% pages.\n\nOK : ajouter %m% pages, un dossier par page.\nAnnuler : ajouter seulement la première page.',
    pagesLaissees: 'Pages non ajoutées : %n%.',
    boutonsLaisses: 'Boutons sans texte, non ajoutés : %n%.',
    imagesPerdues: 'Images absentes du fichier : %n%.',
    exportEmpty: 'Cette grille n’a pas encore de carte à exporter.',
    exportError: 'La grille n’a pas pu être préparée. Réessayez.',
    imported: '✅ Grille importée et ajoutée. Rien n’a été effacé.',
    importError: 'Ce fichier n’a pas pu être lu. La grille n’a pas été ajoutée.',
    tooBig: 'Ce fichier est trop volumineux (maximum 20 Mo).',
    noCards: 'Cette grille ne contient aucune carte lisible.',
    confirm: 'Ajouter la grille « %name% » (%cartes%) ?\n\nRien n’est effacé : les cartes du téléphone restent en place.',
  },
  dr: {
    exportJson: '🌍 صدّر الشبكة (.obf)',
    exportZip: '🗂️ صدّرو مع الصور (.obz)',
    importLabel: '📥 دخّلو شبكة (صيغة مفتوحة)',
    preparing: '⏳ كنجهزو الشبكة…',
    exported: '✅ تصدّرت الشبكة. الملف كيبقى فالتليفون.',
    shared: '✅ تصدّرت الشبكة. أُرسل الملف إلى حيث اخترتم.',
    pret: '✅ الملف جاهز. اضغطوا على « إرسال الملف ».',
    envoyer: '📤 إرسال الملف',
    sansImage: 'بطاقات بلا صورة في الملف: %n% (صوركم لا تُرسل أبدًا).',
    langue: 'لغة هذه الشبكة: %l%. ستُضاف الكلمات كما هي.',
    pages: 'يحتوي هذا الملف على صفحات عددها %n%.\n\nموافق: إضافة صفحات عددها %m%، مجلد لكل صفحة.\nإلغاء: إضافة الصفحة الأولى فقط.',
    pagesLaissees: 'صفحات لم تُضف: %n%.',
    boutonsLaisses: 'أزرار بلا نص لم تُضف: %n%.',
    imagesPerdues: 'صور غير موجودة في الملف: %n%.',
    exportEmpty: 'هاد الشبكة مازال ما فيها حتى كارطة.',
    exportError: 'ما قدرناش نجهزو الشبكة. عاودو جرّبو.',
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
    shared: '✅ تم تصدير الشبكة. أُرسل الملف إلى حيث اخترتم.',
    pret: '✅ الملف جاهز. اضغطوا على « إرسال الملف ».',
    envoyer: '📤 إرسال الملف',
    sansImage: 'بطاقات بلا صورة في الملف: %n% (صوركم لا تُرسل أبدًا).',
    langue: 'لغة هذه الشبكة: %l%. ستُضاف الكلمات كما هي.',
    pages: 'يحتوي هذا الملف على صفحات عددها %n%.\n\nموافق: إضافة صفحات عددها %m%، مجلد لكل صفحة.\nإلغاء: إضافة الصفحة الأولى فقط.',
    pagesLaissees: 'صفحات لم تُضف: %n%.',
    boutonsLaisses: 'أزرار بلا نص لم تُضف: %n%.',
    imagesPerdues: 'صور غير موجودة في الملف: %n%.',
    exportEmpty: 'لا توجد بعد أي بطاقة في هذه الشبكة.',
    exportError: 'تعذّر تجهيز الشبكة. أعيدوا المحاولة.',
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

// ---------- 1. Identifiants propres ----------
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

// ---------- 2. Export : carte(s) → grille OBF ----------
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

function entryForCard(card, cols, options) {
  const place = cardPlace(card, cols);
  if (!place) return null;
  const fiche = ficheDuMot(card, options); // Lot AL (A18-02) : le mot sans le prénom
  return fiche ? { card, fiche, label: fiche.mot, row: place.row, col: place.col } : null;
}

async function buttonForEntry(entry, images, imageIdByKey, imageFor) {
  const { card, fiche } = entry;
  const buttonId = cleanIdentifier(card.id) || `button-${entry.row}-${entry.col}`;
  const button = { id: buttonId, label: entry.label, _row: entry.row, _col: entry.col };
  if (fiche.dit && fiche.dit !== entry.label) button.vocalization = fiche.dit;
  // Lot AL (A18-05, A18-06) : champs propres à Kalimati, ignorés par les autres applications.
  const image = safeVisualId(card.visualKey || card.vkey);
  Object.assign(button, Object.fromEntries(Object.entries({
    ext_kalimati_word: fiche.plus.m, ext_kalimati_emoji: fiche.plus.e, ext_kalimati_gram: fiche.plus.g,
    ext_kalimati_dr: fiche.plus.d, ext_kalimati_ar: fiche.plus.a, ext_kalimati_visual: image,
  }).filter(([, value]) => value)));
  const media = imageFor ? await imageFor(card) : null;
  if (media && media.bytes && media.bytes.byteLength) button.image_id = registerImage(media, images, imageIdByKey);
  return button;
}

// prenoms : prénoms à ne jamais écrire (carte-partagee.js, nomsPrives). catalogue : mots connus de l'application.
export async function buildObfBoard({ id, name, locale = 'fr', cols = 4, cards = [], imageFor = null, prenoms = [], catalogue } = {}) {
  const options = { prenoms, catalogue, max: OBF_LABEL_MAX };
  const entries = (Array.isArray(cards) ? cards : []).map((card) => entryForCard(card, cols, options)).filter(Boolean);
  entries.sort((a, b) => a.row - b.row || a.col - b.col);
  // Lot AL (A18-31) : deux cartes sur la même case, l'une disparaissait du plan. La deuxième prend une case libre.
  placerCartes(entries, cols).forEach((place, i) => Object.assign(entries[i], place));
  const images = [];
  const imageIdByKey = new Map();
  const used = new Set();
  const buttons = [];
  for (const entry of entries) {
    const button = await buttonForEntry(entry, images, imageIdByKey, imageFor);
    while (used.has(button.id)) button.id = `${button.id}-${buttons.length + 1}`;
    used.add(button.id);
    buttons.push(button);
  }
  const rows = buttons.reduce((max, button) => Math.max(max, button._row), 1);
  const order = Array.from({ length: rows }, () => Array.from({ length: cols }, () => null));
  for (const button of buttons) order[button._row - 1][button._col - 1] = button.id;
  const board = {
    format: OBF_FORMAT,
    id: cleanIdentifier(id) || `kalimati-${Date.now().toString(36)}`,
    name: cleanTextValue(sansPrenom(name, prenoms), 40) || 'Kalimati',
    locale,
    buttons,
    grid: { rows, columns: cols, order },
  };
  return { board, images };
}

const publicButton = (button) => Object.fromEntries(Object.entries(button).filter(([key]) => !key.startsWith('_')));

// Lot AL (A18-07) : noms de champs du format OBF 0.1. Image embarquée : `data` ; image du zip : `path` ; `url` désigne une image
// en ligne, donc jamais écrite ici.
const licenceObf = (licence) => ({
  type: licence.type, copyright_notice_url: licence.notice, source_url: licence.url, author_name: licence.author, author_url: licence.url,
});
function imageObf(image, embedImages) {
  const taille = imageSure(image.bytes) || { width: 300, height: 300 }; // un dessin SVG n'a pas de taille propre
  return {
    id: image.id,
    content_type: image.mime,
    width: taille.width,
    height: taille.height,
    ...(embedImages ? { data: `data:${image.mime};base64,${bytesToBase64(image.bytes)}` } : { path: `images/${image.fileName}` }),
    license: licenceObf(image.license),
  };
}

// `embedImages` : .obf seul (images en data:) ou .obz (images en fichiers relatifs).
export function serializeObf(board, images = [], { embedImages = true } = {}) {
  const copy = {
    format: OBF_FORMAT,
    id: board.id,
    name: board.name,
    locale: board.locale,
    buttons: board.buttons.map(publicButton),
    images: images.map((image) => imageObf(image, embedImages)),
    sounds: [],
    grid: board.grid,
  };
  return JSON.stringify(copy, null, 2);
}

export function buildObzBytes(board, images = []) {
  const boardPath = `boards/${board.id}.obf`;
  const manifest = {
    format: OBF_FORMAT,
    root: boardPath,
    paths: {
      boards: { [board.id]: boardPath },
      images: Object.fromEntries(images.map((image) => [image.id, `images/${image.fileName}`])),
      sounds: {},
    },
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

// ---------- 3. Import : lecture et validation stricte ----------
function numberInRange(value, min, max) {
  const number = Number(value);
  return Number.isInteger(number) && number >= min && number <= max ? number : null;
}

const texteDe = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim().slice(0, 200) : '');

function orderPositions(order) {
  const map = new Map();
  if (!Array.isArray(order)) return map;
  order.slice(0, OBF_MAX_ROWS).forEach((row, rowIndex) => {
    if (!Array.isArray(row)) return;
    row.slice(0, OBF_MAX_COLUMNS).forEach((buttonId, colIndex) => {
      const id = texteDe(buttonId);
      if (id && !map.has(id)) map.set(id, { row: rowIndex + 1, col: colIndex + 1 });
    });
  });
  return map;
}

// Lot AL (A18-26) : l'identifiant reçu n'est pas jugé (« bouton 1 », « é3 » étaient jetés). Il ne sert qu'à retrouver la place.
// Un bouton sans texte montré garde son texte dit ; sans aucun texte, il est compté dans `ignored`.
function normalizedButtons(rawButtons, positions) {
  const buttons = [];
  const seen = new Set();
  let ignored = 0;
  rawButtons.forEach((raw, index) => {
    const source = raw && typeof raw === 'object' ? raw : {};
    const vocalization = cleanTextValue(texteDe(source.vocalization), OBF_LABEL_MAX);
    const label = cleanTextValue(texteDe(source.label), OBF_LABEL_MAX) || vocalization;
    if (!label) { ignored += 1; return; }
    const id = texteDe(source.id);
    const position = id && !seen.has(id) ? positions.get(id) || null : null;
    seen.add(id);
    buttons.push({
      id: `b${index + 1}`,
      label,
      vocalization,
      position,
      imageId: texteDe(source.image_id),
      image: safeVisualId(texteDe(source.ext_kalimati_visual)),
      fiche: lireFiche({
        m: source.ext_kalimati_word, e: source.ext_kalimati_emoji, g: source.ext_kalimati_gram, d: source.ext_kalimati_dr, a: source.ext_kalimati_ar,
      }),
    });
  });
  return { buttons, ignored };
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
  if (Number(grid.columns) > OBF_MAX_COLUMNS) throw obfError('Cette grille est trop large pour Kalimati.');
  if (Number(grid.rows) > OBF_MAX_ROWS) throw obfError('Cette grille est trop grande pour Kalimati.');
  const { buttons, ignored } = normalizedButtons(rawButtons, orderPositions(grid.order));
  const id = cleanIdentifier(data.id) || 'imported-board';
  // Les anciens fichiers de Kalimati annonçaient la langue de l'écran, alors que leurs mots sont en français (A18-25).
  // Ils se reconnaissent à la liste « sounds », qui manquait.
  const locale = /^kalimati-/.test(id) && !Array.isArray(data.sounds) ? 'fr' : texteDe(data.locale);
  return {
    id,
    name: cleanTextValue(texteDe(data.name), 40) || 'Grille importée',
    locale: /^[a-z]{2,3}(?:[-_][a-z0-9]{1,8}){0,2}$/i.test(locale) ? locale : 'fr',
    rows: numberInRange(grid.rows, 1, OBF_MAX_ROWS) || 1,
    columns: numberInRange(grid.columns, 1, OBF_MAX_COLUMNS) || 4,
    buttons,
    ignored,
    images: (Array.isArray(data.images) ? data.images : []).filter((image) => image && typeof image === 'object').slice(0, OBF_MAX_BUTTONS),
  };
}

// Rend { board, boards, images, manifest, illisibles }. board : la première page ; boards : toutes les pages lisibles, dans l'ordre.
export async function readObfFile({ bytes, fileName = '' } = {}) {
  assertWithinSize(bytes);
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const zip = isZip(data);
  if (zip) return readObz(data);
  if (/\.obz$/i.test(fileName)) throw obfError('Ce fichier .obz ne contient aucune grille.');
  const board = parseObfBoard(utf8Decoder.decode(data));
  return { board, boards: [board], images: [], illisibles: 0 };
}

async function readObz(bytes) {
  const files = await readZip(bytes);
  const manifest = manifestOf(files);
  const pages = files.filter((file) => /\.obf$/i.test(file.name));
  const root = manifest && typeof manifest.root === 'string' ? manifest.root : '';
  const first = pages.find((file) => file.name === root) || pages[0];
  if (!first) throw obfError('Ce fichier .obz ne contient aucune grille.');
  const board = parseObfBoard(utf8Decoder.decode(first.data));
  // Lot AL (A18-26) : les autres pages du classeur. Une page abîmée est comptée, elle n'empêche pas les autres.
  const boards = [board];
  let illisibles = 0;
  for (const page of pages.filter((file) => file !== first)) {
    try { boards.push(parseObfBoard(utf8Decoder.decode(page.data))); } catch { illisibles += 1; }
  }
  return { board, boards, images: files.filter((file) => file !== first && !/\.obf$|^manifest\.json$/i.test(file.name)), manifest, illisibles };
}

function manifestOf(files) {
  const file = files.find((entry) => entry.name === 'manifest.json');
  if (!file) return null;
  try {
    const manifest = JSON.parse(utf8Decoder.decode(file.data));
    return manifest && typeof manifest === 'object' ? manifest : null;
  } catch {
    return null;
  }
}

// ---------- 4. Images reçues (Lot AL, A18-06) ----------
export const OBF_MAX_IMAGE_BYTES = 3 * 1024 * 1024;
const OBF_MAX_IMAGE_SIDE = 5000;

function tailleJpeg(data, view) {
  for (let at = 2; at + 9 < data.length && data[at] === 0xFF;) {
    const mark = data[at + 1];
    if (mark >= 0xC0 && mark <= 0xCF && ![0xC4, 0xC8, 0xCC].includes(mark)) return { width: view.getUint16(at + 7), height: view.getUint16(at + 5) };
    at += 2 + view.getUint16(at + 2);
  }
  return null;
}
function tailleWebp(data, view) {
  const sorte = String.fromCharCode(...data.subarray(12, 16));
  if (sorte === 'VP8X') return { width: 1 + (view.getUint32(24, true) & 0xFFFFFF), height: 1 + (view.getUint32(26, true) >>> 8) };
  if (sorte === 'VP8 ') return { width: view.getUint16(26, true) & 0x3FFF, height: view.getUint16(28, true) & 0x3FFF };
  if (sorte === 'VP8L') { const bits = view.getUint32(21, true); return { width: 1 + (bits & 0x3FFF), height: 1 + ((bits >>> 14) & 0x3FFF) }; }
  return null;
}
// Une vraie image PNG, JPEG, WebP ou GIF, d'après son contenu et non d'après son nom ; taille lue avant de l'ouvrir. Sinon null.
// Un SVG est refusé : c'est du code, pas une photo.
export function imageSure(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (data.length < 32 || data.length > OBF_MAX_IMAGE_BYTES) return null;
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let mime = '';
  let taille = null;
  if (view.getUint32(0) === 0x89504E47) { mime = 'image/png'; taille = { width: view.getUint32(16), height: view.getUint32(20) }; }
  else if (view.getUint16(0) === 0xFFD8) { mime = 'image/jpeg'; taille = tailleJpeg(data, view); }
  else if (view.getUint32(0) === 0x47494638) { mime = 'image/gif'; taille = { width: view.getUint16(6, true), height: view.getUint16(8, true) }; }
  else if (view.getUint32(0) === 0x52494646 && view.getUint32(8) === 0x57454250) { mime = 'image/webp'; taille = tailleWebp(data, view); }
  if (!taille || !taille.width || !taille.height || Math.max(taille.width, taille.height) > OBF_MAX_IMAGE_SIDE) return null;
  return { mime, ...taille };
}

function dataUrlToBytes(value) {
  const match = /^data:image\/[\w.+-]+;base64,([A-Za-z0-9+/=\s]+)$/.exec(value);
  if (!match || match[1].length > OBF_MAX_IMAGE_BYTES * 1.4) return null;
  try { return Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0)); } catch { return null; }
}

// Image d'un bouton : dans la page (data:) ou dans le zip. Jamais une adresse en ligne : rien n'est téléchargé.
// Rend { bytes, mime } ou null.
export function imageDuBouton(board, button, files = [], manifest = null) {
  if (!button.imageId) return null;
  const image = board.images.find((entry) => texteDe(entry.id) === button.imageId) || {};
  const embarquee = [image.data, image.data_url].find((value) => typeof value === 'string' && value.startsWith('data:'));
  const chemins = [image.path, image.url, manifest?.paths?.images?.[button.imageId]].filter((value) => typeof value === 'string');
  const bytes = embarquee ? dataUrlToBytes(embarquee) : files.find((file) => chemins.includes(file.name))?.data;
  const sure = bytes ? imageSure(bytes) : null;
  return sure ? { bytes, mime: sure.mime } : null;
}

// Une image n'est exportée que si elle vient d'une banque libre choisie dans l'app (ARASAAC).
// Jamais une photo prise ou choisie par le parent (source « camera » / « gallery »).
export function isExportableImageSource(source) {
  return source === 'arasaac';
}

// Langue écrite dans le fichier, si l'application la connaît : 'en', 'es'… Rend '' pour le français, 'ar' pour la darija et l'arabe.
export function langueDuFichier(locale) {
  const code = String(locale || '').toLowerCase().split(/[-_]/)[0];
  return code === 'fr' ? '' : (['ar', 'en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh'].includes(code) ? code : 'autre');
}

// Langue des mots d'une grille à exporter : le français, sauf si toutes ses cartes viennent d'une grille écrite dans une autre langue.
export function langueDesCartes(cards) {
  const langues = new Set(cards.map((card) => Object.entries(card.i18n || {}).find(([, mot]) => mot === card.fr)?.[0] || 'fr'));
  return langues.size === 1 ? [...langues][0] : 'fr';
}

// Une grille importée devient une nouvelle grille (nouvelle catégorie), sans toucher aux autres.
// Les cartes suivent l'ordre des boutons : cards[i].order est le rang du bouton dans board.buttons.
export function cardsFromBoard(board, { cat, cols = 4, now = Date.now(), catalogue, locales = [] } = {}) {
  const stamp = Number(now) || Date.now();
  const category = cleanIdentifier(cat) || `obf-${stamp.toString(36)}`;
  const buttons = Array.isArray(board && board.buttons) ? board.buttons : [];
  const langue = langueDuFichier(board && board.locale);
  // Un mot anglais ressemble parfois à un mot français : « pain » (la douleur) ne doit pas devenir la carte du pain. Dans une autre
  // langue que le français, seul l'identifiant du mot compte, jamais son texte.
  const mots = catalogue || creerCatalogue();
  const connus = langue ? { mot: mots.mot, texte: () => null } : mots;
  const places = placesRecues(buttons.map((button) => button.position), { cols, origine: board?.columns });
  const cards = buttons.map((button, index) => {
    const mot = cleanTextValue(button.label, OBF_CARD_LABEL_MAX);
    const card = carteRecue({
      id: `obf-${stamp.toString(36)}-${index + 1}`, cat: category, order: index, mot, place: places[index],
      fiche: button.fiche, image: button.image, catalogue: connus, locales,
      dit: button.vocalization && button.vocalization !== mot ? button.vocalization : (button.label !== mot ? button.label : ''),
    });
    // Lot AL (A18-25) : un mot anglais est dit par la voix anglaise quand l'application est en anglais (languages.js, motRecu).
    return langue && langue !== 'ar' && langue !== 'autre' ? { ...card, i18n: { [langue]: mot } } : card;
  });
  return { cards, name: cleanTextValue(board && board.name, OBF_CARD_LABEL_MAX) || 'Grille importée' };
}

// ---------- 5. Dossiers des grilles ajoutées ----------
// Dessin et couleur du dossier selon la façon dont la grille est arrivée (début de l'identifiant de ses cartes).
export const REGARDS = Object.freeze({
  obf: { emoji: '📥', color: '#6B8E7B', colorSoft: '#A9C3B3' },
  qr: { emoji: '📲', color: '#6B8E7B', colorSoft: '#A9C3B3' },
  share: { emoji: '🔗', color: '#6B8E7B', colorSoft: '#A9C3B3' },
  onb: { emoji: '⭐', color: '#F4B400', colorSoft: '#C9B273' },
});
const couleur = (value) => (typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : '');
export const ID_GRILLE = /^obf-[a-z0-9]+$/;

// Réglage « obfGrids » : [{ id: 'obf-…', name: '…', emoji, color, colorSoft }]. Les trois derniers manquent dans les anciens.
export function savedGridEntries(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const out = [];
  for (const entry of value) {
    const id = cleanIdentifier(entry && entry.id);
    const name = cleanTextValue(entry && entry.name, OBF_CARD_LABEL_MAX);
    if (!ID_GRILLE.test(id) || !name || seen.has(id)) continue;
    seen.add(id);
    const regard = { emoji: emojiSur(entry.emoji), color: couleur(entry.color), colorSoft: couleur(entry.colorSoft) };
    out.push({ id, name, ...Object.fromEntries(Object.entries(regard).filter(([, v]) => v)) });
  }
  return out;
}

// Lot AL (A18-14) : le dossier garde son dessin et sa couleur à chaque ouverture. Pour une grille ajoutée avant cette version, ils
// sont retrouvés d'après ses cartes.
export function gridCategoriesForCards(cards, saved) {
  const entries = new Map(savedGridEntries(saved).map((entry) => [entry.id, entry]));
  const regards = new Map();
  for (const card of Array.isArray(cards) ? cards : []) {
    if (!card || !ID_GRILLE.test(String(card.cat || ''))) continue;
    const origine = REGARDS[/^(obf|qr|share|onb)-/.exec(String(card.id))?.[1]];
    if (!regards.has(card.cat) || (origine && !regards.get(card.cat))) regards.set(card.cat, origine || null);
  }
  return [...regards].map(([id, regard]) => {
    const { name, ...garde } = entries.get(id) || {};
    return {
      ...REGARDS.obf, ...regard, ...garde,
      id,
      family: name || 'Grille importée',
      fr: name || 'Grille importée',
      dr: name || 'Grille importée',
      ar: name || 'شبكة مستوردة',
    };
  });
}

// ---------- 6. Encodage / décodage sans dépendance ----------
export function utf8ToBytes(text) {
  return utf8Encoder.encode(String(text ?? ''));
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
