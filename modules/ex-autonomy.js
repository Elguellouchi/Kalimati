// ex-autonomy.js — Sections U à Z : habillage, repas en famille, hygiène, toilettes, motricité globale et fine.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, media.js, aba.js, widgets.js, drag.js, levels.js…
// API exportée : mealTitle, toiletReminder (rappel-toilettes.js), EXERCISES.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a13.mjs, tools/test-securite-enfant.mjs (repas), tools/test-partie-2-a.mjs (X.1, X.3), tools/test-partie-2-b1.mjs (Y.2, X.2) et e2e généraux.
// Sections U à Z : habillage, repas en famille, hygiène, toilettes, motricité globale et fine.
import * as db from '../db.js';
import { h, btn, sleep, formatTime, shuffle } from './util.js';
import { speak, arabicVoiceLikely, aSaVoix } from '../speech.js';
import { playBeep, playClap } from '../media.js';
import { recordTrial, ratingPanel, firstName, ofName, sisterName, midName, midSister } from './aba.js';
import { rateFromOutcome, outcomeFromErrors } from './auto-rating.js';
import { bigCard, praise, videoModel, choiceBoard, modeTabs, autoNext } from './widgets.js';
import { sansDoubleToucher, TROP_VITE_MS, vraiDoigt } from './deux-touchers.js';
import { draggable, hitTest } from './drag.js';
import { levelOf } from './levels.js';
import { adulteLa } from './ecrans-adulte.js';
import { sequenceExercise, boutonObservation, ligneStatut, ECRITURE_REFUSEE } from './ex-social.js';
import { accidentSentence, accidentStats, evaluate, passagesNotes, TROP_PEU } from './progress.js';
import { lireRappels, noterPassage, RAPPEL_CHANGE, remettreAvant, toiletReminder } from './rappel-toilettes.js';
import { goalById } from './goals.js';
import { visualTimer } from './timer.js';
import { renderVisual } from './visuals.js';
import { PAS_DE_VRAIE_PHOTO } from './sans-vraie-photo.js';
import { TOILET_STEPS } from './content.js';
import { ecritEnDarija } from './darija-des-jeux.js';
import { hygieneRoutineView, direSoin, direPhrase, ditPhrase } from './ex-hygiene.js';
import { texteSoin, phraseSoin } from './hygiene-langues.js';
import { texteEcran } from './ecran-arabe.js';
import { imprimerFeuille } from './impression.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const noter = (code, error) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `caught_${code}:${error?.name || 'error'}`, { module: 'modules/ex-autonomy.js', sev: 'warn' });

// ---------- V : « À table en famille » ----------
// 31/12/2026, sécurité de l'enfant : V.1, V.2 et V.3 ne comptent rien et ne font rien gagner (essais-comptes.js, faitMonter). L'enfant touche s'il
// veut ; l'assiette, les morceaux et le verre répondent doucement, sans son. Rien ne se remplit tout seul : c'est lui qui en redemande.
export const mealTitle = () => `À table en famille (avec Papa, Maman et ${midSister()})`;

const familyTable = () => h('div', { class: 'family-table' },
  [['person:child', firstName()], ['person:sibling', sisterName()], ['person:papa', 'Papa'], ['person:maman', 'Maman']].map(([vkey, label]) =>
    h('div', { class: 'family-seat' }, renderVisual({ vkey, label }), h('span', {}, label))));

function mealShell(game, goalId, ratingOptions, ctx) {
  const timer = visualTimer({ minutes: 15, choices: [5, 10, 15, 20], color: '#FFB74D', onEnd: () => speak('Le repas est fini.') });
  ctx?.onCleanup?.(timer.stop); // Lot AL (A13-28) : le sablier ne parle plus sur l'écran suivant
  return h('div', { class: 'stack' },
    h('h3', {}, `🍽️ ${mealTitle()}`), familyTable(), game,
    h('details', {}, h('summary', {}, '⏳ Sablier du repas'), timer.element),
    // === [DEBUT MODIF v10.5 : 4.18 · G-03 & 4.21 · F07 — Panneau de notation adulte replié par défaut pendant le jeu de l'enfant] ===
    // Partie 2 : le tiroir entier est à l'adulte. Avant, l'enfant le voyait et l'ouvrait vide.
    h('details', { class: 'rating-adult' }, h('summary', {}, '📝 Note de l’adulte'), ratingPanel(goalId, ratingOptions)));
    // === [FIN MODIF v10.5 : 4.18 · G-03 & 4.21 · F07] ===
}

