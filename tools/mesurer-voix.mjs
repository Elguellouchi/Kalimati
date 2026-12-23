// mesurer-voix.mjs — Lot AJ : mesure chaque son darija livré (durée parlée, volume de la fin) pour repérer un son coupé.
// La transcription de Google annonce le texte entier même quand le son s'arrête au milieu : seule la mesure le voit.
// À relancer après tout changement dans voix/dr (il faut ffmpeg) : node tools/empreintes-voix.mjs && node tools/mesurer-voix.mjs
// Écrit tools/mesures-voix.json : { id: [empreinte, secondes parlées, volume de la fin de 0 à 1, plus long silence au milieu] }. Un son déjà mesuré n'est pas refait.
import { execFile } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { lanceDirectement } from './lance-directement.mjs';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
export const FICHIER = at('tools/mesures-voix.json');
const TAUX = 24000; const PAS = TAUX / 100; // tranches de 10 ms ; 24 kHz pour entendre « س » et « ش »

export function mesurerPcm(pcm) {
  const n = Math.floor(pcm.length / 2 / PAS);
  const force = Array.from({ length: n }, (_, i) => { let s = 0; for (let j = 0; j < PAS; j += 1) s += Math.abs(pcm.readInt16LE((i * PAS + j) * 2)); return s / PAS; });
  const max = Math.max(1, ...force);
  const seuil = Math.max(30, max * 0.03);
  const parle = force.filter((x) => x > seuil).length / 100;
  let trou = 0; let suite = 0; const bout = force.findLastIndex((x) => x > seuil);
  for (let i = force.findIndex((x) => x > seuil); i >= 0 && i <= bout; i += 1) { suite = force[i] > seuil ? 0 : suite + 1; trou = Math.max(trou, suite); }
  let fin = force.length; while (fin > 3 && force[fin - 1] < 15) fin -= 1; // silence ajouté par le mp3
  const derniers = force.slice(Math.max(0, fin - 4), Math.max(1, fin - 1));
  return [Number(parle.toFixed(2)), Number((derniers.reduce((a, b) => a + b, 0) / Math.max(1, derniers.length) / max).toFixed(2)), trou / 100];
}
export const lettres = (texte) => String(texte).replace(/[^\u0621-\u064A\u0686\u06A4\u06AD]/g, '').length;
const SON_TENU = /^([\u0621-\u064A])\1{2,}$|^[أإ]([وي])\2+$/;
// Moins de 0,058 s par lettre (5 lettres et plus) : du texte manque. Une fin à plus de 35 % du volume : le son est coupé net.
const PAUSE_ECRITE = /[،,.:؛؟?!…]\s*\S/;
const motSeul = (texte) => !/\s/.test(String(texte).replace(/[!.…،؟?,:؛«»]/g, '').trim());
export function defaut(texte, [parle, fin, trou = 0]) {
  if (SON_TENU.test(texte)) return parle < 0.55 ? 'son tenu trop court' : '';
  if (lettres(texte) >= 5 && parle / lettres(texte) < 0.058) return 'trop court pour son texte';
  if (fin > 0.35) return 'coupé net à la fin';
  // Un mot seul avec plus de 0,34 s de silence au milieu : il est dit en deux morceaux (« مو… تو »).
  if (motSeul(texte) && trou > 0.34) return 'mot coupé en deux';
  // Lot AL (A23-21) : une phrase sans virgule ni point au milieu ne s'arrête pas une seconde. C'est Aziz qui tranche à l'oreille.
  if (!motSeul(texte) && !PAUSE_ECRITE.test(texte) && trou >= 1) return 'long silence au milieu de la phrase';
  return parle < 0.1 ? 'muet' : '';
}

if (lanceDirectement(import.meta.url)) {
  const index = JSON.parse(readFileSync(at('voix/index.json'), 'utf8'));
  const avant = existsSync(FICHIER) ? JSON.parse(readFileSync(FICHIER, 'utf8')) : {};
  const ids = Object.keys(index.dr); const apres = {};
  // Lot AL (A23-22) : un son ajouté sans empreinte faisait planter la mesure avec un message incompréhensible.
  const sans = ids.filter((id) => !index.h?.[id]);
  if (sans.length) {
    console.error(`${sans.length} son(s) sans empreinte (${sans.slice(0, 3).join(', ')}) : lancer d'abord node tools/empreintes-voix.mjs`);
    process.exit(1);
  }
  const lire = (id) => new Promise((ok, non) => { execFile('ffmpeg', ['-v', 'error', '-threads', '1', '-i', at(`voix/dr/${id}.mp3`), '-ac', '1', '-ar', String(TAUX), '-f', 's16le', '-'], { encoding: 'buffer', maxBuffer: 5e7 }, (e, out) => (e ? non(e) : ok(out))); });
  let suivant = 0; let neufs = 0;
  await Promise.all(Array.from({ length: 6 }, async () => {
    while (suivant < ids.length) {
      const id = ids[suivant]; suivant += 1;
      if (avant[id]?.length === 4 && avant[id][0] === index.h[id]) { apres[id] = avant[id]; continue; }
      apres[id] = [index.h[id], ...mesurerPcm(await lire(id))]; neufs += 1;
      if (neufs % 400 === 0) console.log(`${neufs} sons mesurés`);
    }
  }));
  writeFileSync(FICHIER, `{\n${ids.map((id) => `${JSON.stringify(id)}:${JSON.stringify(apres[id])}`).join(',\n')}\n}\n`);
  const mauvais = ids.map((id) => [id, index.dr[id], ...apres[id].slice(1), defaut(index.dr[id], apres[id].slice(1))]).filter((x) => x[5]);
  console.log(`${ids.length} sons, ${neufs} nouvelles mesures, ${mauvais.length} à revoir`);
  for (const m of mauvais) console.log(m.join(' | '));
}
