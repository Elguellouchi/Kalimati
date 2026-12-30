// fichier-recu.js — Lot 1 (v11.18) : dire ce qui a été reçu, et quoi faire. Remplace « Le fichier n'est pas un JSON valide ».
// Rôle : reconnaître un fichier choisi ou un texte collé (fiche, plan, sauvegarde, grille, PDF, photo, lien, nom seul, code seul, fichier coupé…),
//   puis donner deux phrases : ce que c'est, et le geste suivant pour l'écran où l'on est.
// Dépendances : messages-adultes.js, util.js.
// API exportée : LIEUX, TYPES_ACCEPTES, reconnaitreTexte, reconnaitreFichier, lignesRecu, expliquer, montrerLignes.
// État partagé : aucun. Journal erreurs : aucun ici ; l'écran qui appelle note la panne sans donnée personnelle.
// Tests : tools/test-lot-1-reparations.mjs.
// Rien n'est ouvert, gardé ni envoyé : seulement le début du fichier est lu. Aucun morceau de son contenu n'est montré.
import { msg } from './messages-adultes.js';
import { h, mettreEnVue } from './util.js';

export const LIEUX = ['cabinet', 'plan', 'sauvegarde', 'grille', 'voix', 'qr'];
// Ce que le téléphone laisse choisir. Avant, seul « .json » passait : un vieux téléphone grisait même la bonne fiche, et un mauvais fichier
// restait gris sans explication. Les photos et les vidéos restent grises : le choix s'ouvre toujours droit sur les fichiers.
export const TYPES_ACCEPTES = '.json,.enc,.txt,.pdf,application/json,application/octet-stream,text/plain,application/pdf';
const DEBUT_LU = 65536; // assez pour reconnaître un fichier de Kalimati ; une sauvegarde avec photos fait des centaines de mégaoctets
const CODE = /^KALI-[A-Z0-9]{4}$/i;

// Le nom que Kalimati donne à ses fichiers. Un téléphone peut y ajouter « (1) » ou « -1 ».
const NOMS = [
  [/^kalimati-fiche-/i, 'fiche'], [/^plan-KALI-/i, 'plan'], [/^kalimati-(?:sauvegarde|dossier)-/i, 'sauvegarde'], [/^kalimati-cle-secours-/i, 'cle'],
  [/^(?:fiche-reglage-|kalimati-reglages-)/i, 'reglages'], [/^voix-du-douar-/i, 'voix'], [/\.ob[fz](?:\s*\(\d+\))?$/i, 'grille'],
];
const parLeNom = (nom) => NOMS.find(([motif]) => motif.test(String(nom || '').trim()))?.[1] || '';