// V.1 : l'assiette (photo du vrai plat possible) se serre sous le doigt à chaque bouchée, puis revient toute seule.
const APPUI_MS = 200; // court : un enfant qui touche vite voit chaque toucher
function mealSpoon(ctx) {
  const plate = h('button', { type: 'button', class: 'plate', 'aria-label': 'Une bouchée' },
    renderVisual({ vkey: 'meal:plat', emoji: '🍛', label: 'Mon plat' }), h('span', { class: 'cutlery' }, '🥄'));
  let relacher = 0;
  plate.onclick = () => { clearTimeout(relacher); plate.classList.add('pressed'); relacher = setTimeout(() => plate.classList.remove('pressed'), APPUI_MS); };
  return mealShell(h('div', { class: 'stack' }, h('p', { class: 'ask' }, 'Une bouchée avec ma cuillère : je touche mon assiette !'), plate),
    'V.1', { item: 'cuillere', labels: { plus: 'Repas à la cuillère, sans les doigts ✅' } }, ctx);
}

// V.2 : piquer chaque morceau avec la fourchette. L'assiette vide reste vide ; un toucher (au doigt, au clavier, au contacteur) remet les morceaux.
const PIECES = [['🥕', 'carotte'], ['🥦', 'brocoli'], ['🍗', 'poulet'], ['🥔', 'pomme de terre'], ['🍅', 'tomate']];
function mealFork(ctx) {
  const plate = h('div', { class: 'fork-plate' });
  // Un double toucher sur le dernier morceau ne remplit pas l'assiette ; sur l'assiette vide, il la remplit sans rien manger. L'attente part du moment où
  // l'assiette change et ne se rallonge pas : le toucher suivant compte, même si l'enfant tape sans s'arrêter.
  let change = -Infinity;
  const tropVite = (e) => vraiDoigt(e) && e.timeStamp - change < TROP_VITE_MS;
  const vide = h('button', { type: 'button', class: 'plate-vide', 'aria-label': 'Assiette' });
  const fill = () => plate.replaceChildren(...PIECES.map(([emoji, fr]) => {
    const piece = h('button', { type: 'button', class: 'piece' }, renderVisual({ emoji, fr }, { button: false }));
    piece.onclick = (e) => {
      if (tropVite(e)) return;
      piece.classList.add('eaten');
      piece.disabled = true; // parti : ni le clavier ni le contacteur ne s'y arrêtent
      if ([...plate.children].every((x) => x.disabled)) { plate.append(vide); change = e.timeStamp; }
    };
    return piece;
  }));
  vide.onclick = (e) => { if (!tropVite(e)) { fill(); change = e.timeStamp; } };
  fill();
  return mealShell(h('div', { class: 'stack' }, h('p', { class: 'ask' }, 'Je pique avec ma fourchette 🍴'), plate),
    'V.2', { item: 'fourchette', labels: { plus: 'A piqué et porté à la bouche ✅' } }, ctx);
}

// V.3 : le verre se vide à chaque gorgée bue sans renverser.
const SIPS = 5;
function mealGlass(ctx) {
  let level = SIPS;
  const water = h('div', { class: 'water' }, h('i'), h('i'), h('i'));
  const glass = h('button', { type: 'button', class: 'glass', 'aria-label': 'Une gorgée' }, water);
  const draw = () => { water.style.height = `${(level / SIPS) * 100}%`; };
  glass.onclick = () => {
    if (level === 0) { level = SIPS; draw(); return; }
    level -= 1; draw();
    glass.classList.remove('bubbling'); void glass.offsetWidth; glass.classList.add('bubbling');
  };
  draw();
  return mealShell(h('div', { class: 'stack' }, h('p', { class: 'ask' }, 'Une gorgée : je touche mon verre !'),
    h('div', { class: 'row center' }, glass, btn('💦 Renversé', () => { level = SIPS; draw(); speak('Ce n’est pas grave. On essuie.'); }, 'ghost'))),
  'V.3', { item: 'verre', labels: { plus: 'A bu sans aide, sans renverser ✅' } }, ctx);
}

// ---------- W.3 : « Je me brosse les dents » — minuteur par quadrants (60 ou 90 s) ----------
// Lot AL (A13-29) : les zones sont dessinées comme dans un miroir (la droite de l'enfant à gauche de l'écran), en haut comme en
// bas, et toujours dans ce sens même quand la page est en arabe. L'ordre du brossage fait le tour de la bouche.
const ZONES = ['En haut à droite', 'En haut à gauche', 'En bas à droite', 'En bas à gauche'];
const ORDRE = [0, 1, 3, 2];

