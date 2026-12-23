// lancer-suite13.mjs — Treizième passage : la routine, l’hygiène et les phrases sans son, envoyées bruts (wav) à Claude, qui les nettoie.
// Aucune conversion sur ce PC. Lance : node lancer-suite13.mjs   (relançable : un essai déjà fait n'est jamais refait)
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const ENVOI = process.env.VOIX_ENVOI2 || path.join(ICI, '..', 'voix-envoi-2');
const DEPOT = path.join(ENVOI, 'livraison-voix', 'suite13-bruts');
const SORTIE = path.join(ICI, 'sortie', 'suite13');
for (const f of ['textes-suite13.json', 'fabriquer-suite13.mjs', 'consignes-suite13.mjs']) if (!fs.existsSync(path.join(ICI, f))) { console.log(`Fichier absent : ${f}. Recolle le bloc complet.`); process.exit(1); }
if (!fs.existsSync(path.join(ENVOI, '.git'))) { console.log(`Dossier d'envoi absent : ${ENVOI}. Dis-le à Claude.`); process.exit(1); }
const textes = JSON.parse(fs.readFileSync(path.join(ICI, 'textes-suite13.json'), 'utf8')).textes;
console.log(`LISTE OK : ${textes.length} lignes à préparer`);

const lancer = (cmd, args, cwd = ICI) => spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status;
const git = (...args) => lancer('git', ['-c', 'user.name=Voix Kalimati', '-c', 'user.email=voix@kalimati.invalid', ...args], ENVOI);
const env = fs.existsSync(path.join(ICI, '.env')) ? ['--env-file=.env'] : [];
const lire = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);
const voix = (genre, consignes, graines) => {
  const code = lancer(process.execPath, [...env, 'fabriquer-suite13.mjs', '--liste', 'textes-suite13.json', '--sortie', 'suite13', '--voies', '3', '--genre', genre, '--consignes', consignes, '--graines', graines, '--essais', '1']);
  if (code === 3) process.exit(3); // code 3 : clé refusée
};

// Reprend les sons « Achird essai 2 » choisis par Aziz le 21 décembre, où qu'ils soient dans le dossier Projets. La date de chaque fichier dit si c'est bien celui de ce soir-là.
function recuperer() {
  const trouves = [];
  const fouiller = (dossier, niveau) => {
    let noms = []; try { noms = fs.readdirSync(dossier, { withFileTypes: true }); } catch { return; }
    for (const n of noms) {
      const chemin = path.join(dossier, n.name);
      if (n.isDirectory()) { if (niveau > 0 && !/^(node_modules|\.git|livraison-voix|voix)$/.test(n.name)) fouiller(chemin, niveau - 1); }
      else if (/_Achird_essai2\.wav$/.test(n.name)) trouves.push(chemin);
    }
  };
  fouiller(path.join(ICI, '..'), 4);
  const dest = path.join(DEPOT, 'essai2'); const liste = [];
  trouves.forEach((f, i) => { const st = fs.statSync(f); if (st.size > 2500000) return; fs.mkdirSync(dest, { recursive: true }); const nom = `${i + 1}__${path.basename(f)}`; fs.copyFileSync(f, path.join(dest, nom)); liste.push({ nom, dossier: path.relative(path.join(ICI, '..'), path.dirname(f)).split(path.sep).join('/'), date: st.mtime.toISOString(), taille: st.size }); });
  if (liste.length) fs.writeFileSync(path.join(dest, 'essai2.json'), JSON.stringify(liste, null, 1), 'utf8');
  console.log(`Sons « essai 2 » du 21 décembre retrouvés : ${liste.length}`);
}

// Copie les essais réussis dans le dossier d'envoi, puis envoie tout. Rend le nombre d'essais, ou -1 si l'envoi n'est pas passé.
function envoyer() {
  fs.mkdirSync(DEPOT, { recursive: true });
  const index = [];
  const faits = new Map(lire(path.join(SORTIE, 'journal.jsonl')).map((j) => [j.fichier, j])); // un essai repris compte une seule fois
  for (const j of faits.values()) {
    const son = path.join(SORTIE, 'sons', j.fichier || '-');
    if (j.statut === 'ÉCHEC' || !fs.existsSync(son) || fs.statSync(son).size > 2500000) continue;
    if (!fs.existsSync(path.join(DEPOT, j.fichier))) fs.copyFileSync(son, path.join(DEPOT, j.fichier));
    index.push({ cle: j.cle, texte: j.texte, ids: j.ids, fichier: j.fichier, transcription: j.transcription, parlee: j.parlee, alertes: j.alertes });
  }
  fs.writeFileSync(path.join(DEPOT, 'index.json'), JSON.stringify(index, null, 1), 'utf8');
  git('add', 'livraison-voix/suite13-bruts');
  git('commit', '-q', '-m', `Voix Achird : treizième passage, essais bruts`);
  git('pull', '-q', '--no-rebase', '--no-edit', 'origin', 'voix-achird-2');
  const n = git('push', '-q', 'origin', 'HEAD:voix-achird-2') === 0 ? index.length : -1;
  return n;
}

recuperer();
voix('phrase', 'V7,V8', '11,22,33');
console.log(envoyer() > 0 ? '\nPREMIÈRE PARTIE ENVOYÉE. Laisse la fenêtre ouverte.\n' : "\nL'envoi n'est pas encore passé. Je continue.\n");
voix('mot', 'V7,V8', '11,22,33');
voix('phrasefr', 'V8', '11,22,33,44,55,66');
voix('secours', 'V7,V8', '11,22,33');
const total = envoyer();
const muets = textes.filter((t) => !lire(path.join(SORTIE, 'journal.jsonl')).some((j) => j.texte === t.texte && j.statut !== 'ÉCHEC'));
if (muets.length) console.log(`Textes sans aucun son : ${new Set(muets.map((t) => t.texte)).size}. Relance la même commande pour les reprendre.`);
console.log(total > 0 ? `\nENVOI OK : ${total} essais\nTERMINÉ. Tu peux fermer la fenêtre.` : "\nL'envoi n'est pas passé. Colle les dernières lignes à Claude.");
