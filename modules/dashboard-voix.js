// dashboard-voix.js — Réglages des voix et des écritures dans Progrès (sorti de dashboard.js, Lot AL A16, plafond de 800 lignes).
// Dépendances : db.js, speech.js, backup.js, util.js, languages.js, voice-packs.js, voix-telephone.js, study-mode.js, deux-touchers.js,
//   aba.js, section-i18n.js, error-log.js.
// API exportée : voiceSettingsBox, amazighScriptBox, darijaScriptBox, amazighVoicePacksBox.
// État partagé : aucun (voix choisie : kalimati_voices, tenue par voix-telephone.js).
// Journal erreurs : LOG_TYPES.JS_RUNTIME (réglage illisible ou non enregistré, pack de voix ou fichier en échec).
// Tests : tools/test-lot-al-a16.mjs, tools/test-mode-etude.mjs, tools/test-amazigh-qa.mjs.
import * as db from '../db.js';
import { h } from './util.js';
import { availableVoices, setPreferredVoice, getPreferredVoice, speak } from '../speech.js';
import { hasArabicVoice } from './voix-telephone.js';
import { deliverBackup } from '../backup.js';
import { firstName } from './aba.js';
import { getActiveLang } from './section-i18n.js';
import { LANGS, isAmazighLang, isAmazighScript, AMAZIGH_SCRIPTS, DARIJA_SCRIPTS, isDarijaScript } from './languages.js';
import { getInstalledVoicePacks, downloadAmazighVoicePack, removeAmazighVoicePack, exportDouarVoicePack, importDouarVoicePack } from './voice-packs.js';
import { isStudyMode } from './study-mode.js';
import { deuxTouchers } from './deux-touchers.js';
import { lignesDonne } from './fichier-donne.js'; // Lot 1 (1.f)
import { TYPES_ACCEPTES, expliquer, montrerLignes } from './fichier-recu.js'; // Lot 1 (1.b)
import { LOG_TYPES, logDiagnostic } from './error-log.js';

// Lot AL (A16-47) : chaque refus du téléphone est noté, sans donnée personnelle.
const noter = (code, error = null) => logDiagnostic(LOG_TYPES.JS_RUNTIME, `caught_${code}${error ? `:${error.name || 'error'}` : ''}`, { module: 'modules/dashboard-voix.js', sev: 'warn' });
const PAS_ENREGISTRE = 'Pas enregistré. Réessayez.';

// Lot AL (A16-39) : l'essai de la voix arabe dit une phrase sans son enregistré. Avec « سلام », en darija, le parent entendait
// toujours le même enregistrement et croyait que son choix ne changeait rien.
const ESSAI_ARABE = 'تجربة صوت الهاتف';

export function voiceSettingsBox() {
  const status = h('p', { class: 'note', role: 'status' });
  const makeSelect = (lang) => {
    const sel = h('select', { onchange: (e) => {
      // La voix choisie sert tout de suite ; si le téléphone refuse de la garder, le parent le sait (A03).
      status.textContent = setPreferredVoice(lang, e.target.value) ? '' : 'Cette voix sert jusqu’à la fermeture de Kalimati : elle n’a pas pu être enregistrée.';
      speak(lang === 'ar' ? ESSAI_ARABE : `Bonjour ${firstName()}`, { lang, enFrancais: lang === 'fr' });
    } },
    h('option', { value: '' }, '🌟 Automatique (meilleure voix naturelle)'),
    ...availableVoices(lang).map((v) => h('option', { value: v.name }, `${v.name} (${v.lang})`)));
    // Lot AL (A16-38) : le menu montre la voix choisie. Avant, il disait toujours « Automatique » et on ne pouvait plus y revenir.
    sel.value = getPreferredVoice(lang);
    if (sel.value !== getPreferredVoice(lang) || sel.selectedIndex < 0) sel.value = ''; // voix retirée du téléphone
    return sel;
  };
  // Lot AL (A03-38) : sans voix arabe, ce qui n'est pas enregistré reste muet en darija et en arabe : le parent doit le savoir.
  const sansArabe = h('p', { class: 'note', hidden: true }, 'Aucune voix arabe trouvée sur ce téléphone. Installez-en une dans les réglages du téléphone, puis rouvrez Kalimati.');
  const box = h('details', { class: 'card-box' },
    h('summary', {}, '🔊 Réglage des voix (Français & Darija / Arabe) ', helpSpeaker('Choisissez la voix du téléphone pour le français et pour la darija.')),
    h('div', { class: 'stack' },
      h('label', { class: 'field' }, 'Voix française du téléphone', makeSelect('fr')),
      h('label', { class: 'field' }, 'Voix arabe / darija du téléphone', makeSelect('ar')),
      status, sansArabe,
      h('p', { class: 'note' }, 'Astuce iPhone / iPad : dans Réglages ➔ Accessibilité ➔ Contenu énoncé ➔ Voix, téléchargez une voix « Améliorée » ou « Premium » (ex. Audrey / Thomas en Français, Majed / Laila en Arabe) pour une voix très humaine hors ligne.')));
  box.addEventListener('toggle', () => { sansArabe.hidden = !['dr', 'ar'].includes(getActiveLang()) || hasArabicVoice(); });
  return box;
}

