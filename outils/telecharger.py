"""Télécharge les enregistrements libres de liste.json, relit leur licence à la source, et garde l'auteur à côté de chaque son.
Rien d'autre : aucun site de Kalimati n'est ouvert."""
import json, re, time, urllib.parse, urllib.request, pathlib, hashlib
UA = {'User-Agent': 'open-audio-fetch/1.0 (one-time download of freely licensed recordings)'}
ROOT = pathlib.Path(__file__).resolve().parent.parent
SONS = ROOT / 'sons'; SONS.mkdir(exist_ok=True)

def get(url, tries=4):
    for i in range(tries):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return r.read(), r.headers.get('content-type', '')
        except Exception as e:
            err = e; time.sleep(5 * (i + 1))
    raise err

cache, resultat = {}, []
for x in json.loads((ROOT / 'liste.json').read_text('utf-8')):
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
            url = info['url']; ext = url.rsplit('.', 1)[1].lower()
            data, _ = get(url)
        elif 'datasets-server' in url:
            row = json.loads(get(url)[0])['rows'][0]
            y['lu_a_la_source'] = {k: v for k, v in row['row'].items() if isinstance(v, (str, int, float, bool)) or v is None}
            y['lu_a_la_source']['row_idx'] = row['row_idx']
            audio = next(v for v in row['row'].values() if isinstance(v, list) and v and isinstance(v[0], dict) and 'src' in v[0])[0]
            data, ct = get(audio['src']); ext = 'mp3' if 'mpeg' in audio.get('type', ct) else audio['src'].split('?')[0].rsplit('.', 1)[1]
        else:
            if url not in cache:
                data, _ = get(url); nom = 'ucla-' + url.rsplit('/', 1)[1]; (SONS / nom).write_bytes(data); cache[url] = nom
            y['son'] = 'sons/' + cache[url]; resultat.append(y); continue
        nom = f"{x['id']}.{ext}"; (SONS / nom).write_bytes(data)
        y['son'] = 'sons/' + nom; y['octets'] = len(data); y['sha256'] = hashlib.sha256(data).hexdigest()
        time.sleep(1)
    except Exception as e:
        y['erreur'] = f'{type(e).__name__}: {e}'
    resultat.append(y)
(ROOT / 'resultat.json').write_text(json.dumps(resultat, ensure_ascii=False, indent=1), 'utf-8')
print(sum('erreur' not in y for y in resultat), 'sur', len(resultat))
for y in resultat:
    if 'erreur' in y: print(y['id'], y['erreur'])
