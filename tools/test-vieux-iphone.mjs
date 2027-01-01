// test-vieux-iphone.mjs — l'application s'ouvre sur un vieil iPhone, et rien ne peut l'en empêcher à nouveau sans que ce contrôle le voie.
// « Regarder derrière » (iOS 16.4) était écrit une fois depuis la 11.01 (morceaux-darija.js, lu par speech.js), quatre fois dans la 11.21 : fichiers
// illisibles, donc page vide sur tout iPhone plus ancien. Et sous iOS 15.0 à 15.3, une fonction absente arrêtait catalog.js en plein chargement.
//   1. le lecteur de code (tools/vieux-iphone.mjs) voit les fautes écrites exprès, et ne se laisse pas tromper par un commentaire ou un texte ;
//   2. tout le code servi se lit depuis iOS 14.0, et « regarder derrière » n'est écrit nulle part : ni motif, ni texte, ni page, ni table ;
//   3. aucune fonction plus récente qu'iOS 15.0, sauf celles comptées ici ; les fichiers lus avant modules/vieux-iphone.js n'ont pas droit à .at() ;
//   4. les styles, et les styles et sélecteurs écrits dans le code ;
//   5. les écritures refaites rendent la même chose que les anciennes, sur tous les textes de l'application et sur des phrases au hasard ;
//   6. la vraie application s'ouvre quand le téléphone n'a pas les fonctions arrivées après iOS 15.0.
// Ce qu'il ne voit pas :
//   a. « regarder derrière » reçu en route (réseau, réglage, texte tapé), ou réuni en route à partir de bouts qui ne disent rien seuls : bouts rendus par une
//      fonction, ajoutés un à un à une liste (.push), pris dans une liste par « const [a, b] = », venus d'un autre fichier, perdus dans une liste de plus de
//      400 morceaux, ou codés autrement qu'en « \x3c », en numéro de signe, en base64 ou en « %3C » ;
//   b. les autres formes récentes (drapeau v, groupe (?i:…), deux groupes du même nom, alphabet hors de la liste ALPHABETS) dans un texte qui n'est pas
//      donné directement à RegExp, match, matchAll ou search : « const R = RegExp; new R('a', 'v') » ;
//   c. une fonction récente écrite x['toSorted'](), ou sortie de son objet (const { groupBy } = Object), sauf .at et hasOwn dans les fichiers lus avant
//      modules/vieux-iphone.js ; une fonction qui n'est pas dans la liste FONCTIONS ; et .at() sur un tableau d'octets, que modules/vieux-iphone.js ne comble pas.
//      Dans un fichier connu (CONNUS), seul le nombre d'appels est compté : un appel remplacé par un autre, ou qui perd sa protection, ne se voit pas ;
//   d. du code écrit dans un texte (eval) : la règle de sécurité de la page l'interdit déjà ; un <script> ajouté autrement que par createElement('script') ;
//   e. l'attribut popover, les sélecteurs, les fonctions CSS et les propriétés de confort (text-wrap, overflow: clip…) que le lecteur de styles ne connaît pas ;
//      dans le code, un sélecteur ou un style dont les bouts ne se réunissent pas (comme en a) ou qui a un « } » de trop, et une valeur posée seule
//      (el.style.height = '100dvh') ;
//   f. ce que fait un vrai Safari : essais de navigateur sur GitHub.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BALISE_LEGERE } from './paquets.mjs';
import { DIRS, FILES, isPublished } from './site-files.mjs';
import { FONCTIONS, PLANCHER_FONCTIONS, PLANCHER_LANGAGE, PLANCHER_STYLE, comblesUtilises, fonctionsRecentes, formesDuCode, formesDuMotif, formesDuStyle, lireJs, lirePage, lusSansFilet, nomsDuFichier, signesInterdits, stylesDuCode } from './vieux-iphone.mjs';

const MOI = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(MOI), '..');
const lire = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const M = (f) => import(new URL(`../${f}`, import.meta.url));
const ok = (t) => console.log(`✅ ${t}`);

// ---------- Le programme fils : ouvrir la vraie application sur un téléphone resté à iOS 15.0 ----------
if (process.argv[2] === 'ouvrir') {
  const [, , , lang, darijaScript, telephone] = process.argv; // telephone : « vieux », ou « neuf » pour comparer les écrans
  const vrais = { liste: Array.prototype.at, mot: String.prototype.at, a: Object.hasOwn };
  // Le même jour, la même heure et le même hasard pour les deux téléphones : seules les fonctions changent.
  const VraieDate = Date; const ecart = new VraieDate(2026, 11, 31, 10, 0, 5).getTime() - VraieDate.now();
  globalThis.Date = class extends VraieDate { constructor(...a) { if (a.length) super(...a); else super(VraieDate.now() + ecart); } static now() { return VraieDate.now() + ecart; } };
  let tirage = 1; Math.random = () => { tirage = (tirage * 48271) % 2147483647; return tirage / 2147483647; };
  const iterateur = Object.getPrototypeOf(Object.getPrototypeOf([][Symbol.iterator]()));
  const connus = { Object, Array, String, Promise, Set, Map, Intl, URL, AbortSignal, Atomics, Response, RegExp, Uint8Array };
  const partout = [Array.prototype, String.prototype, Set.prototype, Object.getPrototypeOf(Uint8Array.prototype), Uint8Array.prototype, crypto.constructor.prototype, AbortSignal.prototype, iterateur];
  let enleves = 0;
  const enlever = (objet, nom) => { if (telephone === 'neuf' || !vrais.a(objet, nom)) return; enleves += 1; delete objet[nom]; };
  const noms = FONCTIONS.filter(([depuis]) => depuis > PLANCHER_FONCTIONS).flatMap(([, liste]) => liste.split(' '));
  for (const nom of noms) {
    const [objet, champ] = nom.split('.');
    if (champ === undefined) enlever(globalThis, objet); else if (objet) enlever(connus[objet], champ); else for (const o of partout) enlever(o, champ);
  }
  for (const nom of Object.getOwnPropertyNames(iterateur)) if (nom !== 'constructor') enlever(iterateur, nom); // « map.values().filter(…) » : iOS 18.4
  enlever(Object, 'hasOwn');
  // Un motif fabriqué en route est lu lui aussi, tel que le téléphone le recevrait.
  const refuses = [];
  globalThis.RegExp = new Proxy(RegExp, { construct(vrai, args) { const formes = formesDuMotif(String(args[0]?.source ?? args[0]), String(args[1] ?? '')).filter(([, depuis]) => depuis > PLANCHER_LANGAGE); if (formes.length) refuses.push(`${args[0]} : ${formes[0][0]}`); return Reflect.construct(vrai, args); } });
  const { dodo, ouvrirLApplication } = await import('./page-factice.mjs');
  const app = await ouvrirLApplication({ lang, darijaScript });
  await dodo(100);
  const vu = {};
  for (const espace of ['home', 'talk', 'session', 'routines', 'emotions']) { app.openSpace(espace); await dodo(80); vu[espace] = document.getElementById('view').textContent; }
  // Ce que modules/vieux-iphone.js a posé répond comme les vraies fonctions.
  const { liste, mot, a } = vrais; const rangs = [0, 1, -1, -2, 2, 3, -3, -4, 1.7, -1.7, NaN, undefined, '1', null, Infinity, -Infinity];
  for (const n of rangs) { assert.equal(['a', 'b', 'c'].at(n), liste.call(['a', 'b', 'c'], n), `liste.at(${n})`); assert.equal('été'.at(n), mot.call('été', n), `mot.at(${n})`); assert.equal([].at(n), undefined); }
  for (const [o, cle] of [[{ x: 1 }, 'x'], [{ x: undefined }, 'x'], [{}, 'x'], [{}, 'toString'], [Object.create({ x: 1 }), 'x'], [Object.create(null), 'x'], [['a'], 0], ['mot', 'length']]) assert.equal(Object.hasOwn(o, cle), a(o, cle), `hasOwn ${cle}`);
  assert.throws(() => Object.hasOwn(null, 'x'), TypeError); assert.deepEqual(Object.keys([1]), ['0']); { const vus = []; for (const k in [7]) vus.push(k); assert.deepEqual(vus, ['0'], '« for in » ne voit pas la fonction ajoutée'); }
  if (telephone === 'neuf') assert.equal(Array.prototype.at, liste, 'un téléphone qui a la fonction garde la sienne');
  process.stdout.write(JSON.stringify({ enleves, vu, refuses, cartes: app.state.cards.length }), () => process.exit(0));
  await new Promise(() => {});
}

