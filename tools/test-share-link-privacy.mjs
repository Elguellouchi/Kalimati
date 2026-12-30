#!/usr/bin/env node
// Lot 14 (L14-04, L14-05, L14-06) : le lien de partage ne transporte QUE la structure de la grille.
// Ce test vérifie : aucune photo, aucune voix, aucun prénom, aucun journal, aucun profil dans le lien ;
// la lecture refuse les liens abîmés (20 Mo, 500 boutons, types vérifiés) ; l'import crée toujours
// de NOUVELLES cartes ; et la fiche de réglage est un vrai PDF fabriqué sans réseau.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SHARE_BASE, SHARE_FORMAT, SHARE_LABEL_MAX, SHARE_MAX_BUTTONS, SHARE_MAX_COLUMNS, SHARE_MAX_ROWS,
  buildShareLink, cardsFromShare, decodeShare, encodeShare, parseShareHash, shareableStructure,
} from '../modules/share-link.js';
import { buildSettingSheetModel, buildSettingSheetPdf, colsLabel, langLabel } from '../modules/setting-sheet.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');

const SECRET = 'SECRET-PRENOM-INTERDIT';
const cards = [
  {
    id: 'c1', cat: 'manger', fr: 'Maman', dr: `${SECRET}-darija`, ar: 'ماما', emoji: '👩',
    photo: 'data:image/jpeg;base64,SECRETPHOTO', video: 'data:video/mp4;base64,SECRETVIDEO',
    audios: { fr: 'data:audio/mpeg;base64,SECRETAUDIO' }, sayFr: `${SECRET} phrase`, sayAr: 'جملة سرية',
    sub: SECRET, order: 2, gridRow: 1, gridCol: 2, positions: { 3: { row: 1, col: 2 } },
  },
  {
    id: 'c2', cat: 'manger', fr: 'Manger', photo: null, audios: {},
    order: 0, gridRow: 1, gridCol: 1, positions: { 3: { row: 1, col: 1 } },
  },
  {
    id: 'c3', cat: 'manger', fr: 'Boire', audios: {}, sayFr: SECRET,
    order: 1, gridRow: 2, gridCol: 1, positions: { 3: { row: 2, col: 1 } },
  },
];
// Lot AL (A18-02) : la carte « Moi » écrite par l'assistant, et une carte où la famille a mis le prénom.
const cartesPrenom = [
  { id: 'c-personnes-moi', cat: 'personnes', fr: `${SECRET} (Moi)`, sayFr: `Je m'appelle ${SECRET}`, dr: SECRET, ar: 'أنا', emoji: '👦', gridRow: 1, gridCol: 1 },
  { id: 'u-1', cat: 'personnes', fr: `Vélo de ${SECRET}`, sayFr: `Le vélo de ${SECRET}`, dr: `Bichklita ${SECRET}`, gridRow: 1, gridCol: 2 },
  { id: 'u-2', cat: 'personnes', fr: SECRET, gridRow: 1, gridCol: 3 },
];

let checks = 0;
function ok(condition, message) {
  assert.ok(condition, message);
  checks += 1;
}

function rejects(run, label) {
  let error = null;
  try { run(); } catch (caught) { error = caught; }
  ok(error && error.share === true, `${label} : le lien doit être refusé avec une erreur calme`);
}

// ---------- 1. La structure ne contient que les mots, l'ordre et la taille ----------
const structure = shareableStructure({ cols: 3, cards, prenoms: [SECRET] });
ok(JSON.stringify(Object.keys(structure).sort()) === JSON.stringify(['buttons', 'cols', 'v']), 'la structure ne porte que v, cols, buttons (pas de nom, pas de prénom)');
ok(structure.v === SHARE_FORMAT, 'la structure porte le format 1');
ok(structure.cols === 3, 'la taille des cases est conservée');
ok(structure.buttons.length === 3, 'les trois cartes sont présentes');
ok(structure.buttons[0].l === 'Manger' && structure.buttons[0].r === 1 && structure.buttons[0].c === 1, 'le premier bouton garde son mot et sa place');
ok(structure.buttons[1].l === 'Maman' && structure.buttons[2].l === 'Boire', 'les boutons suivent l’ordre de la grille');
for (const button of structure.buttons) {
  // Lot AL (A18-05, A18-06) : le mot voyage avec sa darija, son arabe, son dessin et son rôle ; rien d'autre.
  ok(['c', 'l', 'r'].every((key) => key in button) && Object.keys(button).every((key) => 'lrcimegda'.includes(key)), 'un bouton ne porte que le mot, sa place, son dessin, sa darija, son arabe et son rôle');
}
ok(structure.buttons[1].a === 'ماما' && structure.buttons[1].e === '👩', 'le mot arabe et le dessin voyagent');
const sansNom = shareableStructure({ cols: 4, cards: cartesPrenom, prenoms: [SECRET] });
ok(JSON.stringify(sansNom.buttons.map((button) => button.l)) === JSON.stringify(['Moi', 'Vélo']), 'la carte du prénom part sans le prénom, ou ne part pas');
ok(!JSON.stringify(sansNom).includes(SECRET), 'le prénom n’est nulle part dans le lien');
ok(shareableStructure({ cols: 4, cards: [cartesPrenom[0]] }).buttons[0].l === 'Moi', 'la carte « (Moi) » perd le prénom même si le profil est vide');

