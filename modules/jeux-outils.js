// jeux-outils.js — Outils et moules communs aux jeux du catalogue (ex-next.js, ex-next-ecole.js, ex-online.js, ex-online-mots.js, ex-receptive.js).
// Lot AL (A12) : sortis de ex-next.js et ex-online.js, qui touchaient le plafond de 800 lignes et gardaient chacun leur copie.
// Dépendances : util.js, speech.js, media.js, aba.js, auto-rating.js, widgets.js, ex-visual.js, ex-academic.js, levels.js, catalog.js, lot-q.js…
// API exportée : P, pool, motsArabes, visibles, groupesVisibles, groupesCousins, itemsClairs, boitesSansDouble, vaAussi, memeImage,
//   imagesUniques, imagesPropres, choicesN, choixVoulus, choicesWant, engineTarget, turnFor, pickSet, emojiTile, pic, askLine, nextBtn, retryBtn,
//   consigneOrdre, memoryModel, chainCleanup, choiceGame, orderGame, coachGame, showSequence, suiteRejouable.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (cible illisible, essai non écrit).
// Tests : tools/test-lot-al-a12.mjs et e2e généraux.
import { h, btn } from './util.js';
import { speak, direBientot, sayWordIn, COUPE } from '../speech.js';
import { playClap } from '../media.js';
import { ratingPanel } from './aba.js';
import { rateFromOutcome, outcomeFromErrors } from './auto-rating.js';
import { choiceBoard, sequenceBoard, praise, autoNext, getFixedChoiceCount } from './widgets.js';
import { trialLoop } from './ex-visual.js';
import { siAffiche } from './ex-academic.js';
import { levelOf, levelParams, nextTrialRandom, rPick, rSample, rShuffle } from './levels.js';
import { effectiveChoices } from './level-engine.js';
import { CATALOG, attendSonMot, conceptsForLevel, isConceptHidden } from './catalog.js';
import { conceptVisual, emojiSvg } from './online-bank.js';
import { gameSvg } from './images-jeux.js';
import { exTx, exInstruction, exPraise } from './ex-i18n.js';
import { getActiveLang } from './section-i18n.js';
import { sansHomonymes, consigneALire } from './ecran-arabe.js';
import * as AR from './contenu-arabe.js';
import { modelMemory, repondAussi } from './lot-q.js';
import { getTrialState, pickTarget } from './choice-trial.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { consigneDuJeu } from './consigne-dite.js';

const MODULE = 'modules/jeux-outils.js';

// ---------- Niveau et mots du jeu ----------
export const P = (goalId) => {
  const l = levelOf(goalId).currentLevel;
  const base = levelParams(l);
  return { ...base, choices: effectiveChoices(l, base.choices) };
};
// Mots du niveau, sans ceux que la famille a masqués. `min` : ce qu'il faut au jeu pour marcher.
// Lot AL (A12-29) : presque tout masqué, un jeu recevait un seul mot et plantait. On prend alors les autres mots visibles du
// catalogue ; un mot masqué ne revient que s'il en manque encore.
export function pool(goalId, filter = () => true, min = 2) {
  const lang = getActiveLang();
  const niveau = sansHomonymes(conceptsForLevel(P(goalId).catalogShare, filter), lang);
  if (niveau.length >= min) return niveau;
  const reste = CATALOG.filter((c) => filter(c) && !niveau.includes(c) && !attendSonMot(c)); // « visage » en darija : même quand il manque des mots
  const visible = sansHomonymes([...niveau, ...reste.filter((c) => !isConceptHidden(c))], lang);
  return visible.length >= min ? visible : sansHomonymes([...visible, ...reste.filter(isConceptHidden)], lang).slice(0, min);
}
// Mots arabes d'un seul tenant pour lire et écrire. Lot AL (A10-36) : si les textes arabes ne sont pas encore chargés, le
// catalogue n'a aucun mot arabe et le jeu plantait ; les mots de contenu-arabe.js, eux, sont toujours là.
export function motsArabes(goalId, min, max) {
  const mots = pool(goalId, (c) => AR.arabicOneWord(c, min, max));
  return mots.length >= 2 ? mots : AR.ECHO_WORDS_AR.filter((w) => w.fr.length >= min && w.fr.length <= max);
}
// Lot AL (A12-10) : un mot masqué par le parent ne revient dans aucun jeu, même ceux qui ne lisent pas la liste du niveau.
export function visibles(list, mot = (x) => x, min = 1) {
  const reste = list.filter((x) => [mot(x)].flat().every((c) => !isConceptHidden(typeof c === 'string' ? { fr: c } : c)));
  return reste.length >= min ? reste : list;
}
// parGroupe, nombre : ce qu'il faut au jeu pour s'ouvrir. R3-04 : beaucoup de mots masqués, C.7, G.6 et H.6 ne trouvaient plus
// un seul groupe assez grand et le jeu ne s'ouvrait plus ; les groupes entiers reviennent alors, comme avant.
export function groupesVisibles(groups, parGroupe = 2, nombre = 2) {
  const reste = groups.map((g) => ({ ...g, items: g.items.filter((c) => !isConceptHidden(c)) })).filter((g) => g.items.length >= parGroupe);
  return reste.length >= nombre ? reste : groups.map((g) => ({ ...g, items: g.items.filter((c) => !attendSonMot(c)) }));
}

