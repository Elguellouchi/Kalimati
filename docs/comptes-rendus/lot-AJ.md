# Lot AJ — Dire les lettres, et finir la darija des étapes (v11.05)

Règle d'Aziz du 22/12/2026 : « م = حرف الميم », « م + ا = ما », et dans un jeu de sons « مممممم », avec force.

## Lettres
- `modules/lettres-arabe.js` : le nom de chaque lettre (`nomLettre`) et le son tenu (`SONS_TENUS`).
- Nom de la lettre : Q.1, Q.4, T.2, T.3. Son tenu : Q.2 et le parcours de la voix. Syllabe d'un seul coup : Q.3, Q.5, E.1.
- Q.4 en darija : « فين حرف الشين في أول الكلمة؟ » au lieu de l'arabe classique.
- `speech.js` : une syllabe courte ne prend plus le son d'une autre voyelle (« سُـ » disait « سَ »), ni une lettre seule celui d'une syllabe (« ز » / « زَ »).

## Phrases
- Les 47 phrases d'étapes restées en arabe classique passent en darija, relues par Aziz.
- « Tunnel » : نفق, à la demande d'Aziz. L'ancien son est retiré.

## Images (choisies par Aziz)
- Dents 2 : tube de dentifrice. Toilettes 9 et ablutions 1 : mains sous le robinet. Mains, « fermer le robinet » : `tap_closed.svg`, le robinet de Mulberry sans les gouttes (CC BY-SA 4.0, modification citée).
- Toilettes 8 : image gardée, au choix d'Aziz.

## Sons
- 167 nouveaux sons Achird (troisième, quatrième et cinquième passages), tous au même volume. Plus aucune étape sans son.
- `tools/mesurer-voix.mjs` et `tools/mesures-voix.json` : chaque son est mesuré. Un son coupé ou trop court fait échouer `tools/test-lot-aj.mjs`. La transcription de Google ne voit pas un son coupé.

## Reste
- 40 mots seuls coupés en deux par un silence (`tools/voix-a-refaire.json`) : le contrôle les connaît et refuse tout nouveau cas. Sixième passage en cours.
- 18 verbes sont dits « nous » au lieu de « je » (écoute d'Aziz) : 16 à refaire. Puzzle et dessin passent à « nous » dans le texte, au choix d'Aziz ; le dessin attend son nouveau son. Le contrôle de durée ne voit pas ce défaut.
- « رررر » : garder l'ancien tant qu'Aziz n'a pas écouté le nouveau.
- Aucune écoute par une personne n'a été faite pour ce lot.
