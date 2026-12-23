// section-i18n-emotions.js — Lot AL (A15-10, A15-55, A15-58, A15-59) : émotions, moyens de se calmer et coin calme
// en anglais, espagnol, allemand, italien, portugais, néerlandais, turc et chinois.
// Avant : le coin calme et « Je me sens » restaient en français dans ces langues, lus par une voix étrangère.
// L'amazigh n'est pas inventé ici : il reste en français, dit par la voix française. Darija : phrases enregistrées des écrans.
// Dépendances : languages.js, section-i18n.js, morphology.js, texte-dit.js.
// API exportée : motEmotion, motVisage, carteVisage, darijaDuVisage, phraseEmotion, moyenDeCalme, texteCalme, traduitIci, LANGUES_TRADUITES, TEXTES_CALME, MOYENS_DE_CALME.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a15.mjs, tools/test-reponses-p.mjs.
import { cardWord, formatDarijaText, getDarijaScript, hasWord } from './languages.js';
import { emotionLabel } from './section-i18n.js';
import { childGenderKnown, getChildGender } from './morphology.js';
import { noter } from './texte-dit.js';

export const LANGUES_TRADUITES = ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh'];
export const traduitIci = (lang) => LANGUES_TRADUITES.includes(lang);
const garcon = () => getChildGender() === 'boy';
// [garçon, fille] quand le mot s'accorde ; un seul texte sinon.
const accorder = (texte) => (Array.isArray(texte) ? texte[garcon() ? 0 : 1] : texte);

// ---------- Le mot d'une émotion ----------
// Le mot est celui de la carte de Parler : il est traduit et s'accorde déjà avec l'enfant (locales/<langue>.json).
const CARTES = {
  content: ['c-emotions-content', 'Content'], triste: ['c-emotions-triste', 'Triste'], colere: ['c-emotions-en-colere', 'En colère'],
  peur: ['c-emotions-peur', 'Peur'], fatigue: ['c-emotions-fatigue', 'Fatigué'], calme: ['c-besoins-calme', 'Calme'], fier: ['c-emotions-fier', 'Fier'],
};
export function motEmotion(emotion, lang) {
  const carte = CARTES[emotion.id];
  if (lang === 'dr' || !carte) return emotionLabel(emotion, lang);
  const mot = { id: carte[0], fr: carte[1], gram: 'adj' };
  return noter(cardWord(mot, lang), lang, { traduit: hasWord(mot, lang) });
}

// ---------- Les quatre visages de la page Émotions ----------
// 11.07 (réponse 9) : « En colère » = مقلق et « Calme » = هادي, le même mot écrit et dit. [lettres arabes, lettres latines],
// au masculin puis au féminin : l'accord ne suit l'enfant que si le parent a répondu « fille » (sinon les mots d'Aziz, comme avant).
const VISAGES_DR = {
  content: [['فرحان', 'Ferhan'], ['فرحانة', 'Ferhana']],
  triste: [['حزين', 'Hazine'], ['حزينة', 'Hazina']],
  colere: [['مقلق', 'Mqele9'], ['مقلقة', 'Mqel9a']],
  calme: [['هادي', 'Hadi'], ['هادية', 'Hadya']],
};
// Rend { ar, dr } : le mot darija d'un visage. aSaVoix (speech.js) : sans son enregistré au féminin (« هادية »), le mot reste celui qui en a un.
function darijaVisage(id, aSaVoix) {
  const [masculin, feminin] = VISAGES_DR[id];
  const [ar, dr] = childGenderKnown() && !garcon() && aSaVoix(feminin[0]) ? feminin : masculin;
  return { ar, dr };
}
export const carteVisage = (id) => ({ id: CARTES[id][0], fr: CARTES[id][1], gram: 'adj' });
export const motVisage = (id, lang, aSaVoix = () => true) => (lang === 'dr' ? formatDarijaText(darijaVisage(id, aSaVoix)) : motEmotion({ id, fr: CARTES[id][1] }, lang));
// Le mot darija en lettres arabes, montré en petit sous le mot des autres langues.
export const darijaDuVisage = (id, aSaVoix = () => true) => darijaVisage(id, aSaVoix).ar;

