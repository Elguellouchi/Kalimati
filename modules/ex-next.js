// ex-next.js — Prochains niveaux ABLLS-R : un jeu par objectif, même moteur et même notation que le PEI.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : jeux-outils.js (moules communs), ex-next-ecole.js, ex-hygiene.js, ex-social.js, ex-coop.js, cadenas-referme.js, util.js, speech.js, aba.js, widgets.js…
// API exportée : NEXT_EXERCISES.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (séance non enregistrée).
// Tests : tools/test-lot-al-a12.mjs, tools/test-partie-2-b2.mjs et e2e généraux.
import { hygieneHubScreen } from './ex-hygiene.js';
// Prochains niveaux ABLLS-R (63 objectifs, A.4 → Z.4) : un jeu par objectif, même moteur et même notation que le PEI.
// Trois types de jeu : choisir (choiceGame), mettre dans l'ordre (orderGame), activité guidée notée par l'adulte (coachGame).
// Les images viennent du catalogue (pictogrammes / photos en ligne, dessins hors ligne) : aucun appel réseau n'est obligatoire.
// Lot AL (A12) : les moules sont dans jeux-outils.js ; lettres, lecture, calcul et écriture (Q à T) dans ex-next-ecole.js.
import { h, btn, escapeHtml, svgNode } from './util.js';
import { speak, direBientot, aSaVoix, defaultVoiceUrl, recognizeSpeech, canRecognizeSpeech, SPEECH_CLOUD_NOTE, COUPE } from '../speech.js';
import { playClap } from '../media.js';
import { recordTrial, ratingPanel, firstName, sisterName, midSister, people } from './aba.js';
import { rateFromOutcome, outcomeFromErrors } from './auto-rating.js';
import { tokenBoard, praise, bigCard, getGameChoiceCount } from './widgets.js';
import { seulOuAide } from './widgets-jeux.js';
import { visualTimer, hourglass } from './timer.js';
import { trialLoop, buildPuzzle } from './ex-visual.js';
import { workshop } from './ex-writing.js';
import { boutonObservation, ligneStatut, ECRITURE_REFUSEE } from './ex-social.js';
import { sablierSansNote } from './ex-coop.js';
import { adulteLa } from './ecrans-adulte.js';
import { nextTrialRandom, rPick, rSample, rShuffle, rInt } from './levels.js';
import { CATALOG, GROUPS, syllabeDite, syllabesEntendues } from './catalog.js';
import { conceptVisual, prefetch } from './online-bank.js';
import { drawMark, gameSvg, gameTile } from './images-jeux.js';
import { EMOTIONS, renderVisual } from './visuals.js';
import { VERBS, SITUATIONS, SEQUENCES, GESTURE_SEQUENCE } from './content.js';
import { ACTIVITY_CARDS, OBJECT_ACTIONS, VOICES, OBSTACLES, PARTS, G7_ACTIONS, WH_WHERE, WH_WHEN, OPPOSITES, PLAYS, PLAYS_ASK, PHRASES_SANS_SON, WEATHER, pronounVerb, LONG_PHRASES } from './contenu-niveaux.js';
import { exTx, exPraise } from './ex-i18n.js';
import { tx, getActiveLang } from './section-i18n.js';
import { arabicText, syllabeEcran } from './ecran-arabe.js';
import * as AR from './contenu-arabe.js'; import * as DR from './darija-des-jeux.js'; // Lot AE ; 11.19 : la vraie darija
import { leMot, unMot, leGrand, horsGroupe, personne, dePersonne, enTete } from './articles-fr.js';
import { viserDansGroupe } from './choice-trial.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import {
  P, pool, visibles, groupesVisibles, groupesCousins, memeImage, imagesUniques, choicesN, choicesWant, pickSet, emojiTile, pic, askLine, nextBtn, retryBtn,
  choiceGame, orderGame, coachGame, showSequence, suiteRejouable,
} from './jeux-outils.js';
import { ECOLE_EXERCISES, shapeOptions } from './ex-next-ecole.js';
import { avecSon, consigneDuJeu } from './consigne-dite.js'; // 11.07 (réponses 2, 3 et 5)

// ---------- A : coopération ----------
// Lot AL (A12-15) : réussie seulement après 3 minutes de sablier. Avant, un toucher à 0 minute donnait « séance valide ».
// A11-06, A13-28 : jeu quitté, le sablier s'arrête ; avant, il notait la réussite plus tard, sur un autre écran.
// 11.07 (réponse 40) : comme A.1, moins de 3 minutes sans aide = séance « faite », ni réussie ni ratée ; relancer le sablier ouvre une nouvelle séance.
// Partie 2 : l'enfant garde le sablier. La phrase de l'adulte et les deux résultats s'ouvrent avec le cadenas ; fermé, le sablier fini attend sa note (ex-coop.js).
const A4_MINUTES = 3;
const a4 = (ctx) => {
  let saved = false;
  const out = h('p', { class: 'note rating-adult' });
  const sansNote = sablierSansNote('A.4');
  const duree = () => Math.round(timer.elapsed() / 6) / 10;
  const finish = async (seul) => {
    if (!adulteLa()) return;
    if (saved) { out.textContent = 'Déjà enregistré.'; return; }
    const dejaFini = sansNote.minutes();
    const minutes = dejaFini ?? duree();
    if (seul ? minutes < 1 : dejaFini === null && timer.elapsed() <= 0) { out.textContent = tx('sessionStartFirst', getActiveLang()); return; }
    saved = true;
    timer.finish();
    const valid = seul && minutes >= A4_MINUTES;
    const faite = seul && !valid;
    try { await recordTrial('A.4', valid ? 'plus' : (faite ? 'log' : 'minus'), { meta: { minutes, valid, ...(faite ? { faite } : {}) }, remplace: await sansNote.aRemplacer() }); } catch {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_seance_non_enregistree', { module: 'modules/ex-next.js', sev: 'error' });
      saved = false; out.textContent = ECRITURE_REFUSEE; return;
    }
    sansNote.compter();
    out.textContent = valid ? 'Séance valide enregistrée ✅' : (faite ? `Séance faite : ${minutes} min sans aide. Il faut ${A4_MINUTES} min pour l’objectif.` : 'Séance enregistrée.');
  };
  const nouvelle = () => { saved = false; out.textContent = ''; sansNote.nouvelle(); };
  const timer = visualTimer({ minutes: A4_MINUTES, choices: [3, 4, 5], premierGeste: true, onStart: nouvelle, onEnd: () => (adulteLa() ? finish(true) : sansNote.finir({ minutes: duree() })) });
  ctx?.onCleanup?.(timer.stop);
  return h('div', { class: 'stack' }, h('p', { class: 'note rating-adult' }, 'L’adulte s’éloigne. L’enfant travaille sans aide jusqu’à la fin du sablier.'), timer.element,
    h('div', { class: 'row center rating-adult' }, btn('✅ A travaillé sans aide', () => finish(true), 'rate-plus'), btn('🌱 A eu besoin de l’adulte', () => finish(false), 'rate-minus')), out, sansNote.ligne);
};

const a5 = coachGame('A.5', (rand, p) => {
  const count = Math.min(10, 5 + Math.floor(p.level / 150));
  return { item: `${count}-jetons`, ask: `On gagne ${count} étoiles, puis la récompense !`, body: [tokenBoard({ count }).element], labels: { plus: 'A attendu sa récompense ✅' } };
});

const a6 = coachGame('A.6', (rand) => {
  const [first, then, other] = rSample(rand, ACTIVITY_CARDS, 3);
  const board = h('div', { class: 'first-then' });
  const draw = (a, b) => board.replaceChildren(h('div', { class: 'ft-cell' }, h('span', { class: 'ft-title' }, 'D’abord'), bigCard(a[0], a[1])), h('div', { class: 'ft-arrow' }, h('span', { class: 'fleche-sens' }, '➜')), h('div', { class: 'ft-cell' }, h('span', { class: 'ft-title' }, 'Ensuite'), bigCard(b[0], b[1])));
  draw(first, then);
  const change = btn('🔄 Changement !', () => { draw(first, other); speak(`Changement : ensuite, ${other[1]}`); }, 'ghost');
  return { item: `${first[1]}>${other[1]}`, body: [board, change], labels: { plus: 'A accepté le changement ✅', minus: 'Opposition 🌱' } };
});

