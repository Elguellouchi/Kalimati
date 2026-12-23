// test-lot-af.mjs — Lot AF (v11.01) : le mot en entier puis le bravo ; la voix Achird avant celle du téléphone.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const read = (path) => readFileSync(at(path), 'utf8');
const ok = (name) => console.log(`✓ ${name}`);
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// L AF-01 : la file. Chaque son attend la fin du précédent ; le bravo et la petite musique passent après le mot.
const Q = await import('../modules/file-voix.js');
const trace = [];
const son = (name, ms = 40) => () => new Promise((resolve) => { trace.push(`${name}>`); setTimeout(() => { trace.push(`<${name}`); resolve(true); }, ms); });
const reussite = async (demandes) => { trace.length = 0; demandes(); await Q.attendreSilence(5000); return trace.join(' '); };
const mot = (name) => Q.direDansOrdre(son(name), { key: name });
const bravo = (name) => Q.direDansOrdre(son(name), { key: name, bravo: true });
const musique = () => Q.jouerApresMots(() => { trace.push('musique>'); setTimeout(() => trace.push('<musique'), 20); return 30; });

assert.equal(await reussite(() => { mot('pomme'); bravo('bravo'); }), 'pomme> <pomme bravo> <bravo');
assert.equal(await reussite(() => { bravo('bravo'); mot('pomme'); }), 'pomme> <pomme bravo> <bravo', 'même si le jeu demande le bravo en premier');
assert.equal(await reussite(() => { musique(); bravo('bravo'); mot('pomme'); }), 'pomme> <pomme musique> <musique bravo> <bravo');
assert.equal(await reussite(() => { mot('pomme'); bravo('bravo'); bravo('puzzle fini'); }), 'pomme> <pomme puzzle fini> <puzzle fini', 'un seul bravo par réussite');
assert.equal(await reussite(() => { mot('pomme'); mot('pomme'); }), 'pomme> <pomme', 'deux touchers, une seule fois');
assert.equal(await reussite(() => { ['a', 'b', 'c', 'd', 'e'].forEach(mot); }), 'a> <a d> <d e> <e', 'enfant très rapide : pas de longue file');
trace.length = 0; mot('pomme'); bravo('bravo'); await wait(10); Q.viderFile(); await wait(150);
assert.ok(!trace.includes('bravo>'), 'changer d’écran arrête tout'); assert.equal(Q.voixOccupee(), false);
assert.equal(await reussite(() => { Q.direDansOrdre(() => { throw new Error('son cassé'); }); mot('pomme'); }), 'pomme> <pomme', 'un son cassé ne bloque pas la suite');
let bip = 0; mot('un'); Q.jouerSiSilence(() => { bip += 1; }); await Q.attendreSilence(); await wait(80); assert.equal(bip, 0, 'le bip se tait sur un mot');
Q.jouerSiSilence(() => { bip += 1; }); await wait(90); assert.equal(bip, 1);
ok('L AF-01 — le mot en entier, puis la musique et le bravo ; rien ne se chevauche');

