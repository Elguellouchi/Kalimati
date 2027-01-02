// widgets-jeux.js — Jetons, jeux de tri, compteur, vidéo modèle et onglets d'un jeu.
// Lot AL : sorti de widgets.js (plafond de 800 lignes), qui continue de les exporter : aucun appelant ne change.
// Dépendances : db.js, util.js, speech.js, media.js, drag.js, visuals.js, sans-vraie-photo.js, catalog.js, section-i18n.js, jeux-langues.js, ecran-arabe.js, deux-touchers.js, cadenas-referme.js, error-log.js.
// API exportée : tokenBoard, sorter, counter, videoModel, libererVideos, modeTabs, ongletsEcranEtAdulte, voixDeLEnfant, seulOuAide.
// Partie 2 : filmer, enlever une vidéo ou effacer une voix est à l'adulte ; ces boutons suivent le cadenas en direct (rating-adult, style.css).
// État partagé : les vidéos modèles ouvertes (leur adresse en mémoire est rendue à la fermeture du jeu).
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a11.mjs, tools/test-partie-2-b2.mjs (les boutons de l'adulte) et e2e généraux.
import * as db from '../db.js';
import { h, btn, shuffle, uid } from './util.js';
import { speak, stopSpeaking, sayWordIn, playBlob } from '../speech.js';
import { prepareVideo } from '../media.js';
import { draggable, hitTest } from './drag.js';
import { renderVisual, ENLEVER_PHOTO } from './visuals.js';
import { sansVraiePhoto } from './sans-vraie-photo.js';
import { CATALOG, GROUPS, FUNCTIONS } from './catalog.js';
import { tx, getActiveLang } from './section-i18n.js';
import { texteJeu } from './jeux-langues.js';
import { texteEcran } from './ecran-arabe.js';
import { deuxTouchers } from './deux-touchers.js';
import { adulteOuvert } from './cadenas-referme.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const noter = (code, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/widgets-jeux.js', sev });

// 11.19 : un puzzle fini. L'application ne voit pas si une main a aidé : l'adulte le dit, en un toucher. Avant, « Réalisé sans aide » était
// coché d'avance, et la réussite « seul » s'écrivait sans que personne l'ait dit. `ecrire(aide)` note l'essai ; `suite` vient après.
// Lot AL (A12-08) : un toucher = un essai. Les boutons se ferment pendant l'écriture ; si elle échoue, ils reviennent et l'adulte le sait.
export function seulOuAide(ecrire, suite) {
  const avis = h('span');
  const fermer = (oui) => boutons.forEach((b) => { b.disabled = oui; });
  const boutons = [['✅ Sans aide', false], ['👉 Avec aide', true]].map(([texte, aide]) => btn(texte, async () => {
    if (boutons[0].disabled) return;
    fermer(true);
    try { await ecrire(aide); } catch { noter('caught_puzzle_essai_non_ecrit', 'error'); avis.replaceChildren(h('p', { class: 'note note-warn', role: 'status' }, 'L’essai n’a pas pu être noté. On réessaie.')); fermer(false); return; }
    if (boutons[0].isConnected) suite();
  }, 'ghost')); // aucun des deux n'est mis en avant
  return h('div', { class: 'row center wrap' }, boutons, avis);
}

export function tokenBoard({ count = 5, onFull } = {}) {
  let filled = 0;
  const stars = h('div', { class: 'tokens' });
  const select = h('select', { 'aria-label': texteJeu('Nombre de jetons') },
    [3, 4, 5, 6, 7, 8, 9, 10].map((n) => h('option', { value: n, selected: n === count }, `${n} ⭐`)));
  const draw = () => {
    const total = Number(select.value);
    stars.replaceChildren(...Array.from({ length: total }, (_, i) => h('span', { class: `token${i < filled ? ' on' : ''}` }, '⭐')));
  };
  select.onchange = () => { filled = 0; draw(); };
  const give = () => {
    const total = Number(select.value);
    if (filled >= total) return;
    filled += 1; draw();
    if (filled === total) { speak(tx('won', getActiveLang())); if (onFull) onFull(); }
  };
  draw();
  return {
    element: h('div', { class: 'token-board' }, stars, h('div', { class: 'row center' }, btn(tx('giveStar', getActiveLang()), give, 'primary'), btn('↺', () => { filled = 0; draw(); }, 'ghost'), select)),
    reset: () => { filled = 0; draw(); },
  };
}