// v10.7 : petit haut-parleur 🔊 dans un titre replié : il dit l'aide à voix haute (parents qui ne lisent pas).
function helpSpeaker(text) {
  return h('button', {
    type: 'button', class: 'audio-help-btn tiny', 'aria-label': 'Écouter l’aide',
    onclick: (e) => { e.preventDefault(); e.stopPropagation(); speak(text); },
  }, '🔊');
}

// v10.7 : écriture des mots amazighs (tifinagh + latin, latin seul, tifinagh seul).
export function amazighScriptBox() {
  const status = h('p', { class: 'note', role: 'status' });
  const select = h('select', {
    'aria-label': 'Écriture des mots amazighs',
    onchange: async (e) => {
      const mode = isAmazighScript(e.target.value) ? e.target.value : 'both';
      try { await db.setSetting('amazighScript', mode); status.textContent = ''; } catch (error) { noter('ecriture_amazighe_non_enregistree', error); status.textContent = PAS_ENREGISTRE; return; }
      document.dispatchEvent(new CustomEvent('kalimati-amazigh-script', { detail: mode }));
    },
  }, AMAZIGH_SCRIPTS.map((opt) => h('option', { value: opt.id }, opt.label)));
  db.getSetting('amazighScript').then((v) => { if (isAmazighScript(v)) select.value = v; }).catch((error) => noter('ecriture_amazighe_illisible', error));
  return h('details', { class: 'card-box' },
    h('summary', {}, 'ⵣ Écriture amazighe (tifinagh / latin) ', helpSpeaker('Choisissez comment écrire les mots amazighs : tifinagh et lettres latines, lettres latines seules, ou tifinagh seul.')),
    h('div', { class: 'stack' },
      h('p', { class: 'note' }, 'Pour les 4 variétés amazighes : tachelhit, tamazight, tarifit et tamazight IRCAM. Les mots sont à faire relire par un locuteur natif.'),
      select, status));
}

// v10.24 : écriture de la darija. Par défaut les lettres arabes — c'est ce que lit la voix arabe du
// téléphone, et ce que reconnaît un enfant marocain scolarisé. Les lettres latines (« Twalit »)
// restent choisissables pour les familles qui les utilisent à la maison.
export function darijaScriptBox() {
  const status = h('p', { class: 'note', role: 'status' });
  const select = h('select', {
    'aria-label': 'Écriture des mots en darija',
    onchange: async (e) => {
      const mode = isDarijaScript(e.target.value) ? e.target.value : 'arabe';
      try { await db.setSetting('darijaScript', mode); status.textContent = ''; } catch (error) { noter('ecriture_darija_non_enregistree', error); status.textContent = PAS_ENREGISTRE; return; }
      document.dispatchEvent(new CustomEvent('kalimati-darija-script', { detail: mode }));
    },
  }, DARIJA_SCRIPTS.map((opt) => h('option', { value: opt.id }, opt.label)));
  db.getSetting('darijaScript').then((v) => { if (isDarijaScript(v)) select.value = v; }).catch((error) => noter('ecriture_darija_illisible', error));
  return h('details', { class: 'card-box' },
    h('summary', {}, '✍️ Écriture darija (arabe / latin) ', helpSpeaker('Choisissez comment écrire les mots en darija : lettres arabes, ou lettres latines.')),
    h('div', { class: 'stack' },
      h('p', { class: 'note' }, 'Lettres arabes : ce que voit l’enfant est ce que dit la voix arabe. Les titres des jeux, de « Ma journée » et des domaines ABA suivent le même choix. Rien ne change aux mots enregistrés ni aux fiches du thérapeute.'),
      select, status));
}

