// texte-arabe.js — Lot AE (v10.99) : met en arabe tout texte resté en français quand l'enfant est en darija ou en arabe.
// Dépendances : word-lang.js (lexique darija), phrases-darija.js, morceaux-darija.js (prénoms du profil), error-log.js, textes-ar-1..11.js (chargés seulement en darija / arabe).
// API exportée : loadArabicTexts, addArabicTexts, arabicTextsReady, arabicTextsIncomplete, toArabic, hasFrench.
// État partagé : tables chargées une fois, cache des textes déjà traduits.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (arabic_table_failed : une table n'a pas pu être chargée). Un texte inconnu reste tel quel.
// Tests : tools/test-lot-ae.mjs, tools/test-lot-ag-francais.mjs, tools/test-lot-al-a19.mjs.
// Règle d'Aziz (21 déc. 2026) : en darija, jamais de français mélangé. Le mot darija s'il est sûr
// (lexique, choix d'Aziz), sinon l'arabe classique. Ce fichier ne fait que chercher, il n'invente rien.
import { darijaOf, LETTRES_LATINES } from './word-lang.js';
import { DARIJA, cleDarija } from './phrases-darija.js';
import { nomsDuProfil } from './morceaux-darija.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const PARTS = 12;
const L = LETTRES_LATINES;
const LATIN = new RegExp(`[${L}]`);
const LATINES = new RegExp(`[${L}]`, 'g');
const FRENCH_WORD = new RegExp(`[${L}]{2,}`);
const MORCEAU_LATIN = new RegExp(`[${L}][${L}'’ -]*[${L}]`, 'g');
const ARABIC = /[\u0600-\u06FF]/;
const exact = new Map();
const loose = new Map();
let patterns = [];
let ready = null;
let essais = 0;
let loaded = false;
// Sur un écran arabe, util.js retourne les flèches avant la traduction : « ← Autres thèmes » arrive ici en « → Autres thèmes ».
const FLIP = { '←': '→', '→': '←', '⬅': '➡', '➡': '⬅' };
const flip = (text) => text.replace(/[←→⬅➡]/g, (c) => FLIP[c]);
const cache = new Map();

const darija = new Map(DARIJA.map(([fr, ar]) => [cleDarija(fr), ar]));
const clean = (text) => String(text).replace(/[\u2060\u2066\u2069]/g, '').replace(/[’‘]/g, "'").replace(/[\u00a0\u202f\s]+/g, ' ').trim();
const lower = (text) => clean(text).toLowerCase().replace(/ ([!?:;»])/g, '$1').replace(/« /g, '«');
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Sigles, noms de produits, codes et débuts de noms de fichiers (lot 1) : ils s'écrivent en lettres latines dans toutes les langues.
const PROPER = /\b(?:ARASAAC|PECS|ABA|ABC|ABLLS-R|ATEC|PEI|QR|PDF|CSV|Wi-?Fi|iPhone|iPad|iOS|Android|Safari|Chrome|Google|WhatsApp|Supabase|OpenAI|Shimmer|KALI-[\w…-]*|CC BY[A-Z0-9 .-]*|PMID|DOI)(?![\w])|\b(?:kalimati|plan-KALI|voix-du-douar)-[\w\u2060-]*|\.(?:obf|obz|json|csv)\b/g;
export const hasFrench = (text) => FRENCH_WORD.test(String(text || '').replace(PROPER, ' '));
export const arabicTextsReady = () => loaded;
// Une table n'est pas arrivée : à redemander (5 essais au plus, pour ne pas insister hors ligne).
export const arabicTextsIncomplete = () => loaded && !ready && essais < 5;

// Lot AL (A19-04) : un prénom de la famille n'est pas un mot. « Les jeux pour Pierre » devenait « ألعاب حجر » (un caillou),
// « Bonjour Rose » « وردي ». Papa, Maman, Orthophoniste… restent traduits, même écrits dans le profil.
const PAS_UN_PRENOM = new Set('papa maman mama mamie mamy papi papy mère père tata tonton mon ma mes le la les l de du et ou enfant fille garçon sœur soeur frère bébé psy psychologue thérapeute orthophoniste éducatrice éducateur docteur dr mme madame monsieur maîtresse'.split(' '));
let prenoms = new Set();
let signature = '';
function relirePrenoms() {
  const liste = nomsDuProfil().map((nom) => String(nom)).filter((nom) => !PAS_UN_PRENOM.has(nom.toLowerCase()));
  if (liste.join('|') === signature) return;
  signature = liste.join('|');
  prenoms = new Set(liste);
  cache.clear(); // un prénom changé dans le profil vaut tout de suite
}
const estPrenom = (text) => prenoms.size > 0 && text.split(' ').every((mot) => prenoms.has(mot));
// Code d'un salon, d'un appareil : des chiffres et des lettres de a à f, jamais une phrase.
const CODE = /^#?(?=[0-9a-f]*\d)[0-9a-f]{5,64}…?$/i;