// Le début d'un fichier de Kalimati dit ce que c'est, même quand la fin manque.
const MARQUES = [
  [/"kind"\s*:\s*"kalimati-followup"/, 'fiche'], [/"kind"\s*:\s*"kalimati-plan"/, 'plan'],
  [/"format"\s*:\s*"kalimati-backup-encrypted|"kalimatiEncrypted"\s*:\s*true/, 'fermee'], [/"format"\s*:\s*"kalimati-backup-v\d+"/, 'sauvegarde'],
  [/"format"\s*:\s*"open-board/, 'grille'], [/"format"\s*:\s*"kalimati-(?:douar|voix|voice)[^"]*"/, 'voix'],
];
// Un message copié depuis WhatsApp change parfois les guillemets : « kalimati-followup » reste lisible.
const droits = (texte) => texte.replace(/[“”«»„]\s?/g, '"');
const parLaMarque = (texte) => MARQUES.find(([motif]) => motif.test(texte))?.[1] || '';

// Rend { type, abime, de }. `de` : pour un nom seul, le fichier dont c'est le nom. `entier` : tout le texte est là, on peut dire s'il est coupé.
export function reconnaitreTexte(brut, { entier = true } = {}) {
  const texte = String(brut ?? '').replace(/^\uFEFF/, '').trim();
  if (!texte) return { type: 'vide', abime: false, de: '' };
  const rend = (type, abime = false, de = '') => ({ type, abime, de });
  const marque = parLaMarque(texte.slice(0, DEBUT_LU)) || parLaMarque(droits(texte.slice(0, DEBUT_LU)));
  if (/^[[{]/.test(texte) || marque) {
    let coupe = false;
    if (entier) { try { JSON.parse(texte); } catch { coupe = true; } }
    return rend(marque || 'inconnu', coupe);
  }
  if (/KALI-AES-/i.test(texte)) return rend('cle');
  if (/[?&](?:team|invite)=/i.test(texte)) return rend('lien_equipe');
  if (/#grille=/i.test(texte) || /KLI15:\d/.test(texte)) return rend('lien_grille');
  if (!/\n/.test(texte) && /\.(?:json|enc|ob[fz]|pdf|txt)(?:\s*\(\d+\))?$/i.test(texte) && !/^https?:/i.test(texte)) return rend('nom', false, parLeNom(texte.split(/[\\/]/).pop()));
  if (CODE.test(texte)) return rend('code');
  if (/https?:\/\/|\bwww\./i.test(texte)) return rend('lien');
  return rend('texte_inconnu');
}

const commence = (octets, ...codes) => codes.every((code, i) => octets[i] === code);
const mot = (octets, debut, long) => String.fromCharCode(...octets.slice(debut, debut + long));
// Photo, son, vidéo ou document : reconnus par leur début, puis par le type que donne le téléphone.
function parLesOctets(octets, type) {
  if (mot(octets, 0, 4) === '%PDF' || /pdf$/i.test(type)) return 'pdf';
  if (commence(octets, 0xff, 0xd8, 0xff) || commence(octets, 0x89, 0x50, 0x4e, 0x47) || mot(octets, 0, 4) === 'GIF8' || (mot(octets, 0, 4) === 'RIFF' && mot(octets, 8, 4) === 'WEBP')
    || (mot(octets, 4, 4) === 'ftyp' && /^(?:hei|mif|avif)/.test(mot(octets, 8, 4))) || /^image\//i.test(type)) return 'image';
  if (/^video\//i.test(type)) return 'video';
  if (/^audio\//i.test(type) || mot(octets, 0, 4) === 'OggS' || mot(octets, 0, 3) === 'ID3' || (mot(octets, 0, 4) === 'RIFF' && mot(octets, 8, 4) === 'WAVE')) return 'son';
  if (mot(octets, 4, 4) === 'ftyp') return /^M4A/.test(mot(octets, 8, 4)) ? 'son' : 'video';
  if (commence(octets, 0x50, 0x4b, 0x03, 0x04)) return 'zip';
  return '';
}

export async function reconnaitreFichier(fichier) {
  if (!fichier || !fichier.size) return { type: 'vide', abime: false, de: '' };
  const nom = parLeNom(fichier.name);
  const octets = new Uint8Array(await fichier.slice(0, 16).arrayBuffer());
  const sorte = parLesOctets(octets, String(fichier.type || ''));
  if (sorte === 'pdf') return { type: nom === 'reglages' ? 'reglages' : 'pdf', abime: false, de: '' };
  if (sorte === 'zip') return { type: nom === 'grille' ? 'grille' : 'inconnu', abime: false, de: '' };
  if (sorte) return { type: sorte, abime: false, de: '' };
  const entier = fichier.size <= DEBUT_LU * 16;
  const lu = reconnaitreTexte(await (entier ? fichier : fichier.slice(0, DEBUT_LU)).text(), { entier });
  if (lu.type === 'cle') return lu;
  // Le contenu ne dit rien, mais le nom vient de Kalimati : le fichier est abîmé, ce n'est pas un autre fichier.
  if (['inconnu', 'texte_inconnu'].includes(lu.type) && nom) return { type: nom === 'reglages' ? 'inconnu' : nom, abime: true, de: '' };
  return ['fiche', 'plan', 'sauvegarde', 'fermee', 'grille', 'voix'].includes(lu.type) ? lu : { type: 'inconnu', abime: false, de: '' };
}

// Ce que chaque écran attend, et le geste quand ce n'est pas ça.
const ATTENDU = { cabinet: ['fiche'], plan: ['plan'], sauvegarde: ['sauvegarde', 'fermee'], grille: ['grille'], voix: ['voix'], qr: ['lien_grille'] };
const GESTE = { cabinet: 'geste_cabinet', plan: 'geste_plan', sauvegarde: 'geste_sauvegarde', grille: 'geste_grille', voix: 'geste_voix', qr: 'geste_qr' };
const OUVRIR = { fiche: 'ouvrir_fiche', plan: 'ouvrir_plan', sauvegarde: 'ouvrir_sauvegarde', fermee: 'ouvrir_sauvegarde', grille: 'ouvrir_grille', voix: 'ouvrir_voix' };
const ABIME = { fiche: 'recu_abime_fiche', plan: 'recu_abime_plan', sauvegarde: 'recu_abime_sauvegarde', fermee: 'recu_abime_sauvegarde', grille: 'recu_abime_grille' };

function geste(recu, lieu, colle) {
  const attendu = ATTENDU[lieu].includes(recu.type);
  if (recu.type === 'vide' && colle) return lieu === 'qr' ? 'geste_qr' : 'geste_coller';
  if (attendu && recu.recent) return 'geste_maj';
  if (attendu && recu.abime) return colle ? 'geste_pas_texte' : (lieu === 'sauvegarde' ? 'geste_autre_copie' : 'geste_renvoyer');
  if (recu.type === 'nom' && lieu !== 'qr' && ATTENDU[lieu].includes(recu.de)) return 'geste_choisir';
  // Au cabinet, seule la fiche compte : ouvrir ici la sauvegarde d'une famille mélangerait deux enfants.
  if (!attendu && lieu !== 'cabinet' && OUVRIR[recu.type]) return OUVRIR[recu.type];
  return GESTE[lieu];
}

// Deux phrases : ce qui a été reçu, puis quoi faire. `colle` : un texte collé, pas un fichier choisi. `recent` : fait par une version plus récente.
export function lignesRecu(recu, lieu, { colle = false } = {}) {
  const attendu = ATTENDU[lieu].includes(recu.type);
  let quoi = `recu_${recu.type}`;
  if (recu.type === 'vide' && colle) quoi = 'recu_rien';
  else if (attendu && recu.recent) quoi = 'recu_recent';
  else if (recu.abime) quoi = ABIME[recu.type] || 'recu_abime';
  else if (colle && recu.type === 'inconnu') quoi = 'recu_texte_inconnu';
  return [msg(quoi), msg(geste(recu, lieu, colle))];
}

// Un fichier ou un texte que l'écran n'a pas pu lire : il est regardé, puis expliqué. `erreur` : la panne de lecture, pour savoir s'il est trop récent.
export async function expliquer({ fichier = null, texte = null, lieu, erreur = null }) {
  const colle = !fichier;
  const recu = fichier ? await reconnaitreFichier(fichier) : reconnaitreTexte(texte);
  if (ATTENDU[lieu].includes(recu.type) && !recu.abime) {
    // C'est la bonne sorte de fichier, et pourtant l'écran n'a pas pu le lire : trop récent, ou abîmé.
    if (/version/i.test(erreur?.message || '')) recu.recent = true; else recu.abime = true;
  }
  return lignesRecu(recu, lieu, { colle });
}

// Les phrases sous le bouton, une par ligne, amenées sous les yeux de l'adulte.
export function montrerLignes(zone, lignes) {
  zone.replaceChildren(...lignes.filter(Boolean).map((ligne) => h('span', { class: 'ligne-dite' }, ligne))); // une ligne : une phrase ou un morceau d'écran
  mettreEnVue(zone);
}
