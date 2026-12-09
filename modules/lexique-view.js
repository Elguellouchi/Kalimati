// lexique-view.js — écran adulte « Lexique relu » : applique le lexique aux cartes, règle la relecture obligatoire et la teinte des émojis.
// v10.62 : en-tête de documentation ajouté.
// v10.69 : la pastille de statut vit dans ./lexicon-badge.js ; cet écran (chargé à la demande) importe les mots.
// v10.80 : la liste complète des mots quitte le chargement ; « Chercher un mot » la remplace (Lot K, K3).
// Dépendances : ../db.js, ./util.js, ./lexique-rules.js, ./lexique-data.js, ./lexicon-badge.js, ./lexique-search.js, ./grid-layout.js, ./languages.js, ./emoji-skin-tone.js, ./intl-format.js.
// API exportée : lexiqueScreen.
// État partagé : nav.state.lang, nav.state.cols, nav.state.cards (écrit), nav.state.onlyReviewed (écrit), nav.state.emojiSkinTone (écrit).
// Journal erreurs : aucun.
// Tests : tools/e2e/lot3-lexique.spec.mjs, tools/test-theme.mjs.

import * as db from '../db.js';
import { h, btn } from './util.js';
import { allCategories, planLexiqueApplication, computeLexiqueStats } from './lexique-rules.js';
import { LEXIQUE } from './lexique-data.js';
import { STATUS_LABELS } from './lexicon-badge.js';
import { lexiqueSearch } from './lexique-search.js';
import { layoutFingerprint } from './grid-layout.js';
import { categoryName } from './languages.js';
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

// Résumé du plan d'application, affiché dans le panneau de statut.
function applyReportNodes(plan) {
  return [
    h('p', {}, `Total : ${plan.report.total} · Ajouts : ${plan.report.additions} · Mises à jour : ${plan.report.updates} · Conflits : ${plan.report.conflicts}`),
    h('p', {}, `Déplacements : ${plan.report.moved} · Textes personnalisés conservés : ${plan.report.customizedPreserved} · Sans changement : ${plan.report.unchanged}`),
    plan.changed.length ? h('p', {}, `${plan.changed.length} carte${plan.changed.length > 1 ? 's' : ''} enregistrée${plan.changed.length > 1 ? 's' : ''} dans une seule transaction.`) : h('p', {}, 'Aucune modification.'),
    plan.conflicts.length ? h('ul', {}, plan.conflicts.map((conflict) => h('li', {}, `${conflict.wordId} : ${conflict.reason}`))) : null,
  ];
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
          toneStatus.textContent = `La teinte n’a pas pu être enregistrée : ${String(error?.message || error)}`;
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
  const apply = btn('Appliquer le lexique', async () => {
    apply.disabled = true;
    status.textContent = 'Application en cours…';
    try {
      const cards = await db.getAllCards();
      const plan = planLexiqueApplication({ words: LEXIQUE.words, cards, cols: nav.state.cols, revision: LEXIQUE.revision });
      if (plan.changed.length) {
        await db.putCards(plan.changed);
        nav.state.cards = cards.map((card) => plan.changed.find((changed) => changed.id === card.id) || card).concat(plan.changed.filter((changed) => !cards.some((card) => card.id === changed.id)));
        await db.setSetting('layoutFingerprint', await layoutFingerprint(nav.state.cards));
      }
      report.replaceChildren(...applyReportNodes(plan));
      paintPlan(plan, nav.state.cards);
      status.textContent = 'Application terminée.';
      nav.renderAllTalk();
    } catch (error) {
      status.textContent = `L’application n’a pas abouti : ${String(error?.message || error)}`;
    } finally {
      apply.disabled = false;
    }
  }, 'primary');
  apply.id = 'lexique-apply';

  const paintPlan = (plan, cards) => {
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
      status.textContent = 'Réglage enregistré. Les cartes et leurs places ne changent pas.';
    } catch (error) {
      reviewToggle.checked = !reviewToggle.checked;
      status.textContent = `Le réglage n’a pas pu être enregistré : ${String(error?.message || error)}`;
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
      apply,
      status,
      report));
  shell.append(
    revision,
    reviewCard,
    h('h4', {}, 'État des mots'),
    counts,
    h('div', { class: 'ds-banner ds-banner--info' },
      h('span', {}, 'Un mot non relu reste utilisable, mais peut être masqué d’un toucher.')),
    searchBtn,
    search.section,
    pros,
  );

  const paint = (cards) => {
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
        } }), categoryLabel(category.id)), `category-${category.id}`, stats.byCategory[category.id] || 0, lang)),
    );
    paintPlan(planLexiqueApplication({ words: LEXIQUE.words, cards, cols: nav.state.cols, revision: LEXIQUE.revision }), cards);
  };
  db.getAllCards().then(paint).catch((error) => { status.textContent = `Lecture impossible : ${String(error?.message || error)}`; });
  return shell;
}
