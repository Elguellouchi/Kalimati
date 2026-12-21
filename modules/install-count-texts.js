// modules/install-count-texts.js — textes de la carte « Compteur d'installations » (Lot T, v10.90).
// Rôle : donner les 7 textes exacts de la carte Réseau (titre, case à cocher, note, statut, et la
// phrase du Socle clinique) en français, arabe standard, darija en lettres arabes et darija latine.
// Aucune requête, aucun stockage, aucune donnée de l'enfant : uniquement des chaînes fixes.
// Dépendances : ./languages.js (getDarijaScript) seulement.
// API exportée : installCountTexts(lang, darijaScript = getDarijaScript()).
//   Retourne exactement les clés : title, label, note, sent, pending, stopped, socle.
//   Français pour « fr » et pour toute langue non gérée ; arabe pour « ar » ; darija selon l'écriture.
// État partagé : aucun (lecture seule de l'écriture darija choisie par le parent).
// Journal erreurs : aucun.
// Tests : vérifié par les tests du Lot T (textes exacts) et par l'écran Réseau.

import { getDarijaScript } from './languages.js';

// Français : langue par défaut et repli quand la langue n'est pas gérée par cette carte.
const FR = {
  title: 'Compteur d\'installations',
  label: 'Compter cette installation (anonyme)',
  note: 'Une seule fois, Kalimati envoie un « +1 » : le jour, le type d\'appareil et l\'adresse utilisée. Jamais de prénom, de photo, de voix ni de donnée de l\'enfant. Aucun identifiant de l\'appareil.',
  sent: 'Déjà compté. Merci.',
  pending: 'En attente d\'Internet.',
  stopped: 'Arrêté. Rien ne part.',
  socle: 'Une seule exception : le compteur anonyme ci-dessous.',
};

// Arabe standard.
const AR = {
  title: 'عدّاد التثبيتات',
  label: 'احتساب هذا التثبيت (دون هوية)',
  note: 'مرة واحدة فقط، يرسل كلماتي «+1»: اليوم ونوع الجهاز والعنوان المستعمل. لا يُرسَل أبدًا اسم الطفل ولا صورته ولا صوته ولا أي معطى عنه، ولا أي معرّف للجهاز.',
  sent: 'تم الاحتساب. شكرًا.',
  pending: 'في انتظار الإنترنت.',
  stopped: 'متوقف. لا يُرسَل شيء.',
  socle: 'استثناء واحد فقط: العدّاد المجهول أدناه.',
};

// Darija en lettres arabes (écriture par défaut). Mot neutre « الطفل » : jamais de prénom.
const DR_ARABIC = {
  title: 'عداد ديال التثبيت',
  label: 'حسب هاد التثبيت (بلا سمية)',
  note: 'مرة وحدة برك، كلماتي كتصيفط «+1»: النهار، نوع الجهاز والعنوان. عمرها ما كتصيفط سمية الطفل، ولا تصويرتو، ولا صوتو، ولا شي حاجة عليه. حتى شي رقم ديال الجهاز ما كيتصيفط.',
  sent: 'تّحسب. شكرا.',
  pending: 'كيتسنى الإنترنت.',
  stopped: 'موقف. والو ما كيخرج.',
  socle: 'غير استثنا واحد: العداد بلا سمية لتحت.',
};

// Darija en lettres latines (arabizi), même sens, mot neutre « ttfel ».
const DR_LATIN = {
  title: '3eddad dial tatbit',
  label: '7seb had tatbit (bla smiya)',
  note: 'Merra wa7da bark, Kalimati katsifet « +1 » : nhar, no3 dial l\'appareil w l3onwan. 3omrha ma katsifet smiyt ttfel, wla tswirto, wla sowto, wla chi 7aja 3lih. 7ta chi ra9m dial l\'appareil ma kaytsifet.',
  sent: 'Tt7seb. Choukran.',
  pending: 'Kayt-sena l\'internet.',
  stopped: 'Mw9ef. Walou ma kaykhrej.',
  socle: 'Ghir stitna wa7d : l3eddad bla smiya lta7t.',
};

export function installCountTexts(lang, darijaScript = getDarijaScript()) {
  if (lang === 'ar') return AR;
  if (lang === 'dr') return darijaScript === 'latin' ? DR_LATIN : DR_ARABIC;
  return FR;
}
