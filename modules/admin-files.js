// admin-files.js — Écrans d'administration : invitations, assistant de configuration et sauvegarde chiffrée.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : db.js, util.js, aba.js, languages.js, speech.js, data.js, morphology.js, grid-layout.js…
// API exportée : checkUrlInvite, openSetupWizard, exportEncryptedBackup, importEncryptedBackup, parentBetaSettingsBox.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : couvert par les e2e généraux.
// Fichier : modules/admin-files.js
// Rôle : écrans et fichiers d'administration — liens d'invitation (?invite / ?team), assistant
//        de configuration, sauvegarde/restauration chiffrée AES-256 et boîte « Partage Équipe ».
// Dépend de : admin-beta.js (invitations, chiffrement, URL), db.js, aba.js, languages.js, speech.js.
// Aucune donnée personnelle en dur. Version : v10.62 (Lot 17).

import * as db from '../db.js';
import { h, btn, dayKey } from './util.js';
import { profile, saveProfile, clinic, saveClinic, loadContext } from './aba.js';
import { LANGS, langInfo } from './languages.js';
import { speak } from '../speech.js';
import { SELF_CARD_ID } from '../data.js';
import { setChildGender } from './morphology.js';
import { layoutFingerprint } from './grid-layout.js';
import { APP_VERSION } from './version.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import { isStoreApp } from './store-app.js';
import {
  getBetaInvites, saveBetaInvites, detectDeviceType, generateFamilyKey,
  encryptPayload, decryptPayload, activateInviteCode, buildTeamUrl,
  buildWhatsAppTeamLink, randomSuffix, addBetaFeedback,
} from './admin-beta.js';

// ---------- Vérification automatique au démarrage de l'application (?invite=... ou ?team=...) ----------
export async function checkUrlInvite({ onConfigured } = {}) {
  // Active le stockage persistant pour éviter toute purge par iOS/Android
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  // Met à jour la météo d'usage anonyme si un code est déjà actif sur cet appareil
  const existingCode = await db.getSetting('activeInviteCode');
  if (existingCode) {
    const invites = await getBetaInvites();
    const row = invites.find((i) => i.code === existingCode);
    if (row) {
      row.lastSeen = Date.now();
      row.appVersion = APP_VERSION;
      row.deviceType = detectDeviceType();
      await db.setSetting('betaInvites', invites);
    }
  }

  const params = new URLSearchParams(window.location.search);
  const inviteParam = params.get('invite');
  const teamParam = params.get('team');

  if (inviteParam) {
    const cleanUrl = window.location.pathname + window.location.hash;
    window.history.replaceState({}, document.title, cleanUrl);
    openSetupWizard({ inviteCode: inviteParam.trim().toUpperCase(), onDone: onConfigured });
    return { mode: 'invite', code: inviteParam };
  }

  if (teamParam) {
    const cleanUrl = window.location.pathname + window.location.hash;
    window.history.replaceState({}, document.title, cleanUrl);
    const code = teamParam.trim().toUpperCase();
    const roleMap = { AVS: 'AVS', ORT: 'Orthophoniste', PSY: 'Psychologue', PAR: 'Parent' };
    const matchedRoleKey = Object.keys(roleMap).find((k) => code.includes(`-${k}-`)) || 'AVS';
    const roleLabel = roleMap[matchedRoleKey];
    clinic.intervenant = { AVS: 'teacher', ORT: 'psy', PSY: 'psy', PAR: 'parents' }[matchedRoleKey] || 'teacher';
    await saveClinic();
    await db.setSetting('activeTeamCode', code);
    const parentCode = code.split('-').slice(0, 2).join('-');
    const invites = await getBetaInvites();
    const parentInvite = invites.find((i) => i.code.startsWith(parentCode));
    if (parentInvite) {
      parentInvite.usedDevices = Math.min(parentInvite.maxDevices, (parentInvite.usedDevices || 1) + 1);
      parentInvite.lastSeen = Date.now();
      parentInvite.deviceType = `${detectDeviceType()} (${roleLabel})`;
      await saveBetaInvites(invites);
    }
    showTeamWelcomeModal(roleLabel, code, onConfigured);
    return { mode: 'team', code, role: roleLabel };
  }
  return null;
}