function brushing(ctx) {
  const timerGame = (onglet = ctx) => {
    const mouth = h('div', { class: 'mouth', dir: 'ltr' }, ZONES.map((q) => h('div', { class: 'quadrant' }, q)));
    const clock = h('div', { class: 'timer-clock' }, '');
    const select = h('select', {}, h('option', { value: 60 }, '60 s'), h('option', { value: 90, selected: true }, '90 s'));
    let token = 0;
    const allumer = (zone) => [...mouth.children].forEach((c, j) => c.classList.toggle('lit', j === zone));
    const arreter = () => { token += 1; allumer(-1); clock.textContent = ''; };
    const run = async () => {
      token += 1;
      const mine = token;
      const total = Number(select.value);
      const debut = Date.now();
      let zone = -1;
      // Lot AL (A13-20, A13-30) : le temps vient de l'heure (90 s = 90 s, même après une mise en veille).
      for (;;) {
        const passe = (Date.now() - debut) / 1000;
        if (passe >= total) break;
        const n = Math.min(3, Math.floor(passe / (total / 4)));
        if (n !== zone) { zone = n; allumer(ORDRE[n]); speak(ZONES[ORDRE[n]]); }
        clock.textContent = formatTime(total - passe);
        await sleep(250);
        if (mine !== token || !mouth.isConnected) return;
      }
      allumer(-1);
      clock.textContent = '0:00';
      playClap();
      speak('Bravo, les dents sont propres !');
    };
    onglet.onCleanup?.(arreter); // écran quitté ou onglet changé
    return h('div', { class: 'stack' },
      h('div', { class: 'brush-row' }, videoModel('brossage', '🪥', { canEdit: true }), mouth), clock,
      h('p', { class: 'note rating-adult' }, `En mode parent, filmez ${midName()} ou ${midSister(false)} qui se brosse les dents : la vidéo sert de modèle.`),
      h('div', { class: 'row center' }, select, btn('▶ Lancer le minuteur 4 coins', run, 'primary'), btn('⏹', arreter, 'ghost')),
      ratingPanel('W.3', { item: 'brossage', meta: { mode: 'reel' } })); // un vrai brossage, comme « En vrai » (essais-comptes.js, horsEcran)
  };
  return hygieneRoutineView('dents', ctx, { label: '⏱️ Minuteur 4 coins', render: timerGame });
}

// ---------- X : toilettes ----------
// X.3 : rappel planifié (90 / 120 min). Sa logique et la note d'un passage sont dans rappel-toilettes.js ; le bandeau du haut est dans bandeau-rappel.js.
export { toiletReminder };

// 01/01/2027, partie 2 : X.1 et X.3 sont des carnets d'adulte. Cadenas fermé, rien ne s'y voit (« rating-adult ») et rien ne s'y écrit, même par un
// toucher parti juste avant la fermeture.
const pourAdulte = (bouton) => { const faire = bouton.onclick; bouton.onclick = (e) => (adulteLa() ? faire(e) : undefined); return bouton; };
const observation = (label, cls, statut, ecrire, apres) => pourAdulte(boutonObservation(label, cls, statut, ecrire, (etat) => {
  if (etat === 'note') pourAdulte(statut.querySelector('button')); // « Annuler »
  return apres(etat);
}));
const ecranAdulte = (...contenu) => h('div', { class: 'stack rating-adult' }, ...contenu);

