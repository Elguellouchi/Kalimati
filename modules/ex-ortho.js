// ex-ortho.js — Atelier Orthophonie : six onglets (parcours, masque, articulation, phrases, situations, sons).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, ui-icons.js, speech.js, media.js, capteurs.js, aba.js, widgets.js, voice-mask.js, ortho-mots-arabe.js…
// API exportée : logOrtho, orthoScreen, dttcWorkshop, sonsTravailles, PHONEMES, FUNCTIONS.
// État partagé : aucun.
// Journal erreurs : essai ou voix non enregistrés (JS_RUNTIME).
// Tests : tools/test-lot-al-a14.mjs, tools/test-lot-ad.mjs, tools/test-reponses-o.mjs et les e2e généraux.
// v9.0 : quatre protocoles sont écrits ici ; le parcours est dans ortho-path.js, le masque dans voice-mask.js. Tout reste dans le téléphone : journal « ortho_logs », voix dans « recordings ».
// 1) DTTC : articulation en 4 paliers, latence de réponse, enregistrement local.
// 2) Expansion syntaxique : construire des phrases de plus en plus longues (MLU).
// 3) Pragmatique : 5 fonctions de communication (demander, commenter, refuser, questionner, réparer).
// 4) Phonologie : paires minimales et intonation.
// La cotation est faite par l'adulte. Le micro ne sert qu'à enregistrer et à repérer le début de la voix, sans rien envoyer.
import * as db from '../db.js';
import { h, btn, uid, dayKey, shuffle, pick } from './util.js';
import { iconLabel } from './ui-icons.js';
import { speak, direBientot, stopSpeaking, arabicVoiceLikely, aSaVoix, defaultVoiceUrl, loadDefaultVoices } from '../speech.js';
import { playClap, playBeep, canRecord } from '../media.js';
import { creerMicro, sonGarde } from './capteurs.js';
import { nativeSpeak, nativeTtsAvailable } from './native-bridge.js';
import { clinic, profile, firstName, midSister } from './aba.js';
import { arabicText } from './ecran-arabe.js';
import { getDarijaScript } from './languages.js';
import { childGenderKnown, getChildGender } from './morphology.js';
import { enTete } from './articles-fr.js';
import { renderVisual } from './visuals.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { choiceBoard, modeTabs, autoNext } from './widgets.js';
import { voixDeLEnfant } from './widgets-jeux.js';
import { voiceMaskWorkshop } from './voice-mask.js';
import { orthoPathWorkshop } from './ortho-path.js';
import { articulationMontree, nomDuSon, PLACES, CIBLES_DARIJA, CIBLES_ARABE, PAIRES_AR, SONS_A_REFAIRE } from './ortho-mots-arabe.js'; // 11.07 (réponses 33, 34, 35)

// ---------- Journal ----------
export function logOrtho(fields) {
  return db.addOrthoLog({
    id: uid('ortho'), ts: Date.now(), day: dayKey(), protocol: '', target: '', phoneme: '', step: null, result: null, latencyMs: null,
    mlu: null, fn: '', spontaneous: false, recordingId: null, intervenant: clinic.intervenant, place: clinic.environment, ...fields,
  });
}

// Lot AL (A14-82) : une note qui ne s'écrit pas est dite à l'adulte, et l'atelier continue. Rend vrai si la note est écrite.
const NON_NOTE = 'L’essai n’a pas pu être noté. On réessaie.';
async function noter(fields, box) {
  try { await logOrtho(fields); return true; } catch {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_ortho_essai_non_ecrit', { module: 'modules/ex-ortho.js', sev: 'error' });
    box.querySelector('.note-warn')?.remove();
    box.append(h('p', { class: 'note note-warn', role: 'status' }, NON_NOTE));
    return false;
  }
}
// 11.07 (réponses 34, 35) : en darija, un jeu dont les sons ne sont pas encore enregistrés le dit, au lieu de prendre la voix du téléphone.
const SONS_ATTENDUS = 'Les sons de ce jeu ne sont pas encore prêts.';

// Lot AL (A21-27) : un double toucher sur une note compte une fois. `action` rend faux si la note n'est pas écrite : on peut recommencer.
function boutonsDeNote(liste, action) {
  let busy = false;
  const row = h('div', { class: 'row center' }, liste.map(([text, value, cls]) => btn(text, async () => {
    if (busy) return;
    busy = true;
    row.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    if (await action(value) === false) { busy = false; row.querySelectorAll('button').forEach((b) => { b.disabled = false; }); }
  }, cls)));
  return row;
}

