#!/usr/bin/env node
// test-page-partagee.mjs — 11.19 (retour d'une orthophoniste, 30/12/2026) : la page d'un professionnel, partagée en fichier depuis l'application.
// Avant : en arabe et en darija, le fichier se lisait de gauche à droite, avec de la darija au milieu de l'arabe de l'école, et un titre en français.
// La vraie feuille est faite puis partagée par la vraie fonction ; le faux téléphone garde le fichier. Un enfant inventé. Node seul, sans dépendance.
// La vraie page ouverte dans un vrai navigateur est essayée dans tools/e2e/page-partagee.spec.mjs.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { lire } from './page-factice.mjs';

const mod = (p) => import(new URL(`../modules/${p}`, import.meta.url));
// ---------- Ce qui manque à la page factice : prévenir quand un morceau arrive, recopier une feuille, l'écrire en texte ----------
const veilleurs = new Set();
globalThis.MutationObserver = class { constructor(f) { this.f = f; } observe() { veilleurs.add(this); } disconnect() { veilleurs.delete(this); } };
const E = document.createElement('i').constructor; const T = document.createTextNode('').constructor;
const ajouter = document.body.append.bind(document.body);
document.body.append = (...l) => { ajouter(...l); for (const v of [...veilleurs]) v.f(l.filter((n) => n?.nodeType === 1).map((n) => ({ type: 'childList', addedNodes: [n] }))); };
const echappe = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
T.prototype.cloneNode = function cloneNode() { return document.createTextNode(this.nodeValue); };
E.prototype.cloneNode = function cloneNode() { const n = document.createElement(this.tagName.toLowerCase()); n.className = this.className; Object.entries(this.attrs).forEach(([k, v]) => n.setAttribute(k, v)); n.append(...this.childNodes.map((c) => c.cloneNode())); return n; };
Object.defineProperty(E.prototype, 'outerHTML', { get() { const t = this.tagName.toLowerCase(); return `<${t}${this.className ? ` class="${this.className}"` : ''}${Object.entries(this.attrs).map(([k, v]) => ` ${k}="${echappe(v)}"`).join('')}>${this.childNodes.map((c) => (c.nodeType === 3 ? echappe(c.nodeValue) : c.outerHTML)).join('')}</${t}>`; } });

const envois = [];
globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', isPluginAvailable: () => true,
  nativePromise: async (nom, action, options) => { envois.push({ action, ...options }); return action === 'writeFile' ? { uri: `file:///cache/${options.path}` } : {}; } };
if (!globalThis.FileReader) globalThis.FileReader = class { readAsDataURL(b) { b.arrayBuffer().then((a) => { this.result = `data:text/html;base64,${Buffer.from(a).toString('base64')}`; this.onload?.({ target: this }); this.onloadend?.({ target: this }); }); } };

const { setDarijaScript, htmlDirFor, htmlLangFor } = await mod('languages.js'); const { setActiveLang } = await mod('section-i18n.js'); const ecran = await mod('ecran-arabe.js');
const { toArabic } = await mod('texte-arabe.js'); const { imprimerEspace } = await mod('cabinet-feuille.js'); const { h } = await mod('util.js'); const { msg } = await mod('messages-adultes.js');
const langue = async (l, ecriture = 'arabe') => { setDarijaScript(ecriture); setActiveLang(l); document.documentElement.dir = htmlDirFor(l); document.documentElement.lang = htmlLangFor(l); await ecran.syncArabicScreen(l); };

const detail = { journal: true, maintenant: { enfant: 180, jours: 4, mots: 83, adulte: 0 }, avant: { enfant: 0, jours: 0, mots: 0, adulte: 0 }, compare: false, sansRelecture: true, langue: 'dr', plan: null,
  mots: { nouveaux: null, top: [], famille: 0 }, types: { noun: 40, verb: 9 }, phrases: { n: 42, moyenne: 2.5, max: 5 }, semaines: [], mesures: [],
  fonctions: { demande: { enfant: 27, adulte: 0 }, refus: { enfant: 1, adulte: 0 }, question: { enfant: 5, adulte: 0 }, social: { enfant: 11, adulte: 0 } },
  situations: { mand: { seul: 3, aide: 2 } }, sons: [{ son: 'b', place: 'debut', exact: 3, approx: 1, prompt: 0, fail: 1 }] };
const card = { day: '2026-12-29', ageBand: '4-6 ans', ortho: { detail }, abc: { detail: null }, brief: null };
const partager = async () => {
  envois.length = 0; imprimerEspace('ortho', { code: 'KALI-7Q4M', pro: null }, card);
  for (const fin = Date.now() + 4000; Date.now() < fin && !envois.some((x) => x.action === 'share');) await new Promise((r) => { setTimeout(r, 20); });
  const [fichier, envoi] = [envois.find((x) => x.action === 'writeFile'), envois.find((x) => x.action === 'share')]; assert.ok(fichier && envoi, 'la feuille est partagée');
  const page = Buffer.from(fichier.data, 'base64').toString('utf8');
  return { page, tete: page.slice(0, page.indexOf('<style>')), corps: page.slice(page.indexOf('<body>')).replace(/<[^>]+>/g, '¦').replace(/¦+/g, '¦'), titre: envoi.title };
};
const DARIJA = /درّي|ديال|كايناش|مازال|خاص |بلا مساعدة|فالأول|هاد |اللي /;
let n = 0; const ok = (t) => { n += 1; console.log(`✅ ${t}`); };

