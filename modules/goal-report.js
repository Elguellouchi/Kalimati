// goal-report.js — Bloc « Progrès par objectif » et réglages du Lot R dans l'écran Progrès.
// Dépendances : util.js, aba.js, goal-charts.js, session-plan.js, db.js, error-log.js.
// Lot S : dépend aussi de goals.js, choice-trial.js, section-i18n.js.
// API exportée : goalReportsBox, lotRSettingsBox.
// État partagé : aucun.
import * as db from '../db.js';
import { h, btn, dayKey } from './util.js';
import { profile, saveProfile, isHardDay, setHardDay } from './aba.js';
import { goalChartData, goalChartSvg, decisionTips, recordSwitch, switchLog } from './goal-charts.js';
import { SESSION_LENGTHS, sessionLength } from './session-plan.js';
import {
  setSessionLengthFor, helpTypeFor, setHelpTypeFor,
  TRIAL_SWITCHES, trialSwitchesFor, setTrialSwitchFor,
  equalPraiseFor, setEqualPraise, refreshTrialSwitches,
} from './choice-trial.js';
import { GOALS } from './goals.js';
import { tx, getActiveLang } from './section-i18n.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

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

// Nombre affiché dans le journal des changements : traduit si connu, sinon le nom brut.
const LOG_LABEL_KEYS = {
  'journee-difficile': 'lotSSwitchErrorBlock',
  'duree-seance': null,
  'aide-efface': 'lotSSwitchFadeHelp',
  'apres-erreur': 'lotSSwitchErrorBlock',
  'grand-bravo-seul': 'lotSSwitchSoloPraise',
  'portes-reussite': 'lotSSwitchGates',
  'revisions': 'lotSSwitchReviews',
  'sondes': 'lotSSwitchProbes',
  'bravo-egal': 'lotSEqualPraise',
};

