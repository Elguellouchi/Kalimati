#!/usr/bin/env node
// test-reponses-j.mjs — 11.07 : les réponses 2, 3, 5, 6, 14, 27, 38, 41 et 45 d'Aziz (23/12/2026), une par une.
// Les jeux sont vraiment ouverts et touchés dans une petite fausse page ; le journal dit ce qui est entendu, et par quelle voix.
// Les sons qui n'existent pas encore sont essayés dans un deuxième passage (SONS_EN_PLUS), comme s'ils venaient d'être enregistrés.
// Node seul, sans dépendance. RACINE=/autre/copie essaie une autre version de l'application.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EN_ATTENTE, enAttente } from './consignes-en-attente.mjs';

const ICI = fileURLToPath(import.meta.url);
const F = await import('./fausse-page-j.mjs');
const { ROOT, journal, attendre, jusque, tables, rejets } = F;
const M = (f) => import(path.join(ROOT, f));
const speech = await M('speech.js'); const db = await M('db.js');
const { setActiveLang, tx } = await M('modules/section-i18n.js'); const { syncArabicScreen, arabicText } = await M('modules/ecran-arabe.js');
const { setDarijaScript } = await M('modules/languages.js'); const W = await M('modules/widgets.js'); const L = await M('modules/levels.js');
const { GOALS } = await M('modules/goals.js'); const { defaultCards } = await M('data.js'); const { profile } = await M('modules/aba.js');
const { ONLINE_EXERCISES } = await M('modules/ex-online.js'); const JEUX = { ...(await M('modules/spaces.js')).REGISTRY, ...(await M('modules/ex-next.js')).NEXT_EXERCISES };
const pause = await M('modules/temps-pause.js'); const catalogue = await M('modules/catalog.js'); const contenu = await M('modules/content.js');