for (const [l, ecriture] of [['dr', 'arabe'], ['ar', 'arabe']]) {
  await langue(l, ecriture); const f = await partager();
  assert.match(f.tete, /<html lang="ar[^"]*" dir="rtl">/); assert.doesNotMatch(f.corps, DARIJA, `darija au milieu de l’arabe : ${DARIJA.exec(f.corps)?.[0]}`);
  assert.doesNotMatch(f.corps.replace(/KALI-7Q4M|Kalimati/g, ''), /[A-Za-zÀ-ÿ]{3}/, 'pas de français');
  assert.equal(f.titre, 'فضاء أخصائي النطق · KALI-7Q4M'); assert.ok(f.tete.includes(`<title>${f.titre}</title>`));
  for (const mot of ['رسائل الطفل', 'لا توجد مقارنة بعد', 'بدون مساعدة', 'في البداية', '180', '2,5']) assert.ok(f.corps.includes(mot), `« ${mot} » est dans la feuille`);
  ok(`${l === 'dr' ? 'Darija' : 'Arabe'} : le fichier se lit de droite à gauche, tout en arabe de l’école, avec un titre en arabe`);
}
await langue('fr'); { const f = await partager(); assert.match(f.tete, /dir="ltr">/); assert.equal(f.titre, 'Espace orthophoniste · KALI-7Q4M'); assert.ok(f.corps.includes('Messages de l’enfant')); assert.doesNotMatch(f.corps, /[\u0600-\u06FF]/); }
ok('Français : de gauche à droite, rien ne change');
await langue('dr', 'latin'); { const f = await partager(); assert.match(f.tete, /dir="ltr">/); assert.doesNotMatch(f.corps, /[\u0600-\u06FF]/); }
ok('Darija en lettres latines : de gauche à droite, comme l’écran');

// À l'écran aussi : la page du professionnel n'a qu'un arabe ; les mots de l'enfant gardent sa langue ; le reste de l'application aussi.
await langue('dr'); {
  const pro = h('div', { 'data-arabe': 'ecole' }, h('p', {}, 'Enfant'), h('ul', { 'data-arabe': 'enfant' }, h('li', { title: 'Enfant' }, 'Enfant')), h('b', { title: 'Enfant' })); const famille = h('p', {}, 'Enfant');
  document.body.append(pro, famille); const dr = toArabic('Enfant', 'dr'); const ar = toArabic('Enfant', 'ar'); assert.notEqual(dr, ar);
  assert.equal(pro.querySelector('p').textContent, ar); assert.equal(pro.querySelector('b').getAttribute('title'), ar); assert.equal(pro.querySelector('li').textContent, dr); assert.equal(famille.textContent, dr);
  assert.equal(ecran.arabicTextDans(pro, 'Enfant'), ar); assert.equal(ecran.arabicTextDans(famille, 'Enfant'), dr); assert.equal(ecran.arabicText('Enfant'), dr);
  // Un message écrit dans chaque langue suit la page où il est posé, et la recherche trouve un objectif par le titre que cette page montre.
  assert.equal(ecran.langueDans(pro), 'ar'); assert.equal(ecran.langueDans(famille), 'dr'); for (const cle of ['importer_aide', 'marche_enlever']) assert.notEqual(msg(cle, {}, ecran.langueDans(pro)), msg(cle), cle);
  assert.match(lire('modules/cabinet.js'), /goalTitles = [^\n]*arabicTextDans\(root, goal\.title\)/); assert.match(lire('modules/cabinet.js'), /msg\('importer_aide', \{\}, langueDans\(root\)\)/); assert.match(lire('modules/cabinet-echelle.js'), /msg\('marche_enlever', \{\}, langueDans\(etat\)\)/);
  await langue('dr', 'latin'); assert.equal(ecran.langueDans(pro), 'dr', 'en lettres latines, la page garde ses lettres'); await langue('dr');
  await langue('fr'); assert.equal(pro.querySelector('p').textContent, 'Enfant', 'le français revient'); pro.remove(); famille.remove();
}
ok('L’écran du professionnel a un seul arabe ; les mots de l’enfant et l’écran de la famille gardent la darija');

// Toute page faite pour être envoyée porte son sens de lecture, et chaque feuille d'un professionnel est marquée.
for (const f of fs.readdirSync(new URL('../modules/', import.meta.url)).filter((x) => x.endsWith('.js'))) for (const [page] of lire(`modules/${f}`).matchAll(/<!doctype html>[^`]*/g)) assert.match(page, /<html lang="[^>]*dir="/, `${f} : une page envoyée sans « dir »`);
for (const [f, combien] of [['cabinet.js', 2], ['cabinet-feuille.js', 1], ['ortho-report.js', 1], ['atec.js', 1], ['dashboard.js', 1]]) assert.equal([...lire(`modules/${f}`).matchAll(/'data-arabe': 'ecole'/g)].length, combien, f);
ok('Aucune page envoyée n’oublie son sens de lecture');
console.log(`\nPage partagée : ${n} essais bons.`); process.exit(0);
