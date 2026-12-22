// ex-autonomy.js — Sections U à Z : habillage, repas en famille, hygiène, toilettes, motricité globale et fine.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, media.js, aba.js, widgets.js, drag.js, levels.js…
// API exportée : logToilet, mealTitle, toiletReminder, EXERCISES.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// Sections U à Z : habillage, repas en famille, hygiène, toilettes, motricité globale et fine.
import * as db from '../db.js';
import { h, btn, sleep, formatTime, shuffle } from './util.js';
import { speak, arabicVoiceLikely } from '../speech.js';
import { playBeep, playClap } from '../media.js';
import { recordTrial, ratingPanel, firstName, ofName, sisterName, midName, midSister } from './aba.js';
import { rateFromOutcome, outcomeFromErrors } from './auto-rating.js';
import { sequenceBoard, bigCard, praise, videoModel, choiceBoard, modeTabs, autoNext } from './widgets.js';
import { draggable, hitTest } from './drag.js';
import { levelOf } from './levels.js';
import { sequenceExercise } from './ex-social.js';
import { accidentStats, evaluate } from './progress.js';
import { goalById } from './goals.js';
import { visualTimer } from './timer.js';
import { renderVisual } from './visuals.js';
import { SEQUENCES, TOILET_STEPS } from './content.js';
import { formatDarijaText, isDarijaArabicScript } from './languages.js';
import { hygieneRoutineView } from './ex-hygiene.js';

// ---------- V : « À table en famille » ----------
export const mealTitle = () => `À table en famille (avec Papa, Maman et ${midSister()})`;
const BITES_PER_TOKEN = 5;

const familyTable = () => h('div', { class: 'family-table' },
  [['person:child', firstName()], ['person:sibling', sisterName()], ['person:papa', 'Papa'], ['person:maman', 'Maman']].map(([vkey, label]) =>
    h('div', { class: 'family-seat' }, renderVisual({ vkey, label }), h('span', {}, label))));

// Étoiles qui s'allument une à une ; pleines = 1 jeton gagné.
function starRow(total, onFull) {
  let lit = 0;
  let tokens = 0;
  const stars = h('div', { class: 'tokens' });
  const tokenOut = h('p', { class: 'ask' }, '');
  const draw = () => {
    stars.replaceChildren(...Array.from({ length: total }, (_, i) => h('span', { class: `token${i < lit ? ' on' : ''}` }, '⭐')));
    tokenOut.textContent = tokens ? `Jetons gagnés : ${'🏅'.repeat(tokens)}` : '';
  };
  draw();
  return {
    element: h('div', { class: 'token-board' }, stars, tokenOut),
    add() {
      lit += 1;
      if (lit >= total) { lit = 0; tokens += 1; playClap(); speak('Bravo, un jeton !'); if (onFull) onFull(tokens); } else playBeep();
      draw();
    },
    reset() { lit = 0; draw(); },
  };
}

function mealShell(game, goalId, ratingOptions) {
  const timer = visualTimer({ minutes: 15, choices: [5, 10, 15, 20], color: '#FFB74D', onEnd: () => speak('Le repas est fini.') });
  return h('div', { class: 'stack' },
    h('h3', {}, `🍽️ ${mealTitle()}`), familyTable(), game,
    h('details', {}, h('summary', {}, '⏳ Sablier du repas'), timer.element),
    // === [DEBUT MODIF v10.5 : 4.18 · G-03 & 4.21 · F07 — Panneau de notation adulte replié par défaut pendant le jeu de l'enfant] ===
    h('details', {}, h('summary', {}, '📝 Note de l’adulte'), ratingPanel(goalId, ratingOptions)));
    // === [FIN MODIF v10.5 : 4.18 · G-03 & 4.21 · F07] ===
}

// V.1 : l'assiette (photo du vrai plat possible) ; chaque bouchée à la cuillère allume une étoile.
function mealSpoon() {
  const stars = starRow(BITES_PER_TOKEN);
  const plate = h('button', { type: 'button', class: 'plate', 'aria-label': 'Une bouchée' },
    renderVisual({ vkey: 'meal:plat', emoji: '🍛', label: 'Mon plat' }), h('span', { class: 'cutlery' }, '🥄'));
  plate.onclick = () => { plate.classList.remove('pressed'); void plate.offsetWidth; plate.classList.add('pressed'); stars.add(); };
  return mealShell(h('div', { class: 'stack' }, h('p', { class: 'ask' }, 'Une bouchée avec ma cuillère : je touche mon assiette !'), plate, stars.element),
    'V.1', { item: 'cuillere', labels: { plus: 'Repas à la cuillère, sans les doigts ✅' } });
}

