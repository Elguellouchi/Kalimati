// lexique-view.js — écran adulte « Lexique relu » : applique le lexique aux cartes, règle la relecture obligatoire et la teinte des émojis.
// v10.62 : en-tête de documentation ajouté.
// v10.69 : la pastille de statut vit dans ./lexicon-badge.js ; cet écran (chargé à la demande) importe les mots.
// v10.80 : la liste complète des mots quitte le chargement ; « Chercher un mot » la remplace (Lot K, K3).
// Lot AL (A06-13, A06-18) : l'adulte confirme avant l'ajout, peut retirer les mots ajoutés, et aucune carte présente ne change de place.
// Dépendances : ../db.js, ../data.js, ./util.js, ./voice-packs.js, ./error-log.js, ./idb-crypto.js, ./lexique-rules.js, ./lexique-core.js, ./lexique-data.js, ./lexicon-badge.js, ./lexique-search.js, ./grid-layout.js, ./languages.js, ./emoji-skin-tone.js, ./intl-format.js.
// API exportée : lexiqueScreen, toutesLesPlaces, motsRetirables.
// État partagé : nav.state.lang, nav.state.cols, nav.state.cards (écrit), nav.state.onlyReviewed (écrit), nav.state.emojiSkinTone (écrit).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (lexique_…_failed), sans mot ni nom.
// Tests : tools/e2e/lot3-lexique.spec.mjs, tools/test-theme.mjs, tools/test-lot-al-a06.mjs.

import * as db from '../db.js';
import { cardAudio, visualKeyOf } from '../data.js';
import { h, btn } from './util.js';
import { cartesAvecVoixAmazighe } from './voice-packs.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { ILLISIBLE } from './idb-crypto.js';
import { allCategories, cardPassesReviewFilter, planLexiqueApplication, computeLexiqueStats, supprimeesUneParUne } from './lexique-rules.js';
import { normalizeForbiddenText } from './lexique-core.js';
import { LEXIQUE } from './lexique-data.js';
import { STATUS_LABELS } from './lexicon-badge.js';
import { lexiqueSearch } from './lexique-search.js';
import { GRID_SIZES, assignPositions, layoutFingerprint } from './grid-layout.js';
import { categoryName, isAmazighLang, isExtraLang } from './languages.js';
import { SKIN_TONES, SKIN_TONE_LABELS, setEmojiSkinTone } from './emoji-skin-tone.js';
import { formatNumber, sortByLocale } from './intl-format.js';

// L16-06 : répartition des mots par fonction de communication.
const FUNCTION_LABELS = {
  'non-classe': 'Non classé',
  demande: 'Demande',
  commentaire: 'Commentaire',
  refus: 'Refus',
  social: 'Social',
  question: 'Question',
};

// P11 : chaque statut de relecture est expliqué en une phrase, sans couleur seule.
const STATUS_EXPLAIN = {
  'relu-clinique': { lead: '✅', text: 'Relecture FR + darija + date + 2e voix' },
  'relu-langue': { lead: '🔎', text: 'Relecture darija seulement' },
  brouillon: { lead: '✏️', text: 'Pas encore relu' },
};

function stat(label, key, value, lang = 'fr') {
  return h('div', { class: 'lexique-stat' }, h('span', {}, label), h('strong', { dataset: { stat: key } }, formatNumber(value, lang)));
}

// P11 : une ligne « statut + définition + vrai compte », jamais une couleur seule.
function statusRow(key, value, lang = 'fr') {
  const explain = STATUS_EXPLAIN[key] || STATUS_EXPLAIN.brouillon;
  const label = (STATUS_LABELS[key] || '').replace(/^\S+\s/, '');
  return h('div', { class: 'lexique-stat lexique-status' },
    h('span', { class: 'lexique-status-lead', 'aria-hidden': 'true' }, explain.lead),
    h('div', { class: 'grow lexique-status-text' },
      h('b', {}, h('span', {}, label)),
      h('small', {}, explain.text)),
    h('strong', { dataset: { stat: `status-${key}` } }, formatNumber(value, lang)));
}

function categoryLabel(id, lang = 'fr') {
  const category = allCategories.find((entry) => entry.id === id);
  return category ? `${category.emoji || ''} ${categoryName(category, lang)}`.trim() : id;
}

