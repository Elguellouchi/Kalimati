// cahier-de-vie.js — « Mon cahier de vie » : une page par jour, avec une photo, la voix d'un adulte et un petit texte par moment,
// plus les dessins de l'ardoise de ce jour-là.
// Lot AL : sorti de clinique.js (règle des 800 lignes) en corrigeant A07-28, 29, 30, 31, 37, 60, 61 et 71.
// 11.07 (réponse 51) : une page par jour. Avant, la photo du jour remplaçait celle d'hier, en gardant la voix et le texte d'hier.
//   Une ligne = un moment d'un jour : « repas:2026-12-23 ». Les lignes d'avant (« repas ») n'ont pas de jour sûr : elles ne sont ni
//   changées ni datées, et forment « Ancienne page ». Seule la page ouverte est lue : un an de photos ne remplit pas la mémoire.
// Dépendances : util.js, capteurs.js, ../media.js, ../db.js, ../speech.js, clinic-mots.js, idb-crypto.js, intl-format.js, conseil-photo.js, error-log.js.
// API exportée : lifeTool(ctx), estDessin(rec), pageDe(slot), ANCIENNE.
// État partagé : aucun ; tout est dans la table life_book de l'enfant ouvert.
// Journal erreurs : LOG_TYPES.JS_RUNTIME, sans donnée personnelle.
// Tests : tools/test-lot-al-a07.mjs, tools/test-reponses-c.mjs, tools/test-partie-2-c.mjs (le conseil avant une photo).
import { h, btn, dayKey, addDays } from './util.js';
import { creerMicro, sonGarde } from './capteurs.js';
import { resizePhoto } from '../media.js';
import { deleteLifeBook, getLifeBook, getLifeBookKeys, putLifeBook } from '../db.js';
import { COUPE, playBlob, speak } from '../speech.js';
import { aSesMots } from './clinic-mots.js';
import { ILLISIBLE } from './idb-crypto.js';
import { formatDay } from './intl-format.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { conseilPhoto } from './conseil-photo.js';

const noter = (code) => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/cahier-de-vie.js', sev: 'warn' });
const DUREE_VOIX_MS = 8000;

const LIFE_SLOTS = [
  { id: 'repas', emoji: '🍽️', key: 'lifeSlot1', sayFr: 'Ce que j’ai mangé :' },
  { id: 'sortie', emoji: '🌳', key: 'lifeSlot2', sayFr: 'Où je suis allé :' },
  { id: 'aime', emoji: '💛', key: 'lifeSlot3', sayFr: 'Ce que j’ai aimé :' },
];

// « dessin » : l'ancien dessin unique, gardé avant le Lot AL. « dessin-<heure> » : un dessin par ligne.
export const estDessin = (rec) => /^dessin(?:-|$)/.test(String(rec?.slot || ''));

// La page sans jour, d'avant la 11.07 : elle se range avant tous les jours.
export const ANCIENNE = '0000';
const cleDe = (moment, jour) => (jour === ANCIENNE ? moment : `${moment}:${jour}`);
// La page d'une ligne : son jour, ou « Ancienne page ». null : une ligne que ce cahier ne connaît pas, laissée tranquille.
export function pageDe(slot) {
  const [moment, jour, trop] = String(slot).split(':');
  if (trop === undefined && LIFE_SLOTS.some((def) => def.id === moment)) return jour === undefined ? ANCIENNE : /^\d{4}-\d{2}-\d{2}$/.test(jour) ? jour : null;
  const heure = /^dessin-(\d{12,14})$/.exec(slot);
  if (heure) return dayKey(new Date(Number(heure[1])));
  return estDessin({ slot }) ? ANCIENNE : null;
}
// Rien à montrer sur cette ligne. Une photo ou une voix illisible compte : son paquet est gardé, il pourra revenir (A02-03).
const estVide = (rec) => !rec.photoBlob && !rec.audioBlob && !rec.text && !rec[ILLISIBLE];