// V.2 : piquer chaque morceau avec la fourchette.
const PIECES = [['🥕', 'carotte'], ['🥦', 'brocoli'], ['🍗', 'poulet'], ['🥔', 'pomme de terre'], ['🍅', 'tomate']];
function mealFork() {
  const stars = starRow(PIECES.length);
  const plate = h('div', { class: 'fork-plate' });
  const fill = () => plate.replaceChildren(...PIECES.map(([emoji, fr]) => {
    const piece = h('button', { type: 'button', class: 'piece' }, renderVisual({ emoji, fr }, { button: false }));
    piece.onclick = () => {
      if (piece.classList.contains('eaten')) return;
      piece.classList.add('eaten');
      stars.add();
      if (!plate.querySelector('.piece:not(.eaten)')) setTimeout(fill, 1200);
    };
    return piece;
  }));
  fill();
  return mealShell(h('div', { class: 'stack' }, h('p', { class: 'ask' }, 'Je pique avec ma fourchette 🍴'), plate, stars.element),
    'V.2', { item: 'fourchette', labels: { plus: 'A piqué et porté à la bouche ✅' } });
}

// V.3 : le verre se vide à chaque gorgée bue sans renverser.
const SIPS = 5;
function mealGlass() {
  let level = SIPS;
  const stars = starRow(SIPS);
  const water = h('div', { class: 'water' }, h('i'), h('i'), h('i'));
  const glass = h('button', { type: 'button', class: 'glass', 'aria-label': 'Une gorgée' }, water);
  const draw = () => { water.style.height = `${(level / SIPS) * 100}%`; };
  glass.onclick = () => {
    if (level === 0) { level = SIPS; stars.reset(); draw(); return; } // verre rempli : la rangée d'étoiles repart aussi
    level -= 1; draw();
    glass.classList.remove('bubbling'); void glass.offsetWidth; glass.classList.add('bubbling');
    stars.add();
  };
  draw();
  return mealShell(h('div', { class: 'stack' }, h('p', { class: 'ask' }, 'Une gorgée : je touche mon verre !'),
    h('div', { class: 'row center' }, glass, btn('💦 Renversé', () => { stars.reset(); speak('Ce n’est pas grave. On essuie.'); }, 'ghost')), stars.element),
  'V.3', { item: 'verre', labels: { plus: 'A bu sans aide, sans renverser ✅' } });
}

// ---------- W.3 : « Je me brosse les dents » — minuteur par quadrants (60 ou 90 s) ----------
const QUADRANTS = ['En haut à droite', 'En haut à gauche', 'En bas à gauche', 'En bas à droite'];

function brushing(ctx) {
  const mouth = h('div', { class: 'mouth' }, QUADRANTS.map((q) => h('div', { class: 'quadrant' }, q)));
  const clock = h('div', { class: 'timer-clock' }, '');
  const select = h('select', {}, h('option', { value: 60 }, '60 s'), h('option', { value: 90, selected: true }, '90 s'));
  let token = 0;
  const run = async () => {
    token += 1;
    const mine = token;
    const total = Number(select.value);
    const each = total / 4;
    for (let i = 0; i < 4; i += 1) {
      if (mine !== token) return;
      [...mouth.children].forEach((c, j) => c.classList.toggle('lit', j === i));
      speak(QUADRANTS[i]);
      for (let s = each; s > 0; s -= 1) {
        if (mine !== token) return;
        clock.textContent = formatTime(total - i * each - (each - s));
        await sleep(1000);
      }
    }
    [...mouth.children].forEach((c) => c.classList.remove('lit'));
    clock.textContent = '0:00';
    playClap();
    speak('Bravo, les dents sont propres !');
  };
  ctx.onCleanup(() => { token += 1; });
  const timerGame = () => h('div', { class: 'stack' },
    h('div', { class: 'brush-row' }, videoModel('brossage', '🪥', { canEdit: ctx.parent }), mouth), clock,
    h('p', { class: 'note' }, `En mode parent, filmez ${midName()} ou ${midSister(false)} qui se brosse les dents : la vidéo sert de modèle.`),
    h('div', { class: 'row center' }, select, btn('▶ Lancer le minuteur 4 coins', run, 'primary'), btn('⏹', () => { token += 1; }, 'ghost')),
    ratingPanel('W.3', { item: 'brossage' }));
  return hygieneRoutineView('dents', ctx, { label: '⏱️ Minuteur 4 coins', render: timerGame });
}