// 11.07 (réponse 2) : la phrase est pour l'enfant, donc dite à l'ouverture, une fois ; l'adulte la redit avec 🔊 quand l'erreur arrive.
const a7 = coachGame('A.7', () => ({ item: 'apres-erreur', ask: 'On se trompe, ce n’est pas grave. On recommence !', debut: 'Ce n’est pas grave.', uneFois: true, body: [bigCard('🙂', '')],
  expected: 'Après une erreur, l’enfant continue la tâche sans cri ni refus.', labels: { plus: 'A continué calmement ✅' } }));

// ---------- B : performance visuelle ----------
const sizedEmoji = (c, scale) => gameTile(c, { size: Math.round(146 * scale) });
const b7 = orderGame('B.7', (rand, p) => {
  const n = Math.min(5, 3 + Math.floor(p.level / 300));
  const c = rPick(rand, pool('B.7'));
  return { ask: 'Du plus petit au plus grand', item: c.id, steps: Array.from({ length: n }, (_, i) => ({ render: () => sizedEmoji(c, 0.3 + (0.7 * i) / (n - 1)) })) };
});

const b8 = choiceGame('B.8', (rand, p, pick) => {
  const patterns = p.level <= 150 ? ['ABAB'] : (p.level <= 500 ? ['ABAB', 'AABB'] : ['ABAB', 'AABB', 'ABC', 'ABBA']);
  const pattern = rPick(rand, patterns);
  const poolB8 = pool('B.8');
  // L S-06 : le symbole manquant vient du moteur ; on construit la suite autour de lui.
  const len = pattern === 'ABC' ? 8 : 7;
  const slotIdx = pattern.charCodeAt((len - 1) % pattern.length) - 65;
  const missing = pickSet(pick, rand, poolB8, (c) => c.id, 1).target;
  const othersPool = imagesUniques([missing, ...rShuffle(rand, poolB8.filter((c) => c !== missing))]).slice(1); // Lot AL (A11-28) : jamais deux fois le même dessin
  const symbols = [null, null, null];
  symbols[slotIdx] = missing;
  const fill = rShuffle(rand, othersPool);
  [0, 1, 2].filter((i) => i !== slotIdx).forEach((i, k) => { symbols[i] = fill[k] || missing; });
  // Si le vivier est minuscule, on réutilise le symbole disponible plutôt que de laisser un trou.
  const unit = [...pattern].map((ch) => symbols[ch.charCodeAt(0) - 65] || symbols[0]);
  const line = [...unit, ...unit, ...unit].slice(0, len);
  const want = choicesWant('B.8');
  const extraNeed = Math.max(0, want - 1 - (symbols.length - 1));
  const others = symbols.filter((s) => s !== missing)
    .concat(rSample(rand, othersPool.filter((c) => !symbols.includes(c)), extraNeed))
    .slice(0, want - 1);
  return { ask: 'Qu’est-ce qui vient après ?', item: missing.id, word: missing.fr,
    top: h('div', { class: 'pattern-row' }, line.slice(0, -1).map((c) => emojiTile(c)), h('span', { class: 'mystery' }, '❓')),
    choices: [missing, ...others].map((c) => ({ correct: c === missing, render: () => emojiTile(c) })) };
});

const b9 = () => trialLoop((next, ecrire) => {
  const p = P('B.9');
  const rand = nextTrialRandom('B.9');
  const k = Math.min(3, 1 + Math.floor(p.level / 250));
  // Jeu de mémoire (pas choiceBoard) : le nombre d'images du plateau reste borné à 6 comme avant.
  const all = imagesUniques(rShuffle(rand, pool('B.9', undefined, k + 2))).slice(0, k + Math.max(2, choicesN('B.9', 2, 6) - 1));
  const shown = all.slice(0, k);
  const stage = h('div', { class: 'stack' });
  const glass = hourglass(3, () => {
    if (!stage.isConnected) return; // Lot AL (A11-06) : jeu quitté pendant le sablier
    let found = 0; let errors = 0;
    const after = h('div', { class: 'row center' });
    // 11.07 (réponses 3 et 5) : les deux consignes sont dites. « لقى التصويرة » n'a pas de son : « قلب على نفس التصويرة » la remplace en attendant.
    const consigne = k > 1 ? (getActiveLang() === 'fr' ? `Retrouve les ${k} images` : exTx('Retrouve les images', getActiveLang()))
      : avecSon(exTx('Retrouve l’image', getActiveLang()), exTx('Cherche la même image', getActiveLang()));
    stage.replaceChildren(ecrire(consigne),
      h('div', { class: 'choices', style: { '--cols': 3 } }, rShuffle(rand, all).map((c) => h('button', { type: 'button', class: 'choice', onclick: (e) => {
        if (e.currentTarget.classList.contains('right') || found === k) return;
        if (!shown.includes(c)) { errors += 1; e.currentTarget.classList.add('faded'); return; }
        e.currentTarget.classList.add('right'); found += 1;
        if (found === k) { playClap(); rateFromOutcome('B.9', outcomeFromErrors(errors), { item: `${k}`, meta: { level: p.level, stage: p.stage, game: 'memoire' } }); after.replaceChildren(nextBtn(next)); }
      } }, emojiTile(c)))), after);
  });
  stage.append(ecrire(exTx('Regarde bien…', getActiveLang())), h('div', { class: 'pattern-row' }, shown.map((c) => emojiTile(c))), glass.element);
  setTimeout(() => glass.run(), 50);
  return stage;
});

const b10 = choiceGame('B.10', (rand, p, pick) => {
  // Lot AL (A12-12) : deux familles qui se mélangent (légumes et plats, ferme et animaux sauvages) donnaient deux intrus, ou aucun.
  const larges = (list) => list.filter((g) => g.items.length >= 5 && !g.id.startsWith('tag-'));
  const groups = larges(groupesVisibles(GROUPS)).length >= 2 ? larges(groupesVisibles(GROUPS)) : larges(GROUPS);
  // 11.07 (réponse 37) : le moteur choisit parmi toutes les questions possibles (« groupe/intrus », comme l'item enregistré), pas dans un groupe
  // tiré au hasard : les 12 mêmes reviennent, et un intrus raté revient toujours (A10-09).
  const questions = groups.flatMap((g) => {
    const autres = groups.filter((x) => x !== g); const loin = autres.filter((x) => !groupesCousins(g, x));
    return [...new Set((loin.length ? loin : autres).flatMap((x) => x.items))].filter((c) => !g.items.includes(c)).map((c) => ({ g, c, id: `${g.id}/${c.id}` }));
  });
  const vise = pick(questions.map((x) => x.id), () => rPick(rand, questions).id).id;
  const { g: g1, c: odd } = questions.find((x) => x.id === vise) || rPick(rand, questions);
  // « lune, fusée, coccinelle » : la fusée et la lune vont aussi ensemble (dans le ciel), la coccinelle serait l'intrus.
  const ensemble = (c) => GROUPS.some((g) => g.items.includes(c) && g.items.includes(odd));
  const same = rSample(rand, g1.items.filter((c) => !memeImage(c, odd) && !ensemble(c)), choicesWant('B.10') - 1);
  // Lot AE : à deux images, il n'y a pas d'intrus ; il en faut au moins trois, même au niveau 1.
  return { ask: 'Trouve l’intrus', count: Math.max(3, getGameChoiceCount('B.10')), item: `${g1.id}/${odd.id}`, word: odd.fr,
    choices: [odd, ...same].map((c) => ({ correct: c === odd, render: () => pic(c, 'picto', false) })) }; // une photo de famille parmi des dessins ferait un faux intrus
});