function toiletPlan(ctx) {
  const countdown = h('div', { class: 'timer-clock' }, '—');
  const stats = h('p', { class: 'note' });
  const statut = ligneStatut();
  const intervalSelect = h('select', {}, h('option', { value: 90 }, 'Toutes les 1 h 30'), h('option', { value: 120 }, 'Toutes les 2 h'));
  // Lot AL (A13-48) : le rappel est lu une fois, puis après chaque bouton ; chaque seconde, seule l'heure est recalculée.
  let rappel = null;
  const tick = () => {
    if (!rappel) return;
    countdown.textContent = rappel.next ? (rappel.next > Date.now() ? `Prochain passage dans ${formatTime((rappel.next - Date.now()) / 1000)}` : '🚽 C’est l’heure des toilettes') : 'Rappel arrêté';
  };
  const lire = async () => {
    try {
      rappel = await toiletReminder.get();
      // Lot AL (A13-47) : la liste montre le rappel en cours, pas toujours « 1 h 30 ».
      if (rappel.interval) intervalSelect.value = String(rappel.interval);
      tick();
    } catch (error) { noter('rappel_toilettes_illisible', error); }
  };
  const drawStats = async () => {
    const [essais] = await Promise.all([db.getTrialsOf('X.3').catch((error) => { noter('passages_illisibles', error); return null; }), lireRappels()]);
    if (!essais) return;
    const s = accidentStats(essais);
    if (!s.weeks) { stats.textContent = 'Notez chaque passage : la semaine 1 sert de point de départ.'; return; }
    const [avant, ici, ecart] = [s.baseline.toFixed(1), s.current.toFixed(1), Math.abs(Math.round(s.reduction))]; // deux phrases entières : chacune a sa traduction
    const comparaison = s.reduction < 0 ? `Semaine 1 : ${avant} accident/jour · cette semaine : ${ici} · hausse : ${ecart} % (but : 50 %)` : `Semaine 1 : ${avant} accident/jour · cette semaine : ${ici} · baisse : ${ecart} % (but : 50 %)`;
    // Avec des rappels : combien de passages sont notés, puis la comparaison seulement si elle est vraie. Chaque phrase a son morceau : l'écran les traduit à part.
    stats.replaceChildren(...(s.genre === 'rappel' ? [s.passages ? h('span', {}, passagesNotes(s)) : null, ' ', h('span', {}, !s.comparable ? TROP_PEU : s.comparees < 2 ? accidentSentence({ ...s, passages: null }) : comparaison)] : [comparaison]));
  };
  const relire = () => { lire(); drawStats(); };
  const timer = setInterval(tick, 1000);
  document.addEventListener(RAPPEL_CHANGE, relire); // le bandeau du haut a noté, ou un rappel vient de sonner
  ctx.onCleanup(() => { clearInterval(timer); document.removeEventListener(RAPPEL_CHANGE, relire); });
  relire();
  // Les trois boutons se ressemblent : un accident n'est pas une alerte.
  const log = (kind, label) => {
    let fait = null;
    return observation(label, 'note-egale', statut, async () => { fait = await noterPassage(kind); return fait.essais; }, async (etat) => {
      // 01/01/2027 : la voix l'annonçait à toute la pièce. La phrase est écrite, pour l'adulte seul.
      if (etat === 'note' && kind === 'accident') statut.replaceChildren('Noté ✔', ' ', h('span', {}, 'Ce n’est pas grave.'), ' ', statut.querySelector('button'));
      if (etat === 'annule' && fait) await remettreAvant(fait); // le passage attend de nouveau sa note, et le rappel reprend l'heure qu'il avait
      relire();
    });
  };
  const regler = (action) => async () => {
    if (!adulteLa()) return;
    try { await action(); } catch (error) { noter('rappel_toilettes_non_enregistre', error); statut.replaceChildren(ECRITURE_REFUSEE); }
    lire();
  };
  return ecranAdulte(
    h('div', { class: 'row center' }, intervalSelect, btn('▶ Démarrer le rappel', regler(() => toiletReminder.start(Number(intervalSelect.value))), 'primary'), btn('⏹ Arrêter', regler(() => toiletReminder.stop()), 'ghost')),
    countdown,
    h('div', { class: 'row center' }, log('dry', 'Passage sec'), log('request', 'Demande spontanée'), log('accident', 'Accident')),
    statut, stats);
}

// X.1 : compteur du jour (le bouton 🚽 en haut de l'écran compte aussi, cadenas fermé).
function x1() {
  const status = h('p', { class: 'ask' });
  const statut = ligneStatut();
  const draw = async () => {
    try { status.textContent = evaluate(goalById('X.1'), await db.getTrialsOf('X.1'), []).detail; } catch (error) { noter('demandes_illisibles', error); }
  };
  draw();
  return ecranAdulte(
    h('p', { class: 'note' }, 'Cadenas fermé, chaque appui sur le bouton 🚽 en haut de l’écran compte une demande spontanée.'),
    status,
    // Lot AL (A13-52) : une note par toucher, et « Annuler » juste après.
    observation('Demande spontanée observée (sans le téléphone)', 'primary wide', statut, () => recordTrial('X.1', 'plus', { item: 'spontanee', meta: { source: 'observee' } }), draw),
    observation('Demande après rappel de l’adulte', 'ghost', statut, () => recordTrial('X.1', 'prompt', { item: 'rappel' }), draw),
    statut);
}

// ---------- Y : motricité globale ----------
// Dix ronds numérotés ; `n` premiers allumés.
const dixRonds = (n) => Array.from({ length: 10 }, (_, i) => h('span', { class: `dot${i < n ? ' on' : ''}` }, String(i + 1)));

// Y.2, cadenas fermé : un seul grand bouton compte les passes de un à dix, à voix haute. Il n'écrit rien et ne dit pas bravo ; après dix, il repart à un.
// Partie 2 : avant, l'enfant touchait les notes de l'adulte et écrivait « objectif atteint » en dix touchers, ou lisait « Raté ».
function compterLesPasses() {
  let n = 0;
  let touchers = 0; // chaque toucher parle, même si le même nombre attend encore son tour
  const dots = h('div', { class: 'exchanges passes' }, dixRonds(0));
  const compter = () => {
    n = n >= 10 ? 1 : n + 1;
    touchers += 1;
    dots.replaceChildren(...dixRonds(n));
    if (aSaVoix(String(n))) speak(String(n), { garder: true, cle: String(touchers) }); // en darija, un nombre sans son enregistré se tait : jamais la voix du téléphone
  };
  return h('div', { class: 'stack enfant-seul' }, dots, btn('On compte', compter, 'primary wide on-compte premier-geste'));
}

