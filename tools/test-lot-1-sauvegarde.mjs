// test-lot-1-sauvegarde.mjs — Lot 1 (11.18), point 1.h : une sauvegarde sans les photos ni les voix le dit partout, même le lendemain.
// Trois étages : la règle seule, l'écriture et la lecture dans la mémoire du téléphone, puis la vraie application (page-factice.mjs), écran par écran.
// Usage : node tools/test-lot-1-sauvegarde.mjs. Chaque partie échoue sur la 11.15. Tout est inventé : aucun enfant réel.
import fs from 'node:fs';
import { dodo, garder, lire, magasins, ouvrirLApplication, poser, regle } from './page-factice.mjs';

const erreurs = []; let controles = 0; let enCours = '';
const vrai = (ok, message) => { controles += 1; if (!ok) erreurs.push(`${enCours} : ${message}`); return Boolean(ok); };
const egal = (a, b, message) => vrai(JSON.stringify(a) === JSON.stringify(b), `${message} : « ${JSON.stringify(a)} » au lieu de « ${JSON.stringify(b)} »`);
const M = (f) => import(`../modules/${f}.js`).catch(() => ({}));
const partie = async (nom, faire) => { enCours = nom; const avant = erreurs.length; try { await faire(); } catch (e) { erreurs.push(`${nom} : arrêt — ${String(e?.stack || e).split('\n').slice(0, 2).join(' ')}`); } console.log(`${erreurs.length === avant ? '✅' : '❌'} ${nom}`); };
const JOUR = 86400000; const MAINTENANT = Date.now(); const MINUIT = new Date(MAINTENANT).setHours(0, 0, 0, 0);
// Une minute avant, sans changer de jour : juste après minuit, « il y a 0 jour » tombait hier.
const il = (n) => MAINTENANT - n * JOUR - Math.min(60000, MAINTENANT - MINUIT);
const { etatSauvegarde, rappelNecessaire, PLUS_TARD_JOURS } = await M('backup-reminder');

await partie('la règle : quatre états, et jamais rassurée à tort', async () => {
  if (!vrai(etatSauvegarde, 'la règle existe')) return;
  const dit = (o) => { const e = etatSauvegarde({ now: MAINTENANT, ...o }); return [e.etat, e.days, e.late, e.mediasDays, e.manque]; };
  const c = (at, medias, mediasAt = null) => ({ at, medias, mediasAt });
  egal(dit({}), ['jamais', null, true, null, null], 'aucune sauvegarde');
  egal(dit({ at: il(0), contenu: c(il(0), true, il(0)) }), ['complete', 0, false, null, null], 'avec les photos');
  egal(dit({ at: il(1), contenu: c(il(1), false) }), ['sans', 1, false, null, 'medias'], 'sans les photos, le lendemain');
  egal(dit({ at: il(1), contenu: c(il(1), false), manque: 'rien' }), ['complete', 1, false, null, null], 'rien à perdre : aucune alerte');
  egal(dit({ at: il(1), contenu: c(il(1), false), manque: 'fiche' }), ['sans', 1, false, null, 'fiche'], 'seule la fiche « Sur moi » manque');
  // L'ordre des sauvegardes.
  egal(dit({ at: il(0), contenu: c(il(0), false, il(3)) }), ['complete', 0, false, 3, null], 'complète il y a 3 jours, puis une sans photos : les photos sont gardées, à leur date');
  egal(dit({ at: il(0), contenu: c(il(0), false, il(13)) }), ['complete', 0, false, 13, null], '13 jours : encore gardées');
  egal(dit({ at: il(0), contenu: c(il(0), false, il(14)) }), ['sans', 0, false, 14, 'medias'], '14 jours : à refaire, comme le reste');
  // La date sans le contenu, ou l'inverse.
  egal(dit({ at: il(2) }), ['inconnue', 2, false, null, null], 'date d’avant la mise à jour : la date, rien sur les photos');
  egal(dit({ at: il(2), contenu: c(il(9), true, il(9)) }), ['inconnue', 2, false, null, null], 'un contenu qui ne va pas avec la date ne compte pas');
  egal(dit({ at: il(2), contenu: c(il(2), null) }), ['inconnue', 2, false, null, null], 'des photos illisibles, absentes du fichier : rien d’affirmé');
  egal(dit({ contenu: c(il(1), true, il(1)) }), ['jamais', null, true, null, null], 'un contenu sans date ne rassure pas');
  for (const abime of ['oui', 1, {}, { at: il(2) }, { at: il(2), medias: 'true' }]) egal(dit({ at: il(2), contenu: abime })[0], 'inconnue', `contenu abîmé (${JSON.stringify(abime)})`);
  // Le rappel.
  const e = (j, medias) => etatSauvegarde({ at: il(j), contenu: c(il(j), medias), now: MAINTENANT }); const r = (etat, plusTardAt, parent = true) => rappelNecessaire(etat, { parent, plusTardAt, now: MAINTENANT });
  egal(PLUS_TARD_JOURS, 7, '« Plus tard » laisse une semaine');
  egal([r(e(1, false)), r(e(1, true)), r(e(14, true)), r(e(14, false)), r(e(1, false), 0, false)], ['medias', null, 'date', 'date', null], 'le rappel qui convient, jamais côté enfant');
  egal([r(e(1, false), il(0)), r(e(6, false), il(6)), r(e(8, false), il(7))], [null, null, 'medias'], '« Plus tard » : sept jours, puis il revient');
  egal(r(e(14, false), il(0)), 'date', '« Plus tard » ne cache jamais le rappel des 14 jours');
  egal(r(e(1, false), MAINTENANT + 3 * JOUR), 'medias', 'heure du téléphone reculée : le rappel n’est pas perdu');
});

