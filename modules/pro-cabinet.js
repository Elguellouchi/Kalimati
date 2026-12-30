// pro-cabinet.js — Vues de l'Espace Pro Cloud dans le cabinet (connexion, dossiers, droits).
// Lot Pro (v10.68). Dépendances : db.js, util.js, pro-auth.js, pro-backend.js, meme-enfant.js, cabinet-plan-picker.js.
// API exportée : proCloudBox, proRightsBox.
// État partagé : aucun — le contexte { pro, draw, reload, … } vient de cabinet.js.
// Journal : JS_RUNTIME si une clé d'appairage ne peut pas être lue (pro-auth/pro-backend journalisent leurs refus).
// Tests : tools/test-pro-backend.mjs (invariants statiques), tools/test-cabinet.mjs, tools/test-lot-al-a05.mjs.
//
// Règle : aucune requête au chargement. Tout appel réseau vient d'un toucher explicite,
// et l'écran ne manipule que des fiches pseudonymisées.

import * as db from '../db.js';
import { h, btn, dayKey, retenir } from './util.js';
import { CODE_INTERDIT, codeProblem } from './followup.js';
import { questionMemeEnfant, separerDossier } from './meme-enfant.js'; // 11.07 (réponse 67)
import { movePlanDraft } from './cabinet-plan-picker.js';
import { proSignIn, proSignUp, proSignOut, proEmail, proIsSignedIn, proLicenseProblem } from './pro-auth.js';
import { isStoreApp, storeTextsForPage } from './store-app.js'; // Lot AB (v10.96)
import { LOG_TYPES, logDiagnostic } from './error-log.js';
import {
  listProChildren, createProChildAccount, archiveProChild, unarchiveProChild, getProProfile, lastProSync,
  revokeProChildLink, syncProCabinetFollowups, proPairingLinkFor, linkProChildrenLocally, localDayOf,
} from './pro-backend.js';

// Deux lignes sous la boîte : le résultat du geste, et un avertissement s'il y en a un. Elles changent ensemble.
function say(pro, message, warning = '') {
  pro.message = message;
  pro.warning = warning;
}

// Une erreur se dit telle quelle. Si la session vient d'être fermée (A05-13), l'écran revient à la connexion.
async function sayError(pro, err, message = '') {
  const text = `⚠️ ${err?.message || err}`;
  say(pro, message || text, message ? text : '');
  if (await proIsSignedIn()) return;
  pro.session = null;
  pro.children = [];
}

// A05-19 : un compte pas encore activé, ou suspendu, se dit tout de suite. '' si tout va bien ou si on ne sait pas.
async function accountNotice() {
  let status;
  try {
    status = (await getProProfile())?.status;
  } catch {
    return ''; // déjà au journal (pro-backend.js) ; si la panne dure, le prochain geste la dira
  }
  if (status === 'pending') return 'Compte en attente : un administrateur doit vérifier votre numéro et l’activer. Vous pourrez ensuite créer des dossiers.';
  if (status === 'suspended') return 'Compte suspendu : écrivez à l’administrateur de Kalimati.';
  return '';
}

// message = le résultat du geste qui vient d'être fait (dossier créé, archivé…) : il reste à l'écran (A05-08).
// Avant, « N dossier(s) chargé(s) » le remplaçait aussitôt, et le lien d'appairage n'était jamais visible.
async function refreshProChildren(pro, draw, message = '', { signIn = false } = {}) {
  try {
    // M-03 / M-04 : la liste affiche le surnom local et copie une fois un ancien surnom serveur.
    pro.children = await linkProChildrenLocally(await listProChildren());
    const notice = signIn || !pro.children.length ? await accountNotice() : '';
    const count = pro.children.length
      ? `✅ ${pro.children.length} dossier(s) pro chargé(s).`
      : (notice ? '' : 'Aucun dossier pro pour le moment.');
    say(pro, message || count, notice);
  } catch (err) {
    await sayError(pro, err, message);
  }
  draw();
}

