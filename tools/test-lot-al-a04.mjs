#!/usr/bin/env node
/**
 * Lot AL, groupe A04 — synchro entre deux téléphones, étude, effacement du serveur, compteur.
 * Deux faux téléphones et un faux serveur (tools/sync-contexte.mjs), avec le vrai code de cloud-sync.js et cloud-cohort.js. Aucun réseau.
 * Règle essayée partout : à la fusion, rien de ce qu'un téléphone a de plus récent n'est perdu ; dans le doute, les deux versions restent.
 * Chaque règle de fusion est jouée dans les deux sens (A puis B, B puis A) et deux fois de suite.
 */
import assert from 'node:assert/strict';
import { fauxServeur, fauxTelephone, lire } from './sync-contexte.mjs';
const { lireCleDuLien } = await import('../modules/sync-lien.js');
const fusion = await import('../modules/sync-fusion.js');
const { fetchWithTimeout } = await import('../modules/net-fetch.js');

let faits = 0;
const ok = (texte) => { faits += 1; console.log(`✓ ${texte}`); };
const CLE = 'KALI-SYNC-TEST-ABCD-2345';
const son = (n) => new Blob([new Uint8Array(n)], { type: 'audio/mp4' });
const image = (n) => new Blob([new Uint8Array(n)], { type: 'image/png' });
const JOUR = 86400000;
const T0 = Date.now() - 10 * JOUR;
const paquet = (serveur) => JSON.parse([...serveur.salons.values()][0].contenu.clair);

// Joue `essai(un, autre)` avec A puis B, puis avec B puis A, et vérifie deux fois de suite que plus rien ne bouge.
async function deuxSens(preparer, changer, verifier) {
  for (const inverse of [false, true]) {
    const serveur = fauxServeur();
    const [A, B] = [await fauxTelephone(serveur), await fauxTelephone(serveur, { role: 'psy' })];
    const [un, autre] = inverse ? [B, A] : [A, B];
    await preparer(un, autre);
    for (const t of [A, B, A, B]) await t.syncNowWithTeam();
    await changer(un, autre);
    for (const t of [un, autre, un, autre]) await t.syncNowWithTeam();
    await verifier(un, autre, serveur);
    for (const t of [autre, un, autre, un]) await t.syncNowWithTeam();
    await verifier(un, autre, serveur);
  }
}
const lu = async (t, cle) => t.db.getSetting(cle);
const deux = async (un, autre, lireUn) => [await lireUn(un), await lireUn(autre)];

// ---------- 1. Réglages ----------
{ // Un seul téléphone : son ancien paquet ne remplace pas ce que l'adulte vient de changer (A04-02, A04-07, A04-10).
  const serveur = fauxServeur();
  const A = await fauxTelephone(serveur);
  const mettre = async (n) => { for (const [k, v] of Object.entries({ levels: { 'A.1': { currentLevel: n, totalCompleted: n } }, stories: [{ id: 'x', title: `titre ${n}`, pages: [] }], cols: n, touch: { holdMs: n }, childGender: n > 3 ? 'boy' : 'girl', toiletReminder: { interval: n, next: n }, aacHistory: { uni: { a: n }, bi: {} } })) await A.db.setSetting(k, v); };
  await mettre(3);
  await A.db.putTrials([{ id: 't-1', ts: T0, result: 'plus' }]);
  await A.syncNowWithTeam();
  await mettre(5);
  await A.db.supprimer('trials', 'trials', 't-1');
  for (let i = 0; i < 2; i += 1) {
    await A.syncNowWithTeam();
    assert.deepEqual([(await lu(A, 'levels'))['A.1'].currentLevel, (await lu(A, 'stories'))[0].title, await lu(A, 'childGender'), (await lu(A, 'toiletReminder')).interval, (await lu(A, 'aacHistory')).uni.a], [5, 'titre 5', 'boy', 5, 5]);
    assert.equal((await A.db.getAllTrials()).length, 0, 'l’essai annulé ne revient pas');
  }
  const p = paquet(serveur);
  assert.ok(!('cols' in p.settings) && !('touch' in p.settings) && !JSON.stringify(p).includes('KALI-SYNC'), 'ni taille de grille, ni toucher, ni clé dans le paquet');
  ok('un seul téléphone : ses changements restent, l’essai annulé ne revient pas, la taille de grille ne part plus');
}
await deuxSens(async (un) => {
  await un.db.setSetting('visualStyle', 'photo');
  await un.db.setSetting('profile', { name: 'Test', age: '6 ans', interests: 'eau' });
}, async (un, autre) => {
  await un.db.setSetting('visualStyle', 'dessin');
  await autre.db.updateSetting('profile', (p) => ({ ...p, age: '7 ans' }));
  await un.db.updateSetting('profile', (p) => ({ ...p, interests: 'trains' }));
}, async (un, autre) => {
  assert.deepEqual(await deux(un, autre, (t) => lu(t, 'visualStyle')), ['dessin', 'dessin'], 'changé d’un seul côté : le changement passe');
  for (const p of await deux(un, autre, (t) => lu(t, 'profile'))) assert.deepEqual([p.age, p.interests], ['7 ans', 'trains'], 'chaque case du profil suit celui qui l’a changée');
});
ok('réglage changé d’un seul côté : il passe à l’autre ; le profil se réunit case par case (A04-36)');

