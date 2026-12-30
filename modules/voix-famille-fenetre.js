// voix-famille-fenetre.js — 11.19 : la petite fenêtre « Votre voix et vos mots », ouverte par le 🎙️ d'un jeu. Pour l'adulte seulement.
// Rôle : écouter une phrase du jeu, l'enregistrer avec sa voix, écrire ses mots, revenir à Kalimati. Puis choisir une autre phrase du même jeu.
// Règles :
//   - la voix de Kalimati se tait et le temps du jeu s'arrête tant que la fenêtre est ouverte ;
//   - un son vide ne remplace jamais une bonne voix ; le micro refusé ou occupé est expliqué, et les mots se changent quand même ;
//   - « Terminé » pendant l'enregistrement garde le son. Le cadenas refermé, ou le jeu quitté, coupe le micro sans rien garder ;
//   - revenir à Kalimati demande deux touchers quand une voix serait perdue.
// Dépendances : util.js, ../speech.js, ../media.js, capteurs.js, voix-famille.js, temps-pause.js, cadenas-referme.js, deux-touchers.js,
//   enregistrer.js, ecran-arabe.js, section-i18n.js, messages-adultes.js, error-log.js.
// API exportée : ouvrirFenetre, fermerFenetre.
// État partagé : la fenêtre ouverte (une seule). Journal erreurs : LOG_TYPES.JS_RUNTIME (family_voice_mic_failed), jamais le texte.
// Tests : tools/test-voix-famille.mjs, tools/e2e/voix-dans-les-jeux.spec.mjs.
import { h, btn } from './util.js';
import { speak, stopSpeaking, playBlob, aSaVoix } from '../speech.js';
import { canRecord } from '../media.js';
import { creerMicro, sonGarde } from './capteurs.js';
import { garderPhrase, oublierPhrase, phraseGardee, phrasesDites, motDuJeu, motsCites, cleDe } from './voix-famille.js';
import { enPause, poserPause } from './temps-pause.js';
import { fermerAvecLeCadenas } from './cadenas-referme.js';
import { deuxTouchers, sansDoubleToucher } from './deux-touchers.js';
import { enregistrer } from './enregistrer.js';
import { getActiveLang } from './section-i18n.js';
import { arabicText } from './ecran-arabe.js';
import { msg } from './messages-adultes.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

const SON_MAX_MS = 30000; // un micro oublié s'arrête tout seul, et garde ce qui a été dit
let ouverte = null;
export const fermerFenetre = () => ouverte?.quitter();