// ---------- « Je suis un peu triste » ----------
// Pour chaque langue : la phrase simple, puis un peu / assez / très.
const PEUR = {
  en: ['I’m scared', 'I’m a little scared', 'I’m quite scared', 'I’m very scared'],
  es: ['Tengo miedo', 'Tengo un poco de miedo', 'Tengo bastante miedo', 'Tengo mucho miedo'],
  de: ['Ich habe Angst', 'Ich habe ein bisschen Angst', 'Ich habe ziemlich viel Angst', 'Ich habe große Angst'],
  it: ['Ho paura', 'Ho un po’ di paura', 'Ho abbastanza paura', 'Ho molta paura'],
  pt: ['Tenho medo', 'Tenho um pouco de medo', 'Tenho bastante medo', 'Tenho muito medo'],
  nl: ['Ik ben bang', 'Ik ben een beetje bang', 'Ik ben best bang', 'Ik ben heel bang'],
  tr: ['Korkuyorum', 'Biraz korkuyorum', 'Oldukça korkuyorum', 'Çok korkuyorum'],
  zh: ['我害怕', '我有点害怕', '我比较害怕', '我非常害怕'],
};
const JE_SUIS = {
  ar: ['أنا {x}', 'أنا {x} قليلا', 'أنا {x} إلى حد ما', 'أنا {x} جدا'],
  en: ['I’m {x}', 'I’m a little {x}', 'I’m quite {x}', 'I’m very {x}'],
  es: ['Estoy {x}', 'Estoy un poco {x}', 'Estoy bastante {x}', 'Estoy muy {x}'],
  de: ['Ich bin {x}', 'Ich bin ein bisschen {x}', 'Ich bin ziemlich {x}', 'Ich bin sehr {x}'],
  it: ['Sono {x}', 'Sono un po’ {x}', 'Sono abbastanza {x}', 'Sono molto {x}'],
  pt: ['Estou {x}', 'Estou um pouco {x}', 'Estou bastante {x}', 'Estou muito {x}'],
  nl: ['Ik ben {x}', 'Ik ben een beetje {x}', 'Ik ben best {x}', 'Ik ben heel {x}'],
  tr: ['{X}', 'Biraz {x}', 'Oldukça {x}', 'Çok {x}'],
  zh: ['我{x}', '我有点{x}', '我比较{x}', '我非常{x}'],
};
const ADJECTIFS = {
  ar: { content: ['سعيد', 'سعيدة'], triste: ['حزين', 'حزينة'], colere: ['غاضب', 'غاضبة'], peur: ['خائف', 'خائفة'], fatigue: ['متعب', 'متعبة'] },
  en: { content: 'happy', triste: 'sad', colere: 'angry', fatigue: 'tired' },
  es: { content: ['contento', 'contenta'], triste: 'triste', colere: ['enfadado', 'enfadada'], fatigue: ['cansado', 'cansada'] },
  de: { content: 'fröhlich', triste: 'traurig', colere: 'wütend', fatigue: 'müde' },
  it: { content: ['contento', 'contenta'], triste: 'triste', colere: ['arrabbiato', 'arrabbiata'], fatigue: ['stanco', 'stanca'] },
  pt: { content: 'contente', triste: 'triste', colere: ['zangado', 'zangada'], fatigue: ['cansado', 'cansada'] },
  nl: { content: 'blij', triste: 'verdrietig', colere: 'boos', fatigue: 'moe' },
  tr: { content: 'mutluyum', triste: 'üzgünüm', colere: 'kızgınım', fatigue: 'yorgunum' },
  zh: { content: '开心', triste: '难过', colere: '生气', fatigue: '累' },
};
const RANGS = { peu: 1, moyen: 2, beaucoup: 3 };
// Phrase à la première personne, ou null si la langue ou l'émotion n'est pas traduite ici.
export function phraseEmotion(id, intensity, lang) {
  if (!JE_SUIS[lang]) return null;
  const rang = RANGS[intensity] || 0;
  if (id === 'peur' && PEUR[lang]) return PEUR[lang][rang];
  const mot = accorder(ADJECTIFS[lang][id]);
  if (!mot) return null;
  return JE_SUIS[lang][rang].replace('{x}', mot).replace('{X}', mot.charAt(0).toLocaleUpperCase(lang) + mot.slice(1));
}

