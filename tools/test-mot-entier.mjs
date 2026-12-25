// test-mot-entier.mjs — 11.11 : dans la barre de Parler, le mot de chaque image est écrit en entier (« jouer au trampoline », plus « jouer au trampol… »).
// La vraie application est ouverte dans Node (page-factice.mjs). La largeur réelle des lettres se mesure dans un vrai navigateur : tools/e2e/mot-entier.spec.mjs.
// Usage : node tools/test-mot-entier.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dodo, garder, ouvrirLApplication } from './page-factice.mjs';

const lu = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const ok = (m) => console.log(`✅ ${m}`);
const { deuxLignes } = await import('../modules/mot-entier.js');

// 1. Où couper : deux lignes, la plus longue la plus courte possible, jamais au milieu d'un mot. Un ou deux mots : rien à faire, le navigateur sait.
for (const [texte, attendu] of [
  ['Je veux', null], ['Trampoline', null], ['', null], ['Il y a', null], // court : une seule ligne suffit
  ['jouer au trampoline', ['jouer au', 'trampoline']], ['manger pomme de terre', ['manger pomme', 'de terre']],
  ['regarder le dessin animé', ['regarder le', 'dessin animé']], ['Cet après-midi', ['Cet', 'après-midi']],
  ['نشرب شوكولا سخون', ['نشرب', 'شوكولا سخون']], ['Qu\'est-ce que c\'est\u00A0?', ['Qu\'est-ce', 'que c\'est\u00A0?']],
]) assert.deepEqual(deuxLignes(texte), attendu, `« ${texte} »`);
for (const texte of ['Boucles d\'oreilles à maman', 'nchreb chokola skhoun', 'Ma yga wad ici', 'A B C D E F G H']) {
  const lignes = deuxLignes(texte); assert.equal(lignes.join(' ').replace(/- /g, '-'), texte, `« ${texte} » : aucune lettre perdue`); assert.equal(lignes.length, 2);
}
// En amazigh, la feuille de style écrit tout sur une ligne : deux mots longs suffisent pour passer à deux lignes.
assert.deepEqual(deuxLignes('Unuɣen ittmussun', 2), ['Unuɣen', 'ittmussun']); assert.equal(deuxLignes('Tanemmirt', 2), null);
const { ecrireEnEntier } = await import('../modules/mot-entier.js'); const { h } = await import('../modules/util.js');
const amazigh = h('span', { class: 'label amz' }, 'Unuɣen ittmussun'); ecrireEnEntier(amazigh); assert.equal(amazigh.querySelectorAll('.ligne').length, 2);
const francais = h('span', { class: 'label' }, 'Boucles d’oreilles'); ecrireEnEntier(francais); assert.equal(francais.querySelectorAll('.ligne').length, 0, 'ailleurs, le navigateur passe seul à la ligne');
ok('Un groupe de trois mots ou plus est réparti sur deux lignes');

// 2. La barre, dans la vraie application.
const app = await ouvrirLApplication({ lang: 'fr' }); const { state } = app;
const barre = () => document.getElementById('strip-cards');
const poser = async (lang, ...fr) => {
  garder('lang', lang); state.strip = []; await app.refreshAfterDataUpdate({ entier: true }); await dodo(60);
  state.strip = fr.map((mot) => ({ card: state.cards.find((c) => c.fr === mot) || { id: 'carte-essai', cat: 'jeux', fr: mot, dr: mot, ar: mot, emoji: '🙂', gram: 'noun' }, lang })); app.renderStrip(); await dodo(30);
  return barre().querySelectorAll('.label');
};
let mots = await poser('fr', 'Je veux', 'Trampoline');
assert.equal(mots.map((n) => n.textContent.trim()).join(' '), 'Je veux jouer au trampoline', 'le texte ne change pas : la voix, le journal et les lecteurs d’écran lisent la même chose');
assert.deepEqual(mots[1].querySelectorAll('.ligne').map((n) => n.textContent), ['jouer au', 'trampoline']); assert.equal(mots[0].querySelectorAll('.ligne').length, 0);
mots = await poser('dr', 'Je veux', 'Trampoline'); assert.equal(mots.length, 2); assert.ok(mots.every((n) => n.querySelectorAll('.ligne').length !== 1));
ok('La barre écrit « jouer au » puis « trampoline »');

// 3. « Je montre » : les mêmes petites images, la même règle.
await poser('fr'); state.modeling = true; state.model = [{ card: { id: 'carte-essai', cat: 'jeux', fr: 'Regarder le dessin animé', emoji: '🙂', gram: 'noun' }, lang: 'fr' }];
state.space = 'talk'; app.renderView?.(); await dodo(60); app.renderModel?.(); await dodo(20);
const montre = document.querySelector('.model-line')?.querySelector('.label');
assert.ok(montre, 'la ligne « Je montre » est là'); assert.equal(montre.querySelectorAll('.ligne').length, 2);
ok('La ligne « Je montre » suit la même règle');

// 4. La carte prend la largeur de son mot. Elle ne prend jamais plus de hauteur : la grille ne descend pas.
const coque = lu('css/lot-i-coque.css'); const style = lu('style.css');
const regle = (feuille, debut) => { const i = feuille.indexOf(debut); assert.ok(i >= 0, `règle absente : ${debut}`); return feuille.slice(i, feuille.indexOf('}', i)); };
const carte = regle(coque, ':root .top .strip-cards .card.small,'); assert.match(carte, /\n {2}width: min-content;/); assert.match(carte, /min-width: 46px;/); assert.doesNotMatch(carte, /max-width/); assert.match(carte, /height: 52px;/);
const telephone = regle(style, ':root .top #strip-cards > .card'); assert.match(telephone, /[ {]width: min-content !important/); assert.match(telephone, /min-width: 50px !important/); assert.match(telephone, /height: 54px !important/); assert.doesNotMatch(telephone, /[ {]width: 50px/);
assert.match(regle(style, '.model-line .card.small'), /width: min-content;[\s\S]*min-width: 76px/);
// 11.12 : le mot va jusqu'au bord de sa carte. Des coins de 20 points mangeaient le bas de la première et de la dernière lettre (« trampoline »).
assert.match(carte, /border-radius: 9px !important/, 'coins peu ronds dans la barre, sur tous les écrans');
// 11.12 : la bande de couleur (4 points) reste entière au-dessus de l'image, même quand le mot prend deux lignes.
assert.match(carte, /padding: 4px 2px 2px/); assert.match(regle(coque, ':root .top .strip-cards .card.small > .visual,'), /flex: 0 1 26px;[\s\S]*height: auto/, 'l’image cède la place, elle ne monte pas sur la bande');
// Le haut des lettres arabes (« أ ») et des majuscules accentuées touche l'image : le mot passe devant elle, jamais derrière son carré clair.
assert.match(regle(coque, ':root .top .strip-cards .card.small .label,'), /position: relative; z-index: 1;/);
// Amazigh en deux écritures : la ligne en tifinagh garde toute sa largeur. Safari la réduisait à presque rien, dans la barre et dans « Je montre ».
assert.match(regle(style, ':is(#strip-cards, .model-line) .card.small .label .label-tif'), /width: max-content; max-width: none; overflow: visible/);
assert.equal((coque.match(/\.strip-cards \.card\.small \{[^}]*padding/g) || []).length, 0, 'aucune autre règle ne reprend cette marge');
ok('Chaque carte de la barre a la largeur de son mot, à hauteur égale');
console.log('test-mot-entier : OK'); process.exit(0);