{ // Niveaux (demande de A10) : le plus haut par jeu, l'objet entier du côté choisi.
  const [bas, haut] = [{ currentLevel: 4, totalCompleted: 90, depuisChangement: 2 }, { currentLevel: 7, totalCompleted: 40, depuisChangement: 9, debutJour: { day: 'x' } }];
  await deuxSens(async (un, autre) => { await un.db.setSetting('levels', { 'A.1': bas, 'B.1': haut }); await autre.db.setSetting('levels', { 'A.1': haut, 'C.1': bas }); }, async () => {}, async (un, autre) => {
    for (const l of await deux(un, autre, (t) => lu(t, 'levels'))) assert.deepEqual(l, { 'A.1': haut, 'B.1': haut, 'C.1': bas });
  });
  await deuxSens(async (un) => un.db.setSetting('levels', { 'A.1': bas }), async (un, autre) => { // les deux ont joué, chacun de son côté
    await un.db.setSetting('levels', { 'A.1': { currentLevel: 5, totalCompleted: 95 } });
    await autre.db.setSetting('levels', { 'A.1': { currentLevel: 6, totalCompleted: 99 } });
  }, async (un, autre) => { for (const l of await deux(un, autre, (t) => lu(t, 'levels'))) assert.deepEqual(l['A.1'], { currentLevel: 6, totalCompleted: 99 }); });
  await deuxSens(async (un) => un.db.setSetting('levels', { 'A.1': haut }), async (un) => { await un.db.setSetting('levels', { 'A.1': { currentLevel: 6, totalCompleted: 45 } }); }, async (un, autre) => {
    for (const l of await deux(un, autre, (t) => lu(t, 'levels'))) assert.equal(l['A.1'].currentLevel, 6, 'l’enfant a rejoué d’un seul côté, avec plus d’essais : son niveau du jour vaut');
  });
  ok('niveaux : le plus haut par jeu, avec tout son état ; le jeu continué d’un seul côté suit');
}

// ---------- 2. Histoires et routines ----------
const page = (text, audio = null) => ({ emoji: '🩺', text, dr: '', audio });
await deuxSens(async (un, autre) => {
  await un.db.setSetting('stories', [{ id: 'docteur', title: 'Docteur', pages: [page('Une', son(500)), page('Deux')] }]);
  await autre.db.setSetting('stories', [{ id: 'mer', title: 'La mer', pages: [page('Eau', son(700))] }]);
}, async (un, autre) => {
  await un.db.updateSetting('stories', (l) => l.map((s) => (s.id === 'docteur' ? { ...s, pages: [s.pages[0], page('Deux, version de un')] } : s)));
  await autre.db.updateSetting('stories', (l) => l.map((s) => (s.id === 'docteur' ? { ...s, pages: [s.pages[0], page('Deux, version de l’autre')] } : s)));
}, async (un, autre) => {
  const [chez1, chez2] = await deux(un, autre, (t) => lu(t, 'stories'));
  for (const liste of [chez1, chez2]) {
    assert.equal(liste.length, 3, `mer + deux versions du docteur, sans doublon (${liste.map((s) => s.title)})`);
    assert.deepEqual(liste.flatMap((s) => s.pages.map((p) => p.text)).filter((t) => /version/.test(t)).sort(), ['Deux, version de l’autre', 'Deux, version de un'], 'les deux textes restent');
    assert.equal(liste.filter((s) => / \(2\)$/.test(s.title)).length, 1);
  }
  assert.equal(chez1.find((s) => s.id === 'docteur').pages[0].audio.size, 500, 'la voix enregistrée ici reste (A04-01)');
  assert.equal(chez2.find((s) => s.id === 'mer').pages[0].audio.size, 700);
});
await deuxSens(async (un) => un.db.setSetting('stories', [{ id: 'a', title: 'A', pages: [page('x')] }, { id: 'b', title: 'B', pages: [page('y')] }, { id: 'c', title: 'C', pages: [page('z')] }]), async (un, autre) => {
  await un.db.updateSetting('stories', (l) => l.filter((s) => s.id === 'c')); // a et b supprimées ici
  await autre.db.updateSetting('stories', (l) => l.map((s) => (s.id === 'b' ? { ...s, title: 'B réécrite' } : s))); // b réécrite là-bas
}, async (un, autre) => {
  for (const l of await deux(un, autre, (t) => lu(t, 'stories'))) assert.deepEqual(l.map((s) => s.title).sort(), ['B réécrite', 'C'], 'supprimée : elle ne revient pas ; réécrite ailleurs : elle reste');
});
await deuxSens(async (un) => un.db.setSetting('stories', [{ id: 'a', title: 'A', pages: [page('phrase d’avant')] }]), async (un, autre) => {
  await un.db.updateSetting('stories', (l) => [{ ...l[0], pages: [page('phrase d’avant', son(900))] }]); // voix posée ici
  await autre.db.updateSetting('stories', (l) => [{ ...l[0], pages: [page('phrase changée')] }]); // phrase changée là-bas
}, async (un, autre) => {
  const [ici, la] = await deux(un, autre, (t) => lu(t, 'stories'));
  assert.ok(ici.some((s) => s.pages.some((p) => p.text === 'phrase d’avant' && p.audio?.size === 900)), 'la voix d’ici reste avec sa phrase');
  for (const l of [ici, la]) assert.ok(l.some((s) => s.pages[0].text === 'phrase changée'), 'la nouvelle phrase aussi');
});
ok('histoires : voix gardées, deux versions en conflit gardées, suppressions suivies, aucun doublon (A04-01, A04-02, A04-07)');