function addPattern(fr, ar, dr = ar) {
  const literal = fr.replace(/\{\d\}/g, '');
  const weight = (literal.match(LATINES) || []).length;
  if (weight < 3) return;
  const order = [...fr.matchAll(/\{(\d)\}/g)].map((m) => Number(m[1]));
  const source = fr.split(/\{\d\}/).map((bit) => escapeRe(bit).replace(/ ([!?:;»])/g, ' ?$1').replace(/« /g, '« ?')).join('(.*?)');
  // « {0} enfants » compte : sans nombre, « Mon enfant » devenait « عدد الأطفال » (A14-75).
  const compte = /^\{0\} /.test(fr) && /عدد/.test(ar);
  patterns.push({ re: new RegExp(`^${source}$`, 'i'), order, ar, dr, weight, compte });
}

export function addArabicTexts(pairs) {
  // Troisième colonne (facultative) : la phrase darija, quand elle est différente de l'arabe.
  for (const [fr, ar, dr] of pairs) {
    if (/\{\d\}/.test(fr)) { addPattern(fr, ar, dr); if (/\bd'\{/.test(fr)) addPattern(fr.replace(/\bd'(?=\{)/g, 'de '), ar, dr); continue; } // « d'{0} » vaut aussi « de {0} »
    if (dr && !darija.has(clean(fr).toLowerCase())) darija.set(clean(fr).toLowerCase(), dr);
    if (!exact.has(fr)) exact.set(fr, ar);
    const key = lower(fr);
    if (!loose.has(key)) loose.set(key, ar);
  }
  patterns.sort((a, b) => b.weight - a.weight);
  cache.clear();
}

// Lot AG : phrases des tables de langue [français, darija, arabe]. Elles ne servent que si aucune autre table ne les a déjà.
function addFilet(triples) {
  const numbered = (text) => { const names = []; return [text.replace(/\{(\w+)\}/g, (_, name) => `{${names.push(name) - 1}}`), names]; };
  const pairs = [];
  memoire = new Map();
  for (const [raw, dr, ar] of triples) {
    const fr = clean(raw);
    const [source, names] = numbered(fr);
    const slots = (value) => value.replace(/\{(\w+)\}/g, (all, name) => (names.includes(name) ? `{${names.indexOf(name)}}` : all));
    if (names.length) { if (names.length < 10) pairs.push([source, slots(ar), slots(dr)]); continue; }
    if (!hasFrench(localize(fr, 'dr'))) continue; // déjà traduite : la première traduction reste
    pairs.push([fr, ar, dr]);
  }
  memoire = null;
  addArabicTexts(pairs);
}

// Charge les tables une seule fois. Une partie absente (hors ligne, vieux cache) n'empêche pas les autres.
// Lot AL (A19-34) : elle est notée au journal et redemandée au prochain changement de langue ou d'écran.
const tables = new Map(); // celles qui sont arrivées
export function loadArabicTexts() {
  if (!ready) {
    let manque = 0;
    essais += 1;
    const charger = (nom, lire) => (tables.has(nom) ? Promise.resolve() : lire().then((lu) => { tables.set(nom, lu); }, (error) => {
      manque += 1;
      if (essais === 1) logDiagnostic(LOG_TYPES.JS_RUNTIME, `arabic_table_failed:${error?.name || 'error'}`, { module: `modules/${nom}`, sev: 'warn' });
    }));
    const textes = Array.from({ length: PARTS }, (_, i) => `textes-ar-${i + 1}.js`);
    const deja = new Set(tables.keys());
    ready = Promise.all(textes.map((nom) => charger(nom, () => import(`./${nom}`).then((m) => m.TEXTES))))
      .then(() => {
        addArabicTexts(textes.filter((nom) => !deja.has(nom) && tables.has(nom)).flatMap((nom) => tables.get(nom)));
        loaded = exact.size > 0;
        return loaded ? charger('filet-arabe.js', () => import('./filet-arabe.js').then((m) => m.toutesLesPhrases())) : null;
      })
      .then(() => {
        if (!deja.has('filet-arabe.js') && tables.has('filet-arabe.js')) addFilet(tables.get('filet-arabe.js'));
        if (manque) ready = null; // il manque une table : la prochaine demande réessaie, sans relire les autres
        return loaded;
      });
  }
  return ready;
}

