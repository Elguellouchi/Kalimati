// cabinet-feuille.js — Lot AM (v11.09) : la page A4 de chaque espace, à garder dans le dossier papier ou à lire en réunion.
// Dépendances : util.js, impression.js, cabinet-psy.js, cabinet-ortho.js, cabinet-espaces.js, ex-abc.js.
// API exportée : imprimerEspace.
// État partagé : aucun. Journal erreurs : aucun (impression.js journalise ses refus).
// Tests : tools/test-lot-am.mjs, tools/test-relecture-11.11.mjs, tools/test-page-partagee.mjs, tools/e2e/page-partagee.spec.mjs.
// La feuille porte le code KALI, jamais le surnom local.
import { h } from './util.js';
import { imprimerFeuille } from './impression.js';
import { ANTECEDENTS, BEHAVIORS, CONSEQUENCES, FUNCTIONS_SEAT } from './ex-abc.js';
import { ESPACES, PAS_ENCORE, paires } from './cabinet-espaces.js';
import { bilanPsy } from './cabinet-psy.js';
import { LIMITE_DES_MOTS, bilanOrtho, communicationTab, sonsTab } from './cabinet-ortho.js';

const nom = (liste, id) => liste.find((item) => item.id === id)?.label || id;
const premiers = (liste, comptes) => Object.entries(comptes).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id, n]) => [nom(liste, id), n]);

function pagePsy(record, card) {
  const detail = card.abc.detail;
  return [bilanPsy(card), detail.comportements.length ? h('table', {},
    h('thead', {}, h('tr', {}, ['Comportement', '28 jours', '28 jours d’avant', 'Juste avant', 'Juste après', 'Lecture du psychologue'].map((texte) => h('th', {}, texte)))),
    h('tbody', {}, detail.comportements.map((row) => h('tr', {},
      h('td', {}, nom(BEHAVIORS, row.id)), h('td', {}, String(row.n)), h('td', {}, detail.compare.abc ? String(row.avantN) : '—'),
      h('td', {}, paires(premiers(ANTECEDENTS, row.juste))), h('td', {}, paires(premiers(CONSEQUENCES, row.apres))),
      h('td', {}, nom([...FUNCTIONS_SEAT, { id: 'plusieurs', label: 'Plusieurs à la fois' }], record.pro?.lectures?.[row.id]?.fonction || '') || '—'))))) : null,
  detail.compare.abc || !detail.comportements.length ? null : h('p', { class: 'print-note' }, PAS_ENCORE),
  h('p', { class: 'print-note' }, 'Nombres notés par la famille. Ils décrivent. Ils ne prouvent pas une cause.')];
}

function pageOrtho(card) {
  const detail = card.ortho.detail;
  // Les tableaux de l'écran, sans le dessin, les listes repliées ni les boutons.
  const tables = (nodes) => nodes.filter(Boolean).flatMap((node) => [...node.querySelectorAll('.esp-table')].filter((table) => !table.closest('details')));
  return [bilanOrtho(card), ...tables([...communicationTab({ card }), ...sonsTab({ card })]),
    detail && !detail.compare && detail.maintenant.enfant + detail.maintenant.adulte ? h('p', { class: 'print-note' }, PAS_ENCORE) : null,
    detail ? h('p', { class: 'print-note' }, LIMITE_DES_MOTS) : null,
    h('p', { class: 'print-note' }, 'Touchers comptés par l’application. Aucune comparaison avec d’autres enfants.')];
}

export function imprimerEspace(role, record, card) {
  const titre = `${ESPACES[role].nom} · ${record.code}`;
  void imprimerFeuille(h('div', { class: 'print-area cabinet-print esp-print', 'data-arabe': 'ecole' }, h('div', { class: 'print-sheet' },
    h('h1', {}, titre),
    h('p', {}, `Fiche du ${card.day.split('-').reverse().join('/')} · tranche d’âge ${card.ageBand || 'non renseignée'}`),
    ...(role === 'psy' ? pagePsy(record, card) : pageOrtho(card)),
    h('p', { class: 'print-note' }, 'Rapport créé sur l’appareil avec Kalimati. Données pseudonymisées, rien n’a été envoyé sur internet.'))), { titre });
}
