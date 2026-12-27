"""1) Prend deux enregistrements libres de l'UCLA Phonetics Lab Archive (CC BY-NC 2.0) et leurs pages. 2) Repère les mots des contes (contes/*.txt). Mesure seulement, aucune voix fabriquée."""
import json, pathlib, re, subprocess, time, urllib.request, urllib.robotparser, numpy as np
R = pathlib.Path(__file__).resolve().parent.parent; D = R / 'contes'; U = R / 'ucla'; U.mkdir(exist_ok=True)
UA = 'telechargement-ponctuel/1.0'; B = 'https://archive.phonetics.ucla.edu/'
def get(u): return urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': UA}), timeout=180).read()
journal = {}
rp = urllib.robotparser.RobotFileParser()
try: rob = get(B + 'robots.txt').decode('utf-8', 'replace'); rp.parse(rob.splitlines()); journal['robots'] = rob[:1500]
except urllib.error.HTTPError as e: journal['robots'] = f'HTTP {e.code}'; rp.parse([]) if e.code == 404 else rp.parse(['User-agent: *', 'Disallow: /'])
for n in ('tzm_word-list_1973_01', 'tzm_conversation_1980_01'):
    for ext in ('html', 'wav'):
        u = f'{B}Language/TZM/{n}.{ext}'
        if (U / f'{n}.html').exists() and ext == 'html' or (U / f'{n}.flac').exists() and ext == 'wav': continue
        if not rp.can_fetch(UA, u): journal[u] = 'refusé par robots.txt'; continue
        try: b = get(u)
        except Exception as e: journal[u] = str(e)[:200]; continue
        journal[u] = len(b); (U / f'{n}.{ext}').write_bytes(b); time.sleep(8)
    f = U / f'{n}.wav'
    if f.exists():
        ko = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(f), '-ac', '1', '-ar', '22050', '-sample_fmt', 's16', str(f.with_suffix('.flac'))]).returncode
        if ko: journal[n + ' début reçu'] = repr(f.read_bytes()[:600]); f.unlink(); f.with_suffix('.flac').unlink(missing_ok=True); continue
        f.unlink()
        journal[n] = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f.with_suffix('.flac'))], capture_output=True, text=True).stdout.strip()
(U / 'journal.json').write_text(json.dumps(journal, ensure_ascii=False, indent=1), 'utf-8'); print(journal, flush=True)

import torch, torchaudio
from torchaudio.pipelines import MMS_FA
torch.set_num_threads(4)
model = MMS_FA.get_model(with_star=False).eval(); DI = MMS_FA.get_dict(star=None); INV = {v: k for k, v in DI.items()}
def lire(f, sr=16000):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(f), '-ac', '1', '-ar', str(sr), '-f', 'f32le', '-'], capture_output=True, check=True)
    return torch.from_numpy(np.frombuffer(p.stdout, dtype=np.float32).copy())[None]
def emission(w):  # fenêtres de 24 s avec 3 s de marge de chaque côté
    P, M = 24 * 16000, 3 * 16000; out = []; N = w.shape[1]
    for a in range(0, N, P):
        u, v = max(0, a - M), min(N, a + P + M)
        with torch.inference_mode(): e, _ = model(w[:, u:v])
        e = torch.log_softmax(e[0], -1); g = (a - u) // 320; h = min(e.shape[0], g + (min(N, a + P) - a) // 320); out.append(e[g:h])
    return torch.cat(out)
def norm(m, conte):
    m = re.sub(r'[^a-zɣɛ\']', '', m.lower())
    if conte: m = re.sub(r'gu(?=[eiy])', 'g', m); m = m.replace('ɣ', 'gh').replace('x', 'kh').replace('c', 'sh').replace('ɛ', "'").replace('o', 'u')
    return ''.join(c for c in m if c in DI and c not in '-|*')
res = {}
for f in sorted(D.glob('*.opus')):
    t = (D / (f.stem + '.txt')) if f.stem.startswith('conte') else D / 'seagull_latin.txt'
    brut = t.read_text('utf-8').split(); mots = [(b, norm(b, f.stem.startswith('conte'))) for b in brut]; mots = [(b, m) for b, m in mots if m]
    w = lire(f); e = emission(w); pas = 0.02
    tok = [DI[c] for _, m in mots for c in m]
    al, sc = torchaudio.functional.forced_align(e[None], torch.tensor([tok], dtype=torch.int32), blank=0)
    sp = torchaudio.functional.merge_tokens(al[0], sc[0].exp()); k = 0; L = []
    for b, m in mots:
        S = sp[k:k + len(m)]; k += len(m)
        L.append([b, m, round(S[0].start * pas, 2), round(S[-1].end * pas, 2), round(float(np.mean([s.score for s in S])), 3)])
    a = e.argmax(-1).tolist(); ent = []; prev = 0
    for i, x in enumerate(a):
        if x != prev and x != 0: ent.append([INV[x], round(i * pas, 2)])
        prev = x
    res[f.stem] = {'duree': round(w.shape[1] / 16000, 2), 'mots': L, 'entendu': ent}; print(f.stem, len(L), float(np.mean([x[4] for x in L])), flush=True)
for f in sorted(U.glob('*.flac')):
    w = lire(f); e = emission(w); a = e.argmax(-1).tolist(); ent = []; prev = 0
    for i, x in enumerate(a):
        if x != prev and x != 0: ent.append([INV[x], round(i * 0.02, 2)])
        prev = x
    res[f.stem] = {'duree': round(w.shape[1] / 16000, 2), 'entendu': ent}
(R / 'contes_reperes.json').write_text(json.dumps(res, ensure_ascii=False), 'utf-8')