const NATURAL = [[['🥚', 'œuf'], ['🐣', 'poussin'], ['🐔', 'poule']], [['🌱', 'graine'], ['🌿', 'jeune plante'], ['🌻', 'fleur']], [['🥣', 'préparer'], ['🍰', 'gâteau'], ['😋', 'manger']], [['😴', 'dormir'], ['⏰', 'réveil'], ['🥐', 'petit-déjeuner']], [['🍎', 'pomme entière'], ['🔪', 'couper'], ['🍽️', 'manger']]];
const b11 = orderGame('B.11', (rand, p) => {
  const routines = Object.entries(SEQUENCES).filter(([id, s]) => id !== 'Y.1' && s.length >= 3).map(([, s]) => s); // Lot AL (A12-26) : le parcours de motricité n'a ni avant ni après
  const steps = p.level <= 150 || rand() < 0.4 ? rPick(rand, NATURAL) : rPick(rand, routines).slice(0, Math.min(4, 3 + Math.floor(p.level / 400)));
  return { ask: 'Remets dans l’ordre : avant, pendant, après', item: steps.map((s) => s[1]).join('>'), steps: steps.map(([emoji, label]) => ({ emoji, label })) };
});

const MATRIX_SHAPES = [['●', 'rond'], ['▲', 'triangle'], ['■', 'carré'], ['★', 'étoile']];
const MATRIX_COLORS = [['#E57373', 'rouge'], ['#64B5F6', 'bleu'], ['#FFD54F', 'jaune'], ['#81C784', 'vert']];
// Lot AL (A12-20) : « étoile bleue », « la grande étoile verte ». Les autres langues traduisent la consigne d'avant : rien n'y change.
const AU_FEMININ = { vert: 'verte', bleu: 'bleue', grand: 'grande', petit: 'petite' };
const feminin = (forme) => forme === 'étoile' && getActiveLang() === 'fr';
const accorde = (mot, forme) => (feminin(forme) && AU_FEMININ[mot]) || mot;
const shapeTile = ([glyph], [color]) => h('span', { class: 'shape-tile', style: { color } }, glyph);
const b12 = choiceGame('B.12', (rand, p, pick) => {
  const n = p.level <= 300 ? 2 : 3;
  // L S-06 : le moteur choisit la case manquante (clé « forme-couleur ») ; la grille se construit autour.
  const combos = MATRIX_SHAPES.flatMap((s) => MATRIX_COLORS.map((col) => ({ s, col, id: `${s[1]}-${col[1]}` })));
  const answer = pickSet(pick, rand, combos, (x) => x.id, 1).target;
  const shapes = rSample(rand, MATRIX_SHAPES, n);
  const colors = rSample(rand, MATRIX_COLORS, n);
  if (!shapes.includes(answer.s)) shapes[rInt(rand, 0, n - 1)] = answer.s;
  if (!colors.includes(answer.col)) colors[rInt(rand, 0, n - 1)] = answer.col;
  const r = shapes.indexOf(answer.s); const c = colors.indexOf(answer.col);
  const grid = h('div', { class: 'matrix-grid', style: { '--n': n } }, shapes.flatMap((s, i) => colors.map((col, j) => (i === r && j === c ? h('span', { class: 'mystery' }, '❓') : shapeTile(s, col)))));
  const wrong = rShuffle(rand, combos.filter((x) => x !== answer)).slice(0, choicesWant('B.12') - 1);
  return { ask: 'Qu’est-ce qui manque ?', item: answer.id, word: DR.formeDarija(answer.s[1], answer.col[1], '', false, AR.inArabic() ? AR.shapeWords(answer.s[1], answer.col[1]) : `${answer.s[1]} ${accorde(answer.col[1], answer.s[1])}`), top: grid,
    choices: [answer, ...wrong].map(({ s, col }) => ({ correct: s === answer.s && col === answer.col, render: () => shapeTile(s, col) })) };
});

const b13 = choiceGame('B.13', (rand, p, pick) => {
  const allB13 = pool('B.13', (c) => !['formes', 'lieux', 'corps'].includes(c.cat));
  const { target, set } = pickSet(pick, rand, allB13, (c) => c.id, choicesWant('B.13'));
  const shadow = h('div', { class: 'big-card model-card silhouette' }, gameTile(target, { size: 150 })); // Lot AE : l'image seule ; avant, son fond coloré donnait un carré tout noir
  return { ask: 'À qui est cette ombre ?', item: target.id, word: target.fr, top: shadow, choices: set.map((c) => ({ correct: c === target, render: () => emojiTile(c) })) };
});

const b14 = (ctx) => {
  let ouvert = true;
  ctx?.onCleanup?.(() => { ouvert = false; });
  const area = h('div', { class: 'puzzle-area no-guide' });
  const result = h('div', { class: 'stack' });
  const start = () => {
    if (!ouvert) return;
    result.replaceChildren();
    const p = P('B.14');
    const c = rPick(nextTrialRandom('B.14'), pool('B.14', (x) => ['ferme', 'sauvages', 'vehicules', 'fruits'].includes(x.cat)));
    buildPuzzle(area, c, p.level <= 300 ? 9 : 12, () => { speak(c.fr); speak('Bravo, le puzzle est fini !'); // Lot AF : avant, aucun son
      result.replaceChildren(praise(exPraise('Puzzle terminé !', getActiveLang(), { stage: p.stage })),
        seulOuAide((helped) => rateFromOutcome('B.14', { erred: false, helped, prompt: 'physique' }, { item: c.id, meta: { game: 'puzzle' } }), start)); // Lot AL (A12-08)
    });
  };
  requestAnimationFrame(start);
  return h('div', { class: 'stack' }, area, result);
};

// ---------- C : langage réceptif ----------
const TINTS = [['rose', 0], ['vert', 1]];
const tintedEmoji = (c, scale, variant) => gameTile(c, { size: Math.round(130 * scale), bg: ['#FDE7EF', '#E3F4EF'][variant] });
const c5 = choiceGame('C.5', (rand, p, pick) => {
  const c = rPick(rand, pool('C.5', (x) => !['formes', 'lieux'].includes(x.cat) && !/^petit/.test(x.fr)));
  const two = p.level > 300;
  // C.5 : 2 tailles, puis 2 tailles × 2 fonds au-delà du niveau 300, donc 2 puis 4 images au plus.
  const sizes = [['grand', 1], ['petit', 0.45]];
  const options = two ? sizes.flatMap(([s, k]) => TINTS.map(([t, v]) => ({ s, k, t, v }))) : sizes.map(([s, k]) => ({ s, k, t: '', v: 0 }));
  // L S-06 : le moteur choisit l'image-cible (taille + fond, clé identique à l'item enregistré).
  const optId = (o) => `${o.s}${o.t}`;
  const target = pickSet(pick, rand, options, optId, 1).target;
  const ask = `Montre ${leGrand(target.s, c)}${two ? ` sur fond ${target.t}` : ''}`;
  return { ask, word: c.fr, item: optId(target), choices: rShuffle(rand, options).map((o) => ({ correct: o === target, render: () => tintedEmoji(c, o.k, o.v) })) };
});

