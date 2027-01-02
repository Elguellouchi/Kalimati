#!/usr/bin/env node
/**
 * Lot AL (A13) : « Ma journée », soins, toilettes, jeux sociaux.
 * 1. CHAQUE étape de CHAQUE routine (Matin, Soir, École, Week-end, les 10 soins, les toilettes), en darija et en français :
 *    l'image est celle de l'étape, le texte montré est celui de l'étape, et toucher l'image dit CE texte.
 *    En darija, c'est toujours un son enregistré présent dans voix/dr, jamais la voix du téléphone.
 * 2. La voix de la famille passe avant tout ; une étape remplacée ne garde ni la voix, ni la photo, ni l'objectif de l'ancienne.
 * 3. Matin et Soir suivent l'heure ; coches, notes et niveaux restent justes.
 * 4. Traductions complètes ; minuteries arrêtées à la sortie ; une observation = une note, qui s'annule.
 * Sans navigateur : petite fausse page, fausse base, faux lecteurs. Le temps passe 20 fois plus vite.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = (p) => import(pathToFileURL(path.join(ROOT, p)).href);

// ---------- Temps rapide ----------
const [vraiTimeout, vraiInterval] = [setTimeout, setInterval];
globalThis.setTimeout = (f, ms = 0, ...a) => vraiTimeout(f, ms / 20, ...a);
globalThis.setInterval = (f, ms = 0, ...a) => vraiInterval(f, ms / 20, ...a);
const attendre = (ms) => new Promise((ok) => { vraiTimeout(ok, ms); });
const jusque = async (test, ms = 2500) => { for (const fin = Date.now() + ms; Date.now() < fin;) { if (await test()) return true; await attendre(2); } return false; };

// ---------- Fausse page ----------
const camel = (k) => k.replace(/-(\w)/g, (_, c) => c.toUpperCase());
class Faux extends EventTarget {
  constructor(tag) { super(); this.tagName = String(tag).toUpperCase(); this.nodeName = this.tagName; this.childNodes = []; this.parentElement = null; this.attrs = new Map(); this.dataset = {}; this.style = { setProperty(k, v) { this[k] = v; } }; this.className = ''; this.texte = ''; this.valeur = null; this.disabled = false; this.hidden = false; this.open = false; }
  get children() { return this.childNodes.filter((c) => c.tagName !== '#TEXT'); }
  get firstChild() { return this.childNodes[0] || null; }
  get parentNode() { return this.parentElement; }
  get isConnected() { let n = this; while (n.parentElement) n = n.parentElement; return n === document.body || n === document.documentElement; }
  get offsetWidth() { return 1; }
  // Une liste vaut ce qu'on lui a donné, sinon son choix marqué, sinon le premier.
  get value() { const o = this.tagName === 'SELECT' && this.valeur === null ? this.children.find((c) => c.hasAttribute('selected')) || this.children[0] : null; return o ? o.value : this.valeur ?? ''; }
  set value(v) { this.valeur = String(v); }
  get clientWidth() { return 320; }
  get textContent() { return this.tagName === '#TEXT' ? this.texte : this.childNodes.map((c) => c.textContent).join(''); }
  set textContent(t) { if (this.tagName === '#TEXT') this.texte = String(t); else this.replaceChildren(...(t === '' ? [] : [String(t)])); }
  get classList() {
    const lire = () => new Set(String(this.className).split(/\s+/).filter(Boolean)); const poser = (s) => { this.className = [...s].join(' '); };
    return { contains: (c) => lire().has(c), add: (...l) => { const s = lire(); l.forEach((c) => s.add(c)); poser(s); }, remove: (...l) => { const s = lire(); l.forEach((c) => s.delete(c)); poser(s); },
      toggle: (c, force) => { const s = lire(); const oui = force === undefined ? !s.has(c) : Boolean(force); if (oui) s.add(c); else s.delete(c); poser(s); return oui; } };
  }
  get attributes() { return [...this.attrs].map(([name, value]) => ({ name, value })); }
  setAttribute(k, v) { this.attrs.set(k, String(v)); if (k === 'class') this.className = String(v); else if (k.startsWith('data-')) this.dataset[camel(k.slice(5))] = String(v); else if (k === 'value') this.value = String(v); }
  getAttribute(k) { return k.startsWith('data-') ? this.dataset[camel(k.slice(5))] ?? null : this.attrs.get(k) ?? null; }
  hasAttribute(k) { return this.getAttribute(k) !== null; }
  removeAttribute(k) { this.attrs.delete(k); }
  insert(i, nodes) { const l = nodes.filter((n) => n !== null && n !== undefined).map((n) => { if (n instanceof Faux) { n.remove(); return n; } return document.createTextNode(n); }); l.forEach((n) => { n.parentElement = this; }); this.childNodes.splice(i, 0, ...l); }
  append(...n) { this.insert(this.childNodes.length, n); }
  appendChild(n) { this.append(n); return n; }
  prepend(...n) { this.insert(0, n); }
  replaceChildren(...n) { this.childNodes.forEach((c) => { c.parentElement = null; }); this.childNodes = []; this.append(...n); }
  before(...n) { this.parentElement?.insert(this.parentElement.childNodes.indexOf(this), n); }
  after(...n) { this.parentElement?.insert(this.parentElement.childNodes.indexOf(this) + 1, n); }
  replaceWith(...n) { this.before(...n); this.remove(); }
  remove() { if (this.parentElement) { this.parentElement.childNodes = this.parentElement.childNodes.filter((c) => c !== this); this.parentElement = null; } }
  contains(n) { for (let x = n; x; x = x.parentElement) if (x === this) return true; return false; }
  matches(selecteur) {
    return selecteur.split(',').some((s) => {
      const parts = s.trim().split(/\s+/); const seul = (n, p) => {
        const attrs = [...p.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)]; const reste = p.replace(/\[[^\]]*\]/g, ''); const [tag, ...cls] = reste.split('.');
        return (!tag || tag === '*' || tag.toUpperCase() === n.tagName) && cls.every((c) => n.classList.contains(c)) && attrs.every(([, k, v]) => (v === undefined ? n.hasAttribute(k) : n.getAttribute(k) === v));
      };
      if (!seul(this, parts.pop())) return false;
      let n = this.parentElement;
      while (parts.length) { while (n && !seul(n, parts.at(-1))) n = n.parentElement; if (!n) return false; parts.pop(); n = n.parentElement; }
      return true;
    });
  }
  closest(s) { for (let n = this; n; n = n.parentElement) if (n.matches(s)) return n; return null; }
  querySelectorAll(s) { return this.children.flatMap((c) => [...(c.matches(s) ? [c] : []), ...c.querySelectorAll(s)]); }
  querySelector(s) { return this.querySelectorAll(s)[0] || null; }
  insertAdjacentHTML() {}
  getBoundingClientRect() { return { left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100 }; }
  setPointerCapture() {}
  focus() {}
  click() { if (this.disabled) return; const e = { target: this, preventDefault() {}, stopPropagation() { this.stop = true; } }; for (let n = this; n && !e.stop; n = n.parentElement) { n.onclick?.(e); n.dispatchEvent(new Event('click')); } }
  showModal() { this.open = true; }
  close() { if (!this.open) return; this.open = false; this.dispatchEvent(new Event('close')); }
}
const poser = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
for (const k of ['Node', 'Element', 'HTMLElement']) poser(k, Faux);
poser('DocumentFragment', class {}); poser('Document', class {});
const doc = new Faux('#document');
Object.assign(doc, { createElement: (t) => new Faux(t), createElementNS: (_, t) => new Faux(t), createTextNode: (t) => { const n = new Faux('#text'); n.texte = String(t); return n; }, importNode: (n) => n, getElementById: () => null, hidden: false, visibilityState: 'visible' });
poser('document', doc);
doc.documentElement = new Faux('html'); doc.body = new Faux('body'); doc.documentElement.append(doc.body); doc.append(doc.documentElement);
poser('DOMParser', class { parseFromString(texte) {
  const svg = new Faux('svg'); // un dessin : seules ses formes nommées (class="…") existent
  for (const [, tag, cls] of texte.matchAll(/<(\w+)[^>]*? class="([^"]+)"/g)) { const f = new Faux(tag); f.className = cls; svg.append(f); }
  return { querySelector: () => null, documentElement: svg, body: new Faux('body') };
} });
poser('navigator', { userAgent: 'Node', onLine: true, maxTouchPoints: 0 });
poser('window', globalThis); poser('CSS', { escape: (s) => String(s) }); poser('location', { href: 'http://localhost/', search: '', hash: '' });
const cible = new EventTarget(); for (const k of ['addEventListener', 'removeEventListener', 'dispatchEvent']) poser(k, cible[k].bind(cible));
poser('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
poser('requestAnimationFrame', (f) => vraiTimeout(() => f(performance.now()), 1)); poser('cancelAnimationFrame', clearTimeout);
const memoire = new Map(); poser('localStorage', { getItem: (k) => memoire.get(k) ?? null, setItem: (k, v) => memoire.set(k, String(v)), removeItem: (k) => memoire.delete(k) });

// ---------- Fausse base ----------
poser('IDBRequest', class {});
const tables = new Map();
let refuser = false; // vrai = la mémoire du téléphone est pleine
const table = (nom, mode) => {
  if (!tables.has(nom)) tables.set(nom, new Map());
  const t = tables.get(nom); const req = (result) => { const r = Object.assign(new IDBRequest(), { result }); queueMicrotask(() => r.onsuccess?.({ target: r })); return r; }; // updateSetting lit puis écrit
  const ecrire = (f) => { if (refuser) throw Object.assign(new Error('plein'), { name: 'QuotaExceededError' }); assert.equal(mode, 'readwrite'); return req(f()); };
  const copie = (x) => (x && typeof x === 'object' ? { ...x } : x);
  return { put: (v, k) => ecrire(() => { t.set(k ?? v.id ?? v.key, copie(v)); }), add: (v, k) => ecrire(() => { t.set(k ?? v.id ?? v.key, copie(v)); }), delete: (k) => ecrire(() => { t.delete(k); }), clear: () => ecrire(() => t.clear()),
    get: (k) => req(copie(t.get(k))), getAll: () => req([...t.values()].map(copie)), getAllKeys: () => req([...t.keys()]), count: () => req(t.size), index: (champ) => ({ getAll: (v) => req([...t.values()].filter((x) => x[champ] === v).map(copie)) }) };
};
poser('indexedDB', { open: () => { const r = { result: { objectStoreNames: { contains: () => true }, close() {}, transaction: (nom, mode) => {
  const tr = { objectStore: (n) => table(n, mode), abort() {} }; vraiTimeout(() => tr.oncomplete?.(), 0); return tr;
} } }; vraiTimeout(() => r.onsuccess(), 0); return r; } });

// ---------- Faux lecteurs : le journal garde ce qui est vraiment dit ----------
const journal = [];
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'voix/index.json'), 'utf8'));
const lus = new Map();
poser('Audio', class {
  constructor(src = '') { this.src = src; this.paused = true; this.duration = 0.02; }
  addEventListener() {} removeEventListener() {} load() {} removeAttribute() { this.src = ''; }
  play() {
    this.paused = false;
    const m = /voix\/(\w+)\/([^?/]+)\.mp3/.exec(this.src);
    if (m && !lus.has(this.src)) lus.set(this.src, fs.existsSync(path.join(ROOT, 'voix', m[1], `${decodeURIComponent(m[2])}.mp3`)));
    if (m && !lus.get(this.src)) return Promise.reject(Object.assign(new Error('absent'), { name: 'NotSupportedError' }));
    return Promise.resolve().then(() => {
      if (this.paused) throw Object.assign(new Error('coupé'), { name: 'AbortError' });
      journal.push(m ? { voix: m[1], texte: index[m[1]][decodeURIComponent(m[2])] } : { voix: 'famille', texte: this.src });
      this.onplaying?.(); vraiTimeout(() => { if (!this.paused) { this.paused = true; this.onended?.(); } }, 1);
    });
  }
  pause() { this.paused = true; }
});
poser('SpeechSynthesisUtterance', class { constructor(t) { this.text = t; } });
let parle = null;
poser('speechSynthesis', { speaking: false, pending: false, addEventListener() {}, resume() {}, cancel() { const u = parle; parle = null; u?.onerror?.({ error: 'canceled' }); },
  getVoices: () => ['fr-FR', 'ar-SA', 'en-GB', 'es-ES'].map((lang) => ({ name: lang, lang, localService: true })),
  speak(u) { parle = u; journal.push({ voix: `téléphone ${u.lang}`, texte: u.text }); u.onstart?.(); vraiTimeout(() => { if (parle === u) { parle = null; u.onend?.(); } }, 1); } });
URL.createObjectURL = (b) => `blob:${b.nom || 'x'}`; URL.revokeObjectURL = () => {};
poser('fetch', async (url) => { const f = path.join(ROOT, decodeURIComponent(String(url).split('?')[0].replace(/^\.\//, ''))); return fs.existsSync(f) ? new Response(fs.readFileSync(f)) : new Response('', { status: 404 }); });
const rejets = []; process.on('unhandledRejection', (e) => rejets.push(e));

// ---------- Application ----------
const db = await mod('db.js'); const speech = await mod('speech.js');
const { setActiveLang } = await mod('modules/section-i18n.js'); const { setDarijaScript } = await mod('modules/languages.js');
const { loadArabicTexts } = await mod('modules/texte-arabe.js'); const { arabicText } = await mod('modules/ecran-arabe.js');
const jour = await mod('modules/schedule-day.js'); const langues = await mod('modules/schedule-langues.js'); const soins = await mod('modules/hygiene-langues.js');
const planning = await mod('modules/ex-schedule.js'); const hygiene = await mod('modules/ex-hygiene.js');
const autonomie = await mod('modules/ex-autonomy.js'); const social = await mod('modules/ex-social.js');
const { STEP_REPLACEMENTS } = await mod('modules/schedule-changements.js'); const { TOILET_STEPS } = await mod('modules/content.js');
const { STEPS_AR } = await mod('modules/arabe-repli.js'); const { phraseDarija } = await mod('modules/phrases-darija.js'); const { recordTrial } = await mod('modules/aba.js'); const { loadLevels, levelOf } = await mod('modules/levels.js'); const { dayKey } = await mod('modules/util.js');
await loadArabicTexts(); setDarijaScript('arabe');
const langue = async (l) => { setActiveLang(l); await speech.loadDefaultVoices(); };

const net = (t) => String(t || '').toLowerCase().replace(/['’]/g, "'").replace(/[^\p{L}\p{N}']+/gu, '');
const ditTout = () => journal.map((x) => x.texte);
// Attend que les premiers sons fassent exactement ce texte ; rend ce qui a été entendu et par quelle voix.
// Réponse 27 d'Aziz : « نلعب مع خويا ولا ختي » n'est pas encore enregistré ; en attendant, la vraie voix dit ses deux mots, l'un après l'autre.
// 11.07 (réponses 24 et 28) : quelques petites étapes disent « je » avant que leur son soit livré ; liste fermée.
const { enAttente } = await import('./consignes-en-attente.mjs');
const SONS_DR = new Set(Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'voix/index.json'), 'utf8')).dr));
const EN_ATTENDANT = { 'نلعب مع خويا ولا ختي': 'نلعب مع خويا ختي' };
async function entendu(phrase) {
  const attendu = SONS_DR.has(phrase) ? phrase : EN_ATTENDANT[phrase] || phrase;
  const debut = () => { let s = ''; for (let i = 0; i < journal.length; i += 1) { s += net(journal[i].texte); if (s === net(attendu)) return i + 1; if (!net(attendu).startsWith(s)) return -1; } return 0; };
  await jusque(() => debut() !== 0);
  const n = debut();
  return { juste: n > 0, voix: journal.slice(0, n > 0 ? n : 3).map((x) => x.voix), dit: ditTout().slice(0, 3).join(' + ') || 'rien' };
}
const erreurs = []; let controles = 0;
const verifier = (vrai, message) => { controles += 1; if (!vrai) erreurs.push(message); };
function ouvrir(fabrique, lang, parent = false) {
  const nettoyages = []; const vue = fabrique({ lang, parent, onCleanup: (f) => nettoyages.push(f) });
  document.body.replaceChildren(vue);
  return { vue, bouton: (re) => vue.querySelectorAll('button').find((b) => re.test(b.textContent)), quitter() { nettoyages.forEach((f) => f()); speech.stopSpeaking(); document.body.replaceChildren(); return nettoyages.length; } };
}
async function ouvrirJournee(routineId, lang, { mode = 'steps', parent = false } = {}) {
  await db.putScheduleConfig({ id: 'prefs', routineId, mode, reading: '0', routineMoment: jour.momentDuJour() });
  const o = ouvrir((ctx) => planning.scheduleView({ ...ctx, isParent: () => parent, lang: () => lang }), lang);
  await jusque(() => o.vue.querySelector('.sched-wrap'));
  o.ligne = (id) => o.vue.querySelector(`[data-step="${id}"]`);
  return o;
}
const vider = async (...noms) => { for (const n of noms) tables.get(n)?.clear(); speech.stopSpeaking(); await attendre(2); journal.length = 0; };
const essais = async () => (await db.getAllTrials()).map((t) => `${t.goalId} ${t.result} ${t.item}`);

// ---------- 1. Chaque étape de chaque routine : image, texte montré, texte dit ----------
async function toucher(ou, bouton, montre, attendu, image, lang) {
  verifier(net(montre) === net(attendu), `${ou} : écrit « ${montre} » au lieu de « ${attendu} »`);
  if (image) {
    const v = bouton.querySelector('.visual');
    verifier(v && v.dataset.vkey === image.vkey && v.dataset.emoji === image.emoji, `${ou} : image « ${v?.dataset.vkey} ${v?.dataset.emoji} » au lieu de « ${image.vkey} ${image.emoji} »`);
  }
  speech.stopSpeaking(); await attendre(1); journal.length = 0;
  bouton.click();
  const e = await entendu(attendu);
  verifier(e.juste, `${ou} : dit « ${e.dit} » au lieu de « ${attendu} »`);
  // Darija : seulement les sons enregistrés de voix/dr. Français : son enregistré, sinon voix française du téléphone.
  if (e.juste) verifier(e.voix.every((v) => (lang === 'dr' ? v === 'dr' || enAttente(attendu) : v === 'fr' || v === 'téléphone fr-FR')), `${ou} : dit par ${e.voix.join(', ')}`);
}
// Les textes des quatre routines, tels que la famille les a : dessin, français, darija. Un texte changé, échangé ou déplacé se voit ici.
const TEXTES = {
  matin: `m-toilettes|🚽|Aller aux toilettes|نمشي للطواليط
    m-priere|🤲|Faire les ablutions et la prière|ندير الوضوء ونصلي
    m-lit|🛏️|Faire le lit|نرتب النموسية
    m-petitdej|🥣|Prendre le petit-déjeuner|نفطر
    m-habiller|👕|S’habiller|نلبس حوايجي
    m-dents|🪥|Se brosser les dents|نغسل سناني
    m-coiffer|💇‍♀️|Se coiffer|نمشط شعري`,
  soir: `s-devoirs|📚|Faire ses devoirs|ندير التمارين
    s-jouer|🧸|Jouer / Ranger sa chambre|نلعب ونرتب بيتي
    s-douche|🚿|Prendre sa douche|ندوش
    s-diner|🍽️|Dîner|نتعشى
    s-dents|🪥|Se brosser les dents / Aller aux toilettes|نغسل سناني ونمشي للطواليط
    s-priere|🤲|Faire les ablutions et la prière|ندير الوضوء ونصلي
    s-histoire|📖|Lire une histoire|نقرا قصة
    s-coucher|😴|Se coucher|ننعس`,
  ecole: `e-lever|⏰|Se lever|نفيق
    e-toilettes|🚽|Aller aux toilettes|نمشي للطواليط
    e-habiller|👕|S’habiller|نلبس حوايجي
    e-petitdej|🥣|Prendre le petit-déjeuner|نفطر
    e-dents|🪥|Se brosser les dents|نغسل سناني
    e-cartable|🎒|Préparer le cartable|نوجد المحفظة
    e-ecole|🏫|Aller à l’école|نمشي للمدرسة
    e-retour|🏠|Rentrer à la maison|نرجع للدار
    e-gouter|🍪|Prendre le goûter|ناكل الڭوتي
    e-devoirs|📚|Faire ses devoirs|ندير التمارين`,
  weekend: `w-petitdej|🥣|Petit-déjeuner en famille|نفطر مع العائلة
    w-habiller|👕|S’habiller|نلبس حوايجي
    w-ranger|🧸|Ranger sa chambre|نرتب بيتي
    w-mer|🌊|Promenade au bord de la mer|نتسارا حدا البحر
    w-sibling|👧|Jouer avec mon frère ou ma sœur|نلعب مع خويا ولا ختي
    w-dejeuner|🍲|Déjeuner en famille|نتغدى
    w-ongles|💅|Couper ses ongles et soins|نقطع ضفاري
    w-calme|🛋️|Temps calme|نرتاح
    w-histoire|📖|Lire une histoire|نقرا قصة`,
};
await langue('fr');
// Réponse 27 d'Aziz (23/12/2026) : sans frère ni sœur dans le profil, « خويا ولا ختي » (avant : toujours « ختي »).
for (const r of planning.DEFAULT_ROUTINES()) assert.equal(r.steps.map((x) => [x.id, x.emoji, x.fr, x.ar].join('|')).join('\n'), TEXTES[r.id].replace(/\n +/g, '\n'), `les textes de « ${r.title} » ont changé`);

for (const lang of ['dr', 'fr']) {
  await langue(lang);
  for (const routine of planning.DEFAULT_ROUTINES()) {
    await vider('schedule_logs', 'trials', 'schedule_config');
    const o = await ouvrirJournee(routine.id, lang);
    verifier(o.vue.querySelectorAll('[data-step]').length === routine.steps.length, `${routine.id} : ${routine.steps.length} étapes attendues`);
    for (const step of routine.steps) {
      const ou = `${lang} · ${routine.title} · ${step.fr}`; const ligne = o.ligne(step.id);
      await toucher(ou, ligne.querySelector('.sched-step'), ligne.querySelector('.sched-label').textContent, lang === 'dr' ? step.ar : step.fr, { vkey: `step:${step.id}`, emoji: step.emoji }, lang);
      const gestes = step.sub || [];
      const fenetre = document.body.querySelector('dialog');
      verifier(Boolean(fenetre) === gestes.length > 0, `${ou} : petites étapes ${gestes.length ? 'non ouvertes' : 'ouvertes à tort'}`);
      if (fenetre) {
        const cartes = fenetre.querySelectorAll('.step');
        verifier(cartes.length === gestes.length, `${ou} : ${gestes.length} petites étapes attendues, ${cartes.length} montrées`);
        for (let i = 0; i < cartes.length; i += 1) {
          const [, fr, extra] = gestes[i]; const texte = lang === 'dr' ? extra?.ar || phraseDarija(fr) || STEPS_AR[fr] : fr;
          await toucher(`${ou} · ${i + 1}. ${fr}`, cartes[i], cartes[i].querySelector('.label').textContent, texte, null, lang);
        }
      }
      verifier(await jusque(() => o.ligne(step.id).classList.contains('done')), `${ou} : l'étape faite n'est pas cochée`);
      verifier(!/refuse l'écriture/.test(o.vue.textContent), `${ou} : « Enregistrement impossible » affiché à tort`);
      if (step !== routine.steps.at(-1)) verifier(!(await essais()).some((t) => t.startsWith('W.4')), `${ou} : routine notée finie trop tôt`);
    }
    const fin = lang === 'dr' ? (routine.id === 'soir' ? 'نهارك سالا' : 'كلشي سالا') : (routine.id === 'soir' ? 'ta journée est finie' : 'tout est fait');
    verifier(await jusque(() => ditTout().some((t) => net(t).includes(net(fin)))), `${lang} · ${routine.title} : la fin ne dit pas « ${fin} »`);
    await jusque(async () => (await essais()).some((t) => t.startsWith('W.4'))); await attendre(20);
    verifier((await essais()).filter((t) => t.startsWith('W.4')).length === 1, `${lang} · ${routine.title} : routine finie notée une fois`);
    verifier((await essais()).every((t) => /^(W\.3|W\.4|X\.2) /.test(t)), `${lang} · ${routine.title} : objectif noté à tort (${await essais()})`);
    o.quitter();
  }
  // Les 10 soins et les toilettes, « En vrai » : la première étape est dite à l'ouverture, les autres au passage.
  const pasAPas = hygiene.HYGIENE_ROUTINES.map((r) => [r.title, r.steps, (c) => hygiene.hygieneRoutineView(r.id, c), 0]);
  pasAPas.push(['Toilettes', TOILET_STEPS, autonomie.EXERCISES['X.2'], 2]);
  for (const [titre, etapes, fabrique, onglet] of pasAPas) {
    await vider('trials');
    const o = ouvrir(fabrique, lang);
    if (onglet) { journal.length = 0; o.vue.querySelectorAll('.seg button')[onglet].click(); }
    for (const step of etapes) {
      const ou = `${lang} · ${titre} · ${step.fr}`; const attendu = lang === 'dr' ? step.ar : step.fr;
      const e = await entendu(attendu);
      verifier(e.juste, `${ou} : à l'arrivée sur l'étape, dit « ${e.dit} »`);
      const carte = o.vue.querySelector('.toilet-now');
      await toucher(ou, carte, carte.querySelector('.label').textContent, attendu, { vkey: step.vkey, emoji: step.emoji }, lang);
      speech.stopSpeaking(); await attendre(1); journal.length = 0;
      o.bouton(/C’est fait/).click();
    }
    // 02/01/2027 (partie 2) : aux toilettes, le bouton dit « Recommencer », et la dernière image reste à la place du bravo.
    verifier(Boolean(o.bouton(onglet ? /^↺ Recommencer$/ : /Recommencer la routine/)) && Boolean(o.vue.querySelector('.rating')) && (!onglet || (Boolean(o.vue.querySelector('.toilet-now')) && !o.vue.querySelector('.praise'))), `${lang} · ${titre} : fin sans « Recommencer » ou sans note de l'adulte`);
    o.quitter();
  }
}


// ---------- 2. Voix de la famille, étape remplacée, coches ----------
await langue('dr');
const blob = (nom) => Object.assign(new Blob(['son']), { nom });
const routines = (change) => planning.DEFAULT_ROUTINES().map((r) => ({ ...r, steps: r.steps.map((s) => change(s) || s) }));
const ranger = (liste) => db.putScheduleConfig({ id: 'routines', routines: liste });
{
  await vider('schedule_logs', 'trials', 'schedule_config');
  await ranger(routines((s) => (s.id === 's-devoirs' ? { ...s, audioDr: blob('maman') } : s.id === 's-jouer' ? { ...s, audioDr: new Blob([]) } : null)));
  let o = await ouvrirJournee('soir', 'dr');
  const premier = async (id, n = 1) => { speech.stopSpeaking(); await attendre(1); journal.length = 0; o.ligne(id).querySelector('.sched-step').click(); await jusque(() => journal.length >= n); return journal.slice(0, n).map((x) => x.texte).join(' + '); };
  verifier(await premier('s-devoirs') === 'blob:maman', 'la voix de la famille passe avant le son livré');
  await jusque(() => o.ligne('s-devoirs').classList.contains('done'));
  verifier(net(await premier('s-jouer')) === net('نلعب ونرتب بيتي'), 'un enregistrement vide ne rend pas l’étape muette');
  o.quitter();

  // Double toucher : une coche, un essai. Le rond décoche ; l'image d'une étape faite la redit sans la décocher.
  await vider('schedule_logs', 'trials', 'schedule_config');
  o = await ouvrirJournee('soir', 'dr');
  const rond = (id) => o.ligne(id).querySelector('.sched-check');
  rond('s-devoirs').click(); rond('s-devoirs').click(); await jusque(() => o.ligne('s-devoirs').classList.contains('done')); await attendre(15);
  verifier((await db.getAllScheduleLogs()).length === 1 && o.ligne('s-devoirs').classList.contains('done'), 'deux touchers rapides = une seule coche');
  verifier(net(await premier('s-devoirs')) === net('ندير التمارين') && o.ligne('s-devoirs').classList.contains('done'), 'toucher l’image d’une étape faite la redit');
  rond('s-devoirs').click(); await jusque(() => !o.ligne('s-devoirs').classList.contains('done'));
  verifier((await db.getAllScheduleLogs()).length === 0, 'le rond décoche');
  // Routine finie puis une étape décochée : « routine faite » est enlevée ; refaite, elle est notée une seule fois.
  const w4 = async () => (await essais()).filter((t) => t.startsWith('W.4')).length;
  for (const step of planning.DEFAULT_ROUTINES()[1].steps) { rond(step.id).click(); await jusque(() => o.ligne(step.id).classList.contains('done')); }
  verifier(await jusque(async () => await w4() === 1), 'routine finie : notée');
  rond('s-diner').click(); verifier(await jusque(async () => await w4() === 0), 'étape décochée : « routine faite » enlevée');
  await jusque(() => !o.ligne('s-diner').classList.contains('done')); rond('s-diner').click(); await jusque(() => o.ligne('s-diner').classList.contains('done')); await attendre(15);
  verifier(await w4() === 1, 'routine refaite : notée une seule fois');
  rond('s-devoirs').click(); await jusque(() => !o.ligne('s-devoirs').classList.contains('done'));
  // Mémoire du téléphone pleine : pas de coche, et l'écran le dit.
  refuser = true; rond('s-devoirs').click(); await jusque(() => o.vue.querySelector('[role="status"]')); refuser = false;
  verifier(/refuse l'écriture/.test(o.vue.querySelector('[role="status"]')?.textContent) && !o.ligne('s-devoirs').classList.contains('done'), 'écriture refusée : message, pas de coche');
  o.quitter();

  // Étape remplacée pour toujours : le nom, l'image et la voix sont ceux de la nouvelle activité.
  await vider('schedule_logs', 'trials', 'schedule_config');
  const [emoji, fr, dr, ar, minutes] = STEP_REPLACEMENTS[0];
  await ranger(routines((s) => (s.id === 's-dents' ? jour.remplacerEtape({ ...s, audioDr: blob('ancienne') }, { emoji, fr, dr, ar, minutes }) : null)));
  o = await ouvrirJournee('soir', 'dr');
  const ligne = o.ligne('s-dents');
  await toucher('étape remplacée', ligne.querySelector('.sched-step'), ligne.querySelector('.sched-label').textContent, ar, { vkey: jour.cleActivite(fr), emoji }, 'dr');
  verifier(!document.body.querySelector('dialog'), 'étape remplacée : les petites étapes de l’ancienne ne s’ouvrent pas');
  await jusque(() => o.ligne('s-dents').classList.contains('done')); await attendre(15);
  verifier((await essais()).length === 0, `étape remplacée : l’objectif de l’ancienne n’est pas noté (${await essais()})`);
  const gardee = (await db.getScheduleConfig('routines')).routines[1].steps.find((s) => s.id === 's-dents');
  verifier(gardee.avant?.[0]?.audioDr?.nom === 'ancienne', 'la voix enregistrée pour l’ancienne activité est gardée');
  o.quitter();
}
// Mots d'Aziz (23/12/2026, 23:42) : une routine déjà rangée dans le téléphone prend les nouveaux mots, écrits et dits. Les autres étapes ne bougent pas.
for (const [avant, apres, latin] of [['ندير الواجبات', 'ندير التمارين', 'Ndir ttamarin'], ['ناكل شي حاجة', 'ناكل الڭوتي', 'Nakoul l-gouté'], ['نعيطو فالتيليفون', 'نعيطو بالفيديو', 'N3ayto b l-vidéo'], ['نتعشى', 'نتعشى', 'x']]) {
  const relue = planning.motAJour({ id: 'x', fr: 'x', dr: 'x', ar: avant }); verifier(relue.ar === apres && relue.dr === latin && relue.id === 'x', `routine rangée : « ${avant} » relue « ${relue.ar} »`);
}
for (const [emoji, fr, dr, ar] of STEP_REPLACEMENTS) verifier(net(langues.texteEtape({ emoji, fr, dr, ar }, 'dr')) === net(ar), `remplacement « ${fr} » : bouton et voix identiques`);

// ---------- 3. Règles sans écran ----------
{
  await langue('fr'); // « Jouer avec mon frère ou ma sœur » : le nom vient de la langue en cours (A13-37, à décider)
  const R = planning.DEFAULT_ROUTINES(); const a = (h) => new Date(2026, 11, 23, h, 30);
  const vue = (prefs, h) => jour.routineDuMoment(prefs, R, a(h));
  assert.deepEqual([3, 8, 11, 12, 15, 19, 23].map((h) => vue({}, h)), ['matin', 'matin', 'matin', 'soir', 'soir', 'soir', 'soir'], 'Matin jusqu’à midi, puis Soir');
  const choix = { routineId: 'soir', routineMoment: jour.momentDuJour(a(8)) };
  assert.deepEqual([vue(choix, 9), vue({ ...choix, routineId: 'matin' }, 19)], ['soir', 'soir'], 'le choix de l’adulte vaut pour ce moment-là');
  assert.deepEqual([vue({ routineId: 'ecole' }, 9), vue({ routineId: 'weekend' }, 19)], ['ecole', 'weekend'], 'École et Week-end restent jusqu’au changement');

  const lu = jour.avecDefauts([{ id: 'soir', steps: [{ id: 's-dents', goalId: 'W.3' }, { id: 's-dents', goalId: 'W.3', sub: [] }, { id: 's-dents', goalId: 'W.3', sub: null }, { id: 's-douche', goalId: 'W.4' }] }], R)[0].steps;
  assert.deepEqual(lu.map((s) => [s.goalId, s.sub?.length ?? null]), [['W.3', 17], ['W.3', 0], [null, null], [null, R[1].steps[2].sub.length]], 'petites étapes et objectifs relus');

  const dents = { ...R[1].steps[4], audioFr: blob('fr'), audios: { es: blob('es') } };
  const parc = jour.remplacerEtape(dents, { emoji: '🌳', fr: 'Parc', dr: '', ar: '', minutes: 20 });
  assert.deepEqual([parc.audioFr, parc.audios, parc.sub, parc.goalId, parc.photo], [null, {}, null, null, 'step:act-parc'], 'la nouvelle activité n’hérite de rien');
  const retour = jour.remplacerEtape(parc, { emoji: '🪥', fr: dents.fr, dr: '', ar: '', minutes: 5 });
  assert.deepEqual([retour.audioFr.nom, retour.audios.es.nom, retour.ar], ['fr', 'es', dents.ar], 'l’ancienne activité remise retrouve ses voix');
  const remis = jour.remettreOrigine([parc, { id: 'perso', fr: 'À nous', audioDr: blob('nous') }], R[1].steps);
  assert.equal(remis.length, R[1].steps.length + 1);
  assert.deepEqual([remis[4].fr, remis[4].audioFr.nom, remis.at(-1).hidden, remis.at(-1).audioDr.nom], [dents.fr, 'fr', true, 'nous'], 'tableau d’origine : aucune voix ni étape perdue');

  const surprise = (id, at) => ({ routineId: 'soir', at, step: { id } });
  assert.deepEqual(jour.lireImprevus({ day: 'j', ...surprise('a', 0) }, 'j').map((x) => x.step.id), ['a'], 'ancien format relu');
  assert.deepEqual(jour.lireImprevus({ day: 'hier', list: [surprise('a', 0)] }, 'j'), []);
  assert.deepEqual(jour.avecImprevus([{ id: 1 }, { id: 2 }], [surprise('a', 1), surprise('b', 9)], 'soir').map((s) => s.id), [1, 'a', 2, 'b'], 'deux imprévus le même jour');
  assert.equal(jour.premierSigne(' 👩‍🍳🎂'), '👩‍🍳');

  // Traductions : chaque étape, petite étape, activité et soin existe dans les 8 langues, et en arabe classique.
  const steps = R.flatMap((r) => r.steps); const petites = steps.flatMap((s) => (s.sub || []).map(([, f]) => f));
  const textes = new Set([...steps.map((s) => s.fr), ...petites, ...STEP_REPLACEMENTS.map((x) => x[1]), ...planning.COPING_CHOICES.map((x) => x[1]), ...hygiene.HYGIENE_ROUTINES.flatMap((r) => r.steps.map((s) => s.fr)), ...TOILET_STEPS.map((s) => s.fr)]);
  for (const fr of textes) {
    for (const l of langues.LANGUES_JOURNEE) { const t = soins.soinDans(fr, l); verifier(t && t !== fr && !/[\u0600-\u06FF]/.test(t), `pas de traduction ${l} : ${fr}`); }
    verifier(!/[A-Za-zÀ-ÿ]{2}/.test(arabicText(fr, 'ar')), `pas d’arabe : ${fr}`);
  }
  for (const phrases of Object.values(soins.PHRASES_SOINS)) verifier(langues.LANGUES_JOURNEE.every((l) => phrases[l]), 'phrase de soin sans traduction');
  for (const min of [3, 5, 8, 10]) verifier(new RegExp(`${min} دقائق`).test(arabicText(`L’enfant est-il resté assis et attentif ${min} minutes ?`, 'ar')), `question du regroupement en arabe : ${min} min`);
}

// Cocher la journée n'est pas jouer : le niveau du jeu ne monte pas. Le même nombre d'essais de jeu, lui, le fait monter.
{
  await vider('trials'); await loadLevels();
  const depart = levelOf('W.3').currentLevel;
  for (let i = 0; i < 20; i += 1) await recordTrial('W.3', 'plus', { item: `jour-${i}`, meta: { source: 'planning' } });
  verifier(levelOf('W.3').currentLevel === depart, 'les coches de « Ma journée » ne font pas monter le niveau');
  for (let i = 0; i < 20; i += 1) await recordTrial('W.3', 'plus', { item: `jeu-${i}` });
  verifier(levelOf('W.3').currentLevel > depart, 'les essais du jeu font toujours monter le niveau');
}
// La carte « Maintenant » de l'accueil lit la même journée que l'écran.
{
  await vider('schedule_logs', 'schedule_config');
  await db.putScheduleConfig({ id: 'prefs', routineId: 'ecole' });
  await db.putScheduleConfig({ id: 'day_overrides', day: dayKey(), map: { ecole: { 'e-lever': { skipToday: true } } } });
  const j = await planning.loadToday();
  verifier(j.routine.id === 'ecole' && j.steps[0].id === 'e-toilettes' && j.doneIds.size === 0, 'loadToday suit la routine et les annulations du jour');
}

// ---------- 4. Soins, repas, toilettes, jeux sociaux ----------
await langue('fr');
{
  // Sortie de l'écran : plus rien n'est dit, plus rien n'est noté.
  for (const [id, m, geste, ms] of [['L.1', social, /▶/, 300], ['Y.3', autonomie, /1 - 2 - 3/, 200], ['N.2', social, /4 s/, 250], ['W.3', autonomie, /Lancer le minuteur/, 60]]) {
    await vider('trials');
    const o = ouvrir(m.EXERCISES[id], 'fr');
    o.bouton(geste).click();
    await attendre(5); verifier(o.quitter() > 0, `${id} : rien n’est arrêté à la sortie`); journal.length = 0; await attendre(ms);
    verifier(journal.length === 0 && (await essais()).length === 0, `${id} : après la sortie, dit « ${ditTout()} », note « ${await essais()} »`);
  }
  { // « Dire bonjour » touché deux fois, puis l'enfant répond : une réussite, et pas d'échec 5 secondes après.
    await vider('trials'); const o = ouvrir(social.EXERCISES['L.1'], 'fr'); o.bouton(/▶/).click(); await attendre(10); o.bouton(/▶/).click(); await attendre(10);
    o.vue.querySelector('.social-card').click(); await attendre(300);
    verifier(/^L\.1 plus \w+$/.test((await essais()).join()), `L.1 : deux départs puis une réponse, noté « ${await essais()} »`); o.quitter();
  }
  for (const [id, m] of [['V.1', autonomie], ['V.2', autonomie], ['V.3', autonomie], ['M.1', social]]) { const o = ouvrir(m.EXERCISES[id], 'fr'); verifier(o.quitter() > 0, `${id} : le sablier n’est pas arrêté à la sortie`); }

  // Dents : la droite de l'enfant du même côté en haut et en bas ; ⏹ éteint tout.
  let o = ouvrir(autonomie.EXERCISES['W.3'], 'fr');
  const bouche = o.vue.querySelector('.mouth');
  assert.deepEqual([bouche.children.map((z) => z.textContent), bouche.getAttribute('dir')], [['En haut à droite', 'En haut à gauche', 'En bas à droite', 'En bas à gauche'], 'ltr']);
  o.bouton(/Lancer le minuteur/).click(); await attendre(3);
  verifier(bouche.querySelectorAll('.lit').length === 1, 'minuteur des dents : une zone allumée');
  o.bouton(/^⏹$/).click(); verifier(!bouche.querySelector('.lit') && !o.vue.querySelector('.timer-clock').textContent, 'minuteur des dents : ⏹ éteint la zone et l’heure');
  o.quitter();

  // Verre renversé : le verre se remplit, puis se vide de nouveau. 31/12/2026 : boire ne gagne plus rien (avant, ce contrôle attendait un jeton).
  o = ouvrir(autonomie.EXERCISES['V.3'], 'fr');
  const verre = o.vue.querySelector('.glass'); verre.click(); verre.click(); o.bouton(/Renversé/).click(); const eau = () => o.vue.querySelector('.water').style.height;
  verifier(eau() === '100%', 'verre renversé : il se remplit'); for (let i = 0; i < 5; i += 1) verre.click();
  verifier(eau() === '0%', 'cinq gorgées après : il est vide'); verifier(!/🏅|⭐/u.test(o.vue.textContent) && !o.vue.querySelector('.token-board'), 'verre fini : ni jeton ni étoile'); o.quitter();

  // Une observation : un toucher = une note ; « Annuler » l'enlève. 01/01/2027 : les boutons des toilettes se trouvent par leur texte (ils n'ont plus d'étoile).
  // 02/01/2027 (partie 2) : ce sont des notes de l'adulte. Cadenas fermé, le même toucher n'écrit rien ; le reste se vérifie cadenas ouvert, comme avant.
  for (const [id, m, re] of [['L.2', social, /🌟/], ['X.1', autonomie, /Demande spontanée/]]) { await vider('trials'); o = ouvrir(m.EXERCISES[id], 'fr'); o.bouton(re).click(); await attendre(15); verifier((await essais()).length === 0 && !o.bouton(/^Annuler$/), `${id} : cadenas fermé, rien ne s’écrit`); o.quitter(); }
  document.body.classList.add('parent');
  for (const [id, m, re, n] of [['L.2', social, /🌟/, 1], ['P.1', social, /Confirmer/, 1], ['X.1', autonomie, /Demande spontanée/, 1], ['X.3', autonomie, /Demande spontanée/, 2]]) {
    await vider('trials'); document.body.className = /^X/.test(id) ? 'parent' : ''; o = ouvrir(m.EXERCISES[id], 'fr'); // X.1 et X.3 : cadenas ouvert (partie 2, 01/01/2027)
    const b = o.bouton(re); b.click(); b.click(); await jusque(() => o.bouton(/^Annuler$/)); b.click(); await attendre(10);
    verifier((await essais()).length === n, `${id} : deux touchers, ${n} note(s) attendue(s), ${(await essais()).length} écrite(s)`);
    o.bouton(/^Annuler$/).click(); await attendre(15);
    verifier((await essais()).length === 0, `${id} : « Annuler » enlève la note`); o.quitter(); document.body.className = '';
  }
  await vider('trials'); refuser = true; o = ouvrir(social.EXERCISES['L.2'], 'fr'); o.bouton(/🌟/).click(); await jusque(() => /refuse/.test(o.vue.textContent)); refuser = false;
  verifier(/refuse l'écriture/.test(o.vue.textContent), 'observation non enregistrée : l’écran le dit'); o.quitter();
  document.body.classList.remove('parent');

  // Rappel des toilettes : la liste montre le rappel en cours. Suite finie : l'enfant peut rejouer.
  await autonomie.toiletReminder.start(120); o = ouvrir(autonomie.EXERCISES['X.3'], 'fr');
  verifier(await jusque(() => o.vue.querySelector('select').value === '120'), 'rappel de 2 h : la liste montre 2 h'); o.quitter();
  o = ouvrir(social.EXERCISES['K.1'], 'fr'); o.vue.querySelectorAll('.step').forEach((c) => c.click()); o.bouton(/🔄 Rejouer/)?.click();
  verifier(o.vue.querySelectorAll('.step.done').length === 0 && !o.bouton(/🔄 Rejouer/), 'suite finie : « Rejouer » la remet au début'); o.quitter();

  // Toilettes, « Étape suivante ? » : la réponse est notée pour X.2.
  await vider('trials'); o = ouvrir(autonomie.EXERCISES['X.2'], 'fr'); o.vue.querySelectorAll('.seg button')[1].click();
  await attendre(20); for (const c of o.vue.querySelectorAll('.choice')) { c.click(); await attendre(5); } await attendre(60);
  verifier((await essais()).some((t) => /^X\.2 \w+ next-/.test(t)), 'toilettes : la réponse est notée'); o.quitter();

  // Ongles : les étoiles de la première main restent à la deuxième ; les pieds ont les leurs.
  o = ouvrir((c) => hygiene.hygieneRoutineView('ongles', c), 'fr'); const ongles = () => o.vue.querySelectorAll('.card-box .order-slot');
  while (!ongles().length) o.bouton(/C’est fait/).click();
  for (let i = 0; i < 5; i += 1) ongles()[i].click(); o.bouton(/C’est fait/).click();
  verifier(ongles().filter((b) => b.classList.contains('on')).length === 5, 'ongles : 5 étoiles gardées à la deuxième main'); o.bouton(/C’est fait/).click();
  verifier(/🦶/.test(ongles()[0]?.textContent), 'ongles : les pieds montrent des pieds'); o.quitter();
}
for (const f of ['schedule-day', 'schedule-editor', 'schedule-changements', 'schedule-langues', 'hygiene-langues']) assert.equal(fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').split(`./modules/${f}.js`).length, 2, `sw.js garde ${f}.js une fois`);

verifier(rejets.length === 0, `erreurs non attrapées : ${rejets.map((e) => e?.stack || e).slice(0, 3).join(' | ')}`);
if (erreurs.length) { console.error(`❌ Lot AL A13 : ${erreurs.length} erreur(s) sur ${controles} contrôles\n- ${erreurs.slice(0, 40).join('\n- ')}`); process.exit(1); }
console.log(`✅ Lot AL A13 : chaque étape dit son propre texte (4 routines, 10 soins, toilettes ; darija et français) ; ${controles} contrôles.`);
process.exit(0);
