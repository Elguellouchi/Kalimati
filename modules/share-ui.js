// Fichier : modules/share-ui.js
// Rôle : panneau parent — fiche de réglage (PDF local), lien de partage de la grille (structure seule)
//        et import d'un lien partagé comme NOUVELLE grille (jamais un écrasement).
// Version : v10.64 (Lot 14) — aucune requête réseau, textes FR / darija / arabe, repli français.
// Dépendances : db.js, backup.js, error-log.js, lexique-rules.js, setting-sheet.js, share-link.js,
//               study-mode.js, db-fallback.js.
// API exportée : createShareUi (setupShareBar, handleShareLink).
// État partagé : state.parent, state.cards, state.cat, state.cols, state.lang (via l'objet app).
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-share-link-privacy.mjs, tools/e2e/premier-reglage.spec.mjs.
import * as db from '../db.js';
import { deliverBackup } from '../backup.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { allCategories, registerExtraCategory } from './lexique-rules.js';
import { buildSettingSheetModel, buildSettingSheetPdf } from './setting-sheet.js';
import {
  SHARE_MAX_BUTTONS, buildShareLink, cardsFromShare, parseShareHash, shareableStructure,
} from './share-link.js';
import { isStudyMode } from './study-mode.js';
import { isFallbackMode } from './db-fallback.js';

const STRINGS = {
  fr: {
    sheet: '📄 Préparer la fiche de réglage',
    share: '🔗 Partager la grille',
    copy: 'Copier le lien',
    copied: 'Lien copié.',
    linkReady: 'Lien prêt. Il ne contient que les mots et la taille des cases.',
    sheetPreparing: 'Fiche en préparation…',
    sheetDone: 'Fiche prête.',
    sheetError: 'La fiche n’a pas pu être créée.',
    sheetEmpty: 'Cette grille ne contient aucun mot.',
    shareEmpty: 'Ajoutez au moins un mot avant de partager.',
    shareError: 'Le lien n’a pas pu être créé.',
    importAsk: 'Importer cette grille comme nouvelle grille ? Rien ne sera effacé.',
    imported: 'Nouvelle grille importée.',
    importError: 'Ce lien de grille n’a pas pu être lu.',
    tooMany: 'Cette grille contient trop de boutons (maximum 500).',
  },
  dr: {
    sheet: '📄 وجّد ورقة الإعداد',
    share: '🔗 شارك الشبكة',
    copy: 'نسخ الرابط',
    copied: 'تنسخ الرابط.',
    linkReady: 'الرابط واجد. فيه غير الكلمات وقياس الحالات.',
    sheetPreparing: 'الورقة كتوجد…',
    sheetDone: 'الورقة واجدة.',
    sheetError: 'ما قدرناش نوجدو الورقة.',
    sheetEmpty: 'هاد الشبكة ما فيها حتى كلمة.',
    shareEmpty: 'زيد كلمة وحدة على الأقل قبل ما تشارك.',
    shareError: 'ما قدرناش نوجدو الرابط.',
    importAsk: 'تحب نستوردو هاد الشبكة كشبكة جديدة؟ حتى شي حاجة ما غادي تتمحى.',
    imported: 'الشبكة الجديدة تستوردات.',
    importError: 'ما قدرناش نقراو هاد الرابط.',
    tooMany: 'هاد الشبكة فيها بزاف ديال الحالات (500 فالأقصى).',
  },
  ar: {
    sheet: '📄 جهّز ورقة الإعداد',
    share: '🔗 شارك الشبكة',
    copy: 'نسخ الرابط',
    copied: 'تم نسخ الرابط.',
    linkReady: 'الرابط جاهز. يحتوي فقط على الكلمات وحجم الخانات.',
    sheetPreparing: 'الورقة قيد الإعداد…',
    sheetDone: 'الورقة جاهزة.',
    sheetError: 'لم نتمكن من إنشاء الورقة.',
    sheetEmpty: 'هذه الشبكة لا تحتوي على أي كلمة.',
    shareEmpty: 'أضف كلمة واحدة على الأقل قبل المشاركة.',
    shareError: 'لم نتمكن من إنشاء الرابط.',
    importAsk: 'هل تريد استيراد هذه الشبكة كشبكة جديدة؟ لن يُحذف شيء.',
    imported: 'تم استيراد الشبكة الجديدة.',
    importError: 'لم نتمكن من قراءة رابط الشبكة.',
    tooMany: 'هذه الشبكة تحتوي على خانات كثيرة (500 كحد أقصى).',
  },
};

