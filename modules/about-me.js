// about-me.js — fiche « Sur moi » : le parent remplit, l'enfant montre.
// Lot L (L4.3) : texte et photo restent dans la base locale de l'enfant. Jamais dans le cloud,
// l'OBF, le lien de partage ni le QR. La sauvegarde ne l'emporte qu'avec les photos et les voix.
// Dépendances : db.js, util.js, speech.js, visuals.js, languages.js, lot-l-i18n.js, textes-enfant-monde.js, enregistrer.js, error-log.js.
// API exportée : FIELDS, aboutMeOpenButton, openAboutMeEditor, openAboutMeSheet, aboutMeToSave.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans le texte de la fiche.
// Tests : tools/test-lot-al-a20.mjs.
import * as db from '../db.js';
import { h, btn } from './util.js';
import { speak, stopSpeaking, COUPE } from '../speech.js';
import { renderVisual } from './visuals.js';
import { lotLText } from './lot-l-i18n.js';
import { isExtraLang } from './languages.js';
import { enLangue } from './textes-enfant-monde.js';
import { enregistrer } from './enregistrer.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { fermerAvecLeCadenas } from './cadenas-referme.js'; // Lot 1 (1.e)

const SETTING = 'aboutMe';

// Les champs de la fiche, dans l'ordre de la maquette. Une seule ligne de texte chacun.
export const FIELDS = [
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

const MODULE = 'modules/about-me.js';
const isPlain = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const cleanText = (value) => (typeof value === 'string' ? value.trim().slice(0, 300) : '');

const cleanValues = (raw) => {
  const values = {};
  for (const [key] of FIELDS) {
    const value = isPlain(raw) ? cleanText(raw[key]) : '';
    if (value) values[key] = value;
  }
  return values;
};

// Lot AL (A20-03) : une lecture ratée n'est jamais prise pour une fiche vide. Avant, l'éditeur s'ouvrait vide et la première
// lettre tapée remplaçait allergies, médicaments et personne à appeler. Une base qui ne répond pas compte comme ratée.
const READ_WAIT_MS = 6000;
async function readAboutMe() {
  let timer = 0;
  try {
    return cleanValues(await Promise.race([
      db.getSetting(SETTING),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('attente trop longue')), READ_WAIT_MS); }),
    ]));
  } catch (error) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_fiche_sur_moi_illisible', { module: MODULE, sev: 'warn' });
    throw error;
  } finally { clearTimeout(timer); }
}

// Ce qui est écrit : seulement les cases touchées par l'adulte, posées sur la fiche gardée à cet instant.
export function aboutMeToSave(kept, touched) {
  const next = isPlain(kept) ? { ...kept } : {};
  for (const [key] of FIELDS) {
    if (!(key in touched)) continue;
    const value = cleanText(touched[key]);
    if (value) next[key] = value; else delete next[key];
  }
  return next;
}
const saveAboutMe = (touched) => db.updateSetting(SETTING, (kept) => aboutMeToSave(kept, touched));

// (le fond ferme la fiche : voir mountOverlay)

function focusables(overlay) {
  return [...overlay.querySelectorAll('button, [href], input, textarea, select, [tabindex]:not([tabindex="-1"])')]
    .filter((el) => !el.disabled && el.getClientRects().length > 0);
}