// Lot AL (A11-22, A11-21) : l'avion va dans « Véhicules » et dans « Dans le ciel ». Si les deux boîtes sont là, les deux sont justes.
const vaDans = (item, binId) => binId === item.bin
  || Boolean([...GROUPS, ...FUNCTIONS].find((g) => g.id === binId)?.items.some((c) => c.fr === item.fr))
  || CATALOG.some((c) => c.fr === item.fr && c.aussi.includes(binId));

export function sorter({ bins, items, onPlace, onDone }) {
  let selected = null;
  let remaining = items.length;
  const binEls = bins.map((bin) => h('div', { class: 'bin', dataset: { id: bin.id } },
    renderVisual({ emoji: bin.emoji, vkey: `bin:${bin.id}`, label: bin.fr }), h('span', { class: 'label' }, bin.fr), h('div', { class: 'bin-content' })));
  const pile = h('div', { class: 'pile' });
  const choisir = (suivant) => {
    if (selected) selected.el.classList.remove('selected');
    selected = suivant;
    if (selected) selected.el.classList.add('selected');
  };

  const place = (entree, binEl) => {
    const { el: itemEl, item } = entree;
    if (entree.rangee) return true;
    const correct = vaDans(item, binEl.dataset.id);
    if (onPlace) onPlace(correct, item, binEl.dataset.id);
    if (!correct) { itemEl.classList.add('wiggle-soft'); setTimeout(() => itemEl.classList.remove('wiggle-soft'), 400); return false; }
    // Lot AL (A11-01) : une image rangée ne se glisse plus. Avant, chaque toucher sur elle notait une réussite de plus
    // et le jeu annonçait la fin trop tôt.
    entree.rangee = true;
    entree.fixer();
    choisir(null);
    itemEl.style.transform = '';
    itemEl.style.touchAction = '';
    itemEl.onclick = null;
    binEl.querySelector('.bin-content').append(itemEl);
    sayWordIn(item.fr, getActiveLang()); // Lot AD : darija si le mot est au lexique, jamais avec la mauvaise voix
    remaining -= 1;
    if (remaining === 0 && onDone) onDone();
    return true;
  };

  shuffle(items).forEach((item) => {
    const el = h('button', { type: 'button', class: 'sort-item' }, (item.render ? item.render() : renderVisual({ emoji: item.emoji, fr: item.fr }, { button: false })));
    const entree = { el, item, rangee: false, fixer: null };
    el.onclick = () => choisir(entree);
    entree.fixer = draggable(el, { onDrop: ({ x, y }) => { const target = hitTest(x, y, binEls); return target ? place(entree, target) : false; } });
    pile.append(el);
  });
  // Lot AL (A11-10) : après une mauvaise boîte, l'image reste choisie : toucher la bonne boîte la range.
  binEls.forEach((binEl) => { binEl.onclick = () => { if (selected) place(selected, binEl); }; });
  return h('div', { class: 'sorter' }, h('div', { class: 'bins', style: { '--cols': Math.min(bins.length, 5) } }, binEls), pile);
}

export function counter(label, { start = 0, onChange } = {}) {
  let value = start;
  const out = h('span', { class: 'counter-value' }, String(value));
  return h('div', { class: 'counter' }, h('span', {}, label), out,
    btn('＋', () => { value += 1; out.textContent = String(value); if (onChange) onChange(value); }, 'primary'));
}

// Lot AL (A11-39) : l'adresse d'une vidéo garde toute la vidéo en mémoire tant qu'elle n'est pas rendue. Elle l'est quand la vidéo
// change, quand son jeu n'est plus à l'écran, et quand on quitte les jeux (stopAllChoiceTimers, widgets.js).
const videosOuvertes = new Set();
export function libererVideos({ fermees = false } = {}) {
  [...videosOuvertes].filter((v) => !fermees || (!v.box.isConnected && Date.now() - v.ts > 1000)).forEach((v) => { v.liberer(); videosOuvertes.delete(v); });
}