// Lot AD : sur iPhone, la liste des voix arrive en retard ; tant qu'elle est vide on tente la voix arabe
// (la darija est alors bien dite) au lieu de retomber sur le mot français.
const useArabic = (lang) => lang === 'dr' && arabicVoiceLikely();
// Lot AL (A14-76) : `std` est le mot d'arabe scolaire (« يقرأ » : il lit). Sans lui, « lit » devenait le meuble.
const arabicOf = (item, lang) => (lang === 'ar' ? item.std : (useArabic(lang) ? item.ar : '')) || '';
const sayWord = (item, lang, rate = 0.85) => (arabicOf(item, lang) ? speak(arabicOf(item, lang), { lang: 'ar', rate }) : speak(item.fr, { rate }));
// Lot AL (A14-77) : en darija, le mot écrit est le mot dit, dans l'écriture choisie par le parent.
const darijaEcrite = (item) => (getDarijaScript() === 'latin' ? item.dr : item.ar) || item.fr;
function shake(el) { el.classList.remove('shake-soft'); void el.offsetWidth; el.classList.add('shake-soft'); }

// ---------- Atelier 1 : DTTC ----------
export const PHONEMES = ['/p/', '/b/', '/m/', '/t/', '/k/', '/ʃ/', '/s/', '/r/', '/l/', '/f/'];
const T = (phoneme, level, fr, emoji) => ({ phoneme, level, fr, emoji, lang: 'fr' });
// Niveau 1 : syllabe CV ; 2 : mot court ; 3 : mot plus complexe.
const TARGETS_FR = [
  T('/p/', 1, 'pa', '👄'), T('/p/', 2, 'papa', '👨'), T('/p/', 2, 'pomme', '🍎'), T('/p/', 3, 'pantalon', '👖'),
  T('/b/', 1, 'ba', '👄'), T('/b/', 2, 'bébé', '👶'), T('/b/', 2, 'ballon', '⚽'), T('/b/', 3, 'banane', '🍌'),
  T('/m/', 1, 'ma', '👄'), T('/m/', 2, 'maman', '👩'), T('/m/', 2, 'maison', '🏠'), T('/m/', 3, 'musique', '🎵'),
  T('/t/', 1, 'ta', '👄'), T('/t/', 2, 'tasse', '🍵'), T('/t/', 2, 'tortue', '🐢'), T('/t/', 3, 'tomate', '🍅'),
  T('/k/', 1, 'ka', '👄'), T('/k/', 2, 'café', '☕'), T('/k/', 2, 'canard', '🦆'), T('/k/', 3, 'camion', '🚚'),
  T('/ʃ/', 1, 'cha', '👄'), T('/ʃ/', 2, 'chat', '🐱'), T('/ʃ/', 2, 'chaussure', '👟'), T('/ʃ/', 3, 'chocolat', '🍫'),
  T('/s/', 1, 'sa', '👄'), T('/s/', 2, 'sac', '🎒'), T('/s/', 2, 'soleil', '☀️'), T('/s/', 3, 'salade', '🥗'),
  T('/r/', 1, 'ra', '👄'), T('/r/', 2, 'riz', '🍚'), T('/r/', 2, 'robot', '🤖'), T('/r/', 3, 'radio', '📻'),
  T('/l/', 1, 'la', '👄'), T('/l/', 2, 'lit', '🛏️'), T('/l/', 2, 'lapin', '🐰'), T('/l/', 3, 'lunettes', '👓'),
];
// 11.07 (réponse 34) : en darija, la lettre au début, au milieu, puis à la fin du mot (ortho-mots-arabe.js). « خبز » pour /k/, « طوموبيل »
// pour /t/ et « صافي » pour /s/ ne commençaient pas par ce son. Les essais déjà notés avec les anciens mots restent dans le dossier.
const banque = (lang) => (lang === 'dr' ? CIBLES_DARIJA : (lang === 'ar' ? CIBLES_ARABE : TARGETS_FR));
// Les sons que l'atelier propose dans cette langue : le dossier montre ceux-là, et ceux qui ont déjà des essais.
export const sonsTravailles = (lang) => (articulationMontree(lang) ? PHONEMES.filter((p) => banque(lang).some((t) => t.phoneme === p)) : []);
const STEPS = [[1, '① Ensemble, lentement'], [2, '② Je répète tout de suite'], [3, '③ Je répète après 3 s'], [4, '④ Je dis sans aide']];
const LEVELS = [[1, 'Syllabe'], [2, 'Mot court'], [3, 'Mot long']];
const NIVEAUX_AR = [[1, 'Syllabe'], ...PLACES.map((p) => [p.level, p.court])];
const RATINGS = [['exact', '✅ Exact', 'rate-plus'], ['approx', '〰️ Approximatif', 'rate-prompt'], ['prompt', '👉 Guidé', 'rate-prompt'], ['fail', '🌱 Pas encore', 'rate-minus']];
const SLOW_RATE = 0.65;
const DELAY_MS = 3000;
const LATENCY_MAX_MS = 6000;
const VOICE_ONSET = 0.12;
const pause = (ms, keep) => new Promise((resolve) => { keep(setTimeout(resolve, ms)); });