// ---------- La vraie application ----------
const rangement = new Map(); globalThis.localStorage = { getItem: (k) => rangement.get(k) ?? null, setItem: (k, v) => rangement.set(k, String(v)), removeItem: (k) => rangement.delete(k) };
const veilleurs = []; poser('MutationObserver', class { constructor(f) { this.f = f; } observe() { veilleurs.push(this.f); } disconnect() {} }); // l'en-tête de la section recopie la barre
const app = await ouvrirLApplication({ lang: 'fr' }); const { state } = app; const $ = (id) => document.getElementById(id);
const texte = (n) => (n?.textContent || '').replace(/[\s\u2066-\u2069]+/g, ' ').trim();
const jusque = async (test, ms = 3000) => { for (let i = 0; i < ms / 20; i += 1) { if (await test()) return true; await dodo(20); } return false; };
const db = await import('../db.js'); const E = await M('etat-sauvegarde'); const vue = $('view');
const son = () => new Blob(['voix'], { type: 'audio/webm' }); const photo = () => new Blob(['photo'], { type: 'image/jpeg' });
const vider = () => { for (const m of ['cards', 'visual_overrides', 'schedule_config']) magasins[m]?.clear(); for (const k of ['aboutMe', 'visualScenes', 'lastBackupAt', 'lastBackupContent', 'backupMediaLaterAt', 'backupMediaLaterAt']) magasins.settings.delete(k); for (const k of [...magasins.settings.keys()]) if (/^sceneImage/.test(k)) magasins.settings.delete(k); };
const carte = (plus) => ({ id: 'c-essai', fr: 'Balançoire', dr: 'jou3lila', cat: 'jouer', emoji: '🛝', ...plus });

