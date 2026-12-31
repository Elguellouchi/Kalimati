// test-vieux-iphone.mjs — l'application s'ouvre sur un vieil iPhone, et rien ne peut l'en empêcher à nouveau sans que ce contrôle le voie.
// « Regarder derrière » (iOS 16.4) était écrit une fois depuis la 11.01 (morceaux-darija.js, lu par speech.js), quatre fois dans la 11.21 : fichiers
// illisibles, donc page vide sur tout iPhone plus ancien. Et sous iOS 15.0 à 15.3, une fonction absente arrêtait catalog.js en plein chargement.
//   1. le lecteur de code (tools/vieux-iphone.mjs) voit les fautes écrites exprès, et ne se laisse pas tromper par un commentaire ou un texte ;
//   2. tout le code servi se lit depuis iOS 14.0 ;  3. aucune fonction plus récente qu'iOS 15.0, sauf celles comptées ici ;  4. les styles ;
//   5. les écritures refaites rendent la même chose que les anciennes, sur tous les textes de l'application et sur des phrases au hasard ;
//   6. la vraie application s'ouvre quand le téléphone n'a pas les fonctions arrivées après iOS 15.0.
// Ce qu'il ne voit pas : un motif fabriqué à partir d'un texte reçu en route (réglage, réseau), et ce que fait un vrai Safari : e2e sur GitHub.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DIRS, FILES, isPublished } from './site-files.mjs';
import { FONCTIONS, PLANCHER_FONCTIONS, PLANCHER_LANGAGE, PLANCHER_STYLE, fonctionsRecentes, formesDuCode, formesDuMotif, formesDuStyle, lireJs, nomsDuFichier } from './vieux-iphone.mjs';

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
  const connus = { Object, Array, String, Promise, Set, Map, URL, AbortSignal, Atomics, Response, RegExp, Uint8Array };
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
  ['const a = await f();', /await hors de toute fonction/], ['for await (const a of b) c();', /await hors de toute fonction/], ['const f = async () => { await a; }; await f();', /await hors de toute fonction/], ['[1].map(async (x) => x, await y);', /await hors de toute fonction/],
  ["import mots from './mots.json' with { type: 'json' };", /import avec un type/], ["import('./mots.json', { with: { type: 'json' } });", /import\(\) avec un type/], ["export * as outils from './outils.js';", /export \* as/], ["import.meta.resolve('./a.js');", /import\.meta\.resolve/],
];
for (const [code, attendu] of FAUTES) assert.ok(formes(code).some((quoi) => attendu.test(quoi)), `faute non vue : ${code} → ${formes(code).join(', ') || 'rien'}`);
// Les innocents : les mêmes signes, là où un vieil iPhone ne les lit pas comme une forme du langage.
const INNOCENTS = [
  '// (?<=a) dans un commentaire', '/* /(?<!a)b/ */ const a = 1;', "const aide = 'jamais (?<=a) ni (?<!b) ici';", 'const aide = `jamais (?<=a) : ${x / 2} (?<!b)`;', '/\\(\\?<=a/.test(x)', '/[(?<=]/.test(x)', '/(?=a)(?!b)(?:c)(?<nom>d)/u',
  'const a = b / (c < d ? e : f) / g; // (?<=', "new RegExp('(?:a|b)', 'giu')", "const M = '(?<=a)'; montrer(M); new RegExp(N);", 'const f = async (x) => await x; const g = async () => { for await (const a of b) c(await a); };', 'class A { static x() { return 1; } }',
  "const o = { await: 1, static: 2, at: 3 }; o.await / o.static / 2;", 'x ||= 1; y ??= 2;',
];
for (const code of INNOCENTS) assert.deepEqual(formes(code), [], `faute vue à tort : ${code}`);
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
ok(`Le lecteur voit ${FAUTES.length + 1} fautes écrites exprès et laisse passer ${INNOCENTS.length} écritures permises`);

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
for (const f of pages) for (const [balise, attributs, contenu] of lire(f).matchAll(/<script\b([^>]*)>([^]*?)<\/script>/g)) assert.ok(/\bsrc="/.test(attributs) && !contenu.trim(), `${f} : du code écrit dans la page n'est pas lu par ce contrôle (${balise.slice(0, 60)})`);
ok(`${scripts.length} scripts lus jusqu'au bout, ${scripts.reduce((n, [, m]) => n + m.filter((x) => x.sorte === 'motif').length, 0)} expressions régulières : tout se lit depuis iOS ${PLANCHER_LANGAGE}.0 ; ${pages.length} pages sans code dedans`);

// ---------- 3. Les fonctions absentes ----------
// Comblées pour tous les fichiers par modules/vieux-iphone.js. Les autres : fichiers connus et relus un par un. « protégé » : le code regarde d'abord si la fonction existe.
const COMBLEES = new Set(['Object.hasOwn', '.at']);
const CONNUS = {
  '.showModal': 'editor.js modules/admin-files.js modules/backup-ui.js modules/ex-schedule.js modules/friends.js modules/genre-enfant.js modules/sync-lien.js modules/visuals.js modules/qr-ui.js modules/voix-famille-fenetre.js', // les deux derniers protégés ; les dix fenêtres des huit autres ne s'ouvrent pas avant 15.4
  '.inert': 'modules/pause.js modules/restauration.js', // sans effet avant 15.5 : rien ne s'arrête
  DecompressionStream: 'modules/archive-zip.js modules/qr-transfer.js', // protégés : fichier .obz et QR compressés illisibles avant 16.4, un message le dit
  CompressionStream: 'modules/qr-transfer.js', '.showPicker': 'modules/carnet-ui.js', '.wakeLock': 'modules/timer.js', '.estimate': 'db.js', // protégés
  requestIdleCallback: 'modules/install-count.js modules/voice-preload.js', BarcodeDetector: 'modules/qr-ui.js', // protégés
};
const recentes = scripts.flatMap(([f, m]) => fonctionsRecentes(m).map((x) => ({ ...x, f })));
const inconnues = recentes.filter(({ nom, f }) => !COMBLEES.has(nom) && !(CONNUS[nom] || '').split(' ').includes(f)).map(({ nom, f, ligne, depuis }) => `${f}:${ligne} : ${nom} (iOS ${depuis})`);
assert.deepEqual(inconnues, [], 'une fonction absente des vieux iPhone : l\'application s\'arrête en arrivant dessus. Écrivez-la autrement, ou protégez-la puis ajoutez le fichier à CONNUS');
for (const code of ['x.toSorted()', 'Object.groupBy(a, b)', 'structuredClone(a)', 'window.structuredClone(a)', 'a?.findLast(b)', 'crypto.randomUUID()', 'AbortSignal.timeout(5)', 'new CompressionStream("gzip")', 'Promise.withResolvers()', 'a.at(-1)', 'Object.hasOwn(a, b)']) assert.equal(fonctionsRecentes(lireJs(code)).length, 1, `fonction non vue : ${code}`);
for (const code of ['x.at = 3', 'fiche.at / 2', '{ const o = { inert: 1 }; }', "'toSorted()'", '// structuredClone(a)', 'x.sort()']) assert.equal(fonctionsRecentes(lireJs(code)).length, 0, `fonction vue à tort : ${code}`);
ok(`Fonctions : ${recentes.length} appels plus récents qu'iOS ${PLANCHER_FONCTIONS}.0, tous connus (${recentes.filter((x) => COMBLEES.has(x.nom)).length} comblés au démarrage)`);

// ---------- 4. Les feuilles de style ----------
const STYLE_CONNU = { 'style.css': 2, 'css/lot-i-accueil-parler.css': 1, 'css/lot-i-pro-lancement.css': 1 }; // avant 15.4 : trois listes avec :focus-visible (dont le cadre du contacteur), une hauteur en svh
const style = (css) => formesDuStyle(css).map((x) => x.quoi).join(' ; ');
for (const [css, attendu] of [['.a, .b:has(.c) { color: red }', /:has\(\) dans une liste/], ['.a { .b { color: red } }', /règle dans une règle/], ['@layer x { .a { color: red } }', /@layer/], ['@container (width > 3px) { .a { color: red } }', /@container/], ['@media (width >= 400px) { .a { color: red } }', /@media avec/],
  ['.a { height: 100dvh }', /height : dvh/], ['.a { color: black; background: color-mix(in srgb, red, blue) }', /background : color-mix/], ['@media print { .a { height: 100dvh; height: 100vh } }', /height : dvh/], ['.a:focus-visible, .b { color: red }', /:focus-visible dans une liste/]]) assert.match(style(css), attendu, css);
for (const css of ['.a:has(.b) { color: red }', '.a:has(.b), .c:has(.d) { color: red }', ':is(.a:focus-visible, .b) { color: red }', '.a { height: 100vh; height: 100dvh }', '@supports (color: color-mix(in srgb, red, blue)) { .a { background: color-mix(in srgb, red, blue) } }', '/* .a, .b:has(.c) { } */ .a::after { content: "} .a { 100dvh" }', '@media (min-width: 3px) and (max-width: 9px) { .a { color: red } }', '@keyframes a { 0%, 100% { top: 0 } }']) assert.equal(style(css), '', css);
const feuilles = servis.filter((f) => f.endsWith('.css'));
const styles = Object.fromEntries(feuilles.map((f) => [f, formesDuStyle(lire(f))]).filter(([, l]) => l.length));
assert.deepEqual(Object.fromEntries(Object.entries(styles).map(([f, l]) => [f, l.length])), STYLE_CONNU, `un style qu'un iPhone d'avant ne lit pas : ${Object.entries(styles).flatMap(([f, l]) => l.map((x) => `${f}:${x.ligne} ${x.quoi} (iOS ${x.depuis})`)).join(' | ')}`);
ok(`${feuilles.length} feuilles de style : rien de plus récent qu'iOS ${PLANCHER_STYLE}.0 sans repli, sauf ${Object.values(STYLE_CONNU).reduce((a, b) => a + b, 0)} endroits connus`);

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
const verser = (x) => { if (typeof x === 'string') textes.add(x); else if (x && typeof x === 'object') for (const [cle, valeur] of Object.entries(x)) { textes.add(cle); verser(valeur); } };
for (const f of servis.filter((x) => /\.(?:json|webmanifest)$/.test(x))) verser(JSON.parse(lire(f)));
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
const ouvrir = (lang, ecriture = '', telephone = 'vieux') => new Promise((rendre, rater) => {
  execFile(process.execPath, [MOI, 'ouvrir', lang, ecriture, telephone], { timeout: 60000, maxBuffer: 1e8 }, (erreur, sortie, plainte) => {
    if (erreur) rater(new Error(`l'application ne s'ouvre pas en ${lang} ${ecriture} sans les fonctions arrivées après iOS ${PLANCHER_FONCTIONS}.0 :\n${plainte.slice(-900)}`));
    else rendre(JSON.parse(sortie.slice(sortie.lastIndexOf('{"enleves"'))));
  });
});
let enleves = 0; let ecransLus = 0;
for (const [lang, ecriture] of [['fr', ''], ['dr', 'arabe'], ['dr', 'latin'], ['ar', '']]) {
  const [vieux, neuf] = await Promise.all([ouvrir(lang, ecriture), ouvrir(lang, ecriture, 'neuf')]);
  enleves = vieux.enleves; assert.ok(enleves > 40, `${enleves} fonctions enlevées`); assert.equal(neuf.enleves, 0);
  assert.deepEqual(vieux.refuses, [], `${lang} : motif fabriqué en route`); assert.ok(vieux.cartes > 80, `${vieux.cartes} cartes`);
  for (const [espace, texte] of Object.entries(vieux.vu)) { ecransLus += 1; assert.ok(texte.length > 100, `${lang} ${espace} : écran vide`); assert.equal(texte, neuf.vu[espace], `${lang} ${espace} : le vieux téléphone montre autre chose`); }
}
ok(`L'application s'ouvre sans ${enleves} fonctions récentes : ${ecransLus} écrans (cinq espaces, français, darija en deux écritures, arabe), les mêmes textes que sur un téléphone neuf`);
process.exit(0);
