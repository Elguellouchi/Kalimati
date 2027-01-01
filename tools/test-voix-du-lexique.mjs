#!/usr/bin/env node
// test-voix-du-lexique.mjs — 01/01/2027 : en darija, un mot du lexique garde son mot et sa voix enregistrée (l'accord d'Aziz n'est vérifié ici que pour « Je ne sais pas »). Une traduction ajoutée ailleurs, pour un
// bouton d'adulte, peut la lui prendre sans bruit : le 1er janvier, « ما عرفتش », écrit pour le carnet, faisait dire « Je ne sais pas » par la voix du
// téléphone, à la place de « معرفتوش ». Les deux écritures. Node seul. RACINE=/autre/copie essaie une autre version de l'application.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
const F = await import('./fausse-page-j.mjs'); const { ROOT, journal, attendre } = F; const M = (f) => import(path.join(ROOT, f));
const speech = await M('speech.js'); const S = await M('modules/section-i18n.js'); const E = await M('modules/ecran-arabe.js'); const { setDarijaScript } = await M('modules/languages.js');
const acceptes = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/sons-valides.json'), 'utf8')); const sons = acceptes.sons || acceptes;
const mots = []; for (const f of fs.readdirSync(path.join(ROOT, 'modules')).filter((x) => /^lexique-words.*\.js$/.test(x)).sort()) for (const v of Object.values(await M(`modules/${f}`))) if (Array.isArray(v)) mots.push(...v.filter((m) => m?.wordId && m.fr));
assert.ok(mots.length > 1000, `${mots.length} mots`);
// Défauts anciens, connus, PAS réparés : ces deux mots ont leur son accepté (« ديالك », « تسعود »), et une autre traduction (« لك », « تسعة ») le leur prend.
const TELEPHONE = ['À toi', 'Neuf (nombre)'];
// Anciens aussi : un son enregistré, mais pas le mot écrit dans le lexique. Certains sont voulus (un jeu, une question). Nommés pour qu'un de plus se voie.
const AUTRE_MOT = ['Gâteau', 'Eau', 'Sœur / Frère', 'Rond', 'Orange (couleur)', "S'asseoir", 'Parler', "Qu'est-ce que c'est ?", 'Qui ?', 'Quand ?', 'Combien ?', 'Son', 'Cuisinier', 'Poussin', 'Aide', 'Moto'];
const SEULEMENT = { arabe: ['Console', 'Montre'], latin: ['Fin'] }; // dans une seule des deux écritures
const nu = (x) => String(x ?? '').replace(/[\u064B-\u0652\u0640.!?؟،؛:«»"'’,]/g, '').replace(/\s+/g, ' ').trim();
for (const ecriture of ['arabe', 'latin']) {
  setDarijaScript(ecriture); S.setActiveLang('dr'); await E.syncArabicScreen('dr'); await speech.loadDefaultVoices(); const telephone = []; const autres = [];
  for (const m of mots) { journal.length = 0; await speech.speak(m.fr); await attendre(0); const dit = journal.at(-1); if (!dit?.id) telephone.push(m.fr); else if (nu(dit.texte) !== nu(m.drAr)) autres.push(m.fr); }
  const lettres = ecriture === 'latin' ? 'latines' : 'arabes';
  assert.deepEqual(telephone, TELEPHONE, `darija en lettres ${lettres} : ces mots sont dits par la voix du téléphone ; réparé, un mot doit sortir de la liste`);
  assert.deepEqual(autres.sort(), [...AUTRE_MOT, ...SEULEMENT[ecriture]].sort(), `darija en lettres ${lettres} : la voix dit un autre mot que le lexique ; réparé, un mot doit sortir de la liste`);
  journal.length = 0; await speech.speak('Je ne sais pas'); await attendre(0); assert.deepEqual([journal.at(-1).id, journal.at(-1).texte, Boolean(sons['w-base-je-ne-sais-pas'])], ['w-base-je-ne-sais-pas', 'معرفتوش', true]);
  console.log(`✅ ${mots.length - telephone.length - autres.length} mots du lexique sur ${mots.length} dits avec leur mot et leur voix, darija en lettres ${lettres} (les ${telephone.length + autres.length} autres, anciens, sont nommés)`);
}
process.exit(0);
