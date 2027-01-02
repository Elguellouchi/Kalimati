// test-copie-claire.mjs — 01/01/2027 : une sauvegarde dit si elle est finie, le bouton qui reste, et si les photos sont dedans.
// Le départ : l'écran disait « ✅ prête » avant la fin, et la date restait vieille. Rien n'était gardé, rien ne le disait.
// La vraie application, dans la page factice (page-factice.mjs), chemin par chemin : site qui télécharge (Android), site qui partage (iPhone),
// applications des magasins (iPhone et Android), sauvegarde chiffrée de Progrès, retour après avoir quitté.
// Usage : node tools/test-copie-claire.mjs [nom d'une partie]. Chaque partie échoue sur le code d'avant (2bbbc6a). Tout est inventé.
import { dodo, garder, lire, magasins, ouvrirLApplication, poser, regle } from './page-factice.mjs';

const erreurs = []; let controles = 0; let enCours = '';
const vrai = (ok, message) => { controles += 1; if (!ok) erreurs.push(`${enCours} : ${message}`); return Boolean(ok); };
const egal = (a, b, message) => vrai(JSON.stringify(a) === JSON.stringify(b), `${message} : « ${JSON.stringify(a)} » au lieu de « ${JSON.stringify(b)} »`);
const M = (f) => import(`../modules/${f}.js`).catch(() => ({}));
const seule = process.argv[2] || '';
const partie = async (nom, faire) => { if (seule && !nom.includes(seule)) return; enCours = nom; const avant = erreurs.length; try { await faire(); } catch (e) { erreurs.push(`${nom} : arrêt — ${String(e?.stack || e).split('\n').slice(0, 3).join(' ')}`); } console.log(`${erreurs.length === avant ? '✅' : '❌'} ${nom}`); };
const JOUR = 86400000;

// ---------- Le téléphone : ce qu'il fait d'un fichier ----------
const sortis = []; // les noms des fichiers donnés au téléphone
globalThis.FileReader ??= class { readAsDataURL(blob) { blob.arrayBuffer().then((b) => { this.result = `data:application/json;base64,${Buffer.from(b).toString('base64')}`; this.onload(); }); } };
let feuille = 'gardee'; // ce que fait l'adulte dans la feuille de partage : 'gardee' ou 'fermee'
const TELEPHONES = {
  'site Android': () => { delete globalThis.Capacitor; delete navigator.canShare; delete navigator.share; navigator.userAgent = 'Mozilla/5.0 (Linux; Android 14) Chrome/130'; },
  'site iPhone': () => { delete globalThis.Capacitor; navigator.userAgent = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) Safari'; navigator.canShare = () => true; navigator.share = async ({ files }) => { if (feuille === 'fermee') throw Object.assign(new Error('annulé'), { name: 'AbortError' }); sortis.push(files[0].name); }; },
  'application iPhone': () => magasin('ios'), 'application Android': () => magasin('android'),
};
function magasin(plateforme) {
  TELEPHONES['site Android'](); navigator.userAgent = plateforme === 'ios' ? 'iPhone' : 'Android';
  globalThis.Capacitor = { isNativePlatform: () => true, getPlatform: () => plateforme, isPluginAvailable: () => true,
    nativePromise: async (plugin, methode, options) => { if (plugin === 'Filesystem') return { uri: `file:///cache/${options.path}` }; if (plugin === 'Share') { if (feuille === 'fermee') throw new Error('Share canceled'); sortis.push(options.files[0].split('/').pop()); } return {}; } };
}

// ---------- L'application ----------
const rangement = new Map(); globalThis.localStorage = { getItem: (k) => rangement.get(k) ?? null, setItem: (k, v) => rangement.set(k, String(v)), removeItem: (k) => rangement.delete(k) };
poser('MutationObserver', class { observe() {} disconnect() {} });
const alertes = []; poser('alert', (m) => alertes.push(String(m))); poser('prompt', () => 'balancoire-verte-2026');
const app = await ouvrirLApplication({ lang: 'fr' }); const { state } = app; const $ = (id) => document.getElementById(id); const vue = $('view');
const db = await import('../db.js'); const E = await M('etat-sauvegarde'); const S = await M('section-i18n'); const L = await import('../modules/languages.js'); const { msg, MESSAGES_ADULTES } = await M('messages-adultes');
const clicDeBase = HTMLElement.prototype.click; HTMLElement.prototype.click = function click(...a) { if (this.tagName === 'A' && this.download) { sortis.push(this.download); return undefined; } return clicDeBase.apply(this, a); };
const texte = (n) => (n?.textContent || '').replace(/[\s\u2066-\u2069]+/g, ' ').trim();
const jusque = async (test, ms = 4000) => { for (let i = 0; i < ms / 20; i += 1) { if (await test()) return true; await dodo(20); } return false; };
const photo = () => new Blob(['photo'], { type: 'image/jpeg' });
const CLES = ['aboutMe', 'visualScenes', 'lastBackupAt', 'lastBackupContent', 'lastBackupInside', 'backupMediaLaterAt', 'backupPending'];
const panneau = () => $('backup-panel'); const boutons = (zone = panneau()) => zone.querySelectorAll('button'); const suivant = () => $('backup-save');
const lisible = (n) => (n.nodeType === 3 ? n.nodeValue : n.tagName === 'DETAILS' && !n.open ? texteDe(n.querySelector('summary')) : (n.childNodes || []).map(lisible).join(' ')); const texteDe = (n) => n?.textContent || '';
const clair = (zone = panneau()) => texte({ textContent: lisible(zone) }); // ce qui se lit sans rien déplier
const bouton = (cle, zone = panneau()) => boutons(zone).find((b) => texte(b) === (MESSAGES_ADULTES?.[cle] ? texte({ textContent: msg(cle) }) : cle));
const { texteEcran, syncArabicScreen } = await import('../modules/ecran-arabe.js'); const { loadArabicTexts } = await import('../modules/texte-arabe.js');
// Ce que l'écran montre en darija et en arabe : chaque morceau de texte passe par la même table que dans l'application (ici, personne ne regarde la page).
const traduit = (n) => (n.nodeType === 3 ? texteEcran(n.nodeValue) : n.getAttribute?.('translate') === 'no' ? n.textContent : (n.childNodes || []).map(traduit).join(' '));
const ecriture = async (lang, script = 'arabe') => { L.setDarijaScript(script); state.lang = lang; S.setActiveLang(lang); syncArabicScreen(lang); if (lang !== 'fr') await loadArabicTexts(); app.renderAll(); await dodo(30); };
const ouvrir = async () => { state.parent = false; app.renderAll(); await dodo(20); state.parent = true; app.openSpace('home'); app.renderAll(); await dodo(60); await jusque(() => texte(vue.querySelector('.adult-door-note')), 1500); };
// Une famille : une carte, avec ou sans photo à elle, et une ancienne sauvegarde.
async function famille({ avecPhoto = false, jours = 2, telephone = 'site Android', commencee = null } = {}) {
  bouton('copie_annuler')?.click(); bouton('donne_trouve')?.click(); await dodo(60); // rien d'ouvert d'une partie à l'autre
  TELEPHONES[telephone](); feuille = 'gardee'; sortis.length = 0; alertes.length = 0;
  for (const m of ['cards', 'visual_overrides', 'schedule_config']) magasins[m]?.clear(); for (const k of CLES) magasins.settings.delete(k);
  await db.putCard({ id: 'c-essai', fr: 'Balançoire', dr: 'jou3lila', cat: 'jouer', emoji: '🛝', ...(avecPhoto ? { photo: photo() } : {}) });
  if (jours !== null) { const at = Date.now() - jours * JOUR; garder('lastBackupAt', at); garder('lastBackupContent', { at, medias: true, mediasAt: at }); }
  if (commencee) garder('backupPending', commencee);
  $('backup-media').checked = false; $('backup-encrypt').checked = false; panneau().hidden = true; panneau().replaceChildren(); await ouvrir();
}
const dateEcrite = () => regle('lastBackupAt'); const attente = () => regle('backupPending');
// Ce que l'adulte lit partout où la date est dite.
const partout = async () => { await dodo(80); return { accueil: texte(vue.querySelector('.adult-door-note')), pastille: texte($('backup-pill-label')), barre: texte($('backup-age')) }; };
const fini = (t) => /✅/.test(t);
const cadenas = async () => { state.parent = false; app.renderAll(); await dodo(40); state.parent = true; app.renderAll(); await dodo(120); }; // refermé, rouvert
const refuse = async (cle, faire) => { const table = magasins.settings; const mettre = table.set; table.set = function set(k, v) { if (k === cle) throw new Error('téléphone plein'); return mettre.call(this, k, v); }; try { await faire(); } finally { table.set = mettre; } };
const motDePasse = async (mot) => { const d = () => document.querySelectorAll('dialog').find((x) => x.querySelectorAll('input').length === 2); if (!vrai(await jusque(d, 2000), 'le mot de passe est demandé')) return; if (!mot) { d().querySelectorAll('button').find((b) => texte(b) === 'Annuler').click(); await dodo(120); return; } for (const i of d().querySelectorAll('input')) i.value = mot; const f = d().querySelector('form'); const e = { preventDefault() {} }; if (f.onsubmit) f.onsubmit(e); else for (const g of f.ecoute.submit) g(e); await dodo(50); };
const preparer = async () => { $('export').click(); return jusque(() => suivant() || bouton('copie_sans'), 6000); };

await partie('avant la fin : pas de ✅, le bouton juste après la phrase, et la date qui attend le dit', async () => {
  await famille(); const avant = dateEcrite(); const debut = Date.now();
  if (!vrai(await preparer() && suivant(), 'le fichier est fabriqué')) return;
  const t = texte(panneau()); vrai(!fini(t) && !/prête/.test(t), `rien n’est gardé : ni ✅, ni « prête » (${t.slice(0, 90)})`); vrai(/n’est pas encore finie/.test(t), 'l’écran dit que ce n’est pas fini'); vrai(/deux étapes/.test(t), 'et combien de gestes restent');
  vrai(!/ans les photos/.test(t), 'cette famille n’a ni photo ni voix à elle : rien ne l’inquiète'); vrai(/Jamais dans le fichier/.test(t) && !/Jamais dans le fichier/.test(clair()), 'le détail attend, replié : il ne pousse plus le bouton');
  const enfants = panneau().children; const rang = enfants.findIndex((n) => n.contains(suivant())); vrai(rang >= 0 && rang <= 2, `le bouton vient juste après la phrase (rang ${rang})`);
  egal(texte(suivant()), 'Télécharger le fichier', 'le bouton dit ce que ce téléphone va faire');
  await jusque(attente); egal([attente()?.etape, attente()?.medias], ['prete', false], 'la fiche « commencée » est écrite'); vrai(attente()?.at >= debut, 'avec l’heure du fichier');
  let p = await partout(); egal(p, { accueil: 'Une sauvegarde est commencée, pas finie.', pastille: 'Sauvegarde · à finir', barre: '⚠️ Dernière sauvegarde : il y a 2 jours. Une sauvegarde est commencée, pas finie.' }, 'l’accueil, la pastille et la date le disent');
  suivant().click(); vrai(await jusque(() => bouton('donne_trouve')), 'puis « Je l’ai trouvé »'); const t2 = texte(panneau());
  vrai(!fini(t2) && /il reste une étape/.test(t2) && t2.includes(sortis[0]), `téléchargé : pas fini, et le nom du fichier (${t2.slice(0, 120)})`); vrai(/La date changera à ce moment-là/.test(t2), 'et quand la date changera'); egal(dateEcrite(), avant, 'la date n’a pas bougé');
  await jusque(() => attente()?.etape === 'donnee'); egal(attente()?.nom, sortis[0], 'la fiche garde le nom du fichier');
  await dodo(1100); const heureDuFichier = attente()?.at; bouton('donne_trouve').click(); vrai(await jusque(() => fini(texte(panneau()))), 'trouvé : enfin ✅'); egal(dateEcrite(), heureDuFichier, 'la date est celle où le fichier a été fabriqué'); egal(attente(), null, 'plus rien en attente');
  vrai(/refaites une sauvegarde/.test(clair()) && /Jamais dans le fichier : les enregistrements de la voix de l’enfant/.test(clair()), 'à la fin, sans rien déplier : quand recommencer, et ce qui n’est jamais dans le fichier'); p = await partout(); egal(p, { accueil: 'Sauvegardé aujourd’hui', pastille: 'Sauvegarde · aujourd’hui', barre: '✅ Dernière sauvegarde : aujourd’hui. Photos et voix : il y a 2 jours.' }, 'et la date a changé partout');
});

await partie('sous la date : pourquoi elle est vieille', async () => {
  await famille(); const page = $('backup-explique'); vrai(/ne fait pas de sauvegarde tout seul/.test(texte(page)) && /seulement quand une sauvegarde est finie/.test(texte(page)), `la phrase est là (${texte(page)})`);
  const corps = document.querySelector('.hub-sauvegarde .hub-body').children; const rang = (n) => corps.findIndex((x) => x.contains(n)); vrai(rang($('backup-age')) < rang(page) && rang(page) < rang(panneau()) && rang(panneau()) < rang($('backup-media')), 'la date, l’explication, l’étape, puis les cases');
});

