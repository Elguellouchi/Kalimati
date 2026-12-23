#!/usr/bin/env node
// test-lot-al-a18.mjs — Lot AL, groupe A18 : grilles partagées (QR, lien, fichier OBF), langues et dates, plan du cabinet, impression, fin de séance.
// Sans navigateur ni réseau : une petite base en mémoire (qui peut refuser), un petit écran, une fausse fenêtre de question.
// Usage : node tools/test-lot-al-a18.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const ok = (text) => console.log(`✅ ${text}`);
const wait = (ms = 5) => new Promise((r) => { setTimeout(r, ms); });
const jusqua = async (vrai, texte) => { for (let i = 0; i < 400; i += 1) { if (vrai()) return; await wait(5); } assert.fail(`jamais arrivé : ${texte}`); };

// ---------- Petite base en mémoire : une transaction à la fois, tout ou rien ----------
const stores = new Map();
const table = (name) => { if (!stores.has(name)) stores.set(name, new Map()); return stores.get(name); };
let refuser = null; // (table) => vrai : cette écriture échoue
const copie = (value) => (value === undefined ? undefined : structuredClone(value));
globalThis.IDBRequest = class { constructor() { this.result = undefined; } };
let tour = Promise.resolve();
function transaction() {
  const tr = { error: null };
  const defaire = [];
  const attente = [];
  let [parti, mort, ouvertes, liberer] = [false, false, 0, null];
  const avant = tour;
  tour = new Promise((resolve) => { liberer = resolve; });
  const finir = () => { if (ouvertes || mort || !parti) return; mort = true; tr.oncomplete?.(); liberer(); };
  tr.abort = () => { if (mort) return; mort = true; defaire.reverse().forEach((f) => f()); setTimeout(() => { tr.onabort?.(); liberer(); }, 0); };
  const demande = (travail) => {
    const req = new IDBRequest();
    ouvertes += 1;
    const go = () => {
      if (mort) return;
      try { req.result = travail(); } catch (error) { tr.error = error; req.error = error; tr.abort(); return; }
      setTimeout(() => { if (mort) return; req.onsuccess?.(); ouvertes -= 1; setTimeout(finir, 0); }, 0);
    };
    if (parti) go(); else attente.push(go);
    return req;
  };
  tr.objectStore = (name) => {
    const map = table(name);
    const ecrire = (key, change) => demande(() => {
      if (refuser?.(name)) throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' });
      const vieux = map.has(key) ? [map.get(key)] : null;
      defaire.push(() => { if (vieux) map.set(key, vieux[0]); else map.delete(key); });
      change();
      return key;
    });
    return {
      get: (key) => demande(() => copie(map.get(key))),
      getAll: () => demande(() => [...map.values()].map(copie)),
      put: (value, key) => { const id = key ?? value.id; return ecrire(id, () => map.set(id, copie(value))); },
      delete: (key) => ecrire(key, () => map.delete(key)),
    };
  };
  void avant.then(() => { parti = true; attente.forEach((go) => go()); setTimeout(finir, 0); });
  return tr;
}
globalThis.indexedDB = { open: () => { const request = { result: { transaction, close() {} } }; setTimeout(() => request.onsuccess?.(), 0); return request; } };
const reglage = (key) => table('settings').get(key);

