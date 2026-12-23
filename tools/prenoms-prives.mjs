// prenoms-prives.mjs — 11.07 (réponse 73) : la vraie liste des prénoms à ne jamais écrire vit HORS du code public.
// Où elle est lue : 1) KALIMATI_PRENOMS = le contenu lui-même (variable secrète de GitHub) ;
//                   2) KALIMATI_PRENOMS_FICHIER = l'adresse d'un fichier rangé hors du dépôt (sur l'ordinateur d'Aziz).
// Forme : un prénom par ligne (ou séparés par des virgules), avec ses écritures arabes ; « # » = commentaire.
// Si un prénom est aussi un mot de l'application (Nour, Amal…), écrire « prénom nom » : seul, il bloquerait tout.
// Règle : aucun prénom, aucun chemin et aucune ligne trouvée ne sort dans un journal. Sur GitHub, le journal est public :
//         on y dit seulement combien d'endroits sont à corriger, jamais où (dire l'endroit, c'est montrer le prénom).
// Usage : node tools/prenoms-prives.mjs      Tests : tools/test-reponses-c.mjs. Aussi lu par test-lot-al-donnees.mjs et import-lexique.mjs.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanceDirectement } from './lance-directement.mjs';

const RACINE = fileURLToPath(new URL('../', import.meta.url));
const TEXTE = /\.(?:js|mjs|cjs|ts|json|md|txt|html|css|csv|sql|svg|xml|yml|yaml|py|swift|java|kt|gradle|plist|strings|properties|webmanifest|xcprivacy|storyboard|pbxproj|log|toml|sh)$/i;

// Accents, voyelles arabes et majuscules ne comptent pas : « É » = « e ».
const simple = (texte) => String(texte).normalize('NFKD').replace(/[\p{M}\u0640]/gu, '').toLowerCase();
export const lirePrenoms = (texte) => [...new Set(String(texte ?? '').split(/\r?\n/).filter((l) => !l.trim().startsWith('#'))
  .flatMap((l) => l.split(/[,;،]/)).map((l) => l.trim().replace(/\s+/g, ' ')).filter((l) => /\p{L}{2}/u.test(l)))];

// etat : « absente », « vide », « illisible », « dans le dépôt » ou « lue ».
export function listePrivee({ env = process.env, racine = RACINE } = {}) {
  const contenu = String(env.KALIMATI_PRENOMS ?? '').trim();
  const fichier = String(env.KALIMATI_PRENOMS_FICHIER ?? '').trim();
  if (!contenu && !fichier) return { etat: 'absente', prenoms: [] };
  let texte = contenu;
  if (!texte) {
    try {
      const reel = realpathSync(path.resolve(fichier));
      const relatif = path.relative(realpathSync(racine), reel);
      if (relatif && !relatif.startsWith('..') && !path.isAbsolute(relatif)) return { etat: 'dans le dépôt', prenoms: [] };
      texte = readFileSync(reel, 'utf8');
    } catch { return { etat: 'illisible', prenoms: [] }; }
  }
  const prenoms = lirePrenoms(texte);
  return { etat: prenoms.length ? 'lue' : 'vide', prenoms };
}

export const PHRASES = {
  absente: 'liste privée absente : les vrais prénoms ne sont PAS vérifiés (seuls deux noms inventés le sont).',
  vide: 'liste privée vide : elle est donnée, mais elle ne contient aucun prénom.',
  illisible: 'liste privée illisible : le fichier indiqué ne s’ouvre pas.',
  'dans le dépôt': 'liste privée rangée dans le dépôt : ce dossier est public, déplacez le fichier ailleurs.',
};

// Un cherche-prénoms : mots entiers seulement (« Lina » n'est pas dans « clinique »).
export function chercheur(prenoms) {
  if (!prenoms.length) return () => false;
  // Espace et trait d'union se valent (« Anne-Marie », « anne marie »).
  const mots = prenoms.map((p) => simple(p).replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/[\s-]+/g, '[\\s_-]+'));
  let re;
  try { re = new RegExp(`(?<![\\p{L}\\p{N}])(?:${mots.join('|')})(?![\\p{L}\\p{N}])`, 'u'); } catch { throw new Error('liste privée : une ligne ne peut pas être lue'); } // jamais le motif : il contient les prénoms
  return (texte) => re.test(simple(texte));
}

function fichiersDe(racine) {
  try {
    return execFileSync('git', ['-c', 'core.quotepath=off', 'ls-files', '-co', '--exclude-standard', '-z'], { cwd: racine, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] })
      .split('\0').filter(Boolean);
  } catch {
    // Copie sans git : tout le dossier, sauf les outils installés.
    const tout = (d) => readdirSync(path.join(racine, d), { withFileTypes: true })
      .flatMap((e) => (['node_modules', '.git'].includes(e.name) ? [] : e.isDirectory() ? tout(path.join(d, e.name)) : [path.join(d, e.name)]));
    return tout('');
  }
}

// Rend { etat, passes, endroits: [{ fichier, ligne }] } ; ligne 0 = c'est le nom du fichier qui porte le prénom.
export function controlerDepot({ env = process.env, racine = RACINE } = {}) {
  const { etat, prenoms } = listePrivee({ env, racine });
  if (etat !== 'lue') return { etat, passes: 0, endroits: [] };
  const porte = chercheur(prenoms);
  const endroits = []; let passes = 0;
  for (const fichier of fichiersDe(racine)) {
    passes += 1;
    if (porte(fichier)) endroits.push({ fichier: null, ligne: 0 });
    if (!TEXTE.test(fichier)) continue;
    let texte;
    try { texte = readFileSync(path.join(racine, fichier), 'utf8'); } catch { continue; }
    if (!porte(texte)) continue;
    texte.split(/\r?\n/).forEach((l, i) => { if (porte(l)) endroits.push({ fichier: porte(fichier) ? null : fichier, ligne: i + 1 }); });
  }
  return { etat, passes, endroits };
}

// Les lignes à écrire dans le journal. « public » = le journal peut être lu par tout le monde (GitHub).
export function compteRendu(resultat, { public: ouvert = Boolean(process.env.GITHUB_ACTIONS) } = {}) {
  const { etat, passes, endroits } = resultat;
  if (etat === 'absente') return { ok: true, lignes: [`⚠️ ${PHRASES.absente}`, ...(ouvert ? [`::warning title=Prénoms::${PHRASES.absente}`] : [])] };
  if (etat !== 'lue') return { ok: false, lignes: [`❌ ${PHRASES[etat]}`] };
  if (!endroits.length) return { ok: true, lignes: [`✅ liste privée lue : aucun prénom interdit dans ${passes} fichiers.`] };
  const lignes = [`❌ prénom interdit : ${endroits.length} endroit(s) à corriger.`];
  if (ouvert) lignes.push('   Ce journal est public : les endroits n’y sont pas dits. Lancez « node tools/prenoms-prives.mjs » sur votre ordinateur, avec la liste.');
  else for (const e of endroits.slice(0, 40)) lignes.push(`   ${e.fichier ? `${e.fichier}:${e.ligne}` : 'un nom de fichier'}`);
  return { ok: false, lignes };
}

if (lanceDirectement(import.meta.url)) {
  const { ok, lignes } = compteRendu(controlerDepot());
  for (const l of lignes) console.log(l);
  process.exitCode = ok ? 0 : 1;
}
