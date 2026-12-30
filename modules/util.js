// Petits outils partagés par tous les modules (aucune dépendance externe).
// util.js — petits outils partagés : création d'éléments (h, btn), SVG sûr, dates, tirage aléatoire.
// v10.62 : svgNode et htmlFragment ajoutés, la propriété innerHTML retirée de h().
// Dépendances : aucune.
// API exportée : h, svgNode, withSvgNamespace, htmlFragment, mirrorArrows, btn, shuffle, sample, pick, sleep, uid, dayKey, weekKey, addDays, percent, isNewer, escapeHtml, formatTime, skeleton, skeletonTiles, mettreEnVue, retenir.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-cloud-lexique.mjs, tools/test-lot2-langues.mjs, tools/test-sync-merge.mjs, tools/test-lot-a.mjs (imports directs).

// v9.7 : garde-fou. append / replaceChildren du navigateur écrivent « null » à l'écran
// quand on leur passe un élément absent. On ignore donc null, undefined et false partout.
(() => {
  // Sous Node (tests sans navigateur), Element n'existe pas : rien à protéger.
  if (typeof Element === 'undefined' || typeof DocumentFragment === 'undefined' || typeof Document === 'undefined') return;
  const keep = (items) => items.filter((x) => x !== null && x !== undefined && x !== false);
  for (const proto of [Element.prototype, DocumentFragment.prototype, Document.prototype]) {
    for (const name of ['append', 'prepend', 'replaceChildren']) {
      const original = proto[name];
      if (typeof original !== 'function' || original.kalimatiSafe) continue;
      const safe = function (...items) { return original.apply(this, keep(items)); };
      safe.kalimatiSafe = true;
      proto[name] = safe;
    }
  }
  for (const name of ['before', 'after', 'replaceWith']) {
    const original = Element.prototype[name];
    if (typeof original !== 'function' || original.kalimatiSafe) continue;
    const safe = function (...items) { return original.apply(this, keep(items)); };
    safe.kalimatiSafe = true;
    Element.prototype[name] = safe;
  }
})();

// Crée un élément : h('button', { class: 'btn', onclick }, 'Texte', autreElement)
export function h(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'style' && typeof value === 'object') {
      for (const [property, propertyValue] of Object.entries(value)) {
        if (property.startsWith('--')) node.style.setProperty(property, String(propertyValue));
        else node.style[property] = propertyValue;
      }
    }
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on') && typeof value === 'function') node[key] = value;
    else if (value === true) node.setAttribute(key, '');
    else node.setAttribute(key, String(value));
  }
  appendChildren(node, children);
  // Lot AL (A01-04, A01-14) : l'attribut « muted » posé après la création ne coupe pas le son, et « value »
  // n'écrit rien dans une zone de texte ni dans une liste : il faut la propriété, une fois les enfants posés.
  if (props?.muted && 'muted' in node) node.muted = true;
  if (props && (tag === 'textarea' || tag === 'select') && props.value !== null && props.value !== undefined && props.value !== false) node.value = String(props.value);
  return node;
}

// Analyse un SVG fabriqué par l'application (icônes, courbes) sans injection de balises.
// Les balises actives et les attributs d'événement sont retirés par sécurité.
const INERT_TAGS = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'link', 'meta', 'base']);
function sanitizeNode(root) {
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (INERT_TAGS.has(el.nodeName.toLowerCase())) { el.remove(); continue; }
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || /^\s*javascript:/i.test(attr.value)) el.removeAttribute(attr.name);
    }
  }
  return root;
}

