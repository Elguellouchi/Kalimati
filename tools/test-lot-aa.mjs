// Lot AA (v10.95) — tests sans navigateur : cabinet, plan préparé, rôle psychologue, porte Ateliers, graphiques et onglet Résumé 60 s.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readSource } from './app-source.mjs';
import {
  DRAFTS_KEY, MAX_DRAFTS, normalizeDrafts, draftFor, setDraft, removeDraft, listsForPlan,
} from '../modules/plan-draft.js';
import { PRO_ROLES, cleanProRole } from '../modules/pro-auth.js';
import { withSvgNamespace } from '../modules/util.js';
import { miniChartSvg } from '../modules/brief-view.js';
import { weekKeyOfDay } from '../modules/brief-data.js';
import { briefT } from '../modules/brief-i18n.js';
import { CLINIC_FR, clinicT } from '../modules/clinic-i18n.js';
import { CLINIC_DR } from '../modules/clinic-i18n-dr.js';
import { CLINIC_DRA } from '../modules/clinic-i18n-dr-ar.js';
import { CLINIC_AR } from '../modules/clinic-i18n-ar.js';
import { isExportedKey } from '../modules/donnees-famille.js';
import { APP_VERSION, CACHE_VERSION, TRIAL_CACHE_VERSION } from '../modules/version.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readSource(rel);
const raw = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const lines = (rel) => {
  const text = raw(rel);
  return text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
};
let passed = 0;
const ok = (label) => { passed += 1; console.log(`✅ ${label}`); };

// Mots que l'application ne doit jamais écrire (assemblés pour ne pas les citer en clair).
const FORBIDDEN = ['pati' + 'ents?', 'dia' + 'gnostic', 'dép' + 'istage', 'soi' + 'gne', 'soi' + 'ns? thérapeutiques?',
  'thé' + 'rapie', 'traite' + 'ment', 'prescri' + 're', 'dose', 'obser' + 'vance', 'régres' + 'sion',
  'score de gravit' + 'é', 'valid' + 'é médicalement', 'prouv' + 'é', 'é' + 'chec', 'cri' + 'se'];
const banned = (text, where) => {
  for (const word of FORBIDDEN) {
    // Pas « \b » : devant une lettre accentuée il ne marche pas, et « échec » n'était jamais trouvé.
    assert.equal(new RegExp(`(?<![\\p{L}\\p{N}])${word}`, 'iu').test(text), false, `${where} : mot interdit « ${word} »`);
  }
};

assert.throws(() => banned('Un ' + 'é' + 'chec.', 'essai'), /mot interdit/, 'le contrôle voit aussi un mot qui commence par un accent');

// 1. Brouillons de plan : données pures, bornées, aucun texte libre.
assert.equal(DRAFTS_KEY, 'cabinetPlanDrafts');
assert.equal(MAX_DRAFTS, 300);
assert.deepEqual(normalizeDrafts(null), {});
assert.deepEqual(normalizeDrafts({ 'KALI-7Q4M': { focus: [{ goalId: 'A.1', freq: '1_jour', place: 'maison', updatedAt: 2, texte: 'secret' }], pinned: [{ tipId: 'montrer', updatedAt: 2 }], note: 'libre', updatedAt: 5 } }),
  { 'KALI-7Q4M': { focus: [{ goalId: 'A.1', freq: '1_jour', place: 'maison', since: null, updatedAt: 2 }], pinned: [{ tipId: 'montrer', since: null, updatedAt: 2 }], updatedAt: 5 } });
assert.deepEqual(normalizeDrafts({ 'KALI-A1AA': { focus: [{ goalId: 'A.1', freq: '1_jour', place: 'maison' }] } }), {}, 'code invalide écarté');
assert.deepEqual(normalizeDrafts({ 'KALI-7Q4M': { focus: [{ goalId: 'ZZZ', freq: '1_jour', place: 'maison' }] } }),
  { 'KALI-7Q4M': { focus: [], pinned: [], updatedAt: 0 } }, 'objectif inconnu écarté');
