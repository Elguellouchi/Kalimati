// consignes-darija.js — Lot AK : morceaux de consigne en darija (« un fruit », « ce qui sert à couper », « de couleur rouge »).
// Dépendances : aucune.
// API exportée : PARTIES, COULEURS, POSITIONS, TAILLES, SANS_SON, groupesDits, partieDarija.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ak.mjs.
// Un morceau absent d'ici reste dit en arabe classique (arabe-repli.js). Le mode arabe ne passe jamais par ce fichier.
// Rempli par la liste relue par Aziz, avec les sons du même passage : un texte sans son ferait revenir la voix du téléphone.
export const PARTIES = {
  "un fruit": "شي فاكية",
  "un légume": "شي خضرة",
  "quelque chose à manger": "شي حاجة كتتاكل",
  "un animal de la ferme": "شي حيوان ديال الفيرما",
  "un animal sauvage": "شي حيوان ديال الغابة",
  "quelque chose de la nature": "شي حاجة من الطبيعة",
  "un vêtement": "شي حاجة كتتلبس",
  "une partie du corps": "شي طرف من الجسم",
  "un objet de la maison": "شي حاجة ديال الدار",
  "un objet de la cuisine": "شي حاجة ديال الكوزينة",
  "un objet de la salle de bain": "شي حاجة ديال بيت الحمام",
  "un objet de l’école": "شي حاجة ديال المدرسة",
  "un véhicule": "شي حاجة كنركبو فيها",
  "un jouet": "شي لعبة",
  "une couleur ou une forme": "شي لون ولا شي شكل",
  "un métier": "شي حرفة",
  "un lieu": "شي بلاصة",
  "ce qui sert à manger": "شي حاجة ديال الماكلة",
  "ce qui sert à boire": "شي حاجة ديال الشراب",
  "ce qui sert à couper": "شي حاجة باش كنقطعو",
  "ce qui sert à écrire": "شي حاجة باش كنكتبو",
  "ce qui sert à laver": "شي حاجة باش كنغسلو",
  "ce qui sert à brosser les dents": "شي حاجة باش كنغسلو السنان",
  "ce qui sert à se coiffer": "شي حاجة باش كنمشطو الشعر",
  "ce qui sert à essuyer": "شي حاجة باش كنمسحو",
  "ce qui sert à dormir": "شي حاجة ديال النعاس",
  "ce qui sert à s’asseoir": "شي حاجة كنجلسو عليها",
  "ce qui sert à ouvrir": "شي حاجة باش كنحلو",
  "ce qui sert à rouler": "شي حاجة كتمشي بالرويضات",
  "ce qui vole dans le ciel": "شي حاجة كتطير فالسما",
  "ce qui va sur l’eau": "شي حاجة كتمشي فوق الما",
  "ce qui sert à cuire": "شي حاجة باش كنطيبو",
  "ce qui sert à peindre": "شي حاجة باش كنصبغو",
  "ce qui sert à ranger": "شي حاجة فين كنرتبو",
  "ce qui sert à jouer": "شي حاجة باش كنلعبو",
  "ce qui nage dans l’eau": "شي حاجة كتعوم فالما",
  "ce qu’on trouve dans la cuisine": "شي حاجة كنلقاوها فالكوزينة",
  "ce qu’on trouve dans la ferme": "شي حاجة كنلقاوها فالفيرما",
  "ce qu’on trouve dans la savane": "شي حاجة كنلقاوها فالسافانا",
  "ce qu’on trouve dehors": "شي حاجة كنلقاوها برا",
  "ce qu’on trouve dans la chambre": "شي حاجة كنلقاوها فبيت النعاس",
  "ce qu’on trouve dans la maison": "شي حاجة كنلقاوها فالدار",
  "ce qu’on trouve dans la salle de bain": "شي حاجة ديال بيت الحمام", // son de « كنلقاوها فبيت الحمام » refusé le 23/12, à refaire
  "ce qu’on trouve à l’école": "شي حاجة كنلقاوها فالمدرسة",
};
export const COULEURS = {
  "rouge": "باللون الحمر",
  "jaune": "باللون الصفر",
  "orange": "باللون الليموني",
  "violet": "باللون البنفسجي",
  "vert": "باللون الخضر",
  "marron": "باللون القهوي",
  "blanc": "باللون البيض",
  "bleu": "باللون الزرق",
  "gris": "باللون الڭري",
  "rose": "باللون الفانيدي",
  "noir": "باللون الكحل",
};
export const POSITIONS = {
  "dans": "وسط الصندوق",
  "devant": "قدام الصندوق",
  "derrière": "مور الصندوق",
};
export const TAILLES = {
  "grand|": "التصويرة الكبيرة ديال",
  "grand|rose": "التصويرة الكبيرة فالكادر الفانيدي ديال",
  "grand|vert": "التصويرة الكبيرة فالكادر الخضر ديال",
  "petit|": "التصويرة الصغيرة ديال",
  "petit|rose": "التصويرة الصغيرة فالكادر الفانيدي ديال",
  "petit|vert": "التصويرة الصغيرة فالكادر الخضر ديال",
};

