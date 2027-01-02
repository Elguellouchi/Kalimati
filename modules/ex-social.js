// ex-social.js — Sections K, L, M, N, P : jeu, interaction sociale, groupe, routines de classe et généralisation.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, aba.js, widgets.js, visuals.js, timer.js, cadenas-referme.js…
// API exportée : sequenceExercise, boutonObservation, matrixTable, ECRITURE_REFUSEE, EXERCISES.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a13.mjs, tools/test-partie-2-b1.mjs (L.2), tools/test-partie-2-b2.mjs (M.1 à M.3) et e2e généraux.
// Sections K, L, M, N, P : jeu, interaction sociale, groupe, routines de classe et généralisation.
import * as db from '../db.js';
import { h, btn, weekKey } from './util.js';
import { visualKeyOf } from '../data.js';
import { isAmazighLang } from './languages.js';
import { speak, sayCard, recordingFor, COUPE } from '../speech.js';
import { adulteLa, CARTE_VIENS_JOUER, motViensJouer } from './ecrans-adulte.js';
import { recordTrial, removeTrial, ratingPanel, midName, ofName, people, ENVIRONMENTS, midSister } from './aba.js';
import { inArabic } from './contenu-arabe.js';
import { personne, dePersonne } from './articles-fr.js';
import { rateFromOutcome } from './auto-rating.js';
import { sequenceBoard, praise, bigCard } from './widgets.js';
import { renderVisual } from './visuals.js';
import { visualTimer, hourglass } from './timer.js';
import { competencesParLieu, matrix } from './progress.js';
import { GOALS } from './goals.js';
import { goalTitle, getActiveLang, tx } from './section-i18n.js';
import { SEQUENCES } from './content.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const noter = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `caught_${code}:${error?.name || 'error'}`, { module: 'modules/ex-social.js', sev: 'warn' });
export const ECRITURE_REFUSEE = "Enregistrement impossible : le stockage du téléphone refuse l'écriture.";

// Lot AL (A13-52, A13-22) : bouton « noter une observation » : un toucher = une note, puis « Noté ✔ » et « Annuler ».
// `ecrire` rend l'essai créé (ou la liste des essais) ; `apres` reçoit « note », « annule » ou « refus » et rafraîchit l'écran.
export function boutonObservation(label, cls, statut, ecrire, apres) {
  const button = btn(label, async () => {
    if (button.disabled || !adulteLa()) return; // partie 2 : le cadenas vient de se fermer, plus rien ne s'écrit
    button.disabled = true;
    let etat = 'note';
    try {
      const essais = [await ecrire()].flat().filter(Boolean);
      const annuler = btn('Annuler', async () => {
        if (annuler.disabled) return;
        annuler.disabled = true;
        try {
          for (const essai of essais) await removeTrial(essai);
          statut.replaceChildren();
          apres('annule');
        } catch (error) { noter('observation_non_annulee', error); annuler.disabled = false; }
      }, 'ghost tiny');
      statut.replaceChildren('Noté ✔', ' ', annuler);
    } catch (error) {
      noter('observation_non_enregistree', error);
      statut.replaceChildren(ECRITURE_REFUSEE);
      etat = 'refus';
    }
    setTimeout(() => { button.disabled = false; }, 600); // un double toucher ne note qu'une fois
    apres(etat);
  }, cls);
  return button;
}
export const ligneStatut = () => h('p', { class: 'note', role: 'status', 'aria-live': 'polite' });

// Séquence cochable par l'enfant + cotation par l'adulte.
export function sequenceExercise(goalId, { fadeOption = false, intro = '' } = {}) {
  return () => {
    // Lot AL (A13-49) : la suite finie, l'enfant peut recommencer sans attendre la note de l'adulte.
    const encore = h('div', { class: 'row center' });
    const recommencer = () => { seq.reset(); encore.replaceChildren(); };
    const seq = sequenceBoard(SEQUENCES[goalId], { onComplete: () => { speak('Bravo, tout est fait !'); encore.replaceChildren(btn('🔄 Rejouer', recommencer, 'primary')); } });
    const fade = h('input', { type: 'checkbox', onchange: (e) => seq.setFade(e.target.checked) });
    return h('div', { class: 'stack' },
      intro ? h('p', { class: 'note rating-adult' }, typeof intro === 'function' ? intro() : intro) : null, // Lot AL (A13-51) : prénom lu à l'ouverture
      fadeOption ? h('label', { class: 'check rating-adult' }, fade, ' Estomper les images (tester l’enchaînement spontané)') : null,
      seq.element, encore,
      ratingPanel(goalId, { item: () => (fade.checked ? 'sans-image' : 'avec-image'), onRated: recommencer }));
  };
}

