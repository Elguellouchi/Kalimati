// admin-files.js — Écrans d'administration : invitations, assistant de configuration et sauvegarde chiffrée.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, aba.js, languages.js, speech.js, data.js, morphology.js, backup.js, backup-ui.js, nom-fichier.js, restauration.js…
// API exportée : checkUrlInvite, openSetupWizard, exportEncryptedBackup, importEncryptedBackup, parentBetaSettingsBox.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-lot-al-a06.mjs, tools/test-lot-ac.mjs, tools/test-reponses-c.mjs et les e2e généraux.
// Fichier : modules/admin-files.js
// Rôle : écrans et fichiers d'administration — liens d'invitation (?invite / ?team), assistant
//        de configuration, sauvegarde/restauration chiffrée AES-256 et boîte « Partage Équipe ».
// Dépend de : admin-beta.js (invitations, chiffrement, URL), db.js, aba.js, languages.js, speech.js.
// Aucune donnée personnelle en dur. Version : v10.62 (Lot 17).

import * as db from '../db.js';
import { buildBackupFile, deliverBackup, encryptBackupFile } from '../backup.js';
import { backupNotes, collectBackup } from './backup-ui.js';
import { isFallbackMode } from './db-fallback.js';
import { dire, proposerRestauration } from './restauration.js';
import { h, btn } from './util.js';
import { dateHeure, noteRepere, numeroEnfant, repereEnfant } from './nom-fichier.js'; // 11.07 (réponse 71)
import { profile, saveProfile, clinic, saveClinic, INTERVENANTS } from './aba.js';
import { LANGS, langInfo, isExtraLang, cardSpeechText } from './languages.js';
import { getActiveLang, setActiveLang } from './section-i18n.js';
import { speak } from '../speech.js';
import { SELF_CARD_ID, defaultCards } from '../data.js';
import { setChildGender } from './morphology.js';
import { APP_VERSION } from './version.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { isStoreApp } from './store-app.js';
import { jeuxEnPartie, noteDesJeux } from './langues-des-jeux.js';
import {
  getBetaInvites, detectDeviceType, generateFamilyKey,
  activateInviteCode, isInventedInvite, buildTeamUrl,
  buildWhatsAppTeamLink, randomSuffix, addBetaFeedback,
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
    showTeamWelcomeModal(roleLabel, code, onConfigured);
    return { mode: 'team', code, role: roleLabel };
  }
  return null;
}

