import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CONTENT_URL, QUESTIONS, MAX_WEEK_VIDEO_BYTES, WEEK_VIDEO_KEY, SHOW_UNREVIEWED_KEY,
  cleanSheet, parseContent, visibleSheets, pickSheet, nextSheet,
  weekBounds, countWeek, weekSummary, videoProblemForWeek,
} from '../modules/word-of-week.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Entre deux « non-lettres » : « \b » ne voit pas la fin de « validé » (lettre accentuée), ce mot n'était jamais trouvé.
const FORBIDDEN = /(?<!\p{L})(validé|validée|validés|validées|soigne|soigner|diagnostic|thérapie|progrès|régression)(?!\p{L})/iu;
let checks = 0;
const check = (name, fn) => { fn(); checks += 1; console.log(`OK ${checks} — ${name}`); };

const raw = JSON.parse(await readFile(path.join(ROOT, 'contenu/mot-semaine.json'), 'utf8'));
const content = parseContent(raw);
const settingsSource = await readFile(path.join(ROOT, 'modules/donnees-famille.js'), 'utf8'); // Lot AL (A06-05) : liste sortie d'app.js
const moduleSource = await readFile(path.join(ROOT, 'modules/word-of-week.js'), 'utf8');
const screenSource = await readFile(path.join(ROOT, 'modules/word-week-screen.js'), 'utf8'); // l'écran lui-même

check('L7-01 : une seule fiche d’exemple, marquée relecteur vide', () => {
  assert.equal(content.length, 1);
  const sheet = content[0];
  assert.equal(sheet.wordId, 'c-base-encore');
  assert.equal(sheet.relecteur, '');
  assert.equal(sheet.jeux.length, 3);
  assert.equal(sheet.phrasesModele.length, 3);
  assert.match(sheet.date, /^\d{4}-\d{2}-\d{2}$/);
});

check('le contenu livré ne contient aucun mot interdit (G-05)', () => {
  assert.ok(FORBIDDEN.test('Un jeu validé par nous.'), 'le filtre voit bien « validé »');
  assert.equal(FORBIDDEN.test(JSON.stringify(raw)), false);
});

check('cleanSheet refuse les fiches incomplètes', () => {
  assert.equal(cleanSheet(null), null);
  assert.equal(cleanSheet({ wordId: 'x', titre: 'X', pourquoi: 'Pourquoi', jeux: ['a', 'b'], phrasesModele: ['p', 'q', 'r'], relecteur: '' }), null);
  assert.equal(cleanSheet({ wordId: 'x', titre: 'X', pourquoi: 'Pourquoi', jeux: ['a', 'b', 'c'], phrasesModele: ['p', '', 'r'], relecteur: '' }), null);
  assert.equal(cleanSheet({ wordId: '', titre: 'X', pourquoi: 'Pourquoi', jeux: ['a', 'b', 'c'], phrasesModele: ['p', 'q', 'r'], relecteur: '' }), null);
});

check('parseContent ignore une liste invalide et les doublons', () => {
  assert.deepEqual(parseContent(null), []);
  const double = parseContent([raw[0], raw[0], { wordId: 'z' }]);
  assert.equal(double.length, 1);
});

check('L7-02 : une fiche non relue reste cachée par défaut', () => {
  const unreviewed = { ...content[0] };
  const reviewed = { ...content[0], wordId: 'c-base-oui', relecteur: 'ORTHO' };
  assert.deepEqual(visibleSheets([unreviewed], { showUnreviewed: false }), []);
  assert.equal(visibleSheets([unreviewed], { showUnreviewed: true }).length, 1);
  assert.equal(visibleSheets([unreviewed, reviewed], { showUnreviewed: false }).length, 1);
});

check('L7-06 : choix libre et « suivant » dans l’ordre du fichier', () => {
  const sheets = [
    { wordId: 'a', titre: 'A' }, { wordId: 'b', titre: 'B' }, { wordId: 'c', titre: 'C' },
  ];
  assert.equal(pickSheet(sheets, 'b').wordId, 'b');
  assert.equal(pickSheet(sheets, 'inconnu').wordId, 'a');
  assert.equal(nextSheet(sheets, 'b').wordId, 'c');
  assert.equal(nextSheet(sheets, 'c').wordId, 'a');
  assert.equal(nextSheet(sheets, 'inconnu').wordId, 'a');
  assert.equal(nextSheet([], 'a'), null);
});

check('la semaine du compteur commence le lundi et s’arrête aujourd’hui', () => {
  assert.deepEqual(weekBounds(new Date(2026, 11, 2)), { startDay: '2026-11-30', endDay: '2026-12-02' });
  assert.deepEqual(weekBounds(new Date(2026, 10, 30)), { startDay: '2026-11-30', endDay: '2026-11-30' });
  assert.deepEqual(weekBounds(new Date(2026, 11, 6)), { startDay: '2026-11-30', endDay: '2026-12-06' }, 'le dimanche finit la semaine');
  assert.deepEqual(weekBounds(new Date(2027, 0, 1)), { startDay: '2026-12-28', endDay: '2027-01-01' }, 'semaine à cheval sur deux années');
});