// Y.2 : 10 passes de ballon comptées à voix haute. Deux comptes séparés, celui de l'enfant et celui de l'adulte : un seul se voit, selon le cadenas.
function passes() {
  let n = 0;
  const dots = h('div', { class: 'exchanges passes' });
  const draw = () => dots.replaceChildren(...dixRonds(n));
  const statut = ligneStatut();
  const pass = async (ok) => {
    if (!adulteLa()) return; // le cadenas vient de se fermer : plus rien ne s'écrit
    if (n >= 10) { n = 0; }
    n += 1; draw();
    const numero = n;
    speak(String(numero), { garder: true }); // Lot AL (A03-18) : quand on compte vite, chaque nombre est dit
    if (numero === 10) { playClap(); speak('Dix passes, bravo !'); }
    try {
      await recordTrial('Y.2', ok ? 'plus' : 'minus', { item: 'passe-2m', meta: { pass: numero } });
      statut.replaceChildren();
    } catch (error) { noter('passe_non_enregistree', error); statut.replaceChildren(ECRITURE_REFUSEE); }
  };
  draw();
  return h('div', { class: 'stack' }, bigCard('⚽', `Lancer et attraper à 2 mètres (avec Papa ou ${midSister()})`), compterLesPasses(),
    h('div', { class: 'stack rating-adult' }, dots,
      h('div', { class: 'row center' }, btn('Attrapé à deux mains ✅', () => pass(true), 'rate-plus'), btn('Raté 🌱', () => pass(false), 'rate-minus'), btn('↺', () => { n = 0; draw(); }, 'ghost')), statut));
}

// Y.3 : « Flamant rose 1 - 2 - 3 ! »
function flamingo(ctx) {
  const count = h('div', { class: 'flamingo-count' }, '');
  let tour = 0; // Lot AL (A13-31) : un seul compte à la fois, arrêté quand on quitte l'écran
  ctx?.onCleanup?.(() => { tour += 1; });
  const go = async () => {
    tour += 1;
    const moi = tour;
    for (const n of ['1', '2', '3']) {
      count.textContent = n; speak(n); await sleep(1000);
      if (moi !== tour) return;
    }
    count.textContent = '🎉'; playClap(); speak('Bravo !');
  };
  return h('div', { class: 'stack' }, bigCard('🦩', 'Flamant rose : sur un pied !'), count, btn('▶ 1 - 2 - 3 !', go, 'primary'),
    ratingPanel('Y.3', { item: 'equilibre-3s', labels: { plus: 'Tenu 3 secondes ✅' } }));
}

// ---------- Z : motricité fine ----------
// Z.2 : « Atelier découpage » — bandes à imprimer.
function printStrips() {
  const strips = Array.from({ length: 5 }, () => h('div', { class: 'cut-strip' },
    h('span', { class: 'cut-start' }, '✂️'), h('div', { class: 'cut-line' }), h('span', { class: 'cut-end' }, '⭐')));
  const feuille = h('div', { class: 'print-sheet' }, h('h1', {}, `Atelier découpage ${ofName()}`), ...strips);
  // Lot AL (A07-20, A08-61) : l'outil commun retire la feuille (avec le prénom) après coup ; dans l'application des stores, il la partage.
  void imprimerFeuille(h('div', { class: 'print-area' }, feuille), { titre: texteEcran('Atelier découpage') }); // 11.07 (réponse 71) : le titre du partage n'a pas le prénom
}

// Z.3 : pince digitale multi-touch — rapprocher pouce et index pour saisir une perle et la glisser sur le fil.
const PEARL_COLORS = ['#E57373', '#64B5F6', '#FFD54F', '#81C784', '#BA68C8'];