// Geste qui coupe quelque chose : deux touchers. Le second ne compte qu'après 0,6 s (double toucher involontaire,
// A07-58) et avant 5 s ; le bouton se ferme pendant l'envoi.
function confirmButton(label, confirmLabel, action) {
  const button = h('button', { type: 'button', class: 'btn ghost tiny' }, label);
  let armedAt = 0;
  let timer = 0;
  const disarm = () => { armedAt = 0; clearTimeout(timer); button.textContent = label; };
  button.onclick = async () => {
    if (!armedAt) {
      armedAt = Date.now();
      button.textContent = confirmLabel;
      timer = setTimeout(disarm, 5000);
      return;
    }
    if (Date.now() - armedAt < 600) return;
    disarm();
    button.disabled = true;
    try { await action(); } finally { button.disabled = false; }
  };
  return button;
}

// Archiver, remettre, révoquer : mêmes boutons et mêmes phrases dans la liste et dans la fiche.
// after(message) : ce que l'écran fait quand le geste a marché.
function childActions(child, { after, fail }) {
  const run = (work) => async () => {
    try { await after(await work()); } catch (err) { await fail(err); }
  };
  const archived = child.status === 'archived';
  return [
    archived
      ? btn('↩️ Remettre', run(async () => {
        await unarchiveProChild(child.id);
        return `✅ Dossier ${child.patientCode} remis dans la liste active.`;
      }), 'ghost tiny')
      : confirmButton('🗄️ Archiver', 'Confirmer l’archivage ?', run(async () => {
        await archiveProChild(child.id);
        return `✅ Dossier ${child.patientCode} archivé.`;
      })),
    confirmButton('🔓 Révoquer le lien', 'Confirmer la révocation ?', run(async () => {
      const { relayCleared } = await revokeProChildLink(child.id);
      return relayCleared
        ? `✅ Lien du dossier ${child.patientCode} révoqué, copie du serveur effacée. La famille doit maintenant changer de clé familiale.`
        : `✅ Lien du dossier ${child.patientCode} révoqué. Sa clé n’est pas dans ce téléphone : demandez à la famille d’effacer la copie du serveur et de changer de clé familiale.`;
    })),
  ];
}

// Lot AB (v10.96) : dans l'appli des stores, l'Espace Pro Cloud reste sur la version web.
// Le cabinet local, lui, marche comme avant, sans compte et sans réseau.
function storeAppProNote() {
  return h('section', { class: 'card-box stack pro-cloud pro-store-app' },
    h('h3', {}, '☁️ Espace Pro Cloud'),
    h('p', { class: 'note pro-store-note' }, storeTextsForPage().team));
}