function showTeamWelcomeModal(roleLabel, code, onDone) {
  const dialog = h('dialog', { class: 'wizard-dialog' });
  const close = () => { if (dialog.open) dialog.close(); dialog.remove(); if (onDone) onDone(); };
  dialog.append(
    h('div', { class: 'stack wizard-box' },
      h('div', { class: 'wizard-badge' }, `🤝 Lien Partage Équipe activé · ${code}`),
      h('h2', {}, `Bienvenue dans l’équipe (${roleLabel}) !`),
      h('p', {}, `Votre profil intervenant a été automatiquement réglé sur « ${roleLabel} ». Tous les essais ABA et observations que vous noterez sur cet appareil porteront automatiquement votre étiquette intervenant.`),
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
export async function openSetupWizard({ inviteCode = '', onDone, dryRun = false } = {}) {
  const store = isStoreApp();
  const currentCode = inviteCode || (await db.getSetting('activeInviteCode')) || '';
  const known = !dryRun && (await db.getSetting('onboardingCompleted')); // un essai s'ouvre vide, comme chez une nouvelle famille
  let familyKey = dryRun ? '' : await db.getSetting('familyEncryptionKey');
  if (!familyKey) {
    familyKey = generateFamilyKey();
    if (!dryRun) await db.setSetting('familyEncryptionKey', familyKey);
  }

  const draft = {
    inviteCode: currentCode,
    consentCndp: true,
    name: known ? (profile.name || '') : '',
    age: known ? (profile.age || '') : '',
    gender: (await db.getSetting('childGender')) || 'girl',
    sister: known ? (profile.sister || '') : '',
    father: profile.father || 'Papa',
    mother: profile.mother || 'Maman',
    therapist: (await db.getSetting('therapistName')) || '',
    city: known ? (profile.city || '') : '',
    lang: (await db.getSetting('lang')) || 'fr',
    cols: (await db.getSetting('cols')) || 4,
    familyKey,
  };

  let step = 1;
  const totalSteps = 5;
  const dialog = h('dialog', { class: 'wizard-dialog' });
  const content = h('div', { class: 'stack wizard-box' });
  dialog.append(content);

  const closeWizard = () => {
    if (dialog.open) dialog.close();
    dialog.remove();
  };

  const renderStep = () => {
    const progressPct = Math.round((step / totalSteps) * 100);
    const header = h('div', { class: 'wizard-header' },
      h('div', { class: 'row spread' },
        h('span', { class: 'wizard-badge' }, `🪄 Assistant de bienvenue · Étape ${step} / ${totalSteps}`),
        btn('✕', closeWizard, 'ghost tiny')),
      h('div', { class: 'progress-bar big' }, h('span', { style: { width: `${progressPct}%` } })));

    if (step === 1) {
      const codeInput = h('input', { value: draft.inviteCode, placeholder: 'Ex. KALI-012-X9B4', maxlength: 24 });
      const consentChk = h('input', { type: 'checkbox', checked: draft.consentCndp ? 'checked' : null });
      const errNote = h('p', { class: 'note err-text' });
      content.replaceChildren(
        header,
        // Lot AC : l'appli des stores n'a ni programme Bêta ni code d'invitation (règle Apple 2.2).
        store ? h('h2', {}, '👋 Bienvenue dans Kalimati !') : h('h2', {}, '👋 Bienvenue dans Kalimati Bêta !'),
        store
          ? h('p', {}, 'Configurons ensemble l’espace sur mesure de votre enfant en moins d’une minute.')
          : h('p', {}, 'Votre lien d’invitation a bien été détecté. Configurons ensemble l’espace sur-mesure de votre enfant en moins d’une minute.'),
        ...(store ? [] : [h('label', { class: 'field' }, '🎟️ Votre code d’invitation Bêta', codeInput)]),
        h('div', { class: 'card-box soft-green' },
          h('strong', {}, '🛡️ Vie privée'),
          h('ul', { class: 'wizard-list' },
            h('li', {}, '📱 100 % Local-First : le prénom, les vraies photos, les vidéos et la voix de votre enfant restent uniquement dans votre téléphone.'),
            h('li', {}, '🔐 Chiffrement AES-256 : vos sauvegardes sont chiffrées avec votre clé familiale privée avant tout export.'),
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
      const fatherIn = h('input', { value: draft.father, placeholder: 'Ex. Papa ou prénom' });
      const motherIn = h('input', { value: draft.mother, placeholder: 'Ex. Maman' });
      const psyIn = h('input', { value: draft.therapist, placeholder: 'Ex. prénom de la psychologue ou de l’orthophoniste' });
      const cityIn = h('input', { value: draft.city, placeholder: 'Ex. Rabat, Casablanca, Paris…' });
      const genderGirl = h('button', {
        type: 'button',
        class: `pill-btn${draft.gender === 'girl' ? ' active' : ''}`,
        onclick: () => { draft.gender = 'girl'; renderStep(); },
      }, '👧 Fille');
      const genderBoy = h('button', {
        type: 'button',
        class: `pill-btn${draft.gender === 'boy' ? ' active' : ''}`,
        onclick: () => { draft.gender = 'boy'; renderStep(); },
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
          h('label', { class: 'field' }, 'Ville', cityIn),
          h('label', { class: 'field' }, 'Comment il/elle appelle Papa', fatherIn),
          h('label', { class: 'field' }, 'Comment il/elle appelle Maman', motherIn)),
        h('label', { class: 'field' }, 'Psychologue / Orthophoniste référent(e)', psyIn),
        h('div', { class: 'row spread' },
          btn('⬅ Retour', () => { step = 1; renderStep(); }, 'ghost'),
          btn('Continuer ➔', () => {
            if (!nameIn.value.trim()) { nameIn.focus(); nameIn.placeholder = 'Merci d’indiquer le prénom'; return; }
            draft.name = nameIn.value.trim();
            draft.age = ageIn.value.trim();
            draft.sister = sisterIn.value.trim();
            draft.father = fatherIn.value.trim() || 'Papa';
            draft.mother = motherIn.value.trim() || 'Maman';
            draft.therapist = psyIn.value.trim() || 'Orthophoniste';
            draft.city = cityIn.value.trim();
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
            speak(l.code === 'dr' || l.code === 'ar' ? `سلام ${draft.name}` : `Bonjour ${draft.name}`, { lang: l.code === 'dr' || l.code === 'ar' ? 'ar' : 'fr', enFrancais: l.code === 'fr' });
            renderStep();
          },
        }, h('span', { class: 'emoji' }, l.flag), h('span', {}, l.name)))),
        h('div', { class: 'row' },
          btn(`🔊 Tester la voix pour ${draft.name}`, () => {
            speak(`Bonjour ${draft.name}, bienvenue dans Kalimati !`);
          }, 'ghost')),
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
      const downloadKeyTxt = () => {
        const txt = [
          `==========================================================`,
          `🔐 CLÉ DE CHIFFREMENT FAMILIALE KALIMATI (AES-256-GCM)`,
          `==========================================================`,
          `Enfant : ${draft.name} (${draft.city})`,
          ...(isStoreApp() ? [] : [`Code d'invitation Bêta : ${draft.inviteCode}`]),
          `Clé secrète AES-256 : ${draft.familyKey}`,
          `Date de création : ${new Date().toLocaleString('fr-FR')}`,
          ``,
          `IMPORTANT : Conservez précieusement ce fichier sur votre PC ou dans vos notes.`,
          `Cette clé est indispensable pour déchiffrer vos sauvegardes (.kalimati.enc)`,
          `si vous changez de téléphone ou partagez le dossier avec l'AVS / l'orthophoniste.`,
        ].join('\n');
        const blob = new Blob([txt], { type: 'text/plain;charset=utf-8' });
        const a = h('a', { href: URL.createObjectURL(blob), download: `kalimati-cle-secours-${draft.name.toLowerCase()}.txt` });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        copyNotice.textContent = 'Clé téléchargée ✅';
      };

      content.replaceChildren(
        header,
        h('h2', {}, '🔐 Votre Clé de Chiffrement Familiale (AES-256)'),
        h('p', {}, 'Voici la clé secrète unique générée par votre téléphone. Elle chiffre toutes vos sauvegardes pour que personne d’autre que vous ne puisse jamais lire les photos ou le suivi de votre enfant.'),
        h('div', { class: 'key-vault-box' },
          h('code', { class: 'key-code' }, draft.familyKey),
          h('div', { class: 'row wrap' },
            btn('📋 Copier la clé', async () => {
              try { await navigator.clipboard.writeText(draft.familyKey); copyNotice.textContent = 'Copiée dans le presse-papiers ✅'; } catch { copyNotice.textContent = 'Sélectionnez le code ci-dessus.'; }
            }, 'ghost tiny'),
            btn('📥 Télécharger ma clé de secours (.txt)', downloadKeyTxt, 'ghost tiny'),
            copyNotice)),
        h('div', { class: 'row spread' },
          btn('⬅ Retour', () => { step = 4; renderStep(); }, 'ghost'),
          btn('🚀 Activer Kalimati maintenant ✅', async () => {
            if (dryRun) {
              closeWizard();
              window.alert('Essai terminé : rien n’a été changé sur ce téléphone.');
              if (onDone) onDone();
              return;
            }
            await saveProfile({
              name: draft.name,
              age: draft.age,
              sister: draft.sister,
              father: draft.father,
              mother: draft.mother,
              city: draft.city,
            });
            await setChildGender(draft.gender === 'boy' ? 'boy' : 'girl'); // v9.13 : le moteur de phrases suit tout de suite le genre choisi.
            await db.setSetting('therapistName', draft.therapist);
            await db.setSetting('lang', langInfo(draft.lang).code);
            await db.setSetting('cols', Number(draft.cols));
            await db.setSetting('familyEncryptionKey', draft.familyKey);
            await db.setSetting('cndpConsentAt', Date.now());
            await db.setSetting('onboardingCompleted', true);

            // Met à jour la carte "Moi" avec le prénom de l'enfant
            const cards = await db.getAllCards();
            const selfCard = cards.find((c) => c.id === SELF_CARD_ID);
            if (selfCard) {
              selfCard.fr = `${draft.name} (Moi)`;
              selfCard.sayFr = `Je m'appelle ${draft.name}`;
              selfCard.emoji = draft.gender === 'boy' ? '👦' : '👧';
              selfCard.updatedAt = Date.now();
              await db.putCard(selfCard);
            }

            try {
              await activateInviteCode(draft.inviteCode);
            } catch (e) {
              window.alert(e.message);
            }

            closeWizard();
            speak(`Bienvenue ${draft.name} !`);
            if (onDone) onDone(draft);
          }, 'primary')),
      );
    }
  };

  renderStep();
  document.body.append(dialog);
  dialog.showModal();
}

// ---------- Sauvegarde & Restauration Chiffrée AES-256 (.kalimati.enc) ----------
async function blobToDataUrl(blob) {
  if (!blob) return null;
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => resolve(null);
    r.readAsDataURL(blob);
  });
}

async function dataUrlToBlob(dataUrl) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) return null;
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return null;
  const mime = dataUrl.slice(5, comma).split(';')[0] || 'application/octet-stream';
  const bin = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export async function exportEncryptedBackup() {
  let key = await db.getSetting('familyEncryptionKey');
  if (!key) {
    key = generateFamilyKey();
    await db.setSetting('familyEncryptionKey', key);
  }
  const pass = window.prompt(
    '🔐 Clé de chiffrement AES-256 pour protéger cette sauvegarde PC / Cloud :\n(Conservez cette clé pour pouvoir restaurer le fichier sur un autre appareil)',
    key,
  );
  if (!pass) return;

  const cards = await db.getAllCards();
  const serializedCards = await Promise.all(cards.map(async (c) => {
    // v10.21 (Lot 1) : voix par langue dans audios[code] ; les anciens champs audioFr/audioDr sont repris au passage.
    const voiceSource = { ...{ fr: c.audioFr, dr: c.audioDr }, ...(c.audios || {}) };
    const audios = {};
    for (const [code, blob] of Object.entries(voiceSource)) if (blob) audios[code] = await blobToDataUrl(blob);
    const { audioFr, audioDr, ...rest } = c;
    return {
      ...rest,
      photo: c.photo ? await blobToDataUrl(c.photo) : null,
      video: c.video ? await blobToDataUrl(c.video) : null,
      audios,
    };
  }));
  const visuals = await db.getAllVisualOverrides();
  const serializedVisuals = await Promise.all(visuals.map(async (v) => ({
    ...v,
    blob: await blobToDataUrl(v.blob),
  })));

  const bundle = {
    profile,
    clinic,
    lang: await db.getSetting('lang'),
    cols: await db.getSetting('cols'),
    levels: await db.getSetting('levels'),
    customSchedules: await db.getSetting('customSchedules'),
    scheduleTempOverrides: await db.getSetting('scheduleTempOverrides'),
    atecHistory: await db.getSetting('atecHistory'),
    activeInviteCode: await db.getSetting('activeInviteCode'),
    cards: serializedCards,
    visuals: serializedVisuals,
    trials: await db.getAllTrials(),
    abcLogs: await db.getAllAbcLogs(),
    orthoLogs: await db.getAllOrthoLogs(),
  };

  const encryptedText = await encryptPayload(bundle, pass);
  const blob = new Blob([encryptedText], { type: 'application/json;charset=utf-8' });
  const childSlug = (profile.name || 'enfant').toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const link = h('a', {
    href: URL.createObjectURL(blob),
    download: `kalimati-${childSlug}-${dayKey()}.kalimati.enc`,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

export async function importEncryptedBackup(file, onRestored) {
  try {
    const defaultKey = (await db.getSetting('familyEncryptionKey')) || '';
    const pass = window.prompt('🔓 Entrez la clé de chiffrement familiale AES-256 pour déchiffrer ce dossier :', defaultKey);
    if (!pass) return;
    const text = await file.text();
    const data = await decryptPayload(text, pass);
    if (!window.confirm(`Dossier déchiffré avec succès (${(data.cards || []).length} cartes, ${(data.trials || []).length} essais ABA). Restaurer maintenant sur cet appareil ?`)) return;

    if (data.profile) await saveProfile(data.profile);
    if (data.clinic) { Object.assign(clinic, data.clinic); await saveClinic(); }
    if (data.lang) await db.setSetting('lang', data.lang);
    if (data.cols) await db.setSetting('cols', data.cols);
    if (data.levels) await db.setSetting('levels', data.levels);
    if (data.customSchedules) await db.setSetting('customSchedules', data.customSchedules);
    if (data.atecHistory) await db.setSetting('atecHistory', data.atecHistory);
    await db.setSetting('familyEncryptionKey', pass.trim());

    if (Array.isArray(data.cards) && data.cards.length) {
      const cards = await Promise.all(data.cards.map(async (c) => {
        // v10.21 (Lot 1) : voix par langue ; on relit aussi les anciens paquets (audioFr/audioDr).
        const audios = {};
        for (const [code, val] of Object.entries(c.audios || {})) if (val) audios[code] = await dataUrlToBlob(val);
        if (c.audioFr && !audios.fr) audios.fr = await dataUrlToBlob(c.audioFr);
        if (c.audioDr && !audios.dr) audios.dr = await dataUrlToBlob(c.audioDr);
        const { audioFr, audioDr, ...rest } = c;
        return {
          ...rest,
          updatedAt: Date.now(),
          photo: c.photo ? await dataUrlToBlob(c.photo) : null,
          video: c.video ? await dataUrlToBlob(c.video) : null,
          audios,
        };
      }));
      await db.clearCards();
      await db.putCards(cards);
      // Lot 2 (L2-10) : restauration chiffrée = action adulte → nouvelle empreinte, sans jamais bloquer.
      try { await db.setSetting('layoutFingerprint', await layoutFingerprint(cards)); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_non_bloquant', { module: 'modules/admin-files.js', sev: 'warn' }); }
    }
    if (Array.isArray(data.visuals) && data.visuals.length) {
      const vis = await Promise.all(data.visuals.map(async (v) => ({
        ...v,
        blob: await dataUrlToBlob(v.blob),
      })));
      await db.putVisualOverrides(vis);
    }
    if (Array.isArray(data.trials) && data.trials.length) await db.putTrials(data.trials);
    if (Array.isArray(data.abcLogs) && data.abcLogs.length) await db.putAbcLogs(data.abcLogs);
    if (Array.isArray(data.orthoLogs) && data.orthoLogs.length) await db.putOrthoLogs(data.orthoLogs);

    await loadContext();
    window.alert('Dossier familial restauré et déchiffré avec succès ✅');
    if (onRestored) onRestored();
  } catch (err) {
    window.alert(err.message || 'Impossible de restaurer cette sauvegarde chiffrée.');
  }
}

// ---------- 4. Bonus pratique : « Lien Partage Équipe » & Sauvegarde Chiffrée (Côté Parent ⚙️ Settings) ----------
export function parentBetaSettingsBox({ onRefresh } = {}) {
  const wrap = h('section', { class: 'card-box beta-parent-box' });

  const render = async () => {
    const activeCode = (await db.getSetting('activeInviteCode')) || 'KALI-LOCAL';
    let familyKey = await db.getSetting('familyEncryptionKey');
    if (!familyKey) {
      familyKey = generateFamilyKey();
      await db.setSetting('familyEncryptionKey', familyKey);
    }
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
      const waHref = buildWhatsAppTeamLink(teamCode, roleName, profile.name);

      if (myInvite) {
        myInvite.teamLinks = [...(myInvite.teamLinks || []), { role: roleName, code: teamCode, createdAt: Date.now() }];
        await saveBetaInvites(invites);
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
      type: 'file',
      accept: '.enc,.json,application/json',
      hidden: true,
      onchange: async (e) => {
        const f = e.target.files && e.target.files[0];
        e.target.value = '';
        if (f) await importEncryptedBackup(f, onRefresh);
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
          btn('🪄 Assistant de configuration', () => openSetupWizard({ inviteCode: activeCode, onDone: onRefresh }), 'ghost')),
        h('p', { class: 'note' }, `Clé de ce téléphone : ${familyKey}`),
      );
      return;
    }

    wrap.replaceChildren(
      h('div', { class: 'row spread wrap' },
        h('h3', {}, '🤝 Partage Équipe (AVS / Orthophoniste) & Chiffrement Familial AES-256'),
        h('span', { class: 'status-pill ok' }, `🎟️ ${activeCode} · Activé ✅`)),
      h('p', { class: 'note' }, `Générez un sous-lien sécurisé rattaché au dossier de ${profile.name || 'votre enfant'} pour que l’AVS ou l’orthophoniste puisse saisir les essais ABA sur son téléphone sans que vous ayez à demander un nouveau code à l’administrateur.`),
      h('div', { class: 'row wrap' },
        roleSelect,
        btn('🤝 Inviter l’AVS / l’Orthophoniste', generateTeamSubLink, 'primary')),
      teamResultBox,
      h('hr', { class: 'soft-hr' }),
      h('div', { class: 'row wrap' },
        btn('🔐 Exporter sauvegarde chiffrée (.kalimati.enc)', exportEncryptedBackup, 'ghost'),
        h('label', { class: 'btn ghost' }, '🔓 Restaurer sauvegarde chiffrée', fileInput),
        btn('🪄 Assistant de configuration (Setup Wizard)', () => openSetupWizard({ inviteCode: activeCode, onDone: onRefresh }), 'ghost')),
      h('p', { class: 'note' }, `Clé AES-256 de ce téléphone : ${familyKey} · Stockage persistant navigateur activé.`),
      h('details', { class: 'beta-fb-details' },
        h('summary', {}, '💡 Envoyer un retour Bêta ou signaler un bug'),
        h('div', { class: 'stack' },
          h('div', { class: 'row wrap' }, fbCat, fbInput),
          h('div', { class: 'row' },
            btn('📨 Envoyer mon retour Bêta', async () => {
              if (!fbInput.value.trim()) { fbSent.textContent = 'Écrivez d’abord votre message.'; return; }
              await addBetaFeedback({ category: fbCat.value, message: fbInput.value });
              fbInput.value = '';
              fbSent.textContent = 'Merci ! Votre retour est enregistré sur ce téléphone ✅ Pour l’envoyer, partagez-le aussi par WhatsApp.';
            }, 'primary'),
            fbSent))),
    );
  };

  render();
  return wrap;
}

