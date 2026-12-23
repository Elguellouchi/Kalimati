// generate-darija-voices.mjs — ANCIEN OUTIL (voix Shimmer d'OpenAI). La voix de Kalimati est maintenant Achird, choisie par
// Aziz le 21/12/2026 : ne pas s'en servir sans son accord. Gardé pour la liste des mots du lexique qui n'ont aucun son.
// Aucun appel réseau n'est fait par l'application : ce script se lance à la main, sur le PC.
// Usage : node tools/generate-darija-voices.mjs [--limit N]              → dit ce qui manque, n'écrit rien, n'appelle rien
//         node tools/generate-darija-voices.mjs --ecrire [--limit N]     → fabrique seulement ces mots-là
// Lot AL (A23-01) : un mot déjà dit, même sous un autre nom de fichier (jeu-…, dit-…), n'est jamais refait, et un fichier
// qui existe n'est jamais remplacé. Avant, 358 sons Shimmer passaient devant les sons Achird.
// Dépendances : lexique/lexique-v1.csv, voix/index.json (lecture ; écriture avec --ecrire).
// Tests : tools/test-lot-al-out.mjs (choix des mots à faire).

import { readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanceDirectement } from './lance-directement.mjs';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const KEY = process.env.OPENAI_API_KEY || '';
const MODEL = 'gpt-4o-mini-tts';
const VOICE = 'shimmer';
const INSTRUCTIONS = 'Lis en darija marocaine, voix chaleureuse et claire, pour un enfant.';
const ECRIRE = process.argv.includes('--ecrire');
const limitArg = process.argv.indexOf('--limit');
const LIMIT = limitArg > -1 ? Number(process.argv[limitArg + 1]) || 0 : 0;

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ';') { row.push(cell); cell = ''; }
    else if (ch === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (ch !== '\r') cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [header, ...body] = rows.filter((entry) => entry.some(Boolean));
  const index = Object.fromEntries(header.map((name, position) => [name, position]));
  return body.map((entry) => Object.fromEntries(header.map((name) => [name, entry[index[name]] ?? ''])));
}

async function say(text) {
  const response = await fetch('https://api.openai.com/v1/audio/speech', {
    method: 'POST',
    headers: { Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: MODEL, voice: VOICE, input: text, instructions: INSTRUCTIONS, response_format: 'mp3' }),
  });
  if (!response.ok) throw new Error(`openai_${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

// Rend les mots vraiment à faire et ceux qu'on laisse. La limite s'applique APRÈS le tri (A23-03) : relancer « --limit 20 »
// prend les 20 suivants, pas toujours les mêmes.
export function motsAFaire(words, dr = {}, existe = () => false, limite = 0) {
  const dits = new Set(Object.values(dr));
  const aFaire = [];
  const gardes = [];
  for (const word of words) {
    if (!word.dr_ar || !word.wordId || dits.has(word.dr_ar)) continue;
    if (existe(word.wordId)) { gardes.push(word); continue; } // un son est là, avec un autre texte : à regarder à la main
    dits.add(word.dr_ar); // deux cartes, même mot : un seul son, retrouvé par le texte
    aFaire.push(word);
  }
  return { aFaire: limite ? aFaire.slice(0, limite) : aFaire, total: aFaire.length, gardes };
}

if (lanceDirectement(import.meta.url)) {
  const words = parseCsv(await readFile(resolve(root, 'lexique/lexique-v1.csv'), 'utf8'));
  const index = JSON.parse(await readFile(resolve(root, 'voix/index.json'), 'utf8'));
  index.dr = index.dr || {};
  const presents = new Set((await readdir(resolve(root, 'voix/dr'))).map((name) => name.replace(/\.mp3$/, '')));
  const { aFaire, total, gardes } = motsAFaire(words, index.dr, (id) => presents.has(id), LIMIT);
  for (const word of gardes) console.log(`[gardé] ${word.wordId} : un son existe avec un autre texte (« ${index.dr[word.wordId] || '?'} » → « ${word.dr_ar} ») ; rien n'est remplacé`);
  if (!ECRIRE) {
    for (const word of aFaire) console.log(`[à faire] ${word.wordId} → ${word.dr_ar}`);
    console.log(`${total} mot(s) sans aucun son. Rien n'a été écrit (ajouter --ecrire pour fabriquer, avec l'accord d'Aziz : voix ${VOICE}, pas Achird).`);
  } else {
    if (!KEY) {
      console.error('Clé absente : placez OPENAI_API_KEY dans l’environnement (jamais dans le code).');
      process.exit(1);
    }
    let done = 0;
    for (const word of aFaire) {
      const audio = await say(word.dr_ar);
      await writeFile(resolve(root, `voix/dr/${word.wordId}.mp3`), audio, { flag: 'wx' }); // « wx » : refuse un fichier qui existe
      index.dr[word.wordId] = word.dr_ar;
      // Écrit après chaque son (A23-02) : une panne au milieu ne perd rien de ce qui est déjà fait.
      await writeFile(resolve(root, 'voix/index.json'), JSON.stringify(index, null, 1), 'utf8');
      done += 1;
      console.log(`${word.wordId} : ok (${audio.length} octets)`);
    }
    console.log(`voix darija fabriquées : ${done} sur ${total}. Ensuite : node tools/empreintes-voix.mjs && node tools/mesurer-voix.mjs && node tools/import-lexique.mjs`);
  }
}
