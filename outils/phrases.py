"""Prend les phrases libres de phrases_liste.json (Common Voice 22, CC0 ; TOSD, Apache-2.0) et repère où commence et finit chaque mot.
Le repérage est une mesure (MMS_FA de torchaudio, puis le lecteur de tachelhit de MMS). Aucune voix n'est fabriquée."""
import json, subprocess, tarfile, time, pathlib, urllib.parse, os, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
PH = ROOT / 'phrases'; PH.mkdir(exist_ok=True)
UA = 'open-audio-fetch/1.0 (one-time download of freely licensed sentences)'
TMP = pathlib.Path(os.environ.get('RUNNER_TEMP', '/tmp'))
def get(u, f=None, maxi=600):
    for i in range(5):
        p = subprocess.run(['curl', '-sSL', '--fail', '--max-time', str(maxi), '-A', UA, u] + (['-o', str(f)] if f else []), capture_output=True)
        if p.returncode == 0: return p.stdout
        print('attente', p.stderr.decode()[-120:], flush=True); time.sleep(10 * (i + 1))
    raise RuntimeError(u)
L = json.loads((ROOT / 'phrases_liste.json').read_text('utf-8'))
H = 'https://huggingface.co/'
B = 'fsicoli/common_voice_22_0'
veut = {x['id']: x for x in L if x['src'] == 'cv' and not (PH / f"{x['cle']}.mp3").exists()}
if veut:
    def arbre(p): return json.loads(get(f'{H}api/datasets/{B}/tree/main/{p}'))
    tars = []
    for e in arbre('audio/zgh'):
        tars += [e] if e['type'] == 'file' else [x for x in arbre(e['path']) if x['type'] == 'file']
    for e in tars:
        if not any(s in e['path'] for s in ('other', 'validated', 'train', 'dev', 'test')): continue
        if not veut: break
        print(e['path'], e['size'], flush=True)
        f = TMP / pathlib.Path(e['path']).name; get(f"{H}datasets/{B}/resolve/main/{e['path']}", f)
        with tarfile.open(f) as t:
            for m in t:
                n = pathlib.PurePosixPath(m.name).name
                if m.isfile() and n in veut: (PH / f"{veut.pop(n)['cle']}.mp3").write_bytes(t.extractfile(m).read())
        f.unlink()
    print('pas trouvés :', list(veut), flush=True)
for x in L:
    if x['src'] != 'tosd' or list(PH.glob(x['cle'] + '.*')): continue
    d = json.loads(get(f"https://datasets-server.huggingface.co/rows?dataset=Tamazight-NLP%2FTOSD&config=default&split=train&offset={x['id']}&length=1"))
    r = d['rows'][0]; assert r['row_idx'] == int(x['id']) and r['row']['text'] == x['texte'], x
    s = r['row']['audio'][0]['src']; (PH / (x['cle'] + '.' + s.split('?')[0].rsplit('.', 1)[1])).write_bytes(get(s)); time.sleep(1)

import re, torch, torchaudio, numpy as np
from torchaudio.pipelines import MMS_FA
torch.set_num_threads(4)
TIF = dict(zip('ⴰⴱⴲⴳⴴⴵⴶⴷⴸⴹⴺⴻⴼⴽⴾⴿⵀⵁⵂⵃⵄⵅⵆⵇⵈⵉⵊⵋⵌⵍⵎⵏⵐⵑⵒⵓⵔⵕⵖⵗⵙⵚⵛⵜⵝⵞⵟⵠⵡⵢⵣⵤⵥⵯ',
    'a b b g g j j d d d d e f k k k h h h h \' kh kh q q i j j j l m n n n p u r r gh gh s s sh t t ch t v w y z z z w'.split(' ')))
def lat(w): return ''.join(TIF.get(c, '') for c in w)
def lire(f, sr=16000):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True)
    return torch.from_numpy(np.frombuffer(p.stdout, dtype=np.float32).copy())[None]
model = MMS_FA.get_model(with_star=False).eval(); D = MMS_FA.get_dict(star=None); INV = {v: k for k, v in D.items()}
def glouton(e): 
    a = e.argmax(-1).tolist(); r = [a[0]] + [y for x, y in zip(a, a[1:]) if x != y]; return ''.join(INV[i] for i in r if i != 0)
out = json.loads((ROOT / 'phrases_reperes.json').read_text('utf-8')) if (ROOT / 'phrases_reperes.json').exists() else {}
DEJA = set(out)
L = [x for x in L if x['cle'] not in DEJA]
print('nouvelles phrases :', len(L), flush=True)
def aligne(w, mots):
    with torch.inference_mode(): e, _ = model(w)
    e = torch.log_softmax(e, -1); T = e.shape[1]; pas = w.shape[1] / T / 16000
    tok = [D[c] for m in mots for c in m if c in D]
    al, sc = torchaudio.functional.forced_align(e, torch.tensor([tok], dtype=torch.int32), blank=0)
    sp = torchaudio.functional.merge_tokens(al[0], sc[0].exp())
    R, k = [], 0
    for m in mots:
        n = sum(c in D for c in m); S = sp[k:k + n]; k += n
        if S: R.append({'mot': m, 'debut': round(S[0].start * pas, 3), 'fin': round(S[-1].end * pas, 3), 'score': round(float(np.mean([s.score for s in S])), 3),
                        'lettres': [[INV[s.token], round(s.start * pas, 3), round(s.end * pas, 3), round(float(s.score), 2)] for s in S]})
    return R, glouton(e[0])
for x in L:
    f = next(iter(PH.glob(x['cle'] + '.*')), None)
    if not f: continue
    mots = [lat(m) for m in re.findall('[ⴰ-ⵯ]+', x['texte'])]
    try:
        w = lire(f); R, g = aligne(w, mots); out[x['cle']] = {'duree': round(w.shape[1] / 16000, 3), 'mots': R, 'entendu_lettres': g}
    except Exception as err: out[x['cle']] = {'erreur': repr(err)[:200]}
(ROOT / 'phrases_reperes.json').write_text(json.dumps(out, ensure_ascii=False, indent=0), 'utf-8')
del model
# Deuxième oreille : le lecteur de parole MMS réglé sur le tachelhit
try:
    from transformers import Wav2Vec2ForCTC, AutoProcessor
    M = 'facebook/mms-1b-all'
    for lg in ('shi', 'rif-script_latin', 'kab'):
        try:
            pr = AutoProcessor.from_pretrained(M, target_lang=lg); mo = Wav2Vec2ForCTC.from_pretrained(M, target_lang=lg, ignore_mismatched_sizes=True).eval()
        except Exception as err: print(lg, 'absent', repr(err)[:200], flush=True); continue
        def lis(w):
            i = pr(w[0].numpy(), sampling_rate=16000, return_tensors='pt')
            with torch.inference_mode(): return pr.decode(mo(**i).logits.argmax(-1)[0])
        for x in L:
            r = out.get(x['cle'], {})
            if 'mots' in r: r.setdefault('mms', {})[lg] = lis(lire(next(iter(PH.glob(x['cle'] + '.*')))))
        for f in [f for f in sorted((ROOT / 'sons').glob('*')) if 'sons/' + f.name not in DEJA]:
            out.setdefault('sons/' + f.name, {}).setdefault('mms', {})[lg] = lis(lire(f))
        print(lg, 'fini', flush=True)
        (ROOT / 'phrases_reperes.json').write_text(json.dumps(out, ensure_ascii=False, indent=0), 'utf-8')
except Exception as err: print('MMS lecteur', repr(err)[:300], flush=True)
