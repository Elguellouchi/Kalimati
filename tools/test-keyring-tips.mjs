// v10.35 : conseil du jour de l'aidant (et porte-clés : vérifié dans le navigateur).
import { tipOfDay, TIP_COUNT } from '../modules/caregiver-tips.js';
let fail = 0;
const ok = (cond, msg) => { if (!cond) { fail += 1; console.error('✗', msg); } else console.log('✓', msg); };
const d1 = new Date(2026, 10, 23, 8); const d1b = new Date(2026, 10, 23, 22); const d2 = new Date(2026, 10, 24, 8);
ok(TIP_COUNT >= 20, `${TIP_COUNT} conseils`);
ok(tipOfDay(d1) === tipOfDay(d1b), 'même conseil toute la journée');
ok(tipOfDay(d1) !== tipOfDay(d2), 'un autre conseil le lendemain');
const surJours = (contexte) => { const vus = new Set(); for (let i = 0; i < 2 * TIP_COUNT; i += 1) vus.add(tipOfDay(new Date(2026, 0, 1 + i), contexte)); return vus; };
const seen = surJours({ hasPlaceBoards: true, hasScenes: true });
// Preuve que les deux conseils existent bien : sans elle, un conseil réécrit rendrait les deux contrôles suivants toujours vrais.
const tous = surJours({});
ok(tous.size === TIP_COUNT, `les ${TIP_COUNT} conseils passent tous quand rien n'est encore créé`);
ok([...tous].some((t) => t.includes('photo de votre cuisine')) && [...tous].some((t) => t.includes('📍 Lieux')), 'les conseils « scène » et « lieux » existent');
ok(![...seen].some((t) => t.includes('📍 Lieux')), 'pas de conseil « lieux » quand un tableau de lieu existe déjà');
ok(![...seen].some((t) => t.includes('photo de votre cuisine')), 'pas de conseil « scène » quand une scène existe déjà');
ok([...seen].every((t) => t.length < 200), 'conseils courts');
if (fail) { console.error(`${fail} échec(s)`); process.exit(1); }
console.log('test-keyring-tips : OK');
