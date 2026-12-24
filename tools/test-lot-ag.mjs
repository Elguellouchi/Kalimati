// test-lot-ag.mjs — Lot AG (v11.06) : la voix hors des jeux (routines, hygiène, histoires, coin calme, étoiles).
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
// 11.07 (réponse 9 d'Aziz) : « Calme » = هادي, le même mot qu'ailleurs (avant : هادئ, arabe classique).
assert.match(calm, /getChildGender\(\) === 'boy' \? 'برافو، أنا هادي' : 'برافو، أنا هادية'/);
assert.match(calm, /await attendreSilence\(\d+\); if \(overlay && overlay === opened\) closeCalm\(\)/);
ok('L AG-03 — étoiles et coin calme : phrases justes, dites en entier');

// L AG-04 : une carte sans mot arabe ne demande plus un fichier son qui n'existe pas.
assert.match(read('speech.js'), /const text = spokenText\(card, key\);\n\s+if \(!text\) return null;/);
ok('L AG-04 — jamais de son demandé pour une carte sans mot arabe');
// L AG-05 : « ختي / خويا » se dit avec deux sons enregistrés.
const { morceauxDarija } = await import('../modules/morceaux-darija.js');
assert.deepEqual(morceauxDarija('ختي / خويا', (x) => (/^(ختي|خويا)$/.test(x) ? `${x}.mp3` : null), []).map((x) => x.file), ['ختي.mp3', 'خويا.mp3']);
// 11.07 : une étape « … 3 مرات » a son propre son, accepté par Aziz. Dans une phrase, elle garde ce son-là. Sans ce son, le chiffre est dit en darija.
const connus = (...l) => (x) => (l.includes(x.replace(/[.!؟:،]+$/, '')) ? x.replace(/[.!؟:،]+$/, '') : null);
const suite = 'كملت: نغسل وجهي 3 مرات. شنو ندير من بعد؟';
assert.deepEqual(morceauxDarija(suite, connus('كملت', 'نغسل وجهي 3 مرات', 'نغسل وجهي تلاتة مرات', 'شنو ندير من بعد'), []).map((x) => x.file), ['كملت', 'نغسل وجهي 3 مرات', 'شنو ندير من بعد']);
assert.deepEqual(morceauxDarija(suite, connus('كملت', 'نغسل وجهي تلاتة مرات', 'شنو ندير من بعد'), []).map((x) => x.file), ['كملت', 'نغسل وجهي تلاتة مرات', 'شنو ندير من بعد']);
ok('L AG-05 — une carte à deux mots (sœur / frère) prend deux sons');

// L AG-06 : la voix française ne parle jamais par défaut en darija ni en arabe. Faux téléphone : on note texte et langue.
const dits = [];
const synth = { speaking: false, pending: false, resume() {}, cancel() {}, getVoices: () => [], addEventListener() {}, speak(u) { dits.push([u.lang.slice(0, 2), u.text]); setTimeout(() => u.onend?.(), 2); } };
Object.defineProperty(globalThis, 'window', { configurable: true, value: { speechSynthesis: synth, addEventListener() {} } });
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
globalThis.fetch = async () => ({ ok: true, json: async () => ({ fr: {}, dr: {} }) });
const { setActiveLang } = await import('../modules/section-i18n.js');
const { setNomsProfil } = await import('../modules/morceaux-darija.js');
const S = await import('../speech.js');
setNomsProfil(() => ['Sami']);
S.setCardCatalog([{ id: 'c1', fr: 'Tonton Karim' }]);
const dit = async (text, options) => { dits.length = 0; await S.speak(text, options); return dits.map((d) => d.join(' ')); };
for (const lang of ['dr', 'ar']) {
  setActiveLang(lang);
  for (const options of [undefined, { lang: 'fr' }, { lang: 'ar' }, { lang }]) {
    const said = await dit('Choisis un autocollant.', options);
    assert.ok(said.length === 1 && said[0].startsWith('ar ') && !LATIN.test(said[0].slice(3)), `${lang} ${JSON.stringify(options)} → ${said}`);
  }
  assert.deepEqual(await dit('Zorglub invente une phrase oubliée'), [], 'phrase oubliée : jamais lue en français');
  assert.ok(S.textesFrancaisNonDits().includes('Zorglub invente une phrase oubliée'), 'phrase oubliée : notée dans la liste des manques');
  assert.deepEqual(await dit('Tonton Karim'), ['fr Tonton Karim'], 'une carte écrite par le parent reste dite');
  for (const said of [await dit('Bravo Sami'), await dit('Bravo Sami, c’est bien')]) assert.ok(said.includes('fr Sami') && !said.join().includes('Bravo'), `le prénom reste dit : ${said}`);
  assert.deepEqual(await dit('Bonjour', { lang: 'fr', enFrancais: true }), ['fr Bonjour'], 'français demandé exprès');
}
setActiveLang('fr');
assert.deepEqual(await dit('Choisis un autocollant.'), ['fr Choisis un autocollant.'], 'en français, rien ne change');
// L AG-04 en vrai : la liste des sons est chargée (vide) ; sans mot arabe, aucune adresse de son n'est inventée.
assert.equal(S.defaultVoiceUrl({ id: 'carte-sans-arabe', fr: 'Zorglub' }, 'dr'), null, 'carte sans mot arabe : aucun fichier demandé');
assert.equal(S.defaultVoiceUrl({ id: 'carte-sans-arabe', fr: 'Zorglub', ar: '' }, 'dr'), null);
ok('L AG-06 — en darija et en arabe, la voix française ne parle que si on le demande exprès');
process.exit(0);
