// ex-coop.js — Section A : coopération et renforçateurs (sablier visuel, préférences, D'abord / Ensuite).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, aba.js, timer.js, widgets.js, progress.js, content.js, cadenas-referme.js, essais-comptes.js…
// API exportée : EXERCISES, sablierSansNote (A.4, ex-next.js).
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (séance, sablier fini ou choix non enregistré).
// Tests : tools/test-lot-al-a12.mjs, tools/test-partie-2-b2.mjs et e2e généraux.
// Section A : coopération et renforçateurs (sablier visuel, préférences, D'abord / Ensuite).
import * as db from '../db.js';
import { h, btn } from './util.js';
import { speak, sayWordIn } from '../speech.js';
import { clinic, saveClinic, recordTrial, ratingPanel } from './aba.js';
import { visualTimer } from './timer.js';
import { tokenBoard, bigCard } from './widgets.js';
import { reinforcerStats } from './progress.js';
import { REINFORCERS, ACTIVITIES } from './content.js';
import { nour } from './nour.js';
import { renderVisual } from './visuals.js';
import { tx, getActiveLang } from './section-i18n.js';
import { ECRITURE_REFUSEE } from './ex-social.js';
import { adulteOuvert } from './cadenas-referme.js';
import { sablierFini } from './essais-comptes.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const VALID_MINUTES = 10;
const noter = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/ex-coop.js', sev: 'error' });

// Partie 2 : le sablier fini, cadenas fermé (A.1 et A.4). Avant, il s'écrivait « réussi », et un enfant seul atteignait l'objectif en quatre jours. Personne
// n'a regardé : la voix dit seulement merci (un son déjà accepté en darija), rien ne s'écrit à l'écran, et Kalimati garde un sablier fini, ni réussi ni
// raté (sablierFini, essais-comptes.js). L'adulte qui ouvre le cadenas sur ce même écran note encore : sa note remplace ce sablier.
//   finir(meta)   : le sablier vient de finir ;   minutes() : sa durée, tant que cette séance attend sa note (null : aucun) ;
//   aRemplacer()  : l'essai que la note remplace (null si la mémoire l'a refusé : la note s'écrit alors toute seule) ;
//   nouvelle()    : le sablier repart, le précédent reste sans note ;   ligne : la phrase de l'adulte, rien quand le nombre est zéro.
export function sablierSansNote(goalId) {
  const ligne = h('p', { class: 'note rating-adult', hidden: true });
  let attente = null;
  const compter = async () => {
    let n;
    try { n = (await db.getTrialsOf(goalId)).filter(sablierFini).length; } catch { noter('caught_sabliers_finis_illisibles'); return; }
    ligne.textContent = n ? `Sabliers finis, sans note : ${n}` : '';
    ligne.hidden = !n;
  };
  compter();
  return {
    ligne,
    compter,
    minutes: () => (attente ? attente.minutes : null),
    aRemplacer: async () => (attente ? attente.essai : null),
    nouvelle: () => { attente = null; },
    finir(meta) {
      speak(tx('sessionDoneSpeak', getActiveLang()));
      attente = { minutes: meta.minutes, essai: recordTrial(goalId, 'log', { meta: { ...meta, sablierFini: true, auto: true } }).catch(() => { noter('caught_sablier_fini_non_enregistre'); return null; }) };
      attente.essai.then(compter);
    },
  };
}