// ---------- Une seule bonne réponse à l'écran ----------
// Deux mots peuvent avoir le même dessin (robe et jupe, pêche et abricot) : montrés ensemble, l'enfant a deux fois raison (A11-28, A12-13).
export const memeImage = (a, b) => Boolean(a && b && a.emoji && a.emoji === b.emoji);
export function imagesUniques(list) {
  const vus = new Set();
  return list.filter((c) => !c.emoji || (!vus.has(c.emoji) && vus.add(c.emoji)));
}
// Lot AL (A12-12) : familles où un même objet peut avoir sa place des deux côtés. Entre elles, il n'y a pas d'intrus.
const COUSINS = ['ferme sauvages', 'nature lieux', 'maison lieux', 'maison ecole', 'maison jouets', 'jouets vehicules', 'ecole vetements', 'cuisine hygiene',
  'repas cuisine', 'repas ferme', 'repas sauvages', 'repas nature', 'formes nature', 'formes fruits', 'formes jouets'].map((x) => x.split(' '));
export const groupesCousins = (a, b) => COUSINS.some((x) => x.includes(a.id) && x.includes(b.id))
  || a.items.some((c) => b.items.includes(c) || repondAussi(b.id, c)) || b.items.some((c) => repondAussi(a.id, c));
// Lot AL (A11-22, A15-01) : les images d'une boîte qui n'iraient dans aucune autre boîte affichée.
export const itemsClairs = (g, boites) => g.items.filter((c) => !boites.some((o) => o !== g && (o.items.includes(c) || repondAussi(o.id, c))));
// Les mêmes, sans dessin en double, ni dans la boîte ni dans une autre boîte affichée (l'étoile et l'étoile de mer).
export const imagesPropres = (g, boites) => imagesUniques(itemsClairs(g, boites).filter((c) => !boites.some((o) => o !== g && o.items.some((x) => memeImage(x, c)))));
// Prend les boîtes dans l'ordre de `liste` en sautant celles qui se mélangeraient avec une boîte déjà prise.
export function boitesSansDouble(liste, n, parBoite) {
  for (const min of [parBoite, 2]) {
    const boites = [];
    for (const g of liste) if (boites.length < n && [...boites, g].every((x, _, l) => imagesPropres(x, l).length >= min)) boites.push(g);
    if (boites.length >= n || min <= 2) return boites;
  }
  return [];
}
// B.4 et C.4 : images qui iraient aussi avec l'image de départ, donc jamais proposées comme fausses (A11-17, A15-03).
const VA_AUSSI = {
  chaussette: ['pied'], cuillère: ['fourchette'], crayon: ['feuille'], stylo: ['cahier'], savon: ['eau'], verre: ['lait'], biberon: ['lait'],
  assiette: ['bol'], pain: ['fromage', 'miel'], peigne: ['tête', 'miroir'], brosse: ['cheveux', 'tête'], chapeau: ['cheveux'], gants: ['doigt', 'bonnet'],
  bague: ['mains'], bougie: ['anniversaire'], cadeau: ['gâteau'], cartable: ['cahier'], enveloppe: ['lettre'], facteur: ['boîte aux lettres'],
  chauffeur: ['route'], pilote: ['nuage'], pinceau: ['tableau'], peintre: ['peinture'], abeille: ['miel', 'fleurs'], jardinier: ['fleur'], lapin: ['salade'],
  chien: ['balle'], chat: ['poisson', 'lait'], poule: ['nid'], oiseau: ['œuf'], pingouin: ['mer', 'poisson'], dauphin: ['poisson'], pêcheur: ['mer'], seau: ['eau'],
  cuisinier: ['gâteau', 'bol'], boulanger: ['gâteau'], maîtresse: ['école', 'cahier'], coiffeur: ['cheveux', 'miroir'], dentiste: ['dentifrice'],
  soleil: ['désert', 'nuage'], parapluie: ['nuage'], neige: ['bonnet', 'glace'], chameau: ['sable'], lunettes: ['lunettes de soleil'],
};
export const vaAussi = (depart, x) => x.fr === depart.fr || (VA_AUSSI[depart.fr] || []).includes(x.fr);