const arabicMarks = (text) => text.replace(/\?/g, '؟').replace(/,/g, '،').replace(/;/g, '؛');
// Un prénom ou un sigle : reste en lettres latines, ce n'est pas un texte à traduire.
const MAJUSCULE = 'A-Z\\u00C0-\\u00D6\\u00D8-\\u00DE';
const NOM = `[${MAJUSCULE}][\\w${L}'-]*`;
const UN_NOM = new RegExp(`^${NOM}(?: ${NOM})*$`);
const isName = (text) => UN_NOM.test(text) || estPrenom(text);
// « Sami (Lina) », « Sami » ✔ : un prénom, avec ses signes. Un mot connu des tables n’est jamais un prénom.
const PAS_UN_NOM = new RegExp(`[^${L}' -]+`, 'g');
const nameLike = (text) => {
  const words = text.replace(PAS_UN_NOM, ' ').replace(/ +/g, ' ').trim();
  return isName(words) && !words.split(' ').some((one) => loose.has(lower(one)) && !estPrenom(one));
};
const allCaps = (text) => /^[^a-z\u00DF-\u00FF]+$/.test(text);

// « À toi ! » dans un jeu veut dire « à ton tour » (دورك), pas « c'est à toi » (ديالك).
const NOT_WORDS = new Set(['à toi', 'a toi']);
function word(core, lang) {
  if (lang !== 'dr' || NOT_WORDS.has(lower(core))) return null;
  const found = darijaOf(core);
  return found ? found.ar : null;
}

// Jusqu'à quatre mots : peut être une carte du lexique (« Je veux », « S'il te plaît »).
const SHORT = /^[\p{L}'-]+(?: [\p{L}'-]+){0,3}$/u;
// Phrase ou mot entier. Un mot seul en darija : le lexique d'abord, puis l'arabe classique.
function whole(core, lang) {
  if (!core) return null;
  if (estPrenom(core)) return core;
  const said = lang === 'dr' && darija.get(cleDarija(core)); // Lot AK : darija d'abord, même au milieu d'une consigne
  if (said) return said;
  if (SHORT.test(core) && !allCaps(core)) {
    const direct = word(core, lang);
    if (direct) return direct;
  }
  if (exact.has(core)) return exact.get(core);
  if (allCaps(core) && core.length > 1 && !core.includes(' ')) return null; // PAPA, MA : lettres à lire
  const hit = loose.get(lower(core));
  if (hit) return hit;
  return word(core, lang);
}

// « Équilibre sur un pied 3 » → « Équilibre من رجل 3 » : le mot resté en français n'est pas un prénom, c'est le début d'une phrase (A16-50).
const resteEntier = (avant, apres) => { const runs = avant.match(MORCEAU_LATIN) || []; return (apres.match(MORCEAU_LATIN) || []).every((run) => runs.includes(run)); };

