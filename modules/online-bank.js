// online-bank.js — Banque d'images en ligne : pictogrammes ARASAAC (jusqu'à 4 par mot) et photo réelle Wikipédia.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, visuals.js, images-jeux.js, network-policy.js, net-fetch.js, error-log.js.
// API exportée : loadOnlineLookupSetting, setOnlineLookupAllowed, cachedVisuals, fetchOnlineVisuals, prefetch, emojiSvg, conceptVisual, isOnline, ONLINE_LOOKUP_KEY…
// État partagé : réglage « recherches permises », images déjà lues (memory) et recherches en cours (pending).
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans le mot cherché (Lot AL, A10-30).
// Tests : tools/test-lot-al-a10.mjs et e2e généraux.
// Banque d'images en ligne : pictogrammes ARASAAC (jusqu'à 4 par mot) et photo réelle Wikipédia.
// Seul le mot cherché part sur internet. Tout est gardé dans IndexedDB (online_cache) pour le mode hors ligne.
// Si rien n'arrive en 1,5 s, on affiche aussitôt une image de secours (emoji dessiné), sans bloquer l'exercice.
// v10.11 : les recherches automatiques sont éteintes par défaut. Le parent les allume dans Progrès ;
// sinon seules les images déjà gardées sont utilisées (aucun mot n'est envoyé).
import * as db from '../db.js';
import { h } from './util.js';
import { drawMark, gameSvg } from './images-jeux.js';
import { hasPhoto, renderVisual } from './visuals.js';
import { isTeamMode } from './network-policy.js';
import { fetchWithTimeout } from './net-fetch.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const ARASAAC_SEARCH = 'https://api.arasaac.org/v1/pictograms/fr/search/';
const ARASAAC_IMAGE = (id) => `https://static.arasaac.org/pictograms/${id}/${id}_300.png`;
const WIKI_SUMMARY = 'https://fr.wikipedia.org/api/rest_v1/page/summary/';
const MAX_PICTOS = 4;
const QUICK_MS = 1500;

export const isOnline = () => navigator.onLine;

export const ONLINE_LOOKUP_KEY = 'onlineLookupAllowed';
let lookupAllowed = false;

export async function loadOnlineLookupSetting() {
  lookupAllowed = (await db.getSetting(ONLINE_LOOKUP_KEY)) === true;
  return lookupAllowed;
}
export const isOnlineLookupAllowed = () => lookupAllowed && isTeamMode();
export async function setOnlineLookupAllowed(value) {
  lookupAllowed = value === true && isTeamMode();
  await db.setSetting(ONLINE_LOOKUP_KEY, lookupAllowed);
}

const noter = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/online-bank.js', sev: 'warn' });

const memory = new Map(); // id → { pictos: [url], photo: url | null }
const pending = new Map();

function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((resolve) => setTimeout(() => resolve(null), ms))]);
}

async function fetchBlob(url) {
  const response = await fetchWithTimeout(url, {}, 15000);
  if (!response.ok) throw new Error(String(response.status));
  return response.blob();
}

async function downloadPictos(concept) {
  try {
    const response = await fetchWithTimeout(`${ARASAAC_SEARCH}${encodeURIComponent(concept.fr)}`);
    if (!response.ok) return [];
    const ids = (await response.json()).slice(0, MAX_PICTOS).map((p) => p._id);
    const blobs = await Promise.all(ids.map((id) => fetchBlob(ARASAAC_IMAGE(id)).catch(() => { noter('caught_pictogramme_non_telecharge'); return null; })));
    return blobs.filter(Boolean);
  } catch { noter('caught_recherche_pictogrammes'); return []; }
}

async function downloadPhoto(concept) {
  try {
    const response = await fetchWithTimeout(`${WIKI_SUMMARY}${encodeURIComponent(concept.wiki)}`);
    if (!response.ok) return null;
    const data = await response.json();
    const source = data.thumbnail && data.thumbnail.source;
    return source ? await fetchBlob(source) : null;
  } catch { noter('caught_recherche_photo'); return null; }
}

function remember(id, record) {
  const urls = { pictos: (record.pictos || []).map((b) => URL.createObjectURL(b)), photo: record.photo ? URL.createObjectURL(record.photo) : null };
  memory.set(id, urls);
  return urls;
}

