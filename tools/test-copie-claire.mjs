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
const alertes = []; poser('alert', (m) => alertes.push(String(m)));
const app = await ouvrirLApplication({ lang: 'fr' }); const { state } = app; const $ = (id) => document.getElementById(id); const vue = $('view');
const db = await import('../db.js'); const E = await M('etat-sauvegarde'); const S = await M('section-i18n'); const L = await import('../modules/languages.js'); const { msg, MESSAGES_ADULTES } = await M('messages-adultes');
const clicDeBase = HTMLElement.prototype.click; HTMLElement.prototype.click = function click(...a) { if (this.tagName === 'A' && this.download) { sortis.push(this.download); return undefined; } return clicDeBase.apply(this, a); };
const texte = (n) => (n?.textContent || '').replace(/[\s\u2066-\u2069]+/g, ' ').trim();
const jusque = async (test, ms = 4000) => { for (let i = 0; i < ms / 20; i += 1) { if (await test()) return true; await dodo(20); } return false; };
const photo = () => new Blob(['photo'], { type: 'image/jpeg' });
const CLES = ['aboutMe', 'visualScenes', 'lastBackupAt', 'lastBackupContent', 'backupMediaLaterAt', 'backupPending'];
const panneau = () => $('backup-panel'); const boutons = (zone = panneau()) => zone.querySelectorAll('button'); const suivant = () => $('backup-save');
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
const preparer = async () => { $('export').click(); return jusque(() => suivant() || bouton('copie_sans'), 6000); };

await partie('avant la fin : pas de ✅, le bouton juste après la phrase, et la date qui attend le dit', async () => {
  await famille(); const avant = dateEcrite(); const debut = Date.now();
  if (!vrai(await preparer() && suivant(), 'le fichier est fabriqué')) return;
  const t = texte(panneau()); vrai(!fini(t) && !/prête/.test(t), `rien n’est gardé : ni ✅, ni « prête » (${t.slice(0, 90)})`); vrai(/n’est pas encore finie/.test(t), 'l’écran dit que ce n’est pas fini'); vrai(/deux gestes/.test(t), 'et combien de gestes restent');
  vrai(/Les photos et les voix ne sont pas dedans\./.test(t), 'et que les photos ne sont pas dedans');
  const enfants = panneau().children; const rang = enfants.findIndex((n) => n.contains(suivant())); vrai(rang >= 0 && rang <= 2, `le bouton vient juste après la phrase (rang ${rang})`);
  egal(texte(suivant()), 'Télécharger le fichier', 'le bouton dit ce que ce téléphone va faire');
  await jusque(attente); egal([attente()?.etape, attente()?.medias], ['prete', false], 'la fiche « commencée » est écrite'); vrai(attente()?.at >= debut, 'avec l’heure du fichier');
  let p = await partout(); egal(p, { accueil: 'Une sauvegarde est commencée, pas finie.', pastille: 'Sauvegarde · à finir', barre: '⚠️ Dernière sauvegarde : il y a 2 jours. Une sauvegarde est commencée, pas finie.' }, 'l’accueil, la pastille et la date le disent');
  suivant().click(); vrai(await jusque(() => bouton('donne_trouve')), 'puis « Je l’ai trouvé »'); const t2 = texte(panneau());
  vrai(!fini(t2) && /il reste un geste/.test(t2) && t2.includes(sortis[0]), `téléchargé : pas fini, et le nom du fichier (${t2.slice(0, 120)})`); vrai(/La date changera à ce moment-là/.test(t2), 'et quand la date changera'); egal(dateEcrite(), avant, 'la date n’a pas bougé');
  await jusque(() => attente()?.etape === 'donnee'); egal(attente()?.nom, sortis[0], 'la fiche garde le nom du fichier');
  await dodo(1100); const heureDuFichier = attente()?.at; bouton('donne_trouve').click(); vrai(await jusque(() => fini(texte(panneau()))), 'trouvé : enfin ✅'); egal(dateEcrite(), heureDuFichier, 'la date est celle où le fichier a été fabriqué'); egal(attente(), null, 'plus rien en attente');
  vrai(/refaites une sauvegarde/.test(texte(panneau())), 'et l’écran dit de recommencer après de nouvelles photos'); p = await partout(); egal(p, { accueil: 'Sauvegardé aujourd’hui', pastille: 'Sauvegarde · aujourd’hui', barre: '✅ Dernière sauvegarde : aujourd’hui. Photos et voix : il y a 2 jours.' }, 'et la date a changé partout');
});

