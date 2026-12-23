// Fichier : modules/admin-console-screen.js
// Rôle : vues de la console Super-Admin — la porte d’accès (maquette T09) et le tableau de bord (T10).
// Version : v10.79 (lot design J). Aucun indicateur inventé : chaque chiffre vient de db.js.
// Dépendances : util.js, ui-icons.js.
// API exportée : shortDate, adminHead, adminIconButton, adminStatusChip, adminScopeBanner, adminEmptyState,
//   adminGateCard, adminSetupCard, adminReadErrorCard, adminKpiRow, adminQuotaLine, adminInviteCard, adminFreshInvite,
//   adminFeedbackCard, adminDetails.
// État partagé : aucun. Journal : les erreurs remontent par le rappel onError fourni par admin-beta.js.
// Tests : tools/capture-lot-i.mjs (T09 la porte, T10 le tableau de bord).
import { h } from './util.js';
import { appIcon } from './ui-icons.js';

// Date courte française : « 05/12 ». Sans heure, pour rester lisible sur un écran de 390 px.
export function shortDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
}

// Transmet une erreur attrapée à la console, qui l’écrit au journal. L’écran affiche sa propre phrase.
function reportError(onError, where, err) {
  if (typeof onError === 'function') onError(where, err);
}

// ---------- En-tête d’écran : retour rond, titre, sous-titre, actions rondes ----------
export function adminHead({ title, sub = '', onBack, actions = [] }) {
  return h('div', { class: 'pro-head ac-head' },
    h('button', { type: 'button', class: 'pro-round', 'aria-label': 'Retour', onclick: onBack }, appIcon('arrow-left', 18)),
    h('div', { class: 'pro-titles' },
      h('h2', {}, title),
      sub ? h('p', { class: 'pro-sub' }, sub) : null),
    actions.length ? h('div', { class: 'pro-head-actions' }, ...actions) : null);
}

export function adminIconButton(name, label, onclick) {
  return h('button', { type: 'button', class: 'pro-round', 'aria-label': label, title: label, onclick }, appIcon(name, 18));
}

// ---------- Pastille de statut : icône + mot, jamais la couleur seule ----------
export function adminStatusChip(status) {
  const map = {
    active: ['ds-chip ds-chip--done', 'check', 'Active'],
    pending: ['ds-chip ds-chip--todo', 'clock', 'En attente'],
    suspended: ['ds-chip ds-chip--warn', 'lock', 'Suspendue'],
  };
  const found = map[status];
  const cls = found ? found[0] : 'ds-chip ds-chip--todo';
  const icon = found ? found[1] : 'clock';
  const label = found ? found[2] : (status || 'Inconnue');
  return h('span', { class: cls }, appIcon(icon, 14), label);
}

// ---------- Bandeau d’information (ambre pour l’avertissement, info pour la portée) ----------
export function adminScopeBanner(text, tone = 'info') {
  return h('div', { class: `pro-banner pro-banner--${tone}` }, appIcon(tone === 'info' ? 'shield' : 'alert-triangle', 16), h('span', {}, text));
}

// ---------- État vide : un titre, une phrase, rien d’autre ----------
export function adminEmptyState({ title, note }) {
  return h('div', { class: 'pro-empty ac-empty' },
    h('p', { class: 'pro-empty-title' }, title),
    h('p', { class: 'pro-empty-note' }, note));
}

// ---------- T09 · La porte : phrase de passe, portée, essais réellement refusés ----------
export function adminGateCard({ onSubmit, onError }) {
  const error = h('p', { class: 'ac-error', role: 'status', 'aria-live': 'polite' });
  const input = h('input', {
    type: 'password',
    placeholder: 'Phrase de passe',
    autocomplete: 'current-password',
    'aria-label': 'Phrase de passe',
  });
  const button = h('button', { type: 'button', class: 'ds-btn ds-btn--primary ac-wide', onclick: () => submit() }, 'Déverrouiller la Console');

  const submit = async () => {
    error.textContent = '';
    const value = input.value;
    if (!value.trim()) { error.textContent = 'Écrivez la phrase de passe.'; input.focus(); return; }
    button.disabled = true;
    let message;
    try {
      message = await onSubmit(value);
    } catch (err) {
      reportError(onError, 'gate_submit', err);
      message = 'Vérification impossible sur ce téléphone.';
    }
    button.disabled = false;
    if (message) {
      error.textContent = message;
      input.focus();
      input.select();
      return;
    }
    input.value = '';
  };

  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    submit();
  });

  return h('section', { class: 'ds-card ds-card--pad ac-gate' },
    h('span', { class: 'ac-gate-icon', 'aria-hidden': 'true' }, appIcon('lock', 22)),
    h('h3', {}, 'Phrase de passe'),
    h('p', { class: 'note' }, 'Réservée au responsable technique. Une phrase refusée est écrite dans le journal local, sans le texte tapé.'),
    h('label', { class: 'pro-field ac-gate-field' }, 'Phrase de passe', input),
    error,
    button);
}

