// ecran-arabe.js — Lot AE (v10.99) : applique texte-arabe.js à tout ce qui s'affiche, en darija et en arabe.
// Dépendances : texte-arabe.js, word-lang.js, languages.js (écriture de la darija), ecriture-latine.js, texte-dit.js.
// API exportée : wantsArabic, ditEnArabe, syncArabicScreen, arabicScreenReady, arabicText, texteEcran, ecritParLEcran, syllabeEcran, consigneALire, arabicTextDans, langueDans, sansHomonymes.
// État partagé : un seul observateur de la page ; le texte d'origine de chaque morceau est gardé pour revenir en arrière.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ae.mjs (moteur), tools/test-lot-al-a19.mjs, tools/test-lettres-latines.mjs, e2e « pas de français en darija ».
// 11.21 : la LANGUE et l'ÉCRITURE sont deux choses. ditEnArabe(« dr ») est vrai dans les deux écritures : ce que l'enfant entend, et le contenu des jeux,
// ne changent pas. wantsArabic dit seulement si l'écran s'écrit en lettres arabes. En lettres latines, l'écran écrit le même texte avec ecriture-latine.js.
// 11.19 : un élément marqué data-arabe="ecole" (page d'un professionnel) s'écrit en arabe de l'école seulement, même quand la famille a choisi la
// darija : avant, la même page mélangeait les deux. Dedans, data-arabe="enfant" garde la langue de l'enfant (les mots qu'il a dits).
// Un élément marqué translate="no" est laissé tel quel : lettres et syllabes qui SONT l'exercice, texte tapé par le parent.
import { loadArabicTexts, toArabic, arabicTextsIncomplete, arabicTextsReady, hasFrench } from './texte-arabe.js';
import { brancherTableArabe } from './locales.js';
import { getDarijaScript } from './languages.js';
import { LETTRES_LATINES, motDitDarija } from './word-lang.js';
import { chargerEcritureLatine, ecritureLatinePrete, enLettresLatines, syllabeLatine } from './ecriture-latine.js';
import { brancherBout, noteDe, noteEcran } from './texte-dit.js';

const MOT_LATIN = new RegExp(`[${LETTRES_LATINES}]{2}`);
const LETTRE_ARABE = /[\u0621-\u06D3\u06D5-\u06FF]/;
const ATTRS = ['aria-label', 'placeholder', 'title', 'alt', 'data-invite', 'data-titre']; // les deux derniers : textes montrés par la feuille de style (barre vide de Parler, suggestions)
const SKIP = 'script,style,textarea,[contenteditable="true"],[translate="no"]';
let current = 'fr';
let observer = null;
let veilleur = null; // après un retour au français : ne fait que remettre les textes d'origine
const texts = new WeakMap(); // nœud → { from, to, lang }
const attrs = new WeakMap(); // élément → { nom: { from, to, lang } }

// L'écran s'écrit en lettres arabes : l'arabe, et la darija sauf si la famille a choisi les lettres latines.
export const wantsArabic = (lang) => lang === 'ar' || (lang === 'dr' && getDarijaScript() !== 'latin');
// L'enfant entend de l'arabe ou de la darija, quelle que soit l'écriture : pour la voix et pour le contenu d'un jeu.
export const ditEnArabe = (lang) => lang === 'ar' || lang === 'dr';
const enLatin = () => current === 'dr' && !wantsArabic(current);
const peinture = () => (enLatin() ? 'dr-latin' : current); // la langue et l'écriture déjà posées sur un texte

// Texte pour la langue en cours, toujours en lettres arabes : utile à la voix, qui ne lit pas l'écran, et au contenu des jeux.
export const arabicText = (text, lang = current) => (ditEnArabe(lang) ? toArabic(text, lang) : text);

