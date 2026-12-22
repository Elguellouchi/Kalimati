// lancer-suite3.mjs — Troisième liste : les textes sans son Achird après les deux premières.
// Lance : node lancer-suite3.mjs      (relançable : un son déjà fait n'est jamais refait)
// 1) reprend sur ce PC les sons déjà bien lus mais rejetés pour un petit pic de volume ; 2) fabrique le reste ; 3) envoie (branche voix-achird-2).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const ENVOI = process.env.VOIX_ENVOI2 || path.join(ICI, '..', 'voix-envoi-2');
const DEPOT = path.join(ENVOI, 'livraison-voix', 'suite3-sons');
const SORTIE = path.join(ICI, 'sortie', 'suite3');
const JOURNAL = path.join(SORTIE, 'journal.jsonl');
for (const f of ['textes-suite3.json', 'fabriquer-suite3.mjs', 'consignes-suite3.mjs', 'livrer-suite.mjs']) if (!fs.existsSync(path.join(ICI, f))) { console.log(`Fichier absent : ${f}. Recolle le bloc complet.`); process.exit(1); }
if (!fs.existsSync(path.join(ENVOI, '.git'))) { console.log(`Dossier d'envoi absent : ${ENVOI}. Dis-le à Claude.`); process.exit(1); }
const textes = JSON.parse(fs.readFileSync(path.join(ICI, 'textes-suite3.json'), 'utf8')).textes;
const nb = (g) => textes.filter((t) => t.groupe === g).length;
console.log(`LISTE OK : ${textes.length} textes (${nb('lettre')} noms de lettres, ${nb('syllabe')} syllabes, ${nb('son')} sons, ${nb('mot')} mots et phrases)`);

const lancer = (cmd, args, cwd = ICI) => spawnSync(cmd, args, { cwd, stdio: 'inherit' }).status;
const git = (...args) => lancer('git', ['-c', 'user.name=Voix Kalimati', '-c', 'user.email=voix@kalimati.invalid', ...args], ENVOI);
const env = fs.existsSync(path.join(ICI, '.env')) ? ['--env-file=.env'] : [];
const lire = (f) => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter((l) => l.trim()).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);
const voix = (genre, consigne, enveloppe, essais) => lancer(process.execPath, [...env, 'fabriquer-suite3.mjs', '--liste', 'textes-suite3.json', '--sortie', 'suite3', '--voies', '3', '--genre', genre, '--consignes', consigne, '--enveloppes', enveloppe, '--essais', String(essais), '--assez', '1']);

// Part du son collée au volume maximum : sous 0,3 %, le pic ne s'entend pas.
function pics(fichier) {
  const b = fs.readFileSync(fichier); let debut = -1; let fin = -1; let plein = 0;
  for (let i = 44; i + 1 < b.length; i += 2) { const v = Math.abs(b.readInt16LE(i)); if (v >= 32700) plein += 1; if (v > 500) { if (debut < 0) debut = i; fin = i; } }
  return debut < 0 ? 1 : plein / ((fin - debut) / 2 + 1);
}
fs.mkdirSync(path.join(SORTIE, 'sons'), { recursive: true });
const faits = new Set(lire(JOURNAL).filter((j) => j.statut === 'ok').map((j) => j.cle));
let repris = 0;
for (const t of textes) {
  if (faits.has(t.cle) || t.neuf) continue;
  const essais = [];
  for (const nom of ['suite', 'suite2']) for (const j of lire(path.join(ICI, 'sortie', nom, 'journal.jsonl'))) {
    const son = path.join(ICI, 'sortie', nom, 'sons', j.fichier || '-');
    if (j.texte !== (t.original || t.texte) || !fs.existsSync(son) || (j.alertes || []).some((a) => a !== 'son saturé') || j.parlee < 0.25) continue;
    const part = pics(son); if (part <= 0.003) essais.push({ j, son, part });
  }
  if (!essais.length) continue;
  const { j, son } = essais.sort((x, y) => x.part - y.part)[0];
  const fichier = `${t.cle}__repris.wav`;
  fs.copyFileSync(son, path.join(SORTIE, 'sons', fichier));
  fs.appendFileSync(JOURNAL, `${JSON.stringify({ ...j, cle: t.cle, texte: t.texte, ids: t.ids, fichier, alertes: [], statut: 'ok', repris: true })}\n`);
  repris += 1;
}
console.log(`Sons repris sur ce PC, sans rien payer : ${repris}`);

function envoyer(etape) {
  fs.rmSync(path.join(SORTIE, 'livraison'), { recursive: true, force: true }); // dossier refait à chaque envoi
  if (lancer(process.execPath, ['livrer-suite.mjs', '--sortie', 'suite3', '--liste', 'textes-suite3.json']) !== 0) { console.log('Conversion en mp3 impossible : dis-le à Claude.'); process.exit(1); }
  fs.rmSync(DEPOT, { recursive: true, force: true }); fs.mkdirSync(DEPOT, { recursive: true });
  fs.cpSync(path.join(SORTIE, 'livraison'), DEPOT, { recursive: true, force: true });
  fs.copyFileSync(JOURNAL, path.join(DEPOT, 'journal.jsonl'));
  git('add', 'livraison-voix');
  git('commit', '-q', '-m', `Voix Achird : troisième liste, étape ${etape} sur 2`);
  const ok = git('push', 'origin', 'HEAD:voix-achird-2') === 0;
  console.log(ok ? `ENVOI OK, étape ${etape} sur 2` : "L'envoi n'est pas passé.");
  return ok;
}

console.log('\n===== Étape 1 sur 2 : lettres, syllabes et sons =====');
if (voix('lettre', 'V0', 'seul', 4) === 3) process.exit(3);
for (const c of ['V3', 'V2']) voix('lettre', c, 'guillemets', 3);
voix('syllabe', 'V4', 'seul', 6);
voix('syllabe', 'V4', 'guillemets', 4);
voix('son', 'V5', 'seul', 6);
voix('son', 'V5', 'guillemets', 4);
envoyer(1);
console.log('\n===== Étape 2 sur 2 : mots et phrases =====');
voix('mot', 'V0', 'seul', 4);
for (const c of ['V3', 'V2', 'V1']) voix('mot', c, 'guillemets', 3);
const ok = envoyer(2);
const bons = new Set(lire(JOURNAL).filter((j) => j.statut === 'ok').map((j) => j.cle));
const manque = textes.filter((t) => !bons.has(t.cle));
console.log(`\nSons prêts : ${textes.length - manque.length} sur ${textes.length}`);
if (manque.length) console.log(`Encore sans bon son : ${manque.map((t) => t.texte).join(' | ')}`);
console.log(ok ? 'TERMINÉ. Tu peux fermer la fenêtre.' : 'Sons faits, mais pas envoyés. Colle les dernières lignes à Claude.');
