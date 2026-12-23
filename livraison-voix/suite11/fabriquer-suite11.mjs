// fabriquer.mjs — Fabrique des sons darija avec le mode voix de Gemini (Live API), en plusieurs essais,
// les vérifie automatiquement et prépare une page d'écoute.
//
// Deux usages (voir LISEZMOI.md) :
//   1) Petit test de réglages (10 textes) :
//      node --env-file=.env fabriquer.mjs --liste textes-reglages.json --sortie reglages-consignes --consignes V0,V1,V2,V3 --essais 2
//   2) Génération complète (environ 1 070 textes) avec les réglages retenus :
//      node --env-file=.env fabriquer.mjs --liste textes-complets.json --sortie complet --consignes V1 --essais 3
//
// Le programme reprend où il s'était arrêté : un son déjà fabriqué n'est jamais refait.
// La clé est lue dans .env et n'est jamais affichée.

import { GoogleGenAI, Modality } from '@google/genai';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CONSIGNES, enveloppe, NOTE_GUILLEMETS } from './consignes-suite11.mjs';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const opt = (nom, defaut) => { const i = args.indexOf(`--${nom}`); return i >= 0 && args[i + 1] !== undefined ? args[i + 1] : defaut; };
const liste = (v) => String(v || '').split(',').map((x) => x.trim()).filter((x) => x !== '');

const CLE = process.env.GEMINI_API_KEY;
const FICHIER_LISTE = opt('liste', 'textes-reglages.json');
const NOM_SORTIE = opt('sortie', 'reglages');
const MODELES = liste(opt('modeles', 'gemini-2.5-flash-native-audio-latest')); // le modèle qui a marché le 21 décembre
const VOIX = liste(opt('voix', 'Achird')); // la voix choisie par Aziz
const NOMS_CONSIGNES = liste(opt('consignes', 'V1'));
const TEMPERATURES = liste(opt('temperatures', 'defaut')); // « defaut » = réglage de Google
const GRAINES = liste(opt('graines', 'aucune')); // une graine fixe rend parfois un essai reproductible
const ENVELOPPES = liste(opt('enveloppes', 'seul')); // seul | guillemets
const ESSAIS = Math.max(1, Math.min(6, Number(opt('essais', 2))));
const LIMITE = Number(opt('limite', 0)); // pour essayer sur les N premiers textes seulement
const PAUSE_MS = Number(opt('pause', 1200));
const VOIES = Math.max(1, Math.min(6, Number(opt('voies', 1)))); // sons fabriqués en même temps
const ASSEZ = Number(opt('assez', 0)); // arrête un texte dès qu'il a N essais « ok » (0 = toujours tous les essais)
const DELAI_MAX_MS = 45000;
const TAUX = 24000;

if (!CLE) { console.error('Clé absente. Copie .env.example en .env et colle ta clé après GEMINI_API_KEY='); process.exit(1); }
for (const c of NOMS_CONSIGNES) if (!CONSIGNES[c]) { console.error(`Consigne inconnue : ${c}. Choix : ${Object.keys(CONSIGNES).join(', ')}`); process.exit(1); }

const brut = JSON.parse(fs.readFileSync(path.join(ICI, FICHIER_LISTE), 'utf8'));
let textes = (Array.isArray(brut) ? brut : brut.textes).filter((t) => opt('genre', '') === '' || opt('genre', '') === (t.groupe || 'mot')).map((t, i) => ({ ...t, cle: t.cle || t.id || `t${i + 1}` }));
if (LIMITE > 0) textes = textes.slice(0, LIMITE);

const SORTIE = path.join(ICI, 'sortie', NOM_SORTIE);
const SONS = path.join(SORTIE, 'sons');
const JOURNAL = path.join(SORTIE, 'journal.jsonl');
fs.mkdirSync(SONS, { recursive: true });

// SDK 3.x : la Live API répond sur v1beta (v1 renvoie 404).
const ai = new GoogleGenAI({ apiKey: CLE, httpOptions: { apiVersion: 'v1beta' } });
const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------- Réglages à combiner ----------
const court = (m) => m.replace(/^gemini-/, '').replace(/-native-audio/, '-na').replace(/-preview.*$/, '-pv');
const combinaisons = [];
for (const modele of MODELES) for (const voix of VOIX) for (const consigne of NOMS_CONSIGNES)
  for (const temperature of TEMPERATURES) for (const graine of GRAINES) for (const env of ENVELOPPES) {
    const etiquette = [court(modele), voix, consigne, `t${temperature === 'defaut' ? 'def' : temperature}`, `g${graine === 'aucune' ? 'x' : graine}`, env].join('_');
    combinaisons.push({ modele, voix, consigne, temperature, graine, env, etiquette });
  }