const PREPS = ['sur', 'sous', 'dans', 'devant', 'derrière'];
function prepScene(emoji, prep) {
  const box = '<rect x="50" y="95" width="100" height="70" rx="10" fill="#C8A26B" stroke="#8D6E63" stroke-width="4"/>';
  const obj = (x, y, s = 60) => drawMark(emoji, x, y, s);
  const svg = {
    sur: box + obj(100, 65),
    sous: `<g transform="translate(0,-76)">${box}</g>` + obj(100, 130, 60), // 11.07 (réponse 14) : la même boîte, posée sur l'objet (avant : une table)
    dans: '<rect x="50" y="95" width="100" height="70" rx="10" fill="#E6CFA8" stroke="#8D6E63" stroke-width="4"/>' + obj(100, 118, 46) + '<rect x="50" y="135" width="100" height="30" rx="6" fill="#C8A26B"/>',
    devant: box + obj(100, 160, 64),
    derrière: obj(150, 85, 56) + box,
  }[prep];
  const el = h('span', { class: 'visual concept-visual' });
  el.append(gameSvg(`<svg viewBox="0 0 200 200"><rect width="200" height="200" rx="30" fill="#F3F7F6"/>${svg}</svg>`));
  return el;
}
// 11.07 (réponse 14) : le mot dit après la réussite est celui de la question. « وسط », « قدام » et « مور » seuls ont leur son depuis le
// 10e passage ; s'il manquait, « وسط الصندوق », accepté par Aziz aussi, le dirait.
const MOTS_PLACE = { dr: { dans: 'وسط', devant: 'قدام', derrière: 'مور' }, ar: { dans: 'داخل' } };
const motPlace = (prep) => {
  const mot = MOTS_PLACE[getActiveLang()]?.[prep];
  return (mot && [mot, `${mot} الصندوق`].find((x) => aSaVoix(x))) || prep;
};
const c6 = choiceGame('C.6', (rand, p, pick) => {
  const c = rPick(rand, pool('C.6', (x) => ['ferme', 'jouets', 'fruits'].includes(x.cat)));
  const preps = PREPS.slice(0, p.level <= 150 ? 3 : 5);
  // L S-06 : le moteur choisit la préposition-cible.
  const target = pickSet(pick, rand, preps, (x) => x, 1).target;
  // C.6 : 5 prépositions au plus (3 avant le niveau 151), donc 5 images au plus.
  const want = Math.min(preps.length, choicesWant('C.6'));
  const shown = [target, ...rSample(rand, preps.filter((x) => x !== target), want - 1)];
  return { ask: `Montre : ${leMot(c)} ${target} la boîte`, item: target, word: motPlace(target), choices: shown.map((x) => ({ correct: x === target, render: () => prepScene(c, x) })) };
});

// Lot AL (A12-11) : « ce qui n'est pas à manger » ne doit jamais attendre une cerise. Les familles proches sont écartées avec le groupe.
const FAMILLES_PROCHES = {
  repas: ['fruits', 'legumes', 'tag-boisson'], fruits: ['repas'], legumes: ['repas'], 'tag-boisson': ['repas'], maison: ['cuisine', 'hygiene', 'tag-meuble'],
  cuisine: ['maison', 'tag-meuble'], hygiene: ['maison'], 'tag-meuble': ['maison', 'cuisine'], nature: ['ferme', 'sauvages', 'fruits', 'legumes', 'tag-insecte', 'tag-marin', 'tag-ciel'],
  'tag-ciel': ['tag-insecte', 'nature'], 'tag-insecte': ['nature'], 'tag-marin': ['sauvages', 'ferme'], sauvages: ['ferme', 'tag-marin', 'tag-insecte'], ferme: ['sauvages', 'tag-marin'],
};
const procheDe = (g, c) => (FAMILLES_PROCHES[g.id] || []).some((id) => GROUPS.find((x) => x.id === id)?.items.includes(c));
const c7 = choiceGame('C.7', (rand, p, pick) => {
  const want = choicesWant('C.7');
  // L S-06 : le moteur choisit le groupe-cible (item enregistré = identifiant du groupe).
  const taille = Math.max(5, want - 1);
  const eligible = groupesVisibles(GROUPS, taille, 1).filter((x) => x.items.length >= taille);
  const g = pickSet(pick, rand, eligible, (x) => x.id, 1).target;
  const odd = rPick(rand, visibles(CATALOG.filter((c) => !g.items.includes(c) && !procheDe(g, c) && c.cat !== 'formes')));
  const same = rSample(rand, g.items, want - 1);
  return { ask: `Montre celui qui ${horsGroupe(g)}`, item: g.id, word: odd.fr, choices: [odd, ...same].map((c) => ({ correct: c === odd, render: () => pic(c) })) };
});

const c8 = () => trialLoop((next) => {
  const p = P('C.8');
  const rand = nextTrialRandom('C.8');
  const objects = imagesUniques(rShuffle(rand, pool('C.8', (c) => !['lieux', 'formes'].includes(c.cat), 4))).slice(0, p.level <= 300 ? 4 : 6);
  const targets = rSample(rand, objects, 3);
  const ask = exTx(`Touche « ${targets[0].fr} », puis « ${targets[1].fr} », puis « ${targets[2].fr} »`, getActiveLang());
  const order = [];
  const after = h('div', { class: 'stack' });
  direBientot(ask);
  return h('div', { class: 'stack' }, askLine(ask), h('div', { class: 'choices', style: { '--cols': 3 } }, objects.map((o) => h('button', { type: 'button', class: 'choice', onclick: (e) => {
    if (order.length >= 3 || order.includes(o)) return; // Lot AL (A12-04) : la même image touchée deux fois n'est pas un deuxième choix
    order.push(o); e.currentTarget.classList.add('picked'); e.currentTarget.dataset.order = String(order.length);
    if (order.length < 3) return;
    const ok = targets.every((t, i) => order[i] === t);
    rateFromOutcome('C.8', outcomeFromErrors(ok ? 0 : 1), { item: targets.map((t) => t.id).join('>'), meta: { level: p.level, stage: p.stage } });
    if (ok) playClap();
    after.replaceChildren(ok ? praise('Bravo !') : h('p', { class: 'note' }, 'On réessaie ensemble.'), ok ? nextBtn(next) : retryBtn(next));
  } }, pic(o)))), after);
});

const c9 = choiceGame('C.9', (rand, p, pick) => {
  // L S-06 : le moteur choisit le verbe-cible, parmi ceux qui ont leur enregistrement en darija (Lot AK).
  const { target: verb, set } = pickSet(pick, rand, DR.verbesPrets(VERBS).filter((v) => aSaVoix(exTx(`Qui ${AR.verbLabel(v)} ?`, getActiveLang()))), (v) => v.id, choicesWant('C.9'));
  return { ask: `Qui ${AR.verbLabel(verb)} ?`, item: verb.id, word: aSaVoix(AR.verbLabel(verb)) ? AR.verbLabel(verb) : null, // un verbe sans son n'est pas répété après le bravo
    choices: set.map((v) => ({ correct: v === verb, render: () => emojiTile(v.emoji) })) };
});

const PRONOUNS = [['il', '👦'], ['elle', '👧'], ['ils', '👦👦'], ['elles', '👧👧']];
const AUDIBLES = ['boit', 'dort', 'lit', 'écrit'];
const c10 = choiceGame('C.10', (rand, p, pick) => {
  // Lot AL (A12-02) : « il mange » et « ils mangent » se disent pareil. Seulement des verbes où l'enfant entend la différence.
  const verb = rPick(rand, VERBS.filter((v) => AUDIBLES.includes(v.fr))); const vAr = AR.inArabic() ? rPick(rand, AR.PRONOUN_VERBS_AR) : null;
  const darija = DR.pronomsVerbes(); // 11.19 : « ils » et « elles » se disent pareil en darija : trois images au plus
  const pronoms = darija ? PRONOUNS.filter(([p0]) => darija[p0]) : PRONOUNS;
  // C.10 : 4 pronoms seulement, donc 4 images au plus.
  // L S-06 : le moteur choisit le pronom-cible.
  const { target, set } = pickSet(pick, rand, pronoms, (x) => x[0], Math.min(pronoms.length, choicesWant('C.10')));
  const dr = darija ? rPick(rand, darija[target[0]]) : null;
  const tile = ([, who]) => h('span', { class: 'pronoun-tile' }, who, h('small', {}, dr ? dr.image : vAr ? vAr[0] : verb.emoji));
  const phrase = dr ? DR.ecritEnDarija(dr.paire) : vAr ? `${AR.PRONOUNS_AR[target[0]]} ${vAr[1 + PRONOUNS.indexOf(target)]}` : pronounVerb(target[0], verb.fr);
  return { ask: `Montre : ${phrase}`, item: target[0], word: phrase, choices: set.map((x) => ({ correct: x === target, render: () => tile(x) })) };
});

