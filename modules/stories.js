// v7.1 : histoires sociales (inspirées de la méthode de Carol Gray) : une page à la fois, une image, une phrase simple et positive.
// Le parent remplace les images par ses vraies photos (visual_overrides « story:<id>:<pid> ») et enregistre sa voix.
// Lot AL (A15-47) : `pid` est l'identifiant de la page. Une page d'avant garde son ancien numéro comme pid : aucune photo à déplacer.
// Tout reste dans le téléphone (réglage « stories »).
// stories.js — histoires sociales : lecture page par page, éditeur parent, photos et voix du parent.
// v10.62 : en-tête de documentation ajouté.
// Dépendances : ../db.js, ./util.js, ../speech.js, ../media.js, ./capteurs.js, ./deux-touchers.js, ./visuals.js, ./aba.js, ./friends.js,
//   ./section-i18n.js, ./accord-enfant.js, ./error-log.js.
// API exportée : DEFAULT_STORIES, histoiresRemises, storiesView.
// État partagé : aucun (reçoit ctx.isParent(), ctx.lang() et ctx.onCleanup()).
// Journal erreurs : histoires illisibles ou non enregistrées, micro refusé, autocollant non donné, photo non effacée.
// Tests : tools/test-lot-al-a15.mjs, tools/test-partie-2-c.mjs (le conseil avant une photo).
import * as db from '../db.js';
import { h, btn, uid, skeletonTiles } from './util.js';
import { speak, playBlob, stopSpeaking } from '../speech.js';
import { playClap, canRecord } from '../media.js';
import { creerMicro, sonGarde } from './capteurs.js';
import { deuxTouchers } from './deux-touchers.js';
import { renderVisual, clearVisual, hasPhoto } from './visuals.js';
import { firstName } from './aba.js';
import { unlockFriendSticker } from './friends.js';
import { tx, storyLabel } from './section-i18n.js';
import { accordHistoire, PHRASES_HISTOIRE } from './accord-enfant.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const STORIES_KEY = 'stories';
const A_REMPLIR = ['Écrivez ici la première phrase.', 'Nouvelle phrase.'];
const P = (emoji, text, dr = '') => ({ emoji, text, dr, audio: null });

