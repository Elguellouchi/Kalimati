// calm.js — Coin calme toujours accessible : respiration, compter, bulles et demande de pause.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, speech.js, visuals.js, media.js, friends.js, error-log.js, calm-sounds.js, accord-enfant.js, section-i18n-emotions.js.
// API exportée : closeCalm, openCalm.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a15.mjs et les e2e généraux.
// v7.1 : coin calme, toujours accessible (bouton 🌈 en haut). Inspiré des meilleurs outils d'autorégulation :
// respiration guidée lente, compter, éclater des bulles (sans limite depuis la v9.5), dire ce que je ressens, demander une pause.
import { h, btn } from './util.js';
import { speak, stopSpeaking, arabicVoiceLikely } from '../speech.js';
import { renderVisual, EMOTIONS } from './visuals.js';
import { playBeep, playClap } from '../media.js';
import { friendCompanionBanner, unlockFriendSticker } from './friends.js';
import { accordFrancais } from './accord-enfant.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { profile, saveProfile } from './aba.js';
import { childGenderKnown, getChildGender } from './morphology.js';
import { attendreSilence } from './file-voix.js';
import { lotLText, moinsDeChoses } from './lot-l-i18n.js';
import { calmSoundsSupported, calmSoundKind, startCalmSound, stopCalmSound, setCalmVolume, getCalmVolume } from './calm-sounds.js';
import { texteCalme, motEmotion, phraseEmotion, traduitIci } from './section-i18n-emotions.js';

const BREATH_SECONDS = 4;
const FEELINGS = ['content', 'triste', 'colere', 'peur', 'fatigue', 'mal'];
// Phrases accordées : [garçon français, garçon arabe, fille française, fille arabe].
const FEELING_SAY = { content: ['Je suis content', 'أنا فرحان', 'Je suis contente', 'أنا فرحانة'], triste: ['Je suis triste', 'أنا حزين', 'Je suis triste', 'أنا حزينة'], colere: ['Je suis en colère', 'أنا مقلق', 'Je suis en colère', 'أنا مقلقة'], peur: ['J’ai peur', 'خايف', 'J’ai peur', 'خايفة'], fatigue: ['Je suis fatigué', 'أنا عيان', 'Je suis fatiguée', 'أنا عيانة'], mal: ['J’ai mal', 'كيضرني'] };
const NEEDS = [['⏸️', 'Je veux une pause', 'بغيت نرتاح'], ['🤗', 'Je veux un câlin', 'بغيت تعنيقة'], ['🎧', 'Je veux mon casque', 'بغيت الكاسك'], ['💧', 'Je veux de l’eau', 'بغيت الما']];

// v9.5 : plus de limite. Respirer, compter et éclater des bulles continuent tant qu'il faut, avec des images qui changent.
// L'adulte (ou l'enfant) arrête avec « 😌 Je suis calme ». Sons très doux, mouvements lents.
const BREATH_THEMES = [
  ['🌸', 'Je sens la fleur', 'Je souffle doucement'],
  ['🫧', 'J’inspire', 'Je souffle la bulle'],
  ['🎈', 'J’inspire', 'Je gonfle le ballon'],
  ['🕯️', 'J’inspire', 'Je souffle la bougie'],
  ['🌬️', 'J’inspire', 'Je souffle comme le vent'],
];
const COUNT_THEMES = [['⭐', 'étoiles'], ['🫧', 'bulles'], ['🐟', 'poissons'], ['🌸', 'fleurs'], ['💖', 'cœurs'], ['🎈', 'ballons'], ['🐞', 'coccinelles'], ['🦋', 'papillons'], ['🍓', 'fraises'], ['🌙', 'lunes']];
const ROUND = 10;
const BUBBLES = ['🫧', '🫧', '🫧', '🐠', '⭐', '🌸', '💜', '🦋'];
const MAX_BUBBLES = 7;

let overlay = null;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// Lot AL (A15-55) : en anglais, espagnol… la phrase traduite, avec la voix de cette langue ; sans traduction, français et voix française.
const say = (fr, ar, lang) => {
  const autre = texteCalme(fr, lang);
  if (autre !== fr) return speak(autre, { lang: lang === 'dr' ? 'ar' : lang, rate: 0.75 });
  return lang === 'dr' && ar && arabicVoiceLikely() ? speak(ar, { lang: 'ar', rate: 0.75 }) : speak(fr, { rate: 0.75 });
};

