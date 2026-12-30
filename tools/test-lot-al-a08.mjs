// test-lot-al-a08.mjs — Lot AL, groupe A08 : éditeur de cartes, écran Parler, accueil, bande de phrase, toucher.
// Node seul, sans navigateur : une petite page factice suffit. Chaque essai porte l'identifiant de l'erreur corrigée.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ok = (m) => console.log(`✅ ${m}`);
const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

// ---------- La page factice ----------
const idDe = new Map();
class Noeud {
  constructor(tag) {
    Object.assign(this, { tag, children: [], attrs: {}, dataset: {}, ecoute: {}, className: '', hidden: false, isConnected: true, scrollLeft: 0, offsetLeft: 0, offsetWidth: 0, clientWidth: 0 });
    const node = this;
    const noms = () => node.className.split(/\s+/).filter(Boolean);
    this.classList = {
      add: (...l) => { node.className = [...new Set([...noms(), ...l])].join(' '); },
      remove: (...l) => { node.className = noms().filter((n) => !l.includes(n)).join(' '); },
      contains: (n) => noms().includes(n),
      toggle: (n, on = !noms().includes(n)) => { node.classList[on ? 'add' : 'remove'](n); return on; },
    };
    this.style = { setProperty() {} };
  }
  setAttribute(k, v) { this.attrs[k] = v; if (k === 'id') idDe.set(v, this); }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...l) { this.children.push(...l.flat().filter((x) => x !== null && x !== undefined && x !== false)); }
  replaceChildren(...l) { this.children = []; this.append(...l); }
  remove() {}
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  set textContent(t) { this.children = [String(t)]; }
  tous() { return this.children.filter((c) => c instanceof Noeud).flatMap((c) => [c, ...c.tous()]); }
  querySelector(s) { const nom = s.replace('.', ''); return this.tous().find((n) => n.classList.contains(nom)) || null; }
  addEventListener(t, f) { (this.ecoute[t] ||= []).push(f); }
  envoyer(t, e = {}) { for (const f of this.ecoute[t] || []) f({ type: t, button: 0, clientX: 0, clientY: 0, ...e }); }
}
const creer = (id) => { const n = new Noeud('div'); n.setAttribute('id', id); return n; };
globalThis.Node = Noeud;
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
globalThis.CSS ||= { escape: String };
globalThis.document = {
  documentElement: { dir: 'ltr', lang: 'fr', dataset: {} }, hidden: false, visibilityState: 'visible',
  createElement: (t) => new Noeud(t), createTextNode: (t) => String(t), getElementById: (id) => idDe.get(id) || null,
  querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, body: new Noeud('body'),
};
const dits = [];
let duree = 30;
globalThis.SpeechSynthesisUtterance = class { constructor(t) { this.text = t; } };
// Lot 1 (1.m) : phrase vide, Nour est dessiné à la place de la barre des temps. Un dessin vide suffit ici.
globalThis.DOMParser ||= class { parseFromString() { return { querySelector: () => null, documentElement: Object.assign(new Noeud('svg'), { nodeName: 'svg', attributes: [], querySelectorAll: () => [] }) }; } };
document.importNode ||= (n) => n;
const synth = {
  speaking: false, pending: false, cours: null, addEventListener() {}, resume() {},
  getVoices: () => [['fr', 'fr-FR'], ['Majed', 'ar-SA'], ['en', 'en-GB']].map(([name, lang]) => ({ name, lang, localService: true })),
  speak(u) { if (/\p{L}/u.test(u.text)) dits.push(`${u.lang}|${u.text}`); synth.speaking = true; synth.cours = u; u.t = setTimeout(() => { synth.speaking = false; synth.cours = null; u.onend?.({}); }, duree); },
  cancel() { const u = synth.cours; synth.cours = null; synth.speaking = false; if (u) { clearTimeout(u.t); setTimeout(() => u.onerror?.({ error: 'interrupted' }), 0); } },
};
globalThis.window = { speechSynthesis: synth, addEventListener() {}, removeEventListener() {}, dispatchEvent() {}, setTimeout, clearTimeout, matchMedia: () => ({ matches: false }) };

