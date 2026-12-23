// attendent-leur-son.mjs — 11.07 : mots relus par Aziz (23/12/2026) dont le son d'Achird n'est pas encore livré. Liste fermée, pour les contrôles seulement.
// Une seule liste pour tous les contrôles : quand un son arrive dans voix/index.json, sa ligne doit partir d'ici (les contrôles le demandent).
// Tant qu'il reste une ligne, cette version ne doit pas être publiée : la voix du téléphone dirait ces mots à la place d'Achird.
// Utilisé par : test-lot-ad, test-lot-ak, test-lot-al-donnees, test-reponses-w.
export const ATTENDENT_LEUR_SON = {
  'w-nature-citronnier': 'شجرة الحامض', 'w-actions-aimer': 'نبغي', 'w-animaux-cheval': 'عود', 'w-actions-nager': 'نعوم', 'w-besoins-pipi': 'پيپي', 'w-actions-lever': 'نهز',
  'w-actions-ranger': 'نجمع', 'w-actions-inviter': 'نعرض', 'w-actions-finir': 'نسالي', 'w-decrire-mechant': 'قبيح', 'w-nature-orage': 'عاصفة', 'w-actions-vider': 'نخوي',
  'w-lieux-stade': 'التيران', 'w-jouer-jeux-video': 'ألعاب الفيديو', 'w-hygiene-shampoing': 'الشامبوان', 'w-ecole-surveillant': 'الحارس العام', 'w-animaux-mouche': 'دبانة',
  'w-manger-avocat': 'أفوكا', 'w-manger-couscous': 'كسكسو', 'c-pack-couscous': 'كسكسو', 'w-hygiene-robinet': 'روبيني', 'w-maison-congelateur': 'كونجيلاتور',
  'w-maison-cuisiniere': 'كويزينيير', 'w-lieux-caserne': 'القشلة', 'w-outils-arrosoir': 'لاروزوار',
};
export const TEXTES_ATTENDUS = [...new Set(Object.values(ATTENDENT_LEUR_SON))];
