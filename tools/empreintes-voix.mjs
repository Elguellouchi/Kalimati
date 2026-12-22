// empreintes-voix.mjs — Lot AF : écrit dans voix/index.json l'empreinte de chaque son darija (clé « h »).
// L'empreinte est dans l'adresse du son (?h=…) : un son refait a une nouvelle adresse, l'ancien n'est plus jamais joué.
// À relancer après tout changement dans voix/dr : node tools/empreintes-voix.mjs (ajouter --verifier pour contrôler seulement).
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(`../${path}`, import.meta.url));
export const empreinte = (bytes) => createHash('sha256').update(bytes).digest('hex').slice(0, 8);
export function empreintesDarija(index) {
  return Object.fromEntries(Object.keys(index.dr).map((id) => [id, empreinte(readFileSync(at(`voix/dr/${id}.mp3`)))]));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const index = JSON.parse(readFileSync(at('voix/index.json'), 'utf8'));
  const h = empreintesDarija(index);
  const same = JSON.stringify(h) === JSON.stringify(index.h || {});
  if (process.argv.includes('--verifier')) { console.log(same ? '✓ empreintes à jour' : '✗ empreintes à refaire'); process.exit(same ? 0 : 1); }
  writeFileSync(at('voix/index.json'), JSON.stringify({ ...index, h }, null, 1));
  console.log(`✓ ${Object.keys(h).length} empreintes écrites${same ? ' (aucun changement)' : ''}`);
}