function pinchGame() {
  const area = h('div', { class: 'pinch-area' });
  const oneFinger = h('input', { type: 'checkbox' });
  const result = h('div');
  const start = () => {
    result.replaceChildren();
    const width = area.clientWidth || 320;
    const slots = PEARL_COLORS.map((_, i) => ({ x: width / 2 - 100 + i * 50, y: 60 }));
    let threaded = 0;
    area.replaceChildren(h('div', { class: 'thread', style: { top: '58px' } }), ...slots.map((s) => h('div', { class: 'slot-mark', style: { left: `${s.x - 4}px`, top: `${s.y - 4}px` } })));
    const pearls = PEARL_COLORS.map((color, i) => {
      const home = { x: 40 + i * ((width - 80) / 4), y: 240 };
      const el = h('div', { class: 'pearl', style: { background: color, left: `${home.x - 18}px`, top: `${home.y - 18}px` } });
      area.append(el);
      return { el, home, pos: { ...home }, done: false };
    });
    const pointers = new Map();
    let held = null;
    const local = (e) => { const r = area.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    const place = (pearl, p) => { pearl.pos = p; pearl.el.style.left = `${p.x - 18}px`; pearl.el.style.top = `${p.y - 18}px`; };
    const grip = () => {
      const pts = [...pointers.values()];
      if (oneFinger.checked) return pts.length ? { mid: pts[0], ok: true } : null;
      if (pts.length < 2) return null;
      const [a, b] = pts;
      return { mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, ok: Math.hypot(a.x - b.x, a.y - b.y) <= 120 };
    };
    const release = () => {
      if (!held) return;
      const slot = slots[threaded];
      if (Math.hypot(held.pos.x - slot.x, held.pos.y - slot.y) <= 45) {
        place(held, slot); held.done = true; held.el.classList.add('done'); threaded += 1;
        playBeep(); speak(String(threaded), { garder: true }); // Lot AL (A03-18)
        if (threaded === 5) { playClap(); speak('Bravo, le collier est fini !'); result.replaceChildren(praise('5 perles enfilées !')); }
      } else place(held, held.home);
      held.el.classList.remove('held');
      held = null;
    };
    area.onpointerdown = (e) => { area.setPointerCapture(e.pointerId); pointers.set(e.pointerId, local(e)); };
    area.onpointermove = (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, local(e));
      const g = grip();
      if (!g) return;
      if (!held && g.ok) {
        held = pearls.find((p) => !p.done && Math.hypot(p.pos.x - g.mid.x, p.pos.y - g.mid.y) <= 50) || null;
        if (held) held.el.classList.add('held');
      }
      if (held) { if (!g.ok) release(); else place(held, g.mid); }
    };
    const up = (e) => { pointers.delete(e.pointerId); if (held && (oneFinger.checked || pointers.size < 2)) release(); };
    area.onpointerup = up;
    area.onpointercancel = up;
  };
  requestAnimationFrame(start);
  return h('div', { class: 'stack' },
    h('p', { class: 'note' }, 'Pince la perle avec le pouce et l’index, puis glisse-la sur le fil.'),
    area, result,
    h('div', { class: 'row center' }, btn('↺ Recommencer', start, 'ghost'), h('label', { class: 'check' }, oneFinger, ' Mode un doigt')),
    h('h3', { class: 'rating-adult' }, 'Avec de vraies perles'),
    ratingPanel('Z.3', { item: '5-perles', labels: { plus: '5 perles sans aide ✅' } }));
}

// ---------- X.2 : toilettes en 9 étapes, 3 jeux (v6.1) ----------
// Niveau 1–150 : 4 étapes clés ; ensuite, les 9 étapes (11.07, réponse 41 : avant, 6 seulement de 151 à 500).
const HANDS = { id: 'mains', emoji: '🧼', fr: 'Se laver les mains', dr: 'Nghsel idiya', ar: 'نغسل يديا', vkey: 'toilet:mains' };
const ETAPES_DU_DEBUT = ['essuyer', 'remonter', 'chasse', 'mains'];
const BUBBLE_SECONDS = 20;

function toiletSteps() {
  if (levelOf('X.2').currentLevel > 150) return TOILET_STEPS;
  return ETAPES_DU_DEBUT.map((id) => (id === 'mains' ? HANDS : TOILET_STEPS.find((step) => step.id === id)));
}
const toiletVisual = (step, button = false) => renderVisual({ vkey: step.vkey, emoji: step.emoji, label: step.fr }, { button });
// Lot AL (A13-24, A13-23) : mêmes règles que les soins : arabe classique en arabe, langue de l'enfant ailleurs, et le geste
// dit est le geste écrit.
const toiletLabel = texteSoin;
const sayToilet = direSoin;
const arabicVoice = (lang) => (lang === 'dr' || lang === 'ar') && arabicVoiceLikely();
function shake(el) { el.classList.remove('shake-soft'); void el.offsetWidth; el.classList.add('shake-soft'); }
const toiletCard = (step, lang) => h('button', { type: 'button', class: 'choice toilet-card' }, toiletVisual(step), h('span', { class: 'label' }, toiletLabel(step, lang)));

