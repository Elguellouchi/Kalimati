// v10.32 (pépite « Convertisseur texte → pictogrammes », DictaPicto) : l'adulte écrit une phrase
// (« On va chez le médecin »), l'enfant la voit en images et l'entend avec les voix des cartes.
// Tout se fait dans le téléphone : aucun mot ne part sur internet, rien n'est enregistré.
// Ce fichier ne fait que la correspondance mot → carte (fonction pure, testée par tools/test-picto.mjs).
// text-to-picto.js — convertit une phrase écrite en images avec les cartes du catalogue (fonctions pures).
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ./catalog.js.
// API exportée : normWord, buildIndex, matchPictos, extraConcepts.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-picto.mjs, tools/test-scenes.mjs.

import { CATALOG } from './catalog.js';

export const normWord = (s) => String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/\p{M}/gu, '') // Lot AL (A09-58) : « oeuf » = « œuf »
  .replace(/[’'`]/g, ' ').replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/-/g, ' ').replace(/\s+/g, ' ').trim();

// Petits mots français qu'on ne dessine pas (articles, pronoms sujets) : ils restent lisibles dans la phrase écrite.
// Lot AL (A09-02) : « pas » n'en est pas un. Sans lui, « on ne va pas » devenait « aller ».
const SKIP = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'au', 'aux', 'et', 'on', 'nous', 'vous',
  'il', 'elle', 'ils', 'elles', 'je', 'j', 'tu', 'ce', 'c', 'ca', 'cela', 'se', 's', 'y', 'en', 'ne', 'n', 'a', 'que', 'qu']);
const SEULS_ARTICLES = new Set(['le', 'la', 'les', 'l', 'un', 'une', 'des', 'du', 'de', 'd', 'au', 'aux']);
const ARTICLES = /^(le|la|les|l|un|une|du|des|de la|ma|mon|mes|ta|ton|tes)\s+/;

// Formes courantes des verbes irréguliers → infinitif de la carte.
const IRREGULAR = {
  va: 'aller', vas: 'aller', vais: 'aller', allons: 'aller', allez: 'aller', vont: 'aller',
  bois: 'boire', boit: 'boire', buvons: 'boire', buvez: 'boire', boivent: 'boire',
  dors: 'dormir', dort: 'dormir', dormons: 'dormir', dorment: 'dormir',
  cours: 'courir', court: 'courir', courons: 'courir', courent: 'courir',
  ouvre: 'ouvrir', ouvres: 'ouvrir', ouvrons: 'ouvrir', ouvrent: 'ouvrir',
  fais: 'faire', fait: 'faire', faisons: 'faire', font: 'faire',
  prends: 'prendre', prend: 'prendre', prenons: 'prendre', prennent: 'prendre',
  veux: 'je veux', veut: 'je veux', voulons: 'je veux', voulez: 'je veux', veulent: 'je veux',
  donne: 'donne moi', donnes: 'donne moi', donner: 'donne moi', donnez: 'donne moi', // 11.07 (réponse 10) : la carte s'appelle « Donne-moi »
  mal: "j ai mal", fatiguee: 'fatigue', contente: 'content', fiere: 'fier', petite: 'petit', grande: 'grand',
};

// Variantes d'un mot pour retrouver la carte : pluriel, féminin, verbe conjugué du 1er groupe.
function variants(w) {
  const out = [w];
  if (IRREGULAR[w]) out.push(IRREGULAR[w]);
  if (w.length > 3 && /[sx]$/.test(w)) out.push(w.slice(0, -1));
  if (w.length > 3 && /e$/.test(w)) out.push(`${w}r`, w.slice(0, -1));
  if (w.length > 4 && /es$/.test(w)) out.push(`${w.slice(0, -2)}er`, w.slice(0, -2));
  if (w.length > 4 && /ez$/.test(w)) out.push(`${w.slice(0, -2)}er`);
  if (w.length > 5 && /ons$/.test(w)) out.push(`${w.slice(0, -3)}er`, `${w.slice(0, -3)}r`); // mangeons → manger (A09-59)
  if (w.length > 5 && /ent$/.test(w)) out.push(`${w.slice(0, -3)}er`);
  return out;
}