const etape = (id, fr, extra = {}) => ({ id, fr, emoji: '⭐', audios: {}, ...extra });
const fiche = (t) => t.db.getScheduleConfig('routines');
const etapesDe = async (t) => (await fiche(t)).routines[0].steps;
await deuxSens(async (un) => un.db.putScheduleConfig({ id: 'routines', updatedAt: T0, routines: [{ id: 'matin', steps: [etape('s1', 'Je me lève', { audios: { fr: son(400) } }), etape('s2', 'Dents'), etape('s3', 'Habits')] }] }), async (un, autre) => {
  await un.db.putScheduleConfig({ ...(await fiche(un)), updatedAt: Date.now(), routines: [{ id: 'matin', steps: (await etapesDe(un)).map((s) => (s.id === 's2' ? { ...s, fr: 'Dessin animé' } : s)) }] });
  await autre.db.putScheduleConfig({ ...(await fiche(autre)), updatedAt: Date.now() + 5, routines: [{ id: 'matin', steps: [...(await etapesDe(autre)).map((s) => (s.id === 's1' ? { ...s, fr: 'Je me réveille' } : s)), etape('s4', 'Cartable')] }] });
}, async (un, autre) => {
  const [ici, la] = await deux(un, autre, etapesDe);
  for (const steps of [ici, la]) assert.deepEqual(steps.map((s) => s.fr), ['Je me réveille', 'Dessin animé', 'Habits', 'Cartable'], 'les changements des deux côtés sont réunis, étape par étape');
  const s1 = ici.find((s) => s.id === 's1');
  assert.ok(!s1.audios?.fr, 'l’étape remplacée ne reprend jamais la voix de l’ancienne activité (A13-04)');
  assert.equal(s1.avant.find((a) => a.fr === 'Je me lève').audios.fr.size, 400, 'cette voix attend dans « avant »');
});
ok('routines : réunies étape par étape, voix gardées, jamais posées sur une autre activité');

{ // Un paquet de la version 11.06 : sans « suite », avec des {} à la place des voix. Il ne détruit rien (compatibilité).
  const serveur = fauxServeur();
  const A = await fauxTelephone(serveur);
  await A.db.setSetting('stories', [{ id: 'docteur', title: 'Docteur', pages: [page('Une', son(500))] }]);
  await A.db.putScheduleConfig({ id: 'routines', updatedAt: T0, routines: [{ id: 'matin', steps: [etape('s1', 'Je me lève', { audios: { fr: son(400) } })] }] });
  await A.db.setSetting('levels', { 'A.1': { currentLevel: 9, totalCompleted: 9 } });
  await A.db.setSetting('visualStyle', 'photo');
  await A.syncNowWithTeam();
  const vieux = { schema: 'kalimati-sync-v1', exportedAt: Date.now(), authorRole: 'psy', includeMedia: false, cards: [], trials: [{ id: 'psy-1', ts: T0, result: 'plus' }], abcLogs: [], orthoLogs: [], scheduleLogs: [], visuals: [],
    scheduleConfig: { matin: null, soir: null, routines: { id: 'routines', updatedAt: T0 - 5, routines: [{ id: 'matin', steps: [{ id: 's1', fr: 'Je me lève', audios: { fr: {} } }] }] } },
    settings: { cols: 3, touch: { holdMs: 9 }, levels: { 'A.1': { currentLevel: 2, totalCompleted: 2 } }, visualStyle: 'dessin', stories: [{ id: 'docteur', title: 'Docteur', pages: [{ emoji: '🩺', text: 'Une', dr: '', audio: {} }] }] } };
  [...serveur.salons.values()][0].contenu = { clair: JSON.stringify(vieux) };
  for (let i = 0; i < 2; i += 1) {
    await A.syncNowWithTeam();
    assert.equal((await lu(A, 'stories'))[0].pages[0].audio.size, 500);
    assert.equal((await etapesDe(A))[0].audios.fr.size, 400);
    assert.deepEqual([(await lu(A, 'levels'))['A.1'].currentLevel, await lu(A, 'visualStyle'), await lu(A, 'cols'), (await A.db.getAllTrials()).length], [9, 'photo', undefined, 1]);
  }
  const p = paquet(serveur);
  assert.equal(p.schema, 'kalimati-sync-v1');
  assert.ok(!p.settings.stories && !p.scheduleConfig.routines && p.suite.stories && p.suite.routines, 'une voix existe : la version 11.06 ne reçoit pas ces textes, elle garde donc les siennes');
  for (const champ of ['cards', 'trials', 'abcLogs', 'orthoLogs', 'scheduleLogs', 'visuals', 'settings', 'exportedAt', 'authorRole']) assert.ok(champ in p, `${champ} reste à sa place pour la version 11.06`);
  ok('ancien paquet 11.06 : ses essais arrivent, ses {} et ses anciens réglages ne détruisent rien');
}