// ---------- T09 bis · Premier accès : l’adulte choisit lui-même la phrase de passe ----------
export function adminSetupCard({ minLength, onSave, onError }) {
  const error = h('p', { class: 'ac-error', role: 'status', 'aria-live': 'polite' });
  const first = h('input', { type: 'password', placeholder: `Nouvelle phrase de passe (${minLength} caractères minimum)`, autocomplete: 'new-password', 'aria-label': 'Nouvelle phrase de passe' });
  const second = h('input', { type: 'password', placeholder: 'Recopier la phrase de passe', autocomplete: 'new-password', 'aria-label': 'Recopier la phrase de passe' });
  const button = h('button', { type: 'button', class: 'ds-btn ds-btn--primary ac-wide', onclick: () => submit() }, 'Enregistrer et ouvrir la console');

  const submit = async () => {
    error.textContent = '';
    button.disabled = true;
    let message;
    try {
      message = await onSave(first.value, second.value);
    } catch (err) {
      reportError(onError, 'setup_submit', err);
      message = 'Enregistrement impossible sur ce téléphone.';
    }
    button.disabled = false;
    if (message) { error.textContent = message; first.focus(); return; }
    first.value = '';
    second.value = '';
  };

  return h('section', { class: 'ds-card ds-card--pad ac-gate' },
    h('span', { class: 'ac-gate-icon', 'aria-hidden': 'true' }, appIcon('lock', 22)),
    h('h3', {}, 'Première fois sur ce téléphone'),
    h('p', { class: 'note' }, 'Cette phrase de passe protège seulement la console de cet appareil. Elle n’est écrite nulle part dans l’application et ne peut pas être retrouvée : notez-la en lieu sûr.'),
    h('label', { class: 'pro-field' }, 'Phrase de passe', first),
    h('label', { class: 'pro-field' }, 'Recopier', second),
    error,
    button);
}

// ---------- Lecture ratée : ni porte ouverte, ni nouvelle phrase, seulement « Réessayer » (A05-22) ----------
export function adminReadErrorCard({ onRetry }) {
  return h('section', { class: 'ds-card ds-card--pad ac-gate' },
    h('span', { class: 'ac-gate-icon', 'aria-hidden': 'true' }, appIcon('lock', 22)),
    h('h3', {}, 'Phrase de passe'),
    h('p', { class: 'note', role: 'status' }, 'Lecture impossible sur ce téléphone.'),
    h('button', { type: 'button', class: 'ds-btn ds-btn--primary ac-wide', onclick: onRetry }, 'Réessayer'));
}

// ---------- T10 · Trois indicateurs réels ----------
export function adminKpiRow(items) {
  return h('div', { class: 'ac-kpis' }, ...items.map((item) => h('div', { class: 'ac-kpi' },
    h('span', { class: 'ac-kpi-label' }, item.label),
    h('strong', { class: 'ac-kpi-value' }, item.value),
    h('span', { class: 'ac-kpi-sub' }, item.sub))));
}

export function adminQuotaLine({ active, max }) {
  const percent = max > 0 ? Math.min(100, Math.round((active / max) * 100)) : 0;
  return h('div', { class: 'ac-quota' },
    h('div', { class: 'pro-meter', role: 'img', 'aria-label': `${active} invitations actives sur ${max}` },
      h('i', { style: { width: `${percent}%` } })),
    h('span', { class: 'ac-quota-text' }, `${active} / ${max}`));
}

