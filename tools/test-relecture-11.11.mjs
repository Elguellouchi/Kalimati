#!/usr/bin/env node
/**
 * 11.11 : les 11 corrections choisies par Aziz le 25/12/2026 dans la relecture du code ajouté depuis la 11.07 (numéros 1 à 9, 13 et 14), et le 17, qui a la même cause que le 4.
 * Chaque partie échoue sur la 11.10. Les écrans sont vraiment ouverts et touchés dans une petite page (tools/fausse-page.mjs), sans navigateur.
 * Tout est inventé : aucun enfant réel. `node tools/test-relecture-11.11.mjs 2 9` : seulement ces numéros.
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Faux, attendre, bouton, jusque, telecharges, texteDe } from './fausse-page.mjs';

const RACINE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = (p) => import(pathToFileURL(path.join(RACINE, p)).href);
const choisis = process.argv.slice(2);
const erreurs = []; let controles = 0; let enCours = '';
const vrai = (ok, message) => { controles += 1; if (!ok) erreurs.push(`${enCours} : ${message}`); return Boolean(ok); };
const egal = (a, b, message) => { const [x, y] = [JSON.stringify(a), JSON.stringify(b)]; return vrai(x === y, `${message} : ${x} au lieu de ${y}`); };
async function numero(n, titre, essai) {
  if (choisis.length && !choisis.includes(String(n))) return;
  enCours = `n° ${n}`; const avant = erreurs.length;
  try { await essai(); } catch (error) { erreurs.push(`${enCours} : arrêt — ${error?.stack || error}`); }
  console.log(`${erreurs.length === avant ? '✅' : '❌'} n° ${n} — ${titre}`);
}

// ---------- L'application ----------
document.body.className = 'parent';
// La fenêtre « Modifier la carte » d'index.html. Cette petite page ne sait pas la dessiner : l'essai compte les fois où editor.js commence à l'ouvrir.
const fenetreCarte = new Faux('dialog'); fenetreCarte.setAttribute('id', 'editor'); document.body.append(fenetreCarte); let editeurDemande = 0;
Object.defineProperty(fenetreCarte, 'open', { get: () => { editeurDemande += 1; return false; }, set() {} });
await mod('modules/storage.js');
const db = await mod('db.js');
const { dayKey } = await mod('modules/util.js');
const { setActiveLang } = await mod('modules/section-i18n.js'); setActiveLang('fr');
const D = await mod('modules/fiche-detail.js'); const P = await mod('modules/plan-pro.js');
const PF = await mod('modules/plan-file.js'); const S = await mod('modules/followup-schema.js');
const { GOALS } = await mod('modules/goals.js'); const { FOCUS_FREQ, activeFocus } = await mod('modules/focus-goals.js');
const { planPanel } = await mod('modules/cabinet-plan-picker.js'); const { planImportBox } = await mod('modules/cabinet-plan.js');
const { ouvrirEspace } = await mod('modules/cabinet-espaces.js'); const { remplirPlansPro, lignesDuPlan } = await mod('modules/plan-famille.js');
const vue = new Faux('main'); document.body.append(vue);
const montrer = (noeud) => { vue.replaceChildren(noeud); return noeud; };
const AUJ = dayKey(); const il = (n) => D.decaler(AUJ, -n);
const G = GOALS.map((goal) => goal.id);
const but = (i, updatedAt = 1) => ({ goalId: G[i], freq: FOCUS_FREQ[0], place: 'maison', since: il(30), updatedAt });
const actifs = async () => activeFocus(await db.getSetting('focusGoals')).map((item) => item.goalId).sort();
const buts = (...rangs) => rangs.map((i) => G[i]).sort();
const familleVide = async () => { for (const cle of ['focusGoals', 'pinnedTips', 'proPlans', 'proPlanAnswers']) await db.setSetting(cle, cle.startsWith('pro') ? {} : []); };

// Chez le professionnel : ouvrir le panneau du plan, choisir, envoyer. Rend ce qui est parti.
async function panneau(role, latest = null, code = 'KALI-7Q4M') {
  ouvrirEspace(role);
  const section = montrer(planPanel({ code, latest }));
  await attendre(20);
  section.querySelector('.cab-plan-toggle').click(); await attendre(20);
  const choisir = (label, valeur) => {
    const champ = section.querySelectorAll('label').find((un) => texteDe(un.children[0]) === label)?.querySelector('select');
    if (!champ) throw new Error(`pas de liste « ${label} »`);
    champ.value = String(valeur); champ.onchange?.(); champ.dispatchEvent(new Event('change'));
  };
  const options = (label) => section.querySelectorAll('label').find((un) => texteDe(un.children[0]) === label)?.querySelectorAll('option').map((o) => o.getAttribute('value')) || null;
  const objectif = async (i) => { section.querySelector('.period-goal-select').value = G[i]; section.querySelector('.period-add').click(); await attendre(5); };
  const partir = async (selecteur = '.cab-plan-send') => { const avant = telecharges.length; section.querySelector(selecteur).click(); await jusque(() => telecharges.length > avant, 400); const un = telecharges[avant]; return un ? { nom: un.nom, texte: await un.blob.text() } : null; };
  return { section, choisir, options, objectif, partir };
}
// Chez la famille : ouvrir le fichier reçu, lire l'aperçu, appliquer.
async function recevoir({ nom, texte }) {
  const boite = montrer(planImportBox({ lang: 'fr' })); const champ = boite.querySelector('input');
  champ.files = [new File([texte], nom, { type: 'application/json' })]; await champ.onchange(); await attendre(10);
  const apercu = texteDe(boite);
  const appliquer = boite.querySelector('.plan-apply');
  return { apercu, boite, appliquer: async () => { appliquer.click(); await jusque(() => /Plan appliqué|appliqu/i.test(texteDe(boite.querySelector('.plan-status'))), 600); await attendre(10); } };
}
const fichier = (plan, nom = 'plan-KALI-7Q4M-2026-01-01.json') => ({ nom, texte: JSON.stringify(plan) });
const accueil = async (lang = 'fr') => { const boite = new Faux('div'); vue.append(boite); await remplirPlansPro(boite, { lang }); return boite; };

// Les clés que lisent les versions déjà installées, recopiées de leur code (elles refusent toute autre clé).
const LU_PAR_11_07 = (plan) => plan.v === 1 && Object.keys(plan).every((cle) => ['kind', 'v', 'day', 'focus', 'pinned'].includes(cle)) && plan.focus.every((item) => Object.keys(item).every((cle) => ['goalId', 'freq', 'place', 'since'].includes(cle)));
const LU_PAR_11_10 = (plan) => LU_PAR_11_07(plan) || (plan.v === 2 && Object.keys(plan).every((cle) => ['kind', 'v', 'day', 'focus', 'pinned', 'par', 'pro'].includes(cle))
  && Object.keys(plan.pro).every((cle) => (plan.par === 'psy' ? ['message', 'avant', 'apres', 'observer', 'revoir'] : ['mots', 'son', 'revoir']).includes(cle)));

await numero(1, 'iPhone en 11.07 : le professionnel est prévenu, et peut envoyer un plan qui s’ouvre partout', async () => {
  const un = await panneau('psy'); await un.objectif(0);
  const note = () => un.section.querySelector('.cab-plan-version');
  vrai(note(), 'une place est prévue pour la note'); vrai(note()?.hidden !== false, 'un plan d’objectifs seuls s’ouvre partout : aucune note');
  un.choisir('Message à apprendre à la place', 'break'); await attendre(5);
  vrai(note()?.hidden === false && /11\.09/.test(texteDe(note())), 'dès qu’un soutien est choisi, la note dit quelle version il faut');
  const complet = await un.partir(); egal(JSON.parse(complet.texte).v, 2, 'le plan complet'); vrai(LU_PAR_11_10(JSON.parse(complet.texte)), 'le plan complet s’ouvre en 11.10'); vrai(!LU_PAR_11_07(JSON.parse(complet.texte)), 'et pas en 11.07 : c’est ce que dit la note');
  const court = await un.partir('.cab-plan-court'); vrai(court, 'le bouton du plan court envoie un fichier');
  const plan = JSON.parse(court.texte); vrai(LU_PAR_11_07(plan), 'le plan court s’ouvre en 11.07'); egal(plan.focus.map((item) => item.goalId), [G[0]], 'avec les objectifs');
  const seul = await panneau('psy', null, 'KALI-8R5N'); seul.choisir('Message à apprendre à la place', 'break'); await attendre(5);
  vrai(seul.section.querySelector('.cab-plan-court')?.hidden !== false, 'sans objectif ni conseil, il n’y a pas de plan court à envoyer');
});

await numero(2, 'les 14 jours commencent quand la famille reçoit le plan', async () => {
  await familleVide();
  const plan = PF.buildPlan({ focus: [but(0)], day: il(20), par: 'psy', pro: { message: 'break', observer: 'scream' } });
  const recu = await recevoir(fichier(plan));
  vrai(/À noter dans le journal jusqu’au/.test(recu.apercu) && !/observation est finie/.test(recu.apercu), `plan préparé il y a 20 jours, aperçu : ${recu.apercu.slice(0, 200)}`);
  await recu.appliquer();
  const chez = await accueil(); const fin = D.decaler(AUJ, 14);
  vrai(texteDe(chez).includes(`${fin.slice(8)}/${fin.slice(5, 7)}`), 'l’accueil donne la date 14 jours après la réception'); vrai(chez.querySelector('.plan-pro-noter'), 'le bouton « Noter un moment » est là');
  const garde = P.normalizePlansPro(await db.getSetting('proPlans')).psy; egal(garde.recu, AUJ, 'le jour de réception est gardé');
  egal(D.comptePlan(garde, { [il(3)]: 'oui', [AUJ]: 'peu' }, AUJ), { depuis: AUJ, oui: 0, peu: 1, non: 0 }, 'une réponse donnée à l’ancien plan ne compte pas pour celui-ci');
  await db.setSetting('proPlans', { psy: { ...garde, recu: il(5) } }); await (await recevoir(fichier(plan))).appliquer();
  egal((await db.getSetting('proPlans')).psy.recu, il(5), 'le même fichier ouvert deux fois ne recommence pas les 14 jours');
  egal(P.finObservation({ day: il(3), pro: { observer: 'scream' } }), D.decaler(il(3), 14), 'un plan accepté avant cette version garde son compte');
  egal(P.normalizePlansPro({ psy: { ...garde, recu: '31/12' } }).psy.recu, undefined, 'une date abîmée est écartée');
});

await numero(3, 'un professionnel peut remplacer ses propres objectifs', async () => {
  await familleVide();
  const plan = (par, pro, ...rangs) => fichier(PF.buildPlan({ focus: rangs.map((i) => but(i)), day: AUJ, par, pro }));
  await (await recevoir(plan('psy', { message: 'break' }, 0, 1))).appliquer(); egal(await actifs(), buts(0, 1), 'le psychologue donne deux objectifs');
  await (await recevoir(plan('ortho', { mots: ['c-boire-eau'] }, 0, 1, 2))).appliquer(); egal(await actifs(), buts(0, 1, 2), 'l’orthophoniste ajoute le sien, avec ceux recopiés de la fiche');
  egal((await db.getSetting('proPlans')).ortho.focus, [G[2]], 'seul le sien est noté comme venant de l’orthophoniste');
  await (await recevoir(plan('psy', { message: 'help' }, 3))).appliquer(); egal(await actifs(), buts(2, 3), 'le psychologue remplace ses deux objectifs ; celui de l’orthophoniste reste');
  // Un plan de soutien seul ne perd pas la propriété des objectifs déjà donnés.
  await (await recevoir(plan('psy', { message: 'wait' }))).appliquer(); await (await recevoir(plan('ortho', { mots: ['c-boire-eau'] }, 4))).appliquer();
  egal(await actifs(), buts(3, 4), 'un soutien envoyé sans objectif ne livre pas les objectifs du psychologue à l’autre plan');
  // Familles qui ont déjà le défaut : le même objectif chez les deux. Il revient au plan le plus ancien.
  await familleVide(); await db.setSetting('focusGoals', [but(0), but(1), but(2)]);
  await db.setSetting('proPlans', { psy: { day: il(9), focus: [G[0], G[1]], pinned: [], pro: { message: 'break' } }, ortho: { day: il(2), focus: [G[0], G[1], G[2]], pinned: [], pro: { mots: ['c-boire-eau'] } } });
  await (await recevoir(plan('psy', { message: 'help' }, 3))).appliquer(); egal(await actifs(), buts(2, 3), 'le défaut déjà installé chez une famille se répare au plan suivant');
});

await numero(4, 'la date « Refaire le point » est gardée et envoyée, et s’efface une fois passée (n° 17)', async () => {
  await familleVide();
  const un = await panneau('ortho', null, 'KALI-9S6P'); const date = D.decaler(AUJ, 28); const lisible = `${date.slice(8)}/${date.slice(5, 7)}`;
  un.choisir('Refaire le point', 4); await attendre(5);
  egal(await un.partir(), null, 'une date seule n’est pas un plan : rien ne part');
  await un.objectif(0); un.section.querySelector('.cab-plan-save').click(); await attendre(30);
  vrai(texteDe(un.section).includes(`Fixé au ${lisible}`), 'après « Garder ce plan », la date est toujours là');
  const parti = await un.partir(); const plan = JSON.parse(parti.texte); egal(plan.pro?.revoir, date, 'la date part avec le plan'); vrai(LU_PAR_11_10(plan), 'et le plan s’ouvre en 11.10');
  const recu = await recevoir(parti); vrai(recu.apercu.includes(`On refait le point le ${lisible}`), 'la famille la lit dans l’aperçu');
  await recu.appliquer(); const chez = await accueil(); vrai(texteDe(chez).includes(`On refait le point le ${lisible}`), 'et sur son accueil');
  vrai(!chez.querySelector('.plan-pro-reponse'), 'sans exercice ni soutien, aucune question par jour');
  egal(P.planProVide('ortho', { revoir: date }), true, 'une date seule reste un plan vide');
  // N° 17, même cause : la date vit maintenant plus longtemps. Passée, elle ne s'affiche plus et ne part plus.
  const { lignesDuPlan } = await mod('modules/plan-famille.js'); const texteAu = (jour, pro) => lignesDuPlan({ role: 'ortho', day: AUJ, recu: AUJ, pro }, { aujourdhui: jour }).join(' ');
  vrai(texteAu(date, { revoir: date }).includes(lisible), 'le jour même, la date est encore dite'); egal(texteAu(D.decaler(date, 1), { revoir: date }), '', 'le lendemain, plus rien');
  await db.setSetting('proPlans', { ortho: { day: il(40), recu: il(40), focus: [], pinned: [], pro: { revoir: il(1) } } }); egal((await accueil()).querySelectorAll('.plan-pro').length, 0, 'une date passée seule ne laisse pas de carte vide sur l’accueil');
  await db.setSetting('proPlans', { ortho: { day: il(40), recu: il(40), focus: [], pinned: [], pro: { mots: ['c-actions-ouvrir'], revoir: il(1) } } }); const passee = await accueil(); vrai(passee.querySelector('.plan-pro') && !/On refait le point/.test(texteDe(passee)), 'avec un exercice, la carte reste sans la vieille date');
  egal(PF.buildPlan({ focus: [but(0)], day: AUJ, par: 'ortho', pro: { revoir: il(1) } }).v, 1, 'un plan gardé longtemps ne part pas avec une date passée'); egal(PF.buildPlan({ focus: [], day: AUJ, par: 'ortho', pro: { mots: ['c-actions-ouvrir'], revoir: il(1) } }).pro, { mots: ['c-actions-ouvrir'] }, 'ni avec un exercice');
  await familleVide(); await db.setSetting('cabinetPlanDrafts', { 'KALI-9S6R': { updatedAt: Date.now(), focus: [], pinned: [], pro: { ortho: { mots: ['c-actions-ouvrir'], revoir: il(1) } } } });
  const vieux = await panneau('ortho', null, 'KALI-9S6R'); vrai(!/Fixé au/.test(texteDe(vieux.section)), 'et le professionnel lit « Sans date »');
});

const SANS_AVANT = 'pas de comparaison possible';
await numero(5, 'une famille récente n’est plus montrée « en hausse »', async () => {
  const { bilanPsy, comportementsTab } = await mod('modules/cabinet-psy.js'); const { bilanOrtho, communicationTab } = await mod('modules/cabinet-ortho.js');
  const logs = (premier) => Array.from({ length: 12 }, (_, i) => ({ day: il(i * 2), ts: Date.now(), behavior: 'scream' })).concat(premier ? [{ day: il(premier), ts: 1, behavior: 'scream' }] : []);
  const mots = (premier) => Array.from({ length: 12 }, (_, i) => ({ day: il(i * 2), ts: 1e12 + i * 1e8, source: 'enfant', mode: 'carte', wordIds: ['c-boire-eau'] })).concat(premier ? [{ day: il(premier), ts: 1, source: 'enfant', mode: 'carte', wordIds: ['c-base-non'] }] : []);
  const carte = (psy, ortho) => ({ day: AUJ, abc: { detail: psy }, ortho: { detail: ortho }, brief: {} });
  const ecrans = (card) => [bilanPsy(card), ...comportementsTab({ record: () => ({}), card, garderPro: () => {} }), bilanOrtho(card), ...communicationTab({ card })].filter(Boolean).map(texteDe).join(' ');
  const bilan = (card) => `${texteDe(bilanPsy(card))} ${texteDe(bilanOrtho(card))}`;
  for (const [jours, nom] of [[0, 'rien avant'], [40, 'notes commencées il y a 40 jours']]) {
    const detail = [D.detailPsy({ abcLogs: logs(jours), carnet: [], day: AUJ }), D.detailOrtho({ entrees: mots(jours), day: AUJ })];
    const texte = ecrans(carte(...detail));
    vrai(!/plus que les 28 jours|plus maintenant|moins que les 28|autant que les 28/.test(texte), `${nom} : aucune hausse ni baisse annoncée`);
    vrai(texte.includes(SANS_AVANT), `${nom} : « ${SANS_AVANT} »`); vrai(!/jamais dits avant|Jamais dits avant/.test(texte), `${nom} : pas de « jamais dits avant »`);
    vrai(!/\d+ fois les 28 jours d’avant/.test(texte), `${nom} : pas de nombre d’avant à côté d’un comportement`);
  }
  const ancienne = [D.detailPsy({ abcLogs: logs(60), carnet: [{ id: 'a', day: il(70), ts: 1, tag: 'sommeil_dur', who: 'parents', updatedAt: 1 }], day: AUJ }), D.detailOrtho({ entrees: mots(60), day: AUJ })];
  vrai(/plus que les 28 jours d’avant/.test(bilan(carte(...ancienne))), 'une famille qui note depuis plus de 56 jours est toujours comparée');
  // Chaque carnet a son propre début : le journal ABC ancien ne rend pas le carnet comparable.
  const mixte = D.detailPsy({ abcLogs: logs(60), carnet: Array.from({ length: 5 }, (_, i) => ({ id: `c${i}`, day: il(i), ts: 1, tag: 'sommeil_dur', who: 'parents', updatedAt: 1 })), day: AUJ });
  const lignes = bilanPsy(carte(mixte)).querySelectorAll('.esp-ligne').map(texteDe); vrai(/plus que/.test(lignes[0]) && lignes.find((l) => /Nuits/.test(l)).includes(SANS_AVANT), 'journal ABC comparé, nuits pas encore');
  egal(D.lireDetailPsy(JSON.parse(JSON.stringify(mixte))), mixte, 'relire la fiche ne change rien');
  // Le même piège chez la famille : la carte « Cette semaine » de l'écran Progrès.
  const { semaineDesMots } = await mod('modules/progres-chiffres.js'); const unMot = (day) => ({ day, ts: 1, source: 'enfant', mode: 'carte', wordIds: ['x'] });
  egal([semaineDesMots([unMot('2026-12-21'), unMot('2026-12-27')], '2026-12-27').comparable, semaineDesMots([unMot('2026-12-16'), unMot('2026-12-27')], '2026-12-27').comparable, semaineDesMots([unMot('2026-12-14'), unMot('2026-12-27')], '2026-12-27').comparable], [false, false, true], '« de plus que la semaine dernière » seulement si le journal couvre toute la semaine dernière');
  // Une fiche faite en 11.10 ne dit pas depuis quand la famille note. Rien avant = pas de comparaison.
  const vieille = (detail) => { const { compare: _, sansRelecture: __, ...reste } = JSON.parse(JSON.stringify(detail)); return reste; };
  const sansDate = carte(D.lireDetailPsy(vieille(D.detailPsy({ abcLogs: logs(0), day: AUJ }))), D.lireDetailOrtho(vieille(D.detailOrtho({ entrees: mots(0), day: AUJ }))));
  vrai(!/plus que les 28/.test(bilan(sansDate)) && bilan(sansDate).includes(SANS_AVANT), 'fiche de la 11.10, rien avant : pas de comparaison');
  vrai(/plus que/.test(bilan(carte(D.lireDetailPsy(vieille(ancienne[0])).avant.n ? D.lireDetailPsy(vieille(ancienne[0])) : ancienne[0], ancienne[1]))) , 'fiche de la 11.10 avec un avant : lue comme avant');
});

const fiche = (langue) => ({ day: AUJ, goals: [], ortho: { detail: D.lireDetailOrtho({ v: 1, journal: true, langue }) } });
await numero(6, 'arabe classique : pas de chemin vers un onglet caché', async () => {
  const un = await panneau('ortho', fiche('ar'), 'KALI-AR22');
  egal(un.options('Son à travailler'), null, 'aucun son proposé à une famille en arabe classique'); vrai(/arabe/.test(texteDe(un.section.querySelector('.esp-son-note') || new Faux('p'))), 'et l’orthophoniste lit pourquoi');
  const plan = { role: 'ortho', day: AUJ, pro: { son: { son: '/m/', place: 'debut', fois: 3, min: 5 } } };
  const chemin = /ورشة|Atelier|Wrcha/;
  vrai(!lignesDuPlan(plan, { lang: 'ar' }).some((l) => chemin.test(l)), 'un plan déjà envoyé : la famille en arabe ne reçoit plus ce chemin');
  vrai(lignesDuPlan(plan, { lang: 'ar' }).some((l) => l.includes('أخصائي النطق')), 'elle lit de demander à l’orthophoniste');
  vrai(lignesDuPlan(plan, { lang: 'fr' }).some((l) => chemin.test(l)) && lignesDuPlan(plan, { lang: 'dr' }).some((l) => chemin.test(l)), 'en français et en darija, le chemin reste');
});

await numero(7, 'seulement les sons et les places qui existent dans l’atelier', async () => {
  const { sonsTravailles } = await mod('modules/ex-ortho.js');
  const { placesDuSon, banque } = await mod('modules/ortho-sons.js');
  const attendu = { fr: { absent: '/f/', places: ['debut', 'mot'] }, dr: { absent: '/p/', places: ['debut', 'milieu', 'fin', 'mot'] } };
  for (const [langue, { absent, places }] of Object.entries(attendu)) {
    const un = await panneau('ortho', fiche(langue), langue === 'fr' ? 'KALI-FR22' : 'KALI-DR22');
    egal(un.options('Son à travailler'), ['', ...sonsTravailles(langue)], `sons proposés (${langue})`); vrai(!un.options('Son à travailler').includes(absent), `${absent} n’a aucun mot (${langue})`);
    un.choisir('Son à travailler', '/s/'); await attendre(5); egal(un.options('Place du son'), places, `places proposées (${langue})`);
    for (const son of sonsTravailles(langue)) for (const place of placesDuSon(son, langue)) vrai(place === 'mot' || banque(langue).some((mot) => mot.phoneme === son && (mot.place || mot.position) === place), `${son} ${place} (${langue}) a un mot`);
  }
  ouvrirEspace('ortho'); const apres = montrer(planPanel({ code: 'KALI-ZZ22', latest: { day: AUJ, goals: [], ortho: {} }, langue: 'dr' })); await attendre(20); apres.querySelector('.cab-plan-toggle').click(); await attendre(10);
  vrai(!apres.querySelectorAll('option').some((o) => o.getAttribute('value') === '/p/') && apres.querySelectorAll('option').some((o) => o.getAttribute('value') === '/f/'), 'la langue vient de la dernière fiche orthophoniste, même si la toute dernière est pour le psychologue');
  const inconnue = await panneau('ortho', null, 'KALI-XX22'); vrai(inconnue.options('Son à travailler').includes('/f/') && inconnue.options('Son à travailler').includes('/p/'), 'langue inconnue : tous les sons'); vrai(/langue/.test(texteDe(inconnue.section.querySelector('.esp-son-note') || new Faux('p'))), 'avec une note');
  const phrase = (son, lang) => lignesDuPlan({ role: 'ortho', day: AUJ, pro: { son: { son, place: 'fin', fois: 3, min: 5 } } }, { lang }).join(' ');
  vrai(!/Atelier Orthophonie/.test(phrase('/f/', 'fr')) && /orthophoniste/.test(phrase('/f/', 'fr')), 'plan déjà reçu avec /f/ en français : pas de chemin vers un exercice absent'); vrai(/Atelier Orthophonie/.test(phrase('/s/', 'fr')), '/s/ en français : le chemin reste');
  vrai(banque('fr').filter((mot) => mot.level > 1).every((mot) => mot.position === 'debut') && banque('fr').filter((mot) => mot.level === 1).every((mot) => !mot.position), 'les essais français notent maintenant « au début » pour les mots, rien pour une syllabe');
  const { sonsTab } = await mod('modules/cabinet-ortho.js');
  const tete = texteDe(sonsTab({ card: { day: AUJ, ortho: { detail: D.lireDetailOrtho({ v: 1, journal: true, langue: 'fr', sons: [{ son: '/s/', place: 'mot', exact: 3 }] }) } } })[0]); vrai(!/Mot entier/.test(tete) && /Syllabe/.test(tete), 'une syllabe comme « sa » n’est plus appelée « Mot entier »');
});

await numero(8, 'relire une phrase avec ▶ n’ajoute plus de message', async () => {
  let t = new Date(`${AUJ}T09:00:00`).getTime(); let k = 0;
  const e = (jour, wordIds, mode, { apres = 2000, source = 'enfant', session = null } = {}) => { t = new Date(`${il(jour)}T09:00:00`).getTime() + (k += apres) % 3600000; return { id: `u-${t}-${String(10000000 + (k % 89999999)).padStart(8, '0')}`, ts: t, day: il(jour), wordIds, source, mode, lang: 'fr', page: 'base:favoris', session }; };
  const JE = 'c-base-je-veux'; const EAU = 'c-boire-eau';
  const mots = new Map([[JE, { id: JE, fonction: 'demande', role: 'verb' }], [EAU, { id: EAU, role: 'noun' }]]);
  const entrees = []; for (let i = 0; i < 20; i += 1) { k = 0; entrees.push(e(28 + i, [JE], 'carte'), e(28 + i, [EAU], 'carte')); k = 0; entrees.push(e(i, [JE], 'carte'), e(i, [EAU], 'carte'), e(i, [JE, EAU], 'phrase'), e(i, [JE, EAU], 'phrase')); }
  k = 0; entrees.push(e(60, [EAU], 'carte'));
  const d = D.detailOrtho({ entrees, mots, day: AUJ });
  egal([d.maintenant.enfant, d.avant.enfant], [40, 40], 'mêmes touchers, avec et sans ▶'); egal(d.phrases, { n: 20, moyenne: 2, max: 2 }, 'chaque phrase compte une fois, même relue deux fois');
  egal([d.mots.top.find((m) => m.id === EAU).n, d.fonctions.demande.enfant], [20, 20], 'les mots et les demandes ne sont pas doublés'); egal(d.semaines.reduce((n, s) => n + s.enfant, 0) <= 80, true, 'le graphique non plus'); egal(d.sansRelecture, true, 'la fiche dit qu’elle compte ainsi');
  k = 0; const refaite = D.detailOrtho({ entrees: [e(1, [JE], 'carte'), e(1, [EAU], 'carte'), e(1, [JE, EAU], 'phrase'), e(1, [JE], 'carte'), e(1, [EAU], 'carte'), e(1, [JE, EAU], 'phrase')], mots, day: AUJ }); egal([refaite.maintenant.enfant, refaite.phrases.n], [4, 2], 'la même phrase refaite image par image est une deuxième phrase');
  k = 0; const une = D.detailOrtho({ entrees: [e(1, [EAU], 'carte'), e(1, [EAU], 'phrase')], mots, day: AUJ }); egal(une.phrases.n, 0, 'une seule image suivie de ▶ n’est pas une phrase');
  k = 0; const plusTard = D.detailOrtho({ entrees: [e(1, [JE], 'carte'), e(1, [EAU], 'carte'), e(1, [JE, EAU], 'phrase'), e(1, [JE, EAU], 'phrase', { apres: 240000 }), e(1, [JE, EAU], 'phrase', { apres: 5000 })], mots, day: AUJ }); egal([plusTard.maintenant.enfant, plusTard.phrases.n], [3, 2], 'la même phrase redite quatre minutes plus tard est un nouveau message, une seule fois');
  k = 0; const adulte = D.detailOrtho({ entrees: [e(1, [EAU], 'carte', { source: 'modele' }), e(1, [EAU], 'phrase', { source: 'modele' }), e(1, [EAU], 'phrase')], mots, day: AUJ }); egal([adulte.maintenant.adulte, adulte.maintenant.enfant], [1, 1], 'l’adulte et l’enfant sont comptés chacun pour soi');
  // Les mêmes nombres chez la famille : journal « Mots dits », « Cette semaine », et mesures de quelques minutes.
  const { calculateUtteranceStats, buildUtteranceCsv } = await mod('modules/utterance-stats.js'); const { calculateMeasureSummary } = await mod('modules/measure-session.js');
  const stats = calculateUtteranceStats(entrees, { period: '7', cards: [] }); egal([stats.enfant.messages, stats.enfant.cards, stats.enfant.phrases, stats.enfant.occurrences], [14, 14, 7, 14], 'journal de la famille sur 7 jours'); egal(stats.weeks.reduce((n, s) => n + s.count, 0), d.semaines.reduce((n, s) => n + s.enfant, 0), 'le graphique de la famille et celui du professionnel disent pareil');
  const { semaineDesMots } = await mod('modules/progres-chiffres.js'); const { countWeek } = await mod('modules/word-of-week.js');
  egal(countWeek(entrees, EAU, { startDay: il(6), endDay: AUJ }), { shown: 0, said: 7 }, '« Mot de la semaine » : une fois par jour, pas trois');
  egal(semaineDesMots(entrees, AUJ).parJour.every((n) => n === 2), true, 'carte « Cette semaine » : deux mots par jour, pas six');
  egal(buildUtteranceCsv(entrees, { period: '7', cards: [] }).content.trim().split('\r\n').length, 29, 'le fichier du journal garde chaque ligne : rien n’est effacé');
  k = 0; const id = `ms-${new Date(`${il(1)}T09:00:00`).getTime()}-12345678`; const seance = { id, type: 'suivi', startTs: new Date(`${il(1)}T09:00:00`).getTime(), endTs: new Date(`${il(1)}T09:05:00`).getTime(), plannedMin: 5, observer: 'MA', notes: '', activity: 'repas', place: 'maison' };
  const pendant = [e(1, [JE], 'carte', { session: id }), e(1, [EAU], 'carte', { session: id }), e(1, [JE, EAU], 'phrase', { session: id })];
  egal(calculateMeasureSummary(seance, pendant).messagesEnfant, 2, 'une mesure courte ne compte pas la relecture');
  const figee = { ...seance, messagesEnfant: 3, messagesModele: 0, motsDifferentsEnfant: 2, dureeReelleSec: 300 };
  egal(calculateMeasureSummary(figee, pendant).messagesEnfant, 2, 'une mesure d’avant est recomptée quand le journal l’a encore en entier'); egal(calculateMeasureSummary(figee, []).messagesEnfant, 3, 'sinon son nombre gardé reste');
  egal(calculateMeasureSummary({ ...figee, messagesEnfant: 2 }, pendant).messagesEnfant, 2, 'une mesure déjà comptée ainsi ne change pas');
  const { communicationTab } = await mod('modules/cabinet-ortho.js'); const { sansRelecture: _, ...vieux } = d;
  const note = /relue avec ▶ compte/; vrai(note.test(communicationTab({ card: { day: AUJ, brief: {}, ortho: { detail: D.lireDetailOrtho(vieux) } } }).filter(Boolean).map(texteDe).join(' ')), 'une fiche de la 11.10 dit que ses nombres comptent les relectures'); vrai(!note.test(communicationTab({ card: { day: AUJ, brief: {}, ortho: { detail: d } } }).filter(Boolean).map(texteDe).join(' ')), 'une fiche neuve non');
});

await numero(9, 'un plan d’objectifs seuls n’enlève plus ceux de l’autre professionnel', async () => {
  await familleVide();
  await (await recevoir(fichier(PF.buildPlan({ focus: [but(0), but(1)], day: il(3), par: 'psy', pro: { message: 'break' } })))).appliquer();
  const un = await panneau('ortho', null, 'KALI-9S7Q'); await un.objectif(2); const parti = await un.partir();
  vrai(LU_PAR_11_07(JSON.parse(parti.texte)), 'il s’ouvre toujours dans une 11.07'); vrai(/^plan-KALI-9S7Q-\d{4}-\d{2}-\d{2}-ortho\.json$/.test(parti.nom), `le nom du fichier dit qui l’envoie : ${parti.nom}`);
  const recu = await recevoir({ ...parti, nom: parti.nom.replace('.json', ' (1).json') }); vrai(!/Ce plan remplace/.test(recu.apercu), 'rien n’est annoncé comme remplacé, même si le téléphone a renommé le fichier'); vrai(/orthophoniste/.test(recu.apercu), 'la famille lit de qui vient le plan');
  await recu.appliquer(); egal(await actifs(), buts(0, 1, 2), 'les objectifs du psychologue restent');
  vrai(/Message|message/.test(texteDe(await accueil())), 'et son soutien aussi');
  await (await recevoir(fichier(PF.buildPlan({ focus: [but(3)], day: AUJ, par: 'ortho' }), `plan-KALI-9S7Q-${AUJ}-ortho.json`))).appliquer(); egal(await actifs(), buts(0, 1, 3), 'son plan suivant remplace le sien');
  // Le psychologue envoie des objectifs seuls : son soutien d'avant reste.
  await (await recevoir(fichier(PF.buildPlan({ focus: [but(4)], day: AUJ, par: 'psy' }), `plan-KALI-9S7Q-${AUJ}-psy.json`))).appliquer(); egal(await actifs(), buts(3, 4), 'ses objectifs changent'); egal((await db.getSetting('proPlans')).psy.pro, { message: 'break' }, 'son soutien reste');
  const ancien = await recevoir(fichier(PF.buildPlan({ focus: [but(5)], day: AUJ }), `plan-KALI-9S7Q-${AUJ}.json`)); vrai(/Ce plan remplace/.test(ancien.apercu), 'un fichier sans professionnel est lu comme avant : la famille est prévenue');
  // Un plan sans exercice ni soutien n'est pas compté « à la maison » dans la fiche.
  await db.setSetting('proPlanAnswers', { ortho: { [AUJ]: 'oui' } }); const { detailsPourLaFiche } = await mod('modules/fiche-famille.js'); const detail = await detailsPourLaFiche({ pour: 'deux', abcLogs: [], orthoLogs: [], carnet: [], day: AUJ }); vrai(detail.psy.plan && !detail.ortho.plan, 'la fiche ne compte des réponses que pour un plan qui pose la question');
});

await numero(13, 'restaurer le cabinet garde les deux moitiés d’une fiche', async () => {
  const { fusionnerFiches } = await mod('modules/donnees-famille.js');
  const carte = (day, detail) => S.normalizeFollowup({ kind: S.FOLLOWUP_KIND, v: 1, code: 'KALI-ABCD', day, ageBand: '4 à 6 ans', totals: { trials: 1, scored: 1, plus: 1, prompt: 0, minus: 0, activeDays: 1, lastDay: day }, autonomy: 100, goals: [], days: [], intervenants: [], environments: [], prompts: {}, routines: {}, abc: { total: 1, last30: 1, detail: detail.psy }, ortho: { total: 1, last30: 1, mlu: null, detail: detail.ortho }, atec: null });
  const psy = D.detailPsy({ abcLogs: [{ day: AUJ, ts: 1, behavior: 'scream' }], day: AUJ }); const ortho = D.detailOrtho({ entrees: [{ day: AUJ, ts: 1, source: 'enfant', mode: 'carte', wordIds: ['c-boire-eau'] }], day: AUJ });
  const dossier = (...cartes) => ({ code: 'KALI-ABCD', createdDay: AUJ, updatedDay: AUJ, snapshots: cartes });
  for (const [ici, la, nom] of [[{ psy }, { ortho }, 'psy ici, ortho dans la sauvegarde'], [{ ortho }, { psy }, 'ortho ici, psy dans la sauvegarde']]) {
    const [une, ...autres] = fusionnerFiches(dossier(carte(AUJ, ici)), dossier(carte(AUJ, la))).snapshots;
    egal(autres.length, 0, 'un seul jour, une seule fiche'); vrai(une.abc.detail && une.ortho.detail, `${nom} : les deux détails sont là`); egal(une.abc.total, 1, 'le reste de la fiche ne change pas');
  }
  const mienne = D.detailPsy({ abcLogs: [{ day: AUJ, ts: 1, behavior: 'throw' }], day: AUJ }); egal(fusionnerFiches(dossier(carte(AUJ, { psy: mienne })), dossier(carte(AUJ, { psy }))).snapshots[0].abc.detail, mienne, 'le détail déjà dans le cabinet n’est jamais remplacé');
  // Le même jour, l'un des deux métiers a mis sa fiche sur le compte professionnel partagé.
  const { mergeServerCard } = await mod('modules/pro-fiches.js');
  for (const [ici, la, nom] of [[{ psy }, { ortho }, 'psy ici, ortho sur le compte'], [{ ortho }, { psy }, 'ortho ici, psy sur le compte']]) {
    const reuni = await mergeServerCard(dossier(carte(AUJ, ici)), carte(AUJ, la)); const une = reuni.record.snapshots[0];
    vrai(une.abc.detail && une.ortho.detail, `${nom} : les deux détails sont là`); egal(reuni.inSync, false, `${nom} : la fiche complète est renvoyée au compte`);
  }
  const double = fusionnerFiches(null, dossier(carte(AUJ, { psy }), carte(AUJ, { ortho }))).snapshots[0]; vrai(double.abc.detail && double.ortho.detail, 'deux fiches du même jour dans la sauvegarde elle-même');
});

await numero(14, 'cadenas refermé pendant le chargement : aucune fenêtre d’adulte ne s’ouvre', async () => {
  const ouvertes = () => document.querySelectorAll('dialog').filter((d) => d !== fenetreCarte && d.open).length + document.querySelectorAll('[role="dialog"]').length;
  const fermer = () => { document.body.className = ''; }; const rouvrir = () => { document.querySelectorAll('dialog').forEach((d) => { if (d !== fenetreCarte) d.remove(); }); document.querySelectorAll('[role="dialog"]').forEach((d) => d.remove()); document.body.className = 'parent'; };
  const { createViews } = await mod('modules/views.js'); const { defaultCards } = await mod('data.js');
  const state = { parent: true, cards: defaultCards(), cat: 'base', lang: 'fr', twin: 'dr', cols: 4, strip: [], model: [] };
  const app = new Proxy({ state, nav: { state }, photoUrls: new Map(), CORE_CAT: 'base', $: () => null }, { get: (cible, cle) => (cle in cible ? cible[cle] : () => null), set: (cible, cle, v) => { cible[cle] = v; return true; } });
  const { editCard } = createViews(app);
  const demander = async (pendant = () => {}) => { rouvrir(); editeurDemande = 0; const fini = editCard(state.cards[0]); pendant(); await fini; await attendre(20); return editeurDemande; };
  vrai(await demander() > 0, 'cadenas ouvert : la fenêtre « Modifier la carte » est demandée'); // sans quoi l'essai ne prouverait rien
  egal(await demander(() => { state.parent = false; fermer(); }), 0, 'cadenas refermé : la fenêtre d’une carte ne s’ouvre pas'); state.parent = true;
  vrai(await demander() > 0, 'cadenas rouvert : elle s’ouvre de nouveau');
  const { openCarnetScreen } = await mod('modules/carnet-ui.js'); const { openPeriodScreen, openTipsScreen, openTipCard } = await mod('modules/focus-goals-ui.js'); const { TIP_IDS } = await mod('modules/tips-cards.js');
  const { openBriefScreen } = await mod('modules/brief-view.js'); const { openAboutMeEditor } = await mod('modules/about-me.js');
  for (const [nom, ouvrir] of [['carnet', () => openCarnetScreen({})], ['objectifs de la période', () => openPeriodScreen({})], ['fiches conseils', () => openTipsScreen({})], ['une fiche conseil', () => openTipCard(TIP_IDS[0])], ['résumé pour le rendez-vous', () => openBriefScreen({})], ['fiche « Sur moi » à remplir', () => openAboutMeEditor('fr')]]) {
    rouvrir(); await ouvrir(); await attendre(20); vrai(ouvertes() > 0, `${nom} : s’ouvre cadenas ouvert`);
    rouvrir(); const attente = ouvrir(); fermer(); await attente; await attendre(20); egal(ouvertes(), 0, `${nom} : cadenas refermé pendant la lecture`);
  }
  rouvrir();
});

console.log(erreurs.length ? `\n❌ ${erreurs.length} échec(s) sur ${controles} contrôles\n- ${erreurs.join('\n- ')}` : `✅ Relecture 11.11 : ${controles} contrôles.`);
process.exit(erreurs.length ? 1 : 0);
