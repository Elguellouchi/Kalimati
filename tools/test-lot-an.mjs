// test-lot-an.mjs — Lot AN : chaque mot du lexique montre son propre dessin, jamais celui de sa catégorie.
// Node seul. Une petite fausse page sert à rendre de vraies cartes avec modules/visuals.js.
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { fabriquer, lireCsv } from './images-lexique.mjs';
import { LEXIQUE } from '../modules/lexique-data.js';
import { EMOJI_CATEGORIE, cleDuLexique, dessinDuMot } from '../modules/images-mots.js';

const root = new URL('../', import.meta.url);
const lire = (p) => readFileSync(new URL(p, root), 'utf8');
const json = (p) => JSON.parse(lire(p));
const ok = (texte) => console.log(`✅ ${texte}`);
const liste = json('assets/images-mots.json');
const tableau = lireCsv(lire('lexique/images-lexique.csv'));
const manifeste = new Set(Object.values(json('assets/manifest.json')).flat());
const nouveaux = LEXIQUE.words.filter((mot) => !mot.legacyId); // les cartes de départ ont leur image depuis longtemps

// ---------- L AN-01 : tous les mots, et rien d'autre ----------
{
  const attendu = fabriquer();
  assert.equal(lire('assets/images-mots.json'), attendu.images, 'L AN-01 : relancer node tools/images-lexique.mjs');
  assert.equal(lire('assets/manifest.json'), attendu.manifeste, 'L AN-01 : relancer node tools/images-lexique.mjs');
  const connus = new Map(LEXIQUE.words.map((mot) => [mot.wordId, mot]));
  for (const { wordId, fr } of tableau) assert.equal(connus.get(wordId)?.fr, fr, `L AN-01 : ${wordId} n'est plus « ${fr} » dans le lexique : son dessin est à relire`);
  assert.deepEqual(nouveaux.filter((mot) => !Object.hasOwn(liste, mot.wordId.slice(2))).map((mot) => mot.wordId), [], 'L AN-01 : mots sans dessin');
  // L'emoji de catégorie écrit dans le lexique est bien celui que images-mots.js reconnaît, sinon la carte garderait l'image de sa catégorie.
  assert.deepEqual(nouveaux.filter((mot) => mot.emoji !== EMOJI_CATEGORIE[mot.categorie] && mot.emoji !== (liste[mot.wordId.slice(2)].split('|')[1] || null)).map((mot) => mot.wordId), []);
  for (const mot of nouveaux) assert.ok(dessinDuMot(liste, mot.wordId.slice(2), mot.emoji), `L AN-01 : ${mot.wordId}`);
  ok(`L AN-01 — ${nouveaux.length} mots du lexique sur ${nouveaux.length} ont leur dessin`);
}

// ---------- L AN-02 : jamais la même image pour beaucoup de mots ----------
{
  const DEUX_FOIS = [ // même sens, ou deux dossiers différents : relu mot par mot
    ['decrire-nouveau', 'decrire-neuf'], ['base-c-est-a-moi', 'base-mon'], ['base-a-toi', 'base-ton'],
  ].map((x) => x.sort().join('+'));
  const parDessin = new Map();
  for (const [mot, v] of Object.entries(liste)) { const f = v.split('|')[0]; parDessin.set(f, [...(parDessin.get(f) || []), mot]); }
  for (const [f, mots] of parDessin) {
    assert.ok(mots.length <= 2, `L AN-02 : ${f} sert à ${mots.join(', ')}`);
    if (mots.length === 2 && mots[0].split('-')[0] === mots[1].split('-')[0]) assert.ok(DEUX_FOIS.includes([...mots].sort().join('+')), `L AN-02 : même dessin dans la même grille : ${mots.join(', ')}`);
  }
  for (const id of ['nombres', 'temps', 'personnes', 'metiers', 'animaux']) {
    const dessins = Object.entries(liste).filter(([mot]) => mot.startsWith(`${id}-`)).map(([, v]) => v.split('|')[0]);
    assert.equal(new Set(dessins).size, dessins.length, `L AN-02 : ${id} : deux mots ont le même dessin`);
  }
  ok(`L AN-02 — ${parDessin.size} dessins différents, aucun ne sert à plus de deux mots`);
}