await partie('sous la date : pourquoi elle est vieille', async () => {
  await famille(); const page = $('backup-explique'); vrai(/ne sauvegarde pas tout seul/.test(texte(page)) && /seulement quand une sauvegarde est finie/.test(texte(page)), `la phrase est là (${texte(page)})`);
  const corps = document.querySelector('.hub-sauvegarde .hub-body').children; const rang = (n) => corps.findIndex((x) => x.contains(n)); vrai(rang($('backup-age')) < rang(page) && rang(page) < rang(panneau()) && rang(panneau()) < rang($('backup-media')), 'la date, l’explication, l’étape, puis les cases');
});

await partie('les photos : l’adulte choisit avant, et rien n’est choisi pour lui', async () => {
  await famille({ avecPhoto: true }); if (!vrai(await preparer(), 'une réponse vient')) return;
  vrai(!suivant() && bouton('copie_avec') && bouton('copie_sans'), 'la question d’abord, aucun fichier'); if (!bouton('copie_avec')) return;
  egal(attente() ?? null, null, 'rien n’est commencé tant que l’adulte n’a pas répondu'); const genre = (b) => b.className.split(/\s+/).sort().join(' '); egal(genre(bouton('copie_avec')), genre(bouton('copie_sans')), 'les deux réponses ont le même poids');
  bouton('copie_sans').click(); await jusque(suivant); vrai(/ne sont pas dedans/.test(texte(panneau())), '« sans » : dit'); await jusque(attente); egal(attente()?.medias, false, 'et noté');
  await famille({ avecPhoto: true }); await preparer(); bouton('copie_avec').click(); await jusque(suivant); vrai(/contient vos photos et vos voix/.test(texte(panneau())) && /personne de confiance/.test(texte(panneau())), '« avec » : dit, avec la prudence'); egal($('backup-media').checked, false, 'la case ne bouge pas');
  await famille({ avecPhoto: true }); $('backup-media').checked = true; $('export').click(); vrai(await jusque(suivant) && !bouton('copie_avec'), 'case cochée : pas de question');
  await famille(); await preparer(); vrai(suivant(), 'aucune photo à elle : pas de question');
});

await partie('site iPhone : la feuille fermée n’est pas une sauvegarde, et l’écran le dit', async () => {
  await famille({ telephone: 'site iPhone' }); const avant = dateEcrite(); await preparer(); egal(texte(suivant()), 'Choisir où garder le fichier', 'le bouton dit qu’il faudra choisir'); vrai(/il reste un geste/.test(texte(panneau())), 'un seul geste');
  feuille = 'fermee'; suivant()?.click(); vrai(await jusque(() => /Aucune place n’a été choisie/.test(texte(panneau())), 1500), `fermée : dit (${texte(panneau()).slice(0, 120)})`); egal(dateEcrite(), avant, 'la date reste'); vrai(!fini(texte(panneau())), 'pas de ✅');
  vrai(/pas finie/.test((await partout()).barre), 'et la barre le dit'); feuille = 'gardee'; suivant()?.click(); vrai(await jusque(() => fini(texte(panneau()))), 'gardée : ✅'); vrai(dateEcrite() > avant, 'la date change'); egal(attente() ?? null, null, 'plus rien en attente');
});

await partie('applications des magasins : l’iPhone dit la vérité, Android demande à l’adulte', async () => {
  await famille({ telephone: 'application iPhone' }); let avant = dateEcrite(); await preparer(); feuille = 'fermee'; suivant()?.click(); vrai(await jusque(() => /Aucune place n’a été choisie/.test(texte(panneau())), 1500), 'iPhone, feuille fermée : dit'); egal(dateEcrite(), avant, 'iPhone : la date reste');
  feuille = 'gardee'; suivant()?.click(); vrai(await jusque(() => fini(texte(panneau()))), 'iPhone, gardée : ✅');
  await famille({ telephone: 'application Android' }); avant = dateEcrite(); await preparer(); vrai(/deux gestes/.test(texte(panneau())), 'Android : deux gestes'); suivant()?.click(); vrai(await jusque(() => bouton('donne_trouve'), 2000), `Android : une application s’est ouverte, rien ne prouve que le fichier est gardé (${texte(panneau()).slice(0, 100)})`);
  egal(dateEcrite(), avant, 'Android : pas de date avant'); vrai(!fini(texte(panneau())), 'Android : pas de ✅ avant'); vrai(/l’application choisie/.test(texte(panneau())), 'l’écran parle de l’application choisie'); bouton('donne_trouve')?.click(); vrai(await jusque(() => dateEcrite() > avant), 'trouvé : daté');
});