// Journal lisible : date, heure locale si connue, nom du réglage et valeur (L S-05, L S-07).
function formatSwitchEntry(e) {
  let time = '';
  if (e && e.ts) {
    const d = new Date(Number(e.ts));
    if (!Number.isNaN(d.getTime())) {
      time = ` ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    }
  }
  const rawName = String((e && e.name) || '');
  const [base, suffix] = rawName.split(':');
  const labelKey = LOG_LABEL_KEYS[base];
  // « journee-difficile » n'a pas de clé dédiée : on garde un libellé simple en français.
  const label = base === 'journee-difficile' ? 'Journée difficile' : (labelKey ? tS(labelKey) : base);
  const goalTxt = suffix ? ` (${suffix})` : '';
  const val = e && e.value === true ? 'oui' : (e && e.value === false ? 'non' : String(e && e.value));
  return `${(e && e.day) || ''}${time} · ${label}${goalTxt} : ${val}`;
}

// Graphiques par objectif + filtres lieu / intervenant + conseils de décision (L R-23, R-24).
// L S-07 : les changements d'interrupteur sont chargés et passés aux graphiques.
// L S-08 : les sondes sont comptées et dessinées à part, hors des barres normales.
export function goalReportsBox(allTrials = []) {
  const trials = Array.isArray(allTrials) ? allTrials : [];
  let env = '';
  let intervenant = '';
  let changes = [];
  const body = h('div', { class: 'stack' });
  const selEnv = h('select', { 'aria-label': 'Filtrer par lieu' },
    h('option', { value: '' }, 'Tous les lieux'),
    Object.entries(ENV_FR).map(([v, l]) => h('option', { value: v }, l)));
  const selInt = h('select', { 'aria-label': 'Filtrer par intervenant' },
    h('option', { value: '' }, 'Tous les intervenants'),
    Object.entries(INT_FR).map(([v, l]) => h('option', { value: v }, l)));
  const counts = new Map();
  trials.forEach((t) => { if (t && t.goalId) counts.set(t.goalId, (counts.get(t.goalId) || 0) + 1); });
  const goals = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([id]) => id);
  const today = dayKey();
  const draw = () => {
    if (!goals.length) { body.replaceChildren(h('p', { class: 'note' }, 'Pas encore d’essai noté. Les graphiques arriveront après les premiers essais.')); return; }
    const blocks = goals.map((goalId) => {
      const filtered = trials.filter((t) => (!env || t.environment === env) && (!intervenant || t.intervenant === intervenant));
      const data = goalChartData(filtered, goalId, { days: 14, today, switchLog: changes });
      const tips = decisionTips(filtered, { goalId, hardDay: isHardDay() });
      const wrap = h('div', { class: 'goal-chart-card' });
      wrap.innerHTML = goalChartSvg(data);
      // L S-08 : compteurs de sondes séparés, lisibles par l'adulte.
      const probeNote = data.probeCounts && data.probeCounts.total
        ? h('small', { class: 'note' }, `Sondes à part : ${data.probeCounts.maintien.total} maintien, ${data.probeCounts.generalisation.total} généralisation`)
        : null;
      // Réglage par jeu (L R-06) : Main (défaut), Moins d'images, Sans erreur.
      const helpSel = h('select', { 'aria-label': `Type d’aide pour l’objectif ${goalId}` },
        h('option', { value: 'main' }, 'Aide : Main (défaut)'),
        h('option', { value: 'moins-images' }, 'Aide : Moins d’images'),
        h('option', { value: 'sans-erreur' }, 'Aide : Sans erreur'));
      helpSel.value = helpTypeFor(goalId);
      helpSel.onchange = async () => {
        try {
          const v = setHelpTypeFor(goalId, helpSel.value);
          await recordSwitch(db, `aide-${goalId}`, v, dayKey());
        } catch {
          logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_reglage_aide_non_enregistre', { module: 'modules/goal-report.js', sev: 'warn' });
        }
      };
      return h('div', { class: 'stack' }, h('strong', {}, `Objectif ${goalId}`), wrap,
        probeNote,
        h('label', { class: 'field' }, helpSel),
        h('ul', { class: 'note' }, tips.map((t) => h('li', {}, t))));
    });
    body.replaceChildren(...blocks);
  };
  selEnv.onchange = () => { env = selEnv.value; draw(); };
  selInt.onchange = () => { intervenant = selInt.value; draw(); };
  draw();
  // Charge le journal des changements une seule fois, puis redessine les graphiques.
  switchLog(db).then((list) => { changes = Array.isArray(list) ? list : []; draw(); }).catch(() => {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_journal_changements_illisible', { module: 'modules/goal-report.js', sev: 'warn' });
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
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_journee_difficile_non_enregistree', { module: 'modules/goal-report.js', sev: 'warn' });
    }
  };
  const sel = h('select', { 'aria-label': 'Longueur de la séance' },
    SESSION_LENGTHS.map((n) => h('option', { value: n }, n === 0 ? 'Sans limite' : `${n} essais${n === 8 ? ' (séance courte)' : n === 12 ? ' (par défaut)' : ''}`)));
  sel.value = String(sessionLength(profile));
  sel.onchange = async () => {
    try {
      const n = Number(sel.value);
      await saveProfile({ sessionLength: n });
      await setSessionLengthFor(n);
      await recordSwitch(db, 'duree-seance', n, dayKey());
      ls.textContent = n ? `Séance fixée à ${n} essais.` : 'Séance sans limite.';
    } catch {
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
  const goalSel = h('select', { 'aria-label': 'Choisir le jeu à régler' },
    GOALS.map((g) => h('option', { value: g.id }, `${g.id} — ${g.title}`)));
  if (GOALS.length) goalSel.value = GOALS[0].id;
  const switchesBox = h('div', { class: 'stack' });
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
        try {
          const clean = await setTrialSwitchFor(goalId, key, input.checked);
          input.checked = clean === true;
          input.setAttribute('aria-checked', String(clean === true));
          await drawLog();
        } catch {
          logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_interrupteur_jeu_non_enregistre', { module: 'modules/goal-report.js', sev: 'warn' });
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
    try {
      const on = await setEqualPraise(eqInput.checked);
      eqInput.checked = on === true;
      eqInput.setAttribute('aria-checked', String(on === true));
      await drawLog();
    } catch {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_bravo_egal_non_enregistre_ui', { module: 'modules/goal-report.js', sev: 'warn' });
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
        switchesBox),
      h('div', { class: 'stack' },
        h('label', { class: 'row' }, eqInput, ' ', tS('lotSEqualPraise')),
        h('p', { class: 'note' }, tS('lotSEqualPraiseWhy'))),
      h('div', {}, h('strong', {}, 'Journal des changements'), logBox),
      btn('Actualiser le journal', () => drawLog(), 'ghost tiny')));
}
