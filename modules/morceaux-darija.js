// morceaux-darija.js — Lot AF : dire une phrase darija avec les sons enregistrés, morceau par morceau.
// « كملت: نغسل وجهي. شنو ندير من بعد؟ » = trois sons déjà enregistrés, pas la voix du téléphone.
// Règles : la phrase entière si elle existe ; sinon les morceaux entre les signes ; sinon, dans un morceau,
// au plus trois sons qui couvrent tous les mots (« وري لي » + « تفاحة »). Jamais un mot oublié.
// Dépendances : word-lang.js (nombres en darija).
// API exportée : morceauxDarija.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-af.mjs.
import { numbersInDarija } from './word-lang.js';

const SONS_MAX = 3;
const PAROLE = /[\p{L}\p{N}]/u;

// Coupe `words` en sons connus, les plus longs d'abord. Renvoie null si un seul mot n'est pas couvert.
function couvrir(words, find, left) {
  if (!words.length) return [];
  if (!left) return null;
  for (let n = words.length; n >= 1; n -= 1) {
    const said = words.slice(0, n).join(' ');
    // Une lettre seule (« و », « ف ») a un son de lettre : collée à une phrase, elle serait mal dite.
    if (n === 1 && words.length > 1 && said.replace(/[^\p{L}]/gu, '').length < 2) return null;
    const file = find(said);
    if (!file) continue;
    const rest = couvrir(words.slice(n), find, left - 1);
    if (rest) return [{ said, file }, ...rest];
  }
  return null;
}

// find(texte) → adresse du son ou null. Renvoie [{ said, file }] ; file null = voix du téléphone.
export function morceauxDarija(text, find) {
  const said = numbersInDarija(text);
  const whole = find(text) || find(said);
  if (whole) return [{ said: text, file: whole }];
  const parts = said.split(/(?<=[.!?؟،؛:…])\s+|\s*[«»"]\s*|\s+[—–-]\s+/).map((x) => x.trim()).filter((x) => PAROLE.test(x));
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