// ---------- 1. Le lecteur ----------
const formes = (code, plancher) => formesDuCode(lireJs(code), { plancher }).map((x) => x.quoi);
// Les fautes : chacune fermerait l'application à un iPhone que nous accueillons.
const FAUTES = [
  ['/(?<=a)b/', /regarder derrière/], ['x.replace(/(?<![\\p{L}\\d])l-/gu, "")', /regarder derrière/], ['x.split(/a|(?<=[.!?])\\s+/)', /regarder derrière/],
  ["new RegExp('(?<=a)b')", /regarder derrière.*RegExp/], ['RegExp(`(?<!${mots})b`, "u")', /regarder derrière.*RegExp/], ["new RegExp('(?' + '<=a)b')", /regarder derrière/],
  ["const M = '(?<=a)'; function f() { return new RegExp(M + 'b'); }", /regarder derrière/], ["const M = { fin: '(?<=a)b' }; new RegExp(M.fin)", /regarder derrière/], ["const D = '(?<!'; const M = `${D}a)b`; new RegExp(M)", /regarder derrière/],
  ["const M = ['a', '(?<=b)c']; new RegExp(M.join('|'))", /regarder derrière/], ["texte.match('(?<=a)b')", /regarder derrière.*match/], ["`${x.replace(/(?<=a)b/, '')}`", /regarder derrière/],
  ['const a = b / 2; const c = /(?<=a)b/; const d = e / 3;', /regarder derrière/], ['if (x) /(?<=a)b/.test(y);', /regarder derrière/],
  ['/[\\p{L}--[a-z]]/v', /drapeau v/], ["new RegExp('a', 'gv')", /drapeau v/], ['/a/d', /drapeau d/], ['/(?i:a)b/', /drapeau dans un groupe/], ['/(?<x>a)|(?<x>b)/', /deux groupes du même nom/],
  ['class A { static { f(); } }', /bloc static/], ['class A { #x = 1; }', /membre privé/], ['class A { #m() {} }', /membre privé/], ['class A { static x = 1; }', /champ static/],
  ['class A { static total }', /champ static/], ["class A { static ['x'] = 1; }", /champ static/], ["class A { static 'x' }", /champ static/], ['class A { static [x] }', /champ static/], ['class A { static 2 = 1 }', /champ static/], ['class A { static a\n  lire() {} }', /champ static/], ['class A { static async\n  lire() {} }', /champ static/],
  ['/\\p{Script=Kawi}/u', /alphabet.*Kawi/], ['/[a\\P{scx=Toto}]/u', /alphabet.*Toto/], ["new RegExp('\\\\p{sc=Kawi}', 'u')", /alphabet.*RegExp/], ['/\\p{ExtPict}/u', /alphabet.*ExtPict/],
  ['const a = await f();', /await hors de toute fonction/], ['for await (const a of b) c();', /await hors de toute fonction/], ['const f = async () => { await a; }; await f();', /await hors de toute fonction/], ['[1].map(async (x) => x, await y);', /await hors de toute fonction/],
  ["import mots from './mots.json' with { type: 'json' };", /import avec un type/], ["import('./mots.json', { with: { type: 'json' } });", /import\(\) avec un type/], ["export * as outils from './outils.js';", /export \* as/], ["import.meta.resolve('./a.js');", /import\.meta\.resolve/],
];
for (const [code, attendu] of FAUTES) assert.ok(formes(code).some((quoi) => attendu.test(quoi)), `faute non vue : ${code} → ${formes(code).join(', ') || 'rien'}`);
// Les innocents : les mêmes signes, là où un vieil iPhone ne les lit pas comme une forme du langage.
const INNOCENTS = [
  '// (?<=a) dans un commentaire', '/* /(?<!a)b/ */ const a = 1;', '`a ${b /* (?<=a) */} c`', '/\\(\\?<=a/.test(x)', '/(?=a)(?!b)(?:c)(?<nom>d)/u',
  'const a = b / (c < d ? e : f) / g; // (?<=', "new RegExp('(?:a|b)', 'giu')", "new RegExp('(?:' + a + ')?' + '(?=' + b + ')', 'u')", 'new RegExp(`(${a})?<b>`)', "const a = 'Quoi (?)' + '!'; const b = '\\\\(?' + c;", "page('<!doctype html>' + x)", "const d = 'giu'; new RegExp(a, d)",
  'const f = async () => { await a; }\nconst g = async () => await b\nconst h = async (x) => x in y && await z', 'const f = async () => (a ? await b : await c)', 'const f = async (x) => await x; const g = async () => { for await (const a of b) c(await a); };', 'class A { static x() { return 1; } }',
  "class A { static async lire() {} static get nom() { return 1; } static get\n  age() { return 1; } static set nom(x) {} static ['x']() {} static async ['y']() {} static *a() {} static async *b() {} static 'c'() {} static 3() {} static\n  d() {} }",
  '/\\p{Script=Arabic}[\\p{L}\\P{Lu}]\\p{Emoji_Modifier_Base}\\p{Extended_Pictographic}\\p{gc=Nd}/u',
  "const o = { await: 1, static: 2, at: 3 }; o.await / o.static / 2;", 'x ||= 1; y ??= 2;',
];
for (const code of INNOCENTS) assert.deepEqual(formes(code), [], `faute vue à tort : ${code}`);
// Les 24 écritures rusées du contrôle du 31/12/2026 : 16 passaient. Elles restent ici, telles quelles.
const RUSES = [
  ["const motif = (m) => new RegExp(m, 'u'); export const F = motif('(?<=a)b');"], ["export const L = ['(?<=[.!?])\\\\s+', 'x'].map((m) => new RegExp(m, 'u'));"], ["for (const m of ['(?<=a)b', 'c']) R.push(new RegExp(m));"],
  ["new globalThis.RegExp('(?<=a)b');"], ["const R = RegExp; new R('(?<=a)b');"], ["new RegExp(['(?', '=a)b'].join('<'));"], ["new RegExp('(?' + String.fromCharCode(60) + '=a)b');"], ['new RegExp(String.raw`(?<=a)b`);'], ["new RegExp('(?\\x3c=a)b');"],
  ["new RegExp(JSON.parse('\"(?<=a)b\"'));"], ["import { M } from './m.js'; new RegExp(M.fin);", "export const M = { fin: '(?<=a)b' };"], ["Reflect.construct(RegExp, ['(?<=a)b']);"], ["eval('/(?<=a)b/');"], ["function m() { return '(?<=a)b'; } new RegExp(m());"],
  ["const f = (m = '(?<=a)b') => new RegExp(m);"], ["const { m } = { m: '(?<=a)b' }; new RegExp(m);"], ["const [m] = ['(?<=a)b']; new RegExp(m);"], ["class A { m = '(?<=a)b'; f() { return new RegExp(this.m); } }"], ["const o = {}; o.m = '(?<=a)b'; new RegExp(o.m);"],
  ["const d = 'gv'; new RegExp('a', d);"], ['class A { static x = () => 1; }'], ['class A { #x; static a(o) { return #x in o; } }'], ['if (a) { await b(); }'], ['const f = async () => 1\nawait f();'],
];
assert.equal(RUSES.length, 24);
for (const [code, ...ailleurs] of RUSES) assert.ok([code, ...ailleurs].some((x) => formes(x).length), `écriture rusée non vue : ${code}`);
// « Regarder derrière » dans un texte qui n'est pas un motif, caché, ou écrit en morceaux réunis dans le même fichier.
const CACHES = [
  "const aide = 'jamais (?<=a) ici';", 'const aide = `jamais : ${x / 2} (?<!b)`;', '/[(?<=]/.test(x)', "'\\u0028?\\u003c=a)'", "'(?\\u{3c}!a)'", "'(\\\n?<=a)'", "'(?' + '<=a)'", "'(' + '?' + '<=a)'", "'(' + /* rien */ '?' + // fin\n '<!a)'", "x + '(?' + y", '`(?${signe}a)`', "x + '?<=a)'", "'(?<' + x",
  "let m = '('; m += '?'; m += '<=a)';", "let m = '('; m = m + '?'; m = m + '<=a)';", "const o = '('; const s = '?<'; o + s + '=a)';", "const M = { a: '(', b: '?' }; M.a + M.b + '<=a)';", "const { d, q } = { d: '(', q: '?' }; d + q + '<=a)';", "'(' + (non ? '?' + '<!' : '?' + '<=') + 'a)'", "f(!x + '(' + '?' + '<=a)')",
  "['(', '?', '<=a)'].join('')", "'('.concat('?', '<=a)')", "'(?#=a)'.replace('#', '<')", "'(?#=a)'.replace(/#/, '<')", "`${'('}${'?'}<=a)`", "`(${`?${'<'}`}=a)`", "['(', '?'][0] + '?' + '<=a)'", "')a=<?('.split('').reverse().join('')", "atob('KD88PWEp')", "decodeURIComponent('(%3F%3C=a)')", "/(?:a)/.source.replace(':', '<=')",
];
for (const code of CACHES) assert.ok(formes(code).length, `« regarder derrière » caché, non vu : ${code}`);
// Une barre « / » : division ou expression régulière ? Le nombre de motifs lus.
for (const [code, motifs] of [['a / b / c', 0], ['(a) / b / c', 0], ['if (a) /b/.test(c)', 1], ['a[0] / b / c', 0], ['x = a ? /b/ : /c/', 2], ['return /b/', 1], ['o.return / b / c', 0], ['i++ / b / c', 0], ['({}) / b / c', 0], ['x = {} / b / c', 0], ['{ a(); } /b/.test(c)', 1], ['`${/b/.test(c)}`', 1], ['`${a / b / c}`', 0], ['f(/[/]/, /\\//)', 2], ['() => {}\n/b/.test(c)', 1], ['switch (a) { case /b/.test(c): { d / e / f; } }', 1]]) {
  assert.equal(lireJs(code).filter((m) => m.sorte === 'motif').length, motifs, code);
}
for (const perdu of ['const a = `b', "const a = 'b", 'f(a', 'a }', '/* a', 'x = /a', '@a class B {}']) assert.throws(() => lireJs(perdu), Error, `code cassé accepté : ${perdu}`);
{ // Un motif écrit dans un autre fichier.
  const code = { 'modules/a.js': "export const FIN = '(?<=a)b';", 'modules/b.js': "import { FIN as F } from './a.js'; new RegExp(F);" };
  const lus = Object.entries(code).map(([f, c]) => [f, lireJs(c)]); const tables = new Map(lus.map(([f, m]) => [f, nomsDuFichier(m)]));
  assert.equal(formesDuCode(lus[1][1], { fichier: 'modules/b.js', tables }).length, 1);
}
{ // Les pages : du code écrit dans une balise, et le motif interdit où qu'il soit, sauf en commentaire.
  const EN_CODE = ['<body onclick="a()">', "<p title=\"<!--\" onclick='a()'>-->", '<img src=x onerror=a()>', '<a href="&#106;avascript:a()">', '<a href=" java\nscript:a()">', '<iframe srcdoc="a">', '<script>a()</script>', '<script src="a.js">a()</script>', '<script data-src="a.js"></script>', '<!--> <b onclick="a()"> -->'];
  for (const page of EN_CODE) assert.equal(lirePage(page).code.length, 1, `code dans la page non vu : ${page}`);
  for (const page of ['<body onclick="\'a\'.replace(/(?<=a)b/, \'\')">', '<b onclick="/(?\\x3c=a)/">', '<b onclick="/(?&lt;!a)/">', '<b onclick="/(?&#x3c;=a)/">', '<script>/(?<=a)b/</script>', '<p>(?<=a)</p>']) assert.ok(lirePage(page).derriere, `« regarder derrière » non vu dans la page : ${page}`);
  for (const page of ['<!-- (?<=a) <b onclick="a()"> <script>a()</script> --><p>a</p>', '<p data-on="x" content="onclick=">a < b</p>', '<script type="module" src="a.js"></script>']) { const { derriere, code } = lirePage(page); assert.deepEqual([derriere, code], [false, []], `faute vue à tort : ${page}`); }
  assert.deepEqual(lirePage('<script src="a.js"></script><!-- <script src="b.js"></script> --><SCRIPT type=module src=c.js></SCRIPT>').scripts, ['a.js', 'c.js']);
}
ok(`Le lecteur voit ${FAUTES.length + 1 + RUSES.length + CACHES.length} fautes écrites exprès (dont les 24 ruses du contrôleur) et laisse passer ${INNOCENTS.length} écritures permises`);