// ---------- D, E : imitation ----------
const d4 = coachGame('D.4', (rand) => {
  const seq = rSample(rand, GESTURE_SEQUENCE, 4);
  return { item: seq.map((g) => g.id).join('>'), ask: 'Regarde, puis fais pareil', body: showSequence(seq.map((g) => [g.emoji, g.fr])), labels: { plus: 'Les 4 gestes dans l’ordre ✅' } };
});
const FACES = ['content', 'triste', 'colere', 'peur'];
const d5 = coachGame('D.5', (rand) => {
  const id = rPick(rand, FACES); // tiré une seule fois : avant, il changeait à chaque comparaison et le jeu pouvait planter
  const e = EMOTIONS.find((x) => x.id === id);
  return { item: e.id, ask: `Fais comme moi : ${e.fr}`, body: [h('div', { class: 'big-card' }, renderVisual({ vkey: e.vkey, label: e.fr }))], labels: { plus: 'Expression imitée ✅' } };
});
const d6 = coachGame('D.6', (rand, p, tour) => {
  const pair = rSample(rand, OBJECT_ACTIONS, 2);
  const [row, show] = showSequence(pair);
  // Lot AL (A12-25) : « ▶ Montrer » remontre vraiment les deux actions, et « À toi ! » n'est plus dit après la sortie.
  let annuler = () => {};
  tour.surSortie(() => annuler());
  const hide = btn('⏳ Cacher et attendre 5 s', () => { row.style.visibility = 'hidden'; annuler(); annuler = direBientot('À toi !', {}, 5000); }, 'ghost');
  show.addEventListener('click', () => { annuler(); row.style.visibility = ''; });
  return { item: pair.map((a) => a[1]).join('>'), ask: 'Regarde ce que je fais avec les objets', body: [row, show, hide], labels: { plus: 'Les 2 actions, plus tard ✅' } };
});
// 11.07 (réponse 37) : 12 mots à la fois ; ici un mot est appris quand il remplit son but (8 fois sur 10), pas après 3 réussites.
const motAcquis = (t) => t.acquired && t.aloneTotal >= 8 && t.presentations >= 10;
// 11.07 (réponse 38) : les mots longs se choisissent à l'oreille (3 ou 4 syllabes dites) : « ba-na-ne » a trois morceaux mais reste un mot court.
const longWords = () => visibles((AR.inArabic() ? AR.LONG_WORDS_AR : CATALOG).filter((c) => { const n = AR.inArabic() ? c.syllables.length : syllabesEntendues(c.fr); return !c.fr.includes(' ') && n >= 3 && n <= 4; }));
const e4 = coachGame('E.4', (rand, p, tour) => {
  const mots = longWords();
  const vise = viserDansGroupe('E.4', mots.map((x) => x.id), rand, { apprise: motAcquis });
  const w = mots.find((x) => x.id === vise) || rPick(rand, mots);
  const pills = h('div', { class: 'syllables' }, emojiTile(w), w.syllables.map((s) => h('span', { class: 'pill', translate: 'no' }, syllabeEcran(s)))); // Lot AL (A12-18) : l'image du mot, pas celle d'un autre mot au même emoji
  const model = btn('🔊 Écouter', async () => { for (let i = 0; i < w.syllables.length; i += 1) if (await speak(syllabeDite(w.syllables, i), { rate: 0.7 }) === COUPE) return; speak(w.fr); }, 'primary');
  const status = h('span', { class: 'note' });
  const autoMic = canRecognizeSpeech() ? btn('🎙️ Parler (auto)', async () => {
    if (autoMic.disabled || !tour.actif()) return;
    autoMic.disabled = true; tour.adulteNote = false; status.textContent = 'J’écoute…';
    const res = await recognizeSpeech({ expected: w.fr, lang: 'fr', surDepart: tour.surSortie });
    if (!tour.actif()) return; // Lot AL (A12-17) : jeu quitté, ou mot déjà noté par l'adulte pendant l'écoute
    autoMic.disabled = false;
    if (tour.adulteNote) { status.textContent = ''; return; }
    if (res.match) {
      autoMic.disabled = true;
      playClap(); speak(w.fr); speak('Bravo !'); status.textContent = `Entendu : « ${res.transcript} » ✅`;
      tour.dejaNote(rateFromOutcome('E.4', { erred: false, helped: false }, { item: w.id, meta: { autoSpeech: res.transcript, micro: true } }));
    } else status.replaceChildren(h('span', { class: 'rating-adult' }, res.transcript ? `Entendu : « ${res.transcript} » (à valider par l’adulte)` : 'Pas bien entendu — réessaie ou notez ci-dessous.')); // l'enfant voit seulement que l'écoute est finie
  }, 'ghost') : null;
  return { item: w.id, body: [pills, h('div', { class: 'row center' }, model, autoMic), status, autoMic ? h('p', { class: 'note rating-adult' }, SPEECH_CLOUD_NOTE) : null], labels: { plus: 'Répété clairement ✅', prompt: 'Approximatif 👉' } };
});
const e5 = coachGame('E.5', (rand, p) => {
  const ph = { ...rPick(rand, visibles(LONG_PHRASES())) };
  if (AR.inArabic()) ph.words = AR.longPhraseWords(ph.id.split('-')[0], arabicText(ph.words[4]));
  // Lot AL (A12-19) : en français, la phrase garde son « Je » à tous les niveaux. En arabe, le verbe porte déjà la personne :
  // « بغيت ناكل » est une phrase juste sans « أنا », donc plus courte aux premiers niveaux.
  const words = p.level <= 300 && AR.inArabic() ? ph.words.slice(1) : ph.words;
  return { item: ph.id, body: [...showSequence(words.map((w, i) => [i === words.length - 1 ? ph : '', w]))], labels: { plus: 'Phrase répétée ✅' } };
});
// 11.07 (réponse 6) : l'exemple « voix douce » et l'exemple « voix forte » sont deux vrais sons, l'un dit doucement, l'autre dit fort, sans
// toucher au volume. En darija, les deux sont là : « صوت خافت. صباح الخير! » et « صوت قوي. صباح الخير! ». En français, « Voix douce. Bonjour ! » et
// « Voix forte. Bonjour ! » sont attendus. Tant qu'il en manque un, les deux exemples restent dits comme avant.
const exemple = (text) => `${text}. Bonjour !`;
const PAIRE = ['Voix douce', 'Voix forte'];
const direExemple = (text, opts) => {
  const lang = getActiveLang();
  const dit = (x) => (lang === 'dr' ? arabicText(exemple(x), lang) : exemple(x));
  const sons = ['fr', 'dr'].includes(lang) ? PAIRE.filter((x) => defaultVoiceUrl({ ar: dit(x), fr: dit(x) }, lang)) : [];
  // Un seul des deux sons est arrivé : la phrase est dite en deux morceaux, donc avec les sons d'avant.
  const morceaux = sons.length === 1 && sons[0] === text ? dit(text).replace('. ', '.\n').split('\n') : [exemple(text)];
  morceaux.forEach((x) => speak(x, opts));
};
const e6 = coachGame('E.6', (rand) => {
  const [emoji, text, opts] = rPick(rand, VOICES);
  return { item: text, body: [bigCard(emoji, text), btn('🔊 Exemple', () => direExemple(text, opts), 'primary')], ask: AR.inArabic() ? `${getActiveLang() === 'dr' ? 'ڭول' : 'نقول'} «صباح الخير» ب${arabicText(text)}` : `Dis « Bonjour » avec une ${text.toLowerCase()}`, labels: { plus: 'Voix adaptée ✅' } };
});

