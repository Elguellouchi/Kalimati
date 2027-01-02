// admin-files.js — Écrans d'administration : invitations, assistant de configuration et sauvegarde chiffrée.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, deux-touchers.js, util.js, aba.js, languages.js, speech.js, data.js, morphology.js, backup.js, backup-ui.js, nom-fichier.js, restauration.js…
// API exportée : checkUrlInvite, openSetupWizard, exportEncryptedBackup, importEncryptedBackup, parentBetaSettingsBox.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a06.mjs, tools/test-lot-ac.mjs, tools/test-reponses-c.mjs et les e2e généraux.
// Fichier : modules/admin-files.js
// Rôle : écrans et fichiers d'administration — liens d'invitation (?invite / ?team), assistant
//        de configuration, sauvegarde/restauration chiffrée AES-256. Lot 1 (11.18) : plus de code Bêta à écrire, plus de lien d'équipe à créer ;
//        un ancien lien ?team= dit qu'il ne contient pas de progrès, et montre le bon chemin.
// Dépend de : admin-beta.js (invitations, chiffrement, URL), db.js, aba.js, languages.js, speech.js.
// Aucune donnée personnelle en dur. Version : v11.18 (lot 1).

import * as db from '../db.js';
import { buildBackupFile, deliverBackup, encryptBackupFile, partageProuve } from '../backup.js';
import { backupNotes, collectBackup } from './backup-ui.js';
import { isFallbackMode } from './db-fallback.js';
import { proposerRestauration } from './restauration.js';
import { sansDoubleToucher } from './deux-touchers.js';
import { btn, h, mettreEnVue } from './util.js';
import { dateHeure, noteRepere, numeroEnfant, repereEnfant } from './nom-fichier.js'; // 11.07 (réponse 71)
import { profile, saveProfile, clinic, saveClinic, INTERVENANTS } from './aba.js';
import { LANGS, langInfo, isExtraLang, cardSpeechText, htmlDirFor } from './languages.js';
import { getActiveLang, setActiveLang } from './section-i18n.js';
import { speak } from '../speech.js';
import { SELF_CARD_ID, defaultCards } from '../data.js';
import { setChildGender } from './morphology.js';
import { APP_VERSION } from './version.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { isStoreApp } from './store-app.js';
import { jeuxEnPartie, noteDesJeux } from './langues-des-jeux.js';
import { texteEcran } from './ecran-arabe.js';
import { contenuDuFichier, noterCommencee, noterSauvegarde, oublierCommencee } from './etat-sauvegarde.js'; // Lot 1 (1.h)
import { etapeDateRatee, etapeDite, etapeFinie, etapeGarder, etapeTrouver } from './etapes-copie.js'; // 01/01/2027
import { lignesDonne } from './fichier-donne.js'; // Lot 1 (1.f)
import { montrerLignes } from './fichier-recu.js';
import { msg } from './messages-adultes.js'; // Lot 1 (1.a)
import {
  detectDeviceType, generateFamilyKey, activateInviteCode, isInventedInvite, addBetaFeedback,
} from './admin-beta.js';

const noter = (code, error, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, `${code}:${error?.name || 'error'}`, { module: 'modules/admin-files.js', sev });
const vraiCode = (code) => (code && !isInventedInvite({ code }) ? code : '');

// La clé de la famille, créée une seule fois : si une autre partie de l'écran vient de l'écrire, c'est elle qui est rendue.
async function cleFamille() {
  let cle = '';
  await db.updateSetting('familyEncryptionKey', (gardee) => { cle = gardee || generateFamilyKey(); return gardee ? undefined : cle; });
  return cle;
}

// Change une invitation dans la liste gardée, lue et réécrite d'un bloc. Une invitation absente : rien n'est écrit.
const changerInvitation = (choisir, changement) => db.updateSetting('betaInvites', (list) => {
  const invites = Array.isArray(list) ? list : [];
  const row = invites.find((invite) => invite && choisir(invite));
  return row ? invites.map((invite) => (invite === row ? { ...row, ...changement(row) } : invite)) : undefined;
});