const cards = defaultCards(); speech.setCardCatalog(cards); await L.loadLevels();
const langue = async (l) => { setDarijaScript('arabe'); setActiveLang(l); await syncArabicScreen(l); await speech.loadDefaultVoices(); };
let nettoyer = [];
const quitter = async () => { W.stopAllChoiceTimers(); nettoyer.forEach((f) => f()); nettoyer = []; speech.stopSpeaking(); document.body.replaceChildren(); await attendre(3); journal.length = 0; };
const contexte = (id, lang) => ({ lang, parent: false, cards, goalId: id, onCleanup: (f) => nettoyer.push(f), back() {}, state: {} });
function ouvrir(id, lang, { niveau = 1, enLigne = true } = {}) {
  navigator.onLine = enLigne; L.setLevel(id, niveau); W.setActiveGameId(id); W.markGameDemoSeen(id, { persist: false }); journal.length = 0;
  const el = ((enLigne && ONLINE_EXERCISES[id]) || JEUX[id])(contexte(id, lang));
  document.body.replaceChildren(el);
  return el;
}
const nu = (t) => String(t || '').replace(/[\u064B-\u0652\u0640]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const entendu = () => journal.map((x) => nu(x.texte)).join(' ');
const parTelephone = () => journal.filter((x) => x.voix.startsWith('téléphone'));
const consigne = (el) => (el.querySelector('.ask')?.textContent || '').replace('🔊', '').trim();
const bouton = (el, re) => el.querySelectorAll('button').find((b) => re.test(b.textContent));
// Un son est attendu : on le laisse arriver (téléphone lent), puis on écoute encore un peu. Aucun son attendu : on écoute `ms`.
const ecouter = async (attendu, ms = 40) => { if (attendu) await jusque(() => journal.length > 0, 700); await attendre(attendu ? 20 : ms); };
const touche = async (b, ms = 30) => { speech.stopSpeaking(); await attendre(1); journal.length = 0; b.click(); await attendre(ms); };
const doigt = (type, x, y) => Object.assign(new Event(type), { pointerId: 1, clientX: x, clientY: y, button: 0 });

const erreurs = []; let controles = 0;
const verifier = (vrai, message) => { controles += 1; if (!vrai) erreurs.push(message); };
async function reponse(n, nom, fn) {
  const avant = erreurs.length;
  try { await fn(); } catch (e) { erreurs.push(`${n} : ${String(e?.stack || e).split('\n').slice(0, 4).join(' ')}`); }
  await quitter(); pause.poserPause(false);
  const rates = erreurs.length - avant;
  console.log(`${rates ? '❌' : '✅'} Réponse ${n} — ${nom}${rates ? ` (${rates} défaut(s))` : ''}`);
}

// Réponse 2 : jeux où seul l'adulte agit. Ils n'ont pas de voix, et c'est voulu.
// X.4 : l'adulte y note ce qu'il a vu aux toilettes ; seule une petite musique suit sa note.
const SANS_VOIX_VOULU = ['A.4', 'G.1', 'G.4', 'M.4', 'P.1', 'P.2', 'P.3', 'X.1', 'X.4', 'Z.1', 'Z.2'];
const DISENT = ['A.7', 'B.1', 'B.2', 'B.3', 'B.4', 'B.9', 'R.1', 'R.2', 'V.4']; // consigne dite en darija avec un son enregistré
const RECENTS = ['B.5', 'B.6', 'S.1', 'S.2', 'S.3', 'S.4', 'S.5', 'Z.4']; // leur consigne a son son depuis le 10e passage
const NIVEAUX = [1, 200, 400, 600, 900];
// 11.07 (réponses 24 et 28) : les consignes passées au « nous » se taisent à l'ouverture tant que leur son n'est pas livré ; le deuxième passage les essaie avec leur son.
const attendSon = (id, el) => enAttente(consigne(el));
const SONS_PLUS_TARD = {
  dr: {
    'essai-doux': 'صوت خافت. صباح الخير!', 'essai-fort': 'صوت قوي. صباح الخير!', 'essai-wast': 'وسط', 'essai-goddam': 'قدام', 'essai-mor': 'مور',
    'essai-tri': 'نحطو كل تصويرة ف الصندوق المقاد.', 'essai-trait': 'نتبعو الخط بالصبع.', 'essai-fratrie': 'نلعب مع خويا ولا ختي', 'essai-arret': 'الصندوق تسد، نحبسو',
    'essai-pasgrave': 'غلطنا، لا بأس. نعاودو!', 'essai-table': 'نوجدو الطبلة: طبسيل، كاس، معيلقة، فرشيطة', 'essai-cubes': 'نديرو كيف كيف بالكوبات الحقيقيين فوق الطابلة.', 'essai-retrouve': 'نلقاو التصويرة',
    ...Object.fromEntries(EN_ATTENTE.filter((t) => !t.includes('بالكوبات')).map((t, i) => [`essai-nous${i}`, t])),
  },
  fr: { 'essai-doux': 'Voix douce. Bonjour !', 'essai-fort': 'Voix forte. Bonjour !' },
};
const MOTS_SEULS = { dans: 'وسط', devant: 'قدام', derrière: 'مور', sur: 'فوق', sous: 'تحت' };

// C.6 : la bonne image touchée, le mot de la réponse est écrit et dit. Rend { place: [question, mot écrit, mot dit, dessin] }.
async function places(lang) {
  const vues = {};
  for (let i = 0; i < 80 && Object.keys(vues).length < 5; i += 1) {
    const el = ouvrir('C.6', lang, { niveau: 400 }); await ecouter(true);
    const question = consigne(el);
    for (const b of el.querySelectorAll('button.choice')) {
      const dessin = b.querySelectorAll('svg').map((s) => s.dessin || '').join('');
      speech.stopSpeaking(); await attendre(4); journal.length = 0; F.avancerHeure(1000); b.click(); await attendre(5);
      const mot = b.querySelector('.target-word')?.textContent;
      if (!mot) continue;
      await ecouter(true);
      const item = (await db.getAllTrials()).filter((t) => t.goalId === 'C.6').sort((a, c) => a.ts - c.ts).at(-1)?.item;
      vues[item] ||= [question, mot, journal.map((x) => ({ ...x })), dessin];
      break;
    }
    await quitter();
  }
  return vues;
}
// E.6 : l'exemple « voix douce » et l'exemple « voix forte », tels qu'on les entend.
async function exemples(lang) {
  const dits = {};
  for (let i = 0; i < 60 && !(dits.douce && dits.forte); i += 1) {
    const el = ouvrir('E.6', lang, { niveau: 1 + i * 7 }); const carte = el.querySelector('.big-card').textContent;
    const cle = /douce|خافت|هادئ/.test(carte) ? 'douce' : /forte|قوي|عال/.test(carte) ? 'forte' : '';
    if (cle && !dits[cle]) { await touche(bouton(el, /Exemple|مثال/), 0); await ecouter(true); dits[cle] = journal.map((x) => ({ ...x })); }
    await quitter();
  }
  return dits;
}
async function coffreFerme() {
  const { clinicHome, closeClinic } = await M('modules/clinique.js');
  const ecran = clinicHome({ lang: 'dr', cards }); document.body.replaceChildren(ecran);
  ecran.querySelectorAll('button').find((b) => b.textContent.includes('📦')).click();
  bouton(ecran, /Commencer l’atelier/)?.click();
  const etiquette = () => ecran.querySelector('.clinic-question')?.textContent || '';
  const ferme = await jusque(() => etiquette().includes('⏸️') && journal.length > 0, 4000); await attendre(15);
  const resultat = { ferme, ecrit: etiquette(), dit: journal.map((x) => ({ ...x })) };
  closeClinic(); return resultat;
}

// « Ma journée », week-end : ce que l'étape « Jouer avec… » écrit, puis dit quand on la touche.
async function montrerWeekend(l) {
  const planning = await M('modules/ex-schedule.js'); const jour = await M('modules/schedule-day.js');
  await langue(l); tables.get('schedule_logs')?.clear(); journal.length = 0;
  await db.putScheduleConfig({ id: 'prefs', routineId: 'weekend', mode: 'steps', reading: '0', routineMoment: jour.momentDuJour() });
  const vue = planning.scheduleView({ ...contexte('W.4', l), isParent: () => false, lang: () => l }); document.body.replaceChildren(vue);
  await jusque(() => vue.querySelector('[data-step="w-sibling"]'));
  const ligne = vue.querySelector('[data-step="w-sibling"]'); const texte = ligne?.querySelector('.sched-label')?.textContent || '';
  journal.length = 0; ligne?.querySelector('.sched-step')?.click(); await jusque(() => journal.length > 0); await attendre(12);
  const r = { texte, dit: journal.map((x) => ({ ...x })), page: vue.textContent }; await quitter(); return r;
}

// ---------- Deuxième passage : les sons attendus viennent d'arriver ----------
if (process.env.SONS_EN_PLUS) {
  const seul = process.env.UN_SEUL;
  await langue('dr');
  if (!seul) {
    const vues = await places('dr');
    for (const [place, mot] of Object.entries(MOTS_SEULS)) {
      const [question, ecrit, dit] = vues[place] || ['', '', []];
      verifier(ecrit === mot && dit[0]?.voix === 'dr' && dit[0].texte === mot, `14 : ${place}, le mot seul « ${mot} » n'est pas pris (écrit « ${ecrit} », dit « ${dit[0]?.texte} »)`);
      verifier(question.includes(mot), `14 : ${place}, la question dit « ${question} »`);
    }
    for (const id of ['B.5', 'B.6', 'S.1', 'Z.4']) for (const enLigne of [true, false]) for (const niveau of [1, 900]) {
      ouvrir(id, 'dr', { niveau, enLigne }); await ecouter(true);
      verifier(journal.length === 1 && journal[0].voix === 'dr' && nu(journal[0].texte) === nu(consigne(document.body)), `2 : ${id} niveau ${niveau}, le son arrivé n'est pas dit (${entendu() || 'rien'})`);
      await quitter();
    }
    for (const [n, id, son] of [[2, 'A.7', 'essai-pasgrave'], [5, 'V.4', 'essai-table'], [2, 'B.3', 'essai-cubes'], [3, 'B.9', 'essai-retrouve']]) {
      ouvrir(id, 'dr'); await jusque(() => journal.some((x) => x.id === son), 1500);
      verifier(journal.some((x) => x.id === son), `${n} : ${id}, le son arrivé n'est pas dit (${entendu() || 'rien'})`); await quitter();
    }
    // Les consignes au « nous » : avec leur son, chaque jeu parle dès l'ouverture, une seule fois, jamais par la voix du téléphone.
    for (const id of DISENT) for (const enLigne of [true, false]) for (const niveau of NIVEAUX) {
      const el = ouvrir(id, 'dr', { niveau, enLigne }); await ecouter(true); const dits = journal.map((x) => nu(x.texte));
      verifier(dits.length > 0 && !parTelephone().length && (id === 'V.4' || id === 'B.9' || new Set(dits).size === dits.length), `2 : ${id} niveau ${niveau}, ${enLigne ? 'en ligne' : 'hors ligne'}, « ${consigne(el)} » → dit « ${entendu() || 'rien'} »`);
      await quitter();
    }
    for (const id of ['C.3', 'B.10', 'B.11', 'C.8', 'D.4', 'D.5', 'D.6', 'G.5', 'P.4', 'Q.7', 'R.4']) { // pas T.4 : le mot français à écrire garde la voix française du téléphone
      ouvrir(id, 'dr'); await ecouter(true, 28); verifier(journal.length > 0 && !parTelephone().length, `2 : ${id}, le son arrivé n'est pas dit (« ${entendu() || 'rien'} »)`); await quitter();
    }
    const semaine = (await montrerWeekend('dr')).dit; verifier(semaine[0]?.id === 'essai-fratrie', `27 : « خويا ولا ختي » enregistré n'est pas dit (${semaine[0]?.texte})`);
    const arret = await coffreFerme(); verifier(arret.dit[0]?.id === 'essai-arret', '3 : la phrase d’arrêt enregistrée n’est pas prise');
    for (const l of ['dr', 'fr']) {
      await langue(l); const e = await exemples(l);
      verifier(e.douce?.length === 1 && e.douce[0].id === 'essai-doux' && e.forte?.length === 1 && e.forte[0].id === 'essai-fort', `6 : ${l}, deux sons distincts attendus`);
      verifier(e.douce?.[0].volume === e.forte?.[0].volume, `6 : ${l}, le volume ne doit pas être réglé`);
    }
  } else {
    const e = await exemples('dr');
    verifier([...(e.douce || []), ...(e.forte || [])].every((x) => !/^(?:essai-|dit-c335478f$)/.test(x.id || '')), '6 : un seul des deux sons ne doit pas servir (l’enfant n’entendrait pas la différence)');
    verifier(e.douce?.length && e.forte?.length && !e.douce.concat(e.forte).some((x) => x.voix.startsWith('téléphone')), '6 : avec un seul son, les exemples restent dits par Achird');
  }
  erreurs.forEach((e) => console.log(`DEFAUT ${e}`)); console.log(`CONTROLES ${controles}`);
  process.exit(0);
}
const avecSons = (sons, un = '') => {
  const r = spawnSync(process.execPath, [ICI], { env: { ...process.env, SONS_EN_PLUS: JSON.stringify(sons), UN_SEUL: un }, encoding: 'utf8', timeout: 90000 });
  if (!/CONTROLES \d+/.test(r.stdout)) return [`2, 3, 6, 14 : le deuxième passage s'est arrêté (${(r.stderr || '').split('\n').find((x) => /Error/.test(x)) || 'sans message'})`];
  controles += Number(/CONTROLES (\d+)/.exec(r.stdout)[1]);
  return r.stdout.split('\n').filter((x) => x.startsWith('DEFAUT ')).map((x) => x.slice(7));
};
const plusTard = [...avecSons(SONS_PLUS_TARD), ...avecSons({ dr: { 'essai-doux': SONS_PLUS_TARD.dr['essai-doux'], 'dit-c335478f': null } }, 'oui')];
const defautsPlusTard = (n) => { plusTard.filter((x) => x.startsWith(`${n} :`) || /^2, 3/.test(x)).forEach((x) => erreurs.push(x)); };

// ---------- Réponse 2 ----------
await reponse(2, 'une voix pour les jeux de l’enfant ; les jeux de l’adulte sans voix, voulu', async () => {
  assert.equal(GOALS.length, 134);
  await langue('dr');
  const muets = [];
  for (const { id } of GOALS) { // les 134 jeux, vraiment ouverts
    const attend = enAttente(consigne(ouvrir(id, 'dr'))); await ecouter(DISENT.includes(id) && !attend, 28);
    if (!journal.length && !attend) muets.push(id);
    const seules = parTelephone().filter((x) => !enAttente(x.texte)); verifier(!seules.length, `2 : ${id} s'ouvre avec la voix du téléphone (« ${seules[0]?.texte} »)`);
    await quitter();
  }
  for (const id of DISENT) verifier(!muets.includes(id), `2 : ${id} reste muet à l'ouverture`);
  for (const l of ['dr', 'fr', 'ar']) {
    await langue(l);
    for (const id of SANS_VOIX_VOULU) { // sans voix, voulu : ouverts, puis touchés partout
      const el = ouvrir(id, l); await attendre(20);
      for (const b of el.querySelectorAll('button').slice(0, 12)) if (!/🎤|🎙|⏱|📷|🖨/.test(b.textContent)) b.click();
      await attendre(20);
      verifier(!journal.length, `2 : ${id} (${l}) est sans voix, voulu : il a dit « ${entendu()} »`);
      await quitter();
    }
    for (const id of ['A.7', 'B.3', ...RECENTS]) for (const enLigne of [true, false]) {
      const el = ouvrir(id, l, { enLigne, niveau: 200 }); const attend = l === 'dr' && attendSon(id, el); await ecouter(!attend);
      const ou = `2 : ${id} (${l}, ${enLigne ? 'en ligne' : 'hors ligne'})`;
      verifier(consigne(el).length > 5, `${ou} : consigne non écrite`);
      verifier(attend ? !journal.length : journal.length > 0, `${ou} : ${attend ? 'sans son enregistré, rien ne doit partir tout seul' : 'consigne muette à l’ouverture'} (« ${entendu()} »)`);
      if (l !== 'dr') verifier(entendu() === nu(consigne(el)), `${ou} : dit « ${entendu()} », écrit « ${consigne(el)} »`);
      else verifier(attend || !parTelephone().length, `${ou} : voix du téléphone`);
      const redire = el.querySelector('.ask')?.querySelectorAll('button').find((b) => b.textContent.includes('🔊'));
      verifier(redire, `${ou} : pas de bouton 🔊`);
      if (redire) { await touche(redire, 0); await ecouter(true); verifier(journal.length > 0, `${ou} : le bouton 🔊 ne dit rien`); }
      await quitter();
    }
  }
  defautsPlusTard(2);
});

// ---------- Réponse 3 ----------
await reponse(3, 'quatre petites phrases dites par Achird en attendant leur son', async () => {
  await langue('dr');
  let el = ouvrir('B.9', 'dr'); await jusque(() => /التصويرة/.test(consigne(el)), 1500); await attendre(40);
  const fin = journal.at(-1);
  verifier(/التصويرة/.test(consigne(el)) && (fin ? fin.voix === 'dr' && nu(fin.texte) === nu(consigne(el)) : enAttente('نقلبو على نفس التصويرة')), `3 : B.9 écrit « ${consigne(el)} » et dit « ${fin?.texte} » (${fin?.voix})`);
  await quitter();
  verifier(speech.aSaVoix(tx('won', 'dr')), `3 : jetons gagnés, « ${tx('won', 'dr')} » sans son`);
  const c = await coffreFerme();
  verifier(c.ferme && c.dit.length && c.dit.every((x) => x.voix === 'dr'), `3 : coffre fermé, dit « ${c.dit.map((x) => `${x.texte} (${x.voix})`).join(' + ')} »`);
  verifier(/نحبسو/.test(c.ecrit) && !/حبسي/.test(c.ecrit), `3 : « ${c.ecrit} » parle à une fille`);
  for (const ecriture of ['arabe', 'latin']) {
    setDarijaScript(ecriture);
    for (const cle of ['exTouchFirstThen', 'exCloudCount']) { const t = tx(cle, 'dr', { first: 'x', second: 'y' }); verifier(/نكبسو|[Nn]kebsou/.test(t) && !/كبسي|\b[Kk]ebsi/.test(t), `3 : ${cle} « ${t} » parle à une fille`); }
  }
  setDarijaScript('arabe');
  for (const enLigne of [true, false]) { el = ouvrir('C.3', 'dr', { enLigne }); await ecouter(true); verifier(journal.length > 0 && parTelephone().every((x) => enAttente(x.texte)) && !/كبسي/.test(consigne(el)), `3 : C.3 dit « ${entendu()} »`); await quitter(); }
  defautsPlusTard(3);
});

// ---------- Réponse 5 ----------
await reponse(5, 'dix jeux disent leur consigne dès l’ouverture, une seule fois', async () => {
  for (const l of ['dr', 'fr']) {
    await langue(l);
    for (const id of ['B.1', 'B.2', 'B.3', 'B.4', 'B.5', 'B.6', 'B.9', 'R.1', 'R.2', 'V.4']) for (const enLigne of [true, false]) for (const niveau of NIVEAUX) {
      if (l === 'fr' && niveau !== 1) continue;
      const el = ouvrir(id, l, { enLigne, niveau }); const attend = l === 'dr' && attendSon(id, el); await ecouter(!attend);
      const ou = `5 : ${id} (${l}, niveau ${niveau}, ${enLigne ? 'en ligne' : 'hors ligne'})`; const dits = journal.map((x) => nu(x.texte));
      if (attend) verifier(!journal.length && consigne(el), `${ou} : sans son enregistré, elle reste écrite (« ${entendu()} »)`);
      else {
        verifier(dits.length > 0 && (l === 'fr' || !parTelephone().length), `${ou} : « ${consigne(el)} » → dit « ${entendu() || 'rien'} »`);
        verifier(id === 'V.4' || id === 'B.9' || new Set(dits).size === dits.length, `${ou} : dite deux fois (« ${dits.join(' + ')} »)`);
        verifier(!journal.some((x) => x.dessus), `${ou} : dite par-dessus un autre son`);
      }
      if (l === 'dr') verifier(!/[A-Za-z]{3}/.test(consigne(el)), `${ou} : du français dans « ${consigne(el)} »`);
      await quitter();
    }
  }
  // Jeu quitté tout de suite, pause de l'adulte, son coupé.
  await langue('fr');
  for (const id of ['B.1', 'B.3', 'B.4', 'R.1', 'V.4', 'S.1']) {
    ouvrir(id, 'fr'); await attendre(2); W.stopAllChoiceTimers(); document.body.replaceChildren(); await attendre(40);
    verifier(!journal.length, `5 : ${id} quitté aussitôt dit encore « ${entendu()} »`); await quitter();
    pause.poserPause(true); ouvrir(id, 'fr'); await attendre(40); verifier(!journal.length, `5 : ${id} parle pendant la pause de l’adulte`);
    pause.poserPause(false); await ecouter(true); verifier(journal.length === 1, `5 : ${id}, consigne attendue une fois après « Reprendre » (${journal.length})`); await quitter();
  }
  let el = ouvrir('S.1', 'fr'); const caseSon = el.querySelectorAll('input').find((x) => x.getAttribute('type') === 'checkbox');
  caseSon.checked = false; caseSon.onchange?.({ target: caseSon }); await attendre(40); verifier(!journal.length, '5 : S.1, le son du jeu est coupé et la consigne part quand même');
  caseSon.checked = true; caseSon.onchange?.({ target: caseSon }); await quitter();
  // À chaque question : dite seulement quand elle change.
  const { consigneDuJeu } = await M('modules/consigne-dite.js'); const { h } = await M('modules/util.js');
  const ecrire = consigneDuJeu(); const poser = async (t) => { journal.length = 0; document.body.replaceChildren(h('div', {}, ecrire(t))); await ecouter(false); return entendu(); };
  assert.deepEqual([await poser('Trouve le même'), await poser('Trouve le même'), await poser('Combien ?')], ['trouve le même', '', 'combien']);
  // Un autre son est en cours : la consigne attend sa fin.
  speech.speak('Bravo !'); ouvrir('B.4', 'fr'); speech.speak('Bravo !'); speech.speak('Encore une fois.'); await attendre(60);
  verifier(!journal.some((x) => x.dessus), '5 : la consigne parle par-dessus un autre son');
});

// ---------- Réponse 6 ----------
await reponse(6, 'E.6 : deux vrais sons, voix douce et voix forte, quand ils arrivent', async () => {
  await langue('dr');
  const e = await exemples('dr');
  verifier(e.douce?.length && e.forte?.length && [...e.douce, ...e.forte].every((x) => x.voix === 'dr'), '6 : en attendant, les deux exemples sont dits par Achird');
  verifier([...e.douce, ...e.forte].every((x) => x.id !== 'dit-c335478f') || e.douce.some((x) => x.id === 'dit-f842019c'), '6 : « voix forte » est prise sans « voix douce »');
  defautsPlusTard(6);
});

// ---------- Réponse 14 ----------
await reponse(14, 'C.6 : le même mot dans la question et dans la réponse ; une vraie boîte', async () => {
  await langue('dr');
  const vues = await places('dr');
  verifier(Object.keys(vues).sort().join(' ') === Object.keys(MOTS_SEULS).sort().join(' '), `14 : places vues : ${Object.keys(vues)}`);
  for (const [place, [question, mot, dit, dessin]] of Object.entries(vues)) {
    verifier(nu(question).split(' ').includes(MOTS_SEULS[place]) && nu(mot).split(' ')[0] === MOTS_SEULS[place], `14 : ${place}, question « ${question} », réponse « ${mot} »`);
    verifier(dit[0]?.voix === 'dr' && nu(dit[0].texte) === nu(mot), `14 : ${place}, écrit « ${mot} », dit « ${dit[0]?.texte} » (${dit[0]?.voix})`);
    // Une boîte : son bord brun (#8D6E63) est dans les cinq dessins. « Sous » : elle finit au-dessus de l'image de l'objet.
    const boite = /<rect x="50" y="(\d+)" width="100" height="(\d+)" rx="10"[^>]*stroke="#8D6E63"/.exec(dessin);
    verifier(boite, `14 : pas de boîte dessinée pour « ${place} »`);
    if (place !== 'sous' || !boite) continue;
    const monte = Number(/translate\(0,\s*(-?\d+)\)/.exec(dessin)?.[1] || 0); const objet = Number(/<(?:image|text)[^>]* y="([\d.]+)"/.exec(dessin)?.[1]);
    verifier(Number(boite[1]) + Number(boite[2]) + monte <= objet + 12, `14 : « sous », la boîte finit à ${Number(boite[1]) + Number(boite[2]) + monte}, l’objet commence à ${objet}`);
  }
  await langue('ar'); // la page entière passe par arabicText ; ici, le mot y passe à la main
  for (const [place, [question, mot]] of Object.entries(await places('ar'))) verifier(nu(question).split(' ').includes(nu(arabicText(mot, 'ar')).split(' ')[0]), `14 : arabe, ${place}, question « ${question} », réponse « ${mot} »`);
  defautsPlusTard(14);
});

// ---------- Réponse 27 ----------
await reponse(27, 'la routine du week-end suit le profil ; une étape du parent ne bouge jamais', async () => {
  const planning = await M('modules/ex-schedule.js');
  const garder = (routines) => db.putScheduleConfig({ id: 'routines', routines: structuredClone(routines) });
  const etape = (routines) => routines.find((r) => r.id === 'weekend').steps.find((s) => s.id === 'w-sibling');
  const profil = (p) => { for (const k of ['sister', 'siblingKind', 'city']) delete profile[k]; Object.assign(profile, p); };
  const [SOEUR, FRERE, DEUX] = ['نلعب مع ختي', 'نلعب مع خويا', 'نلعب مع خويا ولا ختي'];
  // La routine gardée dans le téléphone par la 11.06 et la 11.07 d'avant : « ختي », pour tout le monde.
  const ancienne = planning.DEFAULT_ROUTINES(); const origine = { ...etape(ancienne) }; delete origine.auto;
  Object.assign(etape(ancienne), { fr: 'Jouer avec mon frère ou ma sœur', dr: 'Nl3eb m3a khti', ar: SOEUR, emoji: '👧' }); delete etape(ancienne).auto;
  for (const gardee of [null, ancienne]) for (const [p, texte] of [[{}, DEUX], [{ siblingKind: 'sister' }, SOEUR], [{ siblingKind: 'brother' }, FRERE]]) {
    tables.get('schedule_config')?.clear(); profil({}); if (gardee) await garder(gardee); profil(p);
    const r = await montrerWeekend('dr'); const ou = `27 : ${p.siblingKind || 'pas précisé'}, ${gardee ? 'routine déjà gardée' : 'routine neuve'}`;
    verifier(r.texte.includes(texte) && (texte !== SOEUR || !/خويا/.test(r.texte)), `${ou} : écrit « ${r.texte} »`);
    verifier(r.dit.length && r.dit.every((x) => x.voix === 'dr') && (texte === SOEUR || r.dit.some((x) => /خويا/.test(x.texte))), `${ou} : dit « ${r.dit.map((x) => `${x.texte} (${x.voix})`).join(' + ')} »`);
  }
  // Prénom et ville ajoutés plus tard : l'étape et le titre suivent, sans rien écrire dans le téléphone.
  tables.get('schedule_config')?.clear(); profil({}); await garder(planning.DEFAULT_ROUTINES()); profil({ sister: 'Zoé', city: 'Rabat', siblingKind: 'sister' });
  let r = await montrerWeekend('fr'); verifier(/Jouer avec Zoé/.test(r.texte) && /Week-end à Rabat/.test(r.page), `27 : prénom et ville ajoutés plus tard, écrit « ${r.texte} »`);
  verifier(etape((await db.getScheduleConfig('routines')).routines).fr !== 'Jouer avec Zoé', '27 : la routine gardée a été réécrite sans le parent');
  // Étape changée par le parent : son texte, sa photo ou sa voix. Rien ne bouge, quel que soit le profil.
  for (const [nom, change] of [['texte', { fr: 'Jouer avec mes cousins', dr: 'Nl3eb m3a wlad 3ammi', ar: 'نلعب مع ولاد عمي' }], ['darija', { ar: 'نلعب مع خوتي' }], ['photo', { photo: new Blob(['x']) }], ['voix', { audioDr: new Blob(['x']) }]]) {
    const parent = planning.DEFAULT_ROUTINES(); profil({}); Object.assign(etape(parent), { ...origine, fr: 'Jouer avec mon frère ou ma sœur', dr: 'Nl3eb m3a khti', ar: SOEUR }, change); delete etape(parent).auto;
    await garder(parent); profil({ siblingKind: 'brother' }); r = await montrerWeekend('dr');
    verifier(r.texte.includes(change.ar || SOEUR), `27 : ${nom} du parent changé, écrit « ${r.texte} »`);
  }
  profil({}); tables.get('schedule_config')?.clear();
  defautsPlusTard(27);
});

// ---------- Réponse 38 ----------
// La liste complète, relue mot par mot. Réponse 8 : « joues » est devenu « visage ». Un mot ajouté au catalogue doit être relu puis ajouté ici.
const SYLLABES = `
pom-me ba-na-ne o-ran-ge frai-se rai-sin poi-re pas-tè-que me-lon pê-che a-bri-cot ce-ri-se ci-tron a-na-nas ki-wi man-gue dat-te fi-gue gre-na-de
clé-men-ti-ne fram-boi-se ca-rot-te to-ma-te pom-me-de-ter-re bro-co-li con-com-bre sa-la-de oi-gnon cour-get-te au-ber-gi-ne poi-vron pe-tits-pois
ha-ri-cot ma-ïs ci-trouil-le ra-dis chou-fleur na-vet o-li-ve pain lait eau jus ya-ourt fro-ma-ge œuf pou-let pois-son vian-de riz pâ-tes cous-cous
sou-pe gâ-teau bis-cuit cho-co-lat miel beur-re crê-pe gla-ce con-fi-tu-re chat chien la-pin che-val va-che mou-ton chè-vre pou-le coq pous-sin
ca-nard â-ne din-de oie co-chon tor-tue oi-seau pois-son-rou-ge hams-ter per-ro-quet lion é-lé-phant gi-ra-fe sin-ge zè-bre ti-gre ours loup re-nard
cro-co-di-le hip-po-po-ta-me rhi-no-cé-ros kan-gou-rou pan-da cha-meau dau-phin ba-lei-ne re-quin pieu-vre cra-be é-toi-le-de-mer gre-nouil-le
pa-pil-lon a-beil-le coc-ci-nel-le four-mi es-car-got a-rai-gnée ar-bre fleur feuil-le her-be so-leil lu-ne é-toi-le nu-a-ge pluie tee-shirt
pan-ta-lon ro-be ju-pe pull man-teau ves-te py-ja-ma chaus-set-tes chaus-su-res bot-tes san-da-les chaus-sons cas-quet-te bon-net é-char-pe gants
lu-net-tes sac-à-dos pa-ra-pluie tê-te che-veux yeux nez bou-che dents lan-gue o-reil-les vi-sa-ge cou é-pau-les bras cou-de main doigts ven-tre ge-nou
pied lit o-reil-ler cou-ver-tu-re ar-moi-re lam-pe ta-ble chai-se fau-teuil ca-na-pé ta-pis té-lé-vi-sion té-lé-pho-ne por-te fe-nê-tre clé es-ca-lier
hor-lo-ge mi-roir ri-deau cous-sin ré-fri-gé-ra-teur four as-siet-te bol ver-re tas-se gour-de bou-teil-le cuil-lè-re four-chet-te cou-teau
cas-se-ro-le poê-le pla-teau ser-viet-te é-pon-ge pou-bel-le ba-lai sa-von sham-poing bros-se-à-dents den-ti-fri-ce ser-viet-te-de-bain
gant-de-toi-let-te pei-gne bros-se-à-che-veux mou-choir pa-pier-toi-let-te bai-gnoi-re dou-che la-va-bo ro-bi-net cou-ches cra-yon sty-lo feu-tre
gom-me tail-le-cra-yon rè-gle ci-seaux col-le pin-ceau pein-tu-re ca-hier li-vre feuil-le-de-pa-pier car-ta-ble trous-se ta-bleau craie bu-reau
voi-tu-re bus ca-mion vé-lo trot-ti-net-te mo-to train tram-way a-vion hé-li-cop-tè-re ba-teau voi-lier am-bu-lan-ce ca-mion-de-pom-piers trac-teur
fu-sée bal-lon bal-le pou-pée pe-lu-che puz-zle cu-bes pe-ti-tes-voi-tu-res train-é-lec-tri-que to-bog-gan ba-lan-çoi-re cer-ceau cor-de-à-sau-ter
bul-les-de-sa-von pâ-te-à-mo-de-ler tam-bour pia-no gui-ta-re flû-te rond car-ré tri-an-gle cœur lo-san-ge rou-ge bleu jau-ne vert vio-let noir blanc
mar-ron ro-se doc-teur pom-pier po-li-cier cui-si-nier bou-lan-ger maî-tres-se pi-lo-te fac-teur jar-di-nier coif-feur den-tis-te pein-tre
mé-ca-ni-cien as-tro-nau-te mai-son é-co-le clas-se cour-de-ré-cré-a-tion parc pla-ge mer fo-rêt su-per-mar-ché bou-lan-ge-rie phar-ma-cie hô-pi-tal
mos-quée ga-re cha-peau`;
await reponse(38, 'syllabes comme à l’école, une seule règle pour toute la liste', async () => {
  const relus = SYLLABES.trim().split(/\s+/);
  const mots = new Map([...catalogue.CATALOG, ...contenu.ECHO_WORDS].map((c) => [c.fr, c.syllables.map((s) => s.toLowerCase()).join('-')]));
  assert.equal(mots.size, relus.length);
  [...mots].forEach(([mot, coupe], i) => verifier(coupe === relus[i], `38 : ${mot} est coupé « ${coupe} » au lieu de « ${relus[i]} »`));
  for (const c of contenu.ECHO_WORDS) verifier(c.syllables.join('-').toLowerCase() === catalogue.syllables(c.fr).join('-'), `38 : ${c.fr} a deux découpages`);
  assert.deepEqual(['mangue', 'crayon', 'nuage', 'maïs', 'yaourt', 'triangle', 'taille-crayon'].map((m) => catalogue.syllables(m).length), [2, 2, 3, 2, 2, 3, 4]);
  // Ce que la voix dit : jamais « pâté » pour « pâ-tes », ni « mme » (« madame ») pour « pom-me ».
  const { syllabeDite } = catalogue; const dites = (m) => { const s = catalogue.syllables(m); return s.map((_, i) => syllabeDite(s, i)).join('-'); };
  assert.deepEqual(['pâtes', 'cerise', 'feuille', 'pomme'].map(dites), ['pâ-te', 'ce-ri-ze', 'feuil-ye', 'pom-me']);
  // E.4 travaille 12 mots à la fois (réponse 37). Mots de 3 ou 4 syllabes à répéter : des mots longs à l'oreille : ni « banane », ni « pomme ».
  await langue('fr'); const longs = new Set();
  for (let i = 0; i < 80; i += 1) { ouvrir('E.4', 'fr', { niveau: 1 + i * 11 }); longs.add(document.body.querySelectorAll('.pill').map((x) => x.textContent).join('')); await quitter(); }
  verifier(longs.size >= 12 && !['banane', 'pomme', 'tomate', 'orange'].some((m) => longs.has(m)), `38 : E.4 propose ${[...longs].filter((m) => ['banane', 'pomme', 'tomate', 'orange'].includes(m))}`);
});

// ---------- Réponse 41 ----------
await reponse(41, 'soins et toilettes : toutes les étapes aux niveaux moyens ; ablutions, 9 étapes partout', async () => {
  const { HYGIENE_ROUTINES, hygieneRoutineView } = await M('modules/ex-hygiene.js'); const { TOILET_STEPS } = contenu;
  await langue('dr');
  const cases = (vue) => vue.querySelectorAll('.puzzle-slot').length;
  const ranger = async (vue, etapes) => { // toucher les cartes dans l'ordre : chaque étape se pose et se dit
    for (const s of etapes) {
      const carte = vue.querySelectorAll('.toilet-card').find((c) => c.querySelector('.label').textContent === s.ar);
      if (!carte) return `« ${s.fr} » n’est pas proposée`;
      await touche(carte, 9);
      if (!journal.length || (journal.some((x) => x.voix !== 'dr') && !enAttente(s.ar))) return `« ${s.ar} » est dite par ${journal[0]?.voix || 'personne'}`;
    }
    return vue.querySelectorAll('.puzzle-slot.filled').length === etapes.length ? '' : 'le puzzle n’est pas fini dans l’ordre';
  };
  for (const routine of HYGIENE_ROUTINES) for (const niveau of [1, 151, 300, 500, 501]) {
    const attendu = niveau > 150 || routine.id === 'ablutions' ? routine.steps.length : 4;
    L.setLevel(routine.goalId, niveau); document.body.replaceChildren(hygieneRoutineView(routine.id, contexte(routine.goalId, 'dr')));
    bouton(document.body, /🧩/)?.click(); await attendre(2);
    verifier(cases(document.body) === attendu, `41 : ${routine.id} niveau ${niveau}, ${cases(document.body)} étapes au lieu de ${attendu}`);
    if (niveau === 300 || (niveau === 1 && routine.id === 'ablutions')) { const e = await ranger(document.body, routine.steps); verifier(!e, `41 : ${routine.id} niveau ${niveau}, ${e}`); }
    await quitter();
  }
  verifier(HYGIENE_ROUTINES.find((x) => x.id === 'ablutions').steps.length === 9, '41 : les ablutions ont 9 étapes');
  for (const [niveau, attendu] of [[1, 4], [151, 9], [300, 9], [500, 9], [900, 9]]) {
    const el = ouvrir('X.2', 'dr', { niveau }); await attendre(2);
    verifier(cases(el) === attendu, `41 : toilettes niveau ${niveau}, ${cases(el)} étapes au lieu de ${attendu}`);
    if (niveau === 300) { const e = await ranger(el, TOILET_STEPS); verifier(!e, `41 : toilettes, ${e}`); }
    await quitter();
  }
});

// ---------- Réponse 45 ----------
await reponse(45, 'aimants syllabes : « lo » posé avant « vé » dans sa case est accepté', async () => {
  const { syllablesWorkshop } = await M('modules/atelier-syllabes.js');
  await langue('fr');
  const atelier = () => {
    const el = syllablesWorkshop({ lang: 'fr' }); document.body.replaceChildren(el);
    el.querySelectorAll('.syllable-slot').forEach((c, i) => { c.getBoundingClientRect = () => ({ left: i * 100, right: i * 100 + 80, top: 0, bottom: 80 }); });
    const aimant = (s) => el.querySelectorAll('.syllable-magnet').find((m) => m.textContent.toLowerCase() === s && !m.classList.contains('used'));
    const glisser = (s, i) => { const m = aimant(s); m.dispatchEvent(doigt('pointerdown', 300, 300)); m.dispatchEvent(doigt('pointermove', i * 100 + 40, 40)); m.dispatchEvent(doigt('pointerup', i * 100 + 40, 40)); };
    return { el, aimant, glisser, posees: () => el.querySelectorAll('.syllable-slot.on').map((c) => c.textContent.toLowerCase()) };
  };
  const dernier = async () => { await attendre(25); return (await db.getAllTrials()).filter((t) => t.goalId === 'Q.3').sort((a, b) => a.ts - b.ts).at(-1); };
  let a = atelier(); a.glisser('lo', 1);
  verifier(a.posees().join() === 'lo' && !/autre syllabe/.test(a.el.textContent), `45 : « lo » dans sa case est refusé (${a.posees().join('-') || 'rien de posé'})`);
  a.glisser('vé', 0); const juste = await dernier();
  verifier(a.posees().join('-') === 'vé-lo' && /Bravo/.test(a.el.textContent) && juste?.result === 'plus' && !juste.errors, `45 : mot fini, noté ${juste?.result}, ${juste?.errors} erreur(s)`);
  await quitter(); a = atelier(); a.glisser('lo', 0);
  verifier(!a.posees().length && /autre syllabe/.test(a.el.textContent), '45 : « lo » dans la case de « vé » reste refusé, doucement');
  a.glisser('lo', 1); a.glisser('vé', 1); verifier(a.posees().join() === 'lo', '45 : une case pleine ne prend pas une deuxième syllabe');
  await quitter(); a = atelier(); a.aimant('vé').click(); a.aimant('lo').click(); verifier(a.posees().join('-') === 'vé-lo', '45 : toucher pose toujours dans la première case vide');
});

verifier(!rejets.length, `erreurs non attrapées : ${rejets.map((e) => e?.stack || e).slice(0, 2).join(' | ')}`);
if (erreurs.length) { console.error(`❌ Réponses J : ${erreurs.length} défaut(s) sur ${controles} contrôles\n- ${erreurs.slice(0, 60).join('\n- ')}`); process.exit(1); }
console.log(`✅ Réponses J : 2, 3, 5, 6, 14, 27, 38, 41 et 45 ; ${controles} contrôles.`);
process.exit(0);
