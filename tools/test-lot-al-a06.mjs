// test-lot-al-a06.mjs — Lot AL, groupe A06 : lexique, mots darija proposés, voix amazighes, assistant de départ, ARASAAC.
// Sans navigateur ni réseau : une petite base en mémoire et un petit écran (mêmes que tools/test-lot-al-a05.mjs).
// Usage : node tools/test-lot-al-a06.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const ok = (text) => console.log(`✅ ${text}`);
const wait = (ms = 5) => new Promise((r) => { setTimeout(r, ms); });
const quota = () => Object.assign(new Error('quota'), { name: 'QuotaExceededError' });

// ---------- Petite base en mémoire (même contrat qu'IndexedDB pour db.js) ----------
const stores = new Map();
const table = (name) => { if (!stores.has(name)) stores.set(name, new Map()); return stores.get(name); };
const faults = { read: null, write: null }; // (table, clé) => vrai : cet accès échoue
globalThis.IDBRequest = class { constructor(result) { this.result = result; } };
const copy = (value) => (value === undefined ? undefined : structuredClone(value));
let ecritures = 0; // nombre d'écritures demandées, toutes tables, sans le journal des erreurs
let turn = Promise.resolve(); // une transaction à la fois, comme IndexedDB sur une même table
function transaction() {
  const tr = { error: null };
  const undo = [];
  const waiting = [];
  let started = false;
  let dead = false;
  let open = 0;
  let release;
  const previous = turn;
  turn = new Promise((resolve) => { release = resolve; });
  const finish = () => { if (open || dead || !started) return; dead = true; tr.oncomplete?.(); release(); };
  tr.abort = () => { if (dead) return; dead = true; undo.reverse().forEach((back) => back()); setTimeout(() => { tr.onabort?.(); release(); }, 0); };
  const ask = (work) => {
    const req = new IDBRequest();
    open += 1;
    const go = () => {
      if (dead) return;
      req.result = work();
      setTimeout(() => { if (dead) return; req.onsuccess?.(); open -= 1; setTimeout(finish, 0); }, 0);
    };
    if (started) go(); else waiting.push(go);
    return req;
  };
  tr.objectStore = (name) => {
    const map = table(name);
    const write = (key, change) => ask(() => {
      if (faults.write?.(name, key)) { tr.error = quota(); tr.abort(); return undefined; }
      const before = map.has(key) ? [map.get(key)] : null;
      undo.push(() => { if (before) map.set(key, before[0]); else map.delete(key); });
      change();
      return key;
    });
    return {
      get: (key) => { if (faults.read?.(name, key)) throw new Error('lecture ratée'); return ask(() => copy(map.get(key))); },
      getAll: () => { if (faults.read?.(name, '*')) throw new Error('lecture ratée'); return ask(() => [...map.values()].map(copy)); },
      put: (value, key) => { if (key !== 'diagnosticLog') ecritures += 1; const id = key ?? value.code ?? value.id; return write(id, () => map.set(id, copy(value))); },
      delete: (key) => write(key, () => map.delete(key)),
      getAllKeys: () => ask(() => [...map.keys()]),
    };
  };
  void previous.then(() => { started = true; waiting.forEach((go) => go()); setTimeout(finish, 0); });
  return tr;
}
globalThis.indexedDB = {
  open: () => {
    const request = { result: { transaction, close() {} } };
    setTimeout(() => request.onsuccess?.(), 0);
    return request;
  },
};

