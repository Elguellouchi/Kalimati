// measure-session-view.js — écrans adultes « Séances de mesure » : démarrer/terminer une séance, graphique, historique et export CSV.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ../db.js, ./util.js, ./intl-format.js, ./utterance-log.js, ./measure-session.js, ./profile-data.js, ./error-log.js.
// API exportée : measureSessionSummaryCard, measureSessionScreen, initMeasureSessionTimer.
// État partagé : nav.state.parent, nav.state.lang.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (un code par panne, sans initiales ni notes).
// Tests : tools/e2e/measure-session.spec.mjs.

import * as db from '../db.js';
import { h, btn, dayKey } from './util.js';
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
  measureCountsFrozen,
  measureSessionIsLate,
  onMeasureSessionChange,
  plannedEndOf,
  setMeasureSessionAside,
  startMeasureSession,
} from './measure-session.js';
import { readUsageProfile, defaultMeasurePlace } from './profile-data.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const warn = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/measure-session-view.js', sev: 'warn' });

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

const countsLine = (summary, lang) =>
  `${formatNumber(summary.messagesEnfant, lang)} message(s) enfant · ${formatNumber(summary.messagesModele, lang)} message(s) modèle · ${formatNumber(summary.motsDifferentsEnfant, lang)} mot(s) différent(s) enfant.`;

export function measureSessionSummaryCard(onOpen) {
  const active = getActiveMeasureSession();
  return h('section', { class: 'card-box measure-summary' },
    h('h3', {}, 'Séances de mesure'),
    h('p', {}, 'Compter sans rien envoyer. Gardé seulement dans ce téléphone.'),
    active && measureSessionIsLate(active) ? h('p', { class: 'note' }, 'Une séance est encore ouverte. Ouvrez l’écran pour la terminer.') : null,
    btn('Ouvrir Séances de mesure', onOpen, 'ghost'));
}

