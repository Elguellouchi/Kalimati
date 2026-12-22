// texte-arabe.js — Lot AE (v10.99) : met en arabe tout texte resté en français quand l'enfant est en darija ou en arabe.
// Dépendances : word-lang.js (lexique darija), textes-ar-1..11.js (chargés seulement en darija / arabe).
// API exportée : loadArabicTexts, arabicTextsReady, toArabic, hasFrench, arabicMissing.
// État partagé : tables chargées une fois, cache des textes déjà traduits.
// Journal erreurs : aucun (un texte inconnu reste tel quel et entre dans arabicMissing).
// Tests : tools/test-lot-ae.mjs.
// Règle d'Aziz (21 déc. 2026) : en darija, jamais de français mélangé. Le mot darija s'il est sûr
// (lexique, choix d'Aziz), sinon l'arabe classique. Ce fichier ne fait que chercher, il n'invente rien.
import { darijaOf } from './word-lang.js';

const PARTS = 11;
const LATIN = /[A-Za-z\u00C0-\u024F]/;
const FRENCH_WORD = /[A-Za-z\u00C0-\u024F]{2,}/;
const ARABIC = /[\u0600-\u06FF]/;
const exact = new Map();
const loose = new Map();
let patterns = [];
let ready = null;
let loaded = false;
// Sur un écran arabe, util.js retourne les flèches avant la traduction : « ← Autres thèmes » arrive ici en « → Autres thèmes ».
const FLIP = { '←': '→', '→': '←', '⬅': '➡', '➡': '⬅' };
const flip = (text) => text.replace(/[←→⬅➡]/g, (c) => FLIP[c]);
const cache = new Map();
const missing = new Set();

