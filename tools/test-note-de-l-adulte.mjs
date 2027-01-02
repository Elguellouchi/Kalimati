#!/usr/bin/env node
// test-note-de-l-adulte.mjs — 01/01/2027 (n° 61) : l'adulte note aussi ce que l'enfant dit ou fait hors de l'écran (« Nomme », « En vrai », « Dans la vraie
// vie », « Je dis le mot »). Trois « pas encore » notés là faisaient retomber le jeu de l'écran du niveau 11 au niveau 1, et reculer l'objectif des lettres.
//   A : « Nomme » (Q.1) et « En vrai » (C.3) ne touchent plus le jeu, dans aucun sens ;  B : l'objectif des lettres ;
//   A aussi, depuis le 02/01/2027 (partie 2) : « En vrai » des toilettes (X.2), sans étoile ni ami en plus : les toilettes ne se gagnent pas ;
//   C : soins, « Bonjour », comptines, associations : la réussite fait avancer comme avant, le reste ne fait plus retomber (les toilettes non plus) ;
//   D : tous les jeux ouverts un par un : un jeu nouveau qui mélange les deux sortes de notes se voit.
//       (Deux ateliers, « Aimants syllabes » et « Miroir », écrivent aussi dans Q.3 et D.1 : ils ne s'ouvrent pas ici, voir essais-comptes.js.)
// Les vrais écrans sont ouverts et touchés dans la fausse page. Node seul. Enfant inventé, aucune donnée de famille.
// RACINE=/autre/copie essaie une autre version (celle d'avant doit être rouge). PARTIE=A,B n'essaie que ces parties.
import assert from 'node:assert/strict';
import path from 'node:path';
const { ROOT, attendre, jusque, tables, rejets, avancerHeure } = await import('./fausse-page-j.mjs');
const M = (f) => import(path.join(ROOT, f));
const db = await M('db.js'); const aba = await M('modules/aba.js'); const niveaux = await M('modules/levels.js'); const images = await M('modules/choice-trial.js');
const W = await M('modules/widgets.js'); const speech = await M('speech.js'); const S = await M('modules/section-i18n.js'); const { defaultCards } = await M('data.js');
const { createNavigator, evaluateAll } = await M('modules/spaces.js'); const { h } = await M('modules/util.js'); const { rateFromOutcome } = await M('modules/auto-rating.js');
const { applyTrial, defaultTrialState } = await M('modules/trial-engine.js'); const { evaluate } = await M('modules/progress.js'); const { GOALS } = await M('modules/goals.js'); const soins = await M('modules/ex-hygiene.js');
const recompenses = await M('modules/rewards-kids.js'); const { perChildKey } = await M('modules/child-profiles.js'); const { TOILET_STEPS, RHYMES, ASSOCIATIONS } = await M('modules/content.js');
const cards = defaultCards(); speech.setCardCatalog(cards); await aba.loadContext(); await niveaux.loadLevels(); S.setActiveLang('fr');
const vue = h('main', {}); document.body.append(vue);
const state = { lang: 'fr', parent: true, cards, onlyReviewed: false, space: 'session' };
const nav = createNavigator({ container: vue, state, goHome() {} });

const LIMITE = 60000; const voir = async (test, quoi) => { assert.ok(await jusque(test, LIMITE), quoi); };
const corps = () => vue.querySelector('.exercise-body') || vue; const onglets = () => corps().querySelectorAll('.seg button');
const ouvrir = async (id, { enLigne = false, onglet = null } = {}) => {
  nav.leave(); navigator.onLine = enLigne; nav.openGoal(id); await voir(() => vue.querySelector('.exercise-body'), `${id} s’ouvre`);
  if (onglet) await toucher(onglets().find((b) => onglet.test(b.textContent)));
};
const toucher = async (b) => { assert.ok(b, 'le bouton existe'); await voir(() => !b.disabled, 'le bouton se touche'); avancerHeure(2000); if (b.classList.contains('choice') && b.onclick) b.onclick({ currentTarget: b, target: b, preventDefault() {} }); else b.click(); await attendre(2); };
// La fenêtre de l'autocollant bloque les étoiles suivantes : l'enfant choisit.
const choisirAutocollant = async () => { if (recompenses.rewardState().stars >= 5) await voir(() => document.body.querySelector('.kid-overlay'), 'les autocollants s’ouvrent'); const f = document.body.querySelector('.kid-overlay'); if (!f) return; for (const c of ['.theme-tile', '.sticker-pick']) await toucher(f.querySelector(c)); await toucher(f.querySelectorAll('.picker-body button').at(-1)); await attendre(5); };
const oublier = async () => { images.resetChoiceTrialCache(); await niveaux.loadLevels(); }; // l'application fermée puis rouverte
const IDS = GOALS.map((g) => g.id);
const vider = async () => {
  nav.leave(); W.stopAllChoiceTimers(); await choisirAutocollant(); await attendre(5); for (const t of tables.values()) t.clear();
  globalThis.KalimatiStorage.setItem(perChildKey('kalimati-rewards-v1'), '{}');
  // Une famille neuve : les derniers essais, gardés en mémoire d'une famille à l'autre, sont remplacés par dix vieux essais ratés.
  for (const id of aEssayer) for (let i = 0; i < 60; i += 1) await db.addTrial(note(id, 'minus', 'vieux', {}, -40 * JOUR));
  await oublier(); for (const id of aEssayer) await niveaux.setLevel(id, 1);
};
const aEssayer = ['Q.1', 'C.3', 'X.2', 'W.1', 'W.2', 'W.3', 'W.4', 'L.1', 'H.2', 'H.3'];
const essais = async (id) => (await db.getAllTrials()).filter((t) => t.goalId === id && t.item !== 'vieux').sort((a, b) => a.ts - b.ts);
const JOUR = 86400000; const jourDe = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
let numero = 0; const note = (goalId, result, item, meta, ecart = 0) => { numero += 1; const ts = Date.now() + ecart; return { id: `n${numero}`, goalId, result, item, prompt: null, ts: ts + numero / 1000, day: jourDe(ts), week: '2026-W01', meta, intervenant: 'parents', environment: 'home', reinforcer: null }; };
// Ce que le jeu de l'écran écrit, avec la fonction et les marques du vrai jeu.
const ECRAN = { 'Q.1': { mode: 'receptif' }, 'C.3': { mode: 'ecran' }, 'X.2': { game: 'next' }, 'W.1': { game: 'next' }, 'W.2': { game: 'next' }, 'W.3': { game: 'next' }, 'W.4': { game: 'next' }, 'L.1': { mode: 'simulateur' }, 'H.2': {}, 'H.3': {} };
const ecran = async (id, n, { erred = false } = {}) => { for (let i = 0; i < n; i += 1) await rateFromOutcome(id, { erred, helped: false }, { item: `e${i % 10}`, meta: ECRAN[id] }); await attendre(2); };
const niveau = (id) => niveaux.levelOf(id).currentLevel;
const photo = async (id) => JSON.parse(JSON.stringify({ niveau: niveaux.levelOf(id), garde: (await db.getSetting('levels'))?.[id], images: images.getTrialState(id), imagesGardees: sansPlaces(await db.getSetting(`trialState:${id}`)) }));
const sansPlaces = (garde) => garde && { ...garde, recentPositions: undefined }; // où la dernière question a posé ses images : rien de ce que l'enfant a appris
// L'adulte note : la note est écrite, et le panneau est prêt pour la suivante (il ne répond pas tant qu'il écrit).
const combien = () => tables.get('trials').size;
const noter = async (sorte, panneau = corps()) => {
  const avant = combien(); const p = panneau.querySelector('.rating.rating-adult'); /* le panneau ; depuis la partie 2, une phrase d'adulte peut être sous le cadenas avant lui */ await toucher(p.querySelector(`.rate-${sorte}`)); if (sorte === 'prompt') await toucher(p.querySelector('.prompt-row button'));
  await voir(() => combien() === avant + 1, `la note « ${sorte} » est écrite`); await attendre(3);
};

