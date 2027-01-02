// lecture-par-morceaux.js — Rouvre une très grosse sauvegarde (02/01/2027).
// Rôle : Chrome ne garde pas un texte de plus de 536 millions de lettres (268 sur un Android 32 bits) : il rend un texte vide, sans erreur. Une
//   sauvegarde de 27 vidéos le dépasse. Le fichier était bon, et la famille lisait « elle est coupée ou abîmée ». Safari va plus loin, mais un seul
//   texte lui demande beaucoup de mémoire. Ici, le fichier n'est jamais un seul texte.
// Limite : la lecture garde peu de chose à la fois, mais l'écriture (db.restoreAll) prépare encore toutes les vidéos ensemble.
// Comment : on parcourt les octets une fois pour trouver où commence et où finit chaque carte, chaque photo et chaque image de scène. Le reste du
//   fichier, ces listes vidées, est lu par JSON.parse. Chaque élément l'est à son tour, quand parseBackup le demande : sa vidéo redevient un vrai
//   fichier, puis son texte est oublié. Un fichier coupé ou abîmé est donc refusé comme avant, et avant toute écriture.
//   Les signes cherchés (guillemet, crochet, accolade, virgule) tiennent sur un octet qui ne sert à aucune lettre arabe ni à aucun emoji en UTF-8 :
//   un caractère coupé entre deux morceaux ne trompe pas la recherche.
// Dépendances : aucune.
// API exportée : GROS_FICHIER, ouvrirJson, lireParMorceaux, estListe, octetsDuTexte, commeUnFichier.
// État partagé : aucun. Journal erreurs : aucun (backup.js dit ce qui ne va pas).
// Tests : tools/test-grosse-sauvegarde.mjs, tools/e2e/grosse-sauvegarde.spec.mjs.

// Au-dessous, le chemin d'avant, à l'identique. Bien sous la limite : à 200 Mo, un seul texte prend déjà 400 Mo de mémoire.
export const GROS_FICHIER = 5e7;
const MORCEAU = 4194304;
const LISTES = ['cards', 'visuals', 'sceneImages']; // là où sont les photos, les voix et les vidéos
const TEXTES = ['ciphertext']; // le contenu d'une sauvegarde à mot de passe : un seul texte, aussi long que le fichier
const [GUILLEMET, BARRE, VIRGULE, DEUX_POINTS] = [0x22, 0x5c, 0x2c, 0x3a];
const OUVRE = new Set([0x5b, 0x7b]);
const FERME = new Set([0x5d, 0x7d]);
const VIDE = new Set([0x20, 0x09, 0x0a, 0x0d]);

const texteDe = async (fichier, de, a) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(await fichier.slice(de, a).arrayBuffer());

// Une liste restée dans le fichier : chaque élément est lu quand son tour vient, puis oublié.
async function* elements(fichier, places) {
  for (const [de, a] of places) yield JSON.parse(await texteDe(fichier, de, a));
}
class ListeDuFichier {
  constructor(fichier, places) { this.fichier = fichier; this.places = places; }
  [Symbol.asyncIterator]() { return elements(this.fichier, this.places); }
}
export const estListe = (valeur) => Array.isArray(valeur) || valeur instanceof ListeDuFichier;

// Un long texte en base64 resté dans le fichier. Rendu en octets, sans jamais être un seul texte.
class TexteDuFichier {
  constructor(fichier, de, a) { this.fichier = fichier; this.de = de; this.a = a; }
  async octets() {
    const sortie = new Uint8Array(Math.ceil((this.a - this.de) / 4) * 3);
    let plein = 0;
    for (let de = this.de; de < this.a; de += MORCEAU) { // MORCEAU est un multiple de 4 : chaque morceau se lit seul
      const lettres = atob(await texteDe(this.fichier, de, Math.min(de + MORCEAU, this.a)));
      for (let i = 0; i < lettres.length; i += 1) sortie[plein + i] = lettres.charCodeAt(i);
      plein += lettres.length;
    }
    return sortie.subarray(0, plein);
  }
}
// Des octets déjà en mémoire (le contenu déchiffré), lus comme un fichier, sans en faire une seconde copie.
export const commeUnFichier = (octets) => ({ size: octets.byteLength, slice: (de, a) => new Blob([new Uint8Array(octets, de, Math.min(a, octets.byteLength) - de)]) });
export const octetsDuTexte = (valeur) => (valeur instanceof TexteDuFichier ? valeur.octets() : null);

