// lexique-core.js — règles pures du lexique : relecture, fusion, places et filtres de la grille.
// v10.68 (vague 6) : l'import CSV, la validation et la génération ont quitté ce fichier pour
// ./lexique-import.js, chargé seulement par les outils. Ce qui reste ici tourne sur le premier écran.
// Dépendances : data.js, lexique-forms-data.js, carte-d-usine.js.
// API exportée : normalizeForbiddenText, containsForbiddenName, textProblem, computeReviewStatus,
//   isLexicallyCustomized, matchesHistoricalCard, sanitizeLexiconMetadata, mergeLexicalCard,
//   planLexiqueApplication, cardPassesReviewFilter, computeLexiqueStats, legacyIdOf, supprimeesUneParUne, LEVELS, ROLES, FUNCTIONS.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/e2e/lot3-lexique.spec.mjs, tools/test-lexique.mjs, tools/test-lot-al-a06.mjs, tools/test-reponses-p.mjs.
import { CATEGORIES, defaultCards } from '../data.js';
import { wordForms, hasForms, sanitizeForms } from './lexique-forms-data.js';
import { CHAMPS_POSES, aSonMediaOuMasquee, datesDeLot, lireValeursPosees, motDeLaFamille, toucheeParLaFamille, valeursPosees } from './carte-d-usine.js';

export const LEVELS = ['noyau', 'frange'];
export const ROLES = ['person', 'verb', 'noun', 'adj', 'social'];
export const FUNCTIONS = ['', 'demande', 'commentaire', 'refus', 'social', 'question'];
const CUSTOM_FIELDS = ['fr', 'dr', 'ar', 'emoji', 'gram', 'cat', 'sub', 'sayFr', 'sayAr'];

