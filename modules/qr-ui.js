// Fichier : modules/qr-ui.js
// Rôle : panneau parent — « Envoyer cette grille (QR) » et « Recevoir une grille (QR) ».
//        L'envoi affiche un ou plusieurs QR Codes (texte de secours à coller). La réception lit la
//        caméra du téléphone (BarcodeDetector + getUserMedia) et propose toujours le repli « coller le texte ».
// Version : v10.65 (Lot 15) — aucune requête réseau, textes FR / darija / arabe, repli français.
// Dépendances : db.js, error-log.js, lexique-rules.js, languages.js, qr-code.js, qr-transfer.js, util.js.
// API exportée : createQrUi (setupQrBar).
// État partagé : state.parent, state.cards, state.cat, state.cols, state.lang (via l'objet app).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (nom d'erreur seulement, jamais de contenu de grille).
// Tests : tools/e2e/qr.spec.mjs.
//
// Règles de vie privée tenues ici :
// - la caméra ne sert qu'à lire le QR : aucune image n'est enregistrée, affichée ailleurs ni envoyée ;
// - le texte reçu est nettoyé et affiché par des nœuds DOM (jamais innerHTML) ;
// - aucune adresse reçue n'est chargée : les pictogrammes viennent de la base locale du téléphone.

import * as db from '../db.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { allCategories, registerExtraCategory } from './lexique-rules.js';
import { categoryName } from './languages.js';
import { qrMatrix } from './qr-code.js';
import {
  QR_NAME, buildQrParts, cardsFromQr, decodeQrText, extractQrParts, mergeQrParts,
} from './qr-transfer.js';
import { h, btn } from './util.js';

