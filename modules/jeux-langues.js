// jeux-langues.js — Lot AL (A11-46) : les petits boutons communs des jeux dans les 8 autres langues du monde.
// Avant, « Voir le modèle », « Ralenti » ou « Durée » y restaient en français. Le français sert de clé.
// En darija et en arabe, rien ne change : l'écran est traduit par textes-ar-*.js. En amazigh, le français reste
// (aucune traduction sans relecteur natif). Traductions à faire relire langue par langue.
// Dépendances : section-i18n.js (langue de l'enfant).
// API exportée : texteJeu, TEXTES_JEUX.
// État partagé : aucun.
// Journal erreurs : aucun.
// Tests : tools/test-lot-al-a11.mjs.
import { getActiveLang } from './section-i18n.js';

export const TEXTES_JEUX = {
  Durée: { en: 'Length', es: 'Duración', de: 'Dauer', it: 'Durata', pt: 'Duração', nl: 'Duur', tr: 'Süre', zh: '时长' },
  'Nombre de jetons': { en: 'Number of tokens', es: 'Número de fichas', de: 'Anzahl der Sterne', it: 'Numero di gettoni', pt: 'Número de fichas', nl: 'Aantal sterren', tr: 'Yıldız sayısı', zh: '星星数量' },
  'Rejouer la démonstration muette': { en: 'Play the silent demo again', es: 'Repetir la demostración sin sonido', de: 'Die stumme Vorführung noch einmal zeigen', it: 'Rivedere la dimostrazione muta', pt: 'Repetir a demonstração sem som', nl: 'De stille demonstratie opnieuw tonen', tr: 'Sessiz gösterimi yeniden oynat', zh: '再看一次无声演示' },
  'Rejouer la démonstration muette (2,5 s)': { en: 'Play the silent demo again (2.5 s)', es: 'Repetir la demostración sin sonido (2,5 s)', de: 'Die stumme Vorführung noch einmal zeigen (2,5 s)', it: 'Rivedere la dimostrazione muta (2,5 s)', pt: 'Repetir a demonstração sem som (2,5 s)', nl: 'De stille demonstratie opnieuw tonen (2,5 s)', tr: 'Sessiz gösterimi yeniden oynat (2,5 sn)', zh: '再看一次无声演示（2.5秒）' },
  '▶ Voir le modèle': { en: '▶ Watch the model', es: '▶ Ver el modelo', de: '▶ Vorbild ansehen', it: '▶ Guardare il modello', pt: '▶ Ver o modelo', nl: '▶ Voorbeeld bekijken', tr: '▶ Örneği izle', zh: '▶ 看示范' },
  '🐢 Ralenti 0,5x': { en: '🐢 Slow 0.5x', es: '🐢 Lento 0,5x', de: '🐢 Langsam 0,5x', it: '🐢 Lento 0,5x', pt: '🐢 Lento 0,5x', nl: '🐢 Langzaam 0,5x', tr: '🐢 Yavaş 0,5x', zh: '🐢 慢放 0.5倍' },
  '📹 Filmer le modèle': { en: '📹 Film the model', es: '📹 Grabar el modelo', de: '📹 Vorbild filmen', it: '📹 Filmare il modello', pt: '📹 Filmar o modelo', nl: '📹 Voorbeeld filmen', tr: '📹 Örneği çek', zh: '📹 拍摄示范' },
  'La vidéo n’a pas pu être enregistrée. L’ancienne est gardée.': { en: 'The video could not be saved. The old one is kept.', es: 'No se pudo guardar el vídeo. El anterior se conserva.', de: 'Das Video konnte nicht gespeichert werden. Das alte bleibt erhalten.', it: 'Il video non è stato salvato. Quello vecchio resta.', pt: 'Não foi possível guardar o vídeo. O antigo fica guardado.', nl: 'De video kon niet worden bewaard. De oude blijft bewaard.', tr: 'Video kaydedilemedi. Eskisi duruyor.', zh: '视频无法保存。旧视频还在。' },
  'La vidéo n’a pas pu être enregistrée (place du téléphone ?).': { en: 'The video could not be saved (phone storage full?).', es: 'No se pudo guardar el vídeo (¿falta espacio en el teléfono?).', de: 'Das Video konnte nicht gespeichert werden (Speicher voll?).', it: 'Il video non è stato salvato (memoria del telefono piena?).', pt: 'Não foi possível guardar o vídeo (falta espaço no telemóvel?).', nl: 'De video kon niet worden bewaard (telefoon vol?).', tr: 'Video kaydedilemedi (telefonda yer mi yok?).', zh: '视频无法保存（手机空间不足？）。' },
};

export const texteJeu = (fr, lang = getActiveLang()) => (TEXTES_JEUX[fr] && TEXTES_JEUX[fr][lang]) || fr;
