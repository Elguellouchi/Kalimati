// voice-mask.js — La caméra est éteinte au départ.
// v10.62 : en-tête LCode-20 ajouté (Lot 17).
// Dépendances : util.js, capteurs.js, voice-mask-data.js, error-log.js.
// API exportée : voiceMaskWorkshop.
// État partagé : aucun.
// Journal erreurs : LOG_TYPES.JS_RUNTIME.
// Tests : tools/test-pepites-finales.mjs, tools/test-lot-al-a03.mjs, et les e2e généraux.
// v10.39 (pépite « Masques animés par la voix ») : l'enfant parle, le masque ouvre la bouche et grandit.
// La caméra est éteinte au départ. Si l'adulte l'allume, l'image reste sur l'écran : rien n'est filmé,
// rien n'est enregistré, rien n'est envoyé. Le micro mesure seulement le volume.
import { h, btn } from './util.js';
import { creerMicro, creerCamera } from './capteurs.js'; // Lot AL (A03-25) : refermés même si l'écran est quitté pendant la demande
import { MASKS, smoothMouth, maskPose, compterParole } from './voice-mask-data.js';
import { LOG_TYPES, logDiagnostic } from './error-log.js';

export function voiceMaskWorkshop(ctx) {
  let mask = MASKS[0];
  let mouth = 0; let level = 0; let paroles = { n: 0, talking: false };
  const micro = creerMicro(); const camera = creerCamera(); let raf = 0; let timer = 0;

  const video = h('video', { class: 'mask-cam', muted: 'muted', playsinline: 'playsinline', autoplay: 'autoplay', 'aria-hidden': 'true' });
  video.muted = true; video.hidden = true;
  const face = h('span', { class: 'mask-face', 'aria-hidden': 'true' }, mask.emoji);
  const mouthEl = h('span', { class: 'mask-mouth', 'aria-hidden': 'true' });
  const holder = h('div', { class: 'mask-holder' }, face, mouthEl);
  const stage = h('div', { class: 'mask-stage', role: 'img', 'aria-label': `Masque ${mask.name}` }, video, holder);
  const status = h('p', { class: 'note', 'aria-live': 'polite' }, 'Choisis un masque, puis touche « 🎤 Parler au masque ».');
  const count = h('strong', { class: 'mask-count' }, '');

  const paint = () => {
    const pose = maskPose(mouth);
    holder.style.transform = `scale(${pose.scale.toFixed(3)}) rotate(${pose.tilt}deg)`;
    mouthEl.style.height = `${pose.mouthHeight}px`;
  };
  const stopMicNow = async () => {
    cancelAnimationFrame(raf); clearTimeout(timer);
    try { await micro.fermer(); } catch { logDiagnostic(LOG_TYPES.JS_RUNTIME, 'caught_micro_deja_ferme', { module: 'modules/voice-mask.js', sev: 'warn' }); }
    mouth = 0; paint();
    micBtn.textContent = '🎤 Parler au masque';
  };
  const stopCam = () => {
    camera.fermer();
    video.srcObject = null; video.hidden = true; stage.classList.remove('with-cam');
    camBtn.textContent = '📷 Allumer la caméra';
  };
  ctx.onCleanup(() => { stopMicNow(); stopCam(); });

  const micBtn = btn('🎤 Parler au masque', async () => {
    if (micro.ouvert) { await stopMicNow(); status.textContent = `Fini ! ${paroles.n} parole${paroles.n > 1 ? 's' : ''}. Bravo !`; return; }
    if (micro.occupe) return; // deuxième toucher pendant que le téléphone ouvre le micro
    paroles = { n: 0, talking: false }; level = 0; count.textContent = '';
    try {
      if (!await micro.ecouter({ onLevel: (l) => { level = l; } })) return; // écran quitté entre-temps
    } catch { status.textContent = 'Micro non disponible. Autorisez le micro dans les réglages du téléphone.'; return; }
    micBtn.textContent = '⏹️ Arrêter';
    const nom = mask.name.toLowerCase();
    status.textContent = mask.feminin ? `Parle, chante ou fais « aaa » : la ${nom} t’écoute !` : `Parle, chante ou fais « aaa » : le ${nom} t’écoute !`;
    const tick = () => {
      mouth = smoothMouth(mouth, level);
      if (compterParole(paroles, level)) count.textContent = `🗣️ ${paroles.n}`;
      paint();
      if (micro.ouvert) raf = requestAnimationFrame(tick);
    };
    tick();
    timer = setTimeout(() => { if (micro.ouvert) { stopMicNow(); status.textContent = `Le masque se repose. ${paroles.n} parole${paroles.n > 1 ? 's' : ''} !`; } }, 60000);
  }, 'primary');

  const camBtn = btn('📷 Allumer la caméra', async () => {
    if (camera.ouverte) { stopCam(); return; }
    if (camera.occupee) return;
    try {
      const flux = await camera.ouvrir({ video: { facingMode: 'user', width: { ideal: 640 } }, audio: false });
      if (!flux) return; // écran quitté pendant que la caméra démarrait : déjà refermée
      video.srcObject = flux; video.hidden = false; stage.classList.add('with-cam');
      await video.play().catch(() => {});
      if (!camera.ouverte) return; // éteinte pendant le démarrage de l'image
      camBtn.textContent = '📷 Éteindre la caméra';
      status.textContent = 'Mets ton visage derrière le masque. L’image n’est pas enregistrée.';
    } catch { status.textContent = 'Caméra non disponible : le masque marche aussi sans caméra.'; }
  }, 'ghost');

  const picker = h('div', { class: 'mask-picker', role: 'radiogroup', 'aria-label': 'Choisir un masque' }, MASKS.map((m) => {
    const b = h('button', { type: 'button', role: 'radio', class: `mask-pick${m === mask ? ' on' : ''}`, 'aria-checked': String(m === mask), 'aria-label': m.name,
      onclick: () => {
        mask = m; face.textContent = m.emoji; stage.setAttribute('aria-label', `Masque ${m.name}`);
        picker.querySelectorAll('.mask-pick').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-checked', String(on)); });
      } }, m.emoji);
    return b;
  }));
  paint();
  // Changer d'onglet retire l'atelier de l'écran : on éteint alors micro et caméra.
  const watch = setInterval(() => { if (!root.isConnected) { clearInterval(watch); stopMicNow(); stopCam(); } }, 1000);
  const root = h('div', { class: 'stack voice-mask' }, picker, stage, h('div', { class: 'row wrap center' }, micBtn, count), status,
    h('div', { class: 'row wrap center' }, camBtn),
    h('p', { class: 'note' }, 'La caméra est éteinte au départ. Allumée, l’image reste sur l’écran : rien n’est filmé ni envoyé.'));
  return root;
}