// ---------- X : toilettes ----------
// X.3 : rappel planifié (90 / 120 min) — partagé avec app.js pour afficher le rappel partout.
export const toiletReminder = {
  async get() { return (await db.getSetting('toiletReminder')) || { interval: 0, next: 0 }; },
  async start(minutes) { const value = { interval: minutes, next: Date.now() + minutes * 60000 }; await db.setSetting('toiletReminder', value); return value; },
  async stop() { await db.setSetting('toiletReminder', { interval: 0, next: 0 }); },
  async restart() { const r = await this.get(); return r.interval ? this.start(r.interval) : r; },
};

// Journal du passage : sec / demande spontanée / accident (une demande spontanée compte aussi pour X.1).
export async function logToilet(kind) {
  await recordTrial('X.3', 'log', { item: kind, meta: { kind } });
  if (kind === 'request') await recordTrial('X.1', 'plus', { item: 'spontanee', meta: { source: 'journal' } });
  await toiletReminder.restart();
}

function toiletPlan(ctx) {
  const countdown = h('div', { class: 'timer-clock' }, '—');
  const stats = h('p', { class: 'note' });
  const intervalSelect = h('select', {}, h('option', { value: 90 }, 'Toutes les 1 h 30'), h('option', { value: 120 }, 'Toutes les 2 h'));
  const tick = async () => {
    const r = await toiletReminder.get();
    countdown.textContent = r.next ? (r.next > Date.now() ? `Prochain passage dans ${formatTime((r.next - Date.now()) / 1000)}` : '🚽 C’est l’heure des toilettes') : 'Rappel arrêté';
  };
  const drawStats = async () => {
    const s = accidentStats(await db.getTrialsOf('X.3'));
    stats.textContent = s.weeks
      ? `Semaine 1 : ${s.baseline.toFixed(1)} accident/jour · cette semaine : ${s.current.toFixed(1)} · baisse : ${Math.round(s.reduction)} % (but : 50 %)`
      : 'Notez chaque passage : la semaine 1 sert de point de départ.';
  };
  const timer = setInterval(tick, 1000);
  ctx.onCleanup(() => clearInterval(timer));
  tick(); drawStats();
  const log = (kind, label, cls) => btn(label, async () => { await logToilet(kind); drawStats(); tick(); speak(kind === 'accident' ? 'Ce n’est pas grave.' : 'Bravo !'); }, cls);
  return h('div', { class: 'stack' },
    h('div', { class: 'row center' }, intervalSelect, btn('▶ Démarrer le rappel', async () => { await toiletReminder.start(Number(intervalSelect.value)); tick(); }, 'primary'), btn('⏹ Arrêter', async () => { await toiletReminder.stop(); tick(); }, 'ghost')),
    countdown,
    h('div', { class: 'row center' }, log('dry', 'Passage sec ✅', 'rate-plus'), log('request', 'Demande spontanée 🌟', 'rate-prompt'), log('accident', 'Accident ⚠️', 'rate-minus')),
    stats);
}

// X.1 : compteur du jour (le bouton 🚽 en haut de l'écran compte aussi).
function x1() {
  const status = h('p', { class: 'ask' });
  const draw = async () => {
    const result = evaluate(goalById('X.1'), await db.getTrialsOf('X.1'), []);
    status.textContent = result.detail;
  };
  draw();
  return h('div', { class: 'stack' },
    h('p', { class: 'note' }, 'Chaque appui sur le bouton 🚽 en haut de l’écran compte une demande spontanée.'),
    status,
    btn('🌟 Demande spontanée observée (sans le téléphone)', async () => { await recordTrial('X.1', 'plus', { item: 'spontanee', meta: { source: 'observee' } }); draw(); }, 'primary wide'),
    btn('Demande après rappel de l’adulte', async () => { await recordTrial('X.1', 'prompt', { item: 'rappel' }); draw(); }, 'ghost'));
}

