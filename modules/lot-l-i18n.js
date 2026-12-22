// lot-l-i18n.js — textes du lot L (design « clair et calme ») dans les 11 langues de Kalimati.
// Aucun texte français dans les valeurs des huit langues du monde. Repli : français.
// API exportée : LOT_L_LANGS, LOT_L_TEXT, lotLText.
export const LOT_L_LANGS = ['fr', 'dr', 'ar', 'en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh'];

import { langueEcran } from './section-i18n.js';

export const LOT_L_TEXT = {
  fr: {
    calm: 'Calme', pause: 'Pause', help: 'Aide', pain: 'J’ai mal', drink: 'Boire',
    feelTitle: 'Je me sens', feelSub: 'Touche le visage qui ressemble à ton cœur.',
    joy: 'Content', sad: 'Triste', angry: 'En colère', scared: 'Peur', tired: 'Fatigué',
    moreEmotions: 'Plus d’émotions', little: 'Un peu', medium: 'Moyen', much: 'Beaucoup',
    aboutMe: 'Sur moi', readAloud: 'Lire à voix haute', close: 'Fermer',
    sounds: 'Sons', rain: 'Pluie', sea: 'Mer', silence: 'Silence', lessStuff: 'Moins de choses à l’écran',
    weekTitle: 'Cette semaine', allGoals: 'Tous', ongoingGoals: 'En cours', doneGoals: 'Atteints',
    plus: 'de plus que la semaine dernière', minus: 'de moins que la semaine dernière', same: 'Comme la semaine dernière',
    notEnough: 'La courbe apparaîtra après 7 jours d’utilisation.', already: 'Déjà',
    startNow: 'Commencer maintenant', later: 'Plus tard', fini: 'Fini', dayDone: 'Bravo, ta journée est finie',
  },
  dr: {
    calm: 'هدوء', pause: 'استراحة', help: 'مساعدة', pain: 'كيضرني', drink: 'نشرب',
    feelTitle: 'كيفاش حاس', feelSub: 'قيس على الوجه اللي بحال قلبك.',
    joy: 'فرحان', sad: 'حزين', angry: 'معصب', scared: 'خايف', tired: 'عيان',
    moreEmotions: 'زيادة المشاعر', little: 'شوية', medium: 'متوسط', much: 'بزاف',
    aboutMe: 'عليا', readAloud: 'قرا بصوت عالي', close: 'سد',
    sounds: 'الأصوات', rain: 'الشتا', sea: 'البحر', silence: 'السكات', lessStuff: 'قل شي حاجة فالشاشة',
    weekTitle: 'هاد السيمانة', allGoals: 'كولشي', ongoingGoals: 'جاري', doneGoals: 'تحقق',
    plus: 'زيادة على السيمانة اللي فاتت', minus: 'ناقص على السيمانة اللي فاتت', same: 'بحال السيمانة اللي فاتت',
    notEnough: 'الخط غادي يبان من بعد 7 أيام ديال الاستعمال.', already: 'دابا',
    startNow: 'بدا دابا', later: 'من بعد', fini: 'سالا', dayDone: 'برافو، نهارك سالا',
  },
  ar: {
    calm: 'هدوء', pause: 'استراحة', help: 'مساعدة', pain: 'يوجعني', drink: 'أشرب',
    feelTitle: 'كيف أشعر', feelSub: 'المس الوجه الذي يشبه قلبك.',
    joy: 'سعيد', sad: 'حزين', angry: 'غاضب', scared: 'خائف', tired: 'متعب',
    moreEmotions: 'مزيد من المشاعر', little: 'قليلاً', medium: 'متوسط', much: 'كثيراً',
    aboutMe: 'عني', readAloud: 'اقرأ بصوت عالٍ', close: 'إغلاق',
    sounds: 'الأصوات', rain: 'المطر', sea: 'البحر', silence: 'صمت', lessStuff: 'أشياء أقل على الشاشة',
    weekTitle: 'هذا الأسبوع', allGoals: 'الكل', ongoingGoals: 'جارٍ', doneGoals: 'محقق',
    plus: 'أكثر من الأسبوع الماضي', minus: 'أقل من الأسبوع الماضي', same: 'مثل الأسبوع الماضي',
    notEnough: 'سيظهر المنحنى بعد 7 أيام من الاستخدام.', already: 'حتى الآن',
    startNow: 'ابدأ الآن', later: 'لاحقاً', fini: 'انتهى', dayDone: 'أحسنت، انتهى يومك',
  },
  en: {
    calm: 'Calm', pause: 'Break', help: 'Help', pain: 'It hurts', drink: 'Drink',
    feelTitle: 'How I feel', feelSub: 'Touch the face that looks like your heart.',
    joy: 'Happy', sad: 'Sad', angry: 'Angry', scared: 'Scared', tired: 'Tired',
    moreEmotions: 'More feelings', little: 'A little', medium: 'Medium', much: 'A lot',
    aboutMe: 'About me', readAloud: 'Read aloud', close: 'Close',
    sounds: 'Sounds', rain: 'Rain', sea: 'Sea', silence: 'Quiet', lessStuff: 'Less on the screen',
    weekTitle: 'This week', allGoals: 'All', ongoingGoals: 'In progress', doneGoals: 'Achieved',
    plus: 'more than last week', minus: 'fewer than last week', same: 'Same as last week',
    notEnough: 'The curve will appear after 7 days of use.', already: 'Already',
    startNow: 'Start now', later: 'Later', fini: 'Done', dayDone: 'Well done, your day is over',
  },
  es: {
    calm: 'Calma', pause: 'Pausa', help: 'Ayuda', pain: 'Me duele', drink: 'Beber',
    feelTitle: 'Cómo me siento', feelSub: 'Toca la cara que se parece a tu corazón.',
    joy: 'Contento', sad: 'Tristeza', angry: 'Enfadado', scared: 'Asustado', tired: 'Cansado',
    moreEmotions: 'Más emociones', little: 'Un poco', medium: 'Medio', much: 'Mucho',
    aboutMe: 'Sobre mí', readAloud: 'Leer en voz alta', close: 'Cerrar',
    sounds: 'Sonidos', rain: 'Lluvia', sea: 'Mar', silence: 'Silencio', lessStuff: 'Menos cosas en la pantalla',
    weekTitle: 'Esta semana', allGoals: 'Todos', ongoingGoals: 'En curso', doneGoals: 'Logrados',
    plus: 'más que la semana pasada', minus: 'menos que la semana pasada', same: 'Como la semana pasada',
    notEnough: 'La curva aparecerá después de 7 días de uso.', already: 'Ya',
    startNow: 'Empezar ahora', later: 'Más tarde', fini: 'Terminado', dayDone: 'Bien, tu día ha terminado',
  },
  de: {
    calm: 'Ruhe', pause: 'Auszeit', help: 'Hilfe', pain: 'Es tut weh', drink: 'Trinken',
    feelTitle: 'Wie ich mich fühle', feelSub: 'Berühre das Gesicht, das wie dein Herz aussieht.',
    joy: 'Fröhlich', sad: 'Traurig', angry: 'Wütend', scared: 'Ängstlich', tired: 'Müde',
    moreEmotions: 'Mehr Gefühle', little: 'Ein wenig', medium: 'Mittel', much: 'Sehr',
    aboutMe: 'Über mich', readAloud: 'Laut vorlesen', close: 'Schließen',
    sounds: 'Klänge', rain: 'Regen', sea: 'Meer', silence: 'Stille', lessStuff: 'Weniger auf dem Bildschirm',
    weekTitle: 'Diese Woche', allGoals: 'Alle', ongoingGoals: 'Laufend', doneGoals: 'Erreicht',
    plus: 'mehr als letzte Woche', minus: 'weniger als letzte Woche', same: 'Wie letzte Woche',
    notEnough: 'Die Kurve erscheint nach 7 Tagen Nutzung.', already: 'Schon',
    startNow: 'Jetzt beginnen', later: 'Später', fini: 'Fertig', dayDone: 'Super, dein Tag ist zu Ende',
  },
  it: {
    calm: 'Calma', pause: 'Pausa', help: 'Aiuto', pain: 'Mi fa male', drink: 'Bere',
    feelTitle: 'Come mi sento', feelSub: 'Tocca la faccia che assomiglia al tuo cuore.',
    joy: 'Felice', sad: 'Tristezza', angry: 'Arrabbiato', scared: 'Spaventato', tired: 'Stanco',
    moreEmotions: 'Più emozioni', little: 'Un po’', medium: 'Medio', much: 'Molto',
    aboutMe: 'Su di me', readAloud: 'Leggi ad alta voce', close: 'Chiudi',
    sounds: 'Suoni', rain: 'Pioggia', sea: 'Mare', silence: 'Silenzio', lessStuff: 'Meno cose sullo schermo',
    weekTitle: 'Questa settimana', allGoals: 'Tutti', ongoingGoals: 'In corso', doneGoals: 'Raggiunti',
    plus: 'più della settimana scorsa', minus: 'meno della settimana scorsa', same: 'Come la settimana scorsa',
    notEnough: 'La curva apparirà dopo 7 giorni di uso.', already: 'Già',
    startNow: 'Inizia ora', later: 'Più tardi', fini: 'Finito', dayDone: 'Bravo, la tua giornata è finita',
  },
  pt: {
    calm: 'Calma', pause: 'Pausa', help: 'Ajuda', pain: 'Dói-me', drink: 'Beber',
    feelTitle: 'Como me sinto', feelSub: 'Toca a cara que se parece com o teu coração.',
    joy: 'Contente', sad: 'Tristeza', angry: 'Zangado', scared: 'Assustado', tired: 'Cansado',
    moreEmotions: 'Mais emoções', little: 'Um pouco', medium: 'Médio', much: 'Muito',
    aboutMe: 'Sobre mim', readAloud: 'Ler em voz alta', close: 'Fechar',
    sounds: 'Sons calmos', rain: 'Chuva', sea: 'Mar', silence: 'Silêncio', lessStuff: 'Menos coisas no ecrã',
    weekTitle: 'Esta semana', allGoals: 'Todos', ongoingGoals: 'Em curso', doneGoals: 'Alcançados',
    plus: 'mais do que na semana passada', minus: 'menos do que na semana passada', same: 'Como na semana passada',
    notEnough: 'A curva aparecerá após 7 dias de uso.', already: 'Já',
    startNow: 'Começar agora', later: 'Mais tarde', fini: 'Terminado', dayDone: 'Boa, o teu dia terminou',
  },
  nl: {
    calm: 'Rust', pause: 'Pauze', help: 'Hulp', pain: 'Het doet pijn', drink: 'Drinken',
    feelTitle: 'Hoe ik me voel', feelSub: 'Raak het gezicht aan dat op je hart lijkt.',
    joy: 'Blij', sad: 'Verdrietig', angry: 'Boos', scared: 'Bang', tired: 'Moe',
    moreEmotions: 'Meer gevoelens', little: 'Een beetje', medium: 'Gemiddeld', much: 'Heel veel',
    aboutMe: 'Over mij', readAloud: 'Hardop lezen', close: 'Sluiten',
    sounds: 'Geluiden', rain: 'Regen', sea: 'Zee', silence: 'Stilte', lessStuff: 'Minder op het scherm',
    weekTitle: 'Deze week', allGoals: 'Alle', ongoingGoals: 'Bezig', doneGoals: 'Behaald',
    plus: 'meer dan vorige week', minus: 'minder dan vorige week', same: 'Zoals vorige week',
    notEnough: 'De curve verschijnt na 7 dagen gebruik.', already: 'Al',
    startNow: 'Nu beginnen', later: 'Later', fini: 'Klaar', dayDone: 'Knap, je dag is klaar',
  },
  tr: {
    calm: 'Sakin', pause: 'Mola', help: 'Yardım', pain: 'Canım acıyor', drink: 'İçmek',
    feelTitle: 'Nasıl hissediyorum', feelSub: 'Kalbine benzeyen yüze dokun.',
    joy: 'Mutlu', sad: 'Üzgün', angry: 'Kızgın', scared: 'Korkmuş', tired: 'Yorgun',
    moreEmotions: 'Daha fazla duygu', little: 'Biraz', medium: 'Orta', much: 'Çok',
    aboutMe: 'Hakkımda', readAloud: 'Yüksek sesle oku', close: 'Kapat',
    sounds: 'Sesler', rain: 'Yağmur', sea: 'Deniz', silence: 'Sessizlik', lessStuff: 'Ekranda daha az şey',
    weekTitle: 'Bu hafta', allGoals: 'Tümü', ongoingGoals: 'Sürmekte', doneGoals: 'Başarıldı',
    plus: 'geçen haftadan fazla', minus: 'geçen haftadan az', same: 'Geçen haftayla aynı',
    notEnough: 'Eğri 7 günlük kullanımdan sonra görünecek.', already: 'Şimdiden',
    startNow: 'Şimdi başla', later: 'Sonra', fini: 'Bitti', dayDone: 'Aferin, günün bitti',
  },
  zh: {
    calm: '安静', pause: '休息', help: '帮助', pain: '我疼', drink: '喝水',
    feelTitle: '我的感受', feelSub: '摸一摸和你心里一样的那张脸。',
    joy: '开心', sad: '难过', angry: '生气', scared: '害怕', tired: '累',
    moreEmotions: '更多感受', little: '一点点', medium: '中等', much: '很多',
    aboutMe: '关于我', readAloud: '大声读', close: '关闭',
    sounds: '声音', rain: '雨', sea: '海', silence: '安静', lessStuff: '屏幕上少一些东西',
    weekTitle: '这一周', allGoals: '全部', ongoingGoals: '进行中', doneGoals: '已达成',
    plus: '比上周多', minus: '比上周少', same: '和上周一样',
    notEnough: '使用 7 天后会显示曲线。', already: '已经',
    startNow: '现在开始', later: '稍后', fini: '完成', dayDone: '真棒，你的一天结束了',
  },
};

export function lotLText(key, langue = 'fr') {
  const lang = langueEcran(langue);
  const table = LOT_L_TEXT[lang] || LOT_L_TEXT.fr;
  return table[key] ?? LOT_L_TEXT.fr[key] ?? '';
}

// Lot AG : filet de sécurité de texte-arabe.js (voir section-i18n.js).
export const phrasesTraduites = () => Object.entries(LOT_L_TEXT.fr).filter(([key]) => LOT_L_TEXT.dr[key] && LOT_L_TEXT.ar[key])
  .map(([key, fr]) => [fr, LOT_L_TEXT.dr[key], LOT_L_TEXT.ar[key]]);
