// v10.42 (Lot 4.1) : app.js est découpé en un chef d'orchestre + 4 modules.
// Les tests qui lisent le code de « app.js » lisent désormais l'ensemble (même code, autres fichiers).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const APP_PARTS = ['app.js', 'modules/strip-controller.js', 'modules/views.js', 'modules/views-home.js', 'modules/parent-lock.js', 'modules/talk-tools.js', 'modules/backup-ui.js', 'modules/donnees-famille.js', 'modules/phrase-enfant.js']; // Lot AL : la liste des réglages sauvegardés vit dans donnees-famille.js ; 11.07 (réponse 52) : la phrase de l'enfant (« J'ai ») vit dans phrase-enfant.js
// Windows : le dépôt est parfois écrit avec des fins de ligne \r\n, ce qui casse les découpages sur '\n'.
const text = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
export const appSource = () => APP_PARTS.map((rel) => text(rel)).join('\n');
export const readSource = (rel) => (rel === 'app.js' ? appSource() : text(rel));