await partie('les photos : l’adulte choisit avant, et rien n’est choisi pour lui', async () => {
  await famille({ avecPhoto: true }); if (!vrai(await preparer(), 'une réponse vient')) return;
  vrai(!suivant() && bouton('copie_avec') && bouton('copie_sans'), 'la question d’abord, aucun fichier'); if (!bouton('copie_avec')) return;
  egal(attente() ?? null, null, 'rien n’est commencé tant que l’adulte n’a pas répondu'); const genre = (b) => b.className.split(/\s+/).sort().join(' '); egal(genre(bouton('copie_avec')), genre(bouton('copie_sans')), 'les deux réponses ont le même poids');
  bouton('copie_sans').click(); await jusque(suivant); vrai(/Sans les photos ni les voix/.test(clair()), '« sans » : dit'); await jusque(attente); egal(attente()?.medias, false, 'et noté');
  await famille({ avecPhoto: true }); await preparer(); bouton('copie_avec').click(); await jusque(suivant); vrai(/contient vos photos et vos voix/.test(texte(panneau())) && /personne de confiance/.test(texte(panneau())), '« avec » : dit, avec la prudence'); egal($('backup-media').checked, false, 'la case ne bouge pas');
  await famille({ avecPhoto: true }); $('backup-media').checked = true; $('export').click(); vrai(await jusque(suivant) && !bouton('copie_avec'), 'case cochée : pas de question');
  await famille(); await preparer(); vrai(suivant(), 'aucune photo à elle : pas de question');
});

await partie('site iPhone : la feuille fermée n’est pas une sauvegarde, et l’écran le dit', async () => {
  await famille({ telephone: 'site iPhone' }); const avant = dateEcrite(); await preparer(); egal(texte(suivant()), 'Choisir où garder le fichier', 'le bouton dit qu’il faudra choisir'); vrai(/il reste une étape/.test(texte(panneau())), 'une seule étape');
  feuille = 'fermee'; suivant()?.click(); vrai(await jusque(() => /Aucun endroit n’a été choisi/.test(texte(panneau())), 1500), `fermée : dit (${texte(panneau()).slice(0, 120)})`); egal(dateEcrite(), avant, 'la date reste'); vrai(!fini(texte(panneau())), 'pas de ✅');
  vrai(/pas finie/.test((await partout()).barre), 'et la barre le dit'); feuille = 'gardee'; suivant()?.click(); vrai(await jusque(() => fini(texte(panneau()))), 'gardée : ✅'); vrai(dateEcrite() > avant, 'la date change'); egal(attente() ?? null, null, 'plus rien en attente');
});

await partie('applications des magasins : l’iPhone dit la vérité, Android demande à l’adulte', async () => {
  await famille({ telephone: 'application iPhone' }); let avant = dateEcrite(); await preparer(); feuille = 'fermee'; suivant()?.click(); vrai(await jusque(() => /Aucun endroit n’a été choisi/.test(texte(panneau())), 1500), 'iPhone, feuille fermée : dit'); egal(dateEcrite(), avant, 'iPhone : la date reste');
  feuille = 'gardee'; suivant()?.click(); vrai(await jusque(() => fini(texte(panneau()))), 'iPhone, gardée : ✅');
  await famille({ telephone: 'application Android' }); avant = dateEcrite(); await preparer(); vrai(/deux étapes/.test(texte(panneau())), 'Android : deux étapes'); suivant()?.click(); vrai(await jusque(() => bouton('donne_trouve'), 2000), `Android : une application s’est ouverte, rien ne prouve que le fichier est gardé (${texte(panneau()).slice(0, 100)})`);
  egal(dateEcrite(), avant, 'Android : pas de date avant'); vrai(!fini(texte(panneau())), 'Android : pas de ✅ avant'); vrai(/l’application choisie/.test(texte(panneau())), 'l’écran parle de l’application choisie'); bouton('donne_trouve')?.click(); vrai(await jusque(() => dateEcrite() > avant), 'trouvé : daté');
});

await partie('la sauvegarde chiffrée de Progrès suit les mêmes étapes', async () => {
  const { exportEncryptedBackup } = await import('../modules/admin-files.js'); poser('prompt', () => 'balancoire-verte-2026'); const zone = document.createElement('div'); document.body.append(zone);
  await famille({ telephone: 'application iPhone' }); const avant = dateEcrite(); feuille = 'fermee'; await exportEncryptedBackup({ zone }); await dodo(50); vrai(/Aucun endroit n’a été choisi/.test(texte(zone)) && bouton('copie_b_choisir', zone), `feuille fermée : dit, avec le bouton pour recommencer (${texte(zone).slice(0, 100)})`); egal(dateEcrite(), avant, 'la date reste'); egal([attente()?.etape, attente()?.chiffree], ['prete', true], 'commencée, pas finie');
  feuille = 'gardee'; bouton('copie_b_choisir', zone)?.click(); vrai(await jusque(() => fini(texte(zone))), 'gardée : ✅'); vrai(dateEcrite() > avant, 'datée'); egal(alertes, [], 'aucune fenêtre par-dessus');
  await famille({ telephone: 'application Android' }); await exportEncryptedBackup({ zone }); vrai(bouton('donne_trouve', zone) && !alertes.some(fini), 'Android : « Je l’ai trouvé » avant le ✅'); bouton('donne_trouve', zone)?.click(); vrai(await jusque(() => fini(texte(zone))), 'trouvé : ✅'); zone.remove();
});

await partie('en revenant : la sauvegarde pas finie se voit, avec le geste qui reste', async () => {
  const at = Date.now() - JOUR; const nom = 'kalimati-sauvegarde-essai.json';
  await famille({ commencee: { at, nom, etape: 'donnee', medias: true, illisibles: 0 } }); await dodo(60);
  const t = texte(panneau()); vrai(!panneau().hidden && /Vous l’avez commencée hier/.test(t) && t.includes(nom), `téléchargée hier : le fichier à chercher (${t.slice(0, 120)})`); vrai(/pas finie/.test(texte($('backup-reminder'))) && /Finir la sauvegarde/.test(texte($('backup-reminder'))), `le rappel le dit (${texte($('backup-reminder'))})`);
  vrai(bouton('copie_annuler') && bouton('donne_encore'), 'pas retrouvée : la refaire, ou l’annuler');
  const section = document.querySelector('.hub-sauvegarde'); section.open = false; section.removeAttribute('open'); $('backup-reminder')?.querySelectorAll('button')[0]?.click(); vrai(section.open, 'le rappel ouvre la section fermée');
  bouton('donne_trouve')?.click(); vrai(await jusque(() => dateEcrite() === at), 'trouvée aujourd’hui : la date est celle du fichier, hier'); await dodo(60); egal($('backup-reminder') ?? null, null, 'le rappel part'); vrai(/Dernière sauvegarde : il y a 1 jour/.test((await partout()).barre), 'la barre dit hier, pas aujourd’hui');
  await famille({ commencee: { at: at + 1, nom, etape: 'prete', medias: true, illisibles: 0 } }); await dodo(60); vrai(/ne sait pas si le fichier est gardé. Il vaut mieux recommencer/.test(texte(panneau())), 'partie sans le dire : Kalimati ne sait pas, et le dit'); bouton('copie_recommencer')?.click(); vrai(await jusque(suivant), 'un toucher recommence'); vrai(/contient vos photos/.test(texte(panneau())), 'avec le même choix pour les photos');
  await famille({ commencee: { at: at + 2, nom, etape: 'prete', medias: false, illisibles: 0 } }); await dodo(60); const avant = dateEcrite(); bouton('copie_annuler')?.click(); vrai(await jusque(() => attente() === null), 'annulée : oubliée'); egal(dateEcrite(), avant, 'et l’ancienne date reste'); vrai(/Rien n’est effacé/.test(texte(panneau())), 'rien n’est effacé, dit');
  await famille({ jours: 20, commencee: { at: Date.now() - 15 * JOUR, nom, etape: 'donnee', medias: true } }); await dodo(60); vrai(!/pas finie/.test((await partout()).barre) && /20 jours/.test(texte($('backup-reminder'))), 'après 14 jours, le rappel ordinaire reprend');
});

await partie('la date qui ne peut pas s’écrire est dite', async () => {
  await famille(); await preparer(); suivant()?.click(); await jusque(() => bouton('donne_trouve') || boutons().find((b) => /trouvé/.test(texte(b)))); const table = magasins.settings; const mettre = table.set;
  table.set = function set(k, v) { if (k === 'lastBackupAt') throw new Error('téléphone plein'); return mettre.call(this, k, v); };
  boutons().find((b) => /Je l’ai trouvé/.test(texte(b)))?.click(); await dodo(300); table.set = mettre; const t = texte(panneau()); vrai(/n’a pas pu écrire la date/.test(t) && !fini(t), `dit, sans ✅ (${t.slice(0, 120)})`);
});

await partie('le jour dit est celui du calendrier', async () => {
  const { joursDuCalendrier, etatSauvegarde } = await M('backup-reminder'); if (!vrai(joursDuCalendrier, 'la règle existe')) return;
  const le = (j, h) => new Date(2027, 0, j, h, 30).getTime(); egal([joursDuCalendrier(le(3, 22), le(4, 8)), joursDuCalendrier(le(4, 0), le(4, 23)), joursDuCalendrier(le(2, 23), le(4, 1)), joursDuCalendrier(null), joursDuCalendrier(le(5, 8), le(4, 8))], [1, 0, 2, null, 0], 'hier soir, ce matin, avant-hier, jamais, horloge reculée');
  S.setActiveLang('fr'); const etat = etatSauvegarde({ at: le(3, 22), contenu: { at: le(3, 22), medias: true, mediasAt: le(3, 22) }, now: le(4, 8) }); egal([E.phraseAccueil(etat), etat.days, etat.late], ['Sauvegarde il y a 1 jour', 0, false], 'hier soir n’est plus « aujourd’hui » ; la règle des 14 jours ne change pas');
});

await partie('une ancienne trouvée tard ne fait pas reculer la date', async () => {
  await famille(); const at = Date.now() - 60000; const vieux = at - 3 * JOUR; await E.noterSauvegarde({ medias: false }, at); await E.noterSauvegarde({ medias: true }, vieux); egal([dateEcrite(), regle('lastBackupContent')?.at, regle('lastBackupContent')?.mediasAt > 0], [at, at, true], 'la plus récente reste');
  garder('lastBackupAt', Date.now() + 40 * JOUR); await E.noterSauvegarde({ medias: false }, at); egal(dateEcrite(), at, 'une date dans le futur (horloge reculée) ne bloque pas la nouvelle');
});

await partie('rappel des 14 jours et écran « Stockage » : la suite vient sous les yeux', async () => {
  await famille({ jours: 20 }); const section = document.querySelector('.hub-sauvegarde'); section.open = false; section.removeAttribute('open'); $('backup-reminder')?.querySelectorAll('button')[0]?.click(); await jusque(suivant); vrai(section.open, 'le rappel ouvre la section fermée');
  await famille({ avecPhoto: true }); const { storageScreen } = await import('../modules/storage-screen.js'); const ecran = storageScreen({ back() {} }, state); document.body.append(ecran); await jusque(() => ecran.querySelectorAll('.storage-row').length); const ligne = ecran.querySelectorAll('.storage-row').find((b) => /Sauvegarder avant de nettoyer/.test(texte(b))); ligne?.click();
  vrai(await jusque(suivant), 'le fichier est fabriqué'); vrai(/contient vos photos/.test(texte(panneau())), 'avec les photos, comme le bouton le dit'); egal($('backup-media').checked, false, 'la case ne reste pas cochée'); vrai(!/Enregistrer le fichier/.test(texte(ecran)) && /Finissez la sauvegarde avant de nettoyer/.test(texte(ecran)), `l’écran dit de finir avant (${texte(ecran.querySelector('.storage-note'))})`);
  suivant()?.click(); await jusque(() => bouton('donne_trouve')); bouton('donne_trouve')?.click(); vrai(await jusque(() => fini(texte(ecran.querySelector('.storage-note')))), 'une fois finie, il le dit aussi'); ecran.remove();
});

await partie('annuler, puis changer de langue', async () => {
  await famille(); await preparer(); await jusque(attente); document.dispatchEvent(new CustomEvent('kalimati-sauvegarde-faite')); bouton('copie_annuler')?.click(); await dodo(200); vrai(/Sauvegarde annulée/.test(texte(panneau())), 'une lecture partie juste avant ne remontre pas l’annulée');
  await famille(); await preparer(); const avant = dateEcrite(); bouton('copie_annuler')?.click(); vrai(await jusque(() => attente() === null), 'rien en attente'); vrai(/Sauvegarde annulée/.test(texte(panneau())), 'dit'); egal(dateEcrite(), avant, 'la date reste'); await dodo(60); vrai(!/pas finie/.test((await partout()).barre), 'la barre revient à la date seule');
  await famille(); await preparer(); for (const [lang, attendu] of [['ar', 'لم تنته بعد'], ['fr', 'pas encore finie']]) { document.querySelectorAll('[data-lang-choice]').find((b) => b.dataset.langChoice === lang)?.click(); await dodo(120); vrai(texte(panneau()).includes(attendu), `${lang} : l’étape ouverte suit la langue (${texte(panneau()).slice(0, 60)})`); }
});

await partie('plusieurs enfants : la sauvegarde ne garde que l’enfant ouvert, dit', async () => {
  await famille(); await preparer(); vrai(!/un seul enfant/.test(texte(panneau())), 'un seul enfant : rien à dire'); const C = await import('../modules/child-profiles.js'); const id = C.addChild('Essai', '🦊'); await famille(); await preparer(); vrai(/pour un seul enfant/.test(texte(panneau())), 'deux enfants : dit'); await C.removeChild(id).catch(() => {});
});

