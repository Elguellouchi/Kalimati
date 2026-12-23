// cahier-de-vie.js — « Mon cahier de vie » : une photo, la voix d'un adulte et un petit texte par moment, plus les dessins de l'ardoise.
// Lot AL : sorti de clinique.js (règle des 800 lignes) en corrigeant A07-28, 29, 30, 31, 37, 60, 61 et 71.
// Dépendances : util.js, capteurs.js, ../media.js, ../db.js, ../speech.js, clinic-mots.js, error-log.js.
// API exportée : lifeTool(ctx), estDessin(rec).
// État partagé : aucun ; tout est dans la table life_book de l'enfant ouvert (une ligne par moment, une ligne par dessin).
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans donnée personnelle.
// Tests : tools/test-lot-al-a07.mjs.
import { h, btn, dayKey } from './util.js';
import { creerMicro, sonGarde } from './capteurs.js';
import { resizePhoto } from '../media.js';
import { getAllLifeBook, putLifeBook } from '../db.js';
import { COUPE, playBlob, speak } from '../speech.js';
import { aSesMots } from './clinic-mots.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const noter = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/cahier-de-vie.js', sev: 'warn' });
const DUREE_VOIX_MS = 8000;

const LIFE_SLOTS = [
  { id: 'repas', emoji: '🍽️', key: 'lifeSlot1', sayFr: 'Ce que j’ai mangé :' },
  { id: 'sortie', emoji: '🌳', key: 'lifeSlot2', sayFr: 'Où je suis allé :' },
  { id: 'aime', emoji: '💛', key: 'lifeSlot3', sayFr: 'Ce que j’ai aimé :' },
];

// « dessin » : l'ancien dessin unique, gardé avant le Lot AL. « dessin-<heure> » : un dessin par ligne.
export const estDessin = (rec) => /^dessin(?:-|$)/.test(String(rec?.slot || ''));

