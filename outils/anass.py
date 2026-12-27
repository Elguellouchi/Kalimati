"""Prend le son de la vidéo libre « WIKITONGUES- Anass speaking Tarifit » (CC BY-SA 4.0, Wikitongues, Anass Sedrati) sur Wikimedia Commons,
garde seulement les passages qui contiennent nos mots, et repère où commence et finit chaque mot (mesure, aucune voix fabriquée)."""
import subprocess, json, pathlib, os, re, urllib.parse, importlib.util, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'wikitongues'; OUT.mkdir(exist_ok=True)
UA = 'open-audio-fetch/1.0 (one-time download of a freely licensed recording)'
def get(u, f=None):
    p = subprocess.run(['curl', '-sSL', '--fail', '--max-time', '600', '-A', UA, u] + (['-o', str(f)] if f else []), capture_output=True)
    if p.returncode: raise SystemExit(p.stderr.decode()[-300:])
    return p.stdout
T = 'File:WIKITONGUES- Anass speaking Tarifit.webm'
info = json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode({'action': 'query', 'titles': T, 'prop': 'imageinfo', 'iiprop': 'url|extmetadata|sha1|user', 'format': 'json', 'formatversion': '2', 'maxlag': '5'})))['query']['pages'][0]['imageinfo'][0]
m = info['extmetadata']; c = lambda k: re.sub('<[^>]+>', ' ', m.get(k, {}).get('value', '')).strip()
fiche = {'page': 'https://commons.wikimedia.org/wiki/' + T.replace(' ', '_'), 'licence': c('LicenseShortName'), 'licence_url': c('LicenseUrl'), 'auteur': c('Artist'), 'date': c('DateTimeOriginal'), 'sha1': info['sha1']}
print(fiche, flush=True); assert 'BY-SA 4.0' in fiche['licence']
V = pathlib.Path(os.environ.get('RUNNER_TEMP', '/tmp')) / 'v.webm'
if not (OUT / 'anass.opus').exists():
    get(info['url'].split('?')[0], V); subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', str(V), '-vn', '-c:a', 'copy', str(OUT / 'anass.opus')], check=True)
import torch, torchaudio, numpy as np
from torchaudio.pipelines import MMS_FA
L = {'01': (0.7, 3.1, 'aytma suytma azul khawem'), '03': (5.0, 8.0, "necc ruxa aq ayi di habana"), '05': (13.2, 22.7, 'lmuhim kuba ijjen tamurt tesbeh attas ghar negh tfusht ghar negh rebhar ghar negh attas n temsrayin d ishnan'),
     '06': (22.3, 29.2, "masha 'awed tugha ghar negh shwayt n timuqrisin ak lmakla"), '07': (28.7, 31.3, 'attas n timuqrisin ak lmakla'), '08': (31.4, 36.3, 'minzi iqseh shwayt rhar kh yewdan danita'),
     '13': (59.7, 69.3, "di shu'iya dini 'awed sha n rhajet d isebhanen sha n hajet mashi lemlih"), '14': (68.7, 73.3, "masha lmuhim d ijjen lfikra 'awed"), '17': (81.9, 86.2, "u l'utla tesbeh attas danita"), '19': (89.0, 92.8, "u 'awed kurshi tugha mlih"), '24': (122.7, 126.8, 'lmuhim marhba ziwem di kuba'), '25': (126.2, 130.0, 'tanemmirt i kenniw marra tqad awem')}
model = MMS_FA.get_model(with_star=False).eval(); D = MMS_FA.get_dict(star=None); INV = {v: k for k, v in D.items()}
res = {'fiche': fiche}
for k, (a, b, t) in L.items():
    t = t.replace('x', 'kh').replace('cc', 'sh')
    p = subprocess.run(['ffmpeg', '-v', 'error', '-ss', str(a), '-to', str(b), '-i', str(OUT / 'anass.opus'), '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True, check=True)
    w = torch.from_numpy(np.frombuffer(p.stdout, dtype=np.float32).copy())[None]; mots = t.split()
    with torch.inference_mode(): e, _ = model(w)
    e = torch.log_softmax(e, -1); pas = w.shape[1] / e.shape[1] / 16000
    al, sc = torchaudio.functional.forced_align(e, torch.tensor([[D[x] for m in mots for x in m]], dtype=torch.int32), blank=0)
    sp = torchaudio.functional.merge_tokens(al[0], sc[0].exp()); R, i = [], 0
    for mo in mots:
        S = sp[i:i + len(mo)]; i += len(mo)
        R.append({'mot': mo, 'debut': round(a + S[0].start * pas, 3), 'fin': round(a + S[-1].end * pas, 3), 'score': round(float(np.mean([s.score for s in S])), 3), 'lettres': [[INV[s.token], round(a + s.start * pas, 3), round(a + s.end * pas, 3), round(float(s.score), 2)] for s in S]})
    g = e[0].argmax(-1).tolist(); g = ''.join(INV[x] for x, y in zip(g, [None] + g) if x != y and x)
    res[k] = {'texte': t, 'mots': R, 'entendu_lettres': g}
(OUT / 'anass_reperes.json').write_text(json.dumps(res, ensure_ascii=False, indent=0), 'utf-8')
