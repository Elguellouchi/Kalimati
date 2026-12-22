// ex-emotions.js — Ce studio complète le PEI (qui n'a pas d'objectif « émotions ») : il ne note aucun essai.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, speech.js, media.js, aba.js, widgets.js, ex-visual.js, visuals.js, content.js…
// API exportée : emotionWord, emotionStudio, photoGallery.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : couvert par les e2e généraux.
// 😊 Émotions & famille : studio des émotions en 3 modes et écran « nos vraies photos ».
// Ce studio complète le PEI (qui n'a pas d'objectif « émotions ») : il ne note aucun essai.
import { h, btn, pick, sample } from './util.js';
import { speak } from '../speech.js';
import { captureVideoFrame, playClap } from '../media.js';
import { firstName, sisterName, people, midName, ofName, midSister } from './aba.js';
import { choiceBoard, bigCard, praise, autoNext } from './widgets.js';
import { trialLoop } from './ex-visual.js';
import { EMOTIONS, B1_OBJECTS, renderVisual, setVisual, clearVisual, hasPhoto, openPhotoPickerModal, fillWithArasaac, keyFor } from './visuals.js';
import { SITUATIONS, SEQUENCES, TACT_ITEMS, VERBS, PAIRS, FUNCTION_BASKETS, CATEGORY_BOXES, ECHO_WORDS, RHYMES, ASSOCIATIONS, REINFORCERS, GESTURE_SEQUENCE, TWO_STEP_OBJECTS } from './content.js';
import { answerKey } from './ex-verbal.js';
import { verbLabel } from './contenu-arabe.js';
import { cardWord } from './languages.js';
import { tx, emotionLabel, situationLabel } from './section-i18n.js';
import { moodMeterView } from './mood-meter.js';

// Mot de l'émotion selon la langue (darija écrite, ou dictionnaire des cartes pour les autres langues).
const EMOTION_WORD = { content: 'Content', triste: 'Triste', colere: 'En colère', peur: 'Peur', fatigue: 'Fatigué', calme: 'Calme', fier: 'Fier' };
// v10.23 (pépite 6) : le mot de l'émotion est aussi celui du quadrillage (modules/mood-meter.js).
export function emotionWord(emotion, lang) {
  if (lang === 'dr') return emotionLabel(emotion, lang);
  const dictFr = EMOTION_WORD[emotion.id];
  return dictFr ? cardWord({ fr: dictFr }, lang) : emotionLabel(emotion, lang);
}
const emotionChoices = (target, lang) => [
  { vkey: target.vkey, targetId: target.id, label: emotionWord(target, lang), correct: true },
  // === [DEBUT MODIF v10.9-lot-A : Pépite 27 — 4 candidats pour adaptation 2..4 dans choiceBoard] ===
  ...sample(EMOTIONS.filter((e) => e.id !== target.id), 3).map((e) => ({ vkey: e.vkey, label: emotionWord(e, lang), correct: false })),
  // === [FIN MODIF v10.9-lot-A] ===
];
const nextBtn = (next) => autoNext(next); // v10.43 : passage automatique

// Mode 1 : « Montre qui est contente / triste / en colère… »
// Lot I (E11) : la maquette montre « Les visages », une carte de consigne et six
// visages fixes (3 × 2), au lieu de quatre choix tirés au hasard. Le studio ne note
// aucun essai : la grille sert seulement à montrer et à nommer, avec l'adulte.
const KID_FACES = ['content', 'triste', 'colere', 'peur', 'calme', 'fatigue'];
const receptive = (ctx) => trialLoop((next) => {
  const lang = ctx.lang;
  const target = pick(EMOTIONS.filter((e) => KID_FACES.includes(e.id)));
  const word = emotionWord(target, lang);
  const ask = tx('showMe', lang, { word });
  setTimeout(() => speak(ask), 300);
  const after = h('div', { class: 'row center' });
  let done = false;
  const tiles = KID_FACES.map((id) => {
    const emotion = EMOTIONS.find((e) => e.id === id);
    const label = emotionWord(emotion, lang);
    const tile = h('button', { type: 'button', class: 'face-tile' },
      renderVisual({ vkey: emotion.vkey, label }, { button: false }),
      h('span', { class: 'face-label' }, label));
    tile.onclick = () => {
      if (done) return;
      if (id === target.id) {
        done = true;
        tile.classList.add('right');
        // Les autres visages s'effacent doucement : jamais de rouge ni de son d'échec.
        tiles.forEach((other) => { if (other !== tile) other.classList.add('faded'); });
        playClap();
        speak(word);
        after.replaceChildren(nextBtn(next));
        return;
      }
      tile.classList.add('faded');
    };
    return tile;
  });
  return h('div', { class: 'stack kid-faces' },
    h('section', { class: 'face-prompt', 'aria-live': 'polite' },
      h('p', { class: 'face-kicker' }, tx('showMeShort', lang)),
      h('p', { class: 'face-word' }, word),
      h('div', { class: 'face-model', 'aria-hidden': 'true' }, renderVisual({ vkey: target.vkey, label: word }, { button: false }))),
    h('div', { class: 'face-grid' }, tiles),
    h('div', { class: 'kid-face-pills' },
      h('span', { class: 'face-pill' }, '👤 ', tx('withAdult', lang)),
      h('span', { class: 'face-pill soft' }, '📷 ', tx('familyPhotos', lang))),
    after);
});