// ---------- F : demandes ----------
const f4 = coachGame('F.4', (rand) => {
  const c = rPick(rand, pool('F.4', (x) => ['repas', 'fruits', 'jouets'].includes(x.cat)));
  return { item: c.id, body: showSequence([['🙋', 'Je veux'], [c, unMot(c)], ['🙏', 's’il te plaît']]), expected: `« Je veux ${unMot(c)}, s’il te plaît »`, labels: { plus: 'Demande complète ✅' } };
});
const f5 = coachGame('F.5', (rand) => {
  const [emoji, text] = rPick(rand, OBSTACLES);
  return { item: text, body: [bigCard(emoji, text), h('button', { type: 'button', class: 'big-card social-card', onclick: () => speak('Aide-moi, s’il te plaît') }, h('span', { class: 'emoji' }, '🤝'), h('span', { class: 'label' }, 'Aide-moi'))], labels: { plus: 'A demandé de l’aide ✅' } };
});
const f6 = coachGame('F.6', (rand) => {
  const c = rPick(rand, pool('F.6', (x) => ['legumes', 'repas'].includes(x.cat)));
  return { item: c.id, ask: `Tu veux ${unMot(c)} ?`, body: [bigCard(c.emoji, c.fr), h('div', { class: 'row center' },
    btn('🙅 Non merci', () => speak('Non merci'), 'rate-minus'), btn('⏳ Attends', () => speak('Attends'), 'rate-prompt'))], labels: { plus: 'Refus poli ou « Attends » ✅' } };
});
const f7 = coachGame('F.7', (rand) => {
  const c = rPick(rand, pool('F.7'));
  const box = h('button', { type: 'button', class: 'big-card mystery-box' }, h('span', { class: 'emoji' }, '🎁'));
  box.onclick = () => { box.replaceChildren(pic(c, 'best'), h('span', { class: 'label' }, c.fr)); speak(`C’est ${unMot(c)}`); };
  return { item: c.id, body: [box, btn('❓ C’est quoi ?', () => speak('C’est quoi ?'), 'primary')], expected: 'L’enfant demande « C’est quoi ? » avant qu’on ouvre le cadeau.', labels: { plus: 'A posé la question ✅' } };
});

// ---------- G, H : dénomination et intraverbal ----------
const g4 = coachGame('G.4', (rand, p, tour) => {
  const c = tour.viser(pool('G.4', (x) => x.color && !['formes', 'corps'].includes(x.cat)), (x) => x.id);
  return { item: c.id, body: [h('div', { class: 'big-card' }, pic(c, 'best'))], expected: AR.inArabic() ? `${arabicText(c.fr)} + ${arabicText(c.color)}` : `« ${c.fr} » + « ${c.color} »`, labels: { plus: 'Nom + couleur ✅' } };
});
const g5 = coachGame('G.5', (rand) => { const [emoji, name, parts] = rPick(rand, visibles(PARTS, (x) => x[1])); return { item: name, body: [bigCard(emoji, name)], ask: `Montre et dis les parties : ${name}`, expected: parts, labels: { plus: 'Parties nommées ✅' } }; });
const g6 = coachGame('G.6', (rand) => {
  const g = rPick(rand, groupesVisibles(GROUPS, 4, 1).filter((x) => x.items.length >= 4));
  return { item: g.id, ask: 'Comment on appelle tout ça ?', body: [h('div', { class: 'choices', style: { '--cols': 4 } }, rSample(rand, g.items, 4).map((c) => h('div', { class: 'choice' }, pic(c))))], expected: g.label, labels: { plus: 'Catégorie dite ✅' } };
});
const g7 = coachGame('G.7', (rand) => {
  if (DR.enDarija()) { const x = rPick(rand, DR.G7_DR); const papa = rand() < 0.5; const said = DR.ecritEnDarija(papa ? x.papa : x.maman); return { item: said, body: [h('div', { class: 'pattern-row big' }, h('span', {}, papa ? '👨' : '👩'), h('span', {}, x.image))], ask: 'Qu’est-ce qui se passe ?', expected: `«${said}»`, labels: { plus: 'Qui + fait + quoi ✅' } }; }
  if (AR.inArabic()) { const [em, him, her] = rPick(rand, AR.G7_AR); const dad = rand() < 0.5; const said = dad ? `بابا ${him}` : `ماما ${her}`; return { item: said, body: [h('div', { class: 'pattern-row big' }, h('span', {}, dad ? '👨' : '👩'), h('span', {}, em))], ask: 'Qu’est-ce qui se passe ?', expected: `«${said}»`, labels: { plus: 'Qui + fait + quoi ✅' } }; }
  // Lot AL (A12-31) : le rôle est noté, jamais le prénom. A14-83 : « Mon frère ou ma sœur lance le ballon ».
  const [role, face, who] = rPick(rand, [['papa', '👨', 'Papa'], ['maman', '👩', 'Maman'], ['soeur', '👧', enTete(midSister())], ['enfant', '🧒', firstName()]]);
  const [verb, emoji, obj] = rPick(rand, G7_ACTIONS);
  return { item: `${role}-${verb}`, body: [h('div', { class: 'pattern-row big' }, h('span', {}, face), h('span', {}, emoji))], ask: 'Qu’est-ce qui se passe ?', expected: `« ${who} ${verb} ${obj} »`, labels: { plus: 'Qui + fait + quoi ✅' } };
});
const whGame = (goalId, list) => choiceGame(goalId, (rand, p, pick) => {
  // L S-06 : le moteur choisit la réponse-cible (item enregistré = libellé de la réponse).
  const questions = visibles(list, (x) => x[2], 2); // R3-05 : « Qui fait le pain ? » revenait avec « boulanger » masqué (A12-10)
  const { target: first, set } = pickSet(pick, rand, questions, (x) => x[2], Math.min(questions.length, choicesWant(goalId)));
  return { ask: first[0], item: first[2], choices: set.map(([, emoji, label]) => ({ correct: label === first[2], label, render: () => emojiTile({ emoji, fr: label }) })) };
});
const h6 = coachGame('H.6', (rand) => {
  const g = rPick(rand, groupesVisibles(GROUPS.filter((x) => !x.id.startsWith('tag')), 6, 1).filter((x) => x.items.length >= 6));
  const slots = h('div', { class: 'pattern-row' }, [0, 1, 2].map(() => {
    const b = h('button', { type: 'button', class: 'choice slot-btn' }, h('span', { class: 'mystery' }, '❓'));
    b.onclick = () => { b.replaceChildren(h('span', { class: 'emoji' }, '⭐')); playClap(); };
    return b;
  }));
  return { item: g.id, ask: `Dis-moi 3 mots : ${g.label.toLowerCase()}`, body: [slots, h('p', { class: 'note rating-adult' }, 'Touchez une case à chaque mot dit.')], expected: rSample(rand, g.items, 6).map((c) => c.fr).join(', '), labels: { plus: '3 mots cités ✅' } };
});
const h7 = choiceGame('H.7', (rand, p, pick) => {
  // L S-06 : le moteur choisit le mot-cible (premier mot de la paire, comme item enregistré).
  const { target: first, set } = pickSet(pick, rand, OPPOSITES, (x) => x[1], Math.min(OPPOSITES.length, choicesWant('H.7')));
  const [e, w, oe, ow] = first;
  return { ask: `Le contraire de « ${w} », c’est…`, item: w, top: bigCard(e, w), choices: [{ correct: true, label: ow, render: () => emojiTile({ emoji: oe, fr: ow }) }, ...set.slice(1).map(([, , xe, xw]) => ({ correct: false, label: xw, render: () => emojiTile({ emoji: xe, fr: xw }) }))] };
});

