// Garde l'application disponible sans internet.
const CACHE_VERSION = 'v11-10';
const TRIAL = /(^|\/)essai(?:\/|$)/.test(self.location.pathname);
const CACHE = TRIAL ? `kalimati-essai-${CACHE_VERSION}` : `kalimati-${CACHE_VERSION}`;
const FILES = [
  './', './index.html', './boot-guard.js', './modules/storage.js', './modules/voice-cache.js', './theme-boot.js', './style.css', './css/lot-i-coque.css', './css/lot-i-accueil-parler.css', './css/lot-i-enfant.css', './css/lot-i-parent-progres.css', './css/lot-i-pro-lancement.css', './css/lot-i-admin.css', './css/lot-i-mots-voix.css', './css/lot-i-reseau-parcours.css', './css/lot-l-coque.css', './css/lot-l-cartes.css', './css/lot-l-journee.css', './css/lot-l-parent.css', './app.js', './db.js', './data.js', './speech.js',
  './media.js', './editor.js', './backup.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png',
  './modules/util.js', './modules/drag.js', './modules/goals.js', './modules/content.js', './modules/aba.js', './modules/accord-enfant.js',
  './modules/progress.js', './modules/nour.js', './modules/timer.js', './modules/widgets.js',
  './modules/grid-layout.js', './modules/arasaac.js', './modules/spaces.js', './modules/dashboard.js',
  './modules/profil.js', './modules/visuals.js', './modules/ex-emotions.js',
  // Lot P (v10.86) : moteur pur des paliers et de la montée rapide, servi au navigateur.
  './modules/choice-level.js',
  './modules/level-engine.js',
  // Lot Q (v10.87) : outils partagés (distracteurs proches, modèle caché, aide par étape).
  './modules/lot-q.js',
  // Lot R (v10.88) : moteur d'essais fondé sur les études, séances, graphiques et consignes traduites.
  './modules/trial-engine.js', './modules/choice-trial.js', './modules/temps-acces.js', './modules/session-plan.js', './modules/goal-charts.js', './modules/goal-report.js', './modules/ex-i18n.js', './modules/lot-r-exercices.js',
  // 11.07 : essais comptés, images en cours dans un jeu, date où un objectif est atteint, et la règle d'avant (transition)
  './modules/essais-comptes.js', './modules/groupe-actif.js', './modules/objectifs-atteints.js', './modules/regles-1106.js',
  './modules/levels.js', './modules/catalog.js', './modules/content-plus.js', './modules/online-bank.js', './modules/ex-online.js', './modules/ex-next.js', './modules/ex-schedule.js', './modules/aac-plus.js', './modules/stories.js', './modules/calm.js', './modules/languages.js', './modules/locales.js', './modules/locales-data.js', './modules/amazigh-lexicon.js', './modules/amazigh-lexicon-data.js', './modules/voice-packs.js', './modules/error-log.js', './modules/db-fallback.js', './modules/storage-persist.js', './modules/app-boot.js', './modules/net-fetch.js', './modules/langues-des-jeux.js',
  './modules/schedule-day.js', './modules/schedule-editor.js', './modules/schedule-changements.js', './modules/schedule-langues.js',
  // Lot AE (v10.99) : textes et contenus arabes (chargés seulement en darija et en arabe, disponibles hors ligne).
  './modules/texte-arabe.js', './modules/filet-arabe.js', './modules/ecran-arabe.js', './modules/contenu-arabe.js', './modules/lettres-arabe.js', './modules/consignes-darija.js', './modules/mots-corriges.js', './modules/sons-par-carte.js', './modules/contenu-niveaux.js', './modules/textes-ar-1.js', './modules/textes-ar-2.js', './modules/textes-ar-3.js', './modules/textes-ar-4.js', './modules/textes-ar-5.js', './modules/textes-ar-6.js', './modules/textes-ar-7.js', './modules/textes-ar-8.js', './modules/textes-ar-9.js', './modules/textes-ar-10.js', './modules/textes-ar-11.js', './modules/textes-ar-12.js',
  // Lot T (v10.90) : compteur anonyme d'installations (un seul ping différé, aucune donnée personnelle)
  './modules/install-count.js', './modules/install-count-texts.js',
  './modules/ex-coop.js', './modules/ex-visual.js', './modules/puzzle-scene.js', './modules/images-jeux.js', './modules/articles-fr.js', './modules/arabe-repli.js', './modules/phrases-darija.js', './modules/ex-receptive.js', './modules/ex-imitation.js',
  './modules/ex-verbal.js', './modules/ex-social.js', './modules/ex-academic.js', './modules/ex-writing.js',
  './modules/ex-autonomy.js', './modules/ex-hygiene.js', './modules/hygiene-langues.js', './modules/ex-abc.js', './modules/ex-ortho.js', './modules/ortho-mots-arabe.js', './modules/ortho-report.js', './modules/atec.js', './modules/admin-beta.js', './modules/app-address.js', './modules/admin-files.js', './modules/core-vocabulary-plan.js',
  './modules/ui-icons.js', './modules/about.js', './modules/rewards-kids.js', './modules/darija-lexicon.js', './modules/friends.js', './modules/morphology.js', './modules/morphology-data.js', './modules/cloud-sync.js', './modules/cloud-cohort.js', './modules/eye-and-packs.js', './modules/version.js', './modules/network-policy.js', './modules/team-mode.js', './modules/study-mode.js', './modules/utterance-log.js', './modules/utterance-stats.js', './modules/utterance-journal.js',
  './modules/feuille-impression.js',
  './modules/section-i18n.js', './modules/section-i18n-dr.js',
  // Lot 10 : pause parent (écran figé) — fichier servi au navigateur
  './modules/pause.js', './modules/shell-pills.js',
  // Lot C (v10.73) : hub de la barre parent (six sections repliables)
  './modules/parent-hub.js',
  // Lot L (v10.82) : raccourcis de l'enfant, grandes cartes de demande, textes des 11 langues
  './modules/kid-requests.js', './modules/lot-l-i18n.js', './modules/boot-readiness.js',
  // Lot 5 : séances de mesure (100 % locales, jamais sauvegardées ni synchronisées)
  './modules/measure-session.js', './modules/measure-session-view.js',
  // Lot 6 : grille à imprimer (A4, depuis le téléphone, jamais envoyée)
  './modules/print-grid.js',
  // Lot 7 : mot de la semaine (fiches relues par un orthophoniste, gardées dans le téléphone)
  './modules/word-of-week.js', './contenu/mot-semaine.json',
  // Lot 13 : grilles au format ouvert OBF (.obf / .obz), import et export 100 % locaux
  './modules/obf.js', './modules/obf-ui.js',
  // Lot 14 : accueil guidé, fiche de réglage PDF et lien de partage (structure seule, aucun envoi)
  './modules/onboarding.js', './modules/onboarding-draft.js', './modules/profile-data.js', './modules/profile-journey.js', './modules/native-bridge.js', './modules/store-app.js', './modules/word-key.js', './modules/word-lang.js', './modules/game-words-dr.js', './modules/share-link.js', './modules/setting-sheet.js', './modules/share-ui.js',
  // Lot 15 : transfert d'une grille entre deux téléphones par QR (sans serveur, jamais photo ni voix)
  './modules/qr-code.js', './modules/qr-transfer.js', './modules/qr-ui.js',
  // Lot 11 : chiffrement au repos des photos et voix, crédits des voix, renouvellement de clé
  './modules/idb-crypto.js', './modules/credits.js', './modules/local-encryption.js',
  // v10.24 : darija en lettres arabes et arabe standard, hors ligne eux aussi
  './modules/section-i18n-dr-ar.js', './modules/section-i18n-ar.js', './modules/clinic-i18n-dr-ar.js', './modules/clinic-i18n-ar.js',
  './modules/i18n-en.js', './modules/i18n-es.js', './modules/i18n-de.js', './modules/i18n-it.js', './modules/i18n-pt.js', './modules/i18n-nl.js', './modules/i18n-tr.js', './modules/i18n-zh.js',
  // v10.15 : ateliers cliniques et leurs libellés darija (générée hors ligne par OpenAI)
  './modules/clinique.js', './modules/clinic-i18n.js', './modules/clinic-i18n-dr.js', './modules/clinic-brief.js',
  // v10.16 : espace thérapeute et fiches de suivi pseudonymisées (100 % locales)
  './modules/cabinet.js', './modules/meme-enfant.js', './modules/cabinet-patient.js', './modules/cabinet-charts.js', './modules/followup.js', './modules/followup-schema.js',
  // v10.68 : Lot Pro — comptes praticiens et super-admin (réseau seulement sur action explicite)
  './modules/pro-auth.js', './modules/pro-backend.js', './modules/pro-fiches.js', './modules/pro-cabinet.js', './modules/admin-dashboard.js',
  // Lot design J (T09, T10) : porte et tableau de bord de la console super-admin
  './modules/admin-console-screen.js',
  // v10.17 : mise à jour sans rechargement automatique
  './modules/app-update.js',
  './modules/carte-d-usine.js', './modules/lexique-core.js',
  './modules/lexique-rules.js',
  './modules/lexique-init.js',
  './modules/lexique-view.js',
  // v10.80 (Lot K, K3) : recherche du lexique chargée à la demande.
  './modules/lexique-search.js',
  './modules/lexicon-badge.js',
  // v10.69 : catégories et empreinte à l'accueil ; les six morceaux de mots restent précachés pour l'hors ligne.
  './modules/lexique-categories.js',
  './modules/lexique-data.js',
  './modules/lexique-words-1.js', './modules/lexique-words-2.js', './modules/lexique-words-3.js',
  './modules/lexique-words-4.js', './modules/lexique-words-5.js', './modules/lexique-words-6.js',
  // v10.66 : formes darija, voix du lexique et fiche parent des formes (Lot 16)
  './modules/lexique-forms-data.js', './modules/lexique-voices.js', './modules/lexique-forms.js',
  './modules/emoji-skin-tone.js', './modules/intl-format.js',
  // Lot 1 (L1-09) : alerte parent et inventaire anonyme des gros médias
  './modules/storage-warning.js',
  // Lot I (X06) : écran Stockage — jauge et trois gestes de nettoyage confirmés
  './modules/storage-screen.js',
  // Lot I (X05) : erreur douce quand une image de carte manque
  './modules/missing-visual.js',
  // Lot I (X08) : écran Socle clinique (réseau coupé, cache, base, journal)
  './modules/socle-clinic-screen.js',
  // Lot design J (E04) : filtres par famille de mots, sans déplacer les cartes
  './modules/grammar-tabs.js',
  // Lot design J (E15, E17) : fiche du mot de la semaine et page des questions
  './modules/word-week-screen.js',
  // Lot design J (P13) : réglage des voix amazighes
  './modules/amazigh-voices-screen.js',
  // Lot design J (T06) : parcours orthophonique en chronologie
  './modules/ortho-journey-screen.js',
  // Lot design J (T07, T08) : réseau — mode équipe et état de la synchronisation
  './modules/network-screen.js', './modules/sync-screen.js',
  // Lot N5 : effacement du relais serveur (deux touchers, aucune requête, aucune donnée de l'enfant)
  './modules/relay-erase.js',
  // v10.18 : migration des cartes sans identifiant historique en dur
  './modules/card-migration.js',
  // v10.23 : moteur tactile central, langue jumelle, quadrillage des émotions
  './modules/tap-engine.js', './modules/twin-language.js', './modules/mood-meter.js', './modules/coping-choices.js', './modules/invite-boot.js', './modules/text-to-picto.js', './modules/place-boards.js', './modules/scenes.js', './modules/caregiver-tips.js', './modules/child-profiles.js', './modules/children-box.js', './modules/talk-modes.js', './modules/ortho-path.js', './modules/ortho-path-data.js', './modules/trace-sound.js', './modules/model-videos.js', './modules/wardrobe-data.js', './modules/voice-mask.js', './modules/voice-mask-data.js', './modules/strip-controller.js', './modules/views.js', './modules/views-home.js', './modules/home-now.js', './modules/sky-banner.js', './modules/parent-lock.js', './modules/talk-tools.js', './modules/reading-filter.js', './modules/theme-history.js', './modules/backup-ui.js', './modules/donnees-famille.js', './modules/restauration.js', './modules/nom-fichier.js', './modules/backup-reminder.js', './modules/startup-timing.js', './modules/voice-preload.js', './modules/voice-ready.js', './modules/voice-audio.js', './modules/voice-early.js', './modules/file-voix.js', './modules/morceaux-darija.js',
  './modules/texte-dit.js', './modules/voix-telephone.js', './modules/carte-du-mot.js',
  // Lot AL : un seul micro et une seule caméra par écran, toujours refermés
  './modules/capteurs.js', './modules/widgets-jeux.js',
  './modules/deux-touchers.js', './modules/impression.js', './modules/parler-grille.js', './modules/parler-textes.js', './modules/phrase-enfant.js',
  // Lot L (L4, L5) : « Je me sens », fiche « Sur moi », sons doux du coin calme et textes du lot.
  './css/lot-l-emotions.css', './modules/feelings.js', './modules/about-me.js', './modules/calm-sounds.js',
  // Lot N1 : cotation automatique des essais (autonome / avec aide / non réussi), un seul fichier de plus
  './modules/auto-rating.js',
  // Lot N2 : défilement automatique pour contacteurs (anneau doux, réglages adulte).
  './css/lot-n-contacteurs.css', './modules/switch-scan.js', './modules/switch-scan-ui.js',
  // Lot N3 : écran « Ateliers » (miroir D.1, aimants syllabes Q.3, écriture tolérante S.1 et S.2) et sa feuille de styles
  './css/lot-n-ateliers.css', './modules/ateliers-n3-logic.js', './modules/ateliers-n3.js', './modules/atelier-miroir.js', './modules/atelier-syllabes.js', './modules/atelier-ecriture.js',
  // Lot N4 : démonstration muette au premier lancement des trois ateliers, consignes lues en français et en darija
  './css/lot-n4-ateliers.css', './modules/atelier-demo.js',
  // Lot X (v10.93) : carnet du jour, résumé 60 secondes, objectifs de période et fiches conseils.
  './css/lot-x-carnet.css', './css/lot-x-resume.css', './css/lot-x-periode.css',
  './modules/lot-x-i18n.js', './modules/carnet.js', './modules/carnet-i18n.js', './modules/carnet-ui.js',
  './modules/brief-data.js', './modules/brief-i18n.js', './modules/brief-view.js',
  './modules/focus-goals.js', './modules/focus-goals-ui.js', './modules/tips-cards.js',
  './modules/plan-file.js', './modules/cabinet-plan.js',
  // Lot AA (v10.95) : actions du cabinet, préparation du plan pour la famille et brouillons locaux.
  './css/lot-aa-plan.css', './modules/cabinet-hub-actions.js', './modules/plan-draft.js', './modules/cabinet-plan-picker.js',
  // Lot AM (v11.09) : Espace Psy, Espace orthophoniste, et le plan de chacun chez la famille.
  './css/lot-am-espaces.css', './modules/fiche-detail.js', './modules/fiche-famille.js', './modules/plan-pro.js', './modules/plan-famille.js', './modules/mots-connus.js',
  './modules/cabinet-espaces.js', './modules/cabinet-psy.js', './modules/cabinet-ortho.js', './modules/cabinet-plan-ajout.js', './modules/cabinet-echelle.js', './modules/cabinet-feuille.js',
  // v9.14 : voix des 7 Amis (Shimmer)
  './voix/dr/ami-nour-1.mp3', './voix/dr/ami-nour-2.mp3', './voix/dr/ami-fennou-1.mp3', './voix/dr/ami-fennou-2.mp3', './voix/dr/ami-fakroun-1.mp3', './voix/dr/ami-fakroun-2.mp3', './voix/dr/ami-hmama-1.mp3', './voix/dr/ami-hmama-2.mp3', './voix/dr/ami-jmimla-1.mp3', './voix/dr/ami-jmimla-2.mp3', './voix/dr/ami-mchicha-1.mp3', './voix/dr/ami-mchicha-2.mp3', './voix/dr/ami-bouma-1.mp3', './voix/dr/ami-bouma-2.mp3', './voix/fr/ami-nour-1.mp3', './voix/fr/ami-nour-2.mp3', './voix/fr/ami-fennou-1.mp3', './voix/fr/ami-fennou-2.mp3', './voix/fr/ami-fakroun-1.mp3', './voix/fr/ami-fakroun-2.mp3', './voix/fr/ami-hmama-1.mp3', './voix/fr/ami-hmama-2.mp3', './voix/fr/ami-jmimla-1.mp3', './voix/fr/ami-jmimla-2.mp3', './voix/fr/ami-mchicha-1.mp3', './voix/fr/ami-mchicha-2.mp3', './voix/fr/ami-bouma-1.mp3', './voix/fr/ami-bouma-2.mp3',
  './assets/manifest.json', './assets/images-mots.json', './modules/images-mots.js', './assets/mulberry/index.json', './assets/emoji/index.json', './assets/darija-lexicon.json',
  './assets/fonts/AtkinsonHyperlegibleNext-Regular.woff2', './assets/fonts/AtkinsonHyperlegibleNext-Bold.woff2',
  './assets/fonts/NunitoSans-400.woff2', './assets/fonts/NunitoSans-700.woff2', './assets/fonts/NunitoSans-800.woff2',
  './assets/amis/nour.svg', './assets/amis/mchicha.svg', './assets/amis/bouma.svg',
  './modules/jeux-outils.js', './modules/ex-next-ecole.js', './modules/ex-online-mots.js', // Lot AL (A12)
  // Lot AL (A04) : synchro entre téléphones (chiffrement, règles de fusion, lien, ce qu'on garde quand la clé change)
  './modules/sync-chiffre.js', './modules/sync-fusion.js', './modules/sync-lien.js', './modules/sync-oubli.js',
  './modules/conjugaison.js', './modules/genre-enfant.js', './modules/section-i18n-monde.js', // Lot AL (A19)
  './modules/enregistrer.js', './modules/textes-enfant-monde.js', './modules/ce-qui-part.js', // Lot AL (A20)
  './modules/garder-reglage.js', './modules/textes-jeux-monde.js', // Lot AL (A09)
  './modules/mots-lieux.js',
  './modules/dashboard-voix.js', './modules/progres-chiffres.js', // Lot AL (A16)
  './modules/tri-boites.js', './modules/section-i18n-emotions.js', // Lot AL (A15)
  './modules/dossiers-cabinet.js', './modules/cabinet-boites.js', './modules/cahier-de-vie.js', './modules/clinic-mots.js', // Lot AL (A07)
  // Lot AL (A01) : relecture des réglages de l'écran et vidéo d'une carte.
  './modules/relecture.js', './modules/carte-video.js',
  './modules/temps-pause.js', './modules/jeux-langues.js', // Lot AL (A11)
  './modules/consigne-dite.js', // 11.07 (réponses 2, 3 et 5)
  './modules/archive-zip.js', './modules/carte-partagee.js', './modules/imported-grids.js', // Lot AL (A18)
];