// ---------- 3. Essais, notes, coches, bilans ----------
await deuxSens(async (un) => {
  await un.db.putTrials(['garde', 'corrige', 'annule'].map((id) => ({ id, ts: T0, day: 'x', result: 'minus' })));
  await un.db.putAbcLogs([{ id: 'abc', ts: T0, note: 'avant' }]);
  await un.db.putScheduleLogs([{ id: 'coche', ts: T0 }, { id: 'coche2', ts: T0 }]);
  await un.db.setSetting('atec_history', [{ id: 'atec_1', ts: 1, total: 90 }, { id: 'atec_2', ts: 2, total: 80 }]);
}, async (un, autre) => {
  await autre.db.putTrials([{ id: 'corrige', ts: T0, day: 'x', result: 'plus', meta: { corrige: true, corrigeLe: Date.now() } }, { id: 'neuf', ts: T0 + 1, result: 'plus' }]);
  await autre.db.putAbcLogs([{ id: 'abc', ts: T0, note: 'corrigée', updatedAt: Date.now() }]);
  await un.db.supprimer('trials', 'trials', 'annule');
  await un.db.supprimer('schedule_logs', 'schedule', 'coche');
  await autre.db.updateSetting('atec_history', (l) => l.filter((b) => b.id !== 'atec_1'));
}, async (un, autre) => {
  for (const t of [un, autre]) {
    assert.deepEqual((await t.db.getAllTrials()).map((x) => `${x.id}:${x.result}`).sort(), ['corrige:plus', 'garde:minus', 'neuf:plus'], 'corrigé passe, annulé ne revient pas');
    assert.equal((await t.db.getAllAbcLogs())[0].note, 'corrigée');
    assert.deepEqual((await t.db.getAllScheduleLogs()).map((x) => x.id), ['coche2']);
    assert.deepEqual([(await lu(t, 'atec_history')).map((b) => b.id), (await lu(t, 'atecHistory')).map((b) => b.id)], [['atec_2'], ['atec_2']], 'bilan supprimé des deux côtés');
  }
});
await deuxSens(async (un) => un.db.putTrials([{ id: 'x', ts: T0, result: 'minus' }]), async (un, autre) => {
  await un.db.supprimer('trials', 'trials', 'x', Date.now() - 5000);
  await autre.db.putTrials([{ id: 'x', ts: T0, result: 'plus', meta: { corrigeLe: Date.now() } }]);
}, async (un, autre) => { for (const t of [un, autre]) assert.equal((await t.db.getAllTrials())[0]?.result, 'plus', 'corrigé après la suppression : il reste'); });
await deuxSens(async (un) => un.db.putTrials([{ id: 'vieux', ts: T0 - 400 * JOUR, result: 'plus' }, { id: 'recent', ts: T0, result: 'plus' }]), async (un) => { // « Vider les anciens essais » (storage-screen.js)
  await un.db.setSetting('syncTrialsFrom', T0 - 1);
  un.db.tables.trials.delete('vieux');
}, async (un, autre) => { assert.deepEqual([(await un.db.getAllTrials()).length, (await autre.db.getAllTrials()).length], [1, 2], 'rangé ici : il ne revient pas ici, et reste chez l’autre'); });
ok('essais, notes ABC, coches et bilans ATEC : corrections et suppressions suivies des deux côtés (A04-07, A04-17)');

