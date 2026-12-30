// atelier-syllabes.js — Atelier « Aimants syllabes » (objectif ABLLS-R Q.3 : assembler les syllabes d'un mot).
// Les mots viennent du catalogue déjà relu (modules/content.js, champ syllables). Rien de nouveau côté contenu.
// Une pose juste prononce la syllabe, la dernière prononce le mot. Une pose fausse revient doucement,
// sans rouge ni son d'échec : seule la fin du mot est notée (une seule ligne d'essai Q.3).
// Dépendances : util.js, speech.js, visuals.js, content.js, catalog.js, drag.js, auto-rating.js, ateliers-n3-logic.js,
//                atelier-demo.js (lot N4 : démonstration muette et consigne lue), error-log.js.
// API exportée : wordsOfSyllables, syllablesWorkshop.
// État partagé : aucun.
// Journal erreurs : essai non écrit.
// Tests : tools/test-lot-n3.mjs et tools/test-lot-n4.mjs.
import { h, btn, shuffle } from './util.js';
import { speak, direBientot } from '../speech.js';
import { renderVisual } from './visuals.js';
import { ECHO_WORDS } from './content.js';
import { syllabeDite } from './catalog.js'; // 11.07 (réponse 38)
import { pickContent, ECHO_WORDS_AR } from './contenu-arabe.js'; // Lot AE
import { draggable, hitTest } from './drag.js';
import { rateFromOutcome } from './auto-rating.js';
import { SYLLABLE_GOAL, syllableOutcome } from './ateliers-n3-logic.js';
import { atelierConsigneRow, startAtelierDemo } from './atelier-demo.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Liste bornée : 24 mots par longueur, pour ne jamais charger « tout » d'un coup.
const WORDS_PER_LENGTH = 24;
// Lot AL (A15-38) : un doigt qui tremble de quelques pixels touche, il ne fait pas glisser.
const TREMBLEMENT = 10;
export function wordsOfSyllables(count) {
  return pickContent(ECHO_WORDS, ECHO_WORDS_AR)
    .filter((word) => Array.isArray(word.syllables) && word.syllables.length === count && word.syllables.every((s) => typeof s === 'string' && s.length))
    .slice(0, WORDS_PER_LENGTH);
}

function noteIncident(code) {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/atelier-syllabes.js', sev: 'warn' });
}

