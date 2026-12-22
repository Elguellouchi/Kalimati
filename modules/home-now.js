// home-now.js — Lot I (E01) : la carte « Maintenant » de l'Accueil.
// Elle lit la routine choisie et les coches du jour dans le téléphone, puis montre la prochaine
// étape à faire. Rien ne part sur le réseau ; si la routine n'a pas d'étape à venir, la carte reste absente.
// Dépendances : util, db, ex-schedule (routines par défaut), languages, section-i18n.
// État partagé : aucun (lecture seule).
// Journal erreurs : aucun (une lecture qui échoue laisse simplement la carte absente).
import { h, dayKey, svgNode } from './util.js';
import * as db from '../db.js';
import { DEFAULT_ROUTINES } from './ex-schedule.js';
import { formatDarijaText, isDarijaArabicScript } from './languages.js';
import { getActiveLang } from './section-i18n.js';

const ROUTINES_ID = 'routines';
const PREFS_ID = 'prefs';

function nextStep(routines, routineId, doneIds) {
  const routine = routines.find((r) => r.id === routineId) || routines[0];
  if (!routine || !Array.isArray(routine.steps)) return null;
  const steps = routine.steps.filter((step) => !step.hidden);
  const index = steps.findIndex((step) => !doneIds.has(step.id));
  if (index < 0) return null;
  const rest = steps.length - index;
  return { routine, step: steps[index], rest, after: steps[index + 1] || null, total: steps.length };
}

// Lot AE : en darija, l'étape porte le même nom que dans Ma journée (« نمشي لبيت الما »).
function nowTexts({ step, rest, after }) {
  if (getActiveLang() === 'dr') {
    const name = (one) => formatDarijaText(one) || one.fr;
    if (isDarijaArabicScript()) return [`دابا: ${name(step)}`, `${rest === 1 ? 'مرحلة وحدة' : `${rest} ديال المراحل`}${after ? ` · ومن بعد ${name(after)}` : ''}`];
    return [`Daba: ${name(step)}`, `${rest} marahil${after ? ` · men b3d ${name(after)}` : ''}`];
  }
  return [`Maintenant : ${step.fr}`, `${rest} étape${rest > 1 ? 's' : ''}${after ? ` · puis ${after.fr.toLowerCase()}` : ''}`];
}

function paint(card, found) {
  if (!card || !card.isConnected) return;
  if (!found) { card.hidden = true; return; }
  const [title, detail] = nowTexts(found);
  card.hidden = false;
  card.replaceChildren(
    // v10.80 (lot J) : un vrai nœud SVG. h('svg') créait un élément HTML vide, sans tracé.
    h('span', { class: 'home-now-icon', 'aria-hidden': 'true' },
      svgNode('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>')),
    h('span', { class: 'home-now-text' },
      h('strong', {}, title),
      h('small', {}, detail)),
    h('span', { class: 'home-now-chevron', 'aria-hidden': 'true' }, '›'));
}

// La carte est d'abord posée vide et masquée : l'Accueil ne bloque jamais sur IndexedDB.
export function homeNowCard(open) {
  const card = h('button', { type: 'button', class: 'home-now', hidden: true, onclick: () => open() });
  const read = async () => {
    const [config, prefs, logs] = await Promise.all([
      db.getScheduleConfig(ROUTINES_ID),
      db.getScheduleConfig(PREFS_ID),
      db.getScheduleLogsOfDay(dayKey()),
    ]);
    const routines = (config && Array.isArray(config.routines) && config.routines.length) ? config.routines : DEFAULT_ROUTINES();
    const routineId = (prefs && prefs.routineId) || 'matin';
    const done = new Set((logs || []).filter((log) => log.routineId === routineId && !log.skipped).map((log) => log.stepId));
    paint(card, nextStep(routines, routineId, done));
  };
  read().catch(() => { card.hidden = true; });
  return card;
}
