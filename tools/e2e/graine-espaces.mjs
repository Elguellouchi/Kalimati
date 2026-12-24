// graine-espaces.mjs — Lot AM : huit semaines d'un enfant inventé, écrites dans la base du navigateur de test. Aucun vrai enfant, aucun prénom.
// Rejoué à l'identique : pas de hasard, seulement des jours comptés à partir d'aujourd'hui. S'exécute dans la page (page.evaluate).
export async function semerEspaces({ motDeLaFamille = 'Doudoublanc' } = {}) {
  const charger = (chemin) => import(new URL(chemin, location.href).href);
  const [db, { dayKey }] = await Promise.all([charger('db.js'), charger('modules/util.js')]);
  const il = (jours, heure = 10, minute = 0) => { const d = new Date(); d.setDate(d.getDate() - jours); d.setHours(heure, minute, 0, 0); return d; };
  const hexa = (n) => n.toString(16).padStart(8, '0');
  const COMPORTEMENTS = ['refusal', 'scream', 'refusal', 'scream', 'throw', 'refusal', 'elope'];
  const AVANT = [['demand'], ['transition', 'demand'], ['denied'], ['waiting'], ['sensory']];
  const APRES = [['escape_given'], ['prompt_aac'], ['attention_given', 'escape_given'], ['redirect']];
  const abc = []; const mots = []; const sons = []; const carnet = [];
  let rang = 0;
  for (let jours = 55; jours >= 0; jours -= 1) {
    const recent = jours < 28;
    // Un moment difficile un jour sur deux, puis un sur trois ; le message à la place devient plus fréquent.
    if (jours % (recent ? 3 : 2) === 0) {
      const d = il(jours, [8, 12, 16, 19][rang % 4], 20);
      abc.push({ id: `abc-am-${rang}`, ts: d.getTime(), day: dayKey(d), behavior: COMPORTEMENTS[rang % 7], antecedents: AVANT[rang % 5], consequences: APRES[rang % 4], setting: rang % 3 ? [] : ['fatigue'],
        intensity: 1 + (rang % 3), durationSec: rang % 4 ? 90 + 25 * (rang % 5) : 0, replacement: recent ? ['help', 'break', null][rang % 3] : [null, null, 'help'][rang % 3], fn: ['E', 'T', null][rang % 3], place: ['home', 'home', 'school'][rang % 3], note: 'texte libre à ne jamais envoyer', intervenant: 'famille' });
      rang += 1;
    }
    if (jours % 9 === 0) carnet.push({ id: `car-n-${jours}`, day: dayKey(il(jours)), ts: il(jours).getTime(), tag: 'sommeil_dur', who: 'parents', updatedAt: il(jours).getTime(), note: 'note de la famille à ne jamais envoyer' });
    if (jours % 5 === 0) carnet.push({ id: `car-m-${jours}`, day: dayKey(il(jours)), ts: il(jours).getTime(), tag: 'moment_difficile', who: 'parents', updatedAt: il(jours).getTime() });
    if (jours === 24) carnet.push({ id: 'car-r-ecole', day: dayKey(il(jours)), ts: il(jours).getTime(), tag: 'repere_ecole', who: 'parents', updatedAt: il(jours).getTime() });
    // Messages : 3 puis 6 par jour, un modèle de l'adulte sur trois, quelques phrases.
    const idees = [['c-boire-eau'], ['c-base-encore'], ['c-base-je-veux', 'c-boire-eau'], ['c-base-non'], ['c-base-fini'], ['c-base-je-veux', 'c-actions-jouer', 'c-base-encore'], ['c-personnes-maman'], ['c-base-aide-moi']];
    for (let i = 0; i < (recent ? 7 : 3); i += 1) {
      const d = il(jours, 9 + i, 5 + (jours % 50));
      const ids = idees[(jours + i) % (recent ? 8 : 5)];
      mots.push({ id: `u-${d.getTime()}-${hexa(jours * 100 + i)}`, ts: d.getTime(), day: dayKey(d), wordIds: i === 6 ? ['carte-famille-am'] : ids, source: i % 3 === 2 ? 'modele' : 'enfant', mode: ids.length > 1 && i !== 6 ? 'phrase' : 'carte', lang: 'fr', page: ids.length > 1 && i !== 6 ? 'phrase' : 'base:favoris', session: null });
    }
    if (jours % 4 === 0) {
      ['exact', 'approx', 'exact', 'prompt', 'fail'].slice(0, recent ? 4 : 5).forEach((result, i) => {
        const d = il(jours, 17, i);
        sons.push({ id: `son-am-${jours}-${i}`, ts: d.getTime(), day: dayKey(d), protocol: 'dttc', target: 'mot', phoneme: i % 2 ? '/b/' : '/m/', position: ['debut', 'milieu', 'fin'][i % 3], step: 2, result, intervenant: 'famille', place: 'home' });
      });
      const d = il(jours, 18, 0);
      sons.push({ id: `sit-am-${jours}`, ts: d.getTime(), day: dayKey(d), protocol: 'pragmatic', fn: ['mand', 'tact', 'refusal'][jours % 3], spontaneous: recent, target: 'situation', intervenant: 'famille', place: 'home' });
    }
  }
  await db.putCard({ id: 'carte-famille-am', fr: motDeLaFamille, dr: motDeLaFamille, categoryId: 'famille', emoji: '🧸', order: 999, visible: true, isCustom: true, createdAt: Date.now(), updatedAt: Date.now() });
  await Promise.all([db.putAbcLogs(abc), db.putUtteranceLogs(mots), db.putOrthoLogs(sons), db.setSetting('carnetJour', carnet)]);
  // Deux mesures de dix minutes au repas : 6 puis 11 messages de l'enfant.
  for (const [i, d] of [[0, il(20, 12)], [1, il(3, 12)]]) {
    const session = `ms-${d.getTime()}-${hexa(i + 1)}`;
    await db.putMeasureSession({ id: session, startTs: d.getTime(), endTs: d.getTime() + 600000, plannedMin: 10, observer: 'AB', notes: '', place: 'maison', activity: 'repas', type: i ? 'intervention' : 'baseline' });
    await db.putUtteranceLogs(Array.from({ length: i ? 15 : 9 }, (_, n) => {
      const ts = d.getTime() + 1000 * (20 + 35 * n);
      return { id: `u-${ts}-${hexa(9000 + 100 * i + n)}`, ts, day: dayKey(d), wordIds: [['c-boire-eau', 'c-base-encore', 'c-manger-pain', 'c-base-fini'][n % (i ? 4 : 3)]], source: n % 4 === 3 ? 'modele' : 'enfant', mode: 'carte', lang: 'fr', page: 'base:favoris', session };
    }));
  }
  return { abc: abc.length, mots: mots.length, sons: sons.length };
}
