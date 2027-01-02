// Garde l'application disponible sans internet.
const CACHE_VERSION = 'v11-21';
// Version légère (11.13). Vide dans le dépôt : ce fichier travaille alors comme jusqu'à la 11.12 (un fichier, une demande). À la publication,
// tools/paquets.mjs y écrit l'empreinte de la liste des fichiers publiés : voir « Version légère » plus bas.
const EMPREINTE = '';
const TRIAL = /(^|\/)essai(?:\/|$)/.test(self.location.pathname);
const CACHE = TRIAL ? `kalimati-essai-${CACHE_VERSION}` : `kalimati-${CACHE_VERSION}`;
const FILES = [
  './', './index.html', './boot-guard.js', './modules/demarrage.js', './modules/vieux-iphone.js', './modules/storage.js', './modules/voice-cache.js', './theme-boot.js', './style.css', './css/lot-i-coque.css', './css/lot-i-accueil-parler.css', './css/lot-i-enfant.css', './css/lot-i-parent-progres.css', './css/lot-i-pro-lancement.css', './css/lot-i-admin.css', './css/lot-i-mots-voix.css', './css/lot-i-reseau-parcours.css', './css/lot-l-coque.css', './css/lot-l-cartes.css', './css/lot-l-journee.css', './css/lot-l-parent.css', './app.js', './db.js', './data.js', './speech.js',
  './media.js', './editor.js', './backup.js', './manifest.webmanifest',
  './icons/icon-192.png', './icons/icon-512.png',
  './modules/util.js', './modules/drag.js', './modules/goals.js', './modules/content.js', './modules/aba.js', './modules/accord-enfant.js',
  './modules/progress.js', './modules/nour.js', './modules/timer.js', './modules/widgets.js',
  './modules/grid-layout.js', './modules/arasaac.js', './modules/spaces.js', './modules/dashboard.js',
  './modules/profil.js', './modules/visuals.js', './modules/sans-vraie-photo.js', './modules/conseil-photo.js', './modules/anciennes-notes.js', './modules/ex-emotions.js',
  // Lot P (v10.86) : moteur pur des paliers et de la montée rapide, servi au navigateur.
  './modules/choice-level.js',
  './modules/level-engine.js',
  // Lot Q (v10.87) : outils partagés (distracteurs proches, modèle caché, aide par étape).
  './modules/lot-q.js',
  // Lot R (v10.88) : moteur d'essais fondé sur les études, séances, graphiques et consignes traduites.
  './modules/trial-engine.js', './modules/choice-trial.js', './modules/temps-acces.js', './modules/session-plan.js', './modules/goal-charts.js', './modules/goal-report.js', './modules/ex-i18n.js', './modules/lot-r-exercices.js',
  // 11.07 : essais comptés, images en cours dans un jeu, date où un objectif est atteint, et la règle d'avant (transition)
  './modules/essais-comptes.js', './modules/groupe-actif.js', './modules/objectifs-atteints.js', './modules/regles-1106.js',
  './modules/ecrans-adulte.js', // Partie 2 (02/01/2027)
  './modules/levels.js', './modules/catalog.js', './modules/content-plus.js', './modules/online-bank.js', './modules/ex-online.js', './modules/ex-next.js', './modules/ex-schedule.js', './modules/aac-plus.js', './modules/stories.js', './modules/calm.js', './modules/languages.js', './modules/locales.js', './modules/locales-data.js', './modules/amazigh-lexicon.js', './modules/amazigh-lexicon-data.js', './modules/voice-packs.js', './modules/error-log.js', './modules/db-fallback.js', './modules/storage-persist.js', './modules/app-boot.js', './modules/net-fetch.js', './modules/langues-des-jeux.js',
  './modules/schedule-day.js', './modules/schedule-editor.js', './modules/schedule-changements.js', './modules/schedule-langues.js',
  // Lot AE (v10.99) : textes et contenus arabes (chargés seulement en darija et en arabe, disponibles hors ligne).
  './modules/texte-arabe.js', './modules/filet-arabe.js', './modules/ecran-arabe.js', './modules/contenu-arabe.js', './modules/lettres-arabe.js', './modules/consignes-darija.js', './modules/mots-corriges.js', './modules/sons-par-carte.js', './modules/contenu-niveaux.js', './modules/textes-ar-1.js', './modules/textes-ar-2.js', './modules/textes-ar-3.js', './modules/textes-ar-4.js', './modules/textes-ar-5.js', './modules/textes-ar-6.js', './modules/textes-ar-7.js', './modules/textes-ar-8.js', './modules/textes-ar-9.js', './modules/textes-ar-10.js', './modules/textes-ar-11.js', './modules/textes-ar-12.js',
  // Lot T (v10.90) : compteur anonyme d'installations (un seul ping différé, aucune donnée personnelle)
  './modules/install-count.js', './modules/install-count-texts.js',
  './modules/ex-coop.js', './modules/ex-visual.js', './modules/puzzle-scene.js', './modules/images-jeux.js', './modules/articles-fr.js', './modules/arabe-repli.js', './modules/phrases-darija.js', './modules/ex-receptive.js', './modules/ex-imitation.js',
  './modules/ex-verbal.js', './modules/ex-social.js', './modules/ex-academic.js', './modules/ex-writing.js',
  './modules/ex-autonomy.js', './modules/rappel-toilettes.js', './modules/bandeau-rappel.js', './modules/ex-hygiene.js', './modules/hygiene-langues.js', './modules/ex-abc.js', './modules/ex-ortho.js', './modules/ortho-mots-arabe.js', './modules/ortho-sons.js', './modules/compte-messages.js', './modules/ortho-report.js', './modules/atec.js', './modules/admin-beta.js', './modules/app-address.js', './modules/admin-files.js', './modules/core-vocabulary-plan.js',
  './modules/ui-icons.js', './modules/about.js', './modules/rewards-kids.js', './modules/darija-lexicon.js', './modules/friends.js', './modules/morphology.js', './modules/morphology-data.js', './modules/cloud-sync.js', './modules/cloud-cohort.js', './modules/eye-and-packs.js', './modules/version.js', './modules/network-policy.js', './modules/team-mode.js', './modules/study-mode.js', './modules/utterance-log.js', './modules/utterance-stats.js', './modules/utterance-journal.js',
  './modules/feuille-impression.js',
  './modules/section-i18n.js', './modules/section-i18n-dr.js', './modules/section-i18n-dr-latin.js', './modules/ecriture-latine.js',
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
  './modules/messages-adultes.js', './modules/fichier-recu.js', './modules/fichier-donne.js', './modules/cadenas-referme.js', './modules/etat-sauvegarde.js', // Lot 1 (11.18)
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
  './modules/langue-dite.js', './modules/darija-des-jeux.js', './modules/voix-famille.js', './modules/voix-famille-ecran.js', './modules/voix-famille-fenetre.js', // 11.19 : la voix et les mots de la famille dans les jeux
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
  './css/lot-am-espaces.css', './modules/fiche-detail.js', './modules/fiche-famille.js', './modules/plan-pro.js', './modules/plan-famille.js', './modules/mots-connus.js', './modules/mot-entier.js',
  './modules/cabinet-espaces.js', './modules/cabinet-psy.js', './modules/cabinet-ortho.js', './modules/cabinet-plan-ajout.js', './modules/cabinet-echelle.js', './modules/cabinet-feuille.js',
  // v9.14 : voix des 7 Amis (Shimmer)
  './voix/dr/ami-nour-1.mp3', './voix/dr/ami-nour-2.mp3', './voix/dr/ami-fennou-1.mp3', './voix/dr/ami-fennou-2.mp3', './voix/dr/ami-fakroun-1.mp3', './voix/dr/ami-fakroun-2.mp3', './voix/dr/ami-hmama-1.mp3', './voix/dr/ami-hmama-2.mp3', './voix/dr/ami-jmimla-1.mp3', './voix/dr/ami-jmimla-2.mp3', './voix/dr/ami-mchicha-1.mp3', './voix/dr/ami-mchicha-2.mp3', './voix/dr/ami-bouma-1.mp3', './voix/dr/ami-bouma-2.mp3', './voix/fr/ami-nour-1.mp3', './voix/fr/ami-nour-2.mp3', './voix/fr/ami-fennou-1.mp3', './voix/fr/ami-fennou-2.mp3', './voix/fr/ami-fakroun-1.mp3', './voix/fr/ami-fakroun-2.mp3', './voix/fr/ami-hmama-1.mp3', './voix/fr/ami-hmama-2.mp3', './voix/fr/ami-jmimla-1.mp3', './voix/fr/ami-jmimla-2.mp3', './voix/fr/ami-mchicha-1.mp3', './voix/fr/ami-mchicha-2.mp3', './voix/fr/ami-bouma-1.mp3', './voix/fr/ami-bouma-2.mp3',
  './assets/manifest.json', './assets/mulberry/index.json', './assets/emoji/index.json', './assets/darija-lexicon.json',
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
// qui manquent encore sont redemandés, six à la fois.
let filling = null;
function fillVoices() {
  filling = filling || (async () => {
    const cache = await caches.open(CACHE);
    const have = new Set((await cache.keys()).map((r) => r.url));
    const missing = (await voiceFiles()).filter((f) => !have.has(new URL(f, self.location.href).href));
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

let commencee = false; // type iPhone, une page rechargée aussitôt peut priver un service worker de son installation, pour toujours (modules/demarrage.js)
self.addEventListener('install', (event) => {
  commencee = true;
  if (EMPREINTE) { event.waitUntil(installerLeger()); return; }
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
    missing.filter((file) => !file.startsWith('./voix/')).forEach((file) => cache.add(file).catch(() => {}));
    fillVoices();
    // L1-08 : pas de skipWaiting à l'installation ; l'application demande l'activation en arrière-plan.
  })());
});

// L1-08 : l'application envoie SKIP_WAITING uniquement quand elle passe en arrière-plan.
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    const prendreLaPlace = () => self.skipWaiting();
    // « seul » : demandé à l'ouverture (modules/demarrage.js). Une autre fenêtre en cours d'usage garderait sa page, avec le code d'une autre version.
    if (event.data.seul) event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((pages) => (pages.length < 2 ? prendreLaPlace() : null)));
    else prendreLaPlace();
  }
  // modules/demarrage.js : la page ouverte vient-elle bien d'ici ? La version de la dernière page donnée ; la nôtre, si l'on vient de prendre la place.
  if (event.data && event.data.type === 'VERSION' && EMPREINTE) event.ports[0].postMessage({ version: pageVersion.replace(/-/g, '.'), commencee });
  if (event.data && event.data.type === 'REMPLIR') event.waitUntil(remplir());
  if (event.data && event.data.type === 'PLACE_PLEINE') copieLue = Promise.resolve({ entiere: true, oui: false });
});