const rawJson = JSON.stringify(structure);
for (const forbidden of ['photo', 'video', 'audio', 'sayFr', 'sayAr', 'data:', 'base64', 'journal', 'profile', 'SECRET-darija', SECRET, 'جملة']) {
  ok(!rawJson.includes(forbidden), `le lien ne contient jamais « ${forbidden} »`);
}

// ---------- 2. Encodage, lien, décodage : aller-retour fidèle ----------
const code = encodeShare(structure);
ok(/^[A-Za-z0-9_-]+$/.test(code), 'le code du lien est en base64url (aucun caractère cassant)');
const link = buildShareLink(structure);
ok(link.startsWith(`${SHARE_BASE}#grille=`), 'le lien commence par l’adresse de l’application (Lot AL, A18-01)');
ok(SHARE_BASE === 'https://app.kalimati.ma/', 'l’adresse est bien celle de Kalimati');
ok(link === `${SHARE_BASE}#grille=${code}`, 'le lien ne porte rien d’autre que le code');
assert.deepEqual(decodeShare(code), structure, 'le décodage redonne exactement la structure');
const parsed = parseShareHash(link.slice(link.indexOf('#')));
assert.deepEqual(parsed, structure, 'un lien complet se relit');
ok(parseShareHash('#autre=1') === null, 'un autre fragment est ignoré sans erreur');
ok(parseShareHash('') === null, 'une adresse sans fragment ne déclenche rien');

// ---------- 3. Liens abîmés : refus calme, jamais une exception brute ----------
const bad = (patch) => ({ ...structure, ...patch });
rejects(() => decodeShare(encodeShare(bad({ v: 2 }))), 'version inconnue');
rejects(() => decodeShare(encodeShare(bad({ cols: 0 }))), 'taille zéro');
rejects(() => decodeShare(encodeShare(bad({ cols: SHARE_MAX_COLUMNS + 1 }))), 'taille trop large');
rejects(() => decodeShare(encodeShare(bad({ cols: 3.5 }))), 'taille non entière');
rejects(() => decodeShare(encodeShare(bad({ buttons: [] }))), 'aucun bouton');
rejects(() => decodeShare(encodeShare(bad({ buttons: new Array(SHARE_MAX_BUTTONS + 1).fill({ l: 'Mot', r: 1, c: 1 }) }))), 'plus de 500 boutons');
rejects(() => decodeShare(encodeShare(bad({ buttons: [{ l: 'Mot', r: 0, c: 1 }] }))), 'ligne zéro');
rejects(() => decodeShare(encodeShare(bad({ buttons: [{ l: 'Mot', r: SHARE_MAX_ROWS + 1, c: 1 }] }))), 'ligne trop basse');
rejects(() => decodeShare(encodeShare(bad({ buttons: [{ l: 'Mot', r: 1, c: SHARE_MAX_COLUMNS + 1 }] }))), 'colonne au-delà de la grille');
rejects(() => decodeShare(encodeShare(bad({ buttons: [{ l: 'Mot', r: 1, c: 4 }] }))), 'colonne au-delà de la taille déclarée');
rejects(() => decodeShare(encodeShare(bad({ buttons: [{ l: 42, r: 1, c: 1 }] }))), 'mot qui n’est pas un texte');
rejects(() => decodeShare(encodeShare(bad({ buttons: [{ l: '   ', r: 1, c: 1 }] }))), 'mot vide');
rejects(() => decodeShare('pas un base64 !!!'), 'code abîmé');
rejects(() => decodeShare(''), 'code vide');
rejects(() => decodeShare('YWJj'), 'JSON invalide');
rejects(() => decodeShare(encodeShare([1, 2, 3])), 'tableau au lieu d’un objet');

// Les libellés sont nettoyés : caractères de contrôle retirés, longueur bornée.
const cleaned = shareableStructure({ cols: 4, cards: [{ fr: ` ${'a'.repeat(SHARE_LABEL_MAX + 20)}\u0000 `, gridRow: 1, gridCol: 1 }] });
ok(cleaned.buttons[0].l.length === SHARE_LABEL_MAX, 'un mot trop long est coupé à 40 caractères');
ok(!/\p{Cc}/u.test(cleaned.buttons[0].l), 'les caractères de contrôle sont retirés');
ok(shareableStructure({ cols: 4, cards: [] }).buttons.length === 0, 'une grille vide donne une structure vide');

