// Fichier : modules/qr-ui.js
// Rôle : panneau parent — « Envoyer cette grille (QR) » et « Recevoir une grille (QR) ».
//        L'envoi affiche un ou plusieurs QR Codes (texte de secours à coller). La réception lit la
//        caméra du téléphone (BarcodeDetector + getUserMedia) et propose toujours le repli « coller le texte ».
// Version : v10.65 (Lot 15) — aucune requête réseau, textes FR / darija / arabe, repli français.
// Dépendances : aba.js (prénoms à retirer), capteurs.js, carte-partagee.js, error-log.js, imported-grids.js, languages.js,
//        lexique-rules.js, qr-code.js, qr-transfer.js, share-link.js (lien collé), util.js.
// API exportée : createQrUi (setupQrBar).
// État partagé : state.parent, state.cards, state.cat, state.cols, state.lang (via l'objet app).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (nom d'erreur seulement, jamais de contenu de grille).
// Tests : tools/test-lot-al-a18.mjs, tools/e2e/qr.spec.mjs.
//
// Règles de vie privée tenues ici :
// - la caméra ne sert qu'à lire le QR : aucune image n'est enregistrée, affichée ailleurs ni envoyée ;
// - le texte reçu est nettoyé et affiché par des nœuds DOM (jamais innerHTML) ;
// - aucune adresse reçue n'est chargée : les pictogrammes viennent de la base locale du téléphone.