// 🧩 Puzzle : remettre les étapes dans l'ordre (toucher la carte, ou la glisser vers la case numérotée).
function toiletPuzzle(ctx) {
  const root = h('div', { class: 'stack' });
  const start = () => {
    const steps = toiletSteps();
    let next = 0;
    let errors = 0;
    const slots = steps.map((_, i) => h('div', { class: 'puzzle-slot' }, h('span', { class: 'slot-num' }, String(i + 1))));
    const after = h('div', { class: 'stack' });
    const place = (card, step, i) => {
      if (i !== next) { errors += 1; shake(card); return false; }
      slots[i].replaceChildren(toiletVisual(step), h('span', { class: 'label' }, toiletLabel(step, ctx.lang)));
      slots[i].classList.add('filled');
      card.remove();
      next += 1;
      sayToilet(step, ctx.lang);
      if (next === steps.length) {
        playClap();
        rateFromOutcome('X.2', outcomeFromErrors(errors), { item: `puzzle-${steps.length}`, meta: { game: 'puzzle' } });
        after.replaceChildren(praise(phraseSoin('bravoOrdre', ctx.lang) || (errors ? 'Bravo, tout est dans l’ordre !' : 'Parfait, du premier coup !')), btn(phraseSoin('rejouer', ctx.lang) || '🔄 Rejouer', start, 'primary'));
      }
      return true;
    };
    let order = shuffle(steps.map((_, i) => i));
    for (let k = 0; k < 5 && order.every((v, i) => v === i); k += 1) order = shuffle(order);
    const tray = h('div', { class: 'puzzle-tray' }, order.map((i) => {
      const step = steps[i];
      const card = toiletCard(step, ctx.lang);
      let moved = false;
      card.onclick = () => { if (!moved) place(card, step, i); moved = false; };
      draggable(card, {
        onStart: () => { moved = false; },
        onMove: ({ dx, dy }) => { if (Math.hypot(dx, dy) > 10) moved = true; },
        onDrop: ({ x, y }) => {
          if (!moved) return false;
          const target = hitTest(x, y, slots);
          if (!target) return false;
          if (slots.indexOf(target) !== next) { errors += 1; shake(card); return false; }
          return place(card, step, i);
        },
      });
      return card;
    }));
    root.replaceChildren(h('p', { class: 'ask', dataset: { dit: ditPhrase('ordre', ctx.lang, 'Remets les étapes dans l’ordre') } }, phraseSoin('ordre', ctx.lang) || 'Remets les étapes dans l’ordre', btn('🔊', () => direPhrase('ordre', ctx.lang, 'Remets les étapes dans l’ordre'), 'ghost tiny')),
      h('div', { class: 'puzzle-slots', style: { '--cols': Math.min(steps.length, 3) } }, slots), tray, after);
  };
  start();
  return root;
}

// 🤔 Quelle est l'étape suivante ? Distracteurs logiques : l'étape d'avant et celle d'après d'abord.
function toiletNextStep(ctx) {
  const root = h('div', { class: 'stack' });
  const round = () => {
    const steps = toiletSteps();
    const n = Math.floor(Math.random() * (steps.length - 1));
    const [current, answer] = [steps[n], steps[n + 1]];
    const near = [steps[n - 1], steps[n + 2]].filter(Boolean);
    const far = shuffle(steps.filter((s) => ![current, answer, ...near].includes(s)));
    const distractors = [...near, ...far].slice(0, steps.length >= 6 ? 3 : 2);
    const question = phraseSoin('ensuite', ctx.lang, toiletLabel(current, ctx.lang)) || `Je viens de : ${current.fr.toLowerCase()}. Qu’est-ce que je fais ensuite ?`;
    const darijaAr = `كملت: ${current.ar}. شنو ندير من بعد؟`;
    const darija = ecritEnDarija([darijaAr, `Kmelt : ${current.dr}. Chno ndir mn be3d ?`]); // 11.21 : une seule écriture à la fois
    const ask = () => (ctx.lang === 'dr' && arabicVoice(ctx.lang) ? speak(darijaAr, { lang: 'ar' }) : direPhrase('ensuite', ctx.lang, question, toiletLabel(current, ctx.lang)));
    const after = h('div', { class: 'row center' });
    ask();
    root.replaceChildren(
      h('p', { class: 'ask', dataset: { dit: ctx.lang === 'dr' ? darijaAr : question } }, ctx.lang === 'dr' ? darija : question, btn('🔊', ask, 'ghost tiny')),
      h('div', { class: 'big-card model-card' }, toiletVisual(current), h('span', { class: 'label' }, toiletLabel(current, ctx.lang))),
      choiceBoard({ cols: 2, praise: 'Bravo !', gameId: 'X.2', targetId: answer.id,
        choices: [answer, ...distractors].map((s) => ({ correct: s === answer, targetId: s.id, label: toiletLabel(s, ctx.lang), render: () => toiletVisual(s) })),
        // Lot AL (A13-32) : la réponse compte pour X.2, comme pour les mains, les dents et la douche.
        onAnswer: (first, choice, outcome) => {
          rateFromOutcome('X.2', outcome, { item: `next-${answer.id}`, meta: { game: 'next' } });
          after.replaceChildren(autoNext(round));
        } }),
      after);
  };
  round();
  return root;
}