export function videoModel(key, emoji, { canEdit = false } = {}) {
  libererVideos({ fermees: true });
  const stage = h('div', { class: 'video-model' }, h('span', { class: 'emoji' }, emoji));
  const box = h('div', { class: 'video-model-box' }, stage);
  let url = null;
  let rate = 1;
  const entree = { box, ts: 0, liberer: () => { if (url) URL.revokeObjectURL(url); url = null; } };
  const show = async () => {
    const [rec] = (await db.getRecordingsOf(`model:${key}`)).filter((r) => r.blob).sort((a, b) => b.ts - a.ts);
    entree.liberer();
    controls.hidden = sansPhoto && !rec;
    if (sansPhoto && canEdit) { if (rec) controls.append(enlever); else enlever.remove(); }
    if (!rec) { stage.replaceChildren(h('span', { class: 'emoji' }, emoji)); return; }
    entree.ts = Date.now();
    videosOuvertes.add(entree);
    url = URL.createObjectURL(rec.blob);
    const video = h('video', { src: url, playsinline: true, muted: true, loop: true });
    video.defaultMuted = true; // Lot AL (A11-27) : le modèle se regarde, il ne parle pas
    video.playbackRate = rate;
    stage.replaceChildren(video);
  };
  const montrer = () => show().catch(() => noter('caught_video_modele_illisible'));
  const play = () => { const v = stage.querySelector('video'); if (v) { v.playbackRate = rate; v.currentTime = 0; v.play().catch(() => {}); } };
  const slow = btn(texteJeu('🐢 Ralenti 0,5x'), () => { rate = rate === 1 ? 0.5 : 1; slow.classList.toggle('active', rate !== 1); play(); }, 'ghost');
  const controls = h('div', { class: 'row center' }, btn(texteJeu('▶ Voir le modèle'), play, 'ghost'), slow);
  // Même règle que les photos : aucun film proposé pour ces verbes. Celui qui est déjà là reste, et l'adulte peut l'enlever (deux touchers).
  // Sans film, « Voir le modèle » et « Ralenti » n'auraient jamais rien à montrer : ils sont cachés, dès l'ouverture.
  const sansPhoto = sansVraiePhoto(key);
  controls.hidden = sansPhoto;
  const garde = deuxTouchers();
  const enlever = btn(ENLEVER_PHOTO, async () => {
    if (!garde.confirme({ montrer: () => { enlever.textContent = 'Supprimer ?'; }, cacher: () => { enlever.textContent = ENLEVER_PHOTO; } })) return;
    try { await Promise.all((await db.getRecordingsOf(`model:${key}`)).map((r) => db.deleteRecording(r.id))); } catch {
      noter('caught_video_modele_non_enlevee', 'error');
      window.alert(texteEcran('Suppression impossible : le stockage du téléphone refuse l’écriture.'));
    }
    montrer();
  }, 'ghost rating-adult');
  if (canEdit) {
    const input = h('input', { type: 'file', accept: 'video/*', capture: 'user', hidden: true });
    input.onchange = async () => {
      const file = input.files && input.files[0];
      input.value = '';
      if (!file) return;
      let blob;
      try { blob = await prepareVideo(file); } catch (error) { window.alert(texteEcran(error.message)); return; } // trop lourde, trop longue
      // Lot AL (A11-07) : la nouvelle vidéo est écrite d'abord. Avant, l'ancienne était effacée en premier : téléphone plein,
      // la famille perdait les deux.
      let anciennes = null;
      try {
        anciennes = await db.getRecordingsOf(`model:${key}`);
        await db.putRecording({ id: uid('rec'), key: `model:${key}`, ts: Date.now(), kind: 'model', blob });
      } catch {
        noter('caught_video_modele_non_enregistree', 'error');
        window.alert(texteEcran(texteJeu(anciennes && anciennes.length ? 'La vidéo n’a pas pu être enregistrée. L’ancienne est gardée.' : 'La vidéo n’a pas pu être enregistrée (place du téléphone ?).')));
        return;
      }
      await Promise.all(anciennes.map((r) => db.deleteRecording(r.id).catch(() => noter('caught_ancienne_video_non_effacee'))));
      await montrer();
    };
    if (!sansPhoto) controls.append(h('label', { class: 'btn ghost rating-adult' }, texteJeu('📹 Filmer le modèle'), input));
  }
  box.append(controls);
  montrer();
  return box;
}