// ---------- Vérification automatique au démarrage de l'application (?invite=... ou ?team=...) ----------
export async function checkUrlInvite({ onConfigured } = {}) {
  // Active le stockage persistant pour éviter toute purge par iOS/Android
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  // Met à jour la météo d'usage anonyme si un code est déjà actif sur cet appareil
  // Lot AL (A05-06) : mémoire pleine ou base occupée, cette petite écriture ne doit pas arrêter l'ouverture de l'application.
  try {
    const existingCode = await db.getSetting('activeInviteCode');
    if (existingCode) {
      await changerInvitation((invite) => invite.code === existingCode, () => ({ lastSeen: Date.now(), appVersion: APP_VERSION, deviceType: detectDeviceType() }));
    }
  } catch (error) { noter('invite_last_seen_failed', error); }

  const params = new URLSearchParams(window.location.search);
  const inviteParam = (params.get('invite') || '').trim();
  const teamParam = (params.get('team') || '').trim(); // un lien vide (« ?team=%20 ») n'est pas un lien

  if (inviteParam) {
    const cleanUrl = window.location.pathname + window.location.hash;
    window.history.replaceState({}, document.title, cleanUrl);
    openSetupWizard({ inviteCode: inviteParam.toUpperCase(), onDone: onConfigured }).catch((error) => noter('wizard_open_failed', error, 'error'));
    return { mode: 'invite', code: inviteParam };
  }

  if (teamParam) {
    const cleanUrl = window.location.pathname + window.location.hash;
    window.history.replaceState({}, document.title, cleanUrl);
    const code = teamParam.toUpperCase();
    const roleMap = { AVS: 'AVS', ORT: 'Orthophoniste', PSY: 'Psychologue', PAR: 'Parent' };
    const matchedRoleKey = Object.keys(roleMap).find((k) => code.includes(`-${k}-`)) || 'AVS';
    const roleLabel = roleMap[matchedRoleKey];
    // Une orthophoniste n'a pas encore son étiquette à elle dans les bilans : elle garde celle du psychologue (A06-50).
    const ortho = INTERVENANTS.some((item) => item.id === 'ortho') ? 'ortho' : 'psy';
    clinic.intervenant = { AVS: 'teacher', ORT: ortho, PSY: 'psy', PAR: 'parents' }[matchedRoleKey] || 'teacher';
    try {
      const dejaActif = (await db.getSetting('activeTeamCode')) === code;
      await saveClinic();
      await db.setSetting('activeTeamCode', code);
      // Lot AL (A06-54) : seulement l'invitation de cette famille, reconnue en entier. Rouvrir le même lien ne compte pas un appareil de plus.
      const debut = code.split('-').slice(0, 2).join('-');
      if (!dejaActif && debut.length >= 6) {
        await changerInvitation((invite) => !isInventedInvite(invite) && String(invite.code || '').toUpperCase().split('-').slice(0, 2).join('-') === debut, (invite) => ({
          usedDevices: Math.min(invite.maxDevices || Infinity, (invite.usedDevices || 1) + 1), lastSeen: Date.now(), deviceType: `${detectDeviceType()} (${roleLabel})`,
        }));
      }
    } catch (error) {
      noter('team_link_save_failed', error, 'error');
      window.alert('Le lien d’équipe n’a pas pu être enregistré. Libérez de la place dans le téléphone, puis rouvrez le lien.');
      return null;
    }
    showTeamWelcomeModal(roleLabel, onConfigured);
    return { mode: 'team', code, role: roleLabel };
  }
  return null;
}

function showTeamWelcomeModal(roleLabel, onDone) {
  const dialog = h('dialog', { class: 'wizard-dialog' });
  let ferme = false;
  const close = () => {
    if (ferme) return;
    ferme = true;
    if (dialog.open) dialog.close();
    dialog.remove();
    if (onDone) Promise.resolve(onDone()).catch((error) => noter('team_welcome_refresh_failed', error));
  };
  dialog.addEventListener('close', close); // Lot AL (A06-55) : Échap et le geste retour d'Android font comme le bouton
  // Lot AL (A06-50) : l'étiquette écrite ici est celle qui sortira vraiment dans les bilans.
  const etiquette = String(INTERVENANTS.find((item) => item.id === clinic.intervenant)?.label || roleLabel).replace(/^[^\p{L}]+/u, '');
  // Lot 1 (1.a) : son bouton « Inviter » laissait croire que les progrès partaient. Le lien dit d'abord que non, puis montre le vrai chemin, selon la personne.
  const pro = ['Orthophoniste', 'Psychologue'].includes(roleLabel);
  const chemin = pro ? ['lien_pro', 'lien_pro_1', 'lien_pro_2', 'lien_pro_3'] : ['lien_autre', 'lien_autre_1', 'lien_autre_2', 'lien_autre_3'];
  dialog.append(
    h('div', { class: 'stack wizard-box lien-ancien', dir: htmlDirFor(getActiveLang()) },
      h('h2', {}, msg('lien_titre')),
      h('p', {}, msg('lien_role', { role: texteEcran(etiquette, getActiveLang()) })),
      h('div', { class: 'card-box soft-green' },
        h('strong', {}, msg(chemin[0])),
        h('ol', { class: 'lien-chemin' }, chemin.slice(1).map((cle) => h('li', {}, msg(cle))))),
      h('div', { class: 'row' }, btn(msg('compris'), close, 'primary'))),
  );
  document.body.append(dialog);
  dialog.showModal();
}

