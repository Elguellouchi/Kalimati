// atelier-demo.js — Lot N4 : démonstration muette au premier lancement d'un atelier, et consigne adulte lue.
//
// Règle de base : la démonstration est une DÉCOUVERTE, pas une aide. Elle ne parle pas, n'écrit aucun essai
// et ne touche jamais à la cotation N1 : un essai terminé après la démonstration reste jugé sur les erreurs
// réelles et sur le vrai bouton « avec aide ».
//
// Une seule fois par atelier : l'infrastructure des jeux de widgets.js garde la mémoire
// (`hasSeenGameDemo` / `markGameDemoSeen`, clés « atelier:miroir », « atelier:syllabes », « atelier:ecriture »),
// persistée dans settings.lotADemosSeen. Aucune nouvelle table, aucune nouvelle clé de réglage.
//
// La démonstration dure ~2,5 s (DEMO_DURATION_MS), jamais bloquante : l'enfant peut toucher pendant.
// Mouvement réduit (préférence du téléphone ou classe html.motion-reduced) : surbrillance fixe, sans animation.
// Elle n'ouvre jamais la caméra : ce fichier ne demande aucun accès vidéo et ne touche à aucun flux.
//
// Dépendances : util.js, speech.js, widgets.js (mémoire des démos vues), error-log.js.
// API exportée : ATELIER_DEMO_KEYS, CONSIGNES, atelierConsigne, atelierConsigneRow, consigneListenButton,
//                replayDemoButton, startAtelierDemo.
// État partagé : aucun ici ; les démos vues vivent dans widgets.js et settings.lotADemosSeen.
// Journal erreurs : démonstration impossible, consigne non lue, relecture impossible.
// Tests : tools/test-lot-n4.mjs et tools/e2e/lot-n4.spec.mjs.
import { h } from './util.js';
import { speak } from '../speech.js';
import { DEMO_DURATION_MS, hasSeenGameDemo, markGameDemoSeen, isReducedMotion } from './widgets.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Clés de mémoire : un préfixe clair, pour ne jamais mélanger avec les jeux existants.
export const ATELIER_DEMO_KEYS = Object.freeze({
  miroir: 'atelier:miroir',
  syllabes: 'atelier:syllabes',
  ecriture: 'atelier:ecriture',
});

// Consignes courtes, concrètes, sans jargon et sans donnée personnelle.
// Chaque consigne existe en français et en darija (lettres arabes, lues avec une voix arabe).
export const CONSIGNES = Object.freeze({
  miroir: {
    fr: 'Choisis un visage, imite-le, puis touche le gros bouton.',
    dr: 'نختارو وجه، نقلدوه، ومن بعد ندقو على الزر الكبير.',
  },
  syllabes: {
    fr: 'Prends une syllabe et pose-la dans la bonne case, dans l’ordre du mot.',
    dr: 'ناخدو سيلاب ونحطوها فالمكان الصحيح، على ترتيب الكلمة.',
  },
  ecriture: {
    fr: 'Choisis une forme et trace lentement. La tolérance est large : le trait peut passer à côté.',
    dr: 'نختارو شكل ونرسموه بشوية. السماح واسع: الخط يقدر يعدي من الجناب.',
  },
});

function noteIncident(code) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/atelier-demo.js', sev: 'warn' });
}

// L'arabe et la darija se lisent avec une voix arabe ; tout le reste avec la voix française.
export const isArabicLang = (lang) => lang === 'ar' || lang === 'dr';

/**
 * Consigne d'un atelier dans la langue courante.
 * Renvoie toujours le français, la darija, et le texte à lire.
 */
export function atelierConsigne(id, lang = 'fr') {
  const entry = CONSIGNES[id] || CONSIGNES.miroir;
  const arabic = isArabicLang(lang);
  return { fr: entry.fr, dr: entry.dr, arabic, text: arabic ? entry.dr : entry.fr };
}

