# Enregistrements amazighs libres

Branche à part, sans lien avec le site ni l'application Kalimati. Elle ne publie rien.

- `liste.json` : les enregistrements choisis, avec auteur, région, licence et page d'origine.
- `resultat.json` : la même liste, avec la licence et l'auteur relus à la source le jour du téléchargement.
- `sons/` : les fichiers d'origine, sans aucun changement.
- `outils/telecharger.py` : le programme qui les a téléchargés, au rythme demandé par les sites.

Chaque son garde sa licence (CC BY-SA 4.0, CC0 ou Apache 2.0) : citer l'auteur indiqué dans `resultat.json`.

## Ajouts du 27 décembre 2026

| Dossier | Auteurs et source | Licence |
|---|---|---|
| `contes/conte1` à `conte4` | Contes dits par Fadma Tainsirt (région d'Azilal), recueillis par Lhoussain Simour, texte d'Abdessamad Binaoui. « Multilingual Locals and Significant Geographies: for a new approach to world literature funded by the European Research Council ». https://mulosige.soas.ac.uk/tamazight-tales/ | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `contes/seagull` | « The Seagull » d'El Oualid Mimoun, lu par Mohamed Amin Benamraoui, même projet. https://mulosige.soas.ac.uk/the-seagull/ `seagull_latin.txt` est une transcription faite ici, non relue. | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| `ucla/` | UCLA Phonetics Lab Archive, tamazight (TZM), 1973 et 1986. https://archive.phonetics.ucla.edu/Language/TZM/tzm.html | [CC BY-NC 2.0](https://creativecommons.org/licenses/by-nc/2.0/), usage non commercial seulement |
| `phrases/` | Common Voice 22 (Mozilla) : CC0. TOSD, Abdelhaque Id Ali : Apache-2.0 | voir `phrases_liste.json` |

Changements : fichiers convertis en format léger. Les dossiers `mots/` et `essais/` sont des mots découpés dans ces sons, souffle réduit, volume réglé. Chaque mot garde la licence de son son d'origine, notée dans `mots/attendus.json`.