// ---------- Nombre d'images et cible ----------
// choicesN : nombre de choix du niveau, borné par min/max (max 8 par défaut).
// choicesWant : images à fournir au plateau, nombre du niveau + 1 de marge (plafonné à 8) pour la règle des 8 essais.
export const choicesN = (goalId, min = 2, max = 8) => Math.max(min, Math.min(max, P(goalId).choices));
export const choixVoulus = (p) => Math.max(2, Math.min(8, Math.max(p.choices + 1, Number(getFixedChoiceCount()) || 0))); // Lot AL (A10-15) : « Toujours 4 » demande 4 images dès le niveau 1
export const choicesWant = (goalId) => choixVoulus(P(goalId));
// Lot S (L S-06) : lit la cible décidée par le moteur (pickTarget) ; repli sur l'ancien tirage si le moteur ne répond rien, jamais « _ ».
export function engineTarget(goalId, ids, rand, fallback) {
  try {
    const res = pickTarget(goalId, ids, rand);
    const raw = res && typeof res === 'object' ? res.targetId : res;
    const id = raw !== null && raw !== undefined ? String(raw).trim() : '';
    const kind = res && typeof res === 'object' && res.kind ? String(res.kind) : 'target';
    if (id && id !== '_' && ids.includes(id)) return { id, kind, picked: true };
  } catch (e) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_cible_moteur_illisible', { module: MODULE, sev: 'warn' });
  }
  const fb = typeof fallback === 'function' ? fallback() : fallback;
  const fid = fb !== null && fb !== undefined ? String(fb).trim() : '';
  return { id: fid && fid !== '_' ? fid : null, kind: 'target', picked: false };
}
// Lot S (L S-13) : tour déterministe pour les consignes et félicitations traduites.
export const turnFor = (goalId) => { try { return Math.max(0, Math.round(Number(getTrialState(goalId).trialCount) || 0)); } catch (e) { return 0; } };
// Cible du moteur puis liste [cible, ...autres] de taille want, prête pour le plateau. Aucun piège n'a le dessin de la cible.
export const pickSet = (pick, rand, list, idOf, want, fallback) => {
  const ids = list.map(idOf);
  const pk = pick(ids, fallback || (() => idOf(rPick(rand, list))));
  const target = list.find((x) => idOf(x) === pk.id) || rPick(rand, list);
  return { target, set: [target, ...rSample(rand, list.filter((x) => x !== target && !memeImage(x, target)), Math.max(0, want - 1))], kind: pk.kind };
};

