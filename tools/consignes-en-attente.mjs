// consignes-en-attente.mjs — 11.07 (réponses 24, 26 et 28) : consignes passées au « nous » ou au « je » dont le son d'Achird n'est pas encore livré.
// La liste est fermée : tools/voix-en-fabrication.json. Dès qu'un son accepté par Aziz arrive (tools/sons-valides.json), sa ligne doit partir de la liste (test-lot-ai et test-reponses-g le demandent).
// 14e passage (24/12) : la liste garde aussi les textes qui ont encore un ancien son, jamais accepté, le temps de le refaire (« Aide-moi », « les dents du bas », « refroidir » : نبرد dit « nberred »).
// 01/01/2027 : les quatre consignes neuves de C.1 et C.3 sont à part. Aucun jeu ne les propose sans leur son (CONSIGNES_SANS_SON dans modules/content.js).
// Pour tout autre texte : tant qu'il reste une ligne, cette version ne doit pas être publiée : la voix du téléphone, ou un son qu'Aziz n'a pas accepté, dirait ces phrases.
import { readFileSync } from 'node:fs';

export const net = (t) => String(t ?? '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"()]/g, ' ').replace(/\s+/g, ' ').trim();
const lire = (f) => JSON.parse(readFileSync(new URL(f, import.meta.url), 'utf8'));
export const EN_ATTENTE = lire('./voix-en-fabrication.json').map(net);
// Textes dont le son est accepté par Aziz, à l'octet près (test-sons-valides.mjs compare les sons eux-mêmes).
export const ACCEPTES = new Set(Object.values(lire('./sons-valides.json')).map(([texte]) => net(texte)));
// Consignes en deux morceaux : le début est à enregistrer, la suite a déjà son son.
const DEBUTS = ['نقيسو', 'نوريو التصويرة فالأول', 'نديرو بحال بحال', 'نكتبو الكلمة', 'نحسبو', 'نحسبو غير', 'نرجعوهم ف الترتيب', 'نكملو'];
export const enAttente = (texte) => { const t = net(texte); return EN_ATTENTE.includes(t) || DEBUTS.some((d) => EN_ATTENTE.includes(d) && t.startsWith(`${d} `)); };