export function proCloudBox(ctx) {
  if (isStoreApp()) return storeAppProNote();
  const { pro, draw, reload, copyText, shortDay } = ctx;
  if (!pro.session) return proSignInBox(ctx);
  const status = h('p', { class: 'note', role: 'status' }, pro.message);
  const warning = pro.warning ? h('p', { class: 'note', role: 'status' }, pro.warning) : null;
  const lastSync = h('p', { class: 'note', hidden: true });
  void lastProSync().then((meta) => {
    if (!meta?.at || (meta.userId && meta.userId !== pro.session?.userId)) return;
    lastSync.textContent = `Dernière synchro : ${shortDay(dayKey(new Date(meta.at)))}.`;
    lastSync.hidden = false;
  });
  const busy = (text) => { status.textContent = text; warning?.remove(); };
  const synchroniser = async (acceptes = []) => {
    syncBtn.disabled = true;
    busy('Synchronisation…');
    try {
      const meta = await syncProCabinetFollowups({ acceptes });
      pro.douteux = meta.douteux || [];
      say(pro, `✅ ${meta.imported} fiche(s) reçue(s), ${meta.pushed} envoyée(s)${meta.invalid ? `, ${meta.invalid} ignorée(s)` : ''}.`,
        meta.refused.length ? `⚠️ Le serveur a refusé une fiche de : ${meta.refused.join(', ')}.` : '');
      await reload();
    } catch (err) {
      await sayError(pro, err);
      draw();
    } finally {
      syncBtn.disabled = false;
    }
  };
  const syncBtn = btn('🔄 Synchroniser les fiches', () => synchroniser(), 'primary');
  // 11.07 (réponse 67) : le dossier du serveur et celui de ce téléphone ne se ressemblent pas. Rien n'a été réuni ni envoyé pour ce code.
  // « Non » : celui de ce téléphone garde toutes ses fiches sous un nouveau code ; celui du serveur garde l'ancien.
  const questions = (pro.douteux || []).map(({ code, ecarts }) => ({ record: ctx.recordOf?.(code), code, ecarts })).filter(({ record }) => record)
    .map(({ record, code, ecarts }) => questionMemeEnfant({
      record,
      ecarts,
      onOui: () => synchroniser([code]),
      onNon: async () => {
        try {
          const separe = await separerDossier(db, code);
          if (separe) await movePlanDraft(code, separe.code);
        } catch (err) { await sayError(pro, err); await reload(); return; }
        await synchroniser();
      },
    }));
  const listBtn = btn('📁 Mes dossiers pro', async () => {
    listBtn.disabled = true;
    await refreshProChildren(pro, draw);
    listBtn.disabled = false;
  }, 'ghost');
  const signOutBtn = btn('Se déconnecter', async () => {
    const cleared = await proSignOut();
    pro.session = null;
    pro.email = ''; delete pro.saisie;
    pro.children = [];
    say(pro, 'Déconnecté. Le cabinet local reste intact.',
      cleared ? '' : '⚠️ La session n’a pas pu être retirée de ce téléphone. Reconnectez-vous, puis touchez encore « Se déconnecter ».');
    draw();
  }, 'ghost tiny');
  const adminBtn = btn('🛡️ Super-Admin', () => ctx.openAdmin(), 'ghost tiny');

  const saisie = pro.saisie ||= {}; // lot 1 (n° 18) : un refus redessine l'écran ; ce qui est tapé revient
  const aliasInput = retenir(h('input', { maxlength: 40, placeholder: 'Surnom (reste dans ce téléphone)', 'aria-label': 'Surnom du dossier pro (reste dans ce téléphone)' }), saisie, 'surnom');
  const codeInput = retenir(h('input', { maxlength: 9, placeholder: 'Code imposé KALI-XXXX (facultatif)', 'aria-label': 'Code dossier imposé' }), saisie, 'code');
  const createBtn = btn('➕ Créer un dossier pro', async () => {
    createBtn.disabled = true;
    busy('Création du dossier…');
    try {
      if (codeProblem(codeInput.value.trim().toUpperCase()) === 'interdit') throw new Error(CODE_INTERDIT); // lot 1 (n° 21)
      const result = await createProChildAccount({ aliasLabel: aliasInput.value, patientCode: codeInput.value });
      delete pro.saisie;
      await refreshProChildren(pro, draw, `✅ Dossier ${result.child.patientCode} créé. Lien d’appairage (à transmettre une seule fois) : ${result.pairingLink}`);
      if (!result.keySaved) pro.warning = '⚠️ Ce lien n’a pas pu être gardé dans ce téléphone : copiez-le maintenant, il ne sera plus affiché.';
      await reload();
    } catch (err) {
      await sayError(pro, err);
      draw();
    } finally {
      createBtn.disabled = false;
    }
  }, 'ghost');

  // A05-09 : « pas de clé ici », « lecture ratée » et « copie refusée » sont trois choses différentes.
  const copyLink = async (child) => {
    try {
      const link = await proPairingLinkFor(child.id);
      if (!link) say(pro, 'La clé de ce lien n’est pas dans ce téléphone. Utilisez le téléphone qui a créé le dossier.');
      else if (await copyText(link)) say(pro, '✅ Lien d’appairage copié.');
      else say(pro, `Le navigateur a refusé la copie. Lien à copier à la main : ${link}`);
    } catch {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, 'pro_link_read_failed', { module: 'modules/pro-cabinet.js', sev: 'warn' });
      say(pro, '⚠️ Le lien n’a pas pu être lu dans ce téléphone. Réessayez.');
    }
    draw();
  };

  const childrenList = pro.children.length
    ? h('div', { class: 'cab-history' }, pro.children.map((child) => h('div', { class: 'cab-history-row' },
      h('strong', {}, `${child.emoji} ${child.localLabel || 'Dossier'} · ${child.patientCode}`),
      h('span', {}, child.status === 'archived' ? 'Archivé' : 'Actif'),
      h('span', {}, child.lastSyncAt ? `MAJ ${shortDay(localDayOf(child.lastSyncAt))}` : 'Jamais synchronisé'),
      h('div', { class: 'row' },
        btn('📋 Copier le lien', () => copyLink(child), 'ghost tiny'),
        childActions(child, {
          after: async (message) => { await refreshProChildren(pro, draw, message); await reload(); },
          fail: async (err) => { await sayError(pro, err); draw(); },
        })))))
    : h('p', { class: 'note' }, 'Touchez « Mes dossiers pro » pour afficher les dossiers liés à votre compte.');

  return h('section', { class: 'card-box stack pro-cloud' },
    h('div', { class: 'row spread' },
      h('h3', {}, '☁️ Espace Pro Cloud'),
      h('div', { class: 'row' }, h('small', { class: 'note' }, pro.email || 'Connecté'), signOutBtn)),
    h('p', { class: 'note' }, 'Le serveur ne reçoit que le code KALI-XXXX et les scores. Jamais de prénom, de surnom, de photo, de voix ni de phrase.'),
    h('p', { class: 'note' }, 'La synchronisation ne part que si vous la touchez.'),
    h('div', { class: 'row wrap' }, syncBtn, listBtn, adminBtn),
    questions,
    h('details', { class: 'card-box' },
      h('summary', {}, '➕ Nouveau dossier pro (code + lien d’appairage)'),
      h('p', { class: 'note' }, 'Un code KALI-XXXX relie la fiche de la famille. Le lien d’appairage contient une clé secrète après le # : ne le transférez pas à une autre personne.'),
      h('div', { class: 'row wrap' }, aliasInput, codeInput, createBtn)),
    h('h4', {}, 'Dossiers liés à ce compte'),
    childrenList,
    status,
    warning,
    lastSync);
}

