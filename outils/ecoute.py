"""Contrôle des mots découpés : un programme de reconnaissance écrit ce qu'il entend, et dit si le mot attendu lui paraît
plus probable que tous les autres mots de nos cartes dans le même parler. Mesure seulement."""
import json, pathlib, subprocess, re, numpy as np, torch
from torchaudio.pipelines import MMS_FA
ROOT = pathlib.Path(__file__).resolve().parent.parent; D2 = ROOT / 'mots'
A = json.loads((D2 / 'attendus.json').read_text('utf-8')); AT, VOC = A['attendus'], A['mots_possibles']
src = (ROOT / 'outils/phrases.py').read_text('utf-8'); exec(src[src.index('TIF = dict'):src.index('def lire(')])
def lire(f, sr=16000):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True)
    x = np.frombuffer(p.stdout, dtype=np.float32).copy(); z = np.zeros(4800, np.float32); return torch.from_numpy(np.concatenate([z, x, z]))[None]
model = MMS_FA.get_model(with_star=False).eval(); D = MMS_FA.get_dict(star=None); INV = {v: k for k, v in D.items()}
ctc = torch.nn.CTCLoss(blank=0, reduction='none', zero_infinity=False)
out = {}
def lettres(m): return [D[c] for c in ''.join(lat(w) for w in re.findall('[ⴰ-ⵯ]+', m)) if c in D]
for n, x in AT.items():
    with torch.inference_mode(): e, _ = model(lire(D2 / n))
    e = torch.log_softmax(e, -1); g = e[0].argmax(-1).tolist(); g = ''.join(INV[i] for i, p in zip(g, [None] + g) if i != p and i)
    V = [v for v in VOC[x['parler']] if lettres(v)]
    if x['mot'] not in V: V.append(x['mot'])
    s = {}
    for v in V:
        t = lettres(v); s[v] = float(ctc(e.transpose(0, 1), torch.tensor([t]), torch.tensor([e.shape[1]]), torch.tensor([len(t)]))[0])
    o = sorted(s, key=s.get); at = ''.join(INV[i] for i in lettres(x['mot']))
    out[n] = {**x, 'attendu_lettres': at, 'entendu': g, 'rang': o.index(x['mot']) + 1, 'sur': len(o), 'ecart': round(s[[v for v in o if v != x['mot']][0]] - s[x['mot']], 2), 'premiers': o[:3]}
(ROOT / 'mots_entendus.json').write_text(json.dumps(out, ensure_ascii=False, indent=0), 'utf-8')
print(sum(v['rang'] == 1 for v in out.values()), 'sur', len(out), 'au premier rang', flush=True)
del model
try:
    from transformers import Wav2Vec2ForCTC, AutoProcessor
    M = 'facebook/mms-1b-all'
    pr = AutoProcessor.from_pretrained(M, target_lang='shi'); mo = Wav2Vec2ForCTC.from_pretrained(M, target_lang='shi', ignore_mismatched_sizes=True).eval()
    for n in out:
        i = pr(lire(D2 / n)[0].numpy(), sampling_rate=16000, return_tensors='pt')
        with torch.inference_mode(): out[n]['mms_shi'] = pr.decode(mo(**i).logits.argmax(-1)[0])
    (ROOT / 'mots_entendus.json').write_text(json.dumps(out, ensure_ascii=False, indent=0), 'utf-8')
except Exception as err: print('lecteur tachelhit', repr(err)[:300], flush=True)