function shareText(code) {
  return STRINGS[code] || STRINGS.fr;
}

export function createShareUi(app) {
  const state = app.state;
  const $ = (selector) => document.querySelector(selector);

  function refreshLabels() {
    const text = shareText(state.lang);
    const sheetBtn = $('#setting-sheet-btn');
    const shareBtn = $('#share-grid-btn');
    const copyBtn = $('#share-link-copy');
    if (sheetBtn) sheetBtn.textContent = text.sheet;
    if (shareBtn) shareBtn.textContent = text.share;
    if (copyBtn) copyBtn.textContent = text.copy;
  }

  function setStatus(element, message) {
    if (element) element.textContent = message || '';
  }

  function setupShareBar() {
    const sheetBtn = $('#setting-sheet-btn');
    const shareBtn = $('#share-grid-btn');
    const copyBtn = $('#share-link-copy');
    if (!sheetBtn || !shareBtn || !copyBtn) return null;
    const status = $('#share-status');
    refreshLabels();
    sheetBtn.onclick = () => runSettingSheet(status);
    shareBtn.onclick = () => runShare(status);
    copyBtn.onclick = () => copyLink(status);
    document.addEventListener('kalimati-parent', refreshLabels);
    document.addEventListener('click', (event) => {
      if (event.target?.closest?.('[data-lang-choice]')) refreshLabels();
    });
    return { sheetBtn, shareBtn, copyBtn, status };
  }

  function activeCards() {
    return state.cards.filter((card) => card.cat === state.cat && !card.hidden);
  }

  // ---------- Fiche de réglage : PDF A4 fabriqué dans le téléphone ----------
  async function runSettingSheet(status) {
    if (!state.parent) return;
    const text = shareText(state.lang);
    const button = $('#setting-sheet-btn');
    if (button) button.disabled = true;
    try {
      const cards = activeCards();
      if (!cards.length) { setStatus(status, text.sheetEmpty); return; }
      setStatus(status, text.sheetPreparing);
      const model = buildSettingSheetModel({
        cards,
        cols: Number(state.cols) || 4,
        lang: state.lang,
        studyMode: isStudyMode(),
        date: new Date(),
      });
      const bytes = buildSettingSheetPdf(model);
      const fileName = `fiche-reglage-${new Date().toISOString().slice(0, 10)}.pdf`;
      const file = new File([bytes], fileName, { type: 'application/pdf' });
      const result = await deliverBackup(file);
      setStatus(status, result === 'cancelled' ? '' : text.sheetDone);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `setting_sheet_failed:${error?.name || 'error'}`, { module: 'share-ui.js:sheet', sev: 'warn' });
      setStatus(status, text.sheetError);
    } finally {
      if (button) button.disabled = false;
    }
  }

  // ---------- Lien de partage : structure seulement ----------
  async function runShare(status) {
    if (!state.parent) return;
    const text = shareText(state.lang);
    try {
      const cards = activeCards();
      if (!cards.length) { setStatus(status, text.shareEmpty); return; }
      if (cards.length > SHARE_MAX_BUTTONS) { setStatus(status, text.tooMany); return; }
      const structure = shareableStructure({ cols: Number(state.cols) || 4, cards });
      const link = buildShareLink(structure);
      const out = $('#share-link-out');
      const box = $('#share-link-box');
      if (out) out.value = link;
      if (box) box.hidden = false;
      setStatus(status, text.linkReady);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `share_link_failed:${error?.name || 'error'}`, { module: 'share-ui.js:share', sev: 'warn' });
      setStatus(status, text.shareError);
    }
  }

  async function copyLink(status) {
    const text = shareText(state.lang);
    const out = $('#share-link-out');
    if (!out || !out.value) return;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(out.value);
      } else {
        out.focus();
        out.select();
      }
      setStatus(status, text.copied);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `share_copy_failed:${error?.name || 'error'}`, { module: 'share-ui.js:copy', sev: 'warn' });
      out.focus();
      out.select();
    }
  }

  // ---------- Import d'un lien : toujours une nouvelle grille ----------
  function uniqueGridName(base) {
    const names = new Set(allCategories.map((entry) => entry.family));
    let candidate = base;
    let index = 2;
    while (names.has(candidate)) { candidate = `${base} (${index})`; index += 1; }
    return candidate;
  }

  function makeCategory(id, name) {
    return { family: name, id, fr: name, dr: name, ar: name, emoji: '🔗', color: '#6B8E7B', colorSoft: '#A9C3B3' };
  }

  async function saveGridEntry(id, name) {
    try {
      const saved = await db.getSetting('obfGrids');
      const list = Array.isArray(saved) ? saved.filter((entry) => entry && entry.id !== id && /^obf-[a-z0-9]+$/.test(String(entry.id))) : [];
      await db.setSetting('obfGrids', [...list, { id, name }].slice(-20));
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `share_grids_save_failed:${error?.name || 'error'}`, { module: 'share-ui.js', sev: 'warn' });
    }
  }

  function confirmImport(text) {
    try {
      return window.confirm(text.importAsk);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `share_confirm_failed:${error?.name || 'error'}`, { module: 'share-ui.js', sev: 'warn' });
      return false;
    }
  }

  function clearHash() {
    try {
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `share_hash_clear_failed:${error?.name || 'error'}`, { module: 'share-ui.js', sev: 'warn' });
    }
  }

  async function handleShareLink() {
    if (isFallbackMode()) return null;
    const text = shareText(state.lang);
    const status = $('#share-status');
    let structure = null;
    try {
      structure = parseShareHash(window.location.hash);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `share_parse_failed:${error?.name || 'error'}`, { module: 'share-ui.js:parse', sev: 'warn' });
      setStatus(status, text.importError);
      clearHash();
      return null;
    }
    if (!structure) return null;
    try {
      if (!confirmImport(text)) { clearHash(); return null; }
      const now = Date.now();
      const id = `obf-${now.toString(36)}`;
      const name = uniqueGridName('Grille partagée');
      const { cards } = cardsFromShare(structure, { cat: id, cols: structure.cols, now });
      if (!cards.length) throw Object.assign(new Error(text.importError), { share: true });
      registerExtraCategory(makeCategory(id, name));
      await saveGridEntry(id, name);
      await db.putCards(cards);
      state.cards = [...state.cards, ...cards];
      state.cat = id;
      state.cols = structure.cols;
      state.space = 'talk';
      if (typeof app.renderSpaces === 'function') app.renderSpaces();
      if (typeof app.renderAll === 'function') app.renderAll();
      if (typeof app.saveLayoutFingerprint === 'function') {
        try {
          await app.saveLayoutFingerprint(state.cards);
        } catch (error) {
          logDiagnostic(LOG_TYPES.JS_RUNTIME, `share_fingerprint_failed:${error?.name || 'error'}`, { module: 'share-ui.js', sev: 'warn' });
        }
      }
      setStatus($('#share-status'), text.imported);
      clearHash();
      return id;
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'share_import_failed', { module: 'share-ui.js:import', sev: 'warn' });
      setStatus($('#share-status'), error?.share ? error.message : text.importError);
      clearHash();
      return null;
    }
  }

  return { setupShareBar, handleShareLink };
}
