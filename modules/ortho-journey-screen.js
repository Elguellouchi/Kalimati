// ortho-journey-screen.js — écran « Parcours orthophonique » (maquette T06).
// Rôle : montrer les cinq étapes réelles du parcours souffle → mots, avec leur état
// (terminée, en cours, à venir) et le compteur de réussites réel enregistré dans le téléphone.
// Aucune durée, aucune date, aucun chiffre inventé : seuls les compteurs de ortho-path-data.js.
// Dépendances : db.js, util.js, ui-icons.js, ortho-path-data.js, error-log.js.
// API exportée : orthoJourneyScreen(nav), stepDetail.
// État partagé : aucun (lecture seule du réglage « orthoPath »).
// Journal erreurs : LOG_TYPES.JS_RUNTIME si la lecture du parcours échoue.
// Tests : tools/test-ortho-path.mjs (données), tools/test-lot4-qualite.mjs, tools/test-lot-al-a21.mjs (ce fichier).
import * as db from '../db.js';
import { h, skeleton } from './util.js';
import { appIcon } from './ui-icons.js';
import { PATH_SETTING_KEY, PATH_STEPS, WINS_TO_OPEN, cleanPath, isOpen } from './ortho-path-data.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const STATE_LABEL = { done: 'terminée', now: 'en cours', next: 'à venir' };
const STATE_CHIP = { done: 'done', now: 'progress', next: 'todo' };
const STATE_ICON = { done: 'check', now: 'play', next: 'lock' };

// L'état d'une étape se déduit du seul compteur réel : réussites notées et seuil d'ouverture.
function stepState(path, index) {
  const wins = Number(path.wins[PATH_STEPS[index].id]) || 0;
  if (wins >= WINS_TO_OPEN) return 'done';
  return isOpen(path, index) ? 'now' : 'next';
}

// Ce que l'adulte a réellement noté, sans ajouter de durée ni de date.
export function stepDetail(state, wins) {
  if (state === 'done') return `${wins} réussites · étape terminée`; // Lot AL (A21-43) : plus de « 9 réussites sur 3 »
  if (state === 'now') return `${wins} réussite${wins > 1 ? 's' : ''} sur ${WINS_TO_OPEN}`;
  if (wins === 1) return `pas encore ouverte · ${WINS_TO_OPEN} réussites à l’étape d’avant · déjà une réussite`;
  if (wins > 1) return `pas encore ouverte · ${WINS_TO_OPEN} réussites à l’étape d’avant · déjà ${wins} réussites`;
  return `pas encore ouverte · ${WINS_TO_OPEN} réussites à l’étape d’avant`;
}

function stepItem(step, index, path) {
  const wins = Number(path.wins[step.id]) || 0;
  const state = stepState(path, index);
  const meter = state === 'now'
    ? h('div', {
      class: 'pro-meter pro-tl-meter', role: 'progressbar',
      'aria-valuemin': '0', 'aria-valuemax': String(WINS_TO_OPEN),
      'aria-valuenow': String(Math.min(wins, WINS_TO_OPEN)),
      'aria-label': `Réussites à l’étape ${step.title}`,
    }, h('i', { style: { width: `${Math.min(100, Math.round((wins / WINS_TO_OPEN) * 100))}%` } }))
    : null;
  return h('li', { class: `pro-tl-item is-${state}` },
    h('div', { class: 'pro-tl-card' },
      h('span', { class: 'pro-tl-ico', 'aria-hidden': 'true' }, step.emoji),
      h('div', { class: 'pro-tl-text' },
        h('strong', {}, `${index + 1} · ${step.title}`),
        h('span', { class: 'pro-sub' }, stepDetail(state, wins))),
      h('span', { class: `pro-chip pro-chip--${STATE_CHIP[state]}` }, appIcon(STATE_ICON[state], 13), STATE_LABEL[state]),
      meter));
}

// Le parcours enregistré, ou null si la base n'a pas répondu : l'écran le dit, et ne montre jamais « tout est à refaire ».
async function readPath() {
  try {
    return cleanPath(await db.getSetting(PATH_SETTING_KEY));
  } catch (error) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `journey_path_read_failed:${error?.name || 'error'}`, { module: 'modules/ortho-journey-screen.js', sev: 'warn' });
    return null;
  }
}

export function orthoJourneyScreen(nav) {
  const body = h('div', { class: 'pro-stack journey-body', 'aria-busy': 'true' }, skeleton(4, 'Chargement du parcours'));
  const subtitle = h('p', { class: 'pro-sub' }, 'Souffle → mots · lecture en cours');
  const screen = h('div', { class: 'screen journey-screen' },
    h('div', { class: 'pro-head journey-head' },
      h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Retour', onclick: () => nav?.back?.() }, appIcon('arrow-left', 18)),
      h('div', { class: 'pro-titles' }, h('h2', {}, 'Parcours'), subtitle)),
    body);

  async function paint() {
    const path = await readPath();
    if (!path) { unreadable(); return; }
    const done = PATH_STEPS.filter((s) => (Number(path.wins[s.id]) || 0) >= WINS_TO_OPEN).length;
    subtitle.textContent = `${done} étape${done > 1 ? 's' : ''} terminée${done > 1 ? 's' : ''} sur ${PATH_STEPS.length}`;
    body.replaceChildren(
      h('ol', { class: 'pro-timeline', role: 'list' }, PATH_STEPS.map((step, index) => stepItem(step, index, path))),
      h('div', { class: 'pro-banner pro-banner--info' }, appIcon('shield', 16),
        h('span', {}, 'Le parcours est une proposition. Vous pouvez sauter ou revenir à une étape : aucune durée n’est imposée.')),
      h('section', { class: 'pro-card' },
        h('h3', {}, 'Où continuer'),
        h('p', { class: 'note' }, 'L’atelier ballon est dans « Jeux », carte « Mon parcours de voix », avec le cadenas ouvert. Il garde ici chaque réussite notée « Réussi ».')),
      h('p', { class: 'note' }, 'Les compteurs viennent uniquement des notations faites dans le téléphone. Rien n’est envoyé.'));
    body.removeAttribute('aria-busy');
  }

  function unreadable() {
    body.removeAttribute('aria-busy');
    subtitle.textContent = 'Souffle → mots';
    body.replaceChildren(h('p', { class: 'note' }, 'Le parcours ne peut pas être lu pour le moment. Rouvrez l’écran dans un instant.'));
  }

  paint().catch((error) => {
    unreadable();
    logDiagnostic(LOG_TYPES.JS_RUNTIME, `journey_screen_failed:${error?.name || 'error'}`, { module: 'modules/ortho-journey-screen.js', sev: 'error' });
  });
  return screen;
}