export function dttcWorkshop(ctx) {
  const root = h('div', { class: 'stack' });
  // En darija, un mot sans son enregistré attend son son : il n'est jamais dit par la voix du téléphone.
  const bank = () => (ctx.lang === 'dr' ? banque('dr').filter((t) => aSaVoix(t.ar)) : banque(ctx.lang));
  if (!bank().length) return h('p', { class: 'note' }, SONS_ATTENDUS);
  // Lot AL (A14-72) : on ouvre sur un son qui a des mots, et on ne montre que les sons et les niveaux de la liste.
  const s = { phoneme: bank()[0].phoneme, level: 2, step: 1, index: 0, record: false };
  // Lot AL (A03-08, A14-70) : un seul micro, et un numéro d'essai. Tout ce qui attend (voix, pause, micro) s'arrête si
  // l'essai a changé : autre mot, autre onglet, écran quitté, « Modèle » touché deux fois.
  const micro = creerMicro();
  let turn = 0; let t0 = 0; let latency = null; let byVoice = false; let tick = 0; let wait = 0;
  let notice = ''; // dit sur la carte suivante : la note est écrite, mais pas la voix
  const cleanup = () => { turn += 1; clearInterval(tick); clearTimeout(wait); stopSpeaking(); return micro.fermer(); };
  ctx.onCleanup(cleanup);
  // Au palier « sans aide », l'image 👄 ne dit pas quelle syllabe est attendue : on travaille avec des mots (A14-79), et avec une image juste.
  const proposables = () => bank().filter((t) => t.phoneme === s.phoneme && (s.step !== 4 || (t.level !== 1 && t.emoji)));
  const niveaux = ctx.lang === 'dr' || ctx.lang === 'ar' ? NIVEAUX_AR : LEVELS;
  const levelsNow = () => niveaux.filter(([v]) => proposables().some((t) => t.level === v));

  function pickers() {
    const chip = (value, text, key) => h('button', { type: 'button', class: `pill-btn${s[key] === value ? ' on' : ''}`, onclick: () => { s[key] = value; s.index = 0; draw(); } }, text);
    return h('div', { class: 'stack dttc-pickers' },
      h('div', { class: 'row wrap' }, PHONEMES.filter((p) => bank().some((t) => t.phoneme === p)).map((p) => chip(p, nomDuSon(p, ctx.lang), 'phoneme'))),
      h('div', { class: 'row wrap' }, levelsNow().map(([v, text]) => chip(v, text, 'level'))),
      h('div', { class: 'row wrap' }, STEPS.map(([v, text]) => chip(v, text, 'step'))));
  }

  function draw() {
    cleanup();
    latency = null; t0 = 0; byVoice = false;
    const levels = levelsNow().map(([v]) => v);
    if (!levels.includes(s.level)) s.level = levels.includes(2) ? 2 : levels[0];
    const items = proposables().filter((t) => t.level === s.level);
    const target = items[s.index % items.length];
    const parLangue = { dr: target.dr, ar: target.ar };
    const word = parLangue[target.lang] || target.fr; // nom gardé dans le dossier, comme avant
    const shown = target.lang === 'dr' ? darijaEcrite(target) : word;
    const place = PLACES.find((p) => p.id === target.place); // 11.07 (réponse 34) : dit à l'adulte où est la lettre
    const bar = h('span', {});
    const latencyText = h('strong', {}, '—');
    const cue = h('p', { class: 'dttc-cue' }, s.step === 4 ? 'Je montre l’image. L’enfant dit le mot sans aide.' : 'Touchez « Modèle » pour commencer.');
    const delayBar = h('div', { class: 'bubble-bar dttc-delay', hidden: s.step !== 3 }, h('span', { class: 'bubble-fill' }));
    const stopLatency = (voice) => {
      if (!t0 || latency !== null) return;
      latency = Date.now() - t0;
      // Lot AL (A14-80) : seule la voix de l'enfant donne une latence. Le toucher de l'adulte arrête le compteur, sans être mesuré.
      byVoice = voice && latency <= LATENCY_MAX_MS * 2;
      clearInterval(tick);
      latencyText.textContent = `${(latency / 1000).toFixed(1)} s`;
    };
    const startLatency = async (here) => {
      t0 = Date.now();
      cue.textContent = '🗣️ À toi !';
      clearInterval(tick);
      tick = setInterval(() => {
        const ms = Date.now() - t0;
        bar.style.width = `${Math.min(100, (100 * ms) / LATENCY_MAX_MS)}%`;
        latencyText.textContent = `${(ms / 1000).toFixed(1)} s`;
        if (ms > LATENCY_MAX_MS * 2) clearInterval(tick);
      }, 100);
      if (!s.record || !canRecord()) return;
      try { await micro.ecouter({ record: true, onLevel: (level) => { if (level > VOICE_ONSET) stopLatency(true); } }); } catch { if (here()) cue.textContent = '🗣️ À toi ! (micro refusé)'; }
    };
    const model = async () => {
      const closed = cleanup();
      const mine = turn;
      const here = () => mine === turn;
      latency = null; t0 = 0; byVoice = false; bar.style.width = '0%'; latencyText.textContent = '—';
      await closed;
      if (!here()) return;
      if (s.step === 4) {
        await speak(useArabic(ctx.lang) ? 'شنو هادا؟' : 'C’est quoi ?', { lang: useArabic(ctx.lang) ? 'ar' : 'fr' });
        if (here()) startLatency(here);
        return;
      }
      if (s.step === 1) {
        for (const n of ['3', '2', '1']) {
          cue.textContent = `👄 ${n}…`; playBeep();
          await pause(700, (id) => { wait = id; });
          if (!here()) return;
        }
        cue.textContent = '👄 Ensemble !';
        await sayWord(target, ctx.lang, SLOW_RATE);
        if (here()) startLatency(here);
        return;
      }
      await sayWord(target, ctx.lang);
      if (!here()) return;
      if (s.step === 3) {
        cue.textContent = '⏳ J’attends 3 secondes…';
        delayBar.firstChild.style.setProperty('--bubble-s', `${DELAY_MS}ms`);
        delayBar.firstChild.style.animation = 'none'; void delayBar.offsetWidth;
        delayBar.firstChild.style.animation = `bubble-drain ${DELAY_MS}ms linear forwards`;
        await pause(DELAY_MS, (id) => { wait = id; });
        if (!here()) return;
      }
      startLatency(here);
    };
    let blob = null; let recordingId = null; // gardés si la note doit être écrite une deuxième fois
    const ratings = boutonsDeNote(RATINGS.map(([id, text, cls]) => [text, id, cls]), async (result) => {
      const mine = turn;
      stopLatency(false);
      blob = sonGarde((await micro.arreter())?.blob) || blob;
      if (blob && !recordingId) {
        const id = uid('rec');
        try { await db.putRecording({ id, key: `ortho:${word}`, ts: Date.now(), kind: 'child-voice', blob }); recordingId = id; } catch {
          logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_ortho_voix_non_gardee', { module: 'modules/ex-ortho.js', sev: 'error' });
          notice = 'La voix n’a pas pu être gardée (place du téléphone ?).';
        }
      }
      if (!await noter({ protocol: 'dttc', target: word, phoneme: target.phoneme, step: s.step, result, latencyMs: byVoice ? latency : null, recordingId, spontaneous: s.step === 4, ...(target.place ? { position: target.place } : {}) }, warning)) return false;
      if (mine !== turn) return true; // écran quitté, ou autre mot choisi, pendant l'écriture
      if (result === 'exact') playClap();
      s.index += 1;
      draw();
      return true;
    });
    ratings.className = 'row rating-row';
    const warning = h('div', {}, notice && h('p', { class: 'note' }, notice));
    notice = '';
    // Lot AL (A15-23) : les voix gardées pour ce mot n'étaient montrées nulle part. L'adulte peut les réécouter et les effacer.
    const voix = ctx.parent ? voixDeLEnfant(`ortho:${word}`, { parent: true, avis: warning }) : null;
    void voix?.montrer();
    const recordToggle = canRecord() ? h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: s.record, onchange: (e) => { s.record = e.target.checked; } }),
      ...iconLabel('mic', ' Enregistrer sa voix (reste dans le téléphone)')) : null;
    root.replaceChildren(pickers(),
      h('div', { class: 'big-card dttc-card' }, h('span', { class: 'dttc-phoneme' }, nomDuSon(target.phoneme, target.lang)),
        target.emoji ? (target.dessin ? renderVisual({ emoji: target.emoji, label: target.fr }, { button: false }) : h('span', { class: 'emoji dttc-emoji' }, target.emoji)) : null,
        s.step === 4 ? null : h('span', { class: 'label dttc-word' }, shown), target.lang === 'dr' && s.step !== 4 && shown !== target.ar ? h('small', { dir: 'rtl' }, target.ar) : null),
      place ? h('p', { class: 'note dttc-place' }, place.phrase(target.letter)) : null,
      cue, delayBar,
      h('div', { class: 'row center' }, btn(s.step === 4 ? '🖼️ C’est quoi ?' : '▶ Modèle', model, 'primary'), btn('⏭ Autre mot', () => { s.index += 1; draw(); }, 'ghost')),
      h('div', { class: 'latency' }, h('span', { class: 'latency-label' }, ...iconLabel('timer', ' Latence : '), latencyText), h('div', { class: 'latency-bar' }, bar)),
      recordToggle, ratings, warning, voix?.element);
  }

  draw();
  return root;
}