// L.1 : une vraie personne de la vie de l'enfant dit bonjour ; l'enfant répond avec la carte 👋.
// 31/12/2026, sécurité de l'enfant : les 5 secondes sont une mesure pour l'adulte. L'enfant ne lit pas qu'il s'est tu, et 👋 lui répond toujours,
// même tard. Une seule note par tour.
function l1(ctx) {
  const stage = h('div', { class: 'stack' });
  let who = people()[0];
  const picker = h('div', { class: 'people-row' });
  const drawPicker = () => picker.replaceChildren(...people().map((p) => h('button', {
    type: 'button', class: `person-chip${p.id === who.id ? ' on' : ''}`, onclick: () => { who = p; drawPicker(); },
  }, renderVisual({ vkey: p.vkey, label: p.name }), h('span', {}, p.name))));
  // Lot AL (A13-16) : un seul tour à la fois ; écran quitté ou nouveau départ = l'ancien tour ne note plus rien.
  let tour = 0;
  let glass = null;
  ctx?.onCleanup?.(() => { tour += 1; glass?.stop(); });
  const start = () => {
    let answered = false;
    let silence = null; // les 5 secondes sont passées : la note est écrite, et l'adulte lit « Pas de réponse » jusqu'à ce que l'enfant réponde
    tour += 1;
    const moi = tour;
    glass?.stop();
    glass = hourglass(5, () => {
      if (answered || moi !== tour) return;
      rateFromOutcome('L.1', { erred: true, helped: false, errors: 1 }, { item: who.id, meta: { mode: 'simulateur' } });
      silence = h('p', { class: 'note rating-adult' }, 'Pas de réponse cette fois. On réessaie ?');
      stage.append(silence);
    });
    const hello = h('button', { type: 'button', class: 'big-card social-card', onclick: () => {
      if (moi !== tour) return;
      glass.stop();
      speak('Bonjour !');
      if (answered) return;
      answered = true;
      if (silence) silence.remove();
      else rateFromOutcome('L.1', { erred: false, helped: false }, { item: who.id, meta: { mode: 'simulateur' } });
      stage.append(praise('Bonjour !'));
    } }, h('span', { class: 'emoji' }, '👋'), h('span', { class: 'label' }, 'Bonjour / Salam'));
    stage.replaceChildren(bigCard('🙂', `${who.name} dit : « Bonjour ${midName()} ! »`, '', who.vkey), glass.element, hello);
    speak(`Bonjour ${midName()} !`).then((r) => { if (r !== COUPE && moi === tour && !answered) glass.run(); });
  };
  drawPicker();
  return h('div', { class: 'stack' },
    h('p', { class: 'note' }, 'Qui dit bonjour ?'), picker,
    btn('▶ Dire bonjour', start, 'primary'), stage,
    h('h3', { class: 'rating-adult' }, 'Dans la vraie vie (quelqu’un dit bonjour)'),
    ratingPanel('L.1', { item: () => who.id, meta: { mode: 'reel' }, labels: { plus: 'A répondu ✅' } }));
}

// L.2 : une grande carte qui dit « Viens jouer ! », la même que dans Parler (même dessin, même mot, même son). L'enfant la touche pour inviter quelqu'un.
// Les initiations spontanées (but : 3 par semaine) sont notées par l'adulte : ses boutons et ses phrases sont sous le cadenas (partie 2).
function l2(ctx) {
  const lang = ctx?.lang || getActiveLang();
  const carte = ctx?.cards?.find((c) => c.id === CARTE_VIENS_JOUER.id) || CARTE_VIENS_JOUER;
  // La voix que la famille a enregistrée sur cette carte passe d'abord, comme dans Parler. Sinon la phrase, qui a son son en français et en darija. Ailleurs, le mot est
  // dit comme dans Parler ; avant, un enfant en anglais entendait le français.
  const inviter = () => (['fr', 'dr', 'ar'].includes(lang) && !recordingFor(carte, lang) ? speak('Viens jouer !')
    : sayCard({ ...CARTE_VIENS_JOUER, audios: carte.audios || {}, audioFr: carte.audioFr, audioDr: carte.audioDr }, lang));
  const week = h('p', { class: 'note' });
  const statut = ligneStatut();
  const draw = async () => {
    try {
      const n = (await db.getTrialsOf('L.2')).filter((t) => t.week === weekKey() && t.result === 'plus').length;
      week.textContent = `Cette semaine : ${n}/3 initiations spontanées.`;
    } catch (error) { noter('initiations_illisibles', error); }
  };
  draw();
  return h('div', { class: 'stack' },
    h('button', { type: 'button', class: 'big-card social-card viens-jouer', onclick: inviter },
      renderVisual({ visualKey: visualKeyOf(carte), emoji: carte.emoji, label: carte.fr, gram: carte.gram, lexicon: carte.lexicon }, { button: false }),
      h('span', { class: 'label' }, lang === 'fr' ? 'Viens jouer !' : isAmazighLang(lang) ? motViensJouer(lang) : `${motViensJouer(lang)}!`)),
    h('div', { class: 'stack rating-adult' },
      h('p', { class: 'note' }, `Par exemple : inviter ${midSister(false)} ou un camarade à jouer.`),
      boutonObservation('🌟 Initiation spontanée observée', 'primary wide', statut, () => recordTrial('L.2', 'plus', { item: weekKey() }), draw),
      statut, week));
}