// Échap ferme, Tab reste dans la fiche, et les écouteurs partent avec elle.
// `adulte` : la fenêtre où l'adulte écrit se ferme avec le cadenas ; la fiche lue avec l'enfant, elle, reste.
function mountOverlay(overlay, { trigger = null, beforeClose = null, adulte = false } = {}) {
  let sansCadenas = () => {};
  const close = () => {
    sansCadenas();
    if (beforeClose) beforeClose();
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
  if (adulte) sansCadenas = fermerAvecLeCadenas(close);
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
  // translate="no" : les mots du parent (prénom, allergies) restent comme il les a écrits, aussi en darija et en arabe (A19-04).
  return h('section', { class: 'about-me-row' }, h('h3', {}, label), h('p', { translate: 'no' }, value));
}

// Écran plein, gros textes, une section par carte, défilement vertical.
export function openAboutMeSheet(lang = 'fr') {
  const overlay = h('div', { class: 'about-me-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': lotLText('aboutMe', lang) });
  const sheet = h('div', { class: 'about-me-sheet' });
  let closeOverlay = () => overlay.remove();
  const close = btn(lotLText('close', lang), () => closeOverlay(), 'ghost about-me-close'); // Lot AD
  // Lot AL (A20-17, A20-19, A03-13) : chaque titre est dit dans la langue de l'écran, puis le texte du parent tel qu'il l'a écrit.
  // Avant, une seule voix lisait tout, un texte français n'était pas dit du tout en darija, et rien n'arrêtait la lecture.
  let shown = [];
  let reading = false;
  const read = btn(lotLText('readAloud', lang), async () => {
    if (reading) { stopSpeaking(); return; }
    reading = true;
    read.textContent = enLangue(lang, 'arreter', '⏹ Arrêter');
    try {
      for (const [title, value] of shown) {
        if (await speak(title, { rate: 0.85 }) === COUPE) return;
        if (await speak(value, { rate: 0.85, duParent: true, lang: isExtraLang(lang) && lang !== 'ar' ? lang : undefined }) === COUPE) return;
      }
    } finally {
      reading = false;
      read.textContent = lotLText('readAloud', lang);
    }
  }, 'primary');
  sheet.append(
    h('div', { class: 'row about-me-head' }, h('h2', {}, `📝 ${lotLText('aboutMe', lang)}`), close),
    h('div', { class: 'about-me-photo' }, renderVisual({ vkey: 'person:child', label: lotLText('aboutMe', lang) }, { button: false })),
    h('div', { class: 'about-me-scroll', 'aria-busy': 'true' }));
  overlay.append(sheet);
  const trigger = document.activeElement;
  closeOverlay = mountOverlay(overlay, { trigger, beforeClose: () => { if (reading) stopSpeaking(); } });
  close.focus();
  const scroll = sheet.querySelector('.about-me-scroll');
  const say = (key, fr) => scroll.replaceChildren(h('p', { class: 'note' }, enLangue(lang, key, fr)));
  readAboutMe().then((values) => {
    shown = FIELDS.filter(([key]) => values[key]).map(([key, label]) => [enLangue(lang, `fiche-${key}`, label), values[key]]);
    if (!shown.length) { say('ficheVide', 'La fiche est vide pour le moment. Un adulte peut la remplir dans Progrès ➜ « Sur moi ».'); return; }
    scroll.replaceChildren(...shown.map(([title, value]) => sheetRow(title, value)));
    sheet.querySelector('.about-me-head').append(read);
  }).catch(() => say('ficheIllisible', 'La fiche n’a pas pu être lue.')).finally(() => scroll.setAttribute('aria-busy', 'false'));
  return overlay;
}

// Éditeur réservé au mode parent (Progrès ➜ « Sur moi »).
let opening = false;
export async function openAboutMeEditor(lang = 'fr') {
  if (opening) return null; // deux touchers pendant la lecture n'ouvrent qu'une fenêtre
  opening = true;
  // Lecture ratée (déjà notée par readAboutMe) : la fenêtre s'ouvre sans aucune case, donc rien ne peut être effacé.
  const values = await readAboutMe().catch(() => null);
  opening = false;
  if (!document.body.classList.contains('parent')) return null; // 11.11 : cadenas refermé pendant la lecture
  const overlay = h('div', { class: 'about-me-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': lotLText('aboutMe', lang) });
  const trigger = document.activeElement;
  let closeOverlay = () => overlay.remove();
  const close = btn('Fermer', () => closeOverlay(), 'ghost');
  const head = h('div', { class: 'row about-me-head' }, h('h2', {}, `📝 ${lotLText('aboutMe', lang)}`), close);
  if (!values) {
    overlay.append(h('div', { class: 'about-me-editor' }, head,
      h('p', { class: 'note' }, 'La fiche n’a pas pu être lue. Rien n’est effacé. Fermez cette fenêtre, puis réessayez.')));
    closeOverlay = mountOverlay(overlay, { trigger, adulte: true });
    close.focus();
    return overlay;
  }
  const touched = {};
  const inputs = {};
  const saved = h('span', { class: 'note', role: 'status' });
  // Chaque lettre est gardée tout de suite. Un refus du téléphone se voit (A20-24), et le message s'efface dès que ça remarche.
  let refused = false;
  const persist = async (ok = '') => {
    const kept = await enregistrer(() => saveAboutMe(touched), { note: saved, ok, code: 'about_me', module: MODULE });
    if (kept && refused && !ok) saved.textContent = '';
    refused = !kept;
    return kept;
  };
  const fields = FIELDS.map(([key, label, example]) => {
    const input = h('input', { class: 'about-me-field', 'data-about': key, maxlength: 300, placeholder: example, value: values[key] || '' });
    input.addEventListener('input', () => { touched[key] = input.value; void persist(); });
    inputs[key] = input;
    return h('label', { class: 'field about-me-field-row' }, label, input);
  });
  const save = btn('Enregistrer', async () => { if (await persist('Enregistré ✅')) closeOverlay(); }, 'primary');
  // Lot AL (A20-18) : la fiche part dans la sauvegarde faite avec les photos et les voix. L'ancien texte disait le contraire.
  const panel = h('div', { class: 'about-me-editor' }, head,
    h('p', { class: 'note' }, 'Réservé à l’adulte. Cette fiche reste dans ce téléphone. Elle part seulement dans une sauvegarde faite avec les photos et les voix : gardez ce fichier en lieu sûr.'),
    h('div', { class: 'stack about-me-form' }, fields, h('div', { class: 'row' }, save, saved)));
  overlay.append(panel);
  closeOverlay = mountOverlay(overlay, { trigger, adulte: true });
  inputs.prenom?.focus();
  return overlay;
}