/** Bouton « 🔊 Écouter la consigne » : lit le texte donné, dans la langue de l'atelier. */
export function consigneListenButton({ text = '', lang = 'fr', ariaLabel = 'Écouter la consigne' } = {}) {
  const arabic = isArabicLang(lang);
  return h('button', {
    type: 'button',
    class: 'btn ghost tiny n4-consigne-listen',
    'aria-label': ariaLabel,
    onclick: () => {
      try {
        speak(String(text || ''), { lang: arabic ? 'ar' : 'fr' });
      } catch {
        noteIncident('caught_consigne_non_lue');
      }
    },
  }, '🔊 Écouter la consigne');
}

/** Bouton discret « ↻ Revoir la démonstration », utilisable au clavier. L'enfant le voit aussi : le toucher est sans danger. */
export function replayDemoButton(onReplay) {
  return h('button', {
    type: 'button',
    class: 'btn ghost tiny n4-demo-replay',
    'aria-label': 'Revoir la démonstration muette de l’atelier',
    onclick: () => {
      try { if (typeof onReplay === 'function') onReplay(); } catch { noteIncident('caught_demo_atelier_rejouee'); }
    },
  }, '↻ Revoir la démonstration');
}

/**
 * Bloc de consigne, écrit pour l'adulte et visible par tous : texte français, texte darija (droite à gauche),
 * bouton d'écoute et, si demandé, bouton « Revoir la démonstration ».
 * `fr` et `dr` permettent de passer un texte propre à l'atelier (notes du miroir).
 */
export function atelierConsigneRow({ id = null, lang = 'fr', fr = null, dr = null, replay = null } = {}) {
  const base = id ? atelierConsigne(id, lang) : { fr: '', dr: '', arabic: isArabicLang(lang), text: '' };
  const texteFr = fr || base.fr;
  const texteDr = dr || base.dr;
  const arabic = isArabicLang(lang);
  return h('div', { class: 'n4-consigne' },
    h('p', { class: 'note n4-consigne-fr' }, texteFr),
    texteDr ? h('p', { class: 'note n4-consigne-dr', dir: 'rtl', lang: 'ar' }, texteDr) : null,
    h('div', { class: 'row wrap n4-consigne-tools' },
      consigneListenButton({ text: arabic ? texteDr : texteFr, lang }),
      replay ? replayDemoButton(replay) : null));
}

/**
 * Démonstration muette d'un atelier : un anneau doux et un doigt désignent la zone à toucher.
 * - Lancée une seule fois (mémoire des démos de widgets.js), jamais si déjà vue.
 * - Sans son, sans essai, sans caméra, sans rien bloquer.
 * - `root` (facultatif) reçoit data-n4-demo="played" ou "seen", pour les tests et le journal technique.
 */
export function startAtelierDemo({ atelierId, target = null, root = null, durationMs = DEMO_DURATION_MS } = {}) {
  const key = ATELIER_DEMO_KEYS[atelierId] || null;
  let timer = 0;
  let hand = null;

  const stop = () => {
    if (timer) { clearTimeout(timer); timer = 0; }
    if (hand && hand.parentNode) hand.remove();
    hand = null;
    if (target && target.classList) target.classList.remove('n4-demo-target', 'n4-demo-static');
  };

  const play = () => {
    if (!key || !target || !target.classList) return false;
    try {
      stop();
      // Mouvement réduit : la surbrillance reste fixe, le doigt ne bouge pas.
      const staticMode = isReducedMotion();
      target.classList.add('n4-demo-target');
      target.classList.toggle('n4-demo-static', staticMode);
      hand = h('span', {
        class: `n4-demo-hand${staticMode ? ' n4-demo-hand-static' : ' n4-demo-hand-moving'}`,
        'aria-hidden': 'true',
      }, '👆');
      target.append(hand);
      timer = setTimeout(stop, Math.max(50, Number(durationMs) || DEMO_DURATION_MS));
      return true;
    } catch {
      noteIncident('caught_demo_atelier_non_affichee');
      return false;
    }
  };

  const seen = key ? hasSeenGameDemo(key) : false;
  let played = false;
  if (key && !seen) {
    played = play();
    if (played) markGameDemoSeen(key); // mémorisé dès qu'elle est montrée, même si l'écran se ferme vite ; pas avant (A11-50)
  }
  if (root && root.dataset) root.dataset.n4Demo = played ? 'played' : 'seen';

  // replay : l'adulte peut la revoir autant de fois qu'il veut (sans nouvelle écriture).
  return { played, replay: play, stop };
}