export function normalizeForbiddenText(text) {
  return String(text ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

export function containsForbiddenName(text, forbiddenNames = []) {
  const normalized = ` ${normalizeForbiddenText(text)} `;
  return forbiddenNames.some((name) => {
    const normalizedName = normalizeForbiddenText(name);
    if (!normalizedName) return false;
    if (normalized.includes(` ${normalizedName} `)) return true;
    return normalizedName.split(' ').some((token) => token && normalized.includes(` ${token} `));
  });
}

export function textProblem(value, names) {
  if (containsForbiddenName(value, names)) return 'nom_interdit';
  if (/(?:https?:\/\/|www\.)\S+/i.test(value)) return 'coordonnees_interdites';
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(value)) return 'coordonnees_interdites';
  if (/(?:\+?\d[\d\s().-]{5,}\d)/.test(value)) return 'coordonnees_interdites';
  return '';
}

export function computeReviewStatus({ relecteurFr = '', relecteurDr = '', dateRevision = '', secondVoice = '' } = {}) {
  if (!relecteurDr) return 'brouillon';
  if (relecteurFr && dateRevision && secondVoice && secondVoice !== relecteurFr && secondVoice !== relecteurDr) return 'relu-clinique';
  return 'relu-langue';
}

const GRID_SIZES = [2, 3, 4, 5];
const BASE_CATEGORY_IDS = new Set(CATEGORIES.map((category) => category.id));
const BASE_CARD_IDS = new Set(defaultCards().map((card) => card.id));

// Lot AL (A06-12) : trois cartes de départ ont un identifiant qu'un mot du lexique ne peut pas porter (« -- », tiret à la fin).
// Sans cette table, le lexique ne les reconnaissait pas et ajoutait une deuxième carte « Œuf », « C'est quoi ? », « Où est ? ».
const LEGACY_IDS = { 'w-manger-uf': 'c-manger--uf', 'w-base-c-est-quoi': 'c-base-c-est-quoi-', 'w-base-ou-est': 'c-base-ou-est-' };
export const legacyIdOf = (wordId) => LEGACY_IDS[wordId] || `c-${String(wordId || '').slice(2)}`;

function sameValue(left, right) {
  if (Object.is(left, right)) return true;
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false;
  if (Array.isArray(left) !== Array.isArray(right)) return false;
  const leftKeys = Object.keys(left).sort();
  const rightKeys = Object.keys(right).sort();
  return leftKeys.length === rightKeys.length && leftKeys.every((key, index) => key === rightKeys[index] && sameValue(left[key], right[key]));
}

function sameText(left, right) {
  return (left ?? '') === (right ?? '');
}

// 11.07 (réponse 62) : une carte corrigée par le lexique n'est plus prise pour une carte de la famille (voir carte-d-usine.js).
export function isLexicallyCustomized(card, baseline) {
  return motDeLaFamille(card, { usine: baseline || (BASE_CARD_IDS.has(card?.id) ? defaultCards().find((entry) => entry.id === card.id) : null) });
}

export function matchesHistoricalCard(card, word, defaults = defaultCards()) {
  if (!card || !word?.legacyId || card.id !== word.legacyId || String(card.id).startsWith('u-')) return false;
  if (card.wordId && card.wordId !== card.id) return false;
  if (!BASE_CATEGORY_IDS.has(word.categorie) || card.cat !== word.categorie) return false;
  const baseline = defaults.find((entry) => entry.id === card.id);
  if (!baseline || baseline.cat !== word.categorie) return false;
  return CUSTOM_FIELDS.every((field) => sameText(card[field], baseline[field]));
}

function reviewStatus(word) {
  return computeReviewStatus({
    relecteurFr: word.relecteurFr,
    relecteurDr: word.relecteurDr,
    dateRevision: word.dateRevision,
    secondVoice: word.secondVoice,
  });
}

// `touchee` : la famille a changé cette carte. Les dernières valeurs posées par le lexique (applied) restent alors celles d'avant.
function lexiconMetadata(word, card, revision, { baseline, touchee = false, lots } = {}) {
  const previous = card?.lexicon || {};
  const legacy = previous.legacy === true || Boolean(word.legacyId && card?.id === word.legacyId && baseline);
  const forms = wordForms(word);
  const applied = touchee || !baseline ? previous.applied : valeursPosees(word); // seulement pour une carte de départ : ailleurs, la marque suffit
  return {
    ...previous,
    forms,
    ...(applied ? { applied } : {}),
    owned: true,
    legacy,
    customized: motDeLaFamille(card, { usine: baseline, word, lots }),
    wordId: word.wordId,
    revision,
    niveau: word.niveau,
    palier: word.palier,
    fonction: word.fonction || '',
    sourceCategory: word.categorie,
    role: word.role,
    arStandard: word.arStandard || '',
    legacyFr: legacy ? (typeof previous.legacyFr === 'string' ? previous.legacyFr : baseline?.fr || '') : '',
    relecteurFr: word.relecteurFr || '',
    relecteurDr: word.relecteurDr || '',
    dateRevision: word.dateRevision || '',
    secondVoice: word.secondVoice || '',
    status: reviewStatus(word),
  };
}

const cleanLexiconText = (value, max) => {
  if (typeof value !== 'string' || textProblem(value, [])) return '';
  return value.slice(0, max);
};

export function sanitizeLexiconMetadata(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const wordId = typeof raw.wordId === 'string' && /^w-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(raw.wordId) && raw.wordId.length <= 80
    ? raw.wordId : '';
  if (!wordId) return null;
  const relecteurFr = typeof raw.relecteurFr === 'string' && /^[A-Z]{2,4}$/.test(raw.relecteurFr) ? raw.relecteurFr : '';
  const relecteurDr = typeof raw.relecteurDr === 'string' && /^[A-Z]{2,4}$/.test(raw.relecteurDr) ? raw.relecteurDr : '';
  const secondVoice = typeof raw.secondVoice === 'string' && /^[A-Z]{2,4}$/.test(raw.secondVoice) ? raw.secondVoice : '';
  const dateRevision = typeof raw.dateRevision === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(raw.dateRevision) && raw.dateRevision <= '9999-12-31' ? raw.dateRevision : '';
  const metadata = {
    owned: raw.owned === true,
    legacy: raw.legacy === true,
    customized: raw.customized === true,
    wordId,
    revision: typeof raw.revision === 'string' && /^[\w.:-]{1,80}$/.test(raw.revision) ? raw.revision : '',
    niveau: LEVELS.includes(raw.niveau) ? raw.niveau : 'noyau',
    palier: Number.isInteger(Number(raw.palier)) && Number(raw.palier) >= 1 && Number(raw.palier) <= 4 ? Number(raw.palier) : 1,
    fonction: FUNCTIONS.includes(raw.fonction) ? raw.fonction : '',
    sourceCategory: typeof raw.sourceCategory === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(raw.sourceCategory) && raw.sourceCategory.length <= 80
      ? raw.sourceCategory : '',
    role: ROLES.includes(raw.role) ? raw.role : 'noun',
    arStandard: cleanLexiconText(raw.arStandard, 40),
    legacyFr: cleanLexiconText(raw.legacyFr, 40),
    relecteurFr,
    relecteurDr,
    dateRevision,
    secondVoice,
  };
  const applied = lireValeursPosees(raw.applied, cleanLexiconText);
  if (applied) metadata.applied = applied;
  const forms = sanitizeForms(raw.forms, cleanLexiconText);
  if (hasForms(forms)) metadata.forms = forms;
  return { ...metadata, status: computeReviewStatus(metadata) };
}

// Le texte et le dessin d'une carte, tels que la famille peut les réécrire dans l'éditeur.
const FAMILY_TEXT = CUSTOM_FIELDS.filter((field) => field !== 'cat');

export function mergeLexicalCard(local, incoming, { defaultCards: defaults = defaultCards() } = {}) {
  const remoteLexicon = sanitizeLexiconMetadata(incoming?.lexicon);
  if (!local?.id || local.id !== incoming?.id || String(local.id).startsWith('u-') || !remoteLexicon?.owned) return null;
  if (local.cat !== incoming.cat || local.cat !== remoteLexicon.sourceCategory) return null;
  const localWordId = typeof local.lexicon?.wordId === 'string' ? local.lexicon.wordId : '';
  const localLexicon = localWordId ? sanitizeLexiconMetadata(local.lexicon) : null;
  if (localWordId && (!localLexicon || localWordId !== remoteLexicon.wordId)) return null;
  if (!localWordId) {
    const word = { wordId: remoteLexicon.wordId, legacyId: legacyIdOf(remoteLexicon.wordId), categorie: remoteLexicon.sourceCategory };
    if (!remoteLexicon.legacy || !matchesHistoricalCard(local, word, defaults)) return null;
  }
  const baseline = defaults.find((card) => card.id === local.id);
  const localCustomized = isLexicallyCustomized(local, baseline);
  // 11.07 (réponse 62) : l'autre téléphone, resté en 11.06, marque à tort une carte que le lexique d'ici vient de corriger.
  const customized = localCustomized || isLexicallyCustomized({ ...incoming, lexicon: { ...remoteLexicon, applied: remoteLexicon.applied || localLexicon?.applied } }, baseline);
  const localRank = localLexicon ? ['brouillon', 'relu-langue', 'relu-clinique'].indexOf(computeReviewStatus(localLexicon)) : -1;
  const remoteRank = ['brouillon', 'relu-langue', 'relu-clinique'].indexOf(computeReviewStatus(remoteLexicon));
  const source = remoteRank > localRank ? { card: incoming, lexicon: remoteLexicon } : { card: local, lexicon: localLexicon };
  const next = { ...local };
  // Une carte d'ici avec une photo ou une voix de la famille, ou masquée, garde son mot et son image (réponses 61 et 62).
  const recoitLeMot = !customized && source.card === incoming && !aSonMediaOuMasquee(local);
  if (recoitLeMot) {
    for (const field of CHAMPS_POSES) if (Object.hasOwn(incoming, field)) next[field] = incoming[field];
  } else if (customized && !localCustomized) {
    // Lot AL (A06-20) : le mot a été réécrit par la famille sur l'autre téléphone, celui d'ici est resté d'usine. Avant, la carte
    // était marquée « personnalisée » ici avec l'ancien texte : le mot de la famille n'arrivait jamais.
    for (const field of FAMILY_TEXT) if (Object.hasOwn(incoming, field)) next[field] = incoming[field];
  }
  next.lexicon = {
    ...source.lexicon,
    customized,
    status: computeReviewStatus(source.lexicon),
  };
  const applied = recoitLeMot && baseline ? lireValeursPosees(next, cleanLexiconText) : localLexicon?.applied;
  if (applied) next.lexicon.applied = applied; else delete next.lexicon.applied;
  const localUpdatedAt = Number(local.updatedAt);
  const remoteUpdatedAt = Number(incoming.updatedAt);
  if (Number.isFinite(localUpdatedAt) || Number.isFinite(remoteUpdatedAt)) {
    next.updatedAt = Math.max(Number.isFinite(localUpdatedAt) ? localUpdatedAt : 0, Number.isFinite(remoteUpdatedAt) ? remoteUpdatedAt : 0);
  }
  return next;
}

function validPlace(place, cols, maxRows = Infinity) {
  return Boolean(place) && Number.isInteger(place.row) && Number.isInteger(place.col)
    && place.row >= 1 && place.row <= maxRows && place.col >= 1 && place.col <= cols;
}

function placeKey(category, cols, place) {
  return `${category}|${cols}|${place.row}:${place.col}`;
}

function firstFreePlace(occupied, category, cols, maxRows) {
  for (let row = 1; row <= maxRows; row += 1) {
    for (let col = 1; col <= cols; col += 1) {
      const place = { row, col };
      if (!occupied.has(placeKey(category, cols, place))) return place;
    }
  }
  return null;
}

// Lot AL (A06-18) : `marks` = réglage « syncDeleted » ({ 'cards:ID': date }). Rend les cartes que l'adulte a supprimées une à une : elles ne
// reviennent jamais avec « Appliquer le lexique ». Les mots partis ensemble par « Retirer les mots ajoutés » portent tous la même date
// (deux suppressions à la main ne tombent jamais sur la même milliseconde) : ceux-là peuvent revenir si l'adulte applique de nouveau.
export function supprimeesUneParUne(marks) {
  const dates = new Map();
  const list = Object.entries(marks || {}).filter(([key]) => key.startsWith('cards:')).map(([key, date]) => [key.slice(6), date]);
  for (const [id, date] of list) if (id.startsWith('w-')) dates.set(date, (dates.get(date) || 0) + 1);
  return new Set(list.filter(([id, date]) => !id.startsWith('w-') || dates.get(date) < 2).map(([id]) => id));
}

// `supprimees` : cartes à ne pas ramener. Le plan ne date jamais une carte (A06-19) : la date de modification est celle de la famille, et
// appliquer le lexique n'est pas un choix de la famille. Une date écrite en texte par une ancienne version ne vaut rien : elle est retirée.
// 11.07 (réponses 61 et 62) : à chaque application, une carte jamais touchée par la famille prend le mot, l'image et la couleur du lexique.
// Une carte touchée ne bouge pas (`photos`, `voix` : voir carte-d-usine.js).
export function planLexiqueApplication({
  words = [],
  cards = [],
  cols,
  revision = '',
  supprimees = new Set(),
  maxRows = Infinity,
  defaultCards: defaults = defaultCards(),
  photos,
  voix,
} = {}) {
  const additions = [];
  const updates = [];
  const conflicts = [];
  const changed = [];
  const report = { total: words.length, additions: 0, updates: 0, conflicts: 0, moved: 0, customizedPreserved: 0, unchanged: 0, deleted: 0 };
  if (!GRID_SIZES.includes(cols)) {
    for (const word of words) conflicts.push({ wordId: word.wordId, reason: 'taille_active_invalide' });
    report.conflicts = conflicts.length;
    return { changed, additions, updates, conflicts, report };
  }
  const rowLimit = Number.isInteger(maxRows) && maxRows > 0 ? maxRows : Infinity;
  const occupied = new Set();
  const byLexiconId = new Map();
  const byCardId = new Map();
  const defaultsById = new Map(defaults.map((card) => [card.id, card]));
  const lots = datesDeLot(cards);
  let nextOrder = 0;

  for (const card of cards) {
    if (Number.isFinite(card.order)) nextOrder = Math.max(nextOrder, card.order);
    if (!byCardId.has(card.id)) byCardId.set(card.id, []);
    byCardId.get(card.id).push(card);
    const wordId = card.lexicon?.wordId;
    if (wordId && !String(card.id).startsWith('u-')) {
      if (!byLexiconId.has(wordId)) byLexiconId.set(wordId, []);
      byLexiconId.get(wordId).push(card);
    }
    for (const size of GRID_SIZES) {
      const place = card.positions?.[String(size)];
      if (validPlace(place, size, rowLimit)) occupied.add(placeKey(card.cat, size, place));
    }
  }

  for (const word of words) {
    let card = null;
    let identityConflict = '';
    const exact = byLexiconId.get(word.wordId) || [];
    if (exact.length > 1) identityConflict = 'identite_dupliquee';
    else if (exact.length === 1) card = exact[0];
    else if (word.legacyId) {
      const historical = (byCardId.get(word.legacyId) || []).filter((entry) => matchesHistoricalCard(entry, word, defaults));
      if (historical.length > 1) identityConflict = 'identite_dupliquee';
      else if (historical.length === 1) card = historical[0];
    }
    if (identityConflict) {
      conflicts.push({ wordId: word.wordId, reason: identityConflict });
      continue;
    }
    if (!card && byCardId.has(word.wordId)) {
      conflicts.push({ wordId: word.wordId, reason: 'identite_presente' });
      continue;
    }
    // Lot AL (A06-11) : la famille a déjà cette carte, avec son propre mot ou dans un autre dossier. Aucun double n'est ajouté.
    if (!card && word.legacyId && byCardId.has(word.legacyId)) {
      report.customizedPreserved += 1;
      continue;
    }
    if (!card && (supprimees.has(word.wordId) || (word.legacyId && supprimees.has(word.legacyId)))) {
      report.deleted += 1;
      continue;
    }

    if (card) {
      if (card.cat !== word.categorie) {
        conflicts.push({ wordId: word.wordId, cardId: card.id, reason: 'categorie_differente' });
        continue;
      }
      const baseline = defaultsById.get(card.id);
      const touchee = toucheeParLaFamille(card, word, { usine: baseline, photos, voix, lots });
      const lexicon = lexiconMetadata(word, card, revision, { baseline, touchee, lots });
      const posees = valeursPosees(word);
      const next = { ...card, ...(touchee ? {} : posees), lexicon };
      if (!card.wordId && lexicon.legacy) next.wordId = card.id;
      const lexicalChange = [...CHAMPS_POSES, 'lexicon', 'wordId'].some((field) => !sameValue(card[field], next[field]));
      if (!lexicalChange) {
        report.unchanged += 1;
        continue;
      }
      if (typeof next.updatedAt === 'string') next.updatedAt = null;
      updates.push(next);
      changed.push(next);
      if (lexicon.customized || CHAMPS_POSES.some((field) => !sameText(next[field], posees[field]))) report.customizedPreserved += 1;
      continue;
    }

    const positions = {};
    let moved = false;
    let noSpace = false;
    for (const size of GRID_SIZES) {
      const desired = word.positions?.[String(size)];
      let place = validPlace(desired, size, rowLimit) && !occupied.has(placeKey(word.categorie, size, desired)) ? desired : null;
      if (!place) {
        place = firstFreePlace(occupied, word.categorie, size, rowLimit);
        moved = true;
      }
      if (!place) {
        noSpace = true;
        break;
      }
      positions[String(size)] = { row: place.row, col: place.col };
    }
    if (noSpace) {
      conflicts.push({ wordId: word.wordId, reason: 'espace_epuise' });
      continue;
    }
    for (const size of GRID_SIZES) occupied.add(placeKey(word.categorie, size, positions[String(size)]));
    nextOrder += 1;
    const activePlace = positions[String(cols)];
    const newCard = {
      id: word.wordId,
      wordId: word.wordId,
      cat: word.categorie,
      fr: word.fr,
      dr: word.drLat,
      ar: word.drAr,
      emoji: word.emoji,
      gram: word.role,
      sub: '',
      sayFr: '',
      sayAr: '',
      photo: null,
      video: null,
      audios: {},
      hidden: false,
      order: nextOrder,
      positions,
      gridRow: activePlace.row,
      gridCol: activePlace.col,
      visualKey: null,
      lexicon: lexiconMetadata(word, null, revision),
      updatedAt: null,
    };
    additions.push(newCard);
    changed.push(newCard);
    if (moved) report.moved += 1;
  }

  report.additions = additions.length;
  report.updates = updates.length;
  report.conflicts = conflicts.length;
  return { changed, additions, updates, conflicts, report };
}

export function cardPassesReviewFilter(card, { parent = false, onlyReviewed = false } = {}) {
  if (card.hidden === true) return false;
  if (parent) return true;
  const lexicon = card.lexicon;
  if (!lexicon?.owned || lexicon.customized === true || lexicon.legacy === true) return true;
  if (String(card.id).startsWith('u-') || BASE_CARD_IDS.has(card.id)) return true;
  const status = computeReviewStatus({
    relecteurFr: lexicon.relecteurFr,
    relecteurDr: lexicon.relecteurDr,
    dateRevision: lexicon.dateRevision,
    secondVoice: lexicon.secondVoice,
  });
  // Décision d'Aziz du 05/12 : un mot nouveau non relu par 2 orthophonistes (statut
  // « relu-clinique ») reste caché aux familles, même si le réglage « Afficher les
  // contenus non relus » est activé. Les mots déjà publiés et les cartes modifiées par
  // la famille ne sont pas concernés (legacy / customized ci-dessus).
  return status === 'relu-clinique';
}

export function computeLexiqueStats(words = [], cards = [], categories = []) {
  const byStatus = { brouillon: 0, 'relu-langue': 0, 'relu-clinique': 0 };
  const byPalier = { 1: 0, 2: 0, 3: 0, 4: 0 };
  const byCategory = {};
  const byFunction = {};
  const sourceIds = new Set(words.map((word) => word.wordId));
  const appliedIds = new Set();
  for (const category of categories) byCategory[category.id] = 0;
  for (const word of words) {
    const status = reviewStatus(word);
    byStatus[status] += 1;
    byPalier[word.palier] = (byPalier[word.palier] || 0) + 1;
    byCategory[word.categorie] = (byCategory[word.categorie] || 0) + 1;
    const fonction = word.fonction || 'non-classe';
    byFunction[fonction] = (byFunction[fonction] || 0) + 1;
  }
  for (const card of cards) {
    if (card.lexicon?.owned && sourceIds.has(card.lexicon.wordId)) appliedIds.add(card.lexicon.wordId);
  }
  return { total: words.length, applied: appliedIds.size, byStatus, byPalier, byCategory, byFunction };
}
