// progress.js — Calcule l'état de chaque objectif du PEI à partir des essais notés (critères de réussite du PEI).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : content.js, aba.js, util.js, essais-comptes.js, rappel-toilettes.js.
// API exportée : accidentStats, aRecule, accidentSentence, passagesNotes, TROP_PEU, reinforcerStats, matrix, competencesParLieu, evaluate.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a16.mjs (un essai chiffré par règle), tools/test-reponses-m.mjs (réponses d'Aziz 44, 46, 47 et 50),
//   tools/test-securite-enfant.mjs (F.3), tools/test-note-de-l-adulte.mjs (montrer et nommer les lettres, n° 61),
//   tools/test-partie-2-b2.mjs (le sablier fini d'A.1 et A.4), tools/test-partie-2-a.mjs (X.3).
// Calcule l'état de chaque objectif du PEI à partir des essais notés (critères de réussite du PEI).
import { REINFORCERS } from './content.js';
import { INTERVENANTS, ENVIRONMENTS } from './aba.js';
import { addDays, dayKey, percent } from './util.js';
import { aUnTaux, compteAuBut, dansUnTaux, horsEcran, noteParAdulte, sablierFini } from './essais-comptes.js';
import { rappelsConnus } from './rappel-toilettes.js';

const isScored = (t) => t.result === 'plus' || t.result === 'prompt' || t.result === 'minus';
const isPlus = (t) => t.result === 'plus';
const byTime = (a, b) => a.ts - b.ts;
const clamp = (x) => Math.max(0, Math.min(100, Math.round(x)));

function groupBy(trials, key) {
  const map = new Map();
  for (const t of trials) {
    const k = typeof key === 'function' ? key(t) : t[key];
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(t);
  }
  return map;
}

function trailingRun(flags) {
  let run = 0;
  for (let i = flags.length - 1; i >= 0 && flags[i]; i -= 1) run += 1;
  return run;
}

function distinctPlus(trials) {
  return new Set(trials.filter((t) => isPlus(t) && t.item !== null && t.item !== undefined).map((t) => String(t.item))).size;
}

// Dernier résultat de chaque image, mot ou lettre de la liste.
function lastPerItem(trials) {
  const latest = new Map();
  trials.forEach((t) => { if (t.item !== null && t.item !== undefined) latest.set(String(t.item), t); });
  return [...latest.values()];
}

// Lot AL (A16-14) : numéro du lundi de la semaine d'un jour. Deux semaines de suite diffèrent toujours de 1, même au Nouvel An.
function mondayIndex(day) {
  const [y, m, d] = String(day).split('-').map(Number);
  return Math.floor((Date.UTC(y, m - 1, d) / 86400000 + 3) / 7);
}

// Lot AL (A16-06, A16-07) : quand il y a plusieurs conditions, le pourcentage est celui de la moins avancée.
const least = (...parts) => clamp(100 * Math.min(1, ...parts));

// 11.07 (réponse 47) : « 4/5 sur 2 semaines » regarde les derniers jours notés, en entier, jusqu'à avoir assez de jours ET assez d'essais.
// Avant, cinq essais faits à la suite suffisaient. Rend ces essais et leur nombre de jours différents.
function derniersJours(trials, minDays, minTrials) {
  let last = [];
  let jours = 0;
  for (const [, list] of [...groupBy(trials, 'day').entries()].sort(([a], [b]) => b.localeCompare(a))) {
    if (jours >= minDays && last.length >= minTrials) break;
    last = [...list, ...last];
    jours += 1;
  }
  return { last, jours };
}
const joursDits = (jours, minDays) => `${Math.min(jours, minDays)}/${minDays} jours différents`;

