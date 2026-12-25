// utterance-journal.js — écran « Mots dits » : comptes, listes de mots, graphique des semaines et exports.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ../db.js, ./util.js, ./utterance-stats.js, ./utterance-log.js, ./measure-session.js, ./theme-history.js, ./intl-format.js,
//   ./feuille-impression.js, ./native-bridge.js, ./deux-touchers.js, ./error-log.js.
// API exportée : utteranceJournalSummaryCard, utteranceJournalScreen.
// État partagé : nav.state.lang et nav.state.parent (lecture seule).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (un code par panne, jamais un mot de l'enfant).
// Tests : tools/e2e/utterance-log.spec.mjs, tools/test-theme.mjs, tools/e2e/theme-doux.spec.mjs.
import * as db from '../db.js';
import { h, btn, sleep } from './util.js';
import { buildUtteranceCsv, calculateUtteranceStats, functionsReadable, utteranceExportRows } from './utterance-stats.js';
import { clearUtteranceLogs, flushUtteranceLogs, getUtteranceJournalEnabled, setUtteranceJournalEnabled } from './utterance-log.js';
import { getActiveMeasureSessionId } from './measure-session.js';
import { readThemeHistory } from './theme-history.js';
import { formatDate, formatNumber, formatTime } from './intl-format.js';
import { imprimerFeuille, partagerFeuille } from './feuille-impression.js';
import { isNativeApp } from './native-bridge.js';
import { TROP_VITE_MS } from './deux-touchers.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const warn = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/utterance-journal.js', sev: 'warn' });
const LATE_WORDS = 'Les derniers mots dits ne sont pas encore écrits dans le téléphone.';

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

