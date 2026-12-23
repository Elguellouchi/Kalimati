#!/usr/bin/env node
// test-lot-al-a20.mjs — Lot AL, groupe A20 : première ouverture, amis, étoiles et jardin, demandes de l'enfant, « Sur moi », réglages.
// Sans navigateur ni réseau : une petite base en mémoire (qui peut refuser), un petit écran, une voix qui note ce qu'on lui demande.
// Usage : node tools/test-lot-al-a20.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const ok = (text) => console.log(`✅ ${text}`);
const wait = (ms = 5) => new Promise((r) => { setTimeout(r, ms); });
const JOUR = 86400000;

// ---------- Petite base en mémoire : une transaction à la fois, tout ou rien ----------
const stores = new Map();
const table = (name) => { if (!stores.has(name)) stores.set(name, new Map()); return stores.get(name); };
const refuse = { read: null, write: null }; // (table, clé) => vrai : cet accès échoue
const copy = (value) => (value === undefined ? undefined : structuredClone(value));
const erreur = (name) => Object.assign(new Error(name), { name });
globalThis.IDBRequest = class { constructor() { this.result = undefined; } };
let turn = Promise.resolve();
function transaction() {
  const tr = { error: null };
  const undo = [];
  const waiting = [];
  let [started, dead, open, release] = [false, false, 0, null];
  const previous = turn;
  turn = new Promise((resolve) => { release = resolve; });
  const finish = () => { if (open || dead || !started) return; dead = true; tr.oncomplete?.(); release(); };
  tr.abort = () => { if (dead) return; dead = true; undo.reverse().forEach((back) => back()); setTimeout(() => { tr.onabort?.(); release(); }, 0); };
  const ask = (work) => {
    const req = new IDBRequest();
    open += 1;
    const go = () => {
      if (dead) return;
      try { req.result = work(); } catch (error) { tr.error = error; req.error = error; tr.abort(); return; }
      setTimeout(() => { if (dead) return; req.onsuccess?.(); open -= 1; setTimeout(finish, 0); }, 0);
    };
    if (started) go(); else waiting.push(go);
    return req;
  };
  tr.objectStore = (name) => {
    const map = table(name);
    const write = (key, change) => ask(() => {
      if (refuse.write?.(name, key)) throw erreur('QuotaExceededError');
      const before = map.has(key) ? [map.get(key)] : null;
      undo.push(() => { if (before) map.set(key, before[0]); else map.delete(key); });
      change();
      return key;
    });
    return {
      get: (key) => ask(() => { if (refuse.read?.(name, key)) throw erreur('UnknownError'); return copy(map.get(key)); }),
      getAll: () => ask(() => [...map.values()].map(copy)),
      put: (value, key) => { const id = key ?? value.id; return write(id, () => map.set(id, copy(value))); },
      delete: (key) => write(key, () => map.delete(key)),
    };
  };
  void previous.then(() => { started = true; waiting.forEach((go) => go()); setTimeout(finish, 0); });
  return tr;
}
globalThis.indexedDB = { open: () => { const request = { result: { transaction, close() {} } }; setTimeout(() => request.onsuccess?.(), 0); return request; } };
const reglages = () => table('settings');
const vider = () => { stores.clear(); refuse.read = null; refuse.write = null; };