// ---------- Petit écran : assez pour h(), les boutons et les textes ----------
class FakeNode {
  constructor(tag = '#text', text = '') { this.tag = tag; this.kids = []; this.text = text; this.attrs = {}; this.style = { setProperty() {} }; this.dataset = {}; this.parent = null; this.listeners = {}; this.value = ''; }
  setAttribute(k, v) { this.attrs[k] = v; if (['hidden', 'disabled', 'checked'].includes(k)) this[k] = true; else if (k === 'value' || k === 'href') this[k] = v; }
  removeAttribute(k) { delete this.attrs[k]; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  append(...nodes) { for (const n of nodes) { const node = n instanceof FakeNode ? n : new FakeNode('#text', String(n)); node.parent = this; this.kids.push(node); } }
  replaceChildren(...nodes) { this.kids.forEach((k) => { k.parent = null; }); this.kids = []; this.append(...nodes.filter((n) => n !== null && n !== undefined && n !== false)); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); this.parent = null; }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n === screen || n === document.body; }
  get lastElementChild() { return this.kids.filter((k) => k.tag !== '#text').at(-1) || null; }
  get textContent() { return this.tag === '#text' ? this.text : this.kids.map((k) => k.textContent).join(''); }
  set textContent(v) { this.replaceChildren(String(v)); }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener() {}
  all(test, out = []) { if (test(this)) out.push(this); this.kids.forEach((k) => k.all(test, out)); return out; }
  querySelector(sel) { const m = /^\[data-tri="(\w+)"\]$/.exec(sel); return m ? this.all((n) => n.attrs['data-tri'] === m[1])[0] || null : null; }
  showModal() { this.open = true; }
  close() { if (!this.open) return; this.open = false; (this.listeners.close || []).forEach((fn) => fn()); }
  focus() { FakeNode.active = this; }
  select() {}
  click() { return this.onclick?.({ target: this }); }
}
const screen = new FakeNode('main');
const evenements = [];
globalThis.Node = FakeNode;
const windowListeners = {};
globalThis.window = globalThis;
globalThis.addEventListener = (type, fn) => { (windowListeners[type] ||= []).push(fn); };
globalThis.removeEventListener = (type, fn) => { windowListeners[type] = (windowListeners[type] || []).filter((f) => f !== fn); };
globalThis.dispatchEvent = (event) => { (windowListeners[event.type] || []).slice().forEach((fn) => fn(event)); return true; };
const emptySvg = { querySelector: () => null, documentElement: null };
globalThis.DOMParser = class { parseFromString() { return emptySvg; } };
globalThis.document = {
  createElement: (tag) => new FakeNode(tag), createTextNode: (t) => new FakeNode('#text', t), createDocumentFragment: () => new FakeNode('#fragment'),
  documentElement: { lang: 'fr', dir: 'ltr', dataset: {}, classList: { contains: () => false } }, addEventListener() {}, removeEventListener() {}, dispatchEvent(event) { evenements.push(event.type); return true; },
  body: Object.assign(new FakeNode('body'), { classList: { contains: () => false } }), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [],
};
globalThis.location = new URL('https://app.kalimati.test/');
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true, userAgent: '', platform: '', } });
const buttons = (root, text) => root.all((n) => n.tag === 'button' && n.textContent.includes(text));
const press = async (root, text, ms = 40) => { const [b] = buttons(root, text); assert.ok(b, `bouton « ${text} » absent`); void b.click(); await wait(ms); };

const questions = [];
let reponse = true;
globalThis.confirm = (message) => { questions.push(message); return reponse; };
const alertes = [];
globalThis.alert = (message) => { alertes.push(message); };

globalThis.prompt = () => null;

const db = await import('../db.js');
const { defaultCards, SELF_CARD_ID } = await import('../data.js');
const { LEXIQUE } = await import('../modules/lexique-data.js');
const core = await import('../modules/lexique-core.js');
const { assignPositions, GRID_SIZES } = await import('../modules/grid-layout.js');
const vue = await import('../modules/lexique-view.js');

