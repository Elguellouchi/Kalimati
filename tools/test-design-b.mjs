// Lot design B — accueil, première ouverture et reprise après abandon.
// Contrôles statiques (source réelle) + fonction pure de reprise du brouillon.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ONBOARDING_DRAFT_KEY, ONBOARDING_DRAFT_DAYS, sanitizeOnboardingDraft } from '../modules/onboarding-draft.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const has = (rel, pattern, message) => assert.match(read(rel), pattern, message);

// --- 1. La reprise ne fait jamais confiance au contenu enregistré ------------------
const IDS = ['a', 'b', 'c', 'd', 'e', 'f'];
const NOW = 1_800_000_000_000;
assert.equal(sanitizeOnboardingDraft(null, IDS, NOW), null, 'un brouillon absent reste absent');
assert.equal(sanitizeOnboardingDraft('texte', IDS, NOW), null, 'un brouillon non objet est ignoré');
assert.equal(sanitizeOnboardingDraft({ lang: 'fr', selection: ['a'], step: 2, at: NOW - (ONBOARDING_DRAFT_DAYS + 1) * 86400000 }, IDS, NOW), null,
  'un brouillon trop ancien est ignoré');
assert.equal(sanitizeOnboardingDraft({ lang: 'fr', selection: ['a'], step: 2, at: NOW + 3600000 }, IDS, NOW), null,
  'un brouillon daté dans le futur est ignoré');
const clean = sanitizeOnboardingDraft({ lang: 'dr', selection: ['a', 'zz', 'a', 'b', 'c', 'd'], step: 3, at: NOW }, IDS, NOW);
assert.deepEqual(clean, { lang: 'dr', selection: ['a', 'b', 'c'], step: 3 }, 'langue valide, doublons retirés, 3 mots maximum');
const step3Empty = sanitizeOnboardingDraft({ lang: 'ar', selection: ['zz'], step: 3, at: NOW }, IDS, NOW);
assert.equal(step3Empty.step, 2, 'l’étape 3 sans mot revient à l’étape 2');
assert.equal(step3Empty.lang, 'ar', 'la langue arabe est conservée');
const step2Empty = sanitizeOnboardingDraft({ lang: 'xx', selection: [], step: 2, at: NOW }, IDS, NOW);
assert.deepEqual(step2Empty, { lang: 'fr', selection: [], step: 2 }, 'langue inconnue → français, étape 2 conservée');
assert.equal(sanitizeOnboardingDraft({ lang: 'fr', selection: ['a'], step: 9, at: NOW }, IDS, NOW).step, 1, 'étape inconnue → étape 1');

// --- 2. L'encart de première ouverture est hors du flux enfant ---------------------
const home = read('modules/views-home.js');
const encartAt = home.indexOf('app.onboardingCallout?.()');
assert.ok(encartAt >= 0 && encartAt < home.indexOf("class: 'home-grid'"),
  'l’encart de première ouverture doit précéder la grille enfant');
has('modules/onboarding.js', /onboarding-callout--first-run/, 'l’encart doit avoir sa classe de première ouverture');
has('modules/onboarding.js', /onboarding-restore/, 'l’encart doit proposer « J’ai déjà une sauvegarde »');
has('modules/onboarding.js', /onboarding-later/, 'l’encart doit pouvoir être mis de côté');
has('modules/views-home.js', /parent-mode-banner/, 'le mode parent doit avoir son bandeau');
has('modules/views-home.js', /adult-door/, 'une seule porte adulte doit exister');
has('modules/views-home.js', /'aria-pressed': String\(state\.parent\)/, 'la porte doit dire si le cadenas est ouvert');
has('modules/views-home.js', /state\.parent \? h\('button', \{ type: 'button', class: 'home-adult home-therapist'/, 'l’espace thérapeute reste accessible en mode parent');
// Lot 1 (1.h) : la phrase est faite par modules/etat-sauvegarde.js ; on lit ce que la porte dit vraiment, pas le texte du code.
const { phraseAccueil } = await import('../modules/etat-sauvegarde.js');
for (const [etat, texte] of [[{ etat: 'complete', days: 3, late: false }, /^Sauvegarde il y a 3 jours$/], [{ etat: 'complete', days: 1, late: false }, /^Sauvegarde il y a 1 jour$/], [{ etat: 'complete', days: 0, late: false }, /^Sauvegardé aujourd/], [{ etat: 'jamais', days: null, late: true }, /^Jamais sauvegardé/]]) {
  assert.match(phraseAccueil(etat), texte, 'la porte doit rappeler l’âge de la sauvegarde');
}
assert.match(home, /phraseAccueil\(etat\)/, 'la porte doit écrire cette phrase');

// --- 3. Onboarding : CTA lisible, wordId, reprise ----------------------------------
const onboarding = read('modules/onboarding.js');
has('modules/onboarding.js', /wordId: word\.id/, 'chaque carte créée garde le wordId du mot choisi');
has('modules/onboarding.js', /ONBOARDING_DRAFT_KEY/, 'le brouillon doit être enregistré');
has('modules/onboarding.js', /saveDraft\(\)/, 'chaque étape doit enregistrer le brouillon');
has('modules/onboarding.js', /sanitizeOnboardingDraft\(/, 'la reprise doit passer par la fonction sûre');
has('modules/onboarding.js', /data-step/, 'l’étape doit rester lisible pour les tests');
has('modules/onboarding.js', /onboarding-progress/, 'la progression doit être visible');
has('modules/onboarding.js', /onboardingLaterAt/, '« Plus tard » doit être mémorisé');
assert.equal(ONBOARDING_DRAFT_KEY, 'onboardingDraft');

const css = read('style.css');
has('style.css', /\.onboarding-start \{[^}]*min-height: 54px/, 'le bouton principal doit faire 54 px de haut');
has('style.css', /\.onboarding-start \{[^}]*font-weight: 800/, 'le bouton principal doit être en gras');
has('style.css', /\.onboarding-progress/, 'la barre de progression doit être stylée');
has('style.css', /\.parent-mode-banner/, 'le bandeau parent doit être stylé');
has('style.css', /\.home-adult\.adult-door/, 'la porte adulte doit être stylée');
has('style.css', /data-theme="contraste"[^\n]*\.onboarding-callout/, 'le contraste doit être prévu pour l’encart');
has('style.css', /data-theme="contraste"[^\n]*\.parent-mode-banner/, 'le contraste doit être prévu pour le bandeau');

// --- 4. Hors ligne : le nouveau module est précaché --------------------------------
has('sw.js', /\.\/modules\/onboarding-draft\.js/, 'onboarding-draft.js doit entrer dans le précache');
has('package.json', /test-design-b\.mjs/, 'le test du lot B doit entrer dans npm test');

// --- 5. Aucun rouge ajouté (le lot A garde son audit) ------------------------------
const added = `${home}\n${onboarding}\n${css}`;
const reds = added.match(/#(?:FF0000|F00|E53935|D32F2F|C62828|B71C1C|EF4444|DC2626)\b/gi) || [];
assert.deepEqual(reds, [], 'aucun rouge pur ne doit être ajouté');

console.log('✅ Lot design B : première ouverture, porte adulte unique, reprise et CTA vérifiés.');
