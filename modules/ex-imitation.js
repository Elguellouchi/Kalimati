// ex-imitation.js — Sections D et E : imitation motrice (miroir, gestes fins, chansons) et vocale (écho, phrases, atelier /t/ /d/ /k/).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, speech.js, media.js, capteurs.js, aba.js, widgets.js, nour.js, visuals.js, cadenas-referme.js…
// API exportée : EXERCISES.
// État partagé : aucun.
// Journal erreurs : caméra ou micro refusé, voix non gardée ou non effacée, essai non enregistré.
// Tests : tools/test-lot-al-a15.mjs, tools/test-partie-2-b2.mjs (E.3) et les e2e généraux.
// Sections D et E : imitation motrice (miroir, gestes fins, chansons) et vocale (écho, phrases, atelier /t/ /d/ /k/).
// La caméra du miroir n'enregistre rien. Les voix de l'enfant restent dans le téléphone et ne sont jamais exportées.
import * as db from '../db.js';
import { h, btn, mirrorArrows, sample, sleep, uid } from './util.js';
import { speak, playBlob, stopSpeaking, recognizeSpeech, canRecognizeSpeech, SPEECH_CLOUD_NOTE, COUPE } from '../speech.js';
import { canRecord, playClap } from '../media.js';
import { creerMicro, creerCamera, sonGarde } from './capteurs.js';
import { deuxTouchers } from './deux-touchers.js';
import { recordTrial, ratingPanel } from './aba.js';
import { rateFromOutcome } from './auto-rating.js';
import { bigCard, videoModel, modeTabs } from './widgets.js';
import { voixDeLEnfant } from './widgets-jeux.js';
import { nour, setBubbleLevel } from './nour.js';
import { renderVisual } from './visuals.js';
import { GESTURE_SEQUENCE, FINE_GESTURES, SONGS, ECHO_WORDS, ECHO_PHRASES, PHONEMES } from './content.js';
import { tx, getActiveLang } from './section-i18n.js';
import { arabicText, syllabeEcran } from './ecran-arabe.js';
import { syllabeDite } from './catalog.js'; // 11.07 (réponse 38)
import { inArabic, pickContent, ECHO_WORDS_AR, SONGS_AR, PHONEME_WORDS_AR } from './contenu-arabe.js'; // Lot AE
import { chansonsDarija } from './darija-des-jeux.js';
import { adulteLa } from './ecrans-adulte.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// v10.74 (lot design D) : les consignes suivent la langue de l'enfant.
const L = (key, vars) => tx(key, getActiveLang(), vars);

