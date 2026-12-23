// lancer-suite8.mjs — Huitième passage : les textes refusés par Aziz, envoyés bruts (wav) à Claude, qui les nettoie.
// Aucune conversion sur ce PC. Lance : node lancer-suite8.mjs   (relançable : un essai déjà fait n'est jamais refait)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const ENVOI = process.env.VOIX_ENVOI2 || path.join(ICI, '..', 'voix-envoi-2');
const DEPOT = path.join(ENVOI, 'livraison-voix', 'suite8-bruts');
const SORTIE = path.join(ICI, 'sortie', 'suite8');
for (const f of ['textes-suite8.json', 'fabriquer-suite8.mjs', 'consignes-suite8.mjs']) if (!fs.existsSync(path.join(ICI, f))) { console.log(`Fichier absent : ${f}. Recolle le bloc complet.`); process.exit(1); }
if (!fs.existsSync(path.join(ENVOI, '.git'))) { console.log(`Dossier d'envoi absent : ${ENVOI}. Dis-le à Claude.`); process.exit(1); }
const textes = JSON.parse(fs.readFileSync(path.join(ICI, 'textes-suite8.json'), 'utf8')).textes;
console.log(`LISTE OK : ${textes.length} lignes à préparer`);

const lancer = (cmd, args, cwd = ICI) => spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status;
const git = (...args) => lancer('git', ['-c', 'user.name=Voix Kalimati', '-c', 'user.email=voix@kalimati.invalid', ...args], ENVOI);
const env = fs.existsSync(path.join(ICI, '.env')) ? ['--env-file=.env'] : [];
const lire = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);
const voix = (genre, consignes, graines = '11,22') => lancer(process.execPath, [...env, 'fabriquer-suite8.mjs', '--liste', 'textes-suite8.json', '--sortie', 'suite8', '--voies', '3', '--genre', genre, '--consignes', consignes, '--graines', graines, '--essais', '1']);

fs.mkdirSync(DEPOT, { recursive: true });
// Copie les essais réussis dans le dossier d'envoi, puis envoie tout. Rend le nombre d'essais, ou -1 si l'envoi n'est pas passé.
function envoyer(message) {
  const index = [];
  const faits = new Map(lire(path.join(SORTIE, 'journal.jsonl')).map((j) => [j.fichier, j])); // un essai repris compte une seule fois
  for (const j of faits.values()) {
    const son = path.join(SORTIE, 'sons', j.fichier || '-');
    if (j.statut === 'ÉCHEC' || !fs.existsSync(son) || fs.statSync(son).size > 700000) continue;
    fs.copyFileSync(son, path.join(DEPOT, j.fichier));
    index.push({ texte: j.texte, ids: j.ids, fichier: j.fichier, transcription: j.transcription, parlee: j.parlee, alertes: j.alertes });
  }
  console.log(`Essais avec du son : ${index.length}`);
  fs.writeFileSync(path.join(DEPOT, 'index.json'), JSON.stringify(index, null, 1), 'utf8');
  git('add', 'livraison-voix/suite8-bruts');
  git('commit', '-q', '-m', message);
  return git('push', 'origin', 'HEAD:voix-achird-2') === 0 ? index.length : -1;
}

// Huit essais par ligne : deux consignes, quatre graines.
if (voix('motw', 'V7,V8', '11,22,33,44') === 3) process.exit(3); // code 3 : clé refusée
voix('phrase', 'V7,V8', '11,22,33,44');
const total = envoyer('Voix Achird : huitième passage, essais bruts');
console.log(total > 0 ? `\nENVOI OK : ${total} essais\nTERMINÉ. Tu peux fermer la fenêtre.` : "\nL'envoi n'est pas passé. Colle les dernières lignes à Claude.");
