// v10.37 (pépites OpenSpeak) :
// 1) Trois façons de parler : Simple (rien d'autre que les cartes), Aide (les cartes probables brillent),
//    Coach (Aide + barre « Hier / Maintenant / Après » et phrase entière). Coach = comportement d'avant.
// 2) Recherche par intention : l'adulte écrit « il a soif », « j'ai faim », « il est fatigué »…
//    et Kalimati montre les cartes qui répondent à ce besoin, pas seulement le mot écrit.
// Tout se calcule dans le téléphone.
// talk-modes.js — les trois façons de parler (Simple, Aide, Coach) et la recherche de cartes par intention.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : aucune.
// API exportée : TALK_MODE_KEY, TALK_MODES, normalizeTalkMode, showsHints, showsCoach, INTENTS, cardsForIntent, chercherCartes.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-talk-modes.mjs, tools/test-lot-al-a08.mjs.

export const TALK_MODE_KEY = 'talkMode';
export const TALK_MODES = [
  { id: 'simple', emoji: '🟢', title: 'Simple', desc: 'Seulement les cartes. Pour débuter ou les jours difficiles.' },
  { id: 'aide', emoji: '💡', title: 'Aide', desc: 'Les cartes qui vont souvent après le dernier mot brillent doucement.' },
  { id: 'coach', emoji: '🧑‍🏫', title: 'Coach', desc: 'Aide + « Hier / Maintenant / Après » et la phrase entière sous la bande.' },
];
export const normalizeTalkMode = (value) => (TALK_MODES.some((m) => m.id === value) ? value : 'coach');
export const showsHints = (mode) => mode === 'aide' || mode === 'coach';
export const showsCoach = (mode) => mode === 'coach';

const norm = (s) => String(s || '').toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, ' ').replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();

// [mots-clés de l'intention, mots des cartes qui répondent]
export const INTENTS = [
  [['soif', 'boire', 'assoiffe'], ['Eau', 'Lait', 'Jus', 'Boire']],
  [['faim', 'manger', 'gouter', 'repas', 'dejeuner', 'diner'], ['Manger', 'Pain', 'Pomme', 'Banane', 'Biscuit', 'Gâteau']],
  [['mal', 'douleur', 'blesse', 'bobo', 'souffre', 'pleure'], ["J'ai mal", 'Aide-moi', 'Câlin', 'Triste']],
  [['fatigue', 'sommeil', 'dodo', 'dormir', 'baille'], ['Dormir', 'Fatigué', 'Calme', 'Câlin']],
  [['pipi', 'caca', 'toilette', 'toilettes', 'wc', 'aller aux toilettes'], ['Toilettes']],
  [['peur', 'angoisse', 'stress', 'inquiet'], ['Peur', 'Câlin', 'Calme', 'Aide-moi']],
  [['colere', 'enerve', 'fache', 'crise'], ['En colère', 'Calme', 'Attends', 'Fini']],
  [['triste', 'chagrin'], ['Triste', 'Câlin', 'Maman', 'Papa']],
  [['content', 'heureux', 'joyeux', 'rit'], ['Content', 'Encore', 'Jouer']],
  [['jouer', 'jeu', 'ennuie', 'ennui', 's ennuie'], ['Jouer', 'Ballon', 'Tablette', 'Dessin animé', 'Balançoire']],
  [['dehors', 'sortir', 'promenade', 'balade', 'parc'], ['Dehors', 'Parc', 'Voiture', 'Courir']],
  [['aide', 'bloque', 'n arrive pas', 'difficile'], ['Aide-moi', 'Attends', 'Encore']],
  [['froid', 'gele'], ['Froid', 'Changer']],
  [['chaud', 'transpire'], ['Chaud', 'Eau', 'Changer']],
  [['bain', 'laver', 'sale', 'douche'], ['Bain', 'Laver', 'Changer']],
  [['fini', 'termine', 'arrete', 'stop', 'veut plus'], ['Fini', 'Non', 'Attends']],
  [['encore', 'plus', 'reprendre', 'continuer'], ['Encore', 'Oui', 'Je veux']],
  [['bonjour', 'salut', 'saluer', 'au revoir'], ['Bonjour', 'Au revoir', 'Merci']],
];

// Rend les cartes de l'intention trouvée (dans l'ordre), ou [] si rien ne correspond.
export function cardsForIntent(query, cards, wordsOf = (c) => [c.fr]) {
  const q = ` ${norm(query)} `;
  if (!q.trim()) return [];
  const intent = INTENTS.find(([keys]) => keys.some((k) => ['', 's', 'e', 'es'].some((end) => q.includes(` ${k}${end} `))));
  if (!intent) return [];
  const byWord = new Map();
  for (const c of cards) for (const w of wordsOf(c)) { const k = norm(w); if (k && !byWord.has(k)) byWord.set(k, c); }
  // Lot AL (A08-25) : la carte qui porte exactement le mot écrit passe en premier (« parc » montre Parc, pas Dehors).
  const exact = byWord.get(q.trim());
  const found = intent[1].map((w) => byWord.get(norm(w))).filter(Boolean);
  return found.includes(exact) ? [exact, ...found.filter((c) => c !== exact)] : found;
}

// Lot AL (A08-25) : la recherche d'un mot par l'adulte. Accents, majuscules et « œ » ne comptent pas. Ordre :
// 1) la carte qui porte ce mot ; 2) les cartes qui répondent à ce besoin ; 3) un mot qui commence ainsi ;
// 4) un mot qui contient ces lettres. Avant, « eau » montrait « Gâteau » et « gateau » ne trouvait rien.
// Rend { cards, intent } : intent est vrai quand la liste vient de l'intention.
export function chercherCartes(query, cards, wordsOf = (c) => [c.fr]) {
  const q = norm(query);
  if (!q) return { cards: [], intent: false };
  const mots = (c) => wordsOf(c).map(norm).filter(Boolean);
  const exact = cards.find((c) => mots(c).includes(q));
  const intent = cardsForIntent(query, cards, wordsOf);
  if (intent.length && (!exact || intent[0] === exact)) return { cards: intent, intent: true };
  const found = exact
    || cards.find((c) => mots(c).some((mot) => ` ${mot}`.includes(` ${q}`)))
    || cards.find((c) => mots(c).some((mot) => mot.includes(q)));
  return { cards: found ? [found] : [], intent: false };
}