export function syllablesWorkshop(ctx = {}) {
  const lang = ctx.lang || 'fr';
  const firstPool = wordsOfSyllables(2);
  let level = 2;
  let index = 0;
  let word = firstPool[0] || wordsOfSyllables(3)[0];
  let placed = 0;
  let errors = 0;
  let done = false;
  let lastDropAt = 0;
  let annulerMot = () => {}; // Lot AL (A15-39) : le mot entier, dit un peu après la dernière syllabe

  const picture = h('div', { class: 'syllable-picture' });
  const slots = h('div', { class: 'syllable-slots' });
  const tray = h('div', { class: 'syllable-tray' });
  const message = h('p', { class: 'atelier-message', role: 'status', 'aria-live': 'polite' });
  const nextButton = btn('➡ Mot suivant', () => nextWord(), 'primary');
  nextButton.hidden = true;

  const say = (text, options) => speak(text, options);

  // Retour doux : l'aimant revient à sa place, avec un petit balancement, jamais de rouge.
  const softReturn = (magnet) => {
    magnet.classList.add('soft-no');
    setTimeout(() => magnet.classList.remove('soft-no'), 420);
    message.textContent = 'On essaie une autre syllabe.';
  };

  const finish = () => {
    done = true;
    message.textContent = `Bravo : ${word.fr}`;
    annulerMot = direBientot(word.fr, {}, 450);
    nextButton.hidden = false;
    rateFromOutcome(SYLLABLE_GOAL, syllableOutcome(errors), {
      item: word.id,
      meta: { atelier: 'aimants-syllabes', syllabes: word.syllables.length },
    }).catch(() => {
      noteIncident('caught_syllabes_essai_non_ecrit');
      message.textContent = 'L’essai n’a pas pu être noté. On réessaie.';
    });
  };

  const libre = (slotEl) => !slotEl.classList.contains('on');
  // Une seule syllabe par case : la sienne. 11.07 (réponse 45) : dans l'ordre que l'enfant veut, « lo » peut être posé avant « vé ».
  const place = (slotEl, magnet) => {
    if (done || !slotEl || !magnet || magnet.classList.contains('used')) return false;
    const rang = Number(slotEl.dataset.index);
    if (!libre(slotEl) || magnet.dataset.syllable !== word.syllables[rang]) {
      errors += 1;
      softReturn(magnet);
      return false;
    }
    slotEl.replaceChildren(h('span', { translate: 'no' }, magnet.dataset.syllable)); // 11.21 : la syllabe posée garde les lettres de l'aimant
    slotEl.classList.add('on');
    magnet.classList.add('used');
    magnet.disabled = true;
    placed += 1;
    say(syllabeDite(word.syllables, rang), { cle: String(placed) }); // Lot AL (A03-19) : « ma » puis « ma », les deux sont dits
    if (placed === word.syllables.length) finish();
    return true;
  };

  const magnetFor = (syllable) => {
    const magnet = h('button', { type: 'button', class: 'syllable-magnet', translate: 'no', dataset: { syllable } }, syllable);
    let moved = false;
    draggable(magnet, {
      onStart: () => { moved = false; },
      onMove: ({ dx, dy }) => { if (Math.hypot(dx, dy) > TREMBLEMENT) moved = true; },
      onDrop: ({ x, y }) => {
        // Un simple appui n'est pas un glisser : c'est le clic ci-dessous qui pose la syllabe.
        if (!moved) return false;
        lastDropAt = Date.now();
        return place(hitTest(x, y, [...slots.children]), magnet);
      },
    });
    // Le même geste au doigt, au clavier ou au pointeur : un appui pose la syllabe dans la première case vide.
    magnet.onclick = () => {
      if (Date.now() - lastDropAt < 400) return;
      place([...slots.children].find(libre), magnet);
    };
    return magnet;
  };

  const renderRound = () => {
    annulerMot();
    placed = 0;
    errors = 0;
    done = false;
    nextButton.hidden = true;
    message.textContent = '';
    picture.replaceChildren(
      h('span', { class: 'syllable-visual' }, renderVisual({ emoji: word.emoji, label: word.fr }, { button: false })),
      h('b', { class: 'syllable-word', translate: 'no' }, word.fr));
    slots.replaceChildren(...word.syllables.map((_, i) => h('div', { class: 'syllable-slot', dataset: { index: String(i) }, 'aria-label': `Syllabe ${i + 1}` })));
    tray.replaceChildren(...shuffle(word.syllables).map((syllable) => magnetFor(syllable)));
  };

  function nextWord() {
    const pool = wordsOfSyllables(level);
    index += 1;
    if (index >= pool.length) {
      level = 3;
      index = 0;
    }
    // Lot AL (A11-15) : sans mot de 3 syllabes, on repart au début de ceux de 2 (le premier mot revenait sans fin).
    if (!wordsOfSyllables(level).length) level = 2;
    word = wordsOfSyllables(level)[index];
    renderRound();
  }

  renderRound();

  // Lot N4 : la démonstration désigne la zone des aimants, une seule fois, sans son ni essai.
  // La zone est enveloppée pour que le doigt ne se glisse jamais dans le texte des aimants.
  const demoZone = h('div', { class: 'n4-demo-zone' }, tray);
  const root = h('div', { class: 'stack syllable-atelier' });
  const demo = startAtelierDemo({ atelierId: 'syllabes', target: demoZone, root });

  root.append(
    atelierConsigneRow({ id: 'syllabes', lang, replay: () => demo.replay() }),
    picture,
    slots,
    demoZone,
    h('div', { class: 'row center wrap atelier-actions' },
      btn('🔊 Écouter le mot', () => say(word.fr), 'ghost'),
      btn('↺ Recommencer', () => renderRound(), 'ghost'),
      nextButton),
    message);

  return root;
}
