# Palette du lot L — « clair et calme »

Chaque couleur utilisée dans les nouveaux fichiers CSS du lot L est listée ici avec son rôle.
Règle : aucun rouge (teinte ≤ 18° ou ≥ 340° avec saturation et clarté visibles), aucune couleur
qui ne soit pas expliquée dans ce fichier. Les valeurs viennent des variables du thème quand c'est
possible ; les couleurs fixes servent seulement aux pages autonomes (Découvrir) et aux ronds
d'émotion, pour rester lisibles quel que soit le thème.

## Pages autonomes — `decouvrir/decouvrir.css`

| Couleur | Nom | Rôle |
|---|---|---|
| `#FAF7EF` | fond crème | fond général de la page, proche du papier du thème Doux |
| `#FFFFFF` | papier | cartes et blocs sur le fond crème |
| `#23231F` | encre | texte principal, contraste ≥ 4,5:1 sur le crème et le papier |
| `#55554C` | encre douce | texte secondaire, descriptions |
| `#1F6F5C` | vert Kalimati | accent, contour de focus |
| `#174F42` | vert profond | titres et liens, contraste renforcé |
| `#E4DFD2` | ligne sable | bordures discrètes |
| `#EAF2EE` | vert très pâle | fond du bloc d'accueil (hero) |
| `#F4EAD3` | sable doux | fond du bloc de promesse finale |

### Mode sombre (préférence du téléphone)

| Couleur | Nom | Rôle |
|---|---|---|
| `#171A18` | nuit | fond général |
| `#202421` | nuit papier | cartes |
| `#F1EFE8` | encre claire | texte principal |
| `#B9B8AF` | encre douce claire | texte secondaire |
| `#7FC8B3` | vert clair | accent lisible sur fond sombre |
| `#A8DCCB` | vert très clair | titres et liens |
| `#333834` | ligne nuit | bordures |
| `#24312B` | vert nuit | fond du bloc d'accueil |
| `#332E22` | sable nuit | fond du bloc de promesse |

## Côté parent — `css/lot-l-parent.css`

| Couleur | Nom | Rôle |
|---|---|---|
| `#FFFFFF` | blanc | texte des pastilles actives sur le vert `--brand` (contraste ≥ 4,5:1) |
| `#10201A` | encre sur pastille | texte de la pastille active en mode sombre, sur le vert clair (contraste ≥ 4,5:1) |

Toutes les autres couleurs de `css/lot-l-parent.css` viennent des variables du thème
(`--surface`, `--text`, `--muted`, `--brand`, `--brand-dark`, `--line`), donc elles suivent
automatiquement les thèmes Doux, Scolaire, Simple et Contraste, en clair comme en sombre.

## Journée — `css/lot-l-journee.css`

Le ciel du moment est un aplat, jamais un dégradé : la charte Doux interdit les dégradés CSS.
Les teintes restent sous 45 % de saturation et le texte garde un contraste ≥ 4,5:1.

| Couleur | Nom | Rôle |
|---|---|---|
| `#EEF4F8` | ciel du matin | bandeau du matin |
| `#ECF2F7` | ciel de l'après-midi | bandeau de l'après-midi |
| `#F2E9E3` | ciel du soir | bandeau du soir |
| `#2E2A3A` | encre du soir | texte sur le ciel du soir |
| `#E0E5F1` | ciel de la nuit | bandeau de la nuit |
| `#232A3E` | encre de la nuit | texte sur le ciel de la nuit |
| `#223036` | ciel sombre | bandeau en mode sombre |
| `#2B2A3C` | ciel du soir sombre | bandeau du soir en mode sombre |
| `#1E2533` | ciel de nuit sombre | bandeau de la nuit en mode sombre |

## Émotions — `css/lot-l-emotions.css`

Pastels volontairement peu saturés (≤ 45 % HSL). Le mot écrit sur chaque pastille garde un
contraste ≥ 4,5:1, en clair comme en sombre.

| Couleur | Nom | Rôle |
|---|---|---|
| `#E9E3D2` | calme | pastille « calme » |
| `#DCE7F1` | tristesse | pastille « triste » |
| `#EADACB` | colère douce | pastille « en colère » |
| `#DED7EE` | peur | pastille « peur » |
| `#D5E2D0` | fatigue | pastille « fatigué » |

## Règle de vérification

`tools/audit-zero-red.mjs` et `tools/test-design-l.mjs` vérifient ces fichiers : zéro rouge,
et chaque code hexadécimal présent doit apparaître dans ce document.