// ---------- 4. Cartes et photos ----------
const carte = (id, fr, extra = {}) => ({ id, cat: 'base', fr, dr: '', ar: '', emoji: '🙂', gram: 'noun', updatedAt: T0, positions: { 4: { row: 1, col: 1 } }, gridRow: 1, gridCol: 1, ...extra });
const cartesDe = async (t) => Object.fromEntries((await t.db.getAllCards()).map((c) => [c.id, c]));
await deuxSens(async (un, autre) => {
  await un.db.putCards([carte('u-1', 'Un'), carte('u-supp', 'Supprimée', { positions: { 4: { row: 2, col: 1 } }, gridRow: 2 }), carte('u-photo', 'Avec photo', { positions: { 4: { row: 2, col: 2 } }, gridRow: 2, gridCol: 2 }), carte('u-reprise', 'Reprise', { positions: { 4: { row: 2, col: 3 } }, gridRow: 2, gridCol: 3 })]);
  await autre.db.setSetting('cols', 4);
}, async (un, autre) => {
  await autre.db.putCards([{ ...(await cartesDe(autre))['u-photo'], photo: image(300) }, { ...(await cartesDe(autre))['u-reprise'], fr: 'Reprise, changée', updatedAt: Date.now() + 50 }]);
  for (const id of ['u-supp', 'u-photo', 'u-reprise']) await un.db.supprimer('cards', 'cards', id);
  await un.db.putCards([carte('u-velo', 'Vélo', { positions: { 4: { row: 1, col: 2 } }, gridCol: 2, updatedAt: Date.now() })]);
  await autre.db.putCards([carte('u-ballon', 'Ballon', { positions: { 4: { row: 1, col: 2 } }, gridCol: 2, updatedAt: Date.now() })]);
}, async (un, autre) => {
  const [ici, la] = await deux(un, autre, cartesDe);
  assert.ok(!ici['u-supp'] && !la['u-supp'] && !ici['u-photo'], 'carte supprimée : elle ne revient pas, et part aussi chez l’autre');
  assert.equal(la['u-photo'].hidden, true, 'photo gardée seulement là-bas : la carte y est masquée, pas détruite');
  assert.equal(la['u-photo'].photo.size, 300);
  assert.equal(ici['u-reprise'].fr, 'Reprise, changée', 'changée après la suppression : elle reste partout');
  for (const cartes of [ici, la]) {
    const places = Object.values(cartes).filter((c) => !c.hidden).map((c) => `${c.positions[4].row}-${c.positions[4].col}`);
    assert.equal(new Set(places).size, places.length, `deux cartes jamais dans la même case (${places}) (A04-12)`);
  }
  assert.deepEqual([ici['u-velo'].gridCol, la['u-ballon'].gridCol], [2, 2], 'la carte déjà ici ne bouge pas');
});
{ // Cartes du lexique (A04-13, A06-20) et photos en mode « avec photos » (A04-06).
  const lexique = { owned: true, legacy: false, customized: false, wordId: 'w-pomme', revision: 'a'.repeat(64), niveau: 'noyau', palier: 1, fonction: 'nom', sourceCategory: 'base', role: 'noun' };
  const serveur = fauxServeur();
  const [A, B, C] = [await fauxTelephone(serveur), await fauxTelephone(serveur), await fauxTelephone(serveur)];
  for (const t of [A, B, C]) await t.db.putCards([carte('w-pomme', 'Pomme', { lexicon: lexique })]);
  for (const t of [A, B, C, A, B, C]) await t.syncNowWithTeam();
  await A.db.putCards([carte('w-pomme', 'Pomme', { lexicon: lexique, updatedAt: Date.now(), photo: image(800), audios: { fr: son(80) }, hidden: true, emoji: '🍏' })]);
  await A.db.putVisualOverrides([{ key: 'person:maman', blob: image(10), meta: {}, ts: T0 }]);
  await A.syncNowWithTeam({ includeMedia: true });
  await B.db.putVisualOverrides([{ key: 'person:maman', blob: image(22), meta: {}, ts: Date.now() }]);
  await B.syncNowWithTeam(); // sans photos : avant, elles disparaissaient du serveur avant que C les reçoive (A04-14)
  await C.syncNowWithTeam();
  for (const t of [B, C]) {
    const c = (await cartesDe(t))['w-pomme'];
    assert.deepEqual([c.photo?.size, c.audios?.fr?.size, c.hidden, c.emoji], [800, 80, true, '🍏'], 'photo, voix, « masquée » et image passent, même après un envoi sans photos');
  }
  assert.equal((await B.db.getAllVisualOverrides())[0].blob.size, 22, 'la photo changée ici n’est pas remplacée par l’ancienne');
  await A.syncNowWithTeam({ includeMedia: true });
  assert.equal((await A.db.getAllVisualOverrides())[0].blob.size, 10, 'sans la case, la nouvelle photo de B ne part pas');
  await B.syncNowWithTeam({ includeMedia: true });
  await A.syncNowWithTeam();
  assert.equal((await A.db.getAllVisualOverrides())[0].blob.size, 22, 'la photo la plus récente gagne, avec sa date');
  await A.db.supprimer('visual_overrides', 'visual', 'person:maman');
  await B.syncNowWithTeam({ includeMedia: true });
  for (let i = 0; i < 2; i += 1) { await A.syncNowWithTeam(); assert.equal((await A.db.getAllVisualOverrides()).length, 0, 'photo effacée ici : elle ne revient pas'); }
  assert.equal((await B.db.getAllVisualOverrides()).length, 1, 'et elle n’est pas détruite chez l’autre');
  // Les voix des histoires et des routines voyagent avec la case « photos et voix », et suivent elles aussi (demande de A02).
  await A.db.setSetting('stories', [{ id: 'docteur', title: 'Docteur', pages: [page('Une', son(500))] }]);
  await A.db.putScheduleConfig({ id: 'routines', updatedAt: T0, routines: [{ id: 'matin', steps: [etape('s1', 'Je me lève', { audios: { fr: son(400) } })] }] });
  await A.syncNowWithTeam();
  for (const t of [B, C]) { await t.syncNowWithTeam(); assert.ok(!(await lu(t, 'stories'))[0].pages[0].audio, 'sans la case : le texte seulement'); }
  await A.syncNowWithTeam({ includeMedia: true });
  await B.syncNowWithTeam();
  await C.syncNowWithTeam();
  for (const t of [A, B, C]) assert.deepEqual([(await lu(t, 'stories'))[0].pages[0].audio.size, (await etapesDe(t))[0].audios.fr.size], [500, 400]);
  const { mediasDuPaquet } = fusion;
  const suivre = { includeMedia: false, suite: { medias: { at: Date.now() - 8 * JOUR, cartes: [{ id: 'x', photo: 'data:image/png;base64,AA==' }] } } };
  assert.equal(mediasDuPaquet(suivre), null, 'après 7 jours, les photos ne suivent plus');
  ok('cartes et photos : lexique, photo récente, photo effacée, photos qui suivent 7 jours, places libres (A04-06, 12, 13, 14)');
}
{ // Pendant la fusion, l'adulte change une carte (A04-11) ; un téléphone en avance d'un mois (A04-19).
  const serveur = fauxServeur();
  const [A, B] = [await fauxTelephone(serveur), await fauxTelephone(serveur)];
  await A.db.putCards([carte('u-1', 'Balle'), carte('u-2', 'Deux', { positions: { 4: { row: 1, col: 2 } }, gridCol: 2 })]);
  await A.syncNowWithTeam(); await B.syncNowWithTeam();
  B.decalage = 30 * JOUR;
  await B.db.putCards([{ ...(await cartesDe(B))['u-1'], fr: 'Bale', updatedAt: Date.now() + 30 * JOUR }]);
  await B.syncNowWithTeam(); await A.syncNowWithTeam();
  await A.db.putCards([{ ...(await cartesDe(A))['u-1'], fr: 'Balle corrigée', updatedAt: Date.now() + 1000 }]);
  await A.syncNowWithTeam(); await B.syncNowWithTeam(); await A.syncNowWithTeam();
  assert.equal((await cartesDe(A))['u-1'].fr, 'Balle corrigée', 'la faute du téléphone en avance ne revient pas');
  await B.db.putCards([{ ...(await cartesDe(B))['u-2'], fr: 'Deux, vu par B', updatedAt: Date.now() + 5000 }]);
  B.decalage = 0; await B.syncNowWithTeam();
  const ecrire = A.db.syncWrite;
  A.db.syncWrite = async (store, ...reste) => { if (store === 'cards') await A.db.putCards([{ ...(await cartesDe(A))['u-2'], fr: 'Corrigé pendant la synchro', updatedAt: Date.now() + 9000 }]); return ecrire(store, ...reste); };
  await A.syncNowWithTeam();
  assert.equal((await cartesDe(A))['u-2'].fr, 'Corrigé pendant la synchro');
  ok('carte changée pendant la synchro : gardée ; téléphone en avance d’un mois : il ne gagne plus toujours');
}