export function ouvrirFenetre({ dit, retour = null }) {
  fermerFenetre();
  const dialog = sansDoubleToucher(h('dialog', { id: 'voix-picker', 'aria-labelledby': 'voix-titre' }));
  document.body.append(dialog);
  const micro = creerMicro();
  const etaitEnPause = enPause();
  let fermee = false;
  let enregistre = false; // le micro garde la voix
  let attend = false; // le téléphone demande l'accès au micro
  let minuteur = 0;
  let phrase = decrire(dit);
  let sale = false; // des mots tapés, pas encore gardés
  const zone = h('div', { class: 'stack voix-zone' });
  const autres = h('div', { class: 'voix-autres' });
  const alerte = h('p', { class: 'hint', role: 'alert' });
  const gardee = h('p', { class: 'hint-muted voix-gardee', role: 'status' });

  // La phrase, et ce qu'elle est : la question, le mot dit après la bonne réponse, ou un mot montré entre guillemets dans la question.
  function decrire(texte) {
    const cle = cleDe(texte);
    const mot = [motDuJeu(), ...motsCites(dit)].find((x) => x && cleDe(x.dit) === cle);
    return mot ? { dit: mot.dit, affiche: mot.affiche, mot: true, voixDeCarte: mot.voixDeCarte || null } : { dit: String(texte || ''), affiche: '', mot: false, voixDeCarte: null };
  }
  const deKalimati = (p) => arabicText(p.affiche || p.dit);
  const nom = () => msg(!phrase.mot ? 'voix_phrase' : cleDe(phrase.dit) === cleDe(motDuJeu()?.dit) ? 'voix_mot' : 'voix_mot_cite');
  const ecrits = (p) => phraseGardee(p.dit)?.texte || deKalimati(p);
  const garder = async (change, ok) => {
    alerte.textContent = '';
    const fait = await enregistrer(() => garderPhrase(phrase, change), { note: alerte, code: 'family_phrase', module: 'modules/voix-famille-fenetre.js' });
    if (fait && ok) gardee.textContent = ok;
    return fait;
  };
  const garderMots = async () => {
    if (!sale) return true;
    const ecrit = await garder({ texte: zone.querySelector('textarea').value }, msg('voix_garde'));
    if (!ecrit) return false; // les mots tapés restent dans la case
    sale = false;
    dessiner();
    return true;
  };

  function etat() {
    const p = phraseGardee(phrase.dit);
    if (enregistre) return msg('voix_etat_micro');
    if (p?.audio) return msg('voix_etat_voix');
    if (p?.texte) return getActiveLang() === 'dr' && aSaVoix(p.texte) ? msg('voix_etat_mots_kalimati') : msg('voix_etat_mots_tel');
    if (phrase.voixDeCarte) return msg('voix_etat_carte');
    return msg('voix_etat_kalimati');
  }
  const ecouter = () => {
    stopSpeaking();
    const p = phraseGardee(phrase.dit);
    if (p?.audio) void playBlob(p.audio);
    else if (!p && phrase.voixDeCarte) void playBlob(phrase.voixDeCarte);
    else void speak(phrase.dit);
  };

  // Rend true si la voix est gardée.
  async function finirSon() {
    clearTimeout(minuteur);
    enregistre = false;
    const son = sonGarde(await micro.fermer());
    if (son) return garder({ audio: son }, msg('voix_garde'));
    alerte.textContent = msg('voix_vide');
    return false;
  }
  async function basculer() {
    if (attend) return;
    alerte.textContent = '';
    if (enregistre) { await finirSon(); if (!fermee) dessiner(); return; }
    attend = true;
    stopSpeaking();
    try {
      await garderMots();
      if (await micro.enregistrer()) {
        enregistre = true;
        minuteur = setTimeout(() => { if (enregistre) void basculer(); }, SON_MAX_MS);
      }
    } catch (error) {
      logDiagnostic(LOG_TYPES.JS_RUNTIME, `family_voice_mic_failed:${error?.name || 'error'}`, { module: 'modules/voix-famille-fenetre.js', sev: 'warn' });
      alerte.textContent = msg(error?.name === 'NotAllowedError' ? 'voix_refuse' : 'voix_occupe');
    } finally {
      attend = false;
      if (!fermee) dessiner();
    }
  }

  function dessiner() {
    const p = phraseGardee(phrase.dit);
    const champ = h('textarea', { rows: '2', maxlength: '200', dir: 'auto', translate: 'no', disabled: enregistre, value: ecrits(phrase), 'aria-label': nom() });
    champ.oninput = () => { sale = true; };
    champ.onchange = () => { void garderMots(); };
    const rec = btn(enregistre ? `⏹ ${msg('voix_arreter')}` : `🎙️ ${msg(p?.audio ? 'voix_refaire' : 'voix_enregistrer')}`, () => { void basculer(); }, enregistre ? 'recording' : 'primary');
    rec.disabled = !canRecord();
    const entendre = btn(`▶ ${msg('voix_ecouter')}`, async () => { await garderMots(); ecouter(); }, 'ghost');
    entendre.disabled = enregistre;
    const deux = deuxTouchers();
    const revenir = btn(`↩︎ ${msg('voix_kalimati')}`, async () => {
      if (phraseGardee(phrase.dit)?.audio && !deux.confirme({ montrer: () => { revenir.textContent = msg('voix_confirmer'); }, cacher: () => { revenir.textContent = `↩︎ ${msg('voix_kalimati')}`; } })) return;
      stopSpeaking();
      sale = false;
      if (await enregistrer(() => oublierPhrase(phrase), { note: alerte, code: 'family_phrase', module: 'modules/voix-famille-fenetre.js' })) { gardee.textContent = msg('voix_revenue'); dessiner(); }
    }, 'ghost');
    revenir.hidden = !p || enregistre;
    zone.replaceChildren(
      h('label', { class: 'voix-champ' }, h('span', { class: 'voix-nom' }, nom()), champ),
      h('p', { class: 'voix-etat', role: 'status' }, etat()),
      h('div', { class: 'row voix-gestes' }, rec, entendre, revenir),
      canRecord() ? null : h('p', { class: 'hint-muted' }, msg('voix_sans_micro')),
      p?.texte && deKalimati(phrase) !== p.texte ? h('p', { class: 'hint-muted voix-avant' }, `${msg('voix_avant')} `, h('span', { translate: 'no', dir: 'auto' }, deKalimati(phrase))) : null,
      phrase.mot ? h('p', { class: 'hint-muted' }, msg('voix_mot_partout')) : motsCites(phrase.dit).length ? h('p', { class: 'hint-muted' }, msg('voix_mots_changent')) : null,
    );
    // Les autres phrases de ce jeu : celle du bouton, les mots, puis ce qui a été dit depuis l'ouverture.
    const liste = [dit, motDuJeu()?.dit, ...motsCites(dit).map((x) => x.dit), ...phrasesDites().map((x) => x.dit)].filter(Boolean).filter((x, i, tous) => cleDe(x) !== cleDe(phrase.dit) && tous.findIndex((y) => cleDe(y) === cleDe(x)) === i);
    autres.replaceChildren(...(liste.length && !enregistre ? [h('p', { class: 'voix-nom' }, msg('voix_autres')), h('div', { class: 'voix-liste' }, liste.map((x) => {
      const q = decrire(x);
      const g = phraseGardee(x);
      return h('button', { type: 'button', class: 'btn ghost voix-choix', translate: 'no', dir: 'auto', onclick: async () => { await garderMots(); stopSpeaking(); gardee.textContent = ''; alerte.textContent = ''; phrase = q; dessiner(); } }, `${g?.audio ? '🎙️ ' : g ? '✏️ ' : ''}${ecrits(q)}`);
    }))] : []));
  }

  const nettoyer = () => {
    if (fermee) return;
    fermee = true;
    ouverte = null;
    clearTimeout(minuteur);
    arreterCadenas();
    stopSpeaking();
    if (!etaitEnPause) poserPause(false);
    dialog.remove();
    if (retour?.isConnected) retour.focus?.();
  };
  // Fermée par l'adulte : tout est gardé. Fermée par le cadenas ou la sortie du jeu : le micro se coupe et rien de plus n'est écrit.
  const terminer = async () => {
    const [voix, mots] = [!enregistre || await finirSon(), await garderMots()];
    if (voix && mots) nettoyer(); else if (!fermee && !sale) dessiner(); // le message et les mots tapés restent sous les yeux de l’adulte
  };
  const quitter = () => { void micro.fermer(); enregistre = false; nettoyer(); };
  const arreterCadenas = fermerAvecLeCadenas(quitter);
  ouverte = { quitter };

  const lang = getActiveLang();
  dialog.append(h('div', { class: 'editor' },
    h('h2', { id: 'voix-titre' }, `🎙️ ${msg('voix_titre')}`),
    zone, alerte, gardee, autres,
    h('p', { class: 'hint-muted' }, msg('voix_ou', { langue: msg(`voix_en_${['fr', 'dr', 'ar'].includes(lang) ? lang : 'autre'}`) })),
    btn(msg('voix_termine'), () => { void terminer(); }, 'primary')));
  dialog.addEventListener('cancel', (event) => { event.preventDefault(); void terminer(); });
  dialog.addEventListener('close', nettoyer);
  stopSpeaking();
  poserPause(true);
  dessiner();
  if (dialog.showModal) dialog.showModal(); else dialog.setAttribute('open', '');
}
