// tools/test-obf-privacy.mjs — Lot 13 (L13-03, L13-04) : une grille exportée ne contient
// jamais les photos, vidéos ni voix de la famille, ni le nom de l'enfant, ni le journal.
// Seuls les pictogrammes libres (Mulberry, OpenMoji, ARASAAC) sortent, avec leur licence.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ARASAAC_LICENSE, MULBERRY_LICENSE, OBF_MAX_FILE_BYTES, OBF_MAX_BUTTONS,
  buildObfBoard, buildObzBytes, isExportableImageSource, parseObfBoard,
  readObfFile, serializeObf,
} from '../modules/obf.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const ok = (message) => console.log(`✓ ${message}`);

const PHOTO_SECRET = 'PHOTO_PRIVEE_DE_L_ENFANT_XYZ';
const VOICE_SECRET = 'VOIX_PRIVEE_DE_LA_MAMAN_XYZ';
const VIDEO_SECRET = 'VIDEO_PRIVEE_DU_PAPA_XYZ';
const CHILD_SECRET = 'PRENOM_SECRET_DU_JOURNAL_XYZ';

// Une carte comme dans le téléphone : photo, vidéo, voix et journal personnels présents.
const privateCard = {
  id: 'c-prive',
  fr: 'Manger',
  gridRow: 1,
  gridCol: 1,
  photo: new TextEncoder().encode(PHOTO_SECRET),
  video: { name: `clip-${VIDEO_SECRET}.webm`, bytes: new TextEncoder().encode(VIDEO_SECRET) },
  audios: { fr: { name: `${VOICE_SECRET}.webm`, bytes: new TextEncoder().encode(VOICE_SECRET) } },
  voice: `voix:${VOICE_SECRET}`,
  utteranceLog: [{ text: CHILD_SECRET, at: Date.now() }],
  childName: CHILD_SECRET,
  journal: CHILD_SECRET,
};

const built = await buildObfBoard({
  id: 'kalimati-prive',
  name: 'Manger',
  cards: [privateCard],
  // même si une image libre existe, elle seule peut partir
  imageFor: async () => ({
    key: 'mulberry:manger', mime: 'image/svg+xml', license: MULBERRY_LICENSE,
    bytes: new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
  }),
});

const obf = serializeObf(built.board, built.images, { embedImages: true });
assert.equal(built.board.buttons.length, 1);
assert.equal(built.board.buttons[0].label, 'Manger');
assert.ok(!('photo' in built.board.buttons[0]), 'aucun champ photo dans le bouton');
assert.ok(!('audios' in built.board.buttons[0]), 'aucun champ voix dans le bouton');
for (const secret of [PHOTO_SECRET, VOICE_SECRET, VIDEO_SECRET, CHILD_SECRET]) {
  assert.ok(!obf.includes(secret), `secret présent dans le .obf : ${secret}`);
  assert.ok(!Buffer.from(obf).includes(Buffer.from(secret)), `octets personnels dans le .obf : ${secret}`);
}
ok('un .obf ne contient ni photo, ni vidéo, ni voix, ni prénom, ni journal');

const obz = buildObzBytes(built.board, built.images);
const obzUtf8 = Buffer.from(obz).toString('utf8');
for (const secret of [PHOTO_SECRET, VOICE_SECRET, VIDEO_SECRET, CHILD_SECRET]) {
  assert.ok(!obzUtf8.includes(secret), `secret présent dans le .obz : ${secret}`);
}
ok(`un .obz (${obz.length} octets) ne contient que manifest, grille et pictogrammes libres`);

