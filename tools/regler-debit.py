#!/usr/bin/env python3
"""regler-debit.py : ramène une ancienne phrase en darija au débit choisi par Aziz le 24/12/2026 (« Vitesse 2 »).
Les phrases qu'il a acceptées à l'oreille font 7,5 lettres arabes par seconde. Les anciennes en faisaient 5,4.
Pour chaque son : trous ramenés à 0,12 s (0,25 s après une virgule ou un point), puis accélération de 1,4 au plus, même hauteur de voix, même volume.
La voix est recompressée UNE fois : partir du son brut, jamais d'un son déjà réglé. Un son accepté (tools/sons-valides.json) est refusé.
Usage : python3 tools/regler-debit.py DOSSIER_DES_SONS_BRUTS SORTIE id [id…]   puis node tools/empreintes-voix.mjs && node tools/mesurer-voix.mjs"""
import hashlib, json, os, re, subprocess, sys
import numpy as np
APP = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); H = 240; CIBLE = 7.5; MAXI = 1.4
PONCT = re.compile(r'[،.!؟?:…]\s*\S')

def lire(chemin):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', chemin, '-f', 's16le', '-ar', '24000', '-ac', '1', '-'], capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.int16).astype(np.float64) / 32768
def passer(y, filtre=None, sortie=None):
    a = ['ffmpeg', '-v', 'error', '-y', '-f', 's16le', '-ar', '24000', '-ac', '1', '-i', '-'] + (['-af', filtre] if filtre else [])
    a += ['-c:a', 'libmp3lame', '-b:a', '64k', '-compression_level', '0', '-ar', '24000', '-ac', '1', '-map_metadata', '-1', '-id3v2_version', '0', sortie] if sortie else ['-f', 's16le', '-ar', '24000', '-ac', '1', '-']
    r = subprocess.run(a, input=(np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes(), capture_output=True, check=True)
    return None if sortie else np.frombuffer(r.stdout, np.int16) / 32768
def force(y): return np.sqrt((y[:len(y) // H * H].reshape(-1, H) ** 2).mean(1))
def bornes(e): return np.where(e > max(.0012, e.max() * .03))[0]
def volume(y): e = force(y); return float(np.sqrt((e[e > max(.0012, e.max() * .1)] ** 2).mean()))
def lettres(texte):
    n = [len(re.sub(r'[^\u0621-\u064A\u0686\u06A4\u06AD]', '', m)) for m in texte.split()]
    return sum(3 if k == 1 else k for k in n)  # une lettre seule se dit par son nom : « م » = « mim »
def bords(e, s, z):
    """vrais bords du silence entre les tranches s et z. Un « ف », un « ه » ou un « ح » est 30 fois plus faible qu'une voyelle : sous le seuil de 3 %, il
    passait pour du silence et « حرف السين » perdait son « ف ». On suit donc le souffle collé au mot tant qu'il dépasse nettement le fond du silence."""
    seuil = max(e.max() * .005, float(np.percentile(e[s:z], 20)) * 2); u, v = s, z
    while u < z and e[u] > seuil: u += 1
    while v > u and e[v - 1] > seuil: v -= 1
    return u, v
def resserrer(y, cible, mini=.17):
    e = force(y); a = bornes(e); sortie = []; pos = 0
    for s, z in [(int(a[k]) + 1, int(a[k + 1])) for k in range(len(a) - 1) if a[k + 1] - a[k] - 1 >= mini * 100]:
        u, v = bords(e, s, z); n = max(int(cible * 24000), (u - s + z - v) * H + 960); R = (z - s) * H - n  # le souffle des mots reste entier, plus 0,04 s
        if R < 480: continue
        lo = max(s * H + int(cible * 8000), u * H); hi = min(z * H - int(cible * 8000), v * H) - R  # la coupe tombe à l'endroit le plus calme, avec un fondu de 10 ms
        c = min(range(lo, max(lo, hi) + 1, 120), key=lambda q: float(np.abs(y[q - 120:q + 240]).max() + np.abs(y[q + R - 120:q + R + 240]).max()))
        w = np.linspace(0, 1, 240); bout = y[pos:c + 240].copy(); bout[-240:] = bout[-240:] * (1 - w) + y[c + R:c + R + 240] * w
        sortie.append(bout); pos = c + R + 240
    return np.concatenate(sortie + [y[pos:]])
def regler(brut, texte, sortie, mini=1.05, vitesse=None):
    y0 = lire(brut); y = resserrer(y0, .25 if PONCT.search(texte) else .12); a = bornes(force(y))
    f = vitesse or float(np.clip(CIBLE / (lettres(texte) / ((a[-1] - a[0] + 1) / 100)), mini, MAXI)); z = passer(y, f'atempo={f:.4f}')
    passer(z * min(volume(y0) / volume(z), .97 / np.abs(z).max()), None, sortie); return f

if __name__ == '__main__':
    bruts, dossier, ids = sys.argv[1], sys.argv[2], sys.argv[3:]; os.makedirs(dossier, exist_ok=True)
    index = json.load(open(f'{APP}/voix/index.json', encoding='utf8'))['dr']; valides = json.load(open(f'{APP}/tools/sons-valides.json', encoding='utf8'))
    for i in ids:
        # une copie d'un son accepté, rangée sous un autre nom, est aussi un son accepté
        if i in valides or hashlib.sha256(open(f'{bruts}/{i}.mp3', 'rb').read()).hexdigest() in {e for _, e in valides.values()}: sys.exit(f'{i} : son accepté par Aziz, on n’y touche pas')
        print(i, index[i], f'x {regler(f"{bruts}/{i}.mp3", index[i], f"{dossier}/{i}.mp3"):.2f}')
