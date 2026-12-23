// ex-online.js — Exercices enrichis du mode connecté : ils puisent dans le catalogue de 300+ mots et suivent le niveau (1 → 1000).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Lot Q (v10.87) : distracteurs proches par étape, modèle caché avec « 👀 Revoir », lettres pièges,
// consignes négatives ou en plusieurs critères (L Q-01, Q-02, Q-10 à Q-20).
// Lot AL (A12) : outils communs dans jeux-outils.js ; dénommer, reconstituer et épeler (G.1, T.2, T.3) dans ex-online-mots.js.
// Dépendances : jeux-outils.js, ex-online-mots.js, util.js, speech.js, aba.js, widgets.js, ex-visual.js, levels.js, lot-q.js…
// API exportée : frPlural, ONLINE_EXERCISES, catalogSize.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a12.mjs et e2e généraux.
// Exercices enrichis du mode connecté : ils puisent dans le catalogue de 300+ mots et suivent le niveau (1 → 1000).
// Hors ligne, spaces.js garde les exercices d'origine (aucune erreur réseau ne coupe un exercice).
import { h, btn, dayKey } from './util.js';
import { speak, direBientot, sayWordIn } from '../speech.js';
import { nomLettre } from './lettres-arabe.js'; // Lot AJ
import { ratingPanel } from './aba.js';
import { rateFromOutcome, outcomeFromErrors } from './auto-rating.js';
import { choiceBoard, sorter, praise, autoNext } from './widgets.js';
import { trialLoop, buildPuzzle, autresReponses } from './ex-visual.js';
import { nearDigits, siAffiche, boutonEncore } from './ex-academic.js';
import { levelOf, nextTrialRandom, rPick, rSample, rShuffle, rInt } from './levels.js';
import { CATALOG, FUNCTIONS, GROUPS, slug, memeCouleur, memeFonction, memeLieu } from './catalog.js';
import { groupesDits } from './consignes-darija.js';
import { conceptVisual, fetchOnlineVisuals, prefetch } from './online-bank.js';
import { hasPhoto } from './visuals.js';
import { PAIRS } from './content.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { pickCloseDistractors, letterFamilyFor, letterCasing, applyCase, repondAussi } from './lot-q.js';
import { letterPoolForLevel } from './lot-r-exercices.js';
import { getTrialState, previewCelebration } from './choice-trial.js';
import { exTx, exInstruction, exPraise } from './ex-i18n.js';
import { getActiveLang } from './section-i18n.js';
import { arabicText, sansHomonymes } from './ecran-arabe.js';
import * as AR from './contenu-arabe.js'; // Lot AE
import {
  P as params, pool, choixVoulus as wantChoices, engineTarget, turnFor, memoryModel, chainCleanup, memeImage, imagesUniques, visibles,
  groupesVisibles, imagesPropres, boitesSansDouble, vaAussi, boutonEnregistrer, consigneOrdre, nextBtn, emojiTile,
} from './jeux-outils.js';
import { MOTS_EXERCISES } from './ex-online-mots.js';
import { avecSon, consigneDuJeu } from './consigne-dite.js'; // 11.07 (réponse 5)

