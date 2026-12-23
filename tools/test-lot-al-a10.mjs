// test-lot-al-a10.mjs — Lot AL, groupe A10 : moteur des essais, choix des images, niveaux.
// Node seul, sans dépendance : une petite fausse mémoire de téléphone (IndexedDB) et une fausse page, écrites ici.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const dodo = (ms = 0) => new Promise((r) => { setTimeout(r, ms); });

// ---------- Fausse mémoire du téléphone : magasins en Map, réponses en différé, lecture en panne sur demande ----------
const memoire = { settings: new Map(), trials: new Map() };
const panne = { lire: false, retard: 0, ecritures: [] };
globalThis.IDBRequest = class { constructor() { this.result = undefined; this.onsuccess = null; this.onerror = null; } };
class Transaction {
  constructor() { this.error = null; this.enAttente = 0; this.fini = false; setTimeout(() => this.finir(), 0); }
  finir() { if (this.enAttente || this.fini) return; this.fini = true; if (this.error) this.onerror?.(); else this.oncomplete?.(); }
  abort() { this.fini = true; this.onabort?.(); }
  demande(action, lecture) {
    const req = new IDBRequest();
    this.enAttente += 1;
    setTimeout(() => {
      this.enAttente -= 1;
      if (lecture && panne.lire) { this.error = new Error('lecture refusée'); this.finir(); return; }
      req.result = action();
      req.onsuccess?.({ target: req });
      this.finir();
    }, lecture ? panne.retard : 0);
    return req;
  }
  objectStore(nom) {
    if (!memoire[nom]) memoire[nom] = new Map();
    const m = memoire[nom];
    const copie = (v) => (v === undefined ? undefined : structuredClone(v));
    return {
      get: (cle) => this.demande(() => copie(m.get(cle)), true),
      getAll: () => this.demande(() => [...m.values()].map(copie), true),
      put: (valeur, cle) => { const v = copie(valeur); return this.demande(() => { panne.ecritures.push(cle ?? valeur.id); m.set(cle ?? valeur.id, v); }, false); },
      delete: (cle) => this.demande(() => { m.delete(cle); }, false),
      index: (champ) => ({ getAll: (cle) => this.demande(() => [...m.values()].filter((v) => v[champ] === cle).map(copie), true) }),
    };
  }
}
globalThis.indexedDB = {
  open() {
    const req = new IDBRequest();
    setTimeout(() => { req.result = { transaction: () => new Transaction(), close() {}, objectStoreNames: ['settings', 'trials'] }; req.onsuccess?.({ target: req }); }, 0);
    return req;
  },
};

// ---------- Fausse page : de quoi montrer la bulle « Niveau terminé » ----------
const bulles = [];
globalThis.Node = class {};
const noeud = () => ({ style: { setProperty() {} }, classList: { add() {}, remove() {}, contains: () => false, toggle() {} }, dataset: {}, childNodes: [], textes: [], setAttribute() {}, append(...x) { this.textes.push(...x.map((e) => (typeof e === 'string' ? e : e?.texte || ''))); }, replaceChildren() {}, remove() {}, addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] });
globalThis.document = {
  createElement: noeud, createElementNS: noeud, createDocumentFragment: noeud, createTextNode: (t) => ({ texte: String(t) }),
  addEventListener() {}, removeEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, documentElement: noeud(),
  body: { ...noeud(), append(n) { bulles.push(n.textes.join('')); } },
};

const te = await import('../modules/trial-engine.js');
const le = await import('../modules/level-engine.js');
const lotq = await import('../modules/lot-q.js');
const acces = await import('../modules/temps-acces.js');
const ct = await import('../modules/choice-trial.js');
const ar = await import('../modules/auto-rating.js');
const aba = await import('../modules/aba.js');
const lv = await import('../modules/levels.js');
const w = await import('../modules/widgets.js');
const plan = await import('../modules/session-plan.js');
const banque = await import('../modules/online-bank.js');
const { CATALOG } = await import('../modules/catalog.js');
const { ofName } = await import('../modules/articles-fr.js').then((m) => ({ ofName: m.dePersonne }));
const { dayKey } = await import('../modules/util.js');
const { setActiveLang } = await import('../modules/section-i18n.js');

