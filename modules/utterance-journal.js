import * as db from '../db.js';
import { h, btn } from './util.js';
import { calculateUtteranceStats } from './utterance-stats.js';
import { clearUtteranceLogs, getUtteranceJournalEnabled, setUtteranceJournalEnabled } from './utterance-log.js';

const PERIODS = [['7', '7 jours'], ['30', '30 jours'], ['all', 'Tout']];
const FUNCTION_LABELS = {
  demande: 'Demande',
  commentaire: 'Commentaire',
  refus: 'Refus',
  social: 'Social',
  question: 'Question',
  'non classé': 'Non classé',
};
const SVG_NS = 'http://www.w3.org/2000/svg';

function svgNode(tag, props = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, String(value));
  node.append(...children.map((child) => child instanceof Node ? child : document.createTextNode(String(child))));
  return node;
}

function weeklyChart(weeks) {
  const width = 320;
  const baseline = 126;
  const maxHeight = 94;
  const max = Math.max(1, ...weeks.map((week) => week.count));
  const bars = weeks.map((week, index) => {
    const height = week.count ? Math.max(3, Math.round((week.count / max) * maxHeight)) : 1;
    return svgNode('rect', {
      class: 'utterance-week-bar',
      x: 18 + index * 38,
      y: baseline - height,
      width: 24,
      height,
      rx: 4,
      'aria-hidden': 'true',
    });
  });
  const description = weeks.map((week) => `Semaine du ${week.startDay} : ${week.count} message(s) enfant`).join(' ; ');
  return svgNode('svg', {
    class: 'utterance-week-chart',
    viewBox: `0 0 ${width} 144`,
    role: 'img',
    'aria-labelledby': 'utterance-week-title',
    'aria-describedby': 'utterance-week-description',
  },
  svgNode('title', { id: 'utterance-week-title' }, 'Messages enfant par semaine'),
  svgNode('desc', { id: 'utterance-week-description' }, description),
  svgNode('line', { x1: 12, y1: baseline, x2: 308, y2: baseline, class: 'utterance-week-axis' }),
  ...bars);
}

function comparisonTable(headers, rows, className = 'utterance-table') {
  return h('table', { class: className },
    h('thead', {}, h('tr', {}, headers.map((label) => h('th', { scope: 'col' }, label)))),
    h('tbody', {}, rows.map(([label, enfant, modele]) => h('tr', {},
      h('th', { scope: 'row' }, label), h('td', {}, String(enfant)), h('td', {}, String(modele))))));
}

function wordList(words, source, kind) {
  return h('ul', { class: `utterance-${kind}`, dataset: { source } },
    words.length ? words.map((word) => h('li', {},
      h('span', {}, word.label),
      kind === 'top' ? h('strong', {}, ` × ${word.count}`) : null)) : h('li', {}, 'Aucun mot à afficher.'));
}

export function utteranceJournalSummaryCard(onOpen) {
  return h('section', { class: 'card-box utterance-summary' },
    h('h3', {}, 'Mots dits'),
    h('p', {}, 'Gardé seulement dans ce téléphone.'),
    btn('Ouvrir Mots dits', onOpen, 'ghost'));
}

