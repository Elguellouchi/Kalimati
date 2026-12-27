"""Télécharge les enregistrements libres de liste.json, relit leur licence à la source, et garde l'auteur à côté de chaque son.
Rien d'autre : aucun site de Kalimati n'est ouvert."""
import json, re, subprocess, time, threading, concurrent.futures as cf, urllib.parse, urllib.request, pathlib, hashlib
UA = {'User-Agent': 'open-audio-fetch/1.0 (one-time download of freely licensed recordings)'}
ROOT = pathlib.Path(__file__).resolve().parent.parent
SONS = ROOT / 'sons'; SONS.mkdir(exist_ok=True)

def get(url, tries=3, maxi=60):
    # curl avec une durée totale maximale : une page lente ne bloque plus tout le travail.
    for i in range(tries):
        p = subprocess.run(['curl', '-sSL', '--fail', '--connect-timeout', '10', '--max-time', str(maxi), '-A', UA['User-Agent'], '-w', '%{stderr}%{http_code}', url], capture_output=True)
        if p.returncode == 0:
            return p.stdout, ''
        err = p.stderr.decode()[-160:]; print('   essai', i + 1, err, url[:110], flush=True); time.sleep(4 * (i + 1))
    raise RuntimeError(err)

cache, verrou = {}, threading.Lock()

def un(x):
    y = dict(x)
    try:
        url = x['url']
        if 'upload.wikimedia.org' in url:
            titre = urllib.parse.unquote(x['page'].split('/wiki/')[1])
            api = 'https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'titles': titre, 'prop': 'imageinfo',
                'iiprop': 'url|extmetadata|size|sha1|user', 'format': 'json', 'formatversion': '2'})
            info = json.loads(get(api)[0])['query']['pages'][0]['imageinfo'][0]
            m = info['extmetadata']
            clean = lambda k: re.sub(r'<[^>]+>', ' ', m.get(k, {}).get('value', '')).strip()
            y['lu_a_la_source'] = {'licence': clean('LicenseShortName'), 'licence_url': clean('LicenseUrl'), 'auteur': clean('Artist'),
                'description': clean('ImageDescription'), 'date': clean('DateTimeOriginal'), 'mis_en_ligne_par': info.get('user'), 'sha1': info.get('sha1')}
            url = info['url']; ext = url.split('?')[0].rsplit('.', 1)[1].lower()
            data, _ = get(url); time.sleep(0.5)
        elif 'datasets-server' in url:
            row = json.loads(get(url)[0])['rows'][0]
            y['lu_a_la_source'] = {k: v for k, v in row['row'].items() if isinstance(v, (str, int, float, bool)) or v is None}
            y['lu_a_la_source']['row_idx'] = row['row_idx']
            audio = next(v for v in row['row'].values() if isinstance(v, list) and v and isinstance(v[0], dict) and 'src' in v[0])[0]
            data, _ = get(audio['src']); ext = audio['src'].split('?')[0].rsplit('.', 1)[1]
        else:
            if url not in cache:
                data, _ = get(url, maxi=300); nom = 'ucla-' + url.rsplit('/', 1)[1]; (SONS / nom).write_bytes(data); cache[url] = nom
            y['son'] = 'sons/' + cache[url]; return y
        nom = f"{x['id']}.{ext}"; (SONS / nom).write_bytes(data)
        y['son'] = 'sons/' + nom; y['octets'] = len(data); y['sha256'] = hashlib.sha256(data).hexdigest()
    except Exception as e:
        y['erreur'] = f'{type(e).__name__}: {e}'
    print(y['id'], y.get('erreur', 'ok'), flush=True)
    return y

liste = json.loads((ROOT / 'liste.json').read_text('utf-8'))
def site(x): return 'wm' if 'wikimedia' in x['url'] else 'hf' if 'huggingface' in x['url'] else 'ucla'
fait = {}
def serie(nom):
    for x in liste:
        if site(x) == nom: fait[x['id']] = un(x)
with cf.ThreadPoolExecutor(3) as ex: list(ex.map(serie, ['wm', 'hf', 'ucla']))
resultat = [fait[x['id']] for x in liste]
(ROOT / 'resultat.json').write_text(json.dumps(resultat, ensure_ascii=False, indent=1), 'utf-8')
print(sum('erreur' not in y for y in resultat), 'sur', len(resultat))
for y in resultat:
    if 'erreur' in y: print(y['id'], y['erreur'])