// ---------- 1. Ce que « Appliquer le lexique » ajoute ou laisse (A06-11, 12, 13, 18, 19) ----------
const famille = assignPositions(defaultCards(), 3);
const plan = (cards, extra = {}) => core.planLexiqueApplication({ words: LEXIQUE.words, cards, cols: 3, revision: LEXIQUE.revision, ...extra });
{
  const { additions, changed } = plan(famille);
  const departs = new Set(famille.map((card) => `${card.cat}|${card.fr}`));
  assert.deepEqual(additions.filter((card) => departs.has(`${card.cat}|${card.fr}`)).map((card) => card.id), [], 'A06-12 : aucun double d’une carte de départ');
  assert.ok(changed.every((card) => !card.updatedAt), 'A06-19 : le lexique ne date aucune carte');

  const refaite = famille.map((card) => (card.id === 'c-base-je-veux' ? { ...card, fr: 'Je voudrais', updatedAt: 5 } : card));
  const p2 = plan(refaite);
  assert.equal(p2.additions.some((card) => card.lexicon.wordId === 'w-base-je-veux'), false, 'A06-11 : pas de double d’une carte réécrite');
  assert.equal(p2.changed.some((card) => card.id === 'c-base-je-veux' && card.fr !== 'Je voudrais'), false, 'A06-11 : le mot de la famille reste');

  const marques = { 'cards:w-manger-the': 7, 'cards:w-manger-riz': 9, 'cards:w-animaux-chat': 9, 'cards:c-base-oui': 3 };
  const une = core.supprimeesUneParUne(marques);
  assert.deepEqual([...une].sort(), ['c-base-oui', 'w-manger-the'], 'A06-18 : supprimée à la main ≠ retirée d’un bloc');
  const p3 = plan(famille.filter((card) => card.id !== 'c-base-oui'), { supprimees: une });
  assert.equal(p3.additions.some((card) => ['w-manger-the', 'c-base-oui', 'w-base-oui'].includes(card.id)), false, 'A06-18 : une carte supprimée ne revient jamais');
  assert.equal(p3.additions.some((card) => card.id === 'w-animaux-chat'), true);
}
{
  const places = vue.toutesLesPlaces(famille, 3);
  const apres = [...places, ...plan(places).additions];
  for (const size of GRID_SIZES) {
    const avant = new Map(assignPositions(famille, size).map((card) => [card.id, card.positions[size]]));
    for (const card of assignPositions(apres, size)) if (avant.has(card.id)) assert.deepEqual(card.positions[size], avant.get(card.id), `A06-13 : ${card.id} ne bouge pas en ${size} colonnes`);
  }
  assert.ok(places.every((card, i) => card.gridRow === famille[i].gridRow && card.gridCol === famille[i].gridCol), 'A06-13 : la taille en cours ne bouge pas');
}
{
  const w = (id, extra = {}) => ({ id, cat: 'manger', fr: LEXIQUE.words.find((word) => word.wordId === id).fr, lexicon: { owned: true, wordId: id }, ...extra });
  const cartes = [w('w-manger-the'), w('w-manger-riz', { photo: 'x' }), w('w-animaux-chat', { audios: { fr: 'x' } }), w('w-animaux-chien', { hidden: true }),
    w('w-animaux-vache', { fr: 'Ma vache' }), w('w-animaux-cheval', { lexicon: { owned: true, wordId: 'w-animaux-cheval', customized: true } }),
    w('w-animaux-lion'), { ...w('w-manger-the'), id: 'w-manger-pain', fr: 'Pain', lexicon: { owned: true, wordId: 'inconnu' } }, { id: 'u-1', cat: 'manger', fr: 'À nous', lexicon: { owned: true, wordId: 'w-manger-the' } }, { id: 'c-base-oui', cat: 'base', fr: 'Oui', lexicon: { owned: true, legacy: true } }];
  assert.deepEqual(vue.motsRetirables([...cartes, w('w-animaux-poule')], { voix: new Set(['w-animaux-poule']), textes: [[{ fr: 'Zoo', items: [cartes[6].fr] }], null, 'w-manger-pain'] }).map((card) => card.id), ['w-manger-the'], 'A06-18 : tout ce que la famille a touché ou utilise reste');
}
ok('Lexique : aucun double, aucune carte supprimée remise, aucune carte déplacée, rien de la famille retiré');