// Lot AL (A21-06) : chaque onglet a son propre nettoyage. Passer `ctx` en troisième : les onglets reçoivent un
// contexte dont onCleanup est appelé au changement d'onglet et à la fermeture du jeu (micro, caméra, minuteries, sons).
export function modeTabs(modes, start = 0, ctx = null) {
  const body = h('div');
  const tabs = h('div', { class: 'seg' });
  let nettoyages = [];
  const nettoyer = () => {
    const liste = nettoyages;
    nettoyages = [];
    liste.forEach((fn) => { try { fn(); } catch { noter('caught_deja_ferme'); } });
  };
  let affiche = -1;
  const show = (i) => {
    if (affiche >= 0) { nettoyer(); stopSpeaking(); }
    affiche = i;
    tabs.replaceChildren(...modes.map(([label], j) => h('button', { type: 'button', class: j === i ? 'active' : '', onclick: () => show(j) }, label)));
    body.replaceChildren(modes[i][1](ctx ? { ...ctx, onCleanup: (fn) => nettoyages.push(fn) } : undefined));
  };
  ctx?.onCleanup?.(nettoyer);
  show(start);
  return h('div', { class: 'stack' }, tabs, body);
}

// Deux onglets : le jeu à l'écran, puis l'adulte qui demande et qui note (C.3 « En vrai », Q.1 « Nomme »). Les versions avec et sans internet d'un jeu
// passent toutes les deux par ici : une seule liste d'onglets, aucun ne peut manquer dans l'une. Le deuxième n'a pas besoin d'être relancé à
// une montée de niveau (« Nomme » relit le niveau à chaque lettre, « En vrai » n'en a pas) : spaces.js ramenait l'adulte au premier onglet au milieu de son travail.
export function ongletsEcranEtAdulte([titreEcran, ecran], [titreAdulte, adulte], ctx = null) {
  const onglet = (rendre, suit) => (own) => { ctx?.suitLeNiveau?.(suit); return rendre(own); };
  return modeTabs([[titreEcran, onglet(ecran, true)], [titreAdulte, onglet(adulte, false)]], 0, ctx);
}

// Lot AL (A15-23) : les voix de l'enfant gardées pour un mot (E.3 et atelier Articulation). Les cinq dernières sont montrées ; une plus
// ancienne prend la place de celle qui est effacée. En mode parent, chaque voix s'efface en deux touchers. `avis` : la ligne qui dit un refus.
export function voixDeLEnfant(key, { parent = false, avis = null } = {}) {
  const element = h('div', { class: 'recs' });
  const effacer = (r) => {
    const garde = deuxTouchers();
    return btn('🗑️', async (e) => {
      if (!adulteOuvert()) return;
      const b = e.target;
      if (!garde.confirme({ montrer: () => { b.textContent = 'Confirmer 🗑 ?'; }, cacher: () => { b.textContent = '🗑️'; } })) return;
      try { await db.deleteRecording(r.id); } catch {
        noter('caught_voix_enfant_non_effacee', 'error');
        if (avis) avis.textContent = 'Rien n’a été effacé. Réessayez.';
      }
      await montrer();
    }, 'ghost tiny rating-adult');
  };
  const montrer = async () => {
    try {
      const items = (await db.getRecordingsOf(key)).sort((a, b) => b.ts - a.ts).slice(0, 5);
      element.replaceChildren(...items.map((r) => h('span', { class: 'rec' },
        btn(`▶ ${new Date(r.ts).toLocaleDateString('fr-FR')} ${new Date(r.ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`, () => playBlob(r.blob), 'ghost tiny'), parent ? effacer(r) : null)));
    } catch { noter('caught_voix_enfant_illisibles'); }
  };
  return { element, montrer };
}