// ---------- Trouvés à la relecture, le 1er janvier ----------
// À l'ouverture, l'application écrit encore quelques réglages : on attend qu'elle ait fini, sinon ils comptent comme des ajouts.
const calme = async () => { for (let n = null, pareil = 0; pareil < 6;) { await dodo(25); const m = db.nombreEcritures?.(); pareil = m === n ? pareil + 1 : 0; n = m; } };
const telechargee = async (options = {}) => { await famille(options); await calme(); await preparer(); bouton('copie_avec')?.click(); await jusque(suivant); suivant()?.click(); await jusque(() => bouton('donne_trouve')); await jusque(() => attente()?.etape === 'donnee'); };
const telechargeeIci = async () => { await calme(); await preparer(); suivant()?.click(); await jusque(() => bouton('donne_trouve')); await jusque(() => attente()?.etape === 'donnee'); };
const AD = await M('admin-files'); const enFond = () => { const zone = document.createElement('div'); document.body.append(zone); return zone; };

await partie('la chiffrée quittée en route se finit dans les réglages, et s’annule partout', async () => {
  poser('prompt', () => 'balancoire-verte-2026'); let zone = enFond(); await famille(); await AD.exportEncryptedBackup({ zone }); await jusque(() => bouton('donne_trouve', zone)); zone.remove(); // l'adulte quitte Progrès, le cadenas reste ouvert
  vrai(await jusque(() => bouton('donne_trouve') && !panneau().hidden, 1500), 'le geste qui reste est dans les réglages, sans refermer le cadenas'); vrai(/pas finie/.test(texte($('backup-reminder'))), 'et le rappel le dit'); vrai(/gardez le mot de passe/.test(clair()), 'avec la mise en garde du mot de passe'); bouton('donne_trouve')?.click(); vrai(await jusque(() => fini(texte(panneau()))), 'et se finit là');
  zone = enFond(); await famille(); await Promise.all([AD.exportEncryptedBackup({ zone }), AD.exportEncryptedBackup({ zone })]); egal(sortis.length, 1, 'deux touchers dans Progrès : un seul fichier'); await jusque(() => bouton('donne_trouve')); bouton('copie_annuler', zone)?.click(); await jusque(() => attente() === null); await dodo(120); vrai(panneau().hidden && !$('backup-reminder'), `annulée dans Progrès : plus rien à finir dans les réglages (${texte(panneau()).slice(0, 60)})`); zone.remove();
});

await partie('la chiffrée recommencée depuis les réglages va au bout', async () => {
  let k = 0; const fiche = () => ({ at: Date.now() - JOUR + (k += 1), nom: 'kalimati-dossier-essai.kalimati.enc', etape: 'prete', medias: true, illisibles: 0, chiffree: true }); let demandes = 0; poser('prompt', () => { demandes += 1; return 'balancoire-verte-2026'; });
  await famille({ telephone: 'application iPhone', commencee: fiche() }); await dodo(60); const b = bouton('copie_recommencer'); b?.click(); b?.click(); vrai(await jusque(() => fini(texte(panneau()))), `gardée : ✅, et le panneau n’est pas vide (${texte(panneau()).slice(0, 60)})`); egal([demandes, sortis.length], [1, 1], 'deux touchers : un seul mot de passe, un seul fichier');
  feuille = 'fermee'; await preparer(); vrai(suivant(), 'la suivante repart normalement');
  await famille({ telephone: 'application iPhone', commencee: fiche() }); await dodo(60); feuille = 'fermee'; bouton('copie_recommencer')?.click(); await jusque(() => /Aucun endroit/.test(texte(panneau()))); state.lang = 'fr'; bouton('copie_annuler')?.click(); await jusque(() => attente() === null); await dodo(120); vrai(/Sauvegarde annulée/.test(texte(panneau())) && !$('backup-reminder'), 'annulée : le rappel part aussi'); await cadenas(); vrai(!/pas finie/.test(texte($('backup-reminder'))), 'et ne revient pas');
  poser('prompt', () => null); await famille({ telephone: 'application iPhone', commencee: fiche() }); await dodo(60); const at = attente()?.at; bouton('copie_recommencer')?.click(); await dodo(150); vrai(bouton('copie_recommencer') && at && attente()?.at === at, 'mot de passe annulé : l’étape revient'); poser('prompt', () => 'balancoire-verte-2026');
  await famille({ commencee: fiche() }); await dodo(60); bouton('copie_recommencer')?.click(); await jusque(() => bouton('donne_trouve')); await dodo(60); egal([attente()?.etape, attente()?.chiffree], ['donnee', true], 'téléchargée : notée « donnée »'); document.querySelectorAll('[data-lang-choice]').find((x) => x.dataset.langChoice === 'ar')?.click(); await dodo(120); vrai(/لم تنته بعد/.test(texte(panneau())), 'elle suit la langue'); document.querySelectorAll('[data-lang-choice]').find((x) => x.dataset.langChoice === 'fr')?.click(); await dodo(120);
  await refuse('lastBackupAt', async () => { bouton('donne_trouve')?.click(); vrai(await jusque(() => /n’a pas pu écrire la date/.test(texte(panneau()))) && !fini(texte(panneau())), 'la date refusée est dite aussi'); });
});

await partie('« Sauvegarder » retouché avant la fin ramène à l’étape qui reste', async () => {
  await telechargee({ avecPhoto: true }); const n = sortis.length; $('export').click(); await dodo(150); vrai(bouton('donne_trouve') && !bouton('copie_sans'), '« Je l’ai trouvé » reste là'); egal(sortis.length, n, 'aucun autre fichier');
  $('backup-encrypt').checked = true; $('export').click(); await jusque(() => bouton('copie_sans')); bouton('copie_sans')?.click(); await motDePasse(''); vrai(bouton('donne_trouve') && !panneau().hidden, 'mot de passe annulé : l’étape revient'); $('backup-encrypt').checked = false;
  await famille({ avecPhoto: true }); await preparer(); bouton('copie_sans')?.click(); await jusque(suivant); $('backup-media').checked = true; $('export').click(); vrai(await jusque(() => /contient vos photos/.test(clair())), 'la case des photos cochée ensuite : un autre fichier, avec elles'); $('backup-media').checked = false;
  await famille({ avecPhoto: true, commencee: { at: Date.now() - JOUR, nom: 'x.json', etape: 'donnee', medias: true, illisibles: 0 } }); await dodo(60); const hier = attente()?.at; $('export').click(); await jusque(() => bouton('copie_avec')); vrai(/commencée, pas finie/.test(clair()) && bouton('copie_finir'), 'au retour, par-dessus celle qui attend : la question, et un chemin pour revenir'); bouton('copie_finir')?.click(); vrai(bouton('donne_trouve') && !bouton('copie_avec'), 'il ramène au geste qui restait'); egal(attente()?.at, hier, 'rien n’a changé');
  $('export').click(); await jusque(() => bouton('copie_avec')); $('export').click(); await dodo(150); $('backup-encrypt').checked = true; $('export').click(); await dodo(150); bouton('copie_avec')?.click(); await motDePasse(''); $('backup-encrypt').checked = false; await dodo(60); vrai(!panneau().hidden && (bouton('donne_trouve') || bouton('copie_finir')) && !bouton('copie_avec'), `touché deux fois, puis mot de passe annulé : l’étape revient, pas un panneau vide (${clair().slice(0, 80)})`);
});

await partie('des photos qui manquent, un mot de passe : dit à chaque étape, à la fin et au retour', async () => {
  const MANQUE = /absentes du fichier : 1/; const abimer = async () => { const c = magasins.cards.get('c-essai'); magasins.cards.set('c-essai', { ...c, photo: { ...c.photo, ciphertext: `AAAA${c.photo.ciphertext.slice(4)}` } }); await db.getAllCards().catch(() => {}); return db.unreadableCount(); };
  await famille({ avecPhoto: true }); if (vrai(await abimer() === 1, 'une photo est illisible')) {
    await preparer(); bouton('copie_avec')?.click(); await jusque(suivant); vrai(MANQUE.test(clair()), 'fabriquée'); suivant()?.click(); await jusque(() => bouton('donne_trouve')); vrai(MANQUE.test(clair()), 'téléchargée'); await jusque(() => attente()?.etape === 'donnee'); egal(attente()?.illisibles, 1, 'la fiche le garde'); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(MANQUE.test(clair()), 'à la fin aussi'); egal(regle('lastBackupContent')?.medias, null, 'et rien n’est affirmé sur les photos');
    const zone = enFond(); await AD.exportEncryptedBackup({ zone }); await jusque(() => bouton('donne_trouve', zone)); vrai(MANQUE.test(clair(zone)), 'chiffrée, téléchargée'); bouton('donne_trouve', zone)?.click(); await jusque(() => fini(texte(zone))); vrai(MANQUE.test(clair(zone)), 'chiffrée, à la fin'); zone.remove();
  }
  await famille({ commencee: { at: Date.now() - JOUR, nom: 'x.json', etape: 'donnee', medias: true, illisibles: 3, motDePasse: true } }); await dodo(60); vrai(/absentes du fichier : 3/.test(clair()) && /gardez le mot de passe/.test(clair()), 'au retour');
  await famille(); $('backup-encrypt').checked = true; $('export').click(); await motDePasse('balancoire-verte-2026'); await jusque(suivant); vrai(/gardez le mot de passe/.test(clair()), 'mot de passe : dit'); await jusque(attente); egal(attente()?.motDePasse, true, 'et noté'); $('backup-encrypt').checked = false;
  await famille({ commencee: { at: Date.now() - JOUR, nom: 'x.json', etape: 'prete', medias: false, illisibles: 0, motDePasse: true } }); await dodo(60); bouton('copie_recommencer')?.click(); await motDePasse('balancoire-verte-2026'); await jusque(suivant); vrai(/gardez le mot de passe/.test(clair()), 'recommencée : le mot de passe est redemandé, le fichier ne sort pas en clair');
});

await partie('à la fin : ce que ce fichier n’a pas, et comment le garder aussi', async () => {
  await famille({ avecPhoto: true }); await preparer(); bouton('copie_sans')?.click(); await jusque(suivant); suivant()?.click(); await jusque(() => bouton('donne_trouve')); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(/sans les photos ni les voix/.test(clair()) && /Pour les garder aussi/.test(clair()), 'photos laissées : dit, et comment les garder');
  await famille(); await db.setSetting('aboutMe', { calme: 'Une couverture' }); await preparer(); vrai(suivant(), 'seule la fiche « Sur moi » : pas de question sur des photos'); suivant()?.click(); await jusque(() => bouton('donne_trouve')); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(/sans la fiche « Sur moi »/.test(clair()), 'mais elle est nommée à la fin');
  await telechargee({ avecPhoto: true }); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(/contient vos photos et vos voix/.test(clair()) && !/Pour les garder aussi/.test(clair()), 'avec les photos : dit');
});

await partie('annuler pendant que la feuille est ouverte, deux touchers, une autre commencée', async () => {
  await famille({ telephone: 'site iPhone' }); const avant = dateEcrite(); let lacher; let feuilles = 0; navigator.share = () => { feuilles += 1; return new Promise((ok) => { lacher = ok; }); }; await preparer(); suivant()?.click(); suivant()?.click(); await dodo(40); egal(feuilles, 1, 'deux touchers : une seule feuille'); bouton('copie_annuler')?.click(); await jusque(() => attente() === null); lacher?.(); await dodo(150); egal(dateEcrite(), avant, 'annulée, puis la feuille se ferme : rien n’est daté'); vrai(/Sauvegarde annulée/.test(texte(panneau())), 'et l’écran ne change pas d’avis');
  { const zone = enFond(); await famille({ telephone: 'site iPhone' }); const date = dateEcrite(); let fermer; feuille = 'fermee'; await AD.exportEncryptedBackup({ zone }); navigator.share = () => new Promise((ok) => { fermer = ok; }); bouton('copie_b_choisir', zone)?.click(); await jusque(() => fermer); bouton('copie_annuler', zone)?.click(); await jusque(() => attente() === null); fermer?.(); await dodo(150); egal(dateEcrite(), date, 'la chiffrée aussi : annulée, puis la feuille se ferme, rien n’est daté'); vrai(/Sauvegarde annulée/.test(texte(zone)), 'et l’écran le garde'); zone.remove(); }
  await famille(); await preparer(); await jusque(attente); await dodo(1100); const zone = enFond(); await AD.exportEncryptedBackup({ zone }); await jusque(() => attente()?.chiffree && attente()?.etape === 'donnee'); bouton('copie_annuler')?.click(); await dodo(200); egal(attente()?.chiffree, true, 'annuler la simple laisse la chiffrée à finir'); vrai(bouton('donne_trouve'), 'et les réglages la montrent'); zone.remove();
});

await partie('ce qui rate est dit', async () => {
  await famille({ avecPhoto: false }); const cles = magasins.cards.keys; magasins.cards.keys = () => { throw new Error('mémoire muette'); }; $('export').click(); vrai(await jusque(() => bouton('copie_avec'), 1500), 'lecture ratée : on demande, on ne choisit pas'); magasins.cards.keys = cles;
  await famille(); const valeurs = magasins.cards.values; magasins.cards.values = () => { throw new Error('mémoire muette'); }; $('export').click(); await jusque(() => /n’a pas pu être préparée|photos/.test(texte(panneau())), 2000); bouton('copie_sans')?.click(); vrai(await jusque(() => /n’a pas pu être préparée/.test(texte(panneau())), 2000) && !fini(texte(panneau())), 'préparation ratée : dit'); magasins.cards.values = valeurs; egal($('export').disabled, false, 'et le bouton revient');
  await famille({ telephone: 'application iPhone' }); await preparer(); await refuse('lastBackupAt', async () => { suivant()?.click(); await jusque(() => /n’a pas pu écrire la date/.test(texte(panneau()))); }); egal(attente()?.etape, 'donnee', 'iPhone, date refusée : la fiche sait que le fichier est parti');
});

