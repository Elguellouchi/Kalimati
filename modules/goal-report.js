// goal-report.js — Bloc « Progrès par objectif » et réglages du Lot R dans l'écran Progrès.
// Dépendances : util.js, aba.js, goal-charts.js, session-plan.js, db.js, error-log.js.
// Lot S : dépend aussi de goals.js, choice-trial.js, section-i18n.js. 31/12/2026 : progress.js et essais-comptes.js.
// API exportée : goalReportsBox, lotRSettingsBox, topGoals, formatSwitchEntry.
// État partagé : aucun.
// Journal erreurs : réglage ou objectif de la période non enregistré, journal ou carnet illisible (JS_RUNTIME).
// Tests : tools/test-lot-s.mjs, tools/test-lot-x.mjs, tools/test-lot-al-a16.mjs.
import * as db from '../db.js';
import { h, btn, dayKey, addDays } from './util.js';
import { saveProfile, isHardDay, setHardDay } from './aba.js';
import { arabicText as enArabe } from './ecran-arabe.js';
import { goalChartData, goalChartSvg, decisionTips, recordSwitch, switchLog, switchLabel, switchValueLabel, HELP_LABELS } from './goal-charts.js';
import { SESSION_LENGTHS } from './session-plan.js';
import {
  sessionLengthFor, setSessionLengthFor, helpTypeFor, setHelpTypeFor,
  trialSwitchesFor, setTrialSwitchFor,
  equalPraiseFor, setEqualPraise, refreshTrialSwitches,
} from './choice-trial.js';
import { GOALS } from './goals.js';
import { evaluate } from './progress.js';
import { aUnTaux, dansUnTaux, nombreDit } from './essais-comptes.js';
import { tx, getActiveLang, goalTitle as titleIn } from './section-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
// Lot X (L X-03, L X-06, L X-07, L X-12) : repères du carnet, barres d'aide sur 8 semaines, objectifs de la période.
import { CARNET_KEY, marksOf } from './carnet.js';
import { FOCUS_KEY, activeFocus, setFocus, removeFocus } from './focus-goals.js';
import { helpWeeksFor, promptTrend } from './brief-data.js';
import { briefT } from './brief-i18n.js';
import { carnetT } from './carnet-i18n.js';
import { getDarijaScript } from './languages.js';

