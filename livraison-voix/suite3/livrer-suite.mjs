// livrer.mjs — Prépare les sons choisis pour l'appli : un mp3 par identifiant + la liste des textes dits.
// Lance : node livrer.mjs --sortie complet [--choix chemin\vers\choix.csv]
// Sans fichier de choix, le meilleur essai proposé automatiquement est pris (seulement s'il est « ok »).
// Résultat : sortie\<nom>\livraison\voix\dr\<id>.mp3 et sortie\<nom>\livraison\index-dr.json
// Chaque son est nettoyé : silences du début et de la fin coupés, volume égalisé, mp3 mono 64 kb/s.

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (nom, defaut) => { const i = args.indexOf(`--${nom}`); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : defaut; };
const NOM = opt('sortie', 'complet');
const SORTIE = path.join(ICI, 'sortie', NOM);
const SONS = path.join(SORTIE, 'sons');
const LIVRAISON = path.join(SORTIE, 'livraison');
const DOSSIER_DR = path.join(LIVRAISON, 'voix', 'dr');

let ffmpeg = process.env.FFMPEG || '';
if (!ffmpeg) { try { ffmpeg = (await import('ffmpeg-static')).default; } catch { ffmpeg = 'ffmpeg'; } }

const journal = path.join(SORTIE, 'journal.jsonl');
if (!fs.existsSync(journal)) { console.error(`Pas de journal dans ${SORTIE}. Lance d'abord fabriquer.mjs.`); process.exit(1); }
const parFichier = new Map();
for (const l of fs.readFileSync(journal, 'utf8').split('\n')) { if (l.trim()) { try { const j = JSON.parse(l); parFichier.set(j.fichier, j); } catch { /* */ } } }
// --liste : ne livre que les textes de la liste du jour (un ancien essai resté dans le journal n'est jamais livré).
const LISTE = opt('liste', '');
const voulus = LISTE ? new Set(JSON.parse(fs.readFileSync(path.join(ICI, LISTE), 'utf8')).textes.map((t) => t.cle)) : null;
const bons = [...parFichier.values()].filter((l) => (!voulus || voulus.has(l.cle)) && l.statut !== 'ÉCHEC' && fs.existsSync(path.join(SONS, l.fichier)));

// Choix : fichier choix.csv de la page choix.html, sinon proposition automatique.
const choix = new Map();
const fichierChoix = opt('choix', fs.existsSync(path.join(SORTIE, 'choix.csv')) ? path.join(SORTIE, 'choix.csv') : '');
if (fichierChoix) {
  const lignes = fs.readFileSync(fichierChoix, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).slice(1);
  for (const l of lignes) { const m = l.match(/^"([^"]*)","([^"]*)"/); if (m) choix.set(m[1], m[2]); }
  console.log(`Choix lus dans ${fichierChoix} : ${choix.size}.`);
}
const parTexte = new Map();
for (const l of bons) { if (!parTexte.has(l.cle)) parTexte.set(l.cle, []); parTexte.get(l.cle).push(l); }
for (const [cle, essais] of parTexte) {
  if (choix.has(cle)) continue;
  const okEssais = essais.filter((e) => e.statut === 'ok');
  if (!okEssais.length) { choix.set(cle, 'AUCUN'); continue; }
  const d = okEssais.map((e) => e.parlee).sort((a, b) => a - b); const med = d[Math.floor(d.length / 2)];
  choix.set(cle, [...okEssais].sort((a, b) => Math.abs(a.parlee - med) - Math.abs(b.parlee - med))[0].fichier);
}

fs.mkdirSync(DOSSIER_DR, { recursive: true });
const index = {};
const aRefaire = [];
let faits = 0;
for (const [cle, fichier] of choix) {
  const ligne = parFichier.get(fichier);
  if (fichier === 'AUCUN' || !ligne) { aRefaire.push(cle); continue; }
  const ids = (ligne.ids && ligne.ids.length) ? ligne.ids : [cle];
  const premier = path.join(DOSSIER_DR, `${ids[0]}.mp3`);
  const r = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-i', path.join(SONS, fichier),
    '-af', 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05,areverse,silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.12,areverse,loudnorm=I=-18:TP=-1.5:LRA=7',
    '-ar', '24000', '-ac', '1', '-codec:a', 'libmp3lame', '-b:a', '64k', premier], { encoding: 'utf8', timeout: 30000 });
  if (r.status !== 0) { console.log(`Conversion impossible pour ${fichier} : ${(r.stderr || r.error?.message || '').slice(0, 200)}`); aRefaire.push(cle); continue; }
  for (const id of ids) {
    if (id !== ids[0]) fs.copyFileSync(premier, path.join(DOSSIER_DR, `${id}.mp3`));
    index[id] = ligne.texte;
  }
  faits += 1; if (faits % 20 === 0) console.log(`${faits} sons prêts`);
}
fs.writeFileSync(path.join(LIVRAISON, 'index-dr.json'), `${JSON.stringify(index, null, 1)}\n`, 'utf8');
fs.writeFileSync(path.join(LIVRAISON, 'a-refaire.txt'), `${aRefaire.join('\n')}\n`, 'utf8');
console.log(`Livraison prête : ${faits} textes, ${Object.keys(index).length} fichiers mp3. À refaire : ${aRefaire.length} (liste dans a-refaire.txt).`);
console.log(`Dossier : ${LIVRAISON}`);