// 11.21 : la darija en lettres latines. Un texte déjà écrit ainsi par l'écran (texte-dit.js le sait) reste ; un texte français passe par la même
// traduction que les lettres arabes, puis s'écrit en lettres latines. Un mot inconnu dans un texte français d'adulte : le texte entier reste.
const MAJUSCULE = /^[^\p{L}]*\p{Lu}/u;
const COEUR = /[\p{L}\p{N}](?:[\s\S]*[\p{L}\p{N}])?/u;
const DEBUT = /^([^\p{L}\p{N}]*)(\p{Ll})|([.!?] [^\p{L}\p{N}]*)(\p{Ll})/gu; // le début du texte, et celui de chaque phrase
const apresUnPoint = (tout, avant, lettre, point, suite) => (lettre ? tout : point + suite.toUpperCase());
const capitale = (_, avant, lettre, point, suite) => (lettre ? avant + lettre.toUpperCase() : point + suite.toUpperCase());
// Ce que l'écran a déjà écrit, une copie comprise (une page à imprimer, un texte repris d'un bouton) : la lire comme du français changerait la phrase
// (« La choukran » deviendrait « Choukran »). Un mot seul peut aussi être un mot français (« fil », « montre ») : il n'est pas reconnu ainsi.
const ECRITS_MAX = 4000;
const ecrits = new Set();
const cleEcrit = (value) => String(value ?? '').replace(/\u2060/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
const DEUX_MOTS = /[\p{L}\p{N}][^\s]*\s+[^]*[\p{L}\p{N}]/u;
const retenir = (latin) => { const cle = cleEcrit(latin); ecrits.delete(cle); ecrits.add(cle); if (ecrits.size > ECRITS_MAX) ecrits.delete(ecrits.values().next().value); return latin; };
export const ecritParLEcran = (value) => ecrits.has(cleEcrit(value));
// Un bout de français glissé dans une phrase de darija (« … dyal Fennou le petit fennec ») : seul ce bout est réécrit. « bout » (texte-dit.js) s'en charge
// quand la phrase se fait ; ici, pour une phrase faite avant l'arrivée des tables.
const BOUT_FRANCAIS = new RegExp(`[${LETTRES_LATINES}][${LETTRES_LATINES}’' -]+[${LETTRES_LATINES}]`, 'g');
const ecrireBout = (texte) => {
  if (noteEcran(texte)?.lang === 'dr') return texte;
  const arabe = toArabic(texte, 'dr');
  return (LETTRE_ARABE.test(arabe) && enLettresLatines(arabe, { entier: true })) || texte;
};
brancherBout(ecrireBout);
const sansGlissement = (value) => ((noteDe(value)?.jumeau || '').match(BOUT_FRANCAIS) || []).reduce((texte, morceau) => (texte.includes(morceau) ? texte.replace(morceau, () => ecrireBout(morceau)) : texte), value);
function ecrireLatin(value, milieu = false) {
  if (DEUX_MOTS.test(value) && ecritParLEcran(value)) return value;
  const arabe = LETTRE_ARABE.test(value);
  const note = noteEcran(value);
  if (!arabe && note?.lang === 'dr') return sansGlissement(value);
  if (!arabe && !MOT_LATIN.test(value)) return value;
  let source = toArabic(value, 'dr');
  if (!arabe && note?.jumeau && (source === value || hasFrench(source))) { // les dessins et les signes autour restent
    const jumeau = toArabic(note.jumeau, 'dr'); // un mot français peut rester dans le jumeau : « نكتبو الكلمة: tête »
    source = value.replace(COEUR, () => COEUR.exec(jumeau)?.[0] || jumeau);
  }
  if (!LETTRE_ARABE.test(source)) return value;
  const latin = enLettresLatines(source, { entier: !arabe });
  if (latin === null) return value;
  // Une phrase commence par une majuscule, comme les textes déjà écrits ; un mot seul garde l'écriture de la table.
  const grande = arabe ? /[ \u00a0]/.test(value.trim()) || /[?!.…؟]\s*$/.test(value) : MAJUSCULE.test(value);
  return retenir(grande ? latin.replace(DEBUT, milieu ? apresUnPoint : capitale) : latin);
}
// Le même texte, comme l'écran l'écrit : titre d'une feuille, fenêtre du téléphone.
export const texteEcran = (text, lang = current) => (wantsArabic(lang) ? toArabic(text, lang) : lang === 'dr' ? ecrireLatin(String(text ?? '')) : text);
// Une syllabe que l'enfant DIT s'écrit comme le reste de l'écran. Une lettre, une syllabe ou un mot qu'il LIT ou qu'il ÉCRIT garde les lettres de
// l'exercice : les lettres à toucher sont arabes, leur modèle aussi (translate="no").
export const syllabeEcran = (syllabe) => (enLatin() ? syllabeLatine(syllabe) : syllabe);
export function consigneALire(phrase, lu) {
  const place = enLatin() && lu ? phrase.lastIndexOf(lu) : -1;
  if (place < 0) return phrase;
  const exercice = document.createElement('span');
  exercice.setAttribute('translate', 'no');
  exercice.textContent = lu;
  return [phrase.slice(0, place), exercice, phrase.slice(place + lu.length)];
}
// Lot AL (A18-23) : cardWord (languages.js) sait ainsi si un mot de carte a sa traduction ici ; sinon l'écran montre le mot arabe de la carte.
brancherTableArabe((fr) => arabicTextsReady() && hasFrench(toArabic(fr, 'ar')));
// La langue écrite à cet endroit de la page, et un texte pour cet endroit.
const langueIci = (el) => (current === 'dr' && el?.closest?.('[data-arabe]')?.getAttribute('data-arabe') === 'ecole' ? 'ar' : current);
export const langueDans = (el) => (wantsArabic(current) ? langueIci(el) : current); // pour un texte déjà écrit dans chaque langue (messages-adultes.js)
export const arabicTextDans = (el, text) => (wantsArabic(current) ? toArabic(text, langueIci(el)) : texteEcran(text));
// Deux mots français peuvent n'en faire qu'un (balle et ballon : كورة). Dans un même jeu, l'enfant aurait
// deux bonnes réponses : on n'en garde qu'un.
// 11.07 (mot 13) : en darija c'est le mot DIT qui compte, aussi quand l'enfant lit des lettres latines (« guer3a » et « gar3a » : ڭرعة).
export function sansHomonymes(list, lang = current) {
  if (!ditEnArabe(lang)) return list;
  const seen = new Set();
  return list.filter((c) => {
    const name = (lang === 'dr' && motDitDarija(c.fr, c.id)) || arabicText(c.fr, lang);
    if (seen.has(name)) return false;
    seen.add(name);
    return true;
  });
}

const skipped = (el) => !el || Boolean(el.closest && el.closest(SKIP));
const aEcrire = (value) => MOT_LATIN.test(value) || (enLatin() && LETTRE_ARABE.test(value));
// À l'écran seulement : « l- » ne reste pas seul en fin de ligne, « ? » et « » » ne passent pas seuls à la ligne ; une phrase et un titre ont leur majuscule.
const COLLE = '\u2060'; // invisible, de largeur nulle ; texte-dit.js ne compte que les lettres : la voix retrouve la même phrase
// Le signe d'avant est pris puis remis ($1) : un iPhone d'avant iOS 16.4 ne sait pas « regarder derrière », et tout ce fichier lui était illisible.
const ARTICLE = /(^|[^\p{L}\p{N}_./-])((?:ch|[ltdrzsn])-)(?=[\p{L}\d])/giu; // un code (« KALI-… »), une adresse : jamais touchés, on peut les copier
const PHRASE = /[ \u00a0][^]*[.?!…][ \u00a0]*»?\s*$/;
const poser = (latin, node, el) => {
  if (/@|:\/\//.test(latin)) return latin;
  const debut = !node.previousSibling && !LETTRE_ARABE.test(latin) && (PHRASE.test(latin) || Boolean(el.closest('h1,h2,h3,h4,button,summary') && !el.closest('.choice')));
  const texte = debut ? latin.replace(DEBUT, capitale) : latin;
  return el.tagName === 'OPTION' || el.closest('table') ? texte : // une colonne étroite a besoin de toutes ses coupures
    texte.replace(ARTICLE, `$1$2${COLLE}`).replace(/« /g, '«\u00a0').replace(/(\S) (?=[»?!:;…])/g, '$1\u00a0');
};
// Un morceau de phrase dans du gras (« … kelma dyalo <b>had l-layla</b> ») ne prend pas de majuscule.
const auMilieu = (node) => {
  let n = node;
  while (n && !n.previousSibling && /^(?:B|STRONG|I|EM|SMALL)$/.test(n.parentElement?.tagName || '')) n = n.parentElement;
  let avant = n?.previousSibling;
  if (avant?.tagName === 'BR' && /^H\d$/.test(n.parentElement?.tagName || '')) avant = avant.previousSibling; // un titre sur deux lignes (« Mer7ba / f Kalimati »)
  return Boolean(avant && avant.nodeType === 3 && /\p{L}/u.test(avant.nodeValue) && !/[.?!…:]\s*$/.test(avant.nodeValue));
};
const ecrire = (value, el, node = null) => (enLatin() ? ecrireLatin(value, node ? auMilieu(node) : false) : toArabic(value, langueIci(el)));

function paintText(node) {
  const known = texts.get(node);
  const deja = known && known.to === node.nodeValue;
  if (deja && known.lang === peinture()) return;
  // Lot AL (A19-37) : une fenêtre gardée de côté, traduite dans l'autre langue, repart de son texte d'origine.
  const value = deja ? known.from : node.nodeValue;
  if (!value || !aEcrire(value)) return;
  const parent = node.parentElement;
  if (skipped(parent)) return;
  const to = enLatin() ? poser(ecrire(value, parent, node), node, parent) : ecrire(value, parent);
  if (to === value) { if (deja) { node.nodeValue = value; texts.delete(node); } return; }
  // Une option sans « value » vaut son texte : on garde la valeur d'origine pour le code qui la relit.
  if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.setAttribute('value', parent.text);
  texts.set(node, { from: value, to, lang: peinture() });
  node.nodeValue = to;
}

function paintAttrs(el) {
  for (const name of ATTRS) {
    const kept = attrs.get(el) || {};
    const ecrit = el.getAttribute(name);
    const deja = kept[name] && kept[name].to === ecrit;
    if (!ecrit || (deja && kept[name].lang === peinture())) continue;
    const value = deja ? kept[name].from : ecrit;
    if (el.closest('[translate="no"]')) continue;
    const to = ecrire(value, el);
    if (to === ecrit) continue;
    kept[name] = { from: value, to, lang: peinture() };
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
const aPeindre = (lang) => wantsArabic(lang) || lang === 'dr'; // une langue du monde ou l'amazigh : l'écran n'est pas touché
let peinte = ''; // langue et écriture à l'écran : changer seulement l'écriture relit la page
// À appeler à chaque changement de langue ou d'écriture. Ne bloque jamais l'écran.
export function syncArabicScreen(lang) {
  wanted = lang || 'fr';
  if (typeof document === 'undefined' || !document.body) return Promise.resolve(false);
  if (!aPeindre(wanted)) { stop(); peinte = ''; current = wanted; return Promise.resolve(false); }
  const latin = !wantsArabic(wanted);
  const signature = latin ? 'dr-latin' : wanted;
  if (arabicTextsReady() && (!latin || ecritureLatinePrete())) {
    if (current !== wanted || peinte !== signature || !observer || observer === veilleur) { start(wanted); peinte = signature; }
    // Lot AL (A19-34) : une table qui manquait est redemandée ; si elle arrive, l'écran est relu avec elle.
    if (arabicTextsIncomplete()) void loadArabicTexts().then(() => { if (!arabicTextsIncomplete() && aPeindre(wanted)) start(wanted); });
    return Promise.resolve(true);
  }
  current = wanted;
  return Promise.all([loadArabicTexts(), latin ? chargerEcritureLatine() : true]).then(([ok]) => {
    if (!ok || !aPeindre(wanted)) return false;
    start(wanted);
    peinte = peinture();
    return true;
  });
}

// Avant le premier écran : attend les textes, mais jamais plus de « ms ».
export const arabicScreenReady = (lang, ms = 1500) => (aPeindre(lang)
  ? Promise.race([syncArabicScreen(lang), new Promise((resolve) => { setTimeout(() => resolve(false), ms); })])
  : syncArabicScreen(lang));

// Fenêtres du téléphone (alert, confirm, prompt) : hors de la page, donc traduites avant de s'ouvrir.
if (typeof window !== 'undefined' && typeof window.confirm === 'function') {
  for (const name of ['alert', 'confirm', 'prompt']) {
    const open = window[name].bind(window);
    window[name] = (message, ...rest) => open(texteEcran(message), ...rest);
  }
}