// ---------- Atelier 2 : expansion syntaxique (MLU) ----------
// dr : darija en lettres latines ; ar : la même en lettres arabes ; std : arabe scolaire (enfant en arabe).
const W = (emoji, fr, dr = '', ar = '', std = '') => ({ emoji, fr, dr, ar, std });
const SENTENCES = () => {
  // Lot AL (A14-75, A14-78, A14-83) : « طفلي » sans prénom, verbe accordé avec « fille / garçon » du profil, « Mon frère ou ma sœur ».
  const boy = getChildGender() === 'boy' || (!profile.name && !childGenderKnown()); // « طفلي », « ولدي » sont masculins
  const child = profile.name || (boy ? 'طفلي' : 'بنتي'); // 11.07 (réponse 25)
  const enfant = profile.name || (boy ? 'طفلي' : 'طفلتي');
  const sibling = profile.sister || 'أخي أو أختي';
  return [
    [W('🧒', firstName(), firstName('dr'), child, enfant), W('😋', 'mange', boy ? 'kayakoul' : 'katakoul', boy ? 'كياكل' : 'كتاكل', boy ? 'يأكل' : 'تأكل'), W('🍎', 'la pomme', 'teffaha', 'التفاحة', 'التفاحة'), W('🔴', 'rouge', '7emra', 'الحمرا', 'الحمراء'), W('🏠', 'à la maison', 'f dar', 'فالدار', 'في البيت')],
    [W('👨', 'Papa', 'Baba', 'بابا', 'بابا'), W('👅', 'boit', 'kaychrab', 'كيشرب', 'يشرب'), W('🥛', 'le lait', 'l 7lib', 'الحليب', 'الحليب'), W('♨️', 'chaud', 'skhoun', 'السخون', 'الساخن'), W('🍽️', 'dans la cuisine', 'f l kouzina', 'فالكوزينة', 'في المطبخ')],
    [W('👩', 'Maman', 'Mama', 'ماما', 'ماما'), W('📖', 'lit', 'katqra', 'كتقرا', 'تقرأ'), W('📕', 'le livre', 'l ktab', 'الكتاب', 'الكتاب'), W('🔵', 'bleu', 'zreq', 'الزرق', 'الأزرق'), W('🛋️', 'dans le salon', 'f salon', 'فالصالون', 'في الصالون')],
    [W('👧', enTete(midSister()), sibling, sibling, sibling), W('🤾', 'lance', 'katlou7', 'كتلوح', profile.sister ? 'ترمي' : 'يرمي'), W('⚽', 'le ballon', 'l kora', 'الكرة', 'الكرة'), W('🟡', 'jaune', 'sefra', 'الصفرا', 'الصفراء'), W('🌳', 'au parc', 'f jerda', 'فالجردة', 'في الحديقة')],
    [W('🐱', 'Le chat', 'L mech', 'المش', 'القط'), W('👅', 'boit', 'kaychrab', 'كيشرب', 'يشرب'), W('🥛', 'le lait', 'l 7lib', 'الحليب', 'الحليب'), W('❄️', 'froid', 'bared', 'البارد', 'البارد'), W('🌿', 'dans le jardin', 'f jerda', 'فالجردة', 'في الحديقة')],
  ];
};
const LEVEL_PARTS = { 1: [2], 2: [0, 1], 3: [0, 1, 2], 4: [0, 1, 2, 3, 4] };
const LEVEL_NAMES = [[1, '① Un mot'], [2, '② Qui + fait'], [3, '③ Qui + fait + quoi'], [4, '④ Phrase longue']];

