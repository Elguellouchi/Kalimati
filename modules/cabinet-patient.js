// cabinet-patient.js — Maquette T03 : l’onglet « Aperçu » d’une fiche de dossier.
// Les trois chiffres viennent des fiches reçues (objectifs, essais, autonomie).
// Aucun niveau, aucune durée ni note /5 n’est inventé.
// Dépendances : util.js, ui-icons.js, followup-schema.js.
// API exportée : monthOf, goalChip, snapRow, apercuTab.
// État partagé : aucun.
// Journal erreurs : aucun.
import { h, svgNode } from './util.js';
import { uiIcon } from './ui-icons.js';
import { summaryOf, echangesSeuls, shortDay, latestCard } from './followup-schema.js';
import { briefSummaryCard } from './brief-view.js';

const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
// Lot AL (A07-75) : « décembre 2026 ». Sans l'année, un suivi de deux ans et un suivi d'un mois se lisaient pareil.
export const monthOf = (day) => {
  const month = MONTHS[Number(String(day || '').slice(5, 7)) - 1];
  return month ? `${month} ${String(day).slice(0, 4)}` : '';
};

export function goalChip(summary) {
  if (summary.goalsWorked > 0 && summary.goalsDone === summary.goalsWorked) return ['done', '✓ atteint'];
  if (summary.goalsDone > 0 || summary.goalsProgress > 0) return ['progress', 'en cours'];
  return ['todo', 'à faire'];
}

export function snapRow(snap, isLatest) {
  const summary = summaryOf(snap);
  const [tone, label] = goalChip(summary);
  const autonomy = summary.autonomy === null ? '' : ` · autonomie ${summary.autonomy}%`;
  const echanges = echangesSeuls(snap); // F.3 seul : pas de taux, donc pas d'autonomie non plus
  return h('div', { class: 'pro-row pro-row--static cab-session-row' },
    h('span', { class: 'pro-lead cab-session-frac', 'aria-hidden': 'true' }, `${summary.goalsDone}/${summary.goalsWorked || 0}`),
    h('div', { class: 'pro-row-main' },
      h('b', {}, `Fiche du ${shortDay(snap.day)}`),
      h('small', {}, echanges ? `${echanges} échange${echanges > 1 ? 's' : ''}${isLatest ? ' · la plus récente' : ''}`
        : `${summary.trials} essai${summary.trials > 1 ? 's' : ''}${autonomy}${isLatest ? ' · la plus récente' : ''}`)),
    h('span', { class: 'pro-row-side' }, h('span', { class: `pro-chip pro-chip--${tone === 'done' ? 'done' : tone === 'progress' ? 'progress' : 'ghost'}` }, label)));
}

export function apercuTab({ record, summary, weather, lang = 'fr', onExport }) {
  const recent = [...record.snapshots].slice(-3).reverse();
  const latest = latestCard(record);
  // Lot X (L X-08, L X-14) : le résumé 60 secondes s'affiche en tête de l'Aperçu quand la fiche en contient un.
  const briefCard = latest && latest.brief
    ? briefSummaryCard({ brief: latest.brief, code: record.code, receivedDay: latest.day, lang })
    : null;
  return [
    ...(briefCard ? [briefCard] : []),
    h('section', { class: 'pro-card cab-summary' },
      h('div', { class: 'cab-summary-top' },
        h('h3', {}, 'Autonomie'),
        h('span', { class: 'pro-chip pro-chip--info' }, `${weather.emoji} ${weather.label}`)),
      h('div', { class: 'cab-summary-bottom' },
        h('span', {}, `${summary.goalsWorked} objectif${summary.goalsWorked > 1 ? 's' : ''} · ${summary.goalsDone} atteint${summary.goalsDone > 1 ? 's' : ''}`),
        h('span', { class: 'cab-summary-value' }, summary.autonomy === null ? '—' : `${summary.autonomy}%`))),
    h('p', { class: 'cab-eyebrow' }, 'Dernières fiches'),
    h('div', { class: 'cab-sessions' }, recent.map((snap) => snapRow(snap, snap === latest))),
    h('button', { type: 'button', class: 'pro-btn pro-btn--ghost cab-export', onclick: () => onExport() },
      svgNode(uiIcon('download', 18)), h('span', {}, 'Exporter la fiche pseudonymisée')),
  ];
}
