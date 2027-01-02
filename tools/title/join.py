import cv2,numpy as np,subprocess,sys
N,X,FPS=144,30,24
W,H=720,1560
ORDER=[3,0,1,2]
def raw(s,i): return cv2.imread(f'mv/f{s}-{i:04d}.jpg').astype(np.float32)/255
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
vig=1-.55*np.clip(((xx/W-.5)/.85)**2+((yy/H-.45)/.78)**2,0,1)
ease=lambda k:(lambda c:c*c*(3-2*c))(min(1,max(0,k)))
def look(s,i):
    a=raw(s,i)
    edge=max(1-ease(i/44),1-ease((N-1-i)/44))   # 始まりと終わりで、ピントが外れる
    sig=(3.2 if s==3 else 2.4)+15*edge
    b=cv2.GaussianBlur(a,(0,0),sig)
    small=cv2.resize(a,(W//4,H//4),interpolation=cv2.INTER_AREA)
    g=cv2.resize(cv2.GaussianBlur(np.clip(small-.34,0,1)*1.5,(0,0),11),(W,H))
    g2=cv2.resize(cv2.GaussianBlur(small,(0,0),26),(W,H))
    o=1-(1-b)*(1-np.clip(g,0,1)*.8)*(1-g2*.22)
    return o
rng=np.random.default_rng(3)
def grade(o):
    o=np.clip(o,0,1); o=o*.8+(o*o*(3-2*o))*.2
    o=o**1.22
    o*=vig[...,None]
    o+=np.array([.018,.008,.007],np.float32)       # 黒を、わずかに藍へ
    o+=rng.normal(0,.006,(H,W,1)).astype(np.float32) # 階調の縞を防ぐ、ごく薄い粒
    return (np.clip(o,0,1)*255+.5).astype(np.uint8)
total=len(ORDER)*(N-X)
p=subprocess.Popen(f'ffmpeg -loglevel error -y -f rawvideo -pix_fmt bgr24 -s {W}x{H} -r {FPS} -i - -an -c:v libx264 -preset slow -crf {sys.argv[1]} -pix_fmt yuv420p -profile:v high -movflags +faststart -tune film -x264-params aq-mode=3:aq-strength=1.1:keyint=96 movie.mp4'.split(),stdin=subprocess.PIPE)
for f in range(total):
    j,i=divmod(f,N-X); s=ORDER[j]; i+=X
    o=look(s,i)
    if i>=N-X:
        n=ORDER[(j+1)%len(ORDER)]; k=ease((i-(N-X)+1)/(X+1)); o=o*(1-k)+look(n,i-(N-X))*k
    u=grade(o); p.stdin.write(u.tobytes())
    if f%57==0: cv2.imwrite(f'mv/v{f//57}.png',u)
p.stdin.close();p.wait()
