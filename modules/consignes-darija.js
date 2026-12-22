// consignes-darija.js — Lot AK : morceaux de consigne en darija (« un fruit », « ce qui sert à couper », « de couleur rouge »).
// Dépendances : aucune.
// API exportée : PARTIES, COULEURS, POSITIONS, TAILLES, partieDarija.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ak.mjs.
// Un morceau absent d'ici reste dit en arabe classique (arabe-repli.js). Le mode arabe ne passe jamais par ce fichier.
// Rempli par la liste relue par Aziz, avec les sons du même passage : un texte sans son ferait revenir la voix du téléphone.
export const PARTIES = {};
export const COULEURS = {};
export const POSITIONS = {};
export const TAILLES = {};

const net = (s) => String(s || '').replace(/[’']/g, '’').replace(/\s+/g, ' ').trim();

// nom(mot) : le mot du catalogue en darija, ou null. d : dictionnaires (remplacés par le test).
export function partieDarija(part, nom = () => null, d = { PARTIES, COULEURS, POSITIONS, TAILLES }) {
  const x = net(part);
  if (!x) return null;
  if (d.PARTIES[x]) return d.PARTIES[x];
  let m = /^quelque chose de couleur (.+)$/.exec(x);
  if (m) return d.COULEURS[m[1]] ? `شي حاجة ${d.COULEURS[m[1]]}` : null;
  m = /^(.+) de couleur (.+)$/.exec(x);
  if (m) return d.PARTIES[m[1]] && d.COULEURS[m[2]] ? `${d.PARTIES[m[1]]} ${d.COULEURS[m[2]]}` : null;
  m = /^(grand|petit) (.+?)(?: sur fond (rose|vert))?$/.exec(x);
  if (m) { const debut = d.TAILLES[`${m[1]}|${m[3] || ''}`]; const mot = debut && nom(m[2]); return mot ? `${debut} ${mot}` : null; }
  m = /^(.+) (sur|sous|dans|devant|derrière) la boîte$/.exec(x);
  if (m) { const mot = d.POSITIONS[m[2]] && nom(m[1]); return mot ? `${mot} ${d.POSITIONS[m[2]]}` : null; }
  return null;
}