// Le chemin jusqu'au panneau de l'adulte, sur le vrai écran.
const finir = async () => { for (let i = 0; i < 14 && !corps().querySelector('.rating.rating-adult'); i += 1) await toucher(corps().querySelectorAll('button.wide').find((b) => /fait/.test(b.textContent))); };
const parties = (process.env.PARTIE || 'A,B,C,D').split(','); let bons = 0; const rates = [];
async function essai(partie, nom, fn) {
  if (!parties.includes(partie)) return;
  await vider();
  try { await fn(); bons += 1; console.log(`✅ ${partie} ${nom}`); } catch (e) { rates.push(nom); console.log(`❌ ${partie} ${nom}\n   ${String(e?.stack || e).split('\n').slice(0, 7).join('\n   ')}`); }
}
const DEUX = [['Q.1', /Nomme/, 'expressif'], ['C.3', /En vrai/, 'reel']]; const TROIS = [...DEUX, ['X.2', /En vrai/, 'reel']]; // X.2 : même règle pour le jeu, et rien à gagner en plus
const familles = async (fn) => { for (const [id, onglet, mode] of DEUX) for (const enLigne of [false, true]) { await vider(); await fn(id, { onglet, enLigne }, mode, `${id} ${enLigne ? 'avec' : 'sans'} internet`); } };

// ==================== A. « Nomme » et « En vrai » ====================
await essai('A', 'mesures 1 et 2 : monté au niveau 11 à l’écran, trois « pas encore » puis trois « avec aide » dans « Nomme » ou « En vrai » : le jeu et la mémoire des images ne bougent pas', () => familles(async (id, ou, mode, dire) => {
  await ecran(id, 10); assert.equal(niveau(id), 11, `${dire} : dix réussites à l’écran font monter`);
  await ouvrir(id, ou); const avant = await photo(id);
  for (const sorte of ['minus', 'minus', 'minus', 'prompt', 'prompt', 'prompt']) { await noter(sorte); await attendre(3); }
  assert.equal(niveau(id), 11, `${dire} : le niveau reste`); assert.deepEqual(await photo(id), avant, `${dire} : ni barre, ni filet, ni image, ni séance`);
  const notes = (await essais(id)).slice(10); assert.deepEqual(notes.map((t) => t.result), ['minus', 'minus', 'minus', 'prompt', 'prompt', 'prompt'], `${dire} : les notes de l’adulte sont écrites`); assert.ok(notes.every((t) => t.meta.mode === mode));
}));

await essai('A', 'mesure 3 : loin d’une montée, dix puis vingt « pas encore » : aucun niveau perdu', () => familles(async (id, ou, mode, dire) => {
  await niveaux.setLevel(id, 20); await ouvrir(id, ou);
  for (const n of [10, 20]) { for (let i = 0; i < 10; i += 1) await noter('minus'); await attendre(3); assert.equal(niveau(id), 20, `${dire}, ${n} « pas encore »`); }
}));

await essai('A', 'quatorze réussites dans l’onglet de l’adulte : le niveau ne monte pas non plus, chaque réussite garde son étoile, et l’ami vient à la cinquième', () => familles(async (id, ou, mode, dire) => {
  await ouvrir(id, ou); const avant = await photo(id); let etoiles = 0; let avantNote = 0;
  for (let i = 1; i <= 14; i += 1) {
    avantNote = recompenses.rewardState().total; await noter('plus'); await attendre(5); const apres = recompenses.rewardState().total; etoiles += apres > avantNote ? 1 : 0; await choisirAutocollant();
    assert.equal(Boolean(vue.querySelector('.friend-reward-slot')?.firstChild), i >= 5, `${dire} : l’ami à la cinquième réussite, pas avant (${i})`);
  }
  assert.equal(etoiles, 14, `${dire} : quatorze étoiles`); assert.deepEqual(await photo(id), avant, `${dire} : le jeu ne bouge pas`); assert.equal(document.body.querySelectorAll('.level-toast').length, 0, `${dire} : aucune fête de niveau`);
}));

await essai('A', 'le jeu de l’écran garde sa propre règle : trois erreurs à l’écran après une montée le ramènent, et les notes de l’adulte n’y comptent pas', () => familles(async (id, ou, mode, dire) => {
  await ecran(id, 10); await ouvrir(id, ou); await noter('minus'); await noter('minus');
  await ecran(id, 2, { erred: true }); assert.equal(niveau(id), 11, `${dire} : deux erreurs à l’écran et deux « pas encore » ne font pas trois erreurs`);
  await ecran(id, 1, { erred: true }); assert.equal(niveau(id), 1, `${dire} : la troisième erreur à l’écran ramène`);
}));

await essai('A', 'annuler une note, ou corriger son aide, ne touche ni le niveau ni la mémoire des images', () => familles(async (id, ou, mode, dire) => {
  await ecran(id, 10); await ouvrir(id, ou); const avant = await photo(id);
  await noter('minus'); await noter('plus'); await attendre(3); const annuler = corps().querySelectorAll('.rating-adult button').find((b) => /Annuler/.test(b.textContent));
  await toucher(annuler); await attendre(5); assert.equal((await essais(id)).length, 11, `${dire} : la dernière note est annulée`); assert.deepEqual(await photo(id), avant, dire);
  await noter('minus'); await attendre(3); const essai = (await essais(id)).at(-1); await aba.corrigerEssai(essai, 'plus'); await attendre(5); assert.equal((await essais(id)).at(-1).result, 'plus'); assert.deepEqual(await photo(id), avant, `${dire} : corrigée`);
}));

await essai('A', 'corriger une note de l’écran refait la mémoire de son image avec l’écran seul : les « pas encore » de l’adulte sur la même lettre n’y entrent pas', async () => {
  for (const [id, , mode] of TROIS) {
    const memoires = []; for (const avecAdulte of [false, true]) {
      await vider(); await ecran(id, 10); if (avecAdulte) for (let i = 0; i < 4; i += 1) await aba.recordTrial(id, 'minus', { item: 'e0', meta: { mode, target: 'e0' } });
      await aba.corrigerEssai((await essais(id)).find((t) => t.item === 'e0'), 'prompt'); await attendre(5); const { e0 } = images.getTrialState(id).targets; memoires.push(JSON.parse(JSON.stringify(e0)));
    }
    assert.deepEqual(memoires[1], memoires[0], id); assert.ok(memoires[0]);
  }
});

await essai('A', 'l’application rouverte : d’anciens « pas encore » d’avant la réparation ne retiennent plus l’enfant, et n’entrent pas dans la mémoire des images d’un autre téléphone', async () => {
  for (const [id, , mode] of TROIS) {
    await vider(); for (let i = 0; i < 60; i += 1) await db.addTrial(note(id, 'minus', `ancien${i % 8}`, { mode, engine: 'R1', target: `ancien${i % 8}` }, -2 * JOUR));
    await db.addTrial(note(id, 'plus', 'vue', { ...ECRAN[id], engine: 'R1', target: 'vue' }, -2 * JOUR)); await oublier(); await images.loadTrialState(id);
    assert.deepEqual(images.getTrialState(id).targetOrder.filter((x) => x !== 'vieux'), ['vue'], `${id} : seules les images de l’écran sont apprises`);
    await ecran(id, 10); assert.equal(niveau(id), 11, `${id} : dix réussites à l’écran suffisent`);
  }
});