// L.3 : « À qui le tour ? »
function l3() {
  const persons = people();
  const partners = persons.map((p) => p.name);
  const turnOf = () => (inArabic() ? `de ${partner}` : dePersonne(personne(persons[partners.indexOf(partner)])));
  let partner = partners[0];
  let childTurn = true;
  let exchanges = 0;
  const board = h('div', { class: 'turn-board' });
  const draw = () => {
    board.replaceChildren(
      h('div', { class: `turn${childTurn ? ' on' : ''}` }, '🟢', h('span', {}, `Tour ${ofName()}`)),
      h('div', { class: `turn${childTurn ? '' : ' on'}` }, '🔵', h('span', {}, `Tour ${turnOf()}`)),
      h('div', { class: 'exchanges' }, [1, 2, 3].map((n) => h('span', { class: `dot${n <= exchanges ? ' on' : ''}` }, String(n))), exchanges >= 3 ? h('strong', {}, ' Gagné !') : null));
  };
  const nextTurn = () => {
    if (!childTurn) exchanges = Math.min(3, exchanges + 1);
    childTurn = !childTurn;
    speak(exchanges >= 3 && childTurn ? 'Gagné !' : (childTurn ? 'À toi !' : `Au tour ${turnOf()} !`));
    draw();
  };
  draw();
  return h('div', { class: 'stack' },
    h('select', { onchange: (e) => { partner = e.target.value; draw(); } }, partners.map((p) => h('option', { value: p }, p))),
    board,
    h('div', { class: 'row center' }, btn('🔄 Tour suivant', nextTurn, 'primary'), btn('↺ Recommencer', () => { exchanges = 0; childTurn = true; draw(); }, 'ghost')),
    ratingPanel('L.3', { item: () => partner, meta: () => ({ exchanges }), labels: { plus: 'Tour de rôle tenu ✅' }, onRated: () => { exchanges = 0; childTurn = true; draw(); } }));
}

// M : regroupement & classe — timer de 5 min avec la loutre assise + compteurs M.1, M.2, M.3.
// Partie 2 : l'enfant garde le sablier. Les titres, les notes et la question de la fin sont à l'adulte : il les trouve en ouvrant le cadenas.
function groupMode(ctx) {
  const m2 = h('div', { class: 'rating-adult' });
  const timer = visualTimer({ minutes: 5, choices: [3, 5, 8, 10], pose: 'sit', premierGeste: true, onEnd: (secondes) => {
    const min = Math.round(secondes / 60); // Lot AL (A13-50) : la durée vraiment réglée sur le sablier
    speak(adulteLa() ? 'Le regroupement est fini.' : tx('sessionDoneSpeak', getActiveLang())); // cadenas fermé : merci, comme les autres sabliers
    m2.replaceChildren(h('p', { class: 'ask' }, `L’enfant est-il resté assis et attentif ${min} minutes ?`), ratingPanel('M.2', { item: `regroupement-${min}min`, labels: { plus: 'Reste en place et écoute ✅', minus: 'Se lève 🌱' } }));
  } });
  ctx?.onCleanup?.(timer.stop); // Lot AL (A13-28)
  return h('div', { class: 'stack' }, timer.element, m2,
    h('h3', { class: 'rating-adult' }, 'M.1 Consigne collective (sans dire son prénom)'), ratingPanel('M.1', { item: 'collectif', labels: { plus: 'A suivi avec le groupe ✅' } }),
    h('h3', { class: 'rating-adult' }, 'M.3 Imiter un pair modèle'), ratingPanel('M.3', { item: 'pair', labels: { plus: 'A imité le pair ✅' } }),
    h('details', { class: 'rating-adult' }, h('summary', {}, 'Noter M.2 sans le timer'), ratingPanel('M.2', { item: 'regroupement' })));
}

