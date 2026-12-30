// filet-arabe.js — Lot AG : toutes les tables de langue de l'application, lues comme « phrase française → darija, arabe ».
// Sert de filet à texte-arabe.js : une phrase française arrivée à l'écran ou à la voix par erreur sort quand même en darija ou en arabe.
// Une nouvelle table *-i18n.js doit être ajoutée ici : tools/test-lot-ag-francais.mjs échoue sinon.
// Dépendances : les tables de langue.
// API exportée : toutesLesPhrases.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ag-francais.mjs.
import { phrasesTraduites as section } from './section-i18n.js';
import { phrasesTraduites as clinique } from './clinic-i18n.js';
import { phrasesTraduites as surMoi } from './lot-l-i18n.js';
import { EX_TABLES } from './ex-i18n.js';
import { BRIEF_TEXT } from './brief-i18n.js';
import { CARNET_TEXT } from './carnet-i18n.js';
import { PLAN_PRO_TEXT } from './plan-pro.js';
import { MESSAGES_ADULTES } from './messages-adultes.js'; // lot 1 (11.18)
import { LOCALES } from './locales-data.js';
import { LETTRES_LATINES } from './word-lang.js';

const ARABE = /[\u0600-\u06FF]/;
const MOT_LATIN = new RegExp(`[${LETTRES_LATINES}]{2}`);
const arabe = (...forms) => forms.find((x) => typeof x === 'string' && ARABE.test(x));

// Une ligne de table = un objet avec « fr » et ses traductions (« dra » ou « dr-ar », « ar »). La phrase française peut aussi être la clé.
function lignes(node, key, out) {
  if (!node || typeof node !== 'object') return;
  const ar = arabe(node.ar);
  const dr = arabe(node.dra, node['dr-ar'], node.dr, node.ar);
  if (dr) { out.push([typeof node.fr === 'string' ? node.fr : key, dr, ar || dr]); return; }
  for (const [name, value] of Object.entries(node)) lignes(value, name, out);
}

export function toutesLesPhrases() {
  const out = [...section(), ...clinique(), ...surMoi()];
  for (const table of [EX_TABLES, BRIEF_TEXT, CARNET_TEXT, PLAN_PRO_TEXT, MESSAGES_ADULTES]) lignes(table, '', out);
  for (const [key, fr] of Object.entries(LOCALES.fr.ui)) {
    const [dr, ar] = [LOCALES.dr?.ui?.[key], LOCALES.ar?.ui?.[key]];
    if (typeof fr === 'string' && arabe(dr, ar)) out.push([fr, arabe(dr, ar), arabe(ar, dr)]);
  }
  return out.filter(([fr]) => MOT_LATIN.test(fr));
}