function mluWorkshop(ctx) {
  const root = h('div', { class: 'stack' });
  let level = 2;
  let current = pick(SENTENCES());
  const text = (w) => (ctx.lang === 'dr' ? darijaEcrite(w) : (ctx.lang === 'ar' && w.std) || w.fr);
  const sentenceOf = (words) => words.map(text).join(' ');
  const saySentence = (words) => (arabicOf(words[0], ctx.lang) ? speak(words.map((w) => arabicOf(w, ctx.lang)).join(' '), { lang: 'ar', rate: 0.8 }) : speak(words.map((w) => w.fr).join(' '), { rate: 0.8 }));
  ctx.onCleanup(stopSpeaking);

  function start() {
    const words = LEVEL_PARTS[level].map((i) => current[i]);
    let next = 0; let errors = 0;
    const slots = words.map((_, i) => h('div', { class: 'puzzle-slot' }, h('span', { class: 'slot-num' }, String(i + 1))));
    const after = h('div', { class: 'stack' });
    const done = async (spontaneous) => {
      if (!await noter({ protocol: 'mlu', target: sentenceOf(words), step: level, mlu: words.length, result: errors ? 'prompt' : 'exact', spontaneous }, after)) return false;
      if (after.isConnected) { current = pick(SENTENCES()); start(); }
      return true;
    };
    const cards = shuffle(words.map((w, i) => ({ w, i }))).map(({ w, i }) => {
      const card = h('button', { type: 'button', class: 'choice toilet-card' }, h('span', { class: 'emoji' }, w.emoji), h('span', { class: 'label' }, text(w)));
      card.onclick = () => {
        if (i !== next) { errors += 1; shake(card); return; }
        slots[i].replaceChildren(h('span', { class: 'emoji' }, w.emoji), h('span', { class: 'label' }, text(w)));
        slots[i].classList.add('filled'); card.remove(); next += 1;
        if (next < words.length) { sayWord(w, ctx.lang); return; }
        saySentence(words); playClap();
        after.replaceChildren(h('p', { class: 'model-word small' }, sentenceOf(words)), btn('🔊 Réécouter la phrase', () => saySentence(words), 'ghost'),
          boutonsDeNote([['🗣️ A dit la phrase sans aide', true, 'rate-plus'], ['👂 A répété ou écouté', false, 'rate-prompt']], done));
      };
      return card;
    });
    root.replaceChildren(
      h('div', { class: 'row wrap' }, LEVEL_NAMES.map(([v, name]) => h('button', { type: 'button', class: `pill-btn${level === v ? ' on' : ''}`, onclick: () => { level = v; start(); } }, name))),
      h('p', { class: 'ask' }, 'Construis la phrase dans l’ordre', btn('🔊', () => saySentence(words), 'ghost tiny')),
      h('div', { class: 'puzzle-slots', style: { '--cols': Math.min(words.length, 3) } }, slots), h('div', { class: 'puzzle-tray' }, cards), after);
  }
  start();
  return root;
}

