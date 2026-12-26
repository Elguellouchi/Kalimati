#!/usr/bin/env node
// test-paquets.mjs — version légère (11.13) : les paquets fabriqués à la publication. Node pur, aucune dépendance.
// Le point qui compte le plus : un son qui passe par un paquet en ressort identique, à l'octet près. Ce contrôle relit tout lui-même,
// sans se servir du code qui fabrique les paquets.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { BALISE, BALISE_LEGERE, fairePaquets, verifierPaquets } from './paquets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sha = (corps) => createHash('sha256').update(corps).digest('hex');
const tous = (dossier, dans = '') => fs.readdirSync(path.join(dossier, dans), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? tous(dossier, `${dans}${e.name}/`) : [`${dans}${e.name}`]));
let count = 0;
async function check(name, fn) { await fn(); count += 1; console.log(`✅ ${name}`); }

const sortie = `.vercel-site-test-paquets-${process.pid}`;
const site = path.join(ROOT, sortie);
const petit = fs.mkdtempSync(path.join(os.tmpdir(), 'paquets-'));
try {
  const fait = spawnSync(process.execPath, [path.join(ROOT, 'tools/build-vercel.mjs'), '--out', sortie, '--mode', 'production'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(fait.status, 0, fait.stderr);
  const lire = (rel) => fs.readFileSync(path.join(site, rel));
  const sw = lire('sw.js').toString();
  const empreinte = /const EMPREINTE = '([0-9a-f]{16})';/.exec(sw)?.[1];
  const listeBrute = empreinte ? lire(`paquets/liste-${empreinte}.json`) : null;
  const liste = listeBrute ? JSON.parse(listeBrute) : null;
  // Lecture d'un paquet, refaite ici : première ligne = [[nom, taille], …], puis les fichiers bout à bout.
  const ouvrir = (nom) => {
    const corps = lire(`paquets/${nom}`); const fin = corps.indexOf(10); let ici = fin + 1;
    return new Map(JSON.parse(corps.subarray(0, fin).toString()).map(([chemin, taille]) => { const part = corps.subarray(ici, ici + taille); ici += taille; return [chemin, part]; }).concat([['', corps.subarray(ici)]]));
  };

  await check('Le site publié porte l’empreinte de sa liste, et la liste celle de chaque fichier', () => {
    assert.ok(empreinte, 'sw.js publié sans empreinte');
    assert.equal(sha(listeBrute).slice(0, 16), empreinte);
    const publies = tous(site).filter((f) => f !== 'sw.js' && !f.startsWith('paquets/'));
    assert.deepEqual([...Object.keys(liste.fichiers), ...Object.keys(liste.sons)].sort(), publies.sort(), 'tous les fichiers publiés, rien d’autre');
    for (const f of publies) assert.equal(liste.fichiers[f] || liste.sons[f], sha(lire(f)).slice(0, 16), f);
    // Seules différences avec le dépôt : l'empreinte écrite dans sw.js, et le départ groupé.
    assert.equal(sw.replace(`const EMPREINTE = '${empreinte}';`, "const EMPREINTE = '';"), fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8').replace(/\r\n/g, '\n'));
  });

  await check('Chaque son sort de son paquet identique à l’original du dépôt, à l’octet près', () => {
    const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'voix/index.json'), 'utf8'));
    const vus = new Set();
    for (const paquet of liste.paquets.filter((p) => p.t === 'sons')) {
      const contenu = ouvrir(paquet.n);
      assert.equal(contenu.get('').length, 0, `${paquet.n} : rien en trop à la fin`); contenu.delete('');
      assert.deepEqual([...contenu.keys()], paquet.f);
      for (const [chemin, corps] of contenu) { assert.ok(corps.equals(fs.readFileSync(path.join(ROOT, chemin))), chemin); assert.ok(!vus.has(chemin), `${chemin} rangé deux fois`); vus.add(chemin); }
    }
    let dates = 0;
    for (const [langue, marques] of [['fr', index.hf], ['dr', index.h]]) for (const id of Object.keys(index[langue])) {
      const chemin = `voix/${langue}/${id}.mp3`;
      assert.ok(vus.has(chemin), `${chemin} absent des paquets`);
      assert.equal(liste.sons[chemin].slice(0, 8), marques[id], `${chemin} : l’empreinte de voix/index.json`);
      dates += 1;
    }
    assert.equal(Object.keys(liste.sons).length, dates, 'un son daté par ligne de voix/index.json');
    assert.ok(dates > 3400, `${dates} sons`);
  });

  await check('Le code, les images et les voix amazighes aussi ; chaque nom de paquet porte l’empreinte de son contenu', () => {
    const vus = new Map();
    for (const paquet of liste.paquets) {
      assert.match(paquet.n, /^[a-z]+(-[a-z]+)?-\d+-[0-9a-f]{16}\.(txt|bin)$/);
      assert.equal(sha(lire(`paquets/${paquet.n}`)).slice(0, 16), /([0-9a-f]{16})\.\w+$/.exec(paquet.n)[1], paquet.n);
      assert.ok(lire(`paquets/${paquet.n}`).length < 1_700_000, `${paquet.n} : assez petit pour un réseau de téléphone`);
      const contenu = ouvrir(paquet.n); contenu.delete('');
      for (const [chemin, corps] of contenu) { assert.ok(corps.equals(lire(chemin)), chemin); vus.set(chemin, paquet.t); }
    }
    const FILES = vm.runInNewContext(`(${/const FILES = (\[[\s\S]*?\n\]);/.exec(sw)[1]})`);
    for (const f of FILES) { const chemin = f.slice(2) || 'index.html'; assert.equal(vus.get(chemin), chemin.startsWith('voix/') ? 'sons' : 'code', chemin); }
    assert.equal(vus.get('voix/index.json'), 'code');
    const manifeste = JSON.parse(lire('assets/manifest.json'));
    for (const f of [...manifeste.mulberry, ...manifeste.kalimati, ...manifeste.emoji]) assert.equal(vus.get(`assets/${f}`), 'images', f);
    assert.equal(vus.get('assets/fonts/NotoSansTifinagh-Regular.woff2'), 'images');
    for (const langue of ['shi', 'tzm', 'rif', 'zgh']) assert.equal(liste.paquets.filter((p) => p.t === 'amz' && p.f.every((f) => f.startsWith(`voix/${langue}/`))).length, 1, langue);
    assert.ok(liste.paquets.length < 80, `${liste.paquets.length} paquets`);
    console.log(`   ${liste.paquets.length} paquets : ${['code', 'images', 'sons', 'amz'].map((t) => `${liste.paquets.filter((p) => p.t === t).length} ${t}`).join(', ')}`);
  });

  await check('Refaire la publication donne les mêmes paquets, au même nom', () => {
    const avant = tous(site).filter((f) => f.startsWith('paquets/')).sort();
    fs.writeFileSync(path.join(site, 'sw.js'), sw.replace(empreinte, ''));
    fairePaquets(site);
    assert.deepEqual(tous(site).filter((f) => f.startsWith('paquets/')).sort(), avant);
    assert.equal(lire('sw.js').toString(), sw);
  });

  // ---------- Un tout petit site, abîmé de toutes les façons ----------
  const ecrire = (rel, corps) => { fs.mkdirSync(path.dirname(path.join(petit, rel)), { recursive: true }); fs.writeFileSync(path.join(petit, rel), corps); };
  const refaire = (index = { fr: { a: 'A' }, hf: { a: sha('son a').slice(0, 8) }, dr: {}, h: {} }) => {
    fs.rmSync(petit, { recursive: true, force: true });
    ecrire('sw.js', "const EMPREINTE = '';\nconst FILES = [\n  './', './index.html', './app.js', './modules/demarrage.js',\n];\n");
    ecrire('index.html', `page ${BALISE}`); ecrire('app.js', 'app'); ecrire('modules/demarrage.js', 'demarrage');
    ecrire('voix/index.json', JSON.stringify(index)); ecrire('voix/fr/a.mp3', 'son a'); ecrire('assets/manifest.json', JSON.stringify({ mulberry: ['mulberry/x.svg'], kalimati: [], emoji: [] })); ecrire('assets/mulberry/x.svg', '<svg/>');
  };
  await check('Un son qui n’est pas celui de voix/index.json arrête la publication', () => {
    refaire({ fr: { a: 'A' }, hf: { a: '00000000' }, dr: {}, h: {} });
    assert.throws(() => fairePaquets(petit), /voix\/fr\/a\.mp3/);
  });
  await check('La page publiée passe par modules/demarrage.js ; une page sans la balise attendue arrête la publication', () => {
    refaire(); fairePaquets(petit); const page = fs.readFileSync(path.join(petit, 'index.html'), 'utf8'); assert.equal(page, `page ${BALISE_LEGERE}`);
    refaire(); ecrire('index.html', 'page'); assert.throws(() => fairePaquets(petit), /balise/);
    const vraie = fs.readFileSync(path.join(site, 'index.html'), 'utf8'); assert.ok(vraie.includes(BALISE_LEGERE)); assert.ok(!vraie.includes(BALISE));
  });
  await check('Un paquet abîmé, une liste changée ou un fichier modifié après coup arrêtent la publication', () => {
    refaire(); fairePaquets(petit); verifierPaquets(petit);
    const [paquet] = tous(petit).filter((f) => /^paquets\/sons-/.test(f));
    for (const [rel, corps] of [[paquet, (b) => { b[b.length - 1] ^= 1; return b; }], ['app.js', () => Buffer.from('autre app')], [tous(petit).find((f) => /liste-/.test(f)), (b) => Buffer.from(b.toString().replace('app.js', 'apq.js'))]]) {
      refaire(); fairePaquets(petit);
      fs.writeFileSync(path.join(petit, rel), corps(fs.readFileSync(path.join(petit, rel))));
      assert.throws(() => verifierPaquets(petit), undefined, rel);
    }
  });
  await check('Un ancien sw.js, sans place pour l’empreinte, est publié tel quel, sans paquets', () => {
    refaire(); ecrire('sw.js', "const FILES = [\n  './app.js',\n];\n");
    assert.equal(fairePaquets(petit), null);
    assert.ok(!fs.existsSync(path.join(petit, 'paquets')));
  });
  await check('Un fichier de l’application absent arrête la publication', () => {
    refaire(); fs.rmSync(path.join(petit, 'app.js'));
    assert.throws(() => fairePaquets(petit), /app\.js/);
  });
} finally { fs.rmSync(site, { recursive: true, force: true }); fs.rmSync(petit, { recursive: true, force: true }); }

console.log(`\n🎉 test-paquets : OK (${count} contrôles).`);