// Mode 2 : situations de la vie quotidienne.
const situations = (ctx) => trialLoop((next) => {
  const lang = ctx.lang;
  const situation = pick(SITUATIONS);
  const text = situationLabel(situation, lang).replace('{sister}', sisterName()).replace('{name}', firstName());
  const target = EMOTIONS.find((e) => e.id === situation.emotion);
  const ask = `${text}. ${tx('howFeels', lang)}`;
  const word = emotionWord(target, lang);
  const after = h('div', { class: 'row center' });
  setTimeout(() => speak(ask), 300);
  return h('div', { class: 'stack' },
    bigCard(situation.scene, '', 'scene-card', `situation:${situation.id}`),
    h('p', { class: 'ask' }, btn('🔊', () => speak(ask), 'ghost'), tx('howFeels', lang)),
    h('details', {}, h('summary', {}, tx('adultText', lang)), h('p', { class: 'adult-text' }, text)),
    h('div', { class: 'emotion-choices' }, choiceBoard({ choices: emotionChoices(target, lang), cols: 3, praise: word, onAnswer: () => { playClap(); after.replaceChildren(nextBtn(next)); } })),
    after);
});

// Mode 3 : miroir magique. L'enfant imite le visage puis prend la photo, qui devient l'image de l'émotion.
function mirror(ctx) {
  const lang = ctx.lang;
  const word = (e) => emotionWord(e, lang);
  let emotion = EMOTIONS[0];
  let stream = null;
  const video = h('video', { class: 'mirror', autoplay: true, playsinline: true, muted: true });
  const camBox = h('div', { class: 'mirror-box' }, h('p', { class: 'note' }, tx('photosStay', lang)));
  const model = h('div', { class: 'mirror-model' });
  const message = h('div');
  const chips = h('div', { class: 'people-row' });
  const draw = () => {
    chips.replaceChildren(...EMOTIONS.map((e) => h('button', { type: 'button', class: `person-chip${e.id === emotion.id ? ' on' : ''}`, onclick: () => { emotion = e; draw(); speak(word(e)); } },
      renderVisual({ vkey: e.vkey, label: word(e) }, { button: false }), h('span', {}, word(e)))));
    model.replaceChildren(bigCard('', word(emotion), '', emotion.vkey));
    message.replaceChildren();
  };
  const startCam = async () => {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      video.srcObject = stream;
      camBox.replaceChildren(video);
    } catch { camBox.replaceChildren(h('p', { class: 'note' }, tx('cameraDenied', lang))); }
  };
  const shoot = async () => {
    const label = word(emotion);
    try {
      await setVisual(emotion.vkey, await captureVideoFrame(video), { source: 'miroir', label });
      playClap(); speak(label); speak('Bravo !');
      message.replaceChildren(praise(tx('mirrorPhoto', lang, { word: label })));
    } catch (e) { message.replaceChildren(h('p', { class: 'note' }, `${e.message} ${tx('openMirror', lang)}`)); }
  };
  // === [DEBUT MODIF v10.5 : 4.77 · C13 — Arrêt propre de la caméra du miroir magique] ===
  const stopCam = () => { if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } };
  const onVis = () => { if (document.visibilityState === 'hidden') stopCam(); };
  document.addEventListener('visibilitychange', onVis);
  ctx.onCleanup(() => { document.removeEventListener('visibilitychange', onVis); stopCam(); });
  // === [FIN MODIF v10.5 : 4.77 · C13] ===
  draw();
  return h('div', { class: 'stack' }, chips,
    h('div', { class: 'mirror-studio' }, model, camBox),
    h('div', { class: 'row center' }, btn(tx('openMirror', lang), startCam, 'ghost'), btn(tx('takePhoto', lang), shoot, 'primary'),
      btn(tx('backToDrawing', lang), async () => { if (hasPhoto(emotion.vkey)) await clearVisual(emotion.vkey); draw(); }, 'ghost')),
    message);
}