// ---------- Atelier 3 : pragmatique sociale ----------
export const FUNCTIONS = [
  { id: 'mand', emoji: '🤝', label: 'Demander de l’aide' }, { id: 'tact', emoji: '👉', label: 'Commenter / partager' },
  { id: 'refusal', emoji: '🙅', label: 'Refuser calmement' }, { id: 'question', emoji: '❓', label: 'Poser une question' },
  { id: 'repair', emoji: '🔁', label: 'Réparer un malentendu' },
];
const C = (emoji, fr, ar = '') => ({ emoji, fr, ar });
const SCENARIOS = () => [
  { id: 'bulles', fn: 'mand', scene: '🫧', text: 'Le pot de bulles est fermé. Je n’arrive pas à l’ouvrir.', ok: C('🤝', 'Aide-moi, s’il te plaît', 'عاوني عافاك'), no: [C('😭', 'Je crie'), C('🚶', 'Je pars')] },
  { id: 'doudou', fn: 'mand', scene: '🧸', text: 'Mon doudou est trop haut sur l’étagère.', ok: C('🤝', 'Aide-moi', 'عاوني'), no: [C('🧗', 'Je grimpe sur l’étagère'), C('😭', 'Je pleure')] },
  { id: 'avion', fn: 'tact', scene: '✈️', text: 'Un avion passe dans le ciel !', ok: C('👉', 'Regarde, un avion !', 'كنشوف طيارة'), no: [C('🙈', 'Je ne dis rien'), C('🖐️', 'Au revoir')] },
  { id: 'chat', fn: 'tact', scene: '🐱', text: 'Un petit chat entre dans le jardin.', ok: C('👉', 'Regarde, un chat !', 'كنشوف مش'), no: [C('🙈', 'Je ne dis rien'), C('🙏', 'Merci')] },
  { id: 'brocoli', fn: 'refusal', scene: '🥦', text: 'On me donne des brocolis. Je n’en veux pas.', ok: C('🙅', 'Non merci', 'لا شكرا'), no: [C('🤬', 'Je jette l’assiette'), C('😭', 'Je crie')] },
  { id: 'tablette', fn: 'refusal', scene: '📱', text: `${enTete(midSister())} veut ma tablette. Je n’ai pas fini.`, ok: C('⏳', 'Attends, s’il te plaît', 'تسنى عافاك'), no: [C('👊', 'Je tape'), C('😭', 'Je crie')] },
  { id: 'cadeau', fn: 'question', scene: '🎁', text: 'Papa cache quelque chose dans son dos.', ok: C('❓', 'C’est quoi ?', 'شنو هادا؟'), no: [C('🙏', 'Merci'), C('🖐️', 'Au revoir')] },
  { id: 'chaussures', fn: 'question', scene: '👟', text: 'Je ne trouve pas mes chaussures.', ok: C('🔍', 'Où sont mes chaussures ?', 'فين صباطي؟'), no: [C('😭', 'Je pleure'), C('🙈', 'Je ne dis rien')] },
  { id: 'eau', fn: 'repair', scene: '🤷', text: 'Je demande de l’eau. Maman ne comprend pas et me donne du pain.', ok: C('🔁', 'Non, je veux de l’eau', 'لا، بغيت الما'), no: [C('😡', 'Je me fâche'), C('🤐', 'J’abandonne')] },
  { id: 'quoi', fn: 'repair', scene: '🙉', text: 'Je dis « ballon ». Papa dit : « Quoi ? Je n’ai pas entendu. »', ok: C('🔁', 'Je redis plus fort : ballon !', 'كرة'), no: [C('🤐', 'Je me tais'), C('😡', 'Je me fâche')] },
];

