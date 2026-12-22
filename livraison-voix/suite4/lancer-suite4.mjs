// lancer-suite4.mjs — Quatrième passage : les sons ratés ou coupés, envoyés bruts (wav) à Claude, qui les nettoie.
// Aucune conversion sur ce PC. Lance : node lancer-suite4.mjs   (relançable : un essai déjà fait n'est jamais refait)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const ENVOI = process.env.VOIX_ENVOI2 || path.join(ICI, '..', 'voix-envoi-2');
const DEPOT = path.join(ENVOI, 'livraison-voix', 'suite4-bruts');
const SORTIE = path.join(ICI, 'sortie', 'suite4');
for (const f of ['textes-suite4.json', 'fabriquer-suite3.mjs', 'consignes-suite3.mjs']) if (!fs.existsSync(path.join(ICI, f))) { console.log(`Fichier absent : ${f}. Recolle le bloc complet.`); process.exit(1); }
if (!fs.existsSync(path.join(ENVOI, '.git'))) { console.log(`Dossier d'envoi absent : ${ENVOI}. Dis-le à Claude.`); process.exit(1); }
const textes = JSON.parse(fs.readFileSync(path.join(ICI, 'textes-suite4.json'), 'utf8')).textes;
console.log(`LISTE OK : ${textes.length} essais à préparer`);

const lancer = (cmd, args, cwd = ICI) => spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status;
const git = (...args) => lancer('git', ['-c', 'user.name=Voix Kalimati', '-c', 'user.email=voix@kalimati.invalid', ...args], ENVOI);
const env = fs.existsSync(path.join(ICI, '.env')) ? ['--env-file=.env'] : [];
const lire = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);
const voix = (genre, consignes) => lancer(process.execPath, [...env, 'fabriquer-suite3.mjs', '--liste', 'textes-suite4.json', '--sortie', 'suite4', '--voies', '3', '--genre', genre, '--consignes', consignes, '--graines', '11,22', '--essais', '1']);

// 1) Essais déjà payés, rejetés trop vite : on les envoie tels quels.
fs.mkdirSync(DEPOT, { recursive: true });
const RATES = new Set(['رَة', 'حَة', 'بَة', 'سسسسسس', 'لللللل', 'رررررر', 'بْ بْ بْ', 'تْ تْ تْ', 'الكلب يأكل', 'باللون البرتقالي', 'عادي تكون حزين', 'حلّوف', 'الحمد…', 'عالي']);
const index = []; const parTexte = {};
for (const nom of ['suite3', 'suite2', 'suite', 'complet', 'suite4']) for (const j of lire(path.join(ICI, 'sortie', nom, 'journal.jsonl'))) {
  if (nom === 'suite4' || !RATES.has(j.texte) || !j.fichier || j.statut === 'ÉCHEC') continue;
  const son = path.join(ICI, 'sortie', nom, 'sons', j.fichier);
  if (!fs.existsSync(son) || fs.statSync(son).size > 700000) continue;
  parTexte[j.texte] = (parTexte[j.texte] || 0) + 1; if (parTexte[j.texte] > 6) continue;
  const fichier = `ancien-${nom}-${j.fichier}`; fs.copyFileSync(son, path.join(DEPOT, fichier));
  index.push({ texte: j.texte, ids: j.ids, fichier, transcription: j.transcription, parlee: j.parlee, alertes: j.alertes });
}
console.log(`Anciens essais récupérés, sans rien payer : ${index.length}`);

// 2) Nouveaux essais, avec des réglages différents à chaque fois.
if (voix('mot', 'V0,V2') === 3) process.exit(3);
voix('syllabe', 'V0,V4,V2');
voix('son', 'V0,V2,V5');
let neufs = 0;
for (const j of lire(path.join(SORTIE, 'journal.jsonl'))) {
  const son = path.join(SORTIE, 'sons', j.fichier || '-');
  if (j.statut === 'ÉCHEC' || !fs.existsSync(son) || fs.statSync(son).size > 700000) continue;
  fs.copyFileSync(son, path.join(DEPOT, j.fichier)); neufs += 1;
  index.push({ texte: j.texte, ids: j.ids, fichier: j.fichier, transcription: j.transcription, parlee: j.parlee, alertes: j.alertes });
}
console.log(`Nouveaux essais avec du son : ${neufs}`);

// 3) Envoi.
fs.writeFileSync(path.join(DEPOT, 'index.json'), JSON.stringify(index, null, 1), 'utf8');
git('add', 'livraison-voix/suite4-bruts');
git('commit', '-q', '-m', 'Voix Achird : quatrième passage, essais bruts');
const ok = git('push', 'origin', 'HEAD:voix-achird-2') === 0;
console.log(ok ? `\nENVOI OK : ${index.length} essais\nTERMINÉ. Tu peux fermer la fenêtre.` : "\nL'envoi n'est pas passé. Colle les dernières lignes à Claude.");