// Sons refusés par Aziz le 23/12, à refaire : en attendant, la consigne entière est dite en arabe classique, qui a sa vraie voix.
// Enlever un texte d'ici quand son nouveau son arrive (tests L AK-03 et L AK-10).
export const SANS_SON = ['شي خضرة', 'شي حاجة ديال الماكلة', 'شي حاجة فين كنرتبو', 'مور الصندوق', 'باللون الصفر'];
const enAttente = (said) => said !== 'شي حاجة باللون الصفر' && SANS_SON.some((x) => said === x || said.startsWith(`${x} `) || said.endsWith(` ${x}`));

// Noms de groupe sans enregistrement : en darija, les jeux de tri et d'intrus prennent un autre groupe (test L AK-10).
const GROUPES_SANS_SON = new Set(['tag-boisson', 'tag-insecte', 'tag-ciel', 'tag-musique', 'tag-pieds', 'tag-secours']);
export const groupesDits = (groups, lang) => (lang === 'dr' ? groups.filter((g) => !GROUPES_SANS_SON.has(g.id)) : groups);

const net = (s) => String(s || '').replace(/[’']/g, '’').replace(/\s+/g, ' ').trim();

// nom(mot) : le mot du catalogue en darija, ou null. d : dictionnaires (remplacés par le test).
export function partieDarija(part, nom, d) {
  const said = traduire(part, nom, d);
  return said && !(d === undefined && enAttente(said)) ? said : null;
}
function traduire(part, nom = () => null, d = { PARTIES, COULEURS, POSITIONS, TAILLES }) {
  const x = net(part);
  if (!x) return null;
  if (d.PARTIES[x]) return d.PARTIES[x];
  let m = /^quelque chose de couleur (.+)$/.exec(x);
  if (m) return d.COULEURS[m[1]] ? `شي حاجة ${d.COULEURS[m[1]]}` : null;
  m = /^(.+) de couleur (.+)$/.exec(x);
  if (m) return d.PARTIES[m[1]] && d.COULEURS[m[2]] ? `${d.PARTIES[m[1]]} ${d.COULEURS[m[2]]}` : null;
  m = /^(grand|petit) (.+?)(?: sur fond (rose|vert))?$/.exec(x);
  if (m) { const debut = d.TAILLES[`${m[1]}|${m[3] || ''}`]; const mot = debut && nom(m[2]); return mot ? `${debut} ${mot}` : null; }
  m = /^(.+) (sur|sous|dans|devant|derrière) la boîte$/.exec(x);
  if (m) { const mot = d.POSITIONS[m[2]] && nom(m[1]); return mot ? `${mot} ${d.POSITIONS[m[2]]}` : null; }
  return null;
}
