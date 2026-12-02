// Lot 6 — Grille à imprimer (L6-01 à L6-06).
// Le plan (positions, pagination) est calculé ici sans toucher au DOM : il est testé par
// tools/test-print-grid.mjs. Le rendu HTML est construit avec le document du navigateur.
// Aucune requête réseau : les photos viennent des blobs déjà présents dans le téléphone.

// Zone utile d'une feuille A4 portrait, en millimètres (marges et en-tête/pied retirés).
export const PRINT_PAGE = Object.freeze({ widthMm: 186, heightMm: 250, minCellMm: 30 });
export const PRINT_GAP_MM = 2;

export const PRINT_COLS = [2, 3, 4, 5];

export function cellSizeMm(cols) {
  // Les espaces entre cases (2 mm) doivent tenir dans la largeur utile.
  const width = (PRINT_PAGE.widthMm - (cols - 1) * PRINT_GAP_MM) / cols;
  // Case carrée, jamais plus petite que 3 cm × 3 cm (L6-04).
  return { width, height: Math.max(PRINT_PAGE.minCellMm, width) };
}

// Place d'une carte pour la taille active. `positions` est la source de vérité (L6-02) ;
// on retombe sur l'ancienne place gridRow/gridCol si la taille n'a pas encore été calculée.
export function placeOf(card, cols) {
  const sizeKey = String(cols);
  const saved = card && card.positions && typeof card.positions === 'object' ? card.positions[sizeKey] : null;
  const valid = (place) => place && Number.isInteger(place.row) && Number.isInteger(place.col)
    && place.row >= 1 && place.col >= 1 && place.col <= cols;
  if (valid(saved)) return { row: saved.row, col: saved.col };
  if (valid({ row: card?.gridRow, col: card?.gridCol })) return { row: card.gridRow, col: card.gridCol };
  return null;
}

// Plan de pagination pour une catégorie. Les cases vides restent des places vides (L6-02).
export function planPrintSheets(cards, cols) {
  const { width, height } = cellSizeMm(cols);
  const rowsPerPage = Math.max(1, Math.floor((PRINT_PAGE.heightMm + PRINT_GAP_MM) / (height + PRINT_GAP_MM)));
  const placed = [];
  const seen = new Set();
  let maxRow = 0;
  for (const card of Array.isArray(cards) ? cards : []) {
    const place = placeOf(card, cols);
    if (!place) continue;
    const key = `${place.row}:${place.col}`;
    if (seen.has(key)) continue;
    seen.add(key);
    placed.push({ card, row: place.row, col: place.col });
    if (place.row > maxRow) maxRow = place.row;
  }
  const totalRows = maxRow;
  const pages = Math.max(1, Math.ceil(totalRows / rowsPerPage));
  return {
    cols,
    cellWidthMm: width,
    cellHeightMm: height,
    rowsPerPage,
    totalRows,
    pages,
    placed,
  };
}

export function footerText(categoryLabel, dateLabel, pageIndex = 0, totalPages = 1) {
  const base = `Kalimati – grille ${categoryLabel} – ${dateLabel}`;
  return totalPages > 1 ? `${base} — page ${pageIndex + 1}/${totalPages}` : base;
}

// Rend la grille dans un élément détaché. `renderVisual(card)` et `word(card, lang)` viennent
// de l'appelant : ce module ne dépend ni des langues ni des visuels, ce qui le garde testable.
export function buildPrintArea(options) {
  const doc = options.document || globalThis.document;
  const {
    cards, cols, categoryLabel, dateLabel, lang, secondLang,
    word, renderVisual, grammarColor,
    rtl = false, secondRtl = false,
  } = options;
  const plan = planPrintSheets(cards, cols);
  const byPlace = new Map(plan.placed.map((item) => [`${item.row}:${item.col}`, item.card]));
  const area = doc.createElement('div');
  area.className = 'print-area print-grid-area';

  for (let pageIndex = 0; pageIndex < plan.pages; pageIndex += 1) {
    const sheet = doc.createElement('section');
    sheet.className = 'print-sheet print-grid-sheet';
    sheet.dir = rtl ? 'rtl' : 'ltr';
    sheet.style.setProperty('--print-cols', String(cols));
    sheet.style.setProperty('--print-cell-w', `${plan.cellWidthMm}mm`);
    sheet.style.setProperty('--print-cell-h', `${plan.cellHeightMm}mm`);

    const head = doc.createElement('header');
    head.className = 'print-grid-head';
    const title = doc.createElement('h1');
    title.textContent = `Kalimati — ${categoryLabel}`;
    head.append(title);

    const grid = doc.createElement('div');
    grid.className = 'print-grid';
    const firstRow = pageIndex * plan.rowsPerPage + 1;
    const lastRow = Math.min(plan.totalRows, firstRow + plan.rowsPerPage - 1);
    for (let row = firstRow; row <= lastRow; row += 1) {
      for (let col = 1; col <= cols; col += 1) {
        const card = byPlace.get(`${row}:${col}`);
        if (!card) {
          const empty = doc.createElement('div');
          empty.className = 'print-cell print-cell-empty';
          empty.setAttribute('aria-hidden', 'true');
          grid.append(empty);
          continue;
        }
        const cell = doc.createElement('div');
        cell.className = 'print-cell';
        cell.dataset.cardId = card.id;
        cell.style.borderColor = grammarColor ? grammarColor(card) : '#999';
        const visual = typeof renderVisual === 'function' ? renderVisual(card) : null;
        if (visual) {
          const visualBox = doc.createElement('div');
          visualBox.className = 'print-cell-visual';
          visualBox.append(visual);
          cell.append(visualBox);
        }
        const mainWord = doc.createElement('span');
        mainWord.className = 'print-cell-word';
        mainWord.dir = rtl ? 'rtl' : 'ltr';
        mainWord.textContent = word ? word(card, lang) : card.fr;
        cell.append(mainWord);
        if (secondLang) {
          const other = doc.createElement('span');
          other.className = 'print-cell-word print-cell-word-second';
          other.dir = secondRtl ? 'rtl' : 'ltr';
          other.textContent = word(card, secondLang);
          cell.append(other);
        }
        grid.append(cell);
      }
    }

    const foot = doc.createElement('footer');
    foot.className = 'print-grid-foot';
    foot.textContent = footerText(categoryLabel, dateLabel, pageIndex, plan.pages);

    sheet.append(head, grid, foot);
    area.append(sheet);
  }
  return area;
}

// Ouvre l'impression du navigateur, puis retire la grille temporaire après la boîte d'impression.
export function printCategoryGrid(options) {
  const doc = options.document || globalThis.document;
  const win = options.window || globalThis.window;
  const area = buildPrintArea(options);
  area.setAttribute('aria-hidden', 'true');
  doc.body.append(area);
  const cleanup = () => {
    area.remove();
    win.removeEventListener('afterprint', cleanup);
  };
  win.addEventListener('afterprint', cleanup);
  // Laisse le navigateur peindre les images (blobs du téléphone) avant la boîte d'impression.
  win.setTimeout(() => win.print(), 250);
  return area;
}