assert.deepEqual(normalizeDrafts({ 'KALI-7Q4M': { focus: [], pinned: [{ tipId: 'inconnue' }] } }),
  { 'KALI-7Q4M': { focus: [], pinned: [], updatedAt: 0 } }, 'fiche inconnue écartée');
const fourGoals = ['A.1', 'B.1', 'C.1', 'D.1'].map((goalId, i) => ({ goalId, freq: '1_jour', place: 'maison', updatedAt: i + 1 }));
assert.equal(normalizeDrafts({ 'KALI-7Q4M': { focus: fourGoals } })['KALI-7Q4M'].focus.length, 3, '3 objectifs au plus');
const fourTips = ['montrer', 'attendre', 'feliciter', 'ajouter_mot'].map((tipId, i) => ({ tipId, updatedAt: i + 1 }));
assert.equal(normalizeDrafts({ 'KALI-7Q4M': { pinned: fourTips } })['KALI-7Q4M'].pinned.length, 3, '3 fiches au plus');
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codeOf = (n) => 'KALI-' + [3, 2, 1, 0].map((shift) => alphabet[Math.floor(n / (32 ** shift)) % 32]).join('');
let many = {};
for (let i = 0; i < 301; i += 1) {
  many[codeOf(i)] = { focus: [], pinned: [], updatedAt: i + 1 };
}
const keptMany = normalizeDrafts(many);
assert.equal(Object.keys(keptMany).length, 300, '300 brouillons au plus');
assert.equal(keptMany[codeOf(0)], undefined, 'le plus ancien brouillon est retiré');
assert.equal(keptMany[codeOf(300)].updatedAt, 301, 'le plus récent est gardé');
assert.deepEqual(setDraft({}, 'kali-7q4m', { focus: [], pinned: [] }, 1), {}, 'code en minuscules refusé');
const draft = setDraft({}, 'KALI-7Q4M', { focus: [{ goalId: 'A.1', freq: '1_jour', place: 'maison', updatedAt: 1234 }], pinned: [{ tipId: 'montrer', updatedAt: 1234 }] }, 1234);
assert.deepEqual(Object.keys(draft), ['KALI-7Q4M']);
assert.deepEqual(draftFor(draft, 'KALI-7Q4M').pinned, [{ tipId: 'montrer', since: null, updatedAt: 1234 }]);
assert.equal(draftFor(draft, 'KALI-ZZZZ'), null);
assert.deepEqual(removeDraft(draft, 'KALI-7Q4M'), {});
assert.deepEqual(setDraft({}, 'mauvais', { focus: [], pinned: [] }, 1), {}, 'code impossible refusé');
assert.deepEqual(listsForPlan(draftFor(draft, 'KALI-7Q4M'), { focus: [{ goalId: 'B.1', freq: '3_jour', place: 'ecole' }], pinned: ['attendre'] }).source, 'draft');
assert.equal(listsForPlan(null, { focus: [{ goalId: 'B.1', freq: '3_jour', place: 'ecole', updatedAt: 2 }], pinned: ['attendre'] }).source, 'fiche');
const fromFiche = listsForPlan(null, { focus: [{ goalId: 'B.1', freq: '3_jour', place: 'ecole', updatedAt: 2 }], pinned: ['attendre'] });
assert.deepEqual(fromFiche.focus.map((x) => x.goalId), ['B.1']);
assert.deepEqual(fromFiche.pinned.map((x) => x.tipId), ['attendre']);
assert.equal(listsForPlan(null, null).source, 'none');
assert.ok(!briefT('planSave', 'fr').includes('planSave'));
ok('L AA-03/L AA-04 — brouillons de plan : bornes, nettoyage, code, reprise fiche ou brouillon, aucun texte libre');

// 2. Brouillons gardés uniquement sur le téléphone du professionnel (ni sauvegarde, ni cloud).
const appSource = read('app.js');
assert.equal(appSource.includes('cabinetPlanDrafts'), false, 'brouillons hors sauvegarde simple');
const cloudSource = read('modules/cloud-sync.js');
assert.equal(cloudSource.includes('cabinetPlanDrafts'), false, 'brouillons hors synchro cloud');
assert.equal(read('backup.js').includes('cabinetPlanDrafts'), false, 'brouillons hors sauvegarde JSON');
assert.equal(isExportedKey(DRAFTS_KEY), false, 'brouillons absents de la liste des réglages sauvegardés');
ok('L AA-05 — les brouillons de plan restent locaux, jamais dans la sauvegarde ni la synchro');

