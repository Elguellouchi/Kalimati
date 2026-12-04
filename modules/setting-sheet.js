// Fichier : modules/setting-sheet.js
// Rôle : fiche de réglage pour l'orthophoniste — un PDF simple, une page A4, fabriqué dans le téléphone
//        (aucune bibliothèque, aucun envoi réseau). Mots de la grille, taille des cases, langue, mode étude, date.
// Version : v10.64 (Lot 14) — écrivain PDF minimal en JavaScript pur (Helvetica, WinAnsi).
// Dépendances : aucune (fonctions pures, testables dans Node).
// API exportée : colsLabel, langLabel, buildSettingSheetModel, buildSettingSheetPdf.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-share-link-privacy.mjs (forme du PDF), tools/e2e/premier-reglage.spec.mjs.

const PAGE = { width: 595, height: 842 }; // A4 en points
const MARGIN = 50;
const FONT_SIZE = 11;
const TITLE_SIZE = 16;
const LEADING = 16;
const MAX_TEXT_WIDTH = 82; // caractères par ligne à 11 pt

const COL_LABELS = { 2: 'Très grandes', 3: 'Grandes', 4: 'Moyennes', 5: 'Petites' };
const LANG_LABELS = { fr: 'Français', dr: 'Darija', ar: 'Arabe', en: 'Anglais', es: 'Espagnol' };

export function colsLabel(cols) {
  return COL_LABELS[Number(cols)] || `${Number(cols) || 4} colonnes`;
}

export function langLabel(code) {
  return LANG_LABELS[String(code || 'fr')] || String(code || 'fr');
}

function todayLabel(date) {
  const d = date instanceof Date ? date : new Date(date || Date.now());
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  return `${day}/${month}/${d.getFullYear()}`;
}

// Les mot restent en français (écriture latine) pour rester lisibles dans un PDF standard.
function safeLabel(card) {
  const text = String((card && (card.fr || card.dr)) || '').trim();
  return text.slice(0, 60);
}

export function buildSettingSheetModel({ cards = [], cols = 4, lang = 'fr', studyMode = false, date = new Date(), title = 'Fiche de réglage' } = {}) {
  const words = (Array.isArray(cards) ? cards : [])
    .filter((card) => card && !card.hidden)
    .map((card) => safeLabel(card))
    .filter(Boolean);
  const lines = [
    `Date : ${todayLabel(date)}`,
    `Langue : ${langLabel(lang)}`,
    `Taille des cases : ${colsLabel(cols)} (${Number(cols) || 4} colonnes)`,
    `Mode étude : ${studyMode ? 'activé' : 'désactivé'}`,
    '',
    `Mots de la grille (${words.length}) :`,
    ...words.map((word, index) => `${index + 1}. ${word}`),
    '',
    'Fiche fabriquée dans ce téléphone. Aucune donnée de l’enfant n’a été envoyée.',
  ];
  return { title, lines };
}

function wrap(line) {
  const text = String(line ?? '');
  if (text.length <= MAX_TEXT_WIDTH) return [text];
  const parts = [];
  let rest = text;
  while (rest.length > MAX_TEXT_WIDTH) {
    let cut = rest.lastIndexOf(' ', MAX_TEXT_WIDTH);
    if (cut <= 0) cut = MAX_TEXT_WIDTH;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^ /, '');
  }
  if (rest) parts.push(rest);
  return parts;
}

// WinAnsi (proche Latin-1) : la ponctuation typographique est ramenée à un caractère simple,
// le reste hors 32..255 devient « ? » (jamais un octet invalide).
const WIN_ANSI_REPLACEMENTS = {
  0x2018: "'", 0x2019: "'", 0x201A: "'", 0x201C: '"', 0x201D: '"', 0x201E: '"',
  0x2013: '-', 0x2014: '-', 0x2026: '...', 0x00A0: ' ', 0x202F: ' ', 0x2009: ' ',
};
function winAnsi(text) {
  let out = '';
  for (const ch of String(text ?? '')) {
    const code = ch.codePointAt(0);
    if (WIN_ANSI_REPLACEMENTS[code] !== undefined) out += WIN_ANSI_REPLACEMENTS[code];
    else out += code >= 32 && code <= 255 ? ch : '?';
  }
  return out;
}

function escapePdf(text) {
  return winAnsi(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

function contentStream(model) {
  const maxLines = Math.floor((PAGE.height - MARGIN * 2 - 40) / LEADING);
  const flat = [model.title, ...model.lines].flatMap((line) => wrap(line));
  const fitted = flat.length > maxLines
    ? [...flat.slice(0, maxLines - 1), '(liste trop longue : voir l’écran)']
    : flat;
  const commands = ['BT', `/F1 ${TITLE_SIZE} Tf`, `${MARGIN} ${PAGE.height - MARGIN} Td`];
  let first = true;
  for (const line of fitted) {
    if (first) {
      commands.push(`(${escapePdf(line)}) Tj`);
      commands.push(`/F1 ${FONT_SIZE} Tf`);
      commands.push(`0 -${LEADING + 8} Td`);
      first = false;
    } else {
      commands.push(`(${escapePdf(line)}) Tj`);
      commands.push(`0 -${LEADING} Td`);
    }
  }
  commands.push('ET');
  return commands.join('\n');
}

// Écrit un PDF 1.4 minimal, une seule page. Chaque caractère du fichier tient sur un octet (WinAnsi).
export function buildSettingSheetPdf(model) {
  const stream = contentStream(model);
  const objects = {
    1: '<< /Type /Catalog /Pages 2 0 R >>',
    2: '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    3: `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] `
      + '/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    4: '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
    5: `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
  };
  let out = '%PDF-1.4\n';
  const offsets = {};
  for (let index = 1; index <= 5; index += 1) {
    offsets[index] = out.length;
    out += `${index} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xref = out.length;
  out += 'xref\n0 6\n0000000000 65535 f \n';
  for (let index = 1; index <= 5; index += 1) {
    out += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  out += `trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i += 1) bytes[i] = out.charCodeAt(i) & 0xFF;
  return bytes;
}
