// test-lot-al-out.mjs — Lot AL, groupe OUT : automates, coques mobiles, page « découvrir » et outils qui pourraient écraser un travail validé.
// Usage : node tools/test-lot-al-out.mjs (aucun réseau ; écrit seulement dans un dossier temporaire).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8');
const ok = (name) => console.log(`✓ ${name}`);
const run = (args, options = {}) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8', timeout: 60000, env: { ...process.env, OPENAI_API_KEY: '' }, ...options });
const temp = mkdtempSync(path.join(tmpdir(), 'kalimati-out-'));
process.on('exit', () => rmSync(temp, { recursive: true, force: true }));

// ---- 1. Automates GitHub ----
{
  // Une étape commence par « - name: » ou « - uses: » au même niveau.
  const steps = (yaml) => yaml.split(/\n(?= {6}- )/);
  const nameOf = (step) => (/- (?:name|uses): (.*)/.exec(step) || [])[1] || '';
  for (const file of readdirSync(path.join(ROOT, '.github/workflows'))) {
    for (const step of steps(read(`.github/workflows/${file}`))) {
      const script = /\n\s+run: \|\n([\s\S]*)/.exec(step)?.[1] || '';
      if (/\S\s*\|\s*(?:tail|tee|head)\b/.test(script)) assert.match(script, /set -o pipefail/, `${file} « ${nameOf(step)} » : sans pipefail, un échec passe en vert (A22-01)`);
    }
  }
  const [head, ...rest] = steps(read('.github/workflows/ios-testflight.yml'));
  assert.doesNotMatch(head, /secrets\./, 'aucun secret pour tout le travail iOS (A22-02)');
  const withSecret = rest.filter((step) => /secrets\./.test(step)).map(nameOf);
  assert.equal(withSecret.length, 3, `étapes iOS avec une clé : ${withSecret.join(' · ')}`);
  for (const step of rest) if (/npm ci|npm test|- uses:/.test(step)) assert.doesNotMatch(step, /secrets\./, `« ${nameOf(step)} » ne doit voir aucune clé (A22-02)`);

  const pages = read('.github/workflows/pages.yml');
  const at = (re) => { const i = pages.search(re); assert.ok(i >= 0, `pages.yml : ${re} absent (A22-03)`); return i; };
  assert.ok(at(/working-directory: \.pages-main\n\s+run: npm ci && npm test/) < at(/tools\/build-pages\.mjs/), 'la version principale est testée avant d’être assemblée (A22-03)');
  assert.ok(at(/tools\/e2e\/critical-flows\.spec\.mjs/) < at(/deploy-pages/), 'le site assemblé est ouvert avant d’être publié (A22-03)');
  ok('automates : échec visible, clés Apple limitées à 3 étapes, essais avant publication');
}