// ---------- Lot AL (A18-02) : la carte « Moi » porte le prénom écrit par l'assistant ----------
const nomme = await buildObfBoard({
  id: 'kalimati-nom', name: `Grille de ${CHILD_SECRET}`, prenoms: [CHILD_SECRET],
  cards: [{ id: 'c-personnes-moi', fr: `${CHILD_SECRET} (Moi)`, sayFr: `Je m'appelle ${CHILD_SECRET}`, gridRow: 1, gridCol: 1 },
    { id: 'u-1', fr: 'Sortir', sayFr: `${CHILD_SECRET} veut sortir`, gridRow: 1, gridCol: 2 }],
});
assert.deepEqual(nomme.board.buttons.map((button) => [button.label, button.vocalization]), [['Moi', undefined], ['Sortir', undefined]]);
assert.ok(!serializeObf(nomme.board, []).includes(CHILD_SECRET), 'le prénom n’est nulle part dans le fichier, ni dans le nom de la grille');
ok('la carte « Prénom (Moi) » sort avec « Moi », sans la phrase « Je m’appelle… »');

// ---------- Licences (L13-04) ----------
const parsed = JSON.parse(obf);
assert.equal(parsed.images.length, 1);
assert.equal(parsed.images[0].license.type, 'CC BY-SA 4.0');
assert.equal(parsed.images[0].license.author_name, 'Steve Lee'); // Lot AL (A18-07) : noms de champs du format OBF 0.1
assert.equal(ARASAAC_LICENSE.type, 'CC BY-NC-SA 4.0');
assert.equal(ARASAAC_LICENSE.author, 'Sergio Palao');
assert.equal(ARASAAC_LICENSE.source, 'ARASAAC');
const zipRead = await readObfFile({ bytes: obz, fileName: 'prive.obz' });
assert.ok(zipRead.manifest.license.includes('Usage non commercial'), 'manifest : usage non commercial');
assert.ok(zipRead.manifest.license.includes('Sergio Palao'), 'manifest : auteur ARASAAC rappelé');
assert.ok(zipRead.manifest.license.includes('CC BY-NC-SA'), 'manifest : licence ARASAAC rappelée');
ok('licences : CC BY-NC-SA / Sergio Palao / ARASAAC et CC BY-SA écrites dans chaque fichier');

// ---------- Seuls les pictogrammes ARASAAC libres sont exportables ----------
assert.equal(isExportableImageSource('arasaac'), true);
assert.equal(isExportableImageSource('camera'), false);
assert.equal(isExportableImageSource('gallery'), false);
assert.equal(isExportableImageSource('photo'), false);
assert.equal(isExportableImageSource(undefined), false);
const ui = read('modules/obf-ui.js');
assert.match(ui, /isExportableImageSource\(override\.meta\?\.source\)/, 'obf-ui : une image perso n’est jamais exportée');
assert.doesNotMatch(ui, /override\.meta\?\.source\s*!==|'camera'|"camera"/, 'obf-ui : aucune exception pour les photos du parent');
ok('source d’image : ARASAAC (libre) seulement ; caméra et galerie toujours refusées');

// ---------- Erreurs calmes, sans rouge (L13-05) ----------
await assert.rejects(
  () => readObfFile({ bytes: new Uint8Array(OBF_MAX_FILE_BYTES + 1), fileName: 'trop.obf' }),
  (error) => error.obf === true && error.message.includes('20 Mo'),
  'fichier > 20 Mo : message calme',
);
const tooMany = { format: 'open-board-0.1', buttons: Array.from({ length: OBF_MAX_BUTTONS + 1 }, (_, i) => ({ id: `b${i}`, label: `Mot ${i}` })) };
assert.throws(() => parseObfBoard(JSON.stringify(tooMany)), (error) => error.obf === true && error.message.includes('500'));
assert.throws(() => parseObfBoard('<html>bonjour</html>'), (error) => error.obf === true, 'HTML refusé');
assert.throws(() => parseObfBoard('{"format":"autre-format","buttons":[]}'), (error) => error.obf === true, 'mauvais format refusé');
ok('import : 20 Mo, 500 boutons, mauvais format → refus calme (aucune page, aucun script exécuté)');

console.log('test-obf-privacy : OK');
