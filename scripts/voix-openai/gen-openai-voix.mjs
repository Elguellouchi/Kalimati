// Kalimati : voix darija des cartes avec OpenAI (gpt-4o-mini-tts). À lancer sur le PC de la famille, jamais en ligne.
// La clé est lue dans le fichier .env (OPENAI_API_KEY=...). Elle n'est jamais écrite ailleurs ni affichée.
// Seuls les mots des cartes (et prénoms) sont envoyés. Jamais la voix de l'enfant.
// Usage :
//   node gen-openai-darija.mjs --env "C:\Users\HP\Projets\b2b-contact-platform\.env" --essais   -> 8 mots x 3 voix dans essais/
//   node gen-openai-darija.mjs --env "..." --tout --voix shimmer --langue fr   -> toutes les cartes en français dans fr/
//   node gen-openai-darija.mjs --env "..." --tout --voix coral                                     -> toutes les cartes dans dr/
//   node gen-openai-voix.mjs --env "..." --jeux     -> Lot AD : les 304 mots darija des jeux (voix shimmer) dans jeux-dr/,
//                                                      puis un seul fichier voix-jeux-dr.json à envoyer à Claude.
//   ... --jeux --mots jeu-foret,jeu-radis            -> refait seulement ces mots.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; };
const envPath = opt('--env', path.join(here, '.env'));
const envText = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
// Accepte un fichier .env (OPENAI_API_KEY=...) ou un fichier qui contient seulement la clé (ex. hq\\scripts\\.openai-token).
const fromEnv = (envText.match(/^\s*OPENAI_API_KEY\s*=\s*"?([^"\r\n]+)"?/m) || [])[1];
const rawFile = !envText.includes('=') && /^sk-[\w-]+$/.test(envText.trim()) ? envText.trim() : '';
const key = (process.env.OPENAI_API_KEY || fromEnv || rawFile || '').trim();
if (!key) { console.error('Clé OpenAI introuvable (OPENAI_API_KEY dans ' + envPath + ').'); process.exit(1); }

const pron = JSON.parse(fs.readFileSync(path.join(here, 'prononciation.json'), 'utf8'));
const LANGUE = opt('--langue', 'dr');  // 'dr' (darija) ou 'fr' (français)
// Lot AD : en mode --jeux, la liste vient de jeux-dr.json (fabriqué par tools/preparer-voix-jeux-dr.mjs).
// --mots jeu-foret,jeu-radis : refait seulement ces mots (et le fichier à envoyer ne contient qu'eux).
const SEULS = opt('--mots', '') ? new Set(opt('--mots', '').split(',').map((m) => m.trim()).filter(Boolean)) : null;
const JEUX = args.includes('--jeux') ? JSON.parse(fs.readFileSync(path.join(here, 'jeux-dr.json'), 'utf8')).mots.filter((m) => !SEULS || SEULS.has(m.id)) : null;
const indexFile = path.join(here, 'index.json');
const index = JEUX ? Object.fromEntries(JEUX.map((m) => [m.id, m.texte]))
  : JSON.parse(fs.readFileSync(fs.existsSync(indexFile) ? indexFile : path.join(here, '..', '..', 'voix', 'index.json'), 'utf8'))[LANGUE];
if (JEUX) for (const m of JEUX) if (m.latin) pron[m.id] = m.latin;

const MODEL = opt('--modele', 'gpt-4o-mini-tts');

const consigneFr = () => [
  'Tu parles en français standard, accent de France neutre et naturel.',
  'Voix de maman douce et chaleureuse qui parle à sa petite fille de 8 ans.',
  'Très claire, un peu lente, bien articulée. Pas d\'emphase théâtrale.',
  'Dis seulement le mot ou la courte phrase, une seule fois, sans rien ajouter.',
].join(' ');
// Ce qui est dit en français : « Prénom (Moi) » devient « Prénom, moi ».
const texteFr = (t) => t.replace(/\s*\(([^)]*)\)/g, ', $1').trim();