export function lifeTool(ctx) {
  const { T } = ctx;
  const body = h('div', { class: 'clinic-life-body' });
  const flash = h('p', { class: 'note', role: 'status' }, '');
  const plein = h('p', { class: 'note', hidden: true }, 'Le téléphone est plein. Effacez une page du cahier ou une vidéo, puis réessayez.');
  const root = ctx.shell(T('life'), T('lifeSub'), body);
  const cles = new Set(); // toutes les lignes gardées, sans leur contenu
  const records = new Map(); // celles de la page ouverte
  const urls = new Set();
  const champs = new Map(); // ligne → zone de texte affichée
  const ecrits = new Map(); // ligne → texte tapé, pas encore gardé
  const boutonsVoix = new Map();
  const micro = creerMicro(); // un seul pour tout le cahier (A07-28)
  let enVoix = null; // ligne en cours d'enregistrement
  let finVoix = 0;
  let lu = false;
  let ouvert = true;
  let jour = dayKey(); // page montrée
  let jourVu = jour; // « Aujourd'hui », tel qu'il est écrit à l'écran
  let demande = 0;

  const dire = (text) => { flash.textContent = text; };
  const libererPhotos = () => { urls.forEach((url) => URL.revokeObjectURL(url)); urls.clear(); };

  // A07-71 : chaque écriture attend la précédente et repart de ce qui est gardé. Avant, la fin d'un enregistrement
  // réécrivait la ligne entière avec une vieille copie : la photo ajoutée entre-temps disparaissait.
  let file = Promise.resolve();
  const garder = (slot, change) => {
    file = file.then(async () => {
      plein.hidden = true;
      try {
        const page = pageDe(slot);
        const avant = records.get(slot) || (cles.has(slot) ? await getLifeBook(slot) : null) || { slot, day: page === ANCIENNE ? dayKey() : page };
        const next = { ...avant, ...change, updatedAt: Date.now() };
        // Un texte vidé, sans photo ni voix : la ligne s'en va, sinon ce jour resterait dans la liste sans rien à montrer.
        if (estVide(next)) { await deleteLifeBook(slot); cles.delete(slot); records.delete(slot); } else {
          await putLifeBook(next);
          cles.add(slot);
          if (page === jour) records.set(slot, next);
        }
        dire(T('lifeSaved'));
        setTimeout(() => { if (flash.textContent === T('lifeSaved')) dire(''); }, 2500);
        return true;
      } catch (error) {
        noter('life_save_failed');
        plein.hidden = error?.name !== 'QuotaExceededError';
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
  // Un texte tapé juste avant de quitter, de changer de page ou de refermer le cadenas n'est jamais perdu. Un texte refusé (téléphone
  // plein) sur une page qu'on ne montre plus est essayé de nouveau.
  const garderTextes = () => Promise.all([...new Map([...ecrits, ...[...champs].map(([slot, input]) => [slot, input.value])])]
    .map(([slot, text]) => garderTexte(slot, text)));

  // --- Les pages ---
  const pages = () => [...new Set([...cles].map(pageDe).filter(Boolean))].sort();
  // Ce qu'on peut ouvrir, dans l'ordre. L'adulte a aussi aujourd'hui et hier, même vides : on remplit souvent la page le lendemain.
  const ouvrables = () => [...new Set([...pages(), jour, ...(ctx.parent ? [dayKey(), addDays(dayKey(), -1)] : [])])].sort();
  // L'enfant arrive sur la dernière page qui a quelque chose ; l'adulte, sur la page du jour.
  const pageDepart = () => (ctx.parent ? null : pages().at(-1)) || dayKey();
  const nomDuJour = (page) => {
    if (page === ANCIENNE) return T('lifeOld');
    const date = new Date(`${page}T12:00`);
    const long = formatDay(date, ctx.lang, page.slice(0, 4) === dayKey().slice(0, 4) ? {} : { year: 'numeric' });
    if (page === dayKey()) return `${T('lifeToday')} · ${long}`;
    return page === addDays(dayKey(), -1) ? `${T('lifeYesterday')} · ${long}` : long;
  };
  const lire = async (page) => {
    const noms = [...cles].filter((slot) => pageDe(slot) === page);
    return new Map((await Promise.all(noms.map(getLifeBook))).filter(Boolean).map((rec) => [rec.slot, rec]));
  };
  const aller = async (page) => {
    demande += 1;
    const ma = demande;
    const textes = garderTextes();
    if (micro.ouvert) await finirVoix();
    else if (micro.occupe) { enVoix = null; micro.fermer(); }
    await textes;
    await file;
    try {
      const lues = await lire(page);
      if (ma !== demande || !ouvert) return;
      jour = page;
      records.clear();
      lues.forEach((rec, slot) => records.set(slot, rec));
      lu = true;
      if (root.isConnected) render();
    } catch {
      if (ma === demande && ouvert) illisible();
    }
  };
  // Le téléphone est resté sur le cahier toute la nuit : « Aujourd'hui » devient la page du nouveau jour. Sinon la photo de ce matin
  // remplacerait celle d'hier, comme avant.
  const perime = () => lu && jour === jourVu && jourVu !== dayKey();
  const auRetour = () => { if (!document.hidden && !micro.occupe && perime()) aller(dayKey()); };
  document.addEventListener('visibilitychange', auRetour);

  // Sur la page d'un autre jour, une photo ou une voix est un souvenir : on ne la remplace pas sans demander. Aujourd'hui, on recommence librement.
  const accord = (deja, question) => !deja || jour === dayKey() || window.confirm(question);

  // --- La voix de l'adulte ---
  const peindreVoix = () => boutonsVoix.forEach((button, slot) => {
    button.textContent = enVoix === slot && micro.ouvert ? T('lifeRecording') : T('lifeAddVoice');
    button.classList.toggle('recording', enVoix === slot && micro.ouvert); // 11.19 : le bouton qui arrête se voit
    button.disabled = micro.occupe && !micro.ouvert; // le téléphone demande l'autorisation : un deuxième toucher ouvrait un deuxième micro
  });
  async function finirVoix() {
    const slot = enVoix;
    if (!slot || !micro.ouvert) return;
    enVoix = null;
    clearTimeout(finVoix);
    let blob = null;
    try { blob = sonGarde(await micro.arreter()); } catch { noter('life_voice_stop_failed'); }
    if (blob) await garder(slot, { audioBlob: blob });
    else dire('Rien entendu : recommencez');
    await redessiner(); // A07-29 : le bouton repart toujours de « Ma voix »
  }
  const toucherVoix = async (moment) => {
    if (perime() && !enVoix) await aller(dayKey());
    const slot = cleDe(moment, jour);
    if (enVoix) {
      const autre = enVoix !== slot;
      await finirVoix();
      if (!autre) return;
    }
    if (micro.occupe || !accord(records.get(slot)?.audioBlob, 'Cette page a déjà une voix. La remplacer ?')) return;
    enVoix = slot;
    dire('');
    try {
      const attente = micro.enregistrer();
      peindreVoix();
      if (await attente) finVoix = setTimeout(finirVoix, DUREE_VOIX_MS);
      else enVoix = null;
    } catch {
      enVoix = null;
      noter('life_voice_failed');
      dire(T('voiceMicOff'));
    }
    peindreVoix();
  };

  // --- La photo ---
  const choisirPhoto = async (moment, photo) => {
    const page = perime() ? dayKey() : jour; // la page du toucher : on peut tourner la page pendant que la photo se prépare
    const slot = cleDe(moment, page);
    const deja = page === jour ? records.get(slot)?.photoBlob : null;
    let blob;
    try { blob = await resizePhoto(photo); } catch {
      noter('life_photo_failed'); // A07-60
      dire('Cette image n’a pas pu être lue. Essayez-en une autre.');
      return;
    }
    if (!accord(deja, 'Cette page a déjà une photo. La remplacer ?')) return;
    if (!await garder(slot, { photoBlob: blob })) return;
    if (perime()) await aller(page); else await redessiner();
  };
  const effacer = async (slot, question) => {
    if (!window.confirm(question)) return;
    if (enVoix === slot) { enVoix = null; clearTimeout(finVoix); await Promise.resolve(micro.fermer()).catch(() => noter('life_mic_close_failed')); }
    champs.delete(slot); // sinon le texte encore à l'écran serait gardé de nouveau
    ecrits.delete(slot);
    file = file.then(async () => {
      try {
        await deleteLifeBook(slot);
        cles.delete(slot);
        records.delete(slot);
        dire('Effacé.');
      } catch { noter('life_delete_failed'); dire('Pas effacé. Réessayez.'); }
    });
    await file;
    await redessiner();
  };

  const image = (blob, alt) => {
    const url = URL.createObjectURL(blob);
    urls.add(url);
    return h('img', { src: url, alt });
  };

  const makeSlot = (def) => {
    const slot = cleDe(def.id, jour);
    const rec = records.get(slot) || {};
    const media = h('div', { class: 'clinic-life-media' }, rec.photoBlob ? image(rec.photoBlob, T(def.key)) : null);
    const actions = h('div', { class: 'row wrap' });

    // A07-30 : le titre d'abord, puis le texte du parent dit tel quel. Collés, ils n'étaient plus dits du tout en darija et en arabe.
    actions.append(btn(`🔊 ${T(def.key)}`, async () => {
      const titre = aSesMots(ctx.lang) || ctx.lang === 'ar' ? T(def.key) : def.sayFr;
      const text = records.get(slot)?.text;
      if (await speak(titre) === COUPE) return;
      if (text) speak(text, { duParent: true });
    }, 'ghost tiny'));

    if (rec.audioBlob) actions.append(btn(T('lifePlay'), () => { playBlob(rec.audioBlob); }, 'ghost tiny'));
    else actions.append(h('span', { class: 'note' }, T('lifeNoVoice')));

    let input = null; let conseil = null;
    if (ctx.parent) {
      const fileInput = h('input', { type: 'file', accept: 'image/*', class: 'hidden-file' });
      fileInput.onchange = () => {
        const photo = fileInput.files && fileInput.files[0];
        fileInput.value = '';
        if (photo) choisirPhoto(def.id, photo);
      };
      const voiceBtn = btn(T('lifeAddVoice'), () => { toucherVoix(def.id); }, 'ghost tiny');
      boutonsVoix.set(slot, voiceBtn);
      actions.append(btn(T('lifeAddPhoto'), () => fileInput.click(), 'ghost tiny'), voiceBtn, fileInput);
      if (records.has(slot)) actions.append(btn('🗑️ Effacer', () => { effacer(slot, 'Effacer ce moment : la photo, la voix et le texte ? C’est pour toujours.'); }, 'ghost tiny clinic-life-erase'));
      input = h('textarea', { class: 'clinic-life-text', rows: 2, placeholder: T(def.key) });
      input.value = ecrits.get(slot) ?? rec.text ?? '';
      input.onchange = () => { garderTexte(slot, input.value); };
      // 01/01/2027 (n° 703) : seulement si le texte de l'adulte parle du bain, des toilettes ou de l'habillage. Il suit le texte pendant qu'on l'écrit.
      conseil = conseilPhoto(input.value);
      input.oninput = () => { conseil.suivre(input.value); };
      champs.set(slot, input);
    } else {
      actions.append(h('span', { class: 'note' }, T('lifeParentOnly')));
    }

    return h('section', { class: 'clinic-life' },
      !ctx.parent && rec.text ? h('p', { translate: 'no' }, rec.text) : null,
      h('h3', {}, `${def.emoji} ${T(def.key)}`), media, conseil?.ligne, actions, input);
  };

  // A07-31 : les dessins gardés depuis l'ardoise se revoient ici, sur la page de leur jour, le plus récent en premier.
  const makeDrawings = () => {
    const list = [...records.values()].filter((rec) => estDessin(rec) && rec.photoBlob).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return list.length ? h('section', { class: 'clinic-life' }, h('h3', {}, T('draw')),
      list.map((rec) => h('div', { class: 'clinic-life-media' }, image(rec.photoBlob, T('draw')),
        ctx.parent ? btn('🗑️ Effacer', () => { effacer(rec.slot, 'Effacer ce dessin ? C’est pour toujours.'); }, 'ghost tiny clinic-life-erase') : null))) : null;
  };

  // La barre des jours : une flèche de chaque côté, et pour l'adulte la liste de toutes les pages, la plus récente en haut.
  const makeDays = () => {
    const liste = ouvrables();
    const at = liste.indexOf(jour);
    const fleche = (page, key) => (page ? btn(T(key), () => { aller(page); }, 'ghost tiny') : null);
    const choix = ctx.parent && liste.length > 1 ? h('select', { class: 'clinic-life-days', 'aria-label': 'Choisir un jour', value: jour },
      [...liste].reverse().map((page) => h('option', { value: page }, nomDuJour(page)))) : null;
    if (choix) choix.onchange = () => { aller(choix.value); };
    return h('nav', { class: 'clinic-life-nav', 'aria-label': T('life') },
      choix || h('p', { class: 'clinic-life-day' }, nomDuJour(jour)),
      h('div', { class: 'row spread' }, h('span', {}, fleche(liste[at - 1], 'lifePrev')), h('span', {}, fleche(liste[at + 1], 'lifeNext'))),
      jour === ANCIENNE && ctx.parent ? h('p', { class: 'note' }, 'Cette page a été faite avant le cahier par jour. Elle reste ici.') : null);
  };

  const render = () => {
    libererPhotos(); // A07-61
    champs.clear();
    boutonsVoix.clear();
    jourVu = dayKey();
    body.replaceChildren(...[makeDays(), ...LIFE_SLOTS.map(makeSlot), makeDrawings(), flash, plein,
      ctx.parent ? h('p', { class: 'note' }, 'Le cahier reste dans ce téléphone. Il n’est pas dans la sauvegarde Kalimati.') : null].filter(Boolean));
    peindreVoix();
  };
  const redessiner = async () => {
    await garderTextes();
    if (root.isConnected && lu) render();
  };
  const illisible = () => {
    // Sans lecture, écrire effacerait ce qui est gardé : le cahier reste fermé et le dit.
    noter('life_read_failed');
    lu = false;
    champs.clear();
    dire('Le cahier ne peut pas être lu pour le moment. Revenez en arrière, puis rouvrez-le.');
    body.replaceChildren(flash);
  };

  ctx.onLeave(() => {
    clearTimeout(finVoix);
    enVoix = null;
    ouvert = false;
    document.removeEventListener('visibilitychange', auRetour);
    Promise.resolve(micro.fermer()).catch(() => noter('life_mic_close_failed'));
    garderTextes();
    champs.clear();
    libererPhotos();
  });
  // A07-37 : le cadenas change pendant que le cahier est ouvert. Les boutons de l'adulte partent tout de suite ;
  // la voix en cours et le texte tapé sont gardés.
  ctx.onParentChange = () => {
    if (!lu) return;
    const textes = garderTextes();
    let voix = null;
    if (micro.ouvert) voix = finirVoix();
    else if (micro.occupe) { enVoix = null; micro.fermer(); }
    render();
    Promise.all([textes, voix]).then(() => {
      if (!root.isConnected || !lu) return;
      // Le cadenas s'ouvre : la page du jour, prête à remplir. Il se ferme sur une page vide : la dernière qui a quelque chose.
      if (ctx.parent ? jour !== dayKey() : !pages().includes(jour)) aller(pageDepart());
      else render();
    });
  };

  root.demarrer = () => getLifeBookKeys().then((noms) => {
    (noms || []).forEach((slot) => cles.add(slot));
    return aller(pageDepart());
  }).catch(illisible);
  return root;
}