// ---------- Petit écran : assez pour h(), les boutons, les textes et les sélecteurs simples ----------
const classes = (node) => {
  const lire = () => new Set(String(node.className).split(/\s+/).filter(Boolean));
  const poser = (set) => { node.className = [...set].join(' '); };
  return {
    contains: (c) => lire().has(c), add: (...l) => poser(new Set([...lire(), ...l])), remove: (...l) => poser(new Set([...lire()].filter((c) => !l.includes(c)))),
    toggle: (c, force) => { const s = lire(); const oui = force === undefined ? !s.has(c) : Boolean(force); if (oui) s.add(c); else s.delete(c); poser(s); return oui; },
  };
};
class FakeNode {
  constructor(tag = '#text', text = '') { this.tag = tag; this.kids = []; this.text = text; this.attrs = {}; this.className = ''; this.style = { setProperty() {} }; this.dataset = {}; this.parent = null; this.value = ''; this.hidden = false; }
  get classList() { return classes(this); }
  get offsetWidth() { return 1; }
  setAttribute(k, v) { this.attrs[k] = v; if (['hidden', 'disabled', 'checked'].includes(k)) this[k] = true; else if (k === 'value') this.value = v; else if (k === 'class') this.className = v; else if (k === 'id') this.id = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...nodes) { for (const n of nodes) { if (n === null || n === undefined || n === false) continue; const node = n instanceof FakeNode ? n : new FakeNode('#text', String(n)); node.remove(); node.parent = this; this.kids.push(node); } }
  appendChild(n) { this.append(n); return n; }
  replaceChildren(...nodes) { this.kids.forEach((k) => { k.parent = null; }); this.kids = []; this.append(...nodes); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); this.parent = null; }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n === document.body; }
  get textContent() { return this.tag === '#text' ? this.text : this.kids.map((k) => k.textContent).join(''); }
  set textContent(v) { if (this.tag === '#text') this.text = String(v); else this.replaceChildren(...(v === '' ? [] : [String(v)])); }
  addEventListener() {}
  removeEventListener() {}
  tous(test, out = []) { if (test(this)) out.push(this); this.kids.forEach((k) => k.tous(test, out)); return out; }
  querySelectorAll(sel) {
    const [, tag, cls] = /^(\w+)?(?:\.([\w-]+))?$/.exec(sel) || [];
    return tag || cls ? this.tous((n) => n !== this && n.tag !== '#text' && (!tag || n.tag === tag) && (!cls || n.classList.contains(cls))) : [];
  }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  getClientRects() { return [1]; }
  focus() {}
  click() { return this.disabled ? undefined : this.onclick?.({ target: this }); }
}
globalThis.Node = FakeNode;
globalThis.window = globalThis;
const bus = new EventTarget();
for (const f of ['addEventListener', 'removeEventListener', 'dispatchEvent']) globalThis[f] = bus[f].bind(bus);
const html = new FakeNode('html');
html.classList.add('page');
globalThis.document = Object.assign(new EventTarget(), {
  createElement: (tag) => new FakeNode(tag), createElementNS: (_, tag) => new FakeNode(tag), createTextNode: (t) => new FakeNode('#text', t), createDocumentFragment: () => new FakeNode('#fragment'),
  documentElement: html, body: new FakeNode('body'), querySelector: (s) => document.body.querySelector(s), querySelectorAll: (s) => document.body.querySelectorAll(s),
  getElementById: (id) => document.body.tous((n) => n.id === id)[0] || null,
});
globalThis.DOMParser = class { parseFromString() { return { querySelector: () => null, documentElement: null }; } };
globalThis.location = new URL('https://app.kalimati.test/');
const casier = new Map();
let plein = false;
globalThis.localStorage = {
  getItem: (k) => casier.get(k) ?? null, removeItem: (k) => { casier.delete(k); }, key: (i) => [...casier.keys()][i] ?? null, get length() { return casier.size; },
  setItem: (k, v) => { if (plein) throw erreur('QuotaExceededError'); casier.set(k, String(v)); },
};
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true, userAgent: '', platform: '', language: 'fr' } });
globalThis.fetch = async () => { throw new TypeError('aucun réseau dans ce test'); };
const dits = [];
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.speechSynthesis = { speaking: false, pending: false, getVoices: () => [], addEventListener() {}, resume() {}, cancel() {}, speak(u) { if (u.text.trim()) dits.push([u.text, u.lang]); setTimeout(() => u.onend?.(), 1); } };
globalThis.requestAnimationFrame = (f) => setTimeout(f, 1);

await import('../modules/storage.js');
const { cardWord, setDarijaScript, porteSonMot } = await import('../modules/languages.js');
const demandes = await import('../modules/kid-requests.js');
const { aboutMeToSave, FIELDS } = await import('../modules/about-me.js');
const { TEXTES_MONDE, enLangue } = await import('../modules/textes-enfant-monde.js');
const accueil = await import('../modules/onboarding.js');
const { sanitizeOnboardingDraft } = await import('../modules/onboarding-draft.js');
const fiche = await import('../modules/setting-sheet.js');
const { ceQuiPart } = await import('../modules/ce-qui-part.js');
const { enregistrer, NON_ENREGISTRE } = await import('../modules/enregistrer.js');
const { toArabic, loadArabicTexts, hasFrench } = await import('../modules/texte-arabe.js');
await loadArabicTexts();