const STRINGS = {
  fr: {
    send: '📤 Envoyer cette grille (QR)',
    receive: '📥 Recevoir une grille (QR)',
    sendTitle: 'Envoyer la grille « %name% »',
    preparing: 'Préparation des QR Codes…',
    empty: 'Cette grille n’a pas encore de carte à envoyer.',
    sendError: 'La grille n’a pas pu être préparée pour le QR. Réessayez.',
    partsOne: '1 QR Code à montrer à l’autre téléphone.',
    partsMany: '%count% QR Codes à montrer dans l’ordre à l’autre téléphone.',
    fallbackLabel: 'Texte de secours (à coller sur l’autre téléphone)',
    receiveTitle: 'Recevoir une grille',
    receiveHelp: 'Montrez le QR Code de l’autre téléphone à la caméra, ou collez le texte reçu.',
    pasteLabel: 'Texte reçu (une ou plusieurs parties)',
    importBtn: 'Importer le texte collé',
    cameraBtn: '📷 Lire avec la caméra',
    cameraUnavailable: 'La lecture par caméra n’est pas disponible sur ce téléphone. Collez le texte reçu.',
    cameraDenied: 'La caméra n’a pas pu s’ouvrir. Collez le texte reçu.',
    partial: 'Morceaux reçus : %have% sur %total%.',
    emptyText: 'Ce texte ne contient pas de grille Kalimati.',
    importAsk: 'Ajouter la grille reçue comme nouvelle grille (%count% cartes) ? Rien n’est effacé.',
    imported: 'Nouvelle grille ajoutée. Rien n’a été effacé.',
    importError: 'Ce texte n’a pas pu être lu. La grille n’a pas été ajoutée.',
    tooBig: 'Cette grille est trop volumineuse (maximum 100 Ko).',
    privacy: 'Le QR contient seulement les mots, l’ordre, la taille de la grille et le nom des pictogrammes de la base. Aucune photo, aucune voix, aucun prénom. Rien ne passe par internet.',
    license: 'Les pictogrammes viennent de la base de ce téléphone (ARASAAC : CC BY-NC-SA, Sergio Palao).',
    close: 'Fermer',
    cancel: 'Annuler',
  },
  dr: {
    send: '📤 صيفط هاد الشبكة (QR)',
    receive: '📥 تلقّى شبكة (QR)',
    sendTitle: 'صيفط الشبكة « %name% »',
    preparing: 'كنوجدو رموز QR…',
    empty: 'هاد الشبكة مازال ما فيها حتى كارطة باش تصيفط.',
    sendError: 'ما قدرناش نوجدو الشبكة للـ QR. عاود جرّب.',
    partsOne: 'رمز QR وحد باش توريها للتليفون الآخر.',
    partsMany: '%count% رموز QR باش توريها بالترتيب للتليفون الآخر.',
    fallbackLabel: 'النص الاحتياطي (تلصقو فالتليفون الآخر)',
    receiveTitle: 'تلقّى شبكة',
    receiveHelp: 'ورّي رمز QR ديال التليفون الآخر للكاميرا، ولا لصق النص اللي توصل.',
    pasteLabel: 'النص اللي توصل (واجد ولا كثر)',
    importBtn: 'دخّل النص اللي لصقت',
    cameraBtn: '📷 قرا بالكاميرا',
    cameraUnavailable: 'قراية الكاميرا ما كايناش فهاد التليفون. لصق النص اللي توصل.',
    cameraDenied: 'الكاميرا ما قدراتش تتحل. لصق النص اللي توصل.',
    partial: 'الأجزاء اللي توصلو: %have% من %total%.',
    emptyText: 'هاد النص ما فيهاش شبكة كليماتي.',
    importAsk: 'نزيدو الشبكة اللي توصلات كشبكة جديدة (%count% كارطات)؟ حتى شي حاجة ما تتمحى.',
    imported: 'الشبكة الجديدة تزادت. حتى شي حاجة ما تمحات.',
    importError: 'ما قدرناش نقراو هاد النص. الشبكة ما تزادتش.',
    tooBig: 'هاد الشبكة كبيرة بزاف (100 كيلو فالأقصى).',
    privacy: 'الـ QR فيه غير الكلمات، الترتيب، قياس الشبكة وسمية الصور ديال القاعدة. حتى تصويرة، حتى صوت، حتى سمية. حتى شي حاجة ما كتدوز فالإنترنت.',
    license: 'الصور كتجيو من قاعدة هاد التليفون (ARASAAC : CC BY-NC-SA، Sergio Palao).',
    close: 'سد',
    cancel: 'لا',
  },
  ar: {
    send: '📤 إرسال هذه الشبكة (QR)',
    receive: '📥 استقبال شبكة (QR)',
    sendTitle: 'إرسال الشبكة « %name% »',
    preparing: 'جارٍ تجهيز رموز QR…',
    empty: 'لا توجد بعد بطاقات في هذه الشبكة للإرسال.',
    sendError: 'تعذّر تجهيز الشبكة للـ QR. أعد المحاولة.',
    partsOne: 'رمز QR واحد لعرضه على الهاتف الآخر.',
    partsMany: '%count% رموز QR تُعرض بالترتيب على الهاتف الآخر.',
    fallbackLabel: 'النص الاحتياطي (يُلصق في الهاتف الآخر)',
    receiveTitle: 'استقبال شبكة',
    receiveHelp: 'أظهر رمز QR من الهاتف الآخر للكاميرا، أو الصق النص المستلم.',
    pasteLabel: 'النص المستلم (جزء أو أكثر)',
    importBtn: 'استيراد النص الملصق',
    cameraBtn: '📷 القراءة بالكاميرا',
    cameraUnavailable: 'قراءة الكاميرا غير متوفرة في هذا الهاتف. الصق النص المستلم.',
    cameraDenied: 'تعذّر فتح الكاميرا. الصق النص المستلم.',
    partial: 'الأجزاء المستلمة: %have% من %total%.',
    emptyText: 'هذا النص لا يحتوي شبكة كليماتي.',
    importAsk: 'إضافة الشبكة المستلمة كشبكة جديدة (%count% بطاقات)؟ لن يُحذف شيء.',
    imported: 'أُضيفت الشبكة الجديدة. لم يُحذف شيء.',
    importError: 'تعذّرت قراءة هذا النص. لم تُضف الشبكة.',
    tooBig: 'هذه الشبكة كبيرة جدًا (100 كيلوبايت كحد أقصى).',
    privacy: 'الـ QR يحتوي فقط على الكلمات والترتيب وحجم الشبكة واسم الصور من القاعدة. لا صورة، لا صوت، لا اسم. لا شيء يمر عبر الإنترنت.',
    license: 'الصور تأتي من قاعدة هذا الهاتف (ARASAAC : CC BY-NC-SA، Sergio Palao).',
    close: 'إغلاق',
    cancel: 'إلغاء',
  },
};

function qrText(code) {
  return STRINGS[code] || STRINGS.fr;
}

