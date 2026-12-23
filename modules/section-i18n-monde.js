// section-i18n-monde.js — Lot AL (demande A14-11, A19-43) : consignes d'exercice et de séance dans les 8 langues du monde.
// Avant, « Montre le {letter} » n'existait qu'en français, darija et arabe : l'enfant espagnol lisait et entendait du français.
// Écrit à la main (pas de générateur), phrases courtes, niveau enfant. À RELIRE par une personne qui parle chaque langue.
// Même clé que EX_UI_FR (section-i18n.js) ; une case vide ferait revenir le français : tools/test-lot-al-a19.mjs le vérifie.
// Dépendances : aucune.
// API exportée : exMonde.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a19.mjs.

const ORDRE = ['en', 'es', 'de', 'it', 'pt', 'nl', 'tr', 'zh'];

const TEXTES = {
  exShowLetter: ['Show me {letter}', 'Muestra {letter}', 'Zeig {letter}', 'Mostra {letter}', 'Mostra {letter}', 'Wijs {letter} aan', '{letter} göster', '指一指 {letter}'],
  exAskLetter: ['Ask: “What letter is this?”', 'Pregunte: «¿Qué letra es esta?»', 'Fragen Sie: „Welcher Buchstabe ist das?“', 'Chiedete: «Che lettera è questa?»', 'Pergunte: «Que letra é esta?»', 'Vraag: „Welke letter is dit?”', 'Sorun: «Bu hangi harf?»', '请问孩子：“这是什么字母？”'],
  exLetterSound: ['Which letter makes this sound?', '¿Qué letra hace este sonido?', 'Welcher Buchstabe klingt so?', 'Quale lettera fa questo suono?', 'Que letra faz este som?', 'Welke letter maakt dit geluid?', 'Hangi harf bu sesi çıkarır?', '哪个字母发这个音？'],
  exSlideLetter: ['Slide a consonant onto a vowel: they join and you can read them.', 'Desliza una consonante sobre una vocal: se juntan y se leen.', 'Schieb einen Mitlaut auf einen Selbstlaut: Sie kleben zusammen und man kann sie lesen.', 'Trascina una consonante su una vocale: si uniscono e si leggono.', 'Arrasta uma consoante para uma vogal: juntam-se e leem-se.', 'Schuif een medeklinker op een klinker: ze plakken samen en je kunt ze lezen.', 'Bir ünsüzü bir ünlünün üstüne kaydır: birleşirler ve okunurlar.', '把一个辅音拖到一个元音上：它们连在一起就能读出来。'],
  exQuantity: ['Quantity:', 'Cantidad:', 'Menge:', 'Quantità:', 'Quantidade:', 'Aantal:', 'Miktar:', '数量：'],
  exHowMany: ['How many?', '¿Cuántos hay?', 'Wie viele?', 'Quanti sono?', 'Quantos são?', 'Hoeveel?', 'Kaç tane?', '有几个？'],
  exCloudCount: ['Tap the next cloud each time the child says a number.', 'Toque la nube siguiente con cada número que diga el niño.', 'Tippen Sie bei jeder Zahl, die das Kind sagt, auf die nächste Wolke.', 'Toccate la nuvola seguente a ogni numero detto dal bambino.', 'Toque na nuvem seguinte a cada número dito pela criança.', 'Tik op de volgende wolk bij elk getal dat het kind zegt.', 'Çocuk her sayı söylediğinde sonraki buluta dokunun.', '孩子每说一个数字，就点下一朵云。'],
  exShowName: ['Show me your name', 'Muestra tu nombre', 'Zeig deinen Namen', 'Mostra il tuo nome', 'Mostra o teu nome', 'Wijs je naam aan', 'Adını göster', '指一指你的名字'],
  exYesName: ['Yes, that’s your name!', '¡Sí, es tu nombre!', 'Ja, das ist dein Name!', 'Sì, è il tuo nome!', 'Sim, é o teu nome!', 'Ja, dat is jouw naam!', 'Evet, bu senin adın!', '对，这是你的名字！'],
  exCopyModel: ['Copy it under the model', 'Copia debajo del modelo', 'Schreib es unter die Vorlage', 'Copia sotto il modello', 'Copia por baixo do modelo', 'Schrijf het na onder het voorbeeld', 'Örneğin altına yaz', '照着样子写在下面'],
  exPointLetters: ['The child points to each letter and says it.', 'El niño señala cada letra y la dice.', 'Das Kind zeigt auf jeden Buchstaben und sagt ihn.', 'Il bambino indica ogni lettera e la dice.', 'A criança aponta para cada letra e diz qual é.', 'Het kind wijst elke letter aan en zegt hem.', 'Çocuk her harfi gösterir ve söyler.', '孩子指着每个字母，把它说出来。'],
  exFindSame: ['Find the same one', 'Encuentra el mismo', 'Finde das Gleiche', 'Trova quello uguale', 'Encontra o igual', 'Zoek dezelfde', 'Aynısını bul', '找一样的'],
  exCopyCubes: ['Do the same with your real blocks on the table.', 'Haz lo mismo con tus cubos de verdad en la mesa.', 'Mach es genauso mit deinen echten Würfeln auf dem Tisch.', 'Fai lo stesso con i tuoi cubi veri sul tavolo.', 'Faz igual com os teus cubos verdadeiros na mesa.', 'Doe hetzelfde met je echte blokken op tafel.', 'Masadaki gerçek küplerinle aynısını yap.', '用桌上的真积木照样做。'],
  exWhatGoesWith: ['What goes with this?', '¿Qué va con esto?', 'Was passt dazu?', 'Che cosa va insieme?', 'O que combina com isto?', 'Wat hoort hierbij?', 'Bununla ne gider?', '哪个和它是一对？'],
  exShowGoesWith: ['Show me what goes with {word}', 'Muéstrame qué va con {word}', 'Zeig mir, was dazu passt: {word}', 'Mostrami che cosa va con {word}', 'Mostra-me o que combina com {word}', 'Wijs aan wat hierbij hoort: {word}', 'Bununla gideni göster: {word}', '指一指和它是一对的：{word}'],
  exSortBoxes: ['Put each picture in the right box.', 'Pon cada imagen en la caja correcta.', 'Leg jedes Bild in die richtige Kiste.', 'Metti ogni immagine nella scatola giusta.', 'Põe cada imagem na caixa certa.', 'Leg elk plaatje in de juiste doos.', 'Her resmi doğru kutuya koy.', '把每张图片放进对的盒子里。'],
  exTouchFirstThen: ['First touch {first}, then touch {second}', 'Primero toca {first}, luego toca {second}', 'Tipp zuerst auf {first}, dann auf {second}', 'Prima tocca {first}, poi tocca {second}', 'Primeiro toca em {first}, depois toca em {second}', 'Tik eerst op {first} en dan op {second}', 'Dokun: önce {first}, sonra {second}', '先点{first}，再点{second}'],
  exRightOrder: ['In the right order!', '¡En el orden correcto!', 'In der richtigen Reihenfolge!', 'Nell’ordine giusto!', 'Pela ordem certa!', 'In de goede volgorde!', 'Doğru sırayla!', '顺序对了！'],
  exTryTogether: ['Let’s try again together.', 'Lo intentamos otra vez juntos.', 'Wir versuchen es noch einmal zusammen.', 'Riproviamo insieme.', 'Vamos tentar outra vez juntos.', 'We proberen het samen nog een keer.', 'Birlikte tekrar deneyelim.', '我们一起再试一次。'],
  exNextTry: ['➜ Next try', '➜ Siguiente intento', '➜ Nächster Versuch', '➜ Prossima prova', '➜ Próxima tentativa', '➜ Volgende poging', '➜ Sonraki deneme', '➜ 下一次'],
  exMirrorNote: ['The mirror shows the child to himself or herself. Nothing is recorded.', 'El espejo muestra al niño su propia imagen. No se graba nada.', 'Der Spiegel zeigt dem Kind sein eigenes Bild. Nichts wird aufgenommen.', 'Lo specchio mostra al bambino la sua immagine. Niente viene registrato.', 'O espelho mostra à criança a sua própria imagem. Nada é gravado.', 'De spiegel toont het kind zichzelf. Er wordt niets opgenomen.', 'Ayna çocuğa kendi görüntüsünü gösterir. Hiçbir şey kaydedilmez.', '镜子让孩子看到自己。不会录下任何内容。'],
  exShowSequence: ['▶ Show the sequence', '▶ Mostrar la secuencia', '▶ Reihenfolge zeigen', '▶ Mostra la sequenza', '▶ Mostrar a sequência', '▶ Laat de reeks zien', '▶ Sırayı göster', '▶ 演示顺序'],
  exThreeGestures: ['3 gestures', '3 gestos', '3 Gesten', '3 gesti', '3 gestos', '3 gebaren', '3 hareket', '3 个动作'],
  exTwoGestures: ['2 gestures', '2 gestos', '2 Gesten', '2 gesti', '2 gestos', '2 gebaren', '2 hareket', '2 个动作'],
  exListenModel: ['🔊 Listen to the model', '🔊 Escuchar el modelo', '🔊 Vorbild anhören', '🔊 Ascolta il modello', '🔊 Ouvir o modelo', '🔊 Luister naar het voorbeeld', '🔊 Örneği dinle', '🔊 听示范'],
  exYourTurn: ['🎙️ Your turn!', '🎙️ ¡Te toca!', '🎙️ Du bist dran!', '🎙️ Tocca a te!', '🎙️ É a tua vez!', '🎙️ Jouw beurt!', '🎙️ Sıra sende!', '🎙️ 到你了！'],
  exStop: ['⏹ Stop', '⏹ Parar', '⏹ Stopp', '⏹ Ferma', '⏹ Parar', '⏹ Stop', '⏹ Dur', '⏹ 停止'],
  exListenPhrase: ['🔊 Listen to the sentence', '🔊 Escuchar la frase', '🔊 Satz anhören', '🔊 Ascolta la frase', '🔊 Ouvir a frase', '🔊 Luister naar de zin', '🔊 Cümleyi dinle', '🔊 听句子'],
  exSayInstruction: ['🔊 Say the instruction', '🔊 Decir la consigna', '🔊 Aufgabe vorlesen', '🔊 Leggi la consegna', '🔊 Dizer a instrução', '🔊 Zeg de opdracht', '🔊 Yönergeyi söyle', '🔊 读出要求'],
  exInstruction: ['Instruction', 'Consigna', 'Aufgabe', 'Consegna', 'Instrução', 'Opdracht', 'Yönerge', '要求'],
  exAdultText: ['👁 Text for the adult', '👁 Texto para el adulto', '👁 Text für Erwachsene', '👁 Testo per l’adulto', '👁 Texto para o adulto', '👁 Tekst voor de volwassene', '👁 Yetişkin için metin', '👁 给大人看的文字'],
  exOnScreen: ['📱 On the screen', '📱 En la pantalla', '📱 Auf dem Bildschirm', '📱 Sullo schermo', '📱 No ecrã', '📱 Op het scherm', '📱 Ekranda', '📱 在屏幕上'],
  exInReal: ['🧍 In real life', '🧍 De verdad', '🧍 In echt', '🧍 Dal vivo', '🧍 A sério', '🧍 In het echt', '🧍 Gerçekte', '🧍 真实动作'],
  sessionEnd: ['All done for today', 'Se acabó por hoy', 'Fertig für heute', 'Per oggi è finito', 'Por hoje acabou', 'Klaar voor vandaag', 'Bugünlük bitti', '今天做完了'],
  sessionDoneNote: ['{n} tries done together', '{n} intentos hechos juntos', '{n} Versuche zusammen gemacht', '{n} prove fatte insieme', '{n} tentativas feitas juntos', '{n} keer samen geoefend', 'Birlikte {n} deneme yaptık', '一起做了 {n} 次'],
  sessionEncore: ['Again', 'Otra vez', 'Noch einmal', 'Ancora', 'Outra vez', 'Nog een keer', 'Bir daha', '再来'],
  sessionFini: ['Finished', 'Terminado', 'Fertig', 'Finito', 'Acabou', 'Klaar', 'Bitti', '结束'],
  sessionRemaining: ['{n} more tries and we stop', 'Quedan {n} intentos y paramos', 'Noch {n} Versuche, dann hören wir auf', 'Ancora {n} prove e poi basta', 'Mais {n} tentativas e paramos', 'Nog {n} keer en dan stoppen we', '{n} deneme daha, sonra bitiyor', '再做 {n} 次就结束'],
  sessionRemainingOne: ['One more try and we stop', 'Queda un intento y paramos', 'Noch ein Versuch, dann hören wir auf', 'Ancora una prova e poi basta', 'Mais uma tentativa e paramos', 'Nog één keer en dan stoppen we', 'Bir deneme daha, sonra bitiyor', '再做一次就结束'],
  lotSSwitchFadeHelp: ['Help that fades away', 'Ayuda que se va retirando', 'Hilfe, die weniger wird', 'Aiuto che si riduce', 'Ajuda que vai diminuindo', 'Hulp die minder wordt', 'Azalan yardım', '逐渐减少的帮助'],
  lotSSwitchErrorBlock: ['After a mistake', 'Después de un error', 'Nach einem Fehler', 'Dopo un errore', 'Depois de um erro', 'Na een fout', 'Bir hatadan sonra', '出错之后'],
  lotSSwitchSoloPraise: ['Big praise only for success without help', 'Gran bravo solo para los aciertos sin ayuda', 'Großes Lob nur für Erfolge ohne Hilfe', 'Grande bravo solo per le riuscite senza aiuto', 'Grande bravo só para os sucessos sem ajuda', 'Groot compliment alleen bij succes zonder hulp', 'Büyük övgü yalnızca yardımsız başarılar için', '只有独立完成才有大大的表扬'],
  lotSSwitchGates: ['Success gates', 'Etapas de logro', 'Erfolgsstufen', 'Soglie di riuscita', 'Etapas de sucesso', 'Succesdrempels', 'Başarı eşikleri', '达标门槛'],
  lotSSwitchReviews: ['Reviews', 'Repasos', 'Wiederholungen', 'Ripassi', 'Revisões', 'Herhalingen', 'Tekrarlar', '复习'],
  lotSSwitchProbes: ['Quick checks', 'Controles rápidos', 'Kurze Kontrollen', 'Verifiche rapide', 'Verificações rápidas', 'Korte controles', 'Kısa kontroller', '快速检查'],
  lotSEqualPraise: ['Same praise for every try', 'El mismo bravo para todos los intentos', 'Gleiches Lob für jeden Versuch', 'Stesso bravo per tutte le prove', 'O mesmo bravo para todas as tentativas', 'Hetzelfde compliment bij elke poging', 'Her denemeye aynı övgü', '每次尝试都得到同样的表扬'],
  lotSEqualPraiseWhy: [
    'Some children find it hard when success with help and success without help are praised differently. With this option, every try gets the same praise. The star is still only for success without help.',
    'A algunos niños les cuesta la diferencia entre un acierto sin ayuda y uno con ayuda. Con esta opción, cada intento recibe el mismo bravo. La estrella sigue siendo solo para los aciertos sin ayuda.',
    'Manche Kinder vertragen den Unterschied zwischen einem Erfolg ohne Hilfe und einem mit Hilfe schlecht. Mit dieser Option bekommt jeder Versuch das gleiche Lob. Der Stern bleibt den Erfolgen ohne Hilfe vorbehalten.',
    'Alcuni bambini vivono male la differenza tra una riuscita senza aiuto e una con aiuto. Con questa opzione ogni prova riceve lo stesso bravo. La stella resta solo per le riuscite senza aiuto.',
    'Algumas crianças lidam mal com a diferença entre um sucesso sem ajuda e um sucesso com ajuda. Com esta opção, cada tentativa recebe o mesmo bravo. A estrela continua só para os sucessos sem ajuda.',
    'Sommige kinderen hebben moeite met het verschil tussen succes zonder hulp en succes met hulp. Met deze optie krijgt elke poging hetzelfde compliment. De ster blijft alleen voor succes zonder hulp.',
    'Bazı çocuklar yardımsız başarı ile yardımla başarı arasındaki farktan rahatsız olur. Bu seçenekle her deneme aynı övgüyü alır. Yıldız yalnızca yardımsız başarılar için kalır.',
    '有些孩子不喜欢独立完成和有帮助完成得到不同的表扬。选择此项后，每次尝试都得到同样的表扬。星星仍然只给独立完成的。',
  ],
  lotSJournalEmpty: ['No change noted yet.', 'Todavía no hay ningún cambio anotado.', 'Noch keine Änderung notiert.', 'Nessun cambiamento annotato per ora.', 'Ainda não há nenhuma alteração registada.', 'Nog geen verandering genoteerd.', 'Henüz not edilen bir değişiklik yok.', '目前还没有记录任何变化。'],
};

// La table { clé: texte } d'une langue du monde, ou null pour les autres langues.
const TABLES = new Map(ORDRE.map((lang, i) => [lang, Object.fromEntries(Object.entries(TEXTES).map(([cle, t]) => [cle, t[i]]))]));
export const exMonde = (lang) => TABLES.get(lang) || null;