check('L7-05 : le compteur lit le journal, pour le mot et la semaine seulement', () => {
  const entries = [
    { day: '2026-11-30', source: 'modele', wordIds: ['c-base-encore'] },
    { day: '2026-12-01', source: 'modele', wordIds: ['c-base-encore', 'c-base-oui'] },
    { day: '2026-12-02', source: 'enfant', wordIds: ['c-base-encore'] },
    { day: '2026-11-29', source: 'modele', wordIds: ['c-base-encore'] },
    { day: '2026-12-02', source: 'enfant', wordIds: ['c-base-oui'] },
  ];
  const counts = countWeek(entries, 'c-base-encore', { startDay: '2026-11-30', endDay: '2026-12-02' });
  assert.deepEqual(counts, { shown: 2, said: 1 });
  assert.equal(weekSummary(counts), 'Montré 2 fois, dit seul 1 fois.');
  assert.equal(weekSummary({ shown: 12, said: 3 }), 'Montré 12 fois, dit seul 3 fois.');
  assert.equal(weekSummary(), 'Montré 0 fois, dit seul 0 fois.');
});

check('L7-08 / LClin-15 : quatre questions, citation complète et lien vérifiable, aucun mot interdit', () => {
  assert.equal(QUESTIONS.length, 4);
  for (const item of QUESTIONS) {
    assert.ok(item.question && item.answer && item.source);
    assert.equal(item.relecteur, '');
    assert.ok(item.answer.length <= 300, `réponse trop longue : ${item.answer.length} caractères`);
    assert.equal(FORBIDDEN.test(`${item.question} ${item.answer} ${item.source}`), false);
  }
  assert.match(QUESTIONS[0].source, /^Schlosser RW, Wendt O\./);
  assert.match(QUESTIONS[0].source, /2008/);
  assert.match(QUESTIONS[0].source, /systematic review/);
  assert.equal(QUESTIONS[0].sourceUrl, 'https://pubmed.ncbi.nlm.nih.gov/18663100/');
  assert.match(QUESTIONS[1].source, /^Drysdale H, van der Meer L, Kagohara D\./);
  assert.match(QUESTIONS[1].source, /2015/);
  assert.match(QUESTIONS[1].source, /Systematic Review/);
  assert.equal(QUESTIONS[1].sourceUrl, 'https://doi.org/10.1007/s40489-014-0032-7');
  assert.match(QUESTIONS[2].answer, /10 minutes/);
  assert.match(QUESTIONS[2].answer, /pas une preuve/);
  assert.equal(QUESTIONS[2].sourceUrl, '', 'pas de lien pour un repère pratique');
  assert.equal(QUESTIONS[3].sourceUrl, '', 'pas de lien pour un conseil d’équipe');
});

check('L7-09 : la vidéo de jeu est contrôlée avant d’être gardée', () => {
  assert.equal(videoProblemForWeek(null), 'Choisissez ou filmez une vidéo.');
  assert.match(videoProblemForWeek({ type: 'text/plain', size: 10 }), /pas une vidéo/);
  assert.match(videoProblemForWeek({ type: 'video/mp4', size: 0 }), /Vidéo vide/);
  assert.match(videoProblemForWeek({ type: 'video/mp4', size: MAX_WEEK_VIDEO_BYTES + 1 }), /5 minutes/);
  assert.equal(videoProblemForWeek({ type: 'video/mp4', size: 1000 }), '');
});

check('L7-07 / L7-09 : aucun rappel serveur, vidéo et réglages hors sauvegarde', () => {
  assert.equal(WEEK_VIDEO_KEY, 'wordOfWeekVideo');
  assert.equal(SHOW_UNREVIEWED_KEY, 'showUnreviewedContent');
  const exported = settingsSource.match(/const EXPORTED_SETTINGS = \[([\s\S]*?)\];/);
  assert.ok(exported, 'EXPORTED_SETTINGS introuvable dans modules/donnees-famille.js');
  assert.equal(exported[1].includes(WEEK_VIDEO_KEY), false, 'la vidéo de la semaine ne doit pas être sauvegardée');
  assert.equal(exported[1].includes(SHOW_UNREVIEWED_KEY), false, 'le réglage de relecture ne doit pas être sauvegardé');
  for (const source of [moduleSource, screenSource]) assert.doesNotMatch(source, /\bnew Notification\b|requestPermission\s*\(/);
});

check('le contenu est lu sur place, jamais sur un autre site', () => {
  assert.match(CONTENT_URL, /^\.\/contenu\/mot-semaine\.json$/);
});

console.log(`\n${checks} vérifications — test-word-of-week.mjs`);
