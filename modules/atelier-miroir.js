// atelier-miroir.js — Atelier « Miroir des émotions » (objectif ABLLS-R D.1 : imiter une suite de gestes).
// L'enfant regarde un visage modèle, l'imite, puis déclare lui-même « J'ai fait le visage ».
// L'application ne regarde pas la caméra et ne reconnaît aucun visage : la caméra ne sert
// qu'à montrer l'enfant en direct, comme un miroir. Aucune image ne sort du flux vidéo.
// Dépendances : util.js, speech.js, visuals.js, capteurs.js, section-i18n-emotions.js, aba.js (panneau adulte), auto-rating.js, ateliers-n3-logic.js,
//                atelier-demo.js (lot N4 : démonstration muette et consigne lue), error-log.js.
// API exportée : MIRROR_FACES, mirrorWorkshop.
// État partagé : aucun.
// Journal erreurs : caméra refusée, essai non écrit.
// Tests : tools/test-lot-n3.mjs et tools/test-lot-n4.mjs.
import { h, btn } from './util.js';
import { aSaVoix, speak } from '../speech.js';
import { EMOTIONS, renderVisual } from './visuals.js';
import { creerCamera } from './capteurs.js';
import { darijaDuVisage, motEmotion } from './section-i18n-emotions.js';
import { ratingPanel } from './aba.js';
import { rateFromOutcome } from './auto-rating.js';
import { MIRROR_GOAL, mirrorTrial } from './ateliers-n3-logic.js';
import { atelierConsigneRow, startAtelierDemo } from './atelier-demo.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Quatre visages suffisent pour un premier atelier. La darija reste sous le français,
// comme dans les autres écrans bilingues de l'application.
// 11.07 (réponse 9) : le mot darija vient de section-i18n-emotions.js, le même que sur la page Émotions (« En colère » = مقلق).
export const MIRROR_FACES = [
  { id: 'content', fr: 'Content' },
  { id: 'triste', fr: 'Triste' },
  { id: 'colere', fr: 'En colère' },
  { id: 'calme', fr: 'Calme' },
];

const faceById = (id) => EMOTIONS.find((e) => e.id === id) || EMOTIONS[0];

// Notes adultes, en français et en darija : le bouton 🔊 les lit dans la langue de l'atelier.
// L S-11 (Lot S-bis) : mot neutre fixe « الطفل », sans prénom, pour garder l'accord des verbes.
const NOTE_ADULTE_FR = 'L’application ne reconnaît pas le visage et ne mesure rien dans la caméra. C’est l’enfant qui appuie sur « J’ai fait le visage ». Un appui = un essai D.1 noté. « Avec aide » compte comme une réussite aidée.';
const NOTE_ADULTE_DR = 'التطبيق ما كيعرفش الوجه وما كيقيس والو فالكاميرا. الطفل هو اللي كيدق على «درت الوجه». كل دقة = محاولة D.1 مسجلة. «بالمساعدة» كتحسب نجاح بالمساعدة.';
const NOTE_CAMERA_FR = 'La caméra ne sert qu’à montrer l’enfant en direct. Aucune photo, aucune vidéo n’est gardée ni envoyée.';
const NOTE_CAMERA_DR = 'الكاميرا غير كتبيّن الطفل مباشرة. ما كاين حتى تصويرة ولا فيديو كيتسجل ولا كيتصيفط.';

// Écrit l'incident au journal local, sans nom, sans image.
function noteIncident(code) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/atelier-miroir.js', sev: 'warn' });
}

