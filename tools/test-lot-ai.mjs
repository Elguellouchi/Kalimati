// test-lot-ai.mjs — Lot AI : en darija, l'arabe classique ne sort jamais si la phrase existe en darija.
// Défaut du 22/12/2026 (capture d'Aziz) : les 8 étapes des dents sortaient en arabe classique alors que leur darija existait.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const mod = (p) => import(pathToFileURL(path.join(ROOT, p)).href);
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
const ok = (t) => console.log(`✅ ${t}`);

const { DARIJA, phraseDarija, cleDarija } = await mod('modules/phrases-darija.js');
const repli = await mod('modules/arabe-repli.js');
const { loadArabicTexts, toArabic } = await mod('modules/texte-arabe.js');
await loadArabicTexts();
const { exTx } = await mod('modules/ex-i18n.js');
const LATIN = /[A-Za-z\u00C0-\u024F]/;

// L AI-01 : chaque phrase qui a une darija sort en darija, par tous les chemins, quelle que soit l'apostrophe.
assert.ok(DARIJA.length >= 100, `${DARIJA.length} phrases darija lues`);
let cas = 0;
for (const [fr, dr] of DARIJA) {
  assert.ok(!LATIN.test(dr), `darija avec des lettres latines : ${fr}`);
  for (const forme of new Set([fr, fr.replace(/'/g, '’'), fr.replace(/’/g, "'")])) {
    assert.equal(phraseDarija(forme), dr, `phrase introuvable : ${forme}`);
    assert.equal(repli.stepWord(forme, null, 'dr', 'arabe'), dr, `étape : « ${forme} »`);
    assert.equal(repli.arabicFallback(forme, 'dr'), dr, `repli : « ${forme} »`);
    assert.equal(toArabic(forme, 'dr'), dr, `écran : « ${forme} »`);
    cas += 4;
  }
}
ok(`L AI-01 — ${DARIJA.length} phrases darija : elles passent avant l'arabe classique par tous les chemins (${cas} lectures)`);

// L AI-02 : aucune étape, aucune phrase de repli ne garde l'arabe classique si sa darija existe.
const fautes = Object.entries(repli.PHRASES_AR).filter(([fr, ar]) => phraseDarija(fr) && (repli.arabicFallback(fr, 'dr') === ar || exTx(fr, 'dr') === ar));
assert.deepEqual(fautes, [], 'arabe classique rendu alors que la darija existe');
const couvertes = Object.keys(repli.PHRASES_AR).filter((fr) => phraseDarija(fr)).length;
assert.ok(couvertes === Object.keys(repli.PHRASES_AR).length, `phrases de repli couvertes par la darija : ${couvertes}`);
ok(`L AI-02 — ${couvertes} phrases sur ${Object.keys(repli.PHRASES_AR).length} du repli classique sortent en darija`);

// L AI-03 : en arabe classique (langue choisie), rien ne change.
for (const [fr, ar] of Object.entries(repli.STEPS_AR)) { assert.equal(repli.stepWord(fr, null, 'ar'), ar); assert.equal(repli.arabicFallback(fr, 'ar'), ar); }
ok(`L AI-03 — langue « arabe » : les ${Object.keys(repli.STEPS_AR).length} étapes restent en arabe classique`);

// L AI-04 : les routines montrées à l'enfant, étape par étape (dents, toilettes, douche, cheveux, ongles, ablutions, lit).
const { SEQUENCES } = await mod('modules/content.js');
const sched = read('modules/ex-schedule.js');
const routines = [...sched.slice(sched.indexOf('const WUDU'), sched.indexOf('const toilets')).matchAll(/\['[^']*', (['"])(.*?)\1\]/g)].map((m) => [m[2], null]);
assert.ok(routines.length >= 35, `petites étapes bien trouvées dans ex-schedule.js : ${routines.length}`);
assert.equal(SEQUENCES['W.3'].length, 8, 'les 8 étapes des dents');
for (const suite of Object.values(SEQUENCES)) routines.push(...suite.map(([, fr, extra]) => [fr, extra]));
assert.deepEqual(routines.filter(([fr, extra]) => !(extra && extra.ar) && !phraseDarija(fr)).map(([fr]) => fr), [], 'étape sans aucune darija');
const classiques = routines.filter(([fr, extra]) => !(extra && extra.ar) && phraseDarija(fr) && repli.stepWord(fr, extra, 'dr') !== phraseDarija(fr));
assert.deepEqual(classiques, []);
for (const [fr, extra] of SEQUENCES['W.3'].map(([, a, b]) => [a, b])) assert.equal(repli.stepWord(fr, extra, 'dr'), phraseDarija(fr), `dents : « ${fr} »`);
ok(`L AI-04 — ${routines.length} étapes de routines lues, les 8 étapes des dents en darija`);

// L AI-05 : plus aucun code ne lit les tables classiques sans passer par la darija.
for (const f of fs.readdirSync(path.join(ROOT, 'modules')).filter((x) => x.endsWith('.js') && x !== 'arabe-repli.js')) {
  const code = read(`modules/${f}`).replace(/\/\/.*$/gm, '');
  assert.ok(!/\b(?:STEPS_AR|PHRASES_AR)\b/.test(code), `${f} lit une table classique sans demander la darija`);
  for (const m of code.matchAll(/\barabicFallback\(((?:[^()]|\([^()]*\))*)\)/g)) assert.ok(m[1].replace(/\([^()]*\)/g, '').includes(','), `${f} : arabicFallback sans langue`);
}
assert.ok(read('sw.js').includes("'./modules/phrases-darija.js'"), 'phrases-darija.js précaché');
ok('L AI-05 — les tables classiques ne se lisent que par la règle « darija d\'abord »');

// L AI-06 : la voix. Chaque phrase darija d'une étape a son enregistrement, sauf la liste connue (en fabrication).
const EN_FABRICATION = new Set(JSON.parse(read('tools/voix-en-fabrication.json')));
const nu = (t) => String(t).replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"()]/g, ' ').replace(/\s+/g, ' ').trim();
const sons = new Set(Object.values(JSON.parse(read('voix/index.json')).dr).map(nu));
const muettes = Object.keys(repli.STEPS_AR).map(phraseDarija).filter((dr) => dr && !sons.has(nu(dr)) && !EN_FABRICATION.has(dr));
assert.deepEqual(muettes, [], 'étape en darija sans son enregistré');
assert.deepEqual(routines.map(([fr, extra]) => repli.stepWord(fr, extra, 'dr')).filter((dr) => !sons.has(nu(dr)) && !EN_FABRICATION.has(dr)), [], 'étape d’une routine ou d’une suite d’images sans son enregistré');
const acceptes = new Set(Object.values(JSON.parse(read('tools/sons-valides.json'))).map(([texte]) => nu(texte)));
for (const dr of EN_FABRICATION) assert.ok(!acceptes.has(nu(dr)), `« ${dr} » a son son accepté : le retirer de tools/voix-en-fabrication.json`);
ok(`L AI-06 — les étapes passées en darija ont leur son Achird (${EN_FABRICATION.size} textes en fabrication)`);
assert.equal(cleDarija('  L’EAU  '), "l'eau");
console.log('\n🎉 test-lot-ai : OK (6 vérifications).');