// v9.1 : pictogrammes Mulberry et émojis OpenMoji (liste dans assets/manifest.json), réutilisés depuis l'ancien cache.
async function assetFiles() {
  try {
    const response = await fetch('./assets/manifest.json', { cache: 'no-cache' });
    if (!response.ok) return [];
    const list = await response.json();
    return [...(list.mulberry || []), ...(list.kalimati || []), ...(list.emoji || [])].map((file) => `./assets/${file}`);
  } catch {
    return [];
  }
}

// Voix par défaut des cartes (voix/index.json) : mises en cache aussi, pour parler sans internet.
async function voiceFiles() {
  try {
    const response = await fetch('./voix/index.json', { cache: 'no-cache' });
    if (!response.ok) return [];
    const index = await response.json();
    // Lot AF : mêmes adresses que speech.js (voiceFile). Un son porte son empreinte (?h=…) : refait, il a une nouvelle
    // adresse, et la copie de l'ancien n'est pas reprise. Lot AL (A03-11) : le français aussi (« hf »).
    const mark = (lang, id) => {
      if (lang === 'fr') return index.hf && index.hf[id] ? `?h=${index.hf[id]}` : '';
      return index.h && index.h[id] ? `?h=${index.h[id]}` : '';
    };
    return ['fr', 'dr'].flatMap((lang) => Object.keys(index[lang] || {}).map((id) => `./voix/${lang}/${encodeURIComponent(id)}.mp3${mark(lang, id)}`));
  } catch {
    return [];
  }
}

