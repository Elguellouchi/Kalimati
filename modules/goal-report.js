// goal-report.js — Bloc « Progrès par objectif » et réglages du Lot R dans l'écran Progrès.
// Dépendances : util.js, aba.js, goal-charts.js, session-plan.js, db.js, error-log.js.
// API exportée : goalReportsBox, lotRSettingsBox.
// État partagé : aucun.
import * as db from '../db.js';
import { h, btn, dayKey } from './util.js';
import { profile, saveProfile, isHardDay, setHardDay } from './aba.js';
import { goalChartData, goalChartSvg, decisionTips, recordSwitch, switchLog } from './goal-charts.js';
import { SESSION_LENGTHS, sessionLength } from './session-plan.js';
import { setSessionLengthFor, helpTypeFor, setHelpTypeFor } from './choice-trial.js';

const ENV_FR = { home: 'Maison', clinic: 'Cabinet', school: 'École' };
const INT_FR = { parents: 'Papa / Maman', psy: 'Psychologue / Thérapeute', teacher: 'Enseignant(e)' };

// Graphiques par objectif + filtres lieu / intervenant + conseils de décision (L R-23, R-24).
export function goalReportsBox(allTrials = []) {
  const trials = Array.isArray(allTrials) ? allTrials : [];
  let env = '';
  let intervenant = '';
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
      const data = goalChartData(filtered, goalId, { days: 14, today });
      const tips = decisionTips(filtered, { goalId, hardDay: isHardDay() });
      const wrap = h('div', { class: 'goal-chart-card' });
      wrap.innerHTML = goalChartSvg(data);
      // Réglage par jeu (L R-06) : Main (défaut), Moins d'images, Sans erreur.
      const helpSel = h('select', { 'aria-label': `Type d’aide pour l’objectif ${goalId}` },
        h('option', { value: 'main' }, 'Aide : Main (défaut)'),
        h('option', { value: 'moins-images' }, 'Aide : Moins d’images'),
        h('option', { value: 'sans-erreur' }, 'Aide : Sans erreur'));
      helpSel.value = helpTypeFor(goalId);
      helpSel.onchange = async () => {
        const v = setHelpTypeFor(goalId, helpSel.value);
        await recordSwitch(db, `aide-${goalId}`, v, dayKey());
      };
      return h('div', { class: 'stack' }, h('strong', {}, `Objectif ${goalId}`), wrap,
        h('label', { class: 'field' }, helpSel),
        h('ul', { class: 'note' }, tips.map((t) => h('li', {}, t))));
    });
    body.replaceChildren(...blocks);
  };
  selEnv.onchange = () => { env = selEnv.value; draw(); };
  selInt.onchange = () => { intervenant = selInt.value; draw(); };
  draw();
  return h('section', { class: 'card-box' }, h('h3', {}, '📈 Progrès par objectif (14 jours)'),
    h('div', { class: 'row wrap' }, selEnv, selInt), body);
}

// Réglages Lot R (L R-21, R-31, R-33) : journée difficile, longueur de séance, journal des changements.
export function lotRSettingsBox() {
  const ls = h('p', { class: 'note' }, '');
  const hard = h('input', { type: 'checkbox' });
  hard.checked = isHardDay();
  hard.onchange = async () => {
    await setHardDay(hard.checked);
    await recordSwitch(db, 'journee-difficile', hard.checked ? 'oui' : 'non', dayKey());
    ls.textContent = hard.checked ? 'Journée difficile : pas de changement de niveau ni de retour en arrière aujourd’hui.' : 'Journée difficile désactivée.';
  };
  const sel = h('select', { 'aria-label': 'Longueur de la séance' },
    SESSION_LENGTHS.map((n) => h('option', { value: n }, n === 0 ? 'Sans limite' : `${n} essais${n === 8 ? ' (séance courte)' : n === 12 ? ' (par défaut)' : ''}`)));
  sel.value = String(sessionLength(profile));
  sel.onchange = async () => {
    const n = Number(sel.value);
    await saveProfile({ sessionLength: n });
    await setSessionLengthFor(n);
    await recordSwitch(db, 'duree-seance', n, dayKey());
    ls.textContent = n ? `Séance fixée à ${n} essais.` : 'Séance sans limite.';
  };
  const logBox = h('div', { class: 'stack' });
  const drawLog = async () => {
    const entries = (await switchLog(db)).slice(-8).reverse();
    logBox.replaceChildren(...(entries.length
      ? entries.map((e) => h('small', { class: 'note' }, `${e.day} · ${e.name} : ${e.value}`))
      : [h('small', { class: 'note' }, 'Aucun changement noté pour l’instant.')]));
  };
  drawLog();
  return h('details', { class: 'card-box' },
    h('summary', {}, '🧩 Exercices : séance, journée difficile et changements'),
    h('div', { class: 'stack' },
      h('label', { class: 'row' }, hard, ' 🌧️ Journée difficile aujourd’hui (niveau et palier protégés)'),
      h('label', { class: 'field' }, '⏱️ Longueur d’une séance', sel),
      ls,
      h('div', {}, h('strong', {}, 'Journal des changements'), logBox),
      btn('Actualiser le journal', () => drawLog(), 'ghost tiny')));
}