// ---------- Morceaux d'écran ----------
export const emojiTile = (emoji, variant = 0) => { const s = h('span', { class: 'visual concept-visual' }); s.append(gameSvg(emojiSvg(emoji, variant))); return s; };
export const pic = (c, style = 'picto', famille = true) => conceptVisual(c, { style, famille });
// montre, lu (11.21) : la même consigne, avec le mot ou la syllabe à lire dans les lettres de l'exercice.
export const askLine = (text, dit = text, { montre = text, lu = '' } = {}) => h('p', { class: 'ask', dataset: { dit } }, ...[].concat(consigneALire(montre, lu)), btn('🔊', () => speak(dit), 'ghost tiny')); // Lot AJ : dit = ce que la voix lit
export const nextBtn = (next) => autoNext(next); // v10.43 : passage automatique
export const retryBtn = (next) => btn('➜ ' + exTx('Essai suivant', getActiveLang()), next, 'primary'); // après une erreur, l'adulte aide puis continue
// C.3 : la même consigne en ligne et hors ligne (en darija, ses morceaux sont enregistrés).
export const consigneOrdre = (mots) => `Montre d'abord l'image « ${mots[0]} », ${mots.slice(1).map((m) => `puis « ${m} »`).join(', ')}`;

const NON_NOTE = 'L’essai n’a pas pu être noté. On réessaie.';
const essaiPerdu = () => {
  logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_essai_non_ecrit', { module: MODULE, sev: 'error' });
  return h('p', { class: 'note note-warn', role: 'status' }, NON_NOTE);
};
// Modèle à mémoriser (L Q-02) : visible aux étapes 1 à 3 ; à partir de l'étape 4, il disparaît après un délai
// et le bouton « 👀 Revoir » le réaffiche en comptant l'essai comme aidé.
export function memoryModel(stage, modelEl, onReveal) {
  if (stage < 4) return { element: modelEl, memory: null };
  const memory = modelMemory({ stage, model: modelEl, onReveal });
  return { element: memory.element, memory };
}
// Chaîne le nettoyage du minuteur du modèle avec celui du plateau de choix.
export function chainCleanup(boardEl, memory) {
  if (!boardEl || !memory) return;
  const prev = boardEl.cleanup;
  boardEl.cleanup = () => { if (typeof prev === 'function') prev(); memory.cleanup(); };
}

// ---------- Moules de jeu ----------
// Choisir la bonne image. make(rand, p) → { ask, top?, choices: [{ correct, render | emoji | label }], item, cols? }
export function choiceGame(goalId, make) {
  return () => trialLoop((next) => {
    const p = P(goalId);
    const rand = nextTrialRandom(goalId);
    const pick = (ids, fallback) => engineTarget(goalId, ids.map(String), rand, fallback);
    const t = make(rand, p, pick);
    const lang = getActiveLang();
    const turn = turnFor(goalId);
    const ask = t.ask ? exInstruction(t.ask, lang, { stage: p.stage, turn }) : '';
    const praiseTxt = exPraise(t.praise || 'Bravo !', lang, { stage: p.stage, turn });
    const target = t.target !== undefined && t.target !== null ? String(t.target)
      : (t.item !== undefined && t.item !== null ? String(t.item) : null);
    const correctChoice = (t.choices || []).find((c) => c && c.correct) || null; // L S-09 : mot cible après le bravo (jeu ou bon choix).
    const choices = (t.choices || []).map((c) => (c && c.correct && c.targetId === undefined && target ? { ...c, targetId: target } : c));
    const dit = t.dit || ask; if (ask) direBientot(dit); // Lot AL (A03-09) : jeu quitté, la consigne n'est pas dite dans le suivant
    const after = h('div', { class: 'row center' });
    return h('div', { class: 'stack' }, ask ? askLine(ask, dit, { lu: t.lu }) : null, t.top || null,
      h('div', { class: t.wrap || '' }, choiceBoard({ gameId: goalId, targetId: target, targetCount: t.count, targetWord: t.word || (correctChoice && (correctChoice.word || correctChoice.label || correctChoice.fr || correctChoice.spoken)) || null, choices, cols: t.cols || Math.min(4, t.choices.length), praise: praiseTxt, onAnswer: (first, choice, outcome) => {
        rateFromOutcome(goalId, outcome, { item: t.item, meta: { level: p.level, stage: p.stage, ...(target ? { target } : {}), ...(t.form ? { form: t.form } : {}) } });
        after.replaceChildren(nextBtn(next));
      } })), after);
  });
}