function calmDone(text, lang) {
  text.textContent = texteCalme('Bravo, je suis calme 🌈', lang);
  try { playClap(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_telephone_sans_son_le_coin_calme_reste_u', { module: 'modules/calm.js', sev: 'warn' }); }
  say('Bravo, je suis calme', getChildGender() === 'boy' ? 'برافو، أنا هادي' : 'برافو، أنا هادية', lang);
  // Lot 10 (L10-03) : « 😌 Je suis calme » ferme le coin calme après un court merci.
  if (doneTimer) clearTimeout(doneTimer);
  // Lot AG : la fermeture coupait la phrase ; elle attend sa fin (2,5 s au plus).
  const opened = overlay;
  doneTimer = setTimeout(async () => { doneTimer = 0; await attendreSilence(2500); if (overlay && overlay === opened) closeCalm(); }, 900);
}

function breathing(lang) {
  const T = (fr, vars) => texteCalme(fr, lang, vars);
  // Lot I (E12) : le texte de respiration vit DANS le cercle. L'emoji de décor est une
  // pastille à part : avant, « circle.textContent = emoji » effaçait le texte à chaque souffle.
  const glow = h('span', { class: 'calm-glow', 'aria-hidden': 'true' }, '🌸');
  const circle = h('div', { class: 'calm-circle' }, glow);
  const text = h('p', { class: 'calm-text' }, T('Je respire'));
  const count = h('p', { class: 'note' }, T('{n} secondes', { n: BREATH_SECONDS }));
  let token = 0;
  const run = async () => {
    // Lot I (E12) : la respiration devient un écran calme plein, sans les autres blocs.
    overlay?.classList.add('calm-focus');
    // Le texte de respiration passe à l'intérieur du grand cercle, comme sur la maquette.
    if (!circle.contains(text)) circle.append(text, count);
    const me = ++token;
    // Lot AL (A15-53) : la respiration s'arrête avec SA fenêtre. Fermé puis rouvert en moins de 4 s, elle repartait toute seule.
    const mien = overlay;
    const encore = () => overlay && overlay === mien && me === token;
    for (let i = 0; encore(); i += 1) {
      const [emoji, inhale, exhale] = BREATH_THEMES[Math.floor(i / 3) % BREATH_THEMES.length];
      glow.textContent = emoji;
      // Le cercle grandit et diminue ; le titre reste stable, comme sur la maquette E12.
      circle.classList.add('in'); say(inhale, 'نتنفس', lang);
      await wait(BREATH_SECONDS * 1000);
      if (!encore()) break;
      circle.classList.remove('in'); say(exhale, 'نخرج النفس', lang);
      await wait(BREATH_SECONDS * 1000);
    }
    if (me === token) circle.classList.remove('in');
  };
  const arreter = () => { token += 1; circle.classList.remove('in'); };
  const stop = () => { arreter(); calmDone(text, lang); };
  circle.onclick = () => { if (!circle.classList.contains('in')) run(); };
  const leaveFocus = (selector) => {
    // Lot AL (A15-54) : l'enfant fait autre chose, la voix de la respiration se tait.
    arreter();
    stopSpeaking();
    overlay?.classList.remove('calm-focus');
    overlay?.querySelector(selector)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };
  return h('section', { class: 'calm-block calm-breath' }, h('h3', {}, T('🫁 Respirer (autant qu’il faut)')), circle, text, count,
    h('p', { class: 'calm-focus-note' }, T('Tu peux rester ici aussi longtemps que tu veux. Rien ne presse.')),
    h('div', { class: 'row center' }, btn(T('▶ Commencer'), run, 'primary'), btn(T('😌 Je suis calme'), stop, 'ghost')),
    h('div', { class: 'calm-focus-actions' },
      btn(T('Compter'), () => leaveFocus('.calm-count'), 'ghost'),
      btn(T('Bulles'), () => leaveFocus('.calm-bubbles'), 'ghost'),
      btn(T('Demander une pause'), () => leaveFocus('.calm-feel'), 'ghost')));
}

function counting(lang) {
  const T = (fr, vars) => texteCalme(fr, lang, vars);
  let total = 0;
  let round = 0;
  const grid = h('div', { class: 'calm-stars' });
  const title = h('p', { class: 'note' });
  const total$ = h('p', { class: 'calm-text' }, T('Touche, je compte avec toi'));
  let left = ROUND;
  const tapStar = (item) => {
    if (item.classList.contains('on')) return;
    total += 1; left -= 1;
    item.classList.add('on'); item.textContent = String(total);
    speak(String(total), { rate: 0.7 });
    total$.textContent = T('J’ai compté jusqu’à {n}', { n: total });
    if (left === 0) { round += 1; setTimeout(() => { if (grid.isConnected) { playBeep(); draw(); } }, 1300); }
  };
  function draw() {
    const [emoji, name] = COUNT_THEMES[round % COUNT_THEMES.length];
    title.textContent = T('Touche les {x}, une par une, doucement.', { x: T(name) });
    left = ROUND;
    grid.replaceChildren(...Array.from({ length: ROUND }, () => {
      const item = h('button', { type: 'button', class: 'calm-star' }, emoji);
      item.onclick = () => tapStar(item);
      return item;
    }));
  }
  draw();
  const done = () => { calmDone(total$, lang); total = 0; round = 0; setTimeout(() => { if (grid.isConnected) { draw(); total$.textContent = T('Touche, je compte avec toi'); } }, 2500); };
  return h('section', { class: 'calm-block calm-count' }, h('h3', {}, T('🔢 Compter avec moi (sans fin)')), title, grid, total$, btn(T('😌 Je suis calme'), done, 'ghost'));
}

function bubbles(lang) {
  const T = (fr, vars) => texteCalme(fr, lang, vars);
  const field = h('div', { class: 'calm-field', 'aria-label': T('Bulles à éclater') });
  const score = h('p', { class: 'calm-text' }, T('Éclate les bulles doucement'));
  let popped = 0;
  let timer = null;
  const add = () => {
    if (!overlay || !field.isConnected) { clearInterval(timer); timer = null; return; }
    if (field.childElementCount >= MAX_BUBBLES) return;
    const size = 54 + Math.round(Math.random() * 30);
    // Lot K (K2) : le thème Doux coupe toutes les animations. Une bulle qui n'existe que par
    // `calm-float` restait donc sous le cadre. `--bubble-top` lui donne une place réelle dans
    // le cadre ; elle ne sert que quand l'animation est coupée (Doux ou mouvement réduit).
    // K2 : `left` est borné pour que la bulle reste entière dans le cadre, même quand elle
    // est large (jusqu'à 84 px) : 5–80 % pouvait dépasser le bord droit de 390 px.
    const left = `clamp(4px, ${5 + Math.random() * 75}%, calc(100% - ${size + 4}px))`;
    const bubble = h('button', { type: 'button', class: 'calm-bubble', style: { left, '--bubble-top': `${8 + Math.random() * 52}%`, width: `${size}px`, height: `${size}px`, animationDuration: `${9 + Math.random() * 5}s` },
      onclick: () => {
        if (bubble.classList.contains('pop')) return; // Lot AL (A15-56) : une bulle compte une fois
        popped += 1; playBeep(); bubble.classList.add('pop');
        score.textContent = traduitIci(lang) ? T('{n} bulles éclatées 🫧', { n: popped }) : `${popped} bulle${popped > 1 ? 's' : ''} éclatée${popped > 1 ? 's' : ''} 🫧`;
        if (popped % 20 === 0) say('Bravo, continue doucement', 'برافو، بشوية', lang);
        setTimeout(() => bubble.remove(), 250);
      } }, BUBBLES[Math.floor(Math.random() * BUBBLES.length)]);
    bubble.addEventListener('animationend', (e) => { if (e.animationName === 'calm-float') bubble.remove(); });
    field.append(bubble);
  };
  const start = () => { if (!timer) { add(); timer = setInterval(tickBubbles, 1100); } };
  const tickBubbles = () => { if (!field.isConnected) { clearInterval(timer); timer = null; return; } add(); };
  const done = () => { clearInterval(timer); timer = null; field.replaceChildren(); calmDone(score, lang); popped = 0; };
  setTimeout(start, 400);
  return h('section', { class: 'calm-block calm-bubbles' }, h('h3', {}, T('🫧 Bulles à éclater')), field, score,
    h('div', { class: 'row center' }, btn(T('▶ Encore des bulles'), () => { start(); add(); }, 'primary'), btn(T('😌 Je suis calme'), done, 'ghost')));
}

function feelings(lang) {
  const list = EMOTIONS.filter((e) => FEELINGS.includes(e.id));
  const ailleurs = traduitIci(lang);
  const dire = (e) => {
    const f = FEELING_SAY[e.id]; const g = getChildGender() === 'boy' || f.length < 4 ? 0 : 2;
    if (!ailleurs) return say(f[g], f[g + 1], lang);
    return speak(phraseEmotion(e.id, null, lang) || lotLText('pain', lang), { lang, rate: 0.75 });
  };
  // 11.07 (réponse 25) : le mot écrit suit l'enfant, comme la phrase dite. Sans réponse du parent, le mot d'avant.
  const mot = (e) => (ailleurs || (childGenderKnown() && ['dr', 'ar'].includes(lang)) ? motEmotion(e, lang) : accordFrancais(e.fr));
  return h('section', { class: 'calm-block calm-feel' }, h('h3', {}, ailleurs ? `💬 ${lotLText('feelTitle', lang)}…` : '💬 Je me sens…'),
    h('div', { class: 'choices', style: { '--cols': 3 } }, list.map((e) => h('button', { type: 'button', class: 'choice', onclick: () => dire(e) },
      renderVisual({ vkey: e.vkey }, { button: false }), h('span', { class: 'label' }, mot(e))))),
    h('div', { class: 'choices', style: { '--cols': 2 } }, NEEDS.map(([emoji, fr, ar]) => h('button', { type: 'button', class: 'choice', onclick: () => say(fr, ar, lang) },
      h('span', { class: 'emoji' }, emoji), h('span', { class: 'label' }, texteCalme(fr, lang))))));
}

// Lot L (L5.1) : sons doux fabriqués par l'appli. Aucun fichier, aucune licence.
// La rangée disparaît d'elle-même quand Web Audio n'existe pas.
function sounds(lang) {
  if (!calmSoundsSupported()) return null;
  const state = h('p', { class: 'note calm-sound-state', 'aria-live': 'polite' }, lotLText('silence', lang));
  const choose = async (kind) => { await startCalmSound(kind); montrer(); };
  const slider = h('input', {
    type: 'range', min: '0', max: '100', step: '5',
    value: String(Math.round(getCalmVolume() * 100)),
    class: 'calm-volume', 'aria-label': texteCalme('Volume des sons', lang),
    oninput: () => setCalmVolume(Number(slider.value) / 100),
  });
  const stop = () => { stopCalmSound(); montrer(); };
  // Lot AE : le bouton rempli est le son choisi (avant, Pluie et Mer semblaient toujours actifs).
  const buttons = {
    rain: btn(`🌧️ ${lotLText('rain', lang)}`, () => choose('rain'), 'ghost'),
    sea: btn(`🌊 ${lotLText('sea', lang)}`, () => choose('sea'), 'ghost'),
    silence: btn(`🤫 ${lotLText('silence', lang)}`, stop, 'ghost'),
  };
  function mark(kind) {
    Object.entries(buttons).forEach(([id, el]) => {
      el.classList.toggle('primary', id === kind);
      el.classList.toggle('ghost', id !== kind);
      el.setAttribute('aria-pressed', String(id === kind));
    });
  }
  // Lot AL (A15-52, A15-57) : l'écran montre le son qui joue vraiment, aussi au retour d'un verrouillage du téléphone.
  function montrer() {
    const kind = calmSoundKind() || 'silence';
    state.textContent = lotLText(kind, lang);
    mark(kind);
  }
  montrer();
  auRetour = montrer;
  return h('section', { class: 'calm-block calm-sounds' },
    h('h3', {}, `🎵 ${lotLText('sounds', lang)}`),
    h('div', { class: 'row center calm-sounds-row' },
      ...Object.values(buttons)),
    h('div', { class: 'calm-volume-row' }, slider, state));
}

// Lot L (L5.2) : le mode « moins de choses à l'écran », activable ici et dans Progrès.
function calmModeRow(lang) {
  const box = h('input', { type: 'checkbox', class: 'calm-mode-toggle' });
  box.checked = Boolean(profile.calmMode);
  const texte = h('span', {});
  const ecrire = () => { texte.textContent = `🌿 ${moinsDeChoses(box.checked, lang)}`; };
  ecrire();
  box.onchange = async () => {
    ecrire(); // 11.07 (réponse 13) : en darija, la phrase change quand c'est allumé
    try { await saveProfile({ calmMode: box.checked }); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_reglage_calme_non_garde', { module: 'modules/calm.js', sev: 'warn' }); }
  };
  return h('label', { class: 'row calm-mode-row' }, box, texte);
}

// === [DEBUT MODIF v10.5 : 4.22 · F08 & 4.42 · A12 — Jmimla la chamelle après 30 s, aria-modal, touche Échap et restauration du focus] ===
let jmimlaTimer = 0;
let calmTriggerEl = null;
let doneTimer = 0;
let auRetour = null; // Lot AL (A15-57) : remet les boutons Pluie / Mer d'accord avec le son, quand le téléphone est déverrouillé
function onCalmVisible() { if (overlay && auRetour) auRetour(); }

// Lot 10 (L10-03) : Échap ferme, Tab reste dans le coin calme, le focus revient au 🌈.
function calmFocusables() {
  if (!overlay) return [];
  return [...overlay.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.disabled && el.getClientRects().length > 0);
}

function onCalmKeyDown(e) {
  if (e.key === 'Escape') {
    e.preventDefault();
    closeCalm();
    return;
  }
  if (e.key !== 'Tab' || !overlay) return;
  const list = calmFocusables();
  if (list.length === 0) return;
  const first = list[0];
  const last = list[list.length - 1];
  if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
  else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
}

export function closeCalm() {
  stopSpeaking();
  stopCalmSound(); // Lot L (L5.1) : fermer le coin calme coupe le son de pluie ou de mer.
  if (jmimlaTimer) { clearTimeout(jmimlaTimer); jmimlaTimer = 0; }
  if (doneTimer) { clearTimeout(doneTimer); doneTimer = 0; }
  document.removeEventListener('keydown', onCalmKeyDown);
  document.removeEventListener('visibilitychange', onCalmVisible);
  auRetour = null;
  if (overlay) { overlay.remove(); overlay = null; }
  if (calmTriggerEl && typeof calmTriggerEl.focus === 'function') {
    try { calmTriggerEl.focus(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_le_focus_peut_echouer_sans_consequence', { module: 'modules/calm.js', sev: 'warn' }); }
  }
  calmTriggerEl = null;
}

export function openCalm(lang = 'fr') {
  closeCalm();
  calmTriggerEl = document.getElementById('calm') || document.activeElement;
  jmimlaTimer = setTimeout(() => {
    jmimlaTimer = 0;
    if (overlay) unlockFriendSticker('jmimla').catch(() => {});
  }, 30000);
  const closeBtn = btn(lotLText('close', lang), closeCalm, 'ghost calm-close'); // Lot AD : jamais « Fermer » en darija
  overlay = h('div', { class: 'calm-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': texteCalme('Mon coin calme', lang) },
    h('div', { class: 'calm-panel' },
      h('div', { class: 'row calm-head' }, h('h2', {}, texteCalme('🌈 Mon coin calme', lang)), closeBtn),
      friendCompanionBanner('calm', { lang }),
      calmModeRow(lang),
      sounds(lang),
      breathing(lang), bubbles(lang), counting(lang), feelings(lang)));
  document.addEventListener('keydown', onCalmKeyDown);
  document.addEventListener('visibilitychange', onCalmVisible);
  // Lot 10 (L10-03) : un appui à côté du panneau ferme aussi le coin calme.
  overlay.addEventListener('click', (e) => { if (e.target === overlay) closeCalm(); });
  document.body.append(overlay);
  closeBtn.focus();
  say('Je me calme. On respire ensemble.', 'نهدن. نتنفسو جميع.', lang);
}
// === [FIN MODIF v10.5 : 4.22 · F08 & 4.42 · A12] ===
