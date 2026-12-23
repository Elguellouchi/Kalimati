// mobile/scripts/build-www.mjs — Lot V : copie l'application web dans mobile/www pour la coque Capacitor.
// La liste des fichiers et dossiers vient de tools/site-files.mjs (même liste que le site publié) :
// rien n'est réécrit, rien n'est minifié. Les fichiers restent ceux de la branche courante.
// Lot AL (A22-29) : un fichier, un dossier, un son ou une image qui manque arrête la fabrication.
// Aucune requête réseau. Lancement : `npm run build:www` dans mobile/.
import { cp, mkdir, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lanceDirectement } from '../../tools/lance-directement.mjs';
import { FILES, DIRS, checkSite, isPublished, requireSource } from '../../tools/site-files.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..', '..');
const OUT = resolve(HERE, '..', 'www');

// Lue par tools/test-lot-v.mjs.
export async function webFileLists() {
  return { files: [...FILES], dirs: [...DIRS] };
}

export async function buildWww() {
  await requireSource(ROOT);
  await rm(OUT, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  for (const file of FILES) await cp(join(ROOT, file), join(OUT, file));
  for (const dir of DIRS) await cp(join(ROOT, dir), join(OUT, dir), { recursive: true, filter: isPublished });
  return { files: FILES.length, dirs: DIRS.length, checked: await checkSite(OUT), out: OUT };
}

if (lanceDirectement(import.meta.url)) {
  const result = await buildWww();
  console.log(`✅ www prêt : ${result.files} fichiers et ${result.dirs} dossiers copiés dans ${result.out} ; ${result.checked} fichiers hors ligne, sons et images vérifiés`);
}