// Toucher les images dans le bon ordre. make → { ask, steps: [{ render | emoji, label }], item }
export function orderGame(goalId, make) {
  return () => trialLoop((next) => {
    const p = P(goalId);
    const rand = nextTrialRandom(goalId);
    const t = make(rand, p);
    let index = 0;
    let errors = 0;
    const after = h('div', { class: 'row center' });
    const slots = h('div', { class: 'order-slots' }, t.steps.map((_, i) => h('span', { class: 'order-slot' }, String(i + 1))));
    const ask = t.ask ? exInstruction(t.ask, getActiveLang(), { stage: p.stage, turn: turnFor(goalId) }) : '';
    if (ask) direBientot(ask);
    // Lot AL (A12-26) : jamais déjà dans l'ordre à l'affichage, sinon il suffit de toucher de gauche à droite.
    const rangs = t.steps.map((s, i) => ({ s, i }));
    let melange = rShuffle(rand, rangs);
    for (let k = 0; k < 10 && melange.every((x, i) => x.i === i); k += 1) melange = rShuffle(rand, rangs);
    const buttons = melange.map(({ s, i }) => {
      const el = h('button', { type: 'button', class: 'choice' }, s.render ? s.render() : emojiTile(s.emoji, s.variant || 0), s.label ? h('span', { class: 'label' }, s.label) : null);
      el.onclick = () => {
        if (el.classList.contains('right')) return;
        if (i !== index) { errors += 1; el.classList.add('wiggle-soft'); setTimeout(() => el.classList.remove('wiggle-soft'), 400); return; }
        el.classList.add('right');
        slots.children[index].classList.add('on');
        index += 1;
        if (s.label) sayWordIn(s.label, getActiveLang()); // Lot AD
        if (index === t.steps.length) {
          playClap();
          rateFromOutcome(goalId, outcomeFromErrors(errors), { item: t.item, meta: { level: p.level, stage: p.stage, game: 'ordre', ...(t.item !== undefined && t.item !== null ? { target: String(t.item) } : {}) } });
          after.replaceChildren(praise(exPraise('Bravo !', getActiveLang(), { stage: p.stage, turn: turnFor(goalId) })), nextBtn(next));
        }
      };
      return el;
    });
    return h('div', { class: 'stack' }, ask ? askLine(ask) : null, slots,
      h('div', { class: 'choices', style: { '--cols': Math.min(4, t.steps.length) } }, buttons), after);
  });
}

