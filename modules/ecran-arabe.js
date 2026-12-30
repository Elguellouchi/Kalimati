// ecran-arabe.js — Lot AE (v10.99) : applique texte-arabe.js à tout ce qui s'affiche, en darija et en arabe.
// Dépendances : texte-arabe.js, word-lang.js, languages.js (écriture de la darija).
// API exportée : wantsArabic, syncArabicScreen, arabicScreenReady, arabicText, arabicTextDans, langueDans, sansHomonymes.
// État partagé : un seul observateur de la page ; le texte d'origine de chaque morceau est gardé pour revenir en arrière.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ae.mjs (moteur), tools/test-lot-al-a19.mjs, e2e « pas de français en darija ».
// 11.19 : un élément marqué data-arabe="ecole" (page d'un professionnel) s'écrit en arabe de l'école seulement, même quand la famille a choisi la
// darija : avant, la même page mélangeait les deux. Dedans, data-arabe="enfant" garde la langue de l'enfant (les mots qu'il a dits).
// Un élément marqué translate="no" est laissé tel quel : lettres et syllabes qui SONT l'exercice, texte tapé par le parent.
import { loadArabicTexts, toArabic, arabicTextsIncomplete, arabicTextsReady, hasFrench } from './texte-arabe.js';
import { brancherTableArabe } from './locales.js';
import { getDarijaScript } from './languages.js';
import { LETTRES_LATINES, motDitDarija } from './word-lang.js';

const MOT_LATIN = new RegExp(`[${LETTRES_LATINES}]{2}`);
const ATTRS = ['aria-label', 'placeholder', 'title', 'alt'];
const SKIP = 'script,style,textarea,[contenteditable="true"],[translate="no"]';
let current = 'fr';
let observer = null;
let veilleur = null; // après un retour au français : ne fait que remettre les textes d'origine
const texts = new WeakMap(); // nœud → { from, to, lang }
const attrs = new WeakMap(); // élément → { nom: { from, to, lang } }

// Darija en lettres arabes et arabe : tout passe en arabe. Darija en lettres latines : rien ne change.
export const wantsArabic = (lang) => lang === 'ar' || (lang === 'dr' && getDarijaScript() !== 'latin');

// Texte pour la langue en cours : utile à la voix, qui ne lit pas l'écran.
export const arabicText = (text, lang = current) => (wantsArabic(lang) ? toArabic(text, lang) : text);
// Lot AL (A18-23) : cardWord (languages.js) sait ainsi si un mot de carte a sa traduction ici ; sinon l'écran montre le mot arabe de la carte.
brancherTableArabe((fr) => arabicTextsReady() && hasFrench(toArabic(fr, 'ar')));
// La langue écrite à cet endroit de la page, et un texte pour cet endroit.
const langueIci = (el) => (current === 'dr' && el?.closest?.('[data-arabe]')?.getAttribute('data-arabe') === 'ecole' ? 'ar' : current);
export const langueDans = (el) => (wantsArabic(current) ? langueIci(el) : current); // pour un texte déjà écrit dans chaque langue (messages-adultes.js)
export const arabicTextDans = (el, text) => (wantsArabic(current) ? toArabic(text, langueIci(el)) : text);
// Deux mots français peuvent n'en faire qu'un (balle et ballon : كورة). Dans un même jeu, l'enfant aurait
// deux bonnes réponses : on n'en garde qu'un.
// 11.07 (mot 13) : en darija c'est le mot DIT qui compte, aussi quand l'enfant lit des lettres latines (« guer3a » et « gar3a » : ڭرعة).
export function sansHomonymes(list, lang = current) {
  if (lang !== 'dr' && !wantsArabic(lang)) return list;
  const seen = new Set();
  return list.filter((c) => {
    const name = (lang === 'dr' && motDitDarija(c.fr, c.id)) || arabicText(c.fr, lang);
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });
}

const skipped = (el) => !el || Boolean(el.closest && el.closest(SKIP));

function paintText(node) {
  const known = texts.get(node);
  const deja = known && known.to === node.nodeValue;
  if (deja && known.lang === current) return;
  // Lot AL (A19-37) : une fenêtre gardée de côté, traduite dans l'autre langue, repart de son texte d'origine.
  const value = deja ? known.from : node.nodeValue;
  if (!value || !MOT_LATIN.test(value)) return;
  const parent = node.parentElement;
  if (skipped(parent)) return;
  const to = toArabic(value, langueIci(parent));
  if (to === value) { if (deja) { node.nodeValue = value; texts.delete(node); } return; }
  // Une option sans « value » vaut son texte : on garde la valeur d'origine pour le code qui la relit.
  if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.setAttribute('value', parent.text);
  texts.set(node, { from: value, to, lang: current });
  node.nodeValue = to;
}

function paintAttrs(el) {
  for (const name of ATTRS) {
    const kept = attrs.get(el) || {};
    const ecrit = el.getAttribute(name);
    const deja = kept[name] && kept[name].to === ecrit;
    if (!ecrit || (deja && kept[name].lang === current)) continue;
    const value = deja ? kept[name].from : ecrit;
    if (el.closest('[translate="no"]')) continue;
    const to = toArabic(value, langueIci(el));
    if (to === ecrit) continue;
    kept[name] = { from: value, to, lang: current };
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

const restore = (root) => walk(root, (node) => {
  const known = texts.get(node);
  if (known && known.to === node.nodeValue) node.nodeValue = known.from;
  texts.delete(node);
}, (el) => {
  const kept = attrs.get(el);
  if (!kept) return;
  for (const [name, { from, to }] of Object.entries(kept)) if (el.getAttribute(name) === to) el.setAttribute(name, from);
  attrs.delete(el);
});

function stop() {
  if (!observer || observer === veilleur) return;
  observer.disconnect();
  restore(document.body);
  // Lot AL (A19-37) : une fenêtre gardée hors de la page pendant le retour au français reprend son texte quand elle revient.
  veilleur = new MutationObserver((records) => { for (const record of records) record.addedNodes.forEach((node) => { if (node.isConnected) restore(node); }); });
  observer = veilleur;
  observer.observe(document.body, { childList: true, subtree: true });
}

function start(lang) {
  stop();
  observer?.disconnect();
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
  if (arabicTextsReady()) {
    if (current !== wanted || !observer || observer === veilleur) start(wanted);
    // Lot AL (A19-34) : une table qui manquait est redemandée ; si elle arrive, l'écran est relu avec elle.
    if (arabicTextsIncomplete()) void loadArabicTexts().then(() => { if (!arabicTextsIncomplete() && wantsArabic(wanted)) start(wanted); });
    return Promise.resolve(true);
  }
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