// ---------- 1. Deux touchers pour confirmer ----------
const { deuxTouchers } = await import('../modules/deux-touchers.js');
{
  let heure = 0; let montre = 0; let cache = 0;
  const garde = deuxTouchers({ maintenant: () => heure });
  const toucher = (question = '') => garde.confirme({ montrer: () => { montre += 1; }, cacher: () => { cache += 1; }, question });
  assert.equal(toucher(), false); heure = 150;
  assert.equal(toucher(), false, 'un double toucher nerveux ne confirme pas'); heure = 900;
  assert.equal(toucher(), true);
  assert.deepEqual([montre, cache], [1, 1]);
  toucher('a'); heure = 2000;
  assert.equal(toucher('b'), false, 'une autre question est posée de nouveau');
  garde.annuler();
  ok('A08-37 — supprimer ou remplacer demande deux touchers séparés');
}

// ---------- 2. Le toucher de Parler ----------
const aac = await import('../modules/aac-plus.js');
const { bindTap, acceptTap } = await import('../modules/tap-engine.js');
{
  const essai = (key) => {
    const el = new Noeud('button'); const vu = [];
    bindTap(el, () => vu.push('mot'), { key, onPress: () => vu.push('voix'), onCancel: () => vu.push('coupe'), onRejected: (r) => vu.push(r) });
    return { el, vu, doigt: () => { el.envoyer('pointerdown'); el.envoyer('pointerup'); el.envoyer('click'); } };
  };
  const a = essai('a08-1');
  a.doigt(); assert.deepEqual(a.vu, ['voix', 'mot'], 'un toucher = un mot dit tout de suite');
  a.doigt(); assert.deepEqual(a.vu, ['voix', 'mot', 'double'], 'le 2e toucher collé ne coupe pas et ne relance pas la voix');
  const b = essai('a08-2');
  b.el.envoyer('pointerdown'); b.el.envoyer('pointercancel');
  assert.deepEqual(b.vu, ['voix', 'coupe'], 'la page défile : la voix s’arrête, aucun mot posé');
  const c = essai('a08-3');
  c.el.envoyer('click'); assert.deepEqual(c.vu, ['mot'], 'contacteur ou clavier : toujours accepté');
  const e = essai('a08-4');
  e.el.envoyer('pointerdown'); await pause(420); e.el.envoyer('pointerup'); e.el.envoyer('click');
  assert.deepEqual(e.vu, ['voix', 'mot'], 'un appui long pose le mot');
  assert.equal(acceptTap({ key: 'a08-5', movedPx: 500 }), !aac.steadyHandEnabled());
  assert.equal(aac.appuiDemande(), 0, 'sans réglage du parent, aucun délai');
  ok('A08-07, A08-08, A08-50 — un toucher parle toujours, un double toucher ou un défilement ne dérange rien');
}
const { createEarlyVoice } = await import('../modules/voice-early.js');
{
  let voix = 0;
  const tot = createEarlyVoice({ sayCard: () => { voix += 1; }, stopSpeaking() {}, tapFeedback() {}, passesFilter: () => true, isParent: () => false });
  const el = {};
  tot.start({}, el); await pause(1300); tot.confirm(el, () => { voix += 1; });
  assert.equal(voix, 1, 'un appui de plus de 1,2 s dit le mot une seule fois');
  tot.confirm(el, () => { voix += 1; });
  assert.equal(voix, 2, 'le clic suivant, sans doigt, parle');
  ok('A08-51 — un appui long ne dit pas le mot deux fois');
}

