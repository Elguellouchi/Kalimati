// compte-messages.js — 11.11 : ce qui est un message, et ce qui n'est qu'une relecture, dans le journal « Mots dits ».
// Rôle : l'enfant touche « Je veux », « Eau », puis ▶. Le journal garde trois lignes : deux touchers et la phrase relue. Avant, elles comptaient
//   pour trois messages : un enfant qui découvrait ▶ semblait parler plus. Ici, la phrase relue n'ajoute rien, et une phrase relue deux fois compte une fois.
//   Le journal n'est pas changé : seuls les comptes le sont, pour toutes les dates à la fois. Une période se compare donc toujours à une autre avec la même règle.
// Dépendances : aucune. Module pur : ni écran, ni base, ni réseau.
// API exportée : RELECTURE_MS, REDITE_MS, trierMessages.
// État partagé : aucun. Journal erreurs : aucun.
// Tests : tools/test-relecture-11.11.mjs.

export const RELECTURE_MS = 2 * 60000; // après le dernier toucher : ▶ relit la phrase. Plus tard, l'enfant la redit : c'est un nouveau message
export const REDITE_MS = 10000; // ▶ touché plusieurs fois de suite (la même règle que le dossier orthophonique, strip-controller.js)

// Un même mot peut être noté sous son numéro du lexique (w-…) ou de sa carte (c-…).
const mot = (id) => String(id).replace(/^w-/, 'c-');

// `entrees` : lignes du journal ({ ts, source, mode, wordIds }), dans n'importe quel ordre. Rend, dans l'ordre du temps :
//   messages : les touchers, et les phrases qui ne sont pas la relecture des images qu'on vient de toucher ;
//   phrases : les phrases de deux images ou plus, une seule fois quand elles sont relues.
// L'enfant et l'adulte qui montre sont suivis chacun à part.
export function trierMessages(entrees) {
  const lignes = (Array.isArray(entrees) ? entrees : []).filter((e) => e && Array.isArray(e.wordIds) && e.wordIds.length)
    .map((entree, rang) => ({ entree, rang, ts: Number(entree.ts) || 0 })).sort((a, b) => a.ts - b.ts || a.rang - b.rang);
  const suivis = new Map(); // source → { touches: mot → heure, phrase, a }
  const messages = []; const phrases = [];
  for (const { entree, ts } of lignes) {
    if (!suivis.has(entree.source)) suivis.set(entree.source, { touches: new Map(), phrase: '', a: 0 });
    const suivi = suivis.get(entree.source);
    const mots = entree.wordIds.map(mot);
    if (entree.mode !== 'phrase') { mots.forEach((id) => suivi.touches.set(id, ts)); messages.push(entree); continue; }
    const dernier = Math.max(...mots.map((id) => suivi.touches.get(id) ?? -Infinity)); // le dernier toucher d'une de ses images
    const relue = mots.every((id) => suivi.touches.has(id)) && ts - dernier <= RELECTURE_MS;
    const phrase = mots.join(' ');
    // Aucune de ses images touchée depuis le dernier ▶ : c'est la même phrase. Refaite image par image, c'en est une nouvelle.
    const redite = phrase === suivi.phrase && dernier <= suivi.a && (relue || ts - suivi.a <= REDITE_MS);
    if (!relue && !redite) messages.push(entree);
    if (!redite && mots.length > 1) phrases.push(entree);
    Object.assign(suivi, { phrase, a: ts });
  }
  return { messages, phrases };
}
