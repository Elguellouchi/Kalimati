// parler-textes.js — Lot AL (A08-53) : petits textes de l'accueil et de Parler vus par l'enfant, dans les 8 autres
// langues du monde. Avant, ils restaient en français. Le français sert aussi à la darija et à l'arabe : ecran-arabe.js
// le met en arabe à l'affichage, comme avant. En amazigh, le français reste (aucune traduction sans relecteur natif).
// Dépendances : aucune.
// API exportée : TEXTES_PARLER, texteParler.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a08.mjs.
export const TEXTES_PARLER = {
  taPhrase: { fr: 'TA PHRASE', en: 'YOUR SENTENCE', es: 'TU FRASE', de: 'DEIN SATZ', it: 'LA TUA FRASE', pt: 'A TUA FRASE', nl: 'JOUW ZIN', tr: 'CÜMLEN', zh: '你的句子' },
  direPhrase: { fr: 'Dire la phrase', en: 'Say the sentence', es: 'Decir la frase', de: 'Satz sagen', it: 'Dire la frase', pt: 'Dizer a frase', nl: 'Zin zeggen', tr: 'Cümleyi söyle', zh: '说出句子' },
  effacer: { fr: 'Effacer', en: 'Clear', es: 'Borrar', de: 'Löschen', it: 'Cancella', pt: 'Apagar', nl: 'Wissen', tr: 'Sil', zh: '清除', ar: 'مسح', dr: 'مسح' },
  // Lot AL (C02-18) : ces deux textes étaient écrits en français dans les feuilles de style, sans traduction possible.
  // L'arabe est écrit ici : ecran-arabe.js ne lit pas les attributs data-… qui les portent.
  invite: { fr: 'Touchez une image pour commencer', en: 'Touch a picture to start', es: 'Toca una imagen para empezar', de: 'Tippe auf ein Bild, um anzufangen', it: 'Tocca un’immagine per iniziare', pt: 'Toca numa imagem para começar', nl: 'Tik op een afbeelding om te beginnen', tr: 'Başlamak için bir resme dokun', zh: '点一下图片开始', ar: 'نلمس صورة للبدء', dr: 'نلمسو تصويرة باش نبداو' },
  suggestions: { fr: 'SUGGESTIONS', en: 'SUGGESTIONS', es: 'SUGERENCIAS', de: 'VORSCHLÄGE', it: 'SUGGERIMENTI', pt: 'SUGESTÕES', nl: 'SUGGESTIES', tr: 'ÖNERİLER', zh: '建议', ar: 'اقتراحات', dr: 'اقتراحات' },
  maintenant: { fr: 'Maintenant : {etape}', en: 'Now: {etape}', es: 'Ahora: {etape}', de: 'Jetzt: {etape}', it: 'Adesso: {etape}', pt: 'Agora: {etape}', nl: 'Nu: {etape}', tr: 'Şimdi: {etape}', zh: '现在：{etape}' },
  uneEtape: { fr: '{n} étape', en: '{n} step', es: '{n} paso', de: '{n} Schritt', it: '{n} passo', pt: '{n} passo', nl: '{n} stap', tr: '{n} adım', zh: '{n} 步' },
  desEtapes: { fr: '{n} étapes', en: '{n} steps', es: '{n} pasos', de: '{n} Schritte', it: '{n} passi', pt: '{n} passos', nl: '{n} stappen', tr: '{n} adım', zh: '{n} 步' },
  uneEtapePuis: { fr: '{n} étape · puis {etape}', en: '{n} step · then {etape}', es: '{n} paso · luego {etape}', de: '{n} Schritt · dann {etape}', it: '{n} passo · poi {etape}', pt: '{n} passo · depois {etape}', nl: '{n} stap · daarna {etape}', tr: '{n} adım · sonra {etape}', zh: '{n} 步 · 然后 {etape}' },
  desEtapesPuis: { fr: '{n} étapes · puis {etape}', en: '{n} steps · then {etape}', es: '{n} pasos · luego {etape}', de: '{n} Schritte · dann {etape}', it: '{n} passi · poi {etape}', pt: '{n} passos · depois {etape}', nl: '{n} stappen · daarna {etape}', tr: '{n} adım · sonra {etape}', zh: '{n} 步 · 然后 {etape}' },
  avecAdulte: { fr: 'Avec un adulte', en: 'With an adult', es: 'Con un adulto', de: 'Mit einem Erwachsenen', it: 'Con un adulto', pt: 'Com um adulto', nl: 'Met een volwassene', tr: 'Bir yetişkinle', zh: '和大人一起' },
  modeEtude: { fr: 'Mode étude — jeux guidés seulement', en: 'Study mode — guided games only', es: 'Modo estudio — solo juegos guiados', de: 'Lernmodus — nur begleitete Spiele', it: 'Modalità studio — solo giochi guidati', pt: 'Modo de estudo — só jogos guiados', nl: 'Studiemodus — alleen begeleide spellen', tr: 'Çalışma modu — yalnızca rehberli oyunlar', zh: '学习模式 — 只有引导游戏' },
  version: { fr: 'Kalimati {v} · tout reste dans ce téléphone', en: 'Kalimati {v} · everything stays on this phone', es: 'Kalimati {v} · todo se queda en este teléfono', de: 'Kalimati {v} · alles bleibt auf diesem Telefon', it: 'Kalimati {v} · tutto resta su questo telefono', pt: 'Kalimati {v} · tudo fica neste telemóvel', nl: 'Kalimati {v} · alles blijft op deze telefoon', tr: 'Kalimati {v} · her şey bu telefonda kalır', zh: 'Kalimati {v} · 一切都留在这部手机里' },
  videTitre: { fr: 'Pas encore d’images ici', en: 'No pictures here yet', es: 'Todavía no hay imágenes aquí', de: 'Hier sind noch keine Bilder', it: 'Qui non ci sono ancora immagini', pt: 'Ainda não há imagens aqui', nl: 'Hier zijn nog geen afbeeldingen', tr: 'Burada henüz resim yok', zh: '这里还没有图片' },
  videAide: { fr: 'Un adulte peut ajouter des cartes depuis le mode parent, ou en recevoir d’une autre famille.', en: 'An adult can add cards from parent mode, or receive some from another family.', es: 'Un adulto puede añadir tarjetas desde el modo padres, o recibirlas de otra familia.', de: 'Ein Erwachsener kann im Elternmodus Karten hinzufügen oder welche von einer anderen Familie bekommen.', it: 'Un adulto può aggiungere carte dalla modalità genitori, o riceverne da un’altra famiglia.', pt: 'Um adulto pode acrescentar cartões no modo dos pais, ou recebê-los de outra família.', nl: 'Een volwassene kan kaarten toevoegen in de oudermodus, of ze van een ander gezin krijgen.', tr: 'Bir yetişkin ebeveyn modundan kart ekleyebilir veya başka bir aileden alabilir.', zh: '大人可以在家长模式里添加卡片，或从另一个家庭接收卡片。' },
};

export function texteParler(cle, langue, valeurs = {}) {
  const table = TEXTES_PARLER[cle] || {};
  return String(table[langue] || table.fr || '').replace(/\{(\w+)\}/g, (tout, nom) => (valeurs[nom] === undefined ? tout : String(valeurs[nom])));
}
