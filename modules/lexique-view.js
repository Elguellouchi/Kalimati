// lexique-view.js — écran adulte « Lexique relu » : applique le lexique aux cartes, règle la relecture obligatoire et la teinte des émojis.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ../db.js, ./util.js, ./lexique-rules.js, ./grid-layout.js, ./languages.js, ./emoji-skin-tone.js, ./intl-format.js.
// API exportée : lexiconBadge, lexiqueScreen.
// État partagé : nav.state.lang, nav.state.cols, nav.state.cards (écrit), nav.state.onlyReviewed (écrit), nav.state.emojiSkinTone (écrit).
// Journal erreurs : aucun.
// Tests : tools/e2e/lot3-lexique.spec.mjs, tools/test-theme.mjs.

import * as db from '../db.js';
import { h, btn } from './util.js';
import { LEXIQUE, allCategories, planLexiqueApplication, computeLexiqueStats } from './lexique-rules.js';
import { layoutFingerprint } from './grid-layout.js';
import { categoryName } from './languages.js';
import { SKIN_TONES, SKIN_TONE_LABELS, setEmojiSkinTone } from './emoji-skin-tone.js';
import { formatNumber, sortByLocale } from './intl-format.js';

const STATUS_LABELS = {
  brouillon: '⚪ Brouillon',
  'relu-langue': '🟡 Relu en langue',
  'relu-clinique': '🟢 Relu cliniquement',
};

// L16-06 : répartition des mots par fonction de communication.
const FUNCTION_LABELS = {
  'non-classe': 'Non classé',
  demande: 'Demande',
  commentaire: 'Commentaire',
  refus: 'Refus',
  social: 'Social',
  question: 'Question',
};

export function lexiconBadge(card) {
  const status = card?.lexicon?.status || 'brouillon';
  const label = STATUS_LABELS[status] || STATUS_LABELS.brouillon;
  return h('span', { class: 'lexicon-badge', dataset: { status }, 'aria-label': label.replace(/^\S+\s/, '') }, label);
}

function stat(label, key, value, lang = 'fr') {
  return h('div', { class: 'lexique-stat' }, h('span', {}, label), h('strong', { dataset: { stat: key } }, formatNumber(value, lang)));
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

function wordsList(orderedWords) {
  return h('div', { class: 'lexique-words' }, orderedWords.length
    ? orderedWords.map((word) => h('div', { class: 'lexique-word' },
      h('strong', {}, word.fr), h('span', {}, word.drLat), h('span', { dir: 'rtl' }, word.drAr),
      h('span', {}, `Palier ${word.palier}`), h('span', {}, categoryLabel(word.categorie)), lexiconBadge({ lexicon: { status: word.status } })))
    : h('p', { class: 'note' }, 'Aucun mot dans le lexique embarqué.'));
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
  const orderedWords = sortByLocale(LEXIQUE.words, lang, (word) => word.fr);
  const words = wordsList(orderedWords);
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
  shell.append(
    revision,
    h('h4', {}, 'Mots et relecture'),
    counts,
    h('h4', {}, 'Paliers et catégories'),
    categories,
    h('h4', {}, 'Fonctions de communication'),
    functions,
    h('label', { class: 'check' }, reviewToggle, ' Afficher seulement les mots relus'),
    h('h4', {}, 'Teinte des emojis de personnes'),
    h('fieldset', { class: 'lexique-tone-choices' }, h('legend', { class: 'note' }, 'Choisir la teinte affichée'), ...toneChoices, toneStatus),
    h('h4', {}, 'Application sur ce téléphone'),
    planCounts,
    apply,
    status,
    report,
    h('h4', {}, 'Liste des mots'),
    words,
  );

  const paint = (cards) => {
    const stats = computeLexiqueStats(LEXIQUE.words, cards, allCategories);
    const revisionLabel = LEXIQUE.revision ? String(LEXIQUE.revision).slice(0, 8) : 'non renseignée';
    revision.textContent = `Révision ${revisionLabel} · ${LEXIQUE.words.length} mot${LEXIQUE.words.length > 1 ? 's' : ''}.`;
    counts.replaceChildren(
      stat('Total', 'total', stats.total, lang),
      ...Object.entries(stats.byStatus).map(([key, value]) => stat(STATUS_LABELS[key], `status-${key}`, value, lang)),
    );
    const functionOrder = ['demande', 'commentaire', 'refus', 'social', 'question', 'non-classe'];
    functions.replaceChildren(
      ...functionOrder.map((key) => stat(FUNCTION_LABELS[key], `fonction-${key}`, stats.byFunction[key] || 0, lang)),
    );
    const orderedCategories = sortByLocale(allCategories, lang, (category) => categoryName(category, lang));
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
