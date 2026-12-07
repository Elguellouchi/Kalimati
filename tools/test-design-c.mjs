// Lot design C — barre parent en six sections, éditeur en zones avec aperçu, annulation de suppression.
// Contrôles statiques sur les sources réellement servies. Aucune logique clinique n'est touchée.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const has = (rel, pattern, message) => assert.match(read(rel), pattern, message);

// --- 1. Les six sections, dans l'ordre demandé -------------------------------------
const hub = read('modules/parent-hub.js');
const titles = ['Enfant et profil', 'Grille et cartes', 'Sauvegarde et restauration', 'Partage', 'Apparence et lecture', 'Aide et confidentialité'];
let cursor = -1;
for (const title of titles) {
  const at = hub.indexOf(title);
  assert.ok(at > cursor, `la section « ${title} » doit exister, après la précédente`);
  cursor = at;
}
has('modules/parent-hub.js', /export function setupParentHub\(\)/, 'le hub doit s’installer une seule fois');
has('modules/parent-hub.js', /open: !closed\.has\(section\.id\)/, 'les sections doivent rester ouvertes par défaut');
has('modules/parent-hub.js', /parentHubClosed/, 'le choix replié/déplié doit être gardé sur le téléphone');
has('modules/parent-hub.js', /node\.parentElement !== body/, 'les réglages doivent être déplacés, jamais recréés');

// --- 2. Tous les identifiants existants sont rangés, sans disparaître --------------
const IDS = ['wizard-btn', 'photos', 'cols', 'relayout', 'pause', 'export', 'backup-media', 'backup-encrypt',
  'backup-utterance', 'backup-panel', 'import', 'obf-export-json', 'obf-export-zip', 'obf-import', 'obf-status',
  'setting-sheet-btn', 'share-grid-btn', 'share-link-box', 'share-status', 'qr-send-btn', 'qr-receive-btn',
  'qr-status', 'local-numbers', 'parent-bar-hint'];
for (const id of IDS) {
  has('modules/parent-hub.js', new RegExp(`['"]${id}['"]`), `le hub doit ranger #${id}`);
  has('index.html', new RegExp(`id="${id}"`), `l’élément #${id} doit rester dans la page`);
}
has('index.html', /id="parent-bar-hint"/, 'le texte d’aide doit avoir un identifiant stable');

// --- 3. Le hub s'installe après les branchements de la barre -----------------------
const app = read('app.js');
const pauseAt = app.indexOf('setupPause();');
const hubAt = app.indexOf('setupParentHub();');
assert.ok(pauseAt > 0 && hubAt > pauseAt, 'setupParentHub() doit venir après setupPause()');
assert.ok(app.indexOf('qrUi.setupQrBar();') < hubAt, 'le QR doit être branché avant le rangement');
has('app.js', /import \{ setupParentHub \} from '\.\/modules\/parent-hub\.js'/, 'le hub doit être importé');

// --- 4. Éditeur : zones et aperçu vivant, sans changer les champs -------------------
has('editor.js', /class="ed-zone ed-zone-image"/, 'l’image doit avoir sa zone');
has('editor.js', /<legend>Mots et lecture<\/legend>/, 'les mots doivent avoir leur zone');
has('editor.js', /<legend>Place et couleur<\/legend>/, 'la place et la couleur doivent avoir leur zone');
has('editor.js', /<legend>Votre voix<\/legend>/, 'la voix doit garder sa zone');
has('editor.js', /id="ed-preview"/, 'l’aperçu doit exister');
has('editor.js', /id="ed-preview-word"/, 'l’aperçu doit montrer le mot');
has('editor.js', /function renderPreview\(\)/, 'l’aperçu doit se mettre à jour');
has('editor.js', /addEventListener\('input', renderPreview\)/, 'taper le mot met à jour l’aperçu');
for (const id of ['ed-fr', 'ed-sub', 'ed-dr', 'ed-ar', 'ed-emoji', 'ed-cat', 'ed-gram', 'ed-row', 'ed-col', 'ed-hidden']) {
  has('editor.js', new RegExp(`id="${id}"`), `le champ #${id} doit rester`);
}

// --- 5. Suppression : confirmation puis annulation ---------------------------------
has('editor.js', /Confirmer la suppression \?/, 'la suppression demande une confirmation');
has('editor.js', /function showDeleteUndo\(/, 'la suppression doit pouvoir être annulée');
has('editor.js', /onRestore\(card\)/, 'le bouton Annuler doit restaurer la carte');
has('modules/views.js', /onRestore: async \(restored\)/, 'la vue doit savoir remettre la carte supprimée');
has('modules/views.js', /await db\.putCards\(\[card\]\)/, 'la carte annulée doit revenir dans la base');

// --- 6. Sauvegarde : état lisible et restauration sans perte -----------------------
has('modules/parent-hub.js', /backup-state-card/, 'l’état de sauvegarde doit être visible dans le hub');
has('modules/parent-hub.js', /MutationObserver/, 'le résumé doit reprendre l’âge calculé, sans relire la base');
has('modules/parent-hub.js', /Restaurer AJOUTE la sauvegarde/, 'la restauration doit dire qu’elle n’efface rien');

// --- 7. Styles, thèmes, mouvement réduit et RTL ------------------------------------
const css = read('style.css');
for (const rule of ['\\.hub-section', '\\.hub-head', '\\.hub-body', '\\.backup-state-card', '\\.ed-preview', '\\.ed-undo', '\\.editor fieldset\\.ed-zone']) {
  has('style.css', new RegExp(rule), `le style ${rule} doit exister`);
}
has('style.css', /\.hub-note \{[^}]*margin-inline-start/, 'le résumé doit utiliser une marge logique (RTL)');
has('style.css', /\.ed-preview \{[^}]*border-inline-start/, 'l’aperçu doit utiliser une bordure logique (RTL)');
has('style.css', /\.ed-undo \{[^}]*inset-inline/, 'l’annulation doit se placer avec des propriétés logiques (RTL)');
has('style.css', /prefers-reduced-motion: reduce\) \{ \.hub-chevron/, 'le mouvement réduit doit couper le chevron');
has('style.css', /data-theme="contraste"[^\n]*\.hub-title/, 'le thème contraste doit blanchir les titres du hub');

// --- 8. Hors ligne et chaîne de tests ----------------------------------------------
has('sw.js', /\.\/modules\/parent-hub\.js/, 'parent-hub.js doit entrer dans le précache');
has('package.json', /test-design-c\.mjs/, 'le test du lot C doit entrer dans npm test');

// --- 9. Aucun rouge ajouté ----------------------------------------------------------
const added = `${hub}\n${read('editor.js')}\n${read('modules/views.js')}\n${css}`;
const reds = added.match(/#(?:FF0000|F00|E53935|D32F2F|C62828|B71C1C|EF4444|DC2626)\b/gi) || [];
assert.deepEqual(reds, [], 'aucun rouge pur ne doit être ajouté');

console.log('✅ Lot design C : hub six sections, éditeur par zones, aperçu vivant et annulation vérifiés.');