export function createQrUi(app) {
  const state = app.state;
  const $ = (selector) => document.querySelector(selector);
  let busy = false;
  let cameraStream = null;
  let cameraTimer = 0;
  let cameraBusy = false;
  let cameraWarned = false;
  let dialogWired = false;
  let scannedParts = [];

  function setStatus(element, message) {
    if (element) element.textContent = message || '';
  }

  function refreshLabels() {
    const text = qrText(state.lang);
    const sendBtn = $('#qr-send-btn');
    const receiveBtn = $('#qr-receive-btn');
    if (sendBtn) sendBtn.textContent = text.send;
    if (receiveBtn) receiveBtn.textContent = text.receive;
  }

  function setupQrBar() {
    const sendBtn = $('#qr-send-btn');
    const receiveBtn = $('#qr-receive-btn');
    if (!sendBtn || !receiveBtn) return null;
    refreshLabels();
    sendBtn.onclick = () => openSend();
    receiveBtn.onclick = () => openReceive();
    document.addEventListener('kalimati-parent', refreshLabels);
    document.addEventListener('click', (event) => {
      if (event.target?.closest?.('[data-lang-choice]')) refreshLabels();
    });
    return { sendBtn, receiveBtn, status: $('#qr-status') };
  }

  // ---------- Fenêtre commune ----------
  function dialogElement() {
    let dialog = $('#qr-dialog');
    if (!dialog) {
      dialog = h('dialog', { id: 'qr-dialog', class: 'qr-dialog', 'aria-label': 'Transfert de grille par QR' });
      document.body.append(dialog);
    }
    if (!dialogWired) {
      dialog.addEventListener('close', () => stopCamera());
      dialogWired = true;
    }
    return dialog;
  }

  function openDialog(nodes) {
    const dialog = dialogElement();
    dialog.replaceChildren(...nodes);
    try {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    } catch {
      dialog.setAttribute('open', '');
    }
  }

  function closeDialog() {
    const dialog = $('#qr-dialog');
    stopCamera();
    if (!dialog) return;
    try {
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    } catch {
      dialog.removeAttribute('open');
    }
  }

  function closeButton(text) {
    return btn(text, closeDialog, 'ghost');
  }

  function activeCards() {
    return state.cards.filter((card) => card.cat === state.cat && !card.hidden);
  }

  // ---------- Envoi ----------
  async function openSend() {
    if (!state.parent) return;
    const text = qrText(state.lang);
    const mainStatus = $('#qr-status');
    const cards = activeCards();
    if (!cards.length) { setStatus(mainStatus, text.empty); return; }
    const category = allCategories.find((entry) => entry.id === state.cat) || allCategories[0];
    const title = text.sendTitle.replace('%name%', category ? categoryName(category, 'fr') : '');
    const body = h('div', { class: 'qr-body' },
      h('h2', {}, title),
      h('p', { class: 'note qr-wait' }, text.preparing));
    openDialog([body]);
    setStatus(mainStatus, text.preparing);
    try {
      const result = await buildQrParts({ cols: Number(state.cols) || 4, cards });
      const partsNote = result.total === 1 ? text.partsOne : text.partsMany.replace('%count%', String(result.total));
      const grid = h('div', { class: 'qr-parts' }, result.parts.map((part, index) => qrFigure(part, index, result.total)));
      const fallback = h('textarea', {
        id: 'qr-send-text',
        class: 'qr-text',
        readonly: true,
        rows: 3,
        'aria-label': text.fallbackLabel,
      });
      fallback.value = result.parts.join('\n');
      body.replaceChildren(
        h('h2', {}, title),
        h('p', { class: 'qr-count', role: 'status' }, partsNote),
        grid,
        h('details', { class: 'qr-fallback' },
          h('summary', {}, text.fallbackLabel),
          fallback),
        h('p', { class: 'note' }, text.privacy),
        h('p', { class: 'note qr-license' }, text.license),
        h('div', { class: 'row wrap qr-actions' }, closeButton(text.close)));
      setStatus(mainStatus, result.total === 1 ? text.partsOne : text.partsMany.replace('%count%', String(result.total)));
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_send_failed:${error?.name || 'error'}`, { module: 'qr-ui.js:send', sev: 'warn' });
      setStatus(mainStatus, text.sendError);
      closeDialog();
    }
  }

  function qrFigure(part, index, total) {
    const canvas = h('canvas', {
      class: 'qr-canvas',
      role: 'img',
      'aria-label': `QR Code ${index + 1} sur ${total}`,
    });
    try {
      drawQr(canvas, part);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_draw_failed:${error?.name || 'error'}`, { module: 'qr-ui.js:draw', sev: 'warn' });
    }
    return h('figure', { class: 'qr-part' }, canvas, h('figcaption', {}, `${index + 1} / ${total}`));
  }

  // Chaque module fait 1 pixel, avec la marge blanche de 4 modules demandée par le format QR.
  function drawQr(canvas, text) {
    const matrix = qrMatrix(text);
    const margin = 4;
    const side = matrix.size + margin * 2;
    canvas.width = side;
    canvas.height = side;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('canvas_unavailable');
    context.fillStyle = '#FFFFFF';
    context.fillRect(0, 0, side, side);
    context.fillStyle = '#101614';
    for (let y = 0; y < matrix.size; y += 1) {
      for (let x = 0; x < matrix.size; x += 1) {
        if (matrix.modules[y * matrix.size + x]) context.fillRect(x + margin, y + margin, 1, 1);
      }
    }
  }

  // ---------- Réception ----------
  function openReceive() {
    if (!state.parent) return;
    scannedParts = [];
    const text = qrText(state.lang);
    const status = h('p', { id: 'qr-dialog-status', class: 'note qr-status', role: 'status', 'aria-live': 'polite' });
    const input = h('textarea', {
      id: 'qr-receive-text',
      class: 'qr-text',
      rows: 4,
      placeholder: 'KLI15:1/1:…',
      'aria-label': text.pasteLabel,
    });
    const video = h('video', { id: 'qr-video', class: 'qr-video', hidden: true, autoplay: true, playsinline: true, muted: true });
    const importBtn = h('button', {
      type: 'button',
      id: 'qr-do-import',
      class: 'btn primary',
      onclick: () => ingestText(input.value, status),
    }, text.importBtn);
    const cameraBtn = h('button', {
      type: 'button',
      id: 'qr-camera',
      class: 'btn ghost',
      onclick: () => startCamera(status, video),
    }, text.cameraBtn);
    openDialog([
      h('div', { class: 'qr-body' },
        h('h2', {}, text.receiveTitle),
        h('p', { class: 'note' }, text.receiveHelp),
        h('div', { class: 'row wrap qr-actions' }, cameraBtn),
        video,
        h('label', { class: 'qr-label', for: 'qr-receive-text' }, text.pasteLabel),
        input,
        h('div', { class: 'row wrap qr-actions' }, importBtn, closeButton(text.cancel)),
        status,
        h('p', { class: 'note' }, text.privacy),
        h('p', { class: 'note qr-license' }, text.license)),
    ]);
  }

  // Texte collé : on lit toutes les parties présentes d'un coup.
  async function ingestText(raw, status) {
    if (busy) return false;
    const text = qrText(state.lang);
    const parts = extractQrParts(raw);
    if (!parts.length) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'qr_text_without_grid', { module: 'qr-ui.js:receive', sev: 'warn' });
      setStatus(status, text.emptyText);
      return false;
    }
    return ingestCollected(parts, status);
  }

  // Caméra : les QR sont lus un par un et mis de côté jusqu'à ce que la grille soit complète.
  async function ingestScan(raw, status) {
    if (busy) return false;
    const incoming = extractQrParts(raw);
    if (!incoming.length) return false;
    const merged = mergeQrParts(scannedParts, incoming);
    scannedParts = merged.parts;
    if (!merged.total) return false;
    if (merged.have < merged.total) {
      setStatus(status, qrText(state.lang).partial
        .replace('%have%', String(merged.have)).replace('%total%', String(merged.total)));
      return false;
    }
    await ingestCollected(merged.parts, status);
    return true;
  }

  async function ingestCollected(parts, status) {
    if (busy) return false;
    const text = qrText(state.lang);
    const total = parts[0].total;
    const have = new Set(parts.map((part) => part.index)).size;
    if (have < total) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'qr_text_partial', { module: 'qr-ui.js:receive', sev: 'warn', count: have, total });
      setStatus(status, text.partial.replace('%have%', String(have)).replace('%total%', String(total)));
      return false;
    }
    busy = true;
    try {
      const structure = await decodeQrText(parts);
      return await importStructure(structure, status);
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_receive_failed:${error?.name || 'error'}`, { module: 'qr-ui.js:receive', sev: 'warn' });
      setStatus(status, error?.qr ? error.message : text.importError);
      return false;
    } finally {
      busy = false;
    }
  }

  function uniqueGridName(base) {
    const names = new Set(allCategories.map((entry) => entry.family));
    let candidate = base;
    let index = 2;
    while (names.has(candidate)) { candidate = `${base.slice(0, 34)} (${index})`; index += 1; }
    return candidate;
  }

  function makeCategory(id, name) {
    return { family: name, id, fr: name, dr: name, ar: name, emoji: '📲', color: '#6B8E7B', colorSoft: '#A9C3B3' };
  }

  async function saveGridEntry(id, name) {
    try {
      const saved = await db.getSetting('obfGrids');
      const list = Array.isArray(saved) ? saved.filter((entry) => entry && entry.id !== id && /^obf-[a-z0-9]+$/.test(String(entry.id))) : [];
      await db.setSetting('obfGrids', [...list, { id, name }].slice(-20));
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_grids_save_failed:${error?.name || 'error'}`, { module: 'qr-ui.js', sev: 'warn' });
    }
  }

  function confirmImport(text, count) {
    try {
      return window.confirm(text.importAsk.replace('%count%', String(count)));
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_confirm_failed:${error?.name || 'error'}`, { module: 'qr-ui.js', sev: 'warn' });
      return false;
    }
  }

  async function importStructure(structure, status) {
    const text = qrText(state.lang);
    const now = Date.now();
    const id = `obf-${now.toString(36)}`;
    const name = uniqueGridName(QR_NAME);
    const { cards } = cardsFromQr(structure, { cat: id, cols: structure.c, now });
    if (!cards.length) throw Object.assign(new Error(text.importError), { qr: true });
    if (!confirmImport(text, cards.length)) return false;
    registerExtraCategory(makeCategory(id, name));
    await saveGridEntry(id, name);
    await db.putCards(cards);
    state.cards = [...state.cards, ...cards];
    state.cat = id;
    state.cols = structure.c;
    state.space = 'talk';
    if (typeof app.renderSpaces === 'function') app.renderSpaces();
    if (typeof app.renderAll === 'function') app.renderAll();
    if (typeof app.saveLayoutFingerprint === 'function') {
      try {
        await app.saveLayoutFingerprint(state.cards);
      } catch (error) {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_fingerprint_failed:${error?.name || 'error'}`, { module: 'qr-ui.js', sev: 'warn' });
      }
    }
    setStatus($('#qr-status'), text.imported);
    closeDialog();
    return true;
  }

  // ---------- Caméra : lecture seule, aucune image gardée ----------
  function stopCamera() {
    scannedParts = [];
    if (cameraTimer) { clearInterval(cameraTimer); cameraTimer = 0; }
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      cameraStream = null;
    }
    const video = $('#qr-video');
    if (video) {
      try { video.pause(); } catch (error) {
        logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_video_pause_failed:${error?.name || 'error'}`, { module: 'qr-ui.js:camera', sev: 'warn' });
      }
      video.srcObject = null;
      video.hidden = true;
    }
  }

  async function startCamera(status, video) {
    const text = qrText(state.lang);
    stopCamera();
    const Detector = globalThis.BarcodeDetector;
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function' || typeof Detector !== 'function') {
      setStatus(status, text.cameraUnavailable);
      return;
    }
    try {
      cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_camera_refused:${error?.name || 'error'}`, { module: 'qr-ui.js:camera', sev: 'warn' });
      setStatus(status, text.cameraDenied);
      return;
    }
    video.hidden = false;
    video.srcObject = cameraStream;
    try {
      await video.play();
    } catch {
      setStatus(status, text.cameraDenied);
      stopCamera();
      return;
    }
    let detector;
    try {
      detector = new Detector({ formats: ['qr_code'] });
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_detector_failed:${error?.name || 'error'}`, { module: 'qr-ui.js:camera', sev: 'warn' });
      setStatus(status, text.cameraUnavailable);
      stopCamera();
      return;
    }
    cameraWarned = false;
    cameraTimer = setInterval(async () => {
      if (cameraBusy || !cameraStream) return;
      cameraBusy = true;
      try {
        const codes = await detector.detect(video);
        const value = codes && codes.length ? codes[0].rawValue : '';
        if (value) {
          const done = await ingestScan(value, status);
          if (done) stopCamera();
        }
      } catch (error) {
        // Une image floue ne doit rien casser ; on ne journalise que la première pour ne pas remplir le journal.
        if (!cameraWarned) {
          cameraWarned = true;
          logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_scan_failed:${error?.name || 'error'}`, { module: 'qr-ui.js:camera', sev: 'warn' });
        }
      } finally {
        cameraBusy = false;
      }
    }, 500);
  }

  return { setupQrBar };
}
