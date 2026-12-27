"""UCLA Phonetics Lab Archive (CC BY-NC 2.0), page https://archive.phonetics.ucla.edu/Language/TZM/tzm.html : prend les deux mp3 que la page affiche, garde une copie légère, repère les mots écrits. Mesure seulement."""
import json, pathlib, re, subprocess, time, html, numpy as np
R = pathlib.Path(__file__).resolve().parent.parent; U = R / 'ucla'; B = 'https://archive.phonetics.ucla.edu/Language/TZM/'
J = json.loads((U / 'journal.json').read_text('utf-8'))
for n in ('tzm_word-list_1973_01', 'tzm_conversation_1980_01'):
    f = U / (n + '.mp3')
    p = subprocess.run(['curl', '-sSL', '--fail', '--max-time', '300', '-A', 'telechargement-ponctuel/1.0', B + n + '.mp3', '-o', str(f)], capture_output=True, text=True); time.sleep(8)
    J[B + n + '.mp3'] = p.stderr[-200:] if p.returncode else f.stat().st_size
    if p.returncode: f.unlink(missing_ok=True); continue
    if f.read_bytes()[:7] == b'version': J[n + '.mp3 début'] = f.read_text()[:200]; f.unlink(); continue
    k = subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(f), '-ac', '1', '-ar', '24000', '-c:a', 'libopus', '-b:a', '56k', str(U / (n + '.opus'))], capture_output=True, text=True)
    J[n] = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,bit_rate:stream=sample_rate,channels', '-of', 'json', str(f)], capture_output=True, text=True).stdout; f.unlink()
(U / 'journal.json').write_text(json.dumps(J, ensure_ascii=False, indent=1), 'utf-8'); print(J, flush=True)
src = (R / 'outils/aligne_contes.py').read_text('utf-8'); exec(src[src.index('import torch, torchaudio'):src.index('def norm(')])
def norm(m):
    for a, b in (('ǃ', ''), ('ː', ''), ('̱', ''), ('θ', 't'), ('ð', 'd'), ('β', 'b'), ('ɣ', 'gh'), ('x', 'kh'), ('š', 'sh'), ('č', 'ch'), ('ǰ', 'j'), ('ž', 'j'), ('ʕ', "'"), ('є', "'"), ('ɛ', 'e'), ('ḥ', 'h'), ('ṭ', 't'), ('ṣ', 's'), ('ẓ', 'z'), ('ṛ', 'r'), ('ɡ', 'g'), ('ʷ', 'w'), ('ə', ''), ('ã', 'a'), ('õ', 'o'), ('ẽ', 'e'), ('ɔ', 'o'), ('ʊ', 'u'), ('ç', 'sh'), ('ʔ', '')): m = m.replace(a, b)
    return ''.join(c for c in m.lower() if c in DI and c not in '-|*')
res = {}
for n in ('tzm_word-list_1973_01', 'tzm_conversation_1980_01'):
    f = U / (n + '.opus')
    if not f.exists(): continue
    t = html.unescape(re.sub('<[^>]+>', '|', (U / (n + '.html')).read_text('utf-8', 'replace'))); t = re.sub(r'[|\s]*\|[|\s]*', '|', t)
    w = lire(f); e = emission(w); a = e.argmax(-1).tolist(); ent = []; prev = 0
    for i, x in enumerate(a):
        if x != prev and x != 0: ent.append([INV[x], round(i * .02, 2)])
        prev = x
    res[n] = {'duree': round(w.shape[1] / 16000, 2), 'entendu': ent}
    if 'conversation' in n:
        L = re.findall(r'\|(\d+)\|([^|]*)\|([^|]*)\|([^|]*)', t); mots = []
        for num, qui, mot, _ in L:
            for b in re.sub(r'\([lL]au.h\)|lau.h', ' ', mot).split():
                m = norm(b)
                if m: mots.append((num, qui[:1], b, m))
        tok = [DI[c] for x in mots for c in x[3]]
        al, sc = torchaudio.functional.forced_align(e[None], torch.tensor([tok], dtype=torch.int32), blank=0); sp = torchaudio.functional.merge_tokens(al[0], sc[0].exp()); k = 0; Q = []
        for num, qui, b, m in mots:
            S = sp[k:k + len(m)]; k += len(m); Q.append([num, qui, b, m, round(S[0].start * .02, 2), round(S[-1].end * .02, 2), round(float(np.mean([s.score for s in S])), 3)])
        res[n]['mots'] = Q; print(n, len(Q), float(np.mean([x[6] for x in Q])), flush=True)
(R / 'ucla_reperes.json').write_text(json.dumps(res, ensure_ascii=False), 'utf-8')
# relancé : l'envoi du résultat avait croisé un autre envoi