function pragmaticWorkshop(ctx) {
  const root = h('div', { class: 'stack' });
  let queue = [];
  ctx.onCleanup(stopSpeaking);
  function round() {
    if (!queue.length) queue = shuffle(SCENARIOS());
    const sc = queue.shift();
    const fn = FUNCTIONS.find((f) => f.id === sc.fn);
    const after = h('div', { class: 'stack' });
    const question = `${sc.text} Qu’est-ce que je fais ?`;
    const okSaid = useArabic(ctx.lang) && sc.ok.ar ? [sc.ok.ar, { lang: 'ar' }] : [sc.ok.fr, {}];
    const note = async ([spontaneous, result]) => {
      if (!await noter({ protocol: 'pragmatic', target: sc.id, fn: sc.fn, spontaneous, result }, after)) return false;
      if (after.isConnected) round();
      return true;
    };
    const choices = [{ ...sc.ok, correct: true }, ...sc.no.map((c) => ({ ...c, correct: false }))];
    speak(question);
    root.replaceChildren(
      h('p', { class: 'chip-fn' }, `${fn.emoji} ${fn.label}`),
      h('div', { class: 'big-card' }, h('span', { class: 'emoji dttc-emoji' }, sc.scene), h('span', { class: 'label' }, sc.text)),
      h('p', { class: 'ask' }, 'Qu’est-ce que je fais ?', btn('🔊', () => speak(question), 'ghost tiny')),
      choiceBoard({ cols: 3, praise: 'Bravo !', assessment: true,
        choices: choices.map((c) => ({ correct: c.correct, targetId: c.fr, label: c.fr, render: () => h('span', { class: 'emoji' }, c.emoji) })),
        onAnswer: (first) => {
          direBientot(...okSaid, 900);
          after.replaceChildren(h('p', { class: 'note' }, 'Pour l’adulte : et dans la vraie vie, en ce moment ?'),
            boutonsDeNote([['🗣️ Le fait sans aide', [true, first ? 'exact' : 'approx'], 'rate-plus'],
              ['👉 Avec aide', [false, 'prompt'], 'rate-prompt'], ['🌱 Pas encore', [false, 'fail'], 'rate-minus']], note));
        } }),
      after);
  }
  round();
  return root;
}

// ---------- Atelier 4 : paires minimales et intonation ----------
const PAIRS = [
  ['p/b', ['pain', '🍞'], ['bain', '🛁']], ['ʃ/ʒ', ['chou', '🥬'], ['joue', '😊']], ['p/b', ['pull', '🧥'], ['bulle', '🫧']],
  ['p/b', ['pont', '🌉'], ['bon', '😋']], ['k/g', ['cou', '🦒'], ['goût', '👅']], ['p/b', ['poisson', '🐟'], ['boisson', '🥤']],
  ['t/d', ['thé', '🍵'], ['dé', '🎲']], ['f/v', ['fil', '🧵'], ['ville', '🏙️']], ['s/z', ['coussin', '🛋️'], ['cousin', '👦']],
];
// 11.07 (réponse 35, « Il ne se ressemble pas ») : traduites, ces paires ne se ressemblaient plus (خبز / حمام). En darija et en arabe, de vraies
// paires : تين / طين, سيف / صيف, كلب / قلب. En darija, seulement celles dont les deux mots ont un son enregistré.
const enArabe = (lang) => lang === 'dr' || lang === 'ar';
const aUnSonDarija = ([mot]) => !SONS_A_REFAIRE.has(mot) && Boolean(defaultVoiceUrl({ ar: mot }, 'dr'));
const pairesDe = (lang) => (!enArabe(lang) ? PAIRS : PAIRES_AR.filter(([, a, b]) => lang === 'ar' || (aUnSonDarija(a) && aUnSonDarija(b))));
// Le mot montré : en darija, dans l'écriture choisie par le parent. Le mot dit reste word[0].
const motMontre = (word, lang) => (lang === 'dr' && getDarijaScript() === 'latin' ? word[2] : word[0]);
// L'image : l'emoji, ou le dessin libre du mot quand aucun emoji ne va (la figue). Deux emojis côte à côte sont plus petits.
function imageDuMot([, emoji, , dessin]) {
  const signe = () => h('span', { class: `emoji dttc-emoji${emoji.match(/\p{Extended_Pictographic}/gu).length > 1 ? ' dttc-duo' : ''}` }, emoji);
  if (!dessin) return signe();
  const img = h('img', { src: `./assets/mulberry/${dessin}`, alt: '', class: 'visual-picto', draggable: 'false' });
  const boite = h('span', { class: 'visual' }, img);
  img.onerror = () => boite.replaceWith(signe());
  return boite;
}
const TONES = [
  { id: 'question', emoji: '❓', label: 'Une question', text: 'Tu viens au parc ?', pitch: 1.15, rate: 0.85 },
  { id: 'affirmation', emoji: '⏺️', label: 'Une phrase calme', text: 'Tu viens au parc.', pitch: 0.85, rate: 0.8 },
  { id: 'joie', emoji: '😄', label: 'La joie', text: 'Youpi ! Tu viens au parc !', pitch: 1.6, rate: 1.05 },
];
const TONE_DELAY_MS = 160;
let toneTurn = 0;
const stopTone = () => { toneTurn += 1; stopSpeaking(); };
const tonesAvailable = () => 'speechSynthesis' in window || nativeTtsAvailable();
// speak() ne règle pas la hauteur de la voix : pour l'intonation on parle directement au téléphone.
function sayTone(tone) {
  stopTone();
  const mine = toneTurn;
  const said = arabicText(tone.text); // Lot AF : pas de phrase française pour un enfant en darija ou en arabe
  const tts = said === tone.text ? 'fr-FR' : 'ar-MA';
  // Lot AL (A14-81) : dans l'application Android, la page n'a pas de voix ; c'est le téléphone qui parle.
  if (!('speechSynthesis' in window)) { nativeSpeak(said, { lang: tts.slice(0, 2), tts, rate: tone.rate, pitch: tone.pitch }); return; }
  const utterance = new SpeechSynthesisUtterance(said);
  utterance.lang = tts; utterance.pitch = tone.pitch; utterance.rate = tone.rate;
  setTimeout(() => { if (mine === toneTurn) window.speechSynthesis.speak(utterance); }, TONE_DELAY_MS); // rien si l'écran est quitté entre-temps
}