await essai('A', 'l’application rouverte entre des notes : l’enfant monte avec ses dix dernières réponses à l’écran ; les notes de l’adulte prises entre-temps n’y sont pas', async () => {
  for (const [id, , mode] of TROIS) {
    await vider(); await ecran(id, 5); for (let i = 0; i < 12; i += 1) await aba.recordTrial(id, 'minus', { item: 'x', meta: { mode } }); await oublier(); await ecran(id, 5); assert.equal(niveau(id), 11, id);
    await vider(); for (let i = 0; i < 12; i += 1) await aba.recordTrial(id, 'plus', { item: `x${i % 9}`, meta: { mode } }); await ecran(id, 2); await aba.corrigerEssai((await essais(id)).at(-1), 'prompt'); await attendre(5);
    assert.equal(niveau(id), 1, `${id} : refaire le calcul du jour ne compte pas non plus les notes de l’adulte`);
  }
});
await essai('A', 'les toilettes « En vrai » (X.2), sur le vrai écran : monté au niveau 11 à l’écran, puis « pas encore », « avec aide », et quatorze réussites : ni niveau, ni barre, ni mémoire des images, ni étoile, ni ami, ni fête ; les notes sont écrites, annulées et corrigées comme ailleurs', async () => {
  for (const enLigne of [false, true]) {
    await vider(); await ecran('X.2', 10); assert.equal(niveau('X.2'), 11); await ouvrir('X.2', { enLigne, onglet: /En vrai/ }); await finir(); document.body.querySelectorAll('.level-toast').forEach((f) => f.remove()); /* la fête du jeu de l'écran, gagnée juste avant */ const avant = await photo('X.2'); const etoiles = JSON.stringify(recompenses.rewardState());
    for (const sorte of ['minus', 'minus', 'minus', 'prompt', 'prompt', 'prompt', ...Array(14).fill('plus')]) await noter(sorte); await attendre(3);
    assert.deepEqual(await photo('X.2'), avant, 'le jeu ne bouge pas'); assert.equal(JSON.stringify(recompenses.rewardState()), etoiles, 'aucune étoile'); assert.ok(!vue.querySelector('.friend-reward-slot')?.firstChild, 'aucun ami'); assert.equal(document.body.querySelectorAll('.level-toast').length, 0);
    const notes = (await essais('X.2')).slice(10); assert.equal(notes.length, 20); assert.ok(notes.every((t) => t.meta.mode === 'reel'));
    await toucher(corps().querySelectorAll('.rating-adult button').find((b) => /Annuler/.test(b.textContent))); await attendre(5); assert.equal((await essais('X.2')).length, 29); await aba.corrigerEssai((await essais('X.2')).at(-1), 'minus'); await attendre(5); assert.deepEqual(await photo('X.2'), avant, 'annulée, corrigée');
  }
});
await essai('A', 'les jours suivants, « Nomme » propose d’autres lettres, pas toujours les mêmes dans le même ordre', async () => {
  for (const enLigne of [false, true]) {
    await vider(); const jours = []; const lettres = new Set(); for (let j = 0; j < 4; j += 1) {
      await oublier(); await niveaux.setLevel('Q.1', 1); /* le tirage repart, comme à l'ouverture */ await ouvrir('Q.1', { enLigne, onglet: /Nomme/ }); const vus = [];
      for (let i = 0; i < 10; i += 1) { await noter('minus'); vus.push((await essais('Q.1')).at(-1).item); lettres.add(vus.at(-1)); } jours.push(vus.join(' '));
    }
    assert.ok(new Set(jours).size === 4 && lettres.size > 6, `quatre ouvertures, ${enLigne ? 'avec' : 'sans'} internet :\n${jours.join('\n')}`);
  }
});
await essai('A', 'le jour de la mise à jour : le matin, l’ancienne version a fait monter avec des notes de l’adulte ; corriger une note de l’écran l’après-midi ne fait pas tomber', async () => {
  for (const [id, , mode] of TROIS) {
    await vider(); const debut = JSON.parse(JSON.stringify(niveaux.levelOf(id))); delete debut.debutJour; const at = Date.now();
    for (let i = 0; i < 15; i += 1) await db.addTrial(note(id, 'plus', `x${i % 9}`, { mode, engine: 'R1' })); await attendre(3); await ecran(id, 2);
    await db.setSetting('levels', { [id]: { ...debut, currentLevel: 50, maxLevelReached: 50, debutJour: { day: jourDe(at), at, state: debut, ...(id === 'X.2' ? { regle: 61 } : {}) } } }); /* X.2 : même un niveau posé avec la règle d'hier (61) */ await oublier(); assert.equal(niveau(id), 50);
    await aba.corrigerEssai((await essais(id)).find((t) => t.item === 'e1'), 'prompt'); await attendre(5); assert.equal(niveau(id), 50, `${id} : ce jour-là, le niveau reste`);
  }
});
await essai('A', 'Q.1 avec internet, « par quelle lettre commence… » : c’est un jeu de l’écran, il fait monter et redescendre', async () => {
  const jouer = async (n, erred) => { for (let i = 0; i < n; i += 1) await rateFromOutcome('Q.1', { erred, helped: false }, { item: `e${i}`, meta: { mode: 'initiale' } }); await attendre(2); };
  await jouer(10, false); assert.equal(niveau('Q.1'), 11); await jouer(3, true); assert.equal(niveau('Q.1'), 1);
});
await essai('A', 'une ancienne note de l’adulte, entrée dans la mémoire des images avant la réparation, puis annulée : l’image oubliée à cause d’elle revient', async () => {
  for (const [id, , mode] of TROIS) {
    await vider(); await ecran(id, 10); const sans = images.getTrialState(id).targets.e1; const ancienne = { ...note(id, 'minus', 'e1', { mode, engine: 'R1', target: 'e1' }) }; await db.addTrial(ancienne);
    const garde = JSON.parse(JSON.stringify(images.getTrialState(id))); garde.targets.e1 = { ...garde.targets.e1, presentations: garde.targets.e1.presentations + 1, aloneStreak: 0, errorStreak: 1, consecutiveErrors: 1 }; garde.recentOutcomes.push({ ts: ancienne.ts, result: 'minus', targetId: 'e1', day: ancienne.day }); await db.setSetting(`trialState:${id}`, garde); await oublier(); await images.loadTrialState(id); assert.equal(images.getTrialState(id).targets.e1.aloneStreak, 0);
    await aba.corrigerEssai(ancienne, 'prompt'); await attendre(5); assert.deepEqual({ ...images.getTrialState(id).targets.e1 }, { ...sans }, id);
  }
});