// ---------- Les six moyens de se calmer (coping-choices.js), par leur texte français ----------
export const MOYENS_DE_CALME = [
  ['Respirer doucement (3 fois)', 'Breathe slowly (3 times)', 'Respirar despacio (3 veces)', 'Langsam atmen (3 Mal)', 'Respirare piano (3 volte)', 'Respirar devagar (3 vezes)', 'Rustig ademen (3 keer)', 'Yavaşça nefes almak (3 kez)', '慢慢呼吸（3次）'],
  ['Mettre mon casque anti-bruit', 'Put on my ear defenders', 'Ponerme mis cascos antirruido', 'Meinen Gehörschutz aufsetzen', 'Mettere le mie cuffie antirumore', 'Pôr os meus auscultadores antirruído', 'Mijn koptelefoon tegen lawaai opzetten', 'Gürültü önleyici kulaklığımı takmak', '戴上我的隔音耳罩'],
  ['Serrer ma peluche / un câlin', 'Hug my soft toy / have a cuddle', 'Abrazar mi peluche / un abrazo', 'Mein Kuscheltier drücken / eine Umarmung', 'Stringere il mio peluche / un abbraccio', 'Abraçar o meu peluche / um abraço', 'Mijn knuffelbeest vasthouden / een knuffel', 'Peluş oyuncağıma sarılmak / kucaklaşmak', '抱抱我的毛绒玩具 / 抱一抱'],
  ['Compter jusqu’à 10', 'Count to 10', 'Contar hasta 10', 'Bis 10 zählen', 'Contare fino a 10', 'Contar até 10', 'Tot 10 tellen', '10’a kadar saymak', '数到10'],
  ['Boire une gorgée d’eau', 'Drink a sip of water', 'Beber un sorbo de agua', 'Einen Schluck Wasser trinken', 'Bere un sorso d’acqua', 'Beber um gole de água', 'Een slokje water drinken', 'Bir yudum su içmek', '喝一小口水'],
  ['Écouter une chanson douce', 'Listen to a soft song', 'Escuchar una canción suave', 'Ein ruhiges Lied hören', 'Ascoltare una canzone dolce', 'Ouvir uma canção suave', 'Naar een rustig liedje luisteren', 'Yumuşak bir şarkı dinlemek', '听一首轻柔的歌'],
];