// ---------- Y : motricité globale ----------
// Y.2 : 10 passes de ballon comptées à voix haute.
function passes() {
  let n = 0;
  const dots = h('div', { class: 'exchanges' });
  const draw = () => dots.replaceChildren(...Array.from({ length: 10 }, (_, i) => h('span', { class: `dot${i < n ? ' on' : ''}` }, String(i + 1))));
  const pass = async (ok) => {
    if (n >= 10) { n = 0; }
    n += 1; draw();
    speak(String(n));
    await recordTrial('Y.2', ok ? 'plus' : 'minus', { item: 'passe-2m', meta: { pass: n } });
    if (n === 10) { playClap(); speak('Dix passes, bravo !'); }
  };
  draw();
  return h('div', { class: 'stack' }, bigCard('⚽', `Lancer et attraper à 2 mètres (avec Papa ou ${midSister()})`), dots,
    h('div', { class: 'row center' }, btn('Attrapé à deux mains ✅', () => pass(true), 'rate-plus'), btn('Raté 🌱', () => pass(false), 'rate-minus'), btn('↺', () => { n = 0; draw(); }, 'ghost')));
}

// Y.3 : « Flamant rose 1 - 2 - 3 ! »
function flamingo() {
  const count = h('div', { class: 'flamingo-count' }, '');
  const go = async () => {
    for (const n of ['1', '2', '3']) { count.textContent = n; speak(n); await sleep(1000); }
    count.textContent = '🎉'; playClap(); speak('Bravo !');
  };
  return h('div', { class: 'stack' }, bigCard('🦩', 'Flamant rose : sur un pied !'), count, btn('▶ 1 - 2 - 3 !', go, 'primary'),
    ratingPanel('Y.3', { item: 'equilibre-3s', labels: { plus: 'Tenu 3 secondes ✅' } }));
}

// ---------- Z : motricité fine ----------
// Z.2 : « Atelier découpage » — bandes à imprimer.
function printStrips() {
  const area = document.getElementById('print-area');
  const strips = Array.from({ length: 5 }, () => h('div', { class: 'cut-strip' },
    h('span', { class: 'cut-start' }, '✂️'), h('div', { class: 'cut-line' }), h('span', { class: 'cut-end' }, '⭐')));
  area.replaceChildren(h('div', { class: 'print-sheet' }, h('h1', {}, `Atelier découpage ${ofName()}`), ...strips));
  window.print();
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
        playBeep(); speak(String(threaded));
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
    h('h3', {}, 'Avec de vraies perles'),
    ratingPanel('Z.3', { item: '5-perles', labels: { plus: '5 perles sans aide ✅' } }));
}

// ---------- X.2 : toilettes en 9 étapes, 3 jeux (v6.1) ----------
// Niveau 1–150 : 4 étapes clés ; 151–500 : 6 étapes ; au-delà : les 9 étapes.
const HANDS = { id: 'mains', emoji: '🧼', fr: 'Se laver les mains', dr: 'Ghsel ydik', ar: 'غسل يديك', vkey: 'toilet:mains' };
const TOILET_LEVELS = [[150, ['essuyer', 'remonter', 'chasse', 'mains']], [500, ['baisser', 'asseoir', 'essuyer', 'remonter', 'chasse', 'mains']]];
const BUBBLE_SECONDS = 20;

function toiletSteps() {
  const level = levelOf('X.2').currentLevel;
  const stage = TOILET_LEVELS.find(([upTo]) => level <= upTo);
  if (!stage) return TOILET_STEPS;
  return stage[1].map((id) => (id === 'mains' ? HANDS : TOILET_STEPS.find((step) => step.id === id)));
}
const toiletVisual = (step, button = false) => renderVisual({ vkey: step.vkey, emoji: step.emoji, label: step.fr }, { button });
const toiletLabel = (step, lang) => (lang === 'dr' ? formatDarijaText(step) || step.fr
  : lang === 'ar' ? step.ar || step.fr : step.fr);