// Les noms écrits sur une carte : « Médicament / Sirop » en a deux ; ce qui est entre parenthèses n'est pas un nom.
const nomsDe = (raw) => String(raw || '').split(/\s*[·,/]\s*/).map((part) => normWord(part.replace(/\(.*?\)/g, ''))).filter(Boolean);

// cards : liste des cartes ; wordsOf(card) : les mots de la carte (langue choisie + français).
// Lot AL (A09-01) : le vrai nom d'une carte passe avant le mot darija en lettres latines d'une autre (« Fin » / « Fin ? »),
// et avant un nom raccourci de son article (« Là-bas » ne prend plus la place de « Bas »).
export function buildIndex(cards, wordsOf) {
  const index = new Map();
  const put = (key, card) => { if (key && !index.has(key)) index.set(key, card); };
  const cartes = []; const secours = [];
  for (const card of cards || []) (card.extra ? secours : cartes).push([card, wordsOf(card).map(nomsDe)]);
  const colonnes = cartes.reduce((max, [, mots]) => Math.max(max, mots.length), 0);
  for (let j = 0; j < colonnes; j += 1) for (const [card, mots] of cartes) for (const key of mots[j] || []) put(key, card);
  for (const [card, mots] of cartes) for (const key of mots.flat()) put(key.replace(ARTICLES, ''), card);
  for (const [card, mots] of secours) for (const key of mots.flat()) { put(key, card); put(key.replace(ARTICLES, ''), card); }
  return index;
}

// Lot AL (A09-18, A09-61) : chaque mot garde sa place dans le texte. « pain,lait,eau » fait trois mots, et une image de
// plusieurs mots montre le texte tel qu'il a été écrit (« Aujourd'hui », « grand-mère »).
const MOT = /\p{N}+(?:[.,:]\p{N}+)+|[\p{L}\p{M}\p{N}]+/gu;
const decouper = (texte) => [...texte.matchAll(MOT)].map((m) => ({ mot: normWord(m[0]), debut: m.index, fin: m.index + m[0].length }));

// Lot AL (A09-02) : le mot dit-il « non » ? « pas » (sauf « un pas », « n'est-ce pas », « pourquoi pas ») et « ne … plus ».
const AVANT_UN_PAS = new Set(['un', 'le', 'les', 'des', 'mes', 'tes', 'ses', 'petit', 'petits', 'grand', 'grands', 'premier', 'premiers', 'pourquoi']);
function ditNon(words, i) {
  const avant = words.slice(Math.max(0, i - 4), i);
  if (words[i] === 'pas') return !AVANT_UN_PAS.has(words[i - 1]) && avant.slice(-3).join(' ') !== 'n est ce';
  return words[i] === 'plus' && !avant.includes('pas') && avant.some((w) => w === 'ne' || w === 'n');
}

const PLUS_LONG_GROUPE = 6; // « Qu'est-ce que c'est ? », « Je ne veux pas »