await partie('ce qui serait perdu : la famille, jamais les images de Kalimati', async () => {
  if (!vrai(E.lireEtat && E.noterSauvegarde, 'la lecture et l’écriture existent')) return;
  const { sceneImageKey, cleanScenes } = await import('../modules/scenes.js'); const scene = cleanScenes([{ id: 'sc1', title: 'La cuisine', size: 4, cells: { 0: 'verre' } }]);
  const CAS = [
    ['aucune photo à elle', async () => { await db.putCard(carte()); }, 'complete', null],
    ['une photo de Kalimati téléchargée (ARASAAC)', async () => { (magasins.visual_overrides ||= new Map()).set('x', { id: 'x', blob: photo(), meta: { source: 'arasaac' } }); }, 'complete', null],
    ['une photo de carte', () => db.putCard(carte({ photo: photo() })), 'sans', 'medias'],
    ['une vidéo de carte', () => db.putCard(carte({ video: new Blob(['v'], { type: 'video/mp4' }) })), 'sans', 'medias'],
    ['une voix de carte', () => db.putCard(carte({ audios: { fr: son() } })), 'sans', 'medias'],
    ['une voix de carte, ancienne forme', () => { magasins.cards.set('c-vieux', carte({ id: 'c-vieux', audioDr: son() })); }, 'sans', 'medias'],
    ['une image remplacée', () => { (magasins.visual_overrides ||= new Map()).set('y', { id: 'y', blob: photo(), meta: { source: 'camera' } }); }, 'sans', 'medias'],
    ['une photo dans la journée', () => { (magasins.schedule_config ||= new Map()).set('prefs', { id: 'prefs', steps: [{ id: 'a', photo: photo() }] }); }, 'sans', 'medias'],
    ['une scène', async () => { await db.setSetting('visualScenes', [{ id: 'sc1', title: 'La cuisine', size: 4, cells: { 0: 'verre' } }]); await db.setSetting(sceneImageKey(scene[0]?.id || 'sc1'), photo()); }, 'sans', 'medias'],
    ['la fiche « Sur moi »', () => db.setSetting('aboutMe', { calme: 'Une couverture' }), 'sans', 'fiche'],
    ['la fiche « Sur moi », vide', () => db.setSetting('aboutMe', { calme: ' ' }), 'complete', null],
  ];
  for (const [nom, faire, etat, manque] of CAS) { vider(); await faire(); await E.noterSauvegarde({ medias: false }); const e = await E.lireEtat(); egal([e.etat, e.manque], [etat, manque], nom); }
  // On s'arrête à la première : l'accueil n'attend pas des centaines de fiches.
  vider(); magasins.cards.set('a', carte({ id: 'a', photo: photo() })); let lues = 0; for (let i = 0; i < 500; i += 1) magasins.cards.set(`b${i}`, { get id() { lues += 1; return `b${i}`; }, fr: 'x' });
  vrai(await db.auMoinsUne('cards', (c) => { if (c.photo) return true; void c.id; return false; }), 'la première est trouvée'); egal(lues, 0, 'aucune autre fiche n’est lue'); vider();
  // La lecture échoue : on ne dit jamais que tout va bien.
  await db.putCard(carte({ photo: photo() })); await E.noterSauvegarde({ medias: false }); const table = magasins.schedule_config; magasins.cards.clear();
  Object.defineProperty(magasins, 'schedule_config', { configurable: true, get() { throw new Error('panne'); } }); const e = await E.lireEtat(); Object.defineProperty(magasins, 'schedule_config', { configurable: true, writable: true, enumerable: true, value: table || new Map() });
  egal([e.etat, e.manque], ['sans', 'medias'], 'une panne en cherchant');
});