function withPattern(core, lang, depth, strict) {
  for (const { re, order, ar, dr, weight, compte } of patterns) {
    if (!strict && weight < 8) return null;
    const m = re.exec(core);
    if (!m || (compte && !/^[^\p{L}]*\p{N}[^\p{L}]*$/u.test(m[1]))) continue;
    const values = [];
    let good = true;
    order.forEach((slot, i) => {
      const raw = (m[i + 1] || '').trim().replace(/^(?:s|es|x)(?=[ ·,(])/, ''); // « images trouvées · … » : le pluriel n'est pas un texte
      let value = raw;
      if (/^(?:s|x|es|e|nt|aux|ées?|és?)$/.test(raw)) value = '';
      else if (hasFrench(raw) && !CODE.test(raw)) {
        value = (/^\s/.test(raw) || /^\s/.test(m[i + 1]) ? ' ' : '') + localize(raw, lang, depth + 1);
        if (hasFrench(value) && !(nameLike(value) && resteEntier(raw, value))) good = false;
      }
      values[slot] = value;
    });
    if (strict && !good) continue;
    return (lang === 'dr' ? dr : ar).replace(/\{(\d)\}/g, (all, slot) => (values[slot] === undefined ? '' : values[slot])).replace(/ {2,}/g, ' ').trim();
  }
  return null;
}

const SPLITS = [/( · )/, /( — | – )/, /(\n+)/, /( \/ )/, /(\. )/, /( ?: )/, /([!?] )/, /( ?; )/, /(, )/, /( - )/, /( \()/, /( → | ➡️ )/, /( \+ )/, /( et )/];

function bySplit(core, lang, depth) {
  for (const re of SPLITS) {
    const bits = core.split(re);
    if (bits.length < 3) continue;
    let ok = true;
    let done = 0; // morceaux vraiment traduits : à côté d'eux, un mot inconnu à majuscule est un prénom (« Sami · Activé »)
    const out = bits.map((bit, i) => {
      if (i % 2) return bit === ' et ' ? ' و' : arabicMarks(bit);
      if (!hasFrench(bit)) return bit;
      const value = localize(bit, lang, depth + 1);
      if (!hasFrench(value)) { done += 1; return value; }
      if (!(nameLike(value) && value === clean(bit))) ok = false;
      return value;
    });
    if (ok && done) return out.join('');
  }
  return null;
}

// Texte déjà en partie arabe : chaque morceau en lettres latines est cherché à part.
function mixed(text, lang) {
  // « كيضرني au ركبة » : la petite liaison française disparaît entre deux morceaux arabes.
  return text.replace(/([\u0600-\u06FF]) (?:au|aux|à la|à l'|aller aux|aller) (?=[\u0600-\u06FF])/g, '$1 ').replace(MORCEAU_LATIN, (run) => {
    const hit = whole(clean(run), lang) || article(clean(run), lang);
    return hit || run;
  });
}

function article(core, lang) {
  const m = /^(?:le |la |les |l'|un |une |des |du |de la |de l'|mon |ma |mes )(.+)$/i.exec(core);
  return m ? whole(m[1], lang) : null;
}

// Lot AL (A19-05) : chaque morceau n'est cherché qu'une fois par texte. Avant, une note de 200 lettres essayait des milliers
// de découpages et figeait le téléphone. Même résultat, 30 à 60 fois plus vite sur une longue note.
let memoire = null;
function localize(text, lang, depth = 0) {
  if (!memoire) return traduire(text, lang, depth);
  const cle = `${lang}|${depth}|${text}`;
  if (!memoire.has(cle)) memoire.set(cle, traduire(text, lang, depth));
  return memoire.get(cle);
}

function traduire(text, lang, depth) {
  const source = clean(text);
  if (!source || !hasFrench(source) || depth > 5 || estPrenom(source)) return source;
  const size = /^(~?[\d.,\s]+) ?(Mo|Ko|Go)$/.exec(source);
  if (size) return `${size[1].trim()} ${{ Mo: 'ميغا', Ko: 'كيلو', Go: 'جيغا' }[size[2]]}`;
  const show = /^Montre ?: (.+)$/.exec(source);
  if (show) return `${lang === 'dr' ? 'وري' : 'نشير إلى'}: ${localize(show[1], lang, depth + 1)}`;
  // « Y.3 — Équilibre sur un pied 3 secondes » : le numéro de l'objectif, puis son titre (A16-50).
  const objectif = /^([A-Z]\.\d{1,2} ?(?:—|–|·|:|-) ?)(.+)$/.exec(source);
  if (objectif) { const titre = localize(objectif[2], lang, depth + 1); if (!hasFrench(titre)) return objectif[1] + titre; }
  // « Pain (carte masquée) » : le morceau entre parenthèses arrive avec sa parenthèse fermante.
  if (/^[^(]+\)$/.test(source)) { const inside = localize(source.slice(0, -1), lang, depth + 1); if (!hasFrench(inside)) return `${inside})`; }
  // « d'Amina », « de Sami » : la phrase arabe porte déjà la liaison, il ne reste que le prénom.
  const owner = /^(?:de |d')(.+)$/.exec(source);
  if (owner) { const who = localize(owner[1], lang, depth + 1); if (!hasFrench(who) || isName(who)) return who; }
  const suite = /^et (.+)$/.exec(source); // « 5 cartes et 3 notes » : la fin de la phrase
  if (suite) { const rest = localize(suite[1], lang, depth + 1); if (!hasFrench(rest)) return `و${rest}`; }
  if (lang === 'dr') {
    const said = darija.get(source.toLowerCase());
    if (said) return said;
    const m = /^Bravo ?([!,]) ?(.+)$/.exec(source);
    if (m) { const rest = localize(m[2], lang, depth + 1); if (!hasFrench(rest) || isName(rest)) return `برافو${m[1] === ',' ? '،' : '!'} ${rest}`; }
    const child = /^Bravo ([^!?.,]+?)( ?!)?$/.exec(source); // « Bravo Sami ! »
    if (child && isName(child[1])) return `برافو ${child[1]}${child[2] ? '!' : ''}`;
    const want = /^« ?Je veux (.+), s'il te plaît ?»$/.exec(source);
    if (want) return `«بغيت ${localize(want[1], lang, depth + 1)} عافاك»`;
  }
  const direct = exact.get(source);
  if (direct && !(lang === 'dr' && SHORT.test(source))) return direct;
  // Décor autour du texte (émojis, guillemets, points) : gardé, seul le texte change.
  const m = /^([^\p{L}\d(]*)([\s\S]*?)([^\p{L}\d)%]*)$/u.exec(source);
  const [lead, core, tail] = m ? [m[1], m[2], m[3]] : ['', source, ''];
  const dress = (value) => `${lead}${value}${arabicMarks(tail)}`;
  // En darija, la phrase darija passe avant l'arabe, même avec un émoji ou un point autour. Un mot seul garde sa règle (lexique).
  if (lang === 'dr' && core.includes(' ')) {
    const said = darija.get((core + tail).toLowerCase());
    if (said) return lead + said;
    const inside = darija.get(core.toLowerCase());
    if (inside) return dress(inside);
  }
  if (tail) {
    const spoken = exact.get(core + tail) || loose.get(lower(core + tail));
    if (spoken) return lead + spoken;
    const mark = /^( ?[!?.…:]+)(.*)$/u.exec(tail);
    if (mark && mark[2]) {
      const phrase = loose.get(lower(core + mark[1]));
      if (phrase) return lead + phrase + mark[2];
    }
  }
  const hit = whole(core, lang);
  if (hit) return dress(hit);
  const strict = withPattern(source, lang, depth, true);
  if (strict !== null) return strict;
  if (source !== core) {
    const inner = withPattern(core, lang, depth, true);
    if (inner !== null) return dress(inner);
  }
  // « ⚠️ Lien refusé (code 400). » : sans son dessin, mais avec ses signes de fin (A05-49, A04-46).
  if (lead && tail.trim()) {
    const fini = withPattern(core + tail, lang, depth, true);
    if (fini !== null) return lead + fini;
  }
  const plain = article(core, lang);
  if (plain) return dress(plain);
  if (ARABIC.test(source)) {
    const done = mixed(source, lang);
    if (!hasFrench(done)) return done;
  }
  const split = bySplit(core, lang, depth);
  if (split !== null) return dress(split);
  const full = source === core ? null : bySplit(source, lang, depth);
  if (full !== null) return full;
  if (ARABIC.test(source)) return mixed(source, lang);
  const count = /^(.*[\p{L}»)]) (\(?\d[\d.,/ %]*\)?)$/u.exec(source); // « Atteints 0 »
  if (count) { const head = localize(count[1], lang, depth + 1); if (!hasFrench(head)) return `${head} ${count[2]}`; }
  const wide = withPattern(source, lang, depth, false);
  return wide === null ? source : wide;
}

// Texte à montrer ou à dire. Sans table chargée ou sans mot français : le texte revient tel quel.
export function toArabic(text, lang = 'dr') {
  const source = text === undefined || text === null ? '' : String(text);
  if (!loaded || !LATIN.test(source) || !hasFrench(source)) return source;
  relirePrenoms();
  const key = `${lang}|${source}`;
  if (cache.has(key)) return cache.get(key);
  const lead = /^\s*/.exec(source)[0];
  const tail = /\s*$/.exec(source)[0];
  memoire = new Map();
  let said = localize(source, lang);
  if (hasFrench(said) && flip(source) !== source) { const turned = localize(flip(source), lang); if (!hasFrench(turned)) said = flip(turned); }
  memoire = null;
  const result = lead + said + tail;
  if (cache.size > 6000) cache.clear();
  cache.set(key, result);
  return result;
}
