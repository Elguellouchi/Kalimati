// about-me.js — fiche « Sur moi » : le parent remplit, l'enfant montre, rien ne sort du téléphone.
// Lot L (L4.3) : texte et photo restent dans la base locale de l'enfant. Jamais dans le cloud,
// l'OBF, le lien de partage ni le QR. La sauvegarde locale ne l'emporte qu'avec les photos.
// Dépendances : db.js, util.js, speech.js, visuals.js, lot-l-i18n.js, error-log.js.
// API exportée : aboutMeOpenButton, openAboutMeEditor, openAboutMeSheet, getAboutMe.
import * as db from '../db.js';
import { h, btn } from './util.js';
import { speak } from '../speech.js';
import { renderVisual } from './visuals.js';
import { lotLText } from './lot-l-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const SETTING = 'aboutMe';

// Les champs de la fiche, dans l'ordre de la maquette. Une seule ligne de texte chacun.
const FIELDS = [
  ['prenom', 'Prénom', 'Ex. : Sami'],
  ['age', 'Âge', 'Ex. : 7 ans'],
  ['oui', 'Mon oui', 'Ex. : oui (pouce en haut)'],
  ['non', 'Mon non', 'Ex. : non (main à plat)'],
  ['aime', 'J’aime', 'Ex. : j’aime les bulles'],
  ['aimePas', 'Je n’aime pas / me fait peur', 'Ex. : le bruit du sèche-mains'],
  ['calme', 'Pour m’aider à me calmer', 'Ex. : un câlin'],
  ['besoins', 'Mes besoins (allergies, médicaments, toilettes…)', 'Ex. : boire souvent'],
  ['appeler', 'Qui appeler', 'Ex. : Maman'],
];

const isArabic = (lang) => lang === 'dr' || lang === 'ar';
const voiceLang = (lang) => (isArabic(lang) ? 'ar' : lang);

const cleanValues = (raw) => {
  const values = {};
  for (const [key] of FIELDS) {
    const value = raw && typeof raw[key] === 'string' ? raw[key].trim().slice(0, 300) : '';
    if (value) values[key] = value;
  }
  return values;
};

export async function getAboutMe() {
  try {
    return cleanValues(await db.getSetting(SETTING));
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_fiche_sur_moi_illisible', { module: 'modules/about-me.js', sev: 'warn' });
    return {};
  }
}

async function saveAboutMe(values) {
  const clean = cleanValues(values);
  await db.setSetting(SETTING, clean);
  return clean;
}

// (le fond ferme la fiche : voir mountOverlay)