// Deuxième relecture, 02/01/2027 : une lettre apprise avant le moteur R1 était oubliée dès qu'on annulait ou corrigeait une note sur elle.
await essai('A', 'une image apprise il y a longtemps (notes sans la marque du moteur) : annuler ou corriger une note, de l’adulte ou de l’écran, ne la fait pas oublier', async () => {
  for (const [id, , mode] of DEUX) for (const geste of ['annuler', 'corriger', 'écran']) {
    await vider(); for (let i = 0; i < 4; i += 1) await db.addTrial(note(id, 'plus', 'apprise', { ...ECRAN[id], auto: true }, -30 * JOUR)); await oublier(); await images.loadTrialState(id);
    const avant = JSON.parse(JSON.stringify(images.getTrialState(id).targets.apprise)); assert.equal(avant.acquired, true, `${id} : apprise au départ`);
    if (geste === 'écran') { await rateFromOutcome(id, { erred: true, helped: false }, { item: 'apprise', meta: ECRAN[id] }); await attendre(2); await aba.removeTrial((await essais(id)).at(-1)); } else {
      const t = await aba.recordTrial(id, 'minus', { item: 'apprise', meta: { mode, target: 'apprise' } }); if (geste === 'annuler') await aba.removeTrial(t); else await aba.corrigerEssai(t, 'plus'); }
    await attendre(10); assert.deepEqual(JSON.parse(JSON.stringify(images.getTrialState(id).targets.apprise)), avant, `${id}, ${geste}`);
  }
});
// Une famille installée avant le 23/12 : la mémoire de ses images ne contient que les essais du moteur R1. La refaire avec les plus vieux en plus donnerait
// pour apprise une image que l'enfant rate encore. Et chez une autre, les vieux essais, même sans marque ni `meta`, y sont depuis le début.
await essai('A', 'annuler ou corriger une note refait la mémoire avec les mêmes essais que ceux d’où elle vient : ni oubliée, ni apprise à tort', async () => {
  const lire = (id) => JSON.parse(JSON.stringify(images.getTrialState(id).targets.M || null)); const vieux = async (id, liste) => { for (const [i, r] of liste.entries()) { const t = note(id, r, 'M', ECRAN[id], (-60 + i) * JOUR); if (i % 2) delete t.meta; await db.addTrial(t); } };
  for (const [id, , mode] of DEUX) for (const sorte of ['R1 seuls', 'tous']) for (const geste of ['adulte', 'annuler', 'corriger']) {
    const jouer = async (temoin) => {
      await vider(); await vieux(id, ['plus', 'minus', 'plus', 'plus']); const sansJour = note(id, 'minus', 'M', ECRAN[id], -50 * JOUR); delete sansJour.day; await db.addTrial(sansJour);
      if (sorte === 'R1 seuls') await db.setSetting(`trialState:${id}`, { actives: [] }); await oublier(); await images.loadTrialState(id);
      for (const erred of [true, false, true]) await rateFromOutcome(id, { erred, helped: false }, { item: 'M', meta: ECRAN[id] }); await attendre(2); const avant = lire(id);
      if (geste === 'adulte') { await aba.removeTrial(await aba.recordTrial(id, 'minus', { item: 'M', meta: { mode, target: 'M' } })); await attendre(10); assert.deepEqual(lire(id), avant, `${id}, ${sorte} : la note de l’adulte n’y change rien`); return null; }
      if (temoin && geste === 'annuler') return avant; await rateFromOutcome(id, { erred: !temoin, helped: false }, { item: 'M', meta: ECRAN[id] }); await attendre(2);
      if (!temoin) { const t = (await essais(id)).filter((x) => x.item === 'M').at(-1); await (geste === 'annuler' ? aba.removeTrial(t) : aba.corrigerEssai(t, 'plus')); await attendre(10); } return lire(id);
    };
    assert.deepEqual(await jouer(false), geste === 'adulte' ? null : await jouer(true), `${id}, ${sorte}, ${geste} : comme si la note avait toujours été juste`);
  }
});
await essai('A', 'une vraie correction compte encore : deux erreurs de suite à l’écran, dont une corrigée par l’adulte, et l’image n’est plus « apprise »', async () => {
  for (const [id] of DEUX) {
    await vider(); for (let i = 0; i < 4; i += 1) await db.addTrial(note(id, 'plus', 'M', ECRAN[id], -60 * JOUR)); await oublier(); await images.loadTrialState(id);
    for (const erred of [false, true]) await rateFromOutcome(id, { erred, helped: false }, { item: 'M', meta: ECRAN[id] }); await attendre(2); assert.equal(images.getTrialState(id).targets.M.acquired, true);
    await aba.corrigerEssai((await essais(id)).filter((t) => t.item === 'M').at(-2), 'minus'); await attendre(10); assert.equal(images.getTrialState(id).targets.M.acquired, false, id);
  }
});
await essai('A', 'des erreurs effacées du téléphone : il ne reste que de vieilles réussites, et corriger une note ne rend pas l’image « apprise »', async () => {
  for (const [id] of DEUX) {
    await vider(); for (let i = 0; i < 4; i += 1) await db.addTrial(note(id, 'plus', 'M', ECRAN[id], -60 * JOUR)); await db.setSetting(`trialState:${id}`, { actives: [], targets: { M: { presentations: 7, aloneTotal: 4, errorStreak: 3 } }, targetOrder: ['M'] }); await oublier(); await images.loadTrialState(id);
    await rateFromOutcome(id, { erred: true, helped: false }, { item: 'M', meta: ECRAN[id] }); await attendre(2); await aba.corrigerEssai((await essais(id)).filter((t) => t.item === 'M').at(-1), 'plus'); await attendre(10); assert.equal(images.getTrialState(id).targets.M.acquired, false, id);
  }
});
await essai('A', 'les toutes premières notes d’un jeu, prises avant que sa mémoire soit lue, comptent une fois, pas deux', async () => {
  for (const [id] of DEUX) for (const n of [1, 3]) { await vider(); images.resetChoiceTrialCache(); for (let i = 0; i < n; i += 1) await rateFromOutcome(id, { erred: false, helped: false }, { item: 'M', meta: ECRAN[id] }); await attendre(10); const { presentations, aloneStreak } = images.getTrialState(id).targets.M; assert.deepEqual([presentations, aloneStreak], [n, n], `${id}, ${n} notes`); }
});
await essai('A', 'une famille avec d’anciennes notes de l’adulte dans la mémoire : retirer une réussite ou baisser une note ne rend pas une image « apprise »', async () => {
  for (const [id, , mode] of DEUX) for (const marque of [false, true]) {
    await vider(); const M1 = marque ? { engine: 'R1', target: 'M' } : {}; const avec = (r, m, j) => db.addTrial(note(id, r, 'M', { ...m, ...M1 }, j * JOUR));
    for (const [i, r] of ['plus', 'plus', 'minus', 'plus'].entries()) await avec(r, ECRAN[id], -60 + i); await avec('minus', { mode }, -50); await avec('plus', ECRAN[id], -40); await avec('minus', { mode }, -30); await avec('plus', ECRAN[id], -20);
    const liste = (await essais(id)).filter((t) => t.item === 'M'); // la mémoire écrite par l'ancienne version, avec les notes de l'adulte dedans
    const ancienne = liste.reduce((e, t) => applyTrial(e, { targetId: 'M', result: t.result, day: t.day, kind: 'target', ts: t.ts }).state, defaultTrialState()); await db.setSetting(`trialState:${id}`, { ...ancienne, actives: [] });
    await oublier(); await images.loadTrialState(id); assert.equal(images.getTrialState(id).targets.M.acquired, false); await rateFromOutcome(id, { erred: false, helped: true }, { item: 'M', meta: ECRAN[id] }); await attendre(2);
    const derniere = async () => (await essais(id)).filter((t) => t.item === 'M').at(-1); const avant = JSON.parse(JSON.stringify(images.getTrialState(id).targets.M));
    await aba.corrigerEssai(await derniere(), 'minus'); await attendre(10); const apres = images.getTrialState(id).targets.M; assert.equal(apres.acquired, false, `${id} : corrigée`); assert.equal(apres.presentations, avant.presentations, `${id} : les mêmes essais`); assert.equal(apres.errorStreak, avant.errorStreak + 1, `${id} : l’erreur est comptée`);
    await aba.removeTrial(await derniere()); await attendre(10); assert.equal(images.getTrialState(id).targets.M.acquired, false, `${id} : annulée`); await aba.removeTrial(await derniere()); await attendre(10); assert.equal(images.getTrialState(id).targets.M.acquired, false, `${id} : une réussite de moins`);
  }
});
await essai('A', 'des notes de l’adulte avant ET après la mise à jour : annuler une fausse réussite de l’écran enlève bien « apprise »', async () => {
  for (const [id, , mode] of DEUX) {
    await vider(); const avec = (r, m, j) => db.addTrial(note(id, r, 'M', { ...m, engine: 'R1', target: 'M' }, j * JOUR)); await avec('minus', { mode }, -9); await avec('plus', ECRAN[id], -8); await avec('plus', ECRAN[id], -7);
    const liste = (await essais(id)).filter((t) => t.item === 'M'); const ancienne = liste.reduce((e, t) => applyTrial(e, { targetId: 'M', result: t.result, day: t.day, kind: 'target', ts: t.ts }).state, defaultTrialState());
    await db.setSetting(`trialState:${id}`, { ...ancienne, actives: [] }); await oublier(); await images.loadTrialState(id); // la mise à jour arrive ici
    await aba.recordTrial(id, 'minus', { item: 'M', meta: { mode, target: 'M' } }); await rateFromOutcome(id, { erred: false, helped: false }, { item: 'M', meta: ECRAN[id] }); await attendre(2); assert.equal(images.getTrialState(id).targets.M.acquired, true);
    await aba.removeTrial((await essais(id)).filter((t) => t.item === 'M').at(-1)); await attendre(10); const m = images.getTrialState(id).targets.M; assert.deepEqual([m.acquired, m.aloneStreak], [false, 2], id);
  }
});
await essai('A', 'les vieux essais effacés depuis l’écran du stockage : une image apprise reste apprise quand une note est annulée ou corrigée', async () => {
  for (const [id] of DEUX) for (const geste of ['annuler', 'corriger']) {
    await vider(); const vieux = []; for (let i = 0; i < 4; i += 1) { vieux.push(note(id, 'plus', 'M', { ...ECRAN[id], engine: 'R1', target: 'M' }, -300 * JOUR)); await db.addTrial(vieux.at(-1)); } await oublier(); await images.loadTrialState(id); assert.equal(images.getTrialState(id).targets.M.acquired, true);
    await db.deleteTrials(vieux.map((t) => t.id)); await rateFromOutcome(id, { erred: true, helped: false }, { item: 'M', meta: ECRAN[id] }); await attendre(2); const t = (await essais(id)).at(-1);
    await (geste === 'annuler' ? aba.removeTrial(t) : aba.corrigerEssai(t, 'plus')); await attendre(10); assert.equal(images.getTrialState(id).targets.M?.acquired, true, `${id}, ${geste}`);
  }
});
await essai('A', 'une image sortie de la mémoire du jeu n’y revient pas parce qu’une note de l’adulte est annulée', async () => {
  for (const [id, , mode] of DEUX) {
    await vider(); await db.addTrial(note(id, 'plus', 'sortie', { ...ECRAN[id], engine: 'R1', target: 'sortie' }, -30 * JOUR)); await ecran(id, 2); const garde = JSON.parse(JSON.stringify(images.getTrialState(id)));
    delete garde.targets.sortie; garde.targetOrder = garde.targetOrder.filter((x) => x !== 'sortie'); garde.actives = garde.actives || []; await db.setSetting(`trialState:${id}`, garde); await oublier(); await images.loadTrialState(id); assert.ok(!images.getTrialState(id).targets.sortie);
    await aba.removeTrial(await aba.recordTrial(id, 'minus', { item: 'sortie', meta: { mode, target: 'sortie' } })); await attendre(10); assert.ok(!images.getTrialState(id).targets.sortie, id);
  }
});
await essai('A', 'une ancienne note annulée sort aussi des derniers essais, du compte des essais et de la séance du jour', async () => {
  for (const [id, , mode] of DEUX) {
    await vider(); const v = note(id, 'minus', 'M', { mode, engine: 'R1', target: 'M' }); await db.addTrial(v);
    await db.setSetting(`trialState:${id}`, { actives: [], trialCount: 1, recentOutcomes: [{ ts: v.ts, result: 'minus', targetId: 'M', day: v.day }], session: { day: v.day, n: 1 } }); await oublier(); await images.loadTrialState(id);
    await aba.removeTrial(v); await attendre(10); const e = images.getTrialState(id); assert.deepEqual([e.trialCount, e.recentOutcomes.length, e.session.n], [0, 0, 0], id);
  }
});
// Le tirage : chaque note de l'adulte l'avance d'un cran, en direct comme après une réouverture, et jamais deux fois.
await essai('A', 'le tirage avance avec chaque note de l’adulte, sans fermer l’application, et l’ouvrir deux fois ne le change pas', async () => {
  for (const [id, , mode] of DEUX) {
    await vider(); await images.loadTrialState(id); const tirer = async () => { await niveaux.setLevel(id, 5); return niveaux.nextTrialRandom(id)(); }; // changer de niveau fait repartir le tirage
    const debut = await tirer(); for (let i = 0; i < 4; i += 1) await aba.recordTrial(id, 'minus', { item: 'x', meta: { mode } }); await attendre(2);
    const apres = await tirer(); assert.notEqual(apres, debut, `${id} : quatre notes plus tard, d’autres questions`);
    await niveaux.loadLevels(); await niveaux.loadLevels(); assert.equal(await tirer(), apres, `${id} : les notes relues ne sont pas comptées deux fois`);
  }
});
// Trois erreurs à l'écran corrigées en réussites : le niveau revient, aussi après un saut de l'adulte ce jour-là, et aussi quand la seule note de l'adulte est vieille.
await essai('A', 'corriger trois erreurs de l’écran rend le niveau, après un saut fait par l’adulte avec des notes « pas encore », et le jour de la mise à jour s’il n’y a que de vieilles notes', async () => {
  for (const [id, , mode] of DEUX) for (const cas of ['saut', 'mise à jour']) {
    await vider(); await niveaux.setLevel(id, 20); await attendre(3);
    if (cas === 'saut') await aba.recordTrial(id, 'minus', { item: 'x', meta: { mode } }); else await db.addTrial(note(id, 'plus', 'v', { mode }, -30 * JOUR));
    await ecran(id, 10); await ecran(id, 3, { erred: true }); await attendre(5); const bas = niveau(id);
    if (cas === 'mise à jour') { const l = JSON.parse(JSON.stringify(await db.getSetting('levels'))); delete l[id].debutJour.regle; await db.setSetting('levels', l); await oublier(); }
    const erreurs = (await essais(id)).filter((t) => t.result === 'minus' && t.meta.mode !== mode && t.item !== 'vieux'); assert.equal(erreurs.length, 3);
    for (const t of erreurs) { await aba.corrigerEssai(t, 'plus'); await attendre(10); } assert.ok(niveau(id) > bas, `${id}, ${cas} : ${bas} puis ${niveau(id)}`);
  }
});

