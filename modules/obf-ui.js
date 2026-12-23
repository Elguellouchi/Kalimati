// Fichier : modules/obf-ui.js
// Rôle : branchement dans le panneau parent — boutons Exporter (.obf / .obz) et Importer une grille (format ouvert).
// Version : v10.63 (Lot 13) — images libres seulement, aucun envoi réseau, erreurs calmes écrites au journal.
// Dépendances : db.js, backup.js, obf.js, error-log.js, lexique-rules.js, languages.js.
// API exportée : createObfUi (setupObfBar).
// État partagé : state.parent, state.cards, state.cat, state.cols, state.lang (via l'objet app).
// Journal erreurs : LOG_TYPES.JS_RUNTIME. Tests : tools/e2e/obf.spec.mjs.
import * as db from '../db.js';
import { deliverBackup } from '../backup.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { categoryName } from './languages.js';
import { allCategories, registerExtraCategory } from './lexique-rules.js';
import {
  ARASAAC_LICENSE, MULBERRY_LICENSE, OPENMOJI_LICENSE, OBF_MAX_FILE_BYTES,
  buildObfBoard, buildObzBytes, cardsFromBoard, cleanTextValue, gridCategoriesForCards,
  isExportableImageSource, obfText, readObfFile, savedGridEntries, serializeObf, slugKey,
} from './obf.js';

const MULBERRY_INDEX = './assets/mulberry/index.json';
const EMOJI_INDEX = './assets/emoji/index.json';