// Lot AA (L AA-15) : un SVG sans xmlns n'est pas analysé par DOMParser et ses barres restent invisibles.
// Fonction pure, sans DOM : ajoute xmlns sur la balise ouvrante <svg> si elle ne le porte pas déjà.
export function withSvgNamespace(markup) {
  const text = String(markup || '');
  const match = /^\s*(?:<\?xml[^>]*\?>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg\b[^>]*>/i.exec(text);
  if (!match) return text;
  const tag = match[0];
  if (/\bxmlns\s*=/.test(tag)) return text;
  const openAt = match.index + tag.search(/<svg\b/i);
  return `${text.slice(0, openAt + 4)} xmlns="http://www.w3.org/2000/svg"${text.slice(openAt + 4)}`;
}

export function svgNode(markup) {
  const doc = new DOMParser().parseFromString(withSvgNamespace(markup), 'image/svg+xml');
  if (doc.querySelector('parsererror') || !doc.documentElement || doc.documentElement.nodeName.toLowerCase() !== 'svg') {
    return document.createDocumentFragment();
  }
  return sanitizeNode(document.importNode(doc.documentElement, true));
}

// Analyse un fragment HTML fabriqué par l'application (modèle de l'éditeur), sans injection de balises.
export function htmlFragment(markup) {
  const doc = new DOMParser().parseFromString(String(markup || ''), 'text/html');
  const fragment = document.createDocumentFragment();
  for (const node of [...doc.body.children]) fragment.append(sanitizeNode(node));
  return fragment;
}

function appendChildren(node, children) {
  for (const child of children.flat(Infinity)) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

// v10.40 (Lot 2.1) : en arabe (<html dir="rtl">), « ← Précédent » et « Suivant → » pointent dans le sens
// de lecture : la flèche est retournée (les signes ‹ › « » le sont déjà par le navigateur).
export const mirrorArrows = (text) => (typeof text === 'string' && typeof document !== 'undefined' && document.documentElement && document.documentElement.dir === 'rtl'
  ? text.replace(/[←→⬅➡➜]/g, (c) => ({ '←': '→', '→': '←', '⬅': '➡', '➡': '⬅', '➜': '←' })[c]) : text);
// Sens d'écriture d'un mot : les lettres arabes se posent de droite à gauche, même dans une page française.
export const wordDir = (word) => (/[\u0600-\u06FF]/.test(String(word)) ? 'rtl' : 'ltr');
// Lot 1 (11.18) : amène un message sous les yeux. Un aperçu qui se referme le laissait caché sous la barre du haut.
// Plus haut que la place (petit téléphone) : on montre son début, pas son milieu.
// 11.19 : déjà entier à l'écran, il ne fait plus rien bouger. Avant, il allait toujours au milieu : après une fiche reçue, le nom et la flèche
// de retour du dossier partaient sous la barre du haut. On regarde ce qu'il y a vraiment sous son premier et son dernier point.
const cadreDe = (el) => {
  let cadre = el.parentElement;
  while (cadre && !(cadre.scrollHeight > cadre.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(cadre).overflowY))) cadre = cadre.parentElement;
  return cadre;
};
const dejaEntier = (el, cadre) => {
  if (typeof document.elementFromPoint !== 'function') return false;
  const { left, top, bottom, width, height } = el.getBoundingClientRect();
  const seVoit = (y) => { const la = document.elementFromPoint(left + width / 2, y); return Boolean(la) && (el.contains(la) || (la.contains(el) && (!cadre || cadre.contains(la)))); };
  return width > 0 && height > 0 && seVoit(top + 1) && seVoit(bottom - 1);
};
export const mettreEnVue = (el) => {
  if (!el?.isConnected || typeof el.scrollIntoView !== 'function') return;
  const cadre = cadreDe(el);
  if (dejaEntier(el, cadre)) return;
  el.scrollIntoView({ block: cadre && el.offsetHeight > cadre.clientHeight ? 'start' : 'center' });
};
export function btn(label, onclick, cls = '') {
  return h('button', { type: 'button', class: `btn ${cls}`.trim(), onclick }, mirrorArrows(label));
}

export function shuffle(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const sample = (items, count) => shuffle(items).slice(0, count);
export const pick = (items) => items[Math.floor(Math.random() * items.length)];
export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const uid = (prefix = 'id') => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const pad = (n) => String(n).padStart(2, '0');

// Jour local AAAA-MM-JJ (une "séance" = un jour).
export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Semaine ISO AAAA-Wss.
export function weekKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${pad(week)}`;
}

export function addDays(key, delta) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + delta));
}

export const percent = (part, total) => (total ? Math.round((100 * part) / total) : 0);

// v10.10 : une modification locale plus récente ne doit pas être écrasée par un paquet de synchro plus ancien.
// Lot AL (A06-19) : une date écrite en texte vient d'un ancien « Appliquer le lexique », pas de la famille. Elle compte pour 0.
export const isNewer = (local, remote) => (Number(local?.updatedAt) || 0) > (Number(remote?.updatedAt) || 0);

export function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}

// v10.68 : squelette de chargement partagé. Il garde la forme du contenu (lignes ou tuiles)
// pour que l'écran ne saute pas quand les données arrivent. Le libellé reste lu par les lecteurs d'écran.
export function skeleton(rows = 3, label = 'Chargement') {
  const box = h('div', { class: 'skeleton', role: 'status', 'aria-busy': 'true', 'aria-label': label });
  for (let i = 0; i < rows; i += 1) box.append(h('span', { class: 'skeleton-line' }));
  return box;
}

export function skeletonTiles(count = 6, label = 'Chargement') {
  const box = h('div', { class: 'skeleton-tiles', role: 'status', 'aria-busy': 'true', 'aria-label': label });
  for (let i = 0; i < count; i += 1) box.append(h('span', { class: 'skeleton-tile' }));
  return box;
}

// Lot 1 (n° 10 et n° 18) : un écran redessiné ne perd plus ce qui est commencé. `ou` vit aussi longtemps que l'écran ; jamais pour un mot de passe.
export function retenir(champ, ou, cle) {
  if (ou[cle] !== undefined) champ.value = ou[cle];
  for (const type of ['input', 'change']) champ.addEventListener(type, () => { ou[cle] = champ.value; });
  return champ;
}