// ✅ En vrai : accompagnement à la salle de bain, une grande carte à la fois, 20 s de bulles de savon.
// Partie 2 : les toilettes ne se gagnent pas. À la fin, ni bravo ni applaudissement : la dernière image reste, avec « Recommencer ». La note de l'adulte avance
// l'objectif, et rien d'autre (essais-comptes.js, faitGagner et toucheLeJeu).
function toiletReal(ctx) {
  const root = sansDoubleToucher(h('div', { class: 'stack' })); // « Recommencer » arrive sous le doigt qui vient de toucher « C'est fait ! »
  let index = 0;
  let timer = 0;
  if (ctx.onCleanup) ctx.onCleanup(() => clearInterval(timer));
  const go = (i) => {
    index = i;
    show();
    if (TOILET_STEPS[index]) sayToilet(TOILET_STEPS[index], ctx.lang);
  };
  const bubbles = (done) => {
    const fin = Date.now() + BUBBLE_SECONDS * 1000; // Lot AL (A13-20) : les secondes suivent l'heure, pas les tics
    const count = h('strong', {}, String(BUBBLE_SECONDS));
    const fill = h('span', { class: 'bubble-fill', style: { animationDuration: `${BUBBLE_SECONDS}s`, '--bubble-s': `${BUBBLE_SECONDS}s` } });
    timer = setInterval(() => {
      if (!root.isConnected) { clearInterval(timer); return; }
      const left = Math.max(0, Math.round((fin - Date.now()) / 1000));
      count.textContent = String(left);
      if (left > 0) return;
      clearInterval(timer);
      playBeep();
      done();
    }, 1000);
    return h('div', { class: 'bubble-timer' }, h('p', {}, '🫧 Bulles de savon — ', count, ' secondes'), h('div', { class: 'bubble-bar' }, fill));
  };
  function show() {
    clearInterval(timer);
    const step = TOILET_STEPS[Math.min(index, TOILET_STEPS.length - 1)];
    const image = [
      h('div', { class: 'order-slots' }, TOILET_STEPS.map((_, j) => h('span', { class: `order-slot${j < index ? ' on' : ''}` }, String(j + 1)))),
      h('button', { type: 'button', class: 'big-card toilet-now', onclick: () => sayToilet(step, ctx.lang) }, toiletVisual(step, true),
        h('span', { class: 'label' }, toiletLabel(step, ctx.lang)))];
    if (index >= TOILET_STEPS.length) {
      // Lot AL (A13-45) : le panneau reste après la note (annuler, corriger) ; un bouton relance la routine.
      root.replaceChildren(...image, btn(phraseSoin('recommencer', ctx.lang) || '↺ Recommencer', () => go(0), 'primary'),
        ratingPanel('X.2', { item: 'en-vrai', meta: { mode: 'reel' }, labels: { plus: '✅ Sans aide', prompt: '👉 Avec rappel', minus: '🌱 Pas encore' } }));
      return;
    }
    root.replaceChildren(...[...image,
      step.id === 'frotter' ? bubbles(() => go(index + 1)) : null,
      btn(phraseSoin('fait', ctx.lang) || '✅ C’est fait !', () => go(index + 1), 'primary wide'),
      index > 0 ? btn(phraseSoin('avant', ctx.lang) || '↩︎ Étape précédente', () => go(index - 1), 'ghost tiny') : null].filter(Boolean));
  }
  go(0); // Lot AL (A13-26) : la première étape est dite aussi
  return root;
}

function toiletGames(ctx = {}) {
  const c = { lang: 'fr', ...ctx };
  return h('div', { class: 'stack' },
    h('p', { class: 'note rating-adult' }, '📷 Mode parent : dans « En vrai », touchez le 📷 d’une étape pour mettre la photo de votre salle de bain.'),
    h('p', { class: 'note rating-adult' }, PAS_DE_VRAIE_PHOTO),
    modeTabs([[phraseSoin('puzzle', c.lang) || '🧩 Puzzle', (t) => toiletPuzzle(t)], [phraseSoin('suivante', c.lang) || '🤔 Étape suivante ?', (t) => toiletNextStep(t)],
      [phraseSoin('enVrai', c.lang) || '✅ En vrai', (t) => toiletReal(t)]], 0, c));
}

export const EXERCISES = {
  'U.1': sequenceExercise('U.1'), 'U.2': sequenceExercise('U.2'), 'U.3': sequenceExercise('U.3'),
  'V.1': mealSpoon, 'V.2': mealFork, 'V.3': mealGlass,
  'W.1': (ctx) => hygieneRoutineView('mains', ctx), 'W.2': (ctx) => hygieneRoutineView('visage', ctx), 'W.3': brushing,
  'X.1': x1, 'X.2': toiletGames, 'X.3': toiletPlan,
  'Y.1': sequenceExercise('Y.1', { intro: 'Parcours réel : cerceaux, tunnel, panier.' }), 'Y.2': passes, 'Y.3': flamingo,
  'Z.1': () => h('div', { class: 'stack' }, bigCard('✏️', 'Prise tripode : pouce, index, majeur', '', 'obj:prise-tripode'),
    h('p', { class: 'note' }, 'Vérifiez la prise pendant toute l’activité de graphisme.'), ratingPanel('Z.1', { item: 'seance', labels: { plus: 'Prise tenue toute l’activité ✅' } })),
  'Z.2': () => h('div', { class: 'stack' }, bigCard('✂️', 'Découper le long de la ligne'), btn(`🖨️ Imprimer : Atelier découpage ${ofName()}`, printStrips, 'primary'),
    ratingPanel('Z.2', { item: 'ligne-droite', labels: { plus: 'Ligne suivie à 80 % ✅' } })),
  'Z.3': pinchGame,
};
