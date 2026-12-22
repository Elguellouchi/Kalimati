// test-lot-ak.mjs — Lot AK : morceaux de consigne en darija. Tout ou rien, et jamais dans le mode arabe.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const ok = (m) => console.log(`✅ ${m}`);
const { PARTIES, COULEURS, POSITIONS, TAILLES, partieDarija } = await import('../modules/consignes-darija.js');
const { CAT_AR, FN_AR, PLACE_AR, COLOR_AR } = await import('../modules/arabe-repli.js');

// L AK-02 : le mécanisme, avec une petite liste d'essai.
const essai = { PARTIES: { 'un fruit': 'A', 'ce qu’on trouve à l’école': 'B' }, COULEURS: { rouge: 'C' }, POSITIONS: { dans: 'D' }, TAILLES: { 'grand|': 'E', 'petit|vert': 'F' } };
const nom = (m) => (m === 'chat' ? 'مشة' : null);
for (const [fr, attendu] of [['un fruit', 'A'], ["ce qu'on trouve à l'école", 'B'], ['quelque chose de couleur rouge', 'شي حاجة C'], ['un fruit de couleur rouge', 'A C'], ['un fruit de couleur vert', null], ['grand chat', 'E مشة'], ['petit chat sur fond vert', 'F مشة'], ['petit chat', null], ['chat dans la boîte', 'مشة D'], ['chien dans la boîte', null], ['autre chose', null]]) {
  assert.equal(partieDarija(fr, nom, essai), attendu, fr);
}
ok('L AK-02 — un morceau connu sort en darija, un morceau absent laisse la place à l’arabe classique');

// L AK-03 : la liste est vide, ou complète. Une liste à moitié remplie mélangerait darija et arabe classique.
const net = (s) => s.replace(/[’']/g, '’');
const attendues = [...Object.keys(CAT_AR), ...Object.keys(FN_AR).map((k) => `ce qui ${k}`), ...Object.keys(PLACE_AR).map((k) => `ce qu’on trouve ${k}`)].map(net);
const remplie = Object.keys(PARTIES).length > 0;
if (remplie) {
  for (const p of attendues) assert.ok(PARTIES[p], `« ${p} » n’a pas de darija`);
  for (const c of Object.keys(COLOR_AR)) assert.ok(COULEURS[c], `couleur ${c}`);
  for (const p of ['dans', 'devant', 'derrière']) assert.ok(POSITIONS[p], p);
  for (const t of ['grand', 'petit']) for (const f of ['', 'rose', 'vert']) assert.ok(TAILLES[`${t}|${f}`], `${t}|${f}`);
  // Chaque consigne a son enregistrement : sinon la voix du téléphone reviendrait.
  const sons = new Set(Object.values(JSON.parse(read('voix/index.json')).dr));
  for (const p of attendues) assert.ok(sons.has(`وري لي ${PARTIES[p]}`), `pas de son : وري لي ${PARTIES[p]}`);
  for (const c of Object.values(COULEURS)) { assert.ok(sons.has(c), `pas de son : ${c}`); assert.ok(sons.has(`وري لي شي حاجة ${c}`), `pas de son : وري لي شي حاجة ${c}`); }
  for (const p of [...Object.values(POSITIONS), ...Object.values(TAILLES)]) assert.ok(sons.has(p), `pas de son : ${p}`);
}
ok(`L AK-03 — liste ${remplie ? `complète, ${attendues.length} morceaux, tous avec leur son` : 'vide : les consignes attendent la relecture d’Aziz et leurs sons'}`);

const i18n = read('modules/ex-i18n.js');
assert.equal(i18n.split('partieDarija(').length - 1, 1, 'un seul appel, dans la branche darija');
assert.match(i18n, /arabeScript\(lang\) && hasLatinWords\(word\) \? \(partieDarija/);
assert.match(read('sw.js'), /\.\/modules\/consignes-darija\.js/);
ok('L AK-04 — le mode arabe ne lit jamais cette liste, et le fichier est gardé hors ligne');