function showTeamWelcomeModal(roleLabel, code, onDone) {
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
  dialog.append(
    h('div', { class: 'stack wizard-box' },
      h('div', { class: 'wizard-badge' }, `🤝 Lien Partage Équipe activé · ${code}`),
      h('h2', {}, `Bienvenue dans l’équipe (${roleLabel}) !`),
      h('p', {}, `Votre profil intervenant a été automatiquement réglé sur « ${etiquette} ». Tous les essais ABA et observations que vous noterez sur cet appareil porteront automatiquement votre étiquette intervenant.`),
      h('div', { class: 'card-box soft-green' },
        h('strong', {}, '🔐 Rappel de confidentialité'),
        h('p', { class: 'note' }, 'Les données restent stockées localement sur votre appareil. Pour synchroniser le dossier complet avec les parents, utilisez le fichier de sauvegarde chiffré (.kalimati.enc) partagé par la famille.')),
      h('div', { class: 'row' }, btn('🚀 Commencer la séance', close, 'primary'))),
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
  const dialog = h('dialog', { class: 'wizard-dialog' });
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
      const codeInput = h('input', { value: vraiCode(draft.inviteCode), placeholder: 'Ex. KALI-012-X9B4', maxlength: 24 });
      const consentChk = h('input', { type: 'checkbox', checked: draft.consentCndp ? 'checked' : null });
      const errNote = h('p', { class: 'note err-text' });
      content.replaceChildren(
        header,
        // Lot AC : l'appli des stores n'a ni programme Bêta ni code d'invitation (règle Apple 2.2).
        store ? h('h2', {}, '👋 Bienvenue dans Kalimati !') : h('h2', {}, '👋 Bienvenue dans Kalimati Bêta !'),
        store
          ? h('p', {}, 'Configurons ensemble l’espace sur mesure de votre enfant en moins d’une minute.')
          : h('p', {}, !vraiCode(inviteCode) ? 'Configurons ensemble l’espace sur mesure de votre enfant en moins d’une minute.'
            : 'Votre lien d’invitation a bien été détecté. Configurons ensemble l’espace sur-mesure de votre enfant en moins d’une minute.'),
        ...(store ? [] : [h('label', { class: 'field' }, '🎟️ Votre code d’invitation Bêta', codeInput)]),
        h('div', { class: 'card-box soft-green' },
          h('strong', {}, '🛡️ Vie privée'),
          h('ul', { class: 'wizard-list' },
            // 11.07 (réponse 72) : « uniquement » était faux sur un iPhone dont la sauvegarde iCloud est allumée.
            h('li', {}, '📱 Le prénom, les photos, les vidéos et la voix de votre enfant restent dans votre téléphone. Kalimati ne les envoie pas sans votre accord.'),
            h('li', {}, '☁️ Sur iPhone, vos données, photos et voix comprises, suivent la sauvegarde iCloud du téléphone, si elle est allumée.'),
            h('li', {}, '🔐 La sauvegarde simple peut être lue par toute personne qui reçoit le fichier. Pour la protéger, choisissez la sauvegarde chiffrée.'),
            h('li', {}, store
              ? '📊 Rien n’est envoyé : tout reste sur ce téléphone.'
              : '📊 Rien n’est envoyé automatiquement : le code d’invitation et les retours Bêta restent aussi sur ce téléphone.'))),
        h('label', { class: 'wizard-check' }, consentChk, h('span', {}, 'J’accepte en tant que parent / représentant légal l’utilisation locale de Kalimati pour mon enfant.')),
        errNote,
        h('div', { class: 'row spread' },
          btn('Plus tard', closeWizard, 'ghost'),
          btn('Continuer ➔', () => {
            if (!consentChk.checked) { errNote.textContent = 'Merci de cocher la case de consentement parental pour continuer.'; return; }
            draft.inviteCode = store ? (draft.inviteCode || 'KALI-LOCAL') : (codeInput.value.trim().toUpperCase() || 'KALI-BETA');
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
          window.alert(error?.name === 'Error' ? error.message : 'Le code d’invitation n’a pas pu être enregistré. Le reste est bien gardé.');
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
          ...(isStoreApp() ? [] : [`Code d'invitation Bêta : ${draft.inviteCode}`]),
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
          copyNotice.textContent = { shared: 'Clé envoyée ✅', downloaded: 'Clé téléchargée ✅' }[result] || '';
          repereNote.textContent = noteRepere(draft.name);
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
export async function exportEncryptedBackup() {
  if (isFallbackMode()) { window.alert('Mode secours : la mémoire du téléphone n’a pas répondu. Rouvrez Kalimati, puis sauvegardez.'); return; }
  try {
    const key = await cleFamille();
    const pass = window.prompt(
      '🔐 Clé de chiffrement AES-256 pour protéger cette sauvegarde PC / Cloud :\n(Conservez cette clé pour pouvoir restaurer le fichier sur un autre appareil)',
      key,
    );
    if (!pass) return;
    const content = await collectBackup({ includeMedia: true });
    const sealed = await encryptBackupFile(await buildBackupFile(content), pass);
    // 11.07 (réponse 71) : le contenu est chiffré, le nom du fichier ne l'est pas. Les anciens fichiers, avec le prénom, s'ouvrent toujours.
    const file = new File([sealed], `kalimati-dossier-${dateHeure()}${repereEnfant()}.kalimati.enc`, { type: 'application/json' });
    const result = await deliverBackup(file);
    if (result === 'cancelled') return;
    // Le fichier est parti : un échec de la date n'en fait pas un échec de sauvegarde.
    await db.setSetting('lastBackupAt', Date.now()).catch(() => logDiagnostic(LOG_TYPES.JS_RUNTIME, 'backup_date_failed', { module: 'modules/admin-files.js', sev: 'warn' }));
    window.alert(dire([result === 'shared'
      ? '✅ Sauvegarde envoyée. Gardez ce fichier en lieu sûr (Fichiers, Drive ou e-mail).'
      : '✅ Sauvegarde téléchargée. Vous la trouverez dans « Téléchargements » ou « Fichiers ».',
    noteRepere(profile.name), ...backupNotes(content, db.unreadableCount())]));
  } catch (err) {
    logDiagnostic(LOG_TYPES.JS_RUNTIME, 'encrypted_backup_failed', { module: 'modules/admin-files.js', sev: 'error' });
    window.alert(`⚠️ La sauvegarde n’a pas pu être préparée. Réessayez. (${err?.message || 'erreur inconnue'})`);
  }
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

// ---------- 4. Bonus pratique : « Lien Partage Équipe » & Sauvegarde Chiffrée (Côté Parent ⚙️ Settings) ----------
export function parentBetaSettingsBox({ onRefresh } = {}) {
  const wrap = h('section', { class: 'card-box beta-parent-box' });

  const render = async () => {
    const activeCode = (await db.getSetting('activeInviteCode')) || 'KALI-LOCAL';
    const familyKey = await cleFamille();
    // Lot AL (A06-44) : dit seulement si le navigateur l'a vraiment accordé.
    const protege = await Promise.resolve(navigator.storage?.persisted?.()).catch(() => false);
    // Lot AL (A06-06) : l'application relit aussi le profil, la langue, la taille et les cartes, pas seulement cet écran.
    const apresAssistant = () => { document.dispatchEvent(new CustomEvent('kalimati-data-updated')); if (onRefresh) onRefresh(); };
    const ouvrirAssistant = () => openSetupWizard({ onDone: apresAssistant }).catch((error) => {
      noter('wizard_open_failed', error, 'error');
      window.alert('Cet écran n’a pas pu s’ouvrir. Réessayez dans un instant.');
    });
    const invites = await getBetaInvites();
    // Lot AL (A05-38) : sans code d'invitation il n'y a plus de ligne à soi ; ne jamais prendre celle d'une autre famille.
    const myInvite = invites.find((i) => i.code === activeCode) || null;

    const roleSelect = h('select', {},
      h('option', { value: 'AVS' }, '👩‍🏫 AVS (Auxiliaire de Vie Scolaire / Sociale)'),
      h('option', { value: 'ORT' }, '🗣️ Orthophoniste'),
      h('option', { value: 'PSY' }, '🧠 Psychologue / Superviseur ABA'),
      h('option', { value: 'PAR' }, '👨‍👩‍👧 Second Parent (Papa / Maman)'));

    const teamResultBox = h('div', { class: 'stack' });

    const generateTeamSubLink = async () => {
      const roleCode = roleSelect.value;
      const roleNames = { AVS: 'AVS', ORT: 'Orthophoniste', PSY: 'Psychologue', PAR: 'Parent' };
      const roleName = roleNames[roleCode] || 'AVS';
      const prefix = activeCode.split('-').slice(0, 2).join('-');
      const teamCode = `${prefix}-${roleCode}-${randomSuffix(4)}`;
      const url = buildTeamUrl(teamCode);
      const waHref = buildWhatsAppTeamLink(teamCode, roleName);

      // Le lien marche même si ce téléphone n'arrive pas à le noter dans sa liste.
      if (myInvite) {
        await changerInvitation((invite) => invite.code === activeCode, (invite) => ({ teamLinks: [...(invite.teamLinks || []), { role: roleName, code: teamCode, createdAt: Date.now() }] }))
          .catch((error) => noter('team_link_not_listed', error));
      }

      const copiedMsg = h('span', { class: 'note' });
      teamResultBox.replaceChildren(
        h('div', { class: 'invite-result-card' },
          
          h('div', { class: 'stack' },
            h('strong', {}, `🤝 Sous-lien ${roleName} prêt pour ${profile.name || 'votre enfant'}`),
            h('code', { class: 'magic-url' }, url),
            h('div', { class: 'row wrap' },
              h('a', { class: 'btn primary', href: waHref, target: '_blank', rel: 'noopener' }, '📲 Envoyer sur WhatsApp'),
              btn('📋 Copier le sous-lien', async () => {
                try { await navigator.clipboard.writeText(url); copiedMsg.textContent = 'Lien copié ✅'; } catch { copiedMsg.textContent = 'Sélectionnez le lien ci-dessus.'; }
              }, 'ghost'),
              copiedMsg),
            h('p', { class: 'note' }, `Astuce : envoyez aussi la sauvegarde chiffrée (.kalimati.enc) et votre clé familiale (${familyKey}) si vous souhaitez transférer vos photos personnelles.`))),
      );
    };

    // Formulaire Retour Bêta
    const fbCat = h('select', {},
      h('option', { value: '💡 Suggestion' }, '💡 Suggestion d’amélioration'),
      h('option', { value: '🐞 Bug' }, '🐞 Signaler un bug technique'),
      h('option', { value: '🩺 Clinique' }, '🩺 Retour clinique (Orthophoniste / ABA)'));
    const fbInput = h('input', { placeholder: 'Votre retour ou suggestion pour l’équipe Kalimati…', maxlength: 280 });
    const fbSent = h('span', { class: 'note' });

    const fileInput = h('input', {
      type: 'file', // Lot AL (A06-56) : sans « accept », l'iPhone peut griser un fichier .kalimati.enc ; le contenu est vérifié ensuite
      hidden: true,
      onchange: async (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f) await importEncryptedBackup(f);
      },
    });

    if (isStoreApp()) {
      // Lot AC : appli des stores. Pas de sous-lien d'équipe (le Mode équipe reste sur la version web),
      // pas de code d'invitation ni de retour « Bêta » (règle Apple 2.2). Il reste la sauvegarde chiffrée.
      wrap.replaceChildren(
        h('h3', {}, '🔐 Sauvegarde chiffrée'),
        h('p', { class: 'note' }, 'La sauvegarde est chiffrée avec la clé de ce téléphone. Gardez la clé : elle sert à ouvrir la sauvegarde sur un autre appareil.'),
        h('div', { class: 'row wrap' },
          btn('🔐 Exporter la sauvegarde chiffrée', exportEncryptedBackup, 'ghost'),
          h('label', { class: 'btn ghost' }, '🔓 Restaurer une sauvegarde chiffrée', fileInput),
          btn('🪄 Assistant de configuration', ouvrirAssistant, 'ghost')),
        h('p', { class: 'note' }, `Clé de ce téléphone : ${familyKey}`),
      );
      return;
    }

    wrap.replaceChildren(
      h('div', { class: 'row spread wrap' },
        h('h3', {}, '🤝 Partage Équipe (AVS / Orthophoniste) & Chiffrement Familial AES-256'),
        vraiCode(activeCode) ? h('span', { class: 'status-pill ok' }, `🎟️ ${activeCode} · Activé ✅`) : null),
      h('p', { class: 'note' }, `Générez un sous-lien sécurisé rattaché au dossier de ${profile.name || 'votre enfant'} pour que l’AVS ou l’orthophoniste puisse saisir les essais ABA sur son téléphone sans que vous ayez à demander un nouveau code à l’administrateur.`),
      h('div', { class: 'row wrap' },
        roleSelect,
        btn('🤝 Inviter l’AVS / l’Orthophoniste', generateTeamSubLink, 'primary')),
      teamResultBox,
      h('hr', { class: 'soft-hr' }),
      h('div', { class: 'row wrap' },
        btn('🔐 Exporter sauvegarde chiffrée (.kalimati.enc)', exportEncryptedBackup, 'ghost'),
        h('label', { class: 'btn ghost' }, '🔓 Restaurer sauvegarde chiffrée', fileInput),
        btn('🪄 Assistant de configuration (Setup Wizard)', ouvrirAssistant, 'ghost')),
      h('p', { class: 'note' }, protege ? `Clé AES-256 de ce téléphone : ${familyKey} · Stockage persistant navigateur activé.` : `Clé de ce téléphone : ${familyKey}`),
      h('details', { class: 'beta-fb-details' },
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
            fbSent))),
    );
  };

  render().catch((error) => {
    noter('parent_box_failed', error, 'error');
    wrap.replaceChildren(h('p', { class: 'note' }, 'Cet écran n’a pas pu s’ouvrir. Réessayez dans un instant.'));
  });
  return wrap;
}

