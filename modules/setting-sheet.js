// Fichier : modules/setting-sheet.js
// Rôle : « Imprimer mes réglages » — un PDF simple au format A4, fabriqué dans le téléphone
//        (aucune bibliothèque, aucun envoi réseau). Mots de la grille, taille des cases, langue, mode étude, date.
//        Lot AL (A20-35) : autant de pages qu'il faut, sur trois colonnes quand la liste est longue.
// Version : v10.64 (Lot 14) — écrivain PDF minimal en JavaScript pur (Helvetica, WinAnsi).
// Dépendances : carte-partagee.js (la carte de l'enfant). Fonctions pures, testables dans Node.
// API exportée : colsLabel, langLabel, publicWord, buildSettingSheetModel, buildSettingSheetPdf.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-share-link-privacy.mjs (forme du PDF), tools/test-lot-al-a20.mjs, tools/e2e/premier-reglage.spec.mjs.

import { ficheDuMot, sansPrenom } from './carte-partagee.js';

const PAGE = { width: 595, height: 842 }; // A4 en points
const MARGIN = 50;
const FONT_SIZE = 11;
const TITLE_SIZE = 16;
const LEADING = 16;
const MAX_TEXT_WIDTH = 82; // caractères par ligne à 11 pt

const COL_LABELS = { 2: 'Très grandes', 3: 'Grandes', 4: 'Moyennes', 5: 'Petites' };
// Les 15 langues de l'application, en français : la fiche est lue par un professionnel francophone.
const LANG_LABELS = {
  fr: 'Français', dr: 'Darija', ar: 'Arabe', en: 'Anglais', es: 'Espagnol', de: 'Allemand', it: 'Italien', pt: 'Portugais', nl: 'Néerlandais',
  tr: 'Turc', zh: 'Chinois', shi: 'Amazigh (tachelhit)', tzm: 'Amazigh (tamazight)', rif: 'Amazigh (tarifit)', zgh: 'Amazigh standard',
};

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

// Lot AL (A18-02) : la carte de l'enfant s'appelle « prénom (Moi) ». Sur une feuille qui sort du téléphone, elle devient « Moi ».
// Lot AL (T08-33) : les autres cartes aussi perdent le prénom (« Vélo de Prénom » → « Vélo »), comme dans le lien et le QR.
export const publicWord = (card, prenoms = []) => ficheDuMot(card, { prenoms, max: 60 })?.mot || sansPrenom(card?.dr || '', prenoms);

// Les mots restent en français (écriture latine) pour rester lisibles dans un PDF standard.
const safeLabel = (card, prenoms) => String(publicWord(card, prenoms)).trim().slice(0, 60);

export function buildSettingSheetModel({ cards = [], cols = 4, lang = 'fr', studyMode = false, date = new Date(), title = 'Mes réglages Kalimati', prenoms = [] } = {}) {
  const words = (Array.isArray(cards) ? cards : [])
    .filter((card) => card && !card.hidden)
    .map((card) => safeLabel(card, prenoms))
    .filter(Boolean);
  const head = [
    `Date : ${todayLabel(date)}`,
    `Langue : ${langLabel(lang)}`,
    `Taille des cases : ${colsLabel(cols)} (${Number(cols) || 4} colonnes)`,
    `Mode étude : ${studyMode ? 'activé' : 'désactivé'}`,
    '',
    `Mots de la grille (${words.length}) :`,
  ];
  const list = words.map((word, index) => `${index + 1}. ${word}`);
  const end = ['', 'Cette feuille ne contient pas de progrès.', 'Feuille fabriquée dans ce téléphone. Aucune donnée de l’enfant n’a été envoyée.'];
  return { title, head, list, end, lines: [...head, ...list, ...end] };
}

function wrap(line, width = MAX_TEXT_WIDTH) {
  const text = String(line ?? '');
  if (text.length <= width) return [text];
  const parts = [];
  let rest = text;
  while (rest.length > width) {
    let cut = rest.lastIndexOf(' ', width);
    if (cut <= 0) cut = width;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^ /, '');
  }
  if (rest) parts.push(rest);
  return parts;
}