// trials : les essais comptés (essais-comptes.js) ; notes : tous les essais notés de l'objectif, images déjà vues comprises.
const RULES = {
  sessions(rule, trials, notes = trials) {
    // 11.07 (réponse 50) : le taux ne compte que les nouvelles images. La longueur de la séance, elle, compte tout ce que l'enfant a fait ce
    // jour-là (sinon une séance de 12 essais n'en aurait jamais 10 nouveaux), avec au moins la moitié de nouvelles images.
    const faits = groupBy(notes, 'day');
    const days = [...groupBy(trials, 'day').entries()].sort(([a], [b]) => a.localeCompare(b))
      .filter(([day, list]) => faits.get(day).length >= rule.minTrials && list.length >= Math.ceil(rule.minTrials / 2)).map(([, list]) => list);
    const run = trailingRun(days.map((list) => list.filter(isPlus).length / list.length >= rule.ratio));
    const distinct = distinctPlus(trials);
    const distinctOk = !rule.minDistinct || distinct >= rule.minDistinct;
    const detail = `${Math.min(run, rule.sessions)}/${rule.sessions} séances à ≥ ${Math.round(rule.ratio * 100)} %`
      + (rule.minDistinct ? ` · ${distinct}/${rule.minDistinct} différents` : '');
    return { done: run >= rule.sessions && distinctOk, pct: least(run / rule.sessions, rule.minDistinct ? distinct / rule.minDistinct : 1), detail };
  },
  ratio(rule, trials) {
    // 31/12/2026, sécurité de l'enfant (F.3) : cinq sons dans dix échanges de suite, ou moins. Les échanges sans son sont dans la suite, mais ajouter un
    // silence ne peut ni faire baisser le chiffre, ni enlever « atteint ». Les anciens silences, écrits « non réussi », sont lus comme les nouveaux.
    if (rule.meilleureSuite) {
      const mieux = trials.reduce((max, _, i) => Math.max(max, trials.slice(Math.max(0, i + 1 - rule.of), i + 1).filter(isPlus).length), 0);
      return { done: mieux >= rule.need, pct: least(mieux / rule.need), detail: `Meilleure suite : ${mieux}/${Math.min(trials.length, rule.of)} échanges avec un son (but ${rule.need}/${rule.of})` };
    }
    if (rule.minDays) {
      const { last, jours } = derniersJours(trials, rule.minDays, rule.of);
      const plus = last.filter(isPlus).length;
      const part = last.length ? plus / last.length / (rule.need / rule.of) : 0;
      return {
        done: last.length >= rule.of && jours >= rule.minDays && part >= 1, pct: least(part, last.length / rule.of, jours / rule.minDays),
        detail: [`${plus}/${last.length} réussis (but ${rule.need}/${rule.of})`, joursDits(jours, rule.minDays)].join(' · '),
      };
    }
    const last = trials.slice(-rule.of);
    const plus = last.filter(isPlus).length;
    return { done: last.length >= rule.of && plus >= rule.need, pct: least(plus / rule.need, last.length / rule.of), detail: `${plus}/${last.length} sur les ${rule.of} derniers essais (but ${rule.need}/${rule.of})` };
  },
  consecutive(rule, trials) {
    let run = 0;
    const runDays = new Set();
    for (let i = trials.length - 1; i >= 0 && isPlus(trials[i]); i -= 1) { run += 1; runDays.add(trials[i].day); }
    const daysOk = !rule.minDays || runDays.size >= rule.minDays;
    const days = rule.minDays ? ` · ${Math.min(runDays.size, rule.minDays)}/${rule.minDays} jours` : '';
    return { done: run >= rule.n && daysOk, pct: least(run / rule.n, rule.minDays ? runDays.size / rule.minDays : 1), detail: `${Math.min(run, rule.n)}/${rule.n} réussites de suite${days}` };
  },
  // Lot AL (A16-13) : chaque consigne ou mot commencé compte pour sa part. Avant, 100 réussites sur 50 consignes montraient 0 %.
  perItem(rule, trials) {
    const parts = [...groupBy(trials.filter((t) => t.item !== null && t.item !== undefined), (t) => String(t.item)).values()].map((list) => {
      const last = list.slice(-rule.of);
      return Math.min(1, last.filter(isPlus).length / rule.need, last.length / rule.of);
    }).sort((a, b) => b - a);
    const mastered = parts.filter((part) => part >= 1).length;
    const goal = rule.minItems || rule.items;
    const sum = parts.slice(0, goal).reduce((total, part) => total + part, 0);
    return { done: mastered >= goal, pct: least(sum / goal), detail: `${mastered}/${goal} acquis (${rule.need}/${rule.of} chacun)` };
  },
  // Lot AL (A16-05) : comme pour la règle « sessions », un jour avec moins d'essais que le but ne peut ni réussir ni casser la
  // série : il s'affiche comme séance en cours. Lot AL (A16-09) : « 12/15 » veut dire 12 images réussies ET au moins 12 sur 15 de
  // celles montrées ce jour-là (dernier essai de chaque image) ; avant, les erreurs ne comptaient jamais.
  // 01/01/2027 (n° 61) : pour les lettres (Q.1), montrer et nommer sont deux travaux. Un « pas encore » ou « avec aide » en nommant n'enlève jamais une
  // lettre montrée le même jour, ni une séance réussie à l'écran. Un enfant qui fait seulement l'un des deux est compté comme avant.
  sessionsDistinct(rule, trials) {
    const compter = (list) => {
      if (!rule.of) return { good: distinctPlus(list), seen: 0, n: list.length, part: distinctPlus(list) / rule.perSession };
      const latest = lastPerItem(list);
      const good = latest.filter(isPlus).length;
      return { good, seen: latest.length, n: list.length, part: latest.length ? Math.min(good / rule.perSession, (good / latest.length) / (rule.perSession / rule.of)) : 0 };
    };
    // Un jour : l'écran seul, et toutes les notes (sans ce que nommer enlèverait à une lettre montrée). Le plus avancé des deux compte.
    const mark = (list) => {
      const notesEcran = list.filter((t) => !horsEcran(t));
      const montrees = new Set(lastPerItem(notesEcran).filter(isPlus).map((t) => String(t.item)));
      const ecran = compter(notesEcran);
      const tout = compter(list.filter((t) => isPlus(t) || !horsEcran(t) || !montrees.has(String(t.item))));
      return { ...(ecran.part > tout.part ? ecran : tout), total: tout.n, ecran };
    };
    const days = [...groupBy(trials, 'day').entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, list]) => ({ day, ...mark(list) }));
    let run = 0;
    let aEcran = 0; // les séances de la série réussies à l'écran : une séance ratée en nommant les laisse, et n'enlève que les séances nommées
    for (const jour of days) {
      if (jour.ecran.part >= 1) aEcran += 1; else if (jour.ecran.n >= rule.perSession) aEcran = 0;
      if (jour.part >= 1) run += 1; else if (jour.total >= rule.perSession || jour.ecran.n >= rule.perSession) run = aEcran;
    }
    // La dernière séance réussie est déjà dans la série : elle ne s'ajoute pas une deuxième fois (A16-06).
    const reste = (jour) => (jour && jour.part < 1 ? jour.part : 0);
    // Un jour où l'enfant a seulement nommé, sans réussir la séance, ne cache pas la dernière séance commencée à l'écran, si elle est plus avancée.
    const fin = days[days.length - 1] || { day: '', good: 0, seen: 0, n: 0, part: 0, ecran: {} };
    const commencee = fin.part < 1 && !fin.ecran.n ? [...days].reverse().find((jour) => jour.ecran.n) : null;
    const last = reste(commencee) > reste(fin) ? commencee : fin;
    const open = last.day === dayKey() && last.n < rule.perSession;
    const extra = reste(last);
    const score = rule.of ? `${last.good}/${last.seen} réussies (but ${rule.perSession}/${rule.of})` : `${last.good}/${rule.perSession}`;
    return {
      done: run >= rule.sessions, pct: least((run + extra) / rule.sessions),
      detail: `${open ? 'Séance en cours' : 'Dernière séance'} : ${score} · ${Math.min(run, rule.sessions)}/${rule.sessions} séances réussies`,
    };
  },
  // Lot AL (A16-08) : le taux se calcule sur tous les verbes essayés (il y en a 45), jamais sur 10 seulement.
  repertoire(rule, trials) {
    const latest = lastPerItem(trials);
    const plus = latest.filter(isPlus).length;
    const total = Math.max(rule.items, latest.length);
    const ratio = plus / total;
    const tried = latest.length < rule.items ? ` · ${latest.length}/${rule.items} essayés` : '';
    return { done: latest.length >= rule.items && ratio >= rule.ratio, pct: least(ratio / rule.ratio, latest.length / rule.items), detail: `${plus}/${total} réussis au dernier essai${tried}` };
  },
  distinct(rule, trials) {
    const n = distinctPlus(trials);
    // 11.07 (réponse 47) : « à la maison et en classe » demande au moins une réussite dans chacun des deux lieux.
    const lieux = rule.lieux || [];
    const vus = lieux.filter((lieu) => trials.some((t) => isPlus(t) && t.meta?.place === lieu)).length;
    const detail = lieux.length ? `${n}/${rule.min} · ${vus}/${lieux.length} lieux` : `${n}/${rule.min}`;
    return { done: n >= rule.min && vus === lieux.length, pct: least(n / rule.min, lieux.length ? vus / lieux.length : 1), detail };
  },
  validSessions(rule, trials) {
    const run = trailingRun(trials.map((t) => isPlus(t)));
    const jours = new Set(trials.slice(trials.length - run).map((t) => t.day)).size; // 11.07 (réponse 47) : 4 séances = 4 jours différents
    return { done: run >= rule.n && jours >= rule.minDays, pct: least(run / rule.n, jours / rule.minDays), detail: [`${Math.min(run, rule.n)}/${rule.n} séances valides de suite`, joursDits(jours, rule.minDays)].join(' · ') };
  },
  weekly(rule, trials) {
    const weeks = groupBy(trials.filter(isPlus), (t) => mondayIndex(t.day));
    const count = (index) => (weeks.get(index) || []).length;
    const runs = new Map(); // série de bonnes semaines qui finit à cette semaine
    let best = 0;
    for (const index of [...weeks.keys()].sort((a, b) => a - b)) {
      const run = count(index) >= rule.perWeek ? (runs.get(index - 1) || 0) + 1 : 0;
      runs.set(index, run);
      best = Math.max(best, run);
    }
    const now = mondayIndex(dayKey());
    const current = count(now);
    // Lot AL (A16-06) : la semaine en cours compte une seule fois, à la suite des semaines réussies juste avant elle.
    const going = (runs.get(now - 1) || 0) + Math.min(1, current / rule.perWeek);
    return { done: best >= rule.weeks, pct: least(Math.max(best, going) / rule.weeks), detail: `Cette semaine : ${current}/${rule.perWeek} · ${best}/${rule.weeks} semaines réussies de suite` };
  },
  daily(rule, trials) {
    const counts = groupBy(trials.filter(isPlus), 'day');
    const ok = (day) => (counts.get(day) || []).length >= rule.perDay;
    let run = 0;
    let day = ok(dayKey()) ? dayKey() : addDays(dayKey(), -1);
    while (ok(day)) { run += 1; day = addDays(day, -1); }
    const today = (counts.get(dayKey()) || []).length;
    return { done: run >= rule.days, pct: clamp((100 * run) / rule.days), detail: `Aujourd'hui : ${today}/${rule.perDay} · ${run}/${rule.days} jours de suite` };
  },
  reduction(rule, trials, notes, day) {
    const stats = accidentStats(trials, { day });
    if (!stats.weeks) return { done: false, pct: 0, detail: 'Notez chaque passage pour établir la semaine 1.' };
    const pct = least(Math.max(0, stats.reduction) / rule.pct, stats.finies.comparees / 4);
    // 01/01/2027 : trop peu de passages notés cette semaine. Ni baisse, ni hausse, ni « % » à l'écran.
    const done = stats.finies.comparees >= 4 && stats.finies.reduction >= rule.pct;
    if (!stats.comparable) return { done, pct, sansTaux: !done, detail: accidentSentence(stats) };
    const weeks = stats.finies.comparees < 4 ? ` · ${stats.finies.comparees}/4 semaines` : '';
    return { done, pct, detail: `${accidentSentence(stats)}${weeks}` };
  },
  manual(rule, trials) {
    // Lot AL (A15-22) : chaque son se valide à part ; relire /t/ ne valide pas /d/ et /k/. Une validation sans son noté vaut pour tous.
    const reviews = trials.filter((t) => t.meta && t.meta.validated);
    const sounds = new Set(reviews.map((t) => t.meta.phoneme).filter(Boolean)).size;
    const validated = reviews.length > 0 && (!rule.phonemes || sounds >= rule.phonemes || reviews.some((t) => !t.meta.phoneme));
    if (validated) return { done: true, pct: 100, detail: 'Relu par l’orthophoniste' };
    const last = trials.filter((t) => isScored(t) && !reviews.includes(t)).slice(-10);
    const clear = last.filter(isPlus).length;
    const read = sounds ? `${sounds}/${rule.phonemes} sons relus par l’orthophoniste` : '';
    const recent = last.length ? `${clear}/${last.length} « net » sur les 10 derniers essais` : '';
    return { done: false, pct: percent(clear, last.length), detail: [read, recent].filter(Boolean).join(' · ') || 'Aucun essai noté' };
  },
};