// v10.45 : « Compte les voitures » (et non « les voiture »). Pluriel français simple ; dans « pomme de terre », seul le 1er mot change.
const IRREGULAR_PLURAL = { oeil: 'yeux', œil: 'yeux', bal: 'bals', pneu: 'pneus', bleu: 'bleus', chou: 'choux', genou: 'genoux', bijou: 'bijoux', caillou: 'cailloux', hibou: 'hiboux', jouet: 'jouets', 'chou-fleur': 'choux-fleurs' };
const TOUT_S_ACCORDE = /^(?:poisson rouge|train électrique)$/i; // Lot AL (A12-27) : « poissons rouges », mais « pommes de terre »
export function frPlural(word = '') {
  if (TOUT_S_ACCORDE.test(word)) return String(word).split(' ').map((mot) => frPlural(mot)).join(' ');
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
const retryBtn = (next) => btn('➜ Essai suivant', next, 'primary'); // après une erreur, l'adulte aide puis continue
// Un mot hors catalogue (paires, etc.) devient un « concept » : ses pictogrammes sont cherchés par son nom.
const asConcept = (x) => ({ id: slug(x.fr), fr: x.fr, emoji: x.emoji, wiki: x.fr.charAt(0).toUpperCase() + x.fr.slice(1) });
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

// Lot S (L S-13) : consignes et félicitations traduites, avec l'étape et un tour déterministe.
const askTx = (goalId, fr, p) => exInstruction(fr, getActiveLang(), { stage: (p && p.stage) || 1, turn: turnFor(goalId) });
const praiseTx = (goalId, fr, p) => exPraise(fr, getActiveLang(), { stage: (p && p.stage) || 1, turn: turnFor(goalId) });

// ---------- B.1 : même objet, deux représentations différentes selon l'étape (L Q-01, Q-02, Q-10) ----------
function b1() {
  return trialLoop((next, ecrire) => {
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
    const others = pickCloseDistractors(items.filter((c) => !memeImage(c, target)), { count: wantChoices(p) - 1, correct: target, key: (c) => c.id, family: (c) => c.cat, stage: stageN, rand }); // Lot AL (A11-28)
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
      ecrire(ask),
      modelEl,
      boardEl,
      after);
  });
}