let reussis = 0;
const rates = [];
async function check(nom, fn) {
  try { await fn(); reussis += 1; console.log(`✓ ${nom}`); } catch (e) { rates.push(nom); console.log(`✗ ${nom}\n   ${String(e && e.message).split('\n').slice(0, 6).join('\n   ')}`); }
  panne.lire = false; panne.retard = 0; // un contrôle raté ne doit pas gêner le suivant
}
const regle = (cle) => memoire.settings.get(cle);
const essai = (goalId, i, result = 'plus', plus = {}) => ({ id: `${goalId}-${i}`, goalId, ts: Date.now() - 1e6 + i, day: dayKey(), result, item: `m${i}`, meta: { engine: 'R1', kind: 'target', target: `m${i}`, ...plus } });
const jouer = async (goalId, resultats, meta = {}) => { for (let i = 0; i < resultats.length; i += 1) await aba.recordTrial(goalId, resultats[i], { item: `c${i % 6}`, meta, skipOutcome: true }); await dodo(15); };

// ---------- Mémoire des images : jamais écrite avant d'avoir été lue ----------
await check('A10-01 : ouvrir un jeu et le quitter sans répondre garde ce que l’enfant y a appris', async () => {
  let appris = te.defaultTrialState();
  for (let i = 0; i < 20; i += 1) appris = te.applyTrial(appris, { targetId: `c${i % 5}`, result: 'plus', day: '2026-12-01' }).state;
  memoire.settings.set('trialState:AL.1', structuredClone(appris));
  panne.retard = 25; // mémoire lente : le jeu tire sa première image avant la réponse
  ct.pickTarget('AL.1', ['c0', 'c1', 'c2']);
  ct.prepareBoardChoices('AL.1', [{ id: 'c0', correct: true }, { id: 'c1' }], 0);
  await dodo(120); panne.retard = 0; await dodo(20);
  assert.equal(regle('trialState:AL.1').trialCount, 20, 'les 20 essais sont toujours là');
  assert.equal(Object.values(regle('trialState:AL.1').targets).filter((t) => t.acquired).length, 5, 'les 5 images apprises aussi');
});
await check('A10-01 : lecture en panne → rien n’est écrit ; elle est retentée et les essais faits entre-temps sont ajoutés', async () => {
  memoire.settings.set('trialState:AL.2', { ...te.defaultTrialState(), trialCount: 7, targets: { x: { presentations: 7, acquired: true } }, targetOrder: ['x'] });
  panne.lire = true;
  ct.observeRecordedTrial({ goalId: 'AL.2', result: 'plus', day: dayKey(), item: 'y', meta: {} });
  await dodo(30);
  assert.equal(regle('trialState:AL.2').trialCount, 7, 'rien d’écrit par-dessus');
  panne.lire = false;
  ct.observeRecordedTrial({ goalId: 'AL.2', result: 'plus', day: dayKey(), item: 'y', meta: {} });
  await dodo(40);
  assert.equal(regle('trialState:AL.2').trialCount, 9, '7 essais gardés + les 2 nouveaux');
  assert.equal(regle('trialState:AL.2').targets.x.acquired, true);
});
await check('A10-19 : une image déjà apprise n’est jamais oubliée pour faire de la place', () => {
  let s = te.defaultTrialState();
  for (let i = 0; i < 3; i += 1) s = te.applyTrial(s, { targetId: 'apprise', result: 'plus', day: '2026-12-01' }).state;
  for (let i = 0; i < te.MAX_TARGETS + 60; i += 1) s = te.applyTrial(s, { targetId: `n${i}`, result: 'prompt', day: '2026-12-02' }).state;
  assert.ok(s.targets.apprise?.acquired, 'apprise gardée');
  assert.ok(Object.keys(s.targets).length <= te.MAX_TARGETS, 'mémoire toujours bornée');
  assert.ok(te.MAX_TARGETS > CATALOG.length, `assez de place pour les ${CATALOG.length} mots du catalogue`);
});

