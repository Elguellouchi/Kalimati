# integrer-voix-validees.py — Lot AM : met dans l'application un son qu'Aziz a écouté et accepté, tel qu'il l'a entendu.
# Le son livré est le fichier écouté, octet pour octet. Seul le volume change, par pas de 1,5 dB, sans nouvelle compression
# (volume_sans_perte.py). Plus jamais de « loudnorm » ni de réencodage sur un son validé.
# Usage : python3 tools/integrer-voix-validees.py liste.json dossier-des-sons [--copier-seulement]
#   liste.json = [{ "id", "texte", "passage", "source" }] ; source = chemin du fichier écouté, dans le dossier.
#   Une entrée qui porte déjà « pas_1_5dB » garde ce réglage ; sinon il est calculé pour viser -21 LUFS.
# Met à jour voix/dr, voix/index.json (texte, « v ») et le registre tools/voix-validees.json, puis il reste à lancer :
#   node tools/empreintes-voix.mjs && node tools/mesurer-voix.mjs && node tools/test-lot-am.mjs
import hashlib, json, os, re, subprocess, sys
ICI = os.path.dirname(os.path.abspath(__file__)); APP = os.path.dirname(ICI)
sys.path.insert(0, ICI)
from volume_sans_perte import changer
REGISTRE = os.path.join(ICI, 'voix-validees.json'); INDEX = os.path.join(APP, 'voix', 'index.json')
sha = lambda b: hashlib.sha256(b).hexdigest()
son = lambda i: os.path.join(APP, 'voix', 'dr', i + '.mp3')
def souple(t):  # la même règle que speech.js (looseText)
    t = re.sub(r'\s+', ' ', re.sub(r'[.,!?:;«»…،؛؟"]', ' ', re.sub('[\u064B-\u0652\u0640]', '', t))).strip()
    return re.sub('[أإآٱ]', 'ا', t).replace('ى', 'ي').replace('ؤ', 'و').replace('ئ', 'ي')
def pas_pour(chemin):
    e = subprocess.run(['ffmpeg', '-hide_banner', '-i', chemin, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], capture_output=True, text=True).stderr
    return round((-21 - float(re.search(r'"input_i" : "([-\d.]+)"', e)[1])) / 1.5)  # mesure seulement, rien n'est réécrit
def main(liste, dossier):
    index = json.load(open(INDEX)); reg = json.load(open(REGISTRE)) if os.path.exists(REGISTRE) else {'homographes': {}, 'sons': []}
    sons = {x['id']: x for x in reg['sons']}; nouveaux = []
    for x in json.load(open(liste)):
        chemin = os.path.join(dossier, x['source']); brut = open(chemin, 'rb').read()
        if 'sha256_source' in x: assert sha(brut) == x['sha256_source'], ('le fichier écouté a changé', x['id'])
        pas = x.get('pas_1_5dB', None); pas = pas_pour(chemin) if pas is None else pas
        livre = changer(brut, pas) if pas else brut
        open(son(x['id']), 'wb').write(livre); index['dr'][x['id']] = x['texte']; nouveaux.append(x['id'])
        sons[x['id']] = {'id': x['id'], 'texte': x['texte'], 'passage': x['passage'], 'source': x['source'], 'sha256_source': sha(brut), 'pas_1_5dB': pas, 'sha256': sha(livre)}
    jumeaux(index, sons, reg['homographes'], nouveaux)
    reg['sons'] = list(sons.values()); index['v'] = [x['id'] for x in reg['sons'] if 'joue' not in x]
    json.dump(reg, open(REGISTRE, 'w'), ensure_ascii=False, indent=1); json.dump(index, open(INDEX, 'w'), ensure_ascii=False, indent=1)
    print(len(nouveaux), 'sons posés ;', len(reg['sons']), 'au registre')
# Un même mot joue un seul son : le son validé (celui de la carte « c-… » s'il y en a plusieurs) est copié sur ses jumeaux.
def jumeaux(index, sons, homographes, nouveaux):
    par = {}
    for i, t in index['dr'].items(): par.setdefault(souple(t), []).append(i)
    for t, ids in par.items():
        ids = [i for i in ids if i not in homographes.get(t, [])]
        v = [i for i in ids if i in sons]
        if not v or len(ids) < 2: continue
        neufs = [i for i in v if i in nouveaux and len(nouveaux) < len(sons)]
        chef = sorted(neufs or v, key=lambda i: (not i.startswith('c-'), 'joue' in sons[i], v.index(i)))[0]
        sons[chef].pop('joue', None); octets = open(son(chef), 'rb').read()
        for i in ids:
            if i == chef: continue
            if open(son(i), 'rb').read() != octets: print('  même son que', chef, ':', i, index['dr'][i]); open(son(i), 'wb').write(octets)
            if i in sons: sons[i]['joue'] = chef
if __name__ == '__main__': main(sys.argv[1], sys.argv[2])
