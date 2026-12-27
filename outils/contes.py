"""Prend les sons libres du projet MULOSIGE (SOAS, Londres), licence CC BY 4.0 lue sur chaque page le 27/12/2026 :
quatre contes de Fadma Tainsirt (Azilal) et « The Seagull » lu par Mohamed Amin Benamraoui (tarifit), avec leurs textes.
Garde une copie allégée de chaque son (mono, 24 kHz) et le texte des PDF. Une demande toutes les 8 secondes."""
import json, pathlib, subprocess, time, urllib.request
R = pathlib.Path(__file__).resolve().parent.parent; D = R / 'contes'; D.mkdir(exist_ok=True)
B = 'https://mulosige.soas.ac.uk/wp-content/uploads/2021/03/'
F = {'conte1.oga': 'Atlas-tale-1.oga', 'conte2.oga': 'Atlas-tale-2.oga', 'conte3.oga': 'Atlas-tale-3.oga', 'conte4.oga': 'Atlas-tale-4.oga',
     'seagull.mp3': '2-The-Seagull-Read-by-Mohamed-Amine-Benamraoui.mp3',
     'conte1.pdf': 'TALE-1-The-Witty-Shepheard-proofread.docx.pdf', 'conte2.pdf': 'TALE-2-Mlalija-the-Orphaned-Princess-proofread.docx1_.pdf',
     'conte3.pdf': 'TALE-3-Fawdent-the-Unwanted-Sister-proofread.docx.pdf', 'conte4.pdf': 'TALE-4-Zadraqa-the-Ruling-Bird-proofread.docx.pdf',
     'seagull.pdf': '2-The-Seagull-El-Oualid-Mimoun.pdf'}
res = {}
for n, u in F.items():
    try:
        q = urllib.request.Request(B + u, headers={'User-Agent': 'telechargement-ponctuel/1.0'})
        b = urllib.request.urlopen(q, timeout=120).read(); (D / n).write_bytes(b); res[n] = {'adresse': B + u, 'octets': len(b)}
    except Exception as e: res[n] = {'adresse': B + u, 'erreur': str(e)[:200]}
    print(n, res[n], flush=True); time.sleep(8)
for f in list(D.glob('*.oga')) + list(D.glob('*.mp3')):
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(f), '-ac', '1', '-ar', '24000', '-c:a', 'libopus', '-b:a', '48k', str(f.with_suffix('.opus'))], check=False)
    i = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,bit_rate:stream=codec_name,sample_rate,channels', '-of', 'json', str(f)], capture_output=True, text=True).stdout
    res[f.name]['fiche'] = json.loads(i or '{}'); f.unlink()
for f in D.glob('*.pdf'):
    subprocess.run(['pdftotext', '-layout', str(f), str(f.with_suffix('.txt'))], check=False)
    if f.stem == 'seagull': subprocess.run(['pdftoppm', '-r', '110', '-gray', '-jpeg', str(f), str(D / 'seagull-page')], check=False)
    f.unlink()
res['licence'] = 'CC BY 4.0. Attribution demandée : auteur, titre, et « Multilingual Locals and Significant Geographies: for a new approach to world literature funded by the European Research Council ». Pages : https://mulosige.soas.ac.uk/tamazight-tales/ et https://mulosige.soas.ac.uk/the-seagull/'
(R / 'contes_resultat.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), 'utf-8')