function weeklyChart(weeks, lang = 'fr') {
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
  const description = weeks.map((week) => `Semaine du ${formatDate(`${week.startDay}T12:00:00`, lang)} : ${week.count} message(s) enfant`).join(' ; ');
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

function comparisonTable(headers, rows, className = 'utterance-table', lang = 'fr') {
  return h('table', { class: className },
    h('thead', {}, h('tr', {}, headers.map((label) => h('th', { scope: 'col' }, label)))),
    h('tbody', {}, rows.map(([label, enfant, modele]) => h('tr', {},
      h('th', { scope: 'row' }, label), h('td', {}, formatNumber(enfant, lang)), h('td', {}, formatNumber(modele, lang))))));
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
  const lang = () => nav?.state?.lang || 'fr';
  let settingRevision = 0;
  let journalEnabled = true;
  let settingBusy = false;
  let clearBusy = false;
  let clearArmed = false;
  let armedAt = 0;
  let clearTimer = null;
  let exportBusy = false;

  const canAct = () => nav?.state?.parent === true && root.isConnected;
  const countRows = [
    ['Messages', 0, 0],
    ['Cartes', 0, 0],
    ['Phrases', 0, 0],
    ['Mots différents', 0, 0],
    ['Mots nouveaux', 0, 0],
    ['Occurrences', 0, 0],
  ];
  const functionRows = Object.values(FUNCTION_LABELS).map((label) => [label, 0, 0]);
  const counts = comparisonTable(['Mesure', 'Enfant', 'Modèle'], countRows, 'utterance-table utterance-counts', lang());
  const functions = comparisonTable(['Fonction lexicale', 'Enfant', 'Modèle'], functionRows, 'utterance-table utterance-functions', lang());
  const childTop = wordList([], 'enfant', 'top');
  const modelTop = wordList([], 'modele', 'top');
  const childUnused = wordList([], 'enfant', 'unused');
  const modelUnused = wordList([], 'modele', 'unused');
  // Lot K (K3.6) : les mots « non dits » s'affichent par 50, avec « Voir plus ».
  const unusedLimit = { enfant: 50, modele: 50 };
  const functionsNote = h('p', { class: 'note', hidden: true }, 'Tableau caché : la plupart des mots dits n’ont pas encore de fonction (demande, refus, commentaire…).');
  const chartHolder = h('div', { class: 'utterance-chart-holder' });
  const themeHistory = h('ul', { class: 'utterance-history-list' });
  const weekRows = h('tbody', {});
  const status = h('p', { class: 'note', role: 'status' }, 'Chargement du journal…');
  const settingStatus = h('p', { class: 'note', role: 'status' });
  const clearStatus = h('p', { id: 'utterance-clear-status', role: 'status' });
  const exportStatus = h('p', { id: 'utterance-export-status', class: 'note', role: 'status' });

  const periodButtons = PERIODS.map(([value, label]) => {
    const button = btn(label, () => {
      if (!canAct()) return;
      period = value;
      unusedLimit.enfant = 50;
      unusedLimit.modele = 50;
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

  const paintEnabled = (value) => {
    journalEnabled = value;
    enabledButton.setAttribute('aria-pressed', String(journalEnabled));
    enabledButton.textContent = journalEnabled ? 'Journal actif' : 'Journal en pause';
  };
  const enabledButton = btn('Journal actif', async () => {
    if (!canAct() || settingBusy) return;
    settingBusy = true;
    enabledButton.disabled = true;
    settingRevision += 1;
    const next = !journalEnabled;
    try {
      const saved = await setUtteranceJournalEnabled(next);
      if (!canAct()) return;
      paintEnabled(saved);
      // R1 : avertir si l'on met le journal en pause pendant une séance de mesure ouverte.
      const measureOpen = !journalEnabled && Boolean(getActiveMeasureSessionId());
      settingStatus.textContent = (journalEnabled ? 'Les nouveaux messages sont enregistrés.' : 'Les nouveaux messages ne sont plus enregistrés.')
        + (measureOpen ? ' Attention : une séance de mesure est en cours ; les mots dits pendant la pause ne seront pas comptés dans cette séance.' : '');
    } catch (error) {
      // Lot AL (A17-28) : le choix vaut jusqu'à la fermeture, et l'écran dit qu'il n'a pas pu être gardé.
      warn('utterance_setting_not_saved', error);
      if (!canAct()) return;
      paintEnabled(next);
      settingStatus.textContent = next
        ? 'Actif jusqu’à la fermeture : le réglage n’a pas pu être enregistré.'
        : 'En pause jusqu’à la fermeture : le réglage n’a pas pu être enregistré.';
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
    // R1 : effacer le journal pendant une séance ouverte fausserait ses comptes. On bloque.
    if (getActiveMeasureSessionId()) {
      disarmClear();
      clearStatus.textContent = 'Effacement impossible pendant une séance de mesure. Terminez ou abandonnez la séance d’abord.';
      return;
    }
    if (!clearArmed) {
      clearArmed = true;
      armedAt = Date.now();
      clearButton.textContent = 'Confirmer l’effacement';
      clearStatus.textContent = '';
      clearTimer = setTimeout(disarmClear, 5000);
      return;
    }
    if (Date.now() - armedAt < TROP_VITE_MS) return; // Relecture R4 : un double toucher involontaire effaçait tous les mots
    if (Date.now() - armedAt >= 5000) {
      disarmClear();
      return;
    }
    disarmClear();
    clearBusy = true;
    clearButton.disabled = true;
    clearStatus.textContent = 'Effacement en cours…';
    try {
      const erased = await clearUtteranceLogs(); // rend false si le téléphone a refusé (A17-27)
      if (!canAct()) return;
      clearStatus.textContent = erased ? 'Journal effacé.' : 'Effacement impossible pour le moment.';
      await loadStats();
    } catch (error) {
      warn('utterance_clear_failed', error);
      if (canAct()) clearStatus.textContent = 'Effacement impossible pour le moment.';
    } finally {
      clearBusy = false;
      if (canAct()) clearButton.disabled = false;
    }
  }, 'ghost');
  clearButton.id = 'utterance-clear';

  const csvButton = btn('Exporter en CSV', async () => {
    if (!canAct() || exportBusy) return;
    setExportBusy(true);
    exportStatus.textContent = 'Préparation du CSV…';
    try {
      const written = await flushUtteranceLogs();
      if (!canAct()) return;
      const [entries, cards] = await Promise.all([db.getAllUtteranceLogs(), db.getAllCards()]);
      if (!canAct()) return;
      const csv = buildUtteranceCsv(entries, { period, cards, lang: lang() });
      const url = URL.createObjectURL(new Blob([csv.content], { type: 'text/csv;charset=utf-8' }));
      const link = h('a', { href: url, download: csv.filename });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 120000); // le parent peut répondre tard à « Télécharger ? »
      if (canAct()) exportStatus.textContent = written ? 'CSV préparé.' : 'CSV préparé. Les derniers mots dits ne sont pas encore écrits dans le téléphone.';
    } catch (error) {
      warn('utterance_csv_failed', error);
      if (canAct()) exportStatus.textContent = 'Export CSV impossible pour le moment.';
    } finally {
      setExportBusy(false);
    }
  }, 'ghost');
  csvButton.id = 'utterance-csv';

  const pdfButton = btn('Imprimer ou enregistrer en PDF', async () => {
    if (!canAct() || exportBusy) return;
    setExportBusy(true);
    exportStatus.textContent = 'Préparation de l’impression…';
    try {
      const written = await flushUtteranceLogs();
      if (!canAct()) return;
      const [entries, cards] = await Promise.all([db.getAllUtteranceLogs(), db.getAllCards()]);
      if (!canAct()) return;
      const rows = utteranceExportRows(entries, { period, cards, lang: lang() });
      const stats = calculateUtteranceStats(entries, { period, cards, lang: lang() });
      const arabicWords = ['dr', 'ar'].includes(lang());
      const wordText = (word) => (arabicWords ? word.label : [word.fr, word.dr].filter(Boolean).join(' — ')) || 'carte indisponible';
      const phraseText = (phrases) => phrases[lang()] || (arabicWords ? '' : phrases.fr);
      const periodLabel = PERIODS.find(([value]) => value === period)?.[1] || 'Tout';
      const sheet = h('article', { class: 'utterance-print-sheet' },
        h('h1', {}, 'Mots dits — Kalimati'),
        h('p', { class: 'utterance-print-summary' },
          `Période : ${periodLabel}. ${rows.length} messages : ${stats.enfant.messages} enfant, ${stats.modele.messages} modèle.`),
        h('div', { class: 'utterance-print-entries' }, rows.length
          ? rows.map(({ entry, words, phrases }) => h('article', { class: 'utterance-print-entry' },
            h('h3', {}, `${entry.day} — ${entry.source === 'enfant' ? 'Enfant' : 'Modèle'} — ${entry.mode === 'carte' ? 'Carte' : 'Phrase'}`),
            phraseText(phrases) ? h('p', { dir: 'auto' }, h('strong', {}, `« ${phraseText(phrases)} »`)) : null, // 11.07 (réponse 52)
            h('p', {}, words.map(wordText).join(' | '))))
          : h('p', {}, 'Aucun message sur cette période.')));
      if (arabicWords) { // la feuille passe un instant (cachée) dans la page : ecran-arabe.js la traduit avant qu'elle parte
        const holder = h('div', { hidden: true }, sheet);
        root.append(holder);
        await sleep(0);
        holder.remove();
      }
      // Lot AL (A17-32) : les boutons sont rendus tout de suite. Dans l'application des stores, la feuille part en partage.
      const titre = 'Mots dits — Kalimati';
      let message = '';
      if (isNativeApp()) {
        const result = await partagerFeuille(sheet, { titre, nom: 'kalimati-mots.html', langue: lang() });
        if (result !== 'shared') message = result === 'cancelled' ? 'Envoi annulé.' : 'Impression impossible pour le moment.';
      } else if (!imprimerFeuille(sheet, { titre })) message = 'Impression impossible pour le moment.';
      if (canAct()) exportStatus.textContent = message || (written ? '' : LATE_WORDS);
    } catch (error) {
      warn('utterance_print_failed', error);
      if (canAct()) exportStatus.textContent = 'Impression impossible pour le moment.';
    } finally {
      setExportBusy(false);
    }
  }, 'ghost');
  pdfButton.id = 'utterance-pdf';

  const setExportBusy = (value) => {
    exportBusy = value;
    if (!canAct()) return;
    csvButton.disabled = value;
    pdfButton.disabled = value;
  };

  const paintStats = (stats) => {
    const values = (source) => [source.messages, source.cards, source.phrases, source.distinct, source.newWords, source.occurrences];
    counts.querySelector('tbody').replaceChildren(...countRows.map(([label], index) => h('tr', {},
      h('th', { scope: 'row' }, label),
      h('td', {}, formatNumber(values(stats.enfant)[index], lang())),
      h('td', {}, formatNumber(values(stats.modele)[index], lang())))));
    functions.querySelector('tbody').replaceChildren(...Object.entries(FUNCTION_LABELS).map(([key, label]) => h('tr', {},
      h('th', { scope: 'row' }, label),
      h('td', {}, formatNumber(stats.enfant.functions[key], lang())),
      h('td', {}, formatNumber(stats.modele.functions[key], lang())))));
    const readable = functionsReadable(stats); // Lot AL (A17-30)
    functions.hidden = !readable;
    functionsNote.hidden = readable;
    childTop.replaceChildren(...(stats.enfant.topWords.length
      ? stats.enfant.topWords.map((word) => h('li', {}, h('span', {}, word.label), h('strong', {}, ` × ${formatNumber(word.count, lang())}`)))
      : [h('li', {}, 'Aucun mot à afficher.')]));
    modelTop.replaceChildren(...(stats.modele.topWords.length
      ? stats.modele.topWords.map((word) => h('li', {}, h('span', {}, word.label), h('strong', {}, ` × ${formatNumber(word.count, lang())}`)))
      : [h('li', {}, 'Aucun mot à afficher.')]));
    const paintUnused = (list, words, source) => {
      const shown = words.slice(0, unusedLimit[source]);
      list.replaceChildren(...(shown.length
        ? shown.map((word) => h('li', {}, word.label))
        : [h('li', {}, 'Aucun mot à afficher.')]));
      if (words.length > shown.length) {
        list.append(h('li', { class: 'utterance-more' }, btn(`Voir plus (${formatNumber(words.length - shown.length, lang())})`, () => {
          unusedLimit[source] += 50;
          paintUnused(list, words, source);
        }, 'ghost tiny')));
      }
    };
    paintUnused(childUnused, stats.enfant.unusedWords, 'enfant');
    paintUnused(modelUnused, stats.modele.unusedWords, 'modele');
    chartHolder.replaceChildren(weeklyChart(stats.weeks, lang()));
    weekRows.replaceChildren(...stats.weeks.map((week) => h('tr', {},
      h('th', { scope: 'row' }, formatDate(`${week.startDay}T12:00:00`, lang())), h('td', {}, formatNumber(week.count, lang())))));
  };

  const paintThemeHistory = (entries) => {
    const themes = { doux: 'Doux', scolaire: 'Couleurs vives', simple: 'Simple', contraste: 'Noir et blanc' };
    const filters = { none: 'Aucun', blue: 'Bleu pâle', green: 'Vert doux', grey: 'Gris', beige: 'Beige' };
    themeHistory.replaceChildren(...(entries.length ? entries.map((entry) => h('li', {},
      h('time', { datetime: entry.at }, `${formatDate(entry.at, lang())} ${formatTime(entry.at, lang())}`),
      ' — ',
      entry.kind === 'theme' ? `Thème : ${themes[entry.value] || entry.value}` : `Filtre : ${filters[entry.value] || entry.value}`))
      : [h('li', {}, 'Aucun changement enregistré.')]));
  };

  const loadStats = async () => {
    if (!canAct()) return;
    const token = ++revision;
    const settingToken = settingRevision;
    root.setAttribute('aria-busy', 'true');
    status.textContent = 'Chargement du journal…';
    try {
      const written = await flushUtteranceLogs();
      if (!canAct() || token !== revision) return;
      const [entries, cards, enabled, displayHistory] = await Promise.all([
        db.getAllUtteranceLogs(),
        db.getAllCards(),
        getUtteranceJournalEnabled(),
        Promise.resolve(readThemeHistory()),
      ]);
      if (!canAct() || token !== revision) return;
      if (settingToken === settingRevision) {
        paintEnabled(enabled);
      }
      paintStats(calculateUtteranceStats(entries, { period, cards, lang: lang() }));
      paintThemeHistory(displayHistory);
      status.textContent = written ? '' : LATE_WORDS;
    } catch (error) {
      warn('utterance_stats_failed', error);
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
    h('div', { class: 'utterance-section utterance-exports' },
      h('h3', {}, 'Exporter la période'),
      h('div', { class: 'utterance-export-actions' }, csvButton, pdfButton),
      exportStatus),
    h('div', { class: 'utterance-section' }, h('h3', {}, 'Résumé de la période'), counts,
      h('p', { class: 'note' }, 'Relire une phrase avec ▶ juste après l’avoir faite n’ajoute pas de message.')), // 11.11
    h('div', { class: 'utterance-columns' },
      h('section', { class: 'utterance-panel' }, h('h3', {}, 'Mots les plus dits — enfant'), childTop),
      h('section', { class: 'utterance-panel' }, h('h3', {}, 'Mots les plus dits — modèle'), modelTop),
      h('section', { class: 'utterance-panel' }, h('h3', {}, 'Non dits depuis 30 jours — enfant'), childUnused),
      h('section', { class: 'utterance-panel' }, h('h3', {}, 'Non dits depuis 30 jours — modèle'), modelUnused)),
    h('div', { class: 'utterance-section' }, h('h3', {}, 'Fonctions lexicales'), functions, functionsNote),
    h('div', { class: 'utterance-section' },
      h('h3', {}, 'Messages enfant par semaine'),
      h('p', { class: 'note' }, 'Les huit dernières semaines, du lundi au dimanche. La semaine en cours va jusqu’à aujourd’hui.'),
      chartHolder,
      h('details', { class: 'utterance-week-details' }, h('summary', {}, 'Voir les valeurs du graphique'),
        h('table', { class: 'utterance-table utterance-week-table' },
          h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'Semaine du'), h('th', { scope: 'col' }, 'Messages enfant'))),
          weekRows))),
    h('details', { class: 'utterance-history' },
      h('summary', {}, 'Historique des thèmes et filtres'),
      h('p', { class: 'note' }, 'Les 50 derniers choix, conservés seulement dans ce téléphone.'),
      themeHistory),
    h('div', { class: 'utterance-section utterance-settings' },
      h('h3', {}, 'Réglages du journal'),
      enabledButton,
      settingStatus,
      clearButton,
      clearStatus));

  queueMicrotask(() => { if (canAct()) void loadStats(); });
  return root;
}