await partie('les jours : le rappel, l’horloge, et un vieux ✅', async () => {
  const { etatSauvegarde } = await M('backup-reminder'); const le = (j, h) => new Date(2027, 0, j, h, 30).getTime(); egal([etatSauvegarde({ at: le(1, 22), contenu: null, now: le(15, 8) }).late, etatSauvegarde({ at: le(1, 22), contenu: null, now: le(14, 23) }).late], [true, false], '« il y a 14 jours » et le rappel arrivent ensemble');
  await famille(); await E.noterSauvegarde({ medias: false }, Date.now() + 300 * JOUR); vrai(dateEcrite() <= Date.now(), 'l’horloge a reculé : jamais une date dans le futur');
  await telechargee(); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); await cadenas(); vrai(fini(texte(panneau())), 'le ✅ reste, juste après'); const vraiMaintenant = Date.now; Date.now = () => vraiMaintenant() + 2 * 3600000; try { await cadenas(); vrai(panneau().hidden, 'deux heures plus tard, il n’est plus là'); } finally { Date.now = vraiMaintenant; }
  await famille({ telephone: 'site Android', commencee: { at: Date.now() - 2 * JOUR, nom: 'x.json', etape: 'donnee', medias: false, illisibles: 0, application: true } }); await dodo(60); vrai(/Ouvrez l’application où vous l’avez mis/.test(clair()) && !/Téléchargements/.test(clair()), 'donnée à une application : c’est là qu’on cherche'); vrai(/La date écrite sera celle du fichier : il y a 2 jours/.test(clair()), 'et la date à venir est annoncée');
});

// ---------- Trouvés à la seconde relecture, le 1er janvier ----------
const HEURE = 3600000; const plusTard = async (ms, faire) => { const vraie = Date.now; Date.now = () => vraie() + ms; try { await faire(); } finally { Date.now = vraie; } };
const ajouter = (id = 'c-neuve') => db.putCard({ id, fr: 'Toboggan', dr: 'zhliqa', cat: 'jouer', emoji: '🛝', photo: photo() });

await partie('une carte ajoutée depuis : « Sauvegarder » fait un autre fichier, jamais l’ancien', async () => {
  await telechargee({ avecPhoto: true }); const ancien = attente()?.at; await dodo(30); await ajouter(); const ajout = Date.now(); await dodo(5); $('export').click(); await jusque(() => bouton('copie_avec')); bouton('copie_avec')?.click(); vrai(await jusque(suivant), 'un autre fichier est fabriqué'); await jusque(() => attente()?.at > ancien); vrai(attente()?.at >= ajout, 'après l’ajout : la carte est dedans'); egal(attente()?.etape, 'prete', 'et il reste à garder');
  await telechargee({ avecPhoto: true }); await plusTard(HEURE, async () => { $('export').click(); vrai(await jusque(() => bouton('copie_avec')), 'une heure plus tard : un autre fichier aussi'); });
  await telechargee({ avecPhoto: true }); await db.setSetting('darijaScript', 'arabe'); $('export').click(); vrai(await jusque(() => bouton('copie_avec')), 'un réglage changé compte aussi'); const n = db.nombreEcritures?.(); await E.noterCommencee?.({ at: Date.now(), nom: 'x', etape: 'prete' }); egal(db.nombreEcritures?.(), n, 'la fiche de la sauvegarde ne compte pas');
});

await partie('avant de nettoyer : toujours un fichier neuf, et ✅ seulement pour lui', async () => {
  const { storageScreen } = await import('../modules/storage-screen.js'); const ouvrirStockage = async () => { const ecran = storageScreen({ back() {} }, state); document.body.append(ecran); await jusque(() => ecran.querySelectorAll('.storage-row').length); return { ecran, toucher: () => ecran.querySelectorAll('.storage-row').find((b) => /Sauvegarder avant de nettoyer/.test(texte(b)))?.click(), note: () => texte(ecran.querySelector('.storage-note')) }; };
  await telechargee({ avecPhoto: true }); const ancien = attente()?.at; await ajouter('c-video'); await dodo(20); let st = await ouvrirStockage(); st.toucher(); vrai(await jusque(suivant), 'un fichier est fabriqué, l’ancien n’est pas redonné'); await jusque(() => attente()?.at > ancien); vrai(attente()?.at > ancien && attente()?.medias, 'il est neuf, avec les photos'); vrai(!fini(st.note()), 'pas de ✅ avant la fin');
  suivant()?.click(); await jusque(() => bouton('donne_trouve')); bouton('donne_trouve')?.click(); vrai(await jusque(() => fini(st.note())), 'gardé : ✅'); st.ecran.remove();
  await famille({ avecPhoto: true }); st = await ouvrirStockage(); st.toucher(); await jusque(suivant); await E.noterSauvegarde({ medias: true }, Date.now() - JOUR); await E.noterSauvegarde({ medias: false }, Date.now()); await dodo(60); vrai(!fini(st.note()), `une ancienne finie, ou une sans les photos : pas de ✅ avant de nettoyer (${st.note()})`); await E.noterSauvegarde({ medias: true, illisibles: 2 }, Date.now() + 0); await dodo(40); vrai(!fini(st.note()) && /absentes du fichier : 2/.test(st.note()), `des photos manquent au fichier : dit, sans ✅ (${st.note()})`); st.ecran.remove();
  await famille({ avecPhoto: true }); st = await ouvrirStockage(); st.toucher(); await jusque(suivant); await E.noterSauvegarde({ medias: false, illisibles: 1 }, Date.now()); await dodo(40); vrai(!/absentes du fichier/.test(st.note()) && !fini(st.note()), `sans les photos, et une illisible : ne dit pas qu’il n’en manque qu’une (${st.note()})`); st.ecran.remove();
  await famille({ avecPhoto: true }); $('backup-encrypt').checked = true; st = await ouvrirStockage(); st.toucher(); await motDePasse('balancoire-verte-2026'); await jusque(() => suivant() && attente()); egal(attente()?.motDePasse, true, 'la case du mot de passe est respectée'); $('backup-encrypt').checked = false; st.ecran.remove();
});

// ---------- « Stockage » n'efface jamais sans dire ce qui n'est dans aucun fichier (2 janvier) ----------
const VIDEO = (t = 'balançoire') => new Blob([`film ${t}`], { type: 'video/mp4' });
const carteFilm = (id, film, plus = {}) => db.putCard({ id, fr: 'Toboggan', dr: 'zhliqa', cat: 'jouer', emoji: '🛝', ...(film ? { video: VIDEO(film) } : {}), ...plus });
const films = async () => (await db.getAllCards()).filter((c) => c.video).map((c) => c.id).sort();
// Une sauvegarde menée au bout avec les vrais boutons. `entreDeux` : ce que la famille fait entre le fichier et « Je l'ai trouvé ».
const sauvegarder = async ({ avec = true, entreDeux = null } = {}) => { $('backup-media').checked = avec; $('export').click(); await jusque(() => suivant() || bouton('copie_sans')); if (!suivant()) bouton('copie_sans')?.click(); await jusque(suivant); suivant()?.click(); await jusque(() => bouton('donne_trouve')); $('backup-media').checked = false; if (entreDeux) await entreDeux(); bouton('donne_trouve')?.click(); vrai(await jusque(() => fini(texte(panneau()))), 'la sauvegarde va au bout'); await dodo(40); };
const stockage = async () => {
  const { storageScreen } = await import('../modules/storage-screen.js'); const ecran = storageScreen({ back() {} }, state); document.body.append(ecran); await jusque(() => ecran.querySelectorAll('.storage-row').length);
  const ligne = (motif) => ecran.querySelectorAll('.storage-row').find((b) => motif.test(b.dataset.ligne || texte(b))); const noms = { films: /videos|Retirer les vidéos/, essais: /essais|Vider les anciens/, sauver: /sauver|Sauvegarder avant/ };
  const rangs = ['films', 'sauver', 'essais']; const la = (quoi) => ligne(noms[quoi]) || ecran.querySelectorAll('.storage-row')[rangs.indexOf(quoi)];
  return { ecran, dit: (quoi) => texte(ecran.querySelectorAll('.storage-row')[rangs.indexOf(quoi)]), toucher: async (quoi) => { la(quoi)?.click(); await dodo(60); }, confirmer: async (quoi) => { await dodo(650); ecran.querySelectorAll('.storage-row')[rangs.indexOf(quoi)]?.click(); await dodo(150); }, note: () => texte(ecran.querySelector('.storage-note')), fermer: () => ecran.remove() };
};
const ABSENTE = /Vidéos absentes de votre dernière sauvegarde : (\d+)/; const DEDANS = /Vidéos à retirer : (\d+)\. Déjà sauvegardées (aujourd’hui|hier|il y a \d+ jours)/; const IGNORE = /ne sait pas si ces vidéos sont dans un fichier/;

await partie('« Retirer les vidéos » : une vidéo ajoutée après le fichier ne part pas avec les autres', async () => {
  // Le défaut n° 1 : sauvegarde commencée, vidéo ajoutée, ancienne finie quand même, puis le ménage.
  await famille(); await carteFilm('c-film-1', 'un'); await carteFilm('c-film-2', 'deux'); await sauvegarder({ entreDeux: () => carteFilm('c-film-tard', 'tard') }); let st = await stockage();
  await st.toucher('films'); egal(st.dit('films').match(DEDANS)?.slice(1), ['2', 'aujourd’hui'], `deux sont dans le fichier, et c’est dit (${st.dit('films')})`); vrai(/car elles ne sont pas dans ce fichier : 1/.test(st.dit('films')), 'la troisième reste, et c’est dit'); egal(await films(), ['c-film-1', 'c-film-2', 'c-film-tard'], 'un seul toucher n’efface rien');
  await st.confirmer('films'); egal(await films(), ['c-film-tard'], 'la vidéo absente du fichier est toujours là'); vrai(/2 vidéos retirées/.test(st.note()) && /car elles ne sont pas dans ce fichier : 1/.test(st.note()), `le résultat dit les deux (${st.note()})`);
  await jusque(() => /^🎬\s*Retirer/.test(st.dit('films'))); await st.toucher('films'); egal(st.dit('films').match(ABSENTE)?.[1], '1', `pour celle-là, un avertissement à part (${st.dit('films')})`); vrai(/retirée pour toujours\. Sauvegardez-la d’abord/.test(st.dit('films')) && !DEDANS.test(st.dit('films')), 'et rien ne dit qu’elle est sauvegardée'); egal(await films(), ['c-film-tard'], 'rien n’est encore effacé');
  await st.confirmer('films'); egal(await films(), [], 'l’adulte peut quand même l’effacer, en le sachant'); st.fermer();
});

await partie('« Retirer les vidéos » : remplacée, modifiée, restaurée, sans les photos, chiffrée', async () => {
  const lu = async () => { const st = await stockage(); await st.toucher('films'); const t = st.dit('films'); st.fermer(); return t; };
  await famille(); await carteFilm('c-film-1', 'un'); await sauvegarder(); await carteFilm('c-film-1', 'autre'); let t = await lu(); egal(t.match(ABSENTE)?.[1], '1', `remplacée depuis : absente (${t})`);
  await famille(); await carteFilm('c-film-1', 'un'); await sauvegarder(); await carteFilm('c-film-1', 'un', { fr: 'Grand toboggan', updatedAt: Date.now() }); t = await lu(); vrai(DEDANS.test(t) && !/⚠/.test(t), `le mot a changé, pas la vidéo : toujours dans le fichier (${t})`);
  await famille(); await carteFilm('c-film-1', 'un'); await carteFilm('c-film-2', null); await sauvegarder(); await carteFilm('c-film-2', 'un'); t = await lu(); vrai(DEDANS.test(t) && /dans ce fichier : 1/.test(t), `la même vidéo posée sur une autre carte : le fichier ne l’a pas pour cette carte (${t})`);
  await famille(); await carteFilm('c-film-1', 'un'); await sauvegarder(); await sauvegarder({ avec: false }); t = await lu(); vrai(t.match(ABSENTE)?.[1] === '1' && !DEDANS.test(t), `puis une sauvegarde sans les photos : le dernier fichier ne l’a pas, et c’est dit (${t})`);
  await famille({ jours: null }); await carteFilm('c-film-1', 'un'); await sauvegarder({ avec: false }); t = await lu(); egal(t.match(ABSENTE)?.[1], '1', `seulement sauvegardé sans les photos : absente (${t})`);
  await famille(); await carteFilm('c-film-1', 'un'); await sauvegarder(); const at = regle('lastBackupAt') - 3 * JOUR; await E.noterSauvegarde({ medias: true, dedans: { videos: {}, essais: new Uint32Array() } }, at); t = await lu(); vrai(DEDANS.test(t) && /aujourd’hui/.test(t) && /Gardez toujours ce fichier\./.test(t), `une plus ancienne trouvée tard n’efface pas ce qu’on sait (${t})`);
  await famille(); await carteFilm('c-film-1', 'un'); await sauvegarder(); const { buildBackupFile, readBackup: lecture } = await import('../backup.js'); const { collectBackup } = await import('../modules/backup-ui.js'); const fichier = await buildBackupFile(await collectBackup({ includeMedia: true }));
  let st = await stockage(); await st.toucher('films'); await st.confirmer('films'); egal(await films(), [], 'retirée'); st.fermer(); if (vrai(lecture, 'le fichier se relit')) { const relue = (await lecture(fichier)).cards.find((c) => c.id === 'c-film-1'); await db.putCard(relue); egal(await films(), ['c-film-1'], 'le fichier la rend'); t = await lu(); vrai(DEDANS.test(t), `et elle est reconnue : rien n’a changé dedans (${t})`); }
  poser('prompt', () => 'balancoire-verte-2026'); const zone = document.createElement('div'); document.body.append(zone); await famille(); await carteFilm('c-film-1', 'un'); await dodo(150); await AD.exportEncryptedBackup({ zone }); await jusque(() => bouton('donne_trouve', zone)); bouton('donne_trouve', zone)?.click(); await jusque(() => fini(texte(zone))); zone.remove(); t = await lu(); vrai(DEDANS.test(t) && /gardez le mot de passe/.test(t), `la chiffrée compte aussi, et rappelle le mot de passe (${t})`);
  await famille(); await carteFilm('c-film-1', 'un'); $('backup-media').checked = true; $('backup-encrypt').checked = true; $('export').click(); await motDePasse('balancoire-verte-2026'); await jusque(suivant); suivant()?.click(); await jusque(() => bouton('donne_trouve')); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); $('backup-encrypt').checked = false; $('backup-media').checked = false; t = await lu(); vrai(DEDANS.test(t) && /gardez le mot de passe/.test(t), `la simple avec mot de passe aussi (${t})`);
});