// ---------- Outils son ----------
function ecrireWav(fichier, pcm) {
  const e = Buffer.alloc(44);
  e.write('RIFF', 0); e.writeUInt32LE(36 + pcm.length, 4); e.write('WAVE', 8); e.write('fmt ', 12);
  e.writeUInt32LE(16, 16); e.writeUInt16LE(1, 20); e.writeUInt16LE(1, 22); e.writeUInt32LE(TAUX, 24);
  e.writeUInt32LE(TAUX * 2, 28); e.writeUInt16LE(2, 32); e.writeUInt16LE(16, 34); e.write('data', 36); e.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(fichier, Buffer.concat([e, pcm]));
}
function mesurer(pcm) {
  const n = Math.floor(pcm.length / 2);
  let debut = -1; let fin = -1; let plein = 0;
  for (let i = 0; i < n; i += 1) {
    const v = Math.abs(pcm.readInt16LE(i * 2));
    if (v >= 32700) plein += 1;
    if (v > 500) { if (debut < 0) debut = i; fin = i; }
  }
  return { totale: n / TAUX, parlee: debut < 0 ? 0 : (fin - debut) / TAUX, saturation: debut >= 0 && plein / (fin - debut + 1) > 0.003 }; // un pic isolé ne s'entend pas ; au-delà de 0,3 % du son, si
}
const simplifier = (t) => (t || '')
  .replace(/[\u064B-\u0652\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
  .replace(/ڭ/g, 'ك').replace(/[^\u0621-\u064A\s]/g, ' ').replace(/\s+/g, ' ').trim();

// Mots qui trahissent une réponse au lieu d'une lecture (quand ils ne sont pas dans le texte demandé).
const MARQUEURS_REPONSE = ['واخا', 'ممكن', 'نشوفو', 'رايك', 'شنو', 'واش', 'مرحبا', 'السلام', 'اكيد', 'طبعا', 'يالاه', 'يلاه', 'هاهي', 'نلعبو', 'بغيتي', 'تبغي', 'تبغيي', 'عافاك', 'شكرا', 'مزيان'];
const MARQUEURS_LATINS = /\b(wakha|wa5a|momkin|mumkin|nchoufou|chnou|chno|ra2yek|rayek|wach|marhba|salam|yallah|nl3bo|bghiti)\b/i;

// Renvoie { alertes, reponse } : reponse = true quand le son ressemble à une réponse et pas à une lecture.
function verifier(texte, transcription, m, son = false, groupe = '') {
  // Son pur : l'écriture de la transcription varie (« ممم », « امم », « mmm ») ; on regarde la lettre et surtout la durée.
  if (groupe === 'son') {
    const LAT = { م: 'mh', س: 's', ر: 'r', ن: 'nh', ل: 'l', ف: 'fv', ا: 'aeh', ي: 'iey', ب: 'b', ت: 't', د: 'd', ك: 'kqc', و: 'ouwh' };
    const lettre = simplifier(texte).replace(/\s/g, '').slice(-1);
    const entendu = simplifier(transcription).replace(/\s/g, ''); const latin = String(transcription || '').toLowerCase().replace(/[^a-z]/g, '');
    const juste = [...entendu].every((x) => x === lettre || 'اهء'.includes(x)) && [...latin].every((x) => (LAT[lettre] || '').includes(x));
    const alertes = [];
    if (!juste) alertes.push(`autre son entendu: ${transcription}`);
    if (m.parlee < 0.6) alertes.push('son trop court');
    if (m.parlee > 4) alertes.push('trop long');
    if (m.saturation) alertes.push('son saturé');
    return { alertes, reponse: !juste && (entendu.length + latin.length) > 8 };
  }
  const a = simplifier(texte).split(' ').filter(Boolean);
  const e = simplifier(transcription).split(' ').filter(Boolean);
  const alertes = [];
  const raisonsReponse = [];
  const ajoutes = e.filter((x) => !a.includes(x));
  const manquants = a.filter((x) => !e.includes(x));
  // Lettre ou syllabe : « ن » entendu « نا » ou « نه » est juste.
  if (son) { const uni = (x) => (x || '').replace(/(.)\1+/g, '$1'); a[0] = uni(a[0]); e[0] = uni(e[0]); }
  if (son && e.length === 1 && [a[0], `${a[0]}ا`, `${a[0]}ه`, a[0]?.replace(/ه$/, ''), a[0]?.replace(/ه$/, 'ا')].includes(e[0])) { ajoutes.length = 0; manquants.length = 0; }
  // « كُ » entendu « كو » est juste aussi. Un son tenu (سسسس, أووووو) s'écrit de plusieurs façons.
  if (son && e.length === 1 && e[0] === `${a[0]}و` && /\u064F$/.test(texte)) { ajoutes.length = 0; manquants.length = 0; }
  const marqueurs = MARQUEURS_REPONSE.map(simplifier).filter((mq) => e.includes(mq) && !a.includes(mq));
  if (!String(transcription || '').trim()) alertes.push('pas de transcription : écoute obligatoire');
  else {
    if (ajoutes.length) alertes.push(`mots en plus: ${ajoutes.join(' ')}`);
    if (manquants.length) alertes.push(`mots manquants: ${manquants.join(' ')}`);
    if (/[A-Za-zÀ-ÿ]/.test(transcription)) alertes.push('lettres latines');
    if (marqueurs.length) raisonsReponse.push(`mots de réponse: ${marqueurs.join(' ')}`);
    if (MARQUEURS_LATINS.test(transcription)) raisonsReponse.push('mots de réponse en lettres latines');
    // un mot seul mal transcrit n'est pas une réponse : il reste « à écouter »
    if (a.length >= 2 && ajoutes.length >= 1 && manquants.length / a.length >= 0.5) raisonsReponse.push('la moitié du texte manque, remplacée par d\'autres mots');
    if (ajoutes.length >= Math.max(2, a.length)) raisonsReponse.push('beaucoup de mots en plus');
  }
  if (m.parlee > 2.5 + a.length * 1.2) raisonsReponse.push('bien trop long pour ce texte');
  else if (m.parlee > 1.2 + a.length * 1.0) alertes.push('trop long');
  if (m.parlee < (son ? 0.12 : 0.25)) alertes.push('trop court ou muet');
  if (m.saturation) alertes.push('son saturé');
  if (raisonsReponse.length) alertes.unshift(`RÉPONSE au lieu de lecture (${raisonsReponse.join(', ')})`);
  return { alertes, reponse: raisonsReponse.length > 0 };
}

// ---------- Un son = une session neuve ----------
async function fabriquer(texte, c, guide = '') {
  const morceaux = []; let transcription = ''; let fini; let echec;
  const termine = new Promise((res, rej) => { fini = res; echec = rej; });
  const config = {
    responseModalities: [Modality.AUDIO],
    speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: c.voix } } },
    systemInstruction: { parts: [{ text: CONSIGNES[c.consigne].replace('{guide}', guide || 'exactly what is written') + (c.env === 'guillemets' ? NOTE_GUILLEMETS : '') }] },
    outputAudioTranscription: {},
  };
  if (c.temperature !== 'defaut') config.temperature = Number(c.temperature);
  if (c.graine !== 'aucune') config.seed = Number(c.graine);
  const session = await ai.live.connect({
    model: c.modele,
    config,
    callbacks: {
      onmessage: (msg) => {
        const sc = msg.serverContent; if (!sc) return;
        for (const p of sc.modelTurn?.parts || []) if (p.inlineData?.data) morceaux.push(Buffer.from(p.inlineData.data, 'base64'));
        if (sc.outputTranscription?.text) transcription += sc.outputTranscription.text;
        if (sc.turnComplete) fini();
      },
      onerror: (e) => echec(new Error(e?.message || 'erreur de connexion')),
      onclose: (e) => { if (e?.code && e.code !== 1000) echec(new Error(`connexion fermée (${e.code}) ${e.reason || ''}`)); },
    },
  });
  session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: enveloppe(texte, c.env) }] }], turnComplete: true });
  const minuteur = setTimeout(() => echec(new Error('pas de réponse en 45 s')), DELAI_MAX_MS);
  try { await termine; } finally { clearTimeout(minuteur); try { session.close(); } catch { /* fermée */ } }
  return { pcm: Buffer.concat(morceaux), transcription: transcription.trim() };
}

