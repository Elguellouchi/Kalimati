// paquets.mjs — version légère (11.13) : range les fichiers publiés dans quelques paquets, et écrit l'empreinte de chacun.
// Pourquoi : Vercel compte chaque fichier demandé. Un appareil neuf en demandait plus de 4 900 ; avec les paquets, moins de cent.
// Lancé à la fin de la publication (build-vercel.mjs, build-pages.mjs), sur le dossier publié, jamais dans le dépôt ni dans l'application des stores.
//
// Ce qu'il ajoute au dossier publié :
// - paquets/<sorte>-<numéro>-<empreinte>.bin ou .txt : une première ligne [[nom, taille], …], puis les fichiers bout à bout, tels quels.
//   Aucun son n'est réencodé. « .txt » pour le code et les images : l'hébergeur les compresse en route, puis le téléphone retrouve les mêmes octets.
// - paquets/liste-<empreinte>.json : l'empreinte de chaque fichier publié et le contenu de chaque paquet ;
// - dans sw.js, l'empreinte de cette liste (EMPREINTE). Un seul fichier changé change donc sw.js : le téléphone voit toujours qu'il y a du nouveau ;
// - dans index.html, la balise d'app.js devient celle de modules/demarrage.js : l'application attend ses paquets au lieu de demander 300 fichiers.
// Les fichiers restent aussi publiés un par un : pour les mises à jour où peu de choses changent, et pour les navigateurs sans service worker.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SANS = "const EMPREINTE = '';";
const AVEC = /const EMPREINTE = '([0-9a-f]{16})';/;
export const BALISE = '<script type="module" src="app.js"></script>';
export const BALISE_LEGERE = '<script type="module" src="modules/demarrage.js"></script>';
const TIFINAGH = 'assets/fonts/NotoSansTifinagh-Regular.woff2';
// À partir de combien de fichiers manquants le téléphone prend le paquet entier. Un paquet de sons pèse 1 Mo : pour quelques sons, un par un coûte
// moins cher à la famille (forfait) ; au-delà, le paquet coûte moins de demandes.
const SEUIL = { code: 4, images: 8, sons: 12, amz: 2 };
const TAILLE = { code: 600_000, images: 1_100_000, sons: 1_000_000, amz: Infinity };

export const empreinteDe = (corps) => createHash('sha256').update(corps).digest('hex').slice(0, 16);
const tous = (dossier, dans = '') => readdirSync(join(dossier, dans), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))
  .flatMap((e) => (e.isDirectory() ? tous(dossier, `${dans}${e.name}/`) : [`${dans}${e.name}`]));

// Les fichiers sans lesquels l'application ne s'ouvre pas : la liste FILES de sw.js, sans les sons, et la liste des voix.
function fichiersDuCode(sw) {
  const liste = /const FILES = \[([\s\S]*?)\n\];/.exec(sw);
  if (!liste) throw new Error('liste FILES introuvable dans sw.js');
  const noms = [...liste[1].replace(/^\s*\/\/.*$/gm, '').matchAll(/'\.\/([^']*)'/g)].map((m) => m[1] || 'index.html');
  return [...new Set([...noms, 'voix/index.json'])];
}

function contenuPublie(dossier) { return tous(dossier).filter((f) => f !== 'sw.js' && !f.startsWith('paquets/')); }

