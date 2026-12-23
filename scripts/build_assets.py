# Fabrique les fichiers légers de Kalimati à partir des dépôts libres clonés dans _vendor/ (jamais suivi par git).
# Usage (depuis le dossier kalimati) :  python scripts/build_assets.py            (dit ce qui changerait, n'écrit rien)
#                                      python scripts/build_assets.py --ecrire   (ajoute ce qui manque)
# Lot AL (A23-25) : ce script ne remplace JAMAIS une image, un mot ou une licence déjà là. Les images choisies par Aziz ne sont pas
# toutes dans les listes d'ici (90 mots, 8 images « kalimati ») : avant, une relance les effaçait.
# Produit : assets/fonts/*.woff2, assets/mulberry/*.svg + index.json, assets/emoji/*.svg + index.json,
#           bloc PATHS de modules/ui-icons.js (icônes Lucide en ligne), assets/manifest.json (liste pour le cache hors ligne).
# Les dépôts sont clonés sans fichiers (« --filter=blob:none --no-checkout ») : on lit chaque fichier avec « git show ».
import json, re, subprocess, sys, unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
VENDOR = ROOT / '_vendor'
ASSETS = ROOT / 'assets'


def git_bytes(repo, path):
    return subprocess.run(['git', '-C', str(VENDOR / repo), 'show', f'HEAD:{path}'], capture_output=True, check=True).stdout


def git_names(repo, folder):
    out = subprocess.run(['git', '-C', str(VENDOR / repo), 'ls-tree', '-r', '--name-only', 'HEAD', folder], capture_output=True, check=True, text=True).stdout
    return set(out.split('\n'))


# Même règle que slugKey() dans modules/visuals.js.
def slug(text):
    text = ''.join(c for c in unicodedata.normalize('NFD', str(text)) if not 0x300 <= ord(c) <= 0x36F).lower()
    return re.sub(r'^-|-$', '', re.sub(r'[^a-z0-9]+', '-', text))


ECRIRE = '--ecrire' in sys.argv[1:]
AJOUTES, COMPLETES, GARDES, A_ECRIRE = [], [], [], []
# Ces listes sont complétées. Tout autre fichier déjà présent reste tel quel.
LISTES = ('assets/mulberry/index.json', 'assets/emoji/index.json', 'assets/manifest.json', 'modules/ui-icons.js')


def noms(rel, text):  # tout ce qui est nommé dans une liste : mots et images d'un fichier JSON, icônes et fonctions d'un module
    if rel.endswith('.json'): return set(re.findall(r'"([^"\n]+)"', text))
    return set(re.findall(r"^\s*'([\w-]+)':", text, re.M)) | set(re.findall(r'export (?:const|function) (\w+)', text))


def write(path, data):
    data = data if isinstance(data, bytes) else data.encode('utf-8')
    rel = path.relative_to(ROOT).as_posix()
    if path.exists():
        before = path.read_bytes()
        if before == data: return
        if rel not in LISTES:
            GARDES.append(rel)
            return
        lost = sorted(noms(rel, before.decode('utf-8')) - noms(rel, data.decode('utf-8')))
        if lost: sys.exit(f'{rel} : {len(lost)} nom(s) disparaîtraient ({", ".join(lost[:8])}). Rien n’est écrit.')
        COMPLETES.append(rel)
    else:
        AJOUTES.append(rel)
    A_ECRIRE.append((path, data))  # écrit seulement à la fin, quand tout a été vérifié


def actuel(path):  # la liste déjà livrée : elle passe toujours avant celle fabriquée ici
    return json.loads(path.read_text(encoding='utf-8')) if path.exists() else {}


# ---------- 1. Police Atkinson Hyperlegible Next (SIL OFL 1.1) ----------
def fonts():
    for weight in ('Regular', 'Bold'):
        name = f'AtkinsonHyperlegibleNext-{weight}.woff2'
        write(ASSETS / 'fonts' / name, git_bytes('atkinson-hyperlegible-next', f'fonts/webfonts/{name}'))
    write(ASSETS / 'fonts' / 'OFL.txt', git_bytes('atkinson-hyperlegible-next', 'OFL.txt'))