function proSignInBox(ctx) {
  const { pro, draw } = ctx;
  const saisie = pro.saisie ||= {}; // lot 1 (n° 18) : changer d'espace redessine l'écran ; tout revient, sauf les mots de passe
  const emailInput = retenir(h('input', { type: 'email', autocomplete: 'username', placeholder: 'Email professionnel', 'aria-label': 'Email professionnel' }), saisie, 'email');
  const passInput = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Mot de passe', 'aria-label': 'Mot de passe' });
  const status = h('p', { class: 'note', role: 'status' }, pro.message);
  const warning = pro.warning ? h('p', { class: 'note', role: 'status' }, pro.warning) : null;
  const signInBtn = btn('Se connecter', async () => {
    signInBtn.disabled = true;
    status.textContent = 'Connexion…';
    warning?.remove();
    try {
      const session = await proSignIn(emailInput.value, passInput.value);
      pro.session = session;
      pro.email = session.email || (await proEmail());
      say(pro, '');
      // Aucun profil n'est créé ici : il l'a été côté serveur (trigger auth.users),
      // en « pending », après confirmation de l'email. On lit seulement son statut, pour le dire (A05-19).
      await refreshProChildren(pro, draw, '', { signIn: true });
    } catch (err) {
      status.textContent = `⚠️ ${err?.message || err}`;
    } finally {
      signInBtn.disabled = false;
    }
  }, 'primary');

  const roleSelect = retenir(h('select', { 'aria-label': 'Rôle professionnel' },
    h('option', { value: 'orthophoniste' }, 'Orthophoniste'),
    h('option', { value: 'pedopsychiatre' }, 'Pédopsychiatre'),
    h('option', { value: 'psychologue' }, 'Psychologue')), saisie, 'role');
  const specialtyInput = retenir(h('input', { maxlength: 60, placeholder: 'Spécialité (facultatif)', 'aria-label': 'Spécialité' }), saisie, 'specialite');
  const licenseInput = retenir(h('input', {
    required: '',
    inputmode: 'numeric',
    maxlength: 20,
    placeholder: 'N° RPPS, ADELI, d’ordre ou INPE (obligatoire)',
    'aria-label': 'Numéro RPPS, ADELI, numéro d’ordre ou INPE',
  }), saisie, 'numero');
  const signUpPass = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'Mot de passe (6 caractères minimum)', 'aria-label': 'Nouveau mot de passe' });
  const signUpBtn = btn('Créer mon compte praticien', async () => {
    signUpBtn.disabled = true;
    status.textContent = 'Création du compte…';
    warning?.remove();
    try {
      const licenseProblem = proLicenseProblem(licenseInput.value);
      if (licenseProblem) throw new Error(licenseProblem);
      // Le profil est créé par le trigger serveur, jamais par le client.
      const result = await proSignUp(emailInput.value, signUpPass.value, {
        role: roleSelect.value,
        specialty: specialtyInput.value,
        rpps: licenseInput.value,
      });
      if (result.needsEmailConfirmation) {
        status.textContent = '✅ Compte créé. Confirmez votre email (obligatoire), puis connectez-vous : un administrateur activera ensuite votre compte.';
        return;
      }
      pro.session = result.session;
      pro.email = result.session?.email || '';
      say(pro, '✅ Compte créé. Un administrateur doit vérifier votre numéro et activer votre compte avant de créer des dossiers.');
      draw();
    } catch (err) {
      status.textContent = `⚠️ ${err?.message || err}`;
    } finally {
      signUpBtn.disabled = false;
    }
  }, 'ghost');

  return h('section', { class: 'card-box stack pro-cloud' },
    h('h3', {}, '☁️ Espace Pro Cloud (orthophonistes, pédopsychiatres, psychologues)'),
    h('p', { class: 'note' }, 'Facultatif et réversible. Suppose le « Mode équipe » (Progrès → Réseau). Le cabinet local fonctionne sans compte.'),
    h('div', { class: 'row wrap' }, emailInput, passInput, signInBtn),
    status,
    warning,
    // Appli des stores : cette boîte n'est jamais dessinée (proCloudBox rend storeAppProNote avant), donc aucun compte
    // ne s'y crée. Apple et Google exigeraient sinon la suppression du compte dans l'appli (Lot V, puis Lot AB).
    h('details', { class: 'card-box' },
      h('summary', {}, '🆕 Créer un compte praticien'),
      h('p', { class: 'note' }, 'La confirmation d’email est obligatoire. Le compte démarre « en attente » : un administrateur vérifie le numéro professionnel et l’active. Aucun dossier ne peut être créé avant.'),
      h('div', { class: 'row wrap' }, roleSelect, specialtyInput, licenseInput, signUpPass),
      h('div', { class: 'row' }, signUpBtn)));
}