// ---------- B.2 : puzzle d'une vraie photo ou d'un pictogramme, de 4 à 20 pièces (L Q-11) ----------
// Lot AL (A12-07) : la page a le droit de montrer une image gardée dans le téléphone (« blob: »), pas de la relire avec fetch.
async function photoDuPuzzle(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return createImageBitmap(img);
}
function b2(ctx) {
  const area = h('div', { class: 'puzzle-area' });
  const result = h('div', { class: 'stack' });
  const title = h('p', { class: 'ask' });
  const ecrire = consigneDuJeu();
  const previewBox = h('div', { class: 'row center' });
  let memory = null;
  let tour = 0; // jeu quitté, ou « Autre puzzle » touché deux fois : l'image attendue ne s'installe plus
  const clearMemory = () => { if (memory) { memory.cleanup(); memory = null; } };
  if (ctx && typeof ctx.onCleanup === 'function') ctx.onCleanup(() => { tour = -1; clearMemory(); });
  const start = async () => {
    if (tour < 0) return;
    tour += 1;
    const moi = tour;
    clearMemory();
    area.replaceChildren();
    result.replaceChildren();
    previewBox.replaceChildren();
    let replayed = false;
    const p = params('B.2');
    const stageN = p.stage;
    const rand = nextTrialRandom('B.2');
    const concept = rPick(rand, pool('B.2', (c) => ['ferme', 'sauvages', 'vehicules', 'fruits', 'jouets', 'lieux', 'nature'].includes(c.cat)));
    ecrire(exTx(`Puzzle : ${concept.fr}`, getActiveLang()), { ligne: title }); // 11.07 (réponse 5) : « Puzzle : citron », le mot est dit
    // Aperçu du puzzle : toujours visible aux étapes 1 à 3 ; à partir de l'étape 4, il se cache (L Q-02).
    const visuel = conceptVisual(concept, { style: 'best' });
    const preview = h('div', { class: 'big-card model-card' }, visuel);
    if (stageN >= 4) {
      const block = memoryModel(stageN, preview, () => { replayed = true; });
      memory = block.memory;
      previewBox.replaceChildren(block.element);
    } else {
      previewBox.replaceChildren(preview);
    }
    // Lot AL (A12-06) : les morceaux montrent l'image du modèle : la photo de la famille, sinon la photo en ligne, sinon le dessin du mot.
    let source = concept;
    let url = hasPhoto(`obj:${concept.id}`) ? visuel.querySelector('img')?.src : '';
    if (!url) {
      const visuals = await Promise.race([fetchOnlineVisuals(concept), new Promise((r) => setTimeout(() => r(null), 2500))]);
      url = visuals && (visuals.photo || visuals.pictos[0]);
    }
    if (url) { try { source = await photoDuPuzzle(url); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_image_illisible_dessin', { module: 'modules/ex-online.js', sev: 'warn' }); } }
    if (moi !== tour) return;
    buildPuzzle(area, source, p.pieces, () => {
      sayWordIn(concept.fr, getActiveLang()); speak('Bravo, le puzzle est fini !'); // Lot AF : le mot, puis le bravo
      const alone = h('input', { type: 'checkbox', checked: true });
      result.replaceChildren(praise(exTx('Puzzle terminé !', getActiveLang())),
        h('label', { class: 'check' }, alone, ' Réalisé sans aide physique'),
        boutonEnregistrer('Enregistrer et puzzle suivant', () => {
          const helped = !alone.checked || replayed;
          const prompt = !alone.checked ? 'physique' : (replayed ? 'aide-visuelle' : null);
          return rateFromOutcome('B.2', { erred: false, helped, prompt }, { item: concept.id, meta: { pieces: p.pieces, level: p.level, stage: stageN, game: 'puzzle' } });
        }, start));
    });
  };
  requestAnimationFrame(start);
  return h('div', { class: 'stack' }, title, previewBox, area, result, btn('🔀 Autre puzzle', start, 'ghost'));
}

// ---------- B.3 : 1 000 modèles procéduraux (tours, alignements, alternances, pyramides) (L Q-02, Q-12) ----------
const CUBE_COLORS = [['#E57373', 'rouge'], ['#64B5F6', 'bleu'], ['#FFD54F', 'jaune'], ['#81C784', 'vert'], ['#BA68C8', 'violet'], ['#FFB74D', 'orange']];
function b3(ctx) {
  const ecrire = consigneDuJeu();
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
    ecrire(exTx('Fais pareil avec tes vrais cubes sur la table.', getActiveLang()), { debut: exTx('Fais pareil', getActiveLang()) }), stage, // 11.07 (réponses 2 et 5)
    btn('🔀 Nouveau modèle', draw, 'ghost'),
    ratingPanel('B.3', { item: () => current, labels: { plus: 'Fidèle ✅', minus: 'Non fidèle 🌱' }, onRated: siAffiche(stage, draw), autoHelp: () => replayed }));
}

// ---------- B.4 / C.4 : 80 paires logiques, de 2 à 8 choix, familles proches (L Q-01, Q-02, Q-13) ----------
function pairsGame(goalId, spoken) {
  return () => trialLoop((next, ecrire) => {
    const p = params(goalId);
    const stageN = p.stage;
    const rand = nextTrialRandom(goalId);
    const paires = visibles(PAIRS, (x) => [x.a.fr, x.b.fr], 8); // Lot AL (A12-10)
    const reachable = paires.slice(0, Math.max(12, Math.round(paires.length * p.catalogShare)));
    // L S-06 : le moteur choisit la paire-cible ; repli sur l'ancien tirage si sa réponse est vide.
    const pickedPair = engineTarget(goalId, reachable.map((x) => x.id), rand, () => rPick(rand, reachable).id);
    const pair = reachable.find((x) => x.id === pickedPair.id) || rPick(rand, reachable);
    // Lot AL : un piège n'a ni le mot de la bonne réponse, comme il s'écrit dans la langue de l'enfant (A10-35), ni une image qui
    // irait aussi avec le départ (A11-17, A15-03).
    const candidats = [pair, ...autresReponses(pair, paires).filter((x) => !vaAussi(pair.a, x.b))].map((x) => ({ id: slug(x.b.fr), fr: x.b.fr, paire: x }));
    const poolPairs = sansHomonymes(candidats, getActiveLang()).map((c) => c.paire).filter((x, i, l) => l.findIndex((y) => y.b.fr === x.b.fr) === i);
    const others = pickCloseDistractors(poolPairs, { count: wantChoices(p) - 1, correct: pair, key: (x) => x.id, family: (x) => x.fam, stage: stageN, rand });
    const visual = (x) => () => conceptVisual(asConcept(x), { style: 'picto' });
    const ask = askTx(goalId, spoken ? `Montre-moi ce qui va avec : ${pair.a.fr}` : 'Qu’est-ce qui va avec ?', p);
    // C.4 étape 4 et plus : consigne seulement entendue, aucun texte ni image de départ (L Q-13).
    const askMasked = spoken && stageN >= 4;
    if (spoken) direBientot(ask);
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
      spoken ? h('p', { class: 'ask' }, askMasked ? null : ask, btn('🔊', () => speak(ask), 'ghost tiny')) : ecrire(ask), // B.4 : 11.07 (réponse 5)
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
function sortGame(goalId, tous) {
  return (ctx) => {
    // Lot AL (A12-14) : les essais s'écrivent quand tout est rangé. Avant, la montée de niveau effaçait le plateau au milieu.
    // Jeu quitté ou application fermée avant la fin : ce qui est rangé est gardé quand même.
    let noter = () => {};
    const enFond = () => { if (document.visibilityState === 'hidden') noter(); };
    document.addEventListener('visibilitychange', enFond);
    ctx?.onCleanup?.(() => { document.removeEventListener('visibilitychange', enFond); noter(); });
    return trialLoop((next, ecrire) => sortBoard(goalId, tous, next, (fn) => { noter = fn; }, ecrire));
  };
}
function sortBoard(goalId, tous, next, quandInterrompu, ecrire) {
  const groups = groupesVisibles(groupesDits(tous, getActiveLang()));
  const p = params(goalId);
  const stageN = p.stage;
  const rand = nextTrialRandom(goalId);
  const order = SORT_NEIGHBORS[goalId] || [];
  const ordered = [...order.map((id) => groups.find((g) => g.id === id)).filter(Boolean), ...groups.filter((g) => !order.includes(g.id))];
  let eligible = ordered.filter((g) => g.items.length >= p.perBox);
  if (eligible.length < p.boxes) eligible = ordered.filter((g) => g.items.length >= Math.min(p.perBox, 2));
  if (eligible.length < p.boxes) eligible = ordered.filter((g) => g.items.length >= 2);
  if (!eligible.length) eligible = ordered;
  // Lot AL (A11-22, A15-01) : à toutes les étapes, aucune image n'a sa place dans deux boîtes affichées. À partir de l'étape 3,
  // les boîtes se suivent dans la liste : elles se ressemblent.
  const depart = rInt(rand, 0, eligible.length - 1);
  const chosen = boitesSansDouble(stageN >= 3 ? [...eligible.slice(depart), ...eligible.slice(0, depart)] : rShuffle(rand, eligible), p.boxes, p.perBox);
  const erres = new Set(); // objets posés d'abord dans une mauvaise boîte
  const ranges = new Set(); // objets rangés, pas encore notés
  let dernier = null;
  let ecriture = Promise.resolve();
  const noter = () => {
    const faits = [...ranges];
    ranges.clear();
    ecriture = ecriture.then(async () => {
      for (const item of faits) {
        try { await rateFromOutcome(goalId, outcomeFromErrors(erres.has(item) ? 1 : 0), { item: item.bin, meta: { object: item.fr, level: p.level, stage: stageN, game: 'tri' } }); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_tri_non_enregistre', { module: 'modules/ex-online.js', sev: 'error' }); }
      }
    });
    return ecriture;
  };
  quandInterrompu(noter);
  // Le plateau suivant. Après une montée de niveau, spaces.js relance le jeu lui-même : un plateau dessiné ici serait effacé
  // sous les doigts de l'enfant. S'il ne vient pas, on continue.
  const suite = async () => {
    await noter();
    if (after.isConnected && levelOf(goalId).currentLevel > p.level) await new Promise((ok) => { setTimeout(ok, 8000); });
    if (after.isConnected) next();
  };
  // Le même dessin n'est jamais dans deux boîtes, et chaque boîte a tous ses objets (avant, il en manquait un certains jours).
  const items = chosen.flatMap((g) => rSample(rand, imagesPropres(g, chosen), p.perBox)
    .map((c) => ({ emoji: c.emoji, fr: c.fr, bin: g.id, render: () => conceptVisual(c, { style: 'picto' }) })));
  prefetch(chosen.flatMap((g) => g.items));
  const after = h('div', { class: 'row center' });
  return h('div', { class: 'stack' },
    // 11.07 (réponses 2 et 5). En darija, une autre formulation du jeu prend la place de celle qui n'a pas encore son son.
    ecrire(avecSon(askTx(goalId, 'Range chaque image dans la bonne boîte.', p), exTx('Range chaque image dans la bonne boîte.', getActiveLang()))),
    sorter({
      bins: chosen.map((g) => ({ id: g.id, emoji: g.items[0].emoji, fr: g.label })), items,
      onPlace: (correct, item) => {
        if (!correct) { erres.add(item); return; }
        ranges.add(item);
        dernier = item;
      },
      onDone: () => {
        // La fête du plateau : celle du dernier objet rangé, comme avant.
        const erreur = erres.has(dernier);
        const fete = previewCelebration(goalId, { targetId: dernier.bin, result: erreur ? 'minus' : 'plus', day: dayKey(), kind: 'target', stage: stageN, hadError: erreur });
        speak(praiseTx(goalId, 'Bravo, tout est rangé !', p));
        after.replaceChildren(praise(praiseTx(goalId, 'Tout est rangé !', p)), autoNext(suite, { delay: 2500, celebration: fete }));
        noter();
      },
    }),
    after);
}

// ---------- C.2 : désigner par catégorie, fonction, couleur, négation, lieu, puis 2 critères (L Q-01, Q-15) ----------
const FN_LABEL = Object.fromEntries(FUNCTIONS.map((f) => [f.id, f.label.toLowerCase()]));
// Lieu du catalogue → début de phrase naturel (le mot du lieu reste toujours présent).
const PLACE_PHRASE = { cuisine: 'dans la cuisine', ferme: 'dans la ferme', savane: 'dans la savane', dehors: 'dehors', chambre: 'dans la chambre', maison: 'dans la maison', 'salle de bain': 'dans la salle de bain', école: "à l'école" };
// Ce qui se mange : fruits, légumes et plats (les boissons ne se mangent pas).
const isEdible = (c) => ['fruits', 'legumes', 'repas'].includes(c.cat) && c.fn !== 'boire';
const COULEUR_AU_FEMININ = { vert: 'verte', bleu: 'bleue', blanc: 'blanche', noir: 'noire', violet: 'violette', gris: 'grise' };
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
      // Lot AL (A12-34) : question de couleur ; un mot dont la couleur n'est pas écrite est peut-être de la couleur demandée.
      : pickCloseDistractors(wrong.filter((c) => c.color || !/color/i.test(kind) || (kind === 'catColor' && c.cat !== target.cat)), { count: wantChoices(p) - 1, correct: target, key: (c) => c.id, family: closeFamily, stage: stageN, rand });
    // Lot AL (A12-20) : « de couleur verte ». Dans les autres langues, la phrase reste celle qui a sa traduction.
    if (getActiveLang() === 'fr') ask = ask.replace(/( de couleur )(\S+)$/, (t, debut, c) => debut + (COULEUR_AU_FEMININ[c] || c));
    ask = askTx('C.2', ask, p);
    direBientot(ask);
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
    const objects = imagesUniques(rShuffle(rand, pool('C.3', (c) => c.cat !== 'lieux' && c.cat !== 'formes', gridSize))).slice(0, gridSize);
    const targets = rSample(rand, objects, steps);
    const ask = askTx('C.3', consigneOrdre(targets.map((t) => t.fr)), p);
    const order = [];
    const after = h('div', { class: 'stack' });
    direBientot(ask);
    const grid = h('div', { class: 'choices', style: { '--cols': gridSize > 4 ? 4 : 2 } }, objects.map((o) => h('button', { type: 'button', class: 'choice', onclick: (e) => {
      if (order.length >= targets.length || order.includes(o.id)) return; // Lot AL (A12-04) : la même image touchée deux fois n'est pas un deuxième choix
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
    direBientot(askSay);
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
function r1(ctx) {
  return trialLoop((next, ecrire) => {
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
    const ask = AR.inArabic() ? (withOthers && other ? (getActiveLang() === 'dr' ? `نعدو غير ${word}` : `نعدّ فقط: ${word}`) : (getActiveLang() === 'dr' ? `شحال من ${word}؟` : `كم ${word} هنا؟`)) : askTx('R.1', withOthers && other
      ? `Compte seulement les ${frPlural(thing.fr).toLowerCase()}`
      : `Compte les ${frPlural(thing.fr).toLowerCase()}`, p);
    let counted = 0;
    const after = h('div', { class: 'stack' });
    const makeToken = (isOther) => {
      const el = h('button', { type: 'button', class: `count-token${isOther ? ' count-other' : ''}` }, h('span', { style: { '--vs': '50px', display: 'grid' }, class: 'token-image' }, emojiTile(isOther ? other : thing))); // Lot AL (A12-22) : l'image du mot demandé (une datte, pas un palmier)
      if (isOther) return el; // un objet d'une autre sorte ne compte pas, sans rouge ni son d'échec
      el.onclick = () => {
        if (el.classList.contains('counted')) return;
        counted += 1;
        el.classList.add('counted');
        el.append(h('span', { class: 'count-badge' }, String(counted)));
        speak(String(counted), { garder: true }); // Lot AL (A03-18) : un enfant rapide entend tous les nombres
        if (counted === n) {
          direBientot(`Il y en a ${n}`, {}, 700);
          after.replaceChildren(ratingPanel('R.1', { item: String(n), meta: { level: p.level, stage: stageN, objet: thing.fr, autres: other ? other.fr : null }, labels: { plus: 'Compté juste à voix haute ✅' }, onRated: siAffiche(after, next) }), boutonEncore(ctx, next));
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
    return h('div', { class: 'stack' }, ecrire(ask), h('div', { class: `count-mat${scattered ? ' scattered' : ''}` }, tokens), after); // 11.07 (réponse 5)
  });
}

// ---------- R.2 : chiffre ↔ quantité jusqu'à 20, additions (étape 5), « Il en reste combien ? » (étape 6) (L Q-19) ----------
function r2() {
  return trialLoop((next, ecrire) => {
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
      ask = avecSon(askTx('R.2', 'Combien ?', p), askTx('R.2', 'Combien en tout ?', p)); // 11.07 (réponse 5) : « شحال بالكل؟ » a son son, « شحال؟ » non
      visual = group(total);
    }
    // R.2 : 5 nombres proches au plus, donc 6 images au plus. Lot AL (A14-04) : la réponse n'est plus toujours au même rang.
    const others = nearDigits(total, Math.min(6, wantChoices(p)), rand);
    const after = h('div', { class: 'row center' });
    return h('div', { class: 'stack' },
      ecrire(ask), // 11.07 (réponse 5)
      visual,
      h('div', { class: 'letters' }, choiceBoard({ gameId: 'R.2', targetId: String(total), targetWord: String(total), choices: [total, ...others].map((x) => ({ emoji: String(x), correct: x === total, targetId: String(x), word: String(x) })), cols: Math.min(4, others.length + 1), praise: praiseTx('R.2', 'Bravo !', p), onAnswer: (first, choice, outcome) => {
        rateFromOutcome('R.2', outcome, { item: String(total), meta: { addition, remain, remove, level: p.level, stage: stageN } });
        after.replaceChildren(nextBtn(next));
      } })),
      after);
  });
}

export const ONLINE_EXERCISES = {
  'B.1': b1, 'B.2': b2, 'B.3': b3, 'B.4': pairsGame('B.4', false), 'C.4': pairsGame('C.4', true),
  'B.5': sortGame('B.5', FUNCTIONS), 'B.6': sortGame('B.6', GROUPS),
  'C.2': c2, 'C.3': c3, 'Q.1': q1, 'R.1': r1, 'R.2': r2, ...MOTS_EXERCISES, // G.1, T.2, T.3
};
export const catalogSize = () => CATALOG.length;
