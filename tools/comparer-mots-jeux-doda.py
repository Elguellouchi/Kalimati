# comparer-mots-jeux-doda.py — Lot AD : compare les mots darija des jeux (catalogue) avec le Darija Open Dataset.
# DODa traduit vers l'anglais : chaque mot français a son anglais choisi à la main (EN ci-dessous).
# Usage (dossier kalimati) : git clone --depth 1 https://github.com/darija-open-dataset/dataset _vendor/dataset
#   puis python3 tools/comparer-mots-jeux-doda.py            dit ce que la feuille contiendrait, sans rien écrire
#   et   python3 tools/comparer-mots-jeux-doda.py --ecrire   refait lexique/darija-jeux-doda.csv (feuille à relire)
# Lot AL (A23-27) : les réponses déjà écrites dans la colonne « choix_ar » sont toujours reprises, et sans le dictionnaire
# DODa rien n'est écrit (avant, la feuille devenait « Pas dans DODa » pour les 304 mots).
# DODa : Aissam Outchakoucht et Hamza Es-Samaali, CC BY-NC 4.0.
EN = {
'pomme':'apple','banane':'banana','orange':'orange','fraise':'strawberry','raisin':'grapes','poire':'pear','pastèque':'watermelon','melon':'melon','pêche':'peach','abricot':'apricot','cerise':'cherry','citron':'lemon','ananas':'pineapple','kiwi':'kiwi','mangue':'mango','datte':'dates','figue':'fig','grenade':'pomegranate','clémentine':'clementine','framboise':'raspberry',
'carotte':'carrot','tomate':'tomato','pomme de terre':'potato','brocoli':'broccoli','concombre':'cucumber','salade':'lettuce','oignon':'onion','courgette':'zucchini','aubergine':'eggplant','poivron':'pepper','petits pois':'peas','haricot':'beans','maïs':'corn','citrouille':'pumpkin','radis':'radish','chou-fleur':'cauliflower','navet':'turnip','olive':'olive',
'pain':'bread','lait':'milk','eau':'water','jus':'juice','yaourt':'yogurt','fromage':'cheese','œuf':'egg','poulet':'chicken','poisson':'fish','viande':'meat','riz':'rice','pâtes':'pasta','couscous':'couscous','soupe':'soup','gâteau':'cake','biscuit':'biscuit','chocolat':'chocolate','miel':'honey','beurre':'butter','crêpe':'pancake','glace':'ice cream','confiture':'jam',
'chat':'cat','chien':'dog','lapin':'rabbit','cheval':'horse','vache':'cow','mouton':'sheep','chèvre':'goat','poule':'hen','coq':'rooster','poussin':'chick','canard':'duck','âne':'donkey','dinde':'turkey','oie':'goose','cochon':'pig','tortue':'turtle','oiseau':'bird','poisson rouge':'goldfish','hamster':'hamster','perroquet':'parrot',
'lion':'lion','éléphant':'elephant','girafe':'giraffe','singe':'monkey','zèbre':'zebra','tigre':'tiger','ours':'bear','loup':'wolf','renard':'fox','crocodile':'crocodile','hippopotame':'hippopotamus','rhinocéros':'rhinoceros','kangourou':'kangaroo','panda':'panda','chameau':'camel','dauphin':'dolphin','baleine':'whale','requin':'shark','pieuvre':'octopus','crabe':'crab','étoile de mer':'starfish','grenouille':'frog',
'papillon':'butterfly','abeille':'bee','coccinelle':'ladybug','fourmi':'ant','escargot':'snail','araignée':'spider','arbre':'tree','fleur':'flower','feuille':'leaf','herbe':'grass','soleil':'sun','lune':'moon','étoile':'star','nuage':'cloud','pluie':'rain',
'tee-shirt':'t-shirt','pantalon':'pants','robe':'dress','jupe':'skirt','pull':'sweater','manteau':'coat','veste':'jacket','pyjama':'pajamas','chaussettes':'socks','chaussures':'shoes','bottes':'boots','sandales':'sandals','chaussons':'slippers','casquette':'cap','bonnet':'beanie','écharpe':'scarf','gants':'gloves','lunettes':'glasses','sac à dos':'backpack','parapluie':'umbrella',
'tête':'head','cheveux':'hair','yeux':'eyes','nez':'nose','bouche':'mouth','dents':'teeth','langue':'tongue','oreilles':'ears','joues':'cheeks','cou':'neck','épaules':'shoulders','bras':'arm','coude':'elbow','main':'hand','doigts':'fingers','ventre':'belly','genou':'knee','pied':'foot',
'lit':'bed','oreiller':'pillow','couverture':'blanket','armoire':'wardrobe','lampe':'lamp','table':'table','chaise':'chair','fauteuil':'armchair','canapé':'sofa','tapis':'carpet','télévision':'television','téléphone':'phone','porte':'door','fenêtre':'window','clé':'key','escalier':'stairs','horloge':'clock','miroir':'mirror','rideau':'curtain','coussin':'cushion','réfrigérateur':'fridge','four':'oven',
'assiette':'plate','bol':'bowl','verre':'glass','tasse':'cup','gourde':'water bottle','bouteille':'bottle','cuillère':'spoon','fourchette':'fork','couteau':'knife','casserole':'pot','poêle':'pan','plateau':'tray','serviette':'towel','éponge':'sponge','poubelle':'trash can','balai':'broom',
'savon':'soap','shampoing':'shampoo','brosse à dents':'toothbrush','dentifrice':'toothpaste','serviette de bain':'bath towel','gant de toilette':'washcloth','peigne':'comb','brosse à cheveux':'hairbrush','mouchoir':'tissue','papier toilette':'toilet paper','baignoire':'bathtub','douche':'shower','lavabo':'sink','robinet':'tap','couches':'diapers',
'crayon':'pencil','stylo':'pen','feutre':'marker','gomme':'eraser','taille-crayon':'sharpener','règle':'ruler','ciseaux':'scissors','colle':'glue','pinceau':'brush','peinture':'paint','cahier':'notebook','livre':'book','feuille de papier':'paper','cartable':'schoolbag','trousse':'pencil case','tableau':'board','craie':'chalk','bureau':'desk',
'voiture':'car','bus':'bus','camion':'truck','vélo':'bicycle','trottinette':'scooter','moto':'motorcycle','train':'train','tramway':'tram','avion':'plane','hélicoptère':'helicopter','bateau':'boat','voilier':'sailboat','ambulance':'ambulance','camion de pompiers':'fire truck','tracteur':'tractor','fusée':'rocket',
'ballon':'ball','balle':'ball','poupée':'doll','peluche':'teddy bear','puzzle':'puzzle','cubes':'blocks','petites voitures':'toy cars','train électrique':'toy train','toboggan':'slide','balançoire':'swing','cerceau':'hoop','corde à sauter':'jump rope','bulles de savon':'soap bubbles','pâte à modeler':'play dough','tambour':'drum','piano':'piano','guitare':'guitar','flûte':'flute',
'rond':'circle','carré':'square','triangle':'triangle','cœur':'heart','losange':'diamond','rouge':'red','bleu':'blue','jaune':'yellow','vert':'green','violet':'purple','noir':'black','blanc':'white','marron':'brown','rose':'pink',
'docteur':'doctor','pompier':'firefighter','policier':'policeman','cuisinier':'cook','boulanger':'baker','maîtresse':'teacher','pilote':'pilot','facteur':'postman','jardinier':'gardener','coiffeur':'hairdresser','dentiste':'dentist','peintre':'painter','mécanicien':'mechanic','astronaute':'astronaut',
'maison':'house','école':'school','classe':'classroom','cour de récréation':'playground','parc':'park','plage':'beach','mer':'sea','forêt':'forest','supermarché':'supermarket','boulangerie':'bakery','pharmacie':'pharmacy','hôpital':'hospital','mosquée':'mosque','gare':'train station',
}
import csv, json, re, subprocess, sys, unicodedata