// Parcourt le fichier. Rend les places des listes et des longs textes, et les bords du reste.
async function reperer(fichier, pas) {
  const listes = new Map();
  const textes = new Map();
  const reste = []; // [de, a] : tout, sauf l'intérieur des listes et des longs textes
  let garde = 0; // début du reste en cours
  let profondeur = 0;
  let dansTexte = false;
  let barres = 0; // barres obliques juste avant : « \" » ne ferme pas un texte
  let debutTexte = 0;
  let cle = null; // le dernier nom lu à la racine
  let valeur = false; // à la racine, après « : »
  let liste = null; // la liste ouverte, ses places
  let debutElement = 0;
  let vide = true; // rien encore dans l'élément en cours

  const finElement = (fin, derniere) => { if (!(derniere && vide && !liste.length)) liste.push([debutElement, fin]); debutElement = fin + 1; vide = true; };

  for (let place = 0; place < fichier.size; place += pas) {
    const octets = new Uint8Array(await fichier.slice(place, place + pas).arrayBuffer());
    let i = 0;
    while (i < octets.length) {
      if (dansTexte) {
        const trouve = octets.indexOf(GUILLEMET, i);
        const fin = trouve < 0 ? octets.length : trouve;
        let k = fin;
        while (k > i && octets[k - 1] === BARRE) k -= 1;
        barres = fin - k + (k === i ? barres : 0);
        i = fin + 1;
        if (trouve < 0) continue;
        const ferme = barres % 2 === 0;
        barres = 0;
        if (!ferme) continue;
        dansTexte = false;
        if (profondeur !== 1) continue;
        if (!valeur) cle = [debutTexte, place + trouve + 1];
        else if (cle && place + trouve - debutTexte > MORCEAU) {
          const nom = JSON.parse(await texteDe(fichier, ...cle));
          if (TEXTES.includes(nom)) { textes.set(nom, [debutTexte + 1, place + trouve]); reste.push([garde, debutTexte + 1]); garde = place + trouve; }
        }
        continue;
      }
      const octet = octets[i];
      const ici = place + i;
      i += 1;
      if (VIDE.has(octet)) continue;
      if (liste && profondeur === 2) {
        if (octet === VIRGULE) { finElement(ici, false); continue; }
        if (FERME.has(octet)) { finElement(ici, true); liste = null; garde = ici; profondeur = 1; continue; }
        vide = false;
      }
      if (octet === GUILLEMET) { dansTexte = true; debutTexte = ici; } else if (OUVRE.has(octet)) {
        profondeur += 1;
        if (profondeur === 2 && valeur && cle && octet === 0x5b) {
          const nom = JSON.parse(await texteDe(fichier, ...cle));
          if (LISTES.includes(nom)) { liste = []; listes.set(nom, liste); reste.push([garde, ici + 1]); debutElement = ici + 1; vide = true; }
        }
      } else if (FERME.has(octet)) profondeur -= 1;
      else if (profondeur === 1 && octet === DEUX_POINTS) valeur = true;
      else if (profondeur === 1 && octet === VIRGULE) valeur = false;
    }
  }
  if (dansTexte || profondeur !== 0) throw new SyntaxError('JSON'); // coupé : backup.js dit la phrase
  reste.push([garde, fichier.size]);
  return { listes, textes, reste };
}

// Rend ce que JSON.parse rendrait, sauf que les listes lourdes et le texte chiffré restent dans le fichier. Lève une erreur si le fichier est coupé
// ou abîmé ; dans une liste, l'erreur vient en lisant l'élément. `pas` : pour les essais, des morceaux très petits.
export async function lireParMorceaux(fichier, pas = MORCEAU) {
  const { listes, textes, reste } = await reperer(fichier, pas);
  const lu = JSON.parse(await new Blob(reste.map(([de, a]) => fichier.slice(de, a))).text());
  if (lu?.kalimatiEncrypted) return JSON.parse(await texteDe(fichier, 0, fichier.size)); // ancien dossier chiffré : relu par admin-beta.js, d'un seul texte
  for (const [nom, places] of listes) if (Array.isArray(lu?.[nom])) lu[nom] = new ListeDuFichier(fichier, places);
  for (const [nom, [de, a]] of textes) if (typeof lu?.[nom] === 'string') lu[nom] = new TexteDuFichier(fichier, de, a);
  return lu;
}

// Le seul passage pour ouvrir un fichier JSON qui peut être énorme. Un petit fichier est lu d'un coup, comme toujours ; s'il n'est pas du JSON, l'erreur
// est la même. Si c'est la lecture du texte qui échoue (mémoire), on essaie par morceaux.
export async function ouvrirJson(fichier) {
  if (fichier.size > GROS_FICHIER) return lireParMorceaux(fichier);
  let texte;
  try { texte = await fichier.text(); } catch { return lireParMorceaux(fichier); }
  return JSON.parse(texte);
}