await partie('« Retirer les vidéos » : quand Kalimati ne sait pas, il le dit', async () => {
  const lu = async () => { const st = await stockage(); await st.toucher('films'); const t = st.dit('films'); st.fermer(); return t; };
  await famille(); await carteFilm('c-film-1', 'un'); let t = await lu(); vrai(IGNORE.test(t) && !DEDANS.test(t) && !ABSENTE.test(t) && /pour toujours/.test(t), `une date d’une ancienne version : on ne sait pas (${t})`);
  await famille({ jours: null }); await carteFilm('c-film-1', 'un'); t = await lu(); vrai(/Jamais sauvegardé sur ce téléphone/.test(t) && /pour toujours/.test(t), `jamais sauvegardé : dit (${t})`);
  await famille(); await carteFilm('c-film-1', 'un'); await sauvegarder(); await carteFilm('c-film-2', 'deux'); const plus = Date.now() + 5; garder('lastBackupAt', plus); garder('lastBackupContent', { at: plus, medias: true, mediasAt: plus }); t = await lu(); vrai(IGNORE.test(t) && !ABSENTE.test(t) && !DEDANS.test(t), `une plus récente faite par une ancienne version : on ne sait plus (${t})`);
  await famille(); await carteFilm('c-film-1', 'un'); await sauvegarder(); const gs = magasins.settings.get; magasins.settings.get = function get(k) { if (k === 'lastBackupInside') throw new Error('illisible'); return gs.call(this, k); }; try { t = await lu(); } finally { magasins.settings.get = gs; } vrai(IGNORE.test(t), `la mémoire ne répond pas : on ne sait pas (${t})`);
  // Au retour, après avoir quitté : la fiche « commencée » a gardé ce que le fichier contenait.
  await famille(); await carteFilm('c-film-1', 'un'); $('backup-media').checked = true; await preparer(); await jusque(() => attente()); suivant()?.click(); await jusque(() => attente()?.etape === 'donnee'); const fiche = attente(); vrai(!/toboggan/i.test(JSON.stringify(fiche)), 'aucun mot de la famille dans la fiche'); await famille({ commencee: { ...fiche, at: fiche.at + 1 } }); await carteFilm('c-film-1', 'un'); await dodo(80); vrai(bouton('donne_trouve'), 'l’étape se retrouve'); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); t = await lu(); vrai(DEDANS.test(t), `finie au retour : toujours reconnue (${t})`);
});

await partie('« Retirer les vidéos » : ce qui change entre les deux touchers n’est pas effacé', async () => {
  await famille(); await carteFilm('c-film-1', 'un'); await carteFilm('c-film-2', 'deux'); let st = await stockage(); await st.toucher('films'); await carteFilm('c-film-2', 'remplacee'); await carteFilm('c-film-3', 'recue'); await st.confirmer('films'); egal(await films(), ['c-film-2', 'c-film-3'], 'remplacée ou reçue entre-temps : elle reste'); vrai(/1 vidéo retirée/.test(st.note()) && !/ce fichier|le fichier/.test(st.note()), `et le compte est juste ; aucun fichier, donc pas « ce fichier » (${st.note()})`); st.fermer();
  await famille(); await carteFilm('c-film-1', 'un'); await carteFilm('c-film-2', 'deux'); await sauvegarder(); st = await stockage(); await st.toucher('films'); await carteFilm('c-film-2', 'remplacee'); await carteFilm('c-film-3', 'recue'); await st.confirmer('films'); egal(await films(), ['c-film-2', 'c-film-3'], 'pareil quand un fichier existe'); vrai(/1 vidéo retirée/.test(st.note()) && /car elles ne sont pas dans ce fichier : 2/.test(st.note()) && /Gardez toujours le fichier que vous avez/.test(st.note()), `et les deux comptes sont justes (${st.note()})`); st.fermer();
  await famille(); await carteFilm('c-film-1', 'un', { photo: photo() }); st = await stockage(); await st.toucher('films'); await st.toucher('films'); egal(await films(), ['c-film-1'], 'un double toucher n’efface rien'); await st.confirmer('films'); const reste = (await db.getAllCards()).find((c) => c.id === 'c-film-1'); vrai(!reste?.video && reste?.photo, 'la vidéo part, la photo reste'); st.fermer();
  await famille(); await carteFilm('c-film-1', 'un'); st = await stockage(); await st.toucher('films'); magasins.cards.delete('c-film-1'); await st.confirmer('films'); vrai(/Rien n’a été supprimé/.test(st.note()), `plus rien à retirer : jamais « 0 vidéo retirée » (${st.note()})`); st.fermer();
});

await partie('« Stockage », trouvés à la sixième relecture : lenteur, même jour, lendemain', async () => {
  const lent = async (ms, faire) => { const proto = Object.getPrototypeOf(crypto.subtle); const avant = proto.digest; proto.digest = async function digest(...a) { await dodo(ms); return avant.apply(this, a); }; try { await faire(); } finally { proto.digest = avant; } };
  // R3 : l'écran se redessine pendant que le premier toucher attend. Le toucher suivant montre l'avertissement ; il ne confirme rien.
  await famille(); await carteFilm('c-film-1', 'un'); await carteFilm('c-film-2', 'deux'); await lent(150, async () => { const st = await stockage(); st.ecran.querySelectorAll('.storage-row')[0].click(); await dodo(10); document.dispatchEvent(new CustomEvent('kalimati-sauvegarde-faite', { detail: {} })); await dodo(900); await st.toucher('films'); await dodo(500); egal(await films(), ['c-film-1', 'c-film-2'], 'aucune vidéo ne part sans que l’avertissement ait été lu'); vrai(/Appuyer encore/.test(st.dit('films')), `et le toucher suivant le montre (${st.dit('films')})`); st.fermer(); });
  // R4 : pendant un nettoyage lent, recommencer ne dit pas « Rien n'a été supprimé ».
  await famille(); await carteFilm('c-film-1', 'un'); await lent(1000, async () => { const st = await stockage(); await dodo(1100); const r = () => st.ecran.querySelectorAll('.storage-row')[0]; r().click(); await dodo(700); r().click(); await dodo(60); vrai(/⏳/.test(st.note()), `le nettoyage se voit (${st.note()})`); r().click(); await dodo(650); r().click(); await jusque(() => /retirée/.test(st.note())); await dodo(1500); vrai(/1 vidéo retirée/.test(st.note()) && !/Rien n’a été supprimé/.test(st.note()), `le vrai résultat reste (${st.note()})`); egal(await films(), [], 'retirée une fois'); st.fermer(); });
  await famille(); await carteFilm('c-film-1', 'un'); await lent(200, async () => { const st = await stockage(); const r = st.ecran.querySelectorAll('.storage-row')[0]; r.click(); await dodo(20); egal(r.getAttribute('aria-busy'), 'true', 'le premier toucher se voit, même si la lecture est longue'); await dodo(400); egal(r.getAttribute('aria-busy'), null, 'puis l’attente s’en va'); st.fermer(); });
  // R2 : deux sauvegardes du même jour, deux noms. « Remplacer » dans Fichiers effaçait la première.
  await famille(); await carteFilm('c-film-1', 'un'); await sauvegarder(); const premier = sortis.at(-1); await dodo(1100); await sauvegarder(); vrai(premier !== sortis.at(-1) && /^kalimati-sauvegarde-\d{4}-\d\d-\d\d-\d\dh\d\dm\d\d(-enfant-1)?\.json$/.test(premier), `deux fichiers du même jour ont deux noms (${premier} ; ${sortis.at(-1)})`);
  // Écran resté ouvert jusqu'au lendemain : le jour dit est le bon. Une vidéo que le téléphone n'a pas pu lire : on ne sait pas.
  await famille(); await carteFilm('c-film-1', 'un'); await sauvegarder(); let st = await stockage(); await dodo(80); await plusTard(JOUR, async () => { await st.toucher('films'); vrai(/Déjà sauvegardées hier/.test(st.dit('films')), `le lendemain : hier (${st.dit('films')})`); }); st.fermer();
  await famille(); await carteFilm('c-film-1', 'un'); { const proto = Object.getPrototypeOf(crypto.subtle); const avant = proto.digest; proto.digest = async () => { throw new Error('mémoire pleine'); }; try { await sauvegarder(); } finally { proto.digest = avant; } } st = await stockage(); await st.toucher('films'); vrai(IGNORE.test(st.dit('films')) && !ABSENTE.test(st.dit('films')), `empreinte impossible : on ne sait pas (${st.dit('films')})`); st.fermer();
  await famille(); await carteFilm('c-film-1', 'un'); await sauvegarder(); { const proto = Object.getPrototypeOf(crypto.subtle); const avant = proto.digest; proto.digest = async () => { throw new Error('mémoire pleine'); }; try { st = await stockage(); await dodo(60); } finally { proto.digest = avant; } } await st.toucher('films'); vrai(IGNORE.test(st.dit('films')) && !ABSENTE.test(st.dit('films')), `empreinte impossible dans « Stockage » : pareil (${st.dit('films')})`); st.fermer();
  // Un très gros fichier se rouvre maintenant (tools/test-grosse-sauvegarde.mjs) : ses vidéos sont donc « déjà sauvegardées », comme les autres.
  { await famille(); await carteFilm('c-film-1', 'un'); Object.defineProperty(File.prototype, 'size', { configurable: true, get: () => 5.6e8 }); try { await sauvegarder(); } finally { delete File.prototype.size; } st = await stockage(); await st.toucher('films'); vrai(DEDANS.test(st.dit('films')) && !IGNORE.test(st.dit('films')), `très gros fichier : compté comme les autres (${st.dit('films')})`); st.fermer(); }
  // La 11.12 notait la date seule. Son fichier a peut-être les vidéos : « sans les photos », dit d'un fichier plus ancien, ne compte plus.
  await famille(); await carteFilm('c-film-1', 'un'); await db.setSettings({ lastBackupAt: Date.now() - 1000, lastBackupContent: { at: Date.now() - JOUR, medias: false, mediasAt: null }, lastBackupInside: null }); st = await stockage(); await st.toucher('films'); vrai(IGNORE.test(st.dit('films')) && !ABSENTE.test(st.dit('films')), `une date notée seule : on ne sait pas (${st.dit('films')})`); st.fermer();
});