// ---------- 2. Le code servi se lit ----------
const tous = (dossier) => fs.readdirSync(path.join(ROOT, dossier), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tous(`${dossier}/${e.name}`) : [`${dossier}/${e.name}`]));
const servis = [...FILES, ...DIRS.flatMap(tous)].filter(isPublished);
const scripts = servis.filter((f) => /\.m?js$/.test(f)).map((f) => [f, lireJs(lire(f))]);
assert.ok(scripts.length > 350, `${scripts.length} scripts : la liste des fichiers publiés est bien lue`);
for (const [f, morceaux] of scripts) for (const m of morceaux) if (m.sorte === 'motif') assert.doesNotThrow(() => new RegExp(m.corps, m.drapeaux), `${f}:${m.ligne} : le lecteur s'est perdu`);
const tables = new Map(scripts.map(([f, m]) => [f, nomsDuFichier(m)]));
const illisibles = scripts.flatMap(([fichier, m]) => formesDuCode(m, { fichier, tables }).map((x) => `${fichier}:${x.ligne} : ${x.quoi} (iOS ${x.depuis})`));
assert.deepEqual(illisibles, [], `${illisibles.length} endroit(s) qu'un iPhone d'avant ne sait pas lire : l'application entière ne s'ouvre pas`);
const pages = servis.filter((f) => f.endsWith('.html'));
const lues = servis.filter((f) => /\.(?:html|svg)$/.test(f)).map((f) => [f, lirePage(lire(f))]);
assert.deepEqual(lues.filter(([, p]) => p.derriere).map(([f]) => f), [], '« regarder derrière » est écrit dans une page ou une image');
assert.deepEqual(lues.flatMap(([f, p]) => p.code.map(({ ligne, quoi }) => `${f}:${ligne} : ${quoi}`)), [], 'du code écrit dans une page ou une image : ce contrôle ne le lit pas, et la règle de sécurité d\'index.html l\'arrête. Mettez-le dans un fichier');
const donnees = servis.filter((f) => /\.(?:json|webmanifest)$/.test(f)).map((f) => [f, JSON.parse(lire(f))]);
const textesDe = (x) => (typeof x === 'string' ? [x] : x && typeof x === 'object' ? Object.entries(x).flatMap(([cle, valeur]) => [cle, ...textesDe(valeur)]) : []);
const interditsDe = (x) => textesDe(x).filter((t) => signesInterdits(t));
assert.deepEqual(interditsDe(JSON.parse('{"a":["(?\\u003c=a)b"],"(?<!a)":1,"b":"(?:a)"}')), ['(?<=a)b', '(?<!a)']);
assert.deepEqual(donnees.flatMap(([f, x]) => interditsDe(x).map((t) => `${f} : ${t.slice(0, 60)}`)), [], '« regarder derrière » est écrit dans une table');
ok(`${scripts.length} scripts lus jusqu'au bout, ${scripts.reduce((n, [, m]) => n + m.filter((x) => x.sorte === 'motif').length, 0)} expressions régulières : tout se lit depuis iOS ${PLANCHER_LANGAGE}.0 ; ${pages.length} pages et ${lues.length - pages.length} images dessinées sans code dedans ; « regarder derrière » : 0, tables comprises (${donnees.length})`);