const consigne = (latin) => [
  'Tu parles en darija marocaine (arabe dialectal du Maroc, région de Rabat-Salé), pas en arabe classique ni en arabe du Moyen-Orient.',
  'Accent marocain naturel, comme une maman marocaine qui parle doucement à sa petite fille de 8 ans.',
  'Voix chaleureuse, calme, très claire, un peu lente. Pas d\'emphase théâtrale.',
  `Dis seulement le mot ou la courte phrase, une seule fois, sans rien ajouter. Prononciation : « ${latin} ».`,
].join(' ');

async function say(id, voice, target) {
  const text = LANGUE === 'fr' ? texteFr(index[id]) : index[id];
  const instructions = LANGUE === 'fr' ? consigneFr() : consigne(pron[id] || text);
  const body = { model: MODEL, voice, input: text, instructions, response_format: 'mp3', speed: 0.9 };
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const res = await fetch('https://api.openai.com/v1/audio/speech', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    if (res.ok) { fs.writeFileSync(target, Buffer.from(await res.arrayBuffer())); return true; }
    const msg = (await res.text()).slice(0, 200).replace(key, '***');
    console.error(`  ${id} (${voice}) essai ${attempt} : ${res.status} ${msg}`);
    if (res.status === 401 || res.status === 403) process.exit(2);
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  return false;
}

if (args.includes('--essais')) {
  const ids = ['c-base-je-veux', 'c-base-encore', 'c-base-aide-moi', 'c-base-j-ai-mal', 'c-besoins-toilettes', 'c-emotions-fatigue', 'c-personnes-sibling', 'c-base-c-est-quoi-'];
  const voices = (opt('--voix', 'coral,sage,shimmer')).split(',');
  const dir = path.join(here, 'essais'); fs.mkdirSync(dir, { recursive: true });
  for (const voice of voices) for (const id of ids) { await say(id, voice, path.join(dir, `${voice}__${id}.mp3`)); console.log('ok', voice, id); }
} else if (args.includes('--tout')) {
  const voice = opt('--voix', 'coral');
  const dir = path.join(here, LANGUE); fs.mkdirSync(dir, { recursive: true });
  let ok = 0; const ko = [];
  for (const id of Object.keys(index)) {
    const target = path.join(dir, `${id}.mp3`);
    if (fs.existsSync(target) && fs.statSync(target).size > 1000 && !args.includes('--refaire')) { ok += 1; continue; }
    if (await say(id, voice, target)) ok += 1; else ko.push(id);
  }
  console.log(`${ok} voix prêtes, ${ko.length} échecs ${ko.join(' ')}`);
} else if (JEUX) {
  // Lot AD : mots darija des jeux. Les fichiers déjà faits sont gardés (relancer reprend où il s'est arrêté).
  const voice = opt('--voix', 'shimmer');
  const dir = path.join(here, 'jeux-dr'); fs.mkdirSync(dir, { recursive: true });
  let ok = 0; const ko = [];
  for (const m of JEUX) {
    const target = path.join(dir, `${m.id}.mp3`);
    if (fs.existsSync(target) && fs.statSync(target).size > 1000 && !args.includes('--refaire') && !SEULS) { ok += 1; continue; }
    if (await say(m.id, voice, target)) { ok += 1; console.log(`ok ${ok}/${JEUX.length} ${m.texte}`); } else ko.push(m.id);
  }
  // Un seul fichier à envoyer : les sons et le mot dit pour chacun (aucune clé dedans).
  const mots = {};
  for (const m of JEUX) {
    const file = path.join(dir, `${m.id}.mp3`);
    if (fs.existsSync(file) && fs.statSync(file).size > 1000) mots[m.id] = { texte: m.texte, mp3: fs.readFileSync(file).toString('base64') };
  }
  const pack = path.join(here, 'voix-jeux-dr.json');
  fs.writeFileSync(pack, JSON.stringify({ voix: voice, modele: MODEL, fait: new Date().toISOString(), mots }));
  console.log(`${ok} voix prêtes, ${ko.length} échecs ${ko.join(' ')}`);
  console.log(`Fichier à envoyer à Claude : ${pack}`);
} else {
  console.log('Préciser --essais, --tout ou --jeux');
}
