import glob,os
from PIL import Image,ImageDraw
def sheet(fs,out,c,cw,ch):
    S=Image.new('RGB',(c*cw,((len(fs)+c-1)//c)*ch),(255,0,0)); d=ImageDraw.Draw(S)
    for i,f in enumerate(fs):
        im=Image.open(f).convert('RGB'); im.thumbnail((cw-6,ch-6)); S.paste(im,(i%c*cw+3,i//c*ch+3))
    S.save(out)
a='assets/raw/shots/'
names=['1title','2select','3map','4drive','5ready','6transform','7battle0','8quiz0','9rescue0','9reward0']
sheet([a+'open-'+n+'.png' for n in names],'assets/raw/_open.png',5,450,500)
sheet([a+'folded-'+n+'.png' for n in names],'assets/raw/_folded.png',5,330,750)