// Images déjà connues (mémoire puis IndexedDB), sans réseau.
export async function cachedVisuals(concept) {
  if (memory.has(concept.id)) return memory.get(concept.id);
  const record = await db.getOnlineCache(concept.id).catch(() => { noter('caught_images_gardees_illisibles'); return null; });
  if (!record) return null;
  // Image gardée abîmée : on fait comme si elle n'existait pas. En ligne, elle est retéléchargée et remplacée.
  try { return remember(concept.id, record); } catch { noter('caught_image_gardee_abimee'); return null; }
}

// Images d'un mot : cache, sinon téléchargement (en ligne seulement), mis en cache pour toujours.
export async function fetchOnlineVisuals(concept) {
  const cached = await cachedVisuals(concept);
  if (cached && (cached.pictos.length || cached.photo)) return cached;
  if (!lookupAllowed || !isTeamMode() || !isOnline()) return cached || { pictos: [], photo: null };
  if (!pending.has(concept.id)) {
    pending.set(concept.id, (async () => {
      const [pictos, photo] = await Promise.all([downloadPictos(concept), downloadPhoto(concept)]);
      const record = { key: concept.id, pictos, photo, ts: Date.now() };
      if (pictos.length || photo) await db.putOnlineCache(record).catch(() => noter('caught_image_en_ligne_non_gardee'));
      return remember(concept.id, record);
    })().finally(() => pending.delete(concept.id)));
  }
  return pending.get(concept.id);
}

// Prépare les images des mots d'un essai pendant que l'enfant regarde (sans attendre).
export function prefetch(concepts) { if (lookupAllowed && isTeamMode() && isOnline()) concepts.forEach((c) => { fetchOnlineVisuals(c).catch(() => noter('caught_image_en_ligne')); }); }

// ---------- Images de secours dessinées (variantes : couleur de fond, taille, angle, miroir) ----------
const BACKGROUNDS = ['#FDE7EF', '#E3F4EF', '#FFF3D6', '#E3ECFB', '#F1E6FA', '#E8F5E9'];
export function emojiSvg(item, variant = 0) { // item : emoji seul ou mot du catalogue
  const bg = BACKGROUNDS[variant % BACKGROUNDS.length];
  const angle = [0, -14, 12, 0, -8, 18][variant % 6];
  const scale = [1, 0.8, 1.1, 0.9, 1, 0.75][variant % 6];
  const flip = variant % 2 ? -1 : 1;
  return `<svg viewBox="0 0 200 200" aria-hidden="true"><rect width="200" height="200" rx="34" fill="${bg}"/>
    <g transform="translate(100 104) rotate(${angle}) scale(${flip * scale} ${scale})">${drawMark(item, 0, -4, 118)}</g></svg>`;
}

// Élément image d'un mot. style : 'best' (photo du parent > photo réelle > picto > dessin), 'photo', 'picto', 'picto2', 'drawing'.
// Lot AL (A11-25) : la photo mise par la famille passe d'abord dans 'best', 'photo' et 'picto', comme promis dans la
// galerie. Jamais dans 'picto2' ni 'drawing' : les jeux « même objet, deux images différentes » s'en servent justement
// pour montrer AUTRE chose. `famille: false` demande cette autre image pour les autres styles.
export function conceptVisual(concept, { style = 'best', variant = 0, size = '', famille = true } = {}) {
  const box = h('span', { class: `visual concept-visual ${size}`.trim(), dataset: { concept: concept.id } });
  const parentKey = `obj:${concept.id}`;
  const showDrawing = () => { box.replaceChildren(gameSvg(emojiSvg(concept, variant))); };
  const show = (url) => { box.replaceChildren(h('img', { src: url, alt: '', class: 'visual-photo', loading: 'lazy' })); };
  if (famille && ['best', 'photo', 'picto'].includes(style) && hasPhoto(parentKey)) return renderVisual({ vkey: parentKey, emoji: concept.emoji, label: concept.fr }, { button: false });
  showDrawing();
  if (style === 'drawing') return box;
  withTimeout(fetchOnlineVisuals(concept), QUICK_MS).then((v) => {
    if (!v) return fetchOnlineVisuals(concept).then((late) => late && apply(late));
    return apply(v);
  }).catch(() => noter('caught_image_en_ligne')); // le dessin de secours reste affiché
  function apply(v) {
    const pick = {
      photo: v.photo || v.pictos[0],
      picto: v.pictos[0] || v.photo,
      picto2: v.pictos[1] || v.photo || v.pictos[0],
      best: v.photo || v.pictos[0],
    }[style];
    if (pick) show(pick);
  }
  return box;
}
