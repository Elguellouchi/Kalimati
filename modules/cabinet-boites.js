// cabinet-boites.js — Lot AL : encadrés du cabinet qui ne font que montrer des chiffres (sortis de cabinet.js, plafond de 800 lignes).
// Chaleur des sections, langage du cabinet, langage et accompagnement d'un dossier. Aucun bouton, aucune écriture, aucun réseau.
// Dépendances : util.js, goals.js, followup-schema.js, cabinet-charts.js.
// API exportée : roleName, heatmap, languageCabinetBox, languageBox, avsPatientBox, evolutionBox.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a07.mjs.
import { h } from './util.js';
import { SECTIONS } from './goals.js';
import { sectionAverages, promptTotal, latestCard, seriesOf, shortDay, summaryOf, echangesSeuls, comparables } from './followup-schema.js';
import { kpi, sparkline } from './cabinet-charts.js';

const ROLE_NAMES = {
  psy: 'Psychologue / thérapeute',
  parents: 'Famille',
  teacher: 'École / AVS',
  avs: 'Auxiliaire de vie (AVS)',
  ortho: 'Orthophoniste', // Lot AL (A06-50)
};
const ENV_NAMES = { clinic: '🧩 Cabinet', home: '🏠 Maison', school: '🏫 École' };
export const roleName = (id) => ROLE_NAMES[id] || id;
const envName = (id) => ENV_NAMES[id] || id;

export function heatmap(list) {
  const rows = SECTIONS.map((section) => {
    const values = list.map((record) => {
      const latest = latestCard(record);
      return latest ? sectionAverages(latest).get(section.id) : null;
    }).filter((entry) => entry && entry.scored > 0);
    if (!values.length) return null;
    const pct = Math.round(values.reduce((sum, entry) => sum + entry.pct, 0) / values.length);
    return h('div', { class: 'cab-heat-row' },
      h('span', { class: 'cab-heat-name' }, `${section.emoji} ${section.name}`),
      h('div', { class: 'cab-heat-bar', style: { background: `color-mix(in srgb, var(--brand) ${Math.max(10, pct)}%, var(--surface))` } }, h('span', {}, `${pct}%`)),
      h('small', {}, `${values.length} enfant${values.length > 1 ? 's' : ''}`));
  }).filter(Boolean);
  return rows.length ? h('div', { class: 'cab-heat' }, rows) : h('p', { class: 'note' }, 'Pas encore assez de fiches pour dessiner la chaleur des sections.');
}

export function languageCabinetBox(patients) {
  const latest = patients.map(latestCard).filter(Boolean);
  const sum = { ortho: 0, ortho30: 0, abc: 0, abc30: 0, mluCount: 0, mluSum: 0, atec: 0 };
  latest.forEach((card) => {
    sum.ortho += card.ortho.total;
    sum.ortho30 += card.ortho.last30;
    sum.abc += card.abc.total;
    sum.abc30 += card.abc.last30;
    if (card.ortho.mlu !== null) { sum.mluCount += 1; sum.mluSum += card.ortho.mlu; }
    if (card.atec) sum.atec += 1;
  });
  return h('details', { class: 'card-box' },
    h('summary', {}, '🗣️ Langage & comportements (cabinet)'),
    h('div', { class: 'cab-kpis small' },
      kpi('🗣️', sum.ortho, 'notes orthophonie'),
      kpi('📏', sum.mluCount ? Math.round((sum.mluSum / sum.mluCount) * 10) / 10 : '—', 'MLU moyen'),
      kpi('🧩', sum.abc, 'épisodes ABC'),
      kpi('📋', sum.atec ? `${sum.atec}/${latest.length}` : '—', 'bilans inspirés de l’ATEC')), // Lot AL (A16-26) : le questionnaire de Kalimati n'est pas l'ATEC officiel
    h('p', { class: 'note' }, `Sur les 30 derniers jours : ${sum.ortho30} note(s) orthophonie, ${sum.abc30} épisode(s) ABC.`));
}

