// goal-charts.js — Graphiques par objectif, conseils de décision et journal des changements (Lot R, L R-23, R-24, R-33).
// Sans framework, SVG construit en chaînes. Aucune requête réseau, aucune donnée personnelle.
// Dépendances : util.js (addDays), error-log.js.
// API exportée : goalChartData, goalChartSvg, decisionTips, recordSwitch, switchLog, SWITCH_NAMES.
// État partagé : aucun.

import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Ajoute des jours à une clé AAAA-MM-JJ (même calcul local que util.js, sans dépendre du DOM).
function addDays(key, delta) {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${dt.getFullYear()}-${mm}-${dd}`;
}

const scored = (t) => t && ['plus', 'prompt', 'minus'].includes(t.result);

// Prépare les points du graphique d'un objectif sur `days` jours (par défaut 14).
// Filtres : lieu (environment) et intervenant. Les jours difficiles sont marqués pour un fond gris.
export function goalChartData(trials, goalId, { days = 14, environment = null, intervenant = null, today = null } = {}) {
  const end = today || (trials.reduce((m, t) => (t && t.day && t.day > m ? t.day : m), '')) || '';
  const list = Array.from({ length: days }, (_, i) => {
    const day = end ? addDays(end, i - (days - 1)) : '';
    const all = trials.filter((t) => scored(t) && t.day === day && (!goalId || t.goalId === goalId)
      && (!environment || t.environment === environment) && (!intervenant || t.intervenant === intervenant));
    const plus = all.filter((t) => t.result === 'plus').length;
    const prompt = all.filter((t) => t.result === 'prompt').length;
    const minus = all.filter((t) => t.result === 'minus').length;
    const total = all.length;
    const hardDay = all.some((t) => t.meta && t.meta.hardDay === true);
    const accuracy = total ? Math.round((plus / total) * 100) : 0;
    return { day, plus, prompt, minus, total, accuracy, hardDay };
  });
  // Jour où le moteur R1 a commencé à écrire les méta (ligne verticale demandée par L R-23).
  const r1Day = trials.filter((t) => t && t.meta && t.meta.engine === 'R1' && (!goalId || t.goalId === goalId))
    .map((t) => t.day).filter(Boolean).sort()[0] || null;
  return { goalId, days: list, r1Day, total: list.reduce((n, d) => n + d.total, 0) };
}

// Graphique SVG simple : barres par jour (vert = seul, orange = avec aide, gris = non réussi),
// fond gris clair les jours difficiles, ligne verticale au jour de départ du moteur R1.
export function goalChartSvg(data, { width = 560, height = 170 } = {}) {
  const days = (data && data.days) || [];
  const padL = 30; const padB = 26; const padT = 16;
  const chartH = height - padB - padT;
  const colW = (width - padL - 12) / Math.max(1, days.length);
  const maxTotal = Math.max(3, ...days.map((d) => d.total));
  let r1Line = '';
  if (data && data.r1Day) {
    const idx = days.findIndex((d) => d.day >= data.r1Day);
    if (idx >= 0) {
      const x = padL + idx * colW;
      r1Line = `<line x1="${x}" y1="${padT}" x2="${x}" y2="${height - padB}" stroke="#64B5F6" stroke-width="2" stroke-dasharray="4 3"/><text x="${x + 4}" y="${padT - 3}" font-size="10" fill="currentColor">moteur R1</text>`;
    }
  }
  const bars = days.map((d, i) => {
    const x = padL + i * colW + 4;
    const bw = Math.max(10, colW - 8);
    const hp = Math.round((d.plus / maxTotal) * chartH);
    const ha = Math.round((d.prompt / maxTotal) * chartH);
    const hm = Math.round((d.minus / maxTotal) * chartH);
    const y0 = padT + chartH;
    const label = d.day ? `${d.day.slice(8)}/${d.day.slice(5, 7)}` : '';
    const title = d.total ? `${label} : ${d.plus} seul, ${d.prompt} avec aide, ${d.minus} non réussi${d.hardDay ? ' (journée difficile)' : ''}` : `${label} : aucun essai`;
    return `<g>
      ${d.hardDay ? `<rect x="${x - 2}" y="${padT}" width="${bw + 4}" height="${chartH}" fill="#90A4AE" opacity="0.18"/>` : ''}
      <rect x="${x}" y="${y0 - hp}" width="${bw}" height="${hp}" rx="3" fill="#2E7D32"/>
      <rect x="${x}" y="${y0 - hp - ha}" width="${bw}" height="${ha}" rx="3" fill="#FFB74D"/>
      <rect x="${x}" y="${y0 - hp - ha - hm}" width="${bw}" height="${hm}" rx="3" fill="#90A4AE"/>
      <title>${title}</title>
      <text x="${x + bw / 2}" y="${height - 8}" text-anchor="middle" font-size="10" fill="currentColor">${label}</text>
    </g>`;
  }).join('');
  const empty = days.every((d) => d.total === 0) ? `<text x="${width / 2}" y="${padT + chartH / 2}" text-anchor="middle" font-size="13" fill="currentColor">Pas encore d’essai sur cette période</text>` : '';
  return `<svg class="goal-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Essais par jour pour cet objectif">${r1Line}${bars}${empty}</svg>`;
}

// Conseils de décision (L R-24) : phrases simples, sans mot interdit, sans diagnostic.
export function decisionTips(trials, { goalId = null, hardDay = false } = {}) {
  const tips = [];
  if (hardDay) tips.push('Journée difficile : on garde le même niveau et les mêmes images aujourd’hui.');
  const list = trials.filter((t) => scored(t) && (!goalId || t.goalId === goalId) && !(t.meta && t.meta.hardDay === true)).slice(-10);
  if (list.length >= 10) {
    const plus = list.filter((t) => t.result === 'plus').length;
    const prompt = list.filter((t) => t.result === 'prompt').length;
    const minus = list.filter((t) => t.result === 'minus').length;
    const rate = plus / list.length;
    if (rate >= 0.8) tips.push('Beaucoup de réussites seules : le niveau suivant est possible.');
    else if (rate < 0.5 && minus >= 4) tips.push('Moins de la moitié réussies seules : rester au même niveau et aider plus tôt.');
    if (prompt >= 4) tips.push('L’aide est souvent utile : essayez de la proposer un peu plus tard, sans la retirer.');
    if (minus >= 2 && minus < 4) tips.push('Après une erreur, laissez l’enfant réessayer la même image tranquillement.');
  } else if (list.length > 0) {
    tips.push('Continuez quelques essais de plus pour voir une tendance.');
  } else {
    tips.push('Aucun essai noté pour cet objectif pour l’instant.');
  }
  return tips;
}

// Journal des changements (L R-33) : un seul réglage change à la fois, chaque décision est notée.
export const SWITCH_NAMES = ['montee-rapide', 'aide-visuelle', 'nombre-images', 'duree-seance'];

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
    return [];
  }
}