export const DEFAULT_STORIES = () => [
  { id: 'docteur', emoji: '🩺', title: 'Je vais chez le docteur', pages: [
    P('🚗', 'Aujourd’hui, je vais chez le docteur avec Papa ou Maman.', 'Lyoum ghadi nemchi l tbib.'),
    P('🪑', 'Dans la salle d’attente, j’attends sur une chaise. Je peux regarder un livre.', 'Ntsenna f l kursi.'),
    P('🩺', 'Le docteur écoute mon cœur. C’est froid, mais ça ne fait pas mal.', 'Tbib kaysme3 l9elbi.'),
    P('👄', 'Il regarde dans ma bouche et dans mes oreilles. J’ouvre grand la bouche.', 'N7el fommi.'),
    P('🙂', 'Le docteur m’aide à rester en bonne santé.', 'Tbib kay3awenni.'),
    P('🌟', 'C’est fini ! Je suis fière de moi.', 'Salina! Bravo 3liya!'),
  ] },
  { id: 'coiffeur', emoji: '💇‍♀️', title: 'Je vais chez le coiffeur', pages: [
    P('🏪', 'Je vais chez le coiffeur pour couper mes cheveux.', 'Ghadi n9ess cha3ri.'),
    P('🪑', 'Je m’assois sur le grand fauteuil.', 'Ngles f l kursi.'),
    P('✂️', 'Les ciseaux font un petit bruit. Ça ne fait pas mal.', 'L m9ess kaydir sout sghir.'),
    P('💨', 'Le séchoir souffle de l’air chaud. Je peux fermer les yeux.', 'Nsedd 3ayniya.'),
    P('🪞', 'Je regarde dans le miroir. Mes cheveux sont jolis !', 'Cha3ri zwin!'),
  ] },
  { id: 'courses', emoji: '🛒', title: 'On fait les courses', pages: [
    P('🛒', 'Nous allons au supermarché avec la liste.', 'Ghadi ntqdaw.'),
    P('🧍', 'Je reste à côté de Maman ou Papa et je tiens le chariot.', 'Nb9a 7da Mama.'),
    P('🔊', 'Il peut y avoir du bruit et du monde. Je peux mettre mon casque.', 'Ila kan sda3, nlbes l casque.'),
    P('🍎', 'Je peux choisir un fruit et le mettre dans le chariot.', 'Nkhtar fakya.'),
    P('💳', 'On attend à la caisse. Ensuite on rentre à la maison.', 'Ntsennaw w nrj3ou l dar.'),
  ] },
  { id: 'bruit', emoji: '🔊', title: 'Quand il y a un gros bruit', pages: [
    P('🔊', 'Parfois, il y a un gros bruit. Ça peut me faire peur.', 'Mrat kayn sda3 kbir.'),
    P('🎧', 'Je peux mettre mes mains sur mes oreilles ou mon casque.', 'N7et ydiya 3la wdniya.'),
    P('🫁', 'Je respire doucement : j’inspire, je souffle.', 'Ntnffes b chwiya.'),
    P('🤝', 'Je peux dire « Aide-moi » ou « J’ai peur ».', 'Ngoul 3awnni.'),
    P('🙂', 'Le bruit s’arrête. Je suis en sécurité.', 'Sda3 sala. Ana labas.'),
  ] },
  { id: 'ecole_inclusion', emoji: '🏫', title: 'À l’école avec mes camarades (Inclusion)', pages: [
    P('👧', 'À l’école, chaque enfant apprend à sa façon. Moi, j’utilise parfois des images pour parler.', 'F l medrasa, kanhder b tsawer.'),
    P('🎧', 'Quand la classe est trop bruyante, je peux mettre mon casque pour protéger mes oreilles.', 'Ila kan sda3, kandir l casque.'),
    P('📅', 'Mon planning visuel m’aide à savoir ce qu’on fait maintenant et ensuite.', 'Planning kay3awenni n3ref chnou jay.'),
    P('🤝', 'Mes camarades peuvent me montrer les jeux et attendre ma réponse calmement.', 'S7abi kaytsennawni b chwiya.'),
    P('🌟', 'Ensemble, on est une belle équipe dans la classe !', 'M3an, 7na ferq zwina f l klas!'),
  ] },
  { id: 'fratrie_jeu', emoji: '👭', title: 'Jouer avec ma sœur (Fratrie)', pages: [
    P('👭', 'Ma sœur et moi, on aime passer de bons moments ensemble.', 'Ana w khti kanl3bou bjouj.'),
    P('⏳', 'Chacune son tour : d’abord toi, ensuite moi, avec le sablier.', 'Marra lik, marra liya.'),
    P('🗣️', 'Si je veux un jouet ou une pause, je le demande avec ma carte ou mes mots.', 'Ila bghit chi 7aja, kantlebha b l karta.'),
    P('🫂', 'On se respecte et on reste calmes même quand on n’est pas d’accord.', 'Kan7tarmo b3diyatna.'),
  ] },
];