export function utteranceJournalScreen(nav) {
  let period = '30';
  let revision = 0;
  let settingRevision = 0;
  let journalEnabled = true;
  let settingBusy = false;
  let clearBusy = false;
  let clearArmed = false;
  let armedAt = 0;
  let clearTimer = null;

  const canAct = () => nav?.state?.parent === true && root.isConnected;
  const countRows = [
    ['Messages', 0, 0],
    ['Cartes', 0, 0],
    ['Phrases', 0, 0],
    ['Mots différents', 0, 0],
    ['Mots nouveaux', 0, 0],
    ['Occurrences', 0, 0],
  ];
  const functionRows = Object.entries(FUNCTION_LABELS).map(([key, label]) => [label, 0, 0]);
  const counts = comparisonTable(['Mesure', 'Enfant', 'Modèle'], countRows, 'utterance-table utterance-counts');
  const functions = comparisonTable(['Fonction lexicale', 'Enfant', 'Modèle'], functionRows, 'utterance-table utterance-functions');
  const childTop = wordList([], 'enfant', 'top');
  const modelTop = wordList([], 'modele', 'top');
  const childUnused = wordList([], 'enfant', 'unused');
  const modelUnused = wordList([], 'modele', 'unused');
  const chartHolder = h('div', { class: 'utterance-chart-holder' });
  const weekRows = h('tbody', {});
  const status = h('p', { class: 'note', role: 'status' }, 'Chargement du journal…');
  const settingStatus = h('p', { class: 'note', role: 'status' });
  const clearStatus = h('p', { id: 'utterance-clear-status', role: 'status' });

  const periodButtons = PERIODS.map(([value, label]) => {
    const button = btn(label, () => {
      if (!canAct()) return;
      period = value;
      for (const candidate of periodButtons) {
        const active = candidate.dataset.period === period;
        candidate.setAttribute('aria-pressed', String(active));
        candidate.classList.toggle('active', active);
      }
      void loadStats();
    }, 'ghost utterance-period');
    button.dataset.period = value;
    button.setAttribute('aria-pressed', String(value === period));
    button.classList.toggle('active', value === period);
    return button;
  });
  const periods = h('div', { class: 'utterance-periods', 'aria-label': 'Période du journal' }, periodButtons);

  const enabledButton = btn('Journal actif', async () => {
    if (!canAct() || settingBusy) return;
    settingBusy = true;
    enabledButton.disabled = true;
    settingRevision += 1;
    const next = !journalEnabled;
    try {
      const saved = await setUtteranceJournalEnabled(next);
      if (!canAct()) return;
      journalEnabled = saved;
      enabledButton.setAttribute('aria-pressed', String(journalEnabled));
      enabledButton.textContent = journalEnabled ? 'Journal actif' : 'Journal en pause';
      settingStatus.textContent = journalEnabled ? 'Les nouveaux messages sont enregistrés.' : 'Les nouveaux messages ne sont plus enregistrés.';
    } catch {
      if (canAct()) settingStatus.textContent = 'Réglage non enregistré.';
    } finally {
      settingBusy = false;
      if (canAct()) enabledButton.disabled = false;
    }
  }, 'ghost');
  enabledButton.id = 'utterance-enabled';
  enabledButton.setAttribute('aria-pressed', 'true');

  const disarmClear = () => {
    if (clearTimer !== null) clearTimeout(clearTimer);
    clearTimer = null;
    clearArmed = false;
    if (root.isConnected) clearButton.textContent = 'Effacer le journal';
  };
  const clearButton = btn('Effacer le journal', async () => {
    if (!canAct() || clearBusy) return;
    if (!clearArmed) {
      clearArmed = true;
      armedAt = Date.now();
      clearButton.textContent = 'Confirmer l’effacement';
      clearStatus.textContent = '';
      clearTimer = setTimeout(disarmClear, 5000);
      return;
    }
    if (Date.now() - armedAt >= 5000) {
      disarmClear();
      return;
    }
    disarmClear();
    clearBusy = true;
    clearButton.disabled = true;
    clearStatus.textContent = 'Effacement en cours…';
    try {
      await clearUtteranceLogs();
      if (!canAct()) return;
      clearStatus.textContent = 'Journal effacé.';
      await loadStats();
    } catch {
      if (canAct()) clearStatus.textContent = 'Effacement impossible pour le moment.';
    } finally {
      clearBusy = false;
      if (canAct()) clearButton.disabled = false;
    }
  }, 'ghost');
  clearButton.id = 'utterance-clear';

  const paintStats = (stats) => {
    const values = (source) => [source.messages, source.cards, source.phrases, source.distinct, source.newWords, source.occurrences];
    counts.querySelector('tbody').replaceChildren(...countRows.map(([label], index) => h('tr', {},
      h('th', { scope: 'row' }, label),
      h('td', {}, String(values(stats.enfant)[index])),
      h('td', {}, String(values(stats.modele)[index])))));
    functions.querySelector('tbody').replaceChildren(...Object.entries(FUNCTION_LABELS).map(([key, label]) => h('tr', {},
      h('th', { scope: 'row' }, label),
      h('td', {}, String(stats.enfant.functions[key])),
      h('td', {}, String(stats.modele.functions[key])))));
    childTop.replaceChildren(...(stats.enfant.topWords.length
      ? stats.enfant.topWords.map((word) => h('li', {}, h('span', {}, word.label), h('strong', {}, ` × ${word.count}`)))
      : h('li', {}, 'Aucun mot à afficher.')));
    modelTop.replaceChildren(...(stats.modele.topWords.length
      ? stats.modele.topWords.map((word) => h('li', {}, h('span', {}, word.label), h('strong', {}, ` × ${word.count}`)))
      : h('li', {}, 'Aucun mot à afficher.')));
    childUnused.replaceChildren(...(stats.enfant.unusedWords.length
      ? stats.enfant.unusedWords.map((word) => h('li', {}, word.label))
      : h('li', {}, 'Aucun mot à afficher.')));
    modelUnused.replaceChildren(...(stats.modele.unusedWords.length
      ? stats.modele.unusedWords.map((word) => h('li', {}, word.label))
      : h('li', {}, 'Aucun mot à afficher.')));
    chartHolder.replaceChildren(weeklyChart(stats.weeks));
    weekRows.replaceChildren(...stats.weeks.map((week) => h('tr', {},
      h('th', { scope: 'row' }, week.startDay), h('td', {}, String(week.count)))));
  };

  const loadStats = async () => {
    if (!canAct()) return;
    const token = ++revision;
    const settingToken = settingRevision;
    root.setAttribute('aria-busy', 'true');
    status.textContent = 'Chargement du journal…';
    try {
      const [entries, cards, enabled] = await Promise.all([
        db.getAllUtteranceLogs(),
        db.getAllCards(),
        getUtteranceJournalEnabled(),
      ]);
      if (!canAct() || token !== revision) return;
      if (settingToken === settingRevision) {
        journalEnabled = enabled;
        enabledButton.setAttribute('aria-pressed', String(journalEnabled));
        enabledButton.textContent = journalEnabled ? 'Journal actif' : 'Journal en pause';
      }
      paintStats(calculateUtteranceStats(entries, { period, cards }));
      status.textContent = '';
    } catch {
      if (canAct() && token === revision) status.textContent = 'Journal indisponible pour le moment.';
    } finally {
      if (canAct() && token === revision) root.setAttribute('aria-busy', 'false');
    }
  };

  const root = h('section', { class: 'card-box utterance-journal', 'aria-busy': 'true' },
    h('h2', {}, 'Mots dits'),
    h('p', {}, 'Gardé seulement dans ce téléphone.'),
    h('p', { class: 'note' }, 'L’historique commence avec l’installation du journal.'),
    periods,
    status,
    h('div', { class: 'utterance-section' }, h('h3', {}, 'Résumé de la période'), counts),
    h('div', { class: 'utterance-columns' },
      h('section', { class: 'utterance-panel' }, h('h3', {}, 'Mots les plus dits — enfant'), childTop),
      h('section', { class: 'utterance-panel' }, h('h3', {}, 'Mots les plus dits — modèle'), modelTop),
      h('section', { class: 'utterance-panel' }, h('h3', {}, 'Non dits depuis 30 jours — enfant'), childUnused),
      h('section', { class: 'utterance-panel' }, h('h3', {}, 'Non dits depuis 30 jours — modèle'), modelUnused)),
    h('div', { class: 'utterance-section' }, h('h3', {}, 'Fonctions lexicales'), functions),
    h('div', { class: 'utterance-section' },
      h('h3', {}, 'Messages enfant par semaine'),
      h('p', { class: 'note' }, 'Les huit dernières semaines, du lundi au dimanche. La semaine en cours va jusqu’à aujourd’hui.'),
      chartHolder,
      h('details', { class: 'utterance-week-details' }, h('summary', {}, 'Voir les valeurs du graphique'),
        h('table', { class: 'utterance-table utterance-week-table' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Semaine du'), h('th', { scope: 'col' }, 'Messages enfant'))),
          weekRows))),
    h('div', { class: 'utterance-section utterance-settings' },
      h('h3', {}, 'Réglages du journal'),
      enabledButton,
      settingStatus,
      clearButton,
      clearStatus));

  queueMicrotask(() => { if (canAct()) void loadStats(); });
  return root;
}
