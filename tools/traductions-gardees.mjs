// traductions-gardees.mjs — Lot AL (A23-06) : ce que les trois outils de traduction automatique ont en commun.
// Les tables de modules/ ont été relues et corrigées à la main (par Aziz surtout). Avant, relancer un outil les
// remplaçait toutes. Maintenant :
//   - sans option, l'outil dit seulement ce qui manque : rien n'est envoyé au service, rien n'est écrit ;
//   - avec --ecrire, il ne traduit que les textes absents et les ajoute ; une traduction présente reste telle quelle ;
//   - refaire aussi les traductions présentes demande --ecrire ET --tout-refaire.
import { existsSync, readFileSync } from 'node:fs';
import vm from 'node:vm';

export const ENTETE = 'À corriger ici, à la main : l’outil ne refait pas un texte déjà traduit.';

const quote = (s) => `'${String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`;
const lignes = (obj) => Object.entries(obj).map(([k, v]) => `  ${quote(k)}: ${quote(v)},`).join('\n');
const bloc = (name) => new RegExp(`export const ${name} = \\{([\\s\\S]*?)\\n\\};\\n`);

/** La table déjà écrite dans ce fichier, ou {} si elle n'existe pas. Une table illisible arrête tout. */
export function tableActuelle(texte, name) {
  const found = texte.match(bloc(name));
  if (!found) {
    if (new RegExp(`export const ${name}\\b`).test(texte)) throw new Error(`${name} existe mais n'a pas la forme attendue : rien n'est changé.`);
    return {};
  }
  return { ...vm.runInNewContext(`({${found[1]}\n})`, Object.create(null), { timeout: 1000 }) };
}

/** Les textes français à envoyer : ceux qui n'ont pas encore de traduction, ou tous avec « tout refaire ». */
export function aTraduire(source, deja, toutRefaire = false) {
  return Object.fromEntries(Object.entries(source).filter(([key]) => toutRefaire || !String(deja[key] ?? '').trim()));
}

/** Le fichier avec les nouvelles traductions. Sans « tout refaire », on ajoute des lignes et on ne touche à aucune autre. */
export function ajouter(texte, name, nouvelles, toutRefaire = false) {
  const deja = tableActuelle(texte, name);
  const ajouts = toutRefaire ? nouvelles : Object.fromEntries(Object.entries(nouvelles).filter(([key]) => !(key in deja)));
  if (!Object.keys(ajouts).length) return texte;
  const found = texte.match(bloc(name));
  if (!found) return `${texte}${!texte || texte.endsWith('\n') ? '' : '\n'}export const ${name} = {\n${lignes(ajouts)}\n};\n`;
  const corps = toutRefaire ? `\n${lignes({ ...deja, ...ajouts })}` : `${found[1].replace(/([^,\s])\s*$/, '$1,')}\n${lignes(ajouts)}`;
  return texte.replace(bloc(name), () => `export const ${name} = {${corps}\n};\n`);
}

export const lireOuVide = (file) => (existsSync(file) ? readFileSync(file, 'utf8') : '');

/** Dit ce qui serait fait. Renvoie le nombre de textes à traduire. */
export function annoncer(name, source, manquants, ecrire) {
  const n = Object.keys(manquants).length;
  console.log(`${name} : ${n} texte(s) à traduire sur ${Object.keys(source).length}${n && !ecrire ? ` (${Object.keys(manquants).slice(0, 5).join(', ')}${n > 5 ? '…' : ''})` : ''}`);
  return n;
}