// Phrases que l'enfant entend le plus, avec des mots darija déjà choisis par Aziz (بغيت، عافاك، عاوني، برافو).
const DARIJA = [
  ['Bravo !', 'برافو!'], ['Bravo', 'برافو'], ['Ma journée', 'نهاري'], ['Parler', 'نهضر'], ["Aide-moi, s'il te plaît", 'عاوني عافاك'],
  // Mots à deux sens, ou mieux connus de l'enfant : « Montre » est ici le verbe, pas la montre au poignet.
  ['Montre', 'وري'], ['Pause', 'استراحة'], ['Fermé', 'مسدود'], ['Console', 'لوحة'], ['Oreilles', 'ودنين'], ['Aide', 'مساعدة'], ["C'est quoi ?", 'شنو هادا؟'], ['Encore quelques étoiles', 'مازال خاصك نجوم'],
  // Lot AG : petites étapes des routines (ablutions, cheveux, douche, ongles, lit, dents), avec les phrases darija déjà écrites dans l'hygiène.
  ['Se laver les mains', 'نغسل يديا'], ['Se rincer la bouche', 'نمضمض فمي'], ['Se rincer le nez', 'نستنشق الما'], ['Se laver le visage', 'نغسل وجهي'],
  ['Se laver les bras', 'نغسل يديا حتى للمرفق'], ["Passer l'eau sur la tête", 'نمسح على راسي'], ['Les oreilles', 'ودنين'], ['Se laver les pieds', 'نغسل رجليا'],
  ['Prier sur le tapis', 'نصلي على الزربية'], ['Prendre ma brosse douce et mes élastiques', 'ناخد المشطة والباندات'],
  ["Mettre un peu d'eau ou de spray démêlant", 'ندير رشيشة د الما على شعري'], ['Tenir la mèche et brosser le bas des cheveux', 'نمشط التحت د شعري بشوية'],
  ['Brosser doucement du haut vers le bas', 'نمشط من الفوق للتحت'], ['Mettre mon élastique ou ma barrette', 'ندير الباندة ولا الفيلالي'],
  ['Me regarder dans le miroir et ranger la brosse', 'نشوف راسي فالمراية'], ['Préparer ma serviette et mes habits propres', 'نوجد الفوطة وحوايجي نقيين'],
  ['Enlever mes vêtements sales', 'نحيد حوايجي'], ["Vérifier que l'eau est tiède avec la main", 'نقلب الما واش دافي'], ['Mouiller tout mon corps', 'نفزك جسمي كامل'],
  ['Mettre le savon sur le gant', 'ندير الصابون فالكيس'], ['Laver le cou, les bras et le ventre', 'نغسل عنقي ويديا وكرشي'], ['Laver les jambes et les pieds', 'نغسل رجليا وركابيا'],
  ['Rincer toute la mousse', 'نشلل الصابون كامل'], ['Fermer le robinet', 'نسد الروبيني'], ['Bien me sécher avec ma serviette', 'ننشف مزيان بالفوطة'],
  ["S'installer au calme après le bain", 'نجلس بشوية من بعد الدوش'], ['Prendre le coupe-ongles et la lime', 'نوجد مقص الضفار'],
  ['Couper les 5 ongles de la première main (1 à 5)', 'نقطع خمسة د الصباع د اليد اللولة'], ["Couper les 5 ongles de l'autre main (6 à 10)", 'نقطع خمسة د الصباع د اليد التانية'],
  ['Couper les ongles des pieds si besoin', 'نقطع ضفار رجليا'], ['Passer la lime douce', 'نبرد ضفاري بشوية'], ['Jeter les petits bouts et laver mes mains', 'نلوح فالزبل ونغسل يديا'],
  ['Tirer la couverture', 'نجبد الغطا'], ['Poser le coussin', 'نحط المخدة'], ['Lisser avec les mains', 'نقاد الفراش بيديا'],
  ['Prendre et mouiller ma brosse à dents', 'ناخد الشيتة د السنان ونفزكها'], ['Mettre un petit pois de dentifrice', 'ندير شوية د معجون الأسنان'],
  ['Brosser les dents du haut', 'نحك السنان د الفوق'], ['Brosser les dents du bas', 'نحك السنان د التحت'], ['Brosser les dents de devant et la langue', 'نحك السنان د القدام ولساني'],
  ['Cracher la mousse dans le lavabo', 'نبزق الرغوة فلافابو'], ["Rincer la bouche avec de l'eau", 'نشلل فمي بالما'], ['Rincer la brosse et essuyer ma bouche', 'نشلل الشيتة ونمسح فمي'],
];
const darija = new Map(DARIJA.map(([fr, ar]) => [fr.toLowerCase(), ar]));
const clean = (text) => String(text).replace(/[’‘]/g, "'").replace(/[\u00a0\u202f\s]+/g, ' ').trim();
const lower = (text) => clean(text).toLowerCase().replace(/ ([!?:;»])/g, '$1').replace(/« /g, '«');
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Sigles, noms de produits et codes : ils s'écrivent en lettres latines dans toutes les langues.
const PROPER = /\b(?:ARASAAC|PECS|ABA|ABC|ABLLS-R|ATEC|PEI|QR|PDF|CSV|Wi-?Fi|iPhone|iPad|iOS|Android|Safari|Chrome|Google|WhatsApp|Supabase|OpenAI|Shimmer|KALI-[\w…-]*|CC BY[A-Z0-9 .-]*|PMID|DOI)(?![\w])|\.(?:obf|obz|json|csv)\b/g;
export const hasFrench = (text) => FRENCH_WORD.test(String(text || '').replace(PROPER, ' '));
export const arabicTextsReady = () => loaded;
export const arabicMissing = () => [...missing];

function addPattern(fr, ar, dr = ar) {
  const literal = fr.replace(/\{\d\}/g, '');
  const weight = (literal.match(/[A-Za-z\u00C0-\u024F]/g) || []).length;
  if (weight < 3) return;
  const order = [...fr.matchAll(/\{(\d)\}/g)].map((m) => Number(m[1]));
  const source = fr.split(/\{\d\}/).map((bit) => escapeRe(bit).replace(/ ([!?:;»])/g, ' ?$1').replace(/« /g, '« ?')).join('(.*?)');
  patterns.push({ re: new RegExp(`^${source}$`, 'i'), order, ar, dr, weight });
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
  for (const [raw, dr, ar] of triples) {
    const fr = clean(raw);
    const [source, names] = numbered(fr);
    const slots = (value) => value.replace(/\{(\w+)\}/g, (all, name) => (names.includes(name) ? `{${names.indexOf(name)}}` : all));
    if (names.length) { if (names.length < 10) pairs.push([source, slots(ar), slots(dr)]); continue; }
    if (!hasFrench(localize(fr, 'dr'))) continue; // déjà traduite : la première traduction reste
    pairs.push([fr, ar, dr]);
  }
  addArabicTexts(pairs);
}

