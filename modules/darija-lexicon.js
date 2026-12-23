// darija-lexicon.js — Sert seulement à PROPOSER la darija quand le parent crée une carte : rien n'est écrit sans lui, rien ne remplace ses mots.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : net-fetch.js, word-lang.js (mots choisis pour les jeux), error-log.js.
// API exportée : suggestDarija.
// État partagé : le dictionnaire, gardé en mémoire après la première lecture réussie.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (darija_lexicon_unreadable), sans le mot cherché.
// Tests : tools/test-lot-al-a06.mjs.
// v9.1 : lexique darija ouvert (assets/darija-lexicon.json, tiré du Darija Open Dataset, CC BY-NC 4.0).
// Sert seulement à PROPOSER la darija quand le parent crée une carte : rien n'est écrit sans lui, rien ne remplace ses mots.
import { fetchWithTimeout } from './net-fetch.js';
import { darijaOf } from './word-lang.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

let words = null;

const norm = (text) => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').replace(/[’']/g, "'").trim();

// Lot AL (A06-32) : une lecture ratée n'est plus gardée comme « dictionnaire vide » : le mot suivant réessaie.
async function load() {
  if (words) return words;
  try {
    const response = await fetchWithTimeout('./assets/darija-lexicon.json');
    if (!response.ok) throw new Error(`http_${response.status}`);
    const lus = (await response.json()).words;
    if (!Array.isArray(lus)) throw new Error('contenu');
    words = lus;
    return words;
  } catch (error) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `darija_lexicon_unreadable:${error?.name || 'error'}`, { module: 'modules/darija-lexicon.js', sev: 'warn' });
    return [];
  }
}

// { lat, ar } proposés pour un mot français, ou null.
// Lot AL (A06-31) : le mot choisi par Aziz pour les jeux et les cartes (game-words-dr.js) passe avant le dictionnaire ouvert.
// Verbes : la carte de l'enfant dit « je ». Le mot des jeux n'est donc repris que s'il est déjà à cette forme (ننقز) ;
// sinon (عاون, مشا), la forme « je » du dictionnaire est proposée, en lettres latines seulement : il n'a pas son écriture arabe.
export async function suggestDarija(fr) {
  const key = norm(fr);
  if (!key) return null;
  const choisi = darijaOf(fr) || darijaOf(String(fr).replace(/oe/gi, 'œ'));
  const entry = (await load()).find((w) => norm(w.fr.replace(/\s*\(.*\)$/, '')) === key);
  if (choisi && (entry?.cat !== 'verbs' || choisi.ar.startsWith('ن'))) return choisi;
  if (!entry) return null;
  if (entry.cat === 'verbs') return entry.dr_je ? { lat: entry.dr_je, ar: '' } : null;
  return { lat: entry.dr_lat, ar: entry.dr_ar };
}