// WinAnsi (proche Latin-1) : la ponctuation typographique est ramenée à un caractère simple,
// œ, Œ et € ont leur propre octet (A20-34), les dessins (émojis) sont retirés, le reste hors 32..255 devient « ? » (jamais un octet invalide).
const WIN_ANSI_REPLACEMENTS = {
  0x2018: "'", 0x2019: "'", 0x201A: "'", 0x201C: '"', 0x201D: '"', 0x201E: '"',
  0x2013: '-', 0x2014: '-', 0x2026: '...', 0x00A0: ' ', 0x202F: ' ', 0x2009: ' ',
  0x0153: '\x9c', 0x0152: '\x8c', 0x20AC: '\x80', 0x0178: '\x9f',
};
const DESSIN = /\p{Extended_Pictographic}|\u200D|\u20E3|\uFE0F|[\u{1F1E6}-\u{1F1FF}]|[\u{1F3FB}-\u{1F3FF}]/u;
function winAnsi(text) {
  let out = '';
  for (const ch of String(text ?? '')) {
    const code = ch.codePointAt(0);
    if (WIN_ANSI_REPLACEMENTS[code] !== undefined) out += WIN_ANSI_REPLACEMENTS[code];
    else if (code > 255 && DESSIN.test(ch)) continue;
    else out += code >= 32 && code <= 255 ? ch : '?';
  }
  return out;
}

function escapePdf(text) {
  return winAnsi(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
}

// Mise en page. Une liste courte garde une colonne ; au-delà d'une page, les mots passent sur trois colonnes, puis sur d'autres pages.
// Rend une liste de pages, chaque page étant une liste de { x, y, size, text }.
const COLUMN_COUNT = 3;
const COLUMN_WIDTH = (PAGE.width - MARGIN * 2) / COLUMN_COUNT;
const COLUMN_TEXT_WIDTH = 27; // caractères par ligne dans une colonne
function layoutPages(model) {
  const top = PAGE.height - MARGIN;
  const list = model.list || model.lines || [];
  const pages = [];
  let page = null;
  let y = 0;
  const newPage = () => { page = []; pages.push(page); y = top; };
  const put = (text, x = MARGIN, size = FONT_SIZE) => page.push({ x, y, size, text });
  const write = (line) => {
    if (y < MARGIN) newPage();
    put(line);
    y -= LEADING;
  };
  newPage();
  put(model.title, MARGIN, TITLE_SIZE);
  y -= LEADING + 8;
  for (const line of (model.head || []).flatMap((text) => wrap(text))) write(line);
  const single = list.flatMap((text) => wrap(text));
  const end = (model.end || []).flatMap((text) => wrap(text));
  const room = Math.floor((y - MARGIN) / LEADING) + 1;
  if (single.length + end.length <= room) {
    for (const line of single) write(line);
  } else {
    const rows = list.flatMap((text) => wrap(text, COLUMN_TEXT_WIDTH));
    let at = 0;
    while (at < rows.length) {
      if (y < MARGIN) newPage();
      const startY = y;
      const perColumn = Math.floor((startY - MARGIN) / LEADING) + 1;
      const onPage = rows.slice(at, at + perColumn * COLUMN_COUNT);
      const height = Math.min(perColumn, Math.ceil(onPage.length / COLUMN_COUNT)); // dernière page : colonnes de même hauteur
      onPage.forEach((text, index) => {
        y = startY - (index % height) * LEADING;
        put(text, MARGIN + Math.floor(index / height) * COLUMN_WIDTH);
      });
      y = startY - height * LEADING;
      at += onPage.length;
    }
  }
  for (const line of end) write(line);
  return pages;
}

function contentStream(page) {
  const commands = ['BT'];
  let size = 0;
  let [x, y] = [0, 0];
  for (const piece of page) {
    if (piece.size !== size) { commands.push(`/F1 ${piece.size} Tf`); size = piece.size; }
    commands.push(`${Number((piece.x - x).toFixed(2))} ${piece.y - y} Td`, `(${escapePdf(piece.text)}) Tj`);
    [x, y] = [piece.x, piece.y];
  }
  commands.push('ET');
  return commands.join('\n');
}

// Écrit un PDF 1.4 minimal : 1 catalogue, 2 liste des pages, 3 police, puis deux objets par page (la page et son texte).
// Chaque caractère du fichier tient sur un octet (WinAnsi).
export function buildSettingSheetPdf(model) {
  const pages = layoutPages(model);
  const pageId = (index) => 4 + index * 2;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${pageId(index)} 0 R`).join(' ')}] /Count ${pages.length} >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ];
  pages.forEach((page, index) => {
    const stream = contentStream(page);
    objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE.width} ${PAGE.height}] `
      + `/Resources << /Font << /F1 3 0 R >> >> /Contents ${pageId(index) + 1} 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
  });
  let out = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const at = out.length;
    out += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return at;
  });
  const xref = out.length;
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const at of offsets) out += `${String(at).padStart(10, '0')} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i += 1) bytes[i] = out.charCodeAt(i) & 0xFF;
  return bytes;
}
