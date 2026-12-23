// phrases-darija.js — Lot AI : les phrases de l'enfant écrites en darija, en un seul endroit.
// Règle d'Aziz (22/12/2026) : en darija, la phrase darija passe toujours avant l'arabe classique.
// Tout code qui rend de l'arabe classique en darija demande d'abord ici (arabe-repli.js, texte-arabe.js).
// Dépendances : aucune.
// API exportée : DARIJA, phraseDarija, cleDarija.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-ai.mjs.

// Phrases que l'enfant entend le plus, avec des mots darija déjà choisis par Aziz (بغيت، عافاك، عاوني، برافو).
export const DARIJA = [
  ['Bravo !', 'برافو!'], ['Bravo', 'برافو'], ['La maîtresse', 'الأستاذة'], ['Ma journée', 'نهاري'], ['Parler', 'نهضر'], ["Aide-moi, s'il te plaît", 'عاوني عافاك'],
  // Mots à deux sens, ou mieux connus de l'enfant : « Montre » est ici le verbe, pas la montre au poignet.
  ['Montre', 'وري'], ['Pause', 'استراحة'], ['Fermé', 'مسدود'], ['Console', 'لوحة'], ['Oreilles', 'ودنين'], ['Aide', 'مساعدة'], ["C'est quoi ?", 'شنو هادا؟'], ['Encore quelques étoiles', 'مازال خاصك نجوم'],
  // Lot AG : petites étapes des routines (ablutions, cheveux, douche, ongles, lit, dents), avec les phrases darija déjà écrites dans l'hygiène.
  ['Se laver les mains', 'نغسل يديا'], ['Se rincer la bouche', 'نمضمض فمي'], ['Se rincer le nez', 'نستنشق الما'], ['Se laver le visage', 'نغسل وجهي'],
  ['Se laver les bras', 'نغسل يديا حتى للمرفق'], ["Passer l'eau sur la tête", 'نمسح على راسي'], ['Les oreilles', 'ودنين'], ['Se laver les pieds', 'نغسل رجليا'],
  ['Prier sur le tapis', 'نصلي على الزربية'], ['Prendre ma brosse douce et mes élastiques', 'ناخد المشطة والباندات'],
  ["Mettre un peu d'eau ou de spray démêlant", 'ندير رشيشة د الما على شعري'], ['Tenir la mèche et brosser le bas des cheveux', 'نمشط التحت د شعري بشوية'],
  ['Brosser doucement du haut vers le bas', 'نمشط من الفوق للتحت'], ['Mettre mon élastique ou ma barrette', 'ندير الباندة ولا الفيلالي'],
  ['Me regarder dans le miroir et ranger la brosse', 'نشوف راسي فالمراية'], ['Préparer ma serviette et mes habits propres', 'نوجد الفوطة وحوايجي نقيين'],
  ['Enlever mes vêtements sales', 'نحيد حوايجي'], ["Vérifier que l'eau est tiède avec la main", 'نقلب الما واش دافي'], ['Mouiller tout mon corps', 'نفزك جسمي كامل'],
  ['Mettre le savon sur le gant', 'ندير الصابون فالكيس'], ['Laver le cou, les bras et le ventre', 'نغسل عنقي ويديا وكرشي'], ['Laver les jambes et les pieds', 'نغسل رجليا وركابيا'],
  ['Rincer toute la mousse', 'نشلل الصابون كامل'], ['Fermer le robinet', 'نسد الروبيني'], ['Bien me sécher avec ma serviette', 'ننشف مزيان بالفوطة'],
  ["S'installer au calme après le bain", 'نجلس بشوية من بعد الدوش'], ['Prendre le coupe-ongles et la lime', 'نوجد مقص الضفار'],
  ['Couper les 5 ongles de la première main (1 à 5)', 'نقطع خمسة د الصباع د اليد اللولة'], ["Couper les 5 ongles de l'autre main (6 à 10)", 'نقطع خمسة د الصباع د اليد التانية'],
  ['Couper les ongles des pieds si besoin', 'نقطع ضفار رجليا'], ['Passer la lime douce', 'نبرد ضفاري بشوية'], ['Jeter les petits bouts et laver mes mains', 'نلوح فالزبل ونغسل يديا'],
  ['Tirer la couverture', 'نجبد الملايا'], ['Poser le coussin', 'نحط المخدة'], ['Lisser avec les mains', 'نقاد الفراش بيديا'],
  ['Prendre et mouiller ma brosse à dents', 'ناخد الشيتة د السنان ونفزكها'], ['Mettre un petit pois de dentifrice', 'ندير شوية د معجون الأسنان'],
  ['Brosser les dents du haut', 'نحك السنان د الفوق'], ['Brosser les dents du bas', 'نحك السنان د التحت'], ['Brosser les dents de devant et la langue', 'نحك السنان د القدام ولساني'],
  ['Cracher la mousse dans le lavabo', 'نبزق الرغوة فلافابو'], ["Rincer la bouche avec de l'eau", 'نشلل فمي بالما'], ['Rincer la brosse et essuyer ma bouche', 'نشلل الشيتة ونمسح فمي'],
  // Lot AJ : les 47 phrases relues par Aziz, avec son accord, le 22/12/2026 (hygiène, habits, chaussures, cartable, poupée, parcours).
  ['Fermer', 'سد'], ['Se brosser les dents', 'نغسل سناني'], ['Prendre sa douche', 'ندوش'],
  ['Laver les cheveux (Shampoing)', 'نغسل شعري بالشامبوان'], ['Couper ses ongles', 'نقطع ضفاري'], ['Se laver les mains (complet)', 'نغسل يديا مزيان'],
  ['Se moucher le nez', 'نمسح نيفي'], ['Se coiffer et démêler', 'نمشط شعري'], ['Faire les ablutions (Wudu)', 'ندير الوضوء'],
  ['Oreilles, lèvres & corps propre', 'نمسح ودنيا وعنقي'], ['Remets les étapes dans l’ordre', 'نرتبو الخطوات'], ['Prendre la cuillère', 'ناخد المعلقة'],
  ['Nourrir la poupée', 'نوكل المونيكة'], ['La coucher avec sa couverture', 'ننعس المونيكة ونغطيها'], ['Ranger son sac au porte-manteau', 'نعلق الشكارة ديالي'],
  ["S'asseoir à sa place", 'نجلس فبلاصتي'], ['Ranger le dessin', 'نرتب الرسم ديالي'], ['Sortir le cahier', 'نخرج الدفتر'],
  ['Prendre le tee-shirt', 'ناخد التيشورت'], ['Passer la tête', 'ندخل راسي'], ['Passer un bras', 'ندخل يد وحدة'],
  ["Passer l'autre bras", 'ندخل اليد الأخرى'], ['Tirer en bas', 'نجبد التيشورت للتحت'], ['Prendre la languette', 'نشد لسان الصباط'],
  ['Tirer le scratch', 'نجبد السكراتش'], ['Appuyer pour fermer', 'نورك باش نسد'], ["S'asseoir", 'نجلس'],
  ['Ouvrir la chaussure', 'نحل الصباط'], ['Mettre le pied', 'ندخل رجلي'], ['Fermer le scratch', 'نسد السكراتش'],
  ['Ouvrir l’eau et mouiller mes mains', 'نحل الروبيني ونفزك يديا'], ['Mettre le savon', 'ندير الصابون فيدي'], ['Frotter les paumes ensemble', 'نحك يدي مع يدي'],
  ['Frotter le dos des mains et entre les doigts', 'نحك بين الصباع والفوق د يدي'], ['Bien sécher mes mains avec la serviette', 'ننشف يديا بالفوطة'], ['Mouiller mes mains ou mon gant à l’eau tiède', 'نفزك يديا ولا الفوطة بما دافي'],
  ['Fermer les yeux et laver le coin des yeux', 'نسد عينيا ونمسحهم بشوية'], ['Laver le front, les joues et le menton', 'نغسل جبهتي وحناكي ودقني'], ['Nettoyer autour de la bouche et du nez', 'نغسل داير بفمي ونيفي'],
  ['Tamponner mon visage avec la serviette', 'ننشف وجهي بالفوطة بشوية'], ['Sauter dans les cerceaux', 'ننقز فالدواور'], ['Ramper sous le tunnel', 'نحبي تحت النفق'],
  ['Lancer la balle dans le panier', 'نرمي الكرة فالسلة'], ['Mettre le cahier', 'ندير الدفتر'], ['Mettre la trousse', 'ندير الطروس'],
  ['Mettre le goûter', 'ندير الڭوتي'], ['Fermer le cartable', 'نسد المحفظة'],
  // Lot AK : nom de groupe et fins de jeu, faits seulement avec des mots d'Aziz déjà enregistrés (avant : arabe classique dit par le téléphone).
  ['Cuisine et vaisselle', 'كوزينة'], ['Le pied', 'رجل'], ['Un rond', 'دوّارة'],
  ['Bravo, un jeton !', 'برافو، نجمة!'], ['Le repas est fini.', 'تم! كلشي سالا'], ['Dix passes, bravo !', 'برافو، عشرة!'],
  ['Bravo, le collier est fini !', 'برافو، سالينا!'], ['Le regroupement est fini.', 'تم! كلشي سالا'], ['Bravo, beau tracé !', 'برافو، زوين!'],
  ['Son', 'الصوت'], ['Le son', 'الصوت'], // Lot AL (A19-35) : la colonne « Son » du bilan devenait « ديالو » (à lui)
  ['Bravo, cinq échanges !', 'برافو، خمسة!'], ['Gagné !', 'برافو، سالينا!'], ['Bravo, compte à rebours terminé !', 'برافو، سالينا!'],
];

// Même phrase, quelle que soit l'apostrophe, l'espace ou la majuscule (« l’eau » = « l'eau »).
export const cleDarija = (text) => String(text === undefined || text === null ? '' : text).replace(/[’‘]/g, "'").replace(/[\u00a0\u202f\s]+/g, ' ').trim().toLowerCase();
const TABLE = new Map(DARIJA.map(([fr, dr]) => [cleDarija(fr), dr]));

// Phrase darija d'une phrase française, ou null.
export const phraseDarija = (fr) => TABLE.get(cleDarija(fr)) || null;
