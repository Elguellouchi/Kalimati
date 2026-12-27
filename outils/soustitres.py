"""Prend les sous-titres publics de Wikitongues (CC BY-SA 4.0) en amazigh du Maroc, pour savoir quels mots sont dits et quand."""
import subprocess, pathlib, time
D = pathlib.Path(__file__).resolve().parent.parent / 'wikitongues'; D.mkdir(exist_ok=True)
for nom, n in (('anass_rif.rif', 17457), ('anass_rif.en', 17458), ('anass_rif.es', 17459)):
    p = subprocess.run(['curl', '-sSL', '--max-time', '60', '-A', 'open-audio-fetch/1.0', '-w', '\n%{http_code}', f'https://wikitongues.org/wp-json/gateway/v1/download/{n}'], capture_output=True)
    corps, code = p.stdout.rsplit(b'\n', 1); print(nom, code, len(corps)); 
    if code == b'200': (D / (nom + '.srt')).write_bytes(corps)
    time.sleep(2)