// ---------- K, L, M, N, P ----------
const k2 = coachGame('K.2', (rand) => {
  const name = rPick(rand, Object.keys(PLAYS)); const ask = PLAYS_ASK[name] || `On joue : ${name}`;
  const attend = PHRASES_SANS_SON.has(ask) && AR.inArabic(); // contenu-niveaux.js : écrite, pas encore dite en darija ni en arabe
  return { item: name, ask, dit: attend ? `On joue : ${name}` : ask, body: suiteRejouable(PLAYS[name]), labels: { plus: 'Toutes les étapes, sans aide ✅' } };
});
function memoryGame(rand, pairs) {
  const deck = rShuffle(rand, pairs.flatMap((c) => [c, c]));
  let open = [];
  let found = 0;
  const out = h('div');
  const grid = h('div', { class: 'choices memory', style: { '--cols': 4 } }, deck.map((c) => {
    const card = h('button', { type: 'button', class: 'choice memory-card', dataset: { id: c.id } }, h('span', { class: 'emoji' }, '❔'));
    card.onclick = () => {
      if (open.length === 2 || card.classList.contains('right') || open.includes(card)) return;
      card.replaceChildren(emojiTile(c)); // Lot AL (A12-13) : l'image du mot, pas seulement son emoji
      open.push(card);
      if (open.length < 2) return;
      const [a, b] = open;
      if (a.dataset.id === b.dataset.id) {
        a.classList.add('right'); b.classList.add('right'); open = []; found += 1;
        if (found === pairs.length) { playClap(); out.replaceChildren(praise('Bravo, tout est trouvé !')); }
        return;
      }
      setTimeout(() => { [a, b].forEach((x) => x.replaceChildren(h('span', { class: 'emoji' }, '❔'))); open = []; }, 1100);
    };
    return card;
  }));
  return [grid, out];
}
const k3 = coachGame('K.3', (rand, p) => ({ item: 'memory', ask: 'Memory : chacun son tour !', body: memoryGame(rand, imagesUniques(rShuffle(rand, pool('K.3', (c) => c.emoji))).slice(0, Math.min(8, 3 + Math.floor(p.level / 150)))), labels: { plus: 'A respecté les règles et les tours ✅' } }));
const l4 = choiceGame('L.4', (rand, p, pick) => {
  // L S-06 : le moteur choisit la situation-cible (item enregistré).
  const s = pickSet(pick, rand, SITUATIONS, (x) => x.id, 1).target;
  const who = rPick(rand, [midSister(), 'Papa', 'Maman']);
  const target = EMOTIONS.find((e) => e.id === s.emotion) || rPick(rand, EMOTIONS);
  const others = rSample(rand, EMOTIONS.filter((e) => e !== target), Math.min(EMOTIONS.length, choicesWant('L.4')) - 1);
  // Lot AE : la phrase parle de la même personne que la question, sans accord au féminin.
  const said = s.who.replace('{who}', who).replace('{of}', dePersonne(who));
  const avant = AR.inArabic() ? `${AR.SITUATIONS_AR[s.id] || arabicText(said)}. ما هو الشعور؟` : `${enTete(said)}. Comment se sent ${who} ?`;
  const ask = DR.ouClassique(DR.SITUATIONS_DR[s.id]?.map((t, k) => `${t}. ${DR.SENTIMENT_DR[k]}`), avant); // 11.19 : toute la phrase en darija, ou rien
  return { ask, item: s.id, top: bigCard(s.scene, ''), choices: [target, ...others].map((e) => ({ correct: e === target, label: e.fr, render: () => renderVisual({ vkey: e.vkey }, { button: false }) })) };
});
const l5 = coachGame('L.5', (rand) => {
  const partner = rPick(rand, people());
  let n = 0;
  const dots = h('div', { class: 'exchanges' });
  const draw = () => dots.replaceChildren(...[1, 2, 3, 4, 5].map((i) => h('span', { class: `dot${i <= n ? ' on' : ''}` }, String(i))));
  draw();
  return { item: partner.id, ask: `On partage avec ${personne(partner)}, chacun son tour`, body: [dots, btn('🔄 Un échange de plus', () => { n = Math.min(5, n + 1); draw(); if (n === 5) speak('Bravo, cinq échanges !'); else speak(String(n), { garder: true }); }, 'primary')], labels: { plus: '5 échanges réussis ✅' } };
});
const l6 = coachGame('L.6', (rand) => {
  const questions = AR.inArabic() ? AR.ASKS_AR : [`${enTete(midSister())} demande : « Tu veux jouer ? »`, 'Papa demande : « Tu as faim ? »', 'Maman demande : « Tu veux de l’eau ? »', `${enTete(midSister())} demande : « C’est quoi ton jouet ? »`, 'Papa demande : « Tu veux te reposer ? »', 'Maman demande : « On va dehors ? »'];
  const i = rPick(rand, DR.demandesPretes()); // Lot AL (A12-31) : le numéro de la question est noté, pas sa phrase avec un prénom
  return { item: `question-${i + 1}`, ask: DR.ouClassique(DR.DEMANDES_DR[i], questions[i]), body: [h('div', { class: 'row center' }, btn('👍 Oui', () => speak('Oui'), 'rate-plus'), btn('👎 Non', () => speak('Non'), 'rate-minus'))], labels: { plus: 'A répondu ✅' } };
});
const m4 = (ctx) => {
  const out = h('div');
  const timer = visualTimer({ minutes: 10, choices: [5, 8, 10], premierGeste: true, onEnd: () => {
    if (!adulteLa()) speak(tx('sessionDoneSpeak', getActiveLang())); // cadenas fermé : merci, comme les autres sabliers. L'enfant attendait devant un disque vide.
    out.replaceChildren(ratingPanel('M.4', { item: 'groupe-10min', labels: { plus: '10 minutes d’attention ✅' } }));
  } });
  ctx?.onCleanup?.(timer.stop); // Lot AL (A11-06)
  // Partie 2 : l'enfant garde le sablier ; la note, avec ou sans lui, s'ouvre avec le cadenas.
  return h('div', { class: 'stack' }, timer.element, out, h('details', { class: 'rating-adult' }, h('summary', {}, 'Noter sans le sablier'), ratingPanel('M.4', { item: 'groupe-10min' })));
};
const n4 = coachGame('N.4', () => ({ item: 'ranger', body: suiteRejouable([['🖍️', 'Ranger les crayons'], ['👝', 'Fermer la trousse'], ['📓', 'Ranger le cahier'], ['🎒', 'Tout mettre dans le sac']]), labels: { plus: 'A tout rangé sans aide ✅' } }));
const p4 = choiceGame('P.4', (rand, p, pick) => {
  // L S-06 : le moteur choisit la cible ; sonde de généralisation = modèle en picto au lieu de la photo.
  const allP4 = pool('P.4', (c) => c.cat !== 'formes');
  const { target, set, kind } = pickSet(pick, rand, allP4, (c) => c.id, choicesWant('P.4'));
  prefetch(set);
  const modelStyle = kind === 'probe-generalisation' || kind === 'generalisation' ? 'picto' : 'photo'; // Lot AL (A10-25)
  return { ask: 'Trouve le même en dessin', item: target.id, word: target.fr, form: modelStyle, top: h('div', { class: 'big-card model-card' }, pic(target, modelStyle, modelStyle === 'photo')), choices: set.map((c) => ({ correct: c === target, render: () => conceptVisual(c, { style: 'drawing', variant: 2 }) })) };
});

// ---------- U à Z : autonomie et motricité ----------
const CLOTHES = { // Lot AF : le jeu dit le nom de l'habit (avant : une moitié d'emoji)
  '👕': 'tee-shirt', '🩴': 'sandales', '🧢': 'casquette', '🧥': 'manteau', '🧤': 'gants', '🧣': 'écharpe', '☂️': 'parapluie', '👢': 'bottes' };