// A.1 : séance de 10-15 min sans rupture = séance valide.
// 11.07 (réponse 40) : une séance plus courte, sans rupture, est « faite » : enregistrée, ni réussie ni ratée. Une rupture reste « non réussi ».
// Relancer le sablier sur le même écran ouvre une nouvelle séance, enregistrée elle aussi.
// Partie 2 : l'enfant garde le sablier et les étoiles du tableau. Les ruptures, « Terminer » et le résultat sont à l'adulte, cadenas ouvert.
function a1(ctx) {
  const L = (key, vars) => tx(key, ctx && ctx.lang, vars);
  let ruptures = 0;
  let saved = false;
  const ruptureOut = h('span', { class: 'counter-value' }, '0');
  const result = h('p', { class: 'note rating-adult' });
  const sansNote = sablierSansNote('A.1');
  const duree = () => Math.round(timer.elapsed() / 6) / 10;
  const nouvelle = () => { saved = false; ruptures = 0; ruptureOut.textContent = '0'; result.textContent = ''; sansNote.nouvelle(); };
  const timer = visualTimer({ minutes: VALID_MINUTES, choices: [3, 5, 8, 10, 12, 15], onStart: nouvelle, onEnd: () => (adulteOuvert() ? finish() : sansNote.finir({ minutes: duree(), ruptures })) });
  ctx?.onCleanup?.(timer.stop); // Lot AL (A12-93, A13-28) : jeu quitté, le sablier s'arrête et aucune séance n'est notée ensuite
  const tokens = tokenBoard({ count: 5 });

  async function finish() {
    if (saved || !adulteOuvert()) return;
    const dejaFini = sansNote.minutes(); // le sablier a fini cadenas fermé : la voix a déjà dit merci, et sa durée reste vraie même après ↺
    const minutes = dejaFini ?? duree();
    if (minutes < 1) { result.textContent = L('sessionStartFirst'); return; }
    saved = true;
    timer.finish();
    const valid = minutes >= VALID_MINUTES && ruptures === 0;
    const faite = !valid && ruptures === 0;
    try { await recordTrial('A.1', valid ? 'plus' : (faite ? 'log' : 'minus'), { meta: { minutes, ruptures, valid, ...(faite ? { faite } : {}) }, remplace: await sansNote.aRemplacer() }); } catch {
      noter('caught_seance_non_enregistree'); // l'adulte peut toucher « Terminer » une deuxième fois
      saved = false; result.textContent = ECRITURE_REFUSEE; return;
    }
    sansNote.compter();
    if (!result.isConnected) return;
    if (dejaFini === null) speak(L(valid ? 'sessionValidSpeak' : 'sessionDoneSpeak'));
    result.textContent = valid
      ? L('sessionValidText', { min: minutes })
      : L(faite ? 'sessionShortText' : 'sessionDoneText', { min: minutes, ruptures });
  }

  return h('div', { class: 'stack' },
    timer.element,
    tokens.element,
    h('div', { class: 'row center rating-adult' },
      btn(L('ruptureBtn'), () => { if (!adulteOuvert()) return; ruptures += 1; ruptureOut.textContent = String(ruptures); }, 'ghost'),
      h('span', {}, L('rupturesLabel')), ruptureOut),
    btn(L('finishSession'), finish, 'primary wide rating-adult'),
    result, sansNote.ligne);
}