from pathlib import Path
ROOT=Path(__file__).resolve().parent.parent
D=ROOT/'_vendor'/'dataset'
files=sorted((D/'semantic categories').glob('*.csv'))+sorted((D/'syntactic categories').glob('*.csv'))
if not files: sys.exit('Dossier _vendor/dataset absent ou vide : rien n’est écrit.')
skip={'femalenames.csv','malenames.csv','conjug_past.csv','conjug_present.csv','imperatives.csv','pronouns.csv','prepositions.csv','(in)definite.csv'}
idx={}
def keys(eng):
    out=set()
    for part in re.split(r'[/;,|]', eng or ''):
        p=part.strip().lower()
        p=re.sub(r'^(a|an|the|to)\s+','',p)
        p=re.sub(r'\s*\(.*?\)','',p).strip()
        if p: out.add(p)
    return out
for f in files:
    if f.name in skip: continue
    with open(f,encoding='utf-8') as fh:
        r=csv.DictReader(fh)
        for row in r:
            ar=(row.get('darija_ar') or '').strip()
            if not ar: continue
            lat=[(row.get(k) or '').strip() for k in ('n1','n2','n3','n4') if (row.get(k) or '').strip()]
            for k in keys(row.get('eng')):
                idx.setdefault(k,[]).append((ar, lat[0] if lat else '', f.stem))
