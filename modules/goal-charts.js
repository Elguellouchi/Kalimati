// goal-charts.js — Graphiques par objectif, conseils de décision et journal des changements (Lot R, L R-23, R-24, R-33).
// Sans framework, SVG construit en chaînes. Aucune requête réseau, aucune donnée personnelle.
// Dépendances : util.js (addDays), error-log.js, essais-comptes.js.
// API exportée : goalChartData, goalChartSvg, decisionTips, recordSwitch, switchLog, SWITCH_NAMES, HELP_LABELS, switchLabel, switchValueLabel.
// Journal erreurs : changement non enregistré, journal des changements illisible (JS_RUNTIME).
// Tests : tools/test-lot-r.mjs, tools/test-lot-s.mjs, tools/test-lot-al-a16.mjs, tools/test-reponses-m.mjs.
// État partagé : aucun.

import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { compteAuBut } from './essais-comptes.js';

// Ajoute des jours à une clé AAAA-MM-JJ (même calcul local que util.js, sans dépendre du DOM).
function addDays(key, delta) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${dt.getFullYear()}-${mm}-${dd}`;
}

const scored = (t) => t && ['plus', 'prompt', 'minus'].includes(t.result);

// L S-08 : les sondes (maintien, généralisation) restent séparées des essais normaux.
const PROBE_KINDS = ['probe-maintien', 'probe-generalisation'];
const probeKindOf = (t) => (t && t.meta && PROBE_KINDS.includes(t.meta.kind) ? t.meta.kind : null);
// 11.07 (réponse 50) : les barres montrent les mêmes essais que les étoiles et que « 80 % de réussite ». L'échauffement, la révision et le nouvel
// essai après une erreur sont comptés à part (revues), jamais dans les barres : ce sont des images déjà vues.
const dejaVue = (t) => !compteAuBut(t) && !probeKindOf(t);
const zeroCounts = () => ({ plus: 0, prompt: 0, minus: 0, total: 0 });
const countInto = (c, t) => {
  c.total += 1;
  if (t.result === 'plus') c.plus += 1;
  else if (t.result === 'prompt') c.prompt += 1;
  else if (t.result === 'minus') c.minus += 1;
};
const emptyProbes = () => ({ maintien: zeroCounts(), generalisation: zeroCounts(), total: 0 });

// L S-07 : petits repères de changement d'interrupteur, sans texte technique.
const SWITCH_LABELS = {
  'montee-rapide': 'Montée rapide',
  'aide-visuelle': 'Aide visuelle',
  'nombre-images': 'Nombre d’images',
  'duree-seance': 'Durée de séance',
  'journee-difficile': 'Journée difficile',
  'aide-efface': 'Aide qui s’efface',
  'apres-erreur': 'Après une erreur',
  'grand-bravo-seul': 'Grand bravo réservé aux réussites sans aide',
  'portes-reussite': 'Portes de réussite',
  'revisions': 'Révisions',
  'sondes': 'Sondes',
  'bravo-egal': 'Bravo égal pour tous les essais',
};
// Lot AL (A16-43) : un réglage et sa valeur en mots simples, jamais « duree-seance = 12 ». Sert aussi au journal des changements.
export const HELP_LABELS = { main: 'Aide : Main (défaut)', 'moins-images': 'Aide : Moins d’images', 'sans-erreur': 'Aide : Sans erreur' };
const HELP_NAME = /^aide-[A-Z]\.\d+$/;
export function switchLabel(name) {
  const base = String(name || '').split(':')[0];
  return HELP_NAME.test(base) ? 'Type d’aide' : (SWITCH_LABELS[base] || base);
}
export function switchValueLabel(name, value) {
  const base = String(name || '').split(':')[0];
  if (HELP_NAME.test(base)) return HELP_LABELS[value] || HELP_LABELS.main;
  if (value === true) return 'oui';
  if (value === false) return 'non';
  const n = Number(value);
  if (base === 'duree-seance') return n ? `${n} essais` : 'Sans limite';
  if (base === 'aide-visuelle') return n ? `${n} secondes` : 'Pas d’aide';
  if (base === 'nombre-images') return n ? `Toujours ${n}` : 'Automatique';
  return String(value);
}

function escapeXml(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// Prépare les points du graphique d'un objectif sur `days` jours (par défaut 14).
// Filtres : lieu (environment) et intervenant. Les jours difficiles sont marqués pour un fond gris.
// L S-08 : les sondes sont comptées à part (probes, probeCounts), jamais dans les barres normales ; les images déjà vues aussi (revues).
// L S-07 : `switchLog` (journal des changements) place de petits repères aux dates de changement.
export function goalChartData(trials, goalId, { days = 14, environment = null, intervenant = null, today = null, switchLog: changes = [], switches = [], decisionSwitchLog = null, log = null, marks = [] } = {}) {
  const end = today || (trials.reduce((m, t) => (t && t.day && t.day > m ? t.day : m), '')) || '';
  // Filtrage local unique avant la boucle des jours (pas de requête, pas de N+1).
  const pool = trials.filter((t) => scored(t) && (!goalId || t.goalId === goalId)
    && (!environment || t.environment === environment) && (!intervenant || t.intervenant === intervenant));
  const list = Array.from({ length: days }, (_, i) => {
    const day = end ? addDays(end, i - (days - 1)) : '';
    const all = pool.filter((t) => t.day === day);
    const normal = all.filter(compteAuBut);
    const revues = all.filter(dejaVue).length;
    const plus = normal.filter((t) => t.result === 'plus').length;
    const prompt = normal.filter((t) => t.result === 'prompt').length;
    const minus = normal.filter((t) => t.result === 'minus').length;
    const total = normal.length;
    const hardDay = all.some((t) => t.meta && t.meta.hardDay === true);
    const accuracy = total ? Math.round((plus / total) * 100) : 0;
    const probes = emptyProbes();
    all.forEach((t) => {
      const kind = probeKindOf(t);
      if (!kind) return;
      if (kind === 'probe-maintien') countInto(probes.maintien, t);
      else countInto(probes.generalisation, t);
      probes.total += 1;
    });
    return { day, plus, prompt, minus, total, accuracy, hardDay, probes, revues };
  });
  // Jour où le moteur R1 a commencé à écrire les méta (ligne verticale demandée par L R-23).
  const r1Day = trials.filter((t) => t && t.meta && t.meta.engine === 'R1' && (!goalId || t.goalId === goalId))
    .map((t) => t.day).filter(Boolean).sort()[0] || null;
  const probeCounts = { maintien: zeroCounts(), generalisation: zeroCounts(), total: 0 };
  list.forEach((d) => {
    ['maintien', 'generalisation'].forEach((k) => {
      const add = d.probes[k];
      if (!add.total) return;
      probeCounts[k].plus += add.plus;
      probeCounts[k].prompt += add.prompt;
      probeCounts[k].minus += add.minus;
      probeCounts[k].total += add.total;
      probeCounts.total += add.total;
    });
  });
  const probes = list.filter((d) => d.probes.total > 0).flatMap((d) => ['maintien', 'generalisation']
    .filter((k) => d.probes[k].total > 0)
    .map((k) => ({ day: d.day, kind: `probe-${k}`, ...d.probes[k] })));
  const firstDay = list[0] && list[0].day;
  const lastDay = list[list.length - 1] && list[list.length - 1].day;
  const rawChanges = Array.isArray(decisionSwitchLog) ? decisionSwitchLog
    : (Array.isArray(changes) && changes.length ? changes
      : (Array.isArray(log) && log.length ? log : (Array.isArray(switches) ? switches : [])));
  const goalSwitchOk = (name) => {
    const n = String(name || '');
    if (!goalId) return true;
    if (n === `aide-${goalId}`) return true;
    if (n.includes(':')) return n.endsWith(`:${goalId}`);
    return true; // interrupteurs généraux : journée difficile, durée, bravo égal.
  };
  const switchMarks = rawChanges
    .filter((e) => e && e.day && (!firstDay || (e.day >= firstDay && e.day <= lastDay)) && goalSwitchOk(e.name))
    .map((e) => ({ day: e.day, name: String(e.name || ''), value: e.value === undefined ? null : e.value, ts: Number(e.ts) || 0 }))
    .sort((a, b) => (a.day === b.day ? a.ts - b.ts : (a.day < b.day ? -1 : 1)));
  // Lot X (L X-03, L X-07) : repères du carnet du jour, dessinés à part des interrupteurs du Lot S.
  const carnetMarks = (Array.isArray(marks) ? marks : [])
    .filter((m) => m && m.day && (!firstDay || (m.day >= firstDay && m.day <= lastDay)))
    .map((m) => ({ day: m.day, kind: String(m.kind || ''), label: String(m.label || m.kind || '') }))
    .sort((a, b) => (a.day === b.day ? a.kind.localeCompare(b.kind) : (a.day < b.day ? -1 : 1)));
  return { goalId, days: list, r1Day, total: list.reduce((n, d) => n + d.total, 0), revues: list.reduce((n, d) => n + d.revues, 0), probes, probeCounts, switches: switchMarks, marks: carnetMarks };
}

// Graphique SVG simple : barres par jour (vert = seul, orange = avec aide, gris = non réussi),
// fond gris clair les jours difficiles, ligne verticale au jour de départ du moteur R1.
// L S-08 : les sondes sont dessinées dans une petite bande à part, sous les barres.
// L S-07 : les changements d'interrupteur sont de petits traits en haut du graphique.
export function goalChartSvg(data, { width = 560, height = 170 } = {}) {
  const days = (data && data.days) || [];
  const padL = 30; const padT = 16;
  const hasProbes = days.some((d) => d && d.probes && d.probes.total > 0);
  const probeH = hasProbes ? 20 : 0;
  const padB = 26 + probeH;
  const chartH = height - padB - padT;
  const colW = (width - padL - 12) / Math.max(1, days.length);
  const maxTotal = Math.max(3, ...days.map((d) => d.total));
  const y0 = padT + chartH;
  let r1Line = '';
  if (data && data.r1Day) {
    const idx = days.findIndex((d) => d.day === data.r1Day); // Lot AL (A16-42) : hors de la période, aucun trait (il restait collé au bord)
    if (idx >= 0) {
      const x = padL + idx * colW;
      r1Line = `<line x1="${x}" y1="${padT}" x2="${x}" y2="${y0}" stroke="#64B5F6" stroke-width="2" stroke-dasharray="4 3"/><text x="${x + 4}" y="${padT - 3}" font-size="10" fill="currentColor">nouveau calcul</text>`;
    }
  }
  const bars = days.map((d, i) => {
    const x = padL + i * colW + 4;
    const bw = Math.max(10, colW - 8);
    const hp = Math.round((d.plus / maxTotal) * chartH);
    const ha = Math.round((d.prompt / maxTotal) * chartH);
    const hm = Math.round((d.minus / maxTotal) * chartH);
    const label = d.day ? `${d.day.slice(8)}/${d.day.slice(5, 7)}` : '';
    const pr = d.probes || emptyProbes();
    const probeTxt = pr.total
      ? ` ; sondes : ${pr.maintien.total} maintien, ${pr.generalisation.total} généralisation`
      : '';
    const revuesTxt = d.revues ? ` ; images déjà vues : ${d.revues}` : '';
    const title = d.total ? `${label} : ${d.plus} seul, ${d.prompt} avec aide, ${d.minus} non réussi${d.hardDay ? ' (journée difficile)' : ''}${probeTxt}${revuesTxt}`
      : `${label} : ${d.revues ? 'aucune nouvelle image' : 'aucun essai'}${probeTxt}${revuesTxt}`;
    let probeMarks = '';
    if (pr.maintien.total > 0) {
      const cx = x + bw / 2 - 5;
      const cy = y0 + 10;
      probeMarks += `<g><circle cx="${cx}" cy="${cy}" r="3" fill="#5E35B1"/><title>${label} : sonde maintien ${pr.maintien.total} (${pr.maintien.plus} seul, ${pr.maintien.prompt} avec aide, ${pr.maintien.minus} non réussi)</title></g>`;
    }
    if (pr.generalisation.total > 0) {
      const cx = x + bw / 2 + 5;
      const cy = y0 + 10;
      probeMarks += `<g><rect x="${cx - 3}" y="${cy - 3}" width="6" height="6" fill="#00838F"/><title>${label} : sonde généralisation ${pr.generalisation.total} (${pr.generalisation.plus} seul, ${pr.generalisation.prompt} avec aide, ${pr.generalisation.minus} non réussi)</title></g>`;
    }
    return `<g>
      ${d.hardDay ? `<rect x="${x - 2}" y="${padT}" width="${bw + 4}" height="${chartH}" fill="#90A4AE" opacity="0.18"/>` : ''}
      <rect x="${x}" y="${y0 - hp}" width="${bw}" height="${hp}" rx="3" fill="#2E7D32"/>
      <rect x="${x}" y="${y0 - hp - ha}" width="${bw}" height="${ha}" rx="3" fill="#FFB74D"/>
      <rect x="${x}" y="${y0 - hp - ha - hm}" width="${bw}" height="${hm}" rx="3" fill="#90A4AE"/>
      <title>${title}</title>
      ${probeMarks}
      <text x="${x + bw / 2}" y="${y0 + probeH + 18}" text-anchor="middle" font-size="10" fill="currentColor">${label}</text>
    </g>`;
  }).join('');
  const probeLegend = hasProbes
    ? `<text x="2" y="${y0 + 13}" font-size="9" fill="currentColor">sondes</text>`
    : '';
  const switchMarks = (data && Array.isArray(data.switches) ? data.switches : []).map((s) => {
    let idx = days.findIndex((d) => d.day === s.day);
    if (idx < 0) idx = days.findIndex((d) => d.day >= s.day);
    if (idx < 0) return '';
    const x = padL + idx * colW + colW / 2;
    const label = s.day ? `${s.day.slice(8)}/${s.day.slice(5, 7)}` : '';
    const val = switchValueLabel(s.name, s.value);
    return `<g><line x1="${x}" y1="3" x2="${x}" y2="${padT + 6}" stroke="#4527A0" stroke-width="2"/><circle cx="${x}" cy="3" r="2.5" fill="#4527A0"/><title>${escapeXml(s.day || label)} : changement « ${escapeXml(switchLabel(s.name))} » = ${escapeXml(val)}</title></g>`;
  }).join('');
  const switchGroup = switchMarks ? `<g class="goal-switch-marks" aria-label="Changements de réglage">${switchMarks}</g>` : '';
  // Lot X : chaque repère du carnet est un trait vertical discret avec un petit carré (icône différente du rond
  // des interrupteurs), placé plus bas pour ne jamais se superposer aux traits du Lot S.
  const carnetMarks = (data && Array.isArray(data.marks) ? data.marks : []).map((m) => {
    let idx = days.findIndex((d) => d.day === m.day);
    if (idx < 0) idx = days.findIndex((d) => d.day >= m.day);
    if (idx < 0) return '';
    const x = padL + idx * colW + colW / 2;
    const label = m.day ? `${m.day.slice(8)}/${m.day.slice(5, 7)}` : '';
    const yTop = padT + 12;
    const yBottom = Math.max(yTop + 4, y0 - 1);
    return `<g class="goal-carnet-mark" data-mark-day="${escapeXml(m.day)}"><line x1="${x}" y1="${yTop}" x2="${x}" y2="${yBottom}" stroke="#2F6F6A" stroke-width="1.5" stroke-dasharray="2 2"/><rect x="${x - 2.5}" y="${yTop - 2.5}" width="5" height="5" rx="1" fill="#2F6F6A"/><title>${escapeXml(label)} : ${escapeXml(m.label)}</title></g>`;
  }).join('');
  const carnetGroup = carnetMarks ? `<g class="goal-carnet-marks" aria-label="Repères du carnet">${carnetMarks}</g>` : '';
  const empty = days.every((d) => d.total === 0 && !d.revues && !(d.probes && d.probes.total > 0)) ? `<text x="${width / 2}" y="${padT + chartH / 2}" text-anchor="middle" font-size="13" fill="currentColor">Pas encore d’essai sur cette période</text>` : '';
  return `<svg class="goal-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Essais par jour pour cet objectif (sondes, changements et repères du carnet séparés)">${r1Line}${bars}${probeLegend}${switchGroup}${carnetGroup}${empty}</svg>`;
}

// Conseils de décision (L R-24) : phrases simples, sans mot interdit, sans diagnostic.
export function decisionTips(trials, { goalId = null, hardDay = false } = {}) {
  const tips = [];
  if (hardDay) tips.push('Journée difficile : on garde le même niveau et les mêmes images aujourd’hui.');
  const own = trials.filter((t) => scored(t) && (!goalId || t.goalId === goalId));
  // Les sondes et les images déjà vues restent hors du calcul de tendance (L S-08 ; 11.07, réponse 50 : la règle des étoiles).
  // Lot AL (A16-44) : les 10 derniers dans l'ordre du temps, même quand la liste arrive mélangée (sauvegarde, synchro).
  const list = own.filter((t) => compteAuBut(t) && !(t.meta && t.meta.hardDay === true))
    .sort((a, b) => (a.ts || 0) - (b.ts || 0)).slice(-10);
  if (list.length >= 10) {
    const plus = list.filter((t) => t.result === 'plus').length;
    const prompt = list.filter((t) => t.result === 'prompt').length;
    const minus = list.filter((t) => t.result === 'minus').length;
    const rate = plus / list.length;
    // Un jour difficile, « on garde le même niveau » est déjà dit : aucun conseil contraire à côté.
    if (rate >= 0.8 && !hardDay) tips.push('Beaucoup de réussites sans aide : le niveau suivant est possible.');
    else if (rate >= 0.5 && rate < 0.8 && !hardDay) tips.push('On continue comme ça, au même niveau.');
    const plusTot = rate < 0.5 && minus >= 4;
    if (plusTot) tips.push('Moins de la moitié réussies sans aide : rester au même niveau et aider plus tôt.');
    if (prompt >= 4 && !plusTot) tips.push('L’aide est souvent utile : essayez de la proposer un peu plus tard, sans la retirer.');
    if (minus >= 2 && minus < 4) tips.push('Après une erreur, laissez l’enfant réessayer la même image tranquillement.');
  } else if (list.length > 0) {
    tips.push('Continuez quelques essais de plus pour voir une tendance.');
  } else if (own.length > 0) {
    tips.push(own.some((t) => dejaVue(t)) ? 'Seulement des images déjà vues, des contrôles ou une journée difficile : pas encore de tendance.'
      : 'Seulement des essais de journée difficile ou de contrôle : pas encore de tendance.');
  } else {
    tips.push('Aucun essai noté pour cet objectif pour l’instant.');
  }
  return tips;
}

// Journal des changements (L R-33) : un seul réglage change à la fois, chaque décision est notée.
// Lot S (L S-05, L S-07) : ajout des six interrupteurs par jeu et du bravo égal.
export const SWITCH_NAMES = [
  'montee-rapide', 'aide-visuelle', 'nombre-images', 'duree-seance',
  'journee-difficile', 'aide-efface', 'apres-erreur', 'grand-bravo-seul',
  'portes-reussite', 'revisions', 'sondes', 'bravo-egal',
];

export async function recordSwitch(db, name, value, day) {
  try {
    const key = 'decisionSwitchLog';
    const previous = (await db.getSetting(key)) || [];
    const entry = { day, name: String(name), value: value === undefined ? null : value, ts: Date.now() };
    const next = Array.isArray(previous) ? previous.slice(-99) : [];
    next.push(entry);
    await db.setSetting(key, next);
    return entry;
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_journal_changement_non_enregistre', { module: 'modules/goal-charts.js', sev: 'warn' });
    return null;
  }
}

export async function switchLog(db) {
  try {
    const raw = await db.getSetting('decisionSwitchLog');
    return Array.isArray(raw) ? raw : [];
  } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_journal_changements_illisible', { module: 'modules/goal-charts.js', sev: 'warn' }); // Lot AL (A16-47)
    return [];
  }
}