// 3. Panneau de préparation : squelettes, listes fermées, sauvegarde explicite, oubli à la suppression.
const picker = read('modules/cabinet-plan-picker.js');
assert.match(picker, /export function planPanel/);
assert.match(picker, /export async function forgetPlanDraft/);
assert.match(picker, /await db\.getSetting\(DRAFTS_KEY\)/);
assert.match(picker, /await db\.updateSetting\(DRAFTS_KEY, \(kept\) => setDraft\(kept, code, /, 'garder un plan relit la liste au moment d’écrire : les autres dossiers ne sont pas effacés');
assert.match(picker, /await db\.updateSetting\(DRAFTS_KEY, \(kept\) => \(draftFor\(normalizeDrafts\(kept\), code\) \? removeDraft\(kept, code\) : undefined\)\)/, 'dossier supprimé : son plan est oublié');
assert.match(picker, /skeleton\(2, t\('planPrepare'\)\)/);
assert.match(picker, /sendPlanButton\(\{/);
assert.match(picker, /getLists: \(\) => \(loaded \? \{ focus: state\.focus, pinned: state\.pinned, par: espaceOuvert\(\), pro: state\.pro\[espaceOuvert\(\)\] \} : null\)/);
assert.match(picker, /'data-lotaa': 'plan-toggle'/);
assert.match(picker, /'data-lotaa': 'plan-save'/);
assert.match(picker, /'data-lotaa': 'plan-goal-add'/);
assert.match(picker, /'data-lotaa': 'plan-tip-toggle'/);
assert.match(picker, /'data-lotaa': 'plan-all-goals'/);
assert.match(picker, /MAX_FOCUS/);
assert.match(picker, /MAX_PINNED/);
assert.match(picker, /plan_draft_read_failed/);
assert.match(picker, /plan_draft_save_failed/);
assert.equal(/h\('input'|h\('textarea'|contenteditable/.test(picker), false, 'aucun champ de texte libre');
assert.equal(/\bfetch\s*\(|XMLHttpRequest|sendBeacon/.test(picker), false, 'aucune requête réseau');
banned(picker, 'cabinet-plan-picker.js');
banned(raw('modules/plan-draft.js'), 'plan-draft.js');
banned(raw('modules/cabinet-hub-actions.js'), 'cabinet-hub-actions.js');
banned(raw('css/lot-aa-plan.css'), 'lot-aa-plan.css');
const hubActions = read('modules/cabinet-hub-actions.js');
for (const token of ['hubActionsRow', "'hub-import'", "'hub-avs'", "'hub-bilan'", 'hubImport', 'hubAvs', 'hubBilan', 'onImport', 'onAvs', 'onBilan']) {
  assert.ok(hubActions.includes(token), `cabinet-hub-actions : ${token}`);
}
const cabinet = read('modules/cabinet.js');
assert.match(cabinet, /hubActionsRow\(\{ lang: langueDeLaPage\(\), onImport: \(\) => go\(\{ name: 'import' \}\), onAvs: \(\) => go\(\{ name: 'avs' \}\), onBilan: \(\) => printReport\(patients\) \}\)/);
assert.match(cabinet, /planPanel\(\{ code: record\.code, latest, langue, lang: langueDeLaPage\(\) \}\)/); // 11.11 : la langue de la famille décide des sons proposés
assert.match(cabinet, /'data-lotaa': 'fiche-import'/);
assert.match(cabinet, /go\(\{ name: 'import', code: record\.code \}\)/);
assert.match(cabinet, /await forgetPlanDraft\(record\.code\)/);
assert.match(cabinet, /import \{ planPanel, forgetPlanDraft \} from '\.\/cabinet-plan-picker\.js'/);
assert.match(read('modules/cabinet-plan.js'), /function sendPlanButton\(\{ code, latest = null, lang = 'fr', onStatus = null, getLists = null \}/);
ok('L AA-01/L AA-02 — accueil du cabinet : import, AVS, bilan collectif et nouvelle fiche depuis la séance');

// 4. Plus de mot « patient » affiché dans le cabinet ; textes remplacés par « enfant » ou « dossier ».
for (const oldText of ['Patient ${patients.length + 1}', 'Créer le patient', 'Nouveau patient', 'Patient retiré du cabinet',
  'Fiche patient', 'Aucun patient dans le cabinet', 'patient(s)', 'Surnom local du patient', 'reconnaître le patient',
  "Ce patient n’est pas lié"]) {
  assert.equal(cabinet.includes(oldText), false, `cabinet : ancien texte « ${oldText} » retiré`);
}
for (const newText of ['Surnom local de l’enfant', 'Dossier créé.', 'Créer le dossier', 'Nouveau dossier',
  'Nouvelle fiche reçue', 'Dossier retiré du cabinet', 'Fiche de suivi', 'Aucun dossier dans le cabinet',
  // Lot AL (A07-17) : le numéro suit le plus grand numéro déjà donné ; compter les dossiers redonnait un numéro déjà pris.
  'Enfant ${nextChildNumber(patients)}', 'dossier(s) · moyenne d’autonomie', "reconnaître l’enfant"]) {
  assert.ok(cabinet.includes(newText), `cabinet : nouveau texte « ${newText} »`);
}
const proCabinet = read('modules/pro-cabinet.js');
assert.ok(proCabinet.includes('Cet enfant n’est pas lié à un dossier pro de ce compte.'));
assert.equal(proCabinet.includes('Ce patient n’est pas lié'), false);
const proBackend = read('modules/pro-backend.js');
assert.equal(proBackend.includes('un de vos patients'), false, 'pro-backend : message 409 sans « patients »');
assert.equal(proBackend.includes('label: `Patient ${'), false, 'pro-backend : libellé automatique sans « Patient »');
// Lot AL (A05-29) : le numéro ne vient plus du nombre de dossiers (trois « Enfant 3 » d'affilée) mais du prochain numéro libre.
assert.ok(proBackend.includes('label: `Enfant ${nextChildNumber('), 'pro-backend : libellé automatique « Enfant », numéro jamais répété');
assert.ok(proBackend.includes('PLACEHOLDER_LABEL_RE = /^(?:Patient|Enfant)') && proBackend.includes('+$/;'), 'pro-backend : anciens et nouveaux libellés reconnus');
const viewsHome = raw('modules/views-home.js');
const viewsHomeCode = viewsHome.split('\n').filter((line) => !line.trimStart().startsWith('//')).join('\n');
assert.equal(/patient/i.test(viewsHomeCode), false, 'views-home : plus aucun texte ni code avec le mot retiré');
assert.ok(viewsHome.includes("'Espace thérapeute · cabinet de plusieurs enfants'"), 'views-home : bouton du cabinet en mots simples');
ok('L AA-12 — le mot « patient » n’est plus affiché dans le cabinet ni dans les droits du dossier');

// 5. Rôle psychologue : liste fermée côté client, jamais admin.
assert.deepEqual(PRO_ROLES, ['orthophoniste', 'pedopsychiatre', 'psychologue']);
assert.equal(cleanProRole('psychologue'), 'psychologue');
assert.equal(cleanProRole(' Psychologue '), 'psychologue');
assert.equal(cleanProRole('pedopsychiatre'), 'pedopsychiatre');
assert.equal(cleanProRole('admin'), 'orthophoniste');
assert.equal(cleanProRole('inconnu'), 'orthophoniste');
assert.equal(cleanProRole(''), 'orthophoniste');
const auth = read('modules/pro-auth.js');
assert.match(auth, /const role = cleanProRole\(profile\.role\)/);
assert.match(auth, /data: \{\s*role,\s*rpps,/);
assert.match(auth, /role === 'psychologue' \? 'Psychologue' : ''/);
assert.match(proCabinet, /h\('option', \{ value: 'psychologue' \}, 'Psychologue'\)/);
assert.match(proCabinet, /ADELI/);
assert.ok(proCabinet.includes('Espace Pro Cloud (orthophonistes, pédopsychiatres, psychologues)'));
ok('L AA-07/L AA-08 — Espace Pro : rôle Psychologue accepté, numéro ADELI/RPPS/INPE/ordre, admin refusé');

// 6. SQL écrit, jamais lancé : seul le rôle psychologue s'ajoute.
const sqlPath = 'supabase/migrations/20261220090000_lot_aa_role_psychologue.sql';
const sql = raw(sqlPath);
assert.ok(fs.existsSync(path.join(ROOT, sqlPath)));
assert.ok(sql.includes("check (role in ('orthophoniste', 'pedopsychiatre', 'psychologue', 'admin'))"), 'contrainte avec psychologue');
assert.ok(sql.includes("if v_role not in ('orthophoniste', 'pedopsychiatre', 'psychologue') then"), 'trigger avec psychologue');
assert.ok(sql.includes("if v_role = 'admin' then") && sql.includes("v_role := 'orthophoniste';"), 'admin refusé');
assert.equal(sql.includes("v_role := 'admin'"), false, 'aucune élévation admin');
for (const anchor of ["'rpps_invalide'", "errcode = '23514'", "'^[0-9]{8,20}$'", 'on conflict (id) do nothing', 'security definer', 'set search_path = public']) {
  assert.ok(sql.includes(anchor), `SQL : ${anchor}`);
}
assert.equal(/\b(drop\s+table|truncate|delete\s+from|insert\s+into\s+auth|grant\s+|revoke\s+)/i.test(sql), false, 'aucune action destructive ou de droits');
assert.ok(/JAMAIS lancé par l'agent/i.test(sql), 'en-tête : jamais lancé par l’agent');
assert.ok(sql.includes('kalimati_pro_accounts_role_check'));
const originalSql = raw('supabase/migrations/20261205090000_lot_pro_backend.sql');
for (const anchor of ['v_app_signup boolean := (v_meta ? \'role\') or (v_meta ? \'rpps\');', 'v_specialty text :=', 'v_rpps text :=', 'values (new.id, v_role, v_specialty, v_rpps, \'pending\')']) {
  assert.ok(originalSql.includes(anchor) && sql.includes(anchor), `trigger recopié à l’identique : ${anchor.slice(0, 30)}`);
}
ok('L AA-09 — migration SQL psychologue écrite, recopiée du trigger, aucune donnée supprimée, jamais exécutée');

// 7. Porte « Ateliers guidés » : phrase exacte dans les quatre écritures, renvoi vers Jeux › Ateliers.
assert.equal(CLINIC_FR.clinicMoreInGames, 'Le miroir, les aimants syllabes et l’écriture sont dans {jeux} › {ateliers}.');
for (const [name, table] of [['dr', CLINIC_DR], ['dr-ar', CLINIC_DRA], ['ar', CLINIC_AR]]) {
  const value = table.clinicMoreInGames;
  assert.ok(typeof value === 'string' && value.includes('{jeux} › {ateliers}'), `${name} : variables des deux portes`);
  if (name === 'dr') assert.ok(value.includes('L-mraya'), 'dr : miroir traduit en latin');
  else assert.ok(value.includes('المراية') || value.includes('المرآة'), `${name} : miroir traduit`);
  banned(value, `clinic-i18n-${name}.js`);
}
assert.ok(CLINIC_DR.clinicMoreInGames.includes('L-mraya') && CLINIC_DR.clinicMoreInGames.includes('l-ktaba'));
assert.equal(/[\u0600-\u06FF]/.test(CLINIC_DR.clinicMoreInGames), false, 'darija latine sans lettres arabes');
assert.ok(/[\u0600-\u06FF]/.test(CLINIC_DRA.clinicMoreInGames));
assert.ok(/[\u0600-\u06FF]/.test(CLINIC_AR.clinicMoreInGames));
assert.equal(clinicT('clinicMoreInGames', 'fr'), 'Le miroir, les aimants syllabes et l’écriture sont dans Jeux › Ateliers.');
for (const lang of ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh', 'ar']) {
  const out = clinicT('clinicMoreInGames', lang);
  assert.equal(out.includes('{jeux}') || out.includes('{ateliers}'), false, `${lang} : variables remplacées`);
  assert.notEqual(out, CLINIC_FR.clinicMoreInGames, `${lang} : traduit`);
  banned(out, `clinicMoreInGames.${lang}`);
}
const clinique = read('modules/clinique.js');
assert.match(clinique, /T\('clinicMoreInGames'\)/);
assert.match(clinique, /class: 'note clinic-more-games'/);
const profileData = raw('modules/profile-data.js');
const notes = [...profileData.matchAll(/destNote_ateliers: '([^']*)'/g)].map((m) => m[1]);
assert.equal(notes.length, 3, 'trois variantes de la note de porte');
assert.ok(notes[0].includes('Séance du jour') && notes[0].includes('cartes d’urgence'));
assert.ok(notes[1].includes('حصة اليوم') && notes[1].includes('بطاقات الاستعجال'));
assert.ok(notes[2].includes('حصة اليوم') && notes[2].includes('بطاقات الطوارئ'));
for (const note of notes) assert.equal(/miroir/i.test(note), false, 'la note ne promet plus le miroir dans les Ateliers');
ok('L AA-06/L AA-10/L AA-11 — note de la porte Ateliers guidés corrigée en fr, darija (2 écritures) et arabe');

// 8. Textes du Lot AA : 4 variantes, variables conservées, mots interdits absents.
const briefI18n = raw('modules/brief-i18n.js');
const newKeys = ['hubImport', 'hubAvs', 'hubBilan', 'ficheImport', 'planPrepare', 'planFromFiche', 'planFromDraft', 'planAllGoals', 'planSave', 'planSaved'];
for (const key of newKeys) {
  const row = new RegExp(`^\\s*${key}: t\\('[^']*', '[^']*', '[^']*', '[^']*'\\),?$`, 'm').exec(briefI18n);
  assert.ok(row, `brief-i18n : ${key} avec 4 variantes`);
  if (key === 'planFromDraft') {
    assert.equal((row[0].match(/\{day\}/g) || []).length, 4, 'planFromDraft : {day} dans les 4 variantes');
    assert.ok(briefT(key, 'fr', 'latin', { day: '2026-12-19' }).includes('2026-12-19'));
    assert.ok(briefT(key, 'dr', 'latin', { day: '2026-12-19' }).includes('2026-12-19'));
    assert.ok(briefT(key, 'dr', 'arabe', { day: '2026-12-19' }).includes('2026-12-19'));
    assert.ok(briefT(key, 'ar', 'arabe', { day: '2026-12-19' }).includes('2026-12-19'));
    assert.equal(briefT(key, 'dr', 'latin', { day: 'x' }).includes('{day}'), false);
  }
  banned(row[0], key);
}
assert.equal(briefI18n.includes('patientImport'), false, 'clé renommée sans le mot interdit');
assert.equal(/بّا/.test(briefI18n), false, 'darija arabe : jamais « بّا »');
assert.ok(briefI18n.includes("'Dakhkhlou wer9a dyal Kalimati'") && briefI18n.includes('دخّلو ورقة ديال كلماتي'), 'darija latine : « Dakhkhlou » aligné sur « دخّلو »'); // 11.07 (réponse 28) : l'adulte, forme neutre
assert.ok(briefI18n.includes("'L-khitta tsajjlat f {day}.'") && briefI18n.includes('الخطة تسجّلات ف {day}.'), 'darija : plan gardé avec le jour, même sens dans les deux écritures');
assert.ok(briefI18n.includes("'Sajjlou had l-khitta'") && briefI18n.includes('سجّلو هاد الخطة'), 'darija : garder le plan, même sens dans les deux écritures');
assert.ok(briefI18n.includes("'L-khitta tsajjlat f had t-tilifoun.'") && briefI18n.includes('الخطة تسجّلات فهاد التيليفون.'), 'darija : plan gardé sur ce téléphone, même sens dans les deux écritures');
assert.equal(/tkhebbat|Khebbi had/i.test(briefI18n), false, 'darija : plus de « cacher » pour garder un plan');
ok('L AA-13 — dix nouveaux textes fr / darija latine / darija arabe / arabe complets, sans mot interdit');

// 9. Graphiques du résumé : xmlns sur le SVG, barres réelles, repères datés.
const sample = miniChartSvg({ values: [1, 0, 3, null, 7, 2, 5, 4], max: 7, weekKeys: [], marks: [], label: 'Test', kind: 'regularity' });
assert.ok(sample.startsWith('<svg xmlns="http://www.w3.org/2000/svg" '), 'xmlns présent dès la balise ouvrante');
// Lot AL (A17-13) : un zéro connu se dessine (trait bas) ; seule une semaine sans donnée reste vide.
assert.equal((sample.match(/<rect /g) || []).length, 7, '7 barres pour 8 semaines dont 1 zéro (trait bas) et 1 vide');
assert.equal((sample.match(/height="1\.5"/g) || []).length, 1, 'le zéro est un trait bas');
assert.ok(sample.includes('<line '), 'ligne de base');
assert.equal(sample.includes('<text'), false, 'aucun texte visible dans le graphique');
const markDay = '2026-12-19';
const withMark = miniChartSvg({ values: [1, 2, 3, 4, 5, 6, 7, 8], max: 7, weekKeys: [weekKeyOfDay(markDay)], marks: [{ day: markDay, label: 'École' }], label: 'Test', kind: 'regularity' });
assert.ok(withMark.includes('<title>') && withMark.includes(' : École</title>'), 'repère avec jour et libellé');
assert.equal(/&|<script/i.test(miniChartSvg({ values: [1], max: 1, weekKeys: [], marks: [], label: '<x> & "y"', kind: 'success' }).replace(/<[^>]+>/g, '').replace(/&amp;|&lt;|&gt;|&quot;|&#39;/g, '')), false, 'libellé échappé');
assert.ok(miniChartSvg({ values: [1], max: 1, weekKeys: [], marks: [], label: '<x> & "y"', kind: 'success' }).includes('aria-label="&lt;x&gt; &amp; &quot;y&quot;"'), 'libellé échappé, guillemets compris');
assert.ok(miniChartSvg({ values: [1], max: 1, weekKeys: [weekKeyOfDay(markDay)], marks: [{ day: markDay, label: '<b>' }], label: 'Test', kind: 'success' }).includes(' : &lt;b&gt;</title>'), 'libellé d’un repère échappé');
const noNs = '<svg class="x" viewBox="0 0 10 10"><rect width="1" height="1"/></svg>';
assert.equal(withSvgNamespace(noNs), '<svg xmlns="http://www.w3.org/2000/svg" class="x" viewBox="0 0 10 10"><rect width="1" height="1"/></svg>');
const withNs = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>';
assert.equal(withSvgNamespace(withNs), withNs, 'xmlns déjà présent : inchangé');
const decl = '<?xml version="1.0"?>\n<!-- note -->\n<svg viewBox="0 0 1 1"></svg>';
assert.ok(withSvgNamespace(decl).includes('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1">'));
assert.equal(withSvgNamespace('pas un svg'), 'pas un svg');
assert.equal(withSvgNamespace(''), '');
assert.equal(withSvgNamespace(null), '');
const util = read('modules/util.js');
assert.match(util, /export function withSvgNamespace/);
assert.match(util, /parseFromString\(withSvgNamespace\(markup\), 'image\/svg\+xml'\)/);
const briefView = read('modules/brief-view.js');
assert.match(briefView, /export function miniChartSvg/);
assert.match(briefView, /svgNode\(miniChartSvg\(/);
assert.equal(/<svg class="brief-mini-svg"/.test(briefView), false, 'plus de SVG sans xmlns');
const briefCss = read('css/lot-x-resume.css') + read('css/lot-aa-plan.css');
assert.equal(/\bred\b/i.test(briefCss), false, 'aucun rouge dans les styles du résumé et du plan');
assert.equal(/text-align:\s*(left|right)/.test(read('css/lot-aa-plan.css')), false, 'styles du plan sans gauche/droite en dur');
ok('L AA-15 — les 3 mini-graphiques ont un xmlns, des barres mesurables et des repères accessibles');

// 10. Onglet « Résumé 60 s » en premier et bloc placé avant les indicateurs.
const dashboard = read('modules/dashboard.js');
const targetsLine = /const targets = \[(.*?)\];/.exec(dashboard);
assert.ok(targetsLine, 'liste des onglets présente');
assert.ok(targetsLine[1].startsWith("['Résumé 60 s', 'pg-resume'], ['Vue d’ensemble', 'pg-overview']"), 'Résumé 60 s premier onglet, juste avant Vue d’ensemble');
assert.equal((dashboard.match(/safePart\('Résumé 60 s'/g) || []).length, 1, 'un seul bloc Résumé 60 s');
const overviewStart = dashboard.indexOf('const overview = h(');
const overviewEnd = dashboard.indexOf('const parts = [');
assert.ok(overviewStart > 0 && overviewEnd > overviewStart, 'aperçu trouvé dans dashboard.js');
const overview = dashboard.slice(overviewStart, overviewEnd);
assert.ok(overview.includes('progressTabs()') && overview.includes("safePart('Cette semaine'"), 'onglets et carte de la semaine présents');
assert.ok(overview.includes("safePart('Résumé 60 s'"), 'bloc Résumé 60 s dans l’aperçu');
assert.ok(overview.indexOf("safePart('Résumé 60 s'") < overview.indexOf("class: 'pg-kpis'"), '#pg-resume avant les indicateurs');
assert.ok(overview.indexOf("safePart('Résumé 60 s'") < overview.indexOf("safePart('Cette semaine'"), 'Résumé 60 s avant la carte de la semaine');
assert.ok(overview.indexOf('progressTabs()') < overview.indexOf("safePart('Résumé 60 s'"), 'Résumé 60 s juste après les onglets');
assert.match(read('modules/brief-view.js'), /id: 'pg-resume'/);
ok('L AA-16 — onglet « Résumé 60 s » en premier, bloc au-dessus des indicateurs');

// 11. Tailles, précache, version de l'application, ligne de commande des tests.
assert.ok(lines('modules/cabinet.js') <= 795, `cabinet.js ${lines('modules/cabinet.js')} lignes (≤ 795)`);
assert.ok(lines('modules/clinique.js') <= 777, `clinique.js ${lines('modules/clinique.js')} lignes (≤ 777)`);
assert.ok(lines('modules/dashboard.js') <= 786, 'dashboard.js ne grossit pas (≤ 786 lignes)'); // Lot AL (A16) : les réglages de voix sont dans dashboard-voix.js
for (const file of ['modules/plan-draft.js', 'modules/cabinet-plan-picker.js', 'modules/cabinet-hub-actions.js',
  'modules/cabinet.js', 'modules/clinique.js', 'modules/dashboard.js', 'modules/brief-view.js', 'modules/util.js']) {
  assert.ok(lines(file) < 800, `${file} sous 800 lignes (${lines(file)})`);
}
const sw = read('sw.js');
for (const file of ['./css/lot-aa-plan.css', './modules/cabinet-hub-actions.js', './modules/plan-draft.js', './modules/cabinet-plan-picker.js']) {
  assert.ok(sw.includes(`'${file}'`), `${file} dans le précache`);
}
assert.ok(read('index.html').includes('css/lot-aa-plan.css'), 'feuille de style du plan chargée');
assert.equal(APP_VERSION, 'v11.19');
assert.equal(CACHE_VERSION, 'kalimati-v11-19');
assert.equal(TRIAL_CACHE_VERSION, 'kalimati-essai-v11-19');
assert.match(sw, /const CACHE_VERSION = 'v11-19';/);
assert.equal(JSON.parse(raw('package.json')).version, '11.19');
const testCmd = JSON.parse(raw('package.json')).scripts.test;
assert.ok(testCmd.includes('node tools/test-lot-aa.mjs'));
assert.ok(testCmd.indexOf('tools/test-lot-aa.mjs') < testCmd.indexOf('audit-zero-red.mjs'));
assert.match(read('modules/pro-cabinet.js'), /proSignUp/);
ok('L AA-14 — tests branchés, fichiers précachés, version 11.19 alignée, tailles respectées');

console.log(`✅ Lot AA : ${passed} paquets de contrôles réussis.`);
