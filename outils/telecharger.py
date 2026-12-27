"""Télécharge les enregistrements libres de liste.json, relit leur licence à la source, et garde l'auteur à côté de chaque son.
Rien d'autre : aucun site de Kalimati n'est ouvert."""
import json, re, subprocess, time, threading, concurrent.futures as cf, urllib.parse, urllib.request, pathlib, hashlib
UA = {'User-Agent': 'open-audio-fetch/1.0 (one-time download of freely licensed recordings)'}
ROOT = pathlib.Path(__file__).resolve().parent.parent
SONS = ROOT / 'sons'; SONS.mkdir(exist_ok=True)

def get(url, tries=4, maxi=60):
    # curl avec une durée totale maximale. Quand un site répond « trop de demandes » (429), on attend le temps qu'il indique.
    for i in range(tries):
        p = subprocess.run(['curl', '-sSL', '--fail', '--connect-timeout', '10', '--max-time', str(maxi), '-A', UA['User-Agent'], '-w', '%{stderr}%{http_code} retry-after=%header{retry-after}', url], capture_output=True)
        if p.returncode == 0:
            return p.stdout, ''
        err = p.stderr.decode()[-160:]; m = re.search(r'retry-after=(\d+)', err)
        attente = min(int(m.group(1)) + 5, 900) if m else (30 * (i + 1) if '429' in err else 4 * (i + 1))
        print('   essai', i + 1, err.replace('\n', ' '), 'attente', attente, url[:110], flush=True)
        if i + 1 < tries: time.sleep(attente)
    raise RuntimeError(err)

cache, verrou = {}, threading.Lock()
RES = ROOT / 'resultat.json'
deja = {y['id']: y for y in json.loads(RES.read_text('utf-8'))} if RES.exists() else {}
fiches = {}

def fiches_commons(xs):
    # Une seule demande pour 15 fichiers (licence, auteur, adresse), au lieu d'une par fichier.
    titres = [urllib.parse.unquote(x['page'].split('/wiki/')[1]).replace('_', ' ') for x in xs]
    for i in range(0, len(titres), 15):
        api = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'titles': '|'.join(titres[i:i + 15]), 'prop': 'imageinfo',
            'iiprop': 'url|extmetadata|size|sha1|user', 'format': 'json', 'formatversion': '2', 'maxlag': '5'})
        for p in json.loads(get(api)[0])['query']['pages']:
            if p.get('imageinfo'): fiches[p['title']] = p['imageinfo'][0]
        time.sleep(5)

def un(x):
    y = dict(x)
    if 'erreur' not in deja.get(x['id'], {'erreur': 1}) and (ROOT / deja[x['id']]['son']).exists():
        return deja[x['id']]
    try:
        url = x['url']
        if 'upload.wikimedia.org' in url:
            info = fiches[urllib.parse.unquote(x['page'].split('/wiki/')[1]).replace('_', ' ')]
            m = info['extmetadata']
            clean = lambda k: re.sub(r'<[^>]+>', ' ', m.get(k, {}).get('value', '')).strip()
            y['lu_a_la_source'] = {'licence': clean('LicenseShortName'), 'licence_url': clean('LicenseUrl'), 'auteur': clean('Artist'),
                'description': clean('ImageDescription'), 'date': clean('DateTimeOriginal'), 'mis_en_ligne_par': info.get('user'), 'sha1': info.get('sha1')}
            url = info['url'].split('?')[0]; ext = url.rsplit('.', 1)[1].lower()
            ancien = SONS / f"{x['id']}.{ext}"
            if ancien.exists() and hashlib.sha1(ancien.read_bytes()).hexdigest() == info.get('sha1'):
                data = ancien.read_bytes()
            else:
                data, _ = get(url); time.sleep(20)
            if hashlib.sha1(data).hexdigest() != info.get('sha1'): raise RuntimeError('fichier différent de celui de Commons')
        elif 'datasets-server' in url:
            row = json.loads(get(url)[0])['rows'][0]
            y['lu_a_la_source'] = {k: v for k, v in row['row'].items() if isinstance(v, (str, int, float, bool)) or v is None}
            y['lu_a_la_source']['row_idx'] = row['row_idx']
            audio = next(v for v in row['row'].values() if isinstance(v, list) and v and isinstance(v[0], dict) and 'src' in v[0])[0]
            data, _ = get(audio['src']); ext = audio['src'].split('?')[0].rsplit('.', 1)[1]
        else:
            if url not in cache:
                data, _ = get(url, maxi=300); nom = 'ucla-' + url.rsplit('/', 1)[1]
                if len(data) < 2000: raise RuntimeError('le site ne donne pas le son : ' + data[:60].decode('utf-8', 'replace'))
                (SONS / nom).write_bytes(data); cache[url] = nom
            y['son'] = 'sons/' + cache[url]; return y
        nom = f"{x['id']}.{ext}"; (SONS / nom).write_bytes(data)
        y['son'] = 'sons/' + nom; y['octets'] = len(data); y['sha256'] = hashlib.sha256(data).hexdigest()
    except Exception as e:
        y['erreur'] = f'{type(e).__name__}: {e}'
    print(y['id'], y.get('erreur', 'ok'), flush=True)
    return y

liste = json.loads((ROOT / 'liste.json').read_text('utf-8'))
def site(x): return 'wm' if 'wikimedia' in x['url'] else 'hf' if 'huggingface' in x['url'] else 'ucla'
fait = dict(deja)
def garder():
    with verrou:
        r = [fait[x['id']] for x in liste if x['id'] in fait]
        RES.write_text(json.dumps(r, ensure_ascii=False, indent=1), 'utf-8')
    return r
def serie(nom):
    xs = [x for x in liste if site(x) == nom]
    if nom == 'wm':
        try: fiches_commons([x for x in xs if 'son' not in deja.get(x['id'], {})])
        except Exception as e: print('fiches Commons', e, flush=True)
    for x in xs: fait[x['id']] = un(x); garder()
for f in SONS.glob('ucla-*'):
    if f.stat().st_size < 2000: f.unlink()
with cf.ThreadPoolExecutor(3) as ex: list(ex.map(serie, ['wm', 'hf', 'ucla']))
resultat = garder()
print(sum('erreur' not in y for y in resultat), 'sur', len(liste))
for y in resultat:
    if 'erreur' in y: print(y['id'], y['erreur'])
