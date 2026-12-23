// children-box.js — Passer d'un enfant à l'autre rouvre Kalimati sur la mémoire de cet enfant (touche voulue par l'adulte).
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, child-profiles.js, nom-fichier.js, aba.js, error-log.js.
// API exportée : childrenBox.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME (child_name_save_failed).
// Tests : couvert par les e2e généraux.
// v10.36 : encadré « Enfants sur ce téléphone » (Progrès, mode parent).
// Passer d'un enfant à l'autre rouvre Kalimati sur la mémoire de cet enfant (touche voulue par l'adulte).
import { h, btn } from './util.js';
import { listChildren, activeChildId, childrenFull, countFollowups, setActiveChild, addChild, renameChild, removeChild, recoverChildren, MAIN_ID } from './child-profiles.js';
import { firstName, saveProfile } from './aba.js';
import { numeroEnfant } from './nom-fichier.js';
import { LOG_TYPES, logDiagnostic, setDiagnosticForbiddenNames } from './error-log.js';

const REFUSED = 'La mémoire du téléphone a refusé. Rien n’a été enregistré.'; // Lot AL (A02-29)
const EMOJIS = ['🙂', '👧', '👦', '🧒', '🐻', '🦊', '🐱', '🦁', '🐢', '⭐'];

export function childrenBox() {
  const body = h('div', { class: 'stack' });
  const msg = h('p', { class: 'note', 'aria-live': 'polite' }, '');
  // Lot AL (A02-51) : pour l'enfant ouvert, le prénom écrit ici est aussi celui que l'application dit. Un prénom vide ne l'efface pas.
  const rename = async (child, name, isActive) => {
    let kept = renameChild(child.id, name, child.emoji);
    setDiagnosticForbiddenNames(listChildren().map((c) => c.name));
    if (kept && isActive && name) {
      try { await saveProfile({ name }); } catch { kept = false; logDiagnostic(LOG_TYPES.JS_RUNTIME, 'child_name_save_failed', { module: 'modules/children-box.js', sev: 'warn' }); }
    }
    msg.textContent = kept ? 'Prénom enregistré ✔' : REFUSED;
  };
  const draw = () => {
    setDiagnosticForbiddenNames(listChildren().map((c) => c.name)); // Lot AL (A17-01) : un prénom ajouté ou changé n'entre pas au journal
    const active = activeChildId();
    const rows = listChildren().map((c) => {
      const shown = c.name || (c.id === active ? firstName() : '') || (c.id === MAIN_ID ? 'Premier enfant' : 'Enfant');
      const isActive = c.id === active;
      let armedAt = 0;
      const del = c.id === MAIN_ID || isActive ? null : btn('🗑️', async () => {
        // Lot AL : un double toucher involontaire n'efface pas un enfant ; il faut lire, puis toucher à nouveau.
        if (armedAt && Date.now() - armedAt < 600) return;
        if (!armedAt) {
          armedAt = Date.now();
          del.textContent = `Effacer tout ${shown} ?`;
          setTimeout(() => { armedAt = 0; if (!del.disabled) del.textContent = '🗑️'; }, 6000);
          const n = await countFollowups(c.id);
          if (n) msg.textContent = n > 1 ? `Cet espace contient aussi ${n} dossiers du cabinet. Ils seront effacés pour toujours.` : 'Cet espace contient aussi 1 dossier du cabinet. Il sera effacé pour toujours.';
          return;
        }
        del.disabled = true;
        del.textContent = '⏳';
        const ok = await removeChild(c.id);
        msg.textContent = ok ? `${shown} et toutes ses données sont effacés de ce téléphone.` : 'Effacement impossible pour le moment. Réessayez.';
        draw();
      }, 'ghost tiny');
      if (del) del.setAttribute('aria-label', `Effacer ${shown} et toutes ses données`);
      const nameInput = h('input', { type: 'text', maxlength: 30, value: c.name, placeholder: shown, 'aria-label': `Prénom affiché pour ${shown}` });
      nameInput.addEventListener('change', () => { void rename(c, nameInput.value.trim(), isActive); });
      return h('li', { class: `child-row${isActive ? ' active' : ''}` },
        // 11.07 (réponse 71) : le numéro écrit dans le nom des fichiers de sauvegarde, à la place du prénom.
        numeroEnfant(c.id) ? h('span', { class: 'note child-number' }, `n° ${numeroEnfant(c.id)}`) : null,
        h('span', { class: 'child-emoji', 'aria-hidden': 'true' }, c.emoji), nameInput,
        isActive ? h('strong', { class: 'child-here' }, '✔ ouvert') : btn('Ouvrir', () => { if (setActiveChild(c.id)) location.reload(); else msg.textContent = REFUSED; }, 'primary tiny'),
        del);
    });
    const newName = h('input', { type: 'text', maxlength: 30, placeholder: 'Prénom', 'aria-label': 'Prénom du nouvel enfant' });
    const newEmoji = h('select', { 'aria-label': 'Dessin du nouvel enfant' }, EMOJIS.map((e) => h('option', { value: e }, e)));
    const add = btn('➕ Ajouter un enfant', () => {
      if (!newName.value.trim()) { msg.textContent = 'Écrivez un prénom.'; return; }
      const id = addChild(newName.value, newEmoji.value);
      if (!id) { msg.textContent = childrenFull() ? '8 enfants au maximum.' : REFUSED; return; }
      msg.textContent = `${newName.value.trim()} est ajouté. Touchez « Ouvrir » pour préparer ses cartes.`;
      draw();
    }, 'ghost tiny');
    body.replaceChildren(
      h('p', { class: 'note' }, 'Chaque enfant a ses propres cartes, photos, voix, progrès et sauvegarde. Rien n’est mélangé et rien ne part du téléphone. Gratuit, sans abonnement.'),
      h('ul', { class: 'child-list' }, rows),
      h('div', { class: 'row wrap' }, newEmoji, newName, add), msg);
  };
  draw();
  recoverChildren().then(() => draw()).catch(() => {});
  return h('details', { class: 'card-box children-box' }, h('summary', {}, '👧👦 Enfants sur ce téléphone'), body);
}