// ---------- Assistant de configuration (Onboarding Setup Wizard en 5 étapes) ----------
// dryRun (A05-07) : l'administrateur essaie un lien sur son propre téléphone. Tout se montre, rien ne s'enregistre.
let assistant = null;
// permis() est relu juste avant d'ouvrir : le cadenas a pu se refermer pendant le chargement (11.10). Au premier démarrage, il n'y a pas de cadenas à ouvrir.
export async function openSetupWizard({ inviteCode = '', onDone, dryRun = false, permis = () => true } = {}) {
  const store = isStoreApp();
  const lu = await db.getSettings(['activeInviteCode', 'cndpConsentAt', 'childGender', 'therapistName', 'lang', 'cols']);
  const [codeActif, consentement, genre, psyNote, langue, colonnes] = lu;
  const currentCode = inviteCode || codeActif || '';
  const familyKey = dryRun ? generateFamilyKey() : await cleFamille();
  if (!permis()) return;
  // Un essai s'ouvre vide, comme chez une nouvelle famille. Sinon, tout ce qui est déjà connu est montré : une case vide effacerait
  // le prénom ou la ville écrits dans Progrès.
  const connu = dryRun ? {} : profile;
  const ancienNom = psyNote === 'Orthophoniste' ? '' : psyNote; // mot posé par l'ancien assistant quand la case restait vide

  const draft = {
    inviteCode: vraiCode(currentCode),
    consentCndp: !dryRun && Boolean(consentement), // Lot AL (A06-09) : cochée par le parent, jamais d'avance
    name: connu.name || '',
    age: connu.age || '',
    gender: !dryRun && ['girl', 'boy'].includes(genre) ? genre : '',
    sister: connu.sister || '',
    siblingKind: connu.siblingKind || '', // 11.07 (réponse 27) : 'sister', 'brother', ou rien
    father: connu.father || 'Papa',
    mother: connu.mother || 'Maman',
    therapist: dryRun ? '' : (profile.psy || ancienNom || ''),
    city: connu.city || '',
    lang: langue || 'fr',
    cols: Number(colonnes) || 4,
    familyKey,
  };

  let step = 1;
  const totalSteps = 5;
  const dialog = sansDoubleToucher(h('dialog', { class: 'wizard-dialog' })); // Lot 1 (T2) : l'accord et « fille ou garçon » s'ouvrent sous le doigt
  const content = h('div', { class: 'stack wizard-box' });
  dialog.append(content);

  const langueAvant = getActiveLang();
  let ferme = false;
  let valide = false;
  const closeWizard = () => {
    if (ferme) return;
    ferme = true;
    if (!valide) setActiveLang(langueAvant); // la langue essayée ici ne reste pas si le parent ferme sans finir
    if (dialog.open) dialog.close();
    dialog.remove();
  };
  dialog.addEventListener('close', closeWizard); // Lot AL (A06-55) : Échap et le geste retour d'Android

  // Lot AL (A06-41) : l'enfant est salué dans la langue choisie. En darija et en arabe, jamais un mot de français : « سلام » puis le prénom.
  // La langue est rendue active avant de parler : c'est ainsi que la vraie voix (Achird) est trouvée, et non celle du téléphone.
  const saluer = (francais) => {
    setActiveLang(draft.lang);
    if (draft.lang === 'dr' || draft.lang === 'ar') return speak(`سلام ${draft.name}`, { lang: 'ar', duParent: true });
    const bonjour = isExtraLang(draft.lang) ? cardSpeechText({ id: 'c-base-bonjour', fr: 'Bonjour', gram: 'social' }, draft.lang) : '';
    if (bonjour && bonjour !== 'Bonjour') return speak(`${bonjour} ${draft.name}`, { lang: draft.lang, duParent: true });
    return speak(francais, { enFrancais: true });
  };

  // Tout ce que l'assistant garde. Rend false si le téléphone a refusé : la fenêtre reste ouverte avec tout le travail (A06-43).
  const enregistrer = async () => {
    try {
      await saveProfile({
        name: draft.name,
        age: draft.age,
        sister: draft.sister,
        siblingKind: draft.siblingKind,
        father: draft.father,
        mother: draft.mother,
        city: draft.city,
        psy: draft.therapist, // Lot AL (A06-08) : c'est ce nom que lisent les histoires, les jeux et les bilans
      });
      await setChildGender(draft.gender); // v9.13 : le moteur de phrases suit tout de suite le genre choisi.
      await db.setSettings({
        therapistName: draft.therapist,
        lang: langInfo(draft.lang).code,
        cols: Number(draft.cols),
        onboardingCompleted: true,
        ...(consentement ? {} : { cndpConsentAt: Date.now() }), // la date du premier accord ne change plus
      });
      await nommerCarteMoi(draft);
      return true;
    } catch (error) {
      noter('wizard_save_failed', error, 'error');
      return false;
    }
  };

  const renderStep = () => {
    const progressPct = Math.round((step / totalSteps) * 100);
    const header = h('div', { class: 'wizard-header' },
      h('div', { class: 'row spread' },
        h('span', { class: 'wizard-badge' }, `🪄 Assistant de bienvenue · Étape ${step} / ${totalSteps}`),
        btn('✕', closeWizard, 'ghost tiny')),
      h('div', { class: 'progress-bar big' }, h('span', { style: { width: `${progressPct}%` } })));

    if (step === 1) {
      const consentChk = h('input', { type: 'checkbox', checked: draft.consentCndp ? 'checked' : null });
      const errNote = h('p', { class: 'note err-text' });
      content.replaceChildren(
        header,
        // Lot AC : l'appli des stores n'a ni programme Bêta ni code d'invitation (règle Apple 2.2).
        // Lot 1 (1.a) : le site non plus. Le code d'un thérapeute s'écrivait ici par erreur, et l'écran répondait « Activé ✅ ».
        // Un vrai code déjà gardé, ou venu d'un lien ?invite=, reste dans le téléphone sans être montré.
        h('h2', {}, '👋 Bienvenue dans Kalimati !'),
        h('p', {}, 'Configurons ensemble l’espace sur mesure de votre enfant en moins d’une minute.'),
        h('div', { class: 'card-box soft-green' },
          h('strong', {}, '🛡️ Vie privée'),
          h('ul', { class: 'wizard-list' },
            // 11.07 (réponse 72) : « uniquement » était faux sur un iPhone dont la sauvegarde iCloud est allumée.
            h('li', {}, '📱 Le prénom, les photos, les vidéos et la voix de votre enfant restent dans votre téléphone. Kalimati ne les envoie pas sans votre accord.'),
            h('li', {}, '☁️ Sur iPhone, vos données, photos et voix comprises, suivent la sauvegarde iCloud du téléphone, si elle est allumée.'),
            h('li', {}, '🔐 La sauvegarde simple peut être lue par toute personne qui reçoit le fichier. Pour la protéger, choisissez la sauvegarde chiffrée.'),
            h('li', {}, store
              ? '📊 Rien n’est envoyé : tout reste sur ce téléphone.'
              : 'Aucune donnée de votre enfant ne part sans vous. Une seule exception : un compteur anonyme d’installations, qui se coupe dans Progrès ➜ Réseau. Sauvegardez régulièrement.'))),
        h('label', { class: 'wizard-check' }, consentChk, h('span', {}, 'J’accepte en tant que parent / représentant légal l’utilisation locale de Kalimati pour mon enfant.')),
        errNote,
        h('div', { class: 'row spread' },
          btn('Plus tard', closeWizard, 'ghost'),
          btn('Continuer ➔', () => {
            if (!consentChk.checked) { errNote.textContent = 'Merci de cocher la case de consentement parental pour continuer.'; return; }
            draft.inviteCode ||= store ? 'KALI-LOCAL' : 'KALI-BETA';
            draft.consentCndp = true;
            step = 2;
            renderStep();
          }, 'primary')),
      );
      return;
    }

    if (step === 2) {
      const nameIn = h('input', { value: draft.name, placeholder: 'Prénom de l’enfant' });
      const ageIn = h('input', { value: draft.age, placeholder: 'Ex. 8 ans' });
      const sisterIn = h('input', { value: draft.sister, placeholder: 'Prénom sœur / frère' });
      const siblingSel = h('select', { value: draft.siblingKind }, h('option', { value: '' }, 'Les deux, ou pas précisé'), h('option', { value: 'sister' }, 'Une sœur'), h('option', { value: 'brother' }, 'Un frère'));
      const fatherIn = h('input', { value: draft.father, placeholder: 'Ex. Papa ou prénom' });
      const motherIn = h('input', { value: draft.mother, placeholder: 'Ex. Maman' });
      const psyIn = h('input', { value: draft.therapist, placeholder: 'Ex. prénom de la psychologue ou de l’orthophoniste' });
      const cityIn = h('input', { value: draft.city, placeholder: 'Ex. Rabat, Casablanca, Paris…' });
      const errNote = h('p', { class: 'note err-text' });
      // Lot AL (A06-07) : garde ce qui est tapé avant de redessiner l'étape. Choisir « Garçon » vidait toutes les cases.
      const garder = () => {
        draft.name = nameIn.value.trim();
        draft.age = ageIn.value.trim();
        draft.sister = sisterIn.value.trim();
        draft.siblingKind = siblingSel.value;
        draft.father = fatherIn.value.trim() || 'Papa';
        draft.mother = motherIn.value.trim() || 'Maman';
        draft.therapist = psyIn.value.trim();
        draft.city = cityIn.value.trim();
      };
      const genderGirl = h('button', {
        type: 'button',
        class: `pill-btn${draft.gender === 'girl' ? ' active' : ''}`,
        'aria-pressed': String(draft.gender === 'girl'),
        onclick: () => { garder(); draft.gender = 'girl'; renderStep(); },
      }, '👧 Fille');
      const genderBoy = h('button', {
        type: 'button',
        class: `pill-btn${draft.gender === 'boy' ? ' active' : ''}`,
        'aria-pressed': String(draft.gender === 'boy'),
        onclick: () => { garder(); draft.gender = 'boy'; renderStep(); },
      }, '👦 Garçon');

      content.replaceChildren(
        header,
        h('h2', {}, '👧 Prénom & Entourage de votre enfant'),
        h('p', { class: 'note' }, 'Ces prénoms personnalisent automatiquement les histoires sociales, les cartes de la famille et les bilans imprimables.'),
        h('div', { class: 'row' }, genderGirl, genderBoy),
        h('div', { class: 'wizard-grid-2' },
          h('label', { class: 'field' }, 'Prénom de l’enfant', nameIn),
          h('label', { class: 'field' }, 'Âge', ageIn),
          h('label', { class: 'field' }, 'Prénom sœur / frère', sisterIn),
          h('label', { class: 'field' }, 'Sœur ou frère', siblingSel),
          h('label', { class: 'field' }, 'Ville', cityIn),
          h('label', { class: 'field' }, 'Comment il/elle appelle Papa', fatherIn),
          h('label', { class: 'field' }, 'Comment il/elle appelle Maman', motherIn)),
        h('label', { class: 'field' }, 'Psychologue / Orthophoniste référent(e)', psyIn),
        errNote,
        h('div', { class: 'row spread' },
          btn('⬅ Retour', () => { garder(); step = 1; renderStep(); }, 'ghost'),
          btn('Continuer ➔', () => {
            if (!nameIn.value.trim()) { nameIn.focus(); nameIn.placeholder = 'Merci d’indiquer le prénom'; return; }
            garder();
            // Lot AL (A19-14) : la question est posée. Avant, toutes les phrases passaient au féminin sans que le parent ait choisi.
            if (!draft.gender) { errNote.textContent = 'Touchez « Fille » ou « Garçon » pour continuer.'; return; }
            step = 3;
            renderStep();
          }, 'primary')),
      );
      return;
    }

    if (step === 3) {
      content.replaceChildren(
        header,
        h('h2', {}, '🌍 Langue principale & Voix'),
        h('p', { class: 'note' }, 'Votre enfant pourra passer du Français à la Darija en 1 tap à tout moment (code-switching). Choisissez la langue d’ouverture par défaut :'),
        h('div', { class: 'lang-grid' }, LANGS.map((l) => h('button', {
          type: 'button',
          class: `lang-choice${draft.lang === l.code ? ' active' : ''}`,
          onclick: () => {
            draft.lang = l.code;
            saluer(`Bonjour ${draft.name}`);
            renderStep();
          },
        }, h('span', { class: 'emoji' }, l.flag), h('span', { class: 'lang-names' }, h('span', {}, l.name), jeuxEnPartie(l.code) ? h('small', { class: 'lang-sub', translate: 'no' }, jeuxEnPartie(l.code)) : null)))),
        h('p', { class: 'note jeux-langues-note' }, noteDesJeux(draft.lang)), // 11.07 (réponse 74)
        h('div', { class: 'row' },
          btn(`🔊 Tester la voix pour ${draft.name}`, () => { saluer(`Bonjour ${draft.name}, bienvenue dans Kalimati !`); }, 'ghost')),
        h('div', { class: 'row spread' },
          btn('⬅ Retour', () => { step = 2; renderStep(); }, 'ghost'),
          btn('Continuer ➔', () => { step = 4; renderStep(); }, 'primary')),
      );
      return;
    }

    if (step === 4) {
      const sizes = [
        [2, 'Très grandes cartes (2 par ligne)', 'Idéal pour débuter ou en cas de motricité fine en émergence.'],
        [3, 'Grandes cartes (3 par ligne)', 'Recommandé sur téléphone pour une lecture visuelle immédiate.'],
        [4, 'Cartes moyennes (4 par ligne)', 'Équilibre idéal pour construire des phrases riches (sujet + verbe + complément).'],
        [5, 'Petites cartes (5 par ligne)', 'Idéal sur iPad / tablette ou pour un vocabulaire étendu.'],
      ];
      content.replaceChildren(
        header,
        h('h2', {}, '📐 Taille des cartes de communication'),
        h('p', { class: 'note' }, 'Vous pourrez changer cette taille à tout moment depuis la barre Parent.'),
        h('div', { class: 'stack' }, sizes.map(([cols, title, desc]) => h('button', {
          type: 'button',
          class: `wizard-size-card${draft.cols === cols ? ' active' : ''}`,
          onclick: () => { draft.cols = cols; renderStep(); },
        }, h('strong', {}, `${draft.cols === cols ? '✅ ' : ''}${title}`), h('small', {}, desc)))),
        h('div', { class: 'row spread' },
          btn('⬅ Retour', () => { step = 3; renderStep(); }, 'ghost'),
          btn('Continuer ➔', () => { step = 5; renderStep(); }, 'primary')),
      );
      return;
    }

    if (step === 5) {
      const copyNotice = h('span', { class: 'note' });
      const repereNote = h('p', { class: 'note' });
      const echec = h('p', { class: 'note err-text', role: 'status' });
      const finir = btn('🚀 Activer Kalimati maintenant ✅', async () => {
        if (dryRun) {
          closeWizard();
          window.alert('Essai terminé : rien n’a été changé sur ce téléphone.');
          if (onDone) onDone();
          return;
        }
        if (finir.disabled) return;
        finir.disabled = true; // un double toucher n'enregistre pas deux fois
        echec.textContent = '';
        if (!await enregistrer()) {
          echec.textContent = 'L’enregistrement n’a pas marché. Libérez de la place dans le téléphone, puis réessayez.';
          finir.disabled = false;
          return;
        }
        try {
          await activateInviteCode(draft.inviteCode);
        } catch (error) {
          noter('wizard_invite_failed', error);
          // Lot 1 (1.a) : dit seulement à une famille venue d'un lien d'invitation. Les autres n'ont jamais eu de code.
          if (vraiCode(draft.inviteCode)) window.alert(error?.name === 'Error' ? error.message : 'Le lien d’invitation n’a pas pu être enregistré. Le reste est bien gardé.');
        }
        valide = true;
        closeWizard();
        saluer(`Bienvenue ${draft.name} !`);
        if (onDone) Promise.resolve(onDone(draft)).catch((error) => noter('wizard_refresh_failed', error));
      }, 'primary');
      const downloadKeyTxt = async () => {
        const txt = [
          `==========================================================`,
          `🔐 CLÉ DE CHIFFREMENT FAMILIALE KALIMATI (AES-256-GCM)`,
          `==========================================================`,
          // 11.07 (réponse 71) : ni prénom ni ville à côté de la clé. Avec plusieurs enfants, le même repère que la sauvegarde.
          ...(numeroEnfant() ? [`Repère : enfant ${numeroEnfant()} (comme dans le nom des sauvegardes)`] : []),
          `Clé secrète AES-256 : ${draft.familyKey}`,
          `Date de création : ${new Date().toLocaleString('fr-FR')}`,
          ``,
          `IMPORTANT : Conservez précieusement ce fichier sur votre PC ou dans vos notes.`,
          `Cette clé est indispensable pour déchiffrer vos sauvegardes (.kalimati.enc)`,
          `si vous changez de téléphone ou partagez le dossier avec l'AVS / l'orthophoniste.`,
        ].join('\n');
        // Lot AL (A06-49) : même chemin que les sauvegardes (feuille de partage, appli des stores, temps laissé à Safari).
        // « ✅ » seulement si le fichier est vraiment parti.
        try {
          const file = new File([txt], `kalimati-cle-secours-${dateHeure()}${repereEnfant()}.txt`, { type: 'text/plain;charset=utf-8' });
          const result = await deliverBackup(file, { title: 'Clé Kalimati' });
          copyNotice.textContent = result === 'shared' ? 'Clé envoyée ✅' : '';
          // Lot 1 (1.f) : téléchargée, on donne le nom du fichier et où le chercher.
          montrerLignes(repereNote, [...(result === 'downloaded' ? lignesDonne(file.name) : []), noteRepere(draft.name)]);
        } catch (error) {
          noter('key_file_failed', error);
          copyNotice.textContent = 'Le fichier n’a pas pu être créé. Copiez la clé ci-dessus.';
        }
      };

      content.replaceChildren(
        header,
        h('h2', {}, '🔐 Votre Clé de Chiffrement Familiale (AES-256)'),
        h('p', {}, 'Voici la clé secrète de votre téléphone. Elle ferme et ouvre vos sauvegardes chiffrées (.kalimati.enc). La sauvegarde simple, elle, n’est pas chiffrée.'),
        h('div', { class: 'key-vault-box' },
          h('code', { class: 'key-code' }, draft.familyKey),
          h('div', { class: 'row wrap' },
            btn('📋 Copier la clé', async () => {
              try { await navigator.clipboard.writeText(draft.familyKey); copyNotice.textContent = 'Copiée dans le presse-papiers ✅'; } catch { copyNotice.textContent = 'Sélectionnez le code ci-dessus.'; }
            }, 'ghost tiny'),
            btn('📥 Télécharger ma clé de secours (.txt)', downloadKeyTxt, 'ghost tiny'),
            copyNotice),
          repereNote),
        h('div', { class: 'row spread' },
          btn('⬅ Retour', () => { step = 4; renderStep(); }, 'ghost'),
          finir),
        echec,
      );
    }
  };

  if (assistant?.isConnected) return; // deux touchers rapides n'ouvrent pas deux assistants
  assistant = dialog;
  renderStep();
  document.body.append(dialog);
  dialog.showModal();
}