export function emotionStudio(ctx) {
  const L = ctx.lang;
  const modes = [[tx('studioShow', L), () => receptive(ctx)], [tx('studioLife', L), () => situations(ctx)], [tx('studioMirror', L), () => mirror(ctx)],
    // v10.23 (pépites 6 et 4) : quatrième mode = le quadrillage 2×2 et les moyens de se sentir mieux.
    [tx('moodTitle', L), () => moodMeterView(ctx, { wordOf: (emotion) => emotionWord(emotion, ctx.lang) })]];
  // Titre de l'en-tête par mode : le premier s'appelle « Les visages », comme la maquette E11.
  const titles = [tx('facesTitle', L), tx('studioLife', L), tx('studioMirror', L), tx('moodTitle', L)];
  const back = h('button', {
    type: 'button', class: 'studio-back', 'aria-label': 'Retour',
    onclick: () => (typeof ctx.back === 'function' ? ctx.back() : null),
  }, '←');
  // Le titre suit l'onglet : sur « Les visages », l'en-tête dit exactement « Les visages »
  // comme la maquette E11, sans empiler deux titres.
  const cleanLabel = (label) => String(label).replace(/^[^\p{L}\p{N}]+\s*/u, '');
  const title = h('strong', {});
  const sub = h('p', { class: 'kid-sub studio-sub' });
  const tabs = h('div', { class: 'seg' });
  const body = h('div');
  const show = (i) => {
    title.textContent = cleanLabel(titles[i]);
    sub.textContent = i === 0 ? tx('facesSub', L) : '';
    tabs.replaceChildren(...modes.map(([label], j) => h('button', {
      type: 'button', class: j === i ? 'active' : '', 'aria-pressed': String(j === i), onclick: () => show(j),
    }, label)));
    body.replaceChildren(modes[i][1]());
  };
  show(0);
  return h('div', { class: 'stack emotion-studio' },
    h('div', { class: 'studio-top' }, back, title),
    sub, tabs, body);
}

// ---------- 📸 Personnaliser avec nos vraies photos ----------
const uniqueByKey = (items) => [...new Map(items.map((i) => [keyFor(i), i])).values()];