const arabicVoice = (lang) => (lang === 'dr' || lang === 'ar') && arabicVoiceLikely();
const sayToilet = (step, lang) => (arabicVoice(lang) && step.ar ? speak(step.ar, { lang: 'ar' }) : speak(step.fr));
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
        after.replaceChildren(praise(errors ? 'Bravo, tout est dans l’ordre !' : 'Parfait, du premier coup !'), btn('🔄 Rejouer', start, 'primary'));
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
    root.replaceChildren(h('p', { class: 'ask' }, 'Remets les étapes dans l’ordre', btn('🔊', () => speak('Remets les étapes dans l’ordre'), 'ghost tiny')),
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
    const question = `Je viens de : ${current.fr.toLowerCase()}. Qu’est-ce que je fais ensuite ?`;
    const darijaAr = `كملت: ${current.ar}. شنو ندير من بعد؟`;
    const darija = isDarijaArabicScript() ? darijaAr : `Kmelt: ${current.dr}. Shno ndir men be3d?`;
    const ask = () => (arabicVoice(ctx.lang) ? speak(darijaAr, { lang: 'ar' }) : speak(question));
    const after = h('div', { class: 'row center' });
    ask();
    root.replaceChildren(
      h('p', { class: 'ask' }, ctx.lang === 'dr' ? darija : question, btn('🔊', ask, 'ghost tiny')),
      ctx.lang === 'dr' && !isDarijaArabicScript() ? h('p', { class: 'note', dir: 'rtl' }, darijaAr) : null,
      h('div', { class: 'big-card model-card' }, toiletVisual(current), h('span', { class: 'label' }, toiletLabel(current, ctx.lang))),
      choiceBoard({ cols: 2, praise: 'Bravo !', targetId: answer.id,
        choices: [answer, ...distractors].map((s) => ({ correct: s === answer, targetId: s.id, label: toiletLabel(s, ctx.lang), render: () => toiletVisual(s) })),
        onAnswer: () => after.replaceChildren(autoNext(round)) }),
      after);
  };
  round();
  return root;
}

// ✅ En vrai : accompagnement à la salle de bain, une grande carte à la fois, 20 s de bulles de savon.
function toiletReal(ctx) {
  const root = h('div', { class: 'stack' });
  let index = 0;
  let timer = 0;
  if (ctx.onCleanup) ctx.onCleanup(() => clearInterval(timer));
  const go = (i) => {
    index = i;
    show();
    if (TOILET_STEPS[index]) sayToilet(TOILET_STEPS[index], ctx.lang); else speak('Bravo, tout est fait !');
  };
  const bubbles = (done) => {
    let left = BUBBLE_SECONDS;
    const count = h('strong', {}, String(left));
    const fill = h('span', { class: 'bubble-fill', style: { animationDuration: `${BUBBLE_SECONDS}s`, '--bubble-s': `${BUBBLE_SECONDS}s` } });
    timer = setInterval(() => {
      if (!root.isConnected) { clearInterval(timer); return; }
      left -= 1;
      count.textContent = String(Math.max(0, left));
      if (left > 0) return;
      clearInterval(timer);
      playBeep();
      done();
    }, 1000);
    return h('div', { class: 'bubble-timer' }, h('p', {}, '🫧 Bulles de savon — ', count, ' secondes'), h('div', { class: 'bubble-bar' }, fill));
  };
  function show() {
    clearInterval(timer);
    if (index >= TOILET_STEPS.length) {
      playClap();
      root.replaceChildren(praise('Bravo, tout est fait !'),
        ratingPanel('X.2', { item: 'en-vrai', meta: { mode: 'reel' }, labels: { plus: '✅ Sans aide', prompt: '👉 Avec rappel', minus: '🌱 Pas encore' }, onRated: () => { index = 0; show(); } }));
      return;
    }
    const step = TOILET_STEPS[index];
    root.replaceChildren(
      h('div', { class: 'order-slots' }, TOILET_STEPS.map((_, j) => h('span', { class: `order-slot${j < index ? ' on' : ''}` }, String(j + 1)))),
      h('button', { type: 'button', class: 'big-card toilet-now', onclick: () => sayToilet(step, ctx.lang) }, toiletVisual(step, true),
        h('span', { class: 'label' }, toiletLabel(step, ctx.lang)), ctx.lang === 'dr' && !isDarijaArabicScript() ? h('small', { dir: 'rtl' }, step.ar) : null),
      step.id === 'frotter' ? bubbles(() => go(index + 1)) : null,
      btn('✅ C’est fait !', () => go(index + 1), 'primary wide'),
      index > 0 ? btn('↩︎ Étape précédente', () => go(index - 1), 'ghost tiny') : null);
  }
  show();
  return root;
}

function toiletGames(ctx = {}) {
  const c = { lang: 'fr', ...ctx };
  return h('div', { class: 'stack' },
    h('p', { class: 'note' }, '📷 Mode parent : dans « En vrai », touchez le 📷 d’une étape pour mettre la photo de votre salle de bain.'),
    modeTabs([['🧩 Puzzle', () => toiletPuzzle(c)], ['🤔 Étape suivante ?', () => toiletNextStep(c)], ['✅ En vrai', () => toiletReal(c)]]));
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