export function createObfUi(app) {
  const state = app.state;
  const $ = (selector) => document.querySelector(selector);
  let assetsPromise = null;

  function refreshLabels() {
    const text = obfText(state.lang);
    const exportJson = $('#obf-export-json');
    const exportZip = $('#obf-export-zip');
    const importText = $('#obf-import-text');
    if (exportJson) exportJson.textContent = text.exportJson;
    if (exportZip) exportZip.textContent = text.exportZip;
    if (importText) importText.textContent = text.importLabel;
  }

  function setStatus(element, message) {
    if (!element) return;
    element.textContent = message || '';
  }

  function setupObfBar() {
    const exportJson = $('#obf-export-json');
    const exportZip = $('#obf-export-zip');
    const importInput = $('#obf-import');
    const status = $('#obf-status');
    if (!exportJson || !exportZip || !importInput) return;
    refreshLabels();
    exportJson.onclick = () => runExport('obf', status);
    exportZip.onclick = () => runExport('obz', status);
    importInput.onchange = (event) => runImport(event, status);
    document.addEventListener('kalimati-parent', refreshLabels);
    document.addEventListener('click', (event) => {
      if (event.target?.closest?.('[data-lang-choice]')) refreshLabels();
    });
    return { exportJson, exportZip, importInput, status };
  }

  // ---------- Images exportables : pictogrammes libres de la base, jamais une photo de la famille ----------
  async function loadAssets() {
    if (!assetsPromise) {
      assetsPromise = (async () => {
        const [mulberry, emoji] = await Promise.all([loadJson(MULBERRY_INDEX), loadJson(EMOJI_INDEX)]);
        return { mulberry: mulberry || { words: {}, emoji: {} }, emoji: emoji || {} };
      })();
    }
    return assetsPromise;
  }

  async function loadJson(url) {
    try {
      const response = await fetch(url, { cache: 'no-cache' });
      return response.ok ? await response.json() : null;
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_assets_unavailable:${error?.name || 'error'}`, { module: 'obf-ui.js', sev: 'warn' });
      return null;
    }
  }

  async function fetchAsset(url) {
    try {
      const response = await fetch(url, { cache: 'no-cache' });
      if (!response.ok) return null;
      return new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_image_unavailable:${error?.name || 'error'}`, { module: 'obf-ui.js', sev: 'warn' });
      return null;
    }
  }

  function imageResolver(assets, overrides) {
    const byKey = new Map((overrides || []).map((override) => [override.key, override]));
    return async (card) => {
      const key = card.visualKey || card.vkey || `obj:${slugKey(card.fr)}`;
      const override = byKey.get(key);
      // Un pictogramme ARASAAC choisi par le parent est libre (CC BY-NC-SA). Une photo perso, non.
      if (override && override.blob && isExportableImageSource(override.meta?.source)) {
        return { key, mime: override.blob.type || 'image/png', bytes: new Uint8Array(await override.blob.arrayBuffer()), license: ARASAAC_LICENSE };
      }
      const mulberryFile = assets.mulberry.words?.[`${slugKey(card.fr)}|${card.emoji}`] || assets.mulberry.words?.[slugKey(card.fr)];
      if (mulberryFile) {
        const bytes = await fetchAsset(`./assets/mulberry/${mulberryFile}`);
        if (bytes) return { key: `mulberry:${mulberryFile}`, mime: 'image/svg+xml', bytes, license: MULBERRY_LICENSE };
      }
      const emojiFile = assets.emoji?.[card.emoji] || assets.emoji?.[String(card.emoji || '').replace(/\uFE0F/g, '')];
      if (emojiFile) {
        const bytes = await fetchAsset(`./assets/emoji/${emojiFile}`);
        if (bytes) return { key: `openmoji:${emojiFile}`, mime: 'image/svg+xml', bytes, license: OPENMOJI_LICENSE };
      }
      return null;
    };
  }

  // ---------- Export ----------
  function activeCards() {
    return state.cards.filter((card) => card.cat === state.cat && !card.hidden);
  }

  function fileNameFor(name, extension) {
    const slug = slugKey(name) || 'grille';
    return `${slug}-${new Date().toISOString().slice(0, 10)}.${extension}`;
  }

  async function runExport(kind, status) {
    if (!state.parent) return;
    const buttons = [$('#obf-export-json'), $('#obf-export-zip')].filter(Boolean);
    const text = obfText(state.lang);
    buttons.forEach((button) => { button.disabled = true; });
    try {
      const cards = activeCards();
      if (!cards.length) { setStatus(status, text.exportEmpty); return; }
      setStatus(status, text.preparing);
      const category = allCategories.find((entry) => entry.id === state.cat) || allCategories[0];
      const assets = await loadAssets();
      const overrides = await db.getAllVisualOverrides().catch((error) => {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_overrides_unavailable:${error?.name || 'error'}`, { module: 'obf-ui.js', sev: 'warn' });
        return [];
      });
      const { board, images } = await buildObfBoard({
        id: `kalimati-${state.cat}-${new Date().toISOString().slice(0, 10)}`,
        name: categoryName(category, 'fr'),
        locale: state.lang === 'dr' ? 'ar-MA' : state.lang,
        cols: state.cols,
        cards,
        imageFor: imageResolver(assets, overrides),
      });
      const bytes = kind === 'obz'
        ? buildObzBytes(board, images)
        : new TextEncoder().encode(serializeObf(board, images, { embedImages: true }));
      const file = new File([bytes], fileNameFor(categoryName(category, 'fr'), kind), {
        type: kind === 'obz' ? 'application/zip' : 'application/json',
      });
      const result = await deliverBackup(file);
      if (result === 'cancelled') setStatus(status, '');
      else setStatus(status, text.exported);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'obf_export_failed', { module: 'obf-ui.js:export', sev: 'warn' });
      setStatus(status, text.exportError);
    } finally {
      buttons.forEach((button) => { button.disabled = false; });
    }
  }

  // ---------- Import ----------
  function uniqueGridName(rawName) {
    const base = cleanTextValue(rawName, 40) || 'Grille importée';
    const names = new Set(allCategories.map((entry) => entry.family));
    let candidate = base;
    let index = 2;
    while (names.has(candidate)) { candidate = `${base.slice(0, 36)} (${index})`; index += 1; }
    return candidate;
  }

  function makeCategory(id, name) {
    return { family: name, id, fr: name, dr: name, ar: name, emoji: '📥', color: '#6B8E7B', colorSoft: '#A9C3B3' };
  }

  async function saveGridEntry(id, name) {
    try {
      const saved = savedGridEntries(await db.getSetting('obfGrids'));
      await db.setSetting('obfGrids', [...saved.filter((entry) => entry.id !== id), { id, name }].slice(-20));
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_grids_save_failed:${error?.name || 'error'}`, { module: 'obf-ui.js', sev: 'warn' });
    }
  }

  function confirmImport(text, name, count) {
    const message = text.confirm.replace('%name%', name).replace('%count%', String(count));
    try {
      return window.confirm(message);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_confirm_failed:${error?.name || 'error'}`, { module: 'obf-ui.js', sev: 'warn' });
      return false;
    }
  }

  async function applyImport(board, status) {
    const text = obfText(state.lang);
    const now = Date.now();
    const id = `obf-${now.toString(36)}`;
    const name = uniqueGridName(board.name);
    const { cards } = cardsFromBoard(board, { cat: id, cols: state.cols, now });
    if (!cards.length) throw Object.assign(new Error(text.noCards), { obf: true });
    if (!confirmImport(text, name, cards.length)) return false;
    registerExtraCategory(makeCategory(id, name));
    await saveGridEntry(id, name);
    await db.putCards(cards);
    state.cards = [...state.cards, ...cards];
    state.cat = id;
    state.space = 'talk';
    app.renderSpaces();
    app.renderAll();
    if (typeof app.saveLayoutFingerprint === 'function') {
      try {
        await app.saveLayoutFingerprint(state.cards);
      } catch (error) {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_fingerprint_failed:${error?.name || 'error'}`, { module: 'obf-ui.js', sev: 'warn' });
      }
    }
    setStatus(status, text.imported);
    return true;
  }

  async function runImport(event, status) {
    const input = event.target;
    const file = input.files && input.files[0];
    input.value = '';
    if (!file || !state.parent) return;
    const text = obfText(state.lang);
    try {
      if (file.size > OBF_MAX_FILE_BYTES) throw Object.assign(new Error(text.tooBig), { obf: true });
      const bytes = new Uint8Array(await file.arrayBuffer());
      const { board } = await readObfFile({ bytes, fileName: file.name });
      await applyImport(board, status);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'obf_import_failed', { module: 'obf-ui.js:import', sev: 'warn' });
      setStatus(status, error?.obf ? error.message : text.importError);
    }
  }

  // Grilles importées retrouvées au démarrage (leurs cartes sont déjà dans le téléphone).
  // v10.68 : renvoie le nombre de dossiers ajoutés ; l'appelant décide de reposer la vue Parler.
  async function registerSavedGrids(cards) {
    try {
      const saved = await db.getSetting('obfGrids');
      return registerExtraCategoryForAll(gridCategoriesForCards(cards, saved));
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `obf_grids_restore_failed:${error?.name || 'error'}`, { module: 'obf-ui.js', sev: 'warn' });
      return 0;
    }
  }

  function registerExtraCategoryForAll(categories) {
    let added = 0;
    for (const category of categories) if (registerExtraCategory(category)) added += 1;
    return added;
  }

  return { setupObfBar, registerSavedGrids };
}