// L'exemple en cours d'une activité guidée, et sa note : un exemple = un essai.
function exempleEnCours(suivant, surSortie) {
  const note = h('div', { class: 'stack' });
  let fini = false; // l'essai de cet exemple est écrit
  return {
    note, surSortie,
    finir: () => { fini = true; },
    actif: () => !fini && note.isConnected,
    // Les boutons de note s'effacent, puis l'exemple suivant arrive tout seul.
    dejaNote: async (essai) => {
      fini = true;
      const boutons = [...note.childNodes];
      note.replaceChildren();
      try { await essai; } catch { fini = false; note.replaceChildren(essaiPerdu(), ...boutons); return; }
      if (note.isConnected) note.replaceChildren(autoNext(suivant));
    },
  };
}
// Activité réelle guidée : un support visuel varié selon le niveau, et l'adulte note.
// make(rand, p, tour) : tour.viser(liste, idOf) = l'image choisie par le moteur, dans le groupe actif (réponse 37) ; tour.surSortie(fn) = ce qu'il faut arrêter à l'exemple suivant ou à la sortie (micro, attente) ;
// tour.dejaNote(essai) = le téléphone vient d'écrire l'essai lui-même (A12-17).
// dit : ce que la voix dit, quand ce n'est pas ce qui est écrit (K.2, une phrase qui attend son son).
// uneFois : la même phrase à chaque exemple (A.7), dite à l'ouverture seulement ; debut : son morceau déjà enregistré en darija.
export function coachGame(goalId, make) {
  return (ctx) => {
    const ecrire = consigneDuJeu();
    const stage = h('div', { class: 'stack' });
    let arrets = [];
    const arreter = () => { const liste = arrets; arrets = []; liste.forEach((fn) => fn()); };
    ctx?.onCleanup?.(arreter);
    // Lot AL (A14-05) : jeu quitté ou remplacé par la montée de niveau, l'ancien ne se redessine plus et ne parle plus.
    const suivant = siAffiche(stage, () => draw());
    const draw = () => {
      arreter();
      const p = P(goalId);
      const tour = exempleEnCours(suivant, (fn) => arrets.push(fn));
      const rand = nextTrialRandom(goalId);
      let genre = {}; // échauffement, révision ou contrôle : noté, mais pas compté comme une nouvelle image
      tour.viser = (liste, idOf) => {
        const vise = engineTarget(goalId, liste.map(idOf), rand, () => idOf(rPick(rand, liste)));
        genre = vise.kind === 'target' ? {} : { kind: vise.kind };
        return liste.find((x) => idOf(x) === vise.id) || rPick(rand, liste);
      };
      const t = make(rand, p, tour);
      const ask = t.ask ? exInstruction(t.ask, getActiveLang(), { stage: p.stage, turn: turnFor(goalId) }) : '';
      const dit = ask && t.dit ? exInstruction(t.dit, getActiveLang(), { stage: p.stage, turn: turnFor(goalId) }) : ask;
      if (ask && !t.uneFois) direBientot(dit);
      const ligne = !ask ? '' : t.uneFois ? ecrire(ask, { debut: t.debut ? exTx(t.debut, getActiveLang()) : '' })
        : askLine(ask, dit, { lu: t.lu, montre: t.montre ? exInstruction(t.montre, getActiveLang(), { stage: p.stage, turn: turnFor(goalId) }) : ask }); // 11.07 (réponse 2)
      tour.note.append(ratingPanel(goalId, { item: t.item, meta: { level: p.level, ...genre }, labels: t.labels || {}, onRated: () => { tour.finir(); setTimeout(suivant, 400); } }));
      // Lot AL (A12-17) : dès que l'adulte note, le micro s'arrête ; ce qu'il entendrait ensuite ferait un deuxième essai.
      tour.note.addEventListener('click', (e) => { if (e.target.closest?.('.rate-plus, .rate-prompt, .rate-minus')) { tour.adulteNote = true; arreter(); } }, true);
      stage.replaceChildren(ligne, ...[].concat(t.body || []).filter(Boolean),
        t.expected ? h('details', { class: 'rating-adult' }, h('summary', {}, exTx('Réponse attendue (pour l’adulte)', getActiveLang())), h('p', { class: 'adult-text' }, t.expected)) : '',
        tour.note, btn(exTx('🔀 Autre exemple', getActiveLang()), draw, 'ghost tiny'));
    };
    draw();
    return stage;
  };
}

// Montrer une séquence de cartes qui s'éclairent l'une après l'autre (gestes, mots).
// Lot AL (A03-07) : jeu quitté ou « ▶ Montrer » touché deux fois, l'ancienne suite s'arrête.
export function showSequence(cards, rate = 0.85) {
  const row = h('div', { class: 'gesture-strip' }, cards.map(([emoji, text], i) => h('div', { class: emoji ? 'gesture' : 'gesture mot-seul' }, h('span', { class: 'step-num' }, String(i + 1)), emoji ? emojiTile(emoji) : null, h('span', { class: 'label' }, text))));
  let passage = 0;
  const play = async () => {
    passage += 1;
    const moi = passage;
    const cells = [...row.children];
    for (let i = 0; i < cells.length; i += 1) {
      cells.forEach((c) => c.classList.remove('lit'));
      cells[i].classList.add('lit');
      const dit = await speak(cards[i][1], { rate });
      if (moi !== passage) return;
      if (dit === COUPE) break;
    }
    cells.forEach((c) => c.classList.remove('lit'));
  };
  return [row, btn('▶ Montrer', play, 'primary')];
}

// Lot AL (A13-49) : une suite d'étapes finie peut recommencer sans adulte.
export function suiteRejouable(steps) {
  const encore = h('div', { class: 'row center' });
  const seq = sequenceBoard(steps, { onComplete: () => encore.replaceChildren(btn('🔄 Rejouer', () => { seq.reset(); encore.replaceChildren(); }, 'primary')) });
  return [seq.element, encore];
}
