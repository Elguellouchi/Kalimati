// generate-darija-voices.mjs — fabrique sur le PC les mp3 darija (OpenAI, voix Shimmer) des mots du
// lexique qui n'en ont pas encore. Aucun appel réseau n'est fait par l'application : ce script tourne
// une seule fois, à la main, avec la clé du parent dans l'environnement.
// Usage : node tools/generate-darija-voices.mjs [--dry-run] [--limit N]
// Dépendances : lexique/lexique-v1.csv, voix/index.json (lecture/écriture).
// Tests : aucun (script de fabrication, jamais chargé par l'application).

import { readFile, writeFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../', import.meta.url)));
const KEY = process.env.OPENAI_API_KEY || '';
const MODEL = 'gpt-4o-mini-tts';
const VOICE = 'shimmer';
const INSTRUCTIONS = 'Lis en darija marocaine, voix chaleureuse et claire, pour un enfant.';
const dryRun = process.argv.includes('--dry-run');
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

async function fileExists(path) {
  try { await stat(path); return true; } catch { return false; }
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

const words = parseCsv(await readFile(resolve(root, 'lexique/lexique-v1.csv'), 'utf8'));
const index = JSON.parse(await readFile(resolve(root, 'voix/index.json'), 'utf8'));
index.dr = index.dr || {};
const todo = words.filter((word) => word.dr_ar && word.wordId);
if (!dryRun && !KEY) {
  console.error('Clé absente : placez OPENAI_API_KEY dans l’environnement (jamais dans le code).');
  process.exit(1);
}
let done = 0;
for (const word of LIMIT ? todo.slice(0, LIMIT) : todo) {
  const file = resolve(root, `voix/dr/${word.wordId}.mp3`);
  if (!dryRun && index.dr[word.wordId] === word.dr_ar && await fileExists(file)) continue;
  if (dryRun) { console.log(`[à faire] ${word.wordId} → ${word.dr_ar}`); continue; }
  const audio = await say(word.dr_ar);
  await writeFile(file, audio);
  index.dr[word.wordId] = word.dr_ar;
  done += 1;
  console.log(`${word.wordId} : ok (${audio.length} octets)`);
}
if (!dryRun) {
  await writeFile(resolve(root, 'voix/index.json'), `${JSON.stringify(index, null, 1)}\n`, 'utf8');
  console.log(`voix darija fabriquées : ${done}. Relancer tools/import-lexique.mjs pour la liste des manquants.`);
}