// ---------- Niveaux ----------
await check('A10-03 : niveaux illisibles au démarrage → un essai n’efface les niveaux d’aucun jeu', async () => {
  memoire.settings.set('levels', { 'AL.A': { currentLevel: 310, maxUnlocked: 310 }, 'AL.B': { currentLevel: 155, maxUnlocked: 155 } });
  panne.lire = true;
  await assert.rejects(lv.loadLevels(), 'l’échec remonte à app.js');
  await jouer('AL.C', ['plus']);
  assert.equal(regle('levels')['AL.A'].currentLevel, 310);
  panne.lire = false;
  await jouer('AL.C', ['plus']); await dodo(40);
  assert.equal(regle('levels')['AL.A'].currentLevel, 310, 'AL.A intact');
  assert.equal(regle('levels')['AL.B'].currentLevel, 155, 'AL.B intact');
  assert.equal(regle('levels')['AL.C'].starsInLevel, 2, 'les 2 essais comptent');
  assert.equal(lv.levelOf('AL.A').currentLevel, 310, 'et l’écran montre le bon niveau');
});
await check('A10-04 : 10 échecs de suite font redescendre d’un niveau, sans attendre une réussite, jamais sous l’étape', async () => {
  lv.setLevel('AL.D', 53);
  await jouer('AL.D', Array(9).fill('minus'));
  assert.equal(lv.levelOf('AL.D').currentLevel, 53, 'pas avant 10 essais');
  await jouer('AL.D', ['minus']);
  assert.equal(lv.levelOf('AL.D').currentLevel, 52);
  await jouer('AL.D', Array(40).fill('minus'));
  assert.equal(lv.levelOf('AL.D').currentLevel, 51, 'début de l’étape : plancher');
});
await check('A10-33 : pas de descente juste après un retrait d’image ; elle vient à l’essai suivant', async () => {
  lv.setLevel('AL.R', 60);
  await jouer('AL.R', Array(9).fill('minus'), { boardSize: 3 });
  await jouer('AL.R', ['minus'], { boardSize: 2 });
  assert.equal(lv.levelOf('AL.R').currentLevel, 60, 'l’enfant vient déjà d’avoir plus facile');
  await jouer('AL.R', ['minus'], { boardSize: 2 });
  assert.equal(lv.levelOf('AL.R').currentLevel, 59);
});
await check('A10-04 : la mise à jour seule ne fait baisser personne (vieux échecs, niveau sans le nouveau compteur)', async () => {
  for (let i = 0; i < 30; i += 1) { const t = essai('AL.E', i, 'minus'); memoire.trials.set(t.id, t); }
  memoire.settings.set('levels', { ...regle('levels'), 'AL.E': { currentLevel: 420, maxUnlocked: 420, starsInLevel: 2 } });
  await lv.loadLevels();
  assert.equal(lv.levelOf('AL.E').currentLevel, 420);
  await jouer('AL.E', ['minus', 'plus', 'minus']);
  assert.equal(lv.levelOf('AL.E').currentLevel, 420);
});
await check('A10-05 et A10-20 : à la porte d’une étape et après une réouverture, les questions changent', async () => {
  lv.setLevel('AL.F', 50);
  await jouer('AL.F', Array(12).fill('plus'));
  assert.equal(lv.levelOf('AL.F').currentLevel, 50, 'un seul jour : la porte de 2 jours tient');
  const tirages = [];
  for (let i = 0; i < 8; i += 1) { tirages.push(lv.nextTrialRandom('AL.F')()); await jouer('AL.F', ['plus']); }
  assert.equal(new Set(tirages).size, 8, 'huit questions différentes');
  // Réouverture : AL.1 a 20 essais gardés dans le téléphone, le premier tirage est le 21e et non le premier.
  assert.equal(lv.nextTrialRandom('AL.1')(), lv.seeded(`AL.1|${lv.levelOf('AL.1').currentLevel}|20`)());
});
await check('A10-14 : trois échecs un jour difficile ne coûtent rien le lendemain', () => {
  let s = { currentLevel: 60, maxUnlocked: 60 };
  for (let i = 0; i < 5; i += 1) s = le.applyLevelTrial(s, 'plus').state;
  assert.equal(s.currentLevel, 70, 'montée rapide');
  for (let i = 0; i < 3; i += 1) s = le.applyLevelTrial(s, 'minus', { hardDay: true }).state;
  const lendemain = le.applyLevelTrial(s, 'plus');
  assert.equal(lendemain.event, 'star');
  assert.equal(lendemain.state.currentLevel, 70);
});
await check('A10-15 : « Toujours 2, 3 ou 4 images » est respecté dès le niveau 1', () => {
  for (const niveau of [1, 11, 50]) {
    w.setLevelChoiceProvider(() => ({ level: niveau, choices: le.effectiveChoices(niveau, le.levelParams(niveau).choices) }));
    for (const n of [2, 3, 4]) { w.setFixedChoiceCount(n); assert.equal(w.getGameChoiceCount(`AL.${niveau}`, { availableCount: 8 }), n, `niveau ${niveau}, réglage ${n}`); }
    w.setFixedChoiceCount('auto');
    assert.equal(w.getGameChoiceCount(`AL.${niveau}`, { availableCount: 8 }), niveau <= 10 ? 2 : 3, 'réglage automatique inchangé');
  }
  w.setLevelChoiceProvider(null);
});
await check('A10-16 : « Palier suivant » ne redescend plus à la dernière étape', () => {
  assert.equal(le.nextStageStart(900), 900);
  assert.equal(le.nextStageStart(1000), 1000);
  assert.equal(le.nextStageStart(20), 51);
});
await check('A10-24 : un jeu qui annonce suivre le niveau s’en sert vraiment', () => {
  const src = `${read('modules/ex-next.js')}\n${read('modules/ex-next-ecole.js')}`; // Lot AL (A12) : lire, compter et écrire sont dans ex-next-ecole.js
  const morceaux = src.split(/\n(?=const \w+ = )/);
  // Suit le niveau : contenu tiré du niveau, plateau d'images (2, puis 3 images et plus), ou routines d'hygiène (W.4).
  const suit = /\bp\.(level|stage|pieces|steps|maxCount|choices|boxes|perBox|catalog)|choicesWant\(|\bpool\(|P\('|choiceGame\(|hygieneHubScreen\(/;
  const bloc = (id) => (morceaux.find((m) => m.startsWith(`const ${id.toLowerCase().replace('.', '')} = `)) || '').split(/\n\n/)[0];
  const annonces = le.LEVEL_FOLLOW_NEXT_IDS.filter((id) => bloc(id) && !suit.test(bloc(id)));
  assert.deepEqual(annonces, [], 'aucun jeu à contenu fixe dans la liste');
  const oublies = ['A.4', 'A.6', 'A.7', 'D.4', 'D.5', 'D.6', 'E.4', 'E.6', 'F.5', 'G.5', 'G.6', 'G.7', 'H.6', 'K.2', 'L.5', 'L.6', 'M.4', 'N.4', 'S.4', 'S.5', 'V.4', 'X.4', 'Y.4', 'Z.4'].filter((id) => suit.test(bloc(id)));
  assert.deepEqual(oublies, [], 'aucun jeu qui change avec le niveau n’a été retiré');
});
await check('A10-26 : fin de niveau écrite dans la langue de l’enfant (anglais, espagnol) ; français inchangé', async () => {
  for (const [lang, attendu, interdit] of [['fr', /Niveau 20 terminé/, /Level/], ['en', /Level 20/, /Niveau|terminé/], ['es', /Nivel 20/, /Niveau|terminé/]]) {
    setActiveLang(lang); bulles.length = 0;
    lv.setLevel(`AL.L-${lang}`, 20);
    await jouer(`AL.L-${lang}`, Array(10).fill('plus'));
    const texte = bulles.find((b) => /20/.test(b)) || '';
    assert.match(texte, attendu); assert.doesNotMatch(texte, interdit);
  }
  setActiveLang('fr');
});

// ---------- Correction et annulation ----------
await check('A10-12, A16-02, A16-17 : corriger ou annuler un essai refait le niveau et la mémoire de l’image', async () => {
  lv.setLevel('AL.G', 20); await dodo(5);
  const faits = [];
  for (let i = 0; i < 3; i += 1) faits.push(await aba.recordTrial('AL.G', 'plus', { item: 'mot', skipOutcome: true }));
  await dodo(20);
  assert.equal(lv.levelOf('AL.G').starsInLevel, 3);
  assert.equal(ct.getTrialState('AL.G').targets.mot.acquired, true);
  await aba.removeTrial(faits[2]); await dodo(30);
  assert.equal(lv.levelOf('AL.G').starsInLevel, 2, 'annuler retire l’étoile');
  assert.equal(ct.getTrialState('AL.G').targets.mot.acquired, false, 'l’image n’est plus « apprise »');
  assert.equal([...memoire.trials.values()].filter((t) => t.goalId === 'AL.G').length, 2);
  const corrige = { ...memoire.trials.get(faits[0].id), result: 'minus' };
  const etat = te.replayTarget(ct.getTrialState('AL.G'), corrige, [corrige, memoire.trials.get(faits[1].id)]);
  assert.equal(etat.targets.mot.aloneStreak, 1, 'série recomptée depuis les essais');
});

// ---------- Plateau d'images ----------
await check('A10-02, A11-02 : en évaluation, la bonne image n’est plus toujours la première', () => {
  const places = [0, 0, 0];
  for (let i = 0; i < 600; i += 1) {
    const liste = ct.prepareBoardChoices('AL.ORTHO', [{ id: 'bon', correct: true }, { id: 'p1' }, { id: 'p2' }], 0, { assessment: true });
    assert.equal(liste.length, 3); places[liste.findIndex((c) => c.correct)] += 1;
  }
  places.forEach((n, i) => assert.ok(n > 130 && n < 270, `place ${i + 1} : ${n} fois sur 600`));
});
const plateau = (goalId, kind) => ct.prepareBoardChoices(goalId, [{ id: 'chat', correct: true }, { id: 'bus' }], 0, { stage: 2, kind });
await check('A16-04, A10-08 : une note de l’adulte ne prend plus la cible ni le genre du dernier plateau', async () => {
  plateau('AL.H', 'review'); // plateau affiché, l'enfant n'a pas répondu
  const nomme = await aba.recordTrial('AL.H', 'plus', { item: 'maison', skipOutcome: true });
  assert.equal(nomme.meta.target, 'maison'); assert.equal(nomme.meta.kind, 'target'); assert.equal(nomme.meta.pos, null);
  ct.boardCorrect('AL.H');
  const touche = await aba.recordTrial('AL.H', 'plus', { item: 'chat', skipOutcome: true });
  assert.equal(touche.meta.target, 'chat'); assert.equal(touche.meta.kind, 'review'); assert.equal(touche.meta.boardSize, 2, 'l’essai du jeu garde ses mesures');
  const apres = await aba.recordTrial('AL.H', 'plus', { item: 'papa', skipOutcome: true });
  assert.equal(apres.meta.target, 'papa', 'le plateau ne sert qu’une fois'); assert.equal(apres.meta.kind, 'target');
});
await check('A10-23 : temps jusqu’au premier toucher, aide vide sans aide, séance différente du rang', async () => {
  plateau('AL.I'); await dodo(30); ct.boardWrongTap('AL.I'); await dodo(150); ct.boardCorrect('AL.I');
  const m = ct.consumeBoardMeta('AL.I');
  assert.ok(m.latencyMs < 120, `premier toucher, pas le dernier : ${m.latencyMs} ms`);
  assert.equal(m.helpType, null); assert.equal(m.wrongTaps, 1);
  plateau('AL.I'); ct.markBoardHelped('AL.I', 'main'); ct.boardCorrect('AL.I');
  assert.equal(ct.consumeBoardMeta('AL.I').helpType, 'main');
  const a = await aba.recordTrial('AL.I', 'plus', { item: 'a' }); const b = await aba.recordTrial('AL.I', 'plus', { item: 'b' });
  assert.deepEqual([a.meta.session, b.meta.session, b.meta.rank - a.meta.rank], [1, 1, 1]);
  ct.restartSession('AL.I');
  assert.equal((await aba.recordTrial('AL.I', 'plus', { item: 'c' })).meta.session, 2, '« Encore » : deuxième séance');
});
await check('A10-06 : contacteurs et regard → l’aide attend un tour complet ; au doigt, rien ne change', () => {
  const delai = () => { ct.prepareBoardChoices('AL.J', [{ id: 'a', correct: true }, { id: 'b' }, { id: 'c' }], 0, { stage: 1 }); return ct.boardHelpDelay('AL.J', { baseMs: 5000, stage: 1 }); };
  assert.equal(delai(), 3000, 'au doigt');
  acces.setDefilement({ enabled: true, delayMs: 1800 }); assert.equal(delai(), 3000 + 1800 * 4, 'contacteurs');
  acces.setDefilement(null); acces.setRegard(1200); assert.equal(delai(), 4200, 'regard');
  acces.setRegard(0); assert.equal(delai(), 3000);
  assert.match(read('modules/switch-scan.js'), /setDefilement\(settings\)/); assert.match(read('modules/switch-scan.js'), /setDefilement\(null\)/);
  assert.match(read('modules/eye-and-packs.js'), /setRegard\(/);
});
await check('A10-10 : aide « Sans erreur » : une erreur repâlit les pièges, une réussite les ravive', () => {
  ct.setHelpTypeFor('AL.K', 'sans-erreur', { persist: false });
  const tour = (erreurs) => { plateau('AL.K'); for (let i = 0; i < erreurs; i += 1) ct.boardWrongTap('AL.K'); ct.boardCorrect('AL.K'); return ct.boardErrorlessOpacity('AL.K', 'chat'); };
  assert.deepEqual([tour(1), tour(0), tour(0), tour(3), tour(1), tour(1)], [0.35, 0.65, 1, 0.65, 0.35, 0.35]);
});
await check('A10-13 : interrupteur « Aide qui s’efface » coupé : l’enfant a le temps de répondre seul', () => {
  let s = te.defaultTrialState();
  for (let i = 0; i < 6; i += 1) { assert.equal(te.helpDelayFor(s, 'a', { baseSec: 5, stage: 1, fadeHelp: false }), te.FIRST_LOOK_MS); s = te.applyTrial(s, { targetId: 'a', result: 'plus', day: '2026-12-01' }).state; }
  assert.ok(te.FIRST_LOOK_MS >= 3000);
});
await check('A10-09 : une image en attente absente du jeu ne bloque plus les essais suivants', () => {
  let s = te.scheduleTransfer(te.defaultTrialState(), 'disparue', { rand: () => 0 });
  s = te.planNextTrial(s, ['a', 'b', 'c'], { day: '2026-12-01', rand: () => 0.4 }).state;
  assert.equal(s.pendingTransfer, null);
  s = te.scheduleTransfer(s, 'b', { rand: () => 0 });
  const suivant = te.planNextTrial(s, ['a', 'b', 'c'], { day: '2026-12-01', rand: () => 0.4 });
  assert.deepEqual([suivant.kind, suivant.targetId], ['transfer', 'b']);
  // Jeu dont la liste d'images change à chaque question (B.10) : il demande quelle image doit revenir.
  ct.setTrialState('AL.T', { ...te.defaultTrialState(), pendingTransfer: { targetId: 'g/chat', dueIn: 1 } });
  assert.equal(ct.pendingTransferTarget('AL.T'), 'g/chat');
  ct.setTrialState('AL.T', { ...te.defaultTrialState(), pendingTransfer: { targetId: 'g/chat', dueIn: 3 } });
  assert.equal(ct.pendingTransferTarget('AL.T'), null, 'pas encore son tour');
});
await check('A10-25 : la réussite juste après avoir appris une image donne son étoile ; les contrôles, jamais', () => {
  const etoile = (kind) => { plateau('AL.M', kind); return ct.boardAwardsStar('AL.M', true); };
  assert.deepEqual(['target', 'transfer', 'generalisation', 'review', 'warmup', 'probe-maintien', 'probe-generalisation'].map(etoile), [true, true, true, false, false, false, false]);
});
await check('A10-11, A11-14 : jeu sans plateau : la fête est celle de l’essai qui vient de finir', async () => {
  const fin = async (erreurs) => {
    const p = ar.rateFromOutcome('AL.N', ar.outcomeFromErrors(erreurs), { item: 'x', meta: { stage: 1 } });
    const posee = globalThis.__kaliCelebration; await p; return posee.type;
  };
  assert.deepEqual([await fin(0), await fin(2), await fin(0)], ['full', 'none', 'full']);
  assert.equal(ar.finEssai('AL.N', ar.outcomeFromErrors(1), { item: 'x' }).type, 'none');
  await dodo(1600); assert.equal(globalThis.__kaliCelebration, null, 'une fête non montrée ne sert pas au jeu suivant');
});
await check('A10-27 : la durée de séance du profil fait foi ; vide = 12, jamais « sans limite »', () => {
  ct.syncSessionLength({ sessionLength: 20 }); assert.equal(ct.sessionLengthFor(), 20);
  ct.syncSessionLength({ sessionLength: 0 }); assert.equal(ct.sessionLengthFor(), 0);
  ct.syncSessionLength({ sessionLength: '' }); assert.equal(ct.sessionLengthFor(), 12);
  assert.deepEqual(['', null, undefined, 0, 8].map((v) => plan.sessionLength({ sessionLength: v })), [12, 12, 12, 0, 8]);
});
await check('Réglages d’un jeu : ceux des autres jeux ne sont jamais réécrits', async () => {
  memoire.settings.set('helpTypes', { 'AL.X': 'moins-images' }); memoire.settings.set('lotSSwitches', { 'AL.X': { reviews: false } });
  ct.setHelpTypeFor('AL.Y', 'sans-erreur'); await ct.setTrialSwitchFor('AL.Y', 'probes', false); await dodo(20);
  assert.deepEqual(regle('helpTypes'), { 'AL.X': 'moins-images', 'AL.Y': 'sans-erreur' });
  assert.deepEqual(regle('lotSSwitches'), { 'AL.X': { reviews: false }, 'AL.Y': { probes: false } });
});

// ---------- Mots, lettres, fichiers ----------
await check('A10-28 : pour « O », le piège « Q » est vraiment choisi aux étapes difficiles', () => {
  const lettres = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  for (const [bonne, attendus] of [['O', ['Q']], ['Q', ['O', 'P', 'B', 'D']], ['M', ['N']]]) {
    const famille = lotq.letterFamilyFor(bonne);
    for (let i = 0; i < 60; i += 1) {
      const pieges = lotq.pickCloseDistractors(lettres, { count: 1, correct: bonne, key: (l) => l, family: famille, stage: 5, rand: Math.random });
      assert.ok(attendus.includes(pieges[0]), `${bonne} : piège ${pieges[0]}`);
    }
  }
});
await check('A10-29 : « de Youssef », « de Yasmine », « d’Yves », « d’Amine »', () => {
  assert.deepEqual(['Youssef', 'Yasmine', 'Yves', 'Amine', 'Lina'].map((n) => ofName(n)), ['de Youssef', 'de Yasmine', 'd’Yves', 'd’Amine', 'de Lina']);
});
await check('A10-07, A10-32 : aucun mot qui répond aussi à la question ne passe pour un piège', () => {
  const mot = (id) => CATALOG.find((c) => c.id === id);
  for (const [question, id, attendu] of [['animal', 'chat', true], ['animal', 'escargot', true], ['animal', 'pomme', false], ['repas', 'pomme', true], ['fruits', 'pomme', true], ['fruits', 'carotte', false], ['vehicule', 'bus', true]]) {
    assert.ok(mot(id), `mot ${id} dans le catalogue`); assert.equal(lotq.repondAussi(question, mot(id)), attendu, `${question} / ${id}`);
  }
  for (const c of CATALOG) assert.equal(lotq.repondAussi(c.cat, c), true, `${c.id} répond à sa propre catégorie`);
});
await check('A10-30 : une image gardée abîmée ne fait plus d’erreur : le dessin de secours reste', async () => {
  memoire.online_cache = new Map([['abimee', { key: 'abimee', pictos: ['pas une image'], photo: null }]]);
  assert.equal(await banque.cachedVisuals({ id: 'abimee', fr: 'pomme' }), null);
  assert.doesNotMatch(read('modules/online-bank.js'), /catch\(\(\) => \{\}\)|catch \{ return/, 'chaque panne est notée au journal');
});
await check('A11-25 : la photo de la famille passe d’abord, sauf dans les dessins et l’autre image du même objet', () => {
  assert.match(read('modules/online-bank.js'), /famille && \['best', 'photo', 'picto'\]\.includes\(style\) && hasPhoto/);
});
await check('A10-22 : dans G.1, l’image n’est plus jamais cachée', () => {
  assert.doesNotMatch(read('modules/ex-online.js'), /g1-wait/); assert.doesNotMatch(read('style.css'), /g1-wait/);
});
await check('Le nouveau fichier est gardé pour le mode hors ligne', () => {
  assert.match(read('sw.js'), /'\.\/modules\/temps-acces\.js'/);
});

console.log(rates.length ? `\n❌ Lot AL A10 : ${rates.length} raté(s) sur ${reussis + rates.length}` : `\n✅ Lot AL A10 : ${reussis} contrôles réussis.`);
process.exit(rates.length ? 1 : 0);