// ---------- 3. Les places de la grille ----------
const grille = await import('../modules/grid-layout.js');
{
  const oui = { id: 'oui', cat: 'base', gridRow: 1, gridCol: 2, positions: { '4x4': { row: 1, col: 2 } } };
  assert.equal(grille.cardAt([oui], 'base', 1, 2, 'autre'), oui);
  assert.equal(grille.cardAt([oui], 'manger', 1, 2), null);
  assert.equal(grille.moveNeedsConfirmation({ id: 'n', isNew: true }, 1, 2, 4, true), true, 'case prise : on demande toujours');
  const liste = grille.assignPositions([{ id: 'a', cat: 'base', order: 1 }, { id: 'b', cat: 'base', order: 2 }], 4);
  const [a] = liste;
  const rendue = grille.freeRestoredPlaces([{ ...a, id: 'neuve' }, liste[1]], a, 4);
  assert.notDeepEqual([rendue.gridRow, rendue.gridCol], [a.gridRow, a.gridCol], 'la carte rendue ne se pose pas sur une autre');
  ok('A08-02, A08-31 — aucune carte n’est chassée sans question, deux cartes ne partagent jamais une case');
}
creer('editor');
const { placeDemandee } = await import('../editor.js');
{
  const fiche = { gridRow: 2, gridCol: 3 };
  assert.deepEqual(placeDemandee('2', '3', fiche, 4), { place: null, erreur: '' }, 'place inchangée : aucun déplacement');
  assert.deepEqual(placeDemandee('', '', {}, 4), { place: null, erreur: '' });
  assert.deepEqual(placeDemandee('1', '4', fiche, 4), { place: { row: 1, col: 4 }, erreur: '' });
  for (const [l, c] of [['1', '5'], ['2.5', '1'], ['0', '1'], ['', '3']]) assert.ok(placeDemandee(l, c, fiche, 4).erreur, `${l}/${c} doit être refusé avec un message`);
  ok('A08-01, A08-36 — changer la catégorie ne déplace rien, une case impossible se dit');
}

// ---------- 4. La recherche, l'accueil, les petits textes ----------
const { chercherCartes } = await import('../modules/talk-modes.js');
{
  const cartes = ['Gâteau', 'Eau', 'Œuf', 'Parc', 'Dehors'].map((fr) => ({ id: fr, fr }));
  const trouve = (q) => chercherCartes(q, cartes).cards.map((c) => c.id);
  assert.equal(trouve('eau')[0], 'Eau');
  assert.equal(trouve('gateau')[0], 'Gâteau');
  assert.equal(trouve('oeuf')[0], 'Œuf');
  assert.equal(trouve('parc')[0], 'Parc');
  assert.deepEqual(trouve(''), []);
  ok('A08-25 — la recherche montre d’abord la carte qui porte le mot écrit');
}
const { TEXTES_PARLER, texteParler } = await import('../modules/parler-textes.js');
{
  const langues = ['fr', 'en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh'];
  const trous = (t) => (t.match(/\{\w+\}/g) || []).sort().join();
  for (const [cle, table] of Object.entries(TEXTES_PARLER)) {
    for (const l of langues) assert.ok(table[l] && trous(table[l]) === trous(table.fr), `${cle} en ${l}`);
  }
  assert.equal(texteParler('effacer', 'en'), 'Clear');
  assert.equal(texteParler('effacer', 'shi'), 'Effacer', 'amazigh : jamais un mot inventé');
  ok('A08-53 — les textes de Parler existent dans les 9 langues');
}
const { nextStep } = await import('../modules/home-now.js');
{
  const steps = [{ id: 1 }, { id: 2 }, { id: 3 }];
  assert.deepEqual(nextStep({ steps, doneIds: new Set([1]) }), { step: steps[1], rest: 2, after: steps[2] });
  assert.equal(nextStep({ steps, doneIds: new Set([1, 2, 3, 99]) }), null);
  ok('A08-43, A08-44 — l’accueil annonce la même étape que Ma journée');
}