function phonoWorkshop(ctx) {
  const root = h('div', { class: 'stack' });
  let mode = 'pairs';
  ctx.onCleanup(stopTone);
  const tab = (id, text) => h('button', { type: 'button', class: `pill-btn${mode === id ? ' on' : ''}`, onclick: () => { mode = id; round(); } }, text);
  const tabs = () => h('div', { class: 'row wrap' }, tab('pairs', '👂 Deux mots qui se ressemblent'), tab('tone', '🎵 La mélodie de la voix'));
  function toneRound(after, nextBtn) {
    if (!tonesAvailable()) { root.replaceChildren(tabs(), h('p', { class: 'note' }, 'La voix de ce téléphone ne permet pas ce jeu.')); return; }
    const tone = pick(TONES);
    sayTone(tone);
    root.replaceChildren(tabs(), h('p', { class: 'ask' }, 'Écoute. C’est…', btn('🔊 Réécouter', () => sayTone(tone), 'ghost tiny')),
      choiceBoard({ cols: 3, praise: 'Bravo !', assessment: true, targetId: tone.id, choices: TONES.map((t) => ({ correct: t === tone, targetId: t.id, label: t.label, render: () => h('span', { class: 'emoji' }, t.emoji) })),
        onAnswer: (first) => { nextBtn(); noter({ protocol: 'phono', target: tone.id, phoneme: 'prosodie', result: first ? 'exact' : 'fail' }, after); } }), after);
  }
  // En darija, la liste des sons doit être arrivée pour savoir quelles paires montrer.
  let sonsLus = ctx.lang !== 'dr'; let ferme = false;
  ctx.onCleanup(() => { ferme = true; });
  if (!sonsLus) loadDefaultVoices().then(() => { sonsLus = true; if (!ferme && mode === 'pairs') round(); });
  function round() {
    const after = h('div', { class: 'row center' });
    const nextBtn = () => after.replaceChildren(autoNext(round));
    stopTone();
    if (mode === 'tone') { toneRound(after, nextBtn); return; }
    const paires = sonsLus ? pairesDe(ctx.lang) : [];
    if (!paires.length) { root.replaceChildren(tabs(), sonsLus ? h('p', { class: 'note' }, SONS_ATTENDUS) : h('span')); return; }
    const [contrast, a, b] = pick(paires);
    const [word, other] = Math.random() < 0.5 ? [a, b] : [b, a];
    const dire = () => speak(word[0], { rate: 0.75, ...(enArabe(ctx.lang) ? { lang: 'ar' } : {}) });
    dire();
    root.replaceChildren(tabs(), h('p', { class: 'ask' }, 'Écoute bien. Montre l’image du mot.', btn('🔊 Réécouter', dire, 'ghost tiny')),
      choiceBoard({ cols: 2, praise: 'Bravo !', assessment: true, localizeWords: false, targetId: word[0], targetWord: word[0], choices: [word, other].map((w) => ({ correct: w === word, targetId: w[0], label: motMontre(w, ctx.lang), render: () => imageDuMot(w) })),
        onAnswer: (first) => { nextBtn(); noter({ protocol: 'phono', target: word[0], phoneme: contrast, result: first ? 'exact' : 'fail' }, after); } }), after);
  }
  round();
  return root;
}

// ---------- Écran ----------
// ctx : { lang, onCleanup(fn) }
export function orthoScreen(ctx) {
  const c = { lang: 'fr', onCleanup() {}, ...ctx };
  // 11.07 (réponse 33) : en arabe classique, Articulation attend l'avis d'une orthophoniste (l'interrupteur est dans ortho-mots-arabe.js).
  const articulation = articulationMontree(c.lang);
  return h('div', { class: 'stack ortho' },
    h('p', { class: 'note' }, articulation ? 'Six ateliers d’orthophonie. L’adulte note chaque essai. Les voix enregistrées restent dans le téléphone.'
      : 'Cinq ateliers d’orthophonie. L’adulte note chaque essai. Les voix enregistrées restent dans le téléphone.'),
    // Lot AL (A21-06) : chaque onglet ferme son micro, sa caméra et sa voix quand on passe à un autre.
    modeTabs([['🎈 Parcours', orthoPathWorkshop], ['🎭 Masque', voiceMaskWorkshop], ...(articulation ? [['🗣️ Articulation', dttcWorkshop]] : []), ['🧱 Phrases', mluWorkshop], ['🤝 Situations', pragmaticWorkshop], ['👂 Sons', phonoWorkshop]], 0, c));
}
