// lancer-suite.mjs — Fabrique les voix Achird qui manquent, puis les dépose sur GitHub (branche voix-achird).
// Lance : node lancer-suite.mjs      (relançable : un son déjà fait n'est jamais refait)
// Quatre étapes, les sons les plus entendus d'abord. Après chaque étape, les sons prêts sont envoyés.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const ENVOI = process.env.VOIX_ENVOI || path.join(ICI, '..', 'voix-envoi');
const DEPOT = path.join(ENVOI, 'livraison-voix', 'suite-sons');
const total = JSON.parse(fs.readFileSync(path.join(ICI, 'textes-suite.json'), 'utf8')).textes.length;
const lancer = (cmd, args, cwd = ICI) => spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status;
const env = fs.existsSync(path.join(ICI, '.env')) ? ['--env-file=.env'] : [];
const voix = (limite, ...reste) => lancer(process.execPath, [...env, 'fabriquer-suite.mjs', '--liste', 'textes-suite.json', '--sortie', 'suite', '--voies', '3', '--limite', String(limite), ...reste]);

for (const [i, limite] of [250, 600, 1000, total].entries()) {
  console.log(`\n===== Étape ${i + 1} sur 4 : jusqu'au texte ${Math.min(limite, total)} sur ${total} =====`);
  if (voix(limite, '--consignes', 'V0', '--enveloppes', 'seul', '--essais', '4', '--assez', '2') === 3) process.exit(3);
  // Deuxième chance, avec une autre consigne, pour les textes encore sans son correct.
  voix(limite, '--consignes', 'V2', '--enveloppes', 'guillemets', '--essais', '2', '--assez', '1');
  if (lancer(process.execPath, ['livrer-suite.mjs', '--sortie', 'suite']) !== 0) { console.log('Conversion en mp3 impossible : dis-le à Claude.'); process.exit(1); }
  fs.mkdirSync(DEPOT, { recursive: true });
  fs.cpSync(path.join(ICI, 'sortie', 'suite', 'livraison'), DEPOT, { recursive: true, force: true });
  fs.copyFileSync(path.join(ICI, 'sortie', 'suite', 'journal.jsonl'), path.join(DEPOT, 'journal.jsonl'));
  lancer('git', ['add', 'livraison-voix'], ENVOI);
  lancer('git', ['commit', '-q', '-m', `Voix Achird : suite, étape ${i + 1} sur 4`], ENVOI);
  if (lancer('git', ['push', 'origin', 'voix-achird'], ENVOI) !== 0) console.log("L'envoi sera retenté à l'étape suivante.");
}
console.log('\nTERMINÉ. Tu peux fermer la fenêtre.');
