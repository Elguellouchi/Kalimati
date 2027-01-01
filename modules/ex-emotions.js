// ex-emotions.js — Ce studio complète le PEI (qui n'a pas d'objectif « émotions ») : il ne note aucun essai.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, speech.js, media.js, capteurs.js, aba.js, widgets.js, ex-visual.js, visuals.js, content.js…
// API exportée : emotionWord, emotionStudio, photoGallery.
// État partagé : aucun.
// Journal erreurs : caméra refusée, photo du miroir non gardée, photo d'un verbe non reprise.
// Tests : tools/test-lot-al-a15.mjs et les e2e généraux.
// 😊 Émotions & famille : studio des émotions en 3 modes et écran « nos vraies photos ».
// Ce studio complète le PEI (qui n'a pas d'objectif « émotions ») : il ne note aucun essai.
import { h, btn, pick, sample } from './util.js';
import { speak, direBientot, stopSpeaking } from '../speech.js';
import { captureVideoFrame, playClap } from '../media.js';
import { creerCamera } from './capteurs.js';
import { deuxTouchers } from './deux-touchers.js';
import { firstName, people, midName, ofName, midSister } from './aba.js';
import { enTete } from './articles-fr.js';
import { choiceBoard, bigCard, praise, autoNext } from './widgets.js';
import { trialLoop } from './ex-visual.js';
import { EMOTIONS, B1_OBJECTS, renderVisual, setVisual, clearVisual, hasPhoto, openPhotoPickerModal, fillWithArasaac, keyFor, cleDuMot, photoGardee } from './visuals.js';
import { PAS_DE_VRAIE_PHOTO } from './sans-vraie-photo.js';
import { SITUATIONS, SEQUENCES, TACT_ITEMS, VERBS, PAIRS, FUNCTION_BASKETS, CATEGORY_BOXES, ECHO_WORDS, RHYMES, ASSOCIATIONS, REINFORCERS, GESTURE_SEQUENCE, TOUS_LES_GESTES, TWO_STEP_OBJECTS } from './content.js';
import { answerKey } from './ex-verbal.js';
import { verbAvant, verbForAdult } from './contenu-arabe.js';
import { motEmotion } from './section-i18n-emotions.js';
import { CATALOG } from './catalog.js';
import { requireTeamMode } from './network-policy.js';
import { noter } from './texte-dit.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { tx, situationLabel } from './section-i18n.js';
import { moodMeterView } from './mood-meter.js';

// Mot de l'émotion selon la langue (darija écrite, ou carte de Parler pour les autres langues).
// v10.23 (pépite 6) : le mot de l'émotion est aussi celui du quadrillage (modules/mood-meter.js).
// Lot AL (A15-10, A19-02) : il restait en français dans les 8 autres langues et en arabe (carte cherchée sans son identifiant).
export const emotionWord = motEmotion;
const noteErreur = (code, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/ex-emotions.js', sev });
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
  direBientot(ask);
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
  // Lot AL (A14-83) : sans prénom, « Mon frère ou ma sœur partage son jouet avec mon enfant ».
  const raconter = () => enTete(situationLabel(situation, lang).replace('{sister}', midSister()).replace('{name}', midName(lang)));
  const text = raconter();
  const target = EMOTIONS.find((e) => e.id === situation.emotion);
  const ask = noter(`${text}. ${tx('howFeels', lang)}`, lang, { refaire: () => `${raconter()}. ${tx('howFeels', lang)}` });
  const word = emotionWord(target, lang);
  const after = h('div', { class: 'row center' });
  direBientot(ask);
  return h('div', { class: 'stack' },
    bigCard(situation.scene, '', 'scene-card', `situation:${situation.id}`),
    h('p', { class: 'ask', dataset: { dit: ask } }, btn('🔊', () => speak(ask), 'ghost'), tx('howFeels', lang)),
    h('details', {}, h('summary', {}, tx('adultText', lang)), h('p', { class: 'adult-text' }, text)),
    h('div', { class: 'emotion-choices' }, choiceBoard({ choices: emotionChoices(target, lang), cols: 3, praise: word, onAnswer: () => { playClap(); after.replaceChildren(nextBtn(next)); } })),
    after);
});