// ---------- 2. L'écran du lexique, en vrai (A06-13, 16, 17, 18) ----------
await db.putCards(famille.map((card) => (card.id === 'c-boire-eau' ? { ...card, photo: new Blob(['photo']), updatedAt: 12 } : card)));
await db.setSetting('syncDeleted', { 'cards:w-manger-the': 7 });
const nav = { state: { cards: await db.getAllCards(), cols: 3, lang: 'fr', strip: [], onlyReviewed: true, emojiSkinTone: 'default' }, renderAllTalk() {} };
const ecran = vue.lexiqueScreen(nav);
screen.replaceChildren(ecran);
await wait(60);
const parId = (id) => ecran.all((n) => n.id === id || n.attrs.id === id)[0];
const etats = () => ecran.all((n) => n.attrs.role === 'status').map((n) => n.textContent).join(' | ');
assert.equal(parId('lexique-remove').hidden, true, 'rien à retirer au départ');
assert.match(ecran.textContent, /Révision [0-9a-f]{8} · 1028 mots/, 'l’écran se remplit (réponse 17 : « infusion » et « pintade » enlevés)');
reponse = false;
await parId('lexique-apply').click();
assert.equal((await db.getAllCards()).length, famille.length, 'A06-18 : « Annuler » n’ajoute rien');
assert.match(etats(), /Rien n’a été changé/);
reponse = true;
await parId('lexique-apply').click();
let toutes = await db.getAllCards();
assert.ok(toutes.length > 1000 && !toutes.some((card) => card.id === 'w-manger-the'));
assert.match(etats(), /Mots supprimés par un adulte, non remis : 1/);
assert.doesNotMatch(etats(), /Déplacements|identite_|_differente/, 'A06-17');
const eau = toutes.find((card) => card.id === 'c-boire-eau');
assert.equal(eau.photo.size, 5, 'la photo de la famille reste');
assert.equal(eau.updatedAt, 12, 'A06-19 : la date de la famille reste');
await db.putCard({ ...toutes.find((card) => card.id === 'w-animaux-chat'), photo: new Blob(['chat']) });
await parId('lexique-remove').click();
toutes = await db.getAllCards();
assert.deepEqual(toutes.filter((card) => card.id.startsWith('w-')).map((card) => card.id), ['w-animaux-chat'], 'A06-18 : la carte avec une photo reste');
assert.equal(toutes.length, famille.length + 1);
await parId('lexique-apply').click();
assert.ok((await db.getAllCards()).length > 1000, 'A06-18 : les mots retirés d’un bloc peuvent revenir');
assert.deepEqual(await db.getSetting('syncDeleted'), { 'cards:w-manger-the': 7 }, 'une carte remise n’est plus notée comme supprimée');
// A06-15 : la case « N'afficher que les mots relus » ne changeait rien (décision du 05/12) ; elle est retirée et l'écran dit la règle.
assert.equal(parId('only-reviewed'), undefined, 'la case sans effet a disparu');
assert.match(ecran.textContent, /reste caché à l’enfant tant qu’il n’est pas relu/, 'l’écran dit la règle appliquée');
assert.doesNotMatch(ecran.textContent, /reste utilisable/);
ok('Écran du lexique : question avant l’ajout, retour en arrière, compte rendu vrai, messages visibles');

// ---------- 3. Les jeux gardent leurs mots (A06-02) ----------
const widgets = await import('../modules/widgets.js');
const catalog = await import('../modules/catalog.js');
const cartes = await db.getAllCards();
widgets.setPlayableCards(cartes);
assert.equal(catalog.CATALOG.filter(catalog.isConceptHidden).length, 0, 'A06-02 : aucun mot des jeux ne disparaît');
widgets.setPlayableCards(cartes.map((card) => (card.id === 'c-boire-eau' ? { ...card, hidden: true } : card)));
assert.equal(catalog.isConceptHidden({ fr: 'Eau' }), true, 'une carte masquée par l’adulte retire toujours son mot');
widgets.setPlayableCards([]);
ok('Jeux : les mots pas encore relus ne vident plus les jeux, une carte masquée reste masquée');

// ---------- 4. Mots darija proposés, ARASAAC (A06-31, 32, 40) ----------
let reseau = 'refus';
let appels = 0;
globalThis.fetch = async (url) => {
  appels += 1;
  if (reseau === 'refus') throw new TypeError('Failed to fetch');
  return new Response(read(String(url).replace('./', '')), { status: 200 });
};
const { suggestDarija } = await import('../modules/darija-lexicon.js');
const { GAME_WORDS_DR } = await import('../modules/game-words-dr.js');
assert.deepEqual(await suggestDarija('Sauter'), { ar: 'ننقز', lat: GAME_WORDS_DR.sauter[1] }, 'A06-31 : le mot d’Aziz, même sans dictionnaire');
assert.equal(await suggestDarija('mot inconnu'), null);
reseau = 'ok';
const avant = appels;
assert.equal((await suggestDarija('oeuf')).ar, 'بيضة', 'A06-32 : « oeuf » trouvé, après un premier échec');
assert.equal(appels, avant + 1);
await suggestDarija('Manger');
assert.equal(appels, avant + 1, 'une lecture réussie est gardée');
assert.equal((await suggestDarija('Peur')).ar, 'خايف');
assert.deepEqual(await suggestDarija('Aider'), { lat: 'n3awn', ar: '' }, 'A06-31 : la carte de l’enfant garde « je »');
await db.setSetting('onlineLookupAllowed', true);
await (await import('../modules/network-policy.js')).setTeamMode(true);
const arasaac = await import('../modules/arasaac.js');
reseau = 'refus';
await assert.rejects(arasaac.searchPictograms('chat'), /ARASAAC ne répond pas/, 'A06-40');
await assert.rejects(arasaac.downloadPictogram(1), /ARASAAC ne répond pas/, 'A06-40');
ok('Darija proposée : le choix d’Aziz d’abord, un échec n’est pas retenu ; ARASAAC : panne dite en français');

