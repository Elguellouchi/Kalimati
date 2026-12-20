// pro-cabinet.js — Vues de l'Espace Pro Cloud dans le cabinet (connexion, dossiers, droits).
// Lot Pro (v10.68). Dépendances : util.js, pro-auth.js, pro-backend.js.
// API exportée : proCloudBox, proRightsBox.
// État partagé : aucun — le contexte { pro, draw, reload, … } vient de cabinet.js.
// Journal : aucun (pro-auth/pro-backend journalisent leurs refus).
// Tests : tools/test-pro-backend.mjs (invariants statiques), tools/test-cabinet.mjs.
//
// Règle : aucune requête au chargement. Tout appel réseau vient d'un toucher explicite,
// et l'écran ne manipule que des fiches pseudonymisées.

import { h, btn } from './util.js';
import { proSignIn, proSignUp, proSignOut, proEmail, proLicenseProblem } from './pro-auth.js';
import { isNativeApp } from './native-bridge.js';
import { isStoreApp, storeTextsForPage } from './store-app.js'; // Lot AB (v10.96)
import {
  listProChildren, createProChildAccount, archiveProChild,
  revokeProChildLink, syncProCabinetFollowups, proPairingLinkFor, linkProChildrenLocally,
} from './pro-backend.js';

async function refreshProChildren(pro, draw) {
  try {
    // M-03 / M-04 : la liste affiche le surnom local et copie une fois un ancien surnom serveur.
    pro.children = await linkProChildrenLocally(await listProChildren());
    pro.loadedOnce = true;
    pro.message = pro.children.length
      ? `✅ ${pro.children.length} dossier(s) pro chargé(s).`
      : 'Aucun dossier pro pour le moment.';
  } catch (err) {
    pro.message = `⚠️ ${err?.message || err}`;
  }
  draw();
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
  const syncBtn = btn('🔄 Synchroniser les fiches', async () => {
    syncBtn.disabled = true;
    status.textContent = 'Synchronisation…';
    try {
      const meta = await syncProCabinetFollowups();
      pro.message = `✅ ${meta.imported} fiche(s) reçue(s), ${meta.pushed} envoyée(s)${meta.invalid ? `, ${meta.invalid} ignorée(s)` : ''}.`;
      await reload();
    } catch (err) {
      pro.message = `⚠️ ${err?.message || err}`;
      draw();
    } finally {
      syncBtn.disabled = false;
    }
  }, 'primary');
  const listBtn = btn('📁 Mes dossiers pro', async () => {
    listBtn.disabled = true;
    await refreshProChildren(pro, draw);
    listBtn.disabled = false;
  }, 'ghost');
  const signOutBtn = btn('Se déconnecter', async () => {
    await proSignOut();
    pro.session = null;
    pro.email = '';
    pro.children = [];
    pro.message = 'Déconnecté. Le cabinet local reste intact.';
    draw();
  }, 'ghost tiny');
  const adminBtn = btn('🛡️ Super-Admin', () => ctx.openAdmin(), 'ghost tiny');

  const aliasInput = h('input', { maxlength: 40, placeholder: 'Surnom (reste dans ce téléphone)', 'aria-label': 'Surnom du dossier pro (reste dans ce téléphone)' });
  const codeInput = h('input', { maxlength: 9, placeholder: 'Code imposé KALI-XXXX (facultatif)', 'aria-label': 'Code dossier imposé' });
  const createBtn = btn('➕ Créer un dossier pro', async () => {
    createBtn.disabled = true;
    status.textContent = 'Création du dossier…';
    try {
      const result = await createProChildAccount({ aliasLabel: aliasInput.value, patientCode: codeInput.value });
      pro.message = `✅ Dossier ${result.child.patientCode} créé. Lien d’appairage (à transmettre une seule fois) : ${result.pairingLink}`;
      await refreshProChildren(pro, draw);
      await reload();
    } catch (err) {
      pro.message = `⚠️ ${err?.message || err}`;
      draw();
    } finally {
      createBtn.disabled = false;
    }
  }, 'ghost');

  const childrenList = pro.children.length
    ? h('div', { class: 'cab-history' }, pro.children.map((child) => {
      const revokeBtn = h('button', { type: 'button', class: 'btn ghost tiny' }, '🔓 Révoquer le lien');
      let armed = false;
      revokeBtn.onclick = async () => {
        if (!armed) {
          armed = true;
          revokeBtn.textContent = 'Confirmer la révocation ?';
          setTimeout(() => { armed = false; revokeBtn.textContent = '🔓 Révoquer le lien'; }, 5000);
          return;
        }
        try {
          await revokeProChildLink(child.id);
          pro.message = `✅ Lien du dossier ${child.patientCode} révoqué.`;
          await refreshProChildren(pro, draw);
          await reload();
        } catch (err) {
          pro.message = `⚠️ ${err?.message || err}`;
          draw();
        }
      };
      return h('div', { class: 'cab-history-row' },
        h('strong', {}, `${child.emoji} ${child.localLabel || 'Dossier'} · ${child.patientCode}`),
        h('span', {}, child.status === 'archived' ? 'Archivé' : 'Actif'),
        h('span', {}, child.lastSyncAt ? `MAJ ${shortDay(String(child.lastSyncAt).slice(0, 10))}` : 'Jamais synchronisé'),
        h('div', { class: 'row' },
          btn('📋 Copier le lien', async () => {
            const link = await proPairingLinkFor(child.id);
            pro.message = link && await copyText(link) ? '✅ Lien d’appairage copié.' : 'Lien indisponible sur cet appareil : créez un nouveau dossier.';
            draw();
          }, 'ghost tiny'),
          btn('🗄️ Archiver', async () => {
            try {
              await archiveProChild(child.id);
              pro.message = `✅ Dossier ${child.patientCode} archivé.`;
              await refreshProChildren(pro, draw);
              await reload();
            } catch (err) {
              pro.message = `⚠️ ${err?.message || err}`;
              draw();
            }
          }, 'ghost tiny'),
          revokeBtn));
    }))
    : h('p', { class: 'note' }, 'Touchez « Mes dossiers pro » pour afficher les dossiers liés à votre compte.');

  return h('section', { class: 'card-box stack pro-cloud' },
    h('div', { class: 'row spread' },
      h('h3', {}, '☁️ Espace Pro Cloud'),
      h('div', { class: 'row' }, h('small', { class: 'note' }, pro.email || 'Connecté'), signOutBtn)),
    h('p', { class: 'note' }, 'Le serveur ne reçoit que le code KALI-XXXX et les scores. Jamais de prénom, de surnom, de photo, de voix ni de phrase.'),
    h('p', { class: 'note' }, 'La synchronisation ne part que si vous la touchez.'),
    h('div', { class: 'row wrap' }, syncBtn, listBtn, adminBtn),
    h('details', { class: 'card-box' },
      h('summary', {}, '➕ Nouveau dossier pro (code + lien d’appairage)'),
      h('p', { class: 'note' }, 'Un code KALI-XXXX relie la fiche de la famille. Le lien d’appairage contient une clé secrète après le # : ne le transférez pas à une autre personne.'),
      h('div', { class: 'row wrap' }, aliasInput, codeInput, createBtn)),
    h('h4', {}, 'Dossiers liés à ce compte'),
    childrenList,
    status);
}

