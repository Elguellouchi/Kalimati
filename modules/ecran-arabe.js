// ecran-arabe.js — Lot AE (v10.99) : applique texte-arabe.js à tout ce qui s'affiche, en darija et en arabe.
// Dépendances : texte-arabe.js, word-lang.js, languages.js (écriture de la darija).
// API exportée : wantsArabic, syncArabicScreen, arabicScreenReady, arabicText, sansHomonymes.
// État partagé : un seul observateur de la page ; le texte d'origine de chaque morceau est gardé pour revenir en arrière.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ae.mjs (moteur), e2e « pas de français en darija ».
// Un élément marqué translate="no" est laissé tel quel : lettres et syllabes qui SONT l'exercice, texte tapé par le parent.
import { loadArabicTexts, toArabic, arabicTextsReady, hasFrench } from './texte-arabe.js';
import { brancherTableArabe } from './locales.js';
import { getDarijaScript } from './languages.js';
import { darijaOf } from './word-lang.js';

const ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];
const SKIP = 'script,style,textarea,[contenteditable="true"],[translate="no"]';
let current = 'fr';
let observer = null;
const texts = new WeakMap(); // nœud → { from, to }
const attrs = new WeakMap(); // élément → { nom: { from, to } }

// Darija en lettres arabes et arabe : tout passe en arabe. Darija en lettres latines : rien ne change.
export const wantsArabic = (lang) => lang === 'ar' || (lang === 'dr' && getDarijaScript() !== 'latin');

// Texte pour la langue en cours : utile à la voix, qui ne lit pas l'écran.
export const arabicText = (text, lang = current) => (wantsArabic(lang) ? toArabic(text, lang) : text);
// Lot AL (A18-23) : cardWord (languages.js) sait ainsi si un mot de carte a sa traduction ici ; sinon l'écran montre le mot arabe de la carte.
brancherTableArabe((fr) => arabicTextsReady() && hasFrench(toArabic(fr, 'ar')));
// Deux mots français peuvent n'en faire qu'un (balle et ballon : كورة). Dans un même jeu, l'enfant aurait
// deux bonnes réponses : on n'en garde qu'un.
export function sansHomonymes(list, lang = current) {
  if (!wantsArabic(lang)) return list;
  const seen = new Set();
  return list.filter((c) => {
    const name = (lang === 'dr' && darijaOf(c.fr, c.id)?.ar) || arabicText(c.fr, lang);
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });
}

const skipped = (el) => !el || Boolean(el.closest && el.closest(SKIP));

function paintText(node) {
  const value = node.nodeValue;
  if (!value || !/[A-Za-z\u00C0-\u024F]{2}/.test(value)) return;
  const known = texts.get(node);
  if (known && known.to === value) return;
  const parent = node.parentElement;
  if (skipped(parent)) return;
  const to = toArabic(value, current);
  if (to === value) return;
  // Une option sans « value » vaut son texte : on garde la valeur d'origine pour le code qui la relit.
  if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.setAttribute('value', parent.text);
  texts.set(node, { from: value, to });
  node.nodeValue = to;
}

function paintAttrs(el) {
  for (const name of ATTRS) {
    const value = el.getAttribute(name);
    if (!value) continue;
    const kept = attrs.get(el) || {};
    if (kept[name] && kept[name].to === value) continue;
    if (el.closest('[translate="no"]')) continue;
    const to = toArabic(value, current);
    if (to === value) continue;
    kept[name] = { from: value, to };
    attrs.set(el, kept);
    el.setAttribute(name, to);
  }
}

function walk(root, onText, onElement) {
  if (root.nodeType === 3) { onText(root); return; }
  if (root.nodeType !== 1) return;
  onElement(root);
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  const found = [];
  while (walker.nextNode()) found.push(walker.currentNode);
  for (const node of found) { if (node.nodeType === 3) onText(node); else onElement(node); }
}

function onMutations(records) {
  for (const record of records) {
    if (record.type === 'childList') record.addedNodes.forEach((node) => { if (node.isConnected) walk(node, paintText, paintAttrs); });
    else if (record.type === 'characterData') paintText(record.target);
    else paintAttrs(record.target);
  }
}

function restore() {
  walk(document.body, (node) => {
    const known = texts.get(node);
    if (known && known.to === node.nodeValue) node.nodeValue = known.from;
    texts.delete(node);
  }, (el) => {
    const kept = attrs.get(el);
    if (!kept) return;
    for (const [name, { from, to }] of Object.entries(kept)) if (el.getAttribute(name) === to) el.setAttribute(name, from);
    attrs.delete(el);
  });
}

function stop() {
  if (!observer) return;
  observer.disconnect();
  observer = null;
  restore();
}

function start(lang) {
  stop();
  current = lang;
  walk(document.body, paintText, paintAttrs);
  observer = new MutationObserver(onMutations);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

let wanted = 'fr';
// À appeler à chaque changement de langue ou d'écriture. Ne bloque jamais l'écran.
export function syncArabicScreen(lang) {
  wanted = lang || 'fr';
  if (typeof document === 'undefined' || !document.body) return Promise.resolve(false);
  if (!wantsArabic(wanted)) { stop(); current = wanted; return Promise.resolve(false); }
  if (arabicTextsReady()) { if (current !== wanted || !observer) start(wanted); return Promise.resolve(true); }
  current = wanted;
  return loadArabicTexts().then((ok) => {
    if (!ok || !wantsArabic(wanted)) return false;
    start(wanted);
    return true;
  });
}

// Avant le premier écran : attend les textes, mais jamais plus de « ms ».
export const arabicScreenReady = (lang, ms = 1500) => (wantsArabic(lang)
  ? Promise.race([syncArabicScreen(lang), new Promise((resolve) => { setTimeout(() => resolve(false), ms); })])
  : syncArabicScreen(lang));

// Fenêtres du téléphone (alert, confirm, prompt) : hors de la page, donc traduites avant de s'ouvrir.
if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
  for (const name of ['alert', 'confirm', 'prompt']) {
    const open = window[name].bind(window);
    window[name] = (message, ...rest) => open(arabicText(message), ...rest);
  }
}