// ---- 2. Coques mobiles et page « découvrir » ----
{
  const project = read('mobile/ios/App/App.xcodeproj/project.pbxproj');
  for (const lang of ['fr', 'ar']) {
    assert.match(project, new RegExp(`${lang}\\.lproj/InfoPlist\\.strings`), `${lang} : textes de permission rattachés au projet Xcode (A22-08)`);
    const strings = read(`mobile/ios/App/App/${lang}.lproj/InfoPlist.strings`);
    for (const key of ['NSMicrophoneUsageDescription', 'NSCameraUsageDescription', 'NSPhotoLibraryUsageDescription']) assert.match(strings, new RegExp(`${key}"? = ".{20,}";`), `${lang} ${key}`);
  }
  const defined = new Set([...project.matchAll(/^\t\t([0-9A-F]{24}) .*= \{/gm)].map((m) => m[1]));
  for (const [id] of project.matchAll(/A1002200000000000000000\d/g)) assert.ok(defined.has(id), `référence Xcode sans objet : ${id}`);
  for (const file of ['mobile/.gitignore', 'mobile/android/.gitignore']) for (const mask of ['*.jks', '*.keystore']) assert.ok(read(file).split(/\r?\n/).includes(mask), `${file} : ${mask} (A22-33)`);
  assert.ok(read('mobile/.gitignore').includes('*.p8'), 'clé Apple ignorée par git (A22-33)');

  const fr = read('decouvrir/index.html');
  assert.match(fr, /\+1/, 'la page dit que le compteur d’installations part (A22-12)');
  assert.doesNotMatch(fr, /(?:rien|aucune donnée) ne (?:sort|part)[^.]{0,40}(?:jamais|du téléphone)\s*\./i, 'pas de promesse absolue tant qu’un « +1 » part tout seul (A22-12)');
  assert.match(read('decouvrir/ar/index.html'), /\+1/, 'même vérité en arabe (A22-12)');
  const redirects = JSON.parse(read('vercel.json')).redirects;
  for (const source of ['/decouvrir', '/decouvrir/ar', '/essai/decouvrir', '/essai/decouvrir/ar']) assert.equal(redirects.find((r) => r.source === source)?.destination, `${source}/`, `${source} sans barre finale (A22-13)`);
  ok('mobile et « découvrir » : permissions en arabe, clés ignorées, texte vrai, adresses');
}

// ---- 3. Outils de voix : un son livré n'est jamais remplacé ----
{
  const { motsAFaire } = await import('./generate-darija-voices.mjs');
  const words = [{ wordId: 'w-a', dr_ar: 'خبز' }, { wordId: 'w-b', dr_ar: 'ما' }, { wordId: 'w-c', dr_ar: 'حليب' }, { wordId: 'w-d', dr_ar: 'حليب' }, { wordId: 'w-e', dr_ar: 'لوز' }];
  const { aFaire, gardes, total } = motsAFaire(words, { 'jeu-pain': 'خبز' }, (id) => id === 'w-b', 1);
  assert.deepEqual([aFaire.map((w) => w.wordId), gardes.map((w) => w.wordId), total], [['w-c'], ['w-b'], 2], 'mot déjà dit ou fichier présent : laissé (A23-01) ; la limite vient après le tri (A23-03)');

  const { choisir } = await import('./preparer-voix-jeux-dr.mjs');
  const pack = [{ id: 'jeu-a' }, { id: 'jeu-b' }, { id: 'jeu-c' }];
  const present = (id) => id !== 'jeu-c';
  assert.deepEqual(choisir(pack, present).aEcrire.map((k) => k.id), ['jeu-c'], 'un paquet n’écrase aucun son présent (A23-04)');
  assert.deepEqual(choisir(pack, present, ['jeu-b']).aEcrire.map((k) => k.id), ['jeu-b', 'jeu-c'], 'un son nommé peut être remplacé (A23-04)');

  const { defaut } = await import('./mesurer-voix.mjs');
  assert.equal(defaut('بغيت نرتاح', [0.9, 0.1, 1.26]), 'long silence au milieu de la phrase', 'A23-21');
  assert.equal(defaut('بغيت نرتاح', [0.9, 0.1, 0.6]), '');
  assert.equal(defaut('برافو، زوين بزاف', [1.4, 0.1, 1.3]), '', 'une virgule écrite permet une pause (A23-21)');

  const tool = path.join(temp, 'depot');
  for (const dir of ['tools', 'voix/dr']) mkdirSync(path.join(tool, dir), { recursive: true });
  writeFileSync(path.join(tool, 'package.json'), '{"type":"module"}');
  for (const file of ['mesurer-voix.mjs', 'empreintes-voix.mjs', 'lance-directement.mjs']) writeFileSync(path.join(tool, 'tools', file), read(`tools/${file}`));
  writeFileSync(path.join(tool, 'voix/index.json'), JSON.stringify({ fr: {}, dr: { 'w-neuf': 'تسعود' }, h: {}, hf: {} }));
  const measured = run([path.join(tool, 'tools/mesurer-voix.mjs')]);
  assert.equal(measured.status, 1, 'son sans empreinte : refus (A23-22)');
  assert.match(measured.stderr, /empreintes-voix\.mjs/, 'et la phrase dit quoi lancer (A23-22)');
  const link = path.join(temp, 'raccourci');
  try { symlinkSync(tool, link, 'dir'); } catch { /* Windows sans droit de créer un raccourci : essai sauté */ }
  if (existsSync(link)) assert.equal(run([path.join(link, 'tools/mesurer-voix.mjs')]).status, 1, 'lancé par un raccourci, l’outil travaille vraiment (A23-30)');
  ok('voix : rien de livré n’est remplacé, trous signalés, outil lancé par un raccourci');
}

// ---- 4. Lexique et textes : les corrections faites à la main restent ----
{
  const { LEXIQUE } = await import('../modules/lexique-data.js');
  const { canonicalRevision } = await import('../modules/lexique-import.js');
  assert.equal(LEXIQUE.revision, canonicalRevision(LEXIQUE.categories, LEXIQUE.words), 'le numéro du lexique suit son contenu : relancer tools/import-lexique.mjs (A23-13)');
  assert.ok(LEXIQUE.words.some((w) => w.wordId === 'w-nombres-neuf'), 'le nombre neuf est là (A23-09)');
  const empty = path.join(temp, 'vide.txt');
  writeFileSync(empty, '# aucun prénom\n');
  const imported = run(['tools/import-lexique.mjs', '--forbidden', empty, '--output', path.join(temp, 'mots.js'), '--missing-output', path.join(temp, 'manquants.csv')]);
  assert.notEqual(imported.status, 0, 'une liste de prénoms interdits vide ne contrôle rien : refus (A23-14)');
  assert.ok(!existsSync(path.join(temp, 'mots.js')), 'et rien n’est écrit');
  const draft = run(['tools/build-lexique-draft.mjs', '--sortie', 'lexique']);
  assert.notEqual(draft.status, 0, 'le brouillon ne s’écrit jamais dans lexique/ (A23-08)');

  const { readCorrections } = await import('./generer-mots-jeux-dr.mjs');
  assert.throws(() => readCorrections('fr;dr\npomme;تفاح\n'), undefined, 'feuille de corrections dans une autre forme : refus (A23-29)');

  const { aTraduire, ajouter, tableActuelle } = await import('./traductions-gardees.mjs');
  const file = "// relu\nexport const TX_X = {\n  'a': 'الطواليط', // choisi par Aziz\n  'b': 'l\\'eau'\n};\nexport const AUTRE = {\n  'z': '1',\n};\n";
  assert.deepEqual(aTraduire({ a: 'Toilettes', b: 'Eau', c: 'Pain' }, tableActuelle(file, 'TX_X')), { c: 'Pain' }, 'seuls les textes absents sont envoyés (A23-06)');
  const next = ajouter(file, 'TX_X', { a: 'AUTRE CHOSE', c: 'خبز' });
  assert.deepEqual(tableActuelle(next, 'TX_X'), { a: 'الطواليط', b: 'l\'eau', c: 'خبز' }, 'un texte relu n’est jamais remplacé (A23-06)');
  assert.ok(next.includes('// choisi par Aziz') && next.endsWith("export const AUTRE = {\n  'z': '1',\n};\n"), 'le reste du fichier ne bouge pas');
  for (const args of [['tools/gen-darija-i18n.mjs', '--graphie', 'arabe'], ['tools/gen-clinic-i18n.mjs', '--langue', 'ar'], ['tools/gen-world-i18n.mjs', '--langue', 'de']]) {
    const dry = run(args);
    assert.equal(dry.status, 0, `${args[0]} : sans --ecrire, il dit seulement ce qui manque\n${dry.stderr}`);
    assert.match(dry.stdout, /rien à faire|rien écrit/i);
    assert.doesNotMatch(read(args[0]), /[A-Z]:\\|fille de \d|améliore ces traductions darija/, `${args[0]} : ni adresse du PC, ni description de l’enfant, ni mauvaise langue (A23-07, A23-41)`);
  }

  const { feuille, lireCorrections } = await import('./liste-arabe-classique.mjs');
  const sheet = feuille().replace(/\| \|\n/, '| نوكّل |\n');
  assert.equal(lireCorrections(sheet).size, 1);
  assert.equal(feuille(lireCorrections(sheet)), sheet, 'la correction écrite dans la feuille est reprise (A23-38)');
  assert.match(read('tools/enrich-locales.mjs'), /!entry\.grammar\)[\s\S]*!entry\.disambiguation\)/, 'une note corrigée par un relecteur reste (A23-39)');
  for (const name of readdirSync(path.join(ROOT, 'locales'))) assert.doesNotMatch(read(`locales/${name}`), /soigne/i, `locales/${name} (A23-18)`);
  ok('lexique et traductions : révision juste, liste vide refusée, corrections gardées');
}

