// morceaux-darija.js — Lot AF : dire une phrase darija avec les sons enregistrés, morceau par morceau.
// « كملت: نغسل وجهي. شنو ندير من بعد؟ » = trois sons déjà enregistrés, pas la voix du téléphone.
// Règles : la phrase entière si elle existe ; sinon les morceaux entre les signes ; sinon, dans un morceau,
// au plus huit sons qui couvrent tous les mots (« وري لي » + « تفاحة »). Jamais un mot oublié.
// Un prénom ne peut pas être enregistré : il est dit par le téléphone, le reste de la phrase par la vraie voix.
// Dépendances : word-lang.js (nombres en darija).
// API exportée : morceauxDarija, setNomsProfil, nomsDuProfil.
// État partagé : la fonction qui donne les prénoms du profil (posée par aba.js).
// Journal erreurs : aucun.
// Tests : tools/test-lot-af.mjs.
import { numbersInDarija } from './word-lang.js';

const SONS_MAX = 8; // Lot AG : une longue phrase composée par l’enfant garde la vraie voix (avant : 4)
const PAROLE = /[\p{L}\p{N}]/u;
// Jusqu'au signe et aux espaces qui le suivent, ou jusqu'au bout. Écrit sans « regarder derrière », qu'un iPhone d'avant iOS 16.4 ne sait pas lire.
const PHRASES = /[^]*?(?:[.!?؟،؛:…]\s+|$)/g;

// Coupe `words` en sons connus, les plus longs d'abord. Renvoie null si un seul mot n'est pas couvert.
function couvrir(words, find, left) {
  if (!words.length) return [];
  if (!left) return null;
  for (let n = words.length; n >= 1; n -= 1) {
    const said = words.slice(0, n).join(' ');
    // Une lettre seule (« و », « ف ») a un son de lettre : au milieu d'une phrase, elle serait mal dite.
    if (n === 1 && words.length > 1 && said.replace(/[^\p{L}]/gu, '').length < 2) return null;
    const file = find(said);
    if (!file) continue;
    const rest = couvrir(words.slice(n), find, left - 1);
    if (rest) return [{ said, file }, ...rest];
  }
  return null;
}

let nomsProfil = () => [];
export function setNomsProfil(read) { nomsProfil = read; }
export const nomsDuProfil = () => nomsProfil();

// Isole les prénoms de l'enfant et de ses proches.
function sansNoms(part, noms) {
  const words = part.split(/\s+/);
  const isNom = (w) => noms.includes(w.replace(/[^\p{L}]/gu, ''));
  if (!words.some(isNom) || words.every(isNom)) return [part];
  const out = [];
  for (const w of words) {
    const last = out[out.length - 1];
    if (last && !isNom(w) && !last.nom) last.words.push(w); else out.push({ nom: isNom(w), words: [w] });
  }
  return out.map((x) => x.words.join(' '));
}

// find(texte) → adresse du son ou null. noms : prénoms du profil. Renvoie [{ said, file }] ; file null = voix du téléphone.
export function morceauxDarija(text, find, noms = nomsProfil()) {
  const said = numbersInDarija(text);
  const whole = find(text) || find(said);
  if (whole) return [{ said: text, file: whole }];
  // 11.07 : « نغسل وجهي 3 مرات » a son propre son. Au milieu d'une phrase aussi, le morceau garde ce son-là, sinon le chiffre est dit en darija.
  const couper = (t) => t.match(PHRASES).flatMap((p) => p.split(/\s*[«»"]\s*|\s+[—–/-]\s+/)).map((x) => x.trim()).filter((x) => PAROLE.test(x));
  const ecrits = couper(String(text || ''));
  const parts = couper(said).map((x, i, tous) => (ecrits.length === tous.length && find(ecrits[i]) ? ecrits[i] : x)).flatMap((x) => (find(x) ? [x] : sansNoms(x, noms)));
  const out = [];
  for (const part of parts) {
    const file = find(part);
    const pieces = file ? [{ said: part, file }] : couvrir(part.split(/\s+/), find, SONS_MAX);
    if (pieces) { out.push(...pieces); continue; }
    // Les morceaux voisins sans son restent ensemble : la voix du téléphone ne hache pas la phrase.
    const last = out[out.length - 1];
    if (last && !last.file) last.said += ` ${part}`; else out.push({ said: part, file: null });
  }
  return out.some((x) => x.file) ? out : [{ said, file: null }];
}
