// ex-online.js — Exercices enrichis du mode connecté : ils puisent dans le catalogue de 300+ mots et suivent le niveau (1 → 1000).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Lot Q (v10.87) : distracteurs proches par étape, modèle caché avec « 👀 Revoir », lettres pièges,
// consignes négatives ou en plusieurs critères (L Q-01, Q-02, Q-10 à Q-20).
// Dépendances : util.js, speech.js, aba.js, widgets.js, timer.js, ex-visual.js, ex-writing.js, levels.js, lot-q.js…
// API exportée : frPlural, ONLINE_EXERCISES, catalogSize.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : couvert par les e2e généraux.
// Exercices enrichis du mode connecté : ils puisent dans le catalogue de 300+ mots et suivent le niveau (1 → 1000).
// Hors ligne, spaces.js garde les exercices d'origine (aucune erreur réseau ne coupe un exercice).
import { h, btn, wordDir } from './util.js';
import { speak, sayWordIn } from '../speech.js';
import { nomLettre } from './lettres-arabe.js'; // Lot AJ
import { ratingPanel, childName } from './aba.js';
import { rateFromOutcome, outcomeFromErrors } from './auto-rating.js';
import { choiceBoard, sorter, praise, autoNext, getFixedChoiceCount } from './widgets.js';
import { hourglass } from './timer.js';
import { trialLoop, buildPuzzle } from './ex-visual.js';
import { copyCanvas } from './ex-writing.js';
import { levelOf, levelParams, nextTrialRandom, rPick, rSample, rShuffle, rInt } from './levels.js';
import { effectiveChoices } from './level-engine.js';
import { CATALOG, FUNCTIONS, GROUPS, conceptsForLevel, slug } from './catalog.js';
import { groupesDits } from './consignes-darija.js';
import { conceptVisual, fetchOnlineVisuals, prefetch } from './online-bank.js';
import { PAIRS, VERBS } from './content.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { fetchWithTimeout } from './net-fetch.js';
import { pickCloseDistractors, modelMemory, letterFamilyFor, letterCasing, applyCase } from './lot-q.js';
import { letterPoolForLevel } from './lot-r-exercices.js';
import { getTrialState, pickTarget } from './choice-trial.js';
import { exTx, exInstruction, exPraise } from './ex-i18n.js';
import { getActiveLang } from './section-i18n.js';
import { arabicText, sansHomonymes } from './ecran-arabe.js';
import * as AR from './contenu-arabe.js'; // Lot AE

const params = (goalId) => {
  const l = levelOf(goalId).currentLevel;
  const base = levelParams(l);
  return { ...base, choices: effectiveChoices(l, base.choices) };
};
const pool = (goalId, filter) => sansHomonymes(conceptsForLevel(params(goalId).catalogShare, filter), getActiveLang());
// Nombre de choix demandé par le jeu : suit le niveau (2 à 8), sans minimum forcé à 4.
// Le jeu fournit un candidat de marge (+1, plafonné à 8) pour que la règle des 8 essais puisse ajouter une image.
const cap = (n, max) => Math.max(2, Math.min(max, n));
const wantChoices = (p) => cap(Math.max(p.choices + 1, Number(getFixedChoiceCount()) || 0), 8); // Lot AL (A10-15) : « Toujours 4 » demande 4 images dès le niveau 1
// v10.45 : « Compte les voitures » (et non « les voiture »). Pluriel français simple ; dans « pomme de terre », seul le 1er mot change.
const IRREGULAR_PLURAL = { oeil: 'yeux', œil: 'yeux', bal: 'bals', pneu: 'pneus', bleu: 'bleus', chou: 'choux', genou: 'genoux', bijou: 'bijoux', caillou: 'cailloux', hibou: 'hiboux', jouet: 'jouets' };
export function frPlural(word = '') {
  const [first, ...rest] = String(word).split(' ');
  const low = first.toLowerCase();
  let pl;
  if (IRREGULAR_PLURAL[low]) pl = IRREGULAR_PLURAL[low];
  else if (/[sxz]$/i.test(first)) pl = first;
  else if (/(eau|au|eu)$/i.test(first)) pl = `${first}x`;
  else if (/al$/i.test(first)) pl = `${first.slice(0, -2)}aux`;
  else pl = `${first}s`;
  if (first !== low && pl === IRREGULAR_PLURAL[low]) pl = pl.charAt(0).toUpperCase() + pl.slice(1);
  return [pl, ...rest].join(' ');
}
const nextBtn = (next) => autoNext(next); // v10.43 : passage automatique
const retryBtn = (next) => btn('➜ Essai suivant', next, 'primary'); // après une erreur, l'adulte aide puis continue
// Un mot hors catalogue (paires, etc.) devient un « concept » : ses pictogrammes sont cherchés par son nom.
const asConcept = (x) => ({ id: slug(x.fr), fr: x.fr, emoji: x.emoji, wiki: x.fr.charAt(0).toUpperCase() + x.fr.slice(1) });
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

// Modèle à mémoriser (L Q-02) : visible aux étapes 1 à 3 ; à partir de l'étape 4, il disparaît après un délai
// et le bouton « 👀 Revoir » le réaffiche en comptant l'essai comme aidé.
function memoryModel(stage, modelEl, onReveal) {
  if (stage < 4) return { element: modelEl, memory: null };
  const memory = modelMemory({ stage, model: modelEl, onReveal });
  return { element: memory.element, memory };
}
// Chaîne le nettoyage du minuteur du modèle avec celui du plateau de choix.
function chainCleanup(boardEl, memory) {
  if (!boardEl || !memory) return;
  const prev = boardEl.cleanup;
  boardEl.cleanup = () => { if (typeof prev === 'function') prev(); memory.cleanup(); };
}
// Lot S (L S-06) : lit la cible décidée par le moteur (pickTarget) puis retombe sur l'ancien
// tirage si le moteur ne répond rien (pool vide ou erreur). Jamais de cible « _ ».
function engineTarget(goalId, ids, rand, fallback) {
  try {
    const res = pickTarget(goalId, ids, rand);
    const raw = res && typeof res === 'object' ? res.targetId : res;
    const id = raw !== null && raw !== undefined ? String(raw).trim() : '';
    const kind = res && typeof res === 'object' && res.kind ? String(res.kind) : 'target';
    if (id && id !== '_' && ids.includes(id)) return { id, kind, picked: true };
  } catch (e) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_cible_moteur_illisible', { module: 'modules/ex-online.js', sev: 'warn' });
  }
  const fb = typeof fallback === 'function' ? fallback() : fallback;
  const fid = fb !== null && fb !== undefined ? String(fb).trim() : '';
  return { id: fid && fid !== '_' ? fid : null, kind: 'target', picked: false };
}
// Lot S (L S-13) : consignes et félicitations traduites, avec l'étape et un tour déterministe.
const turnFor = (goalId) => { try { return Math.max(0, Math.round(Number(getTrialState(goalId).trialCount) || 0)); } catch (e) { return 0; } };
const askTx = (goalId, fr, p) => exInstruction(fr, getActiveLang(), { stage: (p && p.stage) || 1, turn: turnFor(goalId) });
const praiseTx = (goalId, fr, p) => exPraise(fr, getActiveLang(), { stage: (p && p.stage) || 1, turn: turnFor(goalId) });