// A.2 : « Qu'est-ce qui te fait plaisir aujourd'hui ? » + efficacité et alerte de satiété.
// Partie 2 : l'enfant choisit. Le choix retenu, l'alerte, les titres et le tableau d'efficacité sont à l'adulte, cadenas ouvert.
function a2() {
  const alert = h('p', { class: 'note rating-adult' });
  const table = h('div', { class: 'eff-table rating-adult' });
  const active = h('div', { class: 'active-reinforcer rating-adult' });

  const drawTable = async () => {
    let essais;
    try { essais = await db.getAllTrials(); } catch { noter('caught_efficacite_illisible'); return; }
    const stats = reinforcerStats(essais);
    table.replaceChildren(h('h3', {}, 'Efficacité (réussite des essais faits avec ce renforçateur)'),
      ...stats.map((s) => h('div', { class: `eff-row${s.effective ? ' ok' : ''}` },
        h('span', {}, `${s.emoji} ${s.fr}`), h('span', {}, s.trials ? `${Math.round(s.rate * 100)} % · ${s.trials} essais` : '—'),
        h('span', {}, s.effective ? '✅ efficace' : ''))));
  };
  const drawActive = () => {
    const r = REINFORCERS.find((x) => x.id === clinic.reinforcer);
    active.replaceChildren(r ? bigCard(r.emoji, `Renforçateur actif : ${r.fr}`) : h('p', {}, 'Aucun renforçateur actif.'));
  };
  let enCours = false; // Lot AL (A16-22) : un double toucher ne compte pas deux choix, sinon fausse alerte de satiété
  let touche = { id: '', at: -1e9 };
  const choose = async (r) => {
    const at = performance.now();
    if (enCours || (touche.id === r.id && at - touche.at < 600)) return;
    enCours = true;
    touche = { id: r.id, at };
    clinic.reinforcer = r.id;
    saveClinic();
    sayWordIn(r.fr, getActiveLang()); // Lot AD
    let recent;
    try {
      await recordTrial('A.2', 'log', { item: r.id, meta: { choice: true } });
      recent = (await db.getTrialsOf('A.2')).sort((a, b) => a.ts - b.ts).slice(-4);
    } catch { noter('caught_choix_non_enregistre'); drawActive(); alert.textContent = ECRITURE_REFUSEE; return; } finally { enCours = false; }
    const satiety = recent.length === 4 && recent.every((t) => t.item === r.id);
    alert.textContent = satiety ? `⚠️ Satiété possible : ${r.fr} choisi plus de 3 fois de suite. Proposez autre chose.` : '';
    drawActive();
    drawTable();
  };
  const group = (kind, title) => h('div', {},
    h('h3', { class: 'rating-adult' }, title),
    h('div', { class: 'choices', style: { '--cols': 5 } }, REINFORCERS.filter((r) => r.kind === kind).map((r) =>
      h('button', { type: 'button', class: 'choice', onclick: () => choose(r) }, renderVisual({ vkey: r.vkey, emoji: r.emoji, fr: r.fr }), h('span', { class: 'label' }, r.fr)))));

  drawActive();
  drawTable();
  return h('div', { class: 'stack' },
    nour({ pose: 'wave', size: 80, says: "Qu'est-ce qui te fait plaisir aujourd'hui ?" }),
    group('social', '🤗 Sociaux'), group('tangible', '🎁 Tangibles'),
    active, alert,
    btn('Retirer le renforçateur actif', () => { if (!adulteOuvert()) return; clinic.reinforcer = null; saveClinic(); drawActive(); }, 'ghost rating-adult'),
    table);
}

// A.3 : tableau « D'abord / Ensuite ».
function a3() {
  let first = ACTIVITIES[1];
  let then = ACTIVITIES[0];
  const board = h('div', { class: 'first-then' });
  const pick = (current, onPick) => h('select', { onchange: (e) => onPick(ACTIVITIES.find((a) => a.id === e.target.value)) },
    ACTIVITIES.map((a) => h('option', { value: a.id, selected: a.id === current.id }, `${a.emoji} ${a.fr}`)));
  const draw = () => {
    const left = h('button', { type: 'button', class: 'ft-cell' }, h('span', { class: 'ft-title' }, "D'abord"), bigCard(first.emoji, first.fr), h('span', { class: 'ft-check' }, '✅'));
    left.onclick = () => { left.classList.add('finished'); speak(`Fini ! Maintenant, ${then.fr}`); };
    board.replaceChildren(left, h('div', { class: 'ft-arrow' }, h('span', { class: 'fleche-sens' }, '➜')),
      h('div', { class: 'ft-cell' }, h('span', { class: 'ft-title' }, 'Ensuite'), bigCard(then.emoji, then.fr)));
  };
  draw();
  return h('div', { class: 'stack' },
    h('div', { class: 'row center' }, h('span', {}, "D'abord"), pick(first, (a) => { first = a; draw(); }), h('span', {}, 'Ensuite'), pick(then, (a) => { then = a; draw(); })),
    board,
    ratingPanel('A.3', { item: () => `${first.id}>${then.id}`, labels: { plus: 'Transition calme ✅', prompt: 'Avec aide 👉', minus: 'Opposition 🌱' }, onRated: () => draw() }));
}

export const EXERCISES = { 'A.1': a1, 'A.2': a2, 'A.3': a3 };