// N.2 : carte plein écran « Je lève la main et j'attends » + sablier de 4 s.
function n2(ctx) {
  const glass = hourglass(4, () => speak('Tu peux parler.'));
  ctx?.onCleanup?.(glass.stop); // Lot AL (A13-31)
  const card = h('button', { type: 'button', class: 'big-card fullish', onclick: () => glass.run() },
    h('span', { class: 'emoji' }, '✋'), h('span', { class: 'label' }, 'Je lève la main et j’attends'));
  return h('div', { class: 'stack' }, card, glass.element, btn('⏳ Lancer le sablier (4 s)', () => glass.run(), 'ghost'),
    ratingPanel('N.2', { item: 'main', labels: { plus: 'A levé la main et attendu ✅' } }));
}

// P.1 / P.2 : compétences réussies dans un lieu + confirmation par les parents ou l'enseignant.
// 11.07 (réponse 46) : une compétence compte quand elle est réussie ici et dans un autre lieu, sur les 4 dernières semaines. L'écran montre les
// deux listes, avec le même calcul que l'objectif (competencesParLieu, progress.js).
function generalisation(goalId, env) {
  return () => {
    const list = h('div', { class: 'stack' });
    const select = h('select', {}, GOALS.filter((g) => !g.id.startsWith('P.')).map((g) => h('option', { value: g.id }, `${g.id} ${goalTitle(g, getActiveLang())}`)));
    const statut = ligneStatut();
    const ligne = (c) => h('div', { class: `eff-row${c.ok ? ' ok' : ''}` }, h('span', {}, c.id),
      h('span', {}, GOALS.some((g) => g.id === c.id) ? goalTitle(GOALS.find((g) => g.id === c.id), getActiveLang()) : ''),
      h('span', { class: 'note' }, c.lieux.map((lieu) => lieu.label).join(' · ')));
    const draw = async () => {
      const all = await db.getAllTrials().catch((error) => { noter('essais_illisibles', error); return null; });
      if (!all) return;
      const ici = competencesParLieu(all, env);
      const [faites, reste] = [ici.filter((c) => c.ok), ici.filter((c) => !c.ok)];
      const label = ENVIRONMENTS.find((e) => e.id === env).label;
      list.replaceChildren(...[h('p', { class: 'ask' }, `${faites.length}/5 compétences généralisées — ${label}`), ...faites.map(ligne),
        reste.length ? h('p', { class: 'note' }, 'À réussir aussi dans un autre lieu :') : null, ...reste.map(ligne)].filter(Boolean));
    };
    draw();
    return h('div', { class: 'stack' },
      h('p', { class: 'note' }, 'Une compétence compte quand elle est réussie ici et dans un autre lieu, pendant les 4 dernières semaines. Choisissez le lieu en haut avant de noter. Vous pouvez aussi confirmer une compétence observée ici.'),
      h('div', { class: 'row center' }, select, boutonObservation('✅ Confirmer cette compétence', 'primary', statut, () => recordTrial(goalId, 'plus', { item: select.value }), draw)),
      statut,
      list);
  };
}

// P.3 : tableau lieu × intervenant.
export function matrixTable(allTrials) {
  const rows = matrix(allTrials);
  // Lot AL (R5) : avec « Orthophoniste » et parfois « Autre », le tableau est plus large que certains téléphones : lui seul défile, pas l'écran.
  return h('div', { class: 'matrix-scroll' }, h('table', { class: 'matrix' },
    h('thead', {}, h('tr', {}, h('th', {}, ''), rows[0].cells.map((c) => h('th', {}, c.who.label)))),
    h('tbody', {}, rows.map((row) => h('tr', {}, h('th', {}, row.env.label), row.cells.map((c) => h('td', { class: c.n && c.pct >= 80 ? 'ok' : '' }, c.n ? `${c.pct} % (${c.n})` : '—')))))));
}

function p3() {
  const box = h('div');
  db.getAllTrials().then((all) => box.replaceChildren(matrixTable(all))).catch((error) => noter('essais_illisibles', error));
  return h('div', { class: 'stack' }, h('p', { class: 'note' }, 'Choisissez l’intervenant et le lieu en haut avant de noter. Le but : 80 % avec chacun des 3 intervenants.'), box);
}

export const EXERCISES = {
  'K.1': sequenceExercise('K.1', { fadeOption: true, intro: () => `Jeu réel avec la poupée, avec ${midSister(false)} ou un adulte : suivez les étapes.` }),
  'L.1': l1, 'L.2': l2, 'L.3': l3,
  'M.1': groupMode, 'M.2': groupMode, 'M.3': groupMode,
  'N.1': sequenceExercise('N.1'), 'N.2': n2, 'N.3': sequenceExercise('N.3'),
  'P.1': generalisation('P.1', 'home'), 'P.2': generalisation('P.2', 'school'), 'P.3': p3,
};
