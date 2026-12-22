# Lot AF — Le son : le mot en entier, puis le bravo ; la voix enregistrée d'abord (v11.01)

Branche : `lot-af-son`, partie de `main` (d184c23, v11.00).

## Ce qui change pour la famille

- Le mot est dit en entier, puis le bravo, puis le jeu passe à la suite. Même si l'enfant touche vite.
- Un seul son parle à la fois, partout dans l'application.
- La voix enregistrée (Achird) passe toujours avant la voix du téléphone, même si le son n'est pas encore chargé.
- Une phrase composée est dite par morceaux enregistrés quand tous ses morceaux existent.
- Après une mise à jour, les anciens sons ne sont plus repris.

## Exigences faites

- AF-01 — file des sons (`modules/file-voix.js`) : un son à la fois, le mot avant le bravo, un seul bravo par réussite, deux mots au plus en attente.
- AF-02 — la voix enregistrée d'abord (`speech.js`) : attente de la liste des sons (4 s au plus), chargement direct d'un son pas prêt (5 s au plus), orthographe souple. La voix du téléphone ne parle que si aucun son n'existe.
- AF-03 — phrases par morceaux (`modules/morceaux-darija.js`) : phrase entière, sinon morceaux entre les ponctuations, sinon 4 morceaux au plus. Les prénoms sont dits à part.
- AF-04 — empreinte de chaque son (`voix/index.json`, clé `h`) : un son refait a une nouvelle adresse, donc jamais l'ancien. À relancer après tout changement dans `voix/dr` : `node tools/empreintes-voix.mjs`.
- AF-05 — sons manquants repris à chaque ouverture (`sw.js`, `fillVoices`).
- AF-06 — E.3 : le bouton « Progrès relu par l'orthophoniste » ne répondait pas (`validate` n'était pas défini). Réparé.
- AF-07 — U.4 (habits et météo) : après la bonne réponse, le jeu lisait une moitié de dessin, donc un son bizarre. Il dit maintenant le nom de l'habit. Un dessin seul n'est plus jamais lu à voix haute.
- AF-08 — B.14 (grand puzzle) : aucun son à la fin. Le nom de l'image puis le bravo sont dits.
- AF-09 — V.3 : la phrase « Ce n'est pas grave » partait sur le petit bip ; elle attend sa fin.
- AF-10 — Un téléphone qui ne signale pas la fin d'une voix faisait attendre jusqu'à 10 s avant le jeu suivant (vu par les tests en ligne, moteur Safari). L'application regarde maintenant si la voix parle encore.
- AF-11 — phrase de niveau dite sans numéro ; intonation d'orthophonie sans français en darija et en arabe.

## Exigences non faites et pourquoi

- 1 523 textes n'ont pas encore de voix Achird. Ils se fabriquent sur l'ordinateur d'Aziz (branche `voix-achird`, dossier `livraison-voix/suite`). D'ici là, la voix du téléphone les lit.
- Aucun son n'a été jugé à l'oreille par une personne.
- iPhone et Android réels : à écouter après l'envoi TestFlight.

## Tests lancés et résultat

- `tools/test-lot-af.mjs` (dans `npm test`) : ordre mot puis bravo, et voix du téléphone interdite quand un son existe, y compris liste lente et son pas chargé.
- `tools/e2e/lot-af-ordre-des-sons.spec.mjs` : échoue sans la correction, passe avec.
- Mesure du début et de la fin de chaque son dans les 134 jeux : 61 jeux avec des sons qui se couvrent en 11.00 (darija), 0 en 11.01 (darija, français, arabe). Le robot n'atteint pas le bravo dans tous les jeux : le tableau le dit jeu par jeu.