await partie('« Vider les anciens essais » : ceux qui ne sont dans aucun fichier sont comptés', async () => {
  const vieux = (id, mois = 8) => ({ id, goalId: 'C.1', ts: Date.now() - mois * 30 * JOUR, day: '2026-04-01', week: '2026-W14', result: 'plus', meta: {} }); const restants = async () => (await db.getAllTrials()).map((x) => x.id).sort(); const remettre = async (...ids) => { magasins.trials.clear(); await db.putTrials(ids.map((id) => vieux(id))); };
  const lu = async () => { const st = await stockage(); await st.toucher('essais'); const t = st.dit('essais'); st.fermer(); return t; };
  await famille(); await remettre('e1', 'e2', 'e3'); await sauvegarder({ avec: false }); let t = await lu(); vrai(/Essais à supprimer : 3\. Déjà sauvegardés aujourd’hui/.test(t) && /manqueront dans les courbes/.test(t) && !/⚠/.test(t), `tous dans le fichier : dit (${t})`);
  const sansMot = (await db.getSetting('lastBackupInside')); await db.setSetting('lastBackupInside', { ...sansMot, motDePasse: true }); t = await lu(); vrai(/mot de passe/.test(t), `fichier à mot de passe : rappelé (${t})`); await db.setSetting('lastBackupInside', sansMot);
  await db.putTrials([vieux('e-recu')]); t = await lu(); vrai(/Essais absents de votre dernière sauvegarde : 1/.test(t) && /4 essais seront supprimés pour toujours/.test(t), `un essai reçu d’un autre téléphone après : compté (${t})`);
  await famille(); await remettre('e1'); t = await lu(); vrai(/ne sait pas si ces essais sont dans un fichier/.test(t) && /1 essai sera supprimé pour toujours/.test(t), `une date d’une ancienne version : on ne sait pas (${t})`);
  await famille({ jours: null }); await remettre('e1'); t = await lu(); vrai(/Jamais sauvegardé sur ce téléphone/.test(t), 'jamais sauvegardé : dit');
  await famille(); await remettre('e1', 'e2'); await db.putTrials([{ ...vieux('e-neuf'), ts: Date.now() }]); const st = await stockage(); await st.toucher('essais'); await db.putTrials([vieux('e-entre')]); await st.confirmer('essais'); egal(await restants(), ['e-entre', 'e-neuf'], 'seuls les essais annoncés partent'); vrai(/2 anciens essais supprimés/.test(st.note()) && !/le fichier/.test(st.note()), `et le compte est juste (${st.note()})`); st.fermer();
  await remettre('e1', 'e2'); await sauvegarder({ avec: false }); { const s2 = await stockage(); await s2.toucher('essais'); await s2.confirmer('essais'); vrai(/Gardez toujours le fichier que vous avez/.test(s2.note()), `déjà dans un fichier : « gardez-le » reste écrit après (${s2.note()})`); s2.fermer(); } magasins.trials.clear();
});

await partie('« Stockage » : la réponse finale se voit dans tous les ordres', async () => {
  const vraie = globalThis.setTimeout; const vite = async (faire) => { globalThis.setTimeout = (f, ms, ...a) => vraie(f, ms >= 8000 ? 120 : ms, ...a); try { await faire(); } finally { globalThis.setTimeout = vraie; } };
  await vite(async () => {
    await famille({ avecPhoto: true }); await carteFilm('c-film-1', 'un'); const st = await stockage(); await st.toucher('films'); await st.toucher('sauver'); vrai(/Finissez la sauvegarde avant de nettoyer/.test(st.note()), 'la suite est dite'); vrai(!/Appuyer encore/.test(st.dit('films')), 'le nettoyage n’attend plus de second toucher'); await jusque(suivant); await dodo(250); vrai(/Finissez la sauvegarde avant de nettoyer/.test(st.note()), `quelques secondes après, c’est toujours dit (${st.note()})`);
    suivant()?.click(); await jusque(() => bouton('donne_trouve')); bouton('donne_trouve')?.click(); vrai(await jusque(() => fini(st.note())), `« Retirer les vidéos » touché d’abord : la réponse finale vient (${st.note()})`); await dodo(150); vrai(fini(st.note()), 'et elle reste');
    await jusque(() => /^🎬\s*Retirer/.test(st.dit('films'))); await st.toucher('films'); vrai(DEDANS.test(st.dit('films')), `et la ligne sait maintenant que la vidéo est gardée (${st.dit('films')})`); await dodo(200); vrai(!/Appuyer encore/.test(st.dit('films')) && /les images et les voix restent/.test(st.dit('films')), `sans second toucher, la ligne revient comme avant (${st.dit('films')})`); vrai(fini(st.note()), 'et le message du bas ne s’efface pas'); egal(await films(), ['c-film-1'], 'rien n’est effacé'); st.fermer();
  });
  await famille({ avecPhoto: true }); await carteFilm('c-film-1', 'un'); let st = await stockage(); await st.toucher('sauver'); await jusque(suivant); await st.toucher('films'); await st.confirmer('films'); suivant()?.click(); await jusque(() => bouton('donne_trouve')); bouton('donne_trouve')?.click(); vrai(await jusque(() => fini(st.note())), `nettoyé au milieu : la réponse finale vient aussi (${st.note()})`); st.fermer();
  await famille({ avecPhoto: true }); st = await stockage(); await st.toucher('sauver'); await jusque(suivant); await st.toucher('sauver'); await dodo(80); suivant()?.click(); await jusque(() => bouton('donne_trouve')); bouton('donne_trouve')?.click(); vrai(await jusque(() => fini(st.note())), 'touché deux fois : elle vient aussi'); st.fermer();
  await famille({ avecPhoto: true }); await carteFilm('c-film-1', 'un'); st = await stockage(); st.ecran.querySelectorAll('.storage-row')[1].click(); await dodo(8); st.ecran.querySelectorAll('.storage-row')[1].click(); await jusque(suivant); suivant()?.click(); await jusque(() => bouton('donne_trouve')); bouton('donne_trouve')?.click(); vrai(await jusque(() => fini(st.note())), 'touché deux fois pendant la préparation : un seul fichier, et elle vient'); st.fermer();
  await famille({ avecPhoto: true }); await carteFilm('c-film-1', 'un'); st = await stockage(); await st.toucher('films'); const ligne = st.ecran.querySelectorAll('.storage-row')[0]; egal(ligne.dataset.armed, 'true', 'le nettoyage attend son second toucher'); await st.toucher('sauver'); vrai(!ligne.dataset.armed && !/Appuyer encore/.test(st.dit('films')), 'on sauvegarde d’abord : il ne l’attend plus'); await jusque(suivant); st.fermer();
});

await partie('« Stockage » en darija et en arabe : pas un mot de français dans ce qui prévient', async () => {
  const vieux = { id: 'e1', goalId: 'C.1', ts: Date.now() - 240 * JOUR, day: '2026-04-01', week: '2026-W14', result: 'plus', meta: {} }; const lu = (n) => texte({ textContent: traduit(n) });
  for (const [lang, script, nom] of [['dr', 'arabe', 'darija'], ['ar', 'arabe', 'arabe'], ['dr', 'latin', 'darija latine']]) {
    for (const cas of ['gardées et pas gardées', 'absentes', 'on ne sait pas', 'jamais']) {
      await famille({ jours: cas === 'jamais' ? null : 2 }); await ecriture(lang, script); await carteFilm('c-film-1', 'un'); await db.putTrials([vieux]); const ids = ['c-film-1']; if (cas === 'gardées et pas gardées' || cas === 'absentes') { const { contenuDuFichier } = E; const dedans = await contenuDuFichier?.({ cards: cas === 'absentes' ? [] : await db.getAllCards(), trials: cas === 'absentes' ? [] : [vieux], includeMedia: true }); await E.noterSauvegarde({ medias: true, motDePasse: true, dedans }, Date.now() - 3 * JOUR + 5 + 2 * JOUR); ids.push('c-film-2'); await carteFilm('c-film-2', 'deux'); }
      const st = await stockage(); for (const quoi of ['films', 'essais']) { await st.toucher(quoi); const t = lu(st.ecran.querySelectorAll('.storage-row')[quoi === 'films' ? 0 : 2]).replace('🎬', ''); if (script === 'arabe') vrai(!/[a-zà-ÿ]{2,}/i.test(t) && /[\u0600-\u06ff]/.test(t), `${nom}, ${quoi}, ${cas} : ${t}`); else { const neuves = st.ecran.querySelectorAll('.storage-line').map(texte).filter((x) => x.includes('nouskha') || x.includes('milf') || x.includes('T7efd')); vrai(cas === 'jamais' || (neuves.length && !/[\u0600-\u06ff]/.test(neuves.join(' '))), `${nom}, ${quoi}, ${cas} : ${t}`); } }
      st.fermer(); magasins.trials.clear();
    }
  }
  await ecriture('fr');
});

await partie('une famille sans photo ni voix à elle ne lit pas « Sans les photos ni les voix »', async () => {
  const SANS = /[Ss]ans les photos/; const tout = () => texte(panneau());
  await famille(); await preparer(); await jusque(attente); vrai(suivant() && !SANS.test(tout()), `le fichier est fabriqué (${tout().slice(0, 200)})`); suivant()?.click(); await jusque(() => bouton('donne_trouve')); vrai(!SANS.test(tout()), 'téléchargé'); $('backup-pill')?.click(); await dodo(80); vrai(!SANS.test(tout()), 'redessiné par la pastille'); await cadenas(); vrai(!SANS.test(tout()), 'cadenas rouvert');
  bouton('donne_trouve')?.click(); await jusque(() => fini(tout())); vrai(!SANS.test(tout()) && fini(tout()), `à la fin (${tout().slice(0, 200)})`); const p = await partout(); vrai(!SANS.test(Object.values(p).join(' ')), 'ni ailleurs');
  for (const etape of ['prete', 'donnee']) { await famille({ commencee: { at: Date.now() - JOUR, nom: 'x.json', etape, medias: false, illisibles: 0 } }); await dodo(80); vrai(tout() && !SANS.test(tout()), `au retour, ${etape} (${tout().slice(0, 160)})`); } bouton('donne_trouve')?.click(); await jusque(() => fini(tout())); vrai(!SANS.test(tout()), 'et finie au retour');
  // Une photo ajoutée en cours de route : là, il faut le dire.
  await famille(); await preparer(); suivant()?.click(); await jusque(() => bouton('donne_trouve')); await ajouter(); bouton('donne_trouve')?.click(); await jusque(() => fini(tout())); vrai(/Sauvegardé, sans les photos ni les voix/.test(tout()), 'une photo ajoutée après le fichier : dit à la fin');
  await famille({ avecPhoto: true }); await preparer(); bouton('copie_sans')?.click(); await jusque(suivant); vrai(SANS.test(clair()), 'une famille qui en a, et qui répond non : dit'); await famille({ avecPhoto: true, commencee: { at: Date.now() - JOUR, nom: 'x.json', etape: 'donnee', medias: false, illisibles: 0 } }); await dodo(80); vrai(SANS.test(clair()), 'au retour aussi');
  await famille(); garder('aboutMe', { aime: 'les ballons' }); await preparer(); await jusque(suivant); vrai(/Sans la fiche « Sur moi »/.test(clair()) && !/Sans les photos ni les voix/.test(clair()), `seulement la fiche « Sur moi » : c’est elle qui est dite (${clair().slice(0, 200)})`); vrai(!SANS.test(tout()), 'et le détail replié ne parle pas de photos non plus'); magasins.settings.delete('aboutMe');
});

await partie('« Finir » une ancienne après un ajout : l’écran dit que l’ajout n’y est pas', async () => {
  const PAS_DEDANS = /ajouté quelque chose après ce fichier, il n’y est pas/;
  await telechargee({ avecPhoto: true }); vrai(!PAS_DEDANS.test(clair()), 'rien d’ajouté : rien à dire'); await ajouter(); $('export').click(); await jusque(() => bouton('copie_avec')); vrai(!bouton('copie_finir'), 'après un ajout, la question ne propose plus de finir l’ancienne');
  $('backup-pill')?.click(); vrai(await jusque(() => bouton('donne_trouve')) && PAS_DEDANS.test(clair()), `la pastille y mène, et le dit à côté du bouton (${clair().slice(0, 120)})`); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(PAS_DEDANS.test(clair()), 'et à la fin encore, sous le ✅');
  await telechargee({ avecPhoto: true }); await ajouter('c-video'); $('backup-pill')?.click(); await dodo(120); vrai(bouton('donne_trouve') && PAS_DEDANS.test(clair()), 'étape encore ouverte, touchée par la pastille : dit au bouton'); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(PAS_DEDANS.test(clair()), 'et à la fin');
  await telechargee({ avecPhoto: true }); await ajouter('c-video'); document.querySelectorAll('[data-lang-choice]').find((b) => b.dataset.langChoice === 'fr')?.click(); await dodo(150); vrai(PAS_DEDANS.test(clair()), 'l’étape encore ouverte le dit aussi'); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(PAS_DEDANS.test(clair()), 'à la fin aussi');
  await famille({ avecPhoto: true, commencee: { at: Date.now() - JOUR, nom: 'x.json', etape: 'donnee', medias: false, illisibles: 0 } }); await dodo(60); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(PAS_DEDANS.test(clair()) && /Pour les garder aussi/.test(clair()), 'au retour, sans les photos : les deux conseils');
  await famille({ avecPhoto: true, commencee: { at: Date.now() - JOUR, nom: 'x.json', etape: 'donnee', medias: true, illisibles: 0 } }); await dodo(60); vrai(PAS_DEDANS.test(clair()), 'au retour : Kalimati ne sait pas, il le dit'); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(PAS_DEDANS.test(clair()), 'et à la fin');
  await telechargee({ avecPhoto: true }); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(!PAS_DEDANS.test(clair()) && /refaites une sauvegarde/.test(clair()), 'rien d’ajouté : la phrase ordinaire');
  poser('prompt', () => 'balancoire-verte-2026'); const zone = enFond(); await famille(); await calme(); await AD.exportEncryptedBackup({ zone }); await jusque(() => bouton('donne_trouve', zone)); vrai(!PAS_DEDANS.test(clair(zone)), 'chiffrée, rien d’ajouté'); await ajouter(); bouton('donne_trouve', zone)?.click(); await jusque(() => fini(texte(zone))); vrai(PAS_DEDANS.test(clair(zone)), 'chiffrée, après un ajout : dit à la fin'); zone.remove();
});