// v10.7 : les voix amazighes (packs et voix des parents) sont gardées d'une version à l'autre.
const AMAZIGH_VOICES = TRIAL ? 'kalimati-essai-amazigh-voices-' : 'kalimati-amazigh-voices-';
// Lot 0, L0-11 : une version ne supprime jamais les caches de l'autre.
const CACHE_SPACE = TRIAL ? /^kalimati-essai-v\d/ : /^kalimati-v\d/;

self.addEventListener('activate', (event) => {
  // Version légère : rien n'est effacé ici. Les sons et les images de l'ancienne copie sont d'abord rangés (remplir), en arrière-plan.
  // Attendre ce rangement ici bloquerait l'ouverture ; ne rien annoncer laisserait le téléphone nous arrêter en plein travail. On se l'écrit à soi-même.
  if (EMPREINTE) { event.waitUntil(self.clients.claim()); remplir(); self.registration.active?.postMessage({ type: 'REMPLIR' }); return; }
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
  if (response && response.ok && !EMPREINTE && !isAmazighVoice(request.url)) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(request, copy)).catch(() => {});
  }
  return response;
}

// Lot AL (A01-13) : une adresse avec « ? » (invitation, code d'équipe) n'est jamais gardée, et une page l'est sous son adresse courte.
const shortUrl = (url) => `${url.origin}${url.pathname}`;
const copyKey = (request, url) => (request.mode === 'navigate' ? shortUrl(url) : request);
function saveCode(request, url, response, version) {
  if (EMPREINTE) { if (request.mode === 'navigate' && response.ok && version === CACHE_VERSION) reprendreConfiance().catch(() => {}); return; }
  if (!response.ok || url.search || version !== CACHE_VERSION) return;
  const copy = response.clone();
  caches.open(CACHE).then((cache) => cache.put(copyKey(request, url), copy)).catch(() => {});
}
// La copie de la version demandée, ou rien.
async function rightCopy(request, url, version) {
  try {
    const name = version === CACHE_VERSION ? await nomDeCopie() : CACHE.replace(CACHE_VERSION, version);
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
    return morceau(request, await hit.clone().arrayBuffer(), hit.headers) || hit;
  } catch {
    return hit;
  }
}
// Le morceau demandé, ou null si l'en-tête Range est illisible.
function morceau(request, buf, entetes) {
  const total = buf.byteLength;
  const m = /^bytes=(\d*)-(\d*)$/.exec((request.headers.get('range') || '').trim());
  if (!m) return null;
  let start; let end;
  if (m[1] === '') { start = Math.max(0, total - Number(m[2] || 0)); end = total - 1; } // « les N derniers octets »
  else { start = Number(m[1]); end = m[2] === '' ? total - 1 : Math.min(total - 1, Number(m[2])); }
  if (start >= total || start > end) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${total}` } });
  const headers = new Headers(entetes);
  headers.set('Content-Range', `bytes ${start}-${end}/${total}`);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Length', String(end - start + 1));
  if (!headers.get('Content-Type') && /\.mp3$/.test(new URL(request.url).pathname)) headers.set('Content-Type', 'audio/mpeg');
  return new Response(buf.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers });
}

// ---------- Version légère (11.13) : demander le moins possible au site ----------
// L'hébergeur compte chaque fichier demandé, même quand rien n'a changé. Jusqu'à la 11.12 : plus de 4 900 demandes pour un appareil neuf et plus de
// 300 à chaque ouverture. Trois règles, seulement quand EMPREINTE est écrite (site publié avec ses paquets, voir tools/paquets.mjs) :
//   1. ouvrir : la copie gardée, entière et d'une seule version, sans rien redemander. Le navigateur, lui, relit sw.js : s'il a changé, la nouvelle
//      version s'installe à côté, puis prend la place quand l'application passe en arrière-plan ;
//   2. mettre à jour : un fichier dont l'empreinte n'a pas changé est repris de l'ancienne copie ;
//   3. télécharger : par paquets d'environ 1 Mo, déballés ici, fichier par fichier.
// Rien n'est gardé sans que son empreinte soit la bonne : un son sort du téléphone identique, à l'octet près, à celui qui est publié.
// Le code est rangé par version (CACHE). Les sons et les images ont leur propre armoire (MEDIAS), commune à toutes les versions : une mise à jour ne les
// recopie plus, et ne demande plus deux fois leur place.
const MEDIAS = TRIAL ? 'kalimati-essai-medias' : 'kalimati-medias';
const VOIX = 'voix/index.json';
const CODE = new Set([...FILES.filter((file) => !/\.mp3$/.test(file)).map((file) => file.slice(2) || 'index.html'), VOIX]);
const COMPLET = 'paquets/complet'; // dans MEDIAS : tout ce qui est annoncé est là, pour la liste de cette empreinte. Dans CACHE : installation finie.
const PLEIN = 'paquets/plein'; // plus de place pour les sons : on ne redemande pas tout à chaque ouverture
// Dans CACHE : cette copie a le droit d'ouvrir l'application sans demander la page au site. Une version plus récente qui n'arrive pas à s'installer
// (téléphone plein, essais ratés) l'efface : effacer marche même quand plus rien ne s'écrit. L'appareil relit alors le site, comme avant la 11.13.
const CONFIANCE = 'paquets/confiance';
const RATES = 'paquets/rates'; // dans MEDIAS : combien de fois de suite l'installation de cette empreinte a raté
const REESSAI_MS = 7 * 86400000;
const TYPES = { html: 'text/html; charset=utf-8', js: 'application/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json; charset=utf-8', txt: 'text/plain; charset=utf-8', webmanifest: 'application/manifest+json', svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', woff2: 'font/woff2', mp3: 'audio/mpeg' };
// Une page sortie d'un paquet garde les protections que l'hébergeur lui donne (vercel.json) ; tools/test-version-legere.mjs compare les deux.
const PROTECTIONS = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Opener-Policy': 'same-origin', 'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()' };

const adresseDe = (chemin) => new URL(`./${chemin.split('/').map(encodeURIComponent).join('/')}`, self.location.href).href;
// « voix/fr/x.mp3 » à partir de l'adresse demandée ; null hors du dossier de l'application.
function cheminDe(adresse) {
  const { pathname } = new URL(adresse); const base = new URL('./', self.location.href).pathname;
  if (!pathname.startsWith(base)) return null;
  try { const chemin = decodeURIComponent(pathname.slice(base.length)); return chemin === '' || chemin.endsWith('/') ? `${chemin}index.html` : chemin; } catch { return null; }
}
async function conforme(octets, attendue) {
  if (!octets || !attendue) return false;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', octets));
  return Array.from(digest.subarray(0, 8), (byte) => byte.toString(16).padStart(2, '0')).join('').startsWith(attendue);
}
const reponseDe = (chemin, octets) => new Response(octets, { headers: { 'Content-Type': TYPES[/\w+$/.exec(chemin)?.[0]] || 'application/octet-stream', 'Content-Length': String(octets.byteLength), ...(/\.html$/.test(chemin) ? PROTECTIONS : {}) } });
const octetsDe = async (armoire, cle) => { const garde = await armoire.match(cle); return garde ? garde.arrayBuffer() : null; };
const texteDe = async (armoire, chemin) => { const garde = await armoire.match(adresseDe(chemin)); return garde ? garde.text() : ''; };
// Une écriture refusée, quel que soit le nom de l'erreur : « quota » chez l'un, un simple « TypeError » de disque plein chez l'autre.
const pleine = (erreur) => erreur?.copieRefusee === true;
const ranger = (armoire, cle, reponse) => armoire.put(cle, reponse).catch(() => { throw Object.assign(new Error('copie_refusee'), { copieRefusee: true }); });
const delai = (ms, valeur) => new Promise((resolve) => { setTimeout(() => resolve(valeur), ms); });
async function parGroupes(liste, nombre, faire) {
  const reste = [...liste];
  await Promise.all(Array.from({ length: nombre }, async () => { while (reste.length) await faire(reste.shift()); }));
}

// Le nom de la copie du code. Même version publiée deux fois avec un contenu différent (un lien d'essai) : un autre nom, jamais un mélange.
let nomLu = null;
function nomDeCopie() {
  nomLu = nomLu || (async () => (EMPREINTE && await caches.has(`${CACHE}+${EMPREINTE}`) ? `${CACHE}+${EMPREINTE}` : CACHE))();
  return nomLu;
}
// Une autre version s'installe, ou est prête et attend : ses copies ne sont pas à nous.
const autreEnAttente = () => { const { installing, waiting } = self.registration || {}; return Boolean(installing || waiting); };
// Les copies d'avant la nôtre. Celle d'une version plus récente, peut-être en train de se ranger, n'est jamais touchée.
const numero = (nom) => (/-v(\d+(?:-\d+)*)/.exec(nom)?.[1] || '').split('-').map(Number);
async function anciennesCopies() {
  const moi = await nomDeCopie(); const mien = numero(moi);
  const ecart = (nom) => { const autre = numero(nom); for (let i = 0; i < Math.max(autre.length, mien.length); i += 1) if ((autre[i] || 0) !== (mien[i] || 0)) return (autre[i] || 0) - (mien[i] || 0); return 0; };
  return (await caches.keys()).filter((nom) => nom !== moi && CACHE_SPACE.test(nom) && ecart(nom) <= 0);
}

let listeLue = null;
function lireListe() {
  listeLue = listeLue || (async () => {
    const garde = await (await caches.open(await nomDeCopie())).match(adresseDe(NOM_LISTE));
    return garde ? garde.json() : retrouverListe();
  })().catch(() => null).then((liste) => { if (!liste) listeLue = null; return liste; });
  return listeLue;
}
// La liste publiée avec cette version, vérifiée ; elle se range avant tout le reste. Le site a changé de version : elle n'y est plus.
const NOM_LISTE = `paquets/liste-${EMPREINTE}.json`;
async function chercherListe() {
  const reponse = await fetch(new Request(adresseDe(NOM_LISTE), { cache: 'no-store' }));
  const octets = reponse.ok ? await reponse.arrayBuffer() : null;
  if (!(await conforme(octets, EMPREINTE))) throw new Error('liste_absente');
  await rangerMalgreTout(await caches.open(await nomDeCopie()), adresseDe(NOM_LISTE), octets, NOM_LISTE);
  return JSON.parse(new TextDecoder().decode(octets));
}
// Le navigateur a effacé la copie (place, ménage) : elle se refait, une tentative par demi-minute au plus. En attendant, le site répond.
let recherche = null;
function retrouverListe() {
  if (recherche) return null;
  recherche = chercherListe().then((liste) => reparer(liste)).catch(() => {}).finally(() => { setTimeout(() => { recherche = null; }, SLOW_MS); });
  return null;
}

// ---------- Télécharger ----------
async function parPaquet(liste, paquet, voulus, garder) {
  const reponse = await fetch(new Request(adresseDe(`paquets/${paquet.n}`), { cache: 'no-store' })); // pas de deuxième copie dans le navigateur
  if (!reponse.ok) throw new Error('paquet_absent');
  const octets = new Uint8Array(await reponse.arrayBuffer());
  const fin = octets.indexOf(10); let ici = fin + 1; const contenu = new Map();
  for (const [chemin, taille] of JSON.parse(new TextDecoder().decode(octets.subarray(0, fin)))) { contenu.set(chemin, octets.slice(ici, ici + taille).buffer); ici += taille; }
  await parGroupes(voulus, 8, async (chemin) => {
    const corps = contenu.get(chemin);
    if (!(await conforme(corps, liste.fichiers[chemin] || liste.sons[chemin]))) throw new Error('contenu_abime');
    await garder(chemin, corps);
  });
}
async function parFichier(liste, paquet, chemin, garder) {
  const reponse = await fetch(new Request(adresseDe(chemin), { cache: 'no-cache' }));
  const corps = reponse.ok ? await reponse.arrayBuffer() : null;
  if (await conforme(corps, liste.fichiers[chemin] || liste.sons[chemin])) await garder(chemin, corps);
  else await parPaquet(liste, paquet, [chemin], garder); // changé en route (outil ajouté à la page d'un lien d'essai) : le paquet, lui, porte le bon
}
// Le paquet entier s'il y manque assez de fichiers, sinon un par un. `patient` : on continue malgré un raté, trois au plus (réseau coupé).
async function telecharger(liste, chemins, garder, { patient = false } = {}) {
  const voulus = new Set(chemins); const travaux = [];
  for (const paquet of liste.paquets) {
    const ici = paquet.f.filter((chemin) => voulus.has(chemin));
    if (ici.length >= Math.min(paquet.s, paquet.f.length)) travaux.push(() => parPaquet(liste, paquet, ici, garder));
    else ici.forEach((chemin) => travaux.push(() => parFichier(liste, paquet, chemin, garder)));
  }
  let rates = 0; let arret = null;
  await Promise.all(Array.from({ length: 4 }, async () => {
    while (travaux.length && !arret) await travaux.shift()().catch((erreur) => { rates += 1; if (!patient || pleine(erreur) || rates >= 3) arret = erreur; });
  }));
  if (arret) throw arret;
  return rates === 0;
}

// ---------- Ranger le code d'une version ----------
// Téléphone plein : des sons et des images laissent la place au code. Ils se retéléchargent ; l'application, elle, doit s'ouvrir.
// Un vingtième à la fois. D'abord un seul son, retiré puis remis : si même lui ne se range plus, le téléphone est plein d'autre chose, retirer nos sons
// n'y change rien, et ils restent. Rend le nombre d'octets libérés, 0 si c'est inutile.
let liberation = null;
let peutLiberer = true; // un deuxième essai de la même version, sur le même téléphone plein, ne retire plus rien
let peutInsister = true;
function libererPlace(insister = peutInsister) {
  liberation = liberation || (async () => {
    const medias = await caches.open(MEDIAS);
    for (const armoire of [...await Promise.all((await anciennesCopies()).map((nom) => caches.open(nom))), medias]) {
      const retirables = (await armoire.keys()).filter(({ url }) => /\/(voix\/(fr|dr)|assets\/(mulberry|emoji|kalimati))\//.test(url) && !CODE.has(cheminDe(url)));
      if (!retirables.length) continue;
      await medias.delete(adresseDe(COMPLET));
      const retirer = async (requete) => { const octets = await octetsDe(armoire, requete); return await armoire.delete(requete) && octets ? octets.byteLength : 0; };
      const vingtieme = async () => (await Promise.all(retirables.splice(-Math.max(8, Math.ceil(retirables.length / 20))).map(retirer))).reduce((somme, n) => somme + n, 0);
      const temoin = retirables.pop(); const corps = await octetsDe(armoire, temoin); await armoire.delete(temoin);
      const remettre = () => armoire.put(temoin, reponseDe(cheminDe(temoin.url), corps)).then(() => true, () => false);
      if (!(await remettre()) && (!insister || !(await vingtieme()) || !(await remettre()))) return 0;
      return await vingtieme() || corps.byteLength;
    }
    return 0;
  })().finally(() => { liberation = null; });
  return liberation;
}
async function rangerMalgreTout(copie, cle, octets, chemin = '') {
  for (let essai = 0, rendus = 0; ; essai += 1) {
    try { await ranger(copie, cle, reponseDe(chemin, octets)); return; } catch (erreur) {
      if (!peutLiberer || (essai > 1 && rendus > 3 * octets.byteLength)) throw erreur;
      const pris = await libererPlace();
      if (!pris) throw erreur;
      rendus += pris;
    }
  }
}
async function rangerLeCode(liste) {
  const copie = await caches.open(await nomDeCopie());
  const anciennes = await Promise.all((await anciennesCopies()).map((nom) => caches.open(nom)));
  const garder = async (chemin, octets) => {
    for (const cle of chemin === 'index.html' ? [adresseDe(''), adresseDe(chemin)] : [adresseDe(chemin)]) {
      await rangerMalgreTout(copie, cle, octets, chemin);
    }
  };
  const manquants = [];
  await parGroupes(CODE, 12, async (chemin) => {
    const cle = adresseDe(chemin); const attendue = liste.fichiers[chemin];
    if (await conforme(await octetsDe(copie, cle), attendue) && (chemin !== 'index.html' || await copie.match(adresseDe('')))) return; // reprise après une coupure
    for (const ancienne of anciennes) {
      const octets = await octetsDe(ancienne, cle);
      if (await conforme(octets, attendue)) { await garder(chemin, octets); return; }
    }
    manquants.push(chemin);
  });
  await telecharger(liste, manquants, garder);
}
async function installerLeger() {
  const medias = await caches.open(MEDIAS);
  const finie = await caches.has(CACHE) ? await texteDe(await caches.open(CACHE), COMPLET) : '';
  nomLu = Promise.resolve(finie && finie !== EMPREINTE ? `${CACHE}+${EMPREINTE}` : CACHE);
  const [connue, nombre] = (await texteDe(medias, RATES)).split(' ');
  const rates = connue === EMPREINTE ? Number(nombre) : 0;
  // Un premier essai raté a effacé CONFIANCE : le deuxième ne retire plus aucun son. Une copie de la 11.12 n'a pas ces marques : rien ne dirait que
  // c'est le deuxième essai, alors on n'insiste pas dès le premier.
  const marques = await Promise.all((await anciennesCopies()).map(async (nom) => { const copie = await caches.open(nom); return [await texteDe(copie, COMPLET), await texteDe(copie, CONFIANCE)]; }));
  peutInsister = marques.some(([, confiance]) => confiance);
  peutLiberer = peutInsister || !marques.some(([complet]) => complet);
  try {
    const liste = await chercherListe(); // introuvable : le site change au même moment. Prochain essai à la prochaine ouverture.
    await rangerLeCode(liste);
    // Les sons et les images nouveaux arrivent avant le changement de version : l'enfant qui ouvre ensuite sans internet les a. Trois quarts de minute au plus,
    // et jamais au premier passage : l'application attend cette installation pour s'ouvrir.
    if (self.registration?.active) await Promise.race([avancerMedias(liste).catch(() => {}), delai(45000)]);
    copieLue = null;
    if (!(await copieUtilisable()).entiere) throw new Error('copie_effacee'); // une 11.12 qui prend la place au même moment efface les autres copies
    await finirLaCopie();
    copieLue = null;
    await medias.delete(adresseDe(RATES));
  } catch (erreur) {
    // Plus de place, ou trois essais ratés : l'ancienne version reste, et relit le site à chaque ouverture, comme avant. Elle n'est jamais figée.
    await ranger(medias, adresseDe(RATES), new Response(`${EMPREINTE} ${rates + 1}`)).catch(() => {});
    if (pleine(erreur) || rates >= 2) {
      await Promise.all((await anciennesCopies()).map(async (nom) => (await caches.open(nom)).delete(adresseDe(CONFIANCE))));
      self.registration?.active?.postMessage({ type: 'PLACE_PLEINE' });
    }
    throw erreur;
  } finally { peutLiberer = true; peutInsister = true; }
}
async function finirLaCopie({ reparee = false } = {}) {
  const copie = await caches.open(await nomDeCopie());
  // Réparée, mais retirée exprès par une version plus récente (CONFIANCE effacée, COMPLET toujours là) : elle n'ouvre toujours pas l'application.
  const marques = reparee && await copie.match(adresseDe(COMPLET)) ? [] : [COMPLET, CONFIANCE];
  for (const marque of marques) await rangerMalgreTout(copie, adresseDe(marque), new TextEncoder().encode(EMPREINTE));
}
// La copie peut ouvrir l'application : elle en a le droit, et il n'y manque aucun fichier. Sinon le site répond, pour la page et pour tout son code :
// un seul fichier pris ailleurs mélangerait deux versions.
let copieLue = null;
function copieUtilisable() {
  copieLue = copieLue || (async () => {
    const copie = await caches.open(await nomDeCopie());
    const presents = new Set((await copie.keys()).map(({ url }) => url));
    const entiere = presents.has(adresseDe('')) && presents.has(adresseDe(NOM_LISTE)) && [...CODE].every((chemin) => presents.has(adresseDe(chemin)));
    return { entiere, oui: entiere && presents.has(adresseDe(CONFIANCE)) };
  })().catch(() => ({ entiere: false, oui: false }));
  return copieLue;
}
// Le site sert de nouveau notre version : la plus récente a été retirée, la copie reprend son rôle.
async function reprendreConfiance() {
  const { entiere, oui } = await copieUtilisable();
  if (!entiere || oui) return;
  await ranger(await caches.open(await nomDeCopie()), adresseDe(CONFIANCE), new Response(EMPREINTE));
  copieLue = null;
}
let reparation = null; // des fichiers de la copie ont disparu : ils sont remis, sans attendre la prochaine version. Un essai par demi-minute au plus.
function reparer(liste) {
  reparation = reparation || rangerLeCode(liste).then(() => finirLaCopie({ reparee: true })).then(() => { copieLue = null; }).catch(() => {}).finally(() => { setTimeout(() => { reparation = null; }, SLOW_MS); });
  return reparation;
}

// ---------- Ranger les sons et les images ----------
// Chaque son et chaque image est rangé sous son empreinte : deux versions ont chacune les leurs, sans jamais prendre l'un pour l'autre.
const cleDeMedia = (liste, chemin) => `${adresseDe(chemin)}?h=${(liste.sons[chemin] || liste.fichiers[chemin]).slice(0, 8)}`;
const mediasVoulus = (liste) => new Map(liste.paquets.filter(({ t }) => t === 'images' || t === 'sons').flatMap(({ f }) => f.map((chemin) => [cleDeMedia(liste, chemin), chemin])));
const garderMedia = (liste, medias) => (chemin, octets) => ranger(medias, cleDeMedia(liste, chemin), reponseDe(chemin, octets));
let remplissage = null;
function remplir() {
  remplissage = remplissage || faireRemplir().catch(() => {}).finally(() => { remplissage = null; });
  return remplissage;
}
// Les sons et les images des copies d'avant changent d'armoire, un par un, sans rien demander au site. Le téléphone peut arrêter ce travail
// n'importe quand : il reprend à la prochaine ouverture, et en attendant un son est lu là où il est.
async function adopter(liste, medias) {
  for (const nom of await anciennesCopies()) {
    const ancienne = await caches.open(nom);
    await parGroupes(await ancienne.keys(), 8, async (requete) => {
      const chemin = cheminDe(requete.url);
      const attendue = chemin && !CODE.has(chemin) && (liste.sons[chemin] || liste.fichiers[chemin]);
      if (attendue) {
        const cle = cleDeMedia(liste, chemin);
        const octets = await medias.match(cle) ? null : await octetsDe(ancienne, requete);
        if (await conforme(octets, attendue)) await medias.put(cle, reponseDe(chemin, octets)).catch(async () => { await ancienne.delete(requete); await medias.put(cle, reponseDe(chemin, octets)).catch(() => {}); }); // plein : on libère d'abord
      }
      await ancienne.delete(requete);
    });
    await caches.delete(nom);
  }
}
// Pendant l'installation d'une mise à jour : ce qui n'est ni dans l'armoire, ni dans une copie d'avant. Rien n'est déplacé ni retiré.
async function avancerMedias(liste) {
  const medias = await caches.open(MEDIAS); const voulus = mediasVoulus(liste);
  (await medias.keys()).forEach(({ url }) => voulus.delete(url));
  for (const nom of await anciennesCopies()) {
    const ancienne = await caches.open(nom); const presents = new Set((await ancienne.keys()).map(({ url }) => url));
    await parGroupes([...voulus], 12, async ([cle, chemin]) => {
      if (presents.has(cle) || (presents.has(adresseDe(chemin)) && await conforme(await octetsDe(ancienne, adresseDe(chemin)), liste.sons[chemin] || liste.fichiers[chemin]))) voulus.delete(cle);
    });
  }
  await telecharger(liste, voulus.values(), garderMedia(liste, medias), { patient: true });
}
async function faireRemplir() {
  const liste = await lireListe();
  if (!liste || (autreEnAttente() && (await anciennesCopies()).length)) return; // les copies restent en place ; la version qui attend s'en chargera
  const medias = await caches.open(MEDIAS);
  await adopter(liste, medias);
  if (await texteDe(medias, COMPLET) === EMPREINTE) return;
  const voulus = mediasVoulus(liste); const partants = [];
  for (const { url } of await medias.keys()) {
    const chemin = cheminDe(url) || '';
    if (!voulus.delete(url) && !chemin.startsWith('paquets/') && !((liste.sons[chemin] || liste.fichiers[chemin]) && url === cleDeMedia(liste, chemin))) partants.push(url);
  }
  // L'ancienne image reste jusqu'à l'arrivée de la nouvelle : sans internet, elle vaut mieux que rien.
  const retirer = async () => { if (!autreEnAttente()) await Promise.all(partants.splice(0).map((url) => medias.delete(url))); };
  const plein = (await texteDe(medias, PLEIN)).split(' ');
  if (voulus.size && plein[0] === EMPREINTE && Date.now() - Number(plein[1]) < REESSAI_MS) return;
  const garder = garderMedia(liste, medias);
  try {
    if (!(await telecharger(liste, voulus.values(), (chemin, octets) => garder(chemin, octets).catch(async (erreur) => { if (!partants.length || autreEnAttente()) throw erreur; await retirer(); await garder(chemin, octets); }), { patient: true }))) return;
  } catch (erreur) {
    if (!pleine(erreur)) return;
    if ((await copieUtilisable()).oui) await libererPlace(false); // un peu de place rendue au dossier de l'enfant : photos, voix de la famille
    await medias.put(adresseDe(PLEIN), new Response(`${EMPREINTE} ${Date.now()}`)).catch(() => {});
    return;
  }
  await retirer();
  await medias.delete(adresseDe(PLEIN));
  await medias.put(adresseDe(COMPLET), new Response(EMPREINTE));
}

// ---------- Répondre ----------
const enRoute = new Map(); // un son demandé deux fois en même temps (préparation, puis toucher) : une seule demande
function duSite(cle, adresse, chemin, attendue) {
  if (!enRoute.has(cle)) {
    enRoute.set(cle, (async () => {
      const reponse = await fetch(new Request(adresse, { cache: 'no-cache' }));
      if (!reponse.ok) return null;
      const octets = await reponse.arrayBuffer();
      if (await conforme(octets, attendue)) await Promise.race([caches.open(MEDIAS).then((medias) => medias.put(cle, reponseDe(chemin, octets))).catch(() => {}), delai(4000)]);
      else if (/\.mp3$/.test(chemin)) return null; // le site a déjà une autre version de ce mot, ou une borne wifi répond à sa place : le bon son, ou rien
      return octets;
    })().finally(() => enRoute.delete(cle)));
  }
  return enRoute.get(cle);
}
const rendreMedia = (request, chemin, octets) => (request.headers.has('range') && morceau(request, octets, reponseDe(chemin, octets).headers)) || reponseDe(chemin, octets);
async function media(request, url, chemin, liste) {
  const marque = /[?&]h=([0-9a-f]{8})/.exec(url.search)?.[1];
  const attendue = marque || liste.fichiers[chemin];
  if (!attendue) return null;
  const cle = `${adresseDe(chemin)}?h=${attendue.slice(0, 8)}`;
  const rendre = (octets) => rendreMedia(request, chemin, octets);
  const medias = await caches.open(MEDIAS);
  // L'armoire commune, puis les copies d'avant pas encore rangées (jusqu'à la 11.06, un son français y est sans son empreinte).
  for (const [armoire, adresse] of [[medias, cle], [caches, cle], [caches, adresseDe(chemin)]]) {
    const octets = await octetsDe(armoire, adresse);
    if (await conforme(octets, attendue)) return rendre(octets);
  }
  partiesAuSite.add(request);
  const octets = await duSite(cle, marque ? cle : adresseDe(chemin), chemin, attendue).catch(() => null);
  if (octets) return rendre(octets);
  // Hors ligne : une image d'avant vaut mieux que rien. Un son daté est le bon, ou rien (otherCopy).
  return await otherCopy(request.url) || new Response('', { status: 503, statusText: 'Offline' });
}
// Voix amazighes : l'application demande une centaine de sons d'un coup et les range elle-même. Un seul paquet pour tous, gardé une minute en mémoire.
let amazigh = null;
async function voixAmazighe(liste, chemin) {
  const paquet = liste.paquets.find(({ t, f }) => t === 'amz' && f.includes(chemin));
  if (!paquet) return null;
  if (amazigh?.nom !== paquet.n) {
    const sons = new Map(); const moi = { nom: paquet.n, sons, arrive: parPaquet(liste, paquet, paquet.f, async (nom, octets) => { sons.set(nom, octets); }).then(() => true, () => false) };
    amazigh = moi;
    moi.arrive.then((la) => setTimeout(() => { if (amazigh === moi) amazigh = null; }, la ? 60000 : 5000));
  }
  const { sons, arrive } = amazigh;
  // Réseau très lent : l'application n'attend un son que 20 secondes. Après 12, chaque son est demandé seul, comme avant.
  const la = await Promise.race([arrive, new Promise((resolve) => { setTimeout(() => resolve(false), 12000); })]);
  return la ? reponseDe(chemin, sons.get(chemin)) : null;
}
// Rend null quand la copie de l'appareil ne peut pas répondre : la règle d'avant prend la suite (repondre).
async function repondreLeger(event, request, url) {
  const chemin = cheminDe(url.href);
  const liste = chemin === null ? null : await lireListe();
  if (!liste) return null;
  if (isAmazighVoice(request.url) && /\.mp3$/.test(chemin)) return voixAmazighe(liste, chemin);
  if (!CODE.has(chemin)) return media(request, url, chemin, liste);
  if (chemin === VOIX) event.waitUntil(remplir());
  const page = request.mode === 'navigate';
  const { entiere, oui } = await copieUtilisable();
  if (!entiere) event.waitUntil(reparer(liste));
  if (!oui || (!page && pageVersion !== CACHE_VERSION)) return null;
  const prendre = async () => (await caches.open(await nomDeCopie())).match(adresseDe(chemin));
  let copie = await prendre();
  if (!copie) { // il vient de disparaître. La page est déjà là : on attend le bon fichier, celui de sa version, vérifié ; le site a peut-être changé.
    copieLue = null; const refaite = reparer(liste);
    if (page) { event.waitUntil(refaite); return null; }
    await refaite; copie = await prendre();
  }
  return copie || null;
}
// Le rangement du navigateur peut être lent à se réveiller (vieux téléphone), ou ne plus répondre du tout (vu sur iPhone, réglé au redémarrage).
// Après 4 secondes, la page vient du site, mais son code attend encore la copie : sinon, un téléphone lent redemanderait ses 300 fichiers à chaque
// ouverture. Toujours aucun signe : tout vient du site. Une réponse, même tardive, rend la main à la copie.
let muette = false;
let reveillee = false;
const TARD = 'trop tard';
const bientot = (copie) => Promise.race([copie, delai(muette ? 0 : 4000, TARD)]);
// La première vraie réponse. Rien (null) seulement quand toutes ont dit non.
const premierBon = (promesses) => new Promise((resolve) => { let reste = promesses.length; for (const p of promesses) p.catch(() => null).then((x) => { reste -= 1; if (x || !reste) resolve(x || null); }); });
// Les images et les sons aussi : sans limite, une carte restait sans image tant que le rangement se taisait. La copie garde la main si elle répond,
// même tard ; le site n'est demandé qu'après l'attente, une seule fois, et un son daté qui n'est pas le bon n'est jamais joué.
const partiesAuSite = new WeakSet();
async function mediaSansAttendre(request, url, chemin, reponse) {
  const premier = await bientot(reponse);
  if (premier !== TARD || partiesAuSite.has(request)) return reponse;
  const marque = /[?&]h=([0-9a-f]{8})/.exec(url.search)?.[1];
  return premierBon([reponse, fetch(new Request(url.href, { cache: 'no-cache' })).then(async (r) => {
    if (!r.ok || /html/.test(r.headers.get('content-type') || '')) return null;
    const octets = await r.arrayBuffer();
    return !marque || await conforme(octets, marque) ? rendreMedia(request, chemin, octets) : null;
  })]);
}
async function repondreSansAttendre(event, request, url) {
  const chemin = cheminDe(url.href);
  const estMedia = chemin !== null && !CODE.has(chemin) && !isAmazighVoice(request.url);
  if (muette && !estMedia) return null;
  const reponse = repondreLeger(event, request, url).catch(() => null);
  if (estMedia) return mediaSansAttendre(request, url, chemin, reponse);
  if (chemin === null || !CODE.has(chemin)) return reponse;
  reponse.then(() => { reveillee = true; muette = false; });
  const page = request.mode === 'navigate';
  const premier = await Promise.race([reponse, delai(page ? 4000 : reveillee ? 15000 : 8000, TARD)]);
  if (premier === TARD) { if (!page) muette = true; return null; }
  if (page && premier) pageVersion = CACHE_VERSION; // ici seulement : une copie arrivée trop tard n'est pas la page donnée
  return premier;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (!TRIAL && /(^|\/)essai(?:\/|$)/.test(url.pathname)) return;
  if (request.headers.has('range') && !isStatic(url)) return;
  if (EMPREINTE) event.respondWith(repondreSansAttendre(event, request, url).then((reponse) => reponse || repondre(event, request, url)));
  else event.respondWith(repondre(event, request, url));
});

// Un fichier, une demande : la règle d'avant la version légère. Elle sert encore quand la copie de l'appareil manque.
async function repondre(event, request, url) {
  if (request.headers.has('range')) return rangeFromCache(request);
  // v10.7.1 : les fichiers des packs amazighs viennent toujours du site (sinon « Mettre à jour » reprenait
  // l'ancienne voix gardée dans le pack). Les cartes, elles, jouent la voix gardée en mémoire : rien ne part au toucher.
  if (isAmazighVoice(request.url)) {
    return fetch(request, { cache: 'no-cache' }).catch(() => new Response('', { status: 503, statusText: 'Offline' }));
  }
  if (isStatic(url)) {
    if (!EMPREINTE && /\/voix\/index\.json$/.test(url.pathname)) event.waitUntil(fillVoices());
    const garde = caches.match(request); const vu = await bientot(garde); const hit = vu === TARD ? undefined : vu;
    if (hit && /[?&]h=/.test(url.search)) return hit; // l'empreinte garantit que c'est le bon son
    const fresh = fetch(request, { cache: 'no-cache' }).then((r) => saveCopy(request, r));
    if (hit) { event.waitUntil(fresh.catch(() => {})); return hit; }
    // v10.5 : un son ou une image manquante hors ligne renvoie une vraie erreur (plus la page d'accueil à la place).
    return fresh.catch(async () => (await garde) || (await otherCopy(request.url)) || new Response('', { status: 503, statusText: 'Offline' }));
  }
  const page = request.mode === 'navigate';
  const version = page ? CACHE_VERSION : pageVersion;
  const give = (response, from = version) => { if (page) pageVersion = from; return response; };
  if (Date.now() < slowUntil) {
    const copy = await bientot(rightCopy(request, url, version));
    if (copy && copy !== TARD) return give(copy);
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
  // Le rangement peut se taire : si le fichier du site arrive en entier pendant ce temps, c'est lui qui répond.
  const garde = rightCopy(request, url, version);
  const copy = await Promise.race([garde, network.catch(() => null).then((r) => (r?.ok ? { site: r } : garde))]);
  if (copy?.site) return give(copy.site, found);
  if (copy) { event.waitUntil(network.catch(() => {})); return give(copy); }
  if (first && first !== 'slow') return first;
  // v10.17 : sans copie gardée, le réseau ne peut plus bloquer indéfiniment l'ouverture
  // (c'était un écran vide sans fin sur iPhone quand une requête restait en attente).
  const late = await Promise.race([flowing, wait()]);
  if (late && late !== 'slow') return give(late, found);
  const other = await caches.match(page ? './index.html' : request); // dernier recours : une copie d'une autre version
  if (other) { event.waitUntil(network.catch(() => {})); return give(other, page ? versionIn(await other.clone().text()) : version); }
  return new Response('', { status: 504, statusText: 'Gateway Timeout' });
}