// ---------- Le coin calme (calm.js), par son texte français. [garçon, fille] quand le mot s'accorde. ----------
export const TEXTES_CALME = [
  ['Mon coin calme', 'My calm corner', 'Mi rincón de calma', 'Meine Ruheecke', 'Il mio angolo della calma', 'O meu cantinho da calma', 'Mijn rustige hoekje', 'Sakin köşem', '我的安静角'],
  ['Respirer (autant qu’il faut)', 'Breathe (as long as you need)', 'Respirar (todo lo que haga falta)', 'Atmen (so lange du brauchst)', 'Respirare (quanto serve)', 'Respirar (o tempo que for preciso)', 'Ademen (zo lang als nodig)', 'Nefes almak (istediğin kadar)', '呼吸（想多久就多久）'],
  ['Je respire', 'I breathe', 'Respiro', 'Ich atme', 'Respiro', 'Eu respiro', 'Ik adem', 'Nefes alıyorum', '我呼吸'],
  ['{n} secondes', '{n} seconds', '{n} segundos', '{n} Sekunden', '{n} secondi', '{n} segundos', '{n} seconden', '{n} saniye', '{n}秒'],
  ['Tu peux rester ici aussi longtemps que tu veux. Rien ne presse.', 'You can stay here as long as you like. There is no rush.', 'Puedes quedarte aquí todo el tiempo que quieras. No hay prisa.', 'Du kannst hier bleiben, so lange du willst. Es eilt nicht.', 'Puoi restare qui quanto vuoi. Non c’è fretta.', 'Podes ficar aqui o tempo que quiseres. Não há pressa.', 'Je mag hier blijven zo lang je wilt. Er is geen haast.', 'Burada istediğin kadar kalabilirsin. Acele yok.', '你想在这里待多久都可以，不用着急。'],
  ['Commencer', 'Start', 'Empezar', 'Anfangen', 'Iniziare', 'Começar', 'Beginnen', 'Başla', '开始'],
  ['Je suis calme', 'I am calm', ['Estoy tranquilo', 'Estoy tranquila'], 'Ich bin ruhig', ['Sono calmo', 'Sono calma'], ['Estou calmo', 'Estou calma'], 'Ik ben rustig', 'Sakinim', '我平静了'],
  ['Compter', 'Count', 'Contar', 'Zählen', 'Contare', 'Contar', 'Tellen', 'Saymak', '数数'],
  ['Bulles', 'Bubbles', 'Burbujas', 'Seifenblasen', 'Bolle', 'Bolhas', 'Bellen', 'Baloncuklar', '泡泡'],
  ['Demander une pause', 'Ask for a break', 'Pedir una pausa', 'Um eine Pause bitten', 'Chiedere una pausa', 'Pedir uma pausa', 'Om een pauze vragen', 'Mola istemek', '想要休息'],
  ['Je sens la fleur', 'I smell the flower', 'Huelo la flor', 'Ich rieche an der Blume', 'Annuso il fiore', 'Cheiro a flor', 'Ik ruik aan de bloem', 'Çiçeği kokluyorum', '我闻花香'],
  ['Je souffle doucement', 'I blow gently', 'Soplo despacio', 'Ich puste sanft', 'Soffio piano', 'Sopro devagarinho', 'Ik blaas zachtjes', 'Yavaşça üflüyorum', '我轻轻吹气'],
  ['J’inspire', 'I breathe in', 'Tomo aire', 'Ich atme ein', 'Inspiro', 'Inspiro', 'Ik adem in', 'Nefes alıyorum', '我吸气'],
  ['Je souffle la bulle', 'I blow the bubble', 'Soplo la burbuja', 'Ich puste die Seifenblase', 'Soffio la bolla', 'Sopro a bolha', 'Ik blaas de bel', 'Baloncuğu üflüyorum', '我吹泡泡'],
  ['Je gonfle le ballon', 'I blow up the balloon', 'Inflo el globo', 'Ich puste den Ballon auf', 'Gonfio il palloncino', 'Encho o balão', 'Ik blaas de ballon op', 'Balonu şişiriyorum', '我吹气球'],
  ['Je souffle la bougie', 'I blow out the candle', 'Soplo la vela', 'Ich puste die Kerze aus', 'Soffio sulla candela', 'Sopro a vela', 'Ik blaas het kaarsje uit', 'Mumu üflüyorum', '我吹蜡烛'],
  ['Je souffle comme le vent', 'I blow like the wind', 'Soplo como el viento', 'Ich puste wie der Wind', 'Soffio come il vento', 'Sopro como o vento', 'Ik blaas als de wind', 'Rüzgâr gibi üflüyorum', '我像风一样吹气'],
  ['Compter avec moi (sans fin)', 'Count with me (no end)', 'Contar conmigo (sin fin)', 'Mit mir zählen (ohne Ende)', 'Contare con me (senza fine)', 'Contar comigo (sem fim)', 'Met mij tellen (zonder einde)', 'Benimle say (sonu yok)', '和我一起数（没有尽头）'],
  ['Touche, je compte avec toi', 'Touch, I count with you', 'Toca, yo cuento contigo', 'Tippe, ich zähle mit dir', 'Tocca, conto con te', 'Toca, eu conto contigo', 'Tik, ik tel met je mee', 'Dokun, seninle sayıyorum', '点一点，我和你一起数'],
  ['J’ai compté jusqu’à {n}', 'I counted to {n}', 'He contado hasta {n}', 'Ich habe bis {n} gezählt', 'Ho contato fino a {n}', 'Contei até {n}', 'Ik heb tot {n} geteld', 'Saydığım sayı: {n}', '我数到了{n}'],
  ['Touche les {x}, une par une, doucement.', 'Touch the {x}, one by one, gently.', 'Toca despacio, uno a uno: {x}.', 'Tippe sanft an, eins nach dem anderen: {x}.', 'Tocca piano, uno alla volta: {x}.', 'Toca devagar, um de cada vez: {x}.', 'Tik zachtjes aan, één voor één: {x}.', 'Yavaşça, tek tek dokun: {x}.', '慢慢地，一个一个点：{x}。'],
  ['étoiles', 'stars', 'estrellas', 'Sterne', 'stelle', 'estrelas', 'sterren', 'yıldızlar', '星星'],
  ['bulles', 'bubbles', 'burbujas', 'Seifenblasen', 'bolle', 'bolhas', 'bellen', 'baloncuklar', '泡泡'],
  ['poissons', 'fish', 'peces', 'Fische', 'pesci', 'peixes', 'vissen', 'balıklar', '小鱼'],
  ['fleurs', 'flowers', 'flores', 'Blumen', 'fiori', 'flores', 'bloemen', 'çiçekler', '花'],
  ['cœurs', 'hearts', 'corazones', 'Herzen', 'cuori', 'corações', 'harten', 'kalpler', '爱心'],
  ['ballons', 'balloons', 'globos', 'Ballons', 'palloncini', 'balões', 'ballonnen', 'balonlar', '气球'],
  ['coccinelles', 'ladybirds', 'mariquitas', 'Marienkäfer', 'coccinelle', 'joaninhas', 'lieveheersbeestjes', 'uğur böcekleri', '瓢虫'],
  ['papillons', 'butterflies', 'mariposas', 'Schmetterlinge', 'farfalle', 'borboletas', 'vlinders', 'kelebekler', '蝴蝶'],
  ['fraises', 'strawberries', 'fresas', 'Erdbeeren', 'fragole', 'morangos', 'aardbeien', 'çilekler', '草莓'],
  ['lunes', 'moons', 'lunas', 'Monde', 'lune', 'luas', 'manen', 'aylar', '月亮'],
  ['Bulles à éclater', 'Bubbles to pop', 'Burbujas para explotar', 'Seifenblasen zum Platzen', 'Bolle da scoppiare', 'Bolhas para rebentar', 'Bellen om te laten knappen', 'Patlatılacak baloncuklar', '戳泡泡'],
  ['Éclate les bulles doucement', 'Pop the bubbles gently', 'Explota las burbujas despacio', 'Lass die Seifenblasen sanft platzen', 'Scoppia le bolle piano', 'Rebenta as bolhas devagar', 'Laat de bellen zachtjes knappen', 'Baloncukları yavaşça patlat', '轻轻地戳破泡泡'],
  ['{n} bulles éclatées', 'Bubbles popped: {n}', 'Burbujas explotadas: {n}', 'Geplatzte Seifenblasen: {n}', 'Bolle scoppiate: {n}', 'Bolhas rebentadas: {n}', 'Geknapte bellen: {n}', 'Patlayan baloncuklar: {n}', '戳破的泡泡：{n}'],
  ['Bravo, continue doucement', 'Well done, keep going gently', 'Muy bien, sigue despacio', 'Super, mach ruhig weiter', ['Bravo, continua piano', 'Brava, continua piano'], 'Muito bem, continua devagar', 'Goed zo, ga rustig verder', 'Aferin, yavaşça devam et', '真棒，慢慢继续'],
  ['Encore des bulles', 'More bubbles', 'Más burbujas', 'Mehr Seifenblasen', 'Altre bolle', 'Mais bolhas', 'Meer bellen', 'Daha çok baloncuk', '还要泡泡'],
  ['Je veux une pause', 'I want a break', 'Quiero una pausa', 'Ich möchte eine Pause', 'Voglio una pausa', 'Quero uma pausa', 'Ik wil een pauze', 'Mola istiyorum', '我想休息'],
  ['Je veux un câlin', 'I want a hug', 'Quiero un abrazo', 'Ich möchte eine Umarmung', 'Voglio un abbraccio', 'Quero um abraço', 'Ik wil een knuffel', 'Sarılmak istiyorum', '我想要抱抱'],
  ['Je veux mon casque', 'I want my headphones', 'Quiero mis cascos', 'Ich möchte meine Kopfhörer', 'Voglio le mie cuffie', 'Quero os meus auscultadores', 'Ik wil mijn koptelefoon', 'Kulaklığımı istiyorum', '我想要我的耳机'],
  ['Je veux de l’eau', 'I want some water', 'Quiero agua', 'Ich möchte Wasser', 'Voglio dell’acqua', 'Quero água', 'Ik wil water', 'Su istiyorum', '我想喝水'],
  ['Bravo, je suis calme', 'Well done, I am calm', ['Muy bien, estoy tranquilo', 'Muy bien, estoy tranquila'], 'Super, ich bin ruhig', ['Bravo, sono calmo', 'Brava, sono calma'], ['Muito bem, estou calmo', 'Muito bem, estou calma'], 'Goed zo, ik ben rustig', 'Aferin, sakinim', '真棒，我平静了'],
  ['Je me calme. On respire ensemble.', 'I calm down. We breathe together.', 'Me calmo. Respiramos juntos.', 'Ich werde ruhig. Wir atmen zusammen.', 'Mi calmo. Respiriamo insieme.', 'Acalmo-me. Respiramos juntos.', 'Ik word rustig. We ademen samen.', 'Sakinleşiyorum. Birlikte nefes alıyoruz.', '我安静下来。我们一起呼吸。'],
  ['Volume des sons', 'Sound volume', 'Volumen de los sonidos', 'Lautstärke', 'Volume dei suoni', 'Volume dos sons', 'Geluidsvolume', 'Ses düzeyi', '音量'],
];