await partie('le compteur d’ajouts voit tout ce qui entre dans la sauvegarde', async () => {
  const bouge = async (quoi, faire, attendu = true) => { const n = db.nombreEcritures?.(); await faire(); egal(db.nombreEcritures?.() > n, attendu, quoi); };
  await bouge('une carte', () => ajouter('c-compte')); await bouge('une carte supprimée', () => db.deleteCard('c-compte')); await bouge('un réglage', () => db.setSetting('darijaScript', 'arabe')); await bouge('plusieurs réglages', () => db.setSettings({ darijaScript: 'arabe' })); await bouge('un réglage changé sur place', () => db.updateSetting('visualScenes', () => []));
  await bouge('les étoiles', () => window.dispatchEvent(new CustomEvent('kalimati:stars'))); await bouge('une lecture', () => db.getAllCards(), false); vrai(/ecrit: compterEcriture/.test(lire('db.js')) && /if \(mode === 'readwrite'\) ecrit\(\)/.test(lire('modules/dossiers-cabinet.js')), 'un dossier du cabinet rangé dans l’autre base aussi'); await bouge('la fiche et la date de la sauvegarde', async () => { await db.setSettings({ lastBackupAt: 1, backupPending: null }); await db.updateSetting('backupPending', () => null); }, false); magasins.settings.delete('visualScenes');
  await bouge('ce que l’application note pour elle-même', async () => { await db.setSetting('diagnosticLog', []); await db.setSetting('layoutFingerprint', 'x'); magasins.settings.delete('idbEncryptionMigrated'); await db.encryptSensitiveAtRest(); }, false); await bouge('un réglage inconnu', () => db.setSetting('cle-inconnue', 1)); await bouge('un réglage effacé', () => db.deleteSetting('cle-inconnue'));
  await famille(); const cartes = magasins.cards; const valeurs = cartes.values; let fait = false; cartes.values = function values() { const r = valeurs.call(this); if (!fait) { fait = true; db.compterEcriture(); } return r; }; await telechargeeIci(); cartes.values = valeurs; vrai(fait && /ajouté quelque chose après ce fichier/.test(clair()), 'un ajout pendant la fabrication compte comme un ajout après');
});

await partie('l’application restée ouverte : l’étape d’un autre jour dit sa date, puis s’en va', async () => {
  await telechargee({ avecPhoto: true }); vrai(/La date changera à ce moment-là/.test(clair()), 'le jour même'); await plusTard(2 * JOUR, async () => { await cadenas(); vrai(/La date sera alors : il y a 2 jours/.test(clair()) || (/il y a 2 jours/.test(clair()) && !/La date changera à ce moment-là/.test(clair())), `deux jours plus tard : la vieille date est dite avant (${clair().slice(0, 200)})`); vrai(bouton('donne_trouve'), 'le geste reste'); });
  await telechargee({ avecPhoto: true }); await plusTard(20 * JOUR, async () => { await cadenas(); vrai(!bouton('donne_trouve') && panneau().hidden, 'vingt jours plus tard : ce fichier n’est plus proposé'); $('backup-reminder')?.querySelectorAll('button')[0]?.click(); vrai(await jusque(() => bouton('copie_avec') || suivant()), 'le rappel en fait un neuf'); });
  await telechargee({ avecPhoto: true }); await plusTard(2 * JOUR, async () => { document.dispatchEvent(new Event('visibilitychange')); vrai(await jusque(() => /il y a 2 jours/.test(clair()), 1500), 'cadenas resté ouvert, l’application revient à l’écran : la date est dite aussi'); });
  await telechargee({ avecPhoto: true }); await plusTard(2 * JOUR, async () => { $('backup-pill')?.click(); vrai(await jusque(() => /il y a 2 jours/.test(clair()), 1500), 'par la pastille aussi'); });
  await famille({ telephone: 'site iPhone' }); let fermer; navigator.share = () => new Promise((ok) => { fermer = ok; }); await preparer(); suivant()?.click(); await jusque(() => fermer); await plusTard(JOUR, async () => { await cadenas(); fermer?.(); vrai(await jusque(() => fini(texte(panneau())), 2000), 'feuille ouverte à minuit : sa réponse n’est pas perdue'); });
  await famille({ commencee: { at: Date.now() - 13 * JOUR, nom: 'x.json', etape: 'donnee', medias: false, illisibles: 0 } }); await dodo(60); vrai(bouton('donne_trouve') && /il y a 13 jours/.test(clair()), 'treize jours : encore là, avec sa date');
});

await partie('deux enfants : on sait quel numéro chercher, à chaque étape', async () => {
  const C = await import('../modules/child-profiles.js'); const id = C.addChild('Essai', '🦊'); const NUMERO = /le numéro 1 veut dire/; try {
    await telechargee(); vrai(NUMERO.test(clair()) && /-enfant-1/.test(sortis[0]), `téléchargée : le numéro est expliqué (${clair().slice(0, 160)})`); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); vrai(/un seul enfant/.test(clair()), 'à la fin : un seul enfant, encore dit');
    await famille({ commencee: { at: Date.now() - JOUR, nom: 'kalimati-sauvegarde-2026-12-31-enfant-1.json', etape: 'donnee', medias: false, illisibles: 0 } }); await dodo(80); vrai(NUMERO.test(clair()), 'au retour aussi'); await famille({ commencee: { at: Date.now() - JOUR, nom: 'kalimati-sauvegarde-2026-12-31.json', etape: 'donnee', medias: false, illisibles: 0 } }); await dodo(80); vrai(!NUMERO.test(clair()), 'un fichier d’avant le second enfant n’a pas de numéro : rien à expliquer');
    poser('prompt', () => 'balancoire-verte-2026'); const zone = enFond(); await famille(); await AD.exportEncryptedBackup({ zone }); await jusque(() => bouton('donne_trouve', zone)); vrai(NUMERO.test(clair(zone)), 'chiffrée : expliqué aussi'); zone.remove();
  } finally { await C.removeChild(id).catch(() => {}); }
});

await partie('deux sauvegardes commencées : la plus récente n’est jamais oubliée', async () => {
  poser('prompt', () => 'balancoire-verte-2026'); const deux = async () => { await famille(); await preparer(); await jusque(attente); const at = attente().at; await dodo(20); const zone = enFond(); await AD.exportEncryptedBackup({ zone }); await jusque(() => attente()?.chiffree && attente()?.etape === 'donnee'); return { zone, at }; };
  let d = await deux(); suivant()?.click(); await jusque(() => bouton('donne_trouve')); await dodo(60); egal([attente()?.chiffree, attente()?.at > d.at], [true, true], 'la simple téléchargée ensuite n’écrase pas la fiche de la chiffrée'); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); await dodo(120); egal(attente()?.chiffree, true, 'la simple finie : la chiffrée attend encore'); vrai(fini(texte(panneau())) && /pas finie/.test(texte($('backup-reminder'))), 'son ✅ reste à lire, et le rappel dit qu’une autre attend'); $('backup-reminder')?.querySelectorAll('button')[0]?.click(); vrai(await jusque(() => bouton('donne_trouve') && /kalimati\.enc/.test(clair())), 'le rappel y mène'); d.zone.remove();
  await telechargee(); bouton('donne_trouve')?.click(); await jusque(() => fini(texte(panneau()))); await calme(); await preparer(); await jusque(attente); await dodo(20); { const zone = enFond(); await AD.exportEncryptedBackup({ zone }); await jusque(() => attente()?.chiffree && attente()?.etape === 'donnee'); bouton('copie_annuler')?.click(); vrai(await jusque(() => bouton('donne_trouve') && /kalimati\.enc/.test(clair()), 2000), 'moins d’une minute après un ✅, la simple annulée laisse voir la chiffrée qui attend'); zone.remove(); }
  await famille({ commencee: { at: Date.now() + 30 * JOUR, nom: 'z.json', etape: 'prete', medias: false, illisibles: 0 } }); await preparer(); await jusque(() => attente()?.nom !== 'z.json'); vrai(attente()?.nom !== 'z.json', 'une fiche du futur (horloge reculée) ne bloque pas la neuve');
  d = await deux(); const plusRecente = { at: Date.now() + 0, nom: 'y.json', etape: 'donnee', medias: true, illisibles: 0 }; await dodo(5); garder('backupPending', plusRecente); bouton('copie_annuler', d.zone)?.click(); await dodo(150); egal(attente()?.nom, 'y.json', 'annuler la chiffrée n’efface pas une autre, commencée depuis'); d.zone.remove();
});

await partie('sans les photos, puis recommencée : la question revient', async () => {
  await famille({ avecPhoto: true, commencee: { at: Date.now() - JOUR, nom: 'x.json', etape: 'donnee', medias: false, illisibles: 0 } }); await dodo(60); bouton('donne_encore')?.click(); vrai(await jusque(() => bouton('copie_avec')), 'la famille a des photos : on demande'); bouton('copie_avec')?.click(); await jusque(suivant); await jusque(() => attente()?.medias); egal(attente()?.medias, true, 'et elles y sont');
});