// X.3 : accidents par jour, première semaine comparée à la dernière.
// Sans rappel, la famille note quand elle veut : on divise par les jours notés, comme toujours. Avec des rappels (01/01/2027), ce calcul mentait : une famille
// qui ne note plus que les accidents voyait la moyenne monter toute seule, et un seul passage noté par jour la faisait baisser jusqu'à « atteint ».
// Une semaine avec rappel se juge donc seulement si au moins 8 rappels sur 10 ont leur note (meta.rappel). Puis, deux mesures :
//   taux    : les accidents, divisés par les jours où il y a eu un rappel ou une note ;
//   parJour : les mêmes accidents, divisés par tous les jours de la semaine.
// Chacune ment dans un cas. Le taux baisse si la famille se met à noter le week-end, sec. parJour baisse si l'enfant est parti le mercredi : un jour sans note n'est
// pas un jour sans accident. On garde donc la plus prudente, celle qui baisse le moins. Si l'une dit « hausse » et pas l'autre, on ne sait pas : « trop peu de notes ».
// La première semaine commence à sa première note. Si cette note est un accident seul, un jour sans rappel, la famille notait peut-être déjà, et rien ne le dit : la
// semaine 1 est alors la suivante.
// Les deux sortes de semaines ne se comparent jamais entre elles : la semaine 1 est la première semaine assez notée de la même sorte que la dernière.
// day : les rappels des jours d'après ne sont pas encore arrivés (chercher la date d'un objectif atteint).
// Rend, en plus :
//   weeks      : semaines qui ont des notes ou des rappels. comparees : celles qui comptent dans les « 4 semaines ». genre : 'rappel' ou 'notes'.
//   comparable : faux s'il y a trop peu de notes dans la dernière. passages : ceux de cette semaine, { notes, rappels }.
//   finies     : les mêmes nombres sans la semaine en cours. « Atteint » se dit sur une semaine finie ; avant, un lundi matin sans accident suffisait, et la date restait.
//   semaines, enCours : pour aRecule, plus bas.
const ASSEZ = { notes: 8, rappels: 10 };
export function accidentStats(trials, { rappels = rappelsConnus(), day = null } = {}) {
  const logs = trials.filter((t) => t.meta && t.meta.kind);
  const vide = { baseline: 0, current: 0, reduction: 0, weeks: 0, comparees: 0, comparable: true, genre: 'notes', passages: null, thisWeek: false, semaines: [], enCours: 0, finies: { comparees: 0, reduction: 0 } };
  if (!logs.length) return vide;
  const jourDuRappel = new Map(Object.entries(rappels.jours).filter(([jour]) => !day || jour <= day).flatMap(([jour, ids]) => ids.map((id) => [id, jour])));
  const jourDe = (t) => jourDuRappel.get(t.meta.rappel) || t.day; // une note autour de minuit reste avec son rappel
  const parSemaine = groupBy(logs, (t) => mondayIndex(jourDe(t)));
  const rappelsDe = groupBy([...jourDuRappel], ([, jour]) => mondayIndex(jour));
  // parJour : les mêmes accidents, sur tous les jours de la semaine, notés ou non, avec ou sans rappel : la seule mesure qui se compare d'une sorte à l'autre.
  const parDate = [...logs.map(jourDe), ...jourDuRappel.values()].sort();
  const premiere = mondayIndex(parDate[0]);
  const premiereRappel = rappelsDe.size ? Math.min(...rappelsDe.keys()) : null;
  const connus = new Set([...jourDuRappel.values(), ...logs.filter((t) => t.meta.kind !== 'accident').map(jourDe)]);
  const debutSur = connus.has(parDate[0]);
  // Une semaine commencée un jeudi a quatre jours ; la semaine en cours, ceux qui sont passés. La semaine où le rappel démarre commence aussi à sa première note,
  // sauf si la famille notait déjà ses accidents.
  const ceJour = day || dayKey();
  const debutDe = (index) => {
    const jour = index === premiere || index === premiereRappel ? parDate.find((d) => mondayIndex(d) === index) : null;
    return jour && (index === premiere || (connus.has(jour) && logs.some((t) => mondayIndex(jourDe(t)) < index && t.meta.kind !== 'accident'))) ? jour : null;
  };
  const joursDeLa = (index) => {
    const jour = debutDe(index); const passes = index === mondayIndex(ceJour) ? [1, 2, 3, 4, 5, 6, 7].filter((n) => mondayIndex(addDays(ceJour, 1 - n)) === index).length : 7;
    return jour ? passes - 7 + [1, 2, 3, 4, 5, 6, 7].filter((n) => mondayIndex(addDays(jour, n - 1)) === index).length : passes;
  };
  const semaines = [...new Set([...parSemaine.keys(), ...rappelsDe.keys()])].sort((a, b) => a - b).map((index) => {
    const liste = parSemaine.get(index) || [];
    const sonnes = new Map(rappelsDe.get(index) || []);
    const accidents = liste.filter((t) => t.meta.kind === 'accident');
    if (!sonnes.size) return { index, genre: 'notes', assez: true, taux: accidents.length / new Set(liste.map((t) => t.day)).size, parJour: accidents.length / joursDeLa(index) };
    const notes = new Set(liste.map((t) => t.meta.rappel).filter((id) => sonnes.has(id))).size;
    const nombre = new Set(accidents.map((t) => t.meta.rappel || t.id)).size;
    const jours = new Set([...sonnes.values(), ...liste.map(jourDe)]).size;
    return { index, genre: 'rappel', assez: (debutSur || index !== premiere) && notes * ASSEZ.rappels >= sonnes.size * ASSEZ.notes, taux: nombre / jours, parJour: nombre / joursDeLa(index), passages: { notes, rappels: sonnes.size } };
  });
  const derniere = semaines[semaines.length - 1];
  const comparees = semaines.filter((s) => s.genre === derniere.genre && s.assez);
  const baisse = (liste, mesure) => (liste[0]?.[mesure] > 0 ? (100 * (liste[0][mesure] - liste[liste.length - 1][mesure])) / liste[0][mesure] : 0);
  const prudente = (liste) => (derniere.genre === 'rappel' && baisse(liste, 'parJour') < baisse(liste, 'taux') - 1e-6 ? 'parJour' : 'taux');
  const enCours = mondayIndex(day && day < dayKey() ? addDays(day, 1) : dayKey()); // un jour passé est fini, aujourd'hui non
  const finies = comparees.filter((s) => s.index < enCours);
  // La mesure se choisit une fois par semaine, sur les semaines finies : pendant la semaine, « Semaine 1 : 0.4 » ne change pas d'un soir à l'autre.
  // Sauf si elle dit « baisse » avec une semaine en cours : la plus prudente gagne là aussi (l'enfant parti le mercredi, dimanche soir : « baisse 67 % »).
  const mesureFinie = prudente(finies);
  const mesure = baisse(comparees, mesureFinie) > 1e-6 ? prudente(comparees) : mesureFinie;
  const contraires = derniere.genre === 'rappel' && finies.length === comparees.length && baisse(finies, mesure) < -1e-6 && Math.max(baisse(finies, 'taux'), baisse(finies, 'parJour')) > -1e-6;
  const baseline = comparees[0]?.[mesure] || 0;
  const current = comparees[comparees.length - 1]?.[mesure] || 0;
  const thisWeek = derniere.index === mondayIndex(dayKey());
  return {
    baseline, current, reduction: baisse(comparees, mesure), finies: { comparees: finies.length, reduction: baisse(finies, mesureFinie) }, weeks: semaines.length, comparees: comparees.length,
    comparable: derniere.assez && !contraires, genre: derniere.genre, passages: (thisWeek && derniere.passages) || null, thisWeek, semaines, enCours,
  };
}