// ---------- 5. Voix amazighes (A06-33, 34, 35) ----------
const amz = await import('../modules/amazigh-voices-screen.js');
await db.setSetting('amazighVoicePacks', { shi: { count: 90, expected: 90, source: 'site' } });
const parent = amz.amazighVoicesParentScreen({});
screen.replaceChildren(parent);
await wait(40);
assert.doesNotMatch(parent.textContent, /90/, 'A06-35 : sans mémoire de fichiers, aucune voix n’est promise');
appels = 0;
for (let k = 1; k <= 3; k += 1) {
  void buttons(parent, 'Installer')[0].click();
  await wait(60);
  assert.equal(appels, k, 'A06-34 : chaque toucher réessaie vraiment');
}
assert.match(parent.textContent, /pas encore arrivées : pas d’internet/, 'A06-34 : la raison est dite');
const ouverts = [];
const accueil = () => new FakeNode('div');
const faux = { openScreen: (fn, home) => ouverts.push([fn, home]), back: () => ouverts.push('retour') };
const fiche = amz.amazighVoicesScreen(faux, { parent: true }, accueil);
screen.replaceChildren(fiche);
await wait(40);
buttons(fiche, 'Réglages des voix')[0].click();
assert.equal(typeof ouverts[0][1], 'function', 'A06-33 : le réglage adulte connaît toujours l’écran d’avant');
const revenue = ouverts[0][1]();
revenue.all((n) => n.attrs['aria-label'] === 'Retour')[0].click();
assert.equal(ouverts[1][0], accueil, 'A06-33 : puis « Retour » ramène à l’accueil');
ok('Voix amazighes : « Installer » réessaie et dit pourquoi, « Retour » marche jusqu’à l’accueil');

// ---------- 6. Assistant de départ et liens (A05-06, A06-07, 08, 09, 43, 45, 50, 54, 55, A19-14) ----------
const files = await import('../modules/admin-files.js');
const aba = await import('../modules/aba.js');
const { getActiveLang, setActiveLang } = await import('../modules/section-i18n.js');
setActiveLang('fr');
const fenetre = () => document.body.all((n) => n.tag === 'dialog')[0];
const champ = (texte) => fenetre().all((n) => n.tag === 'label' && n.textContent.includes(texte))[0].all((n) => n.tag === 'input')[0];
const suite = () => press(fenetre(), 'Continuer', 5);
const cocher = () => { fenetre().all((n) => n.attrs.type === 'checkbox')[0].checked = true; };
const parcourir = async (langue) => {
  cocher();
  await suite();
  champ('Prénom de l’enfant').value = 'Alpha';
  champ('Ville').value = 'Rabat';
  champ('Psychologue / Orthophoniste').value = 'Madame Psy';
  await suite();
  assert.match(fenetre().textContent, /Touchez « Fille » ou « Garçon »/, 'A19-14 : la question est posée');
  await press(fenetre(), 'Garçon', 5);
  assert.equal(champ('Prénom de l’enfant').value, 'Alpha', 'A06-07');
  await press(fenetre(), 'Retour', 5);
  await suite();
  assert.deepEqual([champ('Ville').value, champ('Psychologue / Orthophoniste').value], ['Rabat', 'Madame Psy'], 'A06-07');
  await suite();
  await press(fenetre(), langue, 5);
  assert.equal(getActiveLang(), 'dr', 'A06-41 : la voix de la langue choisie');
  await suite();
  await suite();
};
ecritures = 0;
await files.openSetupWizard({ inviteCode: 'KALI-001-ABCD', dryRun: true });
assert.doesNotMatch(fenetre().textContent, /Bêta|KALI-001-ABCD/, 'lot 1 (1.a) : le code du lien est gardé, plus montré ni demandé');
assert.equal(fenetre().all((n) => /invitation/i.test(n.attrs?.placeholder || '') || /^Ex\. KALI/.test(n.attrs?.placeholder || '')).length, 0, 'lot 1 (1.a) : aucune case pour un code');
await parcourir('Darija');
await press(fenetre(), 'Activer Kalimati', 60);
assert.equal(ecritures, 0, 'A05-07 : un essai de l’administrateur n’écrit rien');
assert.equal(getActiveLang(), 'fr', 'A06-41 : la langue essayée ne reste pas');
assert.equal(fenetre(), undefined);

