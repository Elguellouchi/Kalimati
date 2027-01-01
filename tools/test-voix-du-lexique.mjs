#!/usr/bin/env node
// test-voix-du-lexique.mjs — 01/01/2027 : en darija, un mot du lexique garde sa voix enregistrée et acceptée. Une traduction ajoutée ailleurs, pour un
// bouton d'adulte, peut la lui prendre sans bruit : le 1er janvier, « ما عرفتش », écrit pour le carnet, faisait dire la carte « Je ne sais pas » par la voix
// du téléphone, à la place de « معرفتوش ». Les deux écritures. Node seul. RACINE=/autre/copie essaie une autre version de l'application.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const F = await import('./fausse-page-j.mjs'); const { ROOT, journal, attendre } = F; const M = (f) => import(path.join(ROOT, f));
const speech = await M('speech.js'); const S = await M('modules/section-i18n.js'); const E = await M('modules/ecran-arabe.js'); const { setDarijaScript } = await M('modules/languages.js');
const acceptes = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/sons-valides.json'), 'utf8')); const sons = acceptes.sons || acceptes;
const mots = []; for (const f of fs.readdirSync(path.join(ROOT, 'modules')).filter((x) => /^lexique-words.*\.js$/.test(x)).sort()) for (const v of Object.values(await M(`modules/${f}`))) if (Array.isArray(v)) mots.push(...v.filter((m) => m?.wordId && m.fr));
assert.ok(mots.length > 1000, `${mots.length} mots`);
// Défauts anciens, connus, PAS réparés : « À toi » a deux traductions (« لك » et « ديالك ») et perd la sienne ; « Neuf », le nombre, n'a pas de son. Un mot
// réparé doit sortir de cette liste.
const PERDUS = ['À toi', 'Neuf (nombre)'];
for (const ecriture of ['arabe', 'latin']) {
  setDarijaScript(ecriture); S.setActiveLang('dr'); await E.syncArabicScreen('dr'); await speech.loadDefaultVoices(); const perdus = [];
  for (const m of mots) { journal.length = 0; await speech.speak(m.fr); await attendre(0); const dit = journal.at(-1); if (!dit?.id) perdus.push(m.fr); }
  assert.deepEqual(perdus, PERDUS, `darija en lettres ${ecriture === 'latin' ? 'latines' : 'arabes'} : ces mots sont dits par la voix du téléphone`);
  journal.length = 0; await speech.speak('Je ne sais pas'); await attendre(0); assert.deepEqual([journal.at(-1).id, journal.at(-1).texte, Boolean(sons['w-base-je-ne-sais-pas'])], ['w-base-je-ne-sais-pas', 'معرفتوش', true]);
  console.log(`✅ ${mots.length - PERDUS.length} mots du lexique sur ${mots.length} dits par la voix enregistrée, darija en lettres ${ecriture === 'latin' ? 'latines' : 'arabes'} (les ${PERDUS.length} autres sont nommés)`);
}
process.exit(0);