// ---------- B.1 : même objet, deux représentations différentes selon l'étape (L Q-01, Q-02, Q-10) ----------
function b1() {
  return trialLoop((next) => {
    const p = params('B.1');
    const stageN = p.stage;
    const rand = nextTrialRandom('B.1');
    const items = pool('B.1');
    // L S-06 : le moteur choisit la cible (rotation, échauffement, transfert, sonde, révision).
    const picked = engineTarget('B.1', items.map((c) => c.id), rand, () => rPick(rand, items).id);
    const target = items.find((c) => c.id === picked.id) || rPick(rand, items);
    // Étape 1 : dessin ↔ dessin ; étape 2 : pictogramme ↔ autre pictogramme ; étape 3 et plus : photo ↔ picto.
    const stageStyles = stageN <= 1 ? ['drawing', 'drawing']
      : (stageN === 2 ? ['picto', 'picto2'] : ['photo', 'picto']);
    // Généralisation (sonde ou essai, Lot AL A10-25) : une autre forme d'image (dessin, photo, picto) quand elle existe.
    let styles = stageStyles;
    if (picked.kind === 'probe-generalisation' || picked.kind === 'generalisation') {
      const seenForms = (((getTrialState('B.1').targets || {})[target.id]) || {}).forms || [];
      const options = [['drawing', 'photo'], ['picto', 'drawing'], ['photo', 'picto2']];
      styles = options.find((o) => !seenForms.includes(o[1])) || rPick(rand, options);
    }
    const [modelStyle, answerStyle] = styles;
    const answerVariant = stageN <= 1 ? rInt(rand, 1, 5) : 0;
    const others = pickCloseDistractors(items, { count: wantChoices(p) - 1, correct: target, key: (c) => c.id, family: (c) => c.cat, stage: stageN, rand });
    prefetch([target, ...others]);
    let boardEl = null;
    const model = h('div', { class: 'big-card model-card' }, conceptVisual(target, { style: modelStyle }));
    const { element: modelEl, memory } = memoryModel(stageN, model, () => { if (boardEl && boardEl.markHelped) boardEl.markHelped(); });
    const choice = (c, correct) => ({ correct, targetId: c.id, word: c.fr, render: () => conceptVisual(c, { style: answerStyle, variant: answerVariant, famille: false }) }); // Lot AL (A11-25) : la photo de la famille est le modèle ; la réponse montre une autre image du même objet
    const after = h('div', { class: 'row center' });
    const mode = stageN <= 1 ? 'dessin' : (stageN === 2 ? 'picto' : 'photo');
    const ask = askTx('B.1', 'Trouve le même :', p);
    boardEl = choiceBoard({ gameId: 'B.1', targetId: target.id, targetWord: target.fr, choices: [choice(target, true), ...others.map((o) => choice(o, false))], cols: Math.min(4, others.length + 1), praise: praiseTx('B.1', 'Bravo !', p), onAnswer: (first, choiceTaken, outcome) => {
      if (memory) memory.cleanup();
      rateFromOutcome('B.1', outcome, { item: target.id, meta: { mode, level: p.level, stage: stageN, form: answerStyle } });
      after.replaceChildren(nextBtn(next));
    } });
    chainCleanup(boardEl, memory);
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, ask, btn('🔊', () => speak(askTx('B.1', 'Trouve le même', p)), 'ghost tiny')),
      modelEl,
      boardEl,
      after);
  });
}

