# raccourcir-silences.py — raccourcit les silences trop longs au milieu d'une phrase darija, SANS recompresser la voix.
# On retire des trames mp3 entières au milieu du silence, puis on range à nouveau les données des trames gardées : la voix reste la même,
# échantillon par échantillon. Le contrôle est fait sur chaque fichier avant de l'écrire. Un son accepté par Aziz n'est JAMAIS touché.
# Usage : python3 tools/raccourcir-silences.py [--ecrire] [id…]   puis   node tools/empreintes-voix.mjs && node tools/mesurer-voix.mjs
# Réglage : silence de plus de 0,30 s ramené à 0,20 s (0,35 s si la phrase a une virgule ou un point au milieu), comme dans les phrases qu'il a acceptées
# (la moitié sous 0,15 s, 95 % sous 0,33 s). Il faut ffmpeg et numpy.
import json, os, re, subprocess, sys
import multiprocessing as mp
import numpy as np

APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
H = 240  # 10 ms à 24 kHz

BR2=[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160]
SR2={2:[22050,24000,16000]}
def lire(b):
    """[(entête 4 octets, info 9 octets, données)] ; les données de chaque trame sont remises bout à bout, sans la réserve."""
    i=0;T=[];res=b''
    if b[:3]==b'ID3':i=10+((b[6]<<21)|(b[7]<<14)|(b[8]<<7)|b[9])
    premiere=True
    while i+4<=len(b):
        if b[i:i+3]==b'TAG':break
        assert b[i]==0xFF and (b[i+1]&0xE0)==0xE0,('trame perdue',i,len(b))
        ver=(b[i+1]>>3)&3;lay=(b[i+1]>>1)&3;br=b[i+2]>>4;sr=(b[i+2]>>2)&3
        assert ver==2 and lay==1 and 0<br<15 and sr==1 and (b[i+1]&1) and (b[i+3]>>6)==3,('format',ver,lay,br,sr,b[i+3]>>6)
        n=72*BR2[br]*1000//24000+((b[i+2]>>1)&1);tete=b[i:i+4];info=b[i+4:i+13];corps=b[i+13:i+n]
        if len(corps)<n-13:break
        if premiere and b[i+13:i+17] in (b'Xing',b'Info'):T.append(dict(etiquette=b[i:i+n]));i+=n;premiere=False;continue
        premiere=False
        mdb=info[0];v=int.from_bytes(info,'big')  # main_data_begin 8 bits, private 1 bit (mono), part2_3_length 12 bits
        long=(v>>(72-9-12))&4095
        need=(long+7)//8
        src=(res[len(res)-mdb:] if mdb else b'')+corps
        ok=mdb<=len(res)
        assert len(src)>=need,('données trop courtes',len(src),need)
        T.append(dict(tete=tete,info=info,data=src[:need] if ok else None,br=br,mdb=mdb,long=long))
        res=(res+corps)[-255:];i+=n
    return T
def ecrire(T,br=None):
    """range les trames : la réserve ne dépasse jamais 255 octets. Si une trame ne tient pas, tout le fichier passe au débit
    au-dessus (débit constant, comme l'original) : les données de la voix ne changent pas, il y a seulement plus de place."""
    if br is None:
        for br in range(max(t.get('br',0) for t in T),15):
            o,monte=ecrire(T,br)
            if not monte:return o,br
        raise AssertionError('trop gros')
    out=bytearray();slots=[];flux=bytearray();pos=0;monte=0  # flux = toutes les données ; slots = (début, taille) dans flux
    lib=0  # octets libres à la fin du flux déjà alloué
    trames=[];tag=None
    if T and 'etiquette' in T[0]:tag=T[0]['etiquette'];T=T[1:]
    for t in T:
        d=t['data'];mdb=min(lib,255)
        if lib>255:flux+=b'\0'*(lib-255)  # bourrage : octets que personne ne lit
        b=br or t['br']
        taille=72*BR2[b]*1000//24000-13
        if mdb+taille<len(d):return b'',1
        flux+=d;lib=mdb+taille-len(d)
        tete=bytearray(t['tete']);tete[2]=(b<<4)|(tete[2]&0x0D);info=bytearray(t['info']);info[0]=mdb
        trames.append((bytes(tete),bytes(info),taille))
    flux+=b'\0'*lib;p=0
    for te,inf,ta in trames:out+=te+inf+flux[p:p+ta];p+=ta
    assert p==len(flux),(p,len(flux))
    if tag:  # l'étiquette du début dit le nombre de trames et d'octets, et ce qu'il faut sauter au début et à la fin : on la remet à jour
        tag=bytearray(tag);q=13+4;drap=int.from_bytes(tag[q:q+4],'big');q+=4
        if drap&1:tag[q:q+4]=len(trames).to_bytes(4,'big');q+=4
        if drap&2:tag[q:q+4]=(len(tag)+len(out)).to_bytes(4,'big');q+=4
        if drap&4:q+=100
        if drap&8:q+=4
        if tag[q:q+4] in (b'LAME',b'Lavc',b'Lavf'):
            tag[q+28:q+32]=(len(tag)+len(out)).to_bytes(4,'big');tag[q+32:q+34]=crc16(bytes(out)).to_bytes(2,'big');tag[q+34:q+36]=crc16(bytes(tag[:q+34])).to_bytes(2,'big')
        out=tag+out
    return bytes(out),0
def crc16(b):
    c=0
    for x in b:
        c^=x
        for _ in range(8):c=(c>>1)^0xA001 if c&1 else c>>1
    return c
