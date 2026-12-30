// Contrôles de l'espace Ateliers cliniques (v10.15) et des invariants MIND Institute :
// aucun réseau dans les ateliers, aucune donnée d'enfant, planning annulé/rétabli,
// cœur CAA renforcé (anti-tremblement, Explorer, recherche, questions, écho).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { readSource } from './app-source.mjs';

const read = (rel) => readSource(rel); // v10.42 : « app.js » = app.js + ses modules découpés
const has = (rel, pattern, message) => assert.match(read(rel), pattern, message);
const lacks = (rel, pattern, message) => assert.doesNotMatch(read(rel), pattern, message);

// --- 1. L'espace clinique est un vrai module, branché dans app.js et précaché --------
// (analyse statique : clinique.js utilise le DOM, il ne s'importe pas sous Node.)
has('modules/clinique.js', /export function clinicHome/, 'clinique.js doit exporter clinicHome');
has('modules/clinique.js', /export function closeClinic/, 'clinique.js doit exporter closeClinic');
// v10.69 : l'atelier est chargé à la demande (import dynamique) ; le branchement reste la preuve exigée.
has('app.js', /import\('\.\/modules\/clinique\.js'\)/, 'app.js doit brancher les Ateliers cliniques');
has('app.js', /closeClinicRef/, 'app.js doit fermer l’atelier à la sortie quand il est chargé');
has('app.js', /state\.space === 'clinique'/, 'app.js doit router l’espace clinique');
has('sw.js', /\.\/modules\/clinique\.js/, 'sw.js doit précacher clinique.js');
has('sw.js', /\.\/modules\/clinic-i18n-dr\.js/, 'sw.js doit précacher la darija des ateliers');