// Charge les tables une seule fois. Une partie absente (hors ligne, vieux cache) n'empêche pas les autres.
export function loadArabicTexts() {
  if (!ready) {
    ready = Promise.all(Array.from({ length: PARTS }, (_, i) => import(`./textes-ar-${i + 1}.js`)
      .then((m) => m.TEXTES).catch(() => [])))
      .then((parts) => {
        addArabicTexts(parts.flat());
        loaded = exact.size > 0;
        if (!loaded) { ready = null; return false; }
        return import('./filet-arabe.js').then((m) => addFilet(m.toutesLesPhrases())).catch(() => {}).then(() => true);
      });
  }
  return ready;
}

const arabicMarks = (text) => text.replace(/\?/g, '؟').replace(/,/g, '،').replace(/;/g, '؛');
// Un prénom ou un sigle : reste en lettres latines, ce n'est pas un texte à traduire.
const isName = (text) => /^(?:[A-Z\u00C0-\u00DE][\w\u00C0-\u024F'-]*)(?: [A-Z\u00C0-\u00DE][\w\u00C0-\u024F'-]*)*$/.test(text);
// « Sami (Lina) », « Sami » ✔ : un prénom, avec ses signes. Un mot connu des tables n’est jamais un prénom.
const nameLike = (text) => {
  const words = text.replace(/[^A-Za-z\u00C0-\u024F' -]+/g, ' ').replace(/ +/g, ' ').trim();
  return isName(words) && !words.split(' ').some((one) => loose.has(lower(one)));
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

function withPattern(core, lang, depth, strict) {
  for (const { re, order, ar, dr, weight } of patterns) {
    if (!strict && weight < 8) return null;
    const m = re.exec(core);
    if (!m) continue;
    const values = [];
    let good = true;
    order.forEach((slot, i) => {
      const raw = (m[i + 1] || '').trim().replace(/^(?:s|es|x)(?=[ ·,(])/, ''); // « images trouvées · … » : le pluriel n'est pas un texte
      let value = raw;
      if (/^(?:s|x|es|e|nt|aux|ées?|és?)$/.test(raw)) value = '';
      else if (hasFrench(raw)) {
        value = (/^\s/.test(raw) || /^\s/.test(m[i + 1]) ? ' ' : '') + localize(raw, lang, depth + 1);
        if (hasFrench(value) && !nameLike(value)) good = false;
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
  return text.replace(/([\u0600-\u06FF]) (?:au|aux|à la|à l'|aller aux|aller) (?=[\u0600-\u06FF])/g, '$1 ').replace(/[A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F'’ -]*[A-Za-z\u00C0-\u024F]/g, (run) => {
    const hit = whole(clean(run), lang) || article(clean(run), lang);
    return hit || run;
  });
}

function article(core, lang) {
  const m = /^(?:le |la |les |l'|un |une |des |du |de la |de l'|mon |ma |mes )(.+)$/i.exec(core);
  return m ? whole(m[1], lang) : null;
}

function localize(text, lang, depth = 0) {
  const source = clean(text);
  if (!source || !hasFrench(source) || depth > 5) return source;
  const size = /^(~?[\d.,\s]+) ?(Mo|Ko|Go)$/.exec(source);
  if (size) return `${size[1].trim()} ${{ Mo: 'ميغا', Ko: 'كيلو', Go: 'جيغا' }[size[2]]}`;
  const show = /^Montre ?: (.+)$/.exec(source);
  if (show) return `${lang === 'dr' ? 'وري' : 'أرني'}: ${localize(show[1], lang, depth + 1)}`;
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
  const key = `${lang}|${source}`;
  if (cache.has(key)) return cache.get(key);
  const lead = /^\s*/.exec(source)[0];
  const tail = /\s*$/.exec(source)[0];
  let said = localize(source, lang);
  if (hasFrench(said) && flip(source) !== source) { const turned = localize(flip(source), lang); if (!hasFrench(turned)) said = flip(turned); }
  const result = lead + said + tail;
  if (hasFrench(result) && !nameLike(result)) missing.add(result.trim());
  if (cache.size > 6000) cache.clear();
  cache.set(key, result);
  return result;
}
