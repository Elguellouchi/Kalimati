// measure-session-view.js — écrans adultes « Séances de mesure » : démarrer/terminer une séance, graphique, historique et export CSV.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ../db.js, ./util.js, ./intl-format.js, ./utterance-log.js, ./measure-session.js.
// API exportée : measureSessionSummaryCard, measureSessionScreen, initMeasureSessionTimer.
// État partagé : nav.state.parent, nav.state.lang.
// Journal erreurs : aucun.
// Tests : tools/e2e/measure-session.spec.mjs.

import * as db from '../db.js';
import { h, btn } from './util.js';
import { formatDate, formatNumber, formatTime } from './intl-format.js';
import { flushUtteranceLogs, getUtteranceJournalEnabled } from './utterance-log.js';
import {
  MEASURE_ACTIVITIES,
  MEASURE_PLACES,
  MEASURE_TYPES,
  buildMeasureSessionSeries,
  buildMeasureSessionsCsv,
  calculateMeasureSummary,
  abandonMeasureSession,
  findBaselineInterventionBoundary,
  finishMeasureSession,
  getActiveMeasureSession,
  onMeasureSessionChange,
  startMeasureSession,
} from './measure-session.js';
import { readUsageProfile, defaultMeasurePlace } from './profile-data.js';

const TYPE_LABELS = { baseline: 'Ligne de base', intervention: 'Intervention', suivi: 'Suivi' };
const ACTIVITY_LABELS = { repas: 'Repas', jeu_libre: 'Jeu libre', livre: 'Livre', bain: 'Bain', autre: 'Autre' };
const PLACE_LABELS = { maison: 'Maison', ecole: 'École', cabinet: 'Cabinet' };
const HELP_SENTENCE = "Cet outil sert seulement à compter. Il ne remplace pas l'avis d'un professionnel.";
const SVG_NS = 'http://www.w3.org/2000/svg';

function svgNode(tag, props = {}, ...children) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(props)) node.setAttribute(key, String(value));
  // R6 : un marqueur absent (null) ne doit jamais produire un nœud texte « null ».
  node.append(...children.filter((child) => child !== null && child !== undefined)
    .map((child) => child instanceof Node ? child : document.createTextNode(String(child))));
  return node;
}

const sessionLine = (session) =>
  `${TYPE_LABELS[session.type]} · ${ACTIVITY_LABELS[session.activity]} · ${PLACE_LABELS[session.place]} · ${session.plannedMin} min prévues`;

const summaryLine = (summary, lang = 'fr') =>
  `Séance terminée : ${formatNumber(summary.messagesEnfant, lang)} message(s) enfant, ${formatNumber(summary.messagesModele, lang)} message(s) modèle, ${formatNumber(summary.motsDifferentsEnfant, lang)} mot(s) différent(s) enfant, durée réelle ${formatNumber(summary.dureeReelleSec, lang)} s.`;

function measureChart(series, lang = 'fr') {
  const width = 320;
  const baseline = 126;
  const maxHeight = 94;
  const span = 296;
  const step = span / Math.max(1, series.length);
  // R7 : la barre ne dépasse jamais le pas. Au-delà de ~74 séances, elle restait à 4 px et
  // les barres se chevauchaient. Elle rétrécit désormais avec le pas.
  const barWidth = Math.min(step, Math.max(4, Math.min(24, step * 0.6)));
  const max = Math.max(1, ...series.map((s) => s.messagesEnfant));
  const bars = series.map((s, index) => {
    const height = s.messagesEnfant ? Math.max(3, Math.round((s.messagesEnfant / max) * maxHeight)) : 1;
    return svgNode('rect', {
      class: 'measure-bar',
      x: 12 + index * step + (step - barWidth) / 2,
      y: baseline - height,
      width: barWidth,
      height,
      rx: 4,
      'aria-hidden': 'true',
    });
  });
  const boundary = findBaselineInterventionBoundary(series);
  const marker = boundary === null ? null : svgNode('line', {
    class: 'measure-boundary',
    x1: 12 + boundary * step,
    y1: 20,
    x2: 12 + boundary * step,
    y2: baseline,
    'aria-hidden': 'true',
  });
  const description = series
    .map((s) => `Séance du ${formatDate(s.startTs, lang)} : ${formatNumber(s.messagesEnfant, lang)} message(s) enfant`)
    .join(' ; ');
  return svgNode('svg', {
    class: 'measure-chart',
    viewBox: `0 0 ${width} 144`,
    role: 'img',
    'aria-labelledby': 'measure-chart-title',
    'aria-describedby': 'measure-chart-desc',
  },
  svgNode('title', { id: 'measure-chart-title' }, 'Messages enfant par séance'),
  svgNode('desc', { id: 'measure-chart-desc' }, description),
  svgNode('line', { x1: 12, y1: baseline, x2: 308, y2: baseline, class: 'measure-axis' }),
  marker,
  ...bars);
}

