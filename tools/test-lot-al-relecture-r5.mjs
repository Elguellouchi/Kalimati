#!/usr/bin/env node
// test-lot-al-relecture-r5.mjs — Lot AL, relecture R5 : ce que la relecture des feuilles de style, des traductions et des anciens essais a trouvé.
// Sans navigateur : une page imitée, juste assez pour construire le tableau P.3, et une mesure prudente de sa largeur.
// La vraie mesure est faite par un vrai navigateur (tools/e2e/lot3-lexique.spec.mjs, essai 8).
// Usage : node tools/test-lot-al-relecture-r5.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
const ok = (text) => console.log(`✅ ${text}`);

// ---------- Page imitée ----------
class Noeud {
  constructor(nom) { this.nom = nom; this.enfants = []; this.className = ''; this.style = { setProperty() {} }; this.dataset = {}; }
  append(...liste) { this.enfants.push(...liste.flat(9).filter((n) => n !== null && n !== undefined && n !== false)); }
  appendChild(n) { this.append(n); return n; }
  setAttribute(k, v) { if (k === 'class') this.className = v; else this[k] = v; }
  addEventListener() {}
  get textContent() { return this.enfants.map((n) => (n instanceof Noeud ? n.textContent : String(n?.texte ?? n))).join(''); }
}
const def = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true });
for (const nom of ['Node', 'Element', 'HTMLElement', 'DocumentFragment', 'Document']) def(nom, Noeud);
def('window', globalThis);
def('document', { createElement: (nom) => new Noeud(nom), createTextNode: (texte) => ({ texte }), addEventListener() {}, documentElement: new Noeud('html'), body: new Noeud('body'), querySelector: () => null });
def('navigator', { userAgent: 'essai', onLine: false });
def('localStorage', { getItem: () => null, setItem() {}, removeItem() {} });
def('matchMedia', () => ({ matches: false, addEventListener() {} }));
def('addEventListener', () => {});

const css = read('style.css').replace(/\/\*[\s\S]*?\*\//g, '');

// ---------- R5-01 : l'écran Progrès ne dépasse plus à droite ----------
{
  const { matrixTable } = await import('../modules/ex-social.js');
  const chercher = (n, nom) => (n instanceof Noeud ? [...(n.nom === nom ? [n] : []), ...n.enfants.flatMap((e) => chercher(e, nom))] : []);
  const essai = (intervenant) => ({ goalId: 'A.1', result: 'plus', intervenant, environment: 'home', day: '2026-12-23' });
  for (const [quoi, essais, colonnes] of [['famille neuve', [], 5], ['une note « santé »', [essai('parents'), essai('doctor')], 6]]) {
    const boite = matrixTable(essais);
    assert.equal(boite.className, 'matrix-scroll', `${quoi} : le tableau est dans une boîte qui défile seule`);
    const [table, ...autres] = chercher(boite, 'table');
    assert.equal(autres.length, 0);
    assert.equal(table.className, 'matrix');
    const lignes = chercher(table, 'tr').map((tr) => tr.enfants.map((c) => c.textContent));
    assert.ok(lignes.every((l) => l.length === colonnes), `${quoi} : ${colonnes} cases par ligne`);
    // Largeur la plus petite possible : le mot le plus long de chaque colonne (0,53 du corps par lettre ; les fichiers de police
    // livrés donnent 0,52 en gras), plus les bords. Place disponible sur un iPhone de 390 px : 344 px.
    const [corps, bord] = [Number(/@media \(max-width: 480px\) \{ \.matrix \{ font-size: (\d+)px; \}/.exec(css)?.[1]), Number(/\.matrix th, \.matrix td \{ padding: 6px (\d+)px; \} \}/.exec(css)?.[1])];
    assert.ok(corps >= 12, 'le texte reste lisible');
    const largeur = lignes[0].map((_, i) => Math.max(...lignes.flatMap((l) => l[i].split(/\s+/)).map((mot) => [...mot].length))).reduce((s, n) => s + n * corps * 0.53 + 2 * bord, 0);
    if (colonnes === 5) assert.ok(largeur <= 344, `${quoi} : ${Math.round(largeur)} px pour 344`);
  }
  assert.match(css, /\.matrix-scroll \{ overflow-x: auto; \}/);
  assert.match(css, /\.dash-row > \.goal-title \{ min-width: 0; overflow-wrap: anywhere; \}/, 'un mot long se coupe au lieu de pousser la pastille');
  ok('R5-01, R5-02 — tableau « Lieu × intervenant » : tient sur 390 px, et défile seul quand il est plus large');
}

// ---------- R5-03 : le nom de l'application en arabe, une seule écriture ----------
{
  const lire = (dir) => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? lire(`${dir}/${e.name}`) : /\.(js|html|json)$/.test(e.name) ? [`${dir}/${e.name}`] : []));
  const fautes = [...lire('modules'), ...lire('decouvrir'), ...lire('locales'), 'app.js', 'speech.js', 'index.html', 'manifest.webmanifest'].filter((rel) => /ك[ا]?ل?ا?ليماتي/.test(read(rel)));
  assert.deepEqual(fautes, [], 'le nom est « كلماتي » partout');
  ok('R5-03 — « كلماتي » partout : plus de « كليماتي » ni de « كاليماتي »');
}

// ---------- R5-04 : un essai du navigateur avait perdu son compte exact ----------
{
  const spec = read('tools/e2e/lot3-lexique.spec.mjs');
  const premier = spec.slice(spec.indexOf("test('1 —"), spec.indexOf("test('2 —"));
  const enfant = premier.slice(premier.indexOf("locator('#lock')"));
  assert.match(enfant, /button\.card\[data-card-id\]'\)\)\.toHaveCount\(4\)/, 'le nombre de cartes posées chez l’enfant est vérifié');
  // La règle elle-même : seule une carte jamais relue, plus bas que la dernière carte montrée, n'est pas posée ; jamais une carte masquée.
  assert.match(read('modules/views.js'), /if \(!state\.parent && !card\.hidden && !visibleFor\(card\) && Number\(card\.gridRow\) > lastRow\) continue;/);
  ok('R5-04 — essai du lexique : le compte exact des cartes de l’enfant est revenu');
}