// ---- 5. Contrôles trompeurs : un contrôle qui n'a rien lu échoue ----
{
  const { lire, strip } = await import('./quality-metrics.mjs');
  const code = "const a = /['\"`{]/g; const b = `x ${f({ c: `}` })} {`; try { g(); } catch { /* rien */ } const d = 4 / 2; // }\n";
  const clean = strip(code);
  assert.deepEqual([clean.split('{').length - 1, clean.split('}').length - 1, clean.length], [3, 3, code.length], 'expressions régulières et gabarits lus (A23-19)');
  assert.match(clean, /catch\s*\{\s*\}/, 'le « catch » vide se voit (A23-19)');
  assert.throws(() => lire('if (a) { b();', 'x.js'), /x\.js/, 'fichier mal lu : erreur, jamais « 0 défaut » (A23-19)');

  const other = path.join(temp, 'autre.json');
  writeFileSync(other, '{"a":1}');
  const journal = path.join(temp, 'journal.json');
  writeFileSync(journal, '{"totals":{"uniqueIssues":0},"blockersToFixFirst":[]}');
  for (const args of [[], [path.join(temp, 'absent.json'), '--strict'], [other]]) {
    const gate = run(['tools/audit-error-log-preflight.mjs', ...args]);
    assert.equal(gate.status, 1, `journal ${args[0] || 'non donné'} : rien vérifié, donc échec (A23-20)`);
    assert.doesNotMatch(gate.stdout, /Feu vert/);
  }
  assert.equal(run(['tools/audit-error-log-preflight.mjs', journal]).status, 0, 'un vrai journal vide donne le feu vert (A23-20)');

  const zeroRed = read('tools/audit-zero-red.mjs');
  for (const part of ["list('css'", "list('decouvrir'", 'rgba?', 'hsla?']) assert.ok(zeroRed.includes(part), `« pas de rouge » : ${part} (A23-24)`);
  const audit = read('tools/audit-global.mjs');
  for (const part of ['AIza', 'fetchWithTimeout', "'h', 'hf'"]) assert.ok(audit.includes(part), `grand contrôle : ${part} (A23-23)`);
  // 11.07 : sur la machine Apple, les outils Ruby installés dans mobile/vendor contiennent un faux jeton d'exemple. L'envoi à TestFlight
  // s'arrêtait là. Ils ne sont pas à nous : ignorés. Un jeton partout ailleurs, même juste à côté, est toujours trouvé.
  const copie = path.join(temp, 'copie-audit'); mkdirSync(path.join(copie, 'tools'), { recursive: true }); mkdirSync(path.join(copie, 'mobile/vendor/bundle'), { recursive: true });
  for (const nom of readdirSync(ROOT)) if (!['tools', 'mobile', 'node_modules', '.git'].includes(nom)) symlinkSync(path.join(ROOT, nom), path.join(copie, nom));
  writeFileSync(path.join(copie, 'tools/audit-global.mjs'), audit);
  const jeton = `# ${'eyJhbGci'}${'OiJIUzI1NiIsInR5cCI6IkpXVCJ9abcdef'}`; const secrets = () => run([path.join(copie, 'tools/audit-global.mjs')], { cwd: copie }).stdout.split('\n').filter((l) => l.startsWith('❌ Secret')).map((l) => l.split(' dans ')[1]).sort();
  writeFileSync(path.join(copie, 'mobile/vendor/bundle/client.rb'), jeton);
  assert.deepEqual(secrets(), [], 'un outil installé par la machine Apple n’arrête plus l’envoi');
  for (const f of ['mobile/client.rb', 'mobile/vendor.rb', 'tools/essai.md']) writeFileSync(path.join(copie, f), jeton);
  assert.deepEqual(secrets(), ['./mobile/client.rb', './mobile/vendor.rb', './tools/essai.md'], 'un secret à nous est toujours trouvé');
  assert.match(read('mobile/.gitignore'), /^vendor\/$/m, 'mobile/vendor n’entre jamais dans le dépôt');
  ok('contrôles : code vraiment lu, journal absent refusé, rouge cherché partout, secrets cherchés chez nous seulement');
}

// ---- 6. Outils Python : ils n'écrivent qu'avec --ecrire (lecture seule, Python n'est pas toujours installé) ----
{
  for (const file of ['scripts/build_assets.py', 'scripts/build_darija_lexicon.py', 'tools/comparer-mots-jeux-doda.py', 'tools/generate-amazigh-voices.py']) assert.match(read(file), /--ecrire/, file);
  assert.match(read('scripts/build_assets.py'), /disparaîtraient/, 'une liste d’images ne perd aucun mot (A23-25)');
  assert.match(read('tools/generate-amazigh-voices.py'), /def next_version[\s\S]*previous\.get\("version", 0\)/, 'le numéro du pack monte (A23-31)');
  assert.ok(!existsSync(path.join(ROOT, 'scripts/gen_piper_voices.py')), 'l’outil des anciennes voix est parti (A23-01)');
  ok('outils Python : garde en place');
}
console.log('test-lot-al-out : OK');
