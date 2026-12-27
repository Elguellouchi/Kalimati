"""Relève le TEXTE (sans le son) de deux jeux de phrases amazighes sous licence libre, pour savoir quels mots y sont dits.
TOSD (Apache-2.0) et Common Voice (CC0). Une demande par seconde."""
import json, subprocess, time, urllib.parse, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
UA = 'open-audio-fetch/1.0 (one-time listing of freely licensed sentences)'
def get(u):
    for i in range(6):
        p = subprocess.run(['curl', '-sSL', '--fail', '--max-time', '60', '-A', UA, u], capture_output=True)
        if p.returncode == 0: return json.loads(p.stdout)
        print('attente', p.stderr.decode()[-100:], flush=True); time.sleep(15 * (i + 1))
    raise SystemExit('trop de refus : ' + u)
B = 'https://datasets-server.huggingface.co/'
out = {}
for ds in ('Tamazight-NLP/TOSD', 'MathematicianNLPer/commonvoice-tamazight'):
    q = urllib.parse.quote(ds, safe='')
    L = []
    for s in get(f'{B}splits?dataset={q}')['splits']:
        off = 0
        while True:
            d = get(f"{B}rows?dataset={q}&config={s['config']}&split={s['split']}&offset={off}&length=100")
            for r in d['rows']:
                L.append({'config': s['config'], 'split': s['split'], 'i': r['row_idx'], **{k: v for k, v in r['row'].items() if isinstance(v, (str, int, float))}})
            off += 100; time.sleep(1)
            if off >= d['num_rows_total']: break
        print(ds, s['config'], s['split'], off, len(L), flush=True)
    out[ds] = L
(ROOT / 'textes.json').write_text('{\n' + ',\n'.join(json.dumps(k) + ': [\n' + ',\n'.join(json.dumps(x, ensure_ascii=False) for x in v) + '\n]' for k, v in out.items()) + '\n}', 'utf-8')
