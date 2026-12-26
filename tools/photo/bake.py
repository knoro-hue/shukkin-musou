import sys
from PIL import Image, ImageFilter, ImageChops
import numpy as np
OUT=sys.argv[1]+'/'  # 出力先。Poly Haven の 1k JPG と空の Tonemapped JPG を置いたフォルダで実行する
def tone(f,name,mean,sat,contrast,size=768,flat=0):
    im=Image.open(f).convert('RGB').resize((size,size),Image.LANCZOS); a=np.asarray(im,float)/255
    if flat:
        # 大きなむらを消して、繰り返しを目立たなくする
        w=np.asarray(Image.fromarray(np.uint8(np.tile(a,(3,3,1))*255)).filter(ImageFilter.GaussianBlur(size*flat)),float)[size:2*size,size:2*size]/255; a=a/np.maximum(w,.02)*w.mean((0,1))
    g=a.mean(2,keepdims=True); a=g+(a-g)*sat; m=a.mean((0,1)); a=(a/m.mean()-1)*contrast+1; a=np.clip(a*mean,0,1); Image.fromarray(np.uint8(a*255)).save(OUT+name+'.webp',quality=72,method=6)
def nor(f,name,size=768): Image.open(f).convert('RGB').resize((size,size),Image.LANCZOS).save(OUT+name+'-n.webp',quality=70,method=6)
tone('d-pavement_03.jpg','pavers',.80,.5,.9,flat=.16); nor('n-pavement_03.jpg','pavers')
tone('d-concrete_pavement.jpg','slabs',.80,.7,1.0,flat=.16); nor('n-concrete_pavement.jpg','slabs')
tone('d-worn_asphalt.jpg','asphalt',.44,.3,.9,flat=.12); nor('n-worn_asphalt.jpg','asphalt',512)
tone('d-concrete_wall_008.jpg','wall',.90,.0,1.1,512,flat=.3)
def sky(f,name,sat,lift):
    im=Image.open(f); im.draft('RGB',(4096,2048)); im=im.convert('RGB'); W,H=im.size; im=im.crop((0,0,W,int(H*.52))).resize((4096,1064),Image.LANCZOS); a=np.asarray(im,float)/255; g=a.mean(2,keepdims=True); a=np.clip((g+(a-g)*sat)**lift,0,1); Image.fromarray(np.uint8(a*255)).save(OUT+name+'.webp',quality=66,method=6)
sky('sky-kloofendal_48d_partly_cloudy_puresky.jpg','sky',.8,.78); sky('sky-belfast_sunset_puresky.jpg','dusk',1.25,.8)
