// test-lot-al.mjs — Lot AL : chaque mot du lexique montre SON image, jamais celle de sa catégorie.
// Avant la 11.07, 940 mots portaient l'emoji de leur catégorie : « Lumière » montrait une baignoire.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { LEXIQUE } from '../modules/lexique-data.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const { words, emoji: motsEmoji } = JSON.parse(read('assets/mulberry/index.json'));
const emojis = JSON.parse(read('assets/emoji/index.json'));
const manifest = JSON.parse(read('assets/manifest.json'));
const SANS_EMOJI = '🖼️';
const slug = (text) => String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// L'image montrée par une carte du lexique (même ordre que libreSources dans visuals.js).
export function imageDuMot(word) {
  const cle = slug(word.fr);
  const fichier = words[`${cle}|${word.emoji}`] || words[cle];
  if (fichier) return new URL(`../assets/mulberry/${fichier}`, import.meta.url).pathname.split('/assets/')[1];
  if (word.emoji === SANS_EMOJI) return null;
  return (motsEmoji[word.emoji] && `mulberry/${motsEmoji[word.emoji]}`) || (emojis[word.emoji] || emojis[word.emoji.replace(/\uFE0F/g, '')] ? `emoji/${emojis[word.emoji] || emojis[word.emoji.replace(/\uFE0F/g, '')]}` : `emoji du téléphone ${word.emoji}`);
}

// L AL-01 : les seuls mots sans image juste sont ceux de cette liste, relue à la main.
const SANS_IMAGE = ['Mot', 'Phrase', 'Poésie', 'Résumé', 'Connaître', 'Oublier', 'Essayer', 'Prêter', 'Emprunter', 'Faible', 'Surveillant', 'Pintade', 'Cigale'];
const images = LEXIQUE.words.map((word) => [word, imageDuMot(word)]);
assert.deepEqual(images.filter(([, image]) => !image).map(([word]) => word.fr).sort(), [...SANS_IMAGE].sort(), 'L AL-01 : liste des mots sans image juste');

// L AL-02 : aucune image ne sert à plus de 3 mots (l'image d'une catégorie en couvrait jusqu'à 120).
const parImage = new Map();
for (const [word, image] of images) if (image) parImage.set(image, [...(parImage.get(image) || []), word.fr]);
const partagees = [...parImage].filter(([, mots]) => mots.length > 3);
assert.deepEqual(partagees, [], 'L AL-02 : image partagée par trop de mots');

// L AL-03 : l'emoji de la catégorie n'est plus posé sur les mots.
for (const categorie of LEXIQUE.categories) {
  const mots = LEXIQUE.words.filter((word) => word.categorie === categorie.id);
  const compte = new Map();
  for (const word of mots) if (word.emoji !== SANS_EMOJI) compte.set(word.emoji, (compte.get(word.emoji) || 0) + 1);
  for (const [signe, n] of compte) assert.ok(n <= 3, `L AL-03 : ${categorie.id} : ${n} mots portent ${signe}`);
}

// L AL-04 : chaque image existe et part dans le téléphone (hors connexion).
const embarquees = new Set([...manifest.mulberry, ...manifest.kalimati, ...manifest.emoji]);
for (const [word, image] of images) {
  if (!image) continue;
  assert.ok(existsSync(new URL(`assets/${image}`, root)), `L AL-04 : ${word.fr} : fichier absent ${image}`);
  assert.ok(embarquees.has(image), `L AL-04 : ${word.fr} : ${image} absent de assets/manifest.json`);
  assert.match(read(`assets/${image}`), /<svg/, `L AL-04 : ${image}`);
}
const poids = [...embarquees].reduce((total, fichier) => total + statSync(new URL(`assets/${fichier}`, root)).size, 0);
assert.ok(poids < 9e6, `L AL-04 : images trop lourdes (${Math.round(poids / 1e4) / 100} Mo)`);

// L AL-05 : nombres, jours, mois, moments : un dessin différent pour chaque mot.
for (const id of ['nombres', 'temps']) {
  const liste = images.filter(([word]) => word.categorie === id).map(([, image]) => image);
  assert.equal(new Set(liste).size, liste.length, `L AL-05 : ${id} : deux mots ont le même dessin`);
}

// L AL-06 : les deux sens d'un mot gardent chacun leur image.
for (const [cle, fichier] of Object.entries({ 'orange|🟠': '../emoji/1F7E0.svg', 'lettre|✉️': '../emoji/2709.svg', 'rose|🖼️': '../kalimati/lx-rond-rose.svg', 'ferme|🖼️': '../kalimati/lx-ferme.svg' })) assert.equal(words[cle], fichier, `L AL-06 : ${cle}`);
assert.equal(words.rose, undefined); assert.equal(words.ferme, undefined);

// L AL-07 : une carte posée avant la 11.07 (emoji de catégorie gardé dans le téléphone) montre aussi l'image du mot.
const visuels = read('modules/visuals.js');
assert.match(visuels, /duMot && emoji === SANS_EMOJI/); assert.match(visuels, /emoji: emojiGeneral\(item\) \? SANS_EMOJI/); assert.match(visuels, /item\.emoji === EMOJI_CATEGORIE\[item\.lexicon\.sourceCategory\]/);

console.log(`Lot AL : ${images.length} mots, ${parImage.size} images différentes, ${SANS_IMAGE.length} mots sans image juste, ${Math.round(poids / 1e5) / 10} Mo : OK`);