// ---------- 4. Import : de NOUVELLES cartes, jamais un écrasement ----------
const first = cardsFromShare(structure, { cat: 'obf-test1', cols: 3, now: 1000 });
ok(first.cards.length === 3, 'l’import recrée les trois cartes');
ok(first.cards.every((card) => card.cat === 'obf-test1'), 'les cartes arrivent dans une catégorie neuve');
ok(first.cards.every((card) => card.photo === null && card.video === null && JSON.stringify(card.audios) === '{}'), 'aucune photo ni voix n’arrive par le lien');
ok(first.cards.every((card) => card.fr && typeof card.visualKey !== 'undefined'), 'chaque carte a un mot lisible');
ok(new Set(first.cards.map((card) => card.id)).size === 3, 'chaque carte importée a un identifiant neuf');
ok(first.cards[0].fr === 'Manger' && first.cards[0].gridRow === 1 && first.cards[0].gridCol === 1, 'la place du premier mot est gardée');
const second = cardsFromShare(structure, { cat: 'obf-test2', cols: 3, now: 2000 });
ok(second.cards.every((card) => !first.cards.some((other) => other.id === card.id)), 'deux imports ne partagent jamais un identifiant');
ok(cardsFromShare(structure, { cat: 'interdit', cols: 3, now: 3000 }).cards.every((card) => /^obf-/.test(card.cat)), 'une catégorie mal nommée est remplacée par obf-…');

// ---------- 5. Aucun appel réseau dans le module de lien ni dans son interface ----------
for (const rel of ['modules/share-link.js', 'modules/share-ui.js', 'modules/setting-sheet.js']) {
  const source = read(rel);
  for (const call of [/\bfetch\w*\s*\(/, /net-fetch\.js/, /\bXMLHttpRequest\b/, /\bsendBeacon\b/, /\bWebSocket\b/, /\bEventSource\b/]) {
    ok(!call.test(source), `${rel} ne fait aucun appel réseau (${call})`);
  }
}

// ---------- 6. « Imprimer mes réglages » : un vrai PDF A4, fabriqué dans le téléphone ----------
ok(colsLabel(2) === 'Très grandes' && colsLabel(4) === 'Moyennes', 'la taille des cases est écrite en mots simples');
ok(langLabel('dr') === 'Darija' && langLabel('ar') === 'Arabe', 'la langue est écrite en clair');
const model = buildSettingSheetModel({ cards, cols: 4, lang: 'fr', studyMode: true, date: new Date(2026, 11, 4) });
const modelText = model.lines.join('\n');
ok(model.title === 'Mes réglages Kalimati', 'la feuille a un titre simple, qui ne ressemble pas à la fiche du thérapeute'); // lot 1 (1.c)
ok(model.end.includes('Cette feuille ne contient pas de progrès.'), 'et elle dit qu’elle ne contient pas de progrès');
ok(modelText.includes('Date : 04/12/2026'), 'la date du jour est sur la fiche');
ok(modelText.includes('Langue : Français'), 'la langue est sur la fiche');
ok(modelText.includes('Moyennes (4 colonnes)'), 'la taille des cases est sur la fiche');
ok(modelText.includes('Mode étude : activé'), 'le mode étude est sur la fiche');
ok(modelText.includes('1. Maman') && modelText.includes('2. Manger'), 'les mots de la grille sont sur la fiche');
ok(!modelText.includes('SECRET'), 'ni photo, ni voix, ni phrase personnelle sur la fiche');
ok(buildSettingSheetModel({ cards: [cartesPrenom[0]] }).lines.join('\n').includes('1. Moi') && !buildSettingSheetModel({ cards: [cartesPrenom[0]] }).lines.join('\n').includes(SECRET), 'la carte « Prénom (Moi) » devient « Moi » sur la fiche');
ok(modelText.includes('Aucune donnée de l’enfant n’a été envoyée'), 'la fiche rappelle qu’aucune donnée n’est partie');
const pdf = buildSettingSheetPdf(model);
const text = Buffer.from(pdf).toString('latin1');
ok(text.startsWith('%PDF-'), 'le fichier commence comme un PDF');
ok(text.trimEnd().endsWith('%%EOF'), 'le fichier se termine comme un PDF');
ok(text.includes('/MediaBox [0 0 595 842]'), 'la page est au format A4');
ok(text.includes('Mes réglages Kalimati') && text.includes('Maman') && text.includes('Mode étude'), 'le texte lisible est dans le PDF');
ok(text.includes('/Helvetica'), 'le PDF utilise une police standard (aucune ressource externe)');
ok(pdf.length > 500, 'le PDF n’est pas vide');

console.log(`✅ Lien de partage privé et fiche de réglage locale : ${checks} vérifications (L14-04, L14-05, L14-06).`);
