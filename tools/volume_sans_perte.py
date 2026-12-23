# Change le volume d'un mp3 SANS le recompresser : seul le champ « volume » (global_gain) de chaque trame est modifié.
# Pas de 1,5 dB. La voix, le rythme et le timbre restent ceux du fichier validé. Bibliothèque standard seulement.
# Usage : from volume_sans_perte import changer ; changer(octets, pas) -> octets   (pas = nombre entier de 1,5 dB)
BR={1:[0,32,40,48,56,64,80,96,112,128,160,192,224,256,320],2:[0,8,16,24,32,40,48,56,64,80,96,112,128,144,160]}
SR={3:[44100,48000,32000],2:[22050,24000,16000],0:[11025,12000,8000]}
def trames(b):
    i=0
    if b[:3]==b'ID3':i=10+((b[6]<<21)|(b[7]<<14)|(b[8]<<7)|b[9])
    while i+4<=len(b):
        if b[i]!=0xFF or (b[i+1]&0xE0)!=0xE0:
            if b[i:i+3]==b'TAG':return
            i+=1;continue
        ver=(b[i+1]>>3)&3;lay=(b[i+1]>>1)&3;br=b[i+2]>>4;sr=(b[i+2]>>2)&3
        if ver==1 or lay!=1 or br in(0,15) or sr==3:i+=1;continue
        m1=ver==3;taux=SR[ver][sr];kb=BR[1 if m1 else 2][br];n=(144 if m1 else 72)*kb*1000//taux+((b[i+2]>>1)&1)
        yield i,n,m1,(b[i+3]>>6)==3,not(b[i+1]&1)
        i+=n
def changer(b,pas):
    o=bytearray(b);vu=0
    for i,n,m1,mono,crc in trames(b):
        s=i+4+(2 if crc else 0);assert not crc,'trame avec contrôle : non prévu'
        tete=b[s:i+n]
        if b'Xing' in tete[:40] or b'Info' in tete[:40]:continue
        ch=1 if mono else 2;base=(9+(5 if mono else 3)+4*ch) if m1 else (8+(1 if mono else 2));taille=59 if m1 else 63
        for g in range((2 if m1 else 1)*ch):
            p=base+g*taille+21;q=s+p//8;r=p%8;v=((b[q]<<8|b[q+1])>>(8-r))&255
            long=((b[s+(base+g*taille)//8]<<16|b[s+(base+g*taille)//8+1]<<8|b[s+(base+g*taille)//8+2])>>(12-(base+g*taille)%8))&4095
            if long==0:continue
            if v<8:continue  # trame muette
            w=max(1,v+pas);assert w<256,(v,pas)
            x=o[q]<<8|o[q+1];x=(x&~(255<<(8-r)))|(w<<(8-r));o[q]=x>>8;o[q+1]=x&255;vu+=1
    assert vu;return bytes(o)
