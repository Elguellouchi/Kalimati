// place-boards.js — Tableaux par lieu (dentiste, école, parc…) et tableaux express écrits par le parent.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : text-to-picto.js, section-i18n.js, texte-dit.js, mots-lieux.js.
// API exportée : cleanCustomBoards, boardItems, passingCard, titreDuLieu, titresTraduits, PLACES, PLACE_SETTING_KEY, BOARD_MAX_ITEMS, BOARD_MAX_TEXT, newBoardId.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-places.mjs, tools/test-lot-al-a21.mjs.
// v10.33 (pépites « Pages environnementales » TD Snap et « Tableau express » Cboard) :
// un tableau par lieu (dentiste, médecin, école…) qui remplace la grille le temps de la sortie.
// Les cartes de base ne bougent pas : la ligne « Je veux, Aide-moi, Encore… » reste en haut,
// et un toucher sur « ↩ » rend la grille habituelle. Les tableaux express du parent restent
// dans le téléphone (réglage « placeBoards »), sans prénom ni photo dans le code.
import { buildIndex, matchPictos, extraConcepts } from './text-to-picto.js';
import { getActiveLang } from './section-i18n.js';
import { noter } from './texte-dit.js';
import { TITRES_LIEUX } from './mots-lieux.js';

export const BOARD_MAX_ITEMS = 30; // cases d'un tableau
export const BOARD_MAX_TEXT = 600; // lettres d'un tableau express

// Lot AL (A21-22) : le nom d'un lieu ou d'une scène suit la langue de l'application, à l'écran et à la voix.
// En darija et en arabe, le nom français est traduit par l'écran (textes-ar-4.js), comme avant.
export function titreDuLieu(cle, fr) {
  const lang = getActiveLang();
  const mot = TITRES_LIEUX[lang]?.[cle];
  return mot ? noter(mot, lang) : fr;
}
export function titresTraduits(liste, prefixe = '') {
  for (const item of liste) {
    const fr = item.title;
    Object.defineProperty(item, 'title', { enumerable: true, get: () => titreDuLieu(`${prefixe}${item.id}`, fr) });
  }
  return liste;
}

// Chaque mot est retrouvé comme dans « Écrire une phrase en images » : d'abord une carte de Kalimati,
// sinon un mot dessiné du catalogue. Les mots sont écrits en français : ce sont les noms des cartes.
export const PLACES = titresTraduits([
  { id: 'dentiste', emoji: '🦷', title: 'Chez le dentiste', words: ['Bonjour', 'Attends', "J'ai mal", 'Peur', 'Calme', 'Ouvrir', 'bouche', 'dents', 'Eau', 'Fini', 'Encore', 'Câlin', 'Bravo', 'Merci', 'Au revoir'] },
  { id: 'medecin', emoji: '🧑‍⚕️', title: 'Chez le médecin', words: ['Bonjour', "J'ai mal", 'tête', 'ventre', 'main', 'Peur', 'Attends', 'Calme', 'Fatigué', 'pharmacie', 'Eau', 'Câlin', 'Fini', 'Merci', 'Au revoir'] },
  { id: 'ecole', emoji: '🏫', title: 'À l’école', words: ['Bonjour', 'Maîtresse', 'Aide-moi', 'Toilettes', 'Boire', 'Manger', 'Dessiner', 'crayon', 'cahier', 'livre', 'ciseaux', 'Jouer', 'Fatigué', 'Fini', 'Au revoir'] },
  { id: 'magasin', emoji: '🛒', title: 'Au magasin', words: ['Je veux', 'Biscuit', 'Chips', 'Jus', 'Banane', 'Pomme', 'Yaourt', 'Fromage', 'Gâteau', 'Lait', 'Attends', 'Encore', 'Non', 'Fini', 'Merci'] },
  { id: 'mosquee', emoji: '🕌', title: 'À la mosquée', words: ['Bonjour', 'Laver', 'mains', 'tapis', 'Calme', 'Attends', 'Papa', 'Toilettes', 'Boire', 'Fatigué', 'Fini', 'Au revoir'] },
  { id: 'parc', emoji: '🎠', title: 'Au parc', words: ['Jouer', 'Balançoire', 'toboggan', 'Ballon', 'Courir', 'Sauter', 'Encore', 'Attends', 'Boire', 'Toilettes', 'Fatigué', 'Maison', 'Fini'] },
  { id: 'restaurant', emoji: '🍔', title: 'Au restaurant', words: ['Je veux', 'Mcdo', 'frites', 'Coca-cola', 'Eau', 'Pain', 'Manger', 'Boire', 'Encore', 'Chaud', 'Froid', 'Toilettes', 'Fini', 'Merci'] },
  { id: 'coiffeur', emoji: '💇', title: 'Chez le coiffeur', words: ['Bonjour', 'cheveux', 'ciseaux', 'peigne', 'Peur', 'Calme', 'Attends', 'Froid', 'Chaud', 'Fini', 'Bravo', 'Au revoir'] },
  { id: 'voiture', emoji: '🚗', title: 'En voiture', words: ['Voiture', 'Attends', 'Musique', 'Tablette', 'Boire', 'Manger', 'Toilettes', 'Fatigué', 'Dormir', 'Maison', 'Fini'] },
]);

export const PLACE_SETTING_KEY = 'placeBoards';

// Liste propre des tableaux express (ce que le parent a écrit, nettoyé et borné).
export function cleanCustomBoards(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((b) => b && typeof b === 'object')
    .map((b) => ({ id: String(b.id || '').slice(0, 40), title: String(b.title || '').trim().slice(0, 40), emoji: String(b.emoji || '📌').slice(0, 8), text: String(b.text || '').slice(0, BOARD_MAX_TEXT) }))
    .filter((b) => b.id && b.title && b.text.trim())
    .slice(0, 20);
}

export const newBoardId = () => `express-${Date.now().toString(36)}`;

// Un mot (ou une ligne) par case. Pour un lieu fourni, chaque mot de la liste est cherché seul ;
// pour un tableau express, le parent peut séparer par des virgules ou des retours à la ligne.
// limit: Infinity rend aussi les mots en trop : l'écran peut dire combien ne seront pas montrés (A21-23).
export function boardItems(board, cards, wordsOf, { excludedWords = [], limit = BOARD_MAX_ITEMS } = {}) {
  const index = buildIndex([...cards, ...extraConcepts({ excludedWords })], (c) => (c.extra ? [c.fr, ...(c.alt || [])] : wordsOf(c)));
  const pieces = board.words ? board.words : String(board.text || '').split(/[\n,;]+/);
  const seen = new Set();
  const out = [];
  for (const piece of pieces) {
    for (const item of matchPictos(piece.trim(), index)) {
      const key = item.card ? item.card.id : `mot:${item.text.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(item);
    }
  }
  return out.slice(0, limit);
}

// Une case « mot dessiné » devient une carte de passage : elle peut entrer dans la phrase de l'enfant,
// elle parle avec la voix du téléphone, et n'est jamais enregistrée dans les cartes de base.
export function passingCard(item) {
  const c = item.card;
  return { id: c.id, fr: c.fr.charAt(0).toUpperCase() + c.fr.slice(1), emoji: c.emoji, cat: 'lieux', gram: 'noun', extra: true, gridRow: 0, gridCol: 0 };
}