// ---------- 1. Demandes de l'enfant : le bon mot, la bonne image, la bonne langue (A20-01, 12, 13, 15, 36) ----------
{
  const { requestCardFor, requestSpeech, sanitizeShortcuts, REQUESTS } = demandes;
  const faim = { id: 'c-base-j-ai-faim', fr: 'J’ai faim', emoji: '🍽️' };
  const mal = { id: 'c-base-j-ai-mal', fr: 'J’ai mal', emoji: '🤕' };
  assert.equal(requestCardFor('mal', [faim, mal]), mal, 'A20-01 : « J’ai mal » montre J’ai mal');
  assert.equal(requestCardFor('mal', [faim]), null, 'A20-01 : jamais « J’ai faim » à la place');
  assert.equal(requestCardFor('mal', [{ ...mal, hidden: true }]), null, 'une carte cachée ne sert pas');
  assert.equal(requestCardFor('mal', [{ ...mal, fr: 'J’ai froid' }]), null, 'une carte réécrite ne sert pas');
  const copie = { id: 'onb-1', wordId: 'c-base-j-ai-mal', fr: "J'ai mal" };
  assert.equal(requestCardFor('mal', [copie]), copie, 'une carte copiée est retrouvée par son mot');
  for (const kind of Object.keys(REQUESTS)) {
    const [fr, dr, ar] = REQUESTS[kind].say;
    assert.deepEqual(requestSpeech(kind, 'fr'), { text: fr, lang: 'fr' });
    assert.deepEqual(requestSpeech(kind, 'dr'), { text: dr, lang: 'ar' });
    assert.deepEqual(requestSpeech(kind, 'ar'), { text: ar, lang: 'ar' });
    for (const lang of ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh']) {
      const dit = requestSpeech(kind, lang);
      assert.equal(dit.lang, lang);
      assert.notEqual(dit.text, fr, `A20-12 : ${kind} en ${lang} n’est pas du français`);
    }
    setDarijaScript('latin');
    assert.match(REQUESTS[kind].drLat, /^[A-Za-z0-9]+$/, 'A20-36 : le mot existe en lettres latines');
    setDarijaScript('arabe');
  }
  assert.ok(requestSpeech('mal', 'dr').text.includes(REQUESTS.mal.dr) && requestSpeech('pause', 'dr').text.includes(REQUESTS.pause.dr), 'A20-13 : le mot écrit est le mot dit');
  assert.deepEqual(sanitizeShortcuts(['mal', 'mal', 'boire']), ['mal', 'boire', 'toilets'], 'A20-15 : trois raccourcis différents');
  assert.deepEqual(sanitizeShortcuts(['inconnu', 3, null]), ['toilets', 'pause', 'aide']);
  ok('demandes : bonne carte, bon mot, bonne langue, trois raccourcis différents');
}

// ---------- 2. « Sur moi » : on n'efface jamais ce qu'on n'a pas touché (A20-03) ----------
{
  const gardee = { prenom: 'Mon enfant', besoins: 'allergie', appeler: 'Maman', nouveau: 'champ d’une version plus récente' };
  assert.deepEqual(aboutMeToSave(gardee, { calme: ' un câlin ' }), { ...gardee, calme: 'un câlin' });
  assert.deepEqual(aboutMeToSave(gardee, { besoins: '' }), { prenom: 'Mon enfant', appeler: 'Maman', nouveau: gardee.nouveau }, 'une case vidée par l’adulte est vidée');
  assert.deepEqual(aboutMeToSave(undefined, { aime: 'x'.repeat(500) }), { aime: 'x'.repeat(300) });
  assert.ok(!/jamais envoyée|ne sort jamais/.test(read('modules/about-me.js') + read('modules/dashboard.js')), 'A20-18 : plus de phrase fausse');
  ok('« Sur moi » : seules les cases touchées changent, la phrase sur la sauvegarde est vraie');
}