// ---------- T10 · Une invitation réelle : code, quota, dernière ouverture ----------
export function adminInviteCard({ invite, url, waHref, onCopy, onGrow, onReset, onToggleStatus, onRemove, onError }) {
  const lines = [`Code ${invite.code} · ${invite.usedDevices || 0} / ${invite.maxDevices || 3} appareils`];
  if (invite.lastSeen) {
    const version = invite.appVersion && invite.appVersion !== '—' ? ` · ${invite.appVersion}` : '';
    const device = invite.deviceType ? ` · ${invite.deviceType}` : '';
    lines.push(`Dernière ouverture le ${shortDate(invite.lastSeen)}${version}${device}`);
  } else {
    lines.push('Pas encore ouverte sur un téléphone');
  }

  const copyLabel = h('span', {}, 'Copier');
  const copyButton = h('button', { type: 'button', class: 'pro-btn pro-btn--ghost pro-btn--sm ac-btn', onclick: () => copy(copyButton, copyLabel) }, copyLabel);
  // A05-44 : « Copier à la main » sans l’adresse à l’écran ne servait à rien. Elle apparaît quand la copie est refusée.
  const manualUrl = h('code', { class: 'magic-url ac-fresh-url', translate: 'no', hidden: true }, url);

  const copy = async (button, label) => {
    button.disabled = true;
    let ok = false;
    try { ok = await onCopy(invite); } catch (err) { reportError(onError, 'copy_invite', err); }
    button.disabled = false;
    label.textContent = ok ? 'Copié' : 'Copier à la main';
    manualUrl.hidden = ok;
  };

  return h('article', { class: 'ac-invite' },
    h('div', { class: 'ac-invite-top' },
      h('div', { class: 'ac-invite-text' },
        h('b', {}, invite.label || invite.code),
        ...lines.map((line) => h('small', {}, line))),
      adminStatusChip(invite.status)),
    h('div', { class: 'ac-invite-actions' },
      copyButton,
      h('a', { class: 'pro-btn pro-btn--ghost pro-btn--sm ac-btn', href: waHref, target: '_blank', rel: 'noopener' }, 'WhatsApp'),
      h('details', { class: 'ac-more' },
        h('summary', { class: 'ac-more-toggle' }, 'Gérer', appIcon('chevron', 16)),
        h('div', { class: 'ac-more-actions' },
          h('button', { type: 'button', class: 'pro-btn pro-btn--ghost pro-btn--sm ac-btn', onclick: () => onGrow(invite) }, '+1 appareil'),
          h('button', { type: 'button', class: 'pro-btn pro-btn--ghost pro-btn--sm ac-btn', onclick: () => onReset(invite) }, 'Réinitialiser le téléphone'),
          h('button', { type: 'button', class: 'pro-btn pro-btn--ghost pro-btn--sm ac-btn', onclick: () => onToggleStatus(invite) },
            invite.status === 'suspended' ? 'Réactiver' : 'Suspendre'),
          h('button', { type: 'button', class: 'pro-btn pro-btn--ghost pro-btn--sm ac-btn', onclick: () => onRemove(invite) }, 'Supprimer'),
          h('small', {}, 'Noté sur ce téléphone seulement : la famille garde son accès.')))),
    manualUrl);
}

// ---------- T10 · Le lien fraîchement créé, prêt à envoyer ----------
export function adminFreshInvite({ invite, url, waHref, onCopy, onTest, onError }) {
  const copyLabel = h('span', {}, 'Copier le lien');
  const copyButton = h('button', { type: 'button', class: 'pro-btn pro-btn--ghost pro-btn--sm ac-btn', onclick: () => copy(copyButton, copyLabel) }, copyLabel);

  const copy = async (button, label) => {
    button.disabled = true;
    let ok = false;
    try { ok = await onCopy(invite); } catch (err) { reportError(onError, 'copy_fresh', err); }
    button.disabled = false;
    label.textContent = ok ? 'Lien copié' : 'Copier à la main';
  };

  return h('section', { class: 'ds-card ds-card--pad ac-fresh' },
    h('div', { class: 'ac-fresh-top' },
      h('b', {}, `Lien prêt pour ${invite.label || invite.code}`),
      h('span', { class: 'ds-chip ds-chip--info' }, invite.maxDevices > 1 ? `${invite.maxDevices} appareils` : '1 appareil')),
    h('code', { class: 'magic-url ac-fresh-url' }, url),
    h('div', { class: 'ac-invite-actions' },
      h('a', { class: 'pro-btn pro-btn--primary pro-btn--sm ac-btn', href: waHref, target: '_blank', rel: 'noopener' }, 'Envoyer sur WhatsApp'),
      copyButton,
      h('button', { type: 'button', class: 'pro-btn pro-btn--ghost pro-btn--sm ac-btn', onclick: () => onTest(invite) }, 'Tester l’ouverture')));
}

// ---------- T10 · Un retour bêta réel ----------
export function adminFeedbackCard({ feedback, onToggle }) {
  const when = new Date(feedback.createdAt).toLocaleString('fr-FR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const parts = [`Code ${feedback.inviteCode || '—'} · ${feedback.role || 'Parent'}`, when];
  if (feedback.deviceType) parts.push(feedback.deviceType);
  if (feedback.appVersion) parts.push(feedback.appVersion);

  return h('article', { class: `ac-feedback${feedback.resolved ? ' is-done' : ''}` },
    h('div', { class: 'ac-feedback-top' },
      h('b', {}, feedback.category || 'Retour'),
      feedback.resolved ? h('span', { class: 'ds-chip ds-chip--done' }, appIcon('check', 14), 'Traité') : null),
    h('p', { class: 'ac-feedback-text' }, feedback.message),
    h('div', { class: 'ac-feedback-foot' },
      h('small', { class: 'ac-meta' }, parts.join(' · ')),
      h('button', { type: 'button', class: 'pro-btn pro-btn--ghost pro-btn--sm ac-btn', onclick: () => onToggle(feedback) },
        feedback.resolved ? 'Rouvrir' : 'Marquer traité')));
}

// ---------- Section repliable : la console reste calme, rien n’est caché ----------
export function adminDetails({ title, open = false, children = [] }) {
  const props = { class: 'ds-card ac-details' };
  if (open) props.open = true;
  return h('details', props,
    h('summary', { class: 'ac-summary' }, h('span', { class: 'ac-summary-text' }, title), appIcon('chevron', 16)),
    h('div', { class: 'ac-details-body' }, ...children));
}