await partie('la sauvegarde chiffrée de Progrès suit les mêmes étapes', async () => {
  const { exportEncryptedBackup } = await import('../modules/admin-files.js'); poser('prompt', () => 'balancoire-verte-2026'); const zone = document.createElement('div'); document.body.append(zone);
  await famille({ telephone: 'application iPhone' }); const avant = dateEcrite(); feuille = 'fermee'; await exportEncryptedBackup({ zone }); await dodo(50); vrai(/Aucune place n’a été choisie/.test(texte(zone)) && bouton('copie_b_choisir', zone), `feuille fermée : dit, avec le bouton pour recommencer (${texte(zone).slice(0, 100)})`); egal(dateEcrite(), avant, 'la date reste'); egal([attente()?.etape, attente()?.chiffree], ['prete', true], 'commencée, pas finie');
  feuille = 'gardee'; bouton('copie_b_choisir', zone)?.click(); vrai(await jusque(() => alertes.some(fini)), 'gardée : ✅'); vrai(await jusque(() => dateEcrite() > avant), 'datée');
  await famille({ telephone: 'application Android' }); await exportEncryptedBackup({ zone }); vrai(bouton('donne_trouve', zone) && !alertes.some(fini), 'Android : « Je l’ai trouvé » avant le ✅'); bouton('donne_trouve', zone)?.click(); vrai(await jusque(() => fini(texte(zone))), 'trouvé : ✅'); zone.remove();
});

await partie('en revenant : la sauvegarde pas finie se voit, avec le geste qui reste', async () => {
  const at = Date.now() - JOUR; const nom = 'kalimati-sauvegarde-essai.json';
  await famille({ commencee: { at, nom, etape: 'donnee', medias: true, illisibles: 0 } }); await dodo(60);
  const t = texte(panneau()); vrai(!panneau().hidden && /Vous l’avez commencée hier/.test(t) && t.includes(nom), `téléchargée hier : le fichier à chercher (${t.slice(0, 120)})`); vrai(/pas finie/.test(texte($('backup-reminder'))) && /Finir la sauvegarde/.test(texte($('backup-reminder'))), `le rappel le dit (${texte($('backup-reminder'))})`);
  vrai(bouton('copie_annuler') && bouton('donne_encore'), 'pas retrouvée : la refaire, ou l’annuler');
  const section = document.querySelector('.hub-sauvegarde'); section.open = false; section.removeAttribute('open'); $('backup-reminder')?.querySelectorAll('button')[0]?.click(); vrai(section.open, 'le rappel ouvre la section fermée');
  bouton('donne_trouve')?.click(); vrai(await jusque(() => dateEcrite() === at), 'trouvée aujourd’hui : la date est celle du fichier, hier'); await dodo(60); egal($('backup-reminder') ?? null, null, 'le rappel part'); vrai(/Dernière sauvegarde : il y a 1 jour/.test((await partout()).barre), 'la barre dit hier, pas aujourd’hui');
  await famille({ commencee: { at, nom, etape: 'prete', medias: true, illisibles: 0 } }); await dodo(60); vrai(/le fichier n’a pas été gardé/.test(texte(panneau())), 'jamais gardée : il faut recommencer'); bouton('copie_recommencer')?.click(); vrai(await jusque(suivant), 'un toucher recommence'); vrai(/contient vos photos/.test(texte(panneau())), 'avec le même choix pour les photos');
  await famille({ commencee: { at, nom, etape: 'prete', medias: false, illisibles: 0 } }); await dodo(60); const avant = dateEcrite(); bouton('copie_annuler')?.click(); vrai(await jusque(() => attente() === null), 'annulée : oubliée'); egal(dateEcrite(), avant, 'et l’ancienne date reste'); vrai(/Rien n’est effacé/.test(texte(panneau())), 'rien n’est effacé, dit');
  await famille({ jours: 20, commencee: { at: Date.now() - 15 * JOUR, nom, etape: 'donnee', medias: true } }); await dodo(60); vrai(!/pas finie/.test((await partout()).barre) && /20 jours/.test(texte($('backup-reminder'))), 'après 14 jours, le rappel ordinaire reprend');
});