const VOICE_LIST = `./voix/index.json?v=${CACHE_VERSION.replace('-', '.')}`;
// Lot AF : le téléphone arrête souvent le travail de fond avant la fin. À chaque ouverture, les sons
// qui manquent encore sont redemandés, six à la fois. Lot AN : les images aussi, et d'abord (elles sont légères). Avant,
// elles n'étaient demandées qu'à l'installation, toutes ensemble : une image perdue ce jour-là manquait hors ligne.
let filling = null;
function fillVoices() {
  filling = filling || (async () => {
    const cache = await caches.open(CACHE);
    const have = new Set((await cache.keys()).map((r) => r.url));
    const missing = [...await assetFiles(), ...await voiceFiles()].filter((f) => !have.has(new URL(f, self.location.href).href));
    const next = async () => { while (missing.length) { const f = missing.shift(); await cache.add(new Request(f, { cache: 'no-cache' })).catch(() => {}); } };
    await Promise.all(Array.from({ length: 6 }, next));
  })().catch(() => {}).finally(() => { filling = null; });
  return filling;
}
// Relecture R1 : jusqu'à 11.06, l'adresse d'un son français ne portait pas son empreinte. Sa copie est reprise si c'est bien le même son :
// sans cela, les cartes en français restaient muettes hors ligne jusqu'au téléchargement suivant.
async function undatedCopy(file) {
  const [address, mark] = file.split('?h=');
  if (!mark) return null;
  const old = await caches.match(address);
  if (!old) return null;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', await old.clone().arrayBuffer()));
  return [...digest.slice(0, 4)].map((byte) => byte.toString(16).padStart(2, '0')).join('') === mark ? old : null;
}
async function warmOptionalAssets(cache) {
  const missing = [];
  const reuse = async (file) => {
    const old = await caches.match(file).catch(() => null) || await undatedCopy(file).catch(() => null);
    if (old) {
      try {
        await cache.put(file, old);
        return;
      } catch { /* repli réseau après l'installation */ }
    }
    missing.push(file);
  };
  await Promise.all((await voiceFiles()).map(reuse));
  await Promise.all((await assetFiles()).map(reuse));
  await reuse('./assets/fonts/NotoSansTifinagh-Regular.woff2');
  return missing;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // v10.7.2 : fichiers de l'appli redemandés au site (pas la copie du navigateur, qui pouvait être
    // l'ancienne version et mélanger deux versions du code).
    // v10.82 : cache.addAll refuse une liste contenant deux fois le même fichier
    // (InvalidStateError) et annule toute l'installation. Un doublon dans la liste
    // ne doit jamais casser le hors ligne : on dédoublonne avant de télécharger.
    await cache.addAll([...new Set(FILES)].map((file) => new Request(file, { cache: 'no-cache' })));
    await cache.add(new Request(VOICE_LIST, { cache: 'no-cache' })).catch(() => {});
    const missing = await warmOptionalAssets(cache);
    missing.filter((file) => file.startsWith('./assets/fonts/')).forEach((file) => cache.add(file).catch(() => {}));
    fillVoices();
    // L1-08 : pas de skipWaiting à l'installation ; l'application demande l'activation en arrière-plan.
  })());
});