export function lifeTool(ctx) {
  const { T } = ctx;
  const body = h('div', { class: 'clinic-life-body' });
  const flash = h('p', { class: 'note', role: 'status' }, '');
  const root = ctx.shell(T('life'), T('lifeSub'), body);
  const records = new Map();
  const urls = new Set();
  const champs = new Map(); // moment → zone de texte affichée
  const ecrits = new Map(); // moment → texte tapé, pas encore gardé
  const boutonsVoix = new Map();
  const micro = creerMicro(); // un seul pour tout le cahier (A07-28)
  let enVoix = null; // moment en cours d'enregistrement
  let finVoix = 0;
  let lu = false;

  const dire = (text) => { flash.textContent = text; };
  const libererPhotos = () => { urls.forEach((url) => URL.revokeObjectURL(url)); urls.clear(); };

  // A07-71 : chaque écriture attend la précédente et repart de ce qui est gardé. Avant, la fin d'un enregistrement
  // réécrivait la ligne entière avec une vieille copie : la photo ajoutée entre-temps disparaissait.
  let file = Promise.resolve();
  const garder = (slot, change) => {
    file = file.then(async () => {
      const next = { ...(records.get(slot) || { slot, day: dayKey() }), ...change, updatedAt: Date.now() };
      try {
        await putLifeBook(next);
        records.set(slot, next);
        dire(T('lifeSaved'));
        setTimeout(() => { if (flash.textContent === T('lifeSaved')) dire(''); }, 2500);
        return true;
      } catch {
        noter('life_save_failed');
        dire('Pas enregistré. Réessayez.');
        return false;
      }
    });
    return file;
  };

  const garderTexte = async (slot, text) => {
    ecrits.set(slot, text);
    if (text === (records.get(slot)?.text || '')) { ecrits.delete(slot); return; }
    if (await garder(slot, { text }) && ecrits.get(slot) === text) ecrits.delete(slot);
  };
  // Un texte tapé juste avant de quitter ou de refermer le cadenas n'est jamais perdu.
  const garderTextes = () => Promise.all([...champs].map(([slot, input]) => garderTexte(slot, input.value)));

  // --- La voix de l'adulte ---
  const peindreVoix = () => boutonsVoix.forEach((button, slot) => {
    button.textContent = enVoix === slot && micro.ouvert ? T('lifeRecording') : T('lifeAddVoice');
    button.disabled = micro.occupe && !micro.ouvert; // le téléphone demande l'autorisation : un deuxième toucher ouvrait un deuxième micro
  });
  const finirVoix = async () => {
    const slot = enVoix;
    if (!slot || !micro.ouvert) return;
    enVoix = null;
    clearTimeout(finVoix);
    let blob = null;
    try { blob = sonGarde(await micro.arreter()); } catch { noter('life_voice_stop_failed'); }
    if (blob) await garder(slot, { audioBlob: blob });
    else dire('Rien entendu : recommencez');
    await redessiner(); // A07-29 : le bouton repart toujours de « Ma voix »
  };
  const toucherVoix = async (slot) => {
    if (enVoix) {
      const autre = enVoix !== slot;
      await finirVoix();
      if (!autre) return;
    }
    if (micro.occupe) return;
    enVoix = slot;
    dire('');
    try {
      const demande = micro.enregistrer();
      peindreVoix();
      if (await demande) finVoix = setTimeout(finirVoix, DUREE_VOIX_MS);
      else enVoix = null;
    } catch {
      enVoix = null;
      noter('life_voice_failed');
      dire(T('voiceMicOff'));
    }
    peindreVoix();
  };

  // --- La photo ---
  const choisirPhoto = async (slot, photo) => {
    let blob;
    try { blob = await resizePhoto(photo); } catch {
      noter('life_photo_failed'); // A07-60
      dire('Cette image n’a pas pu être lue. Essayez-en une autre.');
      return;
    }
    if (await garder(slot, { photoBlob: blob })) await redessiner();
  };

  const image = (blob, alt) => {
    const url = URL.createObjectURL(blob);
    urls.add(url);
    return h('img', { src: url, alt });
  };

  const makeSlot = (def) => {
    const rec = records.get(def.id) || {};
    const media = h('div', { class: 'clinic-life-media' }, rec.photoBlob ? image(rec.photoBlob, T(def.key)) : null);
    const actions = h('div', { class: 'row wrap' });

    // A07-30 : le titre d'abord, puis le texte du parent dit tel quel. Collés, ils n'étaient plus dits du tout en darija et en arabe.
    actions.append(btn(`🔊 ${T(def.key)}`, async () => {
      const titre = aSesMots(ctx.lang) || ctx.lang === 'ar' ? T(def.key) : def.sayFr;
      if (await speak(titre) === COUPE) return;
      const text = records.get(def.id)?.text;
      if (text) speak(text, { duParent: true });
    }, 'ghost tiny'));

    if (rec.audioBlob) actions.append(btn(T('lifePlay'), () => { playBlob(rec.audioBlob); }, 'ghost tiny'));
    else actions.append(h('span', { class: 'note' }, T('lifeNoVoice')));

    let input = null;
    if (ctx.parent) {
      const fileInput = h('input', { type: 'file', accept: 'image/*', class: 'hidden-file' });
      fileInput.onchange = () => {
        const photo = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (photo) choisirPhoto(def.id, photo);
      };
      const voiceBtn = btn(T('lifeAddVoice'), () => { toucherVoix(def.id); }, 'ghost tiny');
      boutonsVoix.set(def.id, voiceBtn);
      actions.append(btn(T('lifeAddPhoto'), () => fileInput.click(), 'ghost tiny'), voiceBtn, fileInput);
      input = h('textarea', { class: 'clinic-life-text', rows: 2, placeholder: T(def.key) });
      input.value = ecrits.get(def.id) ?? rec.text ?? '';
      input.onchange = () => { garderTexte(def.id, input.value); };
      champs.set(def.id, input);
    } else {
      actions.append(h('span', { class: 'note' }, T('lifeParentOnly')));
    }

    return h('section', { class: 'clinic-life' },
      !ctx.parent && rec.text ? h('p', { translate: 'no' }, rec.text) : null,
      h('h3', {}, `${def.emoji} ${T(def.key)}`), media, actions, input);
  };

  // A07-31 : les dessins gardés depuis l'ardoise se revoient ici, le plus récent en premier.
  const makeDrawings = () => {
    const list = [...records.values()].filter((rec) => estDessin(rec) && rec.photoBlob).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return list.length ? h('section', { class: 'clinic-life' }, h('h3', {}, T('draw')),
      list.map((rec) => h('div', { class: 'clinic-life-media' }, image(rec.photoBlob, T('draw'))))) : null;
  };

  const render = () => {
    libererPhotos(); // A07-61
    champs.clear();
    boutonsVoix.clear();
    body.replaceChildren(...[...LIFE_SLOTS.map(makeSlot), makeDrawings(), flash].filter(Boolean));
    peindreVoix();
  };
  const redessiner = async () => {
    await garderTextes();
    if (root.isConnected && lu) render();
  };

  ctx.onLeave(() => {
    clearTimeout(finVoix);
    enVoix = null;
    Promise.resolve(micro.fermer()).catch(() => noter('life_mic_close_failed'));
    garderTextes();
    champs.clear();
    libererPhotos();
  });
  // A07-37 : le cadenas change pendant que le cahier est ouvert. Les boutons de l'adulte partent tout de suite ;
  // la voix en cours et le texte tapé sont gardés.
  ctx.onParentChange = () => {
    if (!lu) return;
    garderTextes().then(() => { if (root.isConnected) render(); });
    if (micro.ouvert) finirVoix();
    else if (micro.occupe) { enVoix = null; micro.fermer(); }
    render();
  };

  root.demarrer = () => getAllLifeBook().then((all) => {
    (all || []).forEach((rec) => { if (rec && rec.slot) records.set(rec.slot, rec); });
    lu = true;
    if (root.isConnected) render();
  }).catch(() => {
    // Sans lecture, écrire effacerait ce qui est gardé : le cahier reste fermé et le dit.
    noter('life_read_failed');
    dire('Le cahier ne peut pas être lu pour le moment. Revenez en arrière, puis rouvrez-le.');
    body.replaceChildren(flash);
  });
  return root;
}