let finis = 0;
await files.openSetupWizard({ onDone: () => { finis += 1; } });
await files.openSetupWizard({});
assert.equal(document.body.all((n) => n.tag === 'dialog').length, 1, 'un seul assistant à la fois');
assert.doesNotMatch(fenetre().textContent, /lien d’invitation a bien été détecté/, 'A06-45');
assert.equal(fenetre().all((n) => n.attrs.type === 'checkbox')[0].checked, undefined, 'A06-09 : jamais cochée d’avance');
await suite();
assert.match(fenetre().textContent, /Merci de cocher/, 'A06-09');
await parcourir('Darija');
faults.write = (name) => name === 'settings';
await press(fenetre(), 'Activer Kalimati', 80);
assert.match(fenetre().textContent, /L’enregistrement n’a pas marché/, 'A06-43 : l’échec se dit');
assert.equal(finis, 0);
faults.write = null;
void buttons(fenetre(), 'Activer Kalimati')[0].click();
await press(fenetre(), 'Activer Kalimati', 150);
assert.equal(finis, 1, 'A06-43 : un double toucher n’enregistre qu’une fois');
assert.equal((await db.getSetting('profile')).psy, 'Madame Psy', 'A06-08');
assert.equal(await db.getSetting('childGender'), 'boy');
assert.equal(await db.getSetting('lang'), 'dr');
const accord = await db.getSetting('cndpConsentAt');
assert.ok(accord > 0);
const moi = async () => (await db.getAllCards()).find((card) => card.id === SELF_CARD_ID);
assert.equal((await moi()).fr, 'Alpha (Moi)');
await db.putCard({ ...(await moi()), fr: 'Le roi', emoji: '🦁' });
await files.openSetupWizard({});
for (let k = 0; k < 4; k += 1) await suite();
await press(fenetre(), 'Activer Kalimati', 150);
assert.deepEqual([(await moi()).fr, (await moi()).emoji], ['Le roi', '🦁'], 'la carte réécrite par la famille reste');
assert.equal(await db.getSetting('cndpConsentAt'), accord, 'A06-09 : la date du premier accord reste');
assert.equal(aba.profile.name, 'Alpha', 'un passage rapide n’efface rien');

const ouvrir = async (search) => {
  globalThis.location = new URL(`https://app.kalimati.test/${search}`);
  return files.checkUrlInvite({ onConfigured: () => { finis += 1; } });
};
globalThis.history = { replaceState() {} };
await db.setSetting('betaInvites', [{ code: 'KALI-0012-ZZZZ', usedDevices: 1, maxDevices: 3 }, { code: 'KALI-001-ABCD', usedDevices: 1, maxDevices: 3 }]);
const appareils = async () => (await db.getSetting('betaInvites')).map((invite) => invite.usedDevices);
setActiveLang('fr');
await ouvrir('?team=KALI-001-ORT-X1Y2');
assert.deepEqual(await appareils(), [1, 2], 'A06-54 : l’invitation de cette famille, reconnue en entier');
assert.match(fenetre().textContent, /réglé ce téléphone sur «\sOrthophoniste\s»/, 'A06-50 : l’étiquette dite est celle des bilans');
assert.match(fenetre().textContent, /ne contient pas de progrès/, 'lot 1 (1.a) : l’ancien lien dit ce qu’il ne fait pas');
finis = 0;
fenetre().close();
assert.equal(finis, 1, 'A06-55 : le geste retour d’Android termine comme le bouton');
assert.equal(fenetre(), undefined);
await ouvrir('?team=KALI-001-ORT-X1Y2');
assert.deepEqual(await appareils(), [1, 2], 'A06-54 : rouvrir le lien ne compte pas un appareil de plus');
fenetre().close();
assert.equal(await ouvrir('?team=%20'), null, 'A06-54 : un lien vide ne fait rien');
await db.setSetting('activeInviteCode', 'KALI-001-ABCD');
faults.write = () => true;
assert.equal(await ouvrir(''), null, 'A05-06 : mémoire pleine, l’application s’ouvre quand même');
faults.write = null;