// Mode 3 : miroir magique. L'enfant imite le visage puis prend la photo, qui devient l'image de l'émotion.
function mirror(ctx) {
  const lang = ctx.lang;
  const word = (e) => emotionWord(e, lang);
  let emotion = EMOTIONS[0];
  const camera = creerCamera();
  const video = h('video', { class: 'mirror', autoplay: true, playsinline: true, muted: true });
  const ferme = () => h('p', { class: 'note' }, tx('photosStay', lang));
  const camBox = h('div', { class: 'mirror-box' }, ferme());
  const model = h('div', { class: 'mirror-model' });
  const message = h('div');
  const chips = h('div', { class: 'people-row' });
  const draw = () => {
    chips.replaceChildren(...EMOTIONS.map((e) => h('button', { type: 'button', class: `person-chip${e.id === emotion.id ? ' on' : ''}`, onclick: () => { emotion = e; draw(); speak(word(e)); } },
      renderVisual({ vkey: e.vkey, label: word(e) }, { button: false }), h('span', {}, word(e)))));
    model.replaceChildren(bigCard('', word(emotion), '', emotion.vkey));
    message.replaceChildren();
    garde.annuler();
  };
  // Lot AL (A15-07, A15-08) : une seule caméra, refermée même si l'enfant sort pendant que le téléphone la demande.
  const startCam = async () => {
    try {
      const flux = await camera.ouvrir({ video: { facingMode: 'user' }, audio: false });
      if (!flux) return;
      video.srcObject = flux;
      camBox.replaceChildren(video);
    } catch {
      noteErreur('caught_miroir_camera_refusee');
      camBox.replaceChildren(h('p', { class: 'note' }, tx('cameraDenied', lang)));
    }
  };
  // Lot AL (A15-14) : la photo mise par la famille ne part plus en un toucher de l'enfant (« Revenir au dessin », ou une
  // nouvelle photo par-dessus). Une photo prise ici, dans ce miroir, se refait librement.
  const garde = deuxTouchers();
  const prisesIci = new Set();
  const confirme = (b, question) => {
    const avant = b.textContent;
    return garde.confirme({ question, montrer: () => { b.textContent = 'Toucher encore pour confirmer'; }, cacher: () => { b.textContent = avant; } });
  };
  const shoot = async (e) => {
    const { vkey } = emotion;
    const label = word(emotion);
    let image;
    try { image = await captureVideoFrame(video); } catch (err) { message.replaceChildren(h('p', { class: 'note' }, `${err.message} ${tx('openMirror', lang)}`)); return; }
    if (hasPhoto(vkey) && !prisesIci.has(vkey) && !confirme(e.target, `photo ${vkey}`)) return;
    try {
      await setVisual(vkey, image, { source: 'miroir', label });
      prisesIci.add(vkey);
      playClap(); speak(label); speak('Bravo !');
      message.replaceChildren(praise(tx('mirrorPhoto', lang, { word: label })));
    } catch (err) {
      noteErreur('caught_miroir_photo_non_gardee', 'error');
      message.replaceChildren(h('p', { class: 'note', role: 'status' }, err.message));
    }
  };
  const revenir = async (e) => {
    const { vkey } = emotion;
    if (!hasPhoto(vkey)) { draw(); return; }
    if (!prisesIci.has(vkey) && !confirme(e.target, `dessin ${vkey}`)) return;
    try { await clearVisual(vkey); prisesIci.delete(vkey); draw(); } catch (err) {
      noteErreur('caught_miroir_photo_non_effacee', 'error');
      message.replaceChildren(h('p', { class: 'note', role: 'status' }, err.message));
    }
  };
  // === [DEBUT MODIF v10.5 : 4.77 · C13 — Arrêt propre de la caméra du miroir magique] ===
  // Lot AL (A15-09) : au retour d'un appel, pas d'image figée : le texte de départ, et « Ouvrir le miroir » marche.
  const stopCam = () => {
    camera.fermer();
    if (!video.srcObject) return;
    video.srcObject = null;
    camBox.replaceChildren(ferme());
  };
  const onVis = () => { if (document.visibilityState === 'hidden') stopCam(); };
  document.addEventListener('visibilitychange', onVis);
  ctx.onCleanup(() => { document.removeEventListener('visibilitychange', onVis); stopCam(); garde.annuler(); });
  // === [FIN MODIF v10.5 : 4.77 · C13] ===
  draw();
  return h('div', { class: 'stack' }, chips,
    h('div', { class: 'mirror-studio' }, model, camBox),
    h('div', { class: 'row center' }, btn(tx('openMirror', lang), startCam, 'ghost'), btn(tx('takePhoto', lang), shoot, 'primary'),
      btn(tx('backToDrawing', lang), revenir, 'ghost')),
    message);
}