// Un objectif atteint le « jour » a-t-il reculé ? « À consolider » se dit seulement quand on le sait : la dernière semaine finie est assez notée, et elle a
// trois semaines de la même sorte avant elle. Il tient encore si les accidents restent sous la moitié de la semaine 1 de cette sorte, ou de la semaine 1 avec
// laquelle il a été atteint (à la main avant le rappel, par exemple) ; entre deux sortes, on compare par jour de la semaine.
export function aRecule(rule, trials, jour) {
  const { semaines, enCours } = accidentStats(trials);
  const passees = semaines.filter((s) => s.index < enCours);
  const fin = passees[passees.length - 1];
  if (!fin?.assez || passees.filter((s) => s.assez && s.genre === fin.genre).length < 4) return false;
  const semaine1 = (genre) => semaines.find((s) => s.assez && s.genre === genre);
  const assezBas = (taux, depart) => taux <= depart * (1 - rule.pct / 100);
  const ici = semaine1(fin.genre);
  if (assezBas(fin.taux, ici.taux) || (fin.genre === 'rappel' && assezBas(fin.parJour, ici.parJour))) return false;
  const alors = semaines.filter((s) => s.assez && s.index < mondayIndex(addDays(jour, 1))).pop(); // la dernière semaine finie ce jour-là
  if (!alors) return false; // ses notes ont été effacées du téléphone : on ne sait plus
  return alors.genre === fin.genre || !assezBas(fin.parJour, semaine1(alors.genre).parJour);
}

