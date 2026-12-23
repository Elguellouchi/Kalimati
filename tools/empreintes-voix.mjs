// empreintes-voix.mjs — Lot AF : écrit dans voix/index.json l'empreinte de chaque son darija (clé « h ») et français (« hf », Lot AL A03-11).
// L'empreinte est dans l'adresse du son (?h=…) : un son refait a une nouvelle adresse, l'ancien n'est plus jamais joué.
// À relancer après tout changement dans voix/dr ou voix/fr : node tools/empreintes-voix.mjs (ajouter --verifier pour contrôler seulement).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { lanceDirectement } from './lance-directement.mjs';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
export const empreinte = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 8);
const empreintes = (index, lang) => Object.fromEntries(Object.keys(index[lang]).map((id) => [id, empreinte(readFileSync(at(`voix/${lang}/${id}.mp3`)))]));
export const empreintesDarija = (index) => empreintes(index, 'dr');
export const empreintesFrancais = (index) => empreintes(index, 'fr');
if (lanceDirectement(import.meta.url)) {
  const index = JSON.parse(readFileSync(at('voix/index.json'), 'utf8'));
  const [h, hf] = [empreintesDarija(index), empreintesFrancais(index)];
  const same = JSON.stringify([h, hf]) === JSON.stringify([index.h || {}, index.hf || {}]);
  if (process.argv.includes('--verifier')) { console.log(same ? '✓ empreintes à jour' : '✗ empreintes à refaire'); process.exit(same ? 0 : 1); }
  writeFileSync(at('voix/index.json'), JSON.stringify({ ...index, h, hf }, null, 1));
  console.log(`✓ ${Object.keys(h).length + Object.keys(hf).length} empreintes écrites${same ? ' (aucun changement)' : ''}`);
}
