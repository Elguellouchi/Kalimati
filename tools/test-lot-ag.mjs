// test-lot-ag.mjs — Lot AG (v11.02) : la voix hors des jeux (routines, hygiène, histoires, coin calme, étoiles).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const ok = (name) => console.log(`✓ ${name}`);
const LATIN = /[A-Za-z\u00C0-\u024F]{2,}/;
const t = await import('../modules/texte-arabe.js');
await t.loadArabicTexts();
const dr = (fr) => t.toArabic(fr, 'dr');

// L AG-01 : chaque page des histoires est dite en darija, en lettres arabes (avant : arabe classique, et une page en lettres latines).
const stories = [...read('modules/stories.js').matchAll(/P\('[^']*', '[^']*', '([^']+)'\)/g)].map((m) => m[1]);
assert.equal(stories.length, 30);
for (const page of stories) assert.ok(!LATIN.test(dr(page)), `histoire en lettres latines : ${page}`);
assert.equal(dr('Marra nti, marra ana.'), 'مرة ليك، مرة ليا.', 'pour une fille comme pour un garçon');
ok('L AG-01 — les 30 pages des histoires sont dites en darija');

// L AG-02 : petites étapes des routines.
const sched = read('modules/ex-schedule.js');
const steps = [...sched.slice(sched.indexOf('const WUDU'), sched.indexOf('const toilets')).matchAll(/\['[^']*', '([^']+)'\]/g)].map((m) => m[1]);
assert.ok(steps.length >= 39);
for (const step of steps) assert.ok(!LATIN.test(dr(step)), step);
assert.equal(dr('Enlever mes vêtements sales'), 'نحيد حوايجي');
assert.equal(dr('Vérifier que l’eau est tiède avec la main'), 'نقلب الما واش دافي');
assert.equal(t.toArabic('Enlever mes vêtements sales', 'ar'), 'خلع الملابس المتسخة', 'en arabe classique, rien ne change');
ok(`L AG-02 — ${steps.length} petites étapes des routines : darija en darija, classique en arabe`);

// L AG-03 : la phrase des étoiles ne contient plus un nombre mal accordé, et peut avoir un seul son.
assert.equal(dr('Encore quelques étoiles'), 'مازال خاصك نجوم');
assert.doesNotMatch(read('modules/rewards-kids.js'), /speak\(`Encore \$\{/);
// Coin calme : la phrase suit l'enfant (garçon, fille) et n'est plus coupée par la fermeture.
const calm = read('modules/calm.js');
assert.match(calm, /getChildGender\(\) === 'boy' \? 'برافو، أنا هادئ' : 'برافو، أنا هادئة'/);
assert.match(calm, /await attendreSilence\(\d+\); if \(overlay && overlay === opened\) closeCalm\(\)/);
ok('L AG-03 — étoiles et coin calme : phrases justes, dites en entier');

// L AG-04 : une carte sans mot arabe ne demande plus un fichier son qui n'existe pas.
assert.match(read('speech.js'), /const text = spokenText\(card, key\);\n\s+if \(!text\) return null;/);
ok('L AG-04 — jamais de son demandé pour une carte sans mot arabe');
// L AG-05 : « ختي / خويا » se dit avec deux sons enregistrés.
const { morceauxDarija } = await import('../modules/morceaux-darija.js');
assert.deepEqual(morceauxDarija('ختي / خويا', (x) => (/^(ختي|خويا)$/.test(x) ? `${x}.mp3` : null), []).map((x) => x.file), ['ختي.mp3', 'خويا.mp3']);
ok('L AG-05 — une carte à deux mots (sœur / frère) prend deux sons');
process.exit(0);