// ---------- B.2 : puzzle d'une vraie photo ou d'un pictogramme, de 4 à 20 pièces (L Q-11) ----------
function b2(ctx) {
  const area = h('div', { class: 'puzzle-area' });
  const result = h('div', { class: 'stack' });
  const title = h('p', { class: 'ask' });
  const previewBox = h('div', { class: 'row center' });
  let memory = null;
  const clearMemory = () => { if (memory) { memory.cleanup(); memory = null; } };
  if (ctx && typeof ctx.onCleanup === 'function') ctx.onCleanup(clearMemory);
  const start = async () => {
    clearMemory();
    result.replaceChildren();
    previewBox.replaceChildren();
    let replayed = false;
    const p = params('B.2');
    const stageN = p.stage;
    const rand = nextTrialRandom('B.2');
    const concept = rPick(rand, pool('B.2', (c) => ['ferme', 'sauvages', 'vehicules', 'fruits', 'jouets', 'lieux', 'nature'].includes(c.cat)));
    title.textContent = `Puzzle : ${concept.fr}`;
    // Aperçu du puzzle : toujours visible aux étapes 1 à 3 ; à partir de l'étape 4, il se cache (L Q-02).
    const preview = h('div', { class: 'big-card model-card' }, conceptVisual(concept, { style: 'best' }));
    if (stageN >= 4) {
      const block = memoryModel(stageN, preview, () => { replayed = true; });
      memory = block.memory;
      previewBox.replaceChildren(block.element);
    } else {
      previewBox.replaceChildren(preview);
    }
    let source = concept.emoji;
    const visuals = await Promise.race([fetchOnlineVisuals(concept), new Promise((r) => setTimeout(() => r(null), 2500))]);
    const url = visuals && (visuals.photo || visuals.pictos[0]);
    if (url) { try { source = await createImageBitmap(await (await fetchWithTimeout(url, {}, 15000)).blob()); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_image_illisible_dessin', { module: 'modules/ex-online.js', sev: 'warn' }); } }
    buildPuzzle(area, source, p.pieces, () => {
      sayWordIn(concept.fr, getActiveLang()); speak('Bravo, le puzzle est fini !'); // Lot AF : le mot, puis le bravo
      const alone = h('input', { type: 'checkbox', checked: true });
      result.replaceChildren(praise(exTx('Puzzle terminé !', getActiveLang())),
        h('label', { class: 'check' }, alone, ' Réalisé sans aide physique'),
        btn('Enregistrer et puzzle suivant', async () => {
          const helped = !alone.checked || replayed;
          const prompt = !alone.checked ? 'physique' : (replayed ? 'aide-visuelle' : null);
          await rateFromOutcome('B.2', { erred: false, helped, prompt }, { item: concept.id, meta: { pieces: p.pieces, level: p.level, stage: stageN, game: 'puzzle' } });
          start();
        }, 'primary'));
    });
  };
  requestAnimationFrame(start);
  return h('div', { class: 'stack' }, title, previewBox, area, result, btn('🔀 Autre puzzle', start, 'ghost'));
}

// ---------- B.3 : 1 000 modèles procéduraux (tours, alignements, alternances, pyramides) (L Q-02, Q-12) ----------
const CUBE_COLORS = [['#E57373', 'rouge'], ['#64B5F6', 'bleu'], ['#FFD54F', 'jaune'], ['#81C784', 'vert'], ['#BA68C8', 'violet'], ['#FFB74D', 'orange']];
function b3(ctx) {
  const stage = h('div', { class: 'model-stage' });
  let current = '';
  let replayed = false;
  let memory = null;
  const clearMemory = () => { if (memory) { memory.cleanup(); memory = null; } };
  if (ctx && typeof ctx.onCleanup === 'function') ctx.onCleanup(clearMemory);
  const draw = () => {
    clearMemory();
    replayed = false;
    const p = params('B.3');
    const stageN = p.stage;
    const rand = nextTrialRandom('B.3');
    const count = Math.min(6, 2 + Math.floor(p.level / 200) + rInt(rand, 0, 1));
    const palette = CUBE_COLORS.slice(0, Math.min(6, 2 + Math.floor(p.level / 150)));
    const shapes = p.level <= 50 ? ['tour'] : (p.level <= 300 ? ['tour', 'ligne'] : ['tour', 'ligne', 'alternance', 'pyramide']);
    const shape = rPick(rand, shapes);
    const a = rPick(rand, palette); const b = rPick(rand, palette.filter((c) => c !== a));
    const cubes = Array.from({ length: shape === 'pyramide' ? 6 : count }, (_, i) => (shape === 'alternance' ? (i % 2 ? b : a) : rPick(rand, palette)));
    current = `${shape}:${cubes.map((c) => c[1]).join('-')}`;
    const cube = ([color]) => h('div', { class: 'cube', style: { background: color } });
    let model;
    if (shape === 'tour') model = h('div', { class: 'tower' }, [...cubes].reverse().map(cube));
    else if (shape === 'pyramide') model = h('div', { class: 'pyramid' }, [cubes.slice(5, 6), cubes.slice(3, 5), cubes.slice(0, 3)].map((row) => h('div', { class: 'cube-row' }, row.map(cube))));
    else model = h('div', { class: 'cube-row' }, cubes.map(cube));
    // Etape 5 et plus seulement : le modele de cubes se cache (L Q-12).
    const block = stageN >= 5 ? memoryModel(stageN, model, () => { replayed = true; }) : { element: model, memory: null };
    memory = block.memory;
    stage.replaceChildren(block.element);
  };
  draw();
  return h('div', { class: 'stack' },
    h('p', { class: 'ask' }, exTx('Fais pareil avec tes vrais cubes sur la table.', getActiveLang())), stage,
    btn('🔀 Nouveau modèle', draw, 'ghost'),
    ratingPanel('B.3', { item: () => current, labels: { plus: 'Fidèle ✅', minus: 'Non fidèle 🌱' }, onRated: draw, autoHelp: () => replayed }));
}

// ---------- B.4 / C.4 : 80 paires logiques, de 2 à 8 choix, familles proches (L Q-01, Q-02, Q-13) ----------
function pairsGame(goalId, spoken) {
  return () => trialLoop((next) => {
    const p = params(goalId);
    const stageN = p.stage;
    const rand = nextTrialRandom(goalId);
    const reachable = PAIRS.slice(0, Math.max(12, Math.round(PAIRS.length * p.catalogShare)));
    // L S-06 : le moteur choisit la paire-cible ; repli sur l'ancien tirage si sa réponse est vide.
    const pickedPair = engineTarget(goalId, reachable.map((x) => x.id), rand, () => rPick(rand, reachable).id);
    const pair = reachable.find((x) => x.id === pickedPair.id) || rPick(rand, reachable);
    const seenB = new Set([pair.b.fr]);
    const poolPairs = PAIRS.filter((x) => { if (seenB.has(x.b.fr)) return false; seenB.add(x.b.fr); return true; });
    const others = pickCloseDistractors(poolPairs, { count: wantChoices(p) - 1, correct: pair, key: (x) => x.id, family: (x) => x.fam, stage: stageN, rand });
    const visual = (x) => () => conceptVisual(asConcept(x), { style: 'picto' });
    const ask = askTx(goalId, spoken ? `Montre-moi ce qui va avec : ${pair.a.fr}` : 'Qu’est-ce qui va avec ?', p);
    // C.4 étape 4 et plus : consigne seulement entendue, aucun texte ni image de départ (L Q-13).
    const askMasked = spoken && stageN >= 4;
    if (spoken) setTimeout(() => speak(ask), 300);
    const after = h('div', { class: 'row center' });
    let boardEl = null;
    let memory = null;
    let modelBlock = null;
    if (!spoken) {
      // B.4 : image de départ visible, puis cachée à partir de l'étape 4 avec « 👀 Revoir ».
      const model = h('div', { class: 'big-card model-card' }, conceptVisual(asConcept(pair.a), { style: 'best' }), h('span', { class: 'label' }, pair.a.fr));
      const block = memoryModel(stageN, model, () => { if (boardEl && boardEl.markHelped) boardEl.markHelped(); });
      modelBlock = block.element;
      memory = block.memory;
    } else if (stageN < 4) {
      modelBlock = h('div', { class: 'big-card model-card' }, conceptVisual(asConcept(pair.a), { style: 'best' }), h('span', { class: 'label' }, pair.a.fr));
    }
    // C.4 à partir de l'étape 4 : aucune image de départ, l'enfant entend seulement le mot (L Q-13).
    boardEl = choiceBoard({ gameId: goalId, targetId: pair.id, targetWord: pair.b.fr, choices: [{ correct: true, targetId: pair.id, label: pair.b.fr, render: visual(pair.b) }, ...others.map((o) => ({ correct: false, targetId: o.id, label: o.b.fr, render: visual(o.b) }))],
      cols: Math.min(4, others.length + 1), praise: praiseTx(goalId, 'Bravo !', p), onAnswer: (first, choice, outcome) => {
        if (memory) memory.cleanup();
        rateFromOutcome(goalId, outcome, { item: pair.id, meta: { level: p.level, stage: stageN } });
        after.replaceChildren(nextBtn(next));
      } });
    chainCleanup(boardEl, memory);
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, askMasked ? null : ask, btn('🔊', () => speak(ask), 'ghost tiny')),
      modelBlock,
      boardEl,
      after);
  });
}