// ---------- 5. Envoi ----------
{
  const serveur = fauxServeur();
  const [A, B] = [await fauxTelephone(serveur), await fauxTelephone(serveur)];
  await B.db.putTrials([{ id: 'psy-1', ts: T0, result: 'plus' }]);
  assert.equal((await B.syncNowWithTeam()).premierEnvoi, true, 'salon vide : on le dit (A04-22)');
  for (const status of [500, 403, 429, 404]) {
    serveur.avant = async (nom) => (nom.endsWith('_get') ? { status } : null);
    await assert.rejects(A.syncNowWithTeam(), (e) => !/\{|JSON|fetch|\d{3}/.test(e.message), 'une phrase simple');
    assert.equal(paquet(serveur).trials.length, 1, `lecture en erreur ${status} : rien n’est envoyé (A04-04)`);
  }
  serveur.avant = async (nom) => (nom.endsWith('_put') ? { status: 400, data: { code: 'P0001', message: 'Lien révoqué : créez une nouvelle clé familiale, puis partagez-la.' } } : null);
  await assert.rejects(A.syncNowWithTeam(), /^Error: Lien révoqué : créez une nouvelle clé familiale, puis partagez-la\.$/);
  serveur.avant = async () => { throw new TypeError('Failed to fetch'); };
  await assert.rejects(A.syncNowWithTeam(), /Impossible de joindre le serveur\. Vérifiez la connexion internet\./);
  serveur.avant = async () => null;
  serveur.requetes.length = 0;
  const [un, deuxieme] = await Promise.all([A.syncNowWithTeam(), A.syncNowWithTeam()]);
  assert.equal(un, deuxieme);
  assert.equal(serveur.requetes.filter((r) => r.nom.endsWith('_put')).length, 1, 'deux touchers, un seul envoi (A04-48)');
  assert.ok(serveur.requetes.every((r) => r.url.includes('/rpc/') && !r.url.includes('?')), 'jamais d’accès direct à la table (A04-50)');
  ok('lecture ratée : rien n’est envoyé ; phrases simples ; un seul envoi à la fois');
}
{ // Arrêt demandé, clé changée ou Mode équipe coupé pendant l'envoi (A04-33).
  for (const couper of [(A) => A.arreterSynchro(), async (A) => { A.equipe = false; }, (A) => A.saveCloudSyncConfig({ familyKey: 'KALI-SYNC-NEUV-NEUV-2345' })]) {
    const serveur = fauxServeur();
    const A = await fauxTelephone(serveur);
    let fait = null;
    serveur.avant = async (nom) => { if (nom.endsWith('_get') && !fait) { fait = couper(A); await new Promise((r) => { setTimeout(r, 5); }); } return null; };
    await assert.rejects(A.syncNowWithTeam());
    await fait;
    assert.equal(serveur.salons.size, 0, 'aucune copie redéposée');
  }
  ok('synchro arrêtée en route : elle ne redépose rien');
}
{ // Taille (A04-15), délai (A04-16) et vrai chiffrement.
  const gros = { schema: 'x', trials: Array.from({ length: 12000 }, (_, i) => ({ id: `t${i}`, ts: i, note: 'x'.repeat(400) })), scheduleLogs: [] };
  const { payload, retires, passe } = fusion.alleger(gros);
  assert.ok(passe && retires > 0 && payload.trials[0].ts === retires && payload.trials.at(-1).ts === 11999, 'les plus anciens restent dans le téléphone');
  assert.ok(fusion.tailleDuPaquet(payload) <= fusion.PAQUET_MAX);
  const serveur = fauxServeur();
  const A = await fauxTelephone(serveur, { chiffre: true });
  await A.db.putCards([carte('u-1', 'Un', { photo: image(5200000) })]);
  const res = await A.syncNowWithTeam({ includeMedia: true });
  assert.equal(res.photosRetirees, true, 'trop de photos : le reste part, et on le dit');
  const bundle = [...serveur.salons.values()][0].contenu;
  assert.ok(!JSON.stringify(bundle).includes('u-1'));
  assert.equal((await A.decryptSyncBundle(bundle, CLE)).cards[0].id, 'u-1');
  await assert.rejects(A.decryptSyncBundle(bundle, 'KALI-SYNC-AUTR-EEEE-2345'));
  ok('dossier trop gros : les photos, puis les plus anciens essais, restent dans le téléphone');
}

// ---------- 6. Clé et lien ----------
{
  for (const [hash, cle, reste] of [
    ['#key=KALI-SYNC-AAAA-BBBB-CCCC', 'KALI-SYNC-AAAA-BBBB-CCCC', ''], ['#key=kali-sync-aaaa-bbbb-cccc).', 'KALI-SYNC-AAAA-BBBB-CCCC', ''],
    ['#key=notre%20maison%20bleue%202026', 'notre maison bleue 2026', ''], ['#key=KALI-MaisonBleue-2026', 'KALI-MaisonBleue-2026', ''],
    ['#grille=a%2Bb&key=KALI-PRO-AAAA-BBBB-CCCC', 'KALI-PRO-AAAA-BBBB-CCCC', '#grille=a%2Bb'], ['#key=KALI-SYNC-AAAA-BBBB-CCCC&grille=1', 'KALI-SYNC-AAAA-BBBB-CCCC', '#grille=1'], ['#grille=1', '', '#grille=1'],
  ]) { const lien = lireCleDuLien(hash); assert.deepEqual([lien.cle, lien.reste], [cle, reste], hash); }
  const serveur = fauxServeur();
  const A = await fauxTelephone(serveur, { cle: null });
  A.equipe = false;
  assert.equal((await A.getCloudSyncConfig()).familyKey, '', 'Socle clinique : aucune clé fabriquée (A04-32)');
  A.equipe = true;
  await A.saveCloudSyncConfig({ familyKey: ' kali-sync-aaaa-bbbb-cccc ' });
  assert.equal((await A.getCloudSyncConfig()).familyKey, 'KALI-SYNC-AAAA-BBBB-CCCC', 'A04-22');
  await assert.rejects(A.saveCloudSyncConfig({ supabaseUrl: 'abc' }), /adresse du serveur/);
  const recus = [];
  A.recevoirLien = (demande) => recus.push(demande);
  A.location.hash = '#key=KALI-SYNC-PIEG-PIEG-PIEG';
  A.history = { replaceState: (_a, _b, url) => { A.location.hash = url.includes('#') ? url.slice(url.indexOf('#')) : ''; } };
  await A.initCloudSyncFromUrlAndAuto();
  const cfg = await A.getCloudSyncConfig();
  assert.deepEqual([cfg.familyKey, cfg.autoSyncWifi, serveur.requetes.length, A.location.hash, recus.length], ['KALI-SYNC-AAAA-BBBB-CCCC', false, 0, '', 1], 'un lien ne change rien tout seul (A04-03, A05-05)');
  await recus[0].enregistrer();
  assert.deepEqual([(await A.getCloudSyncConfig()).familyKey, (await A.getCloudSyncConfig()).autoSyncWifi, serveur.requetes.length], ['KALI-SYNC-PIEG-PIEG-PIEG', false, 0], 'après le oui : la clé seulement, rien ne part');
  ok('clé et lien : toutes les formes lues, rien ne change sans réponse, l’envoi automatique reste éteint');
}
{ // Copie à effacer plus tard (A04-05) : la clé est oubliée hors ligne, puis « Effacer » retire quand même la copie.
  const serveur = fauxServeur();
  const A = await fauxTelephone(serveur, { cohorte: true });
  await A.syncNowWithTeam();
  await A.avantOubli(await A.getCloudSyncConfig({ creer: false }));
  await A.db.setSetting('cloudSyncConfig', { familyKey: '' }); await A.db.setSetting('familyAesKey', ''); await A.db.setSetting('cloudSyncLastState', null);
  assert.ok(!JSON.stringify([...A.db.settings]).includes(CLE), 'la clé oubliée n’est gardée nulle part');
  assert.equal(await A.deleteEncryptedRelayBundle(), true);
  assert.equal(serveur.salons.size, 0);
  assert.equal(await A.dejaEnvoye(), false);
  ok('relais oublié sans Internet : la copie du serveur reste effaçable');
}

// ---------- 7. Étude ----------
{
  const serveur = fauxServeur();
  const [A, B] = [await fauxTelephone(serveur, { cohorte: true }), await fauxTelephone(serveur, { cohorte: true })];
  await A.db.setSetting('clinicalCohortOptIn', true);
  await A.syncNowWithTeam();
  assert.equal(serveur.cohorte.size, 0, 'accord donné à l’ancienne phrase : rien ne part avant un nouveau oui (A04-31)');
  for (const t of [A, B]) await t.db.setSetting('clinicalCohortConsent', 2);
  await A.syncNowWithTeam();
  await new Promise((r) => { setTimeout(r, 3); });
  await B.syncNowWithTeam(); await B.db.setSetting('clinicalCohortOptIn', true);
  for (const t of [B, A, B, A]) await t.syncNowWithTeam();
  assert.equal(serveur.cohorte.size, 1, 'deux téléphones, un seul enfant, une seule ligne (A04-38)');
  await A.saveCloudSyncConfig({ familyKey: 'KALI-SYNC-NEUV-NEUV-2345' });
  await A.db.putAbcLogs([{ id: 'abc', ts: T0, day: 'x' }]);
  assert.equal((await A.syncNowWithTeam()).etude, 'ok', 'clé changée : les scores se mettent toujours à jour (A04-09)');
  assert.equal([...serveur.cohorte.values()][0].contenu.abcTotalEpisodes, 1);
  assert.deepEqual({ ...(await A.withdrawClinicalCohortData()) }, { retire: true, dejaEnvoye: true });
  assert.equal(serveur.cohorte.size, 0);
  serveur.avant = async (nom) => (nom === 'kalimati_cohort_put' ? { status: 403 } : null);
  await A.db.setSetting('clinicalCohortOptIn', true);
  assert.equal((await A.syncNowWithTeam()).etude, 'refuse', 'refus du serveur : dit, pas caché');
  assert.ok(A.journal.includes('cohort_put_403'));
  // Une ligne d'avant le Lot AL, signée avec la clé familiale, puis la clé change : elle reste modifiable et effaçable.
  serveur.avant = async () => null;
  const C = await fauxTelephone(serveur, { cohorte: true });
  const { default: vm } = await import('node:vm');
  const ancien = await vm.runInContext('jetonFamilial', C)(CLE);
  for (const [k, v] of [['clinicalCohortOldIdCleaned', true], ['clinicalCohortRandomId', 'KALI-C-AAAA-BBBB-CCCC'], ['clinicalCohortOptIn', true], ['clinicalCohortConsent', 2]]) await C.db.setSetting(k, v);
  await serveur.fetch('x/kalimati_cohort_put', { body: JSON.stringify({ p_cohort_id: 'KALI-C-AAAA-BBBB-CCCC', p_metrics: {}, p_write_token: ancien }) });
  await C.saveCloudSyncConfig({ familyKey: 'KALI-SYNC-AUTR-AUTR-2345' });
  assert.equal((await C.syncNowWithTeam()).etude, 'ok');
  assert.equal((await C.withdrawClinicalCohortData()).retire, true);
  const D = await fauxTelephone(serveur, { cohorte: true });
  assert.deepEqual({ ...(await D.withdrawClinicalCohortData()) }, { retire: false, dejaEnvoye: false });
  await D.db.putOrthoLogs([1, 1, 1, 1, 1, 3, 3, 3, 3, 3].map((mlu, i) => ({ id: `o${i}`, ts: i + 1, mlu })));
  for (const [age, tranche] of [['30 mois', '< 4 ans'], ['2018', 'Non renseigné'], ['6 ans', '4-6 ans'], ['12', '10-12 ans']]) { D.profile.age = age; assert.equal((await D.computeClinicalCohortMetrics()).ageGroup, tranche, age); }
  const m = await D.computeClinicalCohortMetrics();
  assert.deepEqual([m.mluBaseline, m.mluCurrent, m.mluGain], [1, 3, 2], 'début et récent ne partagent aucune note (A04-30)');
  ok('étude : accord redemandé, une ligne par enfant, retrait possible après un changement de clé, âge et langage justes');
}

// ---------- 8. Délai de téléchargement (A04-20) et compteur (A04-08, A04-29) ----------
{
  const flux = (morceaux, ms, fin = true) => new Response(new ReadableStream({ async start(c) { for (const m of morceaux) { await new Promise((r) => { setTimeout(r, ms); }); c.enqueue(new TextEncoder().encode(m)); } if (fin) c.close(); } }), { headers: { 'Content-Type': 'text/plain' } });
  const vrai = globalThis.fetch;
  try {
    globalThis.fetch = async () => flux(['a'], 1, false);
    await assert.rejects(fetchWithTimeout('x', {}, 60), /fetch_timeout/, 'le serveur se tait au milieu : le délai coupe');
    globalThis.fetch = async () => flux(['a', 'b', 'c', 'd'], 30);
    assert.equal(await (await fetchWithTimeout('x', {}, 80)).text(), 'abcd', 'lent mais il avance : jamais coupé');
  } finally { globalThis.fetch = vrai; }
  ok('téléchargement : le délai couvre aussi la suite, sans couper ce qui avance');
}
{
  const { default: vm } = await import('node:vm');
  const { sansImports } = await import('./sync-contexte.mjs');
  const telephone = new Map();
  const ouvrir = (base, { etude = false, garde = true } = {}) => {
    const envois = [];
    const c = { envois, db: { getSetting: async (k) => base.get(k), setSetting: async (k, v) => { base.set(k, v); } }, KalimatiStorage: { getItem: (k) => telephone.get(k) ?? null, setItem: (k, v) => { if (!garde) return false; telephone.set(k, v); return true; } },
      listChildren: () => [{ id: 'main' }], activeChildId: () => 'main', dbNameFor: (id) => id, DEFAULT_SUPABASE_URL: 'https://x', DEFAULT_SUPABASE_PUBLISHABLE_KEY: 'k', isTrial: () => false, isForcedOffline: () => etude, isFallbackMode: () => false, isNativeApp: () => false,
      LOG_TYPES: {}, logDiagnostic: () => {}, fetchWithTimeout: async (_u, o) => { envois.push(JSON.parse(o.body).p_kind); return { ok: true, status: 200 }; }, location: { hostname: 'app.kalimati.ma' }, navigator: { onLine: true, userAgent: 'iPhone' },
      setTimeout: (f) => setTimeout(f, 0), clearTimeout, console };
    vm.runInContext(sansImports(lire('modules/install-count.js')), vm.createContext(c));
    return c;
  };
  const attendre = () => new Promise((r) => { setTimeout(r, 40); });
  const enfant1 = new Map();
  let c = ouvrir(enfant1, { etude: true });
  assert.equal((await c.setInstallCountRefused(true)).ecrit, true, 'refus en mode étude : enregistré');
  c = ouvrir(new Map()); c.startInstallCount(); await attendre();
  assert.deepEqual(c.envois, [], 'deuxième enfant : le refus du téléphone vaut toujours');
  telephone.clear();
  c = ouvrir(new Map([['installCount', { refused: true }]])); c.startInstallCount(); await attendre();
  assert.deepEqual(c.envois, [], 'ancien réglage refusé : repris');
  telephone.clear();
  c = ouvrir(new Map()); c.startInstallCount(); await attendre();
  assert.deepEqual(c.envois, ['ouverture']);
  c = ouvrir(new Map()); c.startInstallCount(); await attendre();
  assert.deepEqual(c.envois, [], 'un téléphone ne compte qu’une fois, même avec un deuxième enfant');
  telephone.clear();
  c = ouvrir(new Map(), { garde: false }); c.startInstallCount(); await attendre();
  assert.deepEqual(c.envois, [], 'rien ne peut être gardé : rien ne part');
  assert.equal((await c.setInstallCountRefused(true)).ecrit, false, 'et l’écran saura que le choix n’est pas gardé');
  ok('compteur : un état par téléphone, refus jamais oublié');
}
console.log(`✅ Lot AL, groupe A04 : ${faits} groupes d’essais, deux téléphones, deux sens, deux fois.`);
process.exit(0);