await partie('la date et le contenu s’écrivent ensemble, et une complète n’est pas oubliée', async () => {
  if (!vrai(E.noterSauvegarde, 'l’écriture existe')) return;
  vider(); await db.putCard(carte({ photo: photo() })); let prevenus = 0; const oreille = () => { prevenus += 1; }; document.addEventListener('kalimati-sauvegarde-faite', oreille);
  await E.noterSauvegarde({ medias: true }, il(20)); egal([regle('lastBackupAt'), regle('lastBackupContent')], [il(20), { at: il(20), medias: true, mediasAt: il(20) }], 'complète');
  await E.noterSauvegarde({ medias: false }, il(9)); egal(regle('lastBackupContent'), { at: il(9), medias: false, mediasAt: il(20) }, 'une sans photos garde la date des photos');
  const e = await E.lireEtat(MAINTENANT); egal([e.etat, e.days, e.mediasDays], ['sans', 9, 20], 'vingt jours : à refaire');
  await E.noterSauvegarde({ medias: true, illisibles: 2 }, il(1)); egal(regle('lastBackupContent'), { at: il(1), medias: null, mediasAt: il(20) }, 'des photos illisibles : pas « complète »'); egal((await E.lireEtat(MAINTENANT)).etat, 'inconnue', 'et rien d’affirmé');
  egal(prevenus, 3, 'les écrans ouverts sont prévenus'); document.removeEventListener('kalimati-sauvegarde-faite', oreille);
  // Le téléphone refuse d'écrire : ni la date ni le contenu ne changent, et aucun écran n'est prévenu.
  const { EXPORTED_SETTINGS } = await import('../modules/donnees-famille.js'); for (const k of ['lastBackupAt', 'lastBackupContent', 'backupMediaLaterAt']) vrai(!EXPORTED_SETTINGS.includes(k), `${k} ne part jamais dans une sauvegarde`);
});

// Les six endroits, lus dans la vraie application.
const tousLesEcrans = async ({ lang = 'fr' } = {}) => {
  state.lang = lang; const s = await import('../modules/section-i18n.js'); s.setActiveLang(lang);
  state.parent = true; app.openSpace('home'); app.renderAll(); await dodo(80); await jusque(() => vue.querySelector('.adult-door-note') && texte(vue.querySelector('.adult-door-note')), 1500);
  document.dispatchEvent({ type: 'kalimati-sauvegarde-faite' }); await dodo(150); for (const f of veilleurs) f([]);
  const lu = { accueil: texte(vue.querySelector('.adult-door-note')), accueilFort: vue.querySelector('.adult-door-note')?.classList.contains('late'), pastille: texte($('backup-pill-label')), barre: texte($('backup-age')), barreFort: $('backup-age')?.classList.contains('late'), entete: texte(document.querySelector('.hub-sauvegarde .hub-note')), rappel: texte($('backup-reminder')) };
  app.openSpace('progress'); app.renderAll(); const kpi = () => vue.querySelectorAll('.pg-kpi').find((n) => /Sauvegarde/.test(texte(n))); await jusque(kpi, 4000); lu.progres = texte(kpi()); lu.progresFort = kpi()?.classList.contains('due'); return lu;
};
const PLACES = ['accueil', 'pastille', 'barre', 'entete', 'rappel', 'progres'];
// Un état est posé comme une vraie sauvegarde l'aurait écrit.
const poserEtat = async ({ jours, medias, mediasJours = null, avec = photo() }) => { vider(); await db.putCard(carte(avec ? { photo: avec } : {})); garder('lastBackupAt', il(jours)); if (medias !== undefined) garder('lastBackupContent', { at: il(jours), medias, mediasAt: mediasJours === null ? null : il(mediasJours) }); };

