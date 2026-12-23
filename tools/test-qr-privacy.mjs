// tools/test-qr-privacy.mjs — Lot 15 (L15-03, L15-04, L15-06) : une grille envoyée par QR ne contient
// jamais les photos, vidéos ni voix de la famille, ni le prénom de l'enfant, ni le journal, ni les séances.
// Une carte avec photo part avec son libellé seul. Le texte reçu est nettoyé sans innerHTML et rien
// d'ARASAAC n'est envoyé hors de sa licence (seul le nom du pictogramme de la base voyage).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import {
  QR_MAX_BYTES, QR_MAX_BUTTONS, buildQrParts, decodeQrText, transferableStructure,
} from '../modules/qr-transfer.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ok = (message) => console.log(`✓ ${message}`);

const SECRETS = {
  photo: 'PHOTO_PRIVEE_DE_L_ENFANT_XYZ',
  voice: 'VOIX_PRIVEE_DE_LA_MAMAN_XYZ',
  video: 'VIDEO_PRIVEE_DU_PAPA_XYZ',
  child: 'PRENOM_SECRET_DE_L_ENFANT_XYZ',
  journal: 'JOURNAL_SECRET_DE_LA_FAMILLE_XYZ',
  session: 'SEANCE_SECRETE_DU_CABINET_XYZ',
  profile: 'PROFIL_SECRET_DE_L_ENFANT_XYZ',
};
const bytesOf = (text) => new TextEncoder().encode(text);

// Une carte exactement comme dans le téléphone : photo, vidéo, voix, profil et journal présents.
const privateCard = {
  id: 'c-prive',
  fr: 'Manger',
  gridRow: 1,
  gridCol: 1,
  photo: bytesOf(SECRETS.photo),
  video: { name: `clip-${SECRETS.video}.webm`, bytes: bytesOf(SECRETS.video) },
  audios: { fr: { name: `${SECRETS.voice}.webm`, bytes: bytesOf(SECRETS.voice) } },
  voice: `voix:${SECRETS.voice}`,
  utteranceLog: [{ text: SECRETS.journal, at: 1700000000000 }],
  childName: SECRETS.child,
  profile: { name: SECRETS.profile },
  journal: SECRETS.journal,
  sessions: [{ id: SECRETS.session }],
};
const plainCard = { id: 'c-simple', fr: 'Boire', gridRow: 1, gridCol: 2, visualKey: 'emotion:content' };

const result = await buildQrParts({ cols: 4, cards: [privateCard, plainCard] });
const payloadText = result.parts.join('\n');
// Lecture T08 : le texte du QR est compressé, un secret n'y serait jamais lisible. On l'ouvre donc ici, sans passer par le lecteur de
// l'application : il jette les champs inconnus, et cacherait une fuite.
const charge = result.parts.map((part) => /^KLI15:\d+\/\d+:([A-Za-z0-9_-]+)\.[0-9a-z]{4}$/.exec(part)[1]).join('');
const octetsQr = Buffer.from(charge.slice(1), 'base64url');
const brut = (charge[0] === 'z' ? inflateRawSync(octetsQr) : octetsQr).toString('utf8');
assert.deepEqual(JSON.parse(brut), { v: 1, c: 4, b: [[1, 1, 'Manger'], [1, 2, 'Boire', 'emotion:content']] }, 'contenu exact du QR, champ par champ');
for (const secret of Object.values(SECRETS)) {
  for (const forme of [secret, Buffer.from(secret).toString('base64').slice(0, 32), [...Buffer.from(secret)].join(',')]) {
    assert.ok(!brut.includes(forme), `secret présent dans le QR : ${secret}`);
  }
}

// La structure décodée ne porte que des places, des libellés et un nom de pictogramme.
const structure = await decodeQrText(payloadText);
assert.deepEqual(Object.keys(structure).sort(), ['b', 'c', 'v']);
assert.deepEqual(structure.b, [
  { r: 1, c: 1, label: 'Manger', id: '' },
  { r: 1, c: 2, label: 'Boire', id: 'emotion:content' },
], 'une carte avec photo part avec son libellé seul');
const json = JSON.stringify(structure);
for (const secret of Object.values(SECRETS)) {
  assert.ok(!json.includes(secret), `secret présent dans la structure : ${secret}`);
}
for (const forbidden of ['photo', 'audios', 'voice', 'video', 'journal', 'seance', 'profile', 'childName', 'utterance']) {
  assert.ok(!json.toLowerCase().includes(forbidden), `champ privé présent : ${forbidden}`);
}
assert.ok(!/https?:\/\/|data:/i.test(brut), 'aucune adresse ni image dans le transfert');
assert.ok(!/https?:\/\/|data:/i.test(json), 'aucune adresse ni image dans la structure');
ok('transfert : libellés, ordre et noms de pictogrammes seulement ; aucun secret de la famille');