const parFrancais = (lignes) => new Map(lignes.map(([fr, ...autres]) => [fr, autres]));
const CALME = parFrancais(TEXTES_CALME);
const MOYENS = parFrancais(MOYENS_DE_CALME);
// 11.07 (réponse 9) : « calme » = هادي. « Je suis calme » s'écrivait « هادئ » (arabe classique), et « Bravo, je suis calme 🌈 » « برافو، أنا 🌈 نتهدّن ».
const CALME_DR = { 'Je suis calme': ['أنا هادي', 'أنا هادية'], 'Bravo, je suis calme': ['برافو، أنا هادي', 'برافو، أنا هادية'] };
const lire = (table, fr, lang) => accorder(lang === 'dr' && getDarijaScript() !== 'latin' ? CALME_DR[fr] : table.get(fr)?.[LANGUES_TRADUITES.indexOf(lang)]) || fr;

// Le texte dans la langue de l'enfant ; en français si elle n'est pas traduite ici (darija et arabe : ecran-arabe.js, sauf CALME_DR).
export const moyenDeCalme = (fr, lang) => lire(MOYENS, fr, lang);
// Le dessin écrit devant ou derrière (« 😌 Je suis calme ») ne change pas la phrase cherchée.
export const texteCalme = (fr, lang, vars = {}) => fr.replace(/^([^\p{L}{]*)(.*?)([^\p{L}\p{P}]*)$/u, (tout, avant, mots, apres) => avant + lire(CALME, mots, lang) + apres).replace(/\{(\w+)\}/g, (trou, nom) => (vars[nom] === undefined ? trou : String(vars[nom])));