// n° 706 et la phrase du cabinet : les mêmes dans X.3, dans Progrès et dans le bilan.
export const TROP_PEU = 'Trop peu de notes pour comparer.';
// Au singulier jusqu'à 1 (« 0 passage noté », « 1 passage noté sur 1 rappel »). Jamais plus de passages que de rappels : 2 passages veut dire 2 rappels au moins.
export const passagesNotes = ({ passages: { notes, rappels } }) => (notes > 1 ? `Cette semaine : ${notes} passages notés sur ${rappels} rappels.`
  : rappels > 1 ? `Cette semaine : ${notes} passage noté sur ${rappels} rappels.` : `Cette semaine : ${notes} passage noté sur ${rappels} rappel.`);

// Lot AL (A16-15) : une première semaine sans accident se dit, une hausse s'écrit « hausse », et une vieille semaine n'est pas « cette semaine ».
function comparaison(stats) {
  if (!stats.comparable) return TROP_PEU;
  const first = `Semaine 1 : ${stats.baseline ? `${stats.baseline.toFixed(1)} accident/jour` : 'aucun accident'}`;
  if (stats.comparees < 2) return first;
  const last = `${stats.thisWeek ? 'cette semaine' : 'dernière semaine notée'} : ${stats.current.toFixed(1)}`;
  if (!stats.baseline) return `${first} · ${last} accident/jour`;
  const change = Math.round(stats.reduction);
  return `${first} · ${last} · ${change < 0 ? 'hausse' : 'baisse'} ${Math.abs(change)} %`;
}
export const accidentSentence = (stats) => [stats.passages ? passagesNotes(stats) : '', comparaison(stats)].filter(Boolean).join(' ');