# ---------- 2. Pictogrammes Mulberry (CC BY-SA 4.0) ----------
# Mot français (tel qu'il est écrit dans l'app) -> symbole Mulberry. Choisis à la main, un par un.
WORDS = {
    # Cartes de départ
    'Je veux': 'want_,_to', 'Encore': 'more', 'Fini': 'finish', 'Aide-moi': 'help_,_to', 'Attends': 'wait_,_to',
    'Bonjour': 'hello', 'Pain': 'bread', 'Pomme': 'apple', 'Banane': 'banana', 'Gâteau': 'cake', 'Riz': 'rice',
    'Biscuit': 'biscuit_chocolate_chip', 'Œuf': 'egg', 'Eau': 'water', 'Lait': 'milk', 'Jus': 'orange_juice',
    'Ballon': 'ball', 'Poupée': 'doll', 'Musique': 'music', 'Balançoire': 'swing',
    'Manger': 'eat_,_to', 'Boire': 'drink_,_to', 'Jouer': 'play_,_to', 'Courir': 'run_,_to', 'Donner': 'give_,_to',
    'Couper': 'cut_,_to', 'Sauter': 'jump_,_to', 'Laver': 'wash_hands_,_to', 'Dessiner': 'draw_,_to', 'Ouvrir': 'open_,_to',
    'Toilettes': 'toilet', 'Dormir': 'sleep_female_,_to', 'Câlin': 'hug_,_to', 'Bain': 'bath', 'Changer': 'change_clothes_,_to',
    'Petit': 'little', 'Chaud': 'hot', 'Dehors': 'go_outside_,_to', 'Maison': 'house', 'Voiture': 'car', 'École': 'school',
    'Chips': 'crisps', 'Fromage': 'cheese', 'Pancake': 'pancakes', 'Mcdo': 'hamburger_carton', 'Coca-cola': 'drink_cold',
    'Trampoline': 'trampoline', "C'est quoi ?": 'what', 'Où est ?': 'where', 'Lire': 'read_book_,_to', 'Écrire': 'write_,_to', 'Regarder': 'look_,_to',
    'Dans': 'in', 'Sur': 'on', 'Sous': 'under_1',
    # Catalogue des exercices : aliments
    'fraise': 'strawberry', 'raisin': 'grapes', 'poire': 'pear', 'pastèque': 'watermelon', 'melon': 'melon',
    'pêche': 'peach', 'citron': 'lemon', 'ananas': 'pineapple', 'mangue': 'mango', 'datte': 'dates', 'carotte': 'carrot',
    'tomate': 'tomato', 'pomme de terre': 'potato', 'brocoli': 'broccoli', 'concombre': 'cucumber', 'oignon': 'onion',
    'olive': 'olives', 'fromage': 'cheese', 'poulet': 'chicken', 'poisson': 'fish', 'viande': 'meat', 'pâtes': 'pasta',
    'soupe': 'soup', 'chocolat': 'chocolate', 'miel': 'honey', 'beurre': 'butter', 'crêpe': 'pancakes', 'glace': 'ice_cream',
    'confiture': 'jam',
    # Animaux
    'chat': 'cat', 'chien': 'dog', 'lapin': 'rabbit', 'cheval': 'horse', 'vache': 'cow', 'mouton': 'sheep', 'poule': 'chicken_live',
    'poussin': 'chick', 'canard': 'duck', 'âne': 'donkey', 'dinde': 'turkey', 'oie': 'goose', 'tortue': 'turtle', 'oiseau': 'bird',
    'hamster': 'hamster', 'perroquet': 'parrot', 'lion': 'lion', 'éléphant': 'elephant', 'girafe': 'giraffe', 'zèbre': 'zebra',
    'tigre': 'tiger', 'ours': 'bear', 'loup': 'wolf', 'renard': 'fox', 'crocodile': 'crocodile', 'hippopotame': 'hippopotamus',
    'rhinocéros': 'rhinoceros', 'kangourou': 'kangaroo', 'panda': 'panda', 'chameau': 'camel', 'dauphin': 'dolphin', 'crabe': 'crab',
    'grenouille': 'frog', 'papillon': 'butterfly', 'abeille': 'bee_honey', 'fourmi': 'ant', 'escargot': 'snail', 'araignée': 'spider',
    # Nature, vêtements, corps
    'arbre': 'tree', 'fleur': 'flower', 'soleil': 'sun', 'lune': 'Moon', 'étoile': 'star', 'pluie': 'rain',
    'tee-shirt': 't-shirt', 'pantalon': 'trousers', 'robe': 'dress', 'pull': 'jumper', 'manteau': 'coat', 'pyjama': 'pyjamas',
    'casquette': 'cap', 'écharpe': 'scarf', 'gants': 'gloves', 'lunettes': 'glasses', 'parapluie': 'umbrella',
    'tête': 'head', 'yeux': 'eyes', 'bouche': 'mouth', 'dents': 'teeth', 'langue': 'tongue', 'bras': 'arm', 'pied': 'foot', 'oreilles': 'ear',
    # Maison, toilette, école, transports, jeux, lieux
    'lampe': 'lamp', 'table': 'table', 'chaise': 'chair', 'porte': 'door', 'fenêtre': 'window', 'horloge': 'clock', 'miroir': 'mirror',
    'assiette': 'plate', 'bol': 'bowl', 'cuillère': 'spoon', 'fourchette': 'fork', 'couteau': 'knife', 'éponge': 'sponge', 'balai': 'broom',
    'savon': 'soap', 'brosse à dents': 'toothbrush', 'dentifrice': 'toothpaste', 'peigne': 'comb', 'papier toilette': 'toilet_roll',
    'douche': 'shower', 'baignoire': 'bath', 'serviette de bain': 'towel',
    'crayon': 'pencil', 'stylo': 'pen', 'ciseaux': 'scissors', 'colle': 'glue', 'peinture': 'paint', 'cahier': 'notebook',
    'bus': 'bus', 'vélo': 'bicycle', 'moto': 'motorcycle', 'train': 'train', 'avion': 'aeroplane', 'hélicoptère': 'helicopter',
    'bateau': 'boat', 'ambulance': 'ambulance', 'camion de pompiers': 'fire_engine', 'tracteur': 'tractor', 'fusée': 'rocket',
    'balle': 'ball', 'peluche': 'teddy_bear', 'toboggan': 'slide', 'tambour': 'drum', 'guitare': 'guitar', 'flûte': 'flute',
    'plage': 'beach', 'supermarché': 'shop',
}
# Émojis sans mot connu (étapes de routines, toilettes) -> symbole Mulberry.
EMOJI_WORDS = {
    '🚽': 'toilet', '🪥': 'brush_teeth_,_to', '🧼': 'wash_hands_,_to', '🛁': 'bath', '🚿': 'shower', '😴': 'sleep_female_,_to',
    '🍽️': 'eat_,_to', '🥤': 'drink_,_to', '🏫': 'school', '🏠': 'house', '🚗': 'car', '🎒': 'school_bag', '🧸': 'teddy_bear',
}


