// carte-partagee.js — Lot AL (A18-02, A18-05, A18-06, A18-31, A18-38, A18-39) : ce qu'une carte emporte quand une grille
// part (QR, lien, fichier OBF) et ce qui est accepté quand une grille arrive. Une seule règle pour les trois formats.
// Dépendances : ../data.js, mots-corriges.js (cartes renommées). Aucun écran, aucune base, aucun réseau.
// API exportée : GRILLE, cut, cleanTextValue, cardPlace, placerCartes, placesRecues, emojiSur, safeVisualId, creerCatalogue,
//   estMoi, nomsPrives, sansPrenom, ficheDuMot, lireFiche, carteRecue.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-lot-al-a18.mjs, tools/test-obf-*.mjs, tools/test-qr-*.mjs, tools/test-share-link-privacy.mjs.
//
// Vie privée : une carte ne donne que son mot, sa place, son dessin, sa darija, son arabe et son rôle. Les photos, vidéos et
// voix ne sont jamais lues ici. Le prénom de l'enfant et ceux de la famille (profil) sont retirés.
import { GRAMMAR, defaultCards } from '../data.js';
import { CARTES_RENOMMEES, ancienNom } from './mots-corriges.js';

export const GRILLE = Object.freeze({ boutons: 500, lignes: 100, colonnes: 20, mot: 40, tailles: [2, 3, 4, 5] });

// ---------- 1. Textes ----------
// Caractères de commande et marques qui retournent le sens de lecture : jamais dans un mot reçu.
const CONTROL_CHARS = /[\p{Cc}\u202A-\u202E\u2066-\u2069]/gu;
// Coupe par signe entier : un émoji n'est jamais coupé en deux (A18-38).
export const cut = (text, max) => [...String(text ?? '')].slice(0, max).join('').replace(/\u200D$/, '');
export const cleanTextValue = (value, max = GRILLE.mot) => cut(String(value ?? '').replace(CONTROL_CHARS, ' ').replace(/\s+/g, ' ').trim(), max).trim();

const texteRecu = (value, max) => (typeof value === 'string' ? cleanTextValue(value, max) : '');
// Un dessin : un ou plusieurs émojis, 16 unités au plus. Ni lettre, ni chiffre seul, ni balise.
export function emojiSur(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length > 16 || !/^[\p{Extended_Pictographic}\p{Emoji_Component}]+$/u.test(text)) return '';
  return /[\p{Extended_Pictographic}\p{Regional_Indicator}\u20E3]/u.test(text) ? text : '';
}

// Nom d'un dessin de la base : nom simple, jamais une adresse ni un chemin. « person:constructor » désigne un morceau du
// navigateur, pas un dessin : il rendait le dossier impossible à ouvrir (A18-10).
export function safeVisualId(value) {
  const id = String(value ?? '').trim();
  if (!/^[A-Za-z0-9][A-Za-z0-9:._-]{0,79}$/.test(id)) return '';
  if (id.includes('..') || id.split(':').some((part) => part in {})) return '';
  return id;
}

// ---------- 2. Places ----------
const placeValide = (place, cols, lignes = Infinity) => Boolean(place) && Number.isInteger(place.row) && Number.isInteger(place.col)
  && place.row >= 1 && place.row <= lignes && place.col >= 1 && place.col <= cols;

export function cardPlace(card, cols, lignes = GRILLE.lignes) {
  const saved = card && card.positions && typeof card.positions === 'object' ? card.positions[String(cols)] : null;
  if (placeValide(saved, cols, lignes)) return { row: saved.row, col: saved.col };
  if (placeValide({ row: card?.gridRow, col: card?.gridCol }, cols, lignes)) return { row: card.gridRow, col: card.gridCol };
  return null;
}

// Deux passages (A18-31) : les cartes qui ont une place la gardent ; les autres prennent ensuite la première case libre.
export function placerCartes(souhaits, cols) {
  const prises = new Set();
  const cle = (place) => `${place.row}:${place.col}`;
  const places = souhaits.map((place) => {
    if (!placeValide(place, cols) || prises.has(cle(place))) return null;
    prises.add(cle(place));
    return { row: place.row, col: place.col };
  });
  let index = 0;
  return places.map((place) => {
    if (place) return place;
    for (;;) {
      const libre = { row: Math.floor(index / cols) + 1, col: (index % cols) + 1 };
      index += 1;
      if (!prises.has(cle(libre))) { prises.add(cle(libre)); return libre; }
    }
  });
}

// Places d'une grille reçue pour la taille de CE téléphone. Quand la grille est prévue pour une autre taille de l'application,
// sa place d'origine est gardée aussi (A18-03) : elle sera exacte le jour où l'adulte choisit cette taille.
export function placesRecues(souhaits, { cols, origine }) {
  const ici = placerCartes(souhaits, cols);
  const la = origine !== cols && GRILLE.tailles.includes(origine) ? placerCartes(souhaits, origine) : null;
  return ici.map((place, i) => ({ ...place, positions: { [String(cols)]: { ...place }, ...(la ? { [String(origine)]: la[i] } : {}) } }));
}