// --- 2. Aucun réseau et aucun texte personnel dans les ateliers --------------------
// Lot AL : le cahier de vie, les mots et le micro des ateliers vivent dans leurs propres fichiers : ils suivent la même règle.
// La liste se contrôle elle-même : un nouveau fichier d'atelier appelé par clinique.js doit y entrer.
const CLINIC_FILES = ['modules/clinique.js', 'modules/clinic-i18n.js', 'modules/clinic-i18n-dr.js', 'modules/clinic-brief.js', 'modules/clinic-mots.js', 'modules/cahier-de-vie.js', 'modules/capteurs.js'];
const ateliers = [...read('modules/clinique.js').matchAll(/from '\.\/((?:clinic|cahier|capteurs)[^']*)'/g)].map((m) => `modules/${m[1]}`);
assert.ok(ateliers.length >= 5, 'les fichiers appelés par clinique.js doivent être retrouvés');
for (const file of ateliers) assert.ok(CLINIC_FILES.includes(file), `${file} : fichier d’atelier à ajouter au contrôle sans réseau`);
for (const file of CLINIC_FILES) {
  lacks(file, /\bfetch\s*\(|fetchWithTimeout|net-fetch|XMLHttpRequest|sendBeacon|WebSocket|EventSource|\.supabase\.co|cloud-(?:sync|cohort)/, `${file} ne doit jamais appeler le réseau`);
}

// --- 3. Les 8 ateliers et le cahier de vie local ------------------------------------
for (const key of ['daily', 'verbs', 'stop', 'signs', 'life', 'pain', 'draw', 'urgent']) {
  has('modules/clinique.js', new RegExp(`${key}: \\(\\) =>`), `atelier manquant : ${key}`);
}
has('modules/clinique.js', /MATRICES/, 'les matrices Verbe + 3 compléments doivent exister');
// Lot AL (A07-27) : l'écoute passe par creerMicro (capteurs.js, qui appelle startListening de media.js) : un seul micro, toujours refermé.
has('modules/clinique.js', /creerMicro\(\)[\s\S]*micro\.ecouter\(/, 'la séance du jour doit écouter la voix localement');
has('modules/capteurs.js', /ecouteur = startListening/, 'le micro commun doit rester celui du téléphone, sans réseau');
has('db.js', /DB_VERSION = 13/, 'db.js doit être en version 13 (life_book + followups + plan moteur + journal + séances de mesure)');
has('db.js', /createObjectStore\('life_book'/, 'le store life_book doit être créé');
has('db.js', /export const putLifeBook =/, 'le cahier de vie doit pouvoir être écrit');
has('db.js', /export const getAllLifeBook =/, 'le cahier de vie doit pouvoir être relu');
lacks('db.js', /life_book[\s\S]{0,200}?sync/i, 'le cahier de vie ne doit jamais être synchronisé');
// La synchro ne vit pas dans db.js : ses propres fichiers ne doivent pas connaître le cahier de vie.
const SYNCHRO = fs.readdirSync(new URL('../modules/', import.meta.url)).filter((nom) => /^(?:cloud-|sync-|donnees-famille).*\.js$/.test(nom));
assert.ok(SYNCHRO.includes('cloud-sync.js') && SYNCHRO.includes('sync-fusion.js'), 'les fichiers de la synchro doivent être retrouvés');
for (const nom of SYNCHRO) lacks(`modules/${nom}`, /life_?book|cahier-de-vie/i, `modules/${nom} ne doit jamais envoyer le cahier de vie`);

// --- 4. Planning : étape annulée gardée, rétablie par le parent (pépite 31) ---------
has('modules/ex-schedule.js', /annulled: true/, 'ex-schedule doit marquer les étapes annulées');
has('modules/ex-schedule.js', /function restoreStep|const restoreStep/, 'ex-schedule doit pouvoir rétablir une étape');
has('modules/ex-schedule.js', /const active = steps\.filter\(\(s\) => !s\.annulled\)/, 'la progression doit ignorer les étapes annulées');
has('modules/section-i18n.js', /annulled:/, 'le libellé « Annulé » doit être traduit');
has('modules/section-i18n.js', /restoreStep:/, 'le libellé « Rétablir » doit être traduit');
has('style.css', /\.sched-row\.annulled/, 'le style de l’étape annulée doit exister');

// --- 5. Cœur CAA : pépite 21 (anti-tremblement) -------------------------------------
has('modules/aac-plus.js', /export const TREMOR_PX = 14/, 'seuil anti-tremblement de 14 px attendu');
has('modules/aac-plus.js', /_movedPx/, 'trackPress doit mesurer le glissement du doigt');
has('modules/aac-plus.js', /steadyHandEnabled/, 'le réglage anti-tremblement doit être exposé');
has('modules/tap-engine.js', /movedPx > TREMOR_PX/, 'le moteur tactile central doit ignorer une carte touchée après un glissement');
// app.js seul : talk-tools.js appelle aussi bindTap et cacherait un oubli sur les cartes du tableau.
assert.match(fs.readFileSync(new URL('../app.js', import.meta.url), 'utf8'), /return bindTap\(el, \(\) => onCardTap\(card, el\)/, 'les cartes du tableau passent par le moteur tactile central');
has('modules/aac-plus.js', /echoPracticeEnabled/, 'le mode écho doit être exposé');

// --- 6. Cœur CAA : pépites 11, 16, 17, 23, 29 --------------------------------------
has('app.js', /class: 'rail-help'/, 'les pastilles d’interruption (« Attends », « C’est une blague », « Oups ») doivent exister');
has('app.js', /ask-pills/, 'les questions de l’adulte doivent exister');
has('app.js', /clinic-search-input/, 'la recherche parent doit exister');
has('app.js', /flashSearch/, 'le chemin lumineux onglet → carte doit exister');
has('app.js', /toggleExplore/, 'l’Explorer 30 s doit exister');
has('app.js', /showEchoCue/, 'le mode écho « À toi ! » doit exister');
has('app.js', /button\.dataset\.cardId = card\.id/, 'les cartes doivent porter leur identifiant pour la recherche');
has('style.css', /\.echo-cue/, 'le style du mode écho doit exister');
has('style.css', /\.search-flash/, 'le style du chemin lumineux doit exister');

// --- 6 bis. Page Parler v10.19 : départs, catégories illustrées et conjugaison visible ----
lacks('app.js', /talk-start|has-phrase/, 'lot 1 (1.m) : les grands départs, qui partaient au premier mot, sont dans la barre des mots rapides');
has('app.js', /QUICK_IDS = \['c-base-je-veux', 'c-base-oui', 'c-base-non', 'c-base-aide-moi', 'c-base-attends', 'c-base-encore', 'c-base-fini'\]/, 'les mots de départ sont dans la barre des mots rapides');
has('app.js', /talk-cats/, 'les grandes tuiles de catégories doivent exister');
has('app.js', /coach-tense/, 'le coach de conjugaison (Hier / Maintenant / Après) doit exister');
has('app.js', /card-tense/, 'la forme conjuguée doit apparaître sur les verbes');
has('app.js', /talk-adult/, 'les outils adulte doivent être repliés dans un seul panneau');
has('app.js', /J'\$1/, "la forme conjuguée doit lier « Je ai » en « J'ai »");
has('style.css', /\.talk-rail/, 'le style de la barre des mots rapides doit exister');
has('style.css', /\.talk-cats/, 'le style des tuiles de catégories doit exister');
has('style.css', /\.coach-tense/, 'le style du coach de conjugaison doit exister');
has('style.css', /\.card-tense/, 'le style de la forme conjuguée doit exister');

// --- 7. Invariants cliniques : pas de punition, aide avant l'erreur -----------------
for (const file of CLINIC_FILES) lacks(file, /buzzer|fail-|wrong-/, `${file} : aucun son ni style punitif dans les ateliers`);
has('modules/widgets.js', /export function choiceBoard\(/, 'le moteur sans échec doit exister');
has('modules/clinique.js', /choiceBoard\(\{/, 'le moteur sans échec reste la base des jeux');

console.log('✅ Ateliers cliniques, planning annulé, cœur CAA v10.15 et page Parler v10.19 : contrôles passés.');
