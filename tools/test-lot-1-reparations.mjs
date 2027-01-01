#!/usr/bin/env node
/**
 * Lot 1 (11.18) : les réparations choisies par Aziz le 30/12/2026 (« Lance lot 1 »), points 1.a à 1.g. Les écrans sont vraiment ouverts et touchés,
 * dans une petite page (tools/fausse-page.mjs), sans navigateur. Tout est inventé : aucun enfant réel.
 * Le cadenas et la vraie application sont dans tools/test-lot-1-cadenas.mjs.
 *   node tools/test-lot-1-reparations.mjs 1.a n10          seulement ces parties
 *   KALIMATI_DOSSIER=/chemin/11.15 node tools/…            sur une autre version : chaque partie doit y échouer
 */
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Faux, attendre, bouton, boutons, jusque, questions, reponses, telecharges, texteDe } from './fausse-page.mjs';

const RACINE = path.resolve(process.env.KALIMATI_DOSSIER || path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
const mod = (p) => import(pathToFileURL(path.join(RACINE, p)).href);
const lire = (p) => fs.readFileSync(path.join(RACINE, p), 'utf8');
const choisis = process.argv.slice(2);
const erreurs = []; let controles = 0; let enCours = '';
const vrai = (ok, message) => { controles += 1; if (!ok) erreurs.push(`${enCours} : ${message}`); return Boolean(ok); };
const egal = (a, b, message) => { const [x, y] = [JSON.stringify(a), JSON.stringify(b)]; return vrai(x === y, `${message} : ${x} au lieu de ${y}`); };
async function partie(n, titre, essai) {
  if (choisis.length && !choisis.includes(n)) return;
  enCours = n; const avant = erreurs.length;
  try { await essai(); } catch (error) { erreurs.push(`${enCours} : arrêt — ${error?.stack || error}`); }
  console.log(`${erreurs.length === avant ? '✅' : '❌'} ${n} — ${titre}`);
}

// ---------- L'application ----------
document.body.className = 'parent';
const montres = []; Faux.prototype.scrollIntoView = function voir() { montres.push(this); }; // ce qui est amené sous les yeux
await mod('modules/storage.js');
const db = await mod('db.js');
const util = await mod('modules/util.js'); const { dayKey } = util;
const { setActiveLang } = await mod('modules/section-i18n.js'); setActiveLang('fr');
const { setDarijaScript } = await mod('modules/languages.js');
const { loadArabicTexts } = await mod('modules/texte-arabe.js');
const { arabicText, syncArabicScreen } = await mod('modules/ecran-arabe.js');
const P = await mod('modules/plan-pro.js'); const D = await mod('modules/fiche-detail.js'); const PF = await mod('modules/plan-file.js'); const S = await mod('modules/followup-schema.js');
const { GOALS } = await mod('modules/goals.js'); const { FOCUS_FREQ, activeFocus } = await mod('modules/focus-goals.js');
const { planPanel } = await mod('modules/cabinet-plan-picker.js'); const { planImportBox } = await mod('modules/cabinet-plan.js');
const { ouvrirEspace } = await mod('modules/cabinet-espaces.js'); const { remplirPlansPro } = await mod('modules/plan-famille.js');
const { cabinetScreen } = await mod('modules/cabinet.js');
const fichiers = await mod('modules/admin-files.js');
const vue = new Faux('main'); document.body.append(vue);
const montrer = (noeud) => { vue.replaceChildren(noeud); return noeud; };
const AUJ = dayKey(); const il = (n) => D.decaler(AUJ, -n);
const G = GOALS.map((goal) => goal.id);
const but = (i) => ({ goalId: G[i], freq: FOCUS_FREQ[0], place: 'maison', since: il(30), updatedAt: 1 });
const fenetre = () => document.body.querySelectorAll('dialog').at(-1);
const fermerTout = () => document.body.querySelectorAll('dialog').forEach((d) => { d.close(); d.remove(); });
const ecrire = (champ, texte) => { champ.value = texte; champ.oninput?.({ target: champ }); champ.dispatchEvent(new Event('input')); };
const choisirDans = (liste, valeur) => { liste.value = valeur; liste.onchange?.(); liste.dispatchEvent(new Event('change')); };
const LANGUES = [['fr', 'arabe', 'français'], ['dr', 'latin', 'darija latine'], ['dr', 'arabe', 'darija arabe'], ['ar', 'arabe', 'arabe']];
const langue = async (lang, script = 'arabe') => { setDarijaScript(script); setActiveLang(lang); syncArabicScreen(lang); if (lang !== 'fr') await loadArabicTexts(); };

// Des fichiers inventés, faits comme les vrais.
const fiche = (code = 'KALI-7Q4M', jour = AUJ) => ({ kind: 'kalimati-followup', v: S.CARD_VERSION ?? 1, code, day: jour });
const carte = (jour, ...rangs) => S.normalizeFollowup({ kind: 'kalimati-followup', v: 1, code: 'KALI-7Q4M', day: jour, ageBand: '4 à 6 ans', autonomy: 50, totals: { trials: 20, scored: 20, plus: 10, prompt: 5, minus: 5, activeDays: 5, lastDay: jour },
  days: [{ day: jour, trials: 4, plus: 2, prompt: 1, minus: 1 }], goals: rangs.map((i) => ({ id: G[i], status: 'progress', trials: 4, plus: 2, prompt: 1, minus: 1 })), brief: { focus: rangs.map((i) => ({ goalId: G[i], freq: FOCUS_FREQ[0], place: 'maison', since: jour })) } });
const PLAN = PF.buildPlan({ focus: [but(0)], day: AUJ, par: 'psy', pro: { message: 'break' } });
const NOM_PLAN = `plan-KALI-7Q4M-${AUJ}.json`;
const f = (contenu, nom, type = 'application/json') => new File([contenu], nom, { type });
const PDF = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x34]); const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
const ENVOIS = {
  sauvegarde: () => f('{"format":"kalimati-backup-v2","cards":[]}', 'kalimati-sauvegarde-2026-12-29.json'),
  fermee: () => f('{"format":"kalimati-backup-encrypted-v1","data":"x"}', 'kalimati-dossier-2026-12-29-10h12.kalimati.enc', ''),
  plan: () => f(JSON.stringify(PLAN), NOM_PLAN),
  fiche: () => f(JSON.stringify(fiche()), 'kalimati-fiche-7Q4M-2026-12-29.json'),
  grille: () => f('{"format":"open-board-0.1","buttons":[]}', 'grille.obf', ''),
  pdf: () => f(PDF, 'Bilan.pdf', 'application/pdf'),
  reglages: () => f(PDF, 'fiche-reglage-2026-12-29.pdf', 'application/pdf'),
  image: () => f(JPG, 'IMG_0001.jpg', 'image/jpeg'),
  vide: () => f('', 'rien.json'),
  autre: () => f('{"a":1}', 'autre.json'),
};
const QUOI = { sauvegarde: /sauvegarde de Kalimati/, fermee: /fermée par un mot de passe/, plan: /C’est un plan/, fiche: /C’est une fiche de suivi/, grille: /C’est une grille de mots/, pdf: /document à lire ou à imprimer/, reglages: /feuille des réglages[^.]*\. Elle ne contient pas de progrès/, image: /C’est une image/, vide: /Ce fichier est vide/, autre: /ne reconnaît pas ce fichier/ };
const MACHINE = /JSON|OBF\b|\.obz? \(|undefined|null|\{\w+\}/;

// Le cabinet, ouvert avec les dossiers donnés.
let cab;
const dossier = (code, plus = {}) => ({ code, label: 'Lune', createdDay: il(60), updatedAt: Date.now(), snapshots: [], ...plus });
async function cabinet(...liste) {
  for (const un of await db.getAllFollowups()) await db.deleteFollowup(un.code);
  for (const un of liste) await db.putFollowup(un);
  cab = montrer(cabinetScreen({ parent: true, onClose() {} })); await jusque(() => cab.querySelector('.cab-patient, .cab-empty')); return cab;
}

// ---------- 1.a ----------
await partie('1.a', 'plus de case « code Bêta » ni de lien d’équipe ; un ancien code et un ancien lien ne perdent personne', async () => {
  await langue('fr'); fermerTout();
  await fichiers.openSetupWizard({});
  vrai(!/Bêta|invitation/.test(texteDe(fenetre())), 'l’assistant ne parle plus de Bêta ni d’invitation');
  vrai(!fenetre().querySelectorAll('input').some((x) => /KALI/.test(x.getAttribute('placeholder') || '')), 'l’assistant n’a plus de case pour un code');
  fermerTout();
  const boite = montrer(fichiers.parentBetaSettingsBox({})); await jusque(() => boite.querySelector('h3'));
  vrai(!/Inviter|Partage Équipe|sous-lien/i.test(texteDe(boite)), 'le bouton « Inviter l’Orthophoniste » est parti'); vrai(!/AES-256|navigateur|\.enc|Setup/.test(texteDe(boite)), 'et les mots de machine aussi');
  vrai(bouton(boite, /Exporter la sauvegarde chiffrée/) && bouton(boite, /Assistant de configuration/) && /Restaurer une sauvegarde chiffrée/.test(texteDe(boite)), 'la sauvegarde chiffrée et l’assistant restent');

  // Une famille qui a écrit le code de l'orthophoniste au mauvais endroit : il est proposé au bon endroit, et rien n'est choisi à sa place.
  const { followupShareBox, getTherapistCode } = await mod('modules/followup.js');
  await db.setSetting('activeInviteCode', 'KALI-7Q4M'); await db.setSetting('followupTherapistCode', '');
  const partage = montrer(followupShareBox()); await jusque(() => bouton(partage, /utiliser ce code/i));
  const caseCode = partage.querySelectorAll('input').find((x) => /Code du dossier/.test(x.getAttribute('aria-label') || ''));
  vrai(/KALI-7Q4M est déjà écrit/.test(texteDe(partage)), 'le code déjà écrit est montré'); egal(caseCode?.value, '', 'il n’est pas pris sans demander');
  bouton(partage, /utiliser ce code/i)?.click(); await attendre(20); egal(caseCode?.value, 'KALI-7Q4M', 'un toucher le met dans la bonne case');
  vrai(await jusque(async () => (await getTherapistCode()) === 'KALI-7Q4M'), 'et il est gardé'); egal(await db.getSetting('activeInviteCode'), 'KALI-7Q4M', 'l’ancien réglage n’est pas effacé');
  for (const sans of ['KALI-BETA', 'KALI-LOCAL', 'KALI-012-X9B4', '']) {
    await db.setSetting('activeInviteCode', sans); await db.setSetting('followupTherapistCode', '');
    const autre = montrer(followupShareBox()); await attendre(30); vrai(!bouton(autre, /utiliser ce code/i), `« ${sans} » n’est pas un code de thérapeute`);
  }

  // Un ancien lien : ce qu'il ne fait pas, puis le vrai chemin, selon la personne et dans sa langue.
  globalThis.history = { replaceState() {} };
  const suivre = async (lien) => { fermerTout(); Object.assign(location, { search: `?team=${lien}`, pathname: '/' }); await fichiers.checkUrlInvite({}); return fenetre(); };
  const d = await suivre('KALI-7Q4M-ORT-X9B4');
  vrai(/ne contient pas de progrès/.test(texteDe(d)), 'le lien dit qu’il ne contient pas de progrès'); egal(d.querySelectorAll('ol li').length, 3, 'trois gestes à faire');
  vrai(/Espace thérapeute/.test(texteDe(d)) && /Partage avec le thérapeute/.test(texteDe(d)), 'orthophoniste : le chemin du cabinet et celui de la famille');
  vrai(!/ABA|PEI|\.enc|automatiquement/.test(texteDe(d)), 'sans mot de métier ni de machine');
  vrai(/Sauvegarde et restauration/.test(texteDe(await suivre('KALI-7Q4M-AVS-X9B4'))), 'école ou second parent : le chemin de la sauvegarde');
  for (const [lang, script, nom] of LANGUES.slice(1)) {
    await langue(lang, script); const t = texteDe(await suivre('KALI-7Q4M-ORT-X9B4'));
    vrai(script === 'latin' ? /Had r-rabit/.test(t) : /هاد الرابط|هذا الرابط/.test(t) && !/[a-zà-ÿ]{4,}/i.test(t), `le lien parle en ${nom} : ${t.slice(0, 90)}`);
  }
  await langue('fr'); fermerTout(); Object.assign(location, { search: '' });
  const page = lire('modules/admin-beta.js') + lire('modules/admin-files.js'); vrai(!/buildWhatsAppTeamLink\(|buildTeamUrl\(/.test(page), 'plus aucun code ne fabrique ce lien');
});

// ---------- 1.b ----------
await partie('1.b', 'chaque endroit qui reçoit un fichier dit ce qu’il a reçu, puis quoi faire', async () => {
  await langue('fr');
  const verifie = (lieu, sorte, texte) => { vrai(QUOI[sorte].test(texte), `${lieu}, ${sorte} : dit ce que c’est (${texte.slice(0, 120)})`); vrai(!MACHINE.test(texte), `${lieu}, ${sorte} : aucun mot de machine (${texte.slice(0, 120)})`); vrai(/[.»…] ?[A-ZÀ-Ý]/u.test(texte), `${lieu}, ${sorte} : un geste suit`); };
  // Le cabinet : fichier choisi.
  await cabinet(dossier('KALI-7Q4M'));
  cab.querySelectorAll('button').find((b) => /Importer une fiche/.test(b.textContent)).click(); await attendre(5);
  const champ = () => cab.querySelectorAll('input').find((x) => x.getAttribute('type') === 'file'); const dit = () => texteDe(cab.querySelectorAll('[role="status"]').find((x) => texteDe(x)) || cab);
  for (const sorte of ['sauvegarde', 'fermee', 'plan', 'grille', 'pdf', 'reglages', 'image', 'vide', 'autre']) {
    cab.querySelectorAll('[role="status"]').forEach((x) => x.replaceChildren()); champ().files = [ENVOIS[sorte]()]; champ().onchange(); await jusque(() => cab.querySelectorAll('[role="status"]').some((x) => texteDe(x)), 300); await attendre(10);
    verifie('cabinet', sorte, dit()); vrai(/Demandez la fiche à la famille/.test(dit()), `cabinet, ${sorte} : le geste est de demander la fiche`);
  }
  // Le cabinet : texte collé.
  const coller = async (texte) => { cab.querySelectorAll('[role="status"]').forEach((x) => x.replaceChildren()); cab.querySelector('textarea').value = texte; bouton(cab, /Importer le texte collé|Importer le contenu collé/).click(); await jusque(() => cab.querySelectorAll('[role="status"]').some((x) => texteDe(x)), 300); await attendre(10); return dit(); };
  for (const [texte, re, quoi] of [['https://app.kalimati.ma/?team=KALI-7Q4M-ORT-X9B4', /ancien lien. Il ne contient pas de progrès/, 'l’ancien lien'], ['kalimati-fiche-7Q4M-2026-12-29.json', /seulement le nom du fichier.*Choisir un fichier/, 'le nom du fichier'], ['KALI-7Q4M', /seulement le code du dossier/, 'le code seul'], [JSON.stringify(fiche()).slice(0, 40), /bien une fiche, mais elle est coupée.*envoyer le fichier, pas le texte/, 'une fiche coupée'], ['', /Rien n’est collé/, 'rien'], ['Bonjour, voici la fiche', /ne reconnaît pas ce texte/, 'un message']]) {
    const t = await coller(texte); vrai(re.test(t), `collé, ${quoi} : ${t.slice(0, 140)}`); vrai(!MACHINE.test(t), `collé, ${quoi} : aucun mot de machine`);
  }
  vrai(!/JSON/.test(texteDe(cab) + cab.querySelector('textarea').getAttribute('placeholder') + cab.querySelector('textarea').getAttribute('aria-label')), 'l’écran d’import n’écrit plus « JSON »');
  // Le plan, chez la famille.
  const plan = montrer(planImportBox({ lang: 'fr' })); const entree = plan.querySelector('input'); const ligne = () => texteDe(plan.querySelector('.plan-status'));
  for (const sorte of ['fiche', 'sauvegarde', 'fermee', 'grille', 'pdf', 'image', 'vide', 'autre']) { plan.querySelector('.plan-status').replaceChildren(); entree.files = [ENVOIS[sorte]()]; await entree.onchange(); await jusque(ligne, 300); verifie('plan', sorte, ligne()); }
  vrai(/Demandez le plan au thérapeute/.test(ligne()), 'plan : un fichier inconnu, on demande le plan'); entree.files = [f(JSON.stringify(PLAN).slice(0, 60), NOM_PLAN)]; await entree.onchange(); await attendre(20); vrai(/bien un plan, mais il est coupé.*renvoie/.test(ligne()), `plan coupé : ${ligne()}`);
  // La restauration : une alerte.
  const { proposerRestauration } = await mod('modules/restauration.js');
  for (const sorte of ['fiche', 'plan', 'grille', 'pdf', 'image', 'vide', 'autre']) { questions.length = 0; await proposerRestauration(ENVOIS[sorte](), { demander: async () => null }); const t = (questions.at(-1) || '').replace(/\s+/g, ' '); verifie('restauration', sorte, t); vrai(/Rien n’a été changé/.test(t), `restauration, ${sorte} : rien n’a changé`); }
  // La grille, le texte reçu par QR et les voix : la même reconnaissance (les écrans entiers sont essayés dans un navigateur, tools/e2e).
  const recu = await mod('modules/fichier-recu.js').catch(() => null);
  if (!vrai(recu, 'fichier-recu.js existe')) return;
  for (const lieu of ['grille', 'voix']) for (const sorte of ['fiche', 'sauvegarde', 'plan', 'pdf', 'image', 'vide', 'autre']) verifie(lieu, sorte, (await recu.expliquer({ fichier: ENVOIS[sorte](), lieu })).join(' '));
  vrai(/ancien lien/.test((await recu.expliquer({ texte: 'https://x.y/?team=KALI-7Q4M-ORT-X9B4', lieu: 'qr' })).join(' ')), 'QR : l’ancien lien est reconnu');
  for (const un of ['modules/obf-ui.js', 'modules/qr-ui.js', 'modules/dashboard-voix.js']) vrai(/expliquer\(\{/.test(lire(un)), `${un} s’en sert`);
  // Un gros fichier n'est pas lu en entier pour dire ce que c'est.
  let lus = 0; const gros = { name: 'kalimati-sauvegarde-2026-12-29.json', type: 'application/json', size: 4e8, slice: (a, b) => { lus += b - a; return new Blob(['{"format":"kalimati-backup-v2","cards":[']); }, text: () => { throw new Error('lu en entier'); } };
  egal((await recu.reconnaitreFichier(gros)).type, 'sauvegarde', 'une sauvegarde de 400 Mo est reconnue'); vrai(lus < 1e6, 'par son début seulement');
  // Le téléphone laisse choisir le mauvais fichier (sinon il reste gris, sans explication), mais ouvre toujours les fichiers et pas les photos.
  vrai(/\.pdf/.test(recu.TYPES_ACCEPTES) && !/image|video|\*/.test(recu.TYPES_ACCEPTES), 'types acceptés'); vrai(!/<input type="file" id="import" accept="application\/json,\.json"/.test(lire('index.html')), 'la restauration laisse choisir une sauvegarde chiffrée');
});

// ---------- 1.c ----------
await partie('1.c', '« Imprimer mes réglages », loin du partage', async () => {
  const html = lire('index.html'); const { HUB_SECTIONS } = await mod('modules/parent-hub.js'); const { buildSettingSheetModel } = await mod('modules/setting-sheet.js');
  vrai(/id="setting-sheet-btn"[^>]*>🖨️ Imprimer mes réglages</.test(html), 'le nouveau nom'); vrai(!/fiche de réglage/i.test(html), 'l’ancien nom est parti');
  const hub = lire('modules/parent-hub.js'); const bloc = (id) => new RegExp(`${id}: \\[([\\s\\S]*?)\\]`).exec(hub)?.[1] || ''; vrai(/setting-sheet-btn/.test(bloc('grille')), 'le bouton est dans « Grille et cartes »'); vrai(!/setting-sheet-btn/.test(bloc('partage')), 'et plus dans « Partage »');
  vrai(!/orthophoniste|fiche/i.test(HUB_SECTIONS.find((un) => un.id === 'partage').note), 'le résumé de « Partage » ne parle plus de fiche'); vrai(!/JSON/.test(HUB_SECTIONS.map((un) => un.note).join()), 'aucun résumé ne dit « JSON »');
  const feuille = buildSettingSheetModel({ cards: [] }); egal(feuille.title, 'Mes réglages Kalimati', 'le titre de la feuille'); vrai(feuille.lines.includes('Cette feuille ne contient pas de progrès.'), 'la feuille le dit aussi');
});

// ---------- 1.d ----------
await partie('1.d', '« Plan appliqué » et les autres résultats viennent sous les yeux', async () => {
  await langue('fr');
  for (const cle of ['focusGoals', 'pinnedTips', 'proPlans', 'proPlanAnswers']) await db.setSetting(cle, cle.startsWith('pro') ? {} : []);
  await db.setSetting('followupTherapistCode', 'KALI-7Q4M'); // le plan est bien pour cet enfant
  const boite = montrer(planImportBox({ lang: 'fr' })); const ouvrir = async () => { const x = boite.querySelector('input'); x.files = [f(JSON.stringify(PLAN), NOM_PLAN)]; await x.onchange(); await attendre(10); montres.length = 0; };
  const statut = () => boite.querySelector('.plan-status');
  await ouvrir(); boite.querySelector('.plan-apply').click(); await jusque(() => /Plan appliqué/.test(texteDe(statut()))); vrai(montres.includes(statut()), '« Plan appliqué » est amené sous les yeux');
  await ouvrir(); boite.querySelector('.plan-cancel').click(); await attendre(5); vrai(texteDe(statut()) && montres.includes(statut()), '« Non merci » aussi');
  // Le cabinet : la page remonte, et le résultat d'un import aussi.
  await cabinet(dossier('KALI-7Q4M')); vrai(/\.cab-message/.test(lire('modules/cabinet.js')) || montres.some((n) => /cab-message/.test(n.className)), 'cabinet : le message d’un import est montré');
});

// ---------- 1.f ----------
await partie('1.f', 'la sauvegarde ne dit jamais où est le fichier ; elle date seulement après « Je l’ai trouvé » ; au retour, « fille ou garçon »', async () => {
  await langue('fr'); const zone = montrer(util.h('div', {}));
  await db.setSetting('lastBackupAt', 0); telecharges.length = 0; questions.length = 0;
  await fichiers.exportEncryptedBackup({ zone }); await jusque(() => telecharges.length); await attendre(10); const t = `${texteDe(zone)} ${questions.join(' ')}`;
  vrai(!/téléchargée|Vous la trouverez/.test(t), 'plus de « Sauvegarde téléchargée »'); vrai(telecharges[0] && texteDe(zone).includes(telecharges[0].nom), 'le nom du fichier est donné'); vrai(/Vérifiez qu’il est bien là/.test(t), 'et où le chercher'); egal((t.match(/vos photos et vos voix|photos et les voix des cartes/g) || []).length, 1, 'et ce qu’il contient, dit une seule fois'); vrai(montres.at(-1) === zone && bouton(zone, /Je l’ai trouvé/), 'la réponse et ses boutons viennent sous les yeux');
  egal(await db.getSetting('lastBackupAt'), 0, 'rien n’est daté tant que l’adulte n’a pas trouvé le fichier');
  bouton(zone, /Je ne le trouve pas/)?.click(); vrai(await jusque(() => telecharges.length === 2, 600), '« Je ne le trouve pas » redonne le même fichier'); egal(await db.getSetting('lastBackupAt'), 0, 'toujours pas daté');
  bouton(zone, /Je l’ai trouvé/)?.click(); vrai(await jusque(async () => (await db.getSetting('lastBackupAt')) > 0, 600), '« Je l’ai trouvé » date la sauvegarde'); vrai(/Gardez aussi une copie ailleurs/.test(texteDe(zone)), 'et conseille une copie ailleurs');
  // Partout : aucune phrase n'affirme où le téléphone range un fichier.
  const code = fs.readdirSync(path.join(RACINE, 'modules')).filter((x) => x.endsWith('.js') && !/^textes-ar/.test(x)).map((x) => lire(`modules/${x}`)).join('\n').split('\n').filter((l) => !/^\s*(?:\/\/|\*)/.test(l)).join('\n').replace(/\s\/\/ .*$/gm, '');
  for (const phrase of [/Sauvegarde téléchargée/, /[Rr]angé dans Téléchargements/, /dossier Téléchargements/, /enregistré dans vos téléchargements/, /Vous la trouverez dans/]) vrai(!phrase.test(code), `une phrase affirme encore où est le fichier : ${phrase}`);
  // La fiche et le plan : pareil.
  const envoi = await panneau('psy'); await envoi.objectif(0); await envoi.partir(); vrai(/Vérifiez qu’il est bien là/.test(texteDe(envoi.section.querySelector('.cab-plan-box'))), 'plan envoyé : où le chercher');
  // Le retour.
  const { buildBackupFile } = await mod('backup.js'); const { collectBackup } = await mod('modules/backup-ui.js'); const genre = await mod('modules/genre-enfant.js'); const { proposerRestauration } = await mod('modules/restauration.js');
  const fichier = await buildBackupFile(await collectBackup()); location.reload = () => {};
  const { childGenderKnown } = await mod('modules/morphology.js'); questions.length = 0; reponses.length = 0;
  vrai(await proposerRestauration(fichier, { demander: async () => null }), 'la sauvegarde revient'); vrai(/Les photos et les voix ne sont pas dedans|sont dedans/.test(questions[0] || ''), `la question dit s’il y a des photos : ${(questions[0] || '').slice(-160)}`);
  vrai(/ni photo ni voix|sont revenues/.test(questions.at(-1) || ''), 'la fin le redit');
  if (!childGenderKnown()) { const d = genre.questionAuRetour?.('fr'); vrai(d && /une fille ou un garçon/i.test(texteDe(d) + d.getAttribute('aria-label')), 'à la réouverture, « fille ou garçon ? »'); d?.close(); egal(genre.questionAuRetour?.('fr') ?? null, null, 'une seule fois'); }
  // Une sauvegarde faite par une version de 2025 revient toujours.
  questions.length = 0; const ancienne = new File([JSON.stringify({ format: 'kalimati-backup-v1', exportedAt: '2025-11-02T10:00:00.000Z', cards: [{ id: 'c-perso-1', fr: 'Balançoire', dr: 'jou3lila', cat: 'jouer', emoji: '🛝', updatedAt: 1 }], settings: {} })], 'kalimati-sauvegarde-2025-11-02.json');
  vrai(await proposerRestauration(ancienne, { demander: async () => null }), `une ancienne sauvegarde revient (${(questions.at(-1) || '').slice(0, 80)})`); vrai((await db.getAllCards()).some((c) => c.id === 'c-perso-1'), 'avec sa carte');
});

// Chez le professionnel : le panneau du plan, comme dans tools/test-relecture-11.11.mjs.
async function panneau(role, code = 'KALI-7Q4M') {
  ouvrirEspace(role); const section = montrer(planPanel({ code, latest: null })); await attendre(20); section.querySelector('.cab-plan-toggle').click(); await attendre(20);
  return { section, objectif: async (i) => { choisirDans(section.querySelector('.period-goal-select'), G[i]); section.querySelector('.period-add').click(); await attendre(5); },
    partir: async () => { const n = telecharges.length; section.querySelector('.cab-plan-send').click(); await jusque(() => telecharges.length > n, 400); await attendre(5); return telecharges[n]; } };
}

// ---------- 1.g : les neuf petits défauts ----------
await partie('n10', 'préparer un plan : un choix commencé et une recherche ne s’effacent plus', async () => {
  await langue('fr'); const un = await panneau('ortho', 'KALI-8R5N'); const s = un.section; await jusque(() => s.querySelector('[type="search"]'));
  choisirDans(s.querySelector('.period-goal-select'), G[3]); choisirDans(s.querySelector('.period-freq-select') || s.querySelectorAll('.period-picker select')[1], FOCUS_FREQ[1]);
  ecrire(s.querySelector('[type="search"]'), 'eau'); await attendre(5); vrai(s.querySelector('[data-mot="c-boire-eau"]'), 'la recherche trouve « eau »');
  s.querySelector('[data-mot="c-boire-eau"]').click(); await attendre(10); await jusque(() => s.querySelector('[type="search"]'));
  egal(s.querySelector('[type="search"]').value, 'eau', 'toucher un mot trouvé garde la recherche'); egal(s.querySelector('.period-goal-select').value, G[3], 'et l’objectif en train d’être choisi'); egal(s.querySelectorAll('.period-picker select')[1].value, FOCUS_FREQ[1], 'et sa fréquence');
  s.querySelector('.period-add').click(); await attendre(5); vrai(s.querySelector(`[data-goal="${G[3]}"]`), 'l’objectif s’ajoute'); egal(s.querySelector('.period-goal-select').value, '', 'puis la ligne repart à vide');
});
await partie('n11', 'chercher un mot en arabe trouve ce que l’écran montre', async () => {
  await langue('ar'); const s = (await panneau('ortho', 'KALI-8R5N')).section; await jusque(() => s.querySelector('[type="search"]')); const { chargerMotsConnus } = await mod('modules/mots-connus.js'); const connus = await chargerMotsConnus();
  const vus = [...connus].filter(([id, mot]) => /^c-/.test(id) && /^[\u0600-\u06ff ]+$/.test(arabicText(mot.fr)) && arabicText(mot.fr) !== mot.ar && arabicText(mot.fr).length > 3).slice(0, 25); vrai(vus.length > 5, 'des mots montrés en arabe ne sont pas ceux de la table'); let rates = 0;
  for (const [id, mot] of vus) { ecrire(s.querySelector('[type="search"]'), arabicText(mot.fr)); if (!s.querySelectorAll('.esp-mots-resultats [data-mot]').length) { rates += 1; if (rates < 3) vrai(false, `« ${arabicText(mot.fr)} » (${id}) introuvable`); } } egal(rates, 0, 'mots montrés mais introuvables');
  ecrire(s.querySelector('[type="search"]'), 'انا'); vrai(s.querySelectorAll('.esp-mots-resultats [data-mot]').length, '« انا » sans hamza trouve « أنا »');
  // La recherche du cabinet, par objectif, elle aussi montrée en arabe.
  const titre = arabicText(GOALS[0].title); await cabinet(dossier('KALI-7Q4M', { snapshots: [carte(AUJ, 0)] }), dossier('KALI-8R5N')); const cherche = cab.querySelector('[type="search"]'); if (vrai(cherche, 'le cabinet a une recherche')) { ecrire(cherche, titre); await attendre(20); egal(cab.querySelectorAll('.cab-patient').length, 1, `chercher « ${titre} » trouve l’enfant qui y travaille`);
    for (const un of ['kali-8r', 'KALI-8R5N', '8r5n']) { ecrire(cherche, un); await attendre(20); egal(cab.querySelectorAll('.cab-patient').length, 1, `chercher le code « ${un} » marche toujours`); } }
  await langue('fr');
});
await partie('n15', '« Retirer ce plan » nomme les objectifs donnés et laisse choisir', async () => {
  await langue('fr'); const actifs = async () => activeFocus(await db.getSetting('focusGoals')).map((x) => x.goalId).sort();
  const poser = async () => { await db.setSetting('focusGoals', [but(0), but(1)]); await db.setSetting('pinnedTips', []); await db.setSetting('proPlanAnswers', {}); await db.setSetting('proPlans', { psy: { day: AUJ, recu: AUJ, focus: [G[0]], pinned: [], pro: { message: 'break' } } }); const b = montrer(new Faux('div')); await remplirPlansPro(b, { lang: 'fr' }); return b; };
  let b = await poser(); b.querySelector('.plan-pro-retirer').click(); await attendre(20); vrai(/Ce plan a aussi ajouté/.test(texteDe(b)), 'les objectifs du plan sont nommés'); vrai(texteDe(b).includes(GOALS[0].title) && !texteDe(b).includes(GOALS[1].title), 'les siens seulement'); egal(await actifs(), [G[0], G[1]].sort(), 'rien n’est retiré avant le choix');
  bouton(b, /Ne rien retirer/)?.click(); await attendre(10); vrai((await db.getSetting('proPlans')).psy, '« Ne rien retirer » garde le plan');
  b = await poser(); b.querySelector('.plan-pro-retirer').click(); await attendre(20); bouton(b, /Retirer le plan et tout cela/)?.click(); vrai(await jusque(async () => !(await db.getSetting('proPlans')).psy, 600), 'le plan part'); egal(await actifs(), [G[1]], 'avec son objectif ; celui de la famille reste');
  b = await poser(); b.querySelector('.plan-pro-retirer').click(); await attendre(20); bouton(b, /garder le reste/)?.click(); vrai(await jusque(async () => !(await db.getSetting('proPlans')).psy, 600), 'l’autre choix retire le plan'); egal(await actifs(), [G[0], G[1]].sort(), 'et garde les objectifs');
  // Plusieurs noms, en arabe et en darija : la virgule de l'écran aussi.
  for (const l of ['ar', 'dr']) { await langue(l); await db.setSetting('proPlans', { psy: { day: AUJ, recu: AUJ, focus: [G[0], G[1]], pinned: [], pro: { message: 'break' } } }); const c = montrer(new Faux('div')); await remplirPlansPro(c, { lang: l }); c.querySelector('.plan-pro-retirer').click(); await attendre(20); const dit = texteDe(c.querySelector('.plan-pro-choix')); vrai(dit.includes('، ') && !/, /.test(dit), `${l} : « ${dit.slice(0, 80)} »`); }
  await langue('fr');
});
await partie('n16', 'un plan reçu dans la journée ne prend pas la réponse donnée à l’ancien', async () => {
  await db.setSetting('focusGoals', []); await db.setSetting('proPlans', { psy: { day: il(5), recu: il(5), focus: [], pinned: [], pro: { message: 'help' } } }); await db.setSetting('proPlanAnswers', { psy: { [AUJ]: 'oui' } });
  const { garderPlanPro } = await mod('modules/plan-famille.js'); await garderPlanPro(PLAN, { par: 'psy', avant: { focus: [], pinned: [] } });
  const b = montrer(new Faux('div')); await remplirPlansPro(b, { lang: 'fr' }); const appuye = () => b.querySelectorAll('.plan-pro-reponse').filter((x) => x.getAttribute('aria-pressed') === 'true').map((x) => x.dataset.reponse);
  egal(appuye(), [], 'aucune réponse n’est déjà cochée pour le nouveau plan'); const compte = async () => D.comptePlan(P.normalizePlansPro(await db.getSetting('proPlans')).psy, (await db.getSetting('proPlanAnswers')).psy, AUJ);
  egal([(await compte()).oui, (await compte()).peu], [0, 0], 'et la fiche ne la compte pas'); egal((await db.getSetting('proPlanAnswers')).psy[AUJ], 'oui', 'l’ancienne réponse n’est pas effacée');
  b.querySelectorAll('.plan-pro-reponse').find((x) => x.dataset.reponse === 'peu').click(); await attendre(30); egal([(await compte()).oui, (await compte()).peu], [0, 1], 'une réponse au nouveau plan compte'); egal(appuye(), ['peu'], 'et reste cochée');
});
await partie('n18', 'cabinet : ce qui est tapé pour un nouveau dossier ne s’efface plus', async () => {
  await langue('fr'); await cabinet(dossier('KALI-7Q4M')); cab.querySelectorAll('button').find((x) => x.getAttribute('aria-label') === 'Créer un dossier' || /Créer un dossier/.test(x.textContent)).click(); await attendre(5);
  const surnom = () => cab.querySelectorAll('input').find((x) => x.getAttribute('aria-label') === 'Surnom local de l’enfant'); const code = () => cab.querySelectorAll('input').find((x) => x.getAttribute('aria-label') === 'Code déjà utilisé par la famille');
  ecrire(surnom(), 'Étoile'); ecrire(code(), 'KALI-9S6P'); const autre = boutons(cab, /Espace (?:Psy|orthophoniste)/).find((x) => x.getAttribute('aria-pressed') === 'false' || x.getAttribute('aria-selected') === 'false' || !/active|on\b/.test(x.className)); autre.click(); await attendre(5);
  egal([surnom()?.value, code()?.value], ['Étoile', 'KALI-9S6P'], 'après avoir changé d’espace, le surnom et le code sont encore là');
  boutons(cab, /Créer le dossier/)[0].click(); vrai(await jusque(() => db.getFollowup('KALI-9S6P'), 600), 'le dossier se crée'); egal((await db.getFollowup('KALI-9S6P')).label, 'Étoile', 'avec son surnom');
});
await partie('n19', '« Plan préparé » ne reste pas affiché pour l’autre professionnel', async () => {
  await langue('fr'); const un = await panneau('psy', 'KALI-9S6R'); await un.objectif(0); await un.partir(); const box = () => un.section.querySelector('.cab-plan-box'); const message = () => texteDe(box().querySelector('[role="status"]')); vrai(message(), 'le message est là après l’envoi');
  ouvrirEspace('ortho'); un.section.dispatchEvent(new Event('espace-change')); await attendre(10); egal(message(), '', 'chez l’autre professionnel, il est parti'); ouvrirEspace('psy');
});
await partie('n20', 'une marche touchée par erreur peut être enlevée', async () => {
  const { noterMarche, echelleBox } = await mod('modules/cabinet-echelle.js'); let pro = noterMarche({}, G[0], 1, AUJ); pro = noterMarche(pro, G[0], 1, AUJ); egal(pro.echelles[G[0]], [], 'la même marche, touchée encore, s’enlève');
  pro = noterMarche(noterMarche({}, G[0], 0, il(7)), G[0], 1, AUJ); egal(noterMarche(pro, G[0], 2, AUJ).echelles[G[0]].map((x) => x.niveau), [0, 2], 'une autre marche la remplace'); egal(noterMarche(pro, G[0], 1, AUJ).echelles[G[0]].map((x) => x.day), [il(7)], 'les séances d’avant restent');
  let rec = dossier('KALI-7Q4M', { pro: {} }); const boite = montrer(echelleBox({ record: () => rec, card: { ...carte(AUJ, 0), brief: { focus: [{ goalId: G[0] }] } }, garderPro: async (faire) => { rec = { ...rec, pro: faire(rec.pro) }; } })); const m = boite.querySelector('[data-niveau="1"]'); m.click(); await attendre(10); vrai(/touchez-la encore/.test(texteDe(boite)), 'l’écran dit comment l’enlever'); m.click(); await attendre(10); vrai(!/touchez-la encore/.test(texteDe(boite)) && !rec.pro.echelles[G[0]].length, 'et elle part');
});
await partie('n21', 'un code avec I, O, 0 ou 1 : l’écran dit quel signe relire, pas « incomplet »', async () => {
  await langue('fr'); await cabinet(dossier('KALI-7Q4M')); cab.querySelectorAll('button').find((x) => x.getAttribute('aria-label') === 'Créer un dossier' || /Créer un dossier/.test(x.textContent)).click(); await attendre(5);
  const essaie = async (code) => { ecrire(cab.querySelectorAll('input').find((x) => x.getAttribute('aria-label') === 'Code déjà utilisé par la famille'), code); boutons(cab, /Créer le dossier/)[0].click(); await attendre(20); return texteDe(cab); };
  const t = await essaie('KALI-7O41'); vrai(/lettres I et O, ni les chiffres 0 et 1/.test(t) && !/pas complet/.test(t), 'le bon message'); vrai(/pas complet/.test(await essaie('KALI-7Q')), 'un code vraiment court reste « pas complet »'); vrai(!(await db.getFollowup('KALI-7O41')), 'aucun dossier n’est créé');
  for (const [lang, script, nom] of LANGUES.slice(2)) { await langue(lang, script); vrai(!/[a-zà-ÿ]{3,}/i.test(arabicText('Le code n’utilise jamais les lettres I et O, ni les chiffres 0 et 1. Relisez-le.')), `en ${nom}, sans français`); } await langue('fr');
});
await partie('n22', 'la ligne d’un enfant ne garde plus de français en arabe', async () => {
  for (const [lang, script, nom] of LANGUES.slice(2)) {
    await langue(lang, script);
    for (const cartes of [[], [carte(AUJ, 0)], [carte(il(1), 0, 1)], [carte(il(12), 0, 1, 2)], [carte(il(40))]]) {
      await cabinet(dossier('KALI-7Q4M', { snapshots: cartes })); const morceaux = []; const voir = (n) => { for (const c of n.childNodes) { if (c.tagName === '#TEXT') morceaux.push(c.textContent); else if (c.getAttribute('translate') !== 'no') voir(c); } }; voir(cab.querySelector('.cab-patient'));
      const reste = morceaux.map((x) => arabicText(x)).filter((x) => /[a-zà-ÿ]{3,}/i.test(x.replace(/KALI-\w+/g, ''))); egal(reste, [], `en ${nom}, ${cartes.length ? `fiche du ${cartes[0].day}` : 'sans fiche'}`);
    }
  }
  await langue('fr');
});

// ---------- Les phrases ----------
await partie('phrases', 'chaque phrase neuve existe en quatre écritures, sans rouge, sans mot médical', async () => {
  const { MESSAGES_ADULTES } = await mod('modules/messages-adultes.js').catch(() => ({})); if (!vrai(MESSAGES_ADULTES, 'la table existe')) return;
  vrai(MESSAGES_ADULTES.lien_role?.['dr-ar'].startsWith('غير ظبط '), 'phrase 294 : le mot relu et choisi par Aziz, le 30 décembre');
  const trous = (x) => [...x.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join();
  for (const [cle, m] of Object.entries(MESSAGES_ADULTES)) {
    for (const e of ['fr', 'dr', 'dr-ar', 'ar']) { vrai(m[e]?.trim() && m[e] === m[e].trim(), `${cle} : ${e} manque`); egal(trous(m[e] || ''), trous(m.fr), `${cle} : les trous de ${e}`); vrai(!/diagnosti|thérapie|soigne|guéri|traitement|تشخيص|علاج/i.test(m[e]), `${cle} : mot médical en ${e}`); }
    for (const e of ['dr-ar', 'ar']) { vrai(/[\u0600-\u06ff]/.test(m[e]), `${cle} : ${e} pas en arabe`); vrai(!/[a-zà-ÿ]{3,}/i.test(m[e].replace(/\{\w+\}|(?:kalimati|plan-KALI|voix-du-douar)-[\w-]*|\.ob[fz]|WhatsApp/g, '')), `${cle} : du français dans ${e} : ${m[e]}`); }
    vrai(!/[\u0600-\u06ff]/.test(m.dr), `${cle} : de l’arabe dans la darija latine`); vrai(!/الأرطوفونيست/.test(m['dr-ar'] + m.ar), `${cle} : jamais الأرطوفونيست (Aziz, 24/12)`);
  }
});

// Un nom de fichier, au milieu d'une phrase arabe, garde son sens de lecture.
await partie('sens', 'un nom de fichier se lit de gauche à droite dans une phrase arabe', async () => {
  const { MESSAGES_ADULTES, msg } = await mod('modules/messages-adultes.js').catch(() => ({})); if (!vrai(msg, 'la table existe')) return; const { hasFrench } = await mod('modules/texte-arabe.js');
  let vus = 0;
  for (const cle of Object.keys(MESSAGES_ADULTES)) for (const lang of ['ar', 'dr-ar']) { const m = msg(cle, {}, lang); const noms = m.match(/(?:kalimati|plan-KALI|voix-du-douar)-[\w\u2060-]*|\.ob[fz]/g) || []; vus += noms.length; for (const nom of noms) vrai(m.includes(`\u2066${nom}\u2069`), `${cle} (${lang}) : ${nom} est tenu à part`); vrai(!hasFrench(m.replace(/\{\w+\}/g, '')), `${cle} (${lang}) : rien n'est pris pour du français`); }
  vrai(vus >= 14, `assez de noms relus (${vus})`); vrai(!/[\u2060\u2066]/.test(msg('geste_plan', {}, 'fr')), 'le français ne change pas');
});

// Une phrase qui dit « touchez ce bouton » doit donner le nom écrit sur le bouton, dans chaque langue. Le nom est relu dans le code de l'écran.
// 11.21 : en darija latine, l'écran n'est plus en français ; le nom attendu est celui que l'écran écrit maintenant.
await partie('noms', 'chaque bouton cité porte le nom que l’écran montre', async () => {
  const { MESSAGES_ADULTES } = await mod('modules/messages-adultes.js').catch(() => ({})); if (!vrai(MESSAGES_ADULTES, 'la table existe')) return;
  await loadArabicTexts(); const { toArabic } = await mod('modules/texte-arabe.js'); const latine = await mod('modules/ecriture-latine.js'); await latine.chargerEcritureLatine(); const maj = (x) => x.replace(/\p{L}|\d/u, (l) => l.toUpperCase()); const enLatin = (x) => maj(latine.enLettresLatines(x) || x); const { obfText } = await mod('modules/obf.js'); const { briefT } = await mod('modules/brief-i18n.js');
  const net = (x) => x.replace(/^(?:[^\p{L}«]|\p{Script=Tifinagh})+/u, '').replace(/\s*(\(.*| · .*|& «.*|و« .*)$/, '').trim(); const lire = (f) => fs.readFileSync(path.join(RACINE, f), 'utf8');
  const code = ['index.html', 'modules/parent-hub.js', 'modules/followup.js', 'modules/cabinet.js', 'modules/spaces.js', 'modules/dashboard-voix.js', 'modules/section-i18n.js', 'modules/home.js', 'modules/home-adulte.js'].filter((f) => fs.existsSync(path.join(RACINE, f))).map(lire).join('\n') + fs.readdirSync(path.join(RACINE, 'modules')).filter((f) => /home|accueil/.test(f)).map((f) => lire(`modules/${f}`)).join('\n');
  const ecran = (fr) => { vrai(code.includes(fr), `« ${fr} » est bien écrit dans un écran`); return { fr: net(fr), dr: enLatin(net(toArabic(fr, 'dr'))), 'dr-ar': net(toArabic(fr, 'dr')), ar: net(toArabic(fr, 'ar')) }; };
  const { LOCALES } = await mod('modules/locales-data.js'); const onglet = (code, latin) => (latin ? LOCALES[code].uiLatin : LOCALES[code]?.ui) || {};
  const partage = [...lire('modules/share-ui.js').matchAll(/ share: '([^']+)'/g)].map((m) => net(m[1])); const table = (f) => ({ fr: f('fr'), dr: enLatin(f('dr')), 'dr-ar': f('dr'), ar: f('ar') });
  const { lotLText } = await mod('modules/lot-l-i18n.js');
  const NOMS = {
    'Sur moi': table((l) => lotLText('aboutMe', l)),
    'Espace thérapeute': ecran('Espace thérapeute · cabinet de plusieurs enfants'), 'Partage avec le thérapeute': ecran('🩺 Partage avec le thérapeute (fiche pseudonymisée)'), 'Réglages parent': ecran('Réglages parent'),
    'Sauvegarde et restauration': ecran('Sauvegarde et restauration'), Sauvegarder: ecran('💾 Sauvegarder'), Restaurer: ecran('📂 Restaurer'), 'Choisir un fichier': ecran('📂 Choisir un fichier'), 'Enfant et profil': ecran('Enfant et profil'), Partage: ecran('Partage'),
    'Voix amazighes': ecran('ⵣ Voix amazighes & « Voix du Douar »'), 'J’ai reçu un plan': Object.fromEntries(['fr', 'dr', 'dr-ar', 'ar'].map((e) => [e, briefT('planReceive', e === 'dr-ar' ? 'dr' : e, e === 'dr' ? 'latin' : 'arabe')])),
    Accueil: { fr: onglet('fr').home, dr: onglet('dr', true).home, 'dr-ar': onglet('dr').home, ar: onglet('ar').home }, Progrès: { fr: onglet('fr').progress, dr: onglet('dr', true).progress, 'dr-ar': onglet('dr').progress, ar: onglet('ar').progress },
    Parler: { fr: onglet('fr').talk, dr: onglet('dr', true).talk, 'dr-ar': onglet('dr').talk, ar: onglet('ar').talk }, Arrêter: MESSAGES_ADULTES.voix_arreter, 'Télécharger le fichier': MESSAGES_ADULTES.copie_b_telecharger, 'Choisir où garder le fichier': MESSAGES_ADULTES.copie_b_choisir, 'Je l’ai trouvé': MESSAGES_ADULTES.donne_trouve, 'Oui, avec les photos et les voix': MESSAGES_ADULTES.copie_avec, // 01/01/2027 : les étapes de la sauvegarde
    // 11.19 : la fenêtre de la voix dans les jeux
    'Partager la grille': { fr: partage[0], dr: enLatin(partage[1]), 'dr-ar': partage[1], ar: partage[2] }, 'Importer une grille': table((l) => net(obfText(l).importLabel)),
  };
  let vus = 0; vrai(Object.values(NOMS.Accueil).every(Boolean) && Object.values(NOMS.Progrès).every(Boolean), 'les onglets sont lus');
  for (const [cle, m] of Object.entries(MESSAGES_ADULTES)) {
    const cites = [...m.fr.matchAll(/« ([^»{]+) »/g)].map((x) => x[1]); for (const chemin of m.fr.matchAll(/(?:ouvre|: )\s*((?:Progrès|Réglages parent) › [^,.]+)/g)) cites.push(...chemin[1].split(' › ').map((x) => x.trim()));
    if (/l’Accueil/.test(m.fr)) cites.push('Accueil');
    for (const nom of cites) { if (['Téléchargements', 'Fichiers', 'Voix du Douar'].includes(nom)) continue; if (!vrai(NOMS[nom], `${cle} : « ${nom} » est un bouton connu`)) continue; vus += 1; for (const e of ['fr', 'dr', 'dr-ar', 'ar']) vrai(m[e].includes(NOMS[nom][e]), `${cle} (${e}) : l’écran montre « ${NOMS[nom][e]} »`); }
  }
  vrai(vus >= 18, `assez de boutons relus (${vus})`);
});

if (erreurs.length) { console.error(`❌ ${erreurs.length} défaut(s) sur ${controles} contrôles :\n   ${erreurs.slice(0, 60).join('\n   ')}`); process.exit(1); }
console.log(`✅ Lot 1, réparations : ${controles} contrôles.`);
process.exit(0);