// A.2 : efficacité de chaque renforçateur = taux de réussite des essais faits pendant qu'il était actif.
export function reinforcerStats(allTrials) {
  return REINFORCERS.map((r) => {
    const list = allTrials.filter((t) => t.reinforcer === r.id && dansUnTaux(t));
    const rate = list.length ? list.filter(isPlus).length / list.length : 0;
    return { ...r, trials: list.length, rate, effective: list.length >= 5 && rate >= 0.7 };
  });
}

// P.1 et P.2, 11.07 (réponse 46) : les compétences réussies dans ce lieu pendant les 4 dernières semaines (28 jours, `day` compris).
// `ok` = réussie aussi dans un autre lieu. « Confirmer cette compétence » (essai P.1 ou P.2) vaut une réussite à la maison ou à l'école.
const LIEU_CONFIRME = { 'P.1': 'home', 'P.2': 'school' };
export function competencesParLieu(allTrials, env, day = dayKey()) {
  const depuis = addDays(day, -27);
  const parCompetence = new Map();
  allTrials.forEach((t) => {
    if (!isPlus(t) || !t.day || t.day < depuis || t.day > day) return;
    const confirme = LIEU_CONFIRME[t.goalId];
    if (!confirme && t.goalId.startsWith('P.')) return;
    const id = String(confirme ? t.item : t.goalId);
    if (!parCompetence.has(id)) parCompetence.set(id, new Set());
    parCompetence.get(id).add(confirme || t.environment);
  });
  return [...parCompetence].filter(([, lieux]) => lieux.has(env)).map(([id, lieux]) => ({ id, lieux: ENVIRONMENTS.filter((e) => lieux.has(e.id)), ok: lieux.size >= 2 }));
}