const LANG = () => getActiveLang() || 'fr';
const briefLabel = (key, vars = {}) => briefT(key, LANG(), getDarijaScript(), vars);
const escapeHtml = (value) => String(value === undefined || value === null ? '' : value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Couleurs douces des barres empilées d'aide (L X-06) : jamais de rouge.
const HELP_COLORS = {
  plus: '#4E8F6D', verbal: '#5B7FA3', gestuel: '#7C9A6D',
  partiel: '#C2A35A', physique: '#B07D62', appli: '#8A7FA8',
};
// Lot AL (A16-20, A16-21) : le réglage marche, mais seulement jusqu'à la fermeture : l'adulte le sait.
const PAS_GARDE = 'Pas enregistré : ce réglage vaut seulement jusqu’à la fermeture de Kalimati.';
const HELP_KEYS = ['plus', 'verbal', 'gestuel', 'partiel', 'physique', 'appli'];

function goalTitle(goalId) {
  const goal = GOALS.find((g) => g.id === goalId);
  return goal && goal.title ? titleIn(goal, LANG()) : goalId; // Lot AL (A17-14) : dans la langue de l'écran
}

// Lot AL (A16-41) : les objectifs travaillés pendant la période du graphique, du plus noté au moins noté. Un simple passage
// noté (toilettes, choix) n'est pas un essai : il ne remplit pas de graphique.
export function topGoals(trials, today, days = 14) {
  const start = addDays(today, 1 - days);
  const counts = new Map();
  for (const t of trials) {
    if (!t || !t.goalId || !t.day || t.day < start || t.day > today || !dansUnTaux(t)) continue;
    counts.set(t.goalId, (counts.get(t.goalId) || 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}

// 31/12/2026 (F.3) : un objectif sans pourcentage n'a pas de courbe. On montre sa phrase et son nombre d'échanges, les mêmes que dans la liste des objectifs.
const sansCourbe = (trials, today, days = 14) => {
  const start = addDays(today, 1 - days);
  return GOALS.filter((g) => !aUnTaux(g.id) && trials.some((t) => t && t.goalId === g.id && t.day >= start && t.day <= today)).map((g) => g.id);
};
const phraseDuBut = (goalId, trials) => {
  const { detail, count } = evaluate(GOALS.find((g) => g.id === goalId), trials.filter((t) => t && t.goalId === goalId), trials);
  return `${detail} · ${nombreDit(goalId, count)}`;
};

// Petites barres empilées par semaine (8 semaines, de la plus ancienne à la plus récente).
function helpWeeksSvg(weeks) {
  const width = 360;
  const height = 104;
  const padL = 6;
  const baseY = 86;
  const maxH = 68;
  const colW = (width - padL - 6) / 8;
  const maxTotal = Math.max(1, ...weeks.map((w) => w.plus + w.verbal + w.gestuel + w.partiel + w.physique + w.appli));
  const bars = weeks.map((w, i) => {
    const x = padL + i * colW + 4;
    const bw = Math.max(10, colW - 8);
    let y = baseY;
    const parts = [];
    for (const key of HELP_KEYS) {
      const value = Number(w[key]) || 0;
      if (!value) continue;
      const hgt = Math.max(2, Math.round((value / maxTotal) * maxH));
      y -= hgt;
      const label = briefLabel(`prompt_${key}`);
      parts.push(`<rect x="${x}" y="${y}" width="${bw}" height="${hgt}" rx="2" fill="${HELP_COLORS[key]}"><title>${escapeHtml(label)} : ${value}</title></rect>`);
    }
    const weekLabel = escapeHtml(String(w.week || '').split('-W').pop());
    return `<g>${parts.join('')}<text x="${x + bw / 2}" y="${baseY + 14}" text-anchor="middle" font-size="10" fill="currentColor">S${weekLabel}</text></g>`;
  }).join('');
  return `<svg class="goal-help-bars" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(briefLabel('sectionPrompts'))}">${bars}</svg>`;
}

function helpLegend() {
  return h('div', { class: 'row wrap goal-help-legend' },
    ...HELP_KEYS.map((key) => h('span', { class: 'goal-help-key' },
      h('span', { class: 'goal-help-swatch', style: `background:${HELP_COLORS[key]}`, 'aria-hidden': 'true' }),
      ' ',
      briefLabel(`prompt_${key}`))));
}

// Phrase simple de tendance, traduite, seulement si quelque chose bouge (L X-06).
function helpTrendSentence(weeks) {
  const trend = promptTrend(weeks);
  if (!trend.changes.length) return null;
  const top = trend.changes[0];
  return briefLabel('trendSentence', {
    help: briefLabel(`trendHelp_${top.key}`),
    from: top.from,
    to: top.to,
  });
}

const ENV_FR = { home: 'Maison', clinic: 'Cabinet', school: 'École' };
const INT_FR = { parents: 'Papa / Maman', psy: 'Psychologue / Thérapeute', teacher: 'Enseignant(e)' };

// Textes adultes du Lot S dans la langue active (au moins le français ; darija et arabe à relire).
const tS = (key) => tx(key, getActiveLang() || 'fr');

// Libellés des six interrupteurs par jeu (L S-07), dans l'ordre du contrat choice-trial.
const LOT_S_SWITCHES = [
  { key: 'fadeHelp', labelKey: 'lotSSwitchFadeHelp' },
  { key: 'errorBlock', labelKey: 'lotSSwitchErrorBlock' },
  { key: 'soloPraise', labelKey: 'lotSSwitchSoloPraise' },
  { key: 'gates', labelKey: 'lotSSwitchGates' },
  { key: 'reviews', labelKey: 'lotSSwitchReviews' },
  { key: 'probes', labelKey: 'lotSSwitchProbes' },
];

// Libellés du journal des changements qui ont une traduction à eux ; les autres viennent de goal-charts.js.
const LOG_LABEL_KEYS = {
  'aide-efface': 'lotSSwitchFadeHelp',
  'apres-erreur': 'lotSSwitchErrorBlock',
  'grand-bravo-seul': 'lotSSwitchSoloPraise',
  'portes-reussite': 'lotSSwitchGates',
  'revisions': 'lotSSwitchReviews',
  'sondes': 'lotSSwitchProbes',
  'bravo-egal': 'lotSEqualPraise',
};

// Journal lisible : date, heure locale si connue, nom du réglage et valeur (L S-05, L S-07).
export function formatSwitchEntry(e) {
  let time = '';
  if (e && e.ts) {
    const d = new Date(Number(e.ts));
    if (!Number.isNaN(d.getTime())) {
      time = ` ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
  }
  const rawName = String((e && e.name) || '');
  // Lot AE : « aide-B.2 : moins-images » se lit « B.2 · Aide : Moins d’images ».
  const help = /^aide-([A-Z]\.\d+)$/.exec(rawName);
  if (help) return `${e.day}${time} · ${help[1]} · ${enArabe(HELP_LABELS[e.value] || HELP_LABELS.main)}`;
  const [base, suffix] = rawName.split(':');
  // Lot AL (A16-43) : nom et valeur en mots simples, traduits un par un en darija et en arabe.
  const label = LOG_LABEL_KEYS[base] ? tS(LOG_LABEL_KEYS[base]) : enArabe(switchLabel(base));
  const goalTxt = suffix ? ` (${suffix})` : '';
  return `${(e && e.day) || ''}${time} · ${label}${goalTxt} : ${enArabe(switchValueLabel(base, e ? e.value : null))}`;
}

// Graphiques par objectif + filtres lieu / intervenant + conseils de décision (L R-23, R-24).
// L S-07 : les changements d'interrupteur sont chargés et passés aux graphiques.
// L S-08 : les sondes sont comptées et dessinées à part, hors des barres normales.
export function goalReportsBox(allTrials = []) {
  const trials = Array.isArray(allTrials) ? allTrials : [];
  let env = '';
  let intervenant = '';
  let changes = [];
  let focusItems = [];
  let carnetList = [];
  let removedFocus = null;
  let undoTimer = null;
  const body = h('div', { class: 'stack' });
  const undoBar = h('div', { class: 'period-undo', role: 'status', 'aria-live': 'polite', hidden: true });
  const selEnv = h('select', { 'aria-label': 'Filtrer par lieu' },
    h('option', { value: '' }, 'Tous les lieux'),
    Object.entries(ENV_FR).map(([v, l]) => h('option', { value: v }, l)));
  const selInt = h('select', { 'aria-label': 'Filtrer par intervenant' },
    h('option', { value: '' }, 'Tous les intervenants'),
    Object.entries(INT_FR).map(([v, l]) => h('option', { value: v }, l)));
  const today = dayKey();

  // Lot AL (A16-47, A21-17) : l'écran ne montre un changement qu'une fois gardé ; refusé par le téléphone, il est dit et noté.
  const saveFocus = async (change) => {
    try {
      focusItems = await db.updateSetting(FOCUS_KEY, (old) => change(Array.isArray(old) ? old : []));
    } catch {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_objectif_periode_non_enregistre', { module: 'modules/goal-report.js', sev: 'warn' });
      showBar(h('span', {}, 'Pas enregistré. Réessayez.'));
      return false;
    }
    window.dispatchEvent(new CustomEvent('kalimati-period-changed'));
    draw();
    return true;
  };
  const showBar = (...content) => {
    if (undoTimer) clearTimeout(undoTimer);
    undoBar.hidden = false;
    undoBar.replaceChildren(...content);
    undoTimer = setTimeout(() => { undoBar.hidden = true; removedFocus = null; }, 5000);
  };

  const removePeriodGoal = async (goalId) => {
    const item = activeFocus(focusItems).find((entry) => entry.goalId === goalId);
    if (!item || !await saveFocus((list) => removeFocus(list, goalId, { ts: Date.now() }))) return;
    removedFocus = item;
    showBar(
      h('span', {}, briefLabel('periodRemoved')),
      ' ',
      btn(briefLabel('periodUndo'), async () => {
        const back = removedFocus;
        if (!back) return;
        removedFocus = null;
        undoBar.hidden = true;
        // L'objectif retiré est remis dans la liste actuelle, jamais une vieille liste entière par-dessus.
        await saveFocus((list) => setFocus(list, back, { ts: Date.now() }));
      }, 'ghost tiny period-undo-btn'));
  };

  const draw = () => {
    const filtered = trials.filter((t) => (!env || t.environment === env) && (!intervenant || t.intervenant === intervenant));
    const active = activeFocus(focusItems);
    const focusIds = active.map((item) => item.goalId);
    const worked = topGoals(filtered, today);
    const goals = [...new Set([...focusIds, ...worked.slice(0, 8), ...sansCourbe(filtered, today)])];
    const hiddenGoals = worked.filter((id) => !goals.includes(id));
    const script = getDarijaScript();
    const localizedMarks = marksOf(carnetList).map((m) => ({
      day: m.day,
      kind: m.kind,
      label: carnetT(`mark_${m.kind}`, LANG(), script),
    }));
    const periodBlock = h('div', { class: 'period-goals-box', 'data-lotx': 'period-goals' },
      h('div', { class: 'row wrap between' },
        h('strong', {}, briefLabel('periodTitle')),
        btn(briefLabel('periodOpen'), async () => {
          try {
            const { openPeriodScreen } = await import('./focus-goals-ui.js');
            if (!document.body.classList.contains('parent')) return; // 11.10 : cadenas refermé pendant le chargement
            await openPeriodScreen({
              onChanged: () => {
                removedFocus = null; undoBar.hidden = true; // Lot AL (A21-28) : la liste a changé, l'ancien retrait ne s'annule plus
                db.getSetting(FOCUS_KEY).then((value) => { focusItems = Array.isArray(value) ? value : []; draw(); })
                  .catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_objectifs_periode_illisibles', { module: 'modules/goal-report.js', sev: 'warn' }));
              },
            });
            const value = await db.getSetting(FOCUS_KEY);
            focusItems = Array.isArray(value) ? value : [];
            draw();
          } catch {
            logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_objectifs_periode_ouverture', { module: 'modules/goal-report.js', sev: 'warn' });
          }
        }, 'ghost tiny period-open')),
      ...(active.length
        ? active.map((item) => h('div', { class: 'row wrap between period-goal-row', 'data-goal': item.goalId },
          h('span', {}, `${briefLabel('periodMarker')} · ${briefLabel('periodSentence', {
            goal: goalTitle(item.goalId),
            freq: briefLabel(`freq_${item.freq}`),
            place: briefLabel(`place_${item.place}`),
          })}`),
          btn(briefLabel('periodRemove'), () => removePeriodGoal(item.goalId), 'ghost tiny period-remove')))
        : [h('p', { class: 'note' }, briefLabel('noFocus'))]),
      undoBar);
    if (!goals.length) {
      body.replaceChildren(periodBlock, h('p', { class: 'note' }, trials.some((t) => t && ['plus', 'prompt', 'minus'].includes(t.result))
        ? 'Aucun essai noté sur les 14 derniers jours.' : 'Pas encore d’essai noté. Les graphiques arriveront après les premiers essais.'));
      return;
    }
    const blocks = goals.map((goalId) => {
      const isFocus = focusIds.includes(goalId);
      const focusItem = active.find((item) => item.goalId === goalId);
      const titre = h('strong', {}, `Objectif ${goalId}`,
        isFocus ? h('span', { class: 'period-marker' }, ` · ${briefLabel('periodMarker')}`) : null,
        isFocus && focusItem ? h('span', { class: 'note' }, ` · ${briefLabel('periodSentence', {
          goal: goalTitle(goalId),
          freq: briefLabel(`freq_${focusItem.freq}`),
          place: briefLabel(`place_${focusItem.place}`),
        })}`) : null);
      if (!aUnTaux(goalId)) return h('div', { class: 'stack', 'data-goal': goalId }, titre, h('p', { class: 'note' }, phraseDuBut(goalId, filtered)));
      const data = goalChartData(filtered, goalId, { days: 14, today, switchLog: changes, marks: localizedMarks });
      const tips = decisionTips(filtered, { goalId, hardDay: isHardDay() });
      const wrap = h('div', { class: 'goal-chart-card' });
      wrap.innerHTML = goalChartSvg(data);
      // L S-08 : compteurs de sondes séparés, lisibles par l'adulte.
      const probeNote = data.probeCounts && data.probeCounts.total
        ? h('small', { class: 'note' }, `Sondes à part : ${data.probeCounts.maintien.total} maintien, ${data.probeCounts.generalisation.total} généralisation`)
        : null;
      // 11.07 (réponse 50) : les images déjà vues sont dites à part, comme les sondes. Rien n'est caché, rien n'est compté deux fois.
      const revuesNote = data.revues
        ? h('small', { class: 'note' }, `Images déjà vues, à part : ${data.revues}`)
        : null;
      // Réglage par jeu (L R-06) : Main (défaut), Moins d'images, Sans erreur.
      const helpSel = h('select', { 'aria-label': `Type d’aide pour l’objectif ${goalId}` },
        h('option', { value: 'main' }, 'Aide : Main (défaut)'),
        h('option', { value: 'moins-images' }, 'Aide : Moins d’images'),
        h('option', { value: 'sans-erreur' }, 'Aide : Sans erreur'));
      helpSel.value = helpTypeFor(goalId);
      const aideNote = h('p', { class: 'note', role: 'status' });
      helpSel.onchange = async () => {
        aideNote.textContent = '';
        try {
          const v = setHelpTypeFor(goalId, helpSel.value, { refuse: () => { aideNote.textContent = PAS_GARDE; } }); // Lot AL (A16-20)
          await recordSwitch(db, `aide-${goalId}`, v, dayKey());
        } catch {
          logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_reglage_aide_non_enregistre', { module: 'modules/goal-report.js', sev: 'warn' });
        }
      };
      // L X-06 : petites barres d'aide par semaine (8 semaines), légende écrite et phrase de tendance.
      const weeks = helpWeeksFor(filtered, goalId, { day: today });
      const helpWrap = h('div', { class: 'goal-help-weekly' });
      helpWrap.innerHTML = helpWeeksSvg(weeks);
      const trend = helpTrendSentence(weeks);
      const helps = h('div', { class: 'stack goal-help-box' },
        h('strong', {}, briefLabel('sectionPrompts')),
        helpWrap,
        helpLegend(),
        trend ? h('p', { class: 'note goal-help-trend' }, trend) : null,
        h('p', { class: 'note goal-help-encourage' }, briefLabel('encouragement')));
      return h('div', { class: 'stack', 'data-goal': goalId },
        titre,
        wrap,
        probeNote,
        revuesNote,
        helps,
        h('label', { class: 'field' }, helpSel), aideNote,
        h('ul', { class: 'note' }, tips.map((t) => h('li', {}, t))));
    });
    body.replaceChildren(periodBlock, ...blocks,
      hiddenGoals.length ? h('p', { class: 'note' }, `Autres objectifs travaillés sur 14 jours : ${hiddenGoals.join(', ')}.`) : null);
  };
  selEnv.onchange = () => { env = selEnv.value; draw(); };
  selInt.onchange = () => { intervenant = selInt.value; draw(); };
  draw();
  // Charge une seule fois le journal des changements, les objectifs de la période et le carnet, puis redessine.
  switchLog(db).then((list) => { changes = Array.isArray(list) ? list : []; draw(); }).catch(() => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_journal_changements_illisible', { module: 'modules/goal-report.js', sev: 'warn' });
  });
  db.getSettings([FOCUS_KEY, CARNET_KEY]).then(([savedFocus, savedCarnet]) => {
    focusItems = Array.isArray(savedFocus) ? savedFocus : [];
    carnetList = Array.isArray(savedCarnet) ? savedCarnet : [];
    draw();
  }).catch(() => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_carnet_periode_illisible', { module: 'modules/goal-report.js', sev: 'warn' });
  });
  return h('section', { class: 'card-box' }, h('h3', {}, '📈 Progrès par objectif (14 jours)'),
    h('div', { class: 'row wrap' }, selEnv, selInt), body);
}

// Réglages Lot R (L R-21, R-31, R-33) : journée difficile, longueur de séance, journal des changements.
// Lot S : six interrupteurs par jeu (L S-07) et bravo égal (L S-05), réservés à l'écran adulte.
export function lotRSettingsBox() {
  const ls = h('p', { class: 'note' }, '');
  const hard = h('input', { type: 'checkbox' });
  hard.checked = isHardDay();
  hard.onchange = async () => {
    try {
      await setHardDay(hard.checked);
      await recordSwitch(db, 'journee-difficile', hard.checked ? 'oui' : 'non', dayKey());
      ls.textContent = hard.checked ? 'Journée difficile : pas de changement de niveau ni de retour en arrière aujourd’hui.' : 'Journée difficile désactivée.';
    } catch {
      ls.textContent = PAS_GARDE;
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_journee_difficile_non_enregistree', { module: 'modules/goal-report.js', sev: 'warn' });
    }
  };
  const sel = h('select', { 'aria-label': 'Longueur de la séance' },
    SESSION_LENGTHS.map((n) => h('option', { value: n }, n === 0 ? 'Sans limite' : `${n} essais${n === 8 ? ' (séance courte)' : n === 12 ? ' (par défaut)' : ''}`)));
  sel.value = String(sessionLengthFor()); // Lot AL (A10-27) : la durée vraiment utilisée par les jeux
  sel.onchange = async () => {
    try {
      const n = Number(sel.value);
      await saveProfile({ sessionLength: n });
      await setSessionLengthFor(n);
      await recordSwitch(db, 'duree-seance', n, dayKey());
      ls.textContent = n ? `Séance fixée à ${n} essais.` : 'Séance sans limite.';
    } catch {
      ls.textContent = 'Pas enregistré. Réessayez.';
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_duree_seance_non_enregistree', { module: 'modules/goal-report.js', sev: 'warn' });
    }
  };
  const logBox = h('div', { class: 'stack' });
  const drawLog = async () => {
    try {
      const entries = (await switchLog(db)).slice(-12).reverse();
      logBox.replaceChildren(...(entries.length
        ? entries.map((e) => h('small', { class: 'note' }, formatSwitchEntry(e)))
        : [h('small', { class: 'note' }, tS('lotSJournalEmpty'))]));
    } catch {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_journal_changements_affichage', { module: 'modules/goal-report.js', sev: 'warn' });
      logBox.replaceChildren(h('small', { class: 'note' }, tS('lotSJournalEmpty')));
    }
  };
  drawLog();

  // L S-07 : sélecteur de jeu (objectifs existants) et six interrupteurs par jeu.
  // Lot AL (A16-50) : le titre est traduit seul ; collé au code, « Équilibre » restait en français dans le menu arabe.
  const goalSel = h('select', { 'aria-label': 'Choisir le jeu à régler' },
    GOALS.map((g) => h('option', { value: g.id }, `${g.id} — ${enArabe(g.title)}`)));
  if (GOALS.length) goalSel.value = GOALS[0].id;
  const switchesBox = h('div', { class: 'stack' });
  const jeuNote = h('p', { class: 'note', role: 'status' });
  const bravoNote = h('p', { class: 'note', role: 'status' });
  const switchInputs = new Map();
  const syncSwitches = () => {
    const goalId = goalSel.value;
    const values = trialSwitchesFor(goalId);
    switchInputs.forEach((input, key) => {
      const on = values[key] !== false;
      input.checked = on;
      input.setAttribute('aria-checked', String(on));
    });
  };
  const buildSwitches = () => {
    switchInputs.clear();
    const goalId = goalSel.value;
    const rows = LOT_S_SWITCHES.map(({ key, labelKey }) => {
      const input = h('input', { type: 'checkbox', role: 'switch', 'aria-checked': 'true' });
      input.onchange = async () => {
        jeuNote.textContent = '';
        try {
          const clean = await setTrialSwitchFor(goalId, key, input.checked);
          input.checked = clean === true;
          input.setAttribute('aria-checked', String(clean === true));
          await drawLog();
        } catch {
          jeuNote.textContent = PAS_GARDE;
        }
      };
      switchInputs.set(key, input);
      return h('label', { class: 'row' }, input, ' ', tS(labelKey));
    });
    switchesBox.replaceChildren(...rows);
    syncSwitches();
  };
  goalSel.onchange = () => { buildSwitches(); };
  buildSwitches();

  // L S-05 : bravo égal pour tous les essais, désactivé par défaut, avec explication simple.
  const eqInput = h('input', { type: 'checkbox', role: 'switch', 'aria-checked': String(equalPraiseFor()) });
  eqInput.checked = equalPraiseFor();
  eqInput.onchange = async () => {
    bravoNote.textContent = '';
    try {
      const on = await setEqualPraise(eqInput.checked);
      eqInput.checked = on === true;
      eqInput.setAttribute('aria-checked', String(on === true));
      await drawLog();
    } catch {
      bravoNote.textContent = PAS_GARDE;
    }
  };
  // Recharge les réglages enregistrés au démarrage de l'écran (L S-07).
  refreshTrialSwitches().then(() => {
    const eq = equalPraiseFor();
    eqInput.checked = eq;
    eqInput.setAttribute('aria-checked', String(eq));
    syncSwitches();
  }).catch(() => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_reglages_lot_s_rechargement', { module: 'modules/goal-report.js', sev: 'warn' });
  });

  return h('details', { class: 'card-box' },
    h('summary', {}, '🧩 Exercices : séance, journée difficile et changements'),
    h('div', { class: 'stack' },
      h('label', { class: 'row' }, hard, ' 🌧️ Journée difficile aujourd’hui (niveau et palier protégés)'),
      h('label', { class: 'field' }, '⏱️ Longueur d’une séance', sel),
      ls,
      h('div', { class: 'stack' },
        h('strong', {}, 'Interrupteurs par jeu'),
        h('label', { class: 'field' }, 'Jeu à régler', goalSel),
        switchesBox, jeuNote),
      h('div', { class: 'stack' },
        h('label', { class: 'row' }, eqInput, ' ', tS('lotSEqualPraise')),
        h('p', { class: 'note' }, tS('lotSEqualPraiseWhy')), bravoNote),
      h('div', {}, h('strong', {}, 'Journal des changements'), logBox),
      btn('Actualiser le journal', () => drawLog(), 'ghost tiny')));
}
