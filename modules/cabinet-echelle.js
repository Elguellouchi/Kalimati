// cabinet-echelle.js — Lot AM (v11.09) : l'échelle à cinq marches d'un objectif, remplie par le professionnel, de séance en séance.
// Cinq marches, de « bien moins que prévu » à « bien mieux que prévu ». L'attendu se décide avec la famille ; aucun calcul, aucune note globale.
// Dépendances : util.js, goals.js, followup-schema.js, messages-adultes.js, error-log.js.
// API exportée : echelleBox, noterMarche, MARCHES.
// État partagé : aucun. Rangé dans le dossier (record.pro.echelles), sur cet appareil seulement.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans code de dossier.
// Tests : tools/test-lot-am.mjs, tools/test-lot-1-reparations.mjs.
import { h, dayKey } from './util.js';
import { GOALS } from './goals.js';
import { shortDay } from './followup-schema.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { msg } from './messages-adultes.js';
import { langueDans } from './ecran-arabe.js';

export const MARCHES = [[-2, 'Bien moins que prévu'], [-1, 'Un peu moins que prévu'], [0, 'Comme prévu'], [1, 'Un peu mieux que prévu'], [2, 'Bien mieux que prévu']];
const GARDEES = 24;
const signe = (n) => (n > 0 ? `+${n}` : String(n).replace('-', '−'));

// Lot 1 (n° 20) : toucher encore la marche notée aujourd'hui l'enlève. Avant, une marche touchée par erreur ne partait plus jamais.
export function noterMarche(pro, goalId, niveau, day) {
  const notes = pro.echelles?.[goalId] || [];
  const avant = notes.filter((un) => un.day !== day);
  if (notes.some((un) => un.day === day && un.niveau === niveau)) return { ...pro, echelles: { ...pro.echelles, [goalId]: avant } };
  return { ...pro, echelles: { ...pro.echelles, [goalId]: [...avant, { day, niveau }].sort((a, b) => (a.day < b.day ? -1 : 1)).slice(-GARDEES) } };
}

export function echelleBox({ record, card, garderPro }) {
  const ids = [...new Set([...(card.brief?.focus || []).map((item) => item.goalId), ...Object.keys(record().pro?.echelles || {})])].filter((id) => GOALS.some((goal) => goal.id === id));
  const lignes = ids.map((id) => {
    const goal = GOALS.find((un) => un.id === id);
    const histoire = h('p', { class: 'note' });
    const etat = h('p', { class: 'note', role: 'status' });
    const boutons = MARCHES.map(([niveau, nom]) => h('button', {
      type: 'button', class: 'esp-marche', 'data-niveau': String(niveau), 'aria-label': `${signe(niveau)}, ${nom}`,
      onclick: async () => {
        try {
          await garderPro((pro) => noterMarche(pro, id, niveau, dayKey()));
          montrer();
          etat.textContent = notee() ? msg('marche_enlever', {}, langueDans(etat)) : '';
        } catch (error) {
          logDiagnostic(LOG_TYPES.JS_RUNTIME, `echelle_failed:${error?.name || 'error'}`, { module: 'cabinet-echelle.js', sev: 'error' });
          etat.textContent = '⚠️ Le choix n’a pas été gardé. Réessayez.';
        }
      },
    }, h('strong', { dir: 'ltr' }, signe(niveau)), h('span', {}, nom)));
    const notee = () => (record().pro?.echelles?.[id] || []).some((un) => un.day === dayKey());
    const montrer = () => {
      const notes = record().pro?.echelles?.[id] || [];
      const derniere = notes.at(-1);
      for (const bouton of boutons) bouton.setAttribute('aria-pressed', String(derniere?.niveau === Number(bouton.dataset.niveau)));
      // Une date et sa marche par morceau, le signe toujours à gauche : en arabe, « +1 » s'écrivait « 1+ » et la flèche reculait.
      histoire.replaceChildren(...(notes.length ? notes.slice(-6).map((un) => h('span', { class: 'esp-paire' }, h('span', { dir: 'ltr' }, shortDay(un.day)), ' : ', h('b', { dir: 'ltr' }, signe(un.niveau)))) : ['Pas encore noté.']));
    };
    montrer();
    return h('div', { class: 'esp-echelle', 'data-goal': id }, h('p', { class: 'esp-echelle-titre' }, h('strong', {}, `${id} `), goal.title), h('div', { class: 'esp-marches', role: 'group', 'aria-label': `Où en est l’objectif ${id}` }, boutons), histoire, etat);
  });
  return h('section', { class: 'card-box' },
    h('h3', {}, '🪜 Où en est-on, objectif par objectif'),
    h('p', { class: 'note' }, 'Décidez d’abord avec la famille à quoi ressemble le 0. Notez ensuite une marche à chaque séance. Ces notes restent sur cet appareil.'),
    lignes.length ? lignes : h('p', {}, 'Choisissez un objectif de période dans le plan, onglet Aperçu. Il apparaîtra ici avec la prochaine fiche.'));
}
