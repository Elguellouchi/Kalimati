// sync-lien.js — Un lien « #key=… » demande à rejoindre un salon. Rien ne change sans une vraie réponse de l'adulte (Lot AL, A04-03, A05-05).
// Avant, ouvrir le lien suffisait : la clé de la famille était remplacée, la synchro automatique s'allumait et les données de l'enfant partaient
// dans le salon de l'auteur du lien. Maintenant : un petit avis pour tous, puis la question, seulement derrière le cadenas parent.
// Dépendances : ./util.js, ./sync-chiffre.js, ./error-log.js. cloud-sync.js donne la clé actuelle et la fonction qui enregistre.
// API exportée : lireCleDuLien, recevoirLien.
// État partagé : le numéro de la dernière demande (une seule question à la fois).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (clé non enregistrée), jamais la clé.
// Tests : tools/test-lot-al-a04.mjs, tools/test-reponses-c.mjs (réponse 65).
import { h } from './util.js';
import { familyKeyProblem, normaliserCle } from './sync-chiffre.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const estCle = (morceau) => /^key(?:=|$)/i.test(morceau);
const decoder = (brut) => { try { return decodeURIComponent(brut); } catch { return brut; /* adresse abîmée en route : lue telle quelle */ } };
// Lit la clé d'une adresse « …#key=CLE&grille=1 ». `reste` : la même adresse sans aucune clé, les autres morceaux intacts (A04-21).
export function lireCleDuLien(hash) {
  const morceaux = String(hash || '').replace(/^#/, '').split('&');
  const reste = morceaux.filter((morceau) => !estCle(morceau)).join('&');
  const brut = (morceaux.find((morceau) => /^key=./i.test(morceau)) || '').slice(4);
  const texte = decoder(brut);
  // Une messagerie colle parfois un point ou une parenthèse derrière le lien : une clé Kalimati s'arrête à sa forme exacte.
  const exacte = /^\s*KALI-(?:SYNC|PRO)(?:-[A-Z0-9]{4}){3}(?![A-Z0-9-])/i.exec(texte);
  return { trouve: morceaux.some(estCle), cle: normaliserCle(exacte ? exacte[0] : texte), reste: reste ? `#${reste}` : '' };
}

const adulteOuvert = () => document.body.classList.contains('parent');

function avis(texte) {
  document.getElementById('sync-lien-avis')?.remove();
  const note = h('div', { id: 'sync-lien-avis', class: 'magic-key-toast', role: 'status' }, texte);
  Object.assign(note.style, {
    position: 'fixed', left: '12px', right: '12px', bottom: '96px', zIndex: '9999', padding: '12px 14px',
    background: '#FFF6E5', color: '#5A3A00', border: '2px solid #E0A63B', borderRadius: '14px',
    fontWeight: '700', boxShadow: '0 4px 14px rgba(0,0,0,.15)',
  });
  note.onclick = () => note.remove();
  document.body.append(note);
  setTimeout(() => note.remove(), 10000);
}

// Safari et l'icône de l'écran d'accueil ont chacun leur mémoire sur iPhone : la clé reçue dans l'un n'arrive pas dans l'autre (A04-34).
const dansSafariIos = () => /iPhone|iPad|iPod/.test(navigator.userAgent || '') && navigator.standalone !== true
  && !window.matchMedia?.('(display-mode: standalone)')?.matches;

function phraseDuLien(cle, actuelle) {
  if (/^KALI-PRO-/.test(cle)) return 'Ce lien vient de l’Espace Pro d’un praticien. Si vous acceptez, les données de ce téléphone iront dans son salon, qu’il peut lire, et plus dans celui de votre famille. Dans le doute, gardez votre clé et demandez-lui le code à taper.';
  if (actuelle) return 'Ce lien veut remplacer la clé de votre famille. À la prochaine synchronisation, les données de ce téléphone iront dans cet autre salon, et la personne qui a envoyé le lien pourra les lire. Acceptez seulement si le lien vient de l’autre parent ou d’un adulte de confiance.';
  return 'Ce lien relie ce téléphone au salon d’un autre adulte. À la prochaine synchronisation, les données de ce téléphone y seront partagées. Acceptez seulement si le lien vient de l’autre parent ou d’un adulte de confiance.';
}

function poserQuestion({ cle, actuelle, enregistrer, fini }) {
  const dialog = h('dialog', { class: 'lang-dialog', id: 'sync-lien-question', 'aria-label': 'Lien de partage reçu' });
  const message = h('p', { class: 'note', role: 'status', 'aria-live': 'polite' });
  const fermer = () => { if (dialog.open) dialog.close(); dialog.remove(); };
  const garder = () => { fini(); fermer(); };
  const actions = h('div', { class: 'row wrap' });
  const boutonFermer = () => h('button', { type: 'button', class: 'btn primary', onclick: fermer }, 'Fermer');
  const rejoindre = async () => {
    try {
      await enregistrer();
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `link_key_save_failed:${error?.name || 'error'}`, { module: 'modules/sync-lien.js', sev: 'error' });
      message.textContent = '⚠️ La clé n’a pas pu être enregistrée. Votre clé n’a pas changé. Réessayez.'; // la clé du lien reste en attente (A04-51)
      return;
    }
    fini();
    message.textContent = '🔒 Clé de synchro enregistrée dans ce téléphone. Rien n’est encore parti : ouvrez Progrès → Synchronisation, puis « Synchroniser maintenant ». Ne transférez pas ce lien : il contient la clé secrète.';
    actions.replaceChildren(boutonFermer());
    if (!dansSafariIos()) return;
    const conseil = h('p', { class: 'note note-warn' }, 'Vous êtes dans le navigateur. Si vous ouvrez Kalimati avec son icône, copiez la clé ici, puis collez-la dans l’appli : Progrès → Synchronisation.');
    const copier = h('button', { type: 'button', class: 'btn ghost', onclick: async () => {
      try { await navigator.clipboard.writeText(cle); copier.textContent = '📋 Clé copiée'; } catch { conseil.textContent = `🔑 Clé à copier : ${cle}`; }
    } }, 'Copier la clé');
    actions.prepend(copier);
    actions.before(conseil);
  };
  const probleme = familyKeyProblem(cle);
  const choix = cle === actuelle ? 'Ce téléphone utilise déjà cette clé. Rien à changer.' : probleme;
  if (choix) actions.append(h('button', { type: 'button', class: 'btn primary', onclick: garder }, 'Fermer'));
  else actions.append(h('button', { type: 'button', class: 'btn primary', onclick: garder }, actuelle ? 'Garder ma clé' : 'Ne pas rejoindre'),
    h('button', { type: 'button', class: 'btn ghost', onclick: rejoindre }, 'Rejoindre ce salon'));
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); garder(); });
  dialog.append(h('div', { class: 'stack pad' }, h('h3', {}, '🔗 Lien de partage reçu'),
    h('p', { class: 'note' }, choix || phraseDuLien(cle, actuelle)), message, actions));
  document.body.append(dialog);
  dialog.showModal();
}

