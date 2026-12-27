"""Relève les TEXTES (sans le son) de Common Voice en amazigh (CC0), avec la tranche d'âge et l'accent déclarés,
et les fiches de présentation des jeux déjà utilisés. Une demande par seconde."""
import json, subprocess, time, pathlib
ROOT = pathlib.Path(__file__).resolve().parent.parent
D = ROOT / 'textes'; D.mkdir(exist_ok=True)
UA = 'open-audio-fetch/1.0 (one-time listing of freely licensed sentences)'
def get(u, brut=False):
    time.sleep(1)
    p = subprocess.run(['curl', '-sSL', '-w', '\n%{http_code}', '--max-time', '90', '-A', UA, u], capture_output=True)
    corps, code = p.stdout.rsplit(b'\n', 1)
    print(code.decode(), len(corps), u, flush=True)
    return corps if code == b'200' else None
H = 'https://huggingface.co/'
for ds in ('Tamazight-NLP/TOSD', 'MathematicianNLPer/commonvoice-tamazight', 'sarulab-speech/commonvoice22_sidon', 'fsicoli/common_voice_22_0', 'fsicoli/common_voice_21_0'):
    b = get(f'{H}datasets/{ds}/raw/main/README.md')
    if b: (D / (ds.replace('/', '__') + '.README.md')).write_bytes(b)
b = get(f'{H}api/datasets/sarulab-speech/commonvoice22_sidon/tree/main?recursive=false')
if b: (D / 'sidon_tree.json').write_bytes(b)
for v in ('22_0', '21_0'):
    for lg in ('zgh', 'shi', 'rif', 'tzm', 'ber'):
        b = get(f'{H}api/datasets/fsicoli/common_voice_{v}/tree/main/transcript/{lg}')
        if b: (D / f'cv{v}_{lg}_tree.json').write_bytes(b)
        for s in ('validated', 'train', 'dev', 'test', 'other'):
            if not b: break
            t = get(f'{H}datasets/fsicoli/common_voice_{v}/resolve/main/transcript/{lg}/{s}.tsv')
            if t: (D / f'cv{v}_{lg}_{s}.tsv').write_bytes(t)
b = get('https://datasets-server.huggingface.co/splits?dataset=sarulab-speech%2Fcommonvoice22_sidon')
if b: (D / 'sidon_splits.json').write_bytes(b)