await partie('ce qui ne répond pas ne bloque pas l’écran', async () => {
  { poser('prompt', () => 'balancoire-verte-2026'); const zone = enFond(); await famille({ telephone: 'site iPhone' }); const reponses = []; navigator.share = () => new Promise((ok, non) => { reponses.push([ok, non]); }); void AD.exportEncryptedBackup({ zone }); await jusque(() => reponses.length === 1); await plusTard(6000, async () => { bouton('copie_b_choisir', zone)?.click(); await jusque(() => reponses.length === 2); }); reponses[1]?.[0](); vrai(await jusque(() => fini(texte(zone))), 'chiffrée, feuille muette puis seconde feuille : ✅'); reponses[0]?.[1](Object.assign(new Error('fermée'), { name: 'AbortError' })); await dodo(120); vrai(fini(texte(zone)) && attente() === null, 'la première répond tard : la sauvegarde finie le reste'); zone.remove(); }
  poser('prompt', () => 'balancoire-verte-2026'); await famille({ telephone: 'site iPhone', commencee: { at: Date.now() - JOUR, nom: 'x.kalimati.enc', etape: 'prete', medias: true, illisibles: 0, chiffree: true } }); await dodo(60); navigator.share = () => new Promise(() => {}); bouton('copie_recommencer')?.click(); vrai(await jusque(() => bouton('copie_annuler') && /Choisir où garder/.test(clair()), 2500), `la feuille ne répond jamais : les boutons sont là (${clair().slice(0, 80)})`); egal($('export').disabled, false, '« Sauvegarder » n’est pas éteint'); bouton('copie_annuler')?.click(); await jusque(() => attente() === null);
  await famille({ telephone: 'site iPhone' }); let appels = 0; navigator.share = () => { appels += 1; return new Promise(() => {}); }; await preparer(); suivant()?.click(); suivant()?.click(); egal(appels, 1, 'une feuille à la fois'); await plusTard(6000, async () => { suivant()?.click(); }); egal(appels, 2, 'muette depuis six secondes : le bouton remarche'); bouton('copie_annuler')?.click(); await jusque(() => attente() === null);
  // 02/01/2027 : dans l'application, un gros fichier s'écrit en plusieurs fois avant la feuille. Un second toucher ne mélange rien, et un fichier déjà donné n'est jamais réécrit :
  // Drive ou Fichiers peut encore le lire. Le téléphone garde ici les octets vraiment écrits, et ce que la feuille a donné.
  const AD2 = await import('../modules/admin-files.js'); const disque = new Map(); const donnes = []; let faits = []; let arrets = []; let bloque = false; let reponse = () => new Promise(() => {});
  const telephone = async (lequel) => { await famille({ telephone: lequel }); await carteFilm('c-film-1', 'x'.repeat(16e6)); disque.clear(); donnes.length = 0; faits = []; arrets = []; bloque = false;
    globalThis.Capacitor.nativePromise = async (plugin, methode, o) => { faits.push(methode); if (plugin === 'Share') { donnes.push(o.files[0].slice(7)); return reponse(); } if (methode === 'deleteFile') { disque.delete(o.path); return {}; } if (methode === 'stat') { if (!disque.has(o.path)) throw new Error('absent'); return { size: disque.get(o.path).reduce((t, b) => t + b.length, 0) }; }
      if (bloque && methode === 'appendFile') await new Promise((ok, non) => { arrets.push({ ok, non }); }); const b = Buffer.from(o.data, 'base64'); disque.set(o.path, methode === 'writeFile' ? [b] : [...disque.get(o.path), b]); return { uri: `file://${o.path}` }; }; };
  const entierLa = (ou) => { try { return JSON.parse(Buffer.concat(disque.get(ou)).toString()).format?.startsWith('kalimati-backup'); } catch { return false; } }; const combien = (m) => faits.filter((x) => x === m).length; const lacher = () => { bloque = false; arrets.splice(0).forEach((a) => a.ok()); };
  for (const chiffree of [false, true]) {
    const quoi = chiffree ? 'chiffrée' : 'simple'; const lancer = async () => { const zone = chiffree ? enFond() : panneau(); if (chiffree) { poser('prompt', () => 'balancoire-verte-2026'); void AD2.exportEncryptedBackup({ zone }); } else { $('backup-media').checked = true; await preparer(); await dodo(20); suivant()?.click(); } await jusque(() => faits.length > 0, 9000); return zone; };
    const toucher = (zone) => (bouton('copie_b_choisir', zone) || suivant())?.click();
    // Le fichier avance : le bouton attend. Plus rien depuis six secondes : il remarche, dans un autre dossier. Une seule feuille, la plus récente.
    await telephone('application iPhone'); bloque = true; let zone = await lancer(); await jusque(() => arrets.length === 1); await plusTard(4000, async () => { arrets.shift().ok(); await jusque(() => arrets.length === 1); });
    await plusTard(8000, async () => { toucher(zone); await dodo(40); }); egal(combien('writeFile'), 1, `${quoi} : un morceau est passé il y a quatre secondes, le bouton attend encore`); bouton('copie_annuler', zone)?.click(); lacher(); await jusque(() => attente() === null && combien('deleteFile') === 1); if (chiffree) zone.remove();
    for (const fin of ['finit', 'casse']) {
      await telephone('application iPhone'); bloque = true; zone = await lancer(); await jusque(() => arrets.length === 1); toucher(zone); await dodo(30); egal(combien('writeFile'), 1, `${quoi} : le fichier s’écrit encore, le second toucher attend`);
      await plusTard(6000, async () => { toucher(zone); await jusque(() => arrets.length === 2); }); egal(combien('writeFile'), 2, `${quoi} : plus de signe de vie depuis six secondes, le bouton remarche`);
      const [vieux] = arrets.splice(0, 1); if (fin === 'finit') vieux.ok(); else vieux.non(new Error('tard')); await jusque(() => combien('deleteFile') === 1); await dodo(120); toucher(zone); await dodo(30);
      egal([combien('writeFile'), donnes.length, /n’a pas marché|Aucun endroit/.test(texte(zone))], [2, 0, false], `${quoi} : le premier essai ${fin} tard, sans un mot, et le bouton attend toujours le second`);
      lacher(); await jusque(() => donnes.length); await dodo(150); egal([donnes.length, [...disque.keys()], entierLa(donnes[0])], [1, donnes, true], `${quoi} : une seule feuille, celle du second, entière ; le premier, pas fini, est effacé`);
      bouton('copie_annuler', zone)?.click(); await jusque(() => attente() === null); if (chiffree) zone.remove(); }
    // Annulée, ou cadenas refermé, pendant l'écriture : aucune feuille ne s'ouvre, devant l'adulte ou devant l'enfant.
    for (const geste of ['annuler', 'cadenas']) { await telephone('application iPhone'); bloque = true; zone = await lancer(); await jusque(() => combien('appendFile') === 1); if (geste === 'annuler') bouton('copie_annuler', zone)?.click(); else { state.parent = false; app.renderAll(); } await dodo(30); lacher(); await jusque(() => combien('deleteFile') > 0); await dodo(120);
      egal([donnes.length, disque.size], [0, 0], `${quoi}, ${geste} pendant l’écriture : aucune feuille, et le fichier pas fini ne prend plus de place`); if (geste === 'cadenas') { state.parent = true; app.renderAll(); await dodo(60); vrai(attente() !== null && !fini(texte(zone)), `${quoi} : elle reste à finir`); bouton('copie_annuler', zone)?.click(); await jusque(() => attente() === null); } if (chiffree) zone.remove(); }
    // « Exporter » touché une deuxième fois dans la même minute, donc le même nom : le premier laisse la place, sans écrire sur l'écran du second.
    if (chiffree) for (const quand of ['dès le mot de passe', 'pendant l’écriture']) { await telephone('application iPhone'); bloque = true; zone = await lancer(); await jusque(() => arrets.length === 1); const tot = quand !== 'pendant l’écriture';
      if (tot) poser('prompt', () => { lacher(); return 'balancoire-verte-2026'; }); void AD2.exportEncryptedBackup({ zone }); if (!tot) { await jusque(() => arrets.length === 2, 9000); arrets.shift().ok(); } await jusque(() => combien('deleteFile') === 1, 6000); await dodo(120);
      if (!tot) vrai(!donnes.length && !/Aucun endroit/.test(texte(zone)), 'deux exports : le premier s’arrête, sans un mot'); lacher(); await jusque(() => donnes.length, 9000); await dodo(300); egal([donnes.length, entierLa(donnes[0])], [1, true], `deux exports, ${quand} : une feuille, un fichier entier`); bouton('copie_annuler', zone)?.click(); await jusque(() => attente() === null); zone.remove(); }
    // Android : « recommencer » redonne le même fichier sans y toucher. S'il n'est plus là, il est écrit ailleurs.
    reponse = async () => ({ activityType: 'drive' }); await telephone('application Android'); zone = await lancer(); await jusque(() => bouton('donne_encore', zone), 6000); const [premier] = donnes; bouton('donne_encore', zone)?.click(); await jusque(() => donnes.length === 2); egal([donnes[1], combien('writeFile')], [premier, 1], `${quoi} : le même fichier, pas réécrit`);
    await jusque(() => bouton('donne_encore', zone)); disque.delete(premier); bouton('donne_encore', zone)?.click(); await jusque(() => donnes.length === 3, 6000); vrai(donnes[2] !== premier && entierLa(donnes[2]), `${quoi} : le téléphone l’avait nettoyé, il est refait, entier`); bouton('copie_annuler', zone)?.click(); await jusque(() => attente() === null); if (chiffree) zone.remove();
    // Une panne au milieu : rien n'est donné, et « Réessayez » marche.
    await telephone('application Android'); let panne = true; const vraiPont = globalThis.Capacitor.nativePromise; globalThis.Capacitor.nativePromise = async (p, m, o) => { if (panne && m === 'appendFile') { panne = false; throw new Error('plein'); } return vraiPont(p, m, o); };
    zone = await lancer(); await jusque(() => /n’a pas marché/.test(texte(zone)), 6000); vrai(/n’a pas marché/.test(texte(zone)) && !donnes.length && !disque.size, `${quoi} : panne dite, rien de donné, et la place est rendue`); toucher(zone); await jusque(() => donnes.length); vrai(donnes.length === 1 && entierLa(donnes[0]), `${quoi} : le second essai est entier`); reponse = () => new Promise(() => {}); await jusque(() => bouton('donne_encore', zone)); bouton('copie_annuler', zone)?.click(); await jusque(() => attente() === null); if (chiffree) zone.remove();
  }
  TELEPHONES['site iPhone'](); const zone = enFond(); await AD.exportEncryptedBackup({ zone }); vrai(await jusque(() => fini(texte(zone))), 'et la chiffrée repart ensuite, sans recharger'); zone.remove();
  await famille({ avecPhoto: true, commencee: { at: Date.now() - JOUR, nom: 'x.json', etape: 'donnee', medias: true, illisibles: 0 } }); await dodo(60); const valeurs = magasins.cards.values; magasins.cards.values = () => { throw new Error('mémoire muette'); }; $('backup-media').checked = true; $('export').click(); await jusque(() => /n’a pas pu être préparée/.test(texte(panneau())), 2500); magasins.cards.values = valeurs; $('backup-media').checked = false; vrai(/n’a pas pu être préparée/.test(texte(panneau())), 'une préparation ratée est dite'); $('backup-pill')?.click(); vrai(await jusque(() => bouton('donne_trouve'), 2000), 'et la pastille mène encore à l’ancienne, qui attend');
  await famille(); await preparer(); await jusque(attente); await refuse('backupPending', async () => { bouton('copie_annuler')?.click(); await dodo(150); }); await cadenas(); vrai(attente() ? bouton('copie_annuler') || bouton('copie_recommencer') : true, 'annulée, téléphone plein : on peut encore l’annuler');
});

await partie('un enregistrement raté est dit, avec le bouton pour refaire', async () => {
  const casser = () => { const f = globalThis.Capacitor.nativePromise; globalThis.Capacitor.nativePromise = async (plugin, ...r) => { if (plugin === 'Filesystem') throw new Error('disque plein'); return f(plugin, ...r); }; };
  await famille({ telephone: 'application iPhone' }); await preparer(); casser(); suivant()?.click(); vrai(await jusque(() => /L’enregistrement n’a pas marché/.test(clair()), 2500) && suivant(), `simple : dit (${clair().slice(0, 90)})`);
  poser('prompt', () => 'balancoire-verte-2026'); await famille({ telephone: 'application iPhone' }); casser(); const zone = enFond(); await AD.exportEncryptedBackup({ zone }); vrai(/L’enregistrement n’a pas marché/.test(clair(zone)) && bouton('copie_b_choisir', zone), `chiffrée : dit (${clair(zone).slice(0, 90)})`); zone.remove();
  await famille({ telephone: 'application Android' }); const z2 = enFond(); await AD.exportEncryptedBackup({ zone: z2 }); await jusque(() => attente()?.etape === 'donnee'); egal(attente()?.application, true, 'chiffrée donnée à une application : la fiche le sait'); z2.remove(); await jusque(() => bouton('donne_trouve')); vrai(/Ouvrez l’application où vous l’avez mis/.test(clair()) && !/Téléchargements/.test(clair()), 'au retour, on cherche dans cette application');
});

await partie('l’heure, le journal et le doigt', async () => {
  await famille(); const cartes = magasins.cards; const valeurs = cartes.values; let lu = 0; cartes.values = function values() { const t = Date.now(); while (Date.now() < t + 25); lu = Date.now(); return valeurs.call(this); }; await preparer(); await jusque(attente); cartes.values = valeurs; vrai(lu && attente()?.at < lu, 'l’heure est celle d’avant la lecture : ce qu’on ajoute pendant n’est pas dit gardé');
  const journal = $('backup-utterance'); await famille(); journal.checked = true; await preparer(); await jusque(attente); egal(attente()?.journal, true, 'le journal demandé est noté : « Recommencer » ne le perd pas'); journal.checked = false; await telechargee(); journal.checked = true; $('export').click(); vrai(await jusque(suivant), 'journal coché ensuite : un autre fichier, avec lui'); journal.checked = false;
  await famille(); await preparer(); await jusque(attente); await dodo(120); egal($('backup-reminder') ?? null, null, 'pendant l’étape, aucun bandeau ne pousse le bouton'); vrai(/sansDoubleToucher\(\$\('#backup-panel'\)\)/.test(lire('modules/backup-ui.js')), 'le panneau ignore un double toucher (essayé au navigateur)');
});

// La darija et l'arabe : c'est là que le début et la fin portaient presque les mêmes mots, et les deux boutons presque le même nom.
await partie('darija et arabe : le début et la fin ne se ressemblent plus, et pas un mot de français', async () => {
  for (const [lang, script, nom] of [['dr', 'arabe', 'darija'], ['ar', 'arabe', 'arabe'], ['dr', 'latin', 'darija latine']]) {
    await famille({ avecPhoto: true }); await ecriture(lang, script); const lus = [];
    const lireEtape = (quoi) => { const t = texte({ textContent: traduit(panneau()) }).replace(/kalimati-[\w.-]+/g, ''); lus.push(t); if (script === 'latin') vrai(!/[\u0600-\u06ff]/.test(t), `${nom}, ${quoi} : pas de lettres arabes (${(t.match(/.{0,40}[\u0600-\u06ff].{0,80}/) || [''])[0]})`); else vrai(!/[a-zà-ÿ]{2,}/i.test(t), `${nom}, ${quoi} : pas un mot de français (${t.slice(0, 160)})`); return t; };
    $('export').click(); await jusque(() => bouton('copie_sans') || suivant()); lireEtape('la question'); bouton('copie_sans')?.click(); if (!vrai(await jusque(suivant), `${nom} : le fichier est fabriqué`)) continue;
    const debut = lireEtape('fabriqué'); vrai(!fini(debut) && !/جاهزة|واجدة|wajda/.test(debut), `${nom} : rien ne dit « prête » avant la fin`);
    const noms = [texte($('export')), texte(suivant())].map((x) => x.replace(/[^\p{L}\s]/gu, '').trim()); vrai(!noms[1].split(/\s+/).some((mot) => noms[0].split(/\s+/).includes(mot)), `${nom} : deux boutons, deux noms (${noms.join(' | ')})`);
    suivant().click(); await jusque(() => bouton('donne_trouve')); lireEtape('téléchargé'); bouton('donne_trouve')?.click(); vrai(await jusque(() => fini(texte(panneau()))), `${nom} : ✅ à la fin seulement`); lireEtape('fini');
    for (const t of Object.values(await partout()).map((x) => texteEcran(x))) vrai(script === 'latin' || !/[a-zà-ÿ]{2,}/i.test(t), `${nom} : partout sans français (${t})`);
  }
  await ecriture('fr');
});

await partie('rangement : la fiche ne part jamais ailleurs, les phrases sont complètes, tout marche sans internet', async () => {
  const { EXPORTED_SETTINGS } = await import('../modules/donnees-famille.js'); vrai(!EXPORTED_SETTINGS.includes('backupPending') && E.noterCommencee, 'la fiche « commencée » ne part pas dans une sauvegarde'); const { MESSAGES_COPIE } = await M('messages-copie'); const cles = Object.keys(MESSAGES_COPIE || {}); egal(cles.length, 39, '39 phrases neuves');
  for (const k of cles) { egal(MESSAGES_ADULTES[k], MESSAGES_COPIE[k], `${k} se lit avec les autres`); vrai(!/✅/.test(Object.values(MESSAGES_COPIE[k]).join('')), `${k} : pas de ✅ ici`); } const sw = lire('sw.js'); for (const f of ['messages-copie', 'etapes-copie']) vrai(sw.includes(`./modules/${f}.js`), `${f}.js marche sans internet`);
  await famille(); await preparer(); await jusque(attente); vrai(!/balançoire/i.test(JSON.stringify(attente() ?? '')), 'rien de la famille dans la fiche');
});

if (erreurs.length) { console.error(`❌ ${erreurs.length} défaut(s) sur ${controles} contrôles :\n   ${erreurs.slice(0, 70).join('\n   ')}`); process.exit(1); }
console.log(`✅ Copie claire : ${controles} contrôles.`);
process.exit(0);