// `actuelle()` rend la clé gardée (ou ''), `enregistrer()` l'enregistre, `fini()` oublie la clé du lien.
let demande = 0; // un deuxième lien arrivé avant la réponse remplace le premier
export function recevoirLien({ cle, actuelle, enregistrer, fini }) {
  demande += 1;
  const numero = demande;
  document.getElementById('sync-lien-question')?.remove();
  const demander = async () => {
    if (numero !== demande) { document.removeEventListener('kalimati-parent', demander); return; }
    if (!adulteOuvert()) return;
    document.removeEventListener('kalimati-parent', demander);
    document.getElementById('sync-lien-avis')?.remove();
    try {
      const gardee = await actuelle();
      if (numero === demande) poserQuestion({ cle, actuelle: gardee, enregistrer, fini });
    } catch (error) { // clé gardée illisible : sans la connaître, on ne propose pas de la remplacer
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `link_key_read_failed:${error?.name || 'error'}`, { module: 'modules/sync-lien.js', sev: 'warn' });
      avis('⚠️ La clé n’a pas pu être enregistrée. Votre clé n’a pas changé. Réessayez.');
    }
  };
  document.addEventListener('kalimati-parent', demander);
  if (adulteOuvert()) { void demander(); return; }
  avis('🔗 Lien de partage reçu. Rien n’a changé. Ouvrez l’espace adulte (cadenas, 3 secondes) pour répondre.');
}
