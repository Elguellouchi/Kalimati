// lancer-suite10.mjs — Dixième passage : les sons darija qui manquent, envoyés bruts (wav) à Claude, qui les nettoie.
// Aucune conversion sur ce PC. Lance : node lancer-suite10.mjs   (relançable : un essai déjà fait n'est jamais refait)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const ENVOI = process.env.VOIX_ENVOI2 || path.join(ICI, '..', 'voix-envoi-2');
const DEPOT = path.join(ENVOI, 'livraison-voix', 'suite10-bruts');
const SORTIE = path.join(ICI, 'sortie', 'suite10');
for (const f of ['textes-suite10.json', 'fabriquer-suite10.mjs', 'consignes-suite10.mjs']) if (!fs.existsSync(path.join(ICI, f))) { console.log(`Fichier absent : ${f}. Recolle le bloc complet.`); process.exit(1); }
if (!fs.existsSync(path.join(ENVOI, '.git'))) { console.log(`Dossier d'envoi absent : ${ENVOI}. Dis-le à Claude.`); process.exit(1); }
const textes = JSON.parse(fs.readFileSync(path.join(ICI, 'textes-suite10.json'), 'utf8')).textes;
console.log(`LISTE OK : ${textes.length} lignes à préparer`);

const lancer = (cmd, args, cwd = ICI) => spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status;
const git = (...args) => lancer('git', ['-c', 'user.name=Voix Kalimati', '-c', 'user.email=voix@kalimati.invalid', ...args], ENVOI);
const env = fs.existsSync(path.join(ICI, '.env')) ? ['--env-file=.env'] : [];
const lire = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);
const voix = (genre, consignes, graines) => {
  const code = lancer(process.execPath, [...env, 'fabriquer-suite10.mjs', '--liste', 'textes-suite10.json', '--sortie', 'suite10', '--voies', '3', '--genre', genre, '--consignes', consignes, '--graines', graines, '--essais', '1']);
  if (code === 3) process.exit(3); // code 3 : clé refusée
};

// Copie les essais réussis dans le dossier d'envoi, puis envoie tout. Rend le nombre d'essais, ou -1 si l'envoi n'est pas passé.
function envoyer(partie) {
  fs.mkdirSync(DEPOT, { recursive: true });
  const index = [];
  const faits = new Map(lire(path.join(SORTIE, 'journal.jsonl')).map((j) => [j.fichier, j])); // un essai repris compte une seule fois
  for (const j of faits.values()) {
    const son = path.join(SORTIE, 'sons', j.fichier || '-');
    if (j.statut === 'ÉCHEC' || !fs.existsSync(son) || fs.statSync(son).size > 900000) continue;
    if (!fs.existsSync(path.join(DEPOT, j.fichier))) fs.copyFileSync(son, path.join(DEPOT, j.fichier));
    index.push({ cle: j.cle, texte: j.texte, ids: j.ids, fichier: j.fichier, transcription: j.transcription, parlee: j.parlee, alertes: j.alertes });
  }
  fs.writeFileSync(path.join(DEPOT, 'index.json'), JSON.stringify(index, null, 1), 'utf8');
  git('add', 'livraison-voix/suite10-bruts');
  git('commit', '-q', '-m', `Voix Achird : dixième passage, partie ${partie}, essais bruts`);
  git('pull', '-q', '--no-rebase', '--no-edit', 'origin', 'voix-achird-2');
  const n = git('push', '-q', 'origin', 'HEAD:voix-achird-2') === 0 ? index.length : -1;
  console.log(n >= 0 ? `\n===== PARTIE ${partie} SUR 3 ENVOYÉE : ${n} essais =====\n` : `\nLa partie ${partie} n'est pas partie. Elle repartira avec la suivante.\n`);
  return n;
}

// Partie 1 : mots, syllabes, voix douce et forte. Partie 2 : phrases. Partie 3 : calculs et textes pour adultes.
voix('motw', 'V7,V8', '11,22');
voix('syllabe', 'V4,V8', '11,22,33');
voix('voix', 'V9', '11,22,33,44,55,66');
envoyer(1);
voix('phrase', 'V7,V8', '11,22,33');
envoyer(2);
voix('calc', 'V7,V8', '11,22');
voix('adulte', 'V8', '11,22,33,44');
const total = envoyer(3);
const muets = textes.filter((t) => !lire(path.join(SORTIE, 'journal.jsonl')).some((j) => j.texte === t.texte && j.statut !== 'ÉCHEC'));
if (muets.length) console.log(`Textes sans aucun son : ${new Set(muets.map((t) => t.texte)).size}. Relance la même commande pour les reprendre.`);
console.log(total > 0 ? `\nENVOI OK : ${total} essais\nTERMINÉ. Tu peux fermer la fenêtre.` : "\nL'envoi n'est pas passé. Colle les dernières lignes à Claude.");