// ---------- 3. Première ouverture (A20-04 à A20-11) ----------
{
  const { createOnboarding, ONBOARDING_KEY: FINI, ONBOARDING_PENDING_KEY: ATTENTE, ONBOARDING_SNOOZE_KEY: PAUSE, SUGGESTED_WORDS } = accueil;
  const mots = SUGGESTED_WORDS.map((w) => w.id);
  const lancer = async (cols = 4) => {
    const app = { state: { lang: 'fr', cols, cards: [], cat: 'all' }, vus: [], ouvert: 0, empreintes: 0 };
    app.nav = { openScreen: (make) => { app.ecran = make(); }, back() {} };
    app.openSpace = () => { app.ouvert += 1; };
    app.setLang = async (lang) => { app.state.lang = lang; };
    app.saveLayoutFingerprint = async () => { app.empreintes += 1; };
    app.accueil = createOnboarding(app);
    await app.accueil.load();
    await wait(20);
    return app;
  };
  const visible = (app) => Boolean(app.accueil.callout());

  vider();
  assert.ok(visible(await lancer()), 'premier lancement : l’encart est là');
  reglages().set('seeded', true); // les cartes de départ sont semées, puis le parent ferme
  assert.ok(visible(await lancer()), 'A20-04 : l’accueil pas fini revient à l’ouverture suivante');
  reglages().set(PAUSE, Date.now() + JOUR);
  assert.ok(!visible(await lancer()), '« Plus tard » est respecté');
  reglages().set(PAUSE, Date.now() - JOUR);
  assert.ok(visible(await lancer()), 'après la pause, l’encart revient');
  reglages().set('profile', { name: 'Mon enfant' });
  assert.ok(!visible(await lancer()), 'un téléphone réglé autrement n’est pas dérangé');

  vider(); reglages().set('seeded', true);
  assert.ok(!visible(await lancer()), 'un téléphone déjà en service (sans attente notée) ne rejoue rien');
  vider(); refuse.read = () => true;
  assert.ok(!visible(await lancer()), 'mémoire illisible : aucun accueil par erreur');

  // Fermé à l'étape 3, puis refus du téléphone, puis réussite, avec double toucher et 2 colonnes.
  vider();
  reglages().set('seeded', true); reglages().set(ATTENTE, true); reglages().set('obfGrids', [{ id: 'vieux', name: 'Ancienne grille' }]);
  reglages().set('onboardingDraft', { lang: 'dr', selection: mots.slice(1, 4), step: 3, at: Date.now() - 8 * JOUR });
  const app = await lancer(2);
  assert.ok(visible(app), 'A20-04 : huit jours après, les choix sont toujours là');
  app.accueil.open();
  const finir = () => app.ecran.tous((n) => n.id === 'onb-finish')[0];
  assert.ok(finir(), 'l’accueil reprend à l’étape 3');
  refuse.write = (nom) => nom === 'cards';
  finir().click(); await wait(80);
  assert.ok(app.ecran.querySelector('.onboarding-failed'), 'A20-07 : le refus est dit');
  assert.notEqual(reglages().get(FINI), true, 'A20-07 : rien n’est noté terminé');
  assert.ok(reglages().get('onboardingDraft')?.selection.length === 3 && app.ouvert === 0, 'les choix restent');
  assert.equal(reglages().get('obfGrids').length, 1, 'aucun dossier vide');
  refuse.write = null;
  const bouton = finir(); bouton.click(); bouton.disabled = false; bouton.click(); await wait(150);
  const cartes = [...table('cards').values()];
  assert.equal(cartes.length, 3, 'A20-06 : un double toucher ne crée qu’une grille');
  assert.deepEqual(cartes.map((c) => `${c.gridRow}/${c.gridCol}`), ['1/1', '1/2', '2/1'], 'A20-05 : chaque carte a sa place');
  assert.deepEqual(reglages().get('obfGrids').map((g) => g.id).slice(0, 1), ['vieux'], 'A18-32 : l’ancien dossier garde son nom');
  assert.match(reglages().get('obfGrids')[1].color, /^#[0-9A-F]{6}$/i, 'A18-14 : la couleur est gardée');
  assert.deepEqual([reglages().get(FINI), reglages().get(ATTENTE), reglages().get('onboardingDraft'), reglages().get('lang')], [true, false, null, 'dr']);
  assert.deepEqual([app.ouvert, app.empreintes, visible(app)], [1, 1, false], 'A20-10, A20-11 : grille ouverte une fois, places notées, encart parti');
  assert.ok(!visible(await lancer()), 'un accueil fini ne se rejoue pas');

  // A20-08 : une carte de la première grille garde sa traduction ; réécrite par le parent, elle ne ment pas.
  const manger = cartes.find((c) => c.wordId === 'c-actions-manger') || { id: 'onb-x', wordId: 'c-actions-manger', fr: 'Manger' };
  assert.equal(cardWord(manger, 'en'), cardWord({ id: 'c-actions-manger', fr: 'Manger' }, 'en'));
  assert.notEqual(cardWord(manger, 'en'), 'Manger');
  assert.equal(cardWord({ ...manger, fr: 'Biberon' }, 'en'), 'Biberon');
  assert.ok(!porteSonMot({ fr: 'Mal' }, 'c-base-j-ai-mal') && porteSonMot({ fr: 'J’ai mal' }, 'c-base-j-ai-mal'));

  const brouillon = (jours) => sanitizeOnboardingDraft({ lang: 'ar', selection: [mots[0], 'faux'], step: 3, at: Date.now() - jours * JOUR }, mots);
  assert.deepEqual(brouillon(13), { lang: 'ar', selection: [mots[0]], step: 3 });
  assert.equal(brouillon(15), null);
  assert.ok(!/Tout reste dans ce téléphone/.test(read('modules/onboarding.js')), 'A20-23 : la promesse de l’accueil est vraie');
  ok('première ouverture : reprise, refus, double toucher, 2 colonnes, fin unique');
}

// ---------- 4. Étoiles, jardin, habits, amis (A20-24 à A20-28, A20-32) ----------
{
  vider();
  const { addStar, rewardState, rewardsForBackup, mergeRewards, gardenIcon, growGardenOncePerDay } = await import('../modules/rewards-kids.js');
  const heure = Date.now;
  let avance = 0;
  Date.now = () => heure() + avance;
  const etoile = () => { avance += 2000; return addStar(); }; // une réussite toutes les deux secondes
  etoile(); etoile();
  plein = true;
  etoile();
  assert.deepEqual([rewardState().stars, rewardState().total], [3, 3], 'A20-28 : téléphone plein, l’étoile gagnée reste');
  plein = false;
  etoile();
  Date.now = heure;
  assert.ok([...casier.values()].some((v) => v.includes('"total":4')), 'puis elle est écrite');
  const images = [0, 1, 2, 3, 4].map(gardenIcon);
  assert.deepEqual(images, ['🌱', '🌿', '🌷', '🌻', '🌻'], 'A20-27 : le jardin change dès le premier jour');
  growGardenOncePerDay('2026-01-01'); growGardenOncePerDay('2026-01-01');
  assert.equal(rewardState().garden.stage, 1);
  const avant = rewardsForBackup();
  mergeRewards({ stars: 0, total: 0, stickers: [], wardrobe: null, garden: { stage: 0 } });
  assert.deepEqual(rewardsForBackup(), avant, 'rien ne diminue');

  const { unlockFriendSticker, setFriendsHidden, friendCompanionBanner } = await import('../modules/friends.js');
  reglages().set('friendsAlbum', { unlocked: ['nour', 'hmama'], history: [] });
  assert.equal((await unlockFriendSticker('nour')).isNew, false, 'A20-32 : Nour n’est pas « gagnée » deux fois');
  assert.equal((await unlockFriendSticker('bouma')).isNew, true);
  assert.deepEqual(reglages().get('friendsAlbum').unlocked, ['nour', 'hmama', 'bouma']);
  refuse.read = (nom, cle) => cle === 'friendsAlbum';
  await assert.rejects(unlockFriendSticker('fennou'));
  refuse.read = null;
  assert.deepEqual(reglages().get('friendsAlbum').unlocked, ['nour', 'hmama', 'bouma'], 'A20-24 : une lecture ratée n’écrase pas l’album');
  refuse.write = () => true;
  await assert.rejects(setFriendsHidden(true));
  refuse.write = null;
  assert.ok(friendCompanionBanner('nour', { lang: 'en' }), 'A20-24 : refusé, donc l’ami reste affiché');
  assert.ok(friendCompanionBanner('nour', { lang: 'en' }).textContent.includes(TEXTES_MONDE.en['nour-1']), 'A20-31 : la phrase de l’ami est en anglais');
  ok('étoiles, jardin et album : rien ne diminue, même quand le téléphone refuse');
}

// ---------- 5. Textes : 8 langues complètes, arabe et darija (A20-19, 20, 23, 25, 31) ----------
{
  const langues = Object.keys(TEXTES_MONDE);
  assert.deepEqual(langues.sort(), ['de', 'en', 'es', 'it', 'nl', 'pt', 'tr', 'zh']);
  const trous = (texte) => (texte.match(/\{\w+\}/g) || []).sort().join();
  for (const [cle, texte] of Object.entries(TEXTES_MONDE.en)) {
    for (const lang of langues) {
      assert.ok(TEXTES_MONDE[lang][cle], `${lang}.${cle} manque`);
      assert.equal(trous(TEXTES_MONDE[lang][cle]), trous(texte), `${lang}.${cle} : mêmes trous`);
    }
  }
  for (const lang of langues) assert.equal(Object.keys(TEXTES_MONDE[lang]).length, Object.keys(TEXTES_MONDE.en).length, `${lang} : aucune clé en trop`);
  for (const [cle] of FIELDS) assert.ok(TEXTES_MONDE.en[`fiche-${cle}`], `A20-19 : titre « ${cle} » traduit`);
  assert.equal(enLangue('fr', 'redire', 'Redire'), 'Redire');

  const tables = fs.readdirSync(path.join(ROOT, 'modules')).filter((f) => /^textes-ar-\d+\.js$/.test(f));
  let toilettes = 0;
  for (const f of tables) {
    for (const [fr, ar] of (await import(`../modules/${f}`)).TEXTES) {
      if (!ar.includes('المرحاض')) continue; // 11.07 (réponse 30) : « المرحاض » partout en arabe classique, avant « بيت الماء »
      toilettes += 1;
      const dr = toArabic(fr, 'dr');
      if (/^papier toilette$/i.test(fr)) continue; // un seul mot en darija : « باپيجينيك »
      assert.ok(!dr.includes('بيت الما') && dr.includes('طواليط'), `A20-20 : « ${fr} » → « ${dr} »`);
      assert.ok(toArabic(fr, 'ar').includes('المرحاض') && !ar.includes('بيت الماء'), 'l’arabe classique garde un seul mot');
    }
  }
  assert.ok(toilettes > 20);
  const partent = [ceQuiPart(), ceQuiPart({ store: true })].flatMap((x) => [x.intro, x.suite, ...x.liste]).filter(Boolean);
  for (const phrase of [...partent, NON_ENREGISTRE]) for (const lang of ['dr', 'ar']) assert.ok(!hasFrench(toArabic(phrase, lang)), `reste en français : ${toArabic(phrase, lang)}`);
  for (const sujet of [/compteur/, /Synchro/, /Étude/, /Espace Pro/, /Google/, /ARASAAC/]) assert.ok(partent.some((p) => sujet.test(p)), `A20-23 : ${sujet} est dit`);
  assert.deepEqual(ceQuiPart({ store: true }).liste, []);
  ok(`textes : ${Object.keys(TEXTES_MONDE.en).length} phrases en 8 langues, « toilettes » = طواليط partout en darija`);
}

// ---------- 6. Réglages : la vérité quand le téléphone refuse (A20-24, A20-22) ----------
{
  const note = { textContent: '' };
  let remis = 0;
  assert.equal(await enregistrer(() => false, { note, ok: 'Gardé', annuler: () => { remis += 1; } }), false);
  assert.deepEqual([note.textContent, remis], [NON_ENREGISTRE, 1]);
  assert.equal(await enregistrer(async () => { throw new Error('plein'); }, { note }), false);
  assert.equal(await enregistrer(async () => undefined, { note, ok: 'Gardé' }), true);
  assert.equal(note.textContent, 'Gardé');
  const { isReducedMotion } = await import('../modules/widgets.js');
  assert.equal(isReducedMotion(), false);
  html.classList.add('motion-reduced');
  assert.equal(isReducedMotion(), true, 'A20-22 : le réglage de l’application compte');
  html.classList.remove('motion-reduced');
  ok('réglages : refus dit à l’écran, « Mouvement réduit » suivi partout');
}

// ---------- 7. Fiche de réglage : toutes les cases, sans prénom (A20-34, A20-35, A18-02) ----------
{
  const { buildSettingSheetModel, buildSettingSheetPdf, langLabel } = fiche;
  for (const code of ['fr', 'dr', 'ar', 'en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh', 'shi', 'tzm', 'rif', 'zgh']) assert.match(langLabel(code), /^[A-ZÀ-Ý][a-zà-ÿ]{3,}/, `langue ${code}`);
  const pdf = (n) => {
    const cards = [{ id: 'c-personnes-moi', fr: 'Prénom (Moi)' }, { id: 'b', fr: 'Sœur 👧🏽' }, { id: 'c', fr: 'Œuf (5 €)' }, ...Array.from({ length: n }, (_, i) => ({ id: `x${i}`, fr: `Mot${i}.` }))];
    return Buffer.from(buildSettingSheetPdf(buildSettingSheetModel({ cards, lang: 'nl' }))).toString('latin1');
  };
  // T08-33 : le prénom part aussi des autres cartes, comme dans le lien et le QR ; un mot ordinaire ne bouge pas.
  const mots = buildSettingSheetModel({ prenoms: ['Zouzou'], cards: [{ id: 'p1', fr: 'Vélo de Zouzou' }, { id: 'p2', fr: 'Pomme' }, { id: 'p3', fr: 'Zouzou' }] }).lines.join('\n');
  assert.ok(!/zouzou/i.test(mots) && mots.includes('1. Vélo\n2. Pomme') && mots.includes('(2)'), `T08-33 : ${mots}`);
  for (const n of [0, 30, 38, 39, 60, 400]) {
    const text = pdf(n);
    for (let i = 0; i < n; i += 1) assert.ok(text.includes(`Mot${i}.`), `A20-35 : le mot ${i} sur ${n} est imprimé`);
    assert.equal(text.split('Aucune donn').length, 2, 'la dernière phrase est là, une fois');
    const pages = Number(/\/Count (\d+)/.exec(text)[1]);
    assert.equal(text.split('/MediaBox').length - 1, pages);
    assert.ok(n < 300 ? pages <= 2 : pages > 1);
    const start = Number(/startxref\n(\d+)/.exec(text)[1]);
    assert.equal(text.slice(start, start + 4), 'xref', 'la table du PDF est à sa place');
    for (const [, at] of text.slice(start).matchAll(/^(\d{10}) 00000 n/gm)) assert.match(text.slice(Number(at), Number(at) + 10), /^\d+ 0 obj/);
  }
  const text = pdf(0);
  assert.ok(text.includes('1. Moi)') && !text.includes('Pr\xe9nom'), 'A18-02 : aucun prénom sur la feuille');
  assert.ok(text.includes('S\x9cur') && text.includes('\x8cuf \\(5 \x80\\)') && !/\d\. [^)]*\?/.test(text), 'A20-34 : œ et € imprimés, dessins retirés');
  ok('fiche de réglage : toutes les cases sur plusieurs pages, œ et €, 15 langues, aucun prénom');
}

// ---------- 8. Fichiers servis hors ligne ----------
{
  const sw = read('sw.js');
  for (const f of ['enregistrer', 'textes-enfant-monde', 'ce-qui-part']) assert.ok(sw.includes(`'./modules/${f}.js'`), `${f}.js manque dans sw.js`);
  ok('nouveaux fichiers gardés pour le hors ligne');
}
process.exit(0);