// ==================== B. L'objectif des lettres ====================
const Q1 = GOALS.find((g) => g.id === 'Q.1'); const LETTRES = ['A', 'M', 'S', 'I', 'R', 'O', 'L', 'U', 'F', 'N', 'B', 'D', 'E'];
const montre = (x, jour, result = 'plus') => note('Q.1', result, x, { mode: 'receptif', auto: true }, -jour * JOUR); const nomme = (x, jour, result) => note('Q.1', result, x, { mode: 'expressif' }, -jour * JOUR);
const lire = (liste) => { const r = evaluate(Q1, liste, liste); return { done: r.done, pct: r.pct, detail: r.detail }; };
const deuxSeances = () => [2, 1].flatMap((j) => LETTRES.slice(0, 10).map((x) => montre(x, j)));
await essai('B', 'mesures 4, 5 et 6 : deux bonnes séances, puis dix lettres montrées et trois « pas encore » (ou « avec aide ») en nommant, avant ou après, sur les mêmes lettres ou sur d’autres : atteint', async () => {
  for (const result of ['minus', 'prompt']) for (const lettres of [LETTRES.slice(0, 3), LETTRES.slice(10, 13)]) for (const dabord of [true, false]) {
    const liste = deuxSeances(); const nommer = () => liste.push(...lettres.map((x) => nomme(x, 0, result)));
    if (dabord) nommer(); liste.push(...LETTRES.slice(0, 10).map((x) => montre(x, 0))); if (!dabord) nommer();
    const r = lire(liste); const dire = `${result}, ${lettres}, ${dabord ? 'avant' : 'après'}`; assert.equal(r.done, true, dire); assert.match(r.detail, /10\/10 réussies.*3\/3 séances réussies/, dire);
  }
});
await essai('B', 'mesures 4 et 6 sur les vrais écrans, avec et sans internet : l’adulte note dans « Nomme », l’objectif est atteint et le reste', async () => {
  for (const enLigne of [false, true]) for (const sorte of ['minus', 'prompt']) {
    await vider(); await db.setSetting('goalsReached', { v: 1, depuis: Date.now() - 30 * JOUR, vus: 0, jour: null, lus: 0, atteints: {} }); // une famille qui a la règle d'aujourd'hui
    for (const t of deuxSeances()) await db.addTrial(t); for (const x of LETTRES.slice(0, 10)) await rateFromOutcome('Q.1', { erred: false, helped: false }, { item: x, meta: ECRAN['Q.1'] });
    await ouvrir('Q.1', { enLigne, onglet: /Nomme/ }); for (let i = 0; i < 3; i += 1) await noter(sorte); await attendre(5);
    const r = (await evaluateAll()).results.get('Q.1'); assert.equal(r.status, 'done', `${sorte}, ${enLigne ? 'avec' : 'sans'} internet : ${r.detail}`); assert.ok(!r.aConsolider);
  }
});
await essai('B', 'un « pas encore » en nommant une lettre montrée ne la retire pas du compte, même quand il faut additionner les lettres montrées et les lettres nommées', async () => {
  const jour = (j) => [...LETTRES.slice(0, 5).map((x) => montre(x, j)), ...LETTRES.slice(5, 8).map((x) => nomme(x, j, 'plus')), ...LETTRES.slice(0, 3).map((x) => nomme(x, j, 'minus'))];
  const r = lire([2, 1, 0].flatMap(jour)); assert.match(r.detail, /8\/8 réussies/); assert.equal(r.done, true);
});
await essai('B', 'un jour où l’adulte demande seulement de nommer, et où rien ne vient, n’efface pas les séances réussies à l’écran', async () => {
  const liste = [...deuxSeances(), ...LETTRES.slice(0, 9).map((x) => nomme(x, 0, 'minus'))]; assert.match(lire(liste).detail, /2\/3 séances réussies/);
  const ratee = [...deuxSeances(), ...LETTRES.slice(0, 9).map((x) => montre(x, 0, 'minus'))]; assert.match(lire(ratee).detail, /0\/3 séances réussies/, 'une séance ratée à l’écran compte comme avant');
  const nommees = [...[2, 1].flatMap((j) => LETTRES.slice(0, 9).map((x) => nomme(x, j, 'plus'))), ...LETTRES.slice(0, 9).map((x) => nomme(x, 0, 'minus'))]; assert.match(lire(nommees).detail, /0\/3 séances réussies/, 'qui fait seulement nommer garde la règle d’avant : l’objectif n’est pas devenu plus facile');
});
await essai('B', 'une seule séance montrée à l’écran ne suffit pas à tenir la série pour celui qui ne nomme pas encore : les séances nommées ratées effacent les séances nommées, jamais la séance montrée', async () => {
  const neuf = LETTRES.slice(0, 9); const jours = (...suite) => suite.flatMap((r, i) => neuf.map((x) => (r === 'vu' ? montre(x, suite.length - 1 - i) : nomme(x, suite.length - 1 - i, r))));
  const serie = (...suite) => { const r = lire(jours(...suite)); return [/(\d)\/3 séances réussies/.exec(r.detail)[1], r.done].join(' '); };
  assert.equal(serie('vu', 'minus', 'minus', 'minus', 'plus', 'minus', 'minus', 'minus', 'plus'), '2 false'); assert.equal(serie('vu', 'minus', 'minus', 'plus', 'plus'), '3 true', 'une séance montrée et deux nommées de suite : atteint');
  assert.equal(serie('plus', 'plus', 'minus', 'vu'), '1 false'); assert.equal(serie('vu', 'plus', 'minus'), '1 false');
  const petite = [...LETTRES.slice(0, 9).map((x) => nomme(x, 2, 'plus')), ...LETTRES.slice(0, 9).map((x) => montre(x, 1)), ...LETTRES.slice(0, 5).map((x) => montre(x, 0)), ...LETTRES.slice(0, 4).map((x) => nomme(x, 0, 'minus'))];
  assert.match(lire(petite).detail, /2\/3 séances réussies/, 'aujourd’hui, cinq lettres montrées ; quatre « pas encore » sur ces mêmes lettres n’en font pas une séance ratée');
});
await essai('B', 'le détail lu par l’adulte parle de la dernière séance : une petite séance à l’écran d’il y a deux mois ne cache pas les lettres nommées aujourd’hui', async () => {
  const r = lire([...LETTRES.slice(0, 5).map((x) => montre(x, 60)), ...LETTRES.slice(0, 10).map((x) => nomme(x, 0, 'plus'))]); assert.match(r.detail, /10\/10/); assert.equal(r.done, false);
});
await essai('B', 'mille histoires tirées au sort : jamais moins avancé qu’avant, jamais moins que l’écran seul ; qui fait seulement l’un des deux est compté comme avant', async () => {
  let graine = 61; const hasard = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; }; const un = (l) => l[Math.floor(hasard() * l.length)];
  const sansMarque = (l) => l.map((t) => ({ ...t, meta: {} })); // la règle d'avant ne regardait pas d'où venait la note
  const pareil = (a, b) => assert.deepEqual(a, b); const plus = (a, b, quoi) => assert.ok(Number(a.done) > Number(b.done) || (a.done === b.done && a.pct >= b.pct), `${quoi} : ${JSON.stringify([a, b])}`); let differents = 0;
  for (let n = 0; n < 1000; n += 1) {
    const facile = hasard(); const liste = []; for (let j = 4; j >= 0; j -= 1) for (let i = Math.floor(hasard() * 24); i > 0; i -= 1) { const r = hasard() < 0.55 + facile * 0.45 ? 'plus' : un(['minus', 'prompt']); liste.push(hasard() < 0.6 ? montre(un(LETTRES), j, r) : nomme(un(LETTRES), j, hasard() < 0.5 ? r : 'minus')); }
    const ecranSeul = liste.filter((t) => t.meta.mode !== 'expressif'); const nommeSeul = liste.filter((t) => t.meta.mode === 'expressif'); const r = lire(liste);
    plus(r, lire(sansMarque(liste)), 'qu’avant'); plus(r, lire(ecranSeul), 'que l’écran seul'); pareil(lire(ecranSeul), lire(sansMarque(ecranSeul))); pareil(lire(nommeSeul), lire(sansMarque(nommeSeul)));
    if (JSON.stringify(r) !== JSON.stringify(lire(sansMarque(liste)))) differents += 1;
  }
  assert.ok(differents > 200, `les histoires mélangées changent vraiment (${differents})`);
});
await essai('B', 'dans « En vrai » (C.3), rien ne change pour l’objectif : montrer à l’écran et faire en vrai sont le même travail', async () => {
  const C3 = GOALS.find((g) => g.id === 'C.3'); const liste = [...Array.from({ length: 8 }, (_, i) => note('C.3', 'plus', `a${i}`, { mode: 'ecran' }, -JOUR)), ...Array.from({ length: 3 }, (_, i) => note('C.3', 'minus', `b${i}`, { mode: 'reel' }))];
  const r = evaluate(C3, liste, liste); assert.equal(r.done, false); assert.match(r.detail, /^7\/10/);
});

