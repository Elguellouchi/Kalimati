// voix-famille-ecran.js — 11.19 : ce que la voix de la famille change à l'écran d'un jeu.
// Rôle : écrire les mots de la famille à la place de ceux de Kalimati, et montrer le petit 🎙️ à l'adulte, à côté du 🔊 de la question.
//   Un seul endroit pour les 134 jeux : ils dessinent leur question comme avant, et ce fichier passe derrière eux, avant que l'écran s'affiche.
// Règles :
//   - cadenas fermé : aucun bouton. L'enfant voit seulement la phrase, avec les mots de sa famille ;
//   - un jeu sans question écrite (imiter, répéter…) garde un seul 🎙️ dans la ligne d'aide de l'adulte, dès qu'une phrase a été dite ;
//   - un jeu de sons ou de lettres n'a pas de bouton, et la ligne d'aide dit pourquoi.
// Dépendances : util.js, voix-famille.js, messages-adultes.js, error-log.js ; la fenêtre (voix-famille-fenetre.js) est chargée au premier toucher.
// API exportée : suivreEcran.
// État partagé : aucun (chaque jeu ouvert a le sien). Journal erreurs : LOG_TYPES.JS_RUNTIME (family_voice_window_failed).
// Tests : tools/test-voix-famille.mjs, tools/e2e/voix-dans-les-jeux.spec.mjs.
import { h, btn } from './util.js';
import { surPhrases, texteAffiche, phraseGardee, phrasesDites, voixFermee } from './voix-famille.js';
import { msg } from './messages-adultes.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const TEXTE = 3;
const PAS_TOUCHER = 'textarea, input, select, option, script, style, .voix-btn, .voix-indice';
const estTexte = (n) => n.nodeType === TEXTE || n.tagName === '#TEXT';
function textes(racine, out = []) {
  for (const n of racine.childNodes || []) {
    if (estTexte(n)) { if (n.textContent.trim()) out.push(n); } else if (!n.matches?.(PAS_TOUCHER)) { if (!n.classList?.contains('mot-famille')) textes(n, out); }
  }
  return out;
}

// const ecran = suivreEcran(holder, { parent, indice }); … ecran.fermer();
//   holder : la zone du jeu ; indice : la ligne d'aide de l'adulte, ou null.
export function suivreEcran(holder, { parent = false, indice = null } = {}) {
  let adulte = Boolean(parent);
  let ferme = false;
  const origines = new WeakMap(); // <span> de la famille → texte de Kalimati
  const aide = h('span', { class: 'voix-indice' });
  let ligneAide = indice;
  let fermerFenetre = () => {};
  const ouvrir = async (dit, bouton) => {
    try {
      const fenetre = await import('./voix-famille-fenetre.js');
      if (ferme || !adulte) return; // jeu quitté ou cadenas refermé pendant le chargement
      fermerFenetre = fenetre.fermerFenetre;
      fenetre.ouvrirFenetre({ dit, retour: bouton });
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `family_voice_window_failed:${error?.name || 'error'}`, { module: 'modules/voix-famille-ecran.js', sev: 'error' });
    }
  };

  // Les mots de la famille, dans une étiquette que la traduction de l'écran ne relit pas.
  function ecrire() {
    for (const span of holder.querySelectorAll('.mot-famille')) {
      const origine = origines.get(span);
      if (origine === undefined) continue;
      const leurs = texteAffiche(origine, { entiere: !span.closest('.ask') });
      if (!leurs) span.replaceWith(origine); else if (span.textContent !== leurs) span.textContent = leurs;
    }
    for (const n of textes(holder)) {
      const origine = n.textContent;
      const leurs = texteAffiche(origine, { entiere: !n.parentElement?.closest('.ask') });
      if (!leurs) continue;
      const span = h('span', { class: 'mot-famille', translate: 'no', dir: 'auto' }, leurs);
      origines.set(span, origine);
      n.replaceWith(span);
    }
  }
  // Ce que dit le 🔊 de cette ligne : noté par le jeu (data-dit) quand la phrase n'est pas écrite telle quelle, sinon le texte de la ligne.
  const ditPar = (ligne) => ligne.dataset.dit || [...ligne.childNodes].filter((n) => !n.matches?.('button')).map((n) => origines.get(n) ?? n.textContent).join('').trim();

  function boutons() {
    const lignes = voixFermee() || !adulte ? [] : [...holder.querySelectorAll('.ask')].filter((l) => [...l.children].some((b) => b.tagName === 'BUTTON' && b.textContent.includes('🔊')) && ditPar(l));
    for (const b of holder.querySelectorAll('.voix-btn')) if (!lignes.includes(b.parentElement)) b.remove();
    for (const ligne of lignes) {
      let b = [...ligne.children].find((x) => x.classList?.contains('voix-btn'));
      if (!b) {
        b = btn('🎙️', () => ouvrir(ditPar(ligne), b), 'ghost tiny voix-btn');
        b.setAttribute('aria-label', msg('voix_bouton'));
        b.setAttribute('title', msg('voix_bouton'));
        ligne.append(b);
      }
      const change = Boolean(phraseGardee(ditPar(ligne)));
      if (b.classList.contains('a-voix') !== change) b.classList.toggle('a-voix', change);
    }
    return lignes.length;
  }

  let dernierIndice = '';
  function aider(avecBouton) {
    const quoi = !adulte ? '' : voixFermee() ? 'exclu' : avecBouton ? 'ligne' : phrasesDites().length ? 'jeu' : '';
    // Le cadenas refermé retire la ligne d'aide de l'écran (spaces.js). Rouvert pendant le même jeu, il en faut une nouvelle.
    // Partie 2 : celle du jeu revient avec le haut de l'écran (spaces.js) ; fermé, elle n'est pas dans la page, et ce n'est pas une raison d'en créer une autre.
    if (adulte && ligneAide && !ligneAide.isConnected && holder.isConnected) { ligneAide = null; dernierIndice = ''; }
    if (quoi === dernierIndice) return;
    dernierIndice = quoi;
    if (quoi && !ligneAide) { ligneAide = h('p', { class: 'photo-hint' }); holder.before(ligneAide); }
    if (quoi === 'jeu') aide.replaceChildren(btn(`🎙️ ${msg('voix_du_jeu')}`, () => ouvrir(phrasesDites()[0]?.dit, aide.firstElementChild), 'ghost tiny voix-btn'));
    else aide.replaceChildren(quoi ? msg(quoi === 'exclu' ? 'voix_exclu' : 'voix_astuce') : '');
    if (ligneAide && !aide.isConnected && quoi) ligneAide.append(' ', aide);
    if (ligneAide && ligneAide !== indice) ligneAide.hidden = !quoi;
  }

  const regarder = typeof MutationObserver === 'function' ? new MutationObserver(() => peindre()) : null;
  function peindre() {
    if (ferme) return;
    regarder?.disconnect(); // ce que ce fichier écrit lui-même ne le rappelle pas
    ecrire();
    aider(boutons() > 0);
    regarder?.observe(holder, { childList: true, subtree: true, characterData: true });
  }
  const retirer = surPhrases(peindre);
  const cadenas = (event) => { adulte = Boolean(event.detail?.parent); peindre(); };
  document.addEventListener('kalimati-parent', cadenas);
  peindre();
  return {
    peindre,
    fermer() {
      ferme = true;
      fermerFenetre();
      regarder?.disconnect();
      retirer();
      document.removeEventListener('kalimati-parent', cadenas);
    },
  };
}