// Découpe le texte et cherche d'abord les groupes de mots, du plus long au plus court (« je ne veux pas », « dessin animé »).
// Résultat : [{ card, text }] pour un mot trouvé, [{ text }] pour un mot sans image.
export function matchPictos(text, index, { skipSmallWords = true } = {}) {
  const texte = String(text || '');
  const places = decouper(texte);
  const words = places.map((p) => p.mot);
  const ecrit = (i, n = 1) => texte.slice(places[i].debut, places[i + n - 1].fin);
  // Lot AL (A09-01) : dans une phrase française, « la » n'est pas la carte Non (« La » en darija) et « un » n'est pas le
  // nombre 1. « La, … » au début d'une phrase en darija reste un refus ; « là » n'en est jamais un.
  const petitMot = (i) => {
    const w = words[i];
    if (w === 'la' && /^là$/i.test(ecrit(i).normalize('NFC'))) return true;
    if (words.length === 1 || !SKIP.has(w)) return false;
    if (w === 'la') return !(i === 0 && /^\s*[,!.]/.test(texte.slice(places[0].fin)));
    if (w === 'un' && words[i + 1] === 'deux') return false;
    return SEULS_ARTICLES.has(w) || !nomsDe(index.get(w)?.fr).includes(w);
  };
  const out = [];
  for (let i = 0; i < words.length;) {
    let hit = null;
    for (let n = Math.min(PLUS_LONG_GROUPE, words.length - i); n >= 1 && !hit; n -= 1) {
      if (n === 1 && (petitMot(i) || ditNon(words, i))) break;
      const group = words.slice(i, i + n).join(' ');
      const keys = n === 1 ? variants(group) : [group];
      for (const k of keys) { if (index.has(k)) { hit = { card: index.get(k), n }; break; } }
    }
    if (!hit && ditNon(words, i) && index.has('non')) hit = { card: index.get('non'), n: 1 };
    if (hit) {
      out.push({ card: hit.card, text: ecrit(i, hit.n) });
      i += hit.n;
    } else {
      if (words[i] && !(skipSmallWords && SKIP.has(words[i]))) out.push({ text: ecrit(i) });
      i += 1;
    }
  }
  return out;
}

// Mots de secours quand aucune carte ne correspond : petits dessins (emoji) dits par la voix du téléphone.
// D'abord les mots utiles pour annoncer une sortie ou un changement, puis le catalogue illustré (300+ mots).
const EXTRA = [
  ['aller', '🚶', ['partir']], ['médecin', '🧑‍⚕️', ['docteur', 'medecin']], ['dentiste', '🦷'], ['hôpital', '🏥', ['hopital', 'clinique']],
  ['pharmacie', '💊', ['médicament', 'medicament']], ['magasin', '🛒', ['supermarché', 'supermarche', 'courses']], ['bus', '🚌'], ['frites', '🍟', ['frite']], ['train', '🚆'], ['avion', '✈️'],
  ['mosquée', '🕌', ['mosquee']], ['piscine', '🏊'], ['plage', '🏖️', ['mer']], ['coiffeur', '💇'], ['anniversaire', '🎂'], ['fête', '🎉', ['fete']],
  ['maintenant', '👉'], ['après', '⏭️', ['apres', 'ensuite', 'puis']], ['d’abord', '1️⃣', ['abord']], ['demain', '🌅'], ['aujourd’hui', '📅', ['aujourd hui']],
  ['matin', '🌞'], ['soir', '🌙'], ['nuit', '🌙'], ['attendre', '⏳', ['attend', 'attends']], ['habiller', '👕', ['habille', 'habiller']],
  ['chaussures', '👟', ['chaussure']], ['manteau', '🧥'], ['dents', '🪥', ['dent', 'brosser']], ['douche', '🚿'], ['lit', '🛏️'],
  ['grand-mère', '👵', ['grand mere']], ['grand-père', '👴', ['grand pere']], ['sœur', '👧', ['soeur']], ['frère', '👦', ['frere']],
  ['ami', '🧒', ['amie', 'copain', 'copine']], ['télé', '📺', ['tele', 'television']], ['téléphone', '📱', ['telephone']],
  ['calme', '🤫'], ['bravo', '👏'], ['gentil', '💛', ['gentille']], ['doucement', '🐢'], ['vite', '⚡'], ['ici', '📍'], ['avec', '🤝'],
];
export const extraConcepts = ({ excludedWords = [] } = {}) => {
  const excluded = new Set(Array.from(excludedWords || []).flatMap(nomsDe)); // Lot AL (A09-60) : « Médicament / Sirop » masque les deux mots
  const concepts = [
    ...EXTRA.map(([fr, emoji, alt = []]) => ({ id: `extra:${fr}`, fr, emoji, alt, extra: true })),
    ...CATALOG.map((c) => ({ id: `extra:${c.id}`, fr: c.fr, emoji: c.emoji, alt: [], extra: true })),
  ];
  return excluded.size ? concepts.filter((concept) => ![concept.fr, ...(concept.alt || [])].some((word) => excluded.has(normWord(word)))) : concepts;
};
