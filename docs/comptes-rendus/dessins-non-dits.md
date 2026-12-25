# Aucun dessin n'est lu à voix haute (25 décembre 2026)

Branche `dessins-non-dits`, posée sur la 11.12 (`e14fbbb`), sans numéro de version. Rien n'est publié.

## Le défaut
Aziz, 25/12 à 20:34, sur son iPhone en 11.12 : le bouton « آه غلطت » de Parler est dit par la voix du téléphone, qui décrit le singe.

## La cause
Le dessin est écrit dans le texte du bouton (« آه غلطت 🙈 »). L'application cherchait un son pour le texte avec son dessin, ne le trouvait pas, et donnait tout à la voix du téléphone. Le défaut existait déjà en 11.07.

## La correction
- `modules/texte-dit.js` : `sansDessins`, une seule règle pour toute l'application.
- `speech.js` : la seule porte vers la voix du téléphone enlève les dessins, et la recherche d'un son ne les compte plus. Le fichier reste à 800 lignes.
- Aucun son ne change.
- « Oups » et « C'est une blague » : le dessin écrit à la fin du texte est enlevé dans les 15 langues, français compris, au masculin et au féminin. Le bouton montrait « 🙈 آه غلطت 🙈 », il montre « 🙈 آه غلطت ». Les mots n'ont pas changé.
- Un seul autre bouton de Parler montrait deux fois son dessin : « 👁️ 👁️ Explorer 30 s », en mode adulte seulement, dans toutes les langues. Il n'en montre plus qu'un.
- Par rapport au premier essai de correction : un nombre avec un dessin (« 3 🍎 ») garde la voix française, et une étape écrite par la famille avec un dessin reste dite en darija.

## Les cas voisins
- Dans les textes de l'application : deux boutons, « C'est une blague ! 😄 » et « Oups ! 🙈 », dans 14 langues sur 15. En français, le texte dit n'avait pas de dessin. Donc 28 cas.
- Dans les textes écrits par la famille : cartes, étapes de la journée, histoires, cahier de vie, « Voici moi », noms de lieux, phrase en images, prénoms. Un dessin y était lu aussi. Même porte, même correction.
- Les 134 jeux, ouverts 804 fois et touchés environ 8 500 fois dans 11 langues (darija en deux écritures) : aucun texte avec un dessin.
- La mélodie de la voix (`ex-ortho.js`) parle au téléphone sans passer par `speech.js`. Ses trois phrases n'ont pas de dessin, et un contrôle le garantit.

## Les contrôles
- `tools/test-dessins-non-dits.mjs` : échoue sans la correction, passe avec.
- `tools/e2e/dessins-non-dits.spec.mjs` : les vrais boutons de Parler, touchés dans les 15 langues, puis tous les boutons de l'écran lus pour y chercher un dessin en double (enfant, phrase commencée, lieux, mode adulte).
- `tools/test-lot-al-a03.mjs` attendait que le téléphone reçoive « 🎮 » : il attend maintenant le titre sans son dessin.

## Les phrases de Parler sans son enregistré
Écran large = iPad, ou iPhone tenu de côté. Sur un iPhone tenu droit, seul « Oups » est montré.

| Phrase en darija | Ce qu'on entend | Où |
|---|---|---|
| تسنى، كنوجد جملتي | « تسنى » enregistré, puis voix du téléphone | écran large, enfant |
| غير كنضحك | voix du téléphone | écran large, enfant |
| شنو الإحساس ديالك؟ | voix du téléphone | écran large, « Options adultes » |
| شنو بغيتي؟ | voix du téléphone | écran large, « Options adultes » |
| شنو كاين | voix du téléphone | écran large, « Options adultes » |
| فين بغيتي تمشي؟ | trois mots enregistrés, mis bout à bout | écran large, « Options adultes » |

- « Options adultes » est replié pour l'enfant, et ouvert en mode adulte.
- Les cartes de départ et les neuf lieux ont tous un son en darija (« Sœur / Frère » en joue deux).
- En français, les sept phrases (trois mots rapides, quatre questions) et quatre cartes n'ont pas de son : Donne-moi, Moi, Sœur / Frère, Thérapeute. La voix française du téléphone les dit.
- En arabe classique, rien n'est enregistré : c'est toujours la voix du téléphone.

## Vu en passant, pas changé
- En français, les quatre questions ne sont pas écrites et dites avec les mêmes mots. « Qu'est-ce qui se passe ? » est écrit, « Qu'est-ce que c'est ? » est dit.

## Pas vérifié
- Un vrai téléphone.