// L1-08 : l'application envoie SKIP_WAITING uniquement quand elle passe en arrière-plan.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

// v10.7 : les voix amazighes (packs et voix des parents) sont gardées d'une version à l'autre.
const AMAZIGH_VOICES = TRIAL ? 'kalimati-essai-amazigh-voices-' : 'kalimati-amazigh-voices-';
// Lot 0, L0-11 : une version ne supprime jamais les caches de l'autre.
const CACHE_SPACE = TRIAL ? /^kalimati-essai-v\d/ : /^kalimati-v\d/;

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && CACHE_SPACE.test(k) && !k.startsWith(AMAZIGH_VOICES)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// v10.1.2 :
// - code de l'appli (html, js, css) : réseau d'abord, mais 3 s maximum, sinon la copie gardée ;
// - voix, images, polices, listes : la copie gardée tout de suite, mise à jour en arrière-plan.
// Avant, un réseau lent pouvait laisser l'écran vide sans limite de temps.
// Seuls les fichiers de l'application sont mis en cache (pas les recherches ARASAAC).
const NETWORK_WAIT_MS = 3000;
// Lot AL (A01-12) : les modules se chargent par étages. Dès qu'un fichier a dépassé les 3 s, les suivants viennent tout de suite de la
// copie gardée, pendant 30 s : on attend une seule fois, et non une fois par étage.
const SLOW_MS = 30000;
let slowUntil = 0;
// Version de la dernière page ouverte. Une page plus récente que ce fichier (mise à jour en cours) ne reçoit pas nos vieux fichiers, sauf en
// dernier recours, et les siens ne se mélangent pas aux nôtres : la copie hors ligne reste entière, d'une seule version.
let pageVersion = CACHE_VERSION;
const versionIn = (html) => (/name="kalimati-version" content="(v[\d.]+)"/.exec(html)?.[1] || CACHE_VERSION).replace(/\./g, '-');
const isStatic = (url) => /\/(voix|assets|icons)\//.test(url.pathname) || /\.(mp3|png|jpe?g|svg|webp|woff2?|json)$/.test(url.pathname);

