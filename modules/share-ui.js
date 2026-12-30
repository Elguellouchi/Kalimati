// Fichier : modules/share-ui.js
// Rôle : panneau parent — fiche de réglage (PDF local), lien de partage de la grille (structure seule)
//        et import d'un lien partagé comme NOUVELLE grille (jamais un écrasement).
// Version : v10.64 (Lot 14) — aucune requête réseau, textes FR / darija / arabe, repli français.
// Dépendances : backup.js, aba.js (prénoms à retirer), app-address.js, carte-partagee.js, error-log.js, imported-grids.js,
//               setting-sheet.js, share-link.js, study-mode.js, db-fallback.js, util.js.
// API exportée : createShareUi (setupShareBar, handleShareLink).
// État partagé : state.parent, state.cards, state.cat, state.cols, state.lang (via l'objet app). Un lien reçu reste dans l'adresse
//               jusqu'à la réponse de l'adulte.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-share-link-privacy.mjs, tools/test-lot-al-a18.mjs, tools/e2e/premier-reglage.spec.mjs.
import { deliverBackup } from '../backup.js';
import { profile } from './aba.js';
import { GITHUB_PAGES_BASE, appBaseUrl } from './app-address.js';
import { nomsPrives } from './carte-partagee.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { catalogueEnvoi, copierTexte, grilleTexte, proposerGrille } from './imported-grids.js';
import { buildSettingSheetModel, buildSettingSheetPdf } from './setting-sheet.js';
import {
  SHARE_BASE, SHARE_MAX_BUTTONS, SHARE_NAME, buildShareLink, cardsFromShare, parseShareHash, shareableStructure,
} from './share-link.js';
import { isStudyMode } from './study-mode.js';
import { isFallbackMode } from './db-fallback.js';
import { lignesDonne } from './fichier-donne.js';
import { montrerLignes } from './fichier-recu.js';
import { dayKey, h } from './util.js';