export function fairePaquets(dossier) {
  const lire = (rel) => readFileSync(join(dossier, rel));
  const sw = lire('sw.js').toString('utf8');
  if (!sw.includes(SANS)) return null; // une ancienne version (branche essai) : publiée telle quelle
  if (sw.split(SANS).length !== 2) throw new Error('EMPREINTE écrite deux fois dans sw.js');
  rmSync(join(dossier, 'paquets'), { recursive: true, force: true });
  const page = lire('index.html').toString('utf8').replace(BALISE_LEGERE, BALISE); // un dossier déjà publié se refait à l'identique
  if (page.split(BALISE).length !== 2) throw new Error("la balise d'app.js n'est pas une seule fois dans index.html");
  writeFileSync(join(dossier, 'index.html'), page.replace(BALISE, BALISE_LEGERE));

  const fichiers = {}; const sons = {};
  const voix = JSON.parse(lire('voix/index.json')); const marques = { fr: voix.hf || {}, dr: voix.h || {} };
  for (const f of contenuPublie(dossier)) {
    const [, langue, id] = /^voix\/(fr|dr)\/(.+)\.mp3$/.exec(f) || [];
    const marque = langue && voix[langue]?.[id] !== undefined ? marques[langue][id] : null;
    const empreinte = empreinteDe(lire(f));
    // Le son publié est celui de voix/index.json, sinon rien ne part.
    if (marque && !empreinte.startsWith(marque)) throw new Error(`${f} n'est pas le son annoncé par voix/index.json (${empreinte.slice(0, 8)}, attendu ${marque})`);
    (marque ? sons : fichiers)[f] = empreinte;
  }

  const code = fichiersDuCode(sw).filter((f) => !/^voix\/.+\.mp3$/.test(f));
  for (const f of code) if (!fichiers[f]) throw new Error(`${f} : dans sw.js, mais absent du dossier publié`);
  const images = JSON.parse(lire('assets/manifest.json'));
  // Les sons qui servent le plus arrivent en premier : les Amis, le français, les cartes de départ, les jeux, les phrases, puis le lexique.
  const rang = (f) => ['/ami-', 'voix/fr/', '/dr/c-', '/dr/jeu-', '/dr/dit-', '/dr/txt-'].findIndex((debut) => f.includes(debut)) >>> 0;
  const groupes = [
    ['code', 'txt', 'code', code],
    ['images', 'txt', 'images', [...images.mulberry, ...(images.kalimati || []), ...images.emoji].map((f) => `assets/${f}`).concat(fichiers[TIFINAGH] ? [TIFINAGH] : [])],
    ['sons', 'bin', 'sons', [...Object.keys(sons), ...Object.keys(fichiers).filter((f) => /^voix\/(fr|dr)\/.+\.mp3$/.test(f))].sort((a, b) => rang(a) - rang(b) || (a < b ? -1 : 1))],
    ...['shi', 'tzm', 'rif', 'zgh'].map((langue) => ['amz', 'bin', `amz-${langue}`, Object.keys(fichiers).filter((f) => f.startsWith(`voix/${langue}/`))]),
  ];
  mkdirSync(join(dossier, 'paquets'));
  const paquets = [];
  for (const [sorte, suffixe, nom, liste] of groupes) {
    let numero = 0; let pris = []; let poids = 0;
    const fermer = () => {
      if (!pris.length) return;
      numero += 1;
      const corps = Buffer.concat([Buffer.from(`${JSON.stringify(pris.map(([f, c]) => [f, c.length]))}\n`), ...pris.map(([, c]) => c)]);
      const n = `${nom}-${numero}-${empreinteDe(corps)}.${suffixe}`;
      writeFileSync(join(dossier, 'paquets', n), corps);
      paquets.push({ n, t: sorte, s: SEUIL[sorte], f: pris.map(([f]) => f) });
      pris = []; poids = 0;
    };
    for (const f of new Set(liste)) {
      if (!fichiers[f] && !sons[f]) throw new Error(`${f} : annoncé, mais absent du dossier publié`);
      const corps = lire(f);
      if (poids && poids + corps.length > TAILLE[sorte]) fermer();
      pris.push([f, corps]); poids += corps.length;
    }
    fermer();
  }
  const liste = JSON.stringify({ fichiers, sons, paquets });
  const empreinte = empreinteDe(liste);
  writeFileSync(join(dossier, 'paquets', `liste-${empreinte}.json`), liste);
  writeFileSync(join(dossier, 'sw.js'), sw.replace(SANS, `const EMPREINTE = '${empreinte}';`));
  return verifierPaquets(dossier);
}

// Relit tout ce qui va partir : chaque fichier de chaque paquet est comparé, octet par octet, au fichier publié. Un seul écart arrête la publication.
export function verifierPaquets(dossier) {
  const lire = (rel) => readFileSync(join(dossier, rel));
  const sw = lire('sw.js').toString('utf8');
  const empreinte = AVEC.exec(sw)?.[1];
  if (!empreinte) throw new Error('sw.js publié sans empreinte');
  const brute = lire(`paquets/liste-${empreinte}.json`);
  if (empreinteDe(brute) !== empreinte) throw new Error('la liste publiée ne correspond pas à sw.js');
  const liste = JSON.parse(brute); const attendue = (f) => liste.fichiers[f] || liste.sons[f];
  const publies = contenuPublie(dossier);
  if (publies.length !== Object.keys(liste.fichiers).length + Object.keys(liste.sons).length) throw new Error('la liste ne compte pas les mêmes fichiers que le dossier');
  for (const f of publies) if (attendue(f) !== empreinteDe(lire(f))) throw new Error(`${f} a changé après la fabrication des paquets`);
  const vus = new Set();
  for (const { n, f: noms } of liste.paquets) {
    const corps = lire(`paquets/${n}`);
    if (!n.includes(`-${empreinteDe(corps)}.`)) throw new Error(`${n} : contenu différent de son nom`);
    const fin = corps.indexOf(10); let ici = fin + 1;
    const tete = JSON.parse(corps.subarray(0, fin).toString('utf8'));
    if (tete.map(([f]) => f).join('\n') !== noms.join('\n')) throw new Error(`${n} : liste et paquet différents`);
    for (const [f, taille] of tete) {
      if (!corps.subarray(ici, ici + taille).equals(lire(f))) throw new Error(`${f} n'est pas identique dans ${n}`);
      if (vus.has(f)) throw new Error(`${f} rangé dans deux paquets`);
      vus.add(f); ici += taille;
    }
    if (ici !== corps.length) throw new Error(`${n} : octets en trop`);
  }
  for (const f of [...fichiersDuCode(sw), ...Object.keys(liste.sons)]) if (!vus.has(f)) throw new Error(`${f} n'est dans aucun paquet`);
  return { empreinte, paquets: liste.paquets.length, fichiers: vus.size, sons: Object.keys(liste.sons).length };
}
