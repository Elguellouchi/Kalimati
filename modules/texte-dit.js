// texte-dit.js — Lot AL (A03-30, A03-31) : ce que l'on sait d'un texte traduit au moment de le dire.
// Un texte affiché est aussi le texte dit. Deux défauts venaient de là :
//   - darija écrite en lettres latines : « Wri li » partait à la voix française, alors que « وري لي » est enregistré ;
//   - anglais, espagnol… : « Choose a sticker. » partait à la voix française, et une consigne restée en français à la voix anglaise.
// Les fonctions de traduction (tx, exTx, clinicT…) notent ici ce qu'elles viennent de rendre ; speech.js le relit pour choisir la voix.
// Dépendances : languages.js (écriture de la darija).
// API exportée : noter, noteDe, noteEcran, noterDejaEnDarija, brancherBout, bout, enLettresArabes, sansDessins.
// État partagé : les 1 500 derniers textes traduits (en mémoire seulement, jamais enregistrés).
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a03.mjs, tools/test-dessins-non-dits.mjs.
import { getDarijaScript, setDarijaScript, isExtraLang } from './languages.js';

const NOTES_MAX = 1500;
const notes = new Map(); // texte simplifié → { lang, jumeau, mots }
// Un émoji, un point ou une majuscule en plus ne change pas la phrase.
const ecritsEnDarija = new Set(); // 11.21 : les textes déjà écrits en darija, en lettres latines ; gardés plus longtemps que les notes (l'écran relit de vieux textes)
const cle = (texte) => String(texte ?? '').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim().toLowerCase();

// Fait un calcul comme si la famille avait choisi les lettres arabes, puis remet son choix.
export function enLettresArabes(faire) {
  const avant = getDarijaScript();
  setDarijaScript('arabe');
  try { return faire(); } finally { setDarijaScript(avant); }
}

// Note un texte traduit et le rend tel quel.
//   lang    : la langue demandée par l'écran ;
//   traduit : faux si la traduction manque (le texte est resté en français) ;
//   refaire : refait le même texte ; appelé seulement s'il faut le dire, en lettres arabes ;
//   mots    : faux quand un mot français du texte EST l'exercice (« écris le mot : eau »).
export function noter(texte, lang, { traduit = true, refaire = null, mots = true } = {}) {
  const latine = lang === 'dr' && getDarijaScript() === 'latin';
  if (!latine && !(isExtraLang(lang) && lang !== 'ar')) return texte;
  const k = cle(texte);
  if (!k) return texte;
  if (latine && traduit) ecritsEnDarija.add(k);
  notes.delete(k);
  notes.set(k, { lang: traduit ? lang : 'fr', jumeau: latine ? refaire : null, mots });
  if (notes.size > NOTES_MAX) notes.delete(notes.keys().next().value);
  return texte;
}

// { lang, jumeau, mots } ou null. jumeau : le même texte en lettres arabes, ou ''.
export function noteDe(texte) {
  const note = notes.get(cle(texte));
  if (!note) return null;
  const jumeau = note.jumeau ? String(enLettresArabes(note.jumeau) || '') : '';
  return { lang: note.lang, mots: note.mots, jumeau: /[\u0600-\u06FF]/.test(jumeau) ? jumeau : '' };
}

// 11.21 : pour l'écran. Un texte noté en darija y est déjà écrit en lettres latines. Resté en français, son texte en lettres arabes est celui que la voix dit.
// Sans note, un chiffre au milieu d'un mot (« ma3joun », « 7lib ») dit la même chose : le français n'en a pas (« Réponse attendue : « kayn3ess » » est du français).
const FRANCAIS = /[éèêëàâçùûîïôœ]|\b(?:les?|des?|du|une?|et|est|pour|avec|sans|dans|sur|vous|votre|viens|je|tu)\b/i;
const CHIFFRE_LETTRE = /\p{L}[379]\p{L}|(?!mp3)\p{L}\p{Ll}[379](?![\p{L}\d])|(?:^|[^\p{L}\d])[379](?!i?[èe]me)\p{L}{2,}/u; // sans « regarder derrière » : iOS 16.4
// Les textes de darija écrits à la main avant la 11.21, sans chiffre (« Nakoul », « Nsedd robini ») : rien ne les distinguait du français, et l'écran
// les remplaçait par l'arabe de l'école (« Aakol »). Leur liste est à la fin de section-i18n-dr-latin.js.
export const noterDejaEnDarija = (textes) => textes.forEach((t) => ecritsEnDarija.add(cle(t)));
export function noteEcran(texte) {
  if (ecritsEnDarija.has(cle(texte))) return { lang: 'dr', jumeau: '' };
  return noteDe(texte) || (CHIFFRE_LETTRE.test(String(texte ?? '')) && !FRANCAIS.test(String(texte)) ? { lang: 'dr', jumeau: '' } : null);
}

// 11.21 : un bout glissé dans une phrase (« {species} », « {place} ») arrive souvent en français. En lettres arabes, l'écran relit la phrase entière et le
// traduit. En lettres latines, rien ne distingue plus ce bout du reste : il est écrit en darija ici, au moment où la phrase se fait. Un nom propre reste.
let ecrireBout = null;
export const brancherBout = (fn) => { ecrireBout = fn; }; // ecran-arabe.js, qui a les tables
const NOM_PROPRE = /^(?:name|nom|sister|own|code)$/;
export function bout(valeur, lang, trou = '', auDebut = false) {
  const texte = String(valeur);
  if (lang !== 'dr' || !ecrireBout || getDarijaScript() !== 'latin' || NOM_PROPRE.test(trou) || !/\p{L}{2}/u.test(texte)) return texte;
  const ecrit = ecrireBout(texte);
  return ecrit === texte || auDebut ? ecrit : ecrit.replace(/^(\P{L}*)(\p{Lu})(?=\p{Ll})/u, (_, avant, lettre) => avant + lettre.toLowerCase());
}

// Un dessin ne se dit pas. Collé au texte (« آه غلطت 🙈 »), il empêchait de trouver le son enregistré, et la voix du téléphone
// décrivait le singe. Les degrés, les formules (ﷺ) et les lettres liées ne sont pas des dessins : ils restent.
const DESSINS = /(?:[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}\u2190-\u21FF\u25A0-\u25FF\u2600-\u2775\u2794-\u27BF\u2B00-\u2BFF][\u{1F3FB}-\u{1F3FF}\uFE0E\uFE0F\u20E3\u200D\u{E0020}-\u{E007F}]*)+/gu;
export const sansDessins = (texte) => {
  const brut = String(texte ?? '');
  const reste = brut.replace(DESSINS, ' ').replace(/[\uFE0E\uFE0F\u20E3]/g, ''); // « 3️⃣ » garde son chiffre
  return reste === brut ? brut : reste.replace(/\s+/g, ' ').trim();
};