export function avsPatientBox(card) {
  const roles = card.intervenants;
  const envs = card.environments;
  const routines = card.routines;
  const routineAutonomy = routines.logs ? Math.round((100 * routines.autonomous) / routines.logs) : null;
  const roleRows = roles.map((row) => h('div', { class: 'cab-bar-row' },
    h('span', {}, roleName(row.id)),
    h('div', { class: 'progress-bar' }, h('span', { style: { width: `${row.autonomy ?? 0}%` } })),
    h('strong', {}, row.autonomy === null ? '—' : `${row.autonomy}%`),
    h('small', {}, `${row.trials} essais · ${row.days} j`)));
  const envRows = envs.map((row) => h('div', { class: 'cab-bar-row' },
    h('span', {}, envName(row.id)),
    h('div', { class: 'progress-bar' }, h('span', { style: { width: `${row.autonomy ?? 0}%` } })),
    h('strong', {}, row.autonomy === null ? '—' : `${row.autonomy}%`),
    h('small', {}, `${row.trials} essais`)));
  return h('details', { class: 'card-box', open: true },
    h('summary', {}, '🤝 Accompagnement & AVS'),
    h('p', { class: 'note' }, 'Essais notés selon le rôle présent (école / AVS, famille, psychologue) et routines réussies sans aide ou avec rappel. Ces chiffres décrivent le travail de l’équipe ; ils ne remplacent pas votre observation clinique.'),
    h('div', { class: 'cab-cols' },
      h('div', {}, h('h4', {}, 'Rôles'), roleRows.length ? roleRows : h('p', { class: 'note' }, 'Aucun essai par rôle.')),
      h('div', {}, h('h4', {}, 'Lieux'), envRows.length ? envRows : h('p', { class: 'note' }, 'Aucun essai par lieu.'))),
    h('div', { class: 'cab-kpis small' },
      kpi('📅', routines.logs, 'routines notées'),
      kpi('✨', routineAutonomy === null ? '—' : `${routineAutonomy}%`, 'routines sans aide'),
      kpi('🧭', promptTotal(card), 'aides guidées'),
      kpi('🏫', routines.reminded, 'routines avec rappel')));
}

export function languageBox(card) {
  const ortho = card.ortho;
  const abc = card.abc;
  const atec = card.atec;
  if (!ortho.total && !abc.total && !atec) {
    return h('details', { class: 'card-box' }, h('summary', {}, '🗣️ Langage & comportements'), h('p', { class: 'note' }, 'Pas encore de notes orthophonie, de journal ABC ni de bilan inspiré de l’ATEC dans les fiches reçues.'));
  }
  const atecDelta = atec && atec.baseline !== null ? atec.total - atec.baseline : null;
  return h('details', { class: 'card-box' },
    h('summary', {}, '🗣️ Langage & comportements'),
    h('div', { class: 'cab-kpis small' },
      kpi('🗣️', ortho.total, 'notes orthophonie'),
      kpi('📏', ortho.mlu === null ? '—' : ortho.mlu, 'MLU récent'),
      kpi('🧩', abc.total, 'épisodes ABC'),
      kpi('📋', atec ? `${atec.total}/179` : '—', 'dernier bilan inspiré de l’ATEC')),
    atecDelta !== null ? h('p', { class: 'note' }, `Bilan inspiré de l’ATEC : ${atecDelta === 0 ? 'stable' : atecDelta < 0 ? `baisse de ${Math.abs(atecDelta)} points (progrès)` : `hausse de ${atecDelta} points`} depuis le premier bilan.`) : null,
    h('p', { class: 'note' }, `Sur les 30 derniers jours : ${ortho.last30} note(s) orthophonie, ${abc.last30} épisode(s) ABC.`));
}

// Évolution longue : 120 jours d'autonomie reconstitués depuis les fiches reçues, plus un avant/après.
export function evolutionBox(record) {
  if (record.snapshots.length < 2) return null;
  const current = latestCard(record);
  const reference = record.snapshots[0];
  const nowSummary = summaryOf(current); const echanges = echangesSeuls(current);
  const thenSummary = summaryOf(reference);
  // Lot AL (A07-11) : une fiche ne porte que 28 jours. Les 120 jours viennent de toutes les fiches gardées ; la plus récente gagne.
  const days = new Map(record.snapshots.flatMap((snap) => snap.days).map((entry) => [entry.day, entry]));
  const series = seriesOf({ days: [...days.values()] }, 120);
  const delta = nowSummary.autonomy !== null && thenSummary.autonomy !== null && comparables(current, reference)
    ? nowSummary.autonomy - thenSummary.autonomy
    : null;
  const deltaText = delta === null ? '—' : `${delta >= 0 ? '+' : ''}${delta} pts`;
  const goalDelta = nowSummary.goalsDone - thenSummary.goalsDone;
  return h('details', { class: 'card-box', open: true },
    h('summary', {}, '📊 Évolution sur 120 jours'),
    sparkline(series.map((entry) => entry.autonomy), { width: 520, height: 110 }),
    h('div', { class: 'cab-kpis small' },
      kpi('⏳', shortDay(reference.day), 'fiche de départ'),
      kpi('🌟', thenSummary.autonomy === null ? '—' : `${thenSummary.autonomy}%`, 'autonomie de départ'),
      kpi(delta === null ? '📊' : delta >= 0 ? '📈' : '📉', deltaText, 'écart autonomie'),
      kpi('🎯', `${goalDelta >= 0 ? '+' : ''}${goalDelta}`, 'écart objectifs atteints')),
    h('p', { class: 'note' }, echanges // F.3 seul
      ? `Entre le ${shortDay(reference.day)} et le ${shortDay(current.day)} : ${echanges} échange${echanges > 1 ? 's' : ''} sur la dernière fiche. Les jours sans essai restent vides, jamais inventés.`
      : `Entre le ${shortDay(reference.day)} et le ${shortDay(current.day)} : ${nowSummary.trials} essais notés sur la dernière fiche. Les jours sans essai restent vides, jamais inventés.`));
}