// ---------- B.5 / B.6 : tri en 2 à 5 boîtes, boîtes voisines à partir de l'étape 3 (L Q-14) ----------
// Ordre sémantique des boîtes : deux boîtes voisines dans cette liste se ressemblent.
const SORT_NEIGHBORS = {
  'B.5': ['manger', 'boire', 'cuire', 'laver', 'brosser', 'coiffer', 'essuyer', 'dormir', 's’asseoir', 'ouvrir', 'ranger', 'jouer', 'écrire', 'peindre', 'couper', 'rouler', 'voler', 'naviguer', 'nager'],
  'B.6': ['fruits', 'legumes', 'repas', 'tag-boisson', 'ferme', 'sauvages', 'tag-marin', 'nature', 'tag-insecte', 'corps', 'vetements', 'tag-pieds', 'maison', 'tag-meuble', 'cuisine', 'hygiene', 'ecole', 'jouets', 'tag-musique', 'formes', 'vehicules', 'tag-ciel', 'tag-secours', 'metiers', 'lieux'],
};
// Deux boîtes ne doivent pas partager le même objet (les sous-groupes recoupent les catégories).
const groupsDisjoint = (groups) => {
  const seen = new Set();
  for (const g of groups) {
    for (const item of g.items) {
      const key = item.fr || item.emoji;
      if (seen.has(key)) return false;
      seen.add(key);
    }
  }
  return true;
};
function sortGame(goalId, tous) {
  return () => trialLoop((next) => {
    const groups = groupesDits(tous, getActiveLang());
    const p = params(goalId);
    const stageN = p.stage;
    const rand = nextTrialRandom(goalId);
    const order = SORT_NEIGHBORS[goalId] || [];
    const ordered = [...order.map((id) => groups.find((g) => g.id === id)).filter(Boolean), ...groups.filter((g) => !order.includes(g.id))];
    let eligible = ordered.filter((g) => g.items.length >= p.perBox);
    if (eligible.length < p.boxes) eligible = ordered.filter((g) => g.items.length >= Math.min(p.perBox, 2));
    if (eligible.length < p.boxes) eligible = ordered.filter((g) => g.items.length >= 2);
    if (!eligible.length) eligible = ordered;
    let chosen;
    if (stageN >= 3 && eligible.length >= p.boxes) {
      // Fenêtres de boîtes voisines, sans objet en double entre deux boîtes.
      const windows = [];
      for (let i = 0; i + p.boxes <= eligible.length; i += 1) windows.push(eligible.slice(i, i + p.boxes));
      const clean = windows.filter(groupsDisjoint);
      chosen = rPick(rand, clean.length ? clean : windows);
    } else {
      chosen = rSample(rand, eligible, p.boxes);
    }
    const tries = new Map();
    const items = chosen.flatMap((g) => rSample(rand, g.items, p.perBox).map((c) => ({ emoji: c.emoji, fr: c.fr, bin: g.id, render: () => conceptVisual(c, { style: 'picto' }) })));
    prefetch(chosen.flatMap((g) => g.items));
    const after = h('div', { class: 'row center' });
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, askTx(goalId, 'Range chaque image dans la bonne boîte.', p)),
      sorter({
        bins: chosen.map((g) => ({ id: g.id, emoji: g.items[0].emoji, fr: g.label })), items,
        onPlace: (correct, item) => {
          if (!correct) { tries.set(item.fr, true); return; }
          rateFromOutcome(goalId, outcomeFromErrors(tries.get(item.fr) ? 1 : 0), { item: item.bin, meta: { object: item.fr, level: p.level, stage: stageN, game: 'tri' } });
        },
        onDone: () => { speak(praiseTx(goalId, 'Bravo, tout est rangé !', p)); after.replaceChildren(praise(praiseTx(goalId, 'Tout est rangé !', p)), autoNext(next, { delay: 2500 })); },
      }),
      after);
  });
}

// ---------- C.2 : désigner par catégorie, fonction, couleur, négation, lieu, puis 2 critères (L Q-01, Q-15) ----------
const FN_LABEL = Object.fromEntries(FUNCTIONS.map((f) => [f.id, f.label.toLowerCase()]));
// Lieu du catalogue → début de phrase naturel (le mot du lieu reste toujours présent).
const PLACE_PHRASE = { cuisine: 'dans la cuisine', ferme: 'dans la ferme', savane: 'dans la savane', dehors: 'dehors', chambre: 'dans la chambre', maison: 'dans la maison', 'salle de bain': 'dans la salle de bain', école: "à l'école" };
// Ce qui se mange : fruits, légumes et plats (les boissons ne se mangent pas).
const isEdible = (c) => ['fruits', 'legumes', 'repas'].includes(c.cat) && c.fn !== 'boire';
import { memeCouleur, memeFonction, memeLieu } from './catalog.js'; // Lot AL (A11) : ici, et non en tête, pour l'assemblage avec le groupe A12
import { repondAussi } from './lot-q.js';
function c2() {
  return trialLoop((next) => {
    const p = params('C.2');
    const stageN = p.stage;
    const rand = nextTrialRandom('C.2');
    const items = pool('C.2');
    // Étape 1-2 : catégorie ou fonction ; étape 3 : + couleur ; étape 4 : + consigne négative ;
    // étape 5 (2 critères) : catégorie + couleur ; étape 6 : + lieu.
    const kinds = stageN >= 6 ? ['place', 'catColor']
      : (stageN === 5 ? ['catColor']
        : (stageN === 4 ? ['cat', 'fn', 'color', 'notEat'] : (stageN === 3 ? ['cat', 'fn', 'color'] : ['cat', 'fn'])));
    // L S-06 : le moteur choisit la cible parmi celles qui acceptent la question de l'étape
    // (étape 5 : couleur obligatoire ; étape 6 : lieu ou couleur), puis on choisit une question applicable.
    const targetItems = stageN >= 6 ? items.filter((c) => c.color || c.place)
      : (stageN === 5 ? items.filter((c) => c.color) : items);
    const targetPool = targetItems.length ? targetItems : items;
    const pickedC2 = engineTarget('C.2', targetPool.map((c) => c.id), rand, () => rPick(rand, targetPool).id);
    const target = targetPool.find((c) => c.id === pickedC2.id) || rPick(rand, targetPool);
    // Lot AL (A11-03, A11-05, A11-21, A10-32) : `aussi` dit si un autre mot répond (ou pourrait répondre) lui aussi. Ces mots ne sont
    // jamais proposés comme pièges : l'enfant qui touchait la pomme pour « quelque chose à manger » était noté « raté ».
    const boisson = target.cat === 'repas' && !isEdible(target); // le lait n'est pas « quelque chose à manger »
    const QUESTIONS = {
      cat: () => !boisson && { ask: `Montre-moi ${target.catLabel}`, aussi: (c) => repondAussi(target.cat, c) },
      fn: () => FN_LABEL[target.fn] && { ask: `Montre-moi ce qui ${FN_LABEL[target.fn]}`, aussi: (c) => memeFonction(target.fn, c) },
      color: () => target.color && { ask: `Montre-moi quelque chose de couleur ${target.color}`, aussi: (c) => memeCouleur(target.color, c) },
      catColor: () => target.color && !boisson && { ask: `Montre-moi ${target.catLabel} de couleur ${target.color}`, aussi: (c) => repondAussi(target.cat, c) && memeCouleur(target.color, c) },
      place: () => target.place && { ask: `Montre-moi ce qu'on trouve ${PLACE_PHRASE[target.place] || `dans ${target.place}`}`, aussi: (c) => memeLieu(target.place, c) },
      // Une seule image ne se mange pas (la bonne réponse) ; tous les autres choix se mangent.
      notEat: () => !isEdible(target) && !boisson && { ask: 'Montre-moi ce qui ne se mange pas', aussi: (c) => !isEdible(c) },
    };
    let choisie = null; // la première question qui a assez de pièges sûrs, sinon celle qui en a le plus
    for (const k of [...rShuffle(rand, kinds), 'cat', 'fn', 'color']) {
      const q = QUESTIONS[k]();
      if (!q) continue;
      const wrong = items.filter((c) => c !== target && !q.aussi(c));
      if (!choisie || wrong.length > choisie.wrong.length) choisie = { ask: q.ask, kind: k, wrong };
      if (choisie.wrong.length >= wantChoices(p) - 1) break;
    }
    const { wrong, kind } = choisie; let { ask } = choisie;
    // Distracteurs proches selon l'étape (L Q-01) : même fonction pour une catégorie, même catégorie sinon.
    const closeFamily = kind === 'cat' ? (c) => c.fn || null : (c) => c.cat;
    const others = kind === 'notEat'
      ? rSample(rand, wrong, wantChoices(p) - 1)
      : pickCloseDistractors(wrong, { count: wantChoices(p) - 1, correct: target, key: (c) => c.id, family: closeFamily, stage: stageN, rand });
    ask = askTx('C.2', ask, p);
    setTimeout(() => speak(ask), 300);
    const after = h('div', { class: 'row center' });
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, ask, btn('🔊', () => speak(ask), 'ghost tiny')),
      choiceBoard({ gameId: 'C.2', targetId: target.id, targetWord: target.fr, choices: [target, ...others].map((c) => ({ correct: c === target, targetId: c.id, word: c.fr, render: () => conceptVisual(c, { style: 'picto', famille: !/color/i.test(kind) }) })), // question de couleur : la pomme de la photo de famille peut être verte
        cols: Math.min(4, others.length + 1), praise: praiseTx('C.2', 'Bravo !', p), onAnswer: (first, choice, outcome) => {
          rateFromOutcome('C.2', outcome, { item: target.id, meta: { ask, question: kind, level: p.level, stage: stageN } });
          after.replaceChildren(nextBtn(next));
        } }),
      after);
  });
}