// ---------- 5. La phrase entière est dite dans la langue de l'enfant ----------
const { inflectStrip, getTense, setTense } = await import('../modules/morphology.js');
const speech = await import('../speech.js');
const { defaultCards } = await import('../data.js');
const base = defaultCards();
const carte = (id) => { const c = base.find((x) => x.id === id); assert.ok(c, id); return c; };
const mots = (lang, ...ids) => ids.map((id) => ({ card: carte(id), lang }));
globalThis.fetch = async (url) => { try { return new Response(read(String(url).replace(/^.*?(locales|voix)\//, '$1/').replace(/\?.*$/, ''))); } catch { return new Response('', { status: 404 }); } };
{
  assert.equal(inflectStrip(mots('en', 'c-manger-pain')).extraLang, 'en', 'dès le premier mot (A08-10)');
  for (const [lang, code] of [['en', 'en-GB'], ['ar', 'ar-SA']]) {
    const strip = mots(lang, 'c-base-je-veux', 'c-manger-pain');
    const phrase = inflectStrip(strip);
    dits.length = 0;
    assert.equal(await speech.sayNaturalSentence({ ...phrase, lang: 'fr', cards: strip }), true);
    assert.deepEqual(dits, [`${code}|${phrase.sentenceExtra}`], `${lang} : la phrase affichée est la phrase dite`);
    const avecVoix = [strip[0], { lang, card: { ...strip[1].card, audios: { [lang]: new Blob(['x']) } } }];
    dits.length = 0;
    assert.equal(await speech.sayNaturalSentence({ ...phrase, lang: 'fr', cards: avecVoix }), false, 'la voix du parent passe avant celle du téléphone');
    assert.deepEqual(dits, []);
  }
  ok('A08-09, A03-10, A08-10 — anglais et arabe : la phrase lue est la phrase dite, jamais le français');
}

// ---------- 6. La bande de phrase ----------
const { createStripController } = await import('../modules/strip-controller.js');
for (const id of ['strip', 'strip-cards', 'btn-lang', 'btn-play', 'btn-back', 'btn-clear', 'morph-slot', 'suggest-row', 'talk-sub']) creer(id);
{
  const el = (id) => idDe.get(id);
  const state = { strip: [], playing: -1, lang: 'en', parent: false, cards: base, space: 'talk', modeling: false, model: [], talkMode: 'coach', onlyReviewed: false, amazighScript: 'both', twin: null };
  const label = (card) => card.fr;
  const cardElement = (card) => { const n = new Noeud('button'); n.dataset.cardId = card.id; const l = new Noeud('span'); l.className = 'label'; l.textContent = card.fr; n.append(l); return n; };
  const app = { state, $: (s) => idDe.get(s.slice(1)), cardElement, tappableCard: cardElement, cardVisual: () => new Noeud('i'), label, fillLabel: (n, t) => { n.textContent = t; }, openLangPicker() {}, setLang() {}, showEchoCue() {} };
  const bande = createStripController(app);
  bande.setupStrip();
  const poser = (...items) => { state.strip = [...state.strip, ...items]; bande.renderStrip(); };
  const allumes = () => el('strip-cards').children.filter((n) => n.classList.contains('lit')).map((n) => n.dataset.cardId);
  const coach = () => el('morph-slot').tous();
  duree = 120;

  poser(...mots('en', 'c-base-je-veux', 'c-manger-pain'));
  assert.equal(coach().some((n) => n.classList.contains('coach-tense')), false, 'pas de bouton Hier / Après sans effet en anglais (A08-10)');
  assert.equal(texteParler('direPhrase', 'en'), 'Say the sentence');
  dits.length = 0;
  await coach().find((n) => n.classList.contains('coach-sentence')).onclick();
  assert.equal(dits.length, 1); assert.match(dits[0], /^en-GB\|/);
  ok('A08-09, A08-53 — le bouton de la phrase entière parle anglais à un enfant anglais');

  dits.length = 0;
  const lecture = el('btn-play').onclick(); el('btn-play').onclick(); await pause(40);
  assert.deepEqual(allumes(), ['c-base-je-veux']);
  assert.equal(dits.length, 1, 'le 2e toucher collé sur ▶ ne coupe pas la phrase (A08-17)');
  poser(...mots('en', 'c-manger-pomme'));
  speech.stopSpeaking(); await lecture; await pause(20);
  assert.deepEqual(allumes(), [], 'aucun ancien mot ne reste allumé (A08-13)');
  dits.length = 0; await el('btn-play').onclick();
  assert.equal(dits.length, 3, 'toucher ▶ plus tard redit toute la phrase');
  ok('A08-13, A08-17 — un mot coupé s’éteint, un double toucher ne coupe rien');

  el('btn-clear').onclick(); assert.equal(state.strip.length, 0); assert.equal(el('btn-clear').textContent, '↩');
  poser(...mots('en', 'c-manger-pomme')); assert.equal(el('btn-clear').textContent, '✕');
  el('btn-clear').onclick(); assert.equal(state.strip.length, 0, 'l’ancienne phrase ne remplace pas le nouveau mot (A08-20)');
  el('btn-clear').onclick(); assert.equal(state.strip.length, 1, '↩ remet la dernière phrase effacée');
  ok('A08-20 — effacer puis poser un mot ne ramène plus l’ancienne phrase');

  state.lang = 'fr'; state.strip = [];
  poser(...mots('fr', 'c-personnes-maman', 'c-actions-manger'));
  assert.match(el('strip-cards').textContent, /Maman\s*mange$/, 'la vraie forme dans la vraie phrase (A08-14)');
  // 11.15 : la barre dit déjà « Maman mange ». Le bouton du coach ne l'écrit pas une deuxième fois ; il l'écrit quand la phrase dit plus.
  const coachDit = () => coach().find((n) => n.classList.contains('coach-sentence')).textContent;
  assert.equal(coachDit(), '🔊 Dire la phrase');
  state.strip = []; poser(...mots('fr', 'c-base-je-veux', 'c-manger-pain', 'c-jouer-dessin-anime')); assert.equal(coachDit(), '🔊 Je veux manger du pain et regarder le dessin animé', 'le « et » n’est pas dans la barre');
  state.strip = []; poser(...mots('fr', 'c-personnes-maman', 'c-actions-manger'));
  setTense('past'); el('btn-back').onclick(); el('btn-back').onclick();
  assert.equal(getTense(), 'present', 'phrase vide : retour au présent (A19-15)');
  poser(...mots('fr', 'c-actions-manger')); setTense('past'); bande.renderStrip();
  assert.match(el('strip-cards').textContent, /J'ai mangé/, 'J’ai, pas Je ai (A19-16)');
  setTense('present');
  state.strip = []; poser(...mots('fr', 'c-base-s-il-te-plait'));
  assert.equal(el('suggest-row').children.some((n) => n.dataset.cardId === 'c-base-s-il-te-plait'), false, 'un mot posé n’est pas reproposé (A08-19)');
  state.parent = true; el('talk-sub').dataset.vide = '1'; bande.renderTalkSub();
  const vide = el('talk-sub').textContent; el('talk-sub').dataset.vide = ''; bande.renderTalkSub();
  assert.notEqual(el('talk-sub').textContent, vide, 'dossier vide : son message reste (A08-55)');
  ok('A08-14, A08-19, A08-55, A19-15, A19-16 — accord, suggestions et sous-titre justes');
}

// ---------- 7. Ce que la page factice ne montre pas : lecture du code ----------
{
  const bande = read('modules/strip-controller.js');
  assert.match(bande, /if \(state\.parent \|\| isFallbackMode\(\) \|\| !state\.strip\.length\) return;/, 'A08-16');
  const editeur = read('editor.js');
  assert.doesNotMatch(editeur, /getUserMedia|new MediaRecorder|new Audio\(/, 'micro et lecture : les outils communs seulement');
  const pro = read('modules/profile-journey.js');
  assert.ok(pro.indexOf('app.renderAll()') < pro.lastIndexOf('await goTo(dest)'), 'A08-49 : redessiner avant d’ouvrir');
  // Lot AL (A04) : la règle est passée de cloud-sync.js à sync-fusion.js ; tools/test-lot-al-a04.mjs l'essaie avec deux téléphones.
  assert.match(read('modules/sync-fusion.js'), /if \(!lc && trace && trace >= quand\(rc\) && !revenue\(cle\)\) continue;/, 'A08-29');
  for (const f of ['deux-touchers', 'impression', 'parler-grille', 'parler-textes']) assert.match(read('sw.js'), new RegExp(`'\\./modules/${f}\\.js'`), `${f} hors ligne`);
  for (const f of ['editor.js', 'modules/views.js', 'modules/strip-controller.js']) assert.ok(read(f).split('\n').length <= 801, `${f} : 800 lignes au plus`);
  ok('A08-04, A08-16, A08-29, A08-49 — micro commun, mesures, synchro, démarrage pro, fichiers hors ligne');
}
console.log('✅ Lot AL, groupe A08 : tous les essais passent.');
process.exit(0);
