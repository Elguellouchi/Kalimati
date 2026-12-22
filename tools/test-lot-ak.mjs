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

// L AK-05 : le même mot français donne le même mot darija sur une carte et dans un jeu. Sinon l'enfant apprend deux mots.
globalThis.localStorage ||= { getItem: () => null, setItem() {}, removeItem() {} };
const { GAME_WORDS_DR } = await import('../modules/game-words-dr.js');
const { normWord } = await import('../modules/word-key.js');
const { LEXIQUE } = await import('../modules/lexique-data.js');
const { defaultCards } = await import('../data.js');
const { THEMATIC_PACKS } = await import('../modules/eye-and-packs.js');
const { MOTS_CORRIGES, corrigerMots } = await import('../modules/mots-corriges.js');
const packs = Object.values(THEMATIC_PACKS).flatMap((p) => p.cards);
const cartes = [...LEXIQUE.words.map((w) => ({ id: w.wordId, fr: w.fr, ar: w.drAr, dr: w.drLat })), ...defaultCards(), ...packs];
// Deux mots gardés exprès : les six premiers attendent un choix d'Aziz, les six autres viennent des packs et n'ont jamais été choisis.
const DEUX_MOTS = ['gateau', 'eau', 'poussin', 'moto', 'rond', 'cuisinier', 'recreation', 'poisson', 'piscine', 'miel', 'mouton', 'vache'];
const differents = cartes.filter((c) => GAME_WORDS_DR[normWord(c.fr)] && GAME_WORDS_DR[normWord(c.fr)][0] !== c.ar);
for (const c of differents) assert.ok(DEUX_MOTS.includes(normWord(c.fr)), `${c.id} : la carte dit ${c.ar}, le jeu dit ${GAME_WORDS_DR[normWord(c.fr)][0]}`);
for (const mot of DEUX_MOTS) assert.ok(differents.some((c) => normWord(c.fr) === mot), `« ${mot} » est réglé : l'enlever des exceptions`);
ok(`L AK-05 — ${cartes.length} cartes comparées aux jeux, ${DEUX_MOTS.length} mots différents gardés exprès`);

// L AK-06 : chaque carte a un enregistrement avec exactement son texte. Aucune nouvelle carte ne peut arriver sans son.
// Défaut connu : cette carte est dite par la voix du téléphone. Son mot attend l’avis d’Aziz.
const PACKS_SANS_SON = ['c-rural-iger'];
// « ختي / خويا » : la voix dit les deux mots l'un après l'autre, chacun avec son enregistrement.
const SANS_SON = [...PACKS_SANS_SON, 'c-personnes-sibling', 'w-personnes-sibling'];
const textes = new Set(Object.values(JSON.parse(read('voix/index.json')).dr));
const muettes = cartes.filter((c) => !textes.has(c.ar)).map((c) => c.id).sort();
assert.deepEqual(muettes, [...SANS_SON].sort(), 'cartes sans enregistrement');
ok(`L AK-06 — ${cartes.length - PACKS_SANS_SON.length} cartes sur ${cartes.length} ont leur enregistrement ; ${PACKS_SANS_SON.length} cartes de packs l'attendent encore`);

// L AK-07 : une carte déjà rangée prend le nouveau mot ; une carte changée par la famille n'est jamais touchée.
const parId = new Map(cartes.map((c) => [c.id, c]));
for (const m of MOTS_CORRIGES) {
  const neuf = parId.get(m.id); assert.ok(neuf, m.id);
  const [apres] = corrigerMots([{ id: m.id, fr: m.fr, dr: m.de[0], ar: m.de[1], emoji: 'x' }]).cards;
  assert.deepEqual([apres.dr, apres.ar, apres.emoji], [neuf.dr, neuf.ar, 'x'], m.id);
  for (const famille of [{ fr: 'autre' }, { dr: 'autre' }, { ar: 'كلمة العائلة' }]) {
    const carte = { id: m.id, fr: m.fr, dr: m.de[0], ar: m.de[1], ...famille };
    assert.deepEqual(corrigerMots([carte]), { cards: [carte], corriges: [] }, `${m.id} changée par la famille`);
  }
}
ok(`L AK-07 — ${MOTS_CORRIGES.length} anciens mots corrigés sur les cartes déjà rangées, sans toucher celles de la famille`);

// L AK-08 : les cartes d'urgence de l'espace clinique disent le même mot que les cartes et les jeux, avec un enregistrement.
const clinique = read('modules/clinique.js');
assert.match(clinique, /ctx\.lang === 'dr' && GAME_WORDS_DR\[normWord\(fr\)\]/);
const urgence = [...clinique.match(/const URGENT_CARDS = \[([\s\S]*?)\n\];/)[1].matchAll(/\['[^']*', '([^']*)', '[^']*', '([^']*)'\]/g)].map(([, fr, ar]) => [fr, (GAME_WORDS_DR[normWord(fr)] || [ar])[0]]);
assert.equal(urgence.length, 24);
for (const [fr, ar] of urgence) assert.ok(textes.has(ar), `urgence « ${fr} » : ${ar} sans enregistrement`);
ok(`L AK-08 — ${urgence.length} cartes d'urgence, toutes avec leur enregistrement`);

// L AK-09 : à tous les niveaux, une consigne ou un bravo dit à voix haute a son enregistrement (les formulations longues n'arrivent qu'à partir du niveau 501).
const { exInstruction, exPraise } = await import('../modules/ex-i18n.js');
const { morceauxDarija } = await import('../modules/morceaux-darija.js');
const nu = (t) => String(t).replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"]/g, ' ').replace(/\s+/g, ' ').trim();
const nus = new Set([...textes].map(nu));
const muet = (t) => morceauxDarija(t, (x) => (nus.has(nu(x)) ? 'son' : null), []).some((x) => !x.file);
let dites = 0;
for (const [dire, cles] of [[exInstruction, ['Trouve le même :', 'Qu’est-ce qui va avec ?', 'Qu’est-ce qui vient après ?', 'Qu’est-ce qui manque ?', 'Regarde, puis fais pareil']], [exPraise, ['Bravo !', 'Bravo', 'Bravo, tout est rangé !']]]) {
  for (const cle of cles) for (let stage = 1; stage <= 6; stage += 1) for (let turn = 0; turn < 3; turn += 1) {
    const dit = dire(cle, 'dr', { stage, turn });
    assert.ok(/[\u0621-\u064A]/.test(dit) && !muet(dit), `« ${cle} », étape ${stage}, tour ${turn} : ${dit} sans enregistrement`); dites += 1;
  }
}
ok(`L AK-09 — ${dites} consignes et bravos vérifiés, à toutes les étapes`);