// ---------- C.3 : consignes à 2 à 4 éléments sur 4, 6 ou 8 images (L Q-16) ----------
function c3() {
  return trialLoop((next) => {
    const p = params('C.3');
    const stageN = p.stage;
    const rand = nextTrialRandom('C.3');
    const steps = p.steps || p.commandSteps;
    const gridSize = p.gridSize;
    const objects = rSample(rand, pool('C.3', (c) => c.cat !== 'lieux' && c.cat !== 'formes'), gridSize);
    const targets = rSample(rand, objects, steps);
    const ask = askTx('C.3', `Touche d'abord l'image « ${targets[0].fr} », ${targets.slice(1).map((t) => `puis « ${t.fr} »`).join(', ')}`, p);
    const order = [];
    const after = h('div', { class: 'stack' });
    setTimeout(() => speak(ask), 300);
    const grid = h('div', { class: 'choices', style: { '--cols': gridSize > 4 ? 4 : 2 } }, objects.map((o) => h('button', { type: 'button', class: 'choice', onclick: (e) => {
      if (order.length >= targets.length) return;
      order.push(o.id);
      e.currentTarget.classList.add('picked');
      e.currentTarget.dataset.order = String(order.length);
      if (order.length < targets.length) return;
      const ok = targets.every((t, i) => order[i] === t.id);
      rateFromOutcome('C.3', outcomeFromErrors(ok ? 0 : 1), { item: targets.map((t) => t.id).join('>'), meta: { mode: 'ecran', steps: targets.length, level: p.level, stage: stageN } });
      if (ok) speak(praiseTx('C.3', 'Bravo !', p));
      after.replaceChildren(ok ? praise(praiseTx('C.3', 'Dans le bon ordre !', p)) : h('p', { class: 'note' }, askTx('C.3', 'On réessaie ensemble.', p)), ok ? nextBtn(next) : retryBtn(next));
    } }, conceptVisual(o, { style: 'picto' }))));
    // Étape 5 et plus (L Q-16) : plus de consigne écrite ; l'enfant entend seulement la consigne.
    const askLine = h('p', { class: 'ask' }, stageN >= 5 ? null : ask, btn('🔊', () => speak(ask), 'ghost tiny'));
    return h('div', { class: 'stack' }, askLine, grid, after);
  });
}