await partie('le lendemain, sans les photos : les six endroits le disent', async () => {
  await poserEtat({ jours: 1, medias: false }); const l = await tousLesEcrans();
  egal(l.accueil, 'Sauvegardé, sans les photos ni les voix', 'accueil'); vrai(l.accueilFort, 'accueil : écrit plus fort');
  egal(l.pastille, 'Sauvegarde · partielle', 'pastille du haut'); egal(l.barre, '⚠️ Dernière sauvegarde : hier, sans les photos ni les voix.', 'Réglages parent'); vrai(l.barreFort, 'Réglages parent : écrit plus fort');
  vrai(/sans les photos ni les voix/.test(l.entete), `en-tête de la section (${l.entete})`); vrai(/^Sauvegardé, sans les photos ni les voix\. ?Ajouter et sauvegarder ?Plus tard$/.test(l.rappel), `rappel (${l.rappel})`);
  vrai(/1 j/.test(l.progres) && /Sans les photos ni les voix/.test(l.progres) && l.progresFort, `Progrès (${l.progres})`);
  for (const lang of ['dr', 'ar']) { const d = await tousLesEcrans({ lang }); for (const k of PLACES.filter((x) => x !== 'entete')) vrai(/[\u0600-\u06ff]/.test(d[k]) && !/[a-zà-ÿ]/i.test(d[k].replace(/^Sauvegarde(?=\S)/, '')), `${k} (${lang}) : pas un mot de français (${d[k]})`); }
  for (const k of PLACES) vrai(!/✅|récente|Sauvegardé hier|il y a 1 jour/.test(l[k]), `${k} : ne rassure pas (${l[k]})`);
});
await partie('une famille sans photo ni voix à elle : aucune alerte', async () => {
  await poserEtat({ jours: 1, medias: false, avec: null }); const l = await tousLesEcrans(); vrai(E.lireEtat, 'la règle est branchée');
  egal([l.accueil, l.pastille, l.barre, l.rappel], ['Sauvegarde il y a 1 jour', 'Sauvegarde · il y a 1 j', '✅ Dernière sauvegarde : il y a 1 jour.', ''], 'comme avant'); vrai(/Sauvegarde récente/.test(l.progres) && !l.progresFort && !l.accueilFort, `Progrès (${l.progres})`);
});
await partie('complète, puis une sans photos : rien n’est oublié, rien n’est caché', async () => {
  await poserEtat({ jours: 0, medias: false, mediasJours: 3 }); let l = await tousLesEcrans();
  egal(l.barre, '✅ Dernière sauvegarde : aujourd’hui. Photos et voix : il y a 3 jours.', 'Réglages parent donne les deux dates'); egal([l.accueil, l.rappel], ['Sauvegardé aujourd’hui', ''], 'pas d’alerte');
  await poserEtat({ jours: 1, medias: false, mediasJours: 20 }); l = await tousLesEcrans();
  egal(l.accueil, 'Photos et voix sauvegardées il y a 20 jours', 'accueil, photos anciennes'); vrai(/Photos et voix à refaire/.test(l.progres), `Progrès (${l.progres})`); vrai(/^Photos et voix sauvegardées il y a 20 jours\./.test(l.rappel), `rappel (${l.rappel})`);
});
await partie('complète, ancienne, jamais, 14 jours : les bons mots', async () => {
  await poserEtat({ jours: 0, medias: true, mediasJours: 0 }); let l = await tousLesEcrans(); egal([l.accueil, l.pastille, l.barre, l.rappel], ['Sauvegardé aujourd’hui', 'Sauvegarde · aujourd’hui', '✅ Sauvegardé aujourd’hui.', ''], 'complète');
  await poserEtat({ jours: 3 }); l = await tousLesEcrans(); egal([l.accueil, l.barre, l.rappel], ['Sauvegarde il y a 3 jours', '✅ Dernière sauvegarde : il y a 3 jours.', ''], 'date d’une ancienne version'); for (const k of PLACES) vrai(!/photo|voix/i.test(l[k]), `${k} : rien n’est affirmé sur les photos`);
  await poserEtat({ jours: 15, medias: false }); l = await tousLesEcrans(); egal(l.barre, '⚠️ Dernière sauvegarde : il y a 15 jours, sans les photos ni les voix.', '15 jours : la barre dit les deux'); vrai(/Dernière sauvegarde il y a 15 jours|15 jours/.test(l.rappel) && !/Plus tard/.test(l.rappel), `le rappel des 14 jours passe devant (${l.rappel})`); vrai(/À refaire bientôt/.test(l.progres), 'Progrès : à refaire');
  vider(); l = await tousLesEcrans(); vrai(/Jamais/.test(l.accueil) && /jamais/.test(l.pastille) && /Jamais/.test(l.barre) && /^Jamais sauvegardé sur ce téléphone\./.test(l.rappel) && /Jamais/.test(l.progres), `jamais (${JSON.stringify(l)})`);
  await poserEtat({ jours: 1, medias: false, avec: null }); await db.setSetting('aboutMe', { calme: 'Une couverture' }); l = await tousLesEcrans(); egal([l.accueil, l.barre], ['Sauvegardé, sans la fiche « Sur moi »', '⚠️ Dernière sauvegarde : hier, sans la fiche « Sur moi ».'], 'seule la fiche manque : elle est nommée');
});
// « 5 يوم » n'existe pas : le mot change avec le nombre, à chacun des six endroits, que des photos manquent ou non.
await partie('1, 2, 5, 12 et 100 jours : le bon mot en arabe et en darija, aux six endroits', async () => {
  const mots = { ar: { 1: ['يوم واحد', 'أمس'], 2: ['يومان', 'منذ يومين'], 5: ['5 أيام', 'منذ 5 أيام'], 12: ['12 يوما', 'منذ 12 يوما'], 100: ['100 يوم', 'منذ 100 يوم'] }, dr: { 1: ['يوم واحد', 'البارح'], 2: ['يوماين', 'هادي يوماين'], 5: ['5 أيام', 'هادي 5 أيام'], 12: ['12 يوم', 'هادي 12 يوم'], 100: ['100 يوم', 'هادي 100 يوم'] } };
  const fini = (phrase, mot) => new RegExp(`${mot}(?![\\u0621-\\u064a])`).test(phrase); // « 12 يوم » n'est pas « 12 يوما »
  for (const lang of ['ar', 'dr']) for (const [jours, [nombre, date]] of Object.entries(mots[lang])) for (const medias of [true, false]) {
    await poserEtat({ jours: Number(jours), medias, mediasJours: medias ? Number(jours) : null }); const d = await tousLesEcrans({ lang }); d.progres = texte(vue.querySelectorAll('.pg-kpi').find((n) => /Sauvegarde/.test(texte(n)))?.querySelector('.pg-k-value')); const nom = `${lang}, ${jours} jour(s), ${medias ? 'avec' : 'sans'} photos`;
    vrai(fini(d.progres, nombre), `Progrès, ${nom} (${d.progres})`); vrai(fini(d.barre, date), `Réglages parent, ${nom} (${d.barre})`);
    if (medias) for (const k of ['accueil', 'pastille']) vrai(fini(d[k], date), `${k}, ${nom} (${d[k]})`);
    if (Number(jours) >= 14) vrai(fini(d.rappel, date), `rappel, ${nom} (${d.rappel})`);
    for (const k of ['progres', 'barre', 'accueil', 'pastille']) vrai(!/[a-zà-ÿ]/i.test(d[k]), `${k}, ${nom} : pas un mot de français (${d[k]})`);
  }
});
await partie('« Plus tard » laisse une semaine, le mode enfant ne voit rien', async () => {
  await poserEtat({ jours: 1, medias: false }); await tousLesEcrans(); const plusTard = $('backup-reminder')?.querySelectorAll('button').find((b) => /Plus tard/.test(texte(b))); if (!vrai(plusTard, 'le bouton existe')) return;
  plusTard.click(); vrai(await jusque(() => regle('backupMediaLaterAt') > 0), 'c’est noté'); let l = await tousLesEcrans(); egal(l.rappel, '', 'le rappel part'); egal(l.accueil, 'Sauvegardé, sans les photos ni les voix', 'l’accueil dit toujours vrai');
  garder('backupMediaLaterAt', il(7)); l = await tousLesEcrans(); vrai(/Plus tard/.test(l.rappel), 'il revient après sept jours');
  garder('backupMediaLaterAt', il(0)); garder('lastBackupAt', il(14)); garder('lastBackupContent', { at: il(14), medias: false, mediasAt: null }); l = await tousLesEcrans(); vrai(/14 jours/.test(l.rappel), `les 14 jours passent quand même (${l.rappel})`);
  state.parent = false; app.renderAll(); document.dispatchEvent({ type: 'kalimati-sauvegarde-faite' }); await dodo(150); vrai(!$('backup-reminder') && $('backup-pill').hidden !== false && !/sans les photos/.test(texte(vue)), 'cadenas fermé : rien'); state.parent = true;
});