// ---------- L AN-03 : dessins sûrs, libres, gardés hors ligne ----------
{
  const LICENCES = { mulberry: /Steve Lee/, emoji: /Attribution-ShareAlike 4\.0/, kalimati: /Mulberry Symbols \(Steve Lee[\s\S]*OpenMoji[\s\S]*CC BY-SA 4\.0/ };
  for (const [dossier, auteur] of Object.entries(LICENCES)) assert.match(lire(`assets/${dossier}/LICENSE.txt`), auteur, `L AN-03 : licence de ${dossier}`);
  let poids = 0;
  for (const f of new Set(Object.values(liste).map((v) => v.split('|')[0]))) {
    assert.ok(Object.hasOwn(LICENCES, f.split('/')[0]) && manifeste.has(f), `L AN-03 : ${f} n'est pas gardé hors ligne`);
    const svg = lire(`assets/${f}`);
    poids += Buffer.byteLength(svg);
    assert.match(svg, /<svg/, f);
    assert.doesNotMatch(svg, /<script|<image|<foreignObject|\son\w+=|@font-face|href="(?!#)|url\((?!['"]?#)/i, `L AN-03 : ${f} contient autre chose qu'un dessin`);
  }
  const tout = [...manifeste].reduce((n, f) => n + statSync(new URL(`assets/${f}`, root)).size, 0);
  assert.ok(tout < 7e6, `L AN-03 : images et polices trop lourdes (${Math.round(tout / 1e5) / 10} Mo)`);
  const sw = lire('sw.js');
  for (const f of ['./assets/images-mots.json', './modules/images-mots.js']) assert.ok(sw.includes(`'${f}'`), `L AN-03 : ${f} absent de sw.js`);
  assert.match(sw, /\[\.\.\.await assetFiles\(\), \.\.\.await voiceFiles\(\)\]/, 'L AN-03 : une image qui manque hors ligne est redemandée à chaque ouverture');
  assert.match(lire('modules/about.js'), /Émojis OpenMoji', 'HfG Schwäbisch Gmünd et contributeurs'/);
  assert.match(lire('modules/about.js'), /Dessins de Kalimati', 'Kalimati, d’après Mulberry Symbols et OpenMoji', 'CC BY-SA 4\.0'/);
  ok(`L AN-03 — dessins libres et sans rien d'autre dedans, gardés hors ligne (${Math.round(poids / 1e5) / 10} Mo ; ${Math.round(tout / 1e5) / 10} Mo avec toutes les images et polices)`);
}

// ---------- L AN-04 : la famille passe avant ----------
{
  const chien = { id: 'w-animaux-chien', wordId: 'w-animaux-chien', lexicon: { owned: true, customized: false, wordId: 'w-animaux-chien' } };
  assert.equal(cleDuLexique(chien, 'chien'), 'animaux-chien');
  assert.equal(cleDuLexique({ ...chien, lexicon: { ...chien.lexicon, customized: true } }, 'chien'), 'animaux-chien', 'darija changée, même mot : même dessin');
  assert.equal(cleDuLexique({ ...chien, lexicon: { ...chien.lexicon, customized: true } }, 'lapin'), '', 'un autre mot écrit par la famille : pas le dessin du chien');
  assert.equal(cleDuLexique({ id: 'u-1234', wordId: 'u-1234' }, 'chien'), '', 'carte créée par la famille');
  assert.equal(cleDuLexique({ id: 'c-animaux-chien' }, 'chien'), 'animaux-chien', 'numéro écrit dans le plan d’un professionnel');
  assert.equal(cleDuLexique({ id: 'w-animaux-chien' }, 'le-voisin'), '');
  const petite = { 'animaux-chien': 'mulberry/dog.svg|🐕', 'manger-the': 'kalimati/lx-the.svg' };
  for (const vide of ['🐾', '', '❔', '🐕']) assert.deepEqual(dessinDuMot(petite, 'animaux-chien', vide), { fichier: 'mulberry/dog.svg', emoji: '🐕' }, `emoji « ${vide} »`);
  assert.deepEqual(dessinDuMot(petite, 'manger-the', '🍽'), { fichier: 'kalimati/lx-the.svg', emoji: '' }, 'le signe invisible après l’emoji ne compte pas');
  assert.equal(dessinDuMot(petite, 'animaux-chien', '🐩'), null, 'emoji choisi par la famille');
  assert.equal(dessinDuMot(petite, 'animaux-chat', '🐾'), null);
  assert.equal(dessinDuMot(petite, 'constructor', ''), null);
  ok('L AN-04 — un mot, un emoji ou une photo choisis par la famille ne changent jamais');
}

// ---------- L AN-05 : la vraie carte, dans les trois styles d'images ----------
{
  class El {
    constructor(tag) { this.tag = tag; this.dataset = {}; this.children = []; this.style = {}; this.className = ''; this.classList = { contains: (c) => this.className.split(' ').includes(c), toggle() {}, add() {}, remove() {} }; }
    setAttribute(k, v) { this[k] = v; }
    append(...x) { this.children.push(...x.map((c) => (typeof c === 'string' ? { texte: c, classList: { contains: () => false } } : c))); }
    appendChild(x) { this.append(x); return x; }
    replaceChildren(...x) { this.children = []; this.append(...x); }
    addEventListener() {}
    querySelectorAll() { return []; }
  }
  globalThis.Node ??= El;
  globalThis.document = { createElement: (t) => new El(t), createTextNode: (texte) => ({ texte, classList: { contains: () => false } }), addEventListener() {}, dispatchEvent() {}, querySelectorAll: () => [], querySelector: () => null, body: new El('body'), documentElement: new El('html') };
  globalThis.fetch = async (url) => new Response(lire(String(url).replace(/^\.\//, '')));
  const V = await import('../modules/visuals.js');
  await V.loadVisuals();
  const montre = (card) => { const box = V.renderVisual({ visualKey: `card:${card.id}`, label: card.fr, gram: card.gram, ...card }, { button: false }); const c = box.children[0]; return c.src || c.children?.[0]?.texte || c.texte; };
  const carte = (id, fr, emoji, plus = {}) => ({ id: `w-${id}`, wordId: `w-${id}`, fr, emoji, gram: 'noun', lexicon: { owned: true, customized: false, wordId: `w-${id}`, role: 'noun' }, ...plus });
  assert.equal(montre(carte('besoins-lumiere', 'Lumière', '🛁')), `./assets/${liste['besoins-lumiere'].split('|')[0]}`, '« Lumière » ne montre plus une baignoire');
  assert.equal(montre(carte('manger-the', 'Thé', '🍽️')), './assets/kalimati/lx-the.svg');
  assert.equal(montre(carte('nombres-neuf', 'Neuf (nombre)', '🔢')), './assets/kalimati/lx-n-neuf.svg');
  assert.notEqual(montre(carte('decrire-neuf', 'Neuf', '📏')), montre(carte('nombres-neuf', 'Neuf (nombre)', '🔢')), 'les deux « neuf »');
  assert.match(montre(carte('manger-the', 'Thé', '🍵')), /1F375|🍵/, 'l’emoji choisi par la famille passe avant');
  // Réponse 61 d'Aziz, aussi pour les 291 mots que Mulberry connaît par leur nom : avant, « Chien » en 🦮 montrait toujours le même chien.
  assert.equal(montre(carte('animaux-chien', 'Chien', '🐾')), './assets/mulberry/dog.svg');
  assert.match(montre(carte('animaux-chien', 'Chien', '🦮')), /1F9AE|🦮/, 'un mot connu de Mulberry : l’emoji de la famille passe avant');
  assert.doesNotMatch(montre(carte('manger-the', 'Biscuit de mamie', '🍽️', { lexicon: { owned: true, customized: true, wordId: 'w-manger-the' } })), /lx-the/);
  assert.equal(montre(carte('jouer-tablette', 'Tablette', '📱', { id: 'c-jouer-tablette', wordId: 'c-jouer-tablette' })), './assets/emoji/E1CC.svg', '« Tablette » ne montre plus un téléphone');
  assert.match(montre({ id: 'c-manger-pain', wordId: 'c-manger-pain', fr: 'Pain', emoji: '🍞', gram: 'noun' }), /bread\.svg/, 'les cartes de départ ne changent pas');
  assert.equal(V.imageDuMot(carte('manger-the', 'Thé', '🍽️')), './assets/kalimati/lx-the.svg', 'aperçu de l’éditeur');
  assert.equal(V.imageDuMot(carte('manger-the', 'Thé', '🍵')), null);
  // Les jeux demandent leurs images par mot et emoji (freePicture) : ils ne lisent pas la nouvelle liste.
  assert.equal(V.freePicture('🍽️', 'the'), V.freePicture('🍽️', 'mot-inconnu-du-tout'));
  await V.setVisualStyle('openmoji').catch(() => {});
  if (V.getVisualStyle() === 'openmoji') {
    assert.equal(montre(carte('manger-the', 'Thé', '🍽️')), './assets/kalimati/lx-the.svg', 'sans emoji juste, le dessin du mot dans tous les styles');
    assert.match(montre(carte('animaux-coq', 'Coq', '🐾')), /assets\/emoji\/1F413\.svg/);
    await V.setVisualStyle('system').catch(() => {});
    assert.equal(montre(carte('animaux-coq', 'Coq', '🐾')), '🐓', 'emoji du téléphone : celui du mot, pas celui de la catégorie');
    assert.equal(montre(carte('manger-the', 'Thé', '🍽️')), './assets/kalimati/lx-the.svg');
  }
  ok(`L AN-05 — vraies cartes : dessin du mot, choix de la famille gardés, cartes de départ inchangées (style lu : ${V.getVisualStyle()})`);
}

// ---------- L AN-06 : tous les écrans qui montrent une carte donnent le numéro du mot ----------
{
  for (const f of ['app.js', 'modules/ex-verbal.js', 'modules/clinique.js', 'modules/kid-requests.js']) assert.match(lire(f), /lexicon: card\.lexicon, wordId: card\.wordId \|\| card\.id \}/, `L AN-06 : ${f}`);
  assert.match(lire('modules/plan-famille.js'), /wordId: card\?\.wordId \|\| id/); assert.match(lire('modules/obf-ui.js'), /const cle = cleDuLexique\(card, mot\);\s+const duMot = dessinDuMot\(assets\.mots, cle, card\.emoji\)/); assert.match(lire('editor.js'), /imageDuMot\(draft\)/);
  ok('L AN-06 — Parler, classeur, ateliers, demandes de l’enfant, plan reçu, éditeur et grille partagée montrent le même dessin');
}
const n = (avis) => tableau.filter((x) => x.avis === avis).length;
console.log(`Lot AN : ${tableau.length} mots, ${n('juste')} dessins justes, ${n('douteux')} à montrer à Aziz en premier.`);