// ---------- Lot AL (A18-02) : la carte « Moi » porte le prénom écrit par l'assistant ----------
const cartesPrenom = [
  { id: 'c-personnes-moi', fr: `${SECRETS.child} (Moi)`, sayFr: `Je m'appelle ${SECRETS.child}`, ar: 'أنا', emoji: '👦', gridRow: 1, gridCol: 1 },
  { id: 'u-1', fr: `Vélo de ${SECRETS.child}`, dr: `Bichklita ${SECRETS.child}`, gridRow: 1, gridCol: 2 },
];
const sansNom = transferableStructure({ cols: 4, cards: cartesPrenom, prenoms: [SECRETS.child] });
assert.deepEqual(sansNom.b.map((item) => item[2]), ['Moi', 'Vélo']);
assert.ok(!JSON.stringify(sansNom).includes(SECRETS.child), 'le prénom n’est nulle part dans le QR');
ok('la carte « Prénom (Moi) » part avec « Moi », et une autre carte part sans le prénom');

// ---------- La structure ne lit que les champs autorisés ----------
const snapshot = JSON.stringify(privateCard);
const structureOnly = transferableStructure({ cols: 4, cards: [privateCard] });
assert.deepEqual(structureOnly.b, [[1, 1, 'Manger']], 'la carte privée ne donne que son libellé');
assert.equal(JSON.stringify(privateCard), snapshot, 'la carte du téléphone n’est pas modifiée');
ok('structure : seuls card.fr, les places et le nom de pictogramme sont lus');

// ---------- Le module ne touche jamais aux médias, au réseau ni à innerHTML ----------
const transfer = read('modules/qr-transfer.js');
const code = read('modules/qr-code.js');
const ui = read('modules/qr-ui.js');
const withoutComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')
  .map((line) => line.replace(/(^|\s)\/\/.*$/, '')).join('\n');
for (const [name, source] of [['qr-transfer.js', transfer], ['qr-code.js', code], ['qr-ui.js', ui]]) {
  const bare = withoutComments(source);
  assert.doesNotMatch(bare, /\.\s*(photo|video|audios|utteranceLog|childName|journal|sessions)\b/, `${name} : aucun accès aux médias privés`);
  assert.doesNotMatch(bare, /\bfetch\w*\s*\(|net-fetch\.js|sendBeacon|XMLHttpRequest|WebSocket|EventSource/, `${name} : aucune requête réseau`);
}
assert.doesNotMatch(withoutComments(transfer), /innerHTML/, 'qr-transfer.js : aucun innerHTML');
assert.doesNotMatch(withoutComments(ui), /innerHTML/, 'qr-ui.js : aucun innerHTML');
assert.doesNotMatch(withoutComments(code), /innerHTML/, 'qr-code.js : aucun innerHTML');
assert.match(ui, /CC BY-NC-SA/, 'mention ARASAAC (CC BY-NC-SA) rappelée à la famille');
assert.match(ui, /Sergio Palao/, 'auteur ARASAAC rappelé');
ok('modules QR : aucun accès aux médias, aucun réseau, aucun innerHTML, mention ARASAAC');

// ---------- Limites de la réception (L15-04) ----------
assert.equal(QR_MAX_BYTES, 100 * 1024, 'limite de 100 Ko');
assert.equal(QR_MAX_BUTTONS, 500, 'limite de 500 boutons');
assert.match(transfer, /100 Ko/, 'message calme au-delà de 100 Ko');
assert.match(transfer, /maximum 500/, 'message calme au-delà de 500 boutons');
// Lecture T08 : l'ancienne recherche (« alert… rouge ») ne pouvait rien trouver.
assert.doesNotMatch(withoutComments(ui), /\balert\s*\(|\b(?:red|crimson|rouge)\b|#(?:F00|FF0000|E53935|D32F2F|F44336|B3261E)\b/i, 'aucune alerte du navigateur, aucun rouge');
ok('réception : 100 Ko, 500 boutons, messages calmes');

console.log('test-qr-privacy : OK');