export function emotionStudio(ctx) {
  const L = ctx.lang;
  const modes = [[tx('studioShow', L), receptive], [tx('studioLife', L), situations], [tx('studioMirror', L), mirror],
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
  // Lot AL (A15-07) : chaque onglet se nettoie quand on en change (caméra, voix), comme à la sortie du studio.
  let nettoyages = [];
  const nettoyer = () => nettoyages.splice(0).forEach((fn) => { try { fn(); } catch { noteErreur('caught_onglet_deja_ferme'); } });
  ctx.onCleanup?.(nettoyer);
  let affiche = -1;
  const show = (i) => {
    if (affiche >= 0) { nettoyer(); stopSpeaking(); }
    affiche = i;
    title.textContent = cleanLabel(titles[i]);
    sub.textContent = i === 0 ? tx('facesSub', L) : '';
    tabs.replaceChildren(...modes.map(([label], j) => h('button', {
      type: 'button', class: j === i ? 'active' : '', 'aria-pressed': String(j === i), onclick: () => show(j),
    }, label)));
    body.replaceChildren(modes[i][1]({ ...ctx, onCleanup: (fn) => nettoyages.push(fn) }));
  };
  show(0);
  return h('div', { class: 'stack emotion-studio' },
    h('div', { class: 'studio-top' }, back, title),
    sub, tabs, body);
}

// ---------- 📸 Personnaliser avec nos vraies photos ----------
const uniqueByKey = (items) => [...new Map(items.map((i) => [keyFor(i), i])).values()];
const caseGeste = (g) => ({ emoji: g.emoji, label: g.fr });
// 31/12/2026, sécurité de l'enfant : un geste retiré des jeux n'a plus de case ici, sauf si la famille y a mis une photo. Elle la voit et peut l'enlever.
// `retire` : les boutons « pictogrammes » (du groupe, et « en 1 clic ») ne vont jamais lui chercher une image, sinon la case reviendrait toute seule.
const gestesAvecPhoto = () => TOUS_LES_GESTES.filter((g) => !GESTURE_SEQUENCE.includes(g)).map((g) => ({ ...caseGeste(g), retire: true })).filter((x) => hasPhoto(keyFor(x)));
const aChercher = (items) => items.filter((x) => !x.retire);

function groups() {
  const family = [{ vkey: 'person:child', label: firstName() }, ...people().map((p) => ({ vkey: p.vkey, label: p.name })),
    { vkey: 'person:mamie', label: 'Mamie' }, { vkey: 'person:papi', label: 'Papi' }];
  const routines = uniqueByKey(Object.values(SEQUENCES).flat().map(([emoji, label]) => ({ emoji, label })));
  return [
    { title: '😊 Les émotions', hint: `Mettez les vraies photos ${ofName()}, de ${midSister(false)}, de Papa ou de Maman.`, items: EMOTIONS.map((e) => ({ vkey: e.vkey, label: e.fr })) },
    { title: '🌟 Le compagnon de l’app', hint: `L’image qui accompagne ${midName()} sur l’accueil et dans les jeux. Choisissez une image de votre téléphone (par exemple son personnage préféré). Sans image, c’est la photo ${ofName()}.`, items: [{ vkey: 'compagnon', emoji: '🌟', label: 'Le compagnon' }] },
    { title: '👨‍👩‍👧‍👧 La famille et les proches', items: family },
    { title: '🍽️ Le repas', items: [{ vkey: 'meal:plat', emoji: '🍛', label: 'Mon plat' }, { vkey: 'obj:prise-tripode', emoji: '✏️', label: 'Prise du crayon' }] },
    { title: '🧼 Les étapes des routines', hint: PAS_DE_VRAIE_PHOTO, items: routines, arasaac: true },
    { title: '🏷️ Les objets à nommer', items: TACT_ITEMS.map((t) => ({ emoji: t.emoji, label: t.fr })), arasaac: true },
    { title: '🏃 Les verbes', hint: PAS_DE_VRAIE_PHOTO, items: VERBS.map((v) => ({ vkey: `verb:${v.id}`, emoji: v.emoji, label: verbForAdult(v) })), arasaac: true },
    { title: '🔗 Ce qui va ensemble (B.4, C.4)', items: uniqueByKey(PAIRS.flatMap((p) => [p.a, p.b]).map((x) => ({ emoji: x.emoji, label: x.fr }))), arasaac: true },
    { title: '🧺 Tri par fonction et par catégorie (B.5, B.6)', items: uniqueByKey([...FUNCTION_BASKETS, ...CATEGORY_BOXES].flatMap((g) => g.items).map((x) => ({ emoji: x.emoji, label: x.fr }))), arasaac: true },
    { title: '👉 Consignes et gestes (C.3, D.1)', items: uniqueByKey([...TWO_STEP_OBJECTS.map((o) => ({ emoji: o.emoji, label: o.fr.replace(/^(la|le) /, '') })), ...GESTURE_SEQUENCE.map(caseGeste), ...gestesAvecPhoto()]), arasaac: true },
    { title: '🗣️ Mots à répéter (E.1)', items: ECHO_WORDS.map((w) => ({ emoji: w.emoji, label: w.fr })), arasaac: true },
    { title: '🎵 Comptines (H.2)', items: uniqueByKey(RHYMES.flatMap((r) => [{ vkey: `scene:${r.id}`, emoji: r.scene, label: r.sceneLabel }, { vkey: answerKey(r), emoji: r.emoji, label: r.end }])), arasaac: true },
    { title: '💬 Associations (H.3)', items: uniqueByKey(ASSOCIATIONS.flatMap((a) => [{ vkey: `scene:${a.id}`, emoji: a.scene, label: a.sceneLabel }, { vkey: answerKey(a), emoji: a.emoji, label: a.end }])), arasaac: true },
    { title: '🏠 Situations de vie (émotions)', items: SITUATIONS.map((s) => ({ vkey: `situation:${s.id}`, emoji: s.scene, label: s.label })), arasaac: true },
    { title: '🎁 Renforçateurs (A.2)', items: REINFORCERS.map((r) => ({ vkey: r.vkey, emoji: r.emoji, label: r.fr })), arasaac: true },
    { title: '🧩 Les objets de « Trouve le même »', hint: 'Photo du vrai objet de la maison (sa tasse, sa chaussure…).', items: B1_OBJECTS.map((o) => ({ vkey: o.a, label: o.fr })) },
  ];
}

// Lot AL (A11-24, A15-11) : les verbes ont leur propre clé, celle que lisent les jeux G.1 et G.2. Une photo déjà mise sur un
// verbe était rangée sous son mot (« obj:mange ») : elle est recopiée, sans effacer l'ancienne. Un mot qui est aussi un
// objet (« porte ») n'est pas recopié : rien ne dit si la photo est celle de la porte ou du verbe.
async function reprendrePhotosDesVerbes() {
  const objets = new Set(CATALOG.map((c) => cleDuMot(c.fr)));
  for (const v of VERBS) {
    // Lot AL (A11-23) : en arabe et en darija, la photo était rangée sous le nom arabe du verbe.
    const ancienne = [v.fr, verbAvant(v)].map(cleDuMot).find((cle) => hasPhoto(cle) && !objets.has(cle));
    const nouvelle = `verb:${v.id}`;
    if (hasPhoto(nouvelle) || !ancienne) continue;
    try {
      const garde = await photoGardee(ancienne);
      if (garde?.blob) await setVisual(nouvelle, garde.blob, garde.meta);
    } catch { noteErreur('caught_photo_de_verbe_non_reprise'); }
  }
}

// Lot AL (A15-13) : quand les services en ligne sont coupés dans les réglages, le dire au lieu d'accuser internet.
function reseauCoupe(status) {
  try { requireTeamMode('le téléchargement de pictogrammes ARASAAC'); return false; } catch (err) { status.textContent = err.message; return true; }
}

export function photoGallery() {
  reprendrePhotosDesVerbes();
  const allStatus = h('span', { class: 'note' });
  const fillAll = async (e) => {
    if (reseauCoupe(allStatus)) return;
    e.target.disabled = true;
    const items = aChercher(uniqueByKey(groups().filter((g) => g.arasaac).flatMap((g) => g.items)));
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
          if (reseauCoupe(status)) return;
          e.target.disabled = true;
          status.textContent = 'Téléchargement…';
          const done = await fillWithArasaac(aChercher(group.items), (n) => { status.textContent = `${n} image(s) ajoutée(s)…`; });
          status.textContent = done ? `${done} pictogramme(s) ajouté(s). Ils marchent aussi sans internet.` : 'Aucune image ajoutée (pas d’internet ?).';
          e.target.disabled = false;
        }, 'ghost'), status) : null);
    }));
}