// ---------- G.1 : 15 nouvelles images à dénommer, sans question (critère 12/15 du PEI) (L Q-17) ----------
const G1_ROUND = 15;
const G1_SHORT_VERBS = VERBS.filter((v) => v.fr && !v.fr.includes(' '));
function g1() {
  const stage = h('div', { class: 'stack' });
  const progress = h('p', { class: 'note' });
  let index = 0;
  let used = new Set();
  // Attendu pour l'adulte selon l'étape : mot, verbe, catégorie ou petite phrase de 3 mots.
  const expectedFor = (p, item, rand) => {
    const stageN = p.stage;
    if (stageN <= 3) return { label: 'Mot attendu (pour l’adulte)', text: item.fr };
    if (stageN === 4) return { label: 'Verbe attendu (pour l’adulte)', text: item.fr };
    if (stageN === 5) return { label: 'Catégorie attendue (pour l’adulte)', text: item.catLabel || item.cat || item.fr };
    const verb = rPick(rand, G1_SHORT_VERBS.length ? G1_SHORT_VERBS : VERBS);
    const fem = /^une\b/.test(item.catLabel || '');
    return { label: 'Phrase attendue (pour l’adulte)', text: AR.inArabic() ? AR.nounVerb(item.fr, verb) : `${fem ? 'la' : 'le'} ${item.fr} ${verb.fr}` };
  };
  const pickItem = (p, rand) => {
    const stageN = p.stage;
    let candidates;
    if (stageN <= 2) candidates = pool('G.1', (c) => c.cat !== 'formes'); // mots fréquents du niveau
    else if (stageN === 3) candidates = CATALOG.filter((c) => c.emoji); // tout le catalogue
    else if (stageN === 4) candidates = VERBS.map((v) => ({ id: `verb:${v.id}`, fr: AR.verbLabel(v), emoji: v.emoji, verb: true })); // actions
    else candidates = CATALOG.filter((c) => c.emoji && c.cat !== 'formes' && !c.fr.includes(' ')); // objets pour catégorie / phrase
    const base = candidates.length ? candidates : CATALOG;
    const fresh = base.filter((c) => !used.has(c.id));
    return rPick(rand, fresh.length ? fresh : base);
  };
  const newRound = () => { index = 0; used = new Set(); draw(); };
  const draw = () => {
    if (index >= G1_ROUND) { progress.textContent = ''; stage.replaceChildren(praise('Toutes les images sont passées !'), btn('🔀 Nouvelles images', newRound, 'primary')); return; }
    const p = params('G.1');
    const rand = nextTrialRandom('G.1');
    const item = pickItem(p, rand);
    used.add(item.id);
    if (!item.verb) prefetch([item]);
    const glass = hourglass(5);
    const expected = expectedFor(p, item, rand);
    progress.textContent = `Image ${index + 1}/${G1_ROUND}`;
    const visual = item.verb ? h('span', { class: 'emoji' }, item.emoji) : conceptVisual(item, { style: 'best' });
    const bigCard = h('div', { class: 'big-card' }, visual);
    // Lot AL (A10-22) : l'image est là tout de suite, à chaque fois (avant, elle restait cachée 2, 4 ou 5 s). Aucun chrono bloquant.
    stage.replaceChildren(bigCard, glass.element,
      h('details', {}, h('summary', {}, expected.label), h('p', { class: 'adult-text' }, expected.text)),
      ratingPanel('G.1', { item: item.id, labels: { plus: '✅ Dénommé spontanément', prompt: '👉 Après aide', minus: '🌱 Pas de mot' }, onRated: () => { index += 1; draw(); } }));
    glass.run();
  };
  newRound();
  return h('div', { class: 'stack' }, h('p', { class: 'note' }, 'Ne posez pas de question : attendez que l’enfant nomme l’image.'), progress, stage);
}

// ---------- Q.1 : 10 lettres du PEI, puis les 26 ; lettres proches, casses et initiale (L Q-01, Q-18) ----------
function q1() {
  return trialLoop((next) => {
    const p = params('Q.1');
    const stageN = p.stage;
    const rand = nextTrialRandom('Q.1');
    // Lot R (L R-25) : ordre fixe (a, m, s, i, r, puis o, l, u, f, n, v, puis b, p, d, t...), avec révision.
    const latinPool = letterPoolForLevel(p.level).map((l) => l.toUpperCase());
    const alphabet = AR.pickContent(ALPHABET, AR.ALPHABET_AR);
    const fixedPool = AR.pickContent(latinPool, AR.ALPHABET_AR.slice(0, latinPool.length + (latinPool.length >= 26 ? 2 : 0)));
    const letters = fixedPool;
    const initial = p.level > 300 && rand() < 0.5;
    const found = initial ? rPick(rand, pool('Q.1', (c) => (AR.inArabic() ? AR.arabicOneWord(c, 2, 9) && alphabet.includes(AR.arabicOneWord(c, 2, 9)[0]) : ALPHABET.includes(c.letter) && !c.fr.includes(' ')))) : null;
    const concept = found && AR.inArabic() ? { ...found, letter: arabicText(found.fr)[0] } : found;
    const q1State = getTrialState('Q.1');
    // Ordre fixe (L R-25) : on repart de « a » au début de chaque étape, puis chaque niveau de
    // l'étape décale la lettre de départ pour travailler tout le vivier ; les essais avancent ensuite
    // d'une lettre à chaque fois.
    const stageStarts = [1, 1, 51, 151, 301, 501, 751];
    const stageOffset = Math.max(0, Math.round(Number(p.level) || 1) - (stageStarts[stageN] || 1));
    const letter = concept ? concept.letter : letters[((q1State.trialCount || 0) + stageOffset) % letters.length];
    const casing = letterCasing(stageN, rand);
    const basePool = letters.includes(letter) ? letters : alphabet;
    const count = wantChoices(p) - 1;
    const others = stageN >= 3
      ? pickCloseDistractors(basePool, { count, correct: letter, key: (l) => l, family: letterFamilyFor(letter), stage: stageN, rand })
      : rSample(rand, basePool.filter((l) => l !== letter), count);
    if (!others.length && basePool.length > 1) others.push(...rSample(rand, basePool.filter((l) => l !== letter), 1));
    // La consigne suit la casse du modèle affiché (L Q-18).
    const ask = askTx('Q.1', concept ? `Par quelle lettre commence « ${arabicText(concept.fr)} » ?` : `Montre le ${applyCase(letter, casing.model)}`, p);
    const askSay = concept ? ask : askTx('Q.1', `Montre le ${nomLettre(applyCase(letter, casing.model))}`, p); // Lot AJ : « وري حرف الميم »
    setTimeout(() => speak(askSay), 300);
    const after = h('div', { class: 'row center' });
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, ask, btn('🔊', () => speak(askSay), 'ghost tiny')),
      concept ? h('div', { class: 'big-card' }, conceptVisual(concept, { style: 'best' })) : null,
      h('div', { class: 'letters' }, choiceBoard({ gameId: 'Q.1', targetId: letter, targetWord: nomLettre(applyCase(letter, casing.answer)), choices: [letter, ...others].map((l) => ({ emoji: applyCase(l, casing.answer), word: applyCase(l, casing.answer), correct: l === letter, targetId: l })), cols: Math.min(4, others.length + 1), praise: praiseTx('Q.1', 'Bravo !', p), onAnswer: (first, choice, outcome) => {
        rateFromOutcome('Q.1', outcome, { item: letter, meta: { mode: concept ? 'initiale' : 'receptif', level: p.level, stage: stageN, modelCase: casing.model, answerCase: casing.answer } });
        after.replaceChildren(nextBtn(next));
      } })),
      after);
  });
}