// P.3 : tableau croisé lieu × intervenant. 11.07 (réponse 50) : les mêmes essais que l'objectif « 80 % avec chacun ».
export function matrix(allTrials) {
  const scored = allTrials.filter((t) => dansUnTaux(t) && compteAuBut(t) && !t.goalId.startsWith('P.'));
  // Lot AL (A21-12) : des essais notés « santé » ou « autre » depuis le carnet n'étaient dans aucune colonne ; ils ont la leur.
  const connu = (id) => INTERVENANTS.some((who) => who.id === id);
  const columns = scored.every((t) => connu(t.intervenant)) ? INTERVENANTS : [...INTERVENANTS, { id: 'autre', label: 'Autre' }];
  return ENVIRONMENTS.map((env) => ({
    env,
    cells: columns.map((who) => {
      const list = scored.filter((t) => t.environment === env.id && (connu(t.intervenant) ? t.intervenant : 'autre') === who.id);
      return { who, n: list.length, pct: percent(list.filter(isPlus).length, list.length) };
    }),
  }));
}

// day : le jour où l'on se place (aujourd'hui, ou un jour passé pour retrouver la date d'un objectif atteint).
export function evaluate(goal, toutesLesNotes, allTrials, { day = dayKey() } = {}) {
  const goalTrials = toutesLesNotes.filter((t) => !sablierFini(t)); // un sablier fini sans note n'est pas un essai : ni compté, ni « en cours »
  const trials = goalTrials.filter((t) => t && t.day).sort(byTime); // un essai abîmé, sans jour, ne bloque plus tout le calcul
  let result;
  if (goal.rule.type === 'reinforcers') {
    const stats = reinforcerStats(allTrials);
    const social = stats.filter((s) => s.kind === 'social' && s.effective).length;
    const tangible = stats.filter((s) => s.kind === 'tangible' && s.effective).length;
    const jours = new Set(allTrials.filter((t) => t.reinforcer && t.day && dansUnTaux(t)).map((t) => t.day)).size; // 11.07 (réponse 47)
    result = {
      done: social >= goal.rule.social && tangible >= goal.rule.tangible && jours >= goal.rule.minDays,
      pct: least((Math.min(social, 3) + Math.min(tangible, 3)) / 6, jours / goal.rule.minDays), detail: `${social}/3 sociaux · ${tangible}/3 tangibles efficaces · ${joursDits(jours, goal.rule.minDays)}`,
    };
  } else if (goal.rule.deuxLieux) {
    const ici = competencesParLieu(allTrials, goal.rule.env, day);
    const ok = ici.filter((c) => c.ok).length;
    const reste = ici.length - ok;
    result = { done: ok >= goal.rule.min, pct: least(ok / goal.rule.min), detail: [`${ok}/${goal.rule.min} compétences réussies dans deux lieux`, reste ? `${reste} à réussir aussi ailleurs` : ''].filter(Boolean).join(' · ') };
    if (!result.done && !result.pct && ici.length) result.pct = 1; // le travail est commencé : « en cours », pas « à commencer »
  } else if (goal.rule.type === 'envSkills') {
    const skills = new Set(allTrials.filter((t) => isPlus(t) && t.environment === goal.rule.env && !t.goalId.startsWith('P.')).map((t) => t.goalId));
    trials.filter(isPlus).forEach((t) => skills.add(String(t.item)));
    result = { done: skills.size >= goal.rule.min, pct: clamp((100 * skills.size) / goal.rule.min), detail: `${skills.size}/${goal.rule.min} compétences réussies ici` };
  } else if (goal.rule.type === 'interveners') {
    const scored = allTrials.filter((t) => dansUnTaux(t) && compteAuBut(t) && !t.goalId.startsWith('P.'));
    const rows = INTERVENANTS.map((who) => {
      const list = scored.filter((t) => t.intervenant === who.id);
      return { n: list.length, ratio: list.length ? list.filter(isPlus).length / list.length : 0 };
    });
    const ok = rows.filter((r) => r.n >= goal.rule.minTrials && r.ratio >= goal.rule.ratio).length;
    // Lot AL (A06-50) : trois personnes au choix parmi quatre depuis l'ajout de l'orthophoniste ; un objectif déjà atteint le reste.
    result = { done: ok >= goal.rule.people, pct: least(ok / goal.rule.people), detail: rows.map((r, i) => `${INTERVENANTS[i].label.split(' ')[0]} ${r.n ? `${Math.round(r.ratio * 100)} % (${r.n})` : '—'}`).join(' · ') }; // le nombre d'essais est dit ; sans essai « — », jamais « 0 % »
  } else {
    // 11.07 (réponse 50) : ni échauffement, ni révision, ni contrôle. Réponse 44 : l'enfant seul devant le miroir ne valide pas D.1.
    const notes = goal.rule.type === 'reduction' || goal.rule.meilleureSuite ? trials : trials.filter(isScored);
    const seul = goal.rule.noteur === 'adulte' ? notes.filter((t) => !noteParAdulte(t)) : [];
    const comptes = goal.rule.type === 'reduction' ? notes : notes.filter((t) => compteAuBut(t) && !seul.includes(t));
    result = RULES[goal.rule.type](goal.rule, comptes, notes, day);
    // 11.07 (réponse 40) : une séance courte sans rupture est « faite » ; elle se voit ici, sans être ni réussie ni ratée.
    const faites = goal.rule.type === 'validSessions' ? trials.filter((t) => t.result === 'log' && t.meta?.faite === true).length : 0;
    if (faites) result.detail += ` · séances courtes faites : ${faites}`;
    if (seul.length) result.detail += ` · essais de l’enfant seul, pas comptés : ${seul.length}`;
  }
  if (!result.done) result.pct = Math.min(99, result.pct); // Lot AL (A16-07) : « 100 % » seulement quand tout est rempli
  // Lot AL (A16-12) : P.1 à P.4 et A.2 se calculent avec les essais des autres jeux ; dès qu'ils avancent, ils sont « en cours ».
  const status = result.done ? 'done' : (goalTrials.length || result.pct > 0 ? 'progress' : 'todo');
  return { ...result, status, count: goalTrials.length, ...(aUnTaux(goal.id) ? {} : { sansTaux: true }) }; // sansTaux : l'écran n'écrit pas de « % » (F.3)
}