await partie('la date qui ne peut pas s’écrire est dite', async () => {
  await famille(); await preparer(); suivant()?.click(); await jusque(() => bouton('donne_trouve') || boutons().find((b) => /trouvé/.test(texte(b)))); const table = magasins.settings; const mettre = table.set;
  table.set = function set(k, v) { if (k === 'lastBackupAt') throw new Error('téléphone plein'); return mettre.call(this, k, v); };
  boutons().find((b) => /Je l’ai trouvé/.test(texte(b)))?.click(); await dodo(300); table.set = mettre; const t = texte(panneau()); vrai(/la date n’a pas pu s’écrire/.test(t) && !fini(t), `dit, sans ✅ (${t.slice(0, 120)})`);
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
  vrai(await jusque(suivant), 'le fichier est fabriqué'); vrai(/contient vos photos/.test(texte(panneau())), 'avec les photos, comme le bouton le dit'); egal($('backup-media').checked, false, 'la case ne reste pas cochée'); vrai(!/Enregistrer le fichier/.test(texte(ecran)) && /Finissez-la avant de nettoyer/.test(texte(ecran)), `l’écran dit de finir avant (${texte(ecran.querySelector('.storage-note'))})`); ecran.remove();
});

await partie('annuler, puis changer de langue', async () => {
  await famille(); await preparer(); const avant = dateEcrite(); bouton('copie_annuler')?.click(); vrai(await jusque(() => attente() === null), 'rien en attente'); vrai(/Sauvegarde annulée/.test(texte(panneau())), 'dit'); egal(dateEcrite(), avant, 'la date reste'); await dodo(60); vrai(!/pas finie/.test((await partout()).barre), 'la barre revient à la date seule');
  await famille(); await preparer(); for (const [lang, attendu] of [['ar', 'لم تنته بعد'], ['fr', 'pas encore finie']]) { document.querySelectorAll('[data-lang-choice]').find((b) => b.dataset.langChoice === lang)?.click(); await dodo(120); vrai(texte(panneau()).includes(attendu), `${lang} : l’étape ouverte suit la langue (${texte(panneau()).slice(0, 60)})`); }
});

await partie('plusieurs enfants : la sauvegarde ne garde que l’enfant ouvert, dit', async () => {
  await famille(); await preparer(); vrai(!/un seul enfant/.test(texte(panneau())), 'un seul enfant : rien à dire'); const C = await import('../modules/child-profiles.js'); const id = C.addChild('Essai', '🦊'); await famille(); await preparer(); vrai(/pour un seul enfant/.test(texte(panneau())), 'deux enfants : dit'); await C.removeChild(id).catch(() => {});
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
  const { EXPORTED_SETTINGS } = await import('../modules/donnees-famille.js'); vrai(!EXPORTED_SETTINGS.includes('backupPending') && E.noterCommencee, 'la fiche « commencée » ne part pas dans une sauvegarde'); const { MESSAGES_COPIE } = await M('messages-copie'); const cles = Object.keys(MESSAGES_COPIE || {}); egal(cles.length, 28, '28 phrases neuves');
  for (const k of cles) { egal(MESSAGES_ADULTES[k], MESSAGES_COPIE[k], `${k} se lit avec les autres`); vrai(!/✅/.test(Object.values(MESSAGES_COPIE[k]).join('')), `${k} : pas de ✅ ici`); } const sw = lire('sw.js'); for (const f of ['messages-copie', 'etapes-copie']) vrai(sw.includes(`./modules/${f}.js`), `${f}.js marche sans internet`);
  await famille(); await preparer(); await jusque(attente); vrai(!/balançoire/i.test(JSON.stringify(attente() ?? '')), 'rien de la famille dans la fiche');
});

if (erreurs.length) { console.error(`❌ ${erreurs.length} défaut(s) sur ${controles} contrôles :\n   ${erreurs.slice(0, 70).join('\n   ')}`); process.exit(1); }
console.log(`✅ Copie claire : ${controles} contrôles.`);
process.exit(0);