function groups() {
  const family = [{ vkey: 'person:child', label: firstName() }, ...people().map((p) => ({ vkey: p.vkey, label: p.name })),
    { vkey: 'person:mamie', label: 'Mamie' }, { vkey: 'person:papi', label: 'Papi' }];
  const routines = uniqueByKey(Object.values(SEQUENCES).flat().map(([emoji, label]) => ({ emoji, label })));
  return [
    { title: '😊 Les émotions', hint: `Mettez les vraies photos ${ofName()}, de ${midSister(false)}, de Papa ou de Maman.`, items: EMOTIONS.map((e) => ({ vkey: e.vkey, label: e.fr })) },
    { title: '🌟 Le compagnon de l’app', hint: `L’image qui accompagne ${midName()} sur l’accueil et dans les jeux. Choisissez une image de votre téléphone (par exemple son personnage préféré). Sans image, c’est la photo ${ofName()}.`, items: [{ vkey: 'compagnon', emoji: '🌟', label: 'Le compagnon' }] },
    { title: '👨‍👩‍👧‍👧 La famille et les proches', items: family },
    { title: '🍽️ Le repas', items: [{ vkey: 'meal:plat', emoji: '🍛', label: 'Mon plat' }, { vkey: 'obj:prise-tripode', emoji: '✏️', label: 'Prise du crayon' }] },
    { title: '🧼 Les étapes des routines', items: routines, arasaac: true },
    { title: '🏷️ Les objets à nommer', items: TACT_ITEMS.map((t) => ({ emoji: t.emoji, label: t.fr })), arasaac: true },
    { title: '🏃 Les verbes', items: VERBS.map((v) => ({ emoji: v.emoji, label: verbLabel(v) })), arasaac: true },
    { title: '🔗 Ce qui va ensemble (B.4, C.4)', items: uniqueByKey(PAIRS.flatMap((p) => [p.a, p.b]).map((x) => ({ emoji: x.emoji, label: x.fr }))), arasaac: true },
    { title: '🧺 Tri par fonction et par catégorie (B.5, B.6)', items: uniqueByKey([...FUNCTION_BASKETS, ...CATEGORY_BOXES].flatMap((g) => g.items).map((x) => ({ emoji: x.emoji, label: x.fr }))), arasaac: true },
    { title: '👉 Consignes et gestes (C.3, D.1)', items: uniqueByKey([...TWO_STEP_OBJECTS.map((o) => ({ emoji: o.emoji, label: o.fr.replace(/^(la|le) /, '') })), ...GESTURE_SEQUENCE.map((g) => ({ emoji: g.emoji, label: g.fr }))]), arasaac: true },
    { title: '🗣️ Mots à répéter (E.1)', items: ECHO_WORDS.map((w) => ({ emoji: w.emoji, label: w.fr })), arasaac: true },
    { title: '🎵 Comptines (H.2)', items: uniqueByKey(RHYMES.flatMap((r) => [{ vkey: `scene:${r.id}`, emoji: r.scene, label: r.sceneLabel }, { vkey: answerKey(r), emoji: r.emoji, label: r.end }])), arasaac: true },
    { title: '💬 Associations (H.3)', items: uniqueByKey(ASSOCIATIONS.flatMap((a) => [{ vkey: `scene:${a.id}`, emoji: a.scene, label: a.sceneLabel }, { vkey: answerKey(a), emoji: a.emoji, label: a.end }])), arasaac: true },
    { title: '🏠 Situations de vie (émotions)', items: SITUATIONS.map((s) => ({ vkey: `situation:${s.id}`, emoji: s.scene, label: s.label })), arasaac: true },
    { title: '🎁 Renforçateurs (A.2)', items: REINFORCERS.map((r) => ({ emoji: r.emoji, label: r.fr })), arasaac: true },
    { title: '🧩 Les objets de « Trouve le même »', hint: 'Photo du vrai objet de la maison (sa tasse, sa chaussure…).', items: B1_OBJECTS.map((o) => ({ vkey: o.a, label: o.fr })) },
  ];
}

export function photoGallery() {
  const allStatus = h('span', { class: 'note' });
  const fillAll = async (e) => {
    e.target.disabled = true;
    const items = uniqueByKey(groups().filter((g) => g.arasaac).flatMap((g) => g.items));
    allStatus.textContent = `Téléchargement… (${items.length} images à vérifier)`;
    const done = await fillWithArasaac(items, (n) => { allStatus.textContent = `${n} pictogramme(s) ajouté(s)…`; });
    allStatus.textContent = done ? `${done} pictogramme(s) ajouté(s). Ils marchent aussi sans internet.` : 'Aucune image ajoutée (déjà faites, ou pas d’internet).';
    e.target.disabled = false;
  };
  return h('div', { class: 'stack' },
    h('p', { class: 'note' }, 'Touchez une image pour la remplacer par une vraie photo (caméra ou galerie). Elle change partout : cartes, routines et exercices.'),
    h('div', { class: 'row' }, btn('🎨 Télécharger tous les pictogrammes ARASAAC manquants en 1 clic', fillAll, 'primary'), allStatus),
    groups().map((group) => {
      const status = h('span', { class: 'note' });
      return h('section', { class: 'card-box' }, h('h3', {}, group.title), group.hint ? h('p', { class: 'note' }, group.hint) : null,
        h('div', { class: 'gallery' }, group.items.map((item) => h('button', { type: 'button', class: 'gallery-tile', onclick: () => openPhotoPickerModal(keyFor(item), item.label) },
          renderVisual(item, { button: false }), h('span', {}, item.label)))),
        group.arasaac ? h('div', { class: 'row' }, btn('🎨 Mettre des pictogrammes ARASAAC ici', async (e) => {
          e.target.disabled = true;
          status.textContent = 'Téléchargement…';
          const done = await fillWithArasaac(group.items, (n) => { status.textContent = `${n} image(s) ajoutée(s)…`; });
          status.textContent = done ? `${done} pictogramme(s) ajouté(s). Ils marchent aussi sans internet.` : 'Aucune image ajoutée (pas d’internet ?).';
          e.target.disabled = false;
        }, 'ghost'), status) : null);
    }));
}