const boite = async () => { const box = files.parentBetaSettingsBox({}); screen.replaceChildren(box); await wait(40); return box; };
assert.doesNotMatch((await boite()).textContent, /KALI-001-ABCD|Activé|Inviter/, 'lot 1 (1.a) : ni « Activé ✅ », ni bouton d’invitation, même avec un ancien code');
assert.equal(await db.getSetting('activeInviteCode'), 'KALI-001-ABCD', 'lot 1 (1.a) : l’ancien code reste gardé');
assert.doesNotMatch((await boite()).textContent, /Stockage persistant navigateur activé/, 'A06-44');
await db.setSetting('activeInviteCode', 'KALI-LOCAL');
assert.doesNotMatch((await boite()).textContent, /Activé ✅/, 'A06-45');
const famillePrete = await boite();
await press(famillePrete, 'Assistant de configuration', 40);
for (let k = 0; k < 4; k += 1) await suite();
evenements.length = 0;
await press(fenetre(), 'Activer Kalimati', 150);
assert.ok(evenements.includes('kalimati-data-updated'), 'A06-06 : toute l’application est relue');
ok('Assistant et liens : rien d’effacé, rien d’inventé, échec dit, essai sans écriture');

// ---------- 7. Démarrage et outil de relecture (A06-24, 25, 26, 27) ----------
const { initLexiqueSettings } = await import('../modules/lexique-init.js');
const memoire = { getItem: () => null, setItem() {} };
await db.setSettings({ emojiSkinTone: '4', onlyReviewed: true, lexiqueV1Initialized: true });
faults.read = (name, k) => k === 'emojiSkinTone';
await initLexiqueSettings({ db, localStorage: memoire });
faults.read = null;
assert.deepEqual(await initLexiqueSettings({ db, localStorage: memoire }), { onlyReviewed: true, emojiSkinTone: '4' }, 'A06-24 : une lecture ratée n’efface aucun réglage');
const outil = await import('../modules/lexique-import.js');
const categorie = (emoji) => outil.validateCategoriesCsv(`id;fr;dr;ar;emoji;color\n   \nanimaux;Animaux;L7iwanat;الحيوانات;${emoji};#AABBCC\n`).errors;
assert.deepEqual(categorie('🐱'), [], 'A06-25 : une ligne d’espaces ne compte pas');
assert.deepEqual(categorie('chat 🐱').map((e) => [e.line, e.column, e.reason]), [[3, 5, 'emoji_invalide']], 'A06-26, A06-27');
ok('Démarrage : les réglages restent après une lecture ratée ; outil de relecture : lignes, colonnes et emojis justes');

// ---------- 8. Crédits des voix (A06-39) ----------
const credits = (await import('../modules/credits.js')).creditsBox().textContent;
assert.match(credits, /darija, « Achird »/);
assert.doesNotMatch(credits, /darija, « Shimmer »/);
ok('Crédits : la voix darija est bien celle qui parle');

// ---------- 9. Image absente : le message est pour l'adulte (A06-38) ----------
{
  const { signalerImageAbsente } = await import('../modules/missing-visual.js');
  const vrai = globalThis.document; let demandes = 0; let adulte = false;
  const faux = { body: { classList: { contains: (c) => c === 'parent' && adulte } }, getElementById: () => { demandes += 1; return null; }, querySelector: () => { demandes += 1; return null; } };
  Object.defineProperty(globalThis, 'document', { value: faux, configurable: true, writable: true });
  signalerImageAbsente({ key: 'k', label: 'Pomme' });
  assert.equal(demandes, 0, 'devant l’enfant : aucun panneau n’est cherché ni posé');
  adulte = true; signalerImageAbsente({ key: 'k', label: 'Pomme' });
  assert.ok(demandes > 0, 'chez l’adulte : le panneau est cherché');
  Object.defineProperty(globalThis, 'document', { value: vrai, configurable: true, writable: true });
  ok('Image absente : le message d’alerte est pour l’adulte seulement');
}