def retirer(b,plages):
    """plages = [(première trame retirée, première trame gardée ensuite)]"""
    T=lire(b);e=T[:1] if 'etiquette' in T[0] else [];T=T[len(e):];hors=set()
    for a,z in plages:hors.update(range(a,z))
    G=[t for k,t in enumerate(T) if k not in hors]
    assert all(t['data'] is not None for t in G),'début de fichier illisible'
    return ecrire(e+G)


PONCT = re.compile(r'[،.!؟?:…]\s*\S')


def dec(b):
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', '-', '-f', 's16le', '-ar', '24000', '-ac', '1', '-'], input=b, capture_output=True, check=True)
    return np.frombuffer(r.stdout, np.int16).astype(np.float64) / 32768


def trous(y, mini):
    e = np.sqrt((y[:len(y) // H * H].reshape(-1, H) ** 2).mean(1))
    a = np.where(e > max(.0012, e.max() * .03))[0]
    return [(int(a[k]) + 1, int(a[k + 1])) for k in range(len(a) - 1) if a[k + 1] - a[k] - 1 >= mini * 100], e


def bords(e, s, z):
    """vrais bords du silence : le souffle d'un « ف » ou d'un « ه » collé au mot n'est pas du silence (voir tools/regler-debit.py)"""
    seuil = max(e.max() * .005, float(np.percentile(e[s:z], 20)) * 2); u, v = s, z
    while u < z and e[u] > seuil:
        u += 1
    while v > u and e[v - 1] > seuil:
        v -= 1
    return u, v


def saut(b):
    """échantillons que le lecteur saute au début : écrits dans l'étiquette du fichier, sinon rien"""
    e = lire(b)[0].get('etiquette')
    if not e:
        return 0
    q = 21 + sum(n for bit, n in ((1, 4), (2, 4), (4, 100), (8, 4)) if int.from_bytes(e[17:21], 'big') & bit)
    return ((e[q + 21] << 4) | (e[q + 22] >> 4)) + 529 if e[q:q + 4] in (b'LAME', b'Lavc', b'Lavf') else 0


def raccourcir(b, texte, mini=.30):
    """rend (nouveaux octets ou None, plus long silence avant, après)"""
    SAUT = saut(b); y = dec(b); g, e = trous(y, mini); cible = .35 if PONCT.search(texte) else .2; pl = []
    for s, z in (bords(e, *t) for t in g):
        n = int(cible * 24000); m = round(((z - s) * H - n) / 576)
        if m < 1:
            continue
        # la fenêtre retirée est la plus calme possible, à 70 ms au moins des mots
        lo = int(np.ceil((SAUT + s * H + 1700) / 576)); hi = (SAUT + z * H - 1700) // 576 - m; mil = (SAUT + s * H + n / 2) / 576
        if hi < lo:  # silence trop court pour couper loin des mots : on le laisse
            continue
        fort = lambda a: float(e[max(0, (a * 576 - SAUT) // H):((a + m) * 576 - SAUT) // H + 1].max() / e.max())
        a = min(range(lo, hi + 1), key=lambda a: (round(fort(a), 3), abs(a - mil)))
        pl.append((a, a + m))
    avant = max([(z - s) / 100 for s, z in g], default=0)
    if not pl:
        return None, avant, avant
    o = retirer(b, pl)[0]; y2 = dec(o)
    # preuve : hors de la coupe elle-même (au milieu du silence), chaque échantillon est identique à l'original
    q = np.concatenate([y[p:r] for p, r in zip([0] + [z * 576 - SAUT for _, z in pl], [a * 576 - SAUT for a, _ in pl] + [len(y)])])
    assert len(q) == len(y2), 'longueur inattendue'
    masque = np.ones(len(q), bool); pos = 0
    for (a, _), p in zip(pl, [0] + [z * 576 - SAUT for _, z in pl]):
        pos += a * 576 - SAUT - p; masque[max(0, pos - 600):pos + 1500] = False
    assert not np.any(q[masque] != y2[masque]), 'la voix a changé'
    return o, avant, max([(z - s) / 100 for s, z in trous(y2, .03)[0]], default=0)


def un(x):
    i, texte = x
    with open(f'{APP}/voix/dr/{i}.mp3', 'rb') as f:
        return (i, *raccourcir(f.read(), texte))


if __name__ == '__main__':
    index = json.load(open(f'{APP}/voix/index.json', encoding='utf8'))['dr']; valides = json.load(open(f'{APP}/tools/sons-valides.json', encoding='utf8'))
    demandes = [a for a in sys.argv[1:] if not a.startswith('--')]
    refuses = [i for i in demandes if i in valides]
    if refuses:
        sys.exit(f'sons acceptés par Aziz, jamais modifiés : {refuses}')
    liste = [(i, index[i]) for i in demandes or index if i not in valides and len(index[i].split()) > 1]
    with mp.Pool() as p:
        faits = [r for r in p.imap_unordered(un, liste, chunksize=8) if r[1] and (demandes or r[2] > (.5 if PONCT.search(index[r[0]]) else .35))]
    for i, o, avant, apres in sorted(faits):
        if '--ecrire' in sys.argv:
            with open(f'{APP}/voix/dr/{i}.mp3', 'wb') as f:
                f.write(o)
    print(f'{len(liste)} phrases jamais acceptées regardées, {len(faits)} raccourcies{"" if "--ecrire" in sys.argv else " (rien d’écrit : ajouter --ecrire)"}')