const STRINGS = {
  fr: {
    sheet: '🖨️ Imprimer mes réglages',
    share: '🔗 Partager la grille',
    copy: 'Copier le lien',
    copied: 'Lien copié.',
    copyByHand: 'Le lien est sélectionné : copiez-le à la main.',
    waiting: 'Une grille partagée vous attend. Adulte : ouvrez le mode parent pour la voir.',
    linkReady: 'Lien prêt. Il ne contient que les mots, leurs places et la taille des cases.',
    sheetPreparing: 'Feuille en préparation…',
    sheetDone: 'Feuille prête.',
    sheetTitle: 'Mes réglages Kalimati',
    sheetError: 'La feuille n’a pas pu être créée.',
    sheetEmpty: 'Cette grille ne contient aucun mot.',
    shareEmpty: 'Ajoutez au moins un mot avant de partager.',
    shareError: 'Le lien n’a pas pu être créé.',
    importAsk: 'Importer cette grille comme nouvelle grille ? Rien ne sera effacé.',
    imported: 'Nouvelle grille importée.',
    importError: 'Ce lien de grille n’a pas pu être lu.',
    tooMany: 'Cette grille contient trop de boutons (maximum 500).',
  },
  dr: {
    sheet: '🖨️ طبعو الإعدادات ديالي',
    share: '🔗 مشاركة الشبكة',
    copy: 'نسخ الرابط',
    copied: 'تنسخ الرابط.',
    copyByHand: 'الرابط محدّد: انسخوه يدويًا.',
    waiting: 'شبكة مشتركة في انتظاركم. للكبار: افتحوا وضع الوالدين لرؤيتها.',
    linkReady: 'الرابط واجد. يحتوي فقط على الكلمات وأماكنها وحجم الخانات.',
    sheetPreparing: 'الورقة كتوجد…',
    sheetDone: 'الورقة واجدة.',
    sheetTitle: 'إعدادات كلماتي',
    sheetError: 'ما قدرناش نوجدو الورقة.',
    sheetEmpty: 'هاد الشبكة ما فيها حتى كلمة.',
    shareEmpty: 'زيدو كلمة وحدة على الأقل قبل ما تشاركو.',
    shareError: 'ما قدرناش نوجدو الرابط.',
    importAsk: 'نستوردو هاد الشبكة كشبكة جديدة؟ حتى شي حاجة ما غادي تتمحى.',
    imported: 'الشبكة الجديدة تستوردات.',
    importError: 'ما قدرناش نقراو هاد الرابط.',
    tooMany: 'هاد الشبكة فيها بزاف ديال الحالات (500 فالأقصى).',
  },
  ar: {
    sheet: '🖨️ طباعة إعداداتي',
    share: '🔗 مشاركة الشبكة',
    copy: 'نسخ الرابط',
    copied: 'تم نسخ الرابط.',
    copyByHand: 'الرابط محدّد: انسخوه يدويًا.',
    waiting: 'شبكة مشتركة في انتظاركم. للكبار: افتحوا وضع الوالدين لرؤيتها.',
    linkReady: 'الرابط جاهز. يحتوي فقط على الكلمات وأماكنها وحجم الخانات.',
    sheetPreparing: 'الورقة قيد الإعداد…',
    sheetDone: 'الورقة جاهزة.',
    sheetTitle: 'إعدادات كلماتي',
    sheetError: 'لم نتمكن من إنشاء الورقة.',
    sheetEmpty: 'هذه الشبكة لا تحتوي على أي كلمة.',
    shareEmpty: 'أضيفوا كلمة واحدة على الأقل قبل المشاركة.',
    shareError: 'لم نتمكن من إنشاء الرابط.',
    importAsk: 'هل نستورد هذه الشبكة كشبكة جديدة؟ لن يُحذف شيء.',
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
  let enCours = false;
  let avis = null; // message « Une grille vous attend », tant que le mode parent est fermé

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
    // Lot AL (A18-13) : la grille en attente est proposée quand l'adulte ouvre le mode parent (renderAll envoie cet événement).
    document.addEventListener('kalimati-parent', (event) => { if (event.detail?.parent && avis) setTimeout(() => { void handleShareLink(); }, 0); });
    const sheetBtn = $('#setting-sheet-btn');
    const shareBtn = $('#share-grid-btn');
    const copyBtn = $('#share-link-copy');
    if (!sheetBtn || !shareBtn || !copyBtn) return null;
    const status = $('#share-status');
    refreshLabels();
    sheetBtn.onclick = () => runSettingSheet($('#setting-sheet-status')); // Lot 1 (1.c) : dans « Grille et cartes », loin du partage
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

  // ---------- « Imprimer mes réglages » : PDF A4 fabriqué dans le téléphone ----------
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
        prenoms: nomsPrives(profile),
        date: new Date(),
      });
      const bytes = buildSettingSheetPdf(model);
      const fileName = `kalimati-reglages-${dayKey()}.pdf`; // Lot 1 (1.c) : « fiche » faisait croire à la fiche du thérapeute
      const file = new File([bytes], fileName, { type: 'application/pdf' });
      const result = await deliverBackup(file, { title: text.sheetTitle });
      if (result === 'downloaded') montrerLignes(status, lignesDonne(fileName)); // Lot 1 (1.f)
      else setStatus(status, result === 'cancelled' ? '' : text.sheetDone);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `setting_sheet_failed:${error?.name || 'error'}`, { module: 'share-ui.js:sheet', sev: 'warn' });
      setStatus(status, text.sheetError);
    } finally {
      if (button) button.disabled = false;
    }
  }

  // ---------- Lien de partage : structure seulement ----------
  // Lot AL (A18-01) : le lien ouvre l'adresse où l'application tourne (essai, aperçu). Depuis l'ancienne page GitHub ou l'application
  // installée, il ouvre app.kalimati.ma.
  function adresse() {
    const ici = appBaseUrl();
    return ici === GITHUB_PAGES_BASE ? SHARE_BASE : ici;
  }

  async function runShare(status) {
    if (!state.parent) return;
    const text = shareText(state.lang);
    try {
      const cards = activeCards();
      if (!cards.length) { setStatus(status, text.shareEmpty); return; }
      if (cards.length > SHARE_MAX_BUTTONS) { setStatus(status, text.tooMany); return; }
      const structure = shareableStructure({
        cols: Number(state.cols) || 4, cards, prenoms: nomsPrives(profile), catalogue: await catalogueEnvoi(cards),
      });
      if (!structure.buttons.length) { setStatus(status, text.shareEmpty); return; }
      const link = buildShareLink(structure, adresse());
      const oubliees = cards.length - structure.buttons.length;
      const out = $('#share-link-out');
      const box = $('#share-link-box');
      if (out) out.value = link;
      if (box) box.hidden = false;
      setStatus(status, `${text.linkReady}${oubliees ? ` ${grilleTexte('oubliees', state.lang, { n: oubliees })}` : ''}`);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `share_link_failed:${error?.name || 'error'}`, { module: 'share-ui.js:share', sev: 'warn' });
      setStatus(status, text.shareError);
    }
  }

  async function copyLink(status) {
    const text = shareText(state.lang);
    const out = $('#share-link-out');
    if (!out || !out.value) return;
    setStatus(status, await copierTexte(out) ? text.copied : text.copyByHand);
  }

  // ---------- Import d'un lien : toujours une nouvelle grille ----------
  function clearHash() {
    try {
      window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `share_hash_clear_failed:${error?.name || 'error'}`, { module: 'share-ui.js', sev: 'warn' });
    }
  }

  function montrerAvis(text) {
    if (avis?.isConnected) { avis.textContent = text; return; }
    avis = h('div', { class: 'session-announce', role: 'status', 'data-grille': '1', style: { pointerEvents: 'none' } }, text); // jamais devant un bouton
    document.body.append(avis);
    setTimeout(() => { if (avis) avis.hidden = true; }, 12000); // l'enfant retrouve son écran ; le lien, lui, attend toujours
  }

  // Appelée au démarrage et quand l'adresse change (app.js), puis quand le mode parent s'ouvre (setupShareBar).
  async function handleShareLink() {
    if (isFallbackMode() || enCours) return null;
    const text = shareText(state.lang);
    enCours = true;
    try {
      const structure = parseShareHash(window.location.hash);
      if (!structure) return null;
      // Lot AL (A18-13) : l'enfant ne peut plus accepter une grille. Le lien reste dans l'adresse jusqu'à la réponse de l'adulte.
      if (!state.parent) { montrerAvis(text.waiting); return null; }
      retirerAvis();
      const id = await proposerGrille(app, {
        nom: SHARE_NAME,
        origine: 'share',
        colonnes: structure.cols,
        mots: structure.buttons.map((button) => ({ m: button.m, mot: button.l })),
        fabriquer: (options) => cardsFromShare(structure, options),
        question: () => text.importAsk,
      });
      if (id) {
        setStatus($('#share-status'), text.imported);
        // Les réglages restés ouverts cachaient la grille qui vient d'arriver (vu dans un vrai navigateur).
        const panneau = $('#pb-toggle');
        if (panneau?.getAttribute('aria-expanded') === 'true') panneau.click();
      }
      clearHash();
      return id;
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `share_import_failed:${error?.name || 'error'}`, { module: 'share-ui.js:import', sev: 'warn' });
      retirerAvis();
      setStatus($('#share-status'), error?.share || error?.grille ? error.message : text.importError);
      clearHash();
      return null;
    } finally {
      enCours = false;
    }
  }

  function retirerAvis() {
    avis?.remove();
    avis = null;
  }

  return { setupShareBar, handleShareLink };
}