export function measureSessionScreen(nav) {
  let selectedActivity = null;
  let revision = 0;
  let busy = false;
  let finishing = false;
  let draftNotes = '';
  let shown = '';
  let last = { sessions: [], entries: [] };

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
      if (!/^\p{L}{2,4}$/u.test(observer)) {
        status.textContent = 'Initiales : 2 à 4 lettres, sans point ni tiret.';
        return;
      }
      if (getActiveMeasureSession()) { // déjà démarrée (autre onglet de l'écran, double toucher)
        status.textContent = 'Une séance est déjà en cours.';
        await loadData();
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
      } catch (error) {
        warn('measure_start_failed', error);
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

  const finishButtons = () => ['measure-finish-confirm', 'measure-finish-all'].map((id) => document.getElementById(id)).filter(Boolean);

  // endTs : fin choisie par l'adulte ; absente = maintenant.
  const confirmFinish = async (endTs = null) => {
    if (!canAct() || busy) return;
    const active = getActiveMeasureSession();
    if (endTs === null && active && measureSessionIsLate(active)) { // la durée a été dépassée pendant que l'écran était ouvert
      shown = '';
      await loadData();
      if (canAct()) status.textContent = 'La séance a duré plus longtemps que prévu : choisissez ce qui compte.';
      return;
    }
    setBusy(true);
    finishButtons().forEach((button) => { button.disabled = true; });
    try {
      // Lot AL (A17-38) : les comptes sont figés pour toujours ; pas de fin tant qu'un mot dit n'est pas écrit.
      const written = await flushUtteranceLogs();
      if (!canAct()) return;
      if (!written) {
        warn('measure_finish_words_not_written');
        status.textContent = 'Fin impossible pour le moment. Les derniers mots dits ne sont pas encore écrits dans le téléphone.';
        return;
      }
      const end = endTs ?? Date.now();
      // R1 : le journal est lu avant la fin pour figer les comptes dans la fiche.
      const entries = await db.getAllUtteranceLogs();
      const finished = await finishMeasureSession({ notes: draftNotes, endTs: end }, { entries });
      if (!canAct()) return;
      if (!finished) {
        status.textContent = 'Fin impossible pour le moment.';
        return;
      }
      finishing = false;
      draftNotes = '';
      const summary = calculateMeasureSummary(finished, entries, { now: end });
      await loadData();
      if (!canAct()) return;
      status.textContent = summaryLine(summary, lang());
    } catch (error) {
      warn('measure_finish_failed', error);
      if (canAct()) status.textContent = 'Fin impossible pour le moment.';
    } finally {
      setBusy(false);
      if (canAct()) finishButtons().forEach((button) => { button.disabled = false; });
    }
  };

  const abandon = async () => {
    if (!canAct() || busy) return;
    setBusy(true);
    try {
      const abandoned = await abandonMeasureSession({ notes: draftNotes });
      if (!canAct()) return;
      finishing = false;
      draftNotes = '';
      await loadData();
      if (!canAct()) return;
      status.textContent = abandoned
        ? 'Séance abandonnée. Vous pouvez en démarrer une nouvelle.'
        : 'Aucune séance à abandonner.';
    } catch (error) {
      warn('measure_abandon_failed', error);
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

  // Lot AL (A17-04) : séance commencée un autre jour et jamais terminée : l'écran propose tout de suite de la fermer.
  const isForgotten = (session) => measureSessionIsLate(session) && dayKey(new Date(session.startTs)) !== dayKey();

  const buildFinish = (session, entries) => {
    const late = measureSessionIsLate(session);
    const forgotten = isForgotten(session);
    const notesArea = h('textarea', {
      id: 'measure-finish-notes',
      maxlength: '500',
      rows: '4',
      'aria-label': 'Notes locales de fin de séance',
      value: draftNotes,
      oninput: (event) => { draftNotes = event.target.value; },
    });
    const finishBtn = (id, label, kind, endTs) => h('button', {
      id, type: 'button', class: `btn ${kind}`, onclick: () => { void confirmFinish(endTs); },
    }, label);
    const now = Date.now();
    const line = (endTs) => countsLine(calculateMeasureSummary({ ...session, endTs }, entries), lang());
    return h('div', { class: 'measure-finish' },
      h('p', { class: 'measure-active-title' }, `Séance en cours : ${sessionLine(session)}`),
      forgotten ? h('p', { class: 'note' }, `Séance du ${formatDate(session.startTs, lang())} jamais terminée.`) : null,
      late ? h('p', { class: 'note' }, `Pendant les ${session.plannedMin} minutes prévues :`) : null,
      h('p', { id: 'measure-finish-summary', class: 'note' }, line(late ? plannedEndOf(session) : now)),
      late ? h('p', { class: 'note' }, 'Depuis le début, jusqu’à maintenant :') : null,
      late ? h('p', { class: 'note' }, line(now)) : null,
      h('label', {}, 'Notes locales (500 caractères maximum)', notesArea),
      h('div', { class: 'measure-finish-actions' },
        late
          ? [finishBtn('measure-finish-confirm', `Compter seulement les ${session.plannedMin} minutes prévues`, 'primary', plannedEndOf(session)),
            finishBtn('measure-finish-all', 'Compter tout', 'ghost', now)]
          : finishBtn('measure-finish-confirm', 'Confirmer la fin', 'primary', null),
        h('button', {
          id: 'measure-abandon',
          type: 'button',
          class: 'btn ghost',
          onclick: () => { void abandon(); },
        }, 'Abandonner la séance'),
        forgotten ? null : btn('Annuler', () => {
          if (!canAct()) return;
          finishing = false;
          status.textContent = '';
          void loadData();
        }, 'ghost')));
  };

  // Lot AL (A17-03) : le formulaire et les notes en cours de frappe ne sont refaits que si l'état de la séance change.
  const paintActive = (entries) => {
    const active = getActiveMeasureSession();
    if (!active) finishing = false;
    else if (isForgotten(active)) finishing = true;
    const key = active ? `${active.id}:${finishing}:${finishing && measureSessionIsLate(active)}` : 'form';
    if (key === shown) return;
    shown = key;
    if (!active) activeHolder.replaceChildren(buildForm());
    else activeHolder.replaceChildren(finishing ? buildFinish(active, entries) : buildActive(active));
  };

  // Lot AL (A17-02) : une séance ratée sort des mesures et peut y revenir ; rien n'est effacé.
  const asideButton = (session) => btn(session.abandonnee ? 'Remettre dans les mesures' : 'Retirer des mesures', async () => {
    if (!canAct() || busy) return;
    setBusy(true);
    try {
      const saved = await setMeasureSessionAside(session, !session.abandonnee, { entries: last.entries });
      if (!canAct()) return;
      await loadData();
      if (!canAct()) return;
      status.textContent = !saved ? 'Changement impossible pour le moment.'
        : saved.abandonnee ? 'Séance retirée : elle ne compte plus dans le graphique ni dans le CSV.' : 'Séance remise dans les mesures.';
    } catch (error) {
      warn('measure_aside_failed', error);
      if (canAct()) status.textContent = 'Changement impossible pour le moment.';
    } finally {
      setBusy(false);
    }
  }, 'ghost tiny');

  const paintHistory = (sessions, entries) => {
    const ended = (Array.isArray(sessions) ? sessions : [])
      .filter((session) => session && session.endTs !== null)
      .sort((a, b) => a.startTs - b.startTs || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    historyList.replaceChildren(...(ended.length ? ended.map((session) => {
      const summary = calculateMeasureSummary(session, entries);
      const realMin = Math.max(0, Math.round(summary.dureeReelleSec / 60));
      // Lot AL (A17-05) : d'abord le jour, l'heure et qui observait.
      const head = h('p', {}, h('strong', {}, `${formatDate(session.startTs, lang())} ${formatTime(session.startTs, lang())}`), ` · ${session.observer}`);
      const frozen = measureCountsFrozen(session);
      if (session.abandonnee) {
        return h('li', { class: 'measure-history-item' }, head,
          h('p', {}, sessionLine(session)),
          h('p', {}, frozen ? 'Séance retirée des mesures.' : 'Séance abandonnée.'),
          h('details', {}, h('summary', {}, 'Notes locales'), h('p', {}, session.notes || 'Aucune note.')),
          frozen ? asideButton(session) : null);
      }
      return h('li', { class: 'measure-history-item' }, head,
        h('p', {}, sessionLine(session), ' · ', // deux morceaux : ensemble, ils restaient à moitié en français en darija
          `${formatNumber(realMin, lang())} min réelles · ${formatNumber(summary.messagesEnfant, lang())} enfant · ${formatNumber(summary.messagesModele, lang())} modèle · ${formatNumber(summary.motsDifferentsEnfant, lang())} mots différents enfant`),
        h('details', {}, h('summary', {}, 'Notes locales'), h('p', {}, session.notes || 'Aucune note.')),
        asideButton(session));
    }) : [h('li', {}, 'Aucune séance terminée.')]));
  };

  const paintChart = (sessions, entries) => {
    if (!selectedActivity) {
      chartHolder.replaceChildren(h('p', { class: 'note' }, 'Choisissez une activité pour voir le graphique.'));
      return;
    }
    let series;
    try {
      series = buildMeasureSessionSeries(sessions, entries, { activity: selectedActivity });
    } catch (error) {
      warn('measure_series_failed', error);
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
      last = { sessions, entries };
      paintActive(entries);
      paintHistory(sessions, entries);
      paintChart(sessions, entries);
    } catch (error) {
      warn('measure_load_failed', error);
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
      paintChart(last.sessions, last.entries); // le graphique seul : rien d'autre ne change à l'écran (A17-03)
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
      setTimeout(() => URL.revokeObjectURL(url), 120000); // le parent peut répondre tard à « Télécharger ? »
      if (canAct()) csvStatus.textContent = 'CSV préparé.';
    } catch (error) {
      warn('measure_csv_failed', error);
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