// v10.7 : les packs vocaux amazighs ont leur propre cache (choisi par le parent) : pas de deuxième copie ici.
const isAmazighVoice = (url) => /\/voix\/(shi|tzm|rif|zgh)\/|\/voix\/amz-/.test(new URL(url).pathname);

function saveCopy(request, response) {
  if (response && response.ok && !isAmazighVoice(request.url)) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
  }
  return response;
}

// Lot AL (A01-13) : une adresse avec « ? » (invitation, code d'équipe) n'est jamais gardée, et une page l'est sous son adresse courte.
const shortUrl = (url) => `${url.origin}${url.pathname}`;
const copyKey = (request, url) => (request.mode === 'navigate' ? shortUrl(url) : request);
function saveCode(request, url, response, version) {
  if (!response.ok || url.search || version !== CACHE_VERSION) return;
  const copy = response.clone();
  caches.open(CACHE).then((cache) => cache.put(copyKey(request, url), copy)).catch(() => {});
}
// La copie de la version demandée, ou rien.
async function rightCopy(request, url, version) {
  try {
    const name = CACHE.replace(CACHE_VERSION, version);
    if (version !== CACHE_VERSION && !(await caches.has(name))) return undefined;
    return await (await caches.open(name)).match(copyKey(request, url));
  } catch { return undefined; }
}