import { profile } from './aba.js';
import { creerCamera } from './capteurs.js';
import { nomsPrives } from './carte-partagee.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { catalogueEnvoi, copierTexte, grilleTexte, proposerGrille } from './imported-grids.js';
import { allCategories } from './lexique-rules.js';
import { categoryName } from './languages.js';
import { qrMatrix } from './qr-code.js';
import {
  QR_NAME, buildQrParts, cardsFromQr, decodeQrText, extractQrParts, mergeQrParts,
} from './qr-transfer.js';
import { SHARE_NAME, cardsFromShare, decodeShare, shareCodeFromText } from './share-link.js';
import { expliquer, montrerLignes } from './fichier-recu.js'; // Lot 1 (1.b)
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
    receiveHelpSansCamera: 'Sur l’autre téléphone, touchez « Partager le texte » ou « Partager la grille », puis collez ici le texte ou le lien reçu.',
    copierTexte: 'Copier le texte',
    partagerTexte: 'Partager le texte',
    texteCopie: 'Texte copié.',
    texteAMain: 'Le texte est sélectionné : copiez-le à la main.',
    dessinRate: 'Ce QR n’a pas pu être dessiné : utilisez le texte de secours ci-dessous.',
    precedent: 'QR précédent',
    suivant: 'QR suivant',
    autreGrille: 'Autre grille détectée : la lecture recommence avec elle.',
    pasteLabel: 'Texte ou lien reçu (une ou plusieurs parties)',
    importBtn: 'Importer le texte collé',
    cameraBtn: '📷 Lire avec la caméra',
    cameraUnavailable: 'La lecture par caméra n’est pas disponible sur ce téléphone. Collez le texte reçu.',
    cameraDenied: 'La caméra n’a pas pu s’ouvrir. Collez le texte reçu.',
    partial: 'Morceaux reçus : %have% sur %total%.',
    emptyText: 'Ce texte ne contient pas de grille Kalimati.',
    importAsk: 'Ajouter la grille reçue comme nouvelle grille (%cartes%) ? Rien n’est effacé.',
    imported: 'Nouvelle grille ajoutée. Rien n’a été effacé.',
    importError: 'Ce texte n’a pas pu être lu. La grille n’a pas été ajoutée.',
    tooBig: 'Cette grille est trop volumineuse (maximum 100 Ko).',
    privacy: 'Le QR contient seulement les mots, l’ordre, la taille de la grille et le nom des pictogrammes de la base. Aucune photo, aucune voix, aucun prénom de votre profil. Un prénom écrit sur une autre carte part avec elle. Rien ne passe par internet.',
    license: 'Les pictogrammes viennent de la base de ce téléphone (ARASAAC : CC BY-NC-SA, Sergio Palao).',
    close: 'Fermer',
    cancel: 'Annuler',
  },
  dr: {
    send: '📤 صيفطو هاد الشبكة (QR)',
    receive: '📥 تلقّاو شبكة (QR)',
    sendTitle: 'صيفطو الشبكة « %name% »',
    preparing: 'كنوجدو رموز QR…',
    empty: 'هاد الشبكة مازال ما فيها حتى كارطة باش تصيفط.',
    sendError: 'ما قدرناش نوجدو الشبكة للـ QR. عاودو جرّبو.',
    partsOne: 'رمز QR وحد باش توريوه للتليفون الآخر.',
    partsMany: '%count% رموز QR باش توريوهم بالترتيب للتليفون الآخر.',
    fallbackLabel: 'النص الاحتياطي (كيتلصق فالتليفون الآخر)',
    receiveTitle: 'تلقّاو شبكة',
    receiveHelp: 'ورّيو رمز QR ديال التليفون الآخر للكاميرا، ولا لصقو النص اللي توصل.',
    receiveHelpSansCamera: 'في الهاتف الآخر، اضغطوا على « مشاركة النص » أو « مشاركة الشبكة »، ثم ألصقوا هنا النص أو الرابط المستلم.',
    copierTexte: 'نسخ النص',
    partagerTexte: 'مشاركة النص',
    texteCopie: 'تم نسخ النص.',
    texteAMain: 'النص محدّد: انسخوه يدويًا.',
    dessinRate: 'تعذّر رسم هذا الرمز: استعملوا النص الاحتياطي أسفله.',
    precedent: 'الرمز السابق',
    suivant: 'الرمز التالي',
    autreGrille: 'شبكة أخرى: تبدأ القراءة من جديد معها.',
    pasteLabel: 'النص اللي توصل (واجد ولا كثر)',
    importBtn: 'دخّلو النص الملصوق',
    cameraBtn: '📷 قراو بالكاميرا',
    cameraUnavailable: 'قراية الكاميرا ما كايناش فهاد التليفون. لصقو النص اللي توصل.',
    cameraDenied: 'الكاميرا ما قدراتش تتحل. لصقو النص اللي توصل.',
    partial: 'الأجزاء اللي توصلو: %have% من %total%.',
    emptyText: 'هاد النص ما فيهاش شبكة كلماتي.',
    importAsk: 'نزيدو الشبكة اللي توصلات كشبكة جديدة (%count% كارطات)؟ حتى شي حاجة ما تتمحى.',
    imported: 'الشبكة الجديدة تزادت. حتى شي حاجة ما تمحات.',
    importError: 'ما قدرناش نقراو هاد النص. الشبكة ما تزادتش.',
    tooBig: 'هاد الشبكة كبيرة بزاف (100 كيلو فالأقصى).',
    privacy: 'الـ QR فيه غير الكلمات، الترتيب، قياس الشبكة وسمية الصور ديال القاعدة. حتى تصويرة، حتى صوت، حتى سمية من ملفكم الشخصي. الاسم المكتوب على بطاقة أخرى يُرسل معها. حتى شي حاجة ما كتدوز فالإنترنت.',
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
    sendError: 'تعذّر تجهيز الشبكة للـ QR. أعيدوا المحاولة.',
    partsOne: 'رمز QR واحد لعرضه على الهاتف الآخر.',
    partsMany: '%count% رموز QR تُعرض بالترتيب على الهاتف الآخر.',
    fallbackLabel: 'النص الاحتياطي (يُلصق في الهاتف الآخر)',
    receiveTitle: 'استقبال شبكة',
    receiveHelp: 'أظهروا رمز QR من الهاتف الآخر للكاميرا، أو ألصقوا النص المستلم.',
    receiveHelpSansCamera: 'في الهاتف الآخر، اضغطوا على « مشاركة النص » أو « مشاركة الشبكة »، ثم ألصقوا هنا النص أو الرابط المستلم.',
    copierTexte: 'نسخ النص',
    partagerTexte: 'مشاركة النص',
    texteCopie: 'تم نسخ النص.',
    texteAMain: 'النص محدّد: انسخوه يدويًا.',
    dessinRate: 'تعذّر رسم هذا الرمز: استعملوا النص الاحتياطي أسفله.',
    precedent: 'الرمز السابق',
    suivant: 'الرمز التالي',
    autreGrille: 'شبكة أخرى: تبدأ القراءة من جديد معها.',
    pasteLabel: 'النص المستلم (جزء أو أكثر)',
    importBtn: 'استيراد النص الملصق',
    cameraBtn: '📷 القراءة بالكاميرا',
    cameraUnavailable: 'قراءة الكاميرا غير متوفرة في هذا الهاتف. ألصقوا النص المستلم.',
    cameraDenied: 'تعذّر فتح الكاميرا. ألصقوا النص المستلم.',
    partial: 'الأجزاء المستلمة: %have% من %total%.',
    emptyText: 'هذا النص لا يحتوي شبكة كلماتي.',
    importAsk: 'إضافة الشبكة المستلمة كشبكة جديدة (%count% بطاقات)؟ لن يُحذف شيء.',
    imported: 'أُضيفت الشبكة الجديدة. لم يُحذف شيء.',
    importError: 'تعذّرت قراءة هذا النص. لم تُضف الشبكة.',
    tooBig: 'هذه الشبكة كبيرة جدًا (100 كيلوبايت كحد أقصى).',
    privacy: 'الـ QR يحتوي فقط على الكلمات والترتيب وحجم الشبكة واسم الصور من القاعدة. لا صورة، لا صوت، لا اسم من ملفكم الشخصي. الاسم المكتوب على بطاقة أخرى يُرسل معها. لا شيء يمر عبر الإنترنت.',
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
  const camera = creerCamera(); // Lot AL (A18-04) : refermée même si la fenêtre est fermée pendant que le téléphone la prépare
  let cameraTimer = 0;
  let cameraBusy = false;
  let cameraWarned = false;
  let dialogWired = false;
  let scannedParts = [];

  const noter = (code, error, zone = 'dialog') => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: `qr-ui.js:${zone}`, sev: 'warn' });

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
    } catch (error) {
      noter('qr_dialog_open_failed', error);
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
    } catch (error) {
      noter('qr_dialog_close_failed', error);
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
    const title = text.sendTitle.replace('%name%', () => (category ? categoryName(category, 'fr') : ''));
    const body = h('div', { class: 'qr-body' },
      h('h2', {}, title),
      h('p', { class: 'note qr-wait' }, text.preparing));
    openDialog([body]);
    setStatus(mainStatus, text.preparing);
    try {
      const result = await buildQrParts({
        cols: Number(state.cols) || 4, cards, prenoms: nomsPrives(profile), catalogue: await catalogueEnvoi(cards),
      });
      if (result.sansCompression) noter('qr_compression_failed', null, 'send');
      if (!body.isConnected) { setStatus(mainStatus, ''); return; } // fenêtre refermée, ou rouverte pour autre chose, entre-temps
      const oubliees = cards.length - result.structure.b.length;
      const partsNote = [
        result.total === 1 ? text.partsOne : text.partsMany.replace('%count%', String(result.total)),
        oubliees ? grilleTexte('oubliees', state.lang, { n: oubliees }) : '',
      ].filter(Boolean).join(' ');
      const texte = result.parts.join('\n');
      const fallback = h('textarea', {
        id: 'qr-send-text',
        class: 'qr-text',
        readonly: true,
        rows: 3,
        'aria-label': text.fallbackLabel,
      });
      fallback.value = texte;
      const secours = h('details', { class: 'qr-fallback' },
        h('summary', {}, text.fallbackLabel),
        fallback);
      const etat = h('p', { class: 'note qr-status', role: 'status', 'aria-live': 'polite' });
      const copier = async () => {
        secours.open = true;
        if (await copierTexte(fallback)) setStatus(etat, text.texteCopie);
        else setStatus(etat, text.texteAMain);
      };
      const partager = async () => {
        try { await navigator.share({ text: texte }); } catch (error) {
          if (error?.name === 'AbortError') return;
          noter('qr_share_text_failed', error, 'send');
          await copier();
        }
      };
      body.replaceChildren(
        h('h2', {}, title),
        h('p', { class: 'qr-count', role: 'status' }, partsNote),
        qrPages(result.parts, text, () => { secours.open = true; }),
        // Lot AL (A18-12) : l'iPhone ne lit pas les QR par la caméra de l'application. Le texte s'envoie par un message.
        h('div', { class: 'row wrap qr-actions' }, btn(text.copierTexte, copier, 'ghost'),
          typeof navigator.share === 'function' ? btn(text.partagerTexte, partager, 'ghost') : null),
        etat,
        secours,
        h('p', { class: 'note' }, text.privacy),
        h('p', { class: 'note qr-license' }, text.license),
        h('div', { class: 'row wrap qr-actions' }, closeButton(text.close)));
      setStatus(mainStatus, partsNote);
    } catch (error) {
      noter('qr_send_failed', error, 'send');
      setStatus(mainStatus, error?.qr ? error.message : text.sendError); // Lot AL (A18-42) : la vraie raison (grille trop grande…)
      closeDialog();
    }
  }

  // Lot AL (A18-11) : un seul QR à la fois, en grand. Côte à côte, ils étaient trop petits et la caméra en voyait deux.
  function qrPages(parts, text, surEchec) {
    const total = parts.length;
    const box = h('div', { class: 'qr-parts' });
    let index = 0;
    const pas = (delta) => { index = (index + delta + total) % total; montrer(); };
    const bouton = (signe, label, delta) => {
      const el = btn(signe, () => pas(delta), 'ghost');
      el.setAttribute('aria-label', label);
      return el;
    };
    function montrer() {
      box.replaceChildren(qrFigure(parts[index], index, total, text, surEchec, total > 1
        ? h('div', { class: 'row qr-actions' }, bouton('←', text.precedent, -1), h('b', {}, `${index + 1} / ${total}`), bouton('→', text.suivant, 1))
        : `${index + 1} / ${total}`));
    }
    montrer();
    return box;
  }

  function qrFigure(part, index, total, text, surEchec, legende) {
    const canvas = h('canvas', {
      class: 'qr-canvas',
      role: 'img',
      'aria-label': `QR Code ${index + 1} sur ${total}`,
    });
    let image = canvas;
    try {
      drawQr(canvas, part);
    } catch (error) {
      noter('qr_draw_failed', error, 'draw');
      image = h('p', { class: 'note' }, text.dessinRate); // Lot AL (A18-42) : avant, un carré blanc sans un mot
      surEchec();
    }
    return h('figure', { class: 'qr-part' }, image, h('figcaption', {}, legende));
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
    // Lot AL (A18-12) : sans lecteur de QR dans le navigateur (iPhone, Firefox), le bouton caméra n'est pas proposé.
    const canScan = typeof globalThis.BarcodeDetector === 'function' && Boolean(navigator.mediaDevices?.getUserMedia);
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
        h('p', { class: 'note' }, canScan ? text.receiveHelp : text.receiveHelpSansCamera),
        canScan ? h('div', { class: 'row wrap qr-actions' }, cameraBtn) : null,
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
    const lien = parts.length ? '' : shareCodeFromText(raw); // Lot AL (A18-36) : un lien de grille collé ici s'ouvre aussi
    if (lien) return ajouter(() => decodeShare(lien), status);
    if (!parts.length) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'qr_text_without_grid', { module: 'qr-ui.js:receive', sev: 'warn' });
      montrerLignes(status, await expliquer({ texte: raw, lieu: 'qr' })); // Lot 1 (1.b)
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
      const text = qrText(state.lang);
      setStatus(status, `${merged.autre ? `${text.autreGrille} ` : ''}${text.partial
        .replace('%have%', String(merged.have)).replace('%total%', String(merged.total))}`);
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
    return ajouter(() => decodeQrText(parts), status);
  }

  // lire : rend la structure vérifiée, d'un QR ({ c, b }) ou d'un lien ({ cols, buttons }).
  async function ajouter(lire, status) {
    const text = qrText(state.lang);
    busy = true;
    try {
      return await importStructure(await lire());
    } catch (error) {
      noter('qr_receive_failed', error, 'receive');
      setStatus(status, error?.qr || error?.share || error?.grille ? error.message : text.importError);
      return false;
    } finally {
      busy = false;
    }
  }

  async function importStructure(structure) {
    const text = qrText(state.lang);
    const lien = Array.isArray(structure.buttons);
    const cartes = (n) => `${n} carte${n > 1 ? 's' : ''}`;
    const id = await proposerGrille(app, {
      nom: lien ? SHARE_NAME : QR_NAME,
      origine: lien ? 'share' : 'qr',
      colonnes: lien ? structure.cols : structure.c,
      mots: lien ? structure.buttons.map((button) => ({ m: button.m, mot: button.l })) : structure.b.map((button) => ({ m: button.fiche?.m, mot: button.label })),
      fabriquer: (options) => (lien ? cardsFromShare(structure, options) : cardsFromQr(structure, options)),
      question: (n) => text.importAsk.replace('%cartes%', cartes(n)).replace('%count%', String(n)),
    });
    if (!id) return false;
    setStatus($('#qr-status'), text.imported);
    closeDialog();
    return true;
  }

  // ---------- Caméra : lecture seule, aucune image gardée ----------
  function stopCamera() {
    scannedParts = [];
    if (cameraTimer) { clearInterval(cameraTimer); cameraTimer = 0; }
    camera.fermer();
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
    const encore = () => Boolean($('#qr-dialog')?.hasAttribute('open')) && video.isConnected;
    let flux;
    try {
      flux = await camera.ouvrir({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `qr_camera_refused:${error?.name || 'error'}`, { module: 'qr-ui.js:camera', sev: 'warn' });
      setStatus(status, text.cameraDenied);
      return;
    }
    if (!flux) return; // fenêtre fermée ou bouton touché deux fois pendant l'attente : la caméra est déjà refermée
    if (!encore()) { stopCamera(); return; }
    video.hidden = false;
    video.srcObject = flux;
    try {
      await video.play();
    } catch (error) {
      if (video.srcObject !== flux) return; // l'écran a été fermé, ou la caméra rouverte, pendant le démarrage
      noter('qr_video_play_failed', error, 'camera');
      setStatus(status, text.cameraDenied);
      stopCamera();
      return;
    }
    if (video.srcObject !== flux) return;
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
      if (cameraBusy || !camera.ouverte) return;
      cameraBusy = true;
      try {
        const codes = await detector.detect(video);
        for (const code of codes || []) { // Lot AL (A18-11) : tous les QR visibles, pas seulement le premier
          if (!camera.ouverte) break; // fenêtre fermée pendant la lecture
          if (await ingestScan(code.rawValue, status)) { stopCamera(); break; }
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