// ---------- R.1 : dénombrer de 1 à 20 objets variés, pointage un à un (L Q-19) ----------
function r1() {
  return trialLoop((next) => {
    const p = params('R.1');
    const stageN = p.stage;
    const rand = nextTrialRandom('R.1');
    const n = rInt(rand, 1, Math.min(20, p.maxCount));
    const categories = ['fruits', 'jouets', 'ferme', 'vehicules', 'legumes'];
    const thing = rPick(rand, pool('R.1', (c) => categories.includes(c.cat)));
    const scattered = stageN >= 3;
    const withOthers = stageN >= 4;
    const otherPool = withOthers
      ? pool('R.1', (c) => categories.includes(c.cat) && c.id !== thing.id && c.emoji !== thing.emoji)
      : [];
    const other = otherPool.length ? rPick(rand, otherPool) : null;
    // Étape 4 et plus : on ne compte qu'une seule sorte d'objet (L Q-19).
    // « شحال من » et « كم » demandent le singulier : pas de pluriel à deviner en arabe.
    const word = arabicText(thing.fr);
    const ask = AR.inArabic() ? (withOthers && other ? `عد فقط: ${word}` : (getActiveLang() === 'dr' ? `شحال من ${word}؟` : `كم ${word} هنا؟`)) : askTx('R.1', withOthers && other
      ? `Compte seulement les ${frPlural(thing.fr).toLowerCase()}`
      : `Compte les ${frPlural(thing.fr).toLowerCase()}`, p);
    let counted = 0;
    const after = h('div', { class: 'stack' });
    const makeToken = (isOther) => {
      const el = h('button', { type: 'button', class: `count-token${isOther ? ' count-other' : ''}` }, (isOther ? other : thing).emoji);
      if (isOther) return el; // un objet d'une autre sorte ne compte pas, sans rouge ni son d'échec
      el.onclick = () => {
        if (el.classList.contains('counted')) return;
        counted += 1;
        el.classList.add('counted');
        el.append(h('span', { class: 'count-badge' }, String(counted)));
        speak(String(counted));
        if (counted === n) {
          setTimeout(() => speak(`Il y en a ${n}`), 700);
          after.replaceChildren(ratingPanel('R.1', { item: String(n), meta: { level: p.level, stage: stageN, objet: thing.fr, autres: other ? other.fr : null }, labels: { plus: 'Compté juste à voix haute ✅' }, onRated: next }));
        }
      };
      return el;
    };
    const tokens = Array.from({ length: n }, () => makeToken(false));
    if (withOthers && other) {
      const distractN = Math.min(n >= 2 ? 2 : 1, rInt(rand, 1, 2));
      for (let i = 0; i < distractN; i += 1) {
        const middle = Math.max(0, Math.min(tokens.length, Math.floor(tokens.length / 2)));
        tokens.splice(middle, 0, makeToken(true)); // au milieu des objets à compter
      }
    }
    return h('div', { class: 'stack' }, h('p', { class: 'ask' }, ask), h('div', { class: `count-mat${scattered ? ' scattered' : ''}` }, tokens), after);
  });
}

// ---------- R.2 : chiffre ↔ quantité jusqu'à 20, additions (étape 5), « Il en reste combien ? » (étape 6) (L Q-19) ----------
function r2() {
  return trialLoop((next) => {
    const p = params('R.2');
    const stageN = p.stage;
    const rand = nextTrialRandom('R.2');
    const max = Math.min(20, p.maxCount);
    const thing = rPick(rand, pool('R.2', (c) => ['fruits', 'jouets', 'ferme', 'legumes'].includes(c.cat)));
    const remain = stageN >= 6;
    const addition = !remain && p.level > 500 && rand() < 0.5;
    let total; let ask; let visual; let remove = 0;
    // Objets restants barrés en gris (classes neutres, jamais de rouge).
    const group = (k, gone = 0) => h('div', { class: 'object-group' }, Array.from({ length: k }, (_, i) => (i < gone ? h('span', { class: 'count-gone count-crossed' }, thing.emoji) : h('span', {}, thing.emoji))));
    // L S-06 : le moteur choisit le nombre-cible (la quantité) ; repli sur l'ancien tirage sinon.
    const totalsPool = [];
    const minTotal = remain ? 1 : (addition ? 2 : 1);
    const maxTotal = remain ? Math.max(1, max - 1) : (addition ? Math.max(2, max) : Math.max(1, max));
    for (let x = minTotal; x <= maxTotal; x += 1) totalsPool.push(String(x));
    const fallbackTotal = remain ? String(rInt(rand, 1, maxTotal)) : (addition ? String(rInt(rand, 2, Math.max(2, maxTotal))) : String(rInt(rand, 1, maxTotal)));
    const pickedTotal = engineTarget('R.2', totalsPool, rand, () => fallbackTotal);
    total = Number(pickedTotal.id);
    if (!Number.isFinite(total) || total < minTotal || total > maxTotal) total = Number(fallbackTotal);
    if (remain) {
      const start = rInt(rand, total + 1, Math.max(total + 1, max));
      remove = start - total;
      ask = askTx('R.2', 'Il en reste combien ?', p);
      visual = group(start, remove);
    } else if (addition) {
      const a = rInt(rand, 1, Math.max(1, Math.min(Math.floor(max / 2), total - 1)));
      const b = total - a;
      ask = askTx('R.2', 'Combien en tout ?', p);
      visual = h('div', { class: 'addition' }, group(a), h('span', { class: 'op' }, '+'), group(b));
    } else {
      ask = askTx('R.2', 'Combien ?', p);
      visual = group(total);
    }
    // R.2 : 5 nombres proches au plus (total - 2, - 1, + 1, + 2, + 3), donc 6 images au plus.
    const near = [total - 2, total - 1, total + 1, total + 2, total + 3].filter((x) => x >= 1 && x <= 20);
    const others = rSample(rand, near, wantChoices(p) - 1);
    const after = h('div', { class: 'row center' });
    return h('div', { class: 'stack' },
      h('p', { class: 'ask' }, ask),
      visual,
      h('div', { class: 'letters' }, choiceBoard({ gameId: 'R.2', targetId: String(total), targetWord: String(total), choices: [total, ...others].map((x) => ({ emoji: String(x), correct: x === total, targetId: String(x), word: String(x) })), cols: Math.min(4, others.length + 1), praise: praiseTx('R.2', 'Bravo !', p), onAnswer: (first, choice, outcome) => {
        rateFromOutcome('R.2', outcome, { item: String(total), meta: { addition, remain, remove, level: p.level, stage: stageN } });
        after.replaceChildren(nextBtn(next));
      } })),
      after);
  });
}

// ---------- T.2 / T.3 : mots illustrés de plus en plus longs (PAPA, MAMA et le prénom d'abord) (L Q-02, Q-20) ----------
const plain = (word) => word.normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();
function wordFor(goalId, rand) {
  const p = params(goalId);
  if (p.level <= 25) return rPick(rand, [{ fr: AR.pickContent('papa', 'بابا'), emoji: '👨' }, { fr: AR.pickContent('mama', 'ماما'), emoji: '👩' }, { fr: childName().toLowerCase(), emoji: '👧' }].filter((x) => !/\s/.test(x.fr.trim()))); // « mon enfant » (sans prénom) : une lettre vide
  const maxLen = p.level <= 150 ? 4 : (p.level <= 500 ? 6 : 10);
  if (AR.inArabic()) { const c = rPick(rand, pool(goalId, (x) => AR.arabicOneWord(x, 3, maxLen))); return { ...c, mot: c.fr, fr: AR.arabicOneWord(c, 3, maxLen) }; }
  return rPick(rand, pool(goalId, (c) => /^[a-zà-ÿœ]+$/i.test(c.fr) && plain(c.fr).length <= maxLen && plain(c.fr).length >= 3));
}
// Lettres pièges (L Q-20) : 1 ou 2 à l'étape 3, 2 à l'étape 4, 3 aux étapes 5 et 6.
function trapLetterCount(stage, rand) {
  if (stage <= 2) return 0;
  if (stage === 3) return rInt(rand, 1, 2);
  if (stage === 4) return 2;
  return 3;
}
const trapsFor = (word, stage, rand) => {
  const n = trapLetterCount(stage, rand);
  if (!n) return [];
  return rSample(rand, AR.pickContent(ALPHABET, AR.TRAP_LETTERS_AR).filter((l) => !word.includes(l)), n);
};

