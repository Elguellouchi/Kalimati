// regles-1106.js — La règle « Atteint » de la version 11.06, celle que les familles voyaient avant les réponses d'Aziz du 23 décembre 2026.
// Dépendances : content.js, util.js (lecture seule).
// API exportée : evaluer1106.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-reponses-m.mjs (comparée à la 11.06, objectif par objectif).
//
// Réponse 48 : un objectif déjà « Atteint » chez une famille le reste, avec sa date, même si la règle est devenue plus exigeante (réponses 44, 46,
// 47 et 50). Ce fichier ne sert qu'à cela. NE PAS LE CORRIGER : même ses défauts sont voulus, c'est une photo du passé. Il dit seulement oui ou non.
import { REINFORCERS } from './content.js';
import { addDays, dayKey } from './util.js';

const note = (t) => t.result === 'plus' || t.result === 'prompt' || t.result === 'minus';
const plus = (t) => t.result === 'plus';
const quota = (list) => (list.length ? list.filter(plus).length / list.length : 0);
const differents = (list) => new Set(list.filter((t) => plus(t) && t.item !== null && t.item !== undefined).map((t) => String(t.item))).size;
function ranger(list, cle) {
  const map = new Map();
  for (const t of list) { const k = cle(t); if (!map.has(k)) map.set(k, []); map.get(k).push(t); }
  return map;
}
const parJour = (list) => [...ranger(list, (t) => t.day)].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, x]) => x);
const parSemaine = (list) => [...ranger(list, (t) => String(t.week))].sort(([a], [b]) => (a < b ? -1 : 1));
const suiteFinale = (oui) => { let n = 0; while (n < oui.length && oui[oui.length - 1 - n]) n += 1; return n; };

// Les objectifs dont la règle a changé depuis : la règle telle qu'elle était. Les autres ont toujours la même (goals.js).
const REGLES = {
  'A.1': { type: 'validSessions', n: 4 }, 'A.4': { type: 'validSessions', n: 4 }, 'A.2': { type: 'reinforcers', social: 3, tangible: 3 },
  'D.1': { type: 'ratio', need: 4, of: 5 }, 'M.2': { type: 'ratio', need: 4, of: 5 }, 'N.1': { type: 'ratio', need: 4, of: 5 }, 'N.2': { type: 'ratio', need: 7, of: 10 },
  'U.1': { type: 'ratio', need: 4, of: 5 }, 'U.3': { type: 'ratio', need: 4, of: 5 }, 'V.1': { type: 'ratio', need: 8, of: 10 }, 'W.1': { type: 'ratio', need: 4, of: 5 },
  'Z.1': { type: 'ratio', need: 4, of: 5 }, 'G.3': { type: 'distinct', min: 8 }, 'E.3': { type: 'manual' },
  'P.1': { type: 'envSkills', env: 'home', min: 5 }, 'P.2': { type: 'envSkills', env: 'school', min: 5 },
};

const ATTEINT = {
  sessions: (r, list) => suiteFinale(parJour(list).filter((x) => x.length >= r.minTrials).map((x) => quota(x) >= r.ratio)) >= r.sessions
    && (!r.minDistinct || differents(list) >= r.minDistinct),
  ratio: (r, list) => { const fin = list.slice(-r.of); return fin.length >= r.of && fin.filter(plus).length >= r.need; },
  consecutive: (r, list) => { const n = suiteFinale(list.map(plus)); return n >= r.n && new Set(list.slice(list.length - n).map((t) => t.day)).size >= (r.minDays || 1); },
  perItem: (r, list) => [...ranger(list, (t) => String(t.item)).values()]
    .filter((x) => { const fin = x.slice(-r.of); return fin.length >= r.of && fin.filter(plus).length >= r.need; }).length >= r.items,
  sessionsDistinct: (r, list) => suiteFinale(parJour(list).map((x) => differents(x) >= r.perSession)) >= r.sessions,
  repertoire: (r, list) => { const fin = new Map(list.map((t) => [String(t.item), t])); return fin.size >= r.items && [...fin.values()].filter(plus).length / r.items >= r.ratio; },
  distinct: (r, list) => differents(list) >= r.min,
  validSessions: (r, list) => suiteFinale(list.map(plus)) >= r.n,
  weekly: (r, list) => {
    let suite = 0; let avant = null; let mieux = 0;
    for (const [semaine, x] of parSemaine(list.filter(plus))) {
      const [y, w] = semaine.split('-W').map(Number);
      const rang = y * 53 + w;
      suite = x.length >= r.perWeek ? (rang === avant + 1 && avant !== null ? suite + 1 : 1) : 0;
      avant = rang; mieux = Math.max(mieux, suite);
    }
    return mieux >= r.weeks;
  },
  daily: (r, list, jour) => {
    const compte = ranger(list.filter(plus), (t) => t.day);
    const assez = (d) => (compte.get(d) || []).length >= r.perDay;
    let suite = 0;
    for (let d = assez(jour) ? jour : addDays(jour, -1); assez(d); d = addDays(d, -1)) suite += 1;
    return suite >= r.days;
  },
  reduction: (r, list) => {
    const semaines = parSemaine(list.filter((t) => t.meta && t.meta.kind));
    const taux = ([, x]) => x.filter((t) => t.meta.kind === 'accident').length / new Set(x.map((t) => t.day)).size;
    if (semaines.length < 4) return false;
    const [debut, fin] = [taux(semaines[0]), taux(semaines[semaines.length - 1])];
    return debut > 0 && (100 * (debut - fin)) / debut >= r.pct;
  },
  manual: (r, list) => list.some((t) => t.meta && t.meta.validated),
};

function atteint(goal, siens, tous, jour) {
  const r = REGLES[goal.id] || goal.rule;
  if (r.type === 'reinforcers') {
    const bons = REINFORCERS.filter((x) => { const list = tous.filter((t) => t.reinforcer === x.id && note(t)); return list.length >= 5 && quota(list) >= 0.7; });
    return bons.filter((x) => x.kind === 'social').length >= r.social && bons.filter((x) => x.kind === 'tangible').length >= r.tangible;
  }
  if (r.type === 'envSkills') {
    const faites = new Set(tous.filter((t) => plus(t) && t.environment === r.env && !t.goalId.startsWith('P.')).map((t) => t.goalId));
    siens.filter(plus).forEach((t) => faites.add(String(t.item)));
    return faites.size >= r.min;
  }
  if (r.type === 'interveners') {
    return ['psy', 'parents', 'teacher'].every((qui) => { const list = tous.filter((t) => t.intervenant === qui && note(t) && !t.goalId.startsWith('P.')); return list.length >= r.minTrials && quota(list) >= r.ratio; });
  }
  return ATTEINT[r.type](r, r.type === 'reduction' ? siens : siens.filter(note), jour);
}

// Même forme que evaluate (progress.js), pour chercher le premier jour où l'objectif était atteint : { status: 'done' | 'progress' }.
export function evaluer1106(goal, siens, tous, { day = dayKey() } = {}) {
  const list = siens.filter((t) => t && t.day).sort((a, b) => a.ts - b.ts);
  return { status: atteint(goal, list, tous.filter((t) => t && t.goalId), day) ? 'done' : 'progress' };
}
