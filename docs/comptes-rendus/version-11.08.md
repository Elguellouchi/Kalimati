# Version 11.08 — les anciennes phrases en darija, plus vite et sans trous

Demandes d'Aziz, le 24/12 : « travaille sur les 600 anciennes phrases ont encore un silence au milieu » (11:02), « Tu peux encore augmenter le débit de lecture » (11:34), « Vitesse 2 » (11:47, après avoir écouté dix phrases à trois vitesses), « Oui, publie la 11.08 » (12:51).

## Ce qui change
- 957 anciens sons en darija sont refaits depuis leur ancien son. 953 passent à la vitesse 2 : trous ramenés à 0,12 s, accélération de 1,4 au plus, même hauteur de voix.
- 4 sons isolés (« كْ كْ كْ », « بْ بْ بْ », « تْ تْ تْ », « دْ دْ دْ ») perdent seulement leurs trous.
- Les 1 058 sons acceptés par Aziz ne changent pas, à l'octet près. Leurs 64 copies sous un autre nom non plus.
- Aucun texte, aucun écran, aucune donnée ne change. Un téléphone en 11.07 garde tout.

## Un défaut trouvé avant la mise en ligne
- Le « ف » et les autres souffles sont environ 30 fois plus faibles qu'une voyelle. L'outil les prenait pour du silence : « حرف السين » perdait son « ف ».
- 108 sons perdaient de 20 à 260 ms. 107 sont refaits. Le dernier (dit-c07eb1d7, 60 ms) reste comme Aziz l'a entendu parmi les dix phrases.

## Outils et contrôles
- `tools/regler-debit.py` : règle une ancienne phrase. Partir du son brut (version 11.07), jamais d'un son déjà réglé. Il refuse un son accepté.
- `tools/raccourcir-silences.py` : raccourcit seulement les trous, sans recompresser. Pas utilisé pour les sons livrés ici.
- `tools/test-lot-aj.mjs` (L AJ-06) : aucune phrase non acceptée ne s'arrête plus d'une demi-seconde, et le débit reste proche des phrases acceptées.
- `tools/e2e/voix-lisibles.spec.mjs` : les 3 353 sons darija sont lus en entier par le moteur de Safari et par Chromium.

## Pas vérifié
- Aucun vrai téléphone, aucun son écouté un par un, pas le lecteur de son de l'iPhone (aucun Mac libre chez GitHub le 24/12).
- 22 phrases restent sous 6 lettres par seconde : l'accélération est plafonnée pour garder la voix nette.
- Les mots seuls plus anciens (environ 1 200) ne sont pas réglés.

L'application iPhone reste en 11.07 (branche `ios-testflight`), pour l'envoi à Apple.
