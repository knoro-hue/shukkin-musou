import cv2,numpy as np,json,subprocess,sys,os
D,OUT,CRF=sys.argv[1],sys.argv[2],sys.argv[3]; pick=[int(x) for x in sys.argv[4].split(',')] if len(sys.argv)>4 else None
M=json.load(open(D+'/meta.json')) if os.path.exists(D+'/meta.json') else None
W,H,FPS=720,1560,30
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); vig=1-.5*np.clip(((xx/W-.5)/.9)**2+((yy/H-.45)/.8)**2,0,1)
DIS=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_FAST)
CUTS=np.cumsum([1.15,2.6,1.3,1.25,1.25,.95,.62,.56,.62,.66,1.,1.])
def blur(a,s): return cv2.GaussianBlur(a,(0,0),s)
def radial(a,k,cx=.5,cy=.45):
    o=a.copy(); n=7
    for i in range(1,n):
        z=1+k*i/n; m=np.float32([[z,0,(1-z)*W*cx],[0,z,(1-z)*H*cy]]); o+=cv2.warpAffine(a,m,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    return o/n
def frame(i):
    L=[cv2.imread(f'{D}/{i:04d}-{j}.jpg').astype(np.float32)/255 for j in range(10) if os.path.exists(f'{D}/{i:04d}-{j}.jpg')]
    n=len(L); k=[j for j in range(n) if not any(i*.05<c-1e-6<=i*.05+j*.05*.55/n for c in CUTS)]; k=[j for j in k if not(j==0 and any(abs(i*.05-c)<1e-4 for c in CUTS))]; L=[L[j] for j in k]
    if len(L)==1: L=L*2
    a=np.zeros((H,W,3),np.float32); n=0
    G=[cv2.cvtColor(cv2.resize((x*255).astype(np.uint8),(W//2,H//2)),cv2.COLOR_BGR2GRAY) for x in L]
    for j in range(len(L)-1): # 副コマの間を、動きの向きに沿って埋める
        f=cv2.resize(DIS.calc(G[j],G[j+1],None),(W,H))*2; A,B=L[j]**2.2,L[j+1]**2.2
        for k in range(4):
            t=k/4
            a+=(1-t)*cv2.remap(A,xx-f[...,0]*t,yy-f[...,1]*t,1,borderMode=cv2.BORDER_REPLICATE)+t*cv2.remap(B,xx+f[...,0]*(1-t),yy+f[...,1]*(1-t),1,borderMode=cv2.BORDER_REPLICATE); n+=1
    a/=n
    m=M[i] if M else {'rad':0,'ca':0,'flash':0,'dark':0,'soft':0}
    if m['rad']>.02:
        r=np.clip((np.hypot((xx/W-.5)*.9,(yy/H-.45)*1.5)-.18)/.55,0,1)[...,None]; a=a*(1-r)+radial(a,.09*m['rad'])*r
    if m['ca']>.03:
        q=m['ca']*.012
        for c,z in((0,1-q),(2,1+q)):
            mt=np.float32([[z,0,(1-z)*W/2],[0,z,(1-z)*H/2]]); a[...,c]=cv2.warpAffine(a[...,c],mt,(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)
    s=cv2.resize(a,(W//4,H//4),interpolation=cv2.INTER_AREA); hi=np.clip(s-.5,0,.9)
    g=blur(hi,5)*.4+blur(hi,18)*.32
    g=cv2.resize(g,(W,H)); st=cv2.resize(cv2.GaussianBlur(hi,(0,0),sigmaX=60,sigmaY=1.2),(W,H)) # 横に伸びる光
    a=a+g+st*np.array([.55,.28,.12],np.float32)
    so=m['soft']*9+.6; a=blur(a,so)
    a=a*(1-.35*m['dark'])*(1+1.3*m['flash'])+m['flash']*np.array([.05,.03,.02],np.float32)
    a=a*1.25/(1+a*.35)
    o=np.clip(a,0,1)**(1/2.2); o=o*.72+(o*o*(3-2*o))*.28
    o*=vig[...,None]; o+=np.array([.020,.010,.006],np.float32)
    o+=np.random.default_rng(i).normal(0,.007,(H,W,1)).astype(np.float32)
    return np.clip(o,0,1)
if pick is not None:
    for k,i in enumerate(pick): cv2.imwrite(f'{OUT}{k:02d}.jpg',(frame(i)*255).astype(np.uint8),[1,92])
    sys.exit()
N=len(M); X=8
p=subprocess.Popen(f'ffmpeg -loglevel error -y -f rawvideo -pix_fmt bgr24 -s {W}x{H} -r {FPS} -i - -an -c:v libx264 -preset slow -crf {CRF} -pix_fmt yuv420p -profile:v high -level 4.0 -movflags +faststart -x264-params aq-mode=3:keyint=60 {OUT}'.split(),stdin=subprocess.PIPE)
for i in range(X,N):
    o=frame(i)
    if i>=N-X:
        k=(i-(N-X)+1)/(X+1); o=o*(1-k)+frame(i-(N-X))*k
    p.stdin.write((o*255+.5).astype(np.uint8).tobytes())
p.stdin.close();p.wait();print(N)