export function mirrorWorkshop(ctx = {}) {
  const lang = ctx.lang || 'fr';
  const arabic = lang === 'ar' || lang === 'dr';
  const withAdultPanel = Boolean(ctx.parent);
  let current = MIRROR_FACES[0];
  const camera = creerCamera();
  let recorded = 0;

  // Lot AL (A15-37) : une seule source par visage, le mot écrit est le mot dit. Avant, l'enfant lisait « مقلق » et entendait
  // « مغضوب ». Darija : les mots enregistrés de la page Émotions. Accordés avec l'enfant si le parent a répondu (réponse 25). Autres langues : le mot des cartes, accordé aussi.
  const darija = (face) => darijaDuVisage(face.id, aSaVoix);
  const label = (face) => (lang === 'dr' ? darija(face) : (lang === 'fr' ? face.fr : motEmotion(faceById(face.id), lang)));
  const say = (text) => (arabic ? speak(text, { lang: 'ar' }) : speak(text));

  const video = h('video', { class: 'atelier-video', autoplay: true, playsinline: true, muted: true });
  const modelBox = h('div', { class: 'atelier-model' });
  const previewBox = h('div', { class: 'atelier-preview' },
    h('p', { class: 'note' }, 'Le miroir reste dans cet écran. Rien n’est gardé.'));
  const pills = h('div', { class: 'mirror-pills' });
  const message = h('p', { class: 'atelier-message', role: 'status', 'aria-live': 'polite' });
  const countNote = h('p', { class: 'note' }, '');

  // Le flux est fermé à la fermeture de l'écran et dès que l'onglet passe en arrière-plan.
  const stopCamera = () => {
    camera.fermer();
    if (!video.srcObject) return;
    video.srcObject = null;
    previewBox.replaceChildren(h('p', { class: 'note' }, 'Le miroir reste dans cet écran. Rien n’est gardé.'));
  };

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') stopCamera();
  };
  document.addEventListener('visibilitychange', onVisibility);
  if (typeof ctx.onCleanup === 'function') {
    ctx.onCleanup(() => {
      document.removeEventListener('visibilitychange', onVisibility);
      stopCamera();
    });
  }

  // Lot AL (A15-08) : une seule caméra, refermée même si l'enfant sort pendant que le téléphone la demande.
  const openCamera = async () => {
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      message.textContent = 'Pas de caméra ici. On peut faire le visage devant le dessin.';
      return;
    }
    try {
      const flux = await camera.ouvrir({ video: { facingMode: 'user' }, audio: false });
      if (!flux) return;
      video.srcObject = flux;
      previewBox.replaceChildren(video);
      message.textContent = '';
    } catch {
      noteIncident('caught_miroir_camera_refusee');
      message.textContent = 'La caméra ne s’ouvre pas. On fait le visage devant le dessin.';
    }
  };

  const showFace = (face) => {
    current = face;
    modelBox.replaceChildren(renderVisual({ vkey: faceById(face.id).vkey, label: label(face) }, { button: false }));
    pills.replaceChildren(...MIRROR_FACES.map((item) => h('button', {
      type: 'button',
      class: `atelier-pill${item.id === current.id ? ' on' : ''}`,
      'aria-pressed': String(item.id === current.id),
      onclick: () => { showFace(item); say(label(item)); },
    }, h('span', { class: 'atelier-pill-face', 'aria-hidden': 'true' }, renderVisual({ vkey: faceById(item.id).vkey, label: label(item) }, { button: false })),
    h('b', {}, label(item)),
    arabic ? null : h('small', { dir: 'rtl' }, darija(item)))));
  };

  // Un seul essai écrit par appui. L'adulte peut corriger ensuite avec son propre panneau.
  // Lot AL (A15-35) : les deux boutons attendent le visage suivant ; un double toucher notait un essai jamais fait.
  const boutons = [
    h('button', { type: 'button', class: 'btn primary atelier-big', onclick: () => record(false) }, '✔ J’ai fait le visage'),
    btn('👉 Avec aide', () => record(true), 'ghost'),
  ];
  const attendre = (value) => boutons.forEach((b) => { b.disabled = value; });
  const record = (helped) => {
    if (boutons[0].disabled) return;
    attendre(true);
    rateFromOutcome(MIRROR_GOAL, mirrorTrial(helped), {
      item: current.id,
      meta: { atelier: 'miroir', aide: helped ? 'adulte' : 'aucune' },
    }).then(() => {
      recorded += 1;
      countNote.textContent = `${recorded} essai(s) noté(s) depuis l’ouverture.`;
      message.textContent = helped ? 'Noté : fait avec l’adulte.' : 'Noté : fait tout seul.';
      const next = MIRROR_FACES[(MIRROR_FACES.indexOf(current) + 1) % MIRROR_FACES.length];
      showFace(next);
    }).catch(() => {
      noteIncident('caught_miroir_essai_non_ecrit');
      message.textContent = 'L’essai n’a pas pu être noté. On réessaie.';
    }).finally(() => attendre(false));
  };

  showFace(current);

  const root = h('div', { class: 'stack mirror-atelier' });

  // Lot N4 : la démonstration ne fait que montrer le visage modèle, une seule fois.
  // Elle ne démarre pas la caméra et n'écrit aucun essai.
  const demo = startAtelierDemo({ atelierId: 'miroir', target: modelBox, root });

  const adultBox = h('details', { class: 'atelier-adult' },
    h('summary', {}, 'Pour l’adulte'),
    atelierConsigneRow({ lang, fr: NOTE_ADULTE_FR, dr: NOTE_ADULTE_DR }),
    h('p', { class: 'note' }, 'Pour l’objectif D.1, seuls les essais notés par l’adulte comptent.'), // 11.07 (réponse 44) : écrit, pas lu
    atelierConsigneRow({ lang, fr: NOTE_CAMERA_FR, dr: NOTE_CAMERA_DR }),
    countNote,
    withAdultPanel ? ratingPanel(MIRROR_GOAL, { item: () => current.id, meta: { atelier: 'miroir', source: 'adulte' } }) : null);

  root.append(
    atelierConsigneRow({ id: 'miroir', lang, replay: () => demo.replay() }),
    pills,
    h('div', { class: 'mirror-stage' }, modelBox, previewBox),
    h('div', { class: 'mirror-actions' },
      btn('📷 Ouvrir le miroir', openCamera, 'ghost'), boutons),
    message,
    adultBox);

  return root;
}
