// word-of-week.js — Mot de la semaine (L7-01 à L7-09).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js (dayKey), compte-messages.js (messages et relectures).
// API exportée : cleanSheet, parseContent, visibleSheets, pickSheet, nextSheet, weekBounds, countWeek, weekSummary, videoProblemForWeek, CONTENT_URL…
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-word-of-week.mjs + tools/e2e/word-of-week.spec.mjs.
// Lot 7 — Mot de la semaine (L7-01 à L7-09).
// Ce module ne touche ni au DOM ni à la base : il nettoie le contenu, choisit la fiche,
// compte les mots du journal et prépare les réponses parent. Il est testé par
// tools/test-word-of-week.mjs. L'écran lui-même vit dans modules/word-week-screen.js.
import { dayKey } from './util.js';
import { trierMessages } from './compte-messages.js';

export const CONTENT_URL = './contenu/mot-semaine.json';
export const WORD_OF_WEEK_KEY = 'wordOfWeekId';
export const SHOW_UNREVIEWED_KEY = 'showUnreviewedContent';
export const WEEK_VIDEO_KEY = 'wordOfWeekVideo';
export const MAX_WEEK_VIDEO_BYTES = 400 * 1024 * 1024; // 5 minutes filmées sur un téléphone
const MAX_SHEETS = 200;

const text = (value, max) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const day = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || '')) ? String(value) : '');

// Une fiche valide : le mot, le titre, la raison, 3 jeux courts, 3 phrases modèles,
// le nom du relecteur (vide tant que l'orthophoniste n'a pas relu) et la date.
export function cleanSheet(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const wordId = text(raw.wordId, 64);
  const titre = text(raw.titre, 60);
  const pourquoi = text(raw.pourquoi, 240);
  const relecteur = text(raw.relecteur, 40);
  const jeux = Array.isArray(raw.jeux) ? raw.jeux.map((jeu) => text(jeu, 160)) : [];
  const phrasesModele = Array.isArray(raw.phrasesModele) ? raw.phrasesModele.map((phrase) => text(phrase, 120)) : [];
  if (!wordId || !titre || !pourquoi) return null;
  if (jeux.length !== 3 || jeux.some((jeu) => !jeu)) return null;
  if (phrasesModele.length !== 3 || phrasesModele.some((phrase) => !phrase)) return null;
  return { wordId, titre, pourquoi, jeux, phrasesModele, relecteur, date: day(raw.date) };
}

export function parseContent(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  for (const item of raw) {
    const sheet = cleanSheet(item);
    if (!sheet || seen.has(sheet.wordId)) continue;
    seen.add(sheet.wordId);
    out.push(sheet);
    if (out.length >= MAX_SHEETS) break;
  }
  return out;
}

const sheetIsReviewed = (sheet) => Boolean(sheet && sheet.relecteur);

// L7-02 : une fiche sans relecteur n'est visible qu'avec « Afficher les contenus non relus ».
export function visibleSheets(sheets, { showUnreviewed = false } = {}) {
  return (Array.isArray(sheets) ? sheets : []).filter((sheet) => sheetIsReviewed(sheet) || showUnreviewed);
}

export function pickSheet(sheets, wordId) {
  const list = Array.isArray(sheets) ? sheets : [];
  return list.find((sheet) => sheet.wordId === wordId) || list[0] || null;
}

// L7-06 : « suivant » suit l'ordre du fichier, puis revient au début.
export function nextSheet(sheets, currentWordId) {
  const list = Array.isArray(sheets) ? sheets : [];
  if (!list.length) return null;
  const index = list.findIndex((sheet) => sheet.wordId === currentWordId);
  return list[(index + 1) % list.length];
}

// Semaine du lundi au jour même (heure locale), pour le compteur L7-05.
export function weekBounds(date = new Date()) {
  const start = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const shift = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - shift);
  return { startDay: dayKey(start), endDay: dayKey(date) };
}

export function countWeek(entries, wordId, bounds = weekBounds()) {
  let shown = 0;
  let said = 0;
  for (const entry of trierMessages(entries).messages) { // 11.11 : relire la phrase avec ▶ ne dit pas le mot une deuxième fois
    if (!entry.wordIds.includes(wordId)) continue;
    if (typeof entry.day !== 'string' || entry.day < bounds.startDay || entry.day > bounds.endDay) continue;
    if (entry.source === 'modele') shown += 1;
    else if (entry.source === 'enfant') said += 1;
  }
  return { shown, said };
}

export function weekSummary({ shown = 0, said = 0 } = {}) {
  return `Montré ${shown} fois, dit seul ${said} fois.`;
}

// L7-08 : quatre réponses courtes, chacune avec sa source. Relues par un orthophoniste avant
// affichage (même règle que L7-02) ; tant que `relecteur` est vide, elles restent cachées.
// LClin-15 / LClin-03 : chaque réponse cite ses auteurs, l'année, le titre court, le type
// d'étude et un lien PubMed/DOI quand il existe. Texte provisoire : relecture orthophoniste requise.
export const QUESTIONS = Object.freeze([
  Object.freeze({
    question: 'Est-ce que l’appli empêche de parler ?',
    answer: 'Non. Montrer des images ne remplace pas la parole : cela l’accompagne.',
    source: 'Schlosser RW, Wendt O. Effects of augmentative and alternative communication intervention on speech production in children with autism: a systematic review. Am J Speech Lang Pathol. 2008;17(3):212-30.',
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/18663100/',
    sourceKind: 'Revue systématique — PMID 18663100',
    relecteur: '',
  }),
  Object.freeze({
    question: 'Parler darija et français, c’est trop ?',
    answer: 'Non. Deux langues à la maison n’empêchent pas de parler.',
    source: 'Drysdale H, van der Meer L, Kagohara D. Children with Autism Spectrum Disorder from Bilingual Families: a Systematic Review. Review Journal of Autism and Developmental Disorders. 2015;2(1):26-38.',
    sourceUrl: 'https://doi.org/10.1007/s40489-014-0032-7',
    sourceKind: 'Revue systématique — DOI 10.1007/s40489-014-0032-7',
    relecteur: '',
  }),
  Object.freeze({
    question: 'Combien de temps par jour ?',
    answer: 'Repère pratique, pas une preuve : 10 minutes par jour pour commencer, avec l’orthophoniste.',
    source: 'Repère pratique de l’équipe, pas une preuve scientifique.',
    sourceUrl: '',
    sourceKind: '',
    relecteur: '',
  }),
  Object.freeze({
    question: 'Et si mon enfant ne fait que demander ?',
    answer: 'C’est normal au début. Montrez aussi des mots pour commenter : « Regarde ! », « C’est joli ».',
    source: 'Conseil de l’équipe Kalimati, sans étude scientifique associée.',
    sourceUrl: '',
    sourceKind: '',
    relecteur: '',
  }),
]);

// L7-09 : vérifie la vidéo de jeu avant de la garder (jamais envoyée, jamais dans la sauvegarde).
export function videoProblemForWeek(file) {
  if (!file) return 'Choisissez ou filmez une vidéo.';
  if (file.type && !file.type.startsWith('video/')) return 'Ce fichier n’est pas une vidéo.';
  if (!file.size) return 'Vidéo vide.';
  if (file.size > MAX_WEEK_VIDEO_BYTES) return 'Vidéo trop lourde : gardez 5 minutes au maximum.';
  return '';
}