// v10.7 : voix amazighes. Packs vocaux (une seule variété) et « Voix du Douar ».
// v10.7.1 : packs d'essai publiés (voix de synthèse Meta MMS, licence non commerciale) ; celui de la variété
// choisie arrive tout seul (voir autoInstallAmazighVoicePack). Un pack supprimé ici ne revient pas tout seul.
export function amazighVoicePacksBox() {
  const amzLangs = LANGS.filter((l) => isAmazighLang(l.code));
  const body = h('div', { class: 'stack' });
  const status = h('p', { class: 'note', role: 'status' });
  const PAS_LU = 'Cette partie n’a pas pu s’afficher. Réessayez.';
  const wrap = h('details', { class: 'card-box' },
    h('summary', {}, 'ⵣ Voix amazighes & « Voix du Douar » ', helpSpeaker('En amazigh, la carte dit votre voix si vous l’avez enregistrée, en mode parent. Sinon, elle dit une voix d’essai, faite par un robot. Vous pouvez aussi partager vos voix avec d’autres familles.')),
    body);
  let douarFile = null;

  async function render() {
    const installed = await getInstalledVoicePacks().catch((error) => { noter('packs_voix_illisibles', error); return {}; });
    const usage = await db.storageEstimate().catch((error) => { noter('memoire_non_mesuree', error); return null; });
    const study = isStudyMode(); // Lot 8 (L8-04) : packs de voix grisés en mode étude
    const rows = amzLangs.map((l) => {
      const info = installed[l.code];
      const dl = h('button', { type: 'button', class: 'btn ghost tiny', disabled: study, title: study ? 'Désactivé en mode étude' : null }, info ? '🔄 Mettre à jour' : '📥 Télécharger');
      dl.onclick = async () => {
        dl.disabled = true;
        dl.textContent = '⏳…';
        try {
          const res = await downloadAmazighVoicePack(l.code, { onProgress: (done, total) => { dl.textContent = `⏳ ${done}/${total}`; } });
          status.textContent = `✅ Pack ${l.name} prêt sans internet (${res.count} voix).`;
          render();
        } catch (err) {
          noter('pack_voix_non_telecharge', err);
          status.textContent = `⚠️ ${err?.message || err}`;
          dl.disabled = false;
          dl.textContent = info ? '🔄 Mettre à jour' : '📥 Télécharger';
        }
      };
      const rm = info ? h('button', { type: 'button', class: 'btn ghost tiny', 'aria-label': `Supprimer le pack ${l.name}` }, '🗑️') : null;
      if (rm) {
        const garde = deuxTouchers(); // Lot AL (A08-37) : un double toucher nerveux ne supprime pas le pack
        rm.onclick = async () => {
          if (!garde.confirme({ montrer: () => { rm.textContent = 'Supprimer ?'; }, cacher: () => { rm.textContent = '🗑️'; } })) return;
          try { await removeAmazighVoicePack(l.code); } catch (err) { // Lot AL (A16-51) : une suppression ratée se dit
            noter('pack_voix_non_supprime', err);
            status.textContent = 'Le pack n’a pas pu être supprimé. Réessayez.';
            return;
          }
          status.textContent = `Pack ${l.name} supprimé. Vos voix enregistrées restent.`;
          render();
        };
      }
      // v10.7.1 : on dit clairement d'où viennent les voix (robot d'essai, accent, licence).
      const accent = info && l.code !== 'shi' && /mms-tts-shi/.test(String(info.model || '')) ? ', accent tachelhit' : '';
      const kind = info && info.trial ? ` (${info.source === 'douar' ? 'voix du Douar et ' : ''}voix d’essai, robot${accent})` : '';
      return h('div', { class: `amz-pack-card${info ? ' is-ready' : ''}` },
        h('div', { class: 'amz-pack-head' },
          h('div', { class: 'amz-pack-name' },
            h('strong', {}, `${l.flag} ${l.name}`),
            h('small', { class: 'lang-sub' }, info ? `${info.count} voix dans le téléphone${kind}` : `${l.sub} · non installé`)),
          h('span', { class: `amz-chip${info ? ' ok' : ''}` }, info ? '✓ prêtes' : 'à installer')),
        h('div', { class: 'row wrap' }, dl, rm));
    });

    const expLang = h('select', { 'aria-label': 'Variété à partager' }, amzLangs.map((l) => h('option', { value: l.code }, l.name)));
    const adultsOnly = h('input', { type: 'checkbox' });
    const share = h('button', { type: 'button', class: 'btn primary', hidden: true }, '📤 Envoyer le fichier');
    const prepare = h('button', { type: 'button', class: 'btn ghost' }, '📦 Préparer « Voix du Douar »');
    prepare.onclick = async () => {
      if (!adultsOnly.checked) { status.textContent = '⚠️ Cochez d’abord la case : voix d’adultes seulement.'; return; }
      prepare.disabled = true;
      try {
        const res = await exportDouarVoicePack(expLang.value);
        douarFile = res.file;
        share.hidden = false;
        status.textContent = `✅ Fichier prêt (${res.count} voix d’adultes, aucune donnée d’enfant). Touchez « Envoyer le fichier ».`;
      } catch (err) {
        noter('voix_du_douar_non_preparees', err);
        status.textContent = `⚠️ ${err?.message || err}`;
      } finally {
        prepare.disabled = false;
      }
    };
    // Sur iPhone, l'envoi doit partir directement du toucher : le fichier est donc préparé avant.
    share.onclick = async () => {
      if (!douarFile) return;
      share.disabled = true;
      try {
        // Lot AL (A16-51) : « envoyé » seulement si le partage du téléphone a eu lieu ; un simple téléchargement se dit autrement.
        const result = await deliverBackup(douarFile, { title: 'Voix du Douar' });
        if (result !== 'cancelled') {
          // Lot 1 (1.f) : téléchargé, le bouton reste : le fichier peut repartir si l'adulte ne le trouve pas.
          if (result === 'shared') { status.textContent = '✅ « Voix du Douar » envoyé.'; douarFile = null; share.hidden = true; }
          else montrerLignes(status, lignesDonne(douarFile.name, 'donne_a_envoyer'));
        }
      } catch (err) {
        noter('voix_du_douar_non_envoyees', err);
        status.textContent = `⚠️ ${err?.message || err}`;
      } finally {
        share.disabled = false;
      }
    };

    const importInput = h('input', { type: 'file', accept: TYPES_ACCEPTES, hidden: true });
    importInput.onchange = async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const res = await importDouarVoicePack(file);
        const name = (LANGS.find((l) => l.code === res.lang) || {}).name || res.lang;
        status.textContent = `✅ ${res.importedCount} voix ${name} ajoutées${res.skipped ? ` (${res.skipped} ignorées)` : ''}. Vos propres voix passent toujours avant.`;
        render();
      } catch (err) {
        noter('voix_du_douar_non_importees', err);
        if (err?.pasDesVoix) montrerLignes(status, await expliquer({ fichier: file, lieu: 'voix', erreur: err })); // Lot 1 (1.b)
        else status.textContent = `⚠️ ${err?.message || err}`;
      }
    };
    const importBtn = h('button', { type: 'button', class: 'btn ghost' }, '📥 Importer « Voix du Douar »');
    importBtn.onclick = () => importInput.click();

    body.replaceChildren(
      h('p', { class: 'note' }, 'Sur ce téléphone, sans réseau. Ces voix ne sont pas dans la sauvegarde.'),
      h('h4', {}, '📥 Packs de voix d’essai (une variété à la fois)'),
      ...rows,
      // E17 : les explications longues restent là, mais repliées sous les cartes.
      h('details', { class: 'amz-more' },
        h('summary', {}, 'À savoir sur ces voix'),
        h('p', { class: 'note' }, 'En amazigh, la carte dit la voix enregistrée en mode parent (éditeur de la carte). Sans voix, elle reste muette : en mode parent, elle porte la pastille « 🎙️ » suivie de la variété (par exemple 🎙️ SHI).'),
        h('p', { class: 'note' }, 'Voix faites par un robot, en attendant de vraies voix. Elles peuvent mal prononcer : un locuteur natif doit les écouter. Le pack de la langue choisie arrive tout seul. Votre voix enregistrée passe toujours avant.'),
        h('p', { class: 'note' }, 'Origine : synthèse vocale Meta MMS-TTS (facebook/mms-tts), licence CC BY-NC 4.0 : usage non commercial seulement.')),
      usage ? h('p', { class: 'note' }, `Mémoire utilisée par Kalimati : ${usage.usageMb} Mo.`) : null,
      h('h4', {}, '🤝 « Voix du Douar » : partager vos voix avec d’autres familles'),
      h('p', { class: 'note' }, 'Seules les voix d’adultes partent, jamais celle d’un enfant ni les cartes « Moi », « Sœur / Frère » ou « Thérapeute ».'),
      h('label', { class: 'check' }, adultsOnly, ' Ce sont des voix d’adultes seulement (aucune voix d’enfant).'),
      h('div', { class: 'row wrap' }, expLang, prepare, share),
      h('div', { class: 'row wrap' }, importBtn, importInput),
      status);
  }

  const redessiner = () => { if (wrap.open) render().catch((error) => { noter('packs_voix_affichage', error); status.textContent = PAS_LU; body.replaceChildren(status); }); };
  wrap.addEventListener('toggle', redessiner);
  // Lot AL (A21-31) : le mode étude vient d'être allumé ou éteint : les boutons sont grisés (ou rendus) tout de suite.
  const etude = () => { if (wrap.isConnected) redessiner(); else window.removeEventListener('kalimati-study-mode', etude); };
  window.addEventListener('kalimati-study-mode', etude);
  return wrap;
}