function proSignInBox(ctx) {
  const { pro, draw } = ctx;
  const emailInput = h('input', { type: 'email', autocomplete: 'username', placeholder: 'Email professionnel', 'aria-label': 'Email professionnel' });
  const passInput = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Mot de passe', 'aria-label': 'Mot de passe' });
  const status = h('p', { class: 'note', role: 'status' }, pro.message);
  const signInBtn = btn('Se connecter', async () => {
    signInBtn.disabled = true;
    status.textContent = 'Connexion…';
    try {
      const session = await proSignIn(emailInput.value, passInput.value);
      pro.session = session;
      pro.email = session.email || (await proEmail());
      pro.message = '';
      // Aucun profil n'est créé ici : il l'a été côté serveur (trigger auth.users),
      // en « pending », après confirmation de l'email.
      await refreshProChildren(pro, draw);
    } catch (err) {
      status.textContent = `⚠️ ${err?.message || err}`;
    } finally {
      signInBtn.disabled = false;
    }
  }, 'primary');

  const roleSelect = h('select', { 'aria-label': 'Rôle professionnel' },
    h('option', { value: 'orthophoniste' }, 'Orthophoniste'),
    h('option', { value: 'pedopsychiatre' }, 'Pédopsychiatre'),
    h('option', { value: 'psychologue' }, 'Psychologue'));
  const specialtyInput = h('input', { maxlength: 60, placeholder: 'Spécialité (facultatif)', 'aria-label': 'Spécialité' });
  const licenseInput = h('input', {
    required: '',
    inputmode: 'numeric',
    maxlength: 20,
    placeholder: 'N° RPPS, ADELI, d’ordre ou INPE (obligatoire)',
    'aria-label': 'Numéro RPPS, ADELI, numéro d’ordre ou INPE',
  });
  const signUpPass = h('input', { type: 'password', autocomplete: 'new-password', placeholder: 'Mot de passe (6 caractères minimum)', 'aria-label': 'Nouveau mot de passe' });
  const signUpBtn = btn('Créer mon compte praticien', async () => {
    signUpBtn.disabled = true;
    status.textContent = 'Création du compte…';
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
      pro.message = '✅ Compte créé. Un administrateur doit vérifier votre numéro et activer votre compte avant de créer des dossiers.';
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
    // Lot V : dans l'appli des stores, aucun compte ne se crée (sinon Apple et Google exigent la
    // suppression du compte dans l'appli). La connexion reste possible ; l'inscription se fait sur le web.
    isNativeApp() ? h('p', { class: 'note pro-signup-web' }, 'Pas encore de compte praticien ? Il se crée depuis la version web de Kalimati, puis vous vous connectez ici.') : h('details', { class: 'card-box' },
      h('summary', {}, '🆕 Créer un compte praticien'),
      h('p', { class: 'note' }, 'La confirmation d’email est obligatoire. Le compte démarre « en attente » : un administrateur vérifie le numéro professionnel et l’active. Aucun dossier ne peut être créé avant.'),
      h('div', { class: 'row wrap' }, roleSelect, specialtyInput, licenseInput, signUpPass),
      h('div', { class: 'row' }, signUpBtn)));
}

export function proRightsBox(ctx, record) {
  if (isStoreApp()) return null;
  const { pro, draw, notify } = ctx;
  const child = (pro.children || []).find((row) => row.patientCode === record.code);
  const claim = (text) => notify(text);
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
  const revokeBtn = h('button', { type: 'button', class: 'btn ghost tiny' }, '🔓 Révoquer le lien');
  let armed = false;
  revokeBtn.onclick = async () => {
    if (!armed) {
      armed = true;
      revokeBtn.textContent = 'Confirmer ?';
      setTimeout(() => { armed = false; revokeBtn.textContent = '🔓 Révoquer le lien'; }, 5000);
      return;
    }
    try {
      await revokeProChildLink(child.id);
      await refreshProChildren(pro, draw);
      claim('✅ Lien d’appairage révoqué. La fiche déjà reçue reste dans le cabinet.');
    } catch (err) {
      claim(`⚠️ ${err?.message || err}`);
    }
  };
  return h('details', { class: 'card-box' },
    h('summary', {}, '🔑 Droits du dossier pro'),
    h('p', { class: 'note' }, `Dossier ${child.patientCode} · ${child.status === 'archived' ? 'archivé' : 'actif'}.`),
    h('div', { class: 'row wrap' },
      btn('🗄️ Archiver', async () => {
        try {
          await archiveProChild(child.id);
          await refreshProChildren(pro, draw);
          claim(`✅ Dossier ${child.patientCode} archivé.`);
        } catch (err) {
          claim(`⚠️ ${err?.message || err}`);
        }
      }, 'ghost tiny'),
      revokeBtn));
}