// ---------- Boucle principale (reprise possible) ----------
const dejaFaits = new Set(); const okParTexte = new Map();
if (fs.existsSync(JOURNAL)) for (const l of fs.readFileSync(JOURNAL, 'utf8').split('\n')) {
  if (!l.trim()) continue;
  try { const j = JSON.parse(l); if (j.statut !== 'ÉCHEC') { dejaFaits.add(j.fichier); if (j.statut === 'ok') okParTexte.set(j.cle, (okParTexte.get(j.cle) || 0) + 1); } } catch { /* ligne abîmée */ }
}
const total = textes.length * combinaisons.length * ESSAIS;
console.log(`${textes.length} textes × ${combinaisons.length} réglage(s) × ${ESSAIS} essai(s) = ${total} sons. Déjà faits : ${dejaFaits.size}.`);
console.log(`Réglages : ${combinaisons.map((c) => c.etiquette).join(' | ')}`);

let suivant = 0; let echecsSuite = 0; let arret = false;
async function voie(numero) {
  await dormir(numero * 700);
  while (!arret && suivant < textes.length) {
    const rang = suivant + 1; const t = textes[suivant]; suivant += 1;
    for (const c of combinaisons) for (let essai = 1; essai <= ESSAIS && !arret; essai += 1) {
      if (ASSEZ && (okParTexte.get(t.cle) || 0) >= ASSEZ) break;
      const fichier = `${t.cle}__${c.etiquette}__e${essai}.wav`;
      if (dejaFaits.has(fichier)) continue;
  const ligne = { cle: t.cle, texte: t.texte, fr: t.fr || '', ids: t.ids || [], reglage: c.etiquette, ...c, essai, fichier };
  try {
    const { pcm, transcription } = await fabriquer(t.dire || t.texte, c, t.guide);
    if (!pcm.length) throw new Error('aucun son reçu');
    ecrireWav(path.join(SONS, fichier), pcm);
    const m = mesurer(pcm);
    const { alertes, reponse } = verifier(t.dire || t.texte, transcription, m, t.son, t.groupe);
    Object.assign(ligne, { transcription, parlee: Number(m.parlee.toFixed(2)), totale: Number(m.totale.toFixed(2)), alertes, statut: reponse ? 'REJETÉ' : (alertes.length ? 'À ÉCOUTER' : 'ok') });
    echecsSuite = 0;
    if (ligne.statut === 'ok') okParTexte.set(t.cle, (okParTexte.get(t.cle) || 0) + 1);
    console.log(`[${rang}/${textes.length}] ${fichier} — ${ligne.statut}${alertes.length ? ` (${alertes.join(' | ')})` : ''}`);
  } catch (err) {
    Object.assign(ligne, { transcription: '', parlee: 0, totale: 0, alertes: [err.message], statut: 'ÉCHEC' });
    echecsSuite += 1;
    console.log(`[${rang}/${textes.length}] ${fichier} — ÉCHEC : ${err.message}`);
    if (/404|not found|unsupported/i.test(err.message)) console.log(`  Le modèle « ${c.modele} » semble refusé avec cette clé.`);
    if (/api key|permission|401|403/i.test(err.message)) { console.log('La clé semble refusée. Vérifie .env.'); process.exit(3); }
    if (/429|quota|exhausted/i.test(err.message)) { console.log('Limite de Google atteinte : pause de 60 s.'); await dormir(60000); }
    if (echecsSuite >= 15) { if (!arret) console.log('15 échecs de suite : arrêt. Relance plus tard, le travail fait est gardé.'); arret = true; }
  }
  fs.appendFileSync(JOURNAL, `${JSON.stringify(ligne)}\n`);
      await dormir(PAUSE_MS);
    }
  }
}
await Promise.all(Array.from({ length: VOIES }, (_, i) => voie(i)));

