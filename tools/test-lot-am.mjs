// test-lot-am.mjs — Lot AM : les sons qu'Aziz a écoutés et acceptés sont joués tels quels, et partout.
// Échoue si un son validé a une autre empreinte, si son texte a changé, ou si le même mot joue un autre son ailleurs.
// `node tools/test-lot-am.mjs --dossier <autre copie de l'application>` contrôle une autre version avec ce registre.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = fileURLToPath(new URL('..', import.meta.url));
const k = process.argv.indexOf('--dossier');
const app = k > 0 ? process.argv[k + 1] : ici;
const { homographes, sons } = JSON.parse(readFileSync(join(ici, 'tools/voix-validees.json'), 'utf8'));
const index = JSON.parse(readFileSync(join(app, 'voix/index.json'), 'utf8'));
const sha = (id) => { const f = join(app, `voix/dr/${id}.mp3`); return existsSync(f) ? createHash('sha256').update(readFileSync(f)).digest('hex') : 'absent'; };
const souple = (t) => String(t).replace(/[\u064B-\u0652\u0640]/g, '').replace(/[.,!?:;«»…،؛؟"]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
const par = new Map(sons.map((x) => [x.id, x]));
const attendu = (x) => par.get(x.joue || x.id).sha256;

const sonChange = sons.filter((x) => sha(x.id) !== attendu(x)).map((x) => `${x.id} « ${x.texte} »`);
const texteChange = sons.filter((x) => index.dr[x.id] !== x.texte).map((x) => `${x.id} « ${x.texte} » → « ${index.dr[x.id]} »`);
const mots = new Map(sons.filter((x) => !x.joue).map((x) => [souple(x.texte), x]));
const autreSon = Object.entries(index.dr).filter(([id, t]) => mots.has(souple(t)) && !(homographes[souple(t)] || []).includes(id) && sha(id) !== mots.get(souple(t)).sha256).map(([id, t]) => `${id} « ${t} »`);
const adresse = sons.filter((x) => index.h?.[x.id] !== attendu(x).slice(0, 8)).map((x) => x.id);
console.log(`Lot AM : ${sons.length} sons validés ; autre son ${sonChange.length} ; autre texte ${texteChange.length} ; même mot, autre son ${autreSon.length} ; adresse périmée ${adresse.length}`);
assert.ok(sons.length >= 486, 'le registre ne perd jamais un son validé');
assert.equal(new Set(sons.map((x) => x.id)).size, sons.length, 'un identifiant est deux fois au registre');
assert.equal(new Set(sons.filter((x) => !x.joue).map((x) => souple(x.texte))).size, sons.filter((x) => !x.joue).length, 'un mot a deux sons validés sans choix');
assert.deepEqual(sonChange, [], 'L AM-01 : son validé remplacé ou réencodé');
assert.deepEqual(texteChange, [], 'L AM-02 : le texte d’un son validé a changé');
assert.deepEqual(autreSon, [], 'L AM-03 : le même mot joue un autre son ailleurs');
assert.deepEqual(adresse, [], 'L AM-04 : empreinte de l’adresse à refaire (node tools/empreintes-voix.mjs)');
assert.deepEqual([...index.v].sort(), sons.filter((x) => !x.joue).map((x) => x.id).sort(), 'L AM-05 : la liste « v » de voix/index.json suit le registre');
// L AM-06 : un son daté n'est jamais remplacé par son ancienne version, ni par le site hors ligne, ni par la lecture de secours.
const sw = readFileSync(join(app, 'sw.js'), 'utf8'); const speech = readFileSync(join(app, 'speech.js'), 'utf8');
assert.equal((sw.match(/ignoreSearch: true/g) || []).length, 1); assert.match(sw, /if \(estDate\(url\)\) return null;\s+return caches\.match\(url, \{ ignoreSearch: true \}\)/);
assert.match(speech, /ignoreSearch: !\/\[\?&\]h=\/\.test\(url\)/);
// L AM-07 : plus aucune nouvelle compression dans le script d'intégration.
const script = readFileSync(join(ici, 'tools/integrer-voix-validees.py'), 'utf8');
assert.doesNotMatch(script, /'-b:a'|libmp3lame/); assert.match(script, /changer\(brut, pas\)/);
console.log('Lot AM : OK');