def mulberry():
    names = {n[3:-4] for n in git_names('mulberry-symbols', 'EN') if n.endswith('.svg')}
    words, emoji, missing, files = {}, {}, [], set()
    now = actuel(ASSETS / 'mulberry' / 'index.json')
    for table, target, key in ((WORDS, words, slug), (EMOJI_WORDS, emoji, lambda e: e)):
        for word, name in table.items():
            if key(word) in now.get('words' if target is words else 'emoji', {}): continue  # déjà une image : elle reste
            if name not in names:
                missing.append(name)
                continue
            file = re.sub(r'[^A-Za-z0-9_-]+', '_', name).strip('_').lower() + '.svg'
            target[key(word)] = file
            if file not in files:
                write(ASSETS / 'mulberry' / file, git_bytes('mulberry-symbols', f'EN/{name}.svg'))
                files.add(file)
    if words or emoji: print(f'Mots qui recevraient une image, à faire relire : {", ".join([*words, *emoji])}')
    words, emoji = {**now.get('words', {}), **words}, {**now.get('emoji', {}), **emoji}
    write(ASSETS / 'mulberry' / 'index.json', json.dumps({'words': words, 'emoji': emoji}, ensure_ascii=False, indent=0) + '\n')
    write(ASSETS / 'mulberry' / 'LICENSE.txt', git_bytes('mulberry-symbols', 'LICENSE.txt'))
    print(f'Mulberry : {len(files)} symboles nouveaux ({len(words)} mots, {len(emoji)} émojis). Introuvables : {missing}')
    return sorted(files)


# ---------- 3. Émojis OpenMoji (CC BY-SA 4.0) : ceux des écrans de l'application ----------
EMOJI_SOURCES = ['data.js', 'modules/ex-schedule.js', 'modules/content.js', 'modules/ex-emotions.js', 'modules/stories.js',
                 'modules/calm.js', 'modules/catalog.js']
EMOJI_RE = re.compile('(?:[\U0001F000-\U0001FAFF☀-➿⌀-⏿⬀-⯿■-◿]'
                      '(?:️|[\U0001F3FB-\U0001F3FF])?(?:‍[\U0001F000-\U0001FAFF☀-➿](?:️)?)*)')