function focusables(overlay) {
  return [...overlay.querySelectorAll('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.disabled && el.getClientRects().length > 0);
}

// Échap ferme, Tab reste dans la fiche, et les écouteurs partent avec elle.
function mountOverlay(overlay, { trigger = null } = {}) {
  const close = () => {
    document.removeEventListener('keydown', onKey);
    overlay.remove();
    if (trigger && typeof trigger.focus === 'function') {
      try { trigger.focus(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_le_focus_peut_echouer', { module: 'modules/about-me.js', sev: 'warn' }); }
    }
  };
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (e.key !== 'Tab') return;
    const list = focusables(overlay);
    if (!list.length) return;
    const first = list[0];
    const last = list[list.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  document.addEventListener('keydown', onKey);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });
  document.body.append(overlay);
  return close;
}

// Bouton « Sur moi » de l'espace Émotions (visible par l'enfant : il montre sa fiche).
export function aboutMeOpenButton(lang = 'fr') {
  return h('button', {
    type: 'button',
    class: 'btn ghost about-me-open',
    onclick: () => openAboutMeSheet(lang),
  }, h('span', { 'aria-hidden': 'true' }, '📝'), ' ', lotLText('aboutMe', lang));
}

function sheetRow(label, value) {
  return h('section', { class: 'about-me-row' }, h('h3', {}, label), h('p', { translate: 'no' }, value)); // Lot AL (A19-04) : les mots du parent restent les siens
}

// Écran plein, gros textes, une section par carte, défilement vertical.
export function openAboutMeSheet(lang = 'fr') {
  const overlay = h('div', { class: 'about-me-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': lotLText('aboutMe', lang) });
  const sheet = h('div', { class: 'about-me-sheet' });
  let closeOverlay = () => overlay.remove();
  const close = btn(lotLText('close', lang), () => closeOverlay(), 'ghost about-me-close'); // Lot AD
  const read = btn(lotLText('readAloud', lang), () => {
    const text = [...sheet.querySelectorAll('.about-me-row')].map((row) => `${row.querySelector('h3').textContent}. ${row.querySelector('p').textContent}`).join(' ');
    speak(text, { lang: voiceLang(lang), rate: 0.85 });
  }, 'primary');
  sheet.append(
    h('div', { class: 'row about-me-head' }, h('h2', {}, `📝 ${lotLText('aboutMe', lang)}`), close),
    h('div', { class: 'about-me-photo' }, renderVisual({ vkey: 'person:child', label: lotLText('aboutMe', lang) }, { button: false })),
    h('div', { class: 'about-me-scroll', 'aria-busy': 'true' }));
  overlay.append(sheet);
  const trigger = document.activeElement;
  closeOverlay = mountOverlay(overlay, { trigger });
  close.focus();
  getAboutMe().then((values) => {
    const scroll = sheet.querySelector('.about-me-scroll');
    const rows = FIELDS.filter(([key]) => values[key]).map(([key, label]) => sheetRow(label, values[key]));
    scroll.setAttribute('aria-busy', 'false');
    if (!rows.length) {
      scroll.replaceChildren(h('p', { class: 'note' }, 'La fiche est vide pour le moment. Un adulte peut la remplir dans Progrès ➜ « Sur moi ».'));
    } else {
      scroll.replaceChildren(...rows);
    }
    sheet.querySelector('.about-me-head').append(read);
  }).catch(() => {
    sheet.querySelector('.about-me-scroll').replaceChildren(h('p', { class: 'note' }, 'La fiche n’a pas pu être lue.'));
  });
  return overlay;
}

// Éditeur réservé au mode parent (Progrès ➜ « Sur moi »).
export async function openAboutMeEditor(lang = 'fr') {
  const values = await getAboutMe();
  const overlay = h('div', { class: 'about-me-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': lotLText('aboutMe', lang) });
  const draft = { ...values };
  const inputs = {};
  let saving = Promise.resolve();
  const persist = () => { saving = saveAboutMe(draft).catch(() => {}); return saving; };
  const fields = FIELDS.map(([key, label, example]) => {
    const input = h('input', { class: 'about-me-field', 'data-about': key, maxlength: 300, placeholder: example, value: draft[key] || '' });
    input.addEventListener('input', () => { draft[key] = input.value; void persist(); });
    inputs[key] = input;
    return h('label', { class: 'field about-me-field-row' }, label, input);
  });
  const saved = h('span', { class: 'note' });
  let closeOverlay = () => overlay.remove();
  const save = btn('Enregistrer', async () => {
    await saveAboutMe(draft);
    saved.textContent = 'Enregistré ✅';
    closeOverlay();
  }, 'primary');
  const close = btn('Fermer', () => closeOverlay(), 'ghost');
  const panel = h('div', { class: 'about-me-editor' },
    h('div', { class: 'row about-me-head' }, h('h2', {}, `📝 ${lotLText('aboutMe', lang)}`), close),
    h('p', { class: 'note' }, 'Réservé à l’adulte. Cette fiche reste dans ce téléphone : elle n’est jamais envoyée ni partagée.'),
    h('div', { class: 'stack about-me-form' }, fields, h('div', { class: 'row' }, save, saved)));
  overlay.append(panel);
  const trigger = document.activeElement;
  closeOverlay = mountOverlay(overlay, { trigger });
  inputs.prenom?.focus();
  return overlay;
}