const noter = (code, error, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/lexique-view.js', sev });
// Mémoire pleine et mode secours ont déjà une phrase pour le parent ; tout autre message technique reste au journal.
const phrase = (error) => (['QuotaExceededError', 'ModeSecoursError'].includes(error?.name) ? error.message : 'Réessayez dans un instant.');

// ---------- Avant d'ajouter des mots (Lot AL, A06-13) ----------
// Les places des autres tailles de grille ne sont calculées qu'à leur première utilisation. Une famille en 4 colonnes n'avait donc rien de
// réservé en 2, 3 et 5 : les mots ajoutés prenaient ces cases, et « McDo » passait de la ligne 3 à la ligne 37 au changement de taille.
// Ici chaque carte reçoit d'abord toutes ses places, celles qu'elle aurait eues sans le lexique. Une place déjà écrite ne bouge jamais.
export function toutesLesPlaces(cards, cols) {
  const actives = assignPositions(cards, cols);
  let out = actives;
  for (const size of GRID_SIZES.filter((n) => n !== Number(cols))) {
    const key = String(size);
    const places = new Map(assignPositions(actives, size).map((card) => [card.id, card.positions?.[key]]));
    out = out.map((card) => {
      const place = places.get(card.id);
      const now = card.positions?.[key];
      return !place || (now && now.row === place.row && now.col === place.col) ? card : { ...card, positions: { ...card.positions, [key]: place } };
    });
  }
  return out;
}

async function preparer(cols) {
  const [cards, marks] = await Promise.all([db.getAllCards(), db.getSetting('syncDeleted')]);
  const placees = toutesLesPlaces(cards, cols);
  const plan = planLexiqueApplication({ words: LEXIQUE.words, cards: placees, cols, revision: LEXIQUE.revision, supprimees: supprimeesUneParUne(marks) });
  const neuves = new Map(plan.changed.map((card) => [card.id, card]));
  const rangees = placees.map((card) => neuves.get(card.id) || card);
  const avant = new Map(cards.map((card) => [card.id, card]));
  return {
    plan,
    cards,
    toutes: [...rangees, ...plan.additions],
    aEcrire: [...rangees.filter((card) => card !== avant.get(card.id)), ...plan.additions],
  };
}

// ---------- Retirer les mots ajoutés (Lot AL, A06-18) ----------
// Seulement les mots posés par le lexique et jamais touchés par la famille. Reste toujours : une carte avec une photo, une vidéo ou une voix
// (même illisible aujourd'hui), un mot réécrit, une carte masquée, un mot que l'enfant voit déjà, un mot utilisé dans un tableau ou une scène.
// `photos` : clés des images partagées. `voix` : cartes avec une voix amazighe de la famille. `textes` : réglages où un adulte a pu choisir un mot (tableaux, scènes, mot de la semaine, raccourcis).
const mots = new Map(LEXIQUE.words.map((word) => [word.wordId, word.fr]));
export function motsRetirables(cards, { photos = new Set(), voix = new Set(), textes = [] } = {}) {
  const brut = JSON.stringify(textes || []);
  const utilises = ` ${normalizeForbiddenText(brut)} `;
  const media = (card) => card[ILLISIBLE] || card.photo || card.video || cardAudio(card, 'fr') || cardAudio(card, 'dr')
    || Object.values(card.audios || {}).some(Boolean) || photos.has(visualKeyOf(card)) || voix.has(card.id);
  return cards.filter((card) => String(card.id).startsWith('w-') && card.lexicon?.owned === true && card.lexicon.legacy !== true
    && card.lexicon.customized !== true && card.fr === (mots.get(card.lexicon.wordId) ?? card.fr) && card.hidden !== true && !media(card) && !cardPassesReviewFilter(card)
    && !brut.includes(`"${card.id}"`) && !utilises.includes(` ${normalizeForbiddenText(card.fr)} `));
}

async function chercherRetirables() {
  const [cards, overrides, voix, textes] = await Promise.all([db.getAllCards(), db.getAllVisualOverrides(), cartesAvecVoixAmazighe(), db.getSettings(['placeBoards', 'visualScenes', 'wordOfWeekId', 'kidShortcuts'])]);
  return motsRetirables(cards, { photos: new Set(overrides.map((item) => item.key)), voix, textes });
}

// La date des suppressions empêche la synchro de ramener une carte retirée ici (voir views.js). `date` null : la carte est revenue.
const marquer = (ids, date) => db.updateSetting('syncDeleted', (before) => {
  const marks = { ...(before || {}) };
  if (!date && !ids.some((id) => `cards:${id}` in marks)) return undefined;
  for (const id of ids) if (date) marks[`cards:${id}`] = date; else delete marks[`cards:${id}`];
  return marks;
}).catch((error) => noter('lexique_delete_marks_failed', error));

const nouvelleEmpreinte = async (cards) => {
  try { await db.setSetting('layoutFingerprint', await layoutFingerprint(cards)); } catch (error) { noter('lexique_fingerprint_failed', error); }
};

// Lot AL (A06-17) : pourquoi un mot n'a pas été posé, en phrase simple.
const CONFLIT = {
  categorie_differente: 'carte rangée dans un autre dossier',
  identite_dupliquee: 'carte en double',
  identite_presente: 'carte déjà sur le téléphone',
  espace_epuise: 'plus de place dans la grille',
  taille_active_invalide: 'taille de grille inconnue',
};
const motDe = (wordId) => mots.get(wordId) || wordId;

// Résumé du plan d'application, affiché dans le panneau de statut.
function applyReportNodes(plan, ecrites) {
  return [
    h('p', {}, `Total : ${plan.report.total} · Ajouts : ${plan.report.additions} · Mises à jour : ${plan.report.updates} · Conflits : ${plan.report.conflicts}`),
    h('p', {}, `Cartes neuves posées dans une autre case : ${plan.report.moved} · Textes personnalisés conservés : ${plan.report.customizedPreserved} · Sans changement : ${plan.report.unchanged}`),
    plan.report.deleted ? h('p', {}, `Mots supprimés par un adulte, non remis : ${plan.report.deleted}`) : null,
    ecrites ? h('p', {}, `${ecrites} carte${ecrites > 1 ? 's' : ''} enregistrée${ecrites > 1 ? 's' : ''} dans une seule transaction.`) : h('p', {}, 'Aucune modification.'),
    plan.conflicts.length ? h('ul', {}, plan.conflicts.map((conflict) => h('li', {}, h('span', {}, motDe(conflict.wordId)), ' : ', h('span', {}, CONFLIT[conflict.reason] || 'mot laissé de côté')))) : null,
  ].filter(Boolean);
}

// Choix de la teinte des émojis de personnes (réglage local, sans toucher aux cartes).
function toneChoicesFor(nav, selectedTone, toneStatus) {
  const choices = SKIN_TONES.map((tone) => h('label', { class: 'check' },
    h('input', {
      type: 'radio',
      name: 'emoji-skin-tone',
      value: tone,
      checked: tone === selectedTone,
      onchange: async (event) => {
        const input = event.currentTarget;
        const previous = nav.state.emojiSkinTone;
        choices.forEach((choice) => { choice.querySelector('input').disabled = true; });
        try {
          await db.setSetting('emojiSkinTone', tone);
          nav.state.emojiSkinTone = tone;
          setEmojiSkinTone(tone);
          nav.renderAllTalk();
          toneStatus.textContent = 'Teinte enregistrée. Les photos, les voix et les places ne changent pas.';
        } catch (error) {
          input.checked = tone === previous;
          choices.forEach((choice) => { choice.querySelector('input').checked = choice.querySelector('input').value === previous; });
          noter('lexique_tone_save_failed', error);
          toneStatus.textContent = `La teinte n’a pas pu être enregistrée : ${phrase(error)}`;
        } finally {
          choices.forEach((choice) => { choice.querySelector('input').disabled = false; });
        }
      },
    }), ` ${SKIN_TONE_LABELS[tone]}`));
  return choices;
}

export function lexiqueScreen(nav, self) {
  const lang = nav?.state?.lang || 'fr';
  const shell = h('section', { id: 'lexique', class: 'card-box lexique-box' }, h('h3', {}, '📖 Lexique relu'));
  const report = h('div', { id: 'lexique-report', class: 'stack', role: 'status' });
  const revision = h('p', { class: 'note lexique-revision' });
  const counts = h('div', { class: 'lexique-stats' });
  const categories = h('div', { class: 'lexique-stats' });
  const functions = h('div', { class: 'lexique-stats' });
  const planCounts = h('div', { class: 'lexique-stats' });
  const status = h('p', { role: 'status' });
  const reviewToggle = h('input', { id: 'only-reviewed', type: 'checkbox' });
  // Lot AL (A06-16) : les messages du haut de l'écran se lisent en haut ; « status » vit dans un volet fermé.
  const topStatus = h('p', { class: 'note', role: 'status', hidden: true });
  const direEnHaut = (text) => { topStatus.hidden = false; topStatus.textContent = text; };
  const montrer = (cards) => {
    nav.state.cards = cards;
    const ids = new Set(cards.map((card) => card.id));
    if (Array.isArray(nav.state.strip)) nav.state.strip = nav.state.strip.filter((item) => ids.has(item.card.id));
    nav.renderAllTalk();
  };
  const enCours = async (code, action) => {
    apply.disabled = true;
    retirer.disabled = true;
    status.textContent = 'Application en cours…';
    try {
      status.textContent = await action();
    } catch (error) {
      noter(code, error, 'error');
      status.textContent = `L’application n’a pas abouti : ${phrase(error)}`;
    } finally {
      apply.disabled = false;
      retirer.disabled = false;
    }
  };
  const RIEN = 'Rien n’a été changé sur ce téléphone.';
  const apply = btn('Appliquer le lexique', () => enCours('lexique_apply_failed', async () => {
    const { plan, toutes, aEcrire } = await preparer(nav.state.cols);
    const n = plan.additions.length;
    if (n && !window.confirm(`Cartes à ajouter : ${n}. Les mots pas encore relus restent cachés à l’enfant. Vous pourrez les retirer ici. Continuer ?`)) return RIEN;
    if (aEcrire.length) {
      await db.putCards(aEcrire);
      await marquer(plan.additions.map((card) => card.id), null);
      await nouvelleEmpreinte(toutes);
    }
    report.replaceChildren(...applyReportNodes(plan, aEcrire.length));
    montrer(toutes);
    paintPlan(plan, toutes);
    return 'Application terminée.';
  }), 'primary');
  apply.id = 'lexique-apply';
  const retirer = btn('Retirer les mots ajoutés', () => enCours('lexique_remove_failed', async () => {
    const ids = (await chercherRetirables()).map((card) => card.id);
    if (!ids.length) return 'Aucun mot ajouté à retirer.';
    if (!window.confirm(`Mots à retirer : ${ids.length}. Une carte avec une photo, une voix ou un mot à vous reste. Continuer ?`)) return RIEN;
    await db.deleteCards(ids);
    await marquer(ids, Date.now());
    const cards = await db.getAllCards();
    await nouvelleEmpreinte(cards);
    report.replaceChildren();
    montrer(cards);
    paintPlan((await preparer(nav.state.cols)).plan, cards);
    return `Mots retirés : ${ids.length}.`;
  }), 'ghost');
  retirer.id = 'lexique-remove';
  retirer.hidden = true;

  const paintPlan = (plan, cards) => {
    retirer.hidden = !cards.some((card) => String(card.id).startsWith('w-') && card.lexicon?.owned === true);
    planCounts.replaceChildren(
      stat('Appliquées', 'applied', computeLexiqueStats(LEXIQUE.words, cards, allCategories).applied, lang),
      stat('Ajouts', 'additions', plan.report.additions, lang),
      stat('Mises à jour', 'updates', plan.report.updates, lang),
      stat('Conflits', 'conflicts', plan.report.conflicts, lang),
    );
  };
  const orderedCategories = sortByLocale(allCategories, lang, (category) => categoryName(category, lang));
  // Lot K (K3) : la liste complète n'est plus construite ici. La recherche la remplace.
  const search = lexiqueSearch({ words: LEXIQUE.words, categories: orderedCategories, categoryLabel, lang });
  const searchBtn = btn('🔎 Chercher un mot', () => {
    const open = search.section.hidden;
    search.section.hidden = !open;
    searchBtn.setAttribute('aria-expanded', String(open));
    if (open) search.focus();
  }, 'ghost lexique-search-open');
  searchBtn.id = 'lexique-search-open';
  searchBtn.setAttribute('aria-controls', 'lexique-search');
  searchBtn.setAttribute('aria-expanded', 'false');
  reviewToggle.checked = nav.state.onlyReviewed;
  reviewToggle.onchange = async () => {
    reviewToggle.disabled = true;
    try {
      await db.setSetting('onlyReviewed', reviewToggle.checked);
      nav.state.onlyReviewed = reviewToggle.checked;
      nav.renderAllTalk();
      direEnHaut('Réglage enregistré. Les cartes et leurs places ne changent pas.');
    } catch (error) {
      reviewToggle.checked = !reviewToggle.checked;
      noter('lexique_review_setting_failed', error);
      direEnHaut(`Le réglage n’a pas pu être enregistré : ${phrase(error)}`);
    } finally {
      reviewToggle.disabled = false;
    }
  };
  const selectedTone = SKIN_TONES.includes(nav.state.emojiSkinTone) ? nav.state.emojiSkinTone : 'default';
  const toneStatus = h('p', { class: 'note', role: 'status' });
  const toneChoices = toneChoicesFor(nav, selectedTone, toneStatus);
  // Maquette P11 : le filtre de relecture est la première décision de l’écran, avant les chiffres.
  const reviewCard = h('div', { class: 'ds-card ds-card--pad lexique-review-card' },
    h('label', { class: 'row lexique-review-row' },
      h('span', { class: 'grow' },
        h('b', {}, 'N’afficher que les mots relus'),
        h('span', { class: 'note' }, 'Recommandé pour la famille')),
      reviewToggle));
  const totalCounts = h('div', { class: 'lexique-stats' });
  // Lot K (K3) : les chiffres et les réglages adultes sont repliés, fermés par défaut.
  const pros = h('details', { class: 'lexique-pros', id: 'lexique-pros' },
    h('summary', {}, 'Détails pour les pros'),
    h('div', { class: 'lexique-pros-body' },
      totalCounts,
      h('h4', {}, 'Paliers et catégories'),
      categories,
      h('h4', {}, 'Fonctions de communication'),
      functions,
      h('h4', {}, 'Teinte des emojis de personnes'),
      h('fieldset', { class: 'lexique-tone-choices' }, h('legend', { class: 'note' }, 'Choisir la teinte affichée'), ...toneChoices, toneStatus),
      h('h4', {}, 'Application sur ce téléphone'),
      planCounts,
      // Lot AL (A18-24) : le lexique n'a que trois langues. L'adulte le sait avant d'ajouter des mots français sur l'écran d'un enfant anglais.
      isAmazighLang(lang) || (isExtraLang(lang) && lang !== 'ar') ? h('p', { class: 'note' }, 'Les mots ajoutés sont en français, en darija et en arabe seulement.') : null,
      apply,
      retirer,
      status,
      report));
  shell.append(
    revision,
    reviewCard,
    topStatus,
    // Lot AL (T03-07) : sur un iPhone, « Chercher un mot » finissait sous la barre du bas ; il passe avant les trois niveaux.
    searchBtn,
    search.section,
    h('h4', {}, 'État des mots'),
    counts,
    h('div', { class: 'ds-banner ds-banner--info' },
      h('span', {}, 'Un mot non relu reste utilisable, mais peut être masqué d’un toucher.')),
    pros,
  );

  const paint = ({ plan, cards }) => {
    const stats = computeLexiqueStats(LEXIQUE.words, cards, allCategories);
    const revisionLabel = LEXIQUE.revision ? String(LEXIQUE.revision).slice(0, 8) : 'non renseignée';
    revision.textContent = `Révision ${revisionLabel} · ${LEXIQUE.words.length} mot${LEXIQUE.words.length > 1 ? 's' : ''}.`;
    // Les trois niveaux restent visibles ; le total passe dans « Détails pour les pros ».
    counts.replaceChildren(
      ...['relu-clinique', 'relu-langue', 'brouillon'].map((key) => statusRow(key, stats.byStatus[key] || 0, lang)),
    );
    totalCounts.replaceChildren(stat('Total', 'total', stats.total, lang));
    const functionOrder = ['demande', 'commentaire', 'refus', 'social', 'question', 'non-classe'];
    functions.replaceChildren(
      ...functionOrder.map((key) => stat(FUNCTION_LABELS[key], `fonction-${key}`, stats.byFunction[key] || 0, lang)),
    );
    categories.replaceChildren(
      ...[1, 2, 3, 4].map((palier) => stat(`Palier ${palier}`, `palier-${palier}`, stats.byPalier[palier], lang)),
      ...orderedCategories.map((category) => stat(h('b', { class: 'lexique-cat-label' },
        h('i', { class: 'lexique-cat-dot', 'aria-hidden': 'true', style: {
          '--cat': category.color,
          '--cat-soft': category.colorSoft || '#8A8175',
        } }), categoryLabel(category.id, lang)), `category-${category.id}`, stats.byCategory[category.id] || 0, lang)),
    );
    paintPlan(plan, cards);
  };
  preparer(nav.state.cols).then(paint).catch((error) => { noter('lexique_read_failed', error); direEnHaut(`Lecture impossible : ${phrase(error)}`); });
  return shell;
}