// ---------- 3. Les fonctions absentes ----------
// Comblées pour tous les fichiers par modules/vieux-iphone.js. Les autres : fichiers connus et relus un par un, avec leur nombre d'appels (« ×2 » ; rien : un seul).
// « protégé » : le code regarde d'abord si la fonction existe ; ce regard compte pour un appel.
const COMBLEES = new Set(['Object.hasOwn', '.at']);
const CONNUS = {
  '.showModal': 'editor.js modules/admin-files.js×2 modules/backup-ui.js×2 modules/ex-schedule.js modules/friends.js modules/genre-enfant.js modules/sync-lien.js modules/visuals.js modules/qr-ui.js×2 modules/voix-famille-fenetre.js×2', // les deux derniers protégés ; les dix fenêtres des huit autres ne s'ouvrent pas avant 15.4
  '.inert': 'modules/pause.js modules/restauration.js', // sans effet avant 15.5 : rien ne s'arrête
  DecompressionStream: 'modules/archive-zip.js×2 modules/qr-transfer.js', // protégés : fichier .obz et QR compressés illisibles avant 16.4, un message le dit
  CompressionStream: 'modules/qr-transfer.js×2', '.showPicker': 'modules/carnet-ui.js×2', '.wakeLock': 'modules/timer.js×2', '.estimate': 'db.js×2', // protégés
  requestIdleCallback: 'modules/install-count.js×2 modules/voice-preload.js×2', BarcodeDetector: 'modules/qr-ui.js×2', // protégés
};
const recentes = scripts.flatMap(([f, m]) => fonctionsRecentes(m).map((x) => ({ ...x, f })));
const permis = new Map(Object.entries(CONNUS).flatMap(([nom, liste]) => liste.split(' ').map((x) => { const [f, fois = 1] = x.split('×'); return [`${f} : ${nom}`, Number(fois)]; })));
const ecarts = (appels) => { // les fichiers qui n'ont pas exactement le nombre d'appels permis
  const vus = new Map([...permis.keys()].map((cle) => [cle, []]));
  for (const { nom, f, ligne, depuis } of appels) if (!COMBLEES.has(nom)) { const cle = `${f} : ${nom}`; if (!vus.has(cle)) vus.set(cle, []); vus.get(cle).push(`ligne ${ligne}, iOS ${depuis}`); }
  return [...vus].filter(([cle, lieux]) => lieux.length !== (permis.get(cle) || 0)).map(([cle, lieux]) => `${cle}, ${lieux.length} au lieu de ${permis.get(cle) || 0} (${lieux.join(' ; ')})`);
};
assert.deepEqual(ecarts(recentes), [], 'une fonction absente des vieux iPhone : l\'application s\'arrête en arrivant dessus. Écrivez-la autrement, ou protégez-la puis corrigez CONNUS. Un appel de moins : baissez son nombre');
{ const fenetre = recentes.find((x) => x.nom === '.showModal' && x.f === 'modules/visuals.js'); for (const [appels, n] of [[[...recentes, fenetre], 2], [recentes.filter((x) => x !== fenetre), 0]]) assert.deepEqual(ecarts(appels).map((x) => x.split(' (')[0]), [`modules/visuals.js : .showModal, ${n} au lieu de 1`], 'un appel de plus ou de moins dans un fichier connu se voit'); }
for (const code of ['x.toSorted()', 'Object.groupBy(a, b)', 'structuredClone(a)', 'window.structuredClone(a)', 'a?.findLast(b)', 'crypto.randomUUID()', 'AbortSignal.timeout(5)', 'new CompressionStream("gzip")', 'Promise.withResolvers()', 'a.at(-1)', 'Object.hasOwn(a, b)', "Intl.supportedValuesOf('timeZone')", 'new Intl.DurationFormat("fr")', 'navigator.storage.getDirectory()']) assert.equal(fonctionsRecentes(lireJs(code)).length, 1, `fonction non vue : ${code}`);
for (const code of ['x.at = 3', 'fiche.at / 2', '{ const o = { inert: 1 }; }', "'toSorted()'", '// structuredClone(a)', 'x.sort()']) assert.equal(fonctionsRecentes(lireJs(code)).length, 0, `fonction vue à tort : ${code}`);
// Les deux fonctions comblées le sont par modules/vieux-iphone.js : un fichier lu avant lui, ou sans lui, n'y a pas droit. La liste de ces fichiers se calcule.
const COMBLEUR = 'modules/vieux-iphone.js';
{ // Un petit site inventé : qui est lu sans filet ?
  const SITE = { 'app.js': "import './modules/vieux-iphone.js'; import { a } from './modules/a.js'; navigator.serviceWorker.register('./sw.js');", [COMBLEUR]: '', 'modules/a.js': "import './b.js'; import(`./t-${n + 1}.js`); export const a = 1;", 'modules/b.js': '', 'modules/t-1.js': '', 'modules/t-12.js': '', 'boot.js': '', 'sw.js': "importScripts('./modules/aide.js?v=1');", 'modules/aide.js': '' };
  const calcul = (plus = {}, departs = ['boot.js', 'app.js']) => { const site = new Map(Object.entries({ ...SITE, ...plus }).map(([f, code]) => [f, lireJs(code)])); const { sans, perdus } = lusSansFilet(site, departs.map((f) => [f, 'index.html']), COMBLEUR); return [[...sans.keys()].sort().join(' '), perdus.length]; };
  assert.deepEqual(calcul(), ['boot.js modules/aide.js sw.js', 0]);
  assert.deepEqual(calcul({ 'app.js': `import './modules/a.js'; ${SITE['app.js']}` }), ['boot.js modules/a.js modules/aide.js modules/b.js sw.js', 0], 'un module lu avant le combleur, et ceux qu\'il importe');
  assert.deepEqual(calcul({ 'app.js': `export { b } from './modules/b.js'; ${SITE['app.js']}` }), ['boot.js modules/aide.js modules/b.js sw.js', 0], 'export … from');
  assert.deepEqual(calcul({ [COMBLEUR]: "import './b.js';" }), ['boot.js modules/aide.js modules/b.js sw.js', 0], 'ce que le combleur importe est lu avant lui');
  assert.equal(calcul({ 'app.js': SITE['app.js'].replace("import './modules/vieux-iphone.js';", '') })[0].split(' ').length, 8, 'app.js oublie le combleur : tous les autres fichiers sont sans filet');
  assert.deepEqual(calcul({ 'boot.js': "const s = document.createElement('script'); s.src = 'app.js';" }, ['boot.js']), ['boot.js modules/aide.js sw.js', 0], 'une balise ajoutée par un script');
  assert.deepEqual(calcul({ 'boot.js': "import('./modules/b.js');" }), ['boot.js modules/aide.js modules/b.js sw.js', 0], 'import() par un fichier sans filet');
  assert.deepEqual(calcul({ 'modules/b.js': "new Worker(new URL('./calcul.js', import.meta.url));", 'modules/calcul.js': "import './c.js';", 'modules/c.js': '' }), ['boot.js modules/aide.js modules/c.js modules/calcul.js sw.js', 0], 'un travailleur');
  assert.deepEqual(calcul({ 'modules/seul.js': '' }), ['boot.js modules/aide.js modules/seul.js sw.js', 0], 'un fichier que personne ne lit');
  assert.equal(calcul({ 'modules/b.js': 'new Worker(adresse);' })[1], 1, 'une adresse illisible se dit');
}
for (const code of ['x.at(-1)', 'x.at?.(-1)', "x['at'](-1)", 'const { at } = Array.prototype; at.call(x, -1)', "x['a' + 't'](-1)", '`${x.at(0)}`', 'Object.hasOwn(a, b)', "Object['hasOwn'](a, b)", 'const { hasOwn } = Object']) assert.ok(comblesUtilises(lireJs(code)).length, `fonction non vue dans un fichier sans filet : ${code}`);
for (const code of ['x[x.length - 1]', 'Object.prototype.hasOwnProperty.call(a, b)', '// x.at(-1)', "'at(-1)'"]) assert.deepEqual(comblesUtilises(lireJs(code)), [], `fonction vue à tort : ${code}`);
const parFichier = new Map(scripts);
const departs = [...lues.flatMap(([f, p]) => p.scripts.map((src) => [path.posix.join(path.posix.dirname(f), src.split(/[?#]/)[0]), f])), ...lirePage(BALISE_LEGERE).scripts.map((src) => [src, 'index.html, tel que publié'])];
assert.deepEqual(departs.filter(([f]) => !parFichier.has(f)), [], 'une page demande un script qui n\'est pas publié avec le site');
const { sans, perdus } = lusSansFilet(parFichier, departs, COMBLEUR);
assert.deepEqual(perdus, [], 'un fichier est lancé par une adresse que ce contrôle ne sait pas lire : écrivez-la en toutes lettres');
for (const f of ['boot-guard.js', 'theme-boot.js', 'modules/storage.js', 'modules/demarrage.js', 'sw.js']) assert.ok(sans.has(f), `${f} : le calcul des fichiers lus sans ${COMBLEUR} l'a perdu`); // la preuve que le calcul lit vraiment
const tropTot = [...sans].flatMap(([f, qui]) => comblesUtilises(parFichier.get(f)).map(({ ligne, nom }) => `${f}:${ligne} : « ${nom} » (${qui})`));
assert.deepEqual(tropTot, [], `ces fichiers sont lus sans ${COMBLEUR}, ou avant lui : de l'iOS 15.0 à 15.3, .at() et Object.hasOwn n'y existent pas. Remettez-le en premier dans app.js, ou écrivez liste[liste.length - 1], hasOwnProperty, un autre nom`);
ok(`Fonctions : ${recentes.length} appels plus récents qu'iOS ${PLANCHER_FONCTIONS}.0, tous connus (${recentes.filter((x) => COMBLEES.has(x.nom)).length} comblés au démarrage) ; ${sans.size} fichiers lus sans ${COMBLEUR}, aucun ne s'en sert`);

// ---------- 4. Les feuilles de style ----------
const STYLE_CONNU = { 'style.css': 2, 'css/lot-i-accueil-parler.css': 1, 'css/lot-i-pro-lancement.css': 1 }; // avant 15.4 : trois listes avec :focus-visible (dont le cadre du contacteur), une hauteur en svh
const style = (css) => formesDuStyle(css).map((x) => x.quoi).join(' ; ');
for (const [css, attendu] of [['.a, .b:has(.c) { color: red }', /:has\(\) dans une liste/], ['.a { .b { color: red } }', /règle dans une règle/], ['@layer x { .a { color: red } }', /@layer/], ['@container (width > 3px) { .a { color: red } }', /@container/], ['@media (width >= 400px) { .a { color: red } }', /@media avec/],
  ['.a { height: 100dvh }', /height : dvh/], ['.a { color: black; background: color-mix(in srgb, red, blue) }', /background : color-mix/], ['@media print { .a { height: 100dvh; height: 100vh } }', /height : dvh/], ['.a:focus-visible, .b { color: red }', /:focus-visible dans une liste/]]) assert.match(style(css), attendu, css);
for (const css of ['.a:has(.b) { color: red }', '.a:has(.b), .c:has(.d) { color: red }', ':is(.a:focus-visible, .b) { color: red }', '.a { height: 100vh; height: 100dvh }', '@supports (color: color-mix(in srgb, red, blue)) { .a { background: color-mix(in srgb, red, blue) } }', '/* .a, .b:has(.c) { } */ .a::after { content: "} .a { 100dvh" }', '@media (min-width: 3px) and (max-width: 9px) { .a { color: red } }', '@keyframes a { 0%, 100% { top: 0 } }']) assert.equal(style(css), '', css);
const feuilles = servis.filter((f) => f.endsWith('.css'));
const styles = Object.fromEntries(feuilles.map((f) => [f, formesDuStyle(lire(f))]).filter(([, l]) => l.length));
assert.deepEqual(Object.fromEntries(Object.entries(styles).map(([f, l]) => [f, l.length])), STYLE_CONNU, `un style qu'un iPhone d'avant ne lit pas : ${Object.entries(styles).flatMap(([f, l]) => l.map((x) => `${f}:${x.ligne} ${x.quoi} (iOS ${x.depuis})`)).join(' | ')}`);
// Les sélecteurs et les styles écrits dans le code. Un sélecteur inconnu dans une recherche arrête le code : aucun n'est permis, même seul.
const dansLeCode = (code) => stylesDuCode(lireJs(code)).map((x) => x.quoi).join(' ; ');
const STYLES_ECRITS = [["page.querySelectorAll('.carte:has(img)')", /:has\(\)/], ["const f = (el) => el.matches(':focus-visible');", /:focus-visible/], ["const S = '.b:has(' + x + ')'; el.closest(S)", /:has\(\)/], ['el.querySelector(`.a[data-x="${x}"]:modal`)', /:modal/],
  ["const F = '.a { color: red; & .b { color: blue } }';", /règle dans une règle/], ['s.textContent = `.a { height: 100dvh; top: ${n}px }`;', /dvh/], ["s.textContent = '.a, ' + '.b:has(.c) { top: 0 }';", /:has\(\)/], ["let s = '@layer x {'; s += '.a { top: 0 } }';", /@layer/], ["f('<p>l\\'un</p><style>@media (width >= 3px) { .a { top: 0 } }</style>')", /@media avec/], ["['.a { height: 100dvh; ', f(), '}']", /dvh/]];
for (const [code, attendu] of STYLES_ECRITS) assert.match(dansLeCode(code), attendu, code);
for (const code of ["el.matches(':focus') || el.closest('.a:not(.b):is(a, b)')", "const s = '.a:focus-visible { top: 0 } .b { height: 100vh; height: 100dvh }';", "const s = '.a { color: red; ' + 'top: 0 }';", "let s = '.a { color: red;'; s += ' }';", "CSS.supports('selector(:has(a))')", "const o = '{ a: { b: 1 } }';", "'{n} mots : {x}'", "// el.matches(':focus-visible')", "'<style>.a { color: red }</style><p>l\\'un : {n} (:a { b: 1 }</p>'"]) assert.equal(dansLeCode(code), '', code);
assert.deepEqual(scripts.flatMap(([f, m]) => stylesDuCode(m).map((x) => `${f}:${x.ligne} : ${x.quoi} (iOS ${x.depuis})`)), [], 'un sélecteur ou un style écrit dans le code qu\'un iPhone d\'avant ne lit pas : un sélecteur inconnu arrête le code. Écrivez-le autrement');
ok(`${feuilles.length} feuilles de style, et les styles et sélecteurs écrits dans le code : rien de plus récent qu'iOS ${PLANCHER_STYLE}.0 sans repli, sauf ${Object.values(STYLE_CONNU).reduce((a, b) => a + b, 0)} endroits connus`);

// ---------- 6, commencée ici ----------
// La vraie application s'ouvre dans un programme à part. La première langue part tout de suite, pendant que la partie 5 travaille : presque deux secondes de gagnées.
const ouvrir = (lang, ecriture = '', telephone = 'vieux') => new Promise((rendre, rater) => {
  execFile(process.execPath, [MOI, 'ouvrir', lang, ecriture, telephone], { timeout: 60000, maxBuffer: 1e8 }, (erreur, sortie, plainte) => {
    if (erreur) rater(new Error(`l'application ne s'ouvre pas en ${lang} ${ecriture} sans les fonctions arrivées après iOS ${PLANCHER_FONCTIONS}.0 :\n${plainte.slice(-900)}`));
    else rendre(JSON.parse(sortie.slice(sortie.lastIndexOf('{"enleves"'))));
  });
});
const lesDeux = (lang, ecriture) => Promise.all([ouvrir(lang, ecriture), ouvrir(lang, ecriture, 'neuf')]);
const premiere = lesDeux('fr', ''); premiere.catch(() => {}); // une panne se dit à la partie 6

// ---------- 5. Les écritures refaites rendent exactement la même chose ----------
// Les anciennes, gardées ici pour comparer (Node les comprend). La copie du 31/12/2026 : modules/ecran-arabe.js, morceaux-darija.js et texte-dit.js.
const ancien = {
  article: /(?<![\p{L}\p{N}_./-])((?:ch|[ltdrzsn])-)(?=[\p{L}\d])/giu, espace: /(?<=\S) (?=[»?!:;…])/g,
  coupe: /(?<=[.!?؟،؛:…])\s+|\s*[«»"]\s*|\s+[—–/-]\s+/,
  chiffre: /\p{L}[379]\p{L}|(?!mp3)\p{L}\p{Ll}[379](?![\p{L}\d])|(?<![\p{L}\d])[379](?!i?[èe]me)\p{L}{2,}/u,
  francais: /[éèêëàâçùûîïôœ]|\b(?:les?|des|du|une?|et|est|pour|avec|sans|dans|sur|vous|votre|viens|je|tu)\b/i, // inchangée
};
const ancienneCoupe = (t) => t.split(ancien.coupe).map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));
const ancienCollage = (t) => (/@|:\/\//.test(t) ? t : t.replace(ancien.article, '$1\u2060').replace(/« /g, '«\u00a0').replace(ancien.espace, '\u00a0'));

// Tous les textes : chaque phrase écrite dans le code servi (tables, langues, jeux, gabarits à trou, textes du professionnel), les listes de sons et de mots.
const textes = new Set();
for (const [, morceaux] of scripts) for (const m of morceaux) if (m.sorte === 'texte' || m.sorte === 'gabarit') textes.add(m.texte);
for (const [, x] of donnees) for (const t of textesDe(x)) textes.add(t);
for (const f of pages) for (const [, t] of lire(f).matchAll(/>([^<>]+)</g)) textes.add(t);
for (const [fr, dr] of (await M('modules/filet-arabe.js')).toutesLesPhrases()) { textes.add(fr); textes.add(dr); }
const reels = textes.size;
assert.ok(reels > 50000, `${reels} textes : l'essai lit vraiment les tables`);
// Des phrases au hasard, faites des signes qui comptent. La même suite à chaque passage.
let graine = 20261231;
const hasard = (n) => { graine = (graine + 0x6D2B79F5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
const BOUTS = ['l-', 'L-', 'ch-', 'Ch-', 'CH-', 't-', 'd-', 'r-', 'z-', 's-', 'n-', 'c', 'h', 'b-', '-', '--', '–', '—', '/', '_', '.', '..', '…', '!', '?', ':', ';', ',', '؟', '،', '؛', '«', '»', '"', '« ', ' »', "'", '’', ' ', ' ', ' ', '  ', '\u00a0', '\u202f', '\u2060', '\u200f', '\u200e', '\u200d', '\ufeff', '\t', '\n', '3', '7', '9', '37', '٣', '1', '2eme', '3eme', '7ième', '9ème', 'mp3', 'a', 'l', 'ghlet', 'teffa7', 'ma3joun', '7lib', 'chno', 'Z', 'É', 'é', 'ſ', 'ß', 'İ', 'K', 'م', 'ما', 'كملت', 'وجهي', 'لا', 'َ', 'ـ', '🙈', '👩‍🏫', '3️⃣', '𝒶', '𝟛', '𐎠', '中', 'ⵣ', '😀-', '(', ')', '@', '://', '\u0000', '\ud83d', '\ude48', '€', '$1', '$&'];
for (let i = 0; i < 12000; i += 1) textes.add(Array.from({ length: 1 + hasard(9) }, () => BOUTS[hasard(BOUTS.length)]).join(''));
// Et trois petits jeux de signes, où les cas de bord se touchent : « fin. - suite », « l-l-a », « 3 9a ».
const SERRES = [['.', '؟', '…', ' ', ' ', '\u00a0', '«', '"', '—', '-', '/', 'a', 'م', '\n'], ['l-', 'ch-', 'a', '-', '_', '.', ' ', '« ', '?', '\u2060', 'é', 'م', '3', '𝒶'], ['3', '7', '9', 'a', 'B', 'م', '2', 'ème', 'eme', 'i', 'mp', '-', ' ']];
for (const signes of SERRES) for (let i = 0; i < 5000; i += 1) textes.add(Array.from({ length: 2 + hasard(8) }, () => signes[hasard(signes.length)]).join(''));

// a) Couper une phrase en morceaux : la vraie fonction, avec un faux chercheur de sons qui ne connaît pas la phrase entière mais connaît chaque morceau.
const { morceauxDarija } = await M('modules/morceaux-darija.js');
const differents = [];
for (const t of textes) {
  let demandes = 0; const rendu = morceauxDarija(t, () => ((demandes += 1) > 2 ? 'son' : null), []).filter((x) => x.file).map((x) => x.said);
  const attendu = ancienneCoupe(t);
  if (JSON.stringify(rendu) !== JSON.stringify(attendu)) differents.push(`${JSON.stringify(t)} : ${JSON.stringify(rendu)} au lieu de ${JSON.stringify(attendu)}`);
}
assert.deepEqual(differents.slice(0, 5), [], `${differents.length} phrases ne se coupent plus pareil`);
// b) Reconnaître la darija écrite avec des chiffres.
const { noteEcran, noterDejaEnDarija } = await M('modules/texte-dit.js');
let darija = 0;
for (const t of textes) {
  const vu = Boolean(noteEcran(t)); darija += vu;
  if (vu !== (ancien.chiffre.test(t) && !ancien.francais.test(t))) differents.push(JSON.stringify(t));
}
assert.deepEqual(differents.slice(0, 5), [], `${differents.length} textes ne sont plus reconnus pareil`);
assert.ok(darija > 1000, `${darija} textes reconnus : l'essai voit les deux réponses`);
// c) Coller « l- » à son mot et « ? » à sa phrase : la vraie page peinte, un texte après l'autre, dans un bouton, un paragraphe et un tableau.
const element = (balise) => { const el = { nodeType: 1, tagName: balise.toUpperCase(), getAttribute: () => null, hasAttribute: () => true }; el.closest = (s) => (s.split(',').includes(balise) ? el : null); return el; };
const noeud = { nodeType: 3, previousSibling: null };
Object.assign(globalThis, { MutationObserver: class { observe() {} disconnect() {} }, NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 }, document: { body: element('body'), createTreeWalker: () => { let lu = false; return { nextNode() { if (lu) return false; lu = true; this.currentNode = noeud; return true; } }; } } });
const ecran = await M('modules/ecran-arabe.js'); const { setDarijaScript } = await M('modules/languages.js');
setDarijaScript('latin'); await ecran.syncArabicScreen('dr');
const DEBUT = /^([^\p{L}\p{N}]*)(\p{Ll})|([.!?] [^\p{L}\p{N}]*)(\p{Ll})/gu; const PHRASE = /[ \u00a0][^]*[.?!…][ \u00a0]*»?\s*$/;
const capitale = (_, avant, lettre, point, suite) => (lettre ? avant + lettre.toUpperCase() : point + suite.toUpperCase());
const lies = [...textes].filter((t) => /[ltdrzsnhſ]-|[^\S\n]["»?!:;…]|« /iu.test(t) || hasard(30) === 0);
noterDejaEnDarija(lies.filter((_, i) => i % 2)); // une phrase sur deux est tenue pour de la darija déjà écrite : elle arrive telle quelle au collage
let peints = 0;
for (const [i, t] of lies.entries()) for (const balise of i % 4 ? ['p'] : ['p', 'button', 'table']) {
  ecran.texteEcran(t, 'dr'); const ecrit = ecran.texteEcran(t, 'dr'); // deux fois : l'écran se souvient de ce qu'il vient d'écrire
  noeud.parentElement = element(balise); noeud.nodeValue = t;
  await ecran.syncArabicScreen('fr'); noeud.nodeValue = t; await ecran.syncArabicScreen('dr');
  if (!/[A-Za-zÀ-ÿ]{2}|[\u0621-\u06D3\u06D5-\u06FF]/.test(t)) continue; // rien à écrire
  const debut = !/[\u0621-\u06D3\u06D5-\u06FF]/.test(ecrit) && (PHRASE.test(ecrit) || balise === 'button');
  const attendu = /@|:\/\//.test(ecrit) ? ecrit : balise === 'table' ? (debut ? ecrit.replace(DEBUT, capitale) : ecrit) : ancienCollage(debut ? ecrit.replace(DEBUT, capitale) : ecrit);
  peints += 1; if (noeud.nodeValue !== attendu) differents.push(`<${balise}> ${JSON.stringify(t)} : ${JSON.stringify(noeud.nodeValue)} au lieu de ${JSON.stringify(attendu)}`);
}
assert.deepEqual(differents.slice(0, 5), [], `${differents.length} textes ne s'écrivent plus pareil à l'écran`);
ok(`${reels} textes de l'application et ${textes.size - reels} phrases au hasard : coupées, reconnues et collées comme avant (${peints} fois sur la page peinte), 0 différence`);

// ---------- 6. La vraie application s'ouvre sur un téléphone resté à iOS 15.0 ----------
let enleves = 0; let ecransLus = 0;
for (const [lang, ecriture] of [['fr', ''], ['dr', 'arabe'], ['dr', 'latin'], ['ar', '']]) {
  const [vieux, neuf] = await (lang === 'fr' ? premiere : lesDeux(lang, ecriture));
  enleves = vieux.enleves; assert.ok(enleves > 40, `${enleves} fonctions enlevées`); assert.equal(neuf.enleves, 0);
  assert.deepEqual(vieux.refuses, [], `${lang} : motif fabriqué en route`); assert.ok(vieux.cartes > 80, `${vieux.cartes} cartes`);
  for (const [espace, texte] of Object.entries(vieux.vu)) { ecransLus += 1; assert.ok(texte.length > 100, `${lang} ${espace} : écran vide`); assert.equal(texte, neuf.vu[espace], `${lang} ${espace} : le vieux téléphone montre autre chose`); }
}
ok(`L'application s'ouvre sans ${enleves} fonctions récentes : ${ecransLus} écrans (cinq espaces, français, darija en deux écritures, arabe), les mêmes textes que sur un téléphone neuf`);
process.exit(0);