// ==================== C. Les autres jeux qui ont les deux sortes de notes ====================
const AILLEURS = [
  ['X.2', 'les toilettes', () => ouvrir('X.2', { onglet: /En vrai/ }).then(finir)], ['W.1', 'les mains', () => ouvrir('W.1', { onglet: /En vrai/ }).then(finir)], ['W.2', 'le visage', () => ouvrir('W.2', { onglet: /En vrai/ }).then(finir)],
  ['W.3', 'les dents', () => ouvrir('W.3', { onglet: /En vrai/ }).then(finir)], ['W.3', 'le minuteur des dents', () => ouvrir('W.3', { onglet: /Minuteur/ })], ['L.1', '« Dans la vraie vie »', () => ouvrir('L.1')],
  ['H.2', '« Je dis le mot », comptines', () => ouvrir('H.2', { onglet: /Je dis/ })], ['H.3', '« Je dis le mot », associations', () => ouvrir('H.3', { onglet: /Je dis/ })],
];
await essai('C', 'soins, toilettes, « Bonjour », comptines, associations : juste après une montée, trois « pas encore » puis trois « avec aide » hors de l’écran ne font plus retomber ; dix, vingt non plus', async () => {
  for (const [id, nom, aller] of AILLEURS) {
    await vider(); await ecran(id, 10); assert.equal(niveau(id), 11); await aller(); for (const sorte of ['minus', 'minus', 'minus', 'prompt', 'prompt', 'prompt']) await noter(sorte); await attendre(3); assert.equal(niveau(id), 11, `${id}, ${nom}`);
    await niveaux.setLevel(id, 20); for (let i = 0; i < 20; i += 1) await noter('minus'); await attendre(3); assert.equal(niveau(id), 20, `${id}, ${nom} : vingt « pas encore »`);
  }
});
await essai('C', 'dix « pas encore » hors de l’écran n’entrent pas non plus dans le retour en arrière du prochain essai à l’écran ; dix erreurs à l’écran, oui', async () => {
  for (const id of ['W.1', 'X.2', 'H.3']) for (const horsEcran of [true, false]) {
    await vider(); await niveaux.setLevel(id, 20); for (let i = 0; i < 10; i += 1) await ecran(id, 1, { erred: i % 5 < 2 }); assert.equal(niveau(id), 20, `${id} : six réussites sur dix, le niveau tient`);
    for (let i = 0; i < 9; i += 1) { if (horsEcran) await aba.recordTrial(id, 'minus', { item: 'x', meta: { mode: id === 'H.3' ? 'expressif' : 'reel' } }); else await ecran(id, 1, { erred: true }); }
    await ecran(id, 1); assert.equal(niveau(id), horsEcran ? 20 : 19, `${id}, ${horsEcran ? 'hors de l’écran' : 'à l’écran'}`);
  }
});
await essai('C', 'les dix soins de « Toutes mes routines » : la note « En vrai » porte la même marque, et ne fait pas retomber', async () => {
  assert.equal(soins.HYGIENE_ROUTINES.length, 10);
  for (const routine of soins.HYGIENE_ROUTINES) {
    await vider(); const id = routine.goalId; await ecran(id, 10); const boite = soins.hygieneRoutineView(routine.id, { lang: 'fr', parent: true, onCleanup() {} }); vue.replaceChildren(boite); await attendre(2);
    for (let i = 0; i < 14 && !boite.querySelector('.rating.rating-adult'); i += 1) await toucher(boite.querySelectorAll('button.wide').find((b) => /fait/.test(b.textContent)));
    for (let i = 0; i < 3; i += 1) await noter('minus', boite); await attendre(3); assert.equal((await essais(id)).at(-1).meta.mode, 'reel', routine.id); assert.equal(niveau(id), 11, routine.id);
  }
});
await essai('C', 'la réussite hors de l’écran fait avancer exactement comme avant : mêmes étoiles, même montée, même arrêt de la série', async () => {
  // La règle d'avant ne regardait pas la marque : W.2 reçoit les mêmes notes sans elle. Tant que rien ne retombe, les deux jeux restent ensemble.
  let graine = 7; const hasard = () => { graine = (graine * 1103515245 + 12345) % 2147483648; return graine / 2147483648; }; let montees = 0; let ecarts = 0;
  for (let n = 0; n < 12; n += 1) {
    await vider(); if (n % 2) for (const id of ['W.1', 'W.2']) await niveaux.setLevel(id, 41); /* et près d'un changement d'étape */ let ensemble = true; let bien = false; let reste = 0; // des suites de réussites, puis un à quatre « pas encore » ou « avec aide »
    for (let i = 0; i < 40; i += 1) {
      if (!reste) { bien = !bien; reste = 1 + Math.floor(hasard() * (bien ? 14 : 4)); } reste -= 1; const r = bien ? 'plus' : hasard() < 0.5 ? 'minus' : 'prompt'; const avant = niveau('W.2');
      await aba.recordTrial('W.1', r, { item: `x${i % 6}`, meta: { mode: 'reel' } }); await aba.recordTrial('W.2', r, { item: `x${i % 6}`, meta: {} }); await attendre(0);
      const [a, b] = ['W.1', 'W.2'].map((id) => niveaux.levelOf(id)); if (b.currentLevel < avant) ensemble = false; if (ensemble && b.currentLevel > avant) montees += 1;
      assert.ok(a.currentLevel >= b.currentLevel || !ensemble, 'jamais plus bas'); if (ensemble) assert.deepEqual([a.currentLevel, a.starsInLevel, a.cleanRun, a.fastStreak], [b.currentLevel, b.starsInLevel, b.cleanRun, b.fastStreak], `histoire ${n}, note ${i}`); else { ecarts += 1; break; }
    }
  }
  assert.ok(montees >= 10 && ecarts >= 2, `les histoires montent (${montees}) et l’ancienne règle retombe (${ecarts})`);
});
await essai('C', 'toilettes et mains : arrivé aux étapes complètes du puzzle, l’enfant les garde après trois « pas encore » à la salle de bain', async () => {
  for (const [id, aller, toutes] of [['X.2', AILLEURS[0][2], TOILET_STEPS.length], ['W.1', AILLEURS[1][2], soins.getHygieneRoutine('mains').steps.length]]) {
    await vider(); for (const j of [2, 1]) for (let i = 0; i < 10; i += 1) await db.addTrial(note(id, 'plus', `e${i}`, { ...ECRAN[id], auto: true }, -j * JOUR)); await oublier(); await niveaux.setLevel(id, 150);
    const pieces = async () => { await ouvrir(id, { onglet: /Puzzle|ordre/i }); return corps().querySelectorAll('.puzzle-slot').length; };
    assert.equal(await pieces(), 4, `${id} : quatre étapes au début`); await ecran(id, 5); assert.ok(niveau(id) > 150, `${id} : monté (${niveau(id)})`); assert.equal(await pieces(), toutes, `${id} : toutes les étapes`);
    await aller(); for (let i = 0; i < 3; i += 1) await noter('minus'); await attendre(3); assert.equal(await pieces(), toutes, `${id} : toujours toutes les étapes`);
  }
});
await essai('C', 'comptines et associations : trois bonnes images choisies de suite, écrites « avec aide », ne font plus retomber ; trois mauvaises, oui', async () => {
  for (const id of ['H.2', 'H.3']) for (const bonne of [true, false]) {
    await vider(); await ecran(id, 10); await ouvrir(id, { onglet: /image/ });
    for (let n = 0; n < 3; n += 1) {
      const phrase = corps().querySelector('details .adult-text').textContent.trim(); const { emoji } = (id === 'H.2' ? RHYMES : ASSOCIATIONS).find((x) => `${x.start} ${x.end}`.trim() === phrase); const juste = (c) => c.textContent.startsWith(emoji);
      const avant = (await essais(id)).length; if (!bonne) await toucher(corps().querySelectorAll('.choice').find((c) => !juste(c))); await toucher(corps().querySelectorAll('.choice').find(juste)); await attendre(5);
      const apres = await essais(id); assert.equal(apres.length, avant + 1, `${id} : noté`); assert.equal(apres.at(-1).result, bonne ? 'prompt' : 'minus', `${id} : ${phrase}`); if (n < 2) await ouvrir(id, { onglet: /image/ });
    }
    assert.equal(niveau(id), bonne ? 11 : 1, `${id}, ${bonne ? 'bonnes' : 'mauvaises'} images`);
  }
});
await essai('C', 'la bonne image « avec aide », dont l’adulte précise ensuite l’aide : refaire le calcul du jour ne fait pas retomber non plus', async () => {
  for (const id of ['H.2', 'H.3']) {
    await vider(); await ecran(id, 10); for (let i = 0; i < 3; i += 1) await aba.recordTrial(id, 'prompt', { item: `b${i}`, meta: { aide: 'choix-visuel' } }); await attendre(3); assert.equal(niveau(id), 11);
    for (const t of (await essais(id)).slice(-3)) await aba.corrigerEssai(t, 'prompt', {}, { prompt: 'verbal' });
    await ecran(id, 1, { erred: true }); await aba.corrigerEssai((await essais(id)).at(-1), 'plus'); await attendre(5); assert.equal(niveau(id), 11, id); // cette correction-là refait le calcul du jour
  }
});
await essai('C', 'un mot pas encore dit, un soin pas encore fait seul : l’image apprise à l’écran n’est pas oubliée, et le délai des dix essais n’avance pas', async () => {
  for (const [id, mode] of [['H.2', 'expressif'], ['H.3', 'expressif'], ['W.1', 'reel'], ['X.2', 'reel']]) {
    await vider(); await ecran(id, 10); const avant = await photo(id); for (const r of ['minus', 'minus', 'prompt']) await aba.recordTrial(id, r, { item: 'e0', meta: { mode, target: 'e0' } }); await attendre(3);
    const apres = await photo(id); assert.deepEqual(apres.images.targets, avant.images.targets, id); assert.equal(apres.niveau.depuisChangement, avant.niveau.depuisChangement, `${id} : le délai`);
  }
});
await essai('C', 'pour changer d’étape (neuf réussites sur dix, chaque jour), un « pas encore » en vrai compte toujours, comme avant : il retient au niveau 50, il ne fait pas retomber', async () => {
  for (const avec of [false, true]) {
    await vider(); for (const j of [3, 2, 1]) for (let i = 0; i < 13; i += 1) if (i < 12 || avec) await db.addTrial(note('W.1', i < 12 ? 'plus' : 'minus', i < 12 ? `e${i % 6}` : 'x', i < 12 ? { ...ECRAN['W.1'], auto: true, target: `e${i % 6}` } : { mode: 'reel' }, -j * JOUR));
    await oublier(); await niveaux.setLevel('W.1', 50); await attendre(3); if (avec) for (let i = 0; i < 2; i += 1) await aba.recordTrial('W.1', 'minus', { item: 'x', meta: { mode: 'reel' } });
    await ecran('W.1', 10); assert.equal(niveau('W.1') > 50, !avec, avec ? 'retenu' : 'monté'); assert.ok(niveau('W.1') >= 50);
  }
});
await essai('C', 'à l’écran, rien n’a changé : trois erreurs juste après une montée ramènent, dans chacun de ces jeux', async () => {
  for (const id of aEssayer) { await vider(); await ecran(id, 10); assert.equal(niveau(id), 11, id); await ecran(id, 3, { erred: true }); assert.equal(niveau(id), 1, id); }
});