// v10.5 : l'iPhone demande les sons « par morceaux » (en-tête Range). On répond avec le morceau
// pris dans la copie gardée : les voix marchent aussi sans internet. Sans copie, le réseau répond.
// 11.07 : un son daté (?h=…) est le bon son, ou rien. Une ancienne version du même mot n'est jamais jouée, même sans internet.
async function otherCopy(url) {
  if (/[?&]h=/.test(url)) return null;
  return caches.match(url, { ignoreSearch: true }).catch(() => null);
}

async function rangeFromCache(request) {
  const hit = await caches.match(request.url).catch(() => null) || await otherCopy(request.url);
  if (!hit || hit.status !== 200) return fetch(request);
  try {
    const buf = await hit.clone().arrayBuffer();
    const total = buf.byteLength;
    const m = /^bytes=(\d*)-(\d*)$/.exec((request.headers.get('range') || '').trim());
    if (!m) return hit;
    let start; let end;
    if (m[1] === '') { start = Math.max(0, total - Number(m[2] || 0)); end = total - 1; } // « les N derniers octets »
    else { start = Number(m[1]); end = m[2] === '' ? total - 1 : Math.min(total - 1, Number(m[2])); }
    if (start >= total || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
    const headers = new Headers(hit.headers);
    headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
    headers.set('Accept-Ranges', 'bytes');
    headers.set('Content-Length', String(end - start + 1));
    if (!headers.get('Content-Type') && /\.mp3$/.test(new URL(request.url).pathname)) headers.set('Content-Type', 'audio/mpeg');
    return new Response(buf.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers });
  } catch {
    return hit;
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!TRIAL && /(^|\/)essai(?:\/|$)/.test(url.pathname)) return;
  if (request.headers.has('range')) {
    if (isStatic(url)) event.respondWith(rangeFromCache(request));
    return;
  }
  // v10.7.1 : les fichiers des packs amazighs viennent toujours du site (sinon « Mettre à jour » reprenait
  // l'ancienne voix gardée dans le pack). Les cartes, elles, jouent la voix gardée en mémoire : rien ne part au toucher.
  if (isAmazighVoice(request.url)) {
    event.respondWith(fetch(request, { cache: 'no-cache' }).catch(() => new Response('', { status: 503, statusText: 'Offline' })));
    return;
  }
  if (isStatic(url)) {
    if (/\/voix\/index\.json$/.test(url.pathname)) event.waitUntil(fillVoices());
    event.respondWith((async () => {
      const hit = await caches.match(request);
      if (hit && /[?&]h=/.test(url.search)) return hit; // l'empreinte garantit que c'est le bon son
      const fresh = fetch(request, { cache: 'no-cache' }).then((r) => saveCopy(request, r));
      if (hit) { event.waitUntil(fresh.catch(() => {})); return hit; }
      // v10.5 : un son ou une image manquante hors ligne renvoie une vraie erreur (plus la page d'accueil à la place).
      return fresh.catch(async () => (await otherCopy(request.url)) || new Response('', { status: 503, statusText: 'Offline' }));
    })());
    return;
  }
  event.respondWith((async () => {
    const page = request.mode === 'navigate';
    const version = page ? CACHE_VERSION : pageVersion;
    const give = (response, from = version) => { if (page) pageVersion = from; return response; };
    if (Date.now() < slowUntil) {
      const copy = await rightCopy(request, url, version);
      if (copy) return give(copy);
    }
    let found = version;
    const begun = fetch(request, { cache: 'no-cache' });
    const network = begun.then(async (response) => {
      // Lot AL (A01-12) : le fichier entier doit arriver. Avant, une coupure au milieu d'un fichier laissait l'écran vide.
      const copy = response.clone();
      if (response.ok) { const text = await response.clone().text(); if (page) found = versionIn(text); }
      saveCode(request, url, copy, found);
      return response;
    });
    // Relecture R1 : un fichier qui a commencé à arriver, et dont ce téléphone n'a pas la bonne copie, est donné au fur et à mesure. Attendre
    // sa fin puis rendre la copie d'une autre version mélangeait deux versions sur un réseau lent, pendant une mise à jour.
    const flowing = (page ? network : begun).catch(() => null);
    const wait = () => new Promise((resolve) => setTimeout(() => resolve('slow'), NETWORK_WAIT_MS));
    const first = await Promise.race([Date.now() < slowUntil ? flowing : network.catch(() => null), wait()]);
    if (first === 'slow') slowUntil = Date.now() + SLOW_MS;
    else if (first && first.ok) return give(first, found);
    // Trop lent, hors ligne, ou site en panne (erreur) : la copie gardée d'abord.
    const copy = await rightCopy(request, url, version);
    if (copy) { event.waitUntil(network.catch(() => {})); return give(copy); }
    if (first && first !== 'slow') return first;
    // v10.17 : sans copie gardée, le réseau ne peut plus bloquer indéfiniment l'ouverture
    // (c'était un écran vide sans fin sur iPhone quand une requête restait en attente).
    const late = await Promise.race([flowing, wait()]);
    if (late && late !== 'slow') return give(late, found);
    const other = await caches.match(page ? './index.html' : request); // dernier recours : une copie d'une autre version
    if (other) { event.waitUntil(network.catch(() => {})); return give(other); }
    return new Response('', { status: 504, statusText: 'Gateway Timeout' });
  })());
});