def openmoji():
    known = {e['hexcode'] for e in json.loads(git_bytes('openmoji', 'data/openmoji.json'))}
    used = set()
    for name in EMOJI_SOURCES:
        used.update(EMOJI_RE.findall((ROOT / name).read_text(encoding='utf-8')))
    now = actuel(ASSETS / 'emoji' / 'index.json')
    index = {}
    for emo in sorted(used):
        if emo in now: continue
        for variant in (emo, emo.replace('️', '')):
            hexcode = '-'.join(f'{ord(c):X}' for c in variant)
            if hexcode in known:
                if not (ASSETS / 'emoji' / f'{hexcode}.svg').exists():
                    write(ASSETS / 'emoji' / f'{hexcode}.svg', git_bytes('openmoji', f'color/svg/{hexcode}.svg'))
                index[emo] = f'{hexcode}.svg'
                index[emo.replace('️', '')] = f'{hexcode}.svg'
                break
    write(ASSETS / 'emoji' / 'index.json', json.dumps({**now, **{k: v for k, v in index.items() if k not in now}}, ensure_ascii=False, indent=0))
    write(ASSETS / 'emoji' / 'LICENSE.txt', git_bytes('openmoji', 'LICENSE.txt'))
    files = sorted(set(index.values()))
    print(f'OpenMoji : {len(files)} émojis nouveaux sur {len(used)} trouvés dans les écrans de l’application.')
    return files


# ---------- 4. Icônes Lucide (ISC) pour l'espace adulte ----------
ICONS = {  # nom utilisé dans l'app -> fichier Lucide (certains noms ont changé chez Lucide)
    'activity': 'activity', 'clock': 'clock', 'timer': 'timer', 'mic': 'mic', 'play': 'play', 'square': 'square',
    'download': 'download', 'file-down': 'file-down', 'printer': 'printer', 'filter': 'funnel', 'trash-2': 'trash',
    'check-circle-2': 'circle-check', 'alert-triangle': 'triangle-exclamation-point', 'bar-chart-3': 'chart-column',
    'lock': 'lock', 'unlock': 'lock-open', 'info': 'info',
}


def lucide():
    lines = []
    for name, file in ICONS.items():
        svg = git_bytes('lucide', f'icons/{file}.svg').decode('utf-8')
        inner = re.sub(r'\s+', ' ', re.search(r'<svg[^>]*>(.*)</svg>', svg, re.S).group(1)).strip().replace("'", "\\'")
        lines.append(f"  '{name}': '{inner}',")
    # Seul le bloc PATHS est remplacé : le reste du fichier (icônes de la coque, fonctions) est écrit à la main (A21-33).
    target = ROOT / 'modules' / 'ui-icons.js'
    block = 'const PATHS = {\n' + '\n'.join(lines) + '\n};'
    source, found = re.subn(r'const PATHS = \{\n.*?\n\};', lambda _: block, target.read_text(encoding='utf-8'), count=1, flags=re.S)
    if found != 1:
        sys.exit('modules/ui-icons.js : bloc « const PATHS » introuvable, rien n’est changé.')
    write(target, source)
    write(ASSETS / 'LICENSE-lucide.txt', git_bytes('lucide', 'LICENSE'))
    print(f'Lucide : {len(ICONS)} icônes dans modules/ui-icons.js')


if __name__ == '__main__':
    if not VENDOR.exists():
        sys.exit('Dossier _vendor/ absent : clonez d’abord les dépôts (voir le début de scripts/build_assets.py).')
    fonts()
    mul = mulberry()
    emo = openmoji()
    lucide()
    manifest = actuel(ASSETS / 'manifest.json')
    for name, found in {
        'fonts': ['fonts/AtkinsonHyperlegibleNext-Regular.woff2', 'fonts/AtkinsonHyperlegibleNext-Bold.woff2'],
        'mulberry': [f'mulberry/{f}' for f in mul], 'emoji': [f'emoji/{f}' for f in emo],
    }.items():
        now = manifest.get(name, [])
        manifest[name] = now + [f for f in found if f not in now]
    write(ASSETS / 'manifest.json', json.dumps(manifest, indent=0) + '\n')
    for title, files in (('ajoutés', AJOUTES), ('complétés', COMPLETES), ('déjà là, différents, gardés tels quels', GARDES)):
        print(f'Fichiers {title} : {len(files)}{" — " + ", ".join(files[:10]) if files else ""}')
    for path, data in A_ECRIRE if ECRIRE else []:
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
    print('Écrit.' if ECRIRE else 'Rien n’est écrit. Pour ajouter ce qui manque : --ecrire')