// ---------- 3. Mots connus de l'application ----------
const cleMot = (text) => cleanTextValue(text, 60).toLowerCase();
const memeMot = (a, b) => cleMot(a) === cleMot(b);
const MOI = 'c-personnes-moi';
export const estMoi = (card) => card?.id === MOI || card?.wordId === MOI || /\(Moi\)\s*$/.test(card?.fr || '');

// lexique : les mots de lexique-data.js (LEXIQUE.words), si l'appelant les a chargés.
export function creerCatalogue(lexique = []) {
  const parId = new Map();
  const parMot = new Map();
  const ajouter = (id, mot) => {
    if (parId.has(id)) return;
    const entree = { id, visualKey: null, sayFr: '', sayAr: '', ...mot };
    parId.set(id, entree);
    const cle = cleMot(entree.fr);
    const jumeau = parMot.get(cle);
    // Un même mot français pour deux sens (orange, le fruit ou la couleur) : sans identifiant, on ne choisit pas.
    if (jumeau === undefined) parMot.set(cle, entree);
    else if (jumeau && (jumeau.ar !== entree.ar || jumeau.gram !== entree.gram)) parMot.set(cle, null);
  };
  for (const card of defaultCards()) {
    if (card.id === MOI) ajouter(MOI, { fr: 'Moi', dr: card.dr, ar: card.ar, emoji: card.emoji, gram: card.gram, visualKey: card.visualKey });
    else ajouter(card.id, { fr: card.fr, dr: card.dr, ar: card.ar, emoji: card.emoji, gram: card.gram, visualKey: card.visualKey, sayFr: card.sayFr, sayAr: card.sayAr });
  }
  for (const mot of Array.isArray(lexique) ? lexique : []) {
    if (parId.has(mot.legacyId)) parId.set(mot.wordId, parId.get(mot.legacyId));
    else ajouter(mot.wordId, { fr: mot.fr, dr: mot.drLat, ar: mot.drAr, emoji: mot.emoji, gram: mot.role });
  }
  // 11.07 (réponse 10) : une ancienne grille écrit « Donner » : la carte « Donne-moi » lui donne toujours sa darija et son dessin.
  for (const { ids, de } of CARTES_RENOMMEES) if (!parMot.has(cleMot(de[0])) && parId.has(ids[0])) parMot.set(cleMot(de[0]), parId.get(ids[0]));
  return { mot: (id) => parId.get(id) || null, texte: (fr) => parMot.get(cleMot(fr)) || null };
}
const DEPART = creerCatalogue();
const identites = (card) => [card?.id, card?.wordId, card?.lexicon?.wordId].filter((id) => typeof id === 'string' && /^[cw]-/.test(id));

