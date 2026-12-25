from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H=1024,500; MX,MY=112,56
GREEN=(31,111,92); CREAM=(244,241,234); WHITE=(255,255,255); INK=(34,34,30); GREY=(95,90,82)
F='/tmp/fg/'; AR='/tmp/fg/dl/NotoSansArabic.ttf'
CAP='/tmp/cap10/store-shots/iphone-6-9/'
OUT='/mnt/project-files/kalimati/google-play/'
def nun(s): return ImageFont.truetype(F+'NunitoSans-800.ttf',s)
def atk(s,b=False): return ImageFont.truetype(F+('AtkinsonHyperlegibleNext-Bold.ttf' if b else 'AtkinsonHyperlegibleNext-Regular.ttf'),s)
def ar(s,w='Bold'):
    f=ImageFont.truetype(AR,s); f.set_variation_by_name(w); return f
icon=Image.open(OUT+'icone-512-google.png').convert('RGBA')
def rounded(im,r):
    m=Image.new('L',im.size,0); ImageDraw.Draw(m).rounded_rectangle((0,0,im.size[0]-1,im.size[1]-1),r,fill=255)
    im=im.convert('RGBA'); im.putalpha(m); return im
def text(d,xy,s,f,fill,anchor='la',rtl=False):
    if rtl: d.text(xy,s,font=f,fill=fill,anchor=anchor,direction='rtl',language='ar')
    else: d.text(xy,s,font=f,fill=fill,anchor=anchor)
    return d.textbbox(xy,s,font=f,anchor=anchor,**({'direction':'rtl','language':'ar'} if rtl else {}))
boxes={}
def mark(name,b):
    boxes.setdefault(name,[]).append(b)

def banner_A(lang):
    rtl=lang=='ar'
    im=Image.new('RGB',(W,H),GREEN); d=ImageDraw.Draw(im)
    src=Image.open(CAP+f'{lang}/02-parler.png').convert('RGB')
    if rtl: rects=[(968,1435,1254,1769),(657,1435,944,1769),(657,1788,944,2122),(347,1788,633,2122)]
    else:   rects=[(36,1528,323,1861),(347,1528,633,1861),(347,1881,633,2214),(657,1881,944,2214)]
    cw,ch=144,168; gap=14; pad=18
    pw,ph=2*cw+gap+2*pad, 2*ch+gap+2*pad
    px0 = MX if rtl else W-MX-pw; py0=(H-ph)//2
    d.rounded_rectangle((px0,py0,px0+pw,py0+ph),28,fill=CREAM)
    for i,r in enumerate(rects):
        c=src.crop(r).resize((cw,ch),Image.LANCZOS)
        row,col=divmod(i,2)
        if rtl: col=1-col
        im.paste(c,(px0+pad+col*(cw+gap),py0+pad+row*(ch+gap)))
    mark(f'A-{lang}',(px0,py0,px0+pw,py0+ph))
    # text block
    ic=icon.resize((92,92),Image.LANCZOS)
    if rtl:
        xr=W-MX; y=120
        im.paste(ic,(xr-92,y-22),ic)  # bubble sits inside green: icon bg = GREEN
        b=text(d,(xr,y+165),'كلماتي',ar(86,'ExtraBold'),WHITE,'rs',True); mark(f'A-{lang}',b)
        b=text(d,(xr,y+225),'صور تتكلّم',ar(38,'Bold'),WHITE,'rs',True); mark(f'A-{lang}',b)
        b=text(d,(xr,y+275),'الفرنسية · الدارجة · العربية',ar(26,'Regular'),(214,232,225),'rs',True); mark(f'A-{lang}',b)
    else:
        x=MX; y=120
        im.paste(ic,(x-14,y-22),ic)
        b=text(d,(x,y+160),'Kalimati',nun(88),WHITE,'ls'); mark(f'A-{lang}',b)
        b=text(d,(x,y+215),'Des images qui parlent',nun(36),WHITE,'ls'); mark(f'A-{lang}',b)
        b=text(d,(x,y+262),'Français · Darija · Arabe',atk(26),(214,232,225),'ls'); mark(f'A-{lang}',b)
    return im

def banner_B(lang):
    rtl=lang=='ar'
    im=Image.new('RGB',(W,H),CREAM); d=ImageDraw.Draw(im)
    src=Image.open(CAP+f'{lang}/02-parler.png').convert('RGB')
    r=(35,621,1255,1273) if not rtl else (35,621,1255,1180)
    pnl=rounded(src.crop(r),48)
    tw=390; th=round(pnl.size[1]*tw/pnl.size[0]); pnl=pnl.resize((tw,th),Image.LANCZOS)
    px= MX if rtl else W-MX-tw; py=(H-th)//2
    sh=Image.new('RGBA',(W,H),(0,0,0,0)); sd=ImageDraw.Draw(sh)
    sd.rounded_rectangle((px+2,py+8,px+tw+2,py+th+8),20,fill=(60,50,30,60)); sh=sh.filter(ImageFilter.GaussianBlur(8))
    im.paste(sh,(0,0),sh); im.paste(pnl,(px,py),pnl); mark(f'B-{lang}',(px,py,px+tw,py+th))
    ic=rounded(icon.resize((84,84),Image.LANCZOS),19)
    if rtl:
        xr=W-MX; y=74
        im.paste(ic,(xr-84,y),ic)
        b=text(d,(xr-104,y+66),'كلماتي',ar(66,'ExtraBold'),GREEN,'rs',True); mark(f'B-{lang}',b)
        b=text(d,(xr,y+165),'يلمس صورة،',ar(36,'Bold'),INK,'rs',True); mark(f'B-{lang}',b)
        b=text(d,(xr,y+220),'فينطق التطبيق الكلمة.',ar(36,'Bold'),INK,'rs',True); mark(f'B-{lang}',b)
        b=text(d,(xr,y+280),'بالفرنسية أو بالدارجة أو بالعربية.',ar(24,'Regular'),GREY,'rs',True); mark(f'B-{lang}',b)
        b=text(d,(xr,y+322),'بدون حساب · بدون إعلانات',ar(24,'Regular'),GREY,'rs',True); mark(f'B-{lang}',b)
    else:
        x=MX; y=74
        im.paste(ic,(x,y),ic)
        b=text(d,(x+104,y+66),'Kalimati',nun(70),GREEN,'ls'); mark(f'B-{lang}',b)
        b=text(d,(x,y+168),'Il touche une image,',atk(34,True),INK,'ls'); mark(f'B-{lang}',b)
        b=text(d,(x,y+216),"l'application dit le mot.",atk(34,True),INK,'ls'); mark(f'B-{lang}',b)
        b=text(d,(x,y+272),'En français, en darija ou en arabe.',atk(24),GREY,'ls'); mark(f'B-{lang}',b)
        b=text(d,(x,y+310),'Sans compte · sans publicité',atk(24),GREY,'ls'); mark(f'B-{lang}',b)
    return im

for name,fn in [('A',banner_A),('B',banner_B)]:
    for lang in ['fr','ar']:
        im=fn(lang)
        suffix='' if lang=='fr' else '-AR-a-faire-relire'
        p=OUT+f'presentation-{name}{suffix}.png'
        im.save(p,optimize=True)
        bs=boxes[f'{name}-{lang}']
        x0=min(b[0] for b in bs);y0=min(b[1] for b in bs);x1=max(b[2] for b in bs);y1=max(b[3] for b in bs)
        print(p, im.size, im.mode, 'content box',(x0,y0,x1,y1),'margins L%d R%d T%d B%d'%(x0,W-x1,y0,H-y1))