// Met le prénom de l'enfant sur la carte « Moi ». Ce que la famille a réécrit elle-même dans l'éditeur n'est pas touché.
async function nommerCarteMoi({ name, gender }) {
  const carte = (await db.getAllCards()).find((card) => card.id === SELF_CARD_ID);
  const usine = defaultCards().find((card) => card.id === SELF_CARD_ID) || {};
  if (!carte || !(carte.fr === usine.fr || / \(Moi\)$/.test(carte.fr || ''))) return;
  const next = { ...carte, fr: `${name} (Moi)` };
  if ((carte.sayFr || '') === (usine.sayFr || '') || /^Je m'appelle /.test(carte.sayFr || '')) next.sayFr = `Je m'appelle ${name}`;
  if (!carte.emoji || [usine.emoji, '👦', '👧'].includes(carte.emoji)) next.emoji = gender === 'boy' ? '👦' : '👧';
  if (['fr', 'sayFr', 'emoji'].every((field) => carte[field] === next[field])) return;
  if (next.lexicon?.owned) next.lexicon = { ...next.lexicon, customized: true }; // 11.07 (réponse 62) : le lexique ne remet jamais « Moi »
  await db.putCard({ ...next, updatedAt: Date.now() });
}

// ---------- Sauvegarde & Restauration Chiffrée AES-256 (.kalimati.enc) ----------
// Lot AL (A06-05, A02-36) : même contenu et même chemin que la sauvegarde simple. Avant, cette sauvegarde oubliait les bilans, les histoires,
// les routines et 25 réglages, et la restauration effaçait toutes les cartes avant d'écrire les nouvelles.
// `zone` : où dire le résultat. Un fichier téléchargé n'est daté qu'après « Je l'ai trouvé » (lot 1, 1.f).
// 01/01/2027 : les mêmes étapes que la sauvegarde simple (etapes-copie.js). Fermer la feuille de partage laissait la vieille date, sans un mot.
// `montrer` : qui dessine, à la place de la zone. Les Réglages parent s'en servent pour recommencer celle-ci. Rend true si une étape est montrée.
let chiffrement = false; // deux touchers faisaient deux fichiers
let envoiChiffre = null; // le dernier essai d'envoi : un plus ancien, encore en écriture, n'ouvre plus sa feuille de partage
export async function exportEncryptedBackup({ zone = h('div', {}), montrer = null } = {}) {
  if (chiffrement) return false;
  if (isFallbackMode()) { window.alert('Mode secours : la mémoire du téléphone n’a pas répondu. Rouvrez Kalimati, puis sauvegardez.'); return false; }
  const poser = montrer || ((morceaux) => { zone.replaceChildren(...morceaux().filter(Boolean)); mettreEnVue(zone); }); // avec ses boutons : sur un petit téléphone, « Je l'ai trouvé » passait sous l'écran
  const note = (code, sev = 'warn') => logDiagnostic(LOG_TYPES.JS_RUNTIME, code, { module: 'modules/admin-files.js', sev });
  const celleCi = {}; // un seul fichier à la fois, le temps de le fabriquer
  chiffrement = celleCi;
  try {
    const key = await cleFamille();
    const pass = window.prompt(
      '🔐 Clé de chiffrement AES-256 pour protéger cette sauvegarde PC / Cloud :\n(Conservez cette clé pour pouvoir restaurer le fichier sur un autre appareil)',
      key,
    );
    if (!pass) return false;
    envoiChiffre = celleCi; // une autre sauvegarde chiffrée, encore en écriture, lui laisse la place
    poser(() => etapeDite('⏳ Préparation…'));
    const at = Date.now(); // ce que la famille ajoute après cet instant n'est pas dans le fichier
    const ecritures = db.nombreEcritures();
    const content = await collectBackup({ includeMedia: true });
    const sealed = await encryptBackupFile(await buildBackupFile(content), pass);
    // 11.07 (réponse 71) : le contenu est chiffré, le nom du fichier ne l'est pas. Les anciens fichiers, avec le prénom, s'ouvrent toujours.
    const file = new File([sealed], `kalimati-dossier-${dateHeure()}${repereEnfant()}.kalimati.enc`, { type: 'application/json' });
    const copie = { fichier: file, nom: file.name, at, ecritures, medias: true, dedans: await contenuDuFichier(content), illisibles: db.unreadableCount(), chiffree: true, repere: noteRepere(profile.name), depasse: () => ecritures !== db.nombreEcritures() };
    const notes = [copie.repere, ...backupNotes(content, copie.illisibles)];
    let annulee = false;
    const commencer = (etape) => { copie.etape = etape; return noterCommencee(copie).catch(() => note('backup_pending_save_failed')); };
    const finir = async () => {
      if (copie.finie) return;
      copie.finie = true;
      // Le fichier est parti : un échec de la date n'en fait pas un échec de sauvegarde. Mais il est dit.
      const datee = await noterSauvegarde(copie, at).then(() => true, () => { note('backup_date_failed'); return false; });
      poser(() => (datee ? etapeFinie({ copie }) : etapeDateRatee({ copie })), { fini: true });
    };
    const annuler = async () => {
      annulee = true;
      poser(() => etapeDite(msg('copie_annulee')), { fini: true });
      await oublierCommencee(at).catch(() => note('backup_pending_clear_failed'));
    };
    const aGarder = (avis = () => '') => poser(() => etapeGarder({ copie, notes, avis: avis(), onGarder: donner, onAnnuler: annuler }), { copie });
    const donner = async () => {
      if (copie.enRoute && Date.now() - copie.enRoute < 5000) return; // une feuille de partage muette : le bouton remarche après cinq secondes
      // 02/01/2027 : comme la sauvegarde simple (backup-ui.js) : les cinq secondes partent du dernier signe de vie, et un essai remplacé n'ouvre plus sa feuille.
      const essai = {};
      envoiChiffre = essai;
      copie.enRoute = Date.now();
      const lePlusRecent = () => envoiChiffre === essai;
      let result;
      try {
        result = await deliverBackup(file, { encore: () => !annulee && !copie.finie && lePlusRecent() && document.body.classList.contains('parent'), onAvance: () => { if (lePlusRecent()) copie.enRoute = Date.now(); } });
      } catch (err) {
        note('encrypted_backup_failed', 'error');
        if (!annulee && !copie.finie && lePlusRecent()) aGarder(() => `⚠️ L’enregistrement n’a pas marché. Réessayez. (${err?.message || 'erreur inconnue'})`);
        return;
      } finally { if (lePlusRecent()) copie.enRoute = 0; }
      if (annulee || copie.finie) return; // annulée, ou déjà finie par une autre réponse, pendant que la feuille était ouverte
      if (result === 'cancelled') { if (lePlusRecent()) aGarder(() => msg('copie_annule_partage')); return; }
      copie.application = result === 'shared'; // Android : une application s'est ouverte, rien ne dit que le fichier y est
      await commencer('donnee');
      if (copie.application && partageProuve()) { await finir(); return; }
      poser(() => etapeTrouver({ copie, onTrouve: finir, onEncore: donner, onAnnuler: annuler }), { copie });
    };
    await commencer('prete');
    aGarder(); // si la feuille de partage ne répond jamais, les boutons sont là
    chiffrement = null;
    await donner();
  } catch (err) {
    note('encrypted_backup_failed', 'error');
    poser(() => etapeDite(`⚠️ La sauvegarde n’a pas pu être préparée. Réessayez. (${err?.message || 'erreur inconnue'})`), { fini: true });
  } finally { if (chiffrement === celleCi) chiffrement = null; }
  return true;
}

// Lit les nouveaux fichiers et les anciens (.kalimati.enc d'avant). Rien n'est effacé ; la page se recharge à la fin.
export async function importEncryptedBackup(file) {
  const known = (await db.getSetting('familyEncryptionKey').catch(() => '')) || '';
  return proposerRestauration(file, {
    demander: async (message) => window.prompt([message, '🔓 Entrez la clé de chiffrement familiale AES-256 pour déchiffrer ce dossier :'].filter(Boolean).join('\n'), message ? '' : known),
    // La clé de ce téléphone reste : elle ouvre ses anciennes sauvegardes. Celle du fichier n'est gardée que s'il n'y en avait pas.
    avantFin: async (pass) => { if (!known && pass) await db.setSetting('familyEncryptionKey', pass.trim()); },
  });
}

// ---------- 4. Sauvegarde chiffrée et assistant (Progrès) ----------
// Lot 1 (1.a) : « 🤝 Inviter l'AVS / l'Orthophoniste » est retiré. Son lien réglait seulement un nom sur l'autre téléphone et n'envoyait aucun
// progrès, alors que la vraie fiche se prépare juste au-dessus, dans « Partage avec le thérapeute ». Les liens déjà créés s'ouvrent toujours.
export function parentBetaSettingsBox({ onRefresh } = {}) {
  const wrap = h('section', { class: 'card-box beta-parent-box' });

  const render = async () => {
    const familyKey = await cleFamille();
    // Lot AL (A06-06) : l'application relit aussi le profil, la langue, la taille et les cartes, pas seulement cet écran.
    const apresAssistant = () => { document.dispatchEvent(new CustomEvent('kalimati-data-updated')); if (onRefresh) onRefresh(); };
    const ouvrirAssistant = () => openSetupWizard({ onDone: apresAssistant }).catch((error) => {
      noter('wizard_open_failed', error, 'error');
      window.alert('Cet écran n’a pas pu s’ouvrir. Réessayez dans un instant.');
    });

    const fileInput = h('input', {
      type: 'file', // Lot AL (A06-56) : sans « accept », l'iPhone peut griser un fichier .kalimati.enc ; le contenu est vérifié ensuite
      hidden: true,
      onchange: async (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f) await importEncryptedBackup(f);
      },
    });

    const resultat = h('div', { class: 'stack resultat-sauvegarde', role: 'status' });
    wrap.replaceChildren(
      h('h3', {}, '🔐 Sauvegarde chiffrée'),
      h('p', { class: 'note' }, 'La sauvegarde est chiffrée avec la clé de ce téléphone. Gardez la clé : elle sert à ouvrir la sauvegarde sur un autre appareil.'),
      h('div', { class: 'row wrap' },
        btn('🔐 Exporter la sauvegarde chiffrée', () => exportEncryptedBackup({ zone: resultat }), 'ghost'),
        h('label', { class: 'btn ghost' }, '🔓 Restaurer une sauvegarde chiffrée', fileInput),
        btn('🪄 Assistant de configuration', ouvrirAssistant, 'ghost')),
      resultat,
      h('p', { class: 'note' }, `Clé de ce téléphone : ${familyKey}`),
      // Lot AC : pas de retour « Bêta » dans l'application des stores (règle Apple 2.2).
      isStoreApp() ? null : retourBeta());
  };

  // Formulaire « retour Bêta » : gardé tel quel, il change avec le lot 5.
  function retourBeta() {
    const fbCat = h('select', {},
      h('option', { value: '💡 Suggestion' }, '💡 Suggestion d’amélioration'),
      h('option', { value: '🐞 Bug' }, '🐞 Signaler un bug technique'),
      h('option', { value: '🩺 Clinique' }, '🩺 Retour clinique (Orthophoniste / ABA)'));
    const fbInput = h('input', { placeholder: 'Votre retour ou suggestion pour l’équipe Kalimati…', maxlength: 280 });
    const fbSent = h('span', { class: 'note' });
    return h('details', { class: 'beta-fb-details' },
      h('summary', {}, '💡 Envoyer un retour Bêta ou signaler un bug'),
      h('div', { class: 'stack' },
        h('div', { class: 'row wrap' }, fbCat, fbInput),
        h('div', { class: 'row' },
          btn('📨 Envoyer mon retour Bêta', async () => {
            if (!fbInput.value.trim()) { fbSent.textContent = 'Écrivez d’abord votre message.'; return; }
            try { await addBetaFeedback({ category: fbCat.value, message: fbInput.value }); } catch (error) {
              noter('feedback_save_failed', error);
              fbSent.textContent = 'Votre retour n’a pas pu être enregistré. Réessayez dans un instant.';
              return;
            }
            fbInput.value = '';
            fbSent.textContent = 'Merci ! Votre retour est enregistré sur ce téléphone ✅ Pour l’envoyer, partagez-le aussi par WhatsApp.';
          }, 'primary'),
          fbSent)));
  }

  render().catch((error) => {
    noter('parent_box_failed', error, 'error');
    wrap.replaceChildren(h('p', { class: 'note' }, 'Cet écran n’a pas pu s’ouvrir. Réessayez dans un instant.'));
  });
  return wrap;
}

