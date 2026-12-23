// lance-directement.mjs — Lot AL (A23-30) : l'outil est-il lancé par la personne, ou seulement lu par un test ?
// On compare les adresses réelles : lancé par un raccourci de dossier, un contrôle ne vérifiait rien et disait « réussi ».
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const real = (path) => { try { return realpathSync(path); } catch { return path; } };
export const lanceDirectement = (moduleUrl, launched = process.argv[1]) => Boolean(launched) && real(launched) === real(fileURLToPath(moduleUrl));