// ---------- 4. Prénoms ----------
const plat = (text) => String(text ?? '').normalize('NFKD').toLowerCase().replace(/\p{M}/gu, '');
// Prénoms du profil à ne jamais envoyer. « Maman » ou « Papa » écrits dans le profil sont des mots, pas des prénoms.
export function nomsPrives(profile = {}) {
  return [...new Set([profile.name, profile.sister, profile.father, profile.mother, profile.psy]
    .flatMap((nom) => { const mots = cleanTextValue(nom, 60).split(' '); return [mots.join(' '), ...mots]; })
    .filter((nom) => plat(nom).replace(/[^\p{L}]/gu, '').length >= 2 && !DEPART.texte(nom) && !/^(?:mon|ma|mes|le|la|les|de|du|des|et|dr|mme|mr|ben|bent|el|al)$/i.test(nom)))]
    .sort((a, b) => b.length - a.length);
}
function porteUnPrenom(text, prenoms) {
  const entier = ` ${plat(text).replace(/[^\p{L}]+/gu, ' ').trim()} `;
  return prenoms.some((nom) => { const cle = plat(nom).replace(/[^\p{L}]+/gu, ' ').trim(); return cle && entier.includes(` ${cle} `); });
}
const LIEN = /^(?:de|du|des|d|à|a|et|avec|pour|chez)$/i;
// « Vélo de Prénom » → « Vélo ». Rend '' s'il ne reste aucun mot.
export function sansPrenom(text, prenoms = []) {
  if (!prenoms.length || !porteUnPrenom(text, prenoms)) return cleanTextValue(text, 60);
  const cles = new Set(prenoms.flatMap((nom) => plat(nom).split(/[^\p{L}]+/u)).filter(Boolean));
  const garde = [];
  for (const bout of String(text).split(/([^\p{L}\p{M}]+)/u)) {
    if (!cles.has(plat(bout))) { garde.push(bout); continue; }
    while (garde.length && !/\p{L}/u.test(garde.at(-1))) garde.pop(); // l'espace, l'apostrophe, puis « de », « d' », « et »
    if (garde.length && LIEN.test(garde.at(-1))) garde.pop();
  }
  const net = cleanTextValue(garde.join('').replace(/\(\s*\)|«\s*»/g, ' '), 60).replace(/^(?:[\s'’,:;·–—_-]+|et\s+)+/iu, '').replace(/[\s'’,:;·–—_-]+$/u, '');
  return /\p{L}{2}/u.test(net) ? net : '';
}

// ---------- 5. Départ : ce qu'une carte donne ----------
// Rend { mot, dit, plus: { m, e, g, d, a } } ou null si la carte n'a rien à donner. m : mot connu de l'application (l'autre
// téléphone a déjà sa darija et son dessin) ; e, g, d, a : dessin, rôle, darija en lettres latines et arabes, seulement s'ils diffèrent.
export function ficheDuMot(card, { prenoms = [], catalogue = DEPART, max = GRILLE.mot } = {}) {
  if (!card || typeof card !== 'object') return null;
  if (estMoi(card)) return { mot: 'Moi', dit: '', plus: { m: MOI } };
  const connu = identites(card).map((id) => catalogue.mot(id)).find(Boolean) || null;
  const ecrit = cleanTextValue(card.fr, max);
  let mot = ecrit;
  if (!(connu && memeMot(connu.fr, ecrit)) && porteUnPrenom(ecrit, prenoms)) {
    mot = cleanTextValue(connu && identites(card)[0] === card.id ? connu.fr : sansPrenom(ecrit, prenoms), max); // carte « Sœur » au nom de la sœur → « Sœur / Frère »
  }
  if (!mot) return null;
  const net = mot === ecrit;
  const permis = (text) => (net && text && !porteUnPrenom(text, prenoms) ? text : '');
  const plus = {};
  const meme = connu && memeMot(connu.fr, mot) ? connu : null;
  if (meme) plus.m = meme.id;
  // 11.07 (réponse 10) : un téléphone resté en 11.06 ne connaît pas « Donne-moi » : la fiche emporte aussi la darija et le dessin.
  const deja = meme && !CARTES_RENOMMEES.some(({ ids }) => ids.includes(meme.id)) ? meme : null;
  const emoji = emojiSur(card.emoji);
  const gram = Object.keys(GRAMMAR).includes(card.gram) ? card.gram : 'noun';
  const dr = permis(cleanTextValue(card.dr, GRILLE.mot));
  const ar = permis(cleanTextValue(card.ar, GRILLE.mot));
  if (emoji && emoji !== deja?.emoji) plus.e = emoji;
  if (gram !== (deja?.gram || 'noun')) plus.g = gram;
  if (dr && dr !== deja?.dr) plus.d = dr;
  if (ar && ar !== deja?.ar) plus.a = ar;
  return { mot, dit: permis(cleanTextValue(card.sayFr, 60)), plus };
}

// ---------- 6. Arrivée : tout est vérifié, rien n'est cru sur parole ----------
export function lireFiche(raw) {
  const source = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const fiche = {};
  if (typeof source.m === 'string' && /^[cw]-[a-z0-9-]{1,78}$/.test(source.m)) fiche.m = source.m;
  if (emojiSur(source.e)) fiche.e = emojiSur(source.e);
  if (Object.keys(GRAMMAR).includes(source.g)) fiche.g = source.g;
  if (texteRecu(source.d, GRILLE.mot)) fiche.d = texteRecu(source.d, GRILLE.mot);
  if (texteRecu(source.a, GRILLE.mot)) fiche.a = texteRecu(source.a, GRILLE.mot);
  return fiche;
}

// Fabrique une carte NEUVE. Ordre : ce que la grille dit, puis la même carte sur ce téléphone (mot de la famille), puis le
// catalogue de l'application. Une ancienne grille, sans fiche, retrouve son mot par son texte français.
export function carteRecue({ id, cat, order, mot: ecrit, fiche = {}, image = '', place, dit = '', catalogue = DEPART, locales = [] }) {
  const parId = fiche.m ? catalogue.mot(fiche.m) : null;
  // « Donner » venu d'un téléphone en 11.06, sans darija changée par la famille : c'est « Donne-moi ».
  const mot = parId && !fiche.d && !fiche.a && ancienNom(parId.id, ecrit) ? parId.fr : ecrit;
  const connu = parId && memeMot(parId.fr, mot) ? parId : catalogue.texte(mot);
  const ici = connu ? locales.find((card) => card && card.id === connu.id && memeMot(card.fr, mot)) : null;
  const choix = (champ, cle) => fiche[cle] || ici?.[champ] || connu?.[champ] || '';
  const arabe = /[\u0600-\u06FF]/.test(mot) ? mot : '';
  return {
    id,
    wordId: connu ? connu.id : id,
    cat,
    fr: mot,
    sub: '',
    dr: choix('dr', 'd'),
    ar: choix('ar', 'a') || arabe,
    emoji: choix('emoji', 'e'),
    gram: choix('gram', 'g') || 'noun',
    visualKey: safeVisualId(image) || connu?.visualKey || null,
    sayFr: /[\u0600-\u06FF]/.test(dit) ? '' : (dit || connu?.sayFr || ''),
    sayAr: /[\u0600-\u06FF]/.test(dit) ? dit : (connu?.sayAr || ''),
    photo: null,
    video: null,
    audios: {},
    order,
    gridRow: place.row,
    gridCol: place.col,
    positions: place.positions,
    hidden: false,
  };
}
