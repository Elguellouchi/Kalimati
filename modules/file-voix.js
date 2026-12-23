// file-voix.js — Lot AF : une seule voix à la fois. Le mot est dit en entier, puis vient le bravo.
// Problème corrigé (entendu par le parent le 22/12) : les sons enregistrés ne s'attendaient pas entre eux.
// Le « bravo » partait, le mot partait 0,3 s après et l'un coupait ou couvrait l'autre.
// Règles :
//   1) un son attend toujours la fin du précédent ; il part tout de suite si rien ne parle ;
//   2) « bravo » et petites notes passent après les mots demandés au même moment ;
//   3) un seul bravo par réussite : le plus récent remplace celui qui attend encore ;
//   4) toucher deux fois le même haut-parleur ne fait pas dire deux fois la même chose ;
//   5) enfant très rapide : au plus deux mots en attente, les plus anciens sont oubliés (sauf « garder » : un compte) ;
//   6) stopSpeaking() (changement de carte ou d'écran) vide tout ;
//   7) un son qui ne donne plus signe de vie pendant 20 s est vraiment coupé, puis la file continue.
// Dépendances : aucune (utilisable dans les tests Node).
// API exportée : direDansOrdre, jouerApresMots, jouerSiSilence, viderFile, voixOccupee, attendreSilence, prolonger, surSonBloque,
// estBravo, COUPE.
// État partagé : une file unique pour toute l'application.
// Journal erreurs : aucun (speech.js note le son bloqué).
// Tests : tools/test-lot-af.mjs, tools/test-lot-al-a03.mjs, tools/e2e/lot-af-ordre-des-sons.spec.mjs.

const GRACE_MS = 60; // le temps que le jeu demande son mot après la petite musique
const MEME_REUSSITE_MS = 800; // au-delà, un nouveau son est une nouvelle consigne : il attend le bravo
const ATTENTE_MAX = 2;
const SANS_VIE_MS = 20000; // un son bloqué ne rend jamais l'application muette

// Lot AL (A03-06) : réponse d'un son coupé exprès (écran quitté, autre mot touché). Ce n'est ni « dit » (true)
// ni « fichier absent » (false) : l'appelant ne doit ni redire la phrase, ni dire la suite.
export const COUPE = 'coupe';

// Les félicitations des 11 langues. « ¡ » seul n'en est pas une : « ¡Va a tu jardín! » (A03-32).
const BRAVO = /^[\s¡]*(brav[oa]\b|برافو|أحسنت|مزيان|super\b|gagné|well done|great job|muy bien|genial\b|muito bem|goed zo|goed gedaan|toll\b|aferin|真棒)/i;
export const estBravo = (text) => BRAVO.test(String(text || ''));

let attente = []; // { run, key, bravo, garder, at, fini }
let enCours = null;
let couperLeSon = () => {}; // posé par speech.js : coupe le son en cours, sans vider la file
let reveil = 0;
const silences = new Set();

const maintenant = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function silence() {
  if (enCours || attente.length) return;
  for (const ok of [...silences]) { silences.delete(ok); ok(true); }
}

function suivant() {
  if (enCours || !attente.length) { silence(); return; }
  const item = attente[0];
  // Un bravo laisse au jeu le temps de demander le mot.
  const reste = item.bravo ? GRACE_MS - (maintenant() - item.at) : 0;
  if (reste > 0) {
    clearTimeout(reveil);
    reveil = setTimeout(suivant, reste);
    return;
  }
  attente.shift();
  enCours = item;
  let clos = false;
  const fin = (value) => {
    if (clos) return;
    clos = true;
    clearTimeout(garde);
    item.fini(value);
    if (enCours === item) { enCours = null; suivant(); }
  };
  item.couper = fin;
  // Lot AL (A03-17) : la garde compte depuis le dernier signe de vie, pas depuis le début : un long texte n'est plus
  // couvert par le mot suivant. À l'échéance, le son est vraiment coupé avant de passer au suivant.
  let garde = 0;
  item.prolonger = (ms) => {
    clearTimeout(garde);
    garde = setTimeout(() => { try { couperLeSon(); } finally { fin(false); } }, SANS_VIE_MS + ms);
  };
  item.prolonger(0);
  let result;
  try { result = item.run(); } catch { fin(false); return; }
  Promise.resolve(result).then(fin, () => fin(false));
}

// Appelé pendant un son qui avance : `ms` = le temps prévu pour le morceau qui commence.
export function prolonger(ms = 0) { if (enCours?.prolonger) enCours.prolonger(Math.max(0, Number(ms) || 0)); }
export function surSonBloque(couper) { couperLeSon = couper; }

// Ajoute un son à la file. Renvoie une promesse tenue quand il est fini (ou abandonné).
// garder : jamais oublié, même si l'enfant touche très vite (les nombres d'un compte, A03-18).
export function direDansOrdre(run, { key = '', bravo = false, garder = false } = {}) {
  if (key) {
    const same = enCours?.key === key ? enCours : attente.find((x) => x.key === key);
    if (same) return same.promise;
  }
  const item = { run, key, bravo, garder, at: maintenant() };
  item.promise = new Promise((resolve) => { item.fini = resolve; });
  if (bravo) {
    // Un seul bravo parlé à la fois : la phrase du jeu remplace le « Bravo ! » général. Celui qui attendait l'ancien
    // attend le nouveau : ce n'est pas une coupure, la suite du jeu doit avoir lieu.
    if (key) attente = attente.filter((x) => { if (x.bravo && x.key) { x.fini(item.promise); return false; } return true; });
    attente.push(item);
  } else {
    const firstBravo = attente.findIndex((x) => x.bravo && maintenant() - x.at < MEME_REUSSITE_MS);
    if (firstBravo >= 0) attente.splice(firstBravo, 0, item); else attente.push(item);
    const mots = attente.filter((x) => !x.bravo && !x.garder);
    while (mots.length > ATTENTE_MAX) { const old = mots.shift(); attente.splice(attente.indexOf(old), 1); old.fini(COUPE); }
  }
  suivant();
  return item.promise;
}

// Petite musique de réussite : après les mots. `run` renvoie sa durée en millisecondes.
export function jouerApresMots(run) {
  return direDansOrdre(() => new Promise((resolve) => { setTimeout(resolve, Number(run()) || 0); }), { bravo: true });
}

// Petit bip : seulement si personne ne parle et si aucun mot n'est demandé juste après.
// Il garde sa place (0,25 s) : une phrase demandée pendant le bip attend sa fin (V.3).
export function jouerSiSilence(run, duree = 250) {
  if (enCours || attente.length) return;
  setTimeout(() => {
    if (enCours || attente.length) return;
    direDansOrdre(() => new Promise((resolve) => { run(); setTimeout(resolve, duree); }));
  }, GRACE_MS);
}

export function viderFile() {
  clearTimeout(reveil);
  const old = attente;
  attente = [];
  const current = enCours;
  enCours = null;
  for (const item of old) item.fini(COUPE);
  if (current?.couper) current.couper(COUPE);
  silence();
}

export const voixOccupee = () => Boolean(enCours || attente.length);

// Attend que tout ce qui est demandé soit dit (au plus `maxMs`), pour ne pas passer au jeu suivant sur un mot.
export function attendreSilence(maxMs = 6000) {
  if (!voixOccupee()) return Promise.resolve(true);
  return new Promise((resolve) => {
    const ok = (value) => { clearTimeout(garde); silences.delete(ok); resolve(value); };
    const garde = setTimeout(() => ok(false), maxMs);
    silences.add(ok);
  });
}