// ---------- Rapports ----------
const lignes = [];
for (const l of fs.readFileSync(JOURNAL, 'utf8').split('\n')) { if (l.trim()) { try { lignes.push(JSON.parse(l)); } catch { /* */ } } }
// garde la dernière ligne de chaque fichier (une reprise peut réécrire un échec)
const parFichier = new Map(lignes.map((l) => [l.fichier, l]));
const tous = [...parFichier.values()];
const bons = tous.filter((l) => l.statut !== 'ÉCHEC' && fs.existsSync(path.join(SONS, l.fichier)));

const csv = (v) => `"${String(Array.isArray(v) ? v.join(' | ') : v ?? '').replace(/"/g, '""')}"`;
const cols = ['statut', 'cle', 'texte', 'fr', 'reglage', 'essai', 'fichier', 'transcription', 'parlee', 'alertes'];
fs.writeFileSync(path.join(SORTIE, 'controle.csv'), `\uFEFF${[cols.join(','), ...tous.map((l) => cols.map((k) => csv(l[k])).join(','))].join('\n')}`, 'utf8');

// Meilleur essai proposé par texte : le moins d'alertes, puis la durée la plus proche de la médiane des essais.
const parTexte = new Map();
for (const l of bons) { if (!parTexte.has(l.cle)) parTexte.set(l.cle, []); parTexte.get(l.cle).push(l); }
const propose = new Map();
for (const [cle, essais] of parTexte) {
  const d = essais.map((e) => e.parlee).sort((a, b) => a - b); const med = d[Math.floor(d.length / 2)];
  const rang = (e) => ({ ok: 0, 'À ÉCOUTER': 1, REJETÉ: 2 }[e.statut] ?? 3);
  const meilleur = [...essais].sort((a, b) => (rang(a) - rang(b)) || (a.alertes.length - b.alertes.length) || (Math.abs(a.parlee - med) - Math.abs(b.parlee - med)))[0];
  propose.set(cle, meilleur.statut === 'REJETÉ' ? 'AUCUN' : meilleur.fichier);
}

