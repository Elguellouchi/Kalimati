// lancer-suite6.mjs — Sixième passage : verbes avec « je », noms de lettres, mots coupés en deux, envoyés bruts (wav) à Claude, qui les nettoie.
// Aucune conversion sur ce PC. Lance : node lancer-suite6.mjs   (relançable : un essai déjà fait n'est jamais refait)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const ENVOI = process.env.VOIX_ENVOI2 || path.join(ICI, '..', 'voix-envoi-2');
const DEPOT = path.join(ENVOI, 'livraison-voix', 'suite6-bruts');
const SORTIE = path.join(ICI, 'sortie', 'suite6');
for (const f of ['textes-suite6.json', 'fabriquer-suite6.mjs', 'consignes-suite6.mjs']) if (!fs.existsSync(path.join(ICI, f))) { console.log(`Fichier absent : ${f}. Recolle le bloc complet.`); process.exit(1); }
if (!fs.existsSync(path.join(ENVOI, '.git'))) { console.log(`Dossier d'envoi absent : ${ENVOI}. Dis-le à Claude.`); process.exit(1); }
const textes = JSON.parse(fs.readFileSync(path.join(ICI, 'textes-suite6.json'), 'utf8')).textes;
console.log(`LISTE OK : ${textes.length} lignes à préparer`);

const lancer = (cmd, args, cwd = ICI) => spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status;
const git = (...args) => lancer('git', ['-c', 'user.name=Voix Kalimati', '-c', 'user.email=voix@kalimati.invalid', ...args], ENVOI);
const env = fs.existsSync(path.join(ICI, '.env')) ? ['--env-file=.env'] : [];
const lire = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);
const voix = (genre, consignes, graines = '11,22') => lancer(process.execPath, [...env, 'fabriquer-suite6.mjs', '--liste', 'textes-suite6.json', '--sortie', 'suite6', '--voies', '3', '--genre', genre, '--consignes', consignes, '--graines', graines, '--essais', '1']);

fs.mkdirSync(DEPOT, { recursive: true });
const index = [];
// 1) Nouveaux essais, avec des réglages différents à chaque fois.
if (voix('verbe', 'V6,V7') === 3) process.exit(3); // code 3 : clé refusée
voix('verbeb', 'V6,V7', '11');
voix('lettre', 'V6,V7');
voix('motb', 'V6,V7');
let neufs = 0;
for (const j of lire(path.join(SORTIE, 'journal.jsonl'))) {
  const son = path.join(SORTIE, 'sons', j.fichier || '-');
  if (j.statut === 'ÉCHEC' || !fs.existsSync(son) || fs.statSync(son).size > 700000) continue;
  fs.copyFileSync(son, path.join(DEPOT, j.fichier)); neufs += 1;
  index.push({ texte: j.texte, ids: j.ids, fichier: j.fichier, transcription: j.transcription, parlee: j.parlee, alertes: j.alertes });
}
console.log(`Nouveaux essais avec du son : ${neufs}`);

// 2) Envoi.
fs.writeFileSync(path.join(DEPOT, 'index.json'), JSON.stringify(index, null, 1), 'utf8');
git('add', 'livraison-voix/suite6-bruts');
git('commit', '-q', '-m', 'Voix Achird : sixième passage, essais bruts');
const ok = git('push', 'origin', 'HEAD:voix-achird-2') === 0;
console.log(ok ? `\nENVOI OK : ${index.length} essais\nTERMINÉ. Tu peux fermer la fenêtre.` : "\nL'envoi n'est pas passé. Colle les dernières lignes à Claude.");