await essai('C', 'un autre téléphone : « pas encore » dit après quatre réussites, l’image reste apprise ; et une « bonne image » corrigée en « pas encore » redevient une erreur qui fait retomber', async () => {
  await vider(); for (let i = 0; i < 4; i += 1) await db.addTrial(note('H.3', 'plus', 'pain', { mode: 'expressif' }, -2000)); for (let i = 0; i < 2; i += 1) await db.addTrial(note('H.3', 'minus', 'pain', { mode: 'expressif' }, -1000));
  await oublier(); await images.loadTrialState('H.3'); assert.equal(images.getTrialState('H.3').targets.pain?.acquired, true);
  await vider(); await ecran('H.3', 10); assert.equal(niveau('H.3'), 11);
  for (let i = 0; i < 3; i += 1) { const t = await aba.recordTrial('H.3', 'prompt', { item: `c${i}`, meta: { aide: 'choix-visuel', first: true } }); assert.equal(niveau('H.3'), 11); await aba.corrigerEssai(t, 'minus'); await attendre(10); }
  for (let i = 0; i < 100 && niveau('H.3') !== 1; i += 1) await attendre(20); // le niveau se refait après l'écriture, sans que l'appel l'attende : 10 ms ne suffisent pas sur une machine occupée
  assert.equal(niveau('H.3'), 1);
});

