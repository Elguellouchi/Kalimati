// lancer-suite2.mjs — Liste complémentaire : routines, histoires, ateliers et tests (voix Achird).
// Lance : node lancer-suite2.mjs      (relançable : un son déjà fait n'est jamais refait)
// Attend d'abord la fin de la première fabrication, pour ne pas la gêner. Dossier et branche à part : voix-achird-2.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const ENVOI = process.env.VOIX_ENVOI2 || path.join(ICI, '..', 'voix-envoi-2');
const DEPOT = path.join(ENVOI, 'livraison-voix', 'suite2-sons');
const PREMIER = path.join(ICI, 'sortie', 'suite', 'journal.jsonl');
const CALME_MIN = Number(process.env.VOIX_CALME_MIN || 5);
const textes = JSON.parse(fs.readFileSync(path.join(ICI, 'textes-suite2.json'), 'utf8')).textes;
const lancer = (cmd, args, cwd = ICI) => spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status;
const git = (...args) => lancer('git', ['-c', 'user.name=Voix Kalimati', '-c', 'user.email=voix@kalimati.invalid', ...args], ENVOI);
const env = fs.existsSync(path.join(ICI, '.env')) ? ['--env-file=.env'] : [];
const voix = (limite, ...reste) => lancer(process.execPath, [...env, 'fabriquer-suite.mjs', '--liste', 'textes-suite2.json', '--sortie', 'suite2', '--voies', '3', '--limite', String(limite), ...reste]);

if (!fs.existsSync(path.join(ENVOI, '.git'))) { console.log(`Dossier d'envoi absent : ${ENVOI}. Relance le bloc complet.`); process.exit(1); }
let dit = false;
while (fs.existsSync(PREMIER) && Date.now() - fs.statSync(PREMIER).mtimeMs < CALME_MIN * 60000) {
  if (!dit) { console.log('La première fabrication tourne encore. J\'attends qu\'elle finisse, laisse cette fenêtre ouverte.'); dit = true; }
  await new Promise((ok) => { setTimeout(ok, 20000); });
}

const premiers = textes.filter((t) => t.prio === 1).length;
for (const [i, limite] of [premiers, textes.length].entries()) {
  console.log(`\n===== Étape ${i + 1} sur 2 : jusqu'au texte ${limite} sur ${textes.length} =====`);
  if (voix(limite, '--consignes', 'V0', '--enveloppes', 'seul', '--essais', '4', '--assez', '2') === 3) process.exit(3);
  voix(limite, '--consignes', 'V2', '--enveloppes', 'guillemets', '--essais', '3', '--assez', '1');
  if (lancer(process.execPath, ['livrer-suite.mjs', '--sortie', 'suite2']) !== 0) { console.log('Conversion en mp3 impossible : dis-le à Claude.'); process.exit(1); }
  fs.mkdirSync(DEPOT, { recursive: true });
  fs.cpSync(path.join(ICI, 'sortie', 'suite2', 'livraison'), DEPOT, { recursive: true, force: true });
  fs.copyFileSync(path.join(ICI, 'sortie', 'suite2', 'journal.jsonl'), path.join(DEPOT, 'journal.jsonl'));
  git('add', 'livraison-voix');
  git('commit', '-q', '-m', `Voix Achird : liste complémentaire, étape ${i + 1} sur 2`);
  if (git('push', 'origin', 'voix-achird-2') !== 0) console.log("L'envoi sera retenté à l'étape suivante.");
}
console.log('\nTERMINÉ. Tu peux fermer la fenêtre.');