// ---------- Les deux chemins, du bouton à la phrase ----------
const trouve = async (dans) => { const b = () => dans().querySelectorAll('button').find((x) => /Je l’ai trouvé/.test(texte(x))); await jusque(b, 3000); b()?.click(); await dodo(200); };
await partie('« Sauvegarder », case vide puis cochée : la phrase suit, les écrans déjà ouverts aussi', async () => {
  await poserEtat({ jours: 5, medias: true, mediasJours: 20 }); await tousLesEcrans(); const panneau = () => $('backup-panel'); const enregistrer = () => panneau().querySelectorAll('button').find((b) => b.id === 'backup-save');
  const repondre = async (mot) => { const b = () => panneau().querySelectorAll('button').find((x) => texte(x).startsWith(mot)); vrai(await jusque(b, 3000), `la question des photos est posée (${mot})`); vrai(!enregistrer(), 'aucun fichier avant la réponse'); b()?.click(); }; // 01/01/2027 : la famille a une photo à elle, la case est vide
  $('backup-media').checked = false; $('export').click(); await repondre('Non'); vrai(await jusque(enregistrer, 5000), 'le fichier est prêt'); vrai(/cochez la case des photos et des voix/.test(texte(panneau())), `le panneau dit quelle case cocher (${texte(panneau()).slice(0, 200)})`); vrai(panneau().children.some((n) => n.tagName === 'P' && texte(n) === 'Sans les photos ni les voix'), 'et il dit, sans rien déplier, que les photos n’y sont pas'); vrai(!/exceptionnellement/.test(texte(panneau())), 'sans l’ancien texte');
  enregistrer()?.click(); await trouve(panneau); vrai(await jusque(() => regle('lastBackupContent')?.medias === false), 'le contenu est noté : sans photos'); egal(regle('lastBackupContent')?.at, regle('lastBackupAt'), 'avec la même date'); await dodo(200);
  vrai(/Photos et voix/.test(texte(vue.querySelectorAll('.pg-kpi').find((n) => /Sauvegarde/.test(texte(n))))), 'Progrès, ouvert dessous, change tout de suite');
  // Depuis le rappel : un geste, les photos y sont, la case ne bouge pas.
  const ajouter = $('backup-reminder')?.querySelectorAll('button').find((b) => /Ajouter et sauvegarder/.test(texte(b))); if (!vrai(ajouter, 'le rappel propose de les ajouter')) return;
  ajouter.click(); vrai(await jusque(enregistrer, 5000), 'un geste prépare le fichier'); vrai(/contient vos photos et vos voix/.test(texte(panneau())), 'avec les photos et les voix'); vrai(/Gardez-le en lieu sûr, et ne l’envoyez qu’à une personne de confiance/.test(texte(panneau())), 'et l’avertissement est là'); egal(Boolean($('backup-media').checked), false, 'la case reste décochée'); vrai(document.querySelector('.hub-sauvegarde')?.open, 'la section est ouverte');
  enregistrer()?.click(); await trouve(panneau); vrai(await jusque(() => regle('lastBackupContent')?.medias === true), 'noté : avec les photos'); await jusque(() => !$('backup-reminder'), 1000); vrai(!$('backup-reminder'), 'le rappel disparaît'); egal(texte($('backup-age')), '✅ Sauvegardé aujourd’hui.', 'la barre est à jour');
});
await partie('la sauvegarde chiffrée de Progrès écrit la même chose', async () => {
  await poserEtat({ jours: 1, medias: false }); await tousLesEcrans(); vrai(/rappel-medias/.test($('backup-reminder')?.className || ''), 'le rappel est là avant'); const { exportEncryptedBackup } = await import('../modules/admin-files.js'); const zone = document.createElement('div'); document.body.append(zone); poser('prompt', () => 'balancoire-verte-2026'); void exportEncryptedBackup({ zone });
  await trouve(() => zone);
  vrai(await jusque(() => regle('lastBackupContent')?.medias === true, 6000), `noté : avec les photos (${texte(zone).slice(0, 160)})`); egal(regle('lastBackupContent')?.at, regle('lastBackupAt'), 'avec la même date'); await dodo(200); vrai(!$('backup-reminder'), 'le rappel part'); zone.remove();
});