export function measureSessionSummaryCard(onOpen) {
  return h('section', { class: 'card-box measure-summary' },
    h('h3', {}, 'Séances de mesure'),
    h('p', {}, 'Compter sans rien envoyer. Gardé seulement dans ce téléphone.'),
    btn('Ouvrir Séances de mesure', onOpen, 'ghost'));
}

export function measureSessionScreen(nav) {
  let selectedActivity = null;
  let revision = 0;
  let busy = false;
  let finishing = false;

  const canAct = () => nav?.state?.parent === true && root.isConnected;
  const lang = () => nav?.state?.lang || 'fr';
  const status = h('p', { id: 'measure-status', class: 'note', role: 'status' });
  const activeHolder = h('div', { class: 'measure-actions' });
  const chartHolder = h('div', { class: 'measure-chart-holder' });
  const historyList = h('ol', { class: 'measure-history' });
  const csvStatus = h('p', { id: 'measure-csv-status', class: 'note', role: 'status' });

  const setBusy = (value) => {
    busy = value;
    if (!canAct()) return;
    const startButton = document.getElementById('measure-start');
    const csvButton = document.getElementById('measure-csv');
    if (startButton) startButton.disabled = value;
    if (csvButton) csvButton.disabled = value;
  };

  const buildForm = () => {
    const typeSelect = h('select', { id: 'measure-type', 'aria-label': 'Type de séance' },
      h('option', { value: '' }, 'Choisir…'),
      MEASURE_TYPES.map((value) => h('option', { value }, TYPE_LABELS[value])));
    const plannedSelect = h('select', { id: 'measure-planned', 'aria-label': 'Durée prévue' },
      h('option', { value: '' }, 'Choisir…'),
      ['5', '10', '15'].map((value) => h('option', { value }, `${value} minutes`)));
    const observerInput = h('input', {
      id: 'measure-observer',
      maxlength: '4',
      autocomplete: 'off',
      'aria-label': 'Initiales de l’observateur',
      placeholder: 'Ex. TST',
    });
    const activitySelect = h('select', { id: 'measure-form-activity', 'aria-label': 'Activité' },
      h('option', { value: '' }, 'Choisir…'),
      MEASURE_ACTIVITIES.map((value) => h('option', { value }, ACTIVITY_LABELS[value])));
    const placeSelect = h('select', { id: 'measure-place', 'aria-label': 'Lieu' },
      h('option', { value: '' }, 'Choisir…'),
      MEASURE_PLACES.map((value) => h('option', { value }, PLACE_LABELS[value])));
    // Lot U : pour un profil professionnel, le lieu habituel est déjà choisi (école ou cabinet).
    // Le parent garde « Choisir… » : rien ne change pour lui.
    const usual = readUsageProfile();
    if (usual !== 'parent') placeSelect.value = defaultMeasurePlace(usual);
    const startButton = btn('Démarrer la séance', () => { void start(); }, 'primary');
    startButton.id = 'measure-start';

    const start = async () => {
      if (!canAct() || busy) return;
      const type = typeSelect.value;
      const plannedMin = Number(plannedSelect.value);
      const observer = observerInput.value.trim();
      const activity = activitySelect.value;
      const place = placeSelect.value;
      if (!type || !plannedMin || !observer || !activity || !place) {
        status.textContent = 'Choisissez le type, la durée, les initiales, l’activité et le lieu.';
        return;
      }
      status.textContent = '';
      setBusy(true);
      try {
        const enabled = await getUtteranceJournalEnabled();
        if (!canAct()) return;
        if (enabled !== true) {
          status.textContent = 'Le journal des mots est en pause. Activez-le dans « Mots dits » avant de démarrer.';
          return;
        }
        const saved = await startMeasureSession({ type, plannedMin, observer, activity, place });
        if (!canAct()) return;
        if (!saved) {
          status.textContent = 'Démarrage impossible : vérifiez les champs.';
          return;
        }
        await loadData();
      } catch {
        if (canAct()) status.textContent = 'Démarrage impossible pour le moment.';
      } finally {
        setBusy(false);
      }
    };

    return h('div', { class: 'measure-form' },
      h('label', {}, 'Type', typeSelect),
      h('label', {}, 'Durée prévue', plannedSelect),
      h('label', {}, 'Initiales de l’observateur', observerInput),
      h('label', {}, 'Activité', activitySelect),
      h('label', {}, 'Lieu', placeSelect),
      startButton);
  };

  const confirmFinish = async (notesArea) => {
    if (!canAct() || busy) return;
    setBusy(true);
    const confirm = document.getElementById('measure-finish-confirm');
    if (confirm) confirm.disabled = true;
    try {
      await flushUtteranceLogs();
      if (!canAct()) return;
      const endTs = Date.now();
      // R1 : le journal est lu avant la fin pour figer les comptes dans la fiche.
      const entries = await db.getAllUtteranceLogs();
      const finished = await finishMeasureSession({ notes: notesArea.value, endTs }, { entries });
      if (!canAct()) return;
      if (!finished) {
        status.textContent = 'Fin impossible pour le moment.';
        return;
      }
      finishing = false;
      const summary = calculateMeasureSummary(finished, entries, { now: endTs });
      await loadData();
      if (!canAct()) return;
      status.textContent = summaryLine(summary, lang());
    } catch {
      if (canAct()) status.textContent = 'Fin impossible pour le moment.';
    } finally {
      setBusy(false);
      if (canAct()) {
        const again = document.getElementById('measure-finish-confirm');
        if (again) again.disabled = false;
      }
    }
  };

  const abandon = async () => {
    if (!canAct() || busy) return;
    setBusy(true);
    try {
      const abandoned = await abandonMeasureSession();
      if (!canAct()) return;
      finishing = false;
      await loadData();
      if (!canAct()) return;
      status.textContent = abandoned
        ? 'Séance abandonnée. Vous pouvez en démarrer une nouvelle.'
        : 'Aucune séance à abandonner.';
    } catch {
      if (canAct()) status.textContent = 'Abandon impossible pour le moment.';
    } finally {
      setBusy(false);
    }
  };

  const buildActive = (session) => {
    const endButton = btn('Terminer la séance', () => {
      if (!canAct()) return;
      finishing = true;
      status.textContent = '';
      void loadData();
    }, 'ghost');
    endButton.id = 'measure-end';
    return h('div', { class: 'measure-active' },
      h('p', { class: 'measure-active-title' }, `Séance en cours : ${sessionLine(session)}`),
      h('p', { class: 'note' }, `Commencée à ${formatTime(session.startTs, lang())}.`),
      endButton);
  };

  const buildFinish = (session, entries) => {
    const summary = calculateMeasureSummary(session, entries);
    const notesArea = h('textarea', {
      id: 'measure-finish-notes',
      maxlength: '500',
      rows: '4',
      'aria-label': 'Notes locales de fin de séance',
    });
    return h('div', { class: 'measure-finish' },
      h('p', { class: 'measure-active-title' }, `Séance en cours : ${sessionLine(session)}`),
      h('p', { id: 'measure-finish-summary', class: 'note' },
        `${formatNumber(summary.messagesEnfant, lang())} message(s) enfant · ${formatNumber(summary.messagesModele, lang())} message(s) modèle · ${formatNumber(summary.motsDifferentsEnfant, lang())} mot(s) différent(s) enfant.`),
      h('label', {}, 'Notes locales (500 caractères maximum)', notesArea),
      h('div', { class: 'measure-finish-actions' },
        h('button', {
          id: 'measure-finish-confirm',
          type: 'button',
          class: 'btn primary',
          onclick: () => { void confirmFinish(notesArea); },
        }, 'Confirmer la fin'),
        h('button', {
          id: 'measure-abandon',
          type: 'button',
          class: 'btn ghost',
          onclick: () => { void abandon(); },
        }, 'Abandonner la séance'),
        btn('Annuler', () => {
          if (!canAct()) return;
          finishing = false;
          status.textContent = '';
          void loadData();
        }, 'ghost')));
  };

  const paintActive = (entries) => {
    const active = getActiveMeasureSession();
    if (!active) {
      finishing = false;
      activeHolder.replaceChildren(buildForm());
      return;
    }
    activeHolder.replaceChildren(finishing ? buildFinish(active, entries) : buildActive(active));
  };

  const paintHistory = (sessions, entries) => {
    const ended = (Array.isArray(sessions) ? sessions : [])
      .filter((session) => session && session.endTs !== null)
      .sort((a, b) => a.startTs - b.startTs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    historyList.replaceChildren(...(ended.length ? ended.map((session) => {
      const summary = calculateMeasureSummary(session, entries);
      const realMin = Math.max(0, Math.round(summary.dureeReelleSec / 60));
      return h('li', { class: 'measure-history-item' },
        h('p', {}, `${sessionLine(session)} · ${formatNumber(realMin, lang())} min réelles · ${formatNumber(summary.messagesEnfant, lang())} enfant · ${formatNumber(summary.messagesModele, lang())} modèle · ${formatNumber(summary.motsDifferentsEnfant, lang())} mots différents enfant`),
        h('details', {}, h('summary', {}, 'Notes locales'), h('p', {}, session.notes || 'Aucune note.')));
    }) : [h('li', {}, 'Aucune séance terminée.')]));
  };

  const paintChart = (sessions, entries) => {
    if (!selectedActivity) {
      chartHolder.replaceChildren(h('p', { class: 'note' }, 'Choisissez une activité pour voir le graphique.'));
      return;
    }
    let series = [];
    try {
      series = buildMeasureSessionSeries(sessions, entries, { activity: selectedActivity });
    } catch {
      series = [];
    }
    if (!series.length) {
      chartHolder.replaceChildren(h('p', { class: 'note' }, 'Aucune séance terminée pour cette activité.'));
      return;
    }
    chartHolder.replaceChildren(measureChart(series, lang()));
  };

  const loadData = async () => {
    if (!canAct()) return;
    const token = ++revision;
    root.setAttribute('aria-busy', 'true');
    try {
      await flushUtteranceLogs();
      if (!canAct() || token !== revision) return;
      const [sessions, entries] = await Promise.all([db.getAllMeasureSessions(), db.getAllUtteranceLogs()]);
      if (!canAct() || token !== revision) return;
      paintActive(entries);
      paintHistory(sessions, entries);
      paintChart(sessions, entries);
    } catch {
      if (canAct() && token === revision) status.textContent = 'Séances indisponibles pour le moment.';
    } finally {
      if (canAct() && token === revision) root.setAttribute('aria-busy', 'false');
    }
  };

  const activityButtons = MEASURE_ACTIVITIES.map((activity) => {
    const button = btn(ACTIVITY_LABELS[activity], () => {
      if (!canAct() || busy) return;
      selectedActivity = activity;
      for (const candidate of activityButtons) {
        const active = candidate.dataset.activity === activity;
        candidate.setAttribute('aria-pressed', String(active));
        candidate.classList.toggle('active', active);
      }
      void loadData();
    }, 'ghost measure-activity');
    button.dataset.activity = activity;
    button.setAttribute('aria-pressed', 'false');
    return button;
  });

  const csvButton = btn('Exporter les séances en CSV', async () => {
    if (!canAct() || busy) return;
    setBusy(true);
    csvStatus.textContent = 'Préparation du CSV…';
    try {
      await flushUtteranceLogs();
      if (!canAct()) return;
      const [sessions, entries] = await Promise.all([db.getAllMeasureSessions(), db.getAllUtteranceLogs()]);
      if (!canAct()) return;
      const csv = buildMeasureSessionsCsv(sessions, entries);
      const url = URL.createObjectURL(new Blob([csv.content], { type: 'text/csv;charset=utf-8' }));
      const link = h('a', { href: url, download: csv.filename });
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (canAct()) csvStatus.textContent = 'CSV préparé.';
    } catch {
      if (canAct()) csvStatus.textContent = 'Export impossible pour le moment.';
    } finally {
      setBusy(false);
    }
  }, 'ghost');
  csvButton.id = 'measure-csv';

  const root = h('section', { class: 'card-box measure-session', 'aria-busy': 'true' },
    h('h2', {}, 'Séances de mesure'),
    h('p', {}, HELP_SENTENCE),
    h('p', { class: 'note' }, 'Tout reste dans ce téléphone. Aucune séance ne part vers le cloud ni dans la sauvegarde.'),
    status,
    h('div', { class: 'measure-section' }, h('h3', {}, 'Séance en cours'), activeHolder),
    h('div', { class: 'measure-section measure-chart-section' },
      h('h3', {}, 'Messages enfant par séance'),
      h('p', { class: 'note' }, 'Choisissez une activité : le graphique ne mélange jamais deux activités.'),
      h('div', { class: 'measure-activities', 'aria-label': 'Activité du graphique' }, activityButtons),
      chartHolder),
    h('div', { class: 'measure-section' }, h('h3', {}, 'Séances terminées'), historyList),
    h('div', { class: 'measure-section measure-exports' },
      h('h3', {}, 'Exporter'),
      h('div', { class: 'measure-export-actions' }, csvButton),
      csvStatus));

  queueMicrotask(() => { if (canAct()) void loadData(); });
  return root;
}

export function initMeasureSessionTimer() {
  const timer = document.getElementById('measure-timer');
  if (!timer) return;
  let interval = null;
  let current = null;
  const stop = () => {
    if (interval !== null) clearInterval(interval);
    interval = null;
  };
  const isParentMode = () => document.body.classList.contains('parent');
  const paint = (session) => {
    current = session || null;
    // R8 : pas de minuteur en mode enfant (le parent seul le voit), et plus rien à compter sans séance.
    if (!current || !isParentMode()) {
      timer.hidden = true;
      stop();
      return;
    }
    timer.hidden = false;
    const duration = current.plannedMin * 60000;
    timer.setAttribute('aria-valuemax', String(duration));
    const update = () => {
      if (!timer.isConnected) { stop(); return; }
      const elapsed = Math.min(duration, Math.max(0, Date.now() - current.startTs));
      timer.setAttribute('aria-valuenow', String(elapsed));
      timer.style.setProperty('--measure-fill', `${Math.round((elapsed / duration) * 360)}deg`);
      // R8 : une fois la durée prévue atteinte, le minuteur s'arrête au lieu de tourner chaque seconde.
      if (elapsed >= duration) stop();
    };
    update();
    stop();
    if (!timer.hidden) interval = setInterval(update, 1000);
  };
  paint(getActiveMeasureSession());
  onMeasureSessionChange(paint);
  // Le mode parent peut être ouvert ou fermé sans que la séance change.
  document.addEventListener('kalimati-parent', () => paint(current));
}