const echap = (s) => String(s ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const style = `body{font-family:system-ui,sans-serif;max-width:860px;margin:2rem auto;padding:0 1rem;line-height:1.5}
.bloc{border:1px solid #ccc;border-radius:10px;padding:.8rem 1rem;margin:.8rem 0}.alerte{color:#b00020}.ok{color:#1b5e20}
audio{height:34px;vertical-align:middle}fieldset{border:none;display:inline-block;margin:.2rem 1rem .2rem 0;padding:0}
legend{font-weight:600}button{font-size:1rem;padding:.6rem 1rem;margin:.5rem .5rem .5rem 0}.ar{font-size:1.4rem}`;

// Page 1 : écoute à l'aveugle (pour comparer des réglages). Numéros mélangés, clé à part.
const melange = bons.filter((l) => l.statut !== 'REJETÉ'); // les réponses rejetées ne sont pas à noter
for (let i = melange.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [melange[i], melange[j]] = [melange[j], melange[i]]; }
fs.writeFileSync(path.join(SORTIE, 'ecoute-aveugle.html'), `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Écoute à l'aveugle</title><style>${style}</style></head><body>
<h1>Écoute à l'aveugle</h1><p>Écoute chaque son, écris ce que tu entends, puis note de 1 (pas du tout) à 5 (parfait).</p>
<label>Ton prénom : <input id="qui"></label>
${melange.map((l, i) => `<div class="bloc son" data-n="${i + 1}"><b>Son n°${i + 1}</b> <audio controls preload="none" src="sons/${echap(l.fichier)}"></audio><br>
<label>Entendu : <input name="entendu" style="width:60%"></label><br>
${['Sonne marocain', 'Clair', 'Calme'].map((q) => `<fieldset><legend>${q}</legend>${[1, 2, 3, 4, 5].map((v) => `<label><input type="radio" name="${q}-${i}" value="${v}">${v}</label>`).join('')}</fieldset>`).join('')}</div>`).join('\n')}
<button id="exp">Enregistrer mes notes (CSV)</button>
<script>document.getElementById('exp').onclick=()=>{const qui=document.getElementById('qui').value||'anonyme';const L=[['auditeur','son','entendu','sonne_marocain','clair','calme']];
document.querySelectorAll('.son').forEach((s,i)=>{const v=q=>(s.querySelector('input[name="'+q+'-'+i+'"]:checked')||{}).value||'';L.push([qui,s.dataset.n,s.querySelector('input[name=entendu]').value,v('Sonne marocain'),v('Clair'),v('Calme')]);});
const c='\\uFEFF'+L.map(l=>l.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c],{type:'text/csv'}));a.download='notes-'+qui+'.csv';a.click();};</script></body></html>`, 'utf8');
fs.writeFileSync(path.join(SORTIE, 'cle-aveugle.csv'), `\uFEFF${['numero,fichier,reglage,essai,texte', ...melange.map((l, i) => [i + 1, l.fichier, l.reglage, l.essai, l.texte].map(csv).join(','))].join('\n')}`, 'utf8');

// Page 2 : choix du meilleur essai par texte (pour la génération complète).
const groupes = [...parTexte.entries()].map(([cle, essais]) => ({ cle, essais, aVerifier: !essais.some((e) => e.statut === 'ok') }));
groupes.sort((a, b) => Number(b.aVerifier) - Number(a.aVerifier));
fs.writeFileSync(path.join(SORTIE, 'choix.html'), `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Choix des sons</title><style>${style}</style></head><body>
<h1>Choisir le meilleur son de chaque texte</h1>
<p>Le meilleur essai est déjà coché d'après le contrôle automatique. Les textes sans aucun essai « ok » sont en haut.
Écoute au moins ceux-là. Coche « Aucun » si tous sont mauvais : le texte sera refait plus tard.</p>
<p><label><input type="checkbox" id="filtre"> Montrer seulement les textes à vérifier</label></p>
${groupes.map((g, gi) => `<div class="bloc texte${g.aVerifier ? ' averifier' : ''}" data-cle="${echap(g.cle)}">
<span class="ar" dir="rtl">${echap(g.essais[0].texte)}</span> <small>${echap(g.essais[0].fr)} — ${echap(g.cle)}</small> ${g.aVerifier ? '<b class="alerte">à vérifier</b>' : ''}<br>
${g.essais.map((e) => `<label><input type="radio" name="g${gi}" value="${echap(e.fichier)}"${propose.get(g.cle) === e.fichier ? ' checked' : ''}> ${echap(e.reglage)} e${e.essai}
<audio controls preload="none" src="sons/${echap(e.fichier)}"></audio> <span class="${e.statut === 'ok' ? 'ok' : 'alerte'}">${echap(e.statut)}${e.alertes.length ? ' : ' + echap(e.alertes.join(' | ')) : ''}</span></label><br>`).join('')}
<label><input type="radio" name="g${gi}" value="AUCUN"${propose.get(g.cle) === 'AUCUN' ? ' checked' : ''}> Aucun (à refaire)</label></div>`).join('\n')}
<button id="exp">Enregistrer mes choix (choix.csv)</button>
<script>document.getElementById('filtre').onchange=e=>{document.querySelectorAll('.texte').forEach(d=>{d.style.display=e.target.checked&&!d.classList.contains('averifier')?'none':'';});};
document.getElementById('exp').onclick=()=>{const L=[['cle','fichier']];document.querySelectorAll('.texte').forEach(d=>{const c=d.querySelector('input[type=radio]:checked');L.push([d.dataset.cle,c?c.value:'AUCUN']);});
const c='\\uFEFF'+L.map(l=>l.map(x=>'"'+String(x).replace(/"/g,'""')+'"').join(',')).join('\\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c],{type:'text/csv'}));a.download='choix.csv';a.click();};</script></body></html>`, 'utf8');

// Petit bilan par réglage, utile pour le test de réglages.
const bilan = new Map();
for (const l of tous) {
  const b = bilan.get(l.reglage) || { ok: 0, aEcouter: 0, rejete: 0, echec: 0 };
  if (l.statut === 'ok') b.ok += 1; else if (l.statut === 'ÉCHEC') b.echec += 1; else if (l.statut === 'REJETÉ') b.rejete += 1; else b.aEcouter += 1;
  bilan.set(l.reglage, b);
}
console.log('\nBilan automatique par réglage (ok / à écouter / réponses rejetées / échecs) :');
for (const [r, b] of bilan) console.log(`  ${r} : ${b.ok} / ${b.aEcouter} / ${b.rejete} / ${b.echec}`);
fs.writeFileSync(path.join(SORTIE, 'bilan.csv'), `\uFEFF${['reglage,ok,a_ecouter,rejete,echec', ...[...bilan].map(([r, b]) => [r, b.ok, b.aEcouter, b.rejete, b.echec].map(csv).join(','))].join('\n')}`, 'utf8');
console.log(`\nDossier : ${SORTIE}`);
console.log('Ouvre ecoute-aveugle.html pour comparer à l\'aveugle, ou choix.html pour choisir le meilleur son de chaque texte.');