await partie('les phrases : quatre écritures, jamais « tout est sauvegardé », aucun mot français en darija', async () => {
  const { MESSAGES_ADULTES } = await M('messages-adultes'); const cles = Object.keys(MESSAGES_ADULTES || {}).filter((k) => k.startsWith('sauv_')); vrai(cles.length >= 19, `les phrases sont là (${cles.length})`);
  for (const k of cles) { const m = MESSAGES_ADULTES[k]; for (const e of ['fr', 'dr', 'dr-ar', 'ar']) vrai(m[e]?.trim(), `${k} (${e}) est écrite`); for (const e of ['dr-ar', 'ar']) vrai(!/[A-Za-zÀ-ÿ]/.test(m[e].replace(/\{\w+\}/g, '')), `${k} (${e}) : sans lettre latine`); vrai(!/tout est sauvegard|toutes vos données/i.test(m.fr), `${k} : ne promet pas tout`); const n = (e) => [...m[e].matchAll(/\{(\w+)\}/g)].map((x) => x[1]).sort().join(); for (const e of ['dr', 'dr-ar', 'ar']) egal(n(e), n('fr'), `${k} (${e}) : les mêmes trous`); }
  // Les nombres : l'arabe change de mot.
  if (!vrai(E.phraseBarre, 'les phrases se lisent')) return; const s = await import('../modules/section-i18n.js'); const barre = (jours) => E.phraseBarre({ etat: 'sans', manque: 'medias', days: jours, late: false, mediasDays: null });
  for (const [lang, attendus] of [['ar', { 0: 'اليوم', 1: 'أمس', 2: 'منذ يومين', 3: 'منذ 3 أيام', 10: 'منذ 10 أيام', 11: 'منذ 11 يوما', 103: 'منذ 103 أيام' }], ['dr', { 0: 'اليوم', 1: 'البارح', 2: 'هادي يوماين', 5: 'هادي 5 أيام', 13: 'هادي 13 يوم' }]]) { s.setActiveLang(lang); for (const [j, mot] of Object.entries(attendus)) vrai(barre(Number(j)).includes(mot), `${lang}, ${j} jours : « ${mot} » (${barre(Number(j))})`); } s.setActiveLang('fr');
  const page = lire('index.html'); vrai(/Ajouter aussi les photos et les voix/.test(page) && !/exceptionnellement/.test(page), 'la case ne décourage plus'); vrai(!/id="backup-media"[^>]*checked/.test(page), 'elle reste décochée par défaut'); vrai(/etat-sauvegarde\.js/.test(lire('sw.js')), 'le module marche sans internet');
  // Un septième endroit ? Personne d'autre ne lit la date.
  const lecteurs = fs.readdirSync(new URL('../modules/', import.meta.url)).filter((f) => f.endsWith('.js') && /getSettings?\([^)]*lastBackupAt/.test(lire(`modules/${f}`))); egal(lecteurs, ['etat-sauvegarde.js'], 'un seul module lit la date'); vrai(!/getSettings?\([^)]*lastBackupAt/.test(lire('app.js')), 'app.js non plus');
});

if (erreurs.length) { console.error(`❌ ${erreurs.length} défaut(s) sur ${controles} contrôles :\n   ${erreurs.slice(0, 60).join('\n   ')}`); process.exit(1); }
console.log(`✅ Lot 1, sauvegarde : ${controles} contrôles.`);
process.exit(0);