if len(idx)<1000: sys.exit(f'Dictionnaire DODa incomplet ({len(idx)} mots anglais) : rien n’est écrit.')
# Catalogue + mots actuels
out=subprocess.run(['node','-e',"""
Promise.all([import('./modules/catalog.js'),import('./modules/word-lang.js')]).then(([{CATALOG},wl])=>{
console.log(JSON.stringify(CATALOG.map(c=>({fr:c.fr,cat:c.catPlural,d:wl.darijaOf(c.fr,c.id)}))))})"""],capture_output=True,text=True,check=True,cwd=ROOT,encoding='utf-8').stdout
cat=json.loads(out)
def nz(s):
    s=unicodedata.normalize('NFKC',s or '')
    s=re.sub(r'[\u064B-\u0652\u0670\u0640]','',s)  # harakat, shadda, tatweel
    s=s.replace('أ','ا').replace('إ','ا').replace('آ','ا').replace('ى','ي').replace('ة','ه').replace('ڭ','ك').replace('گ','ك')
    s=re.sub(r'^ال','',s.strip())
    return s
rows=[]
for c in cat:
    en=EN[c['fr']]
    cands=[]
    seen=set()
    for ar,lat,src in idx.get(en,[]):
        if nz(ar) in seen: continue
        seen.add(nz(ar)); cands.append((ar,lat,src))
    cur=c['d']
    cur_ar=cur['ar'] if cur else ''
    if not cands and not cur_ar: etat='À trouver'
    elif not cands: etat='Pas dans DODa'
    elif not cur_ar: etat='Nouveau (DODa)'
    elif any(nz(a)==nz(cur_ar) for a,_,_ in cands): etat='Pareil'
    else: etat='Différent'
    rows.append({'cat':c['cat'],'fr':c['fr'],'en':en,'kal_ar':cur_ar,'kal_lat':cur['lat'] if cur else '',
                 'doda':' / '.join(a for a,_,_ in cands[:3]),'doda_lat':' / '.join(l for _,l,_ in cands[:3]),'etat':etat})
order={'Différent':0,'Nouveau (DODa)':1,'À trouver':2,'Pas dans DODa':3,'Pareil':4}
rows.sort(key=lambda r:(order[r['etat']], r['cat'], r['fr']))
target=ROOT/'lexique'/'darija-jeux-doda.csv'
choix={}
if target.exists():
    with open(target,encoding='utf-8',newline='') as fh:
        for r in csv.DictReader(fh):
            if (r.get('choix_ar') or '').strip(): choix[(r['categorie'],r['fr'])]=r['choix_ar'].strip()
perdus=sorted(set(choix)-{(r['cat'],r['fr']) for r in rows})
if perdus: sys.exit(f'{len(perdus)} réponse(s) de « choix_ar » n’ont plus leur mot dans le catalogue : {perdus[:5]}. Rien n’est écrit.')
from collections import Counter
print(dict(Counter(r['etat'] for r in rows)),'·',len(choix),'réponse(s) « choix_ar » reprises')
if '--ecrire' not in sys.argv[1:]:
    print('Rien n’est écrit. Pour refaire la feuille : --ecrire'); sys.exit(0)
with open(target,'w',newline='',encoding='utf-8') as fh:
    w=csv.writer(fh,lineterminator='\n'); w.writerow(['etat','categorie','fr','kalimati_ar','kalimati_lat','doda_ar','doda_lat','choix_ar'])
    for r in rows: w.writerow([r['etat'],r['cat'],r['fr'],r['kal_ar'],r['kal_lat'],r['doda'],r['doda_lat'],choix.get((r['cat'],r['fr']),'')])