const noteErreur = (code, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/ex-imitation.js', sev });
const ESSAI_PERDU = 'L’essai n’a pas pu être noté. On réessaie.';

// Lot AL (A03-07, A15-21) : une suite lue à voix haute (gestes, chanson, syllabes, phrase). Une seule à la fois ; elle s'arrête
// quand l'écran se ferme, quand on la relance ou quand son contenu change. `encore()` est relu après chaque attente.
function creerLecture(ctx) {
  let tour = 0;
  const arreter = () => { tour += 1; stopSpeaking(); };
  ctx?.onCleanup?.(arreter);
  return { arreter, commencer: () => { arreter(); const moi = tour; return () => moi === tour; } };
}
const allumer = (cells, i) => cells.forEach((c, j) => c.classList.toggle('lit', j === i));

const itemSelect = (items, label, onPick) => h('select', { 'aria-label': label, onchange: (e) => onPick(items.find((i) => i.id === e.target.value)) },
  items.map((i) => h('option', { value: i.id }, i.fr || i.label || i.id)));

// D.1 : Studio Miroir.
function d1(ctx) {
  let seq = sample(GESTURE_SEQUENCE, 3);
  let length = 3;
  const lecture = creerLecture(ctx);
  const strip = h('div', { class: 'gesture-strip' });
  const draw = () => strip.replaceChildren(...seq.slice(0, length).map((g, i) => h('div', { class: 'gesture', dataset: { i } }, h('span', { class: 'step-num' }, String(i + 1)), renderVisual({ emoji: g.emoji, fr: g.fr }), h('span', { class: 'label' }, g.fr))));
  const show = async () => {
    const encore = lecture.commencer();
    const cells = [...strip.children];
    const gestes = seq.slice(0, length);
    for (let i = 0; i < gestes.length; i += 1) {
      allumer(cells, i);
      if (await speak(gestes[i].fr) === COUPE || !encore()) break;
      await sleep(700);
      if (!encore()) break;
    }
    allumer(cells, -1);
  };
  const changer = () => { lecture.arreter(); draw(); };
  const video = h('video', { class: 'mirror', autoplay: true, playsinline: true, muted: true });
  // 02/01/2027 (partie 2) : cette phrase est pour l'adulte. Cadenas fermé, le cadre ne se voit qu'une fois le miroir allumé (style.css, .ferme).
  const ferme = () => h('p', { class: 'note rating-adult' }, L('exMirrorNote'));
  const camBox = h('div', { class: 'mirror-box ferme' }, ferme());
  const montrer = (contenu, estFerme = false) => { camBox.replaceChildren(contenu); camBox.classList.toggle('ferme', estFerme); };
  // Lot AL (A15-08) : une seule caméra, refermée même si l'enfant sort pendant que le téléphone la demande.
  const camera = creerCamera();
  const startCam = async () => {
    try {
      const flux = await camera.ouvrir({ video: { facingMode: 'user' }, audio: false });
      if (!flux) return;
      video.srcObject = flux;
      montrer(video);
    } catch {
      noteErreur('caught_miroir_gestes_camera_refusee');
      montrer(h('p', { class: 'note' }, L('cameraDenied')));
    }
  };
  // === [DEBUT MODIF v10.5 : 4.77 · C13 — Arrêt propre de la caméra à la fermeture ou mise en arrière-plan] ===
  // Lot AL (A15-09) : au retour, pas d'image figée : le texte de départ, et « Activer le miroir » marche.
  const stopCam = () => {
    camera.fermer();
    if (!video.srcObject) return;
    video.srcObject = null;
    montrer(ferme(), true);
  };
  const onVis = () => { if (document.visibilityState === 'hidden') stopCam(); };
  document.addEventListener('visibilitychange', onVis);
  ctx.onCleanup(() => { document.removeEventListener('visibilitychange', onVis); stopCam(); });
  // === [FIN MODIF v10.5 : 4.77 · C13] ===
  const lengthSelect = h('select', { onchange: (e) => { length = Number(e.target.value); changer(); } }, h('option', { value: 3 }, L('exThreeGestures')), h('option', { value: 2 }, L('exTwoGestures')));
  draw();
  return h('div', { class: 'stack' },
    h('div', { class: 'mirror-studio' }, h('div', { class: 'stack' }, strip, h('div', { class: 'row center' }, btn(L('exShowSequence'), show, 'primary'), btn('🔀', () => { seq = sample(GESTURE_SEQUENCE, 3); changer(); }, 'ghost'), lengthSelect)),
      h('div', { class: 'stack' }, camBox, btn('📷 Activer le miroir', startCam, 'ghost'))),
    ratingPanel('D.1', { item: () => seq.slice(0, length).map((g) => g.id).join('>'), labels: { plus: 'Séquence complète ✅' } }));
}

// D.2 : gestes fins, vidéo modèle avec ralenti.
function d2(ctx) {
  let current = FINE_GESTURES[0];
  const stage = h('div');
  const draw = () => stage.replaceChildren(bigCard(current.emoji, current.fr), videoModel(`fine:${current.id}`, current.alt || current.emoji, { canEdit: true }));
  draw();
  return h('div', { class: 'stack' },
    itemSelect(FINE_GESTURES, 'Geste', (g) => { current = g; draw(); speak(g.fr); }),
    stage,
    ratingPanel('D.2', { item: () => current.id }));
}

// D.3 : chansons à gestes, un geste en grand à chaque ligne.
function d3(ctx) {
  const songs = chansonsDarija(pickContent(SONGS, SONGS_AR)); // 11.19 : en vraie darija quand toute la chanson a ses sons
  let song = songs[0];
  const lecture = creerLecture(ctx);
  const stage = h('div', { class: 'song-stage' }, nour({ pose: 'sit', size: 90 }));
  let slow = false;
  const play = async () => {
    const encore = lecture.commencer();
    for (const [emoji, text] of song.lines) {
      stage.replaceChildren(bigCard(emoji, text, 'song-line'));
      if (await speak(text, { rate: slow ? 0.6 : 0.85 }) === COUPE || !encore()) return;
      await sleep(slow ? 1600 : 900);
      if (!encore()) return;
    }
    stage.replaceChildren(nour({ pose: 'wave', size: 90, says: 'Bravo !' }));
  };
  const slowBtn = btn('🐢 Plus lent', () => { slow = !slow; slowBtn.classList.toggle('active', slow); }, 'ghost');
  return h('div', { class: 'stack' },
    h('div', { class: 'row center' }, itemSelect(songs, 'Chanson', (s) => { song = s; lecture.arreter(); }), btn('▶ Chanter', play, 'primary'), slowBtn),
    stage,
    ratingPanel('D.3', { item: () => song.id, labels: { plus: 'A imité les gestes ✅' } }));
}

// E.1 : Écho-Studio bisyllabique ; la loutre souffle des bulles quand l'enfant vocalise.
function e1(ctx) {
  const words = pickContent(ECHO_WORDS, ECHO_WORDS_AR);
  let word = words[0];
  const micro = creerMicro();
  const lecture = creerLecture(ctx);
  let limite = 0; // Lot AL (A15-19) : 5 secondes par écoute ; celle d'avant ne coupe plus la suivante
  let lastVoice = null;
  const status = h('p', { class: 'note', role: 'status' }); // Lot AE : sans lui, un micro refusé ne disait rien
  const pills = h('div', { class: 'syllables' });
  const otter = nour({ pose: 'bubbles', size: 110 });
  setBubbleLevel(otter, 0);
  const yourTurn = L('exYourTurn');
  const stopLabel = L('exStop');
  const micBtn = btn(yourTurn, () => toggleMic(), 'primary');
  const replay = btn('▶ Réécouter', () => { if (lastVoice) playBlob(lastVoice); }, 'ghost');
  replay.disabled = true;
  const draw = () => pills.replaceChildren(renderVisual({ emoji: word.emoji, fr: word.fr }), ...word.syllables.map((s) => h('span', { class: 'pill', translate: 'no' }, syllabeEcran(s))));
  const dire = async () => {
    const encore = lecture.commencer();
    const { syllables, fr } = word;
    const cells = [...pills.querySelectorAll('.pill')];
    for (let i = 0; i < syllables.length; i += 1) {
      allumer(cells, i);
      if (await speak(syllabeDite(syllables, i), { rate: 0.7, cle: String(i) }) === COUPE || !encore()) { allumer(cells, -1); return; }
      await sleep(250);
      if (!encore()) { allumer(cells, -1); return; }
    }
    cells.forEach((c) => c.classList.add('lit'));
    await speak(fr);
    allumer(cells, -1);
  };
  // Lot AL (A21-16) : le modèle ne parle jamais dans le micro de l'enfant, ni pendant une écoute.
  const model = () => { finirEcoute(); return dire(); };
  async function finirEcoute() {
    clearTimeout(limite);
    if (!micro.ouvert) return;
    const result = await micro.arreter();
    micBtn.textContent = yourTurn; setBubbleLevel(otter, 0);
    const son = sonGarde(result?.blob);
    if (son) { lastVoice = son; replay.disabled = false; } else status.textContent = 'Rien entendu : recommencez';
  }
  // Lot AL (A15-18, A15-19) : deux touchers n'ouvrent qu'un micro, et la sortie le ferme même pendant la demande.
  async function toggleMic() {
    if (micro.ouvert) { finirEcoute(); return; }
    if (micro.occupe) return;
    if (!canRecord()) { status.textContent = 'Ce téléphone ne permet pas d’utiliser le micro ici.'; return; }
    lecture.arreter();
    try {
      if (!await micro.ecouter({ record: true, onLevel: (level) => setBubbleLevel(otter, level) })) return;
      micBtn.textContent = stopLabel;
      status.textContent = '';
      clearTimeout(limite);
      limite = setTimeout(finirEcoute, 5000);
    } catch {
      noteErreur('caught_echo_micro_refuse');
      status.textContent = 'Le micro est refusé. Autorisez-le dans les réglages du téléphone.';
    }
  }
  ctx.onCleanup(() => { clearTimeout(limite); micro.fermer(); });
  draw();
  const root = h('div', { class: 'stack' },
    itemSelect(words, 'Mot', (w) => { word = w; lecture.arreter(); draw(); }),
    pills,
    h('div', { class: 'row center' }, btn(L('exListenModel'), model, 'primary'), micBtn, replay,
      canRecognizeSpeech() ? btn('✨ Reconnaissance auto', async (ev) => {
        const b = ev.target;
        const mot = word; // Lot AL (A15-24) : la réussite est celle du mot demandé, pas du mot choisi entre-temps
        finirEcoute();
        lecture.arreter();
        b.disabled = true;
        const r = await recognizeSpeech({ expected: mot.fr, lang: 'fr' });
        b.disabled = false;
        if (!r.match || mot !== word || !root.isConnected) return;
        playClap(); speak(mot.fr); speak('Bravo !');
        rateFromOutcome('E.1', { erred: false, helped: false }, { item: mot.id, meta: { autoSpeech: r.transcript, micro: true } })
          .catch(() => { noteErreur('caught_echo_essai_non_ecrit', 'error'); status.textContent = ESSAI_PERDU; });
      }, 'ghost tiny') : null),
    canRecognizeSpeech() ? h('p', { class: 'note rating-adult' }, SPEECH_CLOUD_NOTE) : null,
    status, otter,
    ratingPanel('E.1', { item: () => word.id, withPrompts: false, labels: { plus: 'Intelligible ✅', prompt: 'Approximatif 👉', minus: 'Pas encore 🌱' } }));
  return root;
}

// Lot AL (A15-20) : « C'est fini », « J'ai mal au genou » ne se découpent pas pareil en arabe : traduits mot à mot, « C'est » et
// « au » restaient en français, sans voix, et « aller » devenait « مشا » (il est allé). La phrase est coupée dans la langue de
// l'enfant, avec des mots déjà enregistrés en darija.
const PHRASES_ARABES = {
  dr: {
    fini: [['✋', 'صافي']], mal: [['🤕', 'كيضرني'], ['🦵', 'ركبة']],
    dehors: [['🙋', 'بغيت'], ['➡️', 'نمشي'], ['🌳', 'برا']], toilettes: [['🙋', 'بغيت'], ['🚽', 'نمشي للطواليط']],
  },
  ar: {
    fini: [['✋', 'انتهى']], mal: [['🤕', 'أشعر بألم'], ['🦵', 'في الركبة']],
    dehors: [['🙋', 'أريد'], ['➡️', 'الذهاب'], ['🌳', 'إلى الخارج']],
  },
};
const motsDeLaPhrase = (p) => (inArabic() && PHRASES_ARABES[getActiveLang()]?.[p.id]) || p.words;

// E.2 : phrases de 2-3 mots, cartes éclairées l'une après l'autre.
function e2(ctx) {
  let phrase = ECHO_PHRASES[0];
  const lecture = creerLecture(ctx);
  const row = h('div', { class: 'phrase-row' });
  const draw = () => row.replaceChildren(...motsDeLaPhrase(phrase).map(([emoji, text]) => bigCard(mirrorArrows(emoji), text, 'phrase-card')));
  const play = async () => {
    const encore = lecture.commencer();
    const mots = motsDeLaPhrase(phrase);
    const cards = [...row.children];
    for (let i = 0; i < mots.length; i += 1) {
      allumer(cards, i);
      if (await speak(mots[i][1]) === COUPE || !encore()) break;
    }
    allumer(cards, -1);
  };
  draw();
  const options = ECHO_PHRASES.map((p) => ({ id: p.id, fr: motsDeLaPhrase(p).map((w) => arabicText(w[1])).join(' ') }));
  return h('div', { class: 'stack' },
    itemSelect(options, 'Phrase', (p) => { phrase = ECHO_PHRASES.find((x) => x.id === p.id); lecture.arreter(); draw(); }),
    row, btn(L('exListenPhrase'), play, 'primary'),
    ratingPanel('E.2', { item: () => phrase.id, labels: { plus: 'Phrase reproduite ✅' } }));
}

// E.3 : atelier phonémique, enregistrements horodatés + grille orthophonique.
// Partie 2 : l'enfant écoute et s'enregistre (sa voix est gardée, aucune note). La grille et la relecture de l'orthophoniste s'ouvrent avec le cadenas.
// Lot AL (A15-16) : un seul micro pour l'onglet ; la voix en cours est gardée quand on change de son ou qu'on quitte l'écran.
function phonemeTab(phoneme, ctx) {
  const list = h('div', { class: 'stack' });
  const avis = h('p', { class: 'note', role: 'status' });
  const avisAdulte = h('p', { class: 'note rating-adult', role: 'status' }); // une note refusée par la mémoire : pas devant l'enfant
  const micro = creerMicro();
  let enCours = null; // { key, bouton, montrer } du mot enregistré en ce moment
  const garder = async (son) => {
    const mot = enCours;
    enCours = null;
    if (!mot) return;
    mot.bouton.textContent = '🎙️'; mot.bouton.classList.remove('recording');
    const blob = sonGarde(await son);
    if (!blob) { avis.textContent = 'Rien entendu : recommencez'; return; } // A15-17 : un son vide n'est pas une voix
    try {
      await db.putRecording({ id: uid('rec'), key: mot.key, ts: Date.now(), kind: 'child-voice', blob });
      avis.textContent = '';
    } catch {
      noteErreur('caught_voix_enfant_non_gardee', 'error');
      avis.textContent = 'La voix n’a pas pu être gardée (place du téléphone ?).';
    }
    mot.montrer();
  };
  ctx?.onCleanup?.(() => garder(micro.fermer()));
  const noterEssai = async (result, options) => {
    if (!adulteLa()) return false;
    try { await recordTrial('E.3', result, options); avisAdulte.textContent = ''; return true; } catch {
      noteErreur('caught_phoneme_essai_non_ecrit', 'error');
      avisAdulte.textContent = ESSAI_PERDU;
      return false;
    }
  };
  const wordRow = (word) => {
    const key = `e3:${phoneme.id}:${word}`;
    const recs = voixDeLEnfant(key, { parent: true, avis: avisAdulte }); // Lot AL (A15-23) : réécouter ; effacer, cadenas ouvert seulement (rating-adult)
    const rec = btn('🎙️', async () => {
      if (enCours) {
        const memeMot = enCours.key === key;
        await garder(micro.arreter());
        if (memeMot) return;
      }
      stopSpeaking();
      try {
        if (!await micro.enregistrer()) return;
        enCours = { key, bouton: rec, montrer: recs.montrer };
        rec.textContent = '⏹'; rec.classList.add('recording'); // 11.19 : le bouton qui arrête se voit
        avis.textContent = '';
      } catch {
        noteErreur('caught_phoneme_micro_refuse');
        rec.textContent = '⚠️ Micro refusé';
      }
    }, 'ghost');
    const grade = (result, label) => btn(label, async (e) => {
      const b = e.target;
      if (!await noterEssai(result, { item: `${phoneme.id}:${word}` })) return;
      b.classList.add('active'); setTimeout(() => b.classList.remove('active'), 800);
    }, 'ghost tiny rating-adult');
    void recs.montrer();
    return h('div', { class: 'phon-word' },
      h('strong', {}, word), btn('🔊', () => speak(word, { rate: 0.7 }), 'ghost'), rec,
      grade('plus', 'Net'), grade('prompt', 'Approximatif'), grade('minus', 'Substitué / omis'), recs.element);
  };
  const VALIDER = '✅ Progrès relu par l’orthophoniste';
  const garde = deuxTouchers();
  ctx?.onCleanup?.(garde.annuler);
  const validate = btn(VALIDER, async () => {
    if (!adulteLa()) return;
    if (!garde.confirme({ montrer: () => { validate.textContent = 'Confirmer la validation orthophoniste ?'; }, cacher: () => { validate.textContent = VALIDER; } })) return;
    validate.disabled = true; // une seule validation, même touchée deux fois
    if (await noterEssai('plus', { item: 'validation', meta: { validated: true, phoneme: phoneme.id } })) validate.textContent = 'Validation enregistrée ✅';
    else validate.disabled = false;
  }, 'ghost rating-adult');
  list.append(
    h('div', { class: 'phon-cue' }, renderVisual({ emoji: phoneme.emoji, vkey: `phoneme:${phoneme.id}`, label: `bouche son ${phoneme.id}` }), h('p', {}, phoneme.cue)),
    ...(inArabic() ? PHONEME_WORDS_AR[phoneme.id] || phoneme.words : phoneme.words).map(wordRow),
    avis, avisAdulte, validate);
  return list;
}

const e3 = (ctx) => modeTabs(PHONEMES.map((p) => [p.label, (own) => phonemeTab(p, own)]), 0, ctx);

export const EXERCISES = { 'D.1': d1, 'D.2': d2, 'D.3': d3, 'E.1': e1, 'E.2': e2, 'E.3': e3 };