// ---------- Petit écran ----------
const colle = (node, sel) => {
  const morceaux = [...sel.matchAll(/(:not\()?(?:#([\w-]+)|\.([\w-]+)|\[([\w-]+)\]|^([\w-]+))\)?/g)];
  return morceaux.length > 0 && morceaux.every(([, non, id, cls, attr, tag]) => {
    const oui = id ? node.id === id : cls ? node.classes().includes(cls) : attr ? attr in node.attrs : node.tag === tag;
    return non ? !oui : oui;
  });
};
class Noeud extends EventTarget {
  constructor(tag = '#text', text = '') { super(); Object.assign(this, { tag, kids: [], text, attrs: {}, className: '', id: '', style: { setProperty() {} }, dataset: {}, parent: null, value: '', hidden: false, disabled: false }); }
  classes() { return String(this.className).split(/\s+/).filter(Boolean); }
  get classList() { const poser = (l) => { this.className = [...new Set(l)].join(' '); }; return { contains: (c) => this.classes().includes(c), add: (...l) => poser([...this.classes(), ...l]), remove: (...l) => poser(this.classes().filter((c) => !l.includes(c))), toggle: () => {} }; }
  setAttribute(k, v) { this.attrs[k] = String(v); if (['hidden', 'disabled'].includes(k)) this[k] = true; else if (k === 'class') this.className = v; else if (k === 'id') this.id = v; else if (k === 'value') this.value = v; }
  getAttribute(k) { return this.attrs[k] ?? null; }
  hasAttribute(k) { return k in this.attrs; }
  removeAttribute(k) { delete this.attrs[k]; }
  append(...nodes) { for (const n of nodes) { if (n === null || n === undefined || n === false) continue; const node = n instanceof Noeud ? n : new Noeud('#text', String(n)); node.remove(); node.parent = this; this.kids.push(node); } }
  replaceChildren(...nodes) { this.kids.forEach((k) => { k.parent = null; }); this.kids = []; this.append(...nodes); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter((k) => k !== this); this.parent = null; }
  get isConnected() { let n = this; while (n.parent) n = n.parent; return n === document.body; }
  get textContent() { return this.tag === '#text' ? this.text : this.kids.map((k) => k.textContent).join(''); }
  set textContent(v) { if (this.tag === '#text') this.text = String(v); else this.replaceChildren(...(v === '' ? [] : [String(v)])); }
  tous(out = []) { this.kids.forEach((k) => { if (k.tag !== '#text') out.push(k); k.tous(out); }); return out; }
  querySelectorAll(sel) { return this.tous().filter((n) => sel.split(',').some((bout) => colle(n, bout.trim()))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  bouton(texte) { return this.tous().find((n) => n.tag === 'button' && n.textContent.includes(texte)); }
  focus() {} select() {} pause() {} play() { return Promise.resolve(); }
  showModal() { this.attrs.open = ''; } close() { delete this.attrs.open; this.dispatchEvent(new Event('close')); }
  getContext() { return { fillRect() {}, drawImage() {} }; }
  toBlob(rendre) { rendre(new Blob([new Uint8Array(64)], { type: 'image/jpeg' })); }
  click() { return this.disabled ? undefined : this.onclick?.({ target: this }); }
}
globalThis.Node = Noeud;
globalThis.window = globalThis;
const bus = new EventTarget();
for (const f of ['addEventListener', 'removeEventListener', 'dispatchEvent']) globalThis[f] = bus[f].bind(bus);
globalThis.document = Object.assign(new EventTarget(), {
  createElement: (tag) => new Noeud(tag), createElementNS: (_, tag) => new Noeud(tag), createTextNode: (t) => new Noeud('#text', t), title: 'Kalimati',
  documentElement: new Noeud('html'), body: new Noeud('body'), querySelector: (s) => document.body.querySelector(s), querySelectorAll: (s) => document.body.querySelectorAll(s),
});
let presse = null; // presse-papiers : fonction, ou null quand le navigateur n'en a pas
globalThis.location = new URL('https://app.kalimati.ma/');
globalThis.history = { replaceState: (_, __, url) => { globalThis.location = new URL(url, location.origin); } };
globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {}, key: () => null, length: 0 };
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { onLine: true, userAgent: '', platform: '', language: 'fr', get clipboard() { return presse && { writeText: presse }; } } });
globalThis.fetch = async () => { throw new TypeError('aucun réseau dans ce test'); };
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.speechSynthesis = { getVoices: () => [], addEventListener() {}, resume() {}, cancel() {}, speak(u) { setTimeout(() => u.onend?.(), 1); } };
globalThis.requestAnimationFrame = (f) => setTimeout(f, 1);
globalThis.createImageBitmap = async () => ({ width: 40, height: 40, close() {} });
const questions = [];
let reponse = true;
globalThis.alert = () => {};
globalThis.prompt = () => null;
globalThis.confirm = (texte) => { questions.push(texte); return typeof reponse === 'function' ? reponse(texte) : reponse; };

await import('../modules/storage.js');
const M = (nom) => import(`../modules/${nom}.js`);
const { defaultCards } = await import('../data.js');
const { profile } = await M('aba');
const { allCategories } = await M('lexique-rules');
const partage = await M('carte-partagee');
const qr = await M('qr-transfer');
const lien = await M('share-link');
const obf = await M('obf');
const PRENOM = 'Prénomtest';
const rangees = (cards, cols = 4) => cards.map((card, i) => ({ ...card, positions: { [cols]: { row: Math.floor(i / cols) + 1, col: (i % cols) + 1 } } }));
const depart = rangees(defaultCards());
const parMot = (cards) => Object.fromEntries(cards.map((card) => [card.fr, card]));

// ---------- 1. Rien de la famille ne part (A18-02) ----------
{
  const noms = partage.nomsPrives({ name: PRENOM, sister: 'Lina Soeurtest', father: 'Papa', mother: 'Maman', psy: 'Dr Psytest' });
  assert.ok(['Lina', 'Soeurtest', 'Psytest', PRENOM].every((nom) => noms.includes(nom)) && !noms.includes('Papa') && !noms.includes('Maman'));
  const essais = { [`${PRENOM} (Moi)`]: 'Moi', [`Vélo de ${PRENOM}`]: 'Vélo', [`Le doudou d’${PRENOM.toUpperCase()}`]: 'Le doudou', 'Lina': 'Sœur / Frère', 'Maman': 'Maman', 'Aline': 'Aline' };
  for (const [ecrit, sorti] of Object.entries(essais)) {
    const id = ecrit === 'Lina' ? 'c-personnes-sibling' : 'u-1';
    assert.equal(partage.ficheDuMot({ id, fr: ecrit, dr: ecrit, ar: ecrit, sayFr: `C’est ${ecrit}` }, { prenoms: noms })?.mot, sorti, ecrit);
  }
  assert.equal(partage.ficheDuMot({ id: 'u-2', fr: PRENOM }, { prenoms: noms }), null, 'une carte qui n’est qu’un prénom ne part pas');
  const cartes = rangees([{ id: 'c-personnes-moi', fr: `${PRENOM} (Moi)`, sayFr: `Je m’appelle ${PRENOM}` }, { id: 'u-3', fr: 'Dehors', dr: `Berra ${PRENOM}`, sayFr: `${PRENOM} sort`, photo: 'SECRET', audios: { fr: 'SECRET' } }]);
  const options = { cols: 4, cards: cartes, prenoms: noms };
  const { board } = await obf.buildObfBoard({ ...options, name: `Grille de ${PRENOM}` });
  const sorties = [JSON.stringify(qr.transferableStructure(options)), JSON.stringify(lien.shareableStructure(options)), obf.serializeObf(board, [])];
  for (const texte of sorties) assert.ok(!/nomtest|SECRET/i.test(texte.normalize('NFD').replace(/\p{M}/gu, '')), 'ni prénom, ni photo, ni voix');
  ok('le prénom de l’enfant et ceux de la famille ne partent ni dans le QR, ni dans le lien, ni dans le fichier');
}

// ---------- 2. Anciens et nouveaux partages ----------
{
  // Faits avec la version 11.06 : ils doivent rester lisibles pour toujours.
  const VIEUX_QR = 'KLI15:1/1:zq1YqU7Iy1FFKVrIy0VFKUrKKjjbUMdRRCkjMzFOK1Yk21DHSUXI_vKgkNbEUwjfWUfJNzEtPLVKKja0FAA';
  const VIEUX_LIEN = 'https://kalimati.app/#grille=eyJ2IjoxLCJjb2xzIjo0LCJidXR0b25zIjpbeyJsIjoiUGFpbiIsInIiOjEsImMiOjF9LHsibCI6IkfDonRlYXUiLCJyIjoxLCJjIjoyfSx7ImwiOiJNYW5nZXIiLCJyIjoxLCJjIjozfV19';
  const a = qr.cardsFromQr(await qr.decodeQrText(VIEUX_QR), { cat: 'obf-a', cols: 4, now: 1 }).cards;
  const b = lien.cardsFromShare(lien.decodeShare(lien.shareCodeFromText(`Voici la grille ${VIEUX_LIEN} bonne journée`)), { cat: 'obf-b', cols: 4, now: 1 }).cards;
  for (const cards of [a, b]) {
    assert.deepEqual(cards.map((c) => [c.fr, c.dr, c.ar, c.emoji]), [['Pain', 'Khobz', 'خبز', '🍞'], ['Gâteau', 'Gato', 'گاطو', '🍰'], ['Manger', 'Nakoul', 'ناكل', '🍽️']]);
    assert.equal(cards[2].gram, 'verb', '« Manger » reste un verbe');
  }
  // Un téléphone pas encore à jour lit les nouveaux : un bouton a 3 ou 4 valeurs, et il s'arrête au point avant le numéro.
  const neuf = await qr.buildQrParts({ cols: 4, cards: depart });
  assert.ok(neuf.structure.b.every((item) => item.length === 3 || item.length === 4) && neuf.structure.v === 1);
  assert.equal(neuf.parts.map((p) => /^KLI15:\d+\/\d+:([A-Za-z0-9_-]+)/.exec(p)[1]).join(''), neuf.payload);
  assert.ok(neuf.parts.every((p) => p.length < 430), 'des QR assez petits pour la caméra (A18-11)');
  ok('les grilles envoyées par les anciennes versions se lisent encore, avec leur darija, leur dessin et leur rôle');
}
{
  const famille = { id: 'u-9', fr: 'Coquillage de la plage', dr: 'Sdafa', ar: 'صدفة', emoji: '🐚', gram: 'adj' };
  const cartes = rangees([...defaultCards().filter((c) => c.cat !== 'personnes'), famille]);
  const catalogue = partage.creerCatalogue();
  const { board } = await obf.buildObfBoard({ name: 'G', cards: cartes });
  const retours = {
    QR: qr.cardsFromQr(await qr.decodeQrText((await qr.buildQrParts({ cols: 4, cards: cartes })).parts.join(' ')), { cat: 'obf-a', cols: 4, catalogue }).cards,
    lien: lien.cardsFromShare(lien.decodeShare(lien.encodeShare(lien.shareableStructure({ cols: 4, cards: cartes }))), { cat: 'obf-a', cols: 4, catalogue }).cards,
    fichier: obf.cardsFromBoard(obf.parseObfBoard(obf.serializeObf(board, [])), { cat: 'obf-a', cols: 4, catalogue }).cards,
  };
  for (const [nom, cards] of Object.entries(retours)) {
    assert.equal(cards.length, cartes.length, nom);
    const [avant, apres] = [parMot(cartes), parMot(cards)];
    for (const mot of Object.keys(avant)) for (const champ of ['dr', 'ar', 'emoji', 'gram']) assert.equal(apres[mot][champ], avant[mot][champ], `${nom} : ${mot}, ${champ}`);
  }
  // Le mot que la famille qui reçoit a corrigé chez elle est gardé ; un téléphone sans fiche ne l'écrase pas.
  const [recu] = lien.cardsFromShare({ v: 1, cols: 4, buttons: [{ l: 'Pain', r: 1, c: 1 }] }, { cols: 4, locales: [{ id: 'c-manger-pain', fr: 'Pain', dr: 'Lkhobz dyalna', ar: 'خبزنا' }] }).cards;
  assert.deepEqual([recu.dr, recu.ar], ['Lkhobz dyalna', 'خبزنا']);
  ok('QR, lien et fichier : le mot, sa darija, son arabe, son dessin et son rôle arrivent tous (A18-05, A18-06)');
}

// ---------- 3. Rien n'est cru sur parole ----------
{
  for (const nom of ['person:constructor', 'b1:toString', '__proto__', '../x', 'https://x.y', 'javascript:alert(1)', 'a'.repeat(90)]) assert.equal(partage.safeVisualId(nom), '', nom);
  const visuels = await M('visuals');
  assert.equal(visuels.hasIllustration('person:constructor') || visuels.hasIllustration('b1:constructor'), false, 'et l’écran ne plante pas si une telle carte est déjà là (A18-10)');
  assert.equal(visuels.hasIllustration('person:papa'), true);
  assert.deepEqual(partage.lireFiche({ m: 'x-1', e: '<b>', g: 'constructor', d: 5, a: { toString: () => 'x' } }), {});
  assert.equal(partage.emojiSur('👨‍👩‍👧‍👦'), '👨‍👩‍👧‍👦');
  assert.deepEqual(['12', 'abc', '🍎🍎🍎🍎🍎🍎🍎🍎🍎', ''].map(partage.emojiSur), ['', '', '', '']);
  const { LEXIQUE } = await M('lexique-data');
  assert.deepEqual([...new Set([...defaultCards(), ...LEXIQUE.words].map((c) => c.emoji))].filter((e) => e && partage.emojiSur(e) !== e), [], 'tous nos dessins passent');
  assert.equal(partage.cut(`${'a'.repeat(39)}🍎🍎`, 40), `${'a'.repeat(39)}🍎`, 'un émoji n’est jamais coupé en deux (A18-38)');
  // Fichier et QR piégés (A18-09).
  const gonfler = async (Mo) => new Uint8Array(await new Response(new Blob([new Uint8Array(Mo * 1048576)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
  const { inflateLimited, zipStore } = await M('archive-zip');
  assert.equal(await inflateLimited(await gonfler(2), 1048576), null);
  const page = zipStore([{ name: 'images/x.png', data: await gonfler(50) }]);
  const vue = new DataView(page.buffer);
  const centre = vue.getUint32(page.length - 6, true);
  vue.setUint16(8, 8, true); vue.setUint16(centre + 10, 8, true); // « compressé »
  assert.ok(page.length < 100000);
  await assert.rejects(() => obf.readZip(page), /trop volumineux/);
  const bombe = `KLI15:1/1:z${Buffer.from(await gonfler(3)).toString('base64url')}`;
  await assert.rejects(() => qr.decodeQrText(bombe), /trop volumineuse/);
  assert.equal(obf.imageSure(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>')), null, 'un SVG reçu est refusé');
  assert.throws(() => obf.parseObfBoard(JSON.stringify({ format: 'open-board-0.1', buttons: [], grid: { columns: 100 } })), /trop large/);
  ok('un nom de dessin piégé, un fichier « bombe » ou une image qui est du code sont refusés');
}

// ---------- 4. Places ----------
{
  const place = (row, col) => ({ row, col });
  assert.deepEqual(partage.placerCartes([null, place(1, 1), place(1, 2), place(1, 1)], 4), [place(1, 3), place(1, 1), place(1, 2), place(1, 4)], 'la carte qui a une place la garde (A18-31)');
  const [, quatrieme] = lien.cardsFromShare({ v: 1, cols: 4, buttons: [{ l: 'Pain', r: 1, c: 1 }, { l: 'Riz', r: 1, c: 4 }] }, { cols: 3 }).cards;
  assert.deepEqual(quatrieme.positions, { 3: place(1, 2), 4: place(1, 4) }, 'placée pour ce téléphone, et sa place d’origine est gardée (A18-03)');
  const { planPrintSheets } = await M('print-grid');
  const feuille = planPrintSheets([{ id: 'a', gridRow: 1, gridCol: 1 }, { id: 'b', gridRow: 1, gridCol: 1 }, { id: 'c', gridRow: 1, gridCol: 5 }, { id: 'd' }], 4);
  assert.deepEqual([feuille.placed.length, feuille.leftover.length, feuille.totalRows], [4, 3, 2], 'aucune carte n’est oubliée sur la feuille (A18-33)');
  ok('places : aucune carte perdue, ni à la réception, ni à l’impression');
}

// ---------- 5. Lecture des QR (A18-28) ----------
{
  const [a, b] = [await qr.buildQrParts({ cols: 4, cards: depart.slice(0, 40), chunkChars: 100 }), await qr.buildQrParts({ cols: 4, cards: depart.slice(40, 80), chunkChars: 100 })];
  assert.equal(qr.extractQrParts(a.parts.join('')).length, a.total, 'collées sans espace, toutes les parties sont lues');
  let lu = qr.mergeQrParts([], qr.extractQrParts(a.parts[0]));
  lu = qr.mergeQrParts(lu.parts, qr.extractQrParts(b.parts[1]));
  assert.deepEqual([lu.autre, lu.have], [true, 1], 'une autre grille repart de zéro');
  for (const part of b.parts) lu = qr.mergeQrParts(lu.parts, qr.extractQrParts(part));
  assert.equal((await qr.decodeQrText(lu.parts)).b.length, 40);
  const abime = b.parts.map((part, i) => (i === 1 ? part.replace(/(\/\d+:.{5})(.)/, (_, debut, c) => `${debut}${c === 'A' ? 'B' : 'A'}`) : part));
  await assert.rejects(() => qr.decodeQrText(abime.join(' ')), /abîmé/, 'une lettre changée se voit');
  ok('les morceaux de deux grilles ne se mélangent jamais');
}

// ---------- 6. Format ouvert OBF ----------
{
  const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>');
  const { board, images } = await obf.buildObfBoard({ id: 'kalimati-x', name: 'X', cards: depart.slice(0, 2), imageFor: async (card) => ({ key: card.id, mime: 'image/svg+xml', bytes: svg }) });
  const plein = JSON.parse(obf.serializeObf(board, images));
  assert.ok(plein.images[0].data.startsWith('data:image/svg+xml;base64,') && plein.images[0].content_type && plein.images[0].width && !('url' in plein.images[0]) && plein.sounds.length === 0);
  assert.ok(plein.images[0].license.author_name && plein.buttons.every((button) => !('grid' in button)));
  const zip = await obf.readZip(obf.buildObzBytes(board, images));
  const manifeste = JSON.parse(new TextDecoder().decode(zip.find((f) => f.name === 'manifest.json').data));
  assert.deepEqual([manifeste.paths.boards, Object.values(manifeste.paths.images)], [{ 'kalimati-x': 'boards/kalimati-x.obf' }, ['images/image-1.svg', 'images/image-2.svg']]);
  const grille = (plus) => JSON.stringify({ format: 'open-board-0.1', id: 'x', buttons: [{ id: 'mon pain', label: 'pain' }, { id: 'é', vocalization: 'Eau' }, { id: 'vide' }], grid: { rows: 1, columns: 3, order: [['é', 'mon pain', 'vide']] }, ...plus });
  const lu = obf.parseObfBoard(grille());
  assert.deepEqual([lu.buttons.map((b) => [b.label, b.position.col]), lu.ignored], [[['pain', 2], ['Eau', 1]], 1], 'un identifiant avec espace ou accent n’est plus jeté ; un bouton sans texte est compté (A18-26)');
  const anglais = obf.cardsFromBoard(obf.parseObfBoard(grille({ locale: 'en-GB' })), { cols: 4 }).cards[0];
  assert.deepEqual([anglais.dr, anglais.emoji, anglais.i18n], ['', '', { en: 'pain' }], '« pain » en anglais (la douleur) n’est pas la carte du pain');
  const { hasWord, cardWord } = await M('languages');
  assert.deepEqual([hasWord(anglais, 'en'), cardWord(anglais, 'en'), hasWord({ ...anglais, fr: 'sore' }, 'en')], [true, 'pain', false], 'il est dit par la voix anglaise (A18-25)');
  assert.equal(obf.langueDesCartes([anglais]), 'en');
  assert.equal(obf.parseObfBoard(grille({ id: 'kalimati-manger-2026-12-01', locale: 'ar-MA' })).locale, 'fr', 'ancien fichier de Kalimati : ses mots sont en français');
  ok('fichier OBF : noms de champs du format, plusieurs pages, langue du fichier');
}

// ---------- 7. Ajouter, retrouver et retirer une grille ----------
const app = { state: { lang: 'fr', parent: true, cols: 4, cards: [], cat: 'base', space: 'talk', strip: [] }, photoUrls: new Map(), renderAll() { document.dispatchEvent(new CustomEvent('kalimati-parent', { detail: { parent: app.state.parent } })); }, renderSpaces() {}, renderView() {}, async saveLayoutFingerprint() {} };
const page = (id, tag = 'button') => { const node = new Noeud(tag); node.id = id; document.body.append(node); return node; };
for (const id of ['obf-export-json', 'obf-export-zip', 'obf-import-text', 'setting-sheet-btn', 'share-grid-btn', 'share-link-copy', 'qr-send-btn', 'qr-receive-btn']) page(id);
for (const id of ['obf-status', 'share-status', 'qr-status', 'share-link-box']) page(id, 'div');
const fichier = page('obf-import', 'input');
page('share-link-out', 'textarea');
const grilles = await M('imported-grids');
const { createObfUi } = await M('obf-ui');
const { createShareUi } = await M('share-ui');
const { createQrUi } = await M('qr-ui');
createObfUi(app).setupObfBar();
const shareUi = createShareUi(app);
shareUi.setupShareBar();
createQrUi(app).setupQrBar();
const etat = (id) => document.querySelector(`#${id}`).textContent;
const recevoirFichier = async (nom, contenu) => { document.querySelector('#obf-status').textContent = ''; await fichier.onchange({ target: { files: [new File([contenu], nom)], value: '' } }); };
{
  const png = new Uint8Array(64);
  const vue = new DataView(png.buffer);
  vue.setUint32(0, 0x89504E47); vue.setUint32(16, 40); vue.setUint32(20, 40);
  const { zipStore } = await M('archive-zip');
  const texte = (objet) => new TextEncoder().encode(JSON.stringify(objet));
  const board = (id, label, image) => ({ format: 'open-board-0.1', id, name: `Prix $& ${id}`, locale: 'fr', buttons: [{ id: '1', label, ...(image ? { image_id: 'i1' } : {}) }], images: image ? [{ id: 'i1', path: 'images/a.png' }] : [], grid: { rows: 1, columns: 2, order: [['1', null]] } });
  const classeur = zipStore([{ name: 'manifest.json', data: texte({ root: 'boards/a.obf', paths: {} }) }, { name: 'boards/b.obf', data: texte(board('b', 'Truc inconnu')) }, { name: 'boards/a.obf', data: texte(board('a', 'Machin inconnu', true)) }, { name: 'images/a.png', data: png }]);
  await recevoirFichier('classeur.obz', classeur);
  assert.match(questions[0], /contient 2 pages/);
  assert.ok(questions[1].includes('Prix $& a') && /prévue pour 2 colonnes/.test(questions[1]), 'un nom avec « $& » ne casse pas la question (A18-46)');
  assert.equal(app.state.cols, 4, 'la taille choisie par la famille ne change jamais (A18-03)');
  assert.equal(app.state.cards.length, 2);
  assert.ok(app.state.cards.find((c) => c.fr === 'Machin inconnu').photo instanceof Blob, 'l’image du fichier devient la photo de la nouvelle carte');
  assert.match(etat('obf-status'), /importée/);
  assert.equal(reglage('obfGrids').length, 2);

  // Mémoire pleine : rien n'est ajouté, et le message le dit (A18-27).
  const avant = [allCategories.length, app.state.cards.length, reglage('obfGrids').length];
  refuser = (nom) => nom === 'cards';
  await recevoirFichier('b.obf', texte(board('c', 'Bidule inconnu')));
  refuser = null;
  assert.deepEqual([allCategories.length, app.state.cards.length, reglage('obfGrids').length], avant);
  assert.match(etat('obf-status'), /mémoire pleine/);
  ok('fichier reçu : pages, images et nom ; mémoire pleine : rien n’est ajouté à moitié');
}
{
  // Exporter : le bon dessin, les images manquantes dites, le deuxième toucher sur iPhone (A18-08, A18-30, A18-44, A18-45).
  app.state.cat = 'manger';
  app.state.cards.push(...rangees([{ id: 'c-manger-pomme', cat: 'manger', fr: 'Pomme', emoji: '🍎', gram: 'noun' }, { id: 'c-manger-pain', cat: 'manger', fr: 'Pain', emoji: '🍞', gram: 'noun' }]));
  for (const [key, source] of [['card:c-manger-pomme', 'arasaac'], ['card:c-manger-pain', 'camera']]) table('visual_overrides').set(key, { key, meta: { source }, id: key, blob: new Blob([source], { type: 'image/png' }) });
  const envois = [];
  Object.assign(navigator, { canShare: () => true, share: async (quoi) => { envois.push(quoi); }, userActivation: { isActive: false } });
  const exporter = () => document.querySelector('#obf-export-json').onclick();
  await exporter();
  assert.deepEqual([envois.length, etat('obf-export-json')], [0, '📤 Envoyer le fichier'], 'préparation longue : le bouton attend un deuxième toucher');
  await exporter();
  assert.deepEqual([envois.length, envois[0].title, etat('obf-export-json')], [1, 'Grille Kalimati', '🌍 Exporter la grille (.obf)']);
  assert.match(etat('obf-status'), /parti là où vous l’avez choisi.*sans image dans le fichier : 1/, 'jamais « le fichier reste ici » après un envoi');
  const envoye = JSON.parse(await envois[0].files[0].text());
  assert.deepEqual([envoye.locale, envoye.images.length, Buffer.from(envoye.images[0].data.split(',')[1], 'base64').toString()], ['fr', 1, 'arasaac'], 'le pictogramme choisi part, la photo de la famille ne part jamais');
  const sansReseau = globalThis.fetch;
  globalThis.fetch = async (url) => new Response(/mulberry\/index/.test(url) ? '{"words":{"pain":"pain.svg"},"emoji":{}}' : /\.json/.test(url) ? '{}' : '<svg/>');
  navigator.userActivation.isActive = true;
  await exporter();
  globalThis.fetch = sansReseau;
  assert.equal(JSON.parse(await envois[1].files[0].text()).images.length, 2, 'après un premier essai sans réseau, le suivant a ses images');
  delete navigator.canShare; delete navigator.share;
  ok('export : le dessin que l’enfant voit, jamais une photo, et un message juste');
}
{
  // Noms, dessins et couleurs après un redémarrage (A18-14), au-delà de 20 grilles (A18-32), après une synchro (A18-15).
  const cartes = Array.from({ length: 25 }, (_, i) => ({ id: `qr-z${i}-1`, cat: `obf-z${i}`, fr: 'Mot' }));
  const noms = cartes.map((c, i) => ({ id: c.cat, name: `Grille ${i}`, emoji: '⭐', color: '#F4B400', colorSoft: '#C9B273' }));
  const [premier] = obf.gridCategoriesForCards(cartes, noms);
  assert.deepEqual([premier.fr, premier.family, premier.emoji, premier.color], ['Grille 0', 'Grille 0', '⭐', '#F4B400']);
  assert.deepEqual(obf.savedGridEntries([{ id: 'obf-a', name: 'A', emoji: '<img>', color: 'red;x' }]), [{ id: 'obf-a', name: 'A' }], 'dessin et couleur sont vérifiés');
  assert.equal(obf.gridCategoriesForCards([{ id: 'onb-1-1', cat: 'obf-1' }], [{ id: 'obf-1', name: 'Mes premiers mots' }])[0].emoji, '⭐', 'une ancienne première grille retrouve son étoile');
  await grilles.addImportedGrids(app, cartes.map((c, i) => ({ id: c.cat, name: `Grille ${i}`, cards: [c] })), 'qr');
  assert.equal(reglage('obfGrids').length, 27);
  assert.equal(grilles.uniqueGridName('Grille 0'), 'Grille 0 (2)');
  table('settings').set('obfGrids', [...reglage('obfGrids'), { id: 'obf-venue', name: 'Grille du cabinet' }]);
  app.state.cards.push({ id: 'qr-venue-1', cat: 'obf-venue', fr: 'Mot' });
  app.renderAll();
  await jusqua(() => allCategories.some((c) => c.id === 'obf-venue' && c.fr === 'Grille du cabinet'), 'le dossier arrivé par la synchro');
  const { mergeSyncedSetting } = await M('cloud-sync');
  assert.deepEqual(mergeSyncedSetting('obfGrids', [{ id: 'obf-a', name: 'Ici' }], [{ id: 'obf-a', name: 'Là-bas' }, { id: 'obf-b', name: 'B' }]).map((e) => e.name), ['Ici', 'B']);
  ok('le dossier garde son nom, son dessin et sa couleur ; il revient après une synchro');
}
{
  // Retirer une grille (A18-16) : deux touchers, puis « Annuler » pendant 10 secondes.
  app.state.cat = 'base';
  assert.equal(grilles.importedGridBox(app), null, 'jamais pour un dossier d’origine');
  app.state.cat = 'obf-z3';
  app.state.cards.push({ id: 'u-moi', cat: 'obf-z3', fr: 'Ma carte' });
  const retirer = async () => { const bouton = grilles.importedGridBox(app).bouton('Retirer'); await bouton.click(); assert.ok(table('cards').has('qr-z3-1'), 'un seul toucher ne retire rien'); await wait(650); await bouton.click(); };
  await retirer();
  assert.ok(!table('cards').has('qr-z3-1') && app.state.cards.some((c) => c.id === 'u-moi') && allCategories.some((c) => c.id === 'obf-z3'), 'la carte de la famille et son dossier restent');
  assert.ok(reglage('syncDeleted')['cards:qr-z3-1'] > 0, 'la grille retirée ne revient pas à la synchro');
  await grilles.importedGridBox(app).bouton('Annuler').click();
  assert.ok(table('cards').has('qr-z3-1') && !reglage('syncDeleted')['cards:qr-z3-1'] && app.state.cards.some((c) => c.id === 'qr-z3-1'));
  assert.equal(document.querySelectorAll('.imported-grid-box').length, 0);
  ok('une grille ajoutée par erreur se retire en deux touchers, et revient avec « Annuler »');
}

// ---------- 8. Lien reçu et lien copié ----------
{
  const code = lien.encodeShare(lien.shareableStructure({ cols: 3, cards: rangees(defaultCards().slice(0, 5), 3) }));
  const ouvrir = () => { globalThis.location = new URL(`https://app.kalimati.ma/#grille=${code}`); return shareUi.handleShareLink(); };
  questions.length = 0;
  app.state.parent = false;
  const avant = app.state.cards.length;
  await ouvrir();
  assert.deepEqual([questions.length, app.state.cards.length], [0, avant], 'mode parent fermé : aucune question à l’enfant (A18-13)');
  assert.match(document.querySelector('.session-announce').textContent, /grille partagée vous attend/);
  assert.match(location.hash, /grille=/, 'le lien attend l’adulte');
  const panneau = page('pb-toggle', 'button'); // les réglages, restés ouverts, cachaient la grille reçue (vu dans Safari et Chrome)
  let referme = 0; panneau.setAttribute('aria-expanded', 'true'); panneau.onclick = () => { referme += 1; panneau.setAttribute('aria-expanded', 'false'); };
  app.state.parent = true;
  app.renderAll();
  await jusqua(() => app.state.cards.length === avant + 5, 'la grille proposée à l’adulte');
  await jusqua(() => referme === 1, 'les réglages se referment, la nouvelle grille se voit');
  assert.deepEqual([questions.length, location.hash, app.state.cols, document.querySelector('.session-announce')], [1, '', 4, null]);
  reponse = false;
  await ouvrir();
  assert.deepEqual([app.state.cards.length, location.hash], [avant + 5, ''], '« Non » : rien n’est ajouté et la question ne revient pas');
  assert.equal(referme, 1, '« Non » : les réglages restent comme ils sont');
  reponse = true;

  app.state.cat = 'base';
  app.state.cards.push(...depart.filter((c) => c.cat === 'base'));
  await document.querySelector('#share-grid-btn').onclick();
  const sortie = document.querySelector('#share-link-out');
  assert.ok(sortie.value.startsWith('https://app.kalimati.ma/#grille='), 'le lien mène à Kalimati (A18-01)');
  assert.equal(lien.SHARE_BASE, 'https://app.kalimati.ma/');
  const copier = async () => { await document.querySelector('#share-link-copy').onclick(); return etat('share-status'); };
  assert.match(await copier(), /à la main/, 'sans presse-papiers, l’écran ne dit pas « Lien copié » (A18-29)');
  presse = async () => { throw Object.assign(new Error('non'), { name: 'NotAllowedError' }); };
  assert.match(await copier(), /à la main/);
  presse = async () => {};
  assert.equal(await copier(), 'Lien copié.');
  ok('lien : jamais proposé à l’enfant, bonne adresse, copie dite telle qu’elle est');
}

// ---------- 9. Fenêtres QR ----------
{
  const fenetre = () => document.querySelector('#qr-dialog');
  profile.name = PRENOM;
  app.state.cards.push(...rangees(Array.from({ length: 60 }, (_, i) => ({ id: `u-q${i}`, cat: 'grande', fr: `Mot numéro ${i} long`, dr: `Kelma ${i * 7919}` }))));
  app.state.cat = 'grande';
  await document.querySelector('#qr-send-btn').onclick();
  assert.equal(fenetre().querySelectorAll('canvas').length, 1, 'un seul QR à la fois, en grand (A18-11)');
  const total = Number(/1 \/ (\d+)/.exec(fenetre().querySelector('figcaption').textContent)[1]);
  assert.ok(total > 1);
  fenetre().bouton('→').click();
  assert.match(fenetre().querySelector('figcaption').textContent, new RegExp(`2 / ${total}`));
  assert.ok(fenetre().bouton('Copier le texte'));
  fenetre().close();
  app.state.cards.push(...Array.from({ length: 501 }, (_, i) => ({ id: `u-g${i}`, cat: 'enorme', fr: `Mot ${i}`, positions: { 4: { row: (i % 100) + 1, col: (i % 4) + 1 } } })));
  app.state.cat = 'enorme';
  await document.querySelector('#qr-send-btn').onclick();
  assert.match(etat('qr-status'), /trop de boutons/, 'la vraie raison, pas « Réessayez » (A18-42)');

  // Sans lecteur de QR (iPhone) : pas de bouton caméra ; un lien collé marche aussi (A18-12, A18-36).
  document.querySelector('#qr-receive-btn').onclick();
  assert.ok(!fenetre().bouton('caméra') && /Partager le texte/.test(fenetre().textContent));
  const avant = app.state.cards.length;
  fenetre().querySelector('#qr-receive-text').value = `Regarde https://app.kalimati.ma/#grille=${lien.encodeShare({ v: 1, cols: 4, buttons: [{ l: 'Pain', r: 1, c: 1 }] })}`;
  await fenetre().querySelector('#qr-do-import').onclick();
  assert.equal(app.state.cards.length, avant + 1);

  // Caméra : fenêtre fermée pendant qu'elle démarre, ou bouton touché deux fois (A18-04).
  const flux = [];
  const portes = [];
  globalThis.BarcodeDetector = class { async detect() { return []; } };
  navigator.mediaDevices = { getUserMedia: () => new Promise((resolve) => { portes.push(() => { const piste = { stop() { this.coupee = true; } }; flux.push(piste); resolve({ getTracks: () => [piste] }); }); }) };
  document.querySelector('#qr-receive-btn').onclick();
  const camera = fenetre().bouton('caméra');
  const [un, deux] = [camera.onclick(), camera.onclick()];
  await wait();
  fenetre().close();
  portes.forEach((ouvrir) => ouvrir());
  await Promise.all([un, deux]);
  assert.ok(flux.length > 0 && flux.every((piste) => piste.coupee), 'aucune caméra ne reste allumée');
  ok('fenêtres QR : un QR à la fois, message juste, lien collé, caméra toujours refermée');
}

// ---------- 10. Langues, dates, nombres ----------
{
  const { formatDate, formatDay, formatNumber } = await M('intl-format');
  const { cardWord, categoryName, porteSonMot, setDarijaScript, setLocalNumbers } = await M('languages');
  const jour = new Date(2026, 11, 23, 12);
  for (const code of ['fr', 'dr', 'ar', 'rif', 'shi']) assert.match(formatDate(jour, code), /2026/, `${code} : année de tous les jours, pas celle de l’hégire (A18-21)`);
  assert.match(read('modules/intl-format.js'), /calendar: 'gregory'/);
  assert.match(formatDay(jour, 'rif'), /mercredi/, 'tarifit : jamais une date en anglais (A18-37)');
  setLocalNumbers(true);
  assert.match(formatNumber(12, 'dr') + formatNumber(12, 'ar'), /^١٢١٢$/, 'la case vaut aussi en darija (A18-22)');
  setLocalNumbers(false);
  setDarijaScript('latin');
  assert.deepEqual([formatDate(jour, 'dr'), formatDay(jour, 'dr')], ['23/12/2026', 'Larba3 23 Doujanbir'], 'darija en lettres latines : aucune lettre arabe, aucune marque cachée');
  setDarijaScript('arabe');
  const NEUFS = ['animaux', 'corps', 'vetements', 'maison', 'ecole', 'temps', 'nature', 'transport', 'metiers', 'hygiene', 'nombres', 'outils'];
  const dossier = (id) => allCategories.find((c) => c.id === id);
  for (const code of ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh']) assert.equal(NEUFS.filter((id) => !dossier(id) || !JSON.parse(read(`locales/${code}.json`)).categoriesById[id] || categoryName(dossier(id), code) !== JSON.parse(read(`locales/${code}.json`)).categoriesById[id]).length, 0, code);
  assert.equal(categoryName(dossier('animaux'), 'en'), 'Animals', 'douze dossiers ont un nom dans chaque langue (A18-24)');
  await import('../modules/ecran-arabe.js');
  const { loadArabicTexts, toArabic, hasFrench } = await M('texte-arabe');
  await loadArabicTexts();
  assert.equal(cardWord({ id: 'u-1', fr: 'Harira du ftour', ar: 'حريرة' }, 'ar'), 'حريرة', 'un mot de la famille se montre comme il se dit (A18-23)');
  const { LEXIQUE } = await M('lexique-data');
  assert.deepEqual(LEXIQUE.words.filter((w) => hasFrench(toArabic(cardWord({ id: w.wordId, fr: w.fr }, 'ar'), 'ar'))).map((w) => w.fr), [], 'aucun mot du lexique ne reste en français en arabe');
  assert.deepEqual(defaultCards().filter((c) => c.id !== 'c-personnes-moi' && !porteSonMot(c, c.id)).map((c) => c.id), [], 'chaque carte de départ porte son mot');
  for (const mot of ['Grille reçue (QR) (2)', 'Grille partagée', 'Grille importée']) for (const l of ['dr', 'ar']) assert.ok(!hasFrench(toArabic(mot, l)), mot);
  ok('langues : dates, chiffres, dossiers et mots arabes');
}

// ---------- 11. Plan du cabinet ----------
{
  const plan = await M('plan-file');
  const { GOALS } = await M('goals');
  assert.throws(() => plan.buildPlan({ day: '2026-02-31' }), /Date/, 'le 31 février n’existe sur aucun téléphone (A18-43)');
  const focus = [{ goalId: GOALS[0].id, freq: 'jour', place: 'maison', since: '2026-12-01', updatedAt: 1 }];
  const { FOCUS_FREQ, FOCUS_PLACE, activeFocus, normalizeFocus } = await M('focus-goals');
  const ici = normalizeFocus([{ ...focus[0], freq: FOCUS_FREQ[0], place: FOCUS_PLACE[0] }]);
  assert.equal(activeFocus(ici).length, 1);
  const { TIP_IDS } = await M('tips-cards');
  const recu = plan.buildPlan({ day: '2026-12-23', pinned: [TIP_IDS[0]] });
  assert.equal(activeFocus(plan.applyPlanLists(ici, [], recu, { ts: Date.now() }).focus).length, 1, 'une fiche envoyée seule n’efface pas les objectifs (A18-18)');
  ok('plan du cabinet : vraies dates, et rien n’est effacé sans le dire');
}

// ---------- 12. Fin de séance (A18-17) ----------
{
  const { getTrialState } = await M('choice-trial');
  const seance = await M('session-plan');
  const JEU = 'B.1';
  const { dayKey } = await M('util');
  const faire = (n) => { const s = getTrialState(JEU); s.session = { ...(s.session || {}), day: dayKey(), n }; };
  const { createNavigator } = await M('spaces');
  const vue = page('view', 'main');
  let accueil = 0;
  const nav = createNavigator({ state: { lang: 'fr', parent: false, cards: [] }, goHome: () => { accueil += 1; }, renderAll() {} });
  nav.attach(vue);
  const ecran = (nom) => () => { const n = new Noeud('div'); n.id = nom; return n; };
  nav.openScreen(ecran('jeu'), ecran('liste'));
  faire(12);
  const carte = () => document.querySelector('.session-end-card');
  seance.maybeSessionUI(JEU, 'fr');
  assert.ok(carte());
  carte().bouton('Fini').click();
  assert.deepEqual([Boolean(carte()), Boolean(document.querySelector('#liste')), Boolean(document.querySelector('#jeu'))], [false, true, false], '« Fini » ramène à la liste des jeux');
  faire(13);
  seance.maybeSessionUI(JEU, 'fr');
  assert.equal(carte(), null, 'la carte ne revient pas après chaque réponse');
  nav.openScreen(ecran('jeu'), ecran('liste'));
  document.body.append(seance.sessionEndCard({}));
  seance.finDeSeanceBientot('B.2', 'fr', 10);
  nav.back();
  await wait(30);
  assert.equal(carte(), null, 'jeu quitté : la carte ne reste pas collée, et n’arrive pas en retard');
  nav.openScreen(ecran('seul'));
  document.dispatchEvent(new CustomEvent('kalimati-session-fini'));
  assert.equal(accueil, 1);
  nav.leave();
  document.dispatchEvent(new CustomEvent('kalimati-session-fini'));
  assert.equal(accueil, 1, 'un écran quitté n’écoute plus');
  assert.deepEqual([seance.sessionLength({ sessionLength: null }), seance.sessionLength({ sessionLength: 0 }), seance.sessionLength({})], [12, 0, 12], 'une valeur vide n’est pas « sans limite » (A18-35)');
  ok('fin de séance : « Fini » arrête vraiment, une seule fois par jour');
}

// ---------- 13. Hors ligne ----------
for (const nom of ['archive-zip', 'carte-partagee', 'imported-grids']) assert.ok(read('sw.js').includes(`'./modules/${nom}.js'`), `${nom}.js gardé hors ligne`);
console.log('✅ Lot AL, groupe A18 : tout est bon.');
process.exit(0);
