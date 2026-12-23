// test-lot-al-relecture-r2.mjs — Lot AL, relecture R2 : défauts trouvés en relisant les corrections (Parler, voix, cartes, langues).
// Node seul, sans dépendance.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

globalThis.localStorage ??= { getItem() { return null; }, setItem() {}, removeItem() {} };
const ok = (name) => console.log(`✓ ${name}`);

// R2-01 : « 🖼️ titre » et « (9 cases) » sont deux morceaux de texte depuis la correction ; le second restait en français.
{
  const { loadArabicTexts, toArabic } = await import('../modules/texte-arabe.js');
  await loadArabicTexts();
  const source = readFileSync(new URL('../modules/talk-tools.js', import.meta.url), 'utf8');
  assert.match(source, /` \(\$\{sc\.size\} cases\)`/, 'le texte essayé ici est bien celui de la liste des scènes');
  for (const lang of ['dr', 'ar']) for (const n of [4, 9, 16]) assert.equal(toArabic(` (${n} cases)`, lang), ` (${n} خانات)`);
  ok('R2-01 — liste des scènes : le nombre de cases est en arabe dans l’écran arabe');
}

// R2-02 : une carte « Papa » créée par la famille est rangée comme un nom. « Petit » + « Papa » perdait « petit ».
{
  const { inflectStrip } = await import('../modules/morphology.js');
  const { defaultCards } = await import('../data.js');
  const depart = defaultCards();
  const famille = depart.map((card) => ({ ...card, id: `u-${card.id.slice(2)}`, wordId: `u-${card.id.slice(2)}`, gram: 'noun' }));
  const petit = depart.find((card) => card.id === 'c-decrire-petit');
  const papa = famille.find((card) => card.id === 'u-personnes-papa');
  assert.match(inflectStrip([{ card: petit, lang: 'fr' }, { card: papa, lang: 'fr' }]).sentenceFr, /petite? Papa/i);
  // Aucun mot perdu : chaque mot écrit sous une carte est dans la phrase dite, pour toutes les paires de cartes.
  const mots = (texte) => String(texte).split(/[\s،,]+/).filter(Boolean);
  const perdus = [];
  for (const premier of [...depart, ...famille]) for (const second of [...depart, ...famille]) {
    const { tokens, sentenceAr } = inflectStrip([{ card: premier, lang: 'dr' }, { card: second, lang: 'dr' }]);
    const dits = new Set(mots(sentenceAr));
    if (tokens.length !== 2 || tokens.some((token) => mots(token.displayLabel).some((mot) => !dits.has(mot)))) perdus.push(`${premier.id} + ${second.id}`);
  }
  assert.deepEqual(perdus, []);
  ok('R2-02 — « Petit » + « Papa » ajouté par la famille : aucun mot de la phrase n’est perdu');
}