// L AF-02 : aucun jeu ne parle hors de la file, ni ne colle « Bravo » devant le mot.
const files = [...readdirSync(at('modules')).filter((f) => f.endsWith('.js')).map((f) => `modules/${f}`), 'app.js', 'speech.js', 'media.js'];
for (const file of files) {
  const text = read(file);
  assert.doesNotMatch(text, /speak\(`Bravo[^`]*! ?\$\{/, `${file} : le mot doit être dit avant le bravo`);
  // On cherche la fabrication de la phrase, pas « speechSynthesis.speak( » : speech.js lui-même l'appelle sous un autre nom.
  if (!['speech.js', 'modules/ex-ortho.js'].includes(file)) assert.doesNotMatch(text, /speechSynthesis\.speak\(|new (?:\w+\.)?SpeechSynthesisUtterance/, `${file} : passer par speak()`);
  if (!['speech.js', 'modules/voice-ready.js'].includes(file)) assert.doesNotMatch(text, /new (?:\w+\.)?Audio\(/, `${file} : passer par playVoiceFile()`);
}
const widgets = read('modules/widgets.js');
const right = widgets.slice(widgets.indexOf('if (choice.correct) {'), widgets.indexOf('if (helped) markBoardHelped(gId);'));
assert.ok(right.indexOf('sayTargetWord(') > 0 && right.indexOf('sayTargetWord(') < right.indexOf('speak('), 'plateau : le mot avant le bravo');
assert.match(widgets, /await attendreSilence\(\);\s+if \(enPause\(\)\)[^\n]+\n\s+if \(!done/, 'le jeu suivant attend la fin des sons');
ok('L AF-02 — tous les jeux passent par la même file');

// L AF-03 : une phrase est dite avec les sons enregistrés, sans oublier un mot.
const { morceauxDarija } = await import('../modules/morceaux-darija.js');
const connus = new Set(['كملت', 'نغسل وجهي', 'شنو ندير من بعد', 'وري لي', 'تفاحة', 'و']);
const find = (t) => (connus.has(t.replace(/[.,!?:;«»…،؛؟"]/g, '').trim()) ? `son:${t}` : null);
const dit = (t) => morceauxDarija(t, find).map((x) => (x.file ? 'A' : 'T')).join('');
assert.equal(dit('كملت: نغسل وجهي. شنو ندير من بعد؟'), 'AAA');
assert.equal(dit('وري لي تفاحة'), 'AA');
assert.equal(dit('وري لي كلب'), 'T', 'un mot sans son : la phrase reste entière');
assert.equal(dit('و تفاحة'), 'T', 'pas de lettre seule dans une phrase');
assert.equal(dit('وري لي و'), 'AA', 'la lettre demandée à la fin');
assert.deepEqual(morceauxDarija('وري لي تفاحة يا آدم!', (t) => (/^يا$/.test(t) ? 'x' : find(t)), ['آدم']).map((x) => (x.file ? 'A' : 'T')).join(''), 'AAAT', 'seul le prénom est dit par le téléphone');
ok('L AF-03 — phrases en morceaux Achird');

// L AF-04 : speech.js en vrai, avec un faux téléphone. La voix du téléphone ne parle jamais si le son Achird existe,
// même quand la liste des voix arrive en retard, quand le son est lent, ou quand le mot est écrit autrement.
const index = JSON.parse(read('voix/index.json'));
const parle = []; const joue = [];
class FauxSon {
  constructor(url) { this.url = url; this.duration = 0.02; this.readyState = 0; }
  play() { joue.push(this.url); setTimeout(() => { this.onplaying?.(); setTimeout(() => this.onended?.(), 5); }, FauxSon.retard); return Promise.resolve(); }
  pause() {}
}
FauxSon.retard = 0;
const synth = { speaking: false, pending: false, resume() {}, cancel() {}, getVoices: () => [], addEventListener() {}, speak(u) { parle.push(u.text); setTimeout(() => u.onend?.(), 5); } };
Object.defineProperty(globalThis, 'window', { configurable: true, value: { speechSynthesis: synth, addEventListener() {} } });
globalThis.Audio = FauxSon;
globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
let retardListe = 0;
globalThis.fetch = async () => { await wait(retardListe); return { ok: true, json: async () => index }; };
const { setActiveLang } = await import('../modules/section-i18n.js');
const S = await import('../speech.js');
setActiveLang('dr');
const [id, texte] = Object.entries(index.dr).find(([, t]) => /أ/.test(t) && !/\s/.test(t) && t.length > 3);
retardListe = 300;
await S.speak(texte, { lang: 'ar' });
assert.deepEqual([parle.length, joue.length], [0, 1], 'liste des voix en retard : on l’attend');
// Le son joué dit bien ce texte, et son adresse porte son empreinte (jamais l'ancien son gardé dans le téléphone).
const sansSignes = (t) => t.replace(/[\u0640.,!?:;«»…،؛؟"]/g, ' ').replace(/\s+/g, ' ').trim();
const idJoue = (url) => { const [, trouve, marque] = /^\.\/voix\/dr\/(.+)\.mp3\?h=(.+)$/.exec(url) || []; const nom = decodeURIComponent(trouve || ''); assert.equal(marque, index.h[nom], `empreinte de ${url}`); return nom; };
assert.equal(sansSignes(index.dr[idJoue(joue[0])]), sansSignes(texte), 'le son du bon mot');
FauxSon.retard = 900; joue.length = 0;
await S.speak(texte, { lang: 'ar' });
assert.deepEqual([parle.length, joue.length], [0, 1], 'son lent : on l’attend');
FauxSon.retard = 0; joue.length = 0;
await S.speak(`${texte.replace(/أ/g, 'ا')} !`, { lang: 'ar' });
assert.deepEqual([parle.length, joue.length], [0, 1], 'autre écriture du même mot');
// Tous les textes enregistrés : aucun ne sort en voix du téléphone, par la consigne comme par la carte.
joue.length = 0;
for (const [key, text] of Object.entries(index.dr)) {
  await S.speak(text, { lang: 'ar' });
  assert.equal(sansSignes(index.dr[idJoue(joue.at(-1))]), sansSignes(text), `« ${text} » : un autre son est joué`);
  await S.sayCard({ id: key, fr: 'x', ar: text }, 'dr');
  assert.equal(idJoue(joue.at(-1)), key, `carte ${key} : un autre son est joué`);
}
assert.deepEqual(parle, [], 'voix du téléphone entendue alors que le son existe');
assert.equal(joue.length, Object.keys(index.dr).length * 2);
for (const key of Object.keys(index.dr)) assert.ok(existsSync(at(`voix/dr/${key}.mp3`)), key);
await S.speak('جملة ما مسجلاش حتى واحد', { lang: 'ar' });
assert.equal(parle.length, 1, 'sans son enregistré, la voix du téléphone parle : jamais muet');
ok(`L AF-04 — ${Object.keys(index.dr).length} textes darija : toujours la vraie voix, jamais celle du téléphone`);
assert.match(read('modules/ex-imitation.js'), /const validate = btn\(/, 'E.3 : le bouton de relecture ne plante plus');
ok('L AF-05 — E.3 : le bouton « Progrès relu par l’orthophoniste » marche');
// U.4 : chaque habit a un nom, et ce nom a un son ; un dessin seul n'est jamais lu.
const { WEATHER } = await import('../modules/contenu-niveaux.js');
const habits = read('modules/ex-next.js').match(/const CLOTHES = \{[^\n]*\n([^}]*)\}/)[1];
for (const [, , good] of WEATHER) for (const emoji of good) assert.ok(habits.includes(`'${emoji}': '`), `U.4 : ${emoji} n'a pas de nom`);
const avant = parle.length + joue.length;
await S.speak('🧥'); await S.speak('🧥'[1]);
assert.equal(parle.length + joue.length, avant, 'un dessin seul ne se lit pas');
ok('L AF-06 — U.4 dit le nom de l’habit ; un dessin seul n’est jamais lu');
// V.3 : une phrase demandée pendant le petit bip attend la fin du bip.
const F = await import('../modules/file-voix.js');
F.viderFile();
const ordre = [];
F.jouerSiSilence(() => ordre.push('bip', performance.now()));
await new Promise((r) => { setTimeout(r, 120); });
await F.direDansOrdre(() => { ordre.push('mot', performance.now()); return Promise.resolve(); });
assert.equal(ordre[0], 'bip'); assert.equal(ordre[2], 'mot');
assert.ok(ordre[3] - ordre[1] >= 230, 'le mot attend la fin du bip');
ok('L AF-07 — une phrase ne part jamais sur le petit bip');
// Téléphone qui ne signale jamais la fin d'une voix : on voit qu'elle ne parle plus, et le jeu continue.
const muet = { speaking: false, pending: false, paused: false, getVoices: () => [], addEventListener() {}, removeEventListener() {}, resume() {}, cancel() {}, speak() { this.speaking = true; setTimeout(() => { this.speaking = false; }, 500); } };
window.speechSynthesis = muet;
F.viderFile();
let debut = performance.now();
await S.speak('Phrase longue sans son enregistré, dite par le téléphone', { lang: 'fr', enFrancais: true });
let attendu = performance.now() - debut;
assert.ok(attendu >= 490 && attendu < 2400, // 2,5 s = la garde du téléphone muet, plus bas ; la limite pour cette phrase est de 11 s
  `fin de voix vue sans signal (${Math.round(attendu)} ms)`);
muet.speak = () => {};
debut = performance.now();
await S.speak('Une autre phrase longue que le téléphone ne dit pas du tout, jamais', { lang: 'fr' });
attendu = performance.now() - debut;
assert.ok(attendu < 5000, // garde à 2,5 s ; sans elle, 14 s. Large, pour ne pas crier sur un ordinateur lent
  `voix qui ne part jamais (${Math.round(attendu)} ms)`);
ok('L AF-08 — un téléphone qui ne signale pas la fin d’une voix ne bloque pas le jeu');
process.exit(0);
