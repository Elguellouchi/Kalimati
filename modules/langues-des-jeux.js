// langues-des-jeux.js — 11.07 (réponse 74) : dire, au moment de choisir la langue, dans quelles langues les jeux sont complets.
// Les consignes des jeux n'existent qu'en français, darija et arabe (ex-i18n.js). Ailleurs, une partie reste en français.
// Dépendances : aucune.
// API exportée : JEUX_COMPLETS, noteDesJeux, jeuxEnPartie.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-reponses-p.mjs.
export const JEUX_COMPLETS = ['fr', 'dr', 'ar'];

// La phrase entière, dans la langue affichée. Darija et arabe : la phrase française est traduite par l'écran (textes-ar-5.js).
// L'amazigh n'est pas inventé ici : il garde le français, comme les autres textes pour l'adulte.
const NOTE = {
  fr: 'Les jeux sont complets en français, en darija et en arabe. Dans les autres langues, une partie des jeux est encore en français.',
  en: 'The games are complete in French, Darija and Arabic. In the other languages, part of the games is still in French.',
  es: 'Los juegos están completos en francés, dariya y árabe. En los demás idiomas, una parte de los juegos sigue en francés.',
  de: 'Die Spiele sind auf Französisch, Darija und Arabisch vollständig. In den anderen Sprachen ist ein Teil der Spiele noch auf Französisch.',
  it: 'I giochi sono completi in francese, darija e arabo. Nelle altre lingue, una parte dei giochi è ancora in francese.',
  pt: 'Os jogos estão completos em francês, darija e árabe. Nas outras línguas, uma parte dos jogos ainda está em francês.',
  nl: 'De spelletjes zijn volledig in het Frans, Darija en Arabisch. In de andere talen is een deel van de spelletjes nog in het Frans.',
  tr: 'Oyunlar Fransızca, Darija ve Arapça olarak eksiksizdir. Diğer dillerde oyunların bir kısmı hâlâ Fransızcadır.',
  zh: '游戏在法语、达里贾语和阿拉伯语中是完整的。在其他语言中，部分游戏仍为法语。',
};
// Une ligne courte sous le nom de la langue, écrite dans cette langue : la personne qui la choisit peut la lire.
const EN_PARTIE = {
  en: 'Games: partly in French', es: 'Juegos: en parte en francés', de: 'Spiele: teilweise auf Französisch', it: 'Giochi: in parte in francese',
  pt: 'Jogos: em parte em francês', nl: 'Spelletjes: deels in het Frans', tr: 'Oyunlar: kısmen Fransızca', zh: '游戏：部分为法语',
};
export const noteDesJeux = (lang = 'fr') => NOTE[lang] || NOTE.fr;
export const jeuxEnPartie = (code) => EN_PARTIE[code] || '';
