// preparer-voix-jeux-dr.mjs — Lot AD : voix enregistrées (Shimmer) des mots darija des jeux.
// 1) node tools/preparer-voix-jeux-dr.mjs            → écrit scripts/voix-openai/jeux-dr.json (liste des mots à dire)
//    node tools/preparer-voix-jeux-dr.mjs --check    → vérifie que la liste est à jour (tests)
// 2) Sur le PC familial : node gen-openai-voix.mjs --env "..." --jeux → voix-jeux-dr.json (sons + mot dit)
// 3) node tools/preparer-voix-jeux-dr.mjs --deballer <voix-jeux-dr.json>             → dit ce qui changerait, n'écrit rien
//    node tools/preparer-voix-jeux-dr.mjs --deballer <voix-jeux-dr.json> --ecrire    → ajoute seulement les sons absents
//    … --ecrire --remplacer jeu-foret,jeu-radis                                      → remplace ces sons-là, nommés un par un
//    → écrit voix/dr/jeu-<id>.mp3 et ajoute voix/index.json dr["jeu-<id>"] = mot dit.
//    Lot AL (A23-04) : un son qui existe (Achird, écouté par Aziz) n'est jamais remplacé sans être nommé. Avant, un vieux
//    paquet Shimmer écrasait les 304 sons d'un coup.
//    Seuls les sons dont le mot dit est encore le mot actuel du jeu sont gardés (un mot corrigé depuis
//    retombe sur la voix du téléphone, jamais un ancien mot). Aucune clé n'est dans ces fichiers.
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CATALOG } from '../modules/catalog.js';
import { darijaOf } from '../modules/word-lang.js';
import { lanceDirectement } from './lance-directement.mjs';

const at = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const LIST = at('../scripts/voix-openai/jeux-dr.json');
const INDEX = at('../voix/index.json');
const VOIX_DR = at('../voix/dr/');

export const gameVoiceId = (conceptId) => `jeu-${conceptId}`;

// Un mot par concept du catalogue qui a un mot darija. Doublons gardés : deux concepts peuvent avoir le
// même mot, chaque fichier reste petit et l'appli retrouve le son par l'identifiant du jeu.
export function buildList(catalog = CATALOG) {
  const mots = [];
  for (const c of catalog) {
    const d = darijaOf(c.fr, c.id);
    if (d) mots.push({ id: gameVoiceId(c.id), fr: c.fr, texte: d.ar, latin: d.lat || '' });
  }
  return { note: 'Lot AD — mots darija des jeux à dire avec la voix Shimmer (gen-openai-voix.mjs --jeux).', mots };
}
export const renderList = (list) => `${JSON.stringify(list, null, 2)}\n`;

// Garde seulement les sons valides : identifiant connu, mot dit = mot actuel, vrai mp3 (ID3 ou trame MPEG).
export function unpack(pack, list = buildList()) {
  const want = new Map(list.mots.map((m) => [m.id, m.texte]));
  const kept = [];
  const skipped = [];
  for (const [id, entry] of Object.entries(pack?.mots || {})) {
    const bytes = Buffer.from(String(entry?.mp3 || ''), 'base64');
    const isMp3 = bytes.length > 1000 && (bytes.subarray(0, 3).toString('latin1') === 'ID3' || (bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0));
    if (!want.has(id) || want.get(id) !== entry?.texte || !isMp3 || !/^jeu-[a-z0-9-]+$/.test(id)) { skipped.push(id); continue; }
    kept.push({ id, texte: entry.texte, bytes });
  }
  return { kept, skipped };
}

// Parmi les sons du paquet : lesquels écrire ? Un son présent est gardé, sauf s'il est nommé dans « remplacer ».
export function choisir(kept, existe, remplacer = []) {
  const nommes = new Set(remplacer);
  const aEcrire = kept.filter((k) => !existe(k.id) || nommes.has(k.id));
  const ids = new Set(aEcrire.map((k) => k.id));
  return { aEcrire, gardes: kept.filter((k) => !ids.has(k.id)).map((k) => k.id) };
}

if (lanceDirectement(import.meta.url)) {
  const args = process.argv.slice(2);
  const i = args.indexOf('--deballer');
  if (i >= 0) {
    const pack = JSON.parse(readFileSync(args[i + 1], 'utf8'));
    const { kept, skipped } = unpack(pack);
    const j = args.indexOf('--remplacer');
    const nommes = j >= 0 ? String(args[j + 1] || '').split(',').map((id) => id.trim()).filter((id) => id && !id.startsWith('--')) : [];
    const { aEcrire, gardes } = choisir(kept, (id) => existsSync(`${VOIX_DR}${id}.mp3`), nommes);
    const index = JSON.parse(readFileSync(INDEX, 'utf8'));
    index.dr = index.dr || {};
    // Un son gardé qui dit un ancien mot : à nommer dans --remplacer si le nouveau son est bon.
    const anciens = kept.filter((k) => gardes.includes(k.id) && index.dr[k.id] !== k.texte).map((k) => k.id);
    if (anciens.length) console.log(`Ces sons gardés disent encore un ancien mot : ${anciens.join(', ')}`);
    const bilan = `${aEcrire.length} à écrire, ${gardes.length} déjà là et gardés, ${skipped.length} écartés ${skipped.join(' ')}`;
    if (!args.includes('--ecrire')) {
      console.log(`${bilan}\nVoix du paquet : ${pack.voix || 'inconnue'}. Rien n'a été écrit (ajouter --ecrire).${aEcrire.length ? `\n${aEcrire.map((k) => `${k.id} ${k.texte}`).join('\n')}` : ''}`);
    } else {
      mkdirSync(VOIX_DR, { recursive: true });
      for (const k of aEcrire) {
        writeFileSync(`${VOIX_DR}${k.id}.mp3`, k.bytes);
        index.dr[k.id] = k.texte;
      }
      if (aEcrire.length) writeFileSync(INDEX, JSON.stringify(index, null, 1)); // même forme que le fichier actuel
      console.log(`${bilan}\nEnsuite : node tools/empreintes-voix.mjs && node tools/mesurer-voix.mjs`);
    }
  } else {
    const text = renderList(buildList());
    if (args.includes('--check')) {
      if (readFileSync(LIST, 'utf8') !== text) { console.error('jeux-dr.json pas à jour : node tools/preparer-voix-jeux-dr.mjs'); process.exit(1); }
      console.log('jeux-dr.json à jour');
    } else {
      writeFileSync(LIST, text);
      console.log(`${JSON.parse(text).mots.length} mots écrits dans scripts/voix-openai/jeux-dr.json`);
    }
  }
}
