// consignes-en-attente.mjs — 11.07 (réponses 24, 26 et 28) : consignes passées au « nous » ou au « je » dont le son d'Achird n'est pas encore livré.
// La liste est fermée : tools/voix-en-fabrication.json. Dès qu'un son arrive dans voix/index.json, sa ligne doit partir de la liste (test-lot-ai et test-reponses-g le demandent).
// Tant qu'il reste une ligne, cette version ne doit pas être publiée : la voix du téléphone dirait ces phrases à la place d'Achird.
import { readFileSync } from 'node:fs';

export const net = (t) => String(t ?? '').replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"()]/g, ' ').replace(/\s+/g, ' ').trim();
export const EN_ATTENTE = JSON.parse(readFileSync(new URL('./voix-en-fabrication.json', import.meta.url), 'utf8'));
// Consignes en deux morceaux : le début est à enregistrer, la suite a déjà son son.
const DEBUTS = ['نقيسو', 'نقيسو الأول التصويرة', 'نوريو ونڭولو الأجزاء ديال', 'نديرو بحال بحال', 'نكتبو الكلمة', 'نعدو غير', 'نرجعوهم ف الترتيب', 'نكملو'];
export const enAttente = (texte) => { const t = net(texte); return EN_ATTENTE.includes(t) || DEBUTS.some((d) => EN_ATTENTE.includes(d) && t.startsWith(`${d} `)); };
