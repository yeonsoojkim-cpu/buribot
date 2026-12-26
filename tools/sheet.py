import glob,os
from PIL import Image,ImageDraw
fs=sorted(glob.glob('assets/img/*.webp')); c=8; s=240
S=Image.new('RGB',(c*s,((len(fs)+c-1)//c)*s),(70,110,90)); d=ImageDraw.Draw(S)
for i,f in enumerate(fs):
    im=Image.open(f).convert('RGBA'); im.thumbnail((s-10,s-24)); x,y=i%c*s,i//c*s
    S.paste(im,(x+5,y+5),im); d.text((x+5,y+s-14),os.path.basename(f),fill='white')
S.save('assets/raw/_sheet.png')