const u4 = choiceGame('U.4', (rand, p, pick) => {
  const pw = pick(WEATHER.map((w) => w[1]), () => rPick(rand, WEATHER)[1]);
  const [emoji, text, good, bad] = WEATHER.find((w) => w[1] === pw.id) || rPick(rand, WEATHER);
  const right = rPick(rand, good); return { ask: `${text}. Qu’est-ce qu’on met ?`, item: text, word: CLOTHES[right] || text, top: bigCard(emoji, text), choices: [{ correct: true, render: () => emojiTile(right) }, ...rSample(rand, bad, 2).map((b) => ({ correct: false, render: () => emojiTile(b) }))] }; // 2 mauvais choix par météo
});
const v4 = () => {
  const order = ['🍽️', '🥛', '🥄', '🍴'];
  const seats = [['👨', 'Papa'], ['👩', 'Maman'], ['👧', sisterName()], ['🧒', firstName()]];
  const out = h('div');
  const plates = [];
  const table = h('div', { class: 'family-table' }, seats.map(([face, name]) => {
    const plate = h('div', { class: 'object-group' });
    plates.push(plate);
    return h('button', { type: 'button', class: 'family-seat seat-btn', onclick: () => {
      if (plate.children.length >= order.length) return;
      plate.append(h('span', {}, order[plate.children.length]));
      if (plate.children.length === order.length) speak(`La place de ${name} est prête`);
      if (plates.every((g) => g.children.length === order.length)) { playClap(); out.replaceChildren(praise('La table est mise !'), h('div', { class: 'row center' }, btn('🔄 Rejouer', () => { plates.forEach((g) => g.replaceChildren()); out.replaceChildren(); }, 'primary'))); }
    } }, h('span', { class: 'emoji' }, face), h('span', {}, name), plate);
  }));
  // 11.07 (réponse 5) : la consigne est dite à l'ouverture. En darija, les quatre objets ont leur son ; la phrase entière l'attend.
  const ecrire = consigneDuJeu();
  const consigne = exTx('On met la table : assiette, verre, cuillère, fourchette', getActiveLang());
  return h('div', { class: 'stack' }, ecrire(consigne, { debut: exTx('Assiette, verre, cuillère, fourchette', getActiveLang()) }), table, out, ratingPanel('V.4', { item: 'table', labels: { plus: 'Table mise sans aide ✅' } }));
};
const w4 = (ctx) => hygieneHubScreen(ctx);
// Lot AL (A13-52, A16-22) : un toucher = une note, et « Annuler » l'enlève. 31/12/2026 : sans applaudissement, un besoin n'est pas un jeu.
const x4 = () => {
  const statut = ligneStatut();
  const noterPassage = (result, item) => () => recordTrial('X.4', result, { item });
  return h('div', { class: 'stack' }, bigCard('🚽', 'Sans aide, sans rappel'),
    h('p', { class: 'note' }, 'Touchez à chaque fois que l’enfant va aux toilettes sans aide et sans rappel.'),
    boutonObservation('Aux toilettes sans rappel', 'primary wide', statut, noterPassage('plus', 'seule'), () => {}),
    boutonObservation('Avec un rappel de l’adulte', 'ghost', statut, noterPassage('prompt', 'rappel'), () => {}), statut);
};
const y4 = coachGame('Y.4', () => ({ item: 'parcours-5', body: suiteRejouable([['🦩', 'Cloche-pied'], ['⭕', 'Sauter dans les cerceaux'], ['🤸', 'Rouler'], ['🪵', 'Marcher en équilibre'], ['🏀', 'Lancer dans le panier']]), labels: { plus: 'Parcours complet sans aide ✅' } }));
const z4 = () => workshop({ goalId: 'Z.4', options: shapeOptions(['vague', 'rond', 'boucles']), plusFromLevel: 3, tolerance: 13 });

// B.15 (inspiré de MITA) : Synthèse mentale multi-critères (combiner simultanément forme + couleur + taille + orientation)
const b15 = choiceGame('B.15', (rand, p, pick) => {
  const shapes = [['●', 'rond'], ['▲', 'triangle'], ['■', 'carré'], ['★', 'étoile']];
  const colors = [['#E53935', 'rouge'], ['#1E88E5', 'bleu'], ['#43A047', 'vert'], ['#FB8C00', 'orange']];
  const sizes = [[1, 'grand'], [0.55, 'petit']];
  const flips = [[0, 'droit'], [180, 'à l’envers']];
  const useFlip = p.level > 250;
  // Lot AL (A12-01) : un rond ou un carré retourné est le même dessin. Seuls le triangle et l'étoile ont un « à l'envers ».
  const sensPour = (s) => (useFlip && ['triangle', 'étoile'].includes(s[1]) ? flips : [flips[0]]);
  // L S-06 : le moteur choisit la combinaison-cible (item = identifiant de la combinaison).
  const combos = [];
  for (const s of shapes) for (const c of colors) for (const z of sizes) for (const f of sensPour(s)) combos.push({ s, c, z, f, id: `${z[1]}-${s[1]}-${c[1]}-${f[1]}` });
  const pickedId = pick(combos.map((o) => o.id), () => { const forme = rPick(rand, shapes); const rr = [forme, rPick(rand, colors), rPick(rand, sizes), rPick(rand, sensPour(forme))]; return `${rr[2][1]}-${rr[0][1]}-${rr[1][1]}-${rr[3][1]}`; }).id;
  const chosen = combos.find((o) => o.id === pickedId) || rPick(rand, combos);
  const [s0, c0, z0, f0] = [chosen.s, chosen.c, chosen.z, chosen.f];
  const renderCombo = ([glyph], [col], [scale], [deg]) => {
    const el = h('span', { class: 'visual concept-visual' });
    const fz = Math.round(92 * scale);
    el.append(svgNode(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" rx="28" fill="#F8FAF9"/><g transform="translate(100,100) rotate(${deg})"><text x="0" y="6" font-size="${fz}" fill="${col}" text-anchor="middle" dominant-baseline="middle">${escapeHtml(glyph)}</text></g></svg>`));
    return el;
  };

  const target = { s: s0, c: c0, z: z0, f: f0, ok: true };
  // Distracteurs proches : classés par nombre d'attributs qui changent (un seul attribut d'abord).
  // 4 formes × 4 couleurs × 2 tailles (× 2 sens pour le triangle et l'étoile) : le vivier permet jusqu'à 8 images.
  const all = [];
  for (const s of shapes) for (const c of colors) for (const z of sizes) for (const f of sensPour(s)) {
    if (s === s0 && c === c0 && z === z0 && f === f0) continue;
    const diff = (s !== s0 ? 1 : 0) + (c !== c0 ? 1 : 0) + (z !== z0 ? 1 : 0) + (f !== f0 ? 1 : 0);
    all.push({ s, c, z, f, ok: false, diff });
  }
  const near = rShuffle(rand, all).sort((a, b) => a.diff - b.diff).slice(0, choicesWant('B.15') - 1);

  const flipped = Boolean(f0[0]);
  const avant = AR.inArabic() ? AR.shapeWords(s0[1], c0[1], z0[1], flipped) : `${accorde(z0[1], s0[1])} ${s0[1]} ${accorde(c0[1], s0[1])}${flipped ? ' à l’envers' : ''}`;
  const named = DR.formeDarija(s0[1], c0[1], z0[1], flipped, avant);
  const ask = `Montre le ${named}`.replace(' le ', named === avant && !AR.inArabic() && feminin(s0[1]) ? ' la ' : ' le ');
  return {
    ask,
    item: `${z0[1]}-${s0[1]}-${c0[1]}-${f0[1]}`, word: named,
    choices: rShuffle(rand, [target, ...near]).map((o) => ({ correct: o.ok, render: () => renderCombo(o.s, o.c, o.z, o.f) })),
  };
});

export const NEXT_EXERCISES = {
  'A.4': a4, 'A.5': a5, 'A.6': a6, 'A.7': a7,
  'B.7': b7, 'B.8': b8, 'B.9': b9, 'B.10': b10, 'B.11': b11, 'B.12': b12, 'B.13': b13, 'B.14': b14, 'B.15': b15,
  'C.5': c5, 'C.6': c6, 'C.7': c7, 'C.8': c8, 'C.9': c9, 'C.10': c10,
  'D.4': d4, 'D.5': d5, 'D.6': d6, 'E.4': e4, 'E.5': e5, 'E.6': e6,
  'F.4': f4, 'F.5': f5, 'F.6': f6, 'F.7': f7,
  'G.4': g4, 'G.5': g5, 'G.6': g6, 'G.7': g7, 'H.4': whGame('H.4', WH_WHERE), 'H.5': whGame('H.5', WH_WHEN), 'H.6': h6, 'H.7': h7,
  'K.2': k2, 'K.3': k3, 'L.4': l4, 'L.5': l5, 'L.6': l6, 'M.4': m4, 'N.4': n4, 'P.4': p4,
  ...ECOLE_EXERCISES,
  'U.4': u4, 'V.4': v4, 'W.4': w4, 'X.4': x4, 'Y.4': y4, 'Z.4': z4,
};