const noteErreur = (code, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/stories.js', sev });
const donnerBouma = () => unlockFriendSticker('bouma').catch(() => noteErreur('caught_autocollant_bouma'));

// Ce que l'application a écrit. Tout autre texte vient du parent : il est montré et dit tel quel (A03-13, A15-50, A19-04).
const DORIGINE = new Map(DEFAULT_STORIES().map((s) => [s.id, s]));
const PHRASES_DORIGINE = new Set([...A_REMPLIR, ...PHRASES_HISTOIRE, ...DEFAULT_STORIES().flatMap((s) => s.pages.flatMap((p) => [p.text, p.dr]))]);
const titreDuParent = (story) => DORIGINE.get(story.id)?.title !== story.title;
const titre = (story, lang) => h('span', titreDuParent(story) ? { translate: 'no' } : {}, titreDuParent(story) ? story.title : storyLabel(story, lang));

// Chaque page reçoit un identifiant. Celle qui n'en a pas prend son numéro de place, sous lequel sa photo est déjà rangée.
function avecPid(story) {
  const pages = (Array.isArray(story.pages) ? story.pages : []).filter(Boolean);
  const pris = new Set(pages.map((p) => p.pid).filter(Boolean));
  return { ...story, pages: pages.map((p, i) => {
    if (p.pid) return p;
    const pid = pris.has(String(i)) ? uid('page') : String(i);
    pris.add(pid);
    return { ...p, pid };
  }) };
}
const histoireDorigine = (id) => avecPid(DORIGINE.get(id));

async function loadStories() {
  const lues = await db.getSetting(STORIES_KEY);
  const saved = (Array.isArray(lues) ? lues : []).filter((s) => s && s.id);
  const ids = new Set(saved.map((s) => s.id));
  return [...saved.map(avecPid), ...DEFAULT_STORIES().map(avecPid).filter((d) => !ids.has(d.id))];
}
const clePhoto = (story, page) => `story:${story.id}:${page.pid}`;
// actuelle : l'histoire telle qu'elle est écrite maintenant, pour le conseil avant la photo (n° 703) : la phrase, sa darija, et le titre (« Je prends mon bain »).
const pageVisual = (story, page, actuelle = () => story) => renderVisual({ vkey: clePhoto(story, page), emoji: page.emoji, label: page.text }, { conseil: () => {
  const maintenant = actuelle() || story; const p = maintenant.pages.find((x) => x.pid === page.pid) || page;
  return [maintenant.title, p.text, p.dr];
} });
// Seulement un vrai son : une ancienne sauvegarde a pu laisser {} à sa place (A02-07), et un enregistrement vide rendait la page muette (A15-44).
const voixDe = (page) => (page.audio instanceof Blob ? sonGarde(page.audio) : null);

async function readPage(page, lang) {
  stopSpeaking();
  const voix = voixDe(page);
  if (voix) {
    if (await playBlob(voix) !== false) return; // dit, ou coupé exprès
    noteErreur('caught_histoire_voix_illisible');
  }
  const texte = accordHistoire(lang === 'dr' && page.dr ? page.dr : page.text);
  await speak(texte, PHRASES_DORIGINE.has(texte) ? {} : { lang: 'fr', enFrancais: true });
}

// « Remettre les histoires d'origine » (A15-45) : les six histoires de l'application reprennent leurs phrases et leurs dessins.
// Celles du parent restent. Une voix enregistrée reste sur sa phrase ; `voixPerdues` compte celles dont la phrase n'existe plus.
export function histoiresRemises(stories) {
  const avant = new Map(stories.map((s) => [s.id, s]));
  let voixPerdues = 0;
  const remises = [...DORIGINE.keys()].map((id) => {
    const voix = (avant.get(id)?.pages || []).filter(voixDe);
    const pages = histoireDorigine(id).pages.map((page) => {
      const i = voix.findIndex((p) => p.text === page.text);
      return i < 0 ? page : { ...page, audio: voix.splice(i, 1)[0].audio };
    });
    voixPerdues += voix.length;
    return { ...histoireDorigine(id), pages, masquee: false, updatedAt: Date.now() };
  });
  return { voixPerdues, stories: [...remises, ...stories.filter((s) => !DORIGINE.has(s.id))] };
}

const PAS_ENREGISTRE = '⚠️ Pas enregistré : la mémoire du téléphone est peut-être pleine. Vos phrases restent à l’écran. Libérez de la place, puis touchez « Terminé ».';

// ctx : { isParent(), lang(), onCleanup(fn) }
export function storiesView(ctx) {
  const alerte = h('p', { class: 'note', role: 'status', hidden: true });
  let message = '';
  const avis = (texte = '') => { message = texte; alerte.textContent = texte; alerte.hidden = !texte; };
  const root = h('div', { class: 'stories' }, skeletonTiles(6, tx('loading', ctx.lang())));
  // Un avis ne suit pas le parent d'un écran à l'autre, sauf « pas enregistré », qui reste jusqu'à une écriture réussie.
  const montrer = (...contenu) => { if (message !== PAS_ENREGISTRE) avis(); root.replaceChildren(alerte, ...contenu); };
  let stories = [];
  let boumaTimer = 0;
  const clearBoumaTimer = () => { if (boumaTimer) { clearTimeout(boumaTimer); boumaTimer = 0; } };

  // ---------- Enregistrement ----------
  // Lot AL (A15-42, A15-49) : l'histoire change tout de suite en mémoire, puis elle est écrite. Les écritures passent l'une après
  // l'autre et ne touchent qu'à l'histoire modifiée. Si le téléphone refuse, le texte reste à l'écran et le parent est prévenu.
  const aEcrire = new Set(); // histoires modifiées, pas encore écrites
  let file = Promise.resolve(true);
  const histoire = (id) => stories.find((s) => s.id === id);
  const modifier = (id, patch) => {
    stories = stories.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s));
    aEcrire.add(id);
  };
  const modifierPage = (id, pid, patch) => modifier(id, { pages: histoire(id).pages.map((p) => (p.pid === pid ? { ...p, ...patch } : p)) });
  const dansLaFile = (ecrire) => {
    file = file.then(ecrire).then(() => { if (message === PAS_ENREGISTRE) avis(); return true; }, () => {
      noteErreur('caught_histoire_non_enregistree', 'error');
      avis(PAS_ENREGISTRE);
      return false;
    });
    return file;
  };
  const enregistrer = () => {
    if (!aEcrire.size) return file;
    return dansLaFile(async () => {
      const ids = [...aEcrire];
      if (!ids.length) return; // déjà écrites par l'enregistrement d'avant
      const versions = new Map(ids.map((id) => [id, histoire(id)]).filter(([, s]) => s));
      await db.updateSetting(STORIES_KEY, (gardees) => {
        const base = Array.isArray(gardees) && gardees.length ? gardees.filter(Boolean) : stories;
        const connues = new Set(base.map((s) => s.id));
        return [...base.map((s) => versions.get(s.id) || s), ...[...versions.values()].filter((s) => !connues.has(s.id))];
      });
      for (const [id, version] of versions) if (histoire(id) === version) aEcrire.delete(id);
    });
  };

  // ---------- Voix ----------
  // Lot AL (A15-43) : un seul micro pour l'écran. La voix en cours est gardée quand on quitte, et une phrase corrigée ne l'arrête pas.
  const micro = creerMicro();
  let enCours = null; // { id, pid, dessiner } de la page enregistrée en ce moment
  const finirVoix = async () => {
    const cible = enCours;
    enCours = null;
    const son = sonGarde(await micro.fermer()); // ferme aussi une demande de micro encore en attente
    if (!cible) return;
    if (son && histoire(cible.id)) {
      modifierPage(cible.id, cible.pid, { audio: son });
      enregistrer();
    } else avis('Rien entendu : recommencez');
    cible.dessiner();
  };
  ctx.onCleanup(() => { stopSpeaking(); clearBoumaTimer(); finirVoix(); enregistrer(); });

  // ---------- Liste ----------
  const list = () => {
    clearBoumaTimer();
    const visibles = stories.filter((s) => !s.masquee && s.pages.length);
    const remettre = deuxTouchers({ delai: 6000 });
    montrer(
      h('p', { class: 'note' }, tx('storiesIntro', ctx.lang(), { name: firstName(ctx.lang()) })),
      h('div', { class: 'section-grid' }, visibles.map((story) => h('button', { type: 'button', class: 'section-tile big', onclick: () => reader(story.id, 0) },
        h('span', { class: 'emoji' }, story.emoji), titre(story, ctx.lang())))),
      ctx.isParent() ? h('div', { class: 'row' },
        btn('➕ Nouvelle histoire', () => {
          const story = avecPid({ id: uid('story'), emoji: '📖', title: 'Mon histoire', pages: [P('⭐', A_REMPLIR[0])] });
          stories = [...stories, story];
          modifier(story.id, {});
          enregistrer();
          editor(story.id);
        }, 'primary'),
        btn('↺ Remettre les histoires d’origine', (e) => {
          const b = e.target;
          const { voixPerdues } = histoiresRemises(stories);
          if (!remettre.confirme({
            montrer: () => {
              b.textContent = 'Confirmer la remise à zéro ?';
              avis(voixPerdues ? `Les six histoires de l’application reprennent leur texte. Vos histoires restent. Voix effacées, car leur phrase n’existe plus : ${voixPerdues}.`
                : 'Les six histoires de l’application reprennent leur texte. Vos histoires et vos voix restent.');
            },
            cacher: () => { b.textContent = '↺ Remettre les histoires d’origine'; if (b.isConnected) avis(); },
          })) return;
          stories = histoiresRemises(stories).stories;
          [...DORIGINE.keys()].forEach((id) => aEcrire.add(id));
          enregistrer();
          list();
        }, 'ghost tiny')) : null);
  };

  // ---------- Lecture ----------
  function reader(id, index) {
    const story = histoire(id);
    if (!story || !story.pages.length) { list(); return; }
    // === [DEBUT MODIF v10.5 : 4.22 · F08 — Déblocage de Bouma le hibou après 20 secondes de lecture d'une histoire] ===
    if (index === 0 && !boumaTimer) {
      boumaTimer = setTimeout(() => {
        boumaTimer = 0;
        if (!ctx.isParent()) donnerBouma();
      }, 20000);
    }
    // === [FIN MODIF v10.5 : 4.22 · F08] ===
    const lang = ctx.lang();
    const page = story.pages[index];
    const last = index === story.pages.length - 1;
    // 11.07 (réponse 25) : « Je suis fier de moi » pour un garçon. Ce qui est rangé et ce que le parent a écrit ne changent pas.
    const label = accordHistoire(lang === 'dr' && page.dr ? page.dr : page.text);
    const enFrancais = accordHistoire(page.text);
    const telQuel = (texte) => (PHRASES_DORIGINE.has(texte) ? null : 'no'); // la phrase du parent n'est pas traduite à moitié
    // Lot AL (R3-08) : la page est relue au moment du toucher. La voix du parent finit de s'écrire juste après « Terminé » ;
    // avec la page d'avant, la voix du téléphone parlait à sa place.
    const pageActuelle = (i) => histoire(id)?.pages[i] || story.pages[i];
    const go = (i) => { reader(id, i); readPage(pageActuelle(i), ctx.lang()); };
    montrer(
      h('div', { class: 'row' }, btn(tx('allStories', lang), list, 'ghost'), ctx.isParent() ? btn('✏️ Modifier', () => editor(id), 'ghost') : null),
      h('h3', {}, `${story.emoji} `, titre(story, lang)),
      h('button', { type: 'button', class: 'big-card story-page', onclick: () => readPage(pageActuelle(index), ctx.lang()) }, pageVisual(story, page),
        h('span', { class: 'label', translate: telQuel(label) }, label), lang === 'dr' && page.text && page.dr ? h('small', { translate: telQuel(enFrancais) }, enFrancais) : null),
      h('div', { class: 'order-slots' }, story.pages.map((_, j) => h('span', { class: `order-slot${j <= index ? ' on' : ''}` }, String(j + 1)))),
      h('div', { class: 'row center' },
        index > 0 ? btn('◀', () => go(index - 1), 'ghost big-arrow') : null,
        last ? btn(tx('storyFinished', lang), () => {
          if (!ctx.isParent()) donnerBouma();
          playClap();
          speak(tx('storyFinishedPraise', lang));
          list();
        }, 'primary') : btn(tx('nextPage', lang), () => go(index + 1), 'primary')));
  }

  // ---------- Éditeur ----------
  // Un bouton qui efface : la question d'abord, l'effacement au deuxième toucher (A15-48, A08-37).
  const effaceur = (texte, question, faire) => {
    const garde = deuxTouchers();
    return btn(texte, (e) => {
      const b = e.target;
      if (garde.confirme({ montrer: () => { b.textContent = question; }, cacher: () => { b.textContent = texte; } })) faire();
    }, 'ghost tiny');
  };
  const effacerPhotos = (cles) => cles.filter(hasPhoto).forEach((cle) => clearVisual(cle).catch(() => noteErreur('caught_histoire_photo_non_effacee')));

  async function supprimerHistoire(id) {
    const story = histoire(id);
    if (DORIGINE.has(id)) {
      // Lot AL (A15-46) : une histoire de l'application supprimée reste cachée ; avant, elle revenait à chaque ouverture.
      // Ses pages et la voix du parent restent dans le téléphone : « Remettre les histoires » les rend.
      modifier(id, { masquee: true });
      await enregistrer();
    } else {
      const ok = await dansLaFile(() => db.updateSetting(STORIES_KEY, (gardees) => (Array.isArray(gardees) ? gardees.filter((s) => s && s.id !== id) : undefined)));
      if (!ok) return;
      stories = stories.filter((s) => s.id !== id);
      aEcrire.delete(id);
      effacerPhotos(story.pages.map((p) => clePhoto(story, p)));
    }
    list();
  }

  function editor(id) {
    if (!ctx.isParent()) { reader(id, 0); return; }
    const story = histoire(id);
    if (!story) { list(); return; }
    // La saisie va en mémoire à chaque lettre et dans le téléphone quand le champ est quitté. L'éditeur n'est redessiné que si
    // les pages changent : avant, la phrase tapée juste avant « Ajouter une page » était perdue.
    const input = (value, retenir, attrs = {}) => h('input', { value: value || '', ...attrs, oninput: (e) => retenir(e.target.value), onchange: (e) => { retenir(e.target.value); enregistrer(); } });
    const pages = (changer) => { modifier(id, { pages: changer(histoire(id).pages) }); enregistrer(); editor(id); };
    const supprimerPage = async (page) => {
      if (enCours?.pid === page.pid) { enCours = null; micro.fermer(); }
      modifier(id, { pages: histoire(id).pages.filter((p) => p.pid !== page.pid) });
      const ecrit = enregistrer();
      editor(id);
      if (await ecrit) effacerPhotos([clePhoto(story, page)]);
    };
    const etape = (page, i) => {
      const { pid } = page;
      let image = pageVisual(story, page, () => histoire(id));
      const phrase = (patch) => {
        const avant = histoire(id).pages.find((p) => p.pid === pid);
        modifierPage(id, pid, patch);
        if (avant && voixDe(avant)) avis('La darija et votre voix disent peut-être encore l’ancien texte : vérifiez-les.');
      };
      return h('div', { class: 'ed-step' },
        h('div', { class: 'ed-step-head' }, h('span', { class: 'ed-num' }, String(i + 1)), image,
          h('div', { class: 'row' },
            btn('↑', () => { if (i) pages((liste) => { const p = [...liste]; [p[i - 1], p[i]] = [p[i], p[i - 1]]; return p; }); }, 'ghost tiny'),
            story.pages.length > 1 ? effaceur('🗑', 'Confirmer 🗑 ?', () => supprimerPage(page)) : null)),
        h('div', { class: 'ed-grid' },
          h('label', { class: 'ed-field' }, h('span', {}, 'Image'), input(page.emoji, (v) => {
            modifierPage(id, pid, { emoji: v });
            const neuve = pageVisual(story, { ...page, emoji: v }, () => histoire(id));
            image.replaceWith(neuve);
            image = neuve;
          }, { maxlength: 8 })),
          h('label', { class: 'ed-field' }, h('span', {}, 'Phrase (français)'), input(page.text, (v) => phrase({ text: v }))),
          h('label', { class: 'ed-field' }, h('span', {}, 'Darija'), input(page.dr, (v) => modifierPage(id, pid, { dr: v })))),
        voiceButton(id, pid));
    };
    montrer(
      h('div', { class: 'row' }, btn('✔ Terminé', () => { finirVoix(); enregistrer(); reader(id, 0); }, 'primary'),
        effaceur('🗑 Supprimer l’histoire', 'Confirmer la suppression ?', () => { finirVoix(); supprimerHistoire(id); })),
      h('div', { class: 'ed-grid' }, h('label', { class: 'ed-field' }, h('span', {}, 'Titre'), input(story.title, (v) => modifier(id, { title: v }))),
        h('label', { class: 'ed-field' }, h('span', {}, 'Image du titre'), input(story.emoji, (v) => modifier(id, { emoji: v }), { maxlength: 8 }))),
      h('p', { class: 'note' }, '📷 sur l’image : mettre une vraie photo (le cabinet du docteur, le coiffeur du quartier…). Phrases courtes, positives, au « je ».'),
      h('div', { class: 'ed-steps' }, story.pages.map(etape)),
      btn('➕ Ajouter une page', () => pages((liste) => [...liste, { ...P('⭐', A_REMPLIR[1]), pid: uid('page') }]), 'primary'));
  }

  function voiceButton(id, pid) {
    if (!canRecord()) return h('span', { class: 'note' }, 'Micro indisponible');
    const ligne = h('div', { class: 'row' });
    const dessiner = () => {
      const page = histoire(id)?.pages.find((p) => p.pid === pid);
      if (!page) return;
      const voix = voixDe(page);
      const actif = enCours && enCours.id === id && enCours.pid === pid;
      if (actif) enCours.dessiner = dessiner;
      const rec = btn(actif ? '⏹ Arrêter' : (voix ? '🎙️ Réenregistrer ma voix' : '🎙️ Enregistrer ma voix'), async () => {
        const memePage = enCours && enCours.id === id && enCours.pid === pid;
        if (enCours) await finirVoix();
        if (memePage || micro.occupe) return;
        stopSpeaking();
        try {
          if (!await micro.enregistrer()) return;
        } catch {
          noteErreur('caught_histoire_micro_refuse');
          rec.textContent = 'Micro refusé';
          return;
        }
        enCours = { id, pid, dessiner };
        dessiner();
      }, 'ghost tiny');
      if (actif) rec.classList.add('recording');
      ligne.replaceChildren(rec, voix ? btn('▶', () => playBlob(voix), 'ghost tiny') : null,
        voix ? effaceur('✖', 'Confirmer 🗑 ?', () => { modifierPage(id, pid, { audio: null }); enregistrer(); dessiner(); }) : null);
    };
    dessiner();
    return ligne;
  }

  loadStories().then((s) => { stories = s; list(); }).catch((e) => {
    noteErreur('caught_histoires_illisibles', 'error');
    montrer(h('p', { class: 'note' }, `Histoires indisponibles : ${e.message}`));
  });
  return root;
}