function t2(ctx) {
  const stage = h('div', { class: 'stack' });
  let memory = null;
  const clearMemory = () => { if (memory) { memory.cleanup(); memory = null; } };
  if (ctx && typeof ctx.onCleanup === 'function') ctx.onCleanup(clearMemory);
  const draw = () => {
    clearMemory();
    const p = params('T.2');
    const stageN = p.stage;
    const rand = nextTrialRandom('T.2');
    const concept = wordFor('T.2', rand);
    const word = plain(concept.fr);
    let filled = 0;
    let replayed = false;
    const traps = trapsFor(word, stageN, rand);
    const slots = [...word].map(() => h('span', { class: 'slot' }, ''));
    // Les lettres pièges portent la classe « trap » (comme la version hors ligne), sans style rouge.
    const tiles = rShuffle(rand, [...[...word].map((letter) => ({ letter, trap: false })), ...traps.map((letter) => ({ letter, trap: true }))]).map(({ letter, trap }) => {
      const tile = h('button', { type: 'button', class: `magnet${trap ? ' trap' : ''}` }, letter);
      tile.onclick = () => {
        if (letter !== word[filled]) { tile.classList.add('wiggle-soft'); setTimeout(() => tile.classList.remove('wiggle-soft'), 400); return; }
        slots[filled].textContent = letter; slots[filled].classList.add('on');
        tile.style.visibility = 'hidden';
        filled += 1;
        const nom = speak(nomLettre(letter)); // Lot AJ : le nom en entier, puis le mot
        if (filled === word.length) nom.then(() => speak(concept.fr));
      };
      return tile;
    });
    const visual = h('div', { class: 'big-card' }, concept.id ? conceptVisual(concept, { style: 'best' }) : h('span', { class: 'emoji' }, concept.emoji));
    // Modèle écrit : visible aux étapes 1 à 3, caché à l'étape 4 avec « 👀 Revoir », absent à l'étape 5 et plus.
    let modelEl = null;
    if (stageN <= 3) modelEl = h('div', { class: 'model-word' }, word);
    else if (stageN === 4) {
      const block = memoryModel(stageN, h('div', { class: 'model-word' }, word), () => { replayed = true; });
      modelEl = block.element;
      memory = block.memory;
    }
    const copyBox = stageN <= 3 ? h('details', {}, h('summary', {}, 'Copie sous le modèle'), copyCanvas(word)) : null;
    stage.replaceChildren(...[
      visual, modelEl, h('div', { class: 'slots' }, slots), h('div', { class: 'magnet-row' }, tiles), copyBox,
      ratingPanel('T.2', { item: concept.fr, labels: { plus: 'Mot reconstitué ✅' }, onRated: draw, autoHelp: () => replayed }),
    ].filter(Boolean));
  };
  draw();
  return stage;
}

function t3(ctx) {
  const stage = h('div', { class: 'stack' });
  let memory = null;
  const clearMemory = () => { if (memory) { memory.cleanup(); memory = null; } };
  if (ctx && typeof ctx.onCleanup === 'function') ctx.onCleanup(clearMemory);
  const draw = () => {
    clearMemory();
    const p = params('T.3');
    const stageN = p.stage;
    const rand = nextTrialRandom('T.3');
    const concept = wordFor('T.3', rand);
    const word = plain(concept.fr);
    let index = 0;
    let replayed = false;
    const traps = trapsFor(word, stageN, rand);
    const entries = [...word].map((letter, i) => ({ letter, i, trap: false })).concat(traps.map((letter) => ({ letter, i: -1, trap: true })));
    // Étape 3 et plus : les lettres sont mélangées avec les pièges ; les pièges ne font pas avancer.
    const rowEntries = stageN >= 3 ? rShuffle(rand, entries) : entries;
    const row = h('div', { class: 'spell-row', dir: wordDir(word) }, rowEntries.map(({ letter, i, trap }) => h('button', { type: 'button', class: `letter-card small${trap ? ' trap' : ''}`, onclick: async (e) => {
      const card = e.currentTarget; // gardé : le navigateur l'efface dès la fin du toucher
      if (i < 0) { card.classList.add('wiggle-soft'); setTimeout(() => card.classList.remove('wiggle-soft'), 400); return; }
      if (i !== index) return;
      index += 1;
      card.classList.add('lit');
      await speak(nomLettre(letter));
      if (index === word.length) speak(concept.fr);
    } }, letter)));
    const visual = h('div', { class: 'big-card' }, concept.id ? conceptVisual(concept, { style: 'best' }) : h('span', { class: 'emoji' }, concept.emoji));
    // Même règle de modèle écrit que T.2 : visible étapes 1-3, caché étape 4, absent étape 5 et plus.
    let modelEl = null;
    if (stageN <= 3) modelEl = h('div', { class: 'model-word' }, word);
    else if (stageN === 4) {
      const block = memoryModel(stageN, h('div', { class: 'model-word' }, word), () => { replayed = true; });
      modelEl = block.element;
      memory = block.memory;
    }
    stage.replaceChildren(...[
      visual, modelEl, h('p', { class: 'note' }, 'L’enfant pointe chaque lettre en la disant.'), row,
      ratingPanel('T.3', { item: concept.fr, labels: { plus: 'Épelé correctement ✅' }, onRated: draw, autoHelp: () => replayed }),
    ].filter(Boolean));
  };
  draw();
  return stage;
}

export const ONLINE_EXERCISES = {
  'B.1': b1, 'B.2': b2, 'B.3': b3, 'B.4': pairsGame('B.4', false), 'C.4': pairsGame('C.4', true),
  'B.5': sortGame('B.5', FUNCTIONS), 'B.6': sortGame('B.6', GROUPS),
  'C.2': c2, 'C.3': c3, 'G.1': g1, 'Q.1': q1, 'R.1': r1, 'R.2': r2, 'T.2': t2, 'T.3': t3,
};
export const catalogSize = () => CATALOG.length;