export function proRightsBox(ctx, record) {
  if (isStoreApp()) return null;
  const { pro, draw, notify } = ctx;
  const child = (pro.children || []).find((row) => row.patientCode === record.code);
  if (!pro.session) {
    return h('details', { class: 'card-box' },
      h('summary', {}, '🔑 Droits du dossier pro'),
      h('p', { class: 'note' }, 'Connectez-vous à l’Espace Pro Cloud pour archiver ce dossier ou révoquer son lien.'));
  }
  if (!child) {
    return h('details', { class: 'card-box' },
      h('summary', {}, '🔑 Droits du dossier pro'),
      h('p', { class: 'note' }, 'Cet enfant n’est pas lié à un dossier pro de ce compte. Touchez « Mes dossiers pro » dans le cabinet.'));
  }
  return h('details', { class: 'card-box' },
    h('summary', {}, '🔑 Droits du dossier pro'),
    h('p', { class: 'note' }, `Dossier ${child.patientCode} · ${child.status === 'archived' ? 'archivé' : 'actif'}.`),
    h('div', { class: 'row wrap' }, childActions(child, {
      after: async (message) => { await refreshProChildren(pro, draw, message); notify(message); },
      fail: async (err) => { await sayError(pro, err); notify(pro.message); },
    })));
}