await essai('C', 'les notes écrites par la version d’avant, sans marque (« Je dis le mot », vrai brossage) : trois « pas encore » ne font pas retomber ; une image mal choisie compte toujours', async () => {
  const { horsEcran, peutFaireRetomber } = await M('modules/essais-comptes.js'); const t = (goalId, result, item, meta, prompt = null) => ({ goalId, result, item, prompt, meta });
  for (const x of [t('H.3', 'minus', 'lait', { target: 'lait' }), t('H.2', 'prompt', 'lait', { target: 'lait' }, 'verbal'), t('W.3', 'minus', 'brossage', {})]) assert.deepEqual([horsEcran(x), peutFaireRetomber(x)], [true, false], JSON.stringify(x));
  for (const x of [t('H.3', 'minus', 'lait', { choix: 'visuel', erred: true }), t('W.3', 'minus', 'brosse', { game: 'next' }), t('B.1', 'minus', 'chat', {})]) assert.deepEqual([horsEcran(x), peutFaireRetomber(x)], [false, true], JSON.stringify(x));
  assert.deepEqual([horsEcran(t('H.3', 'prompt', 'lait', { aide: 'choix-visuel' }, 'visuel')), peutFaireRetomber(t('H.3', 'prompt', 'lait', { aide: 'choix-visuel' }, 'visuel'))], [false, false]);
});

// ==================== D. Tous les jeux ====================
await essai('D', 'les 134 jeux, tous les onglets, avec et sans internet : là où le jeu note lui-même, la note de l’adulte porte la marque « hors de l’écran » ; les jeux qui mélangent sont nommés', async () => {
  const sortes = new Map(); aba.onTrial((t) => { const v = sortes.get(t.goalId) || { jeu: 0, adulte: [] }; if (t.meta.auto === true || 'first' in t.meta) v.jeu += 1; else v.adulte.push(t.meta.mode || ''); sortes.set(t.goalId, v); });
  assert.equal(IDS.length, 134);
  for (const id of IDS) for (const enLigne of [false, true]) {
    await ouvrir(id, { enLigne }); const n = Math.max(1, onglets().length);
    for (let o = 0; o < n; o += 1) {
      if (onglets().length) await toucher(onglets()[o]);
      for (let i = 0; i < 6; i += 1) { const l = corps().querySelectorAll('.choice').filter((b) => !b.disabled && !b.classList.contains('picked')); if (l.length) await toucher(l[i % l.length]); }
      for (let i = 0; i < 25; i += 1) { const b = corps().querySelectorAll('.count-token').find((x) => !x.classList.contains('counted') && !x.classList.contains('count-other') && !x.classList.contains('distractor')); if (!b) break; await toucher(b); }
      for (let i = 0; i < 14; i += 1) { const b = corps().querySelectorAll('button.wide').find((x) => /fait/.test(x.textContent)); if (!b) break; await toucher(b); }
      for (const b of [...corps().querySelectorAll('.rating-adult .rate-minus')]) if (corps().contains(b)) await toucher(b);
      if (id === 'L.1') { await toucher(corps().querySelectorAll('button').find((b) => /Dire bonjour/.test(b.textContent))); await toucher(corps().querySelector('.social-card')); }
    }
  }
  const melanges = [...sortes].filter(([, v]) => v.jeu && v.adulte.length); const fautifs = melanges.filter(([, v]) => v.adulte.some((m) => !['expressif', 'reel'].includes(m))).map(([id]) => id);
  assert.deepEqual(fautifs, [], 'une note de l’adulte sans marque, dans un jeu qui note aussi lui-même'); assert.deepEqual(melanges.map(([id]) => id).sort(), ['C.3', 'H.2', 'H.3', 'L.1', 'Q.1', 'W.1', 'W.2', 'W.3', 'X.2'], 'un jeu de plus, ou de moins, doit être regardé');
  assert.ok(sortes.size >= 100, `assez de jeux notés (${sortes.size})`);
});

nav.leave(); W.stopAllChoiceTimers(); assert.deepEqual(rejets.map(String), [], 'aucune panne cachée');
console.log(`${bons} essais bons, ${rates.length} ratés`); process.exit(rates.length ? 1 : 0);
