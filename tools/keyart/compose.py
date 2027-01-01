"""題名の1枚絵を仕上げる。town（背景）・hero（人物）・武器の素材を重ね、筆の跡・光・火の粉を入れて webp にする
使い方: python3 compose.py <素材のフォルダ> <出力.webp> [縮尺]"""
import sys
import cv2
import numpy as np
src, out = sys.argv[1], sys.argv[2]
K = float(sys.argv[3]) if len(sys.argv) > 3 else 1
W, H = 1290, 2796
rng = np.random.default_rng(7)
blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s)
Y, X = np.mgrid[0:H, 0:W].astype('f4')
hexc = lambda h: (np.array([h >> 16, h >> 8 & 255, h & 255], 'f4') / 255) ** 2.2

soft = lambda q, a, b: np.clip((q - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((q - a) / (b - a), 0, 1))

def rgba(name):
    a = np.fromfile(f'{src}/{name}-{W}x{H}.raw', 'u1').reshape(H, W, 4)[::-1].astype('f4') / 255
    a[..., :3] **= 2.2
    return a

def town():
    w, h = round(W * K), round(H * K)
    a = np.fromfile(f'{src}/town-{w}x{h}.raw', '<u2').reshape(h, w, 3)[::-1].astype('f4') / 65535 * 8
    return cv2.resize(a, (W, H), interpolation=cv2.INTER_AREA if K > 1 else cv2.INTER_CUBIC).clip(0)

def brush(a, r):
    """桑原フィルタ。4方の小窓のうち、最もむらの少ない所の色を取る。塗りの面がまとまり、縁は残る"""
    lum = a.mean(2)
    best, col = None, None
    k = r + 1
    for dx in (0, -r):
        for dy in (0, -r):
            f = lambda q: cv2.boxFilter(q, -1, (k, k), anchor=(-dx, -dy), borderType=cv2.BORDER_REFLECT)
            m, v = f(a), f(lum * lum) - f(lum) ** 2
            if best is None: best, col = v, m
            else:
                t = v < best
                best = np.where(t, v, best)
                col = np.where(t[..., None], m, col)
    return col

# --- 背景 ---
raw = town()
bg = raw.copy()
g = np.log1p(bg * 4)
g = brush(brush(g, 7), 5) * .72 + brush(g, 3) * .28
bg = np.expm1(g) / 4
# 光る看板の字は、筆でつぶさない
keep = blur(soft(raw.min(2), 1.0, 1.7), 2.5)[..., None].clip(0, 1)
bg = bg * (1 - keep) + raw * keep
# 紙の目ほどの、ゆるい色むら
n = sum(cv2.resize(rng.normal(size=(H // s, W // s, 3)).astype('f4'), (W, H), interpolation=cv2.INTER_CUBIC) * w for s, w in ((6, .012), (40, .028), (160, .04)))
bg *= 1 + n
luma = bg @ np.array([.3, .59, .11], 'f4')
bg = luma[..., None] + (bg - luma[..., None]) * 1.22
side = soft(X / W, .2, .8)[..., None]
# 左は青い夜、右は橙の夕暮れ。中ほどで混ざる
bg = bg.clip(0) * (np.array([.42, .66, 1.12], 'f4') * (1 - side) + np.array([.92, .68, .74], 'f4') * side) * .62
bg = bg * (1 - keep * .0) + raw * keep * .28
# 下へ向かって沈め、題字とボタンの場所を作る
bg *= (1 - .78 * np.clip((Y / H - .6) / .34, 0, 1) ** 1.2)[..., None]
# 主人公の後ろに、夕日の光
cx, cy = W * .5, H * .47
d = np.hypot((X - cx) / 1.0, (Y - cy) / 1.35)
bg += np.exp(-(d / 400) ** 2)[..., None] * hexc(0xff9a66) * .62 + np.exp(-(d / 900) ** 2)[..., None] * hexc(0xff4f7a) * .1
ang = np.arctan2(Y - cy, X - cx)
ray = sum(np.cos(ang * f + p) * w for f, p, w in ((7, .4, .5), (13, 1.9, .6), (23, 4.1, .5), (41, 2.2, .35))).clip(0) ** 1.6
bg += (ray * np.exp(-d / 760) * (d > 60))[..., None] * hexc(0xffb07a) * .07

light = np.zeros_like(bg)  # 加算の光。最後ににじませる
def streak(pts, col, w0, w1, power, taper=1.5):
    """筆で払ったような、先の細い光の線"""
    global light
    pts = np.array(pts, 'f4')
    t = np.linspace(0, 1, 90)[:, None]
    p = pts[0] * (1 - t) ** 3 + 3 * pts[1] * t * (1 - t) ** 2 + 3 * pts[2] * t * t * (1 - t) + pts[3] * t ** 3
    m = np.zeros((H, W), 'f4')
    for i in range(89):
        q = i / 89
        w = max(1, (w0 + (w1 - w0) * q) * np.sin(np.pi * min(1, q * 1.02 + .02)) ** (1 / taper))
        cv2.line(m, tuple(int(v * 16) for v in p[i]), tuple(int(v * 16) for v in p[i + 1]), 1., max(1, round(w)), cv2.LINE_AA, 4)
    m = blur(m, max(1, w0 * .12))
    light += m[..., None] * hexc(col) * power

def place(name, x, y, size, deg, col, flip=False):
    """武器を置く。size は長さ、deg は傾き。まわりに属性の光をまとわせる"""
    global bg, light
    a = rgba(name)
    a[..., :3] *= a[..., 3:]
    if flip: a = a[:, ::-1]
    ys = np.where(a[..., 3].max(1) > .5)[0]
    k = size / (ys[-1] - ys[0])
    c = ((W - 1) / 2, (ys[0] + ys[-1]) / 2)
    M = cv2.getRotationMatrix2D(c, deg, k)
    M[:, 2] += np.array([x, y]) - c
    q = cv2.warpAffine(a, M, (W, H), flags=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC).clip(0, 1)
    al = q[..., 3:]
    e = hexc(col)
    for s, p in ((60, .3), (22, .42), (7, .5)): light += blur(al[..., 0], s)[..., None] * e * p * (1 - al * .97)
    edge = (al[..., 0] - blur(al[..., 0], 5)).clip(0)[..., None]
    lum = q[..., :3].mean(2, keepdims=True)
    bg = bg * (1 - al) + (q[..., :3] * .55 * (.55 + .45 * e / e.max()) + lum ** 2 * .5 + edge * e * 3)
    return al[..., 0]

ICE, WIND, BOLT, FIRE, DARK = 0x4cc4ff, 0x3dffb0, 0xffe14a, 0xff6a1e, 0xa04bff
# 背後の術式の輪
def ring(cx, cy, r, col, p, squash=1., seed=0):
    global light
    q = np.hypot(X - cx, (Y - cy) / squash)
    a = np.arctan2((Y - cy) / squash, X - cx)
    m = sum(np.exp(-((q - r * s) / w) ** 2) * v for s, w, v in ((1, 3.2, 1), (.965, 1.6, .7), (.8, 2, .8), (.78, 1.2, .5)))
    band = (np.abs(q - r * .883) < r * .052)
    cell = np.floor(a * 30 / np.pi + seed)
    f = a * 30 / np.pi + seed - cell
    u = (q - r * .883) / (r * .052)
    h = lambda z: np.modf(np.abs(np.sin(cell * 12.9898 + z * 78.233) * 43758.5453))[0]
    runes = band * (f > .2) * (f < .8) * np.clip((np.abs(u - (h(1) - .5)) < .13) * 1. + (np.abs(f - (.3 + .4 * h(2))) < .045) * (np.abs(u) < .75) + (np.abs(u + .55 * np.sign(h(3) - .5)) < .1) * (h(4) > .4), 0, 1)
    tri = np.zeros_like(m)
    for o in (0, np.pi):
        pts = np.array([[cx + np.cos(o + i * 2 * np.pi / 3 - np.pi / 2) * r * .78, cy + np.sin(o + i * 2 * np.pi / 3 - np.pi / 2) * r * .78 * squash] for i in range(3)])
        cv2.polylines(tri, [np.round(pts * 16).astype('i4')], True, 1., 3, cv2.LINE_AA, 4)
    light += (m + runes * .8 + tri * .7)[..., None] * hexc(col) * p
ring(W * .5, H * .42, 560, 0xb48cff, .6, seed=3)

place('w-harisen', 232, 1120, 1560, 27, ICE)
place('w-rulers', 1075, 1150, 1180, -56, WIND, True)
place('w-rulers', 1085, 1370, 1120, -76, WIND, True)
place('w-stapler', 1130, 1790, 560, -50, BOLT, True)
# 属性の流れ：氷・風・雷・炎・闇が、体のまわりを巻く
for i in range(5):
    j = rng.normal(size=(4, 2)) * 26
    streak(np.array([[-60, 1900], [260, 1500], [120, 900], [420, 470 - i * 30]]) + j, ICE, 15 - i * 2, 2, 1.1)
    streak(np.array([[1350, 1560], [980, 1300], [1260, 860], [900, 420 - i * 26]]) + j, WIND, 13 - i * 2, 2, .9)
for i in range(9):
    j = rng.normal(size=(4, 2)) * 40
    streak(np.array([[-80, 2330], [330, 2240], [30, 1820], [330 + i * 8, 1440 - i * 20]]) + j, FIRE if i % 3 else 0xffc04a, 34 - i * 3, 3, .95)
    streak(np.array([[1370, 2360], [960, 2290], [1290, 2000], [1010 + i * 10, 1750]]) + j, DARK if i % 3 else 0xe0a0ff, 30 - i * 3, 3, .8)
def zap(a, b, w, n=7, sway=.18):
    a, b = np.array(a, 'f4'), np.array(b, 'f4')
    p = [a, b]
    for _ in range(n):
        o = []
        for s, e in zip(p, p[1:]):
            v = e - s
            o += [s, (s + e) / 2 + np.array([-v[1], v[0]]) * rng.normal() * sway]
        p = o + [b]
    m = np.zeros((H, W), 'f4')
    cv2.polylines(m, [np.round(np.array(p) * 16).astype('i4')], False, 1., w, cv2.LINE_AA, 4)
    return m
for a, b, w in (((1290, 1480), (1010, 1600), 4), ((1010, 1930), (1290, 2030), 4), ((1210, 1690), (1280, 1380), 4), ((1010, 1900), (1120, 2090), 3)):
    m = zap(a, b, w)
    light += m[..., None] * np.array([1.6, 1.45, .8], 'f4') * 1.6 + blur(m, 10)[..., None] * hexc(BOLT) * 6

# --- 人物。夕日の縁取りと、街の灯の照り返し ---
DY, S = 372, 1.0
M = np.array([[S, 0, W * (1 - S) / 2 + 24], [0, S, DY]], 'f4')
her, nor = rgba('hero'), rgba('hero-n')
her[..., :3] *= her[..., 3:]
nor[..., :3] = nor[..., :3] ** (1 / 2.2)
her, nor = (cv2.warpAffine(q, M, (W, H), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT) for q in (her, nor))
al = her[..., 3:].clip(0, 1)
col = her[..., :3] / np.maximum(al, 1e-3)
# 前髪の影のざらつきを、目の上だけならす
y0, y1, x0, x1 = 850, 1010, 440, 780
u8 = (col[y0:y1, x0:x1].clip(0, 1) ** (1 / 2.2) * 255).astype('u1')
sm = cv2.bilateralFilter(cv2.medianBlur(u8, 11), 15, 40, 9).astype('f4') / 255
org = u8.astype('f4') / 255
skin = soft(org[..., 0] - org[..., 2], -.01, .05) * soft(org.mean(2), .5, .66)  # 肌の色の所だけ
skin = blur(skin, 2)[..., None]
col[y0:y1, x0:x1] = (sm * skin + org * (1 - skin)) ** 2.2
N = nor[..., :3] * 2 - 1
N /= np.maximum(np.linalg.norm(N, axis=2, keepdims=True), 1e-3)
soft = lambda q, a, b: np.clip((q - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((q - a) / (b - a), 0, 1))
rim = soft(1 - N[..., 2], .5, .92)
inner = blur(al[..., 0], 9)
near = soft(1 - inner, .02, .42) * al[..., 0]  # 輪郭のすぐ内側
face = np.exp(-(((X - W * .41) / 150) ** 2 + ((Y - 860) / 190) ** 2))  # 顔は明るく保つ
lit = soft(N[..., 1] * .5 + .5, .1, .95)
shade = np.array([.66, .6, .95], 'f4') * (1 - lit[..., None]) + np.array([1.04, .96, 1.], 'f4') * lit[..., None]
shade = shade * (1 - face[..., None] * .85) + face[..., None] * .66
col = col * shade * (1 - .62 * np.clip((Y / H - .58) / .3, 0, 1))[..., None]
L, R = (soft(-N[..., 0], .15, .9), soft(N[..., 0], .15, .9))
k = (rim * .55 + near * 1.15)[..., None] * (1 - face[..., None] * .6)
col += k * (L[..., None] * hexc(0x58b8ff) * 1.5 + R[..., None] * hexc(0xff9a5a) * 1.9 + soft(N[..., 1], .3, 1)[..., None] * hexc(0xffb8a0) * 1.1)
col += (L * .05)[..., None] * hexc(0x4cc4ff) + (R * .04)[..., None] * hexc(0xff6a8a)
# 体のまわりに、暗い影を落としてから光をにじませ、背景から浮かせる
halo = blur(al[..., 0], 30)
bg += light
bg *= (1 - .34 * (halo * (1 - al[..., 0])))[..., None]
bg += (blur(al[..., 0], 46) * (1 - al[..., 0]))[..., None] * hexc(0xff8f6a) * .2 * np.clip(1.5 - Y / H * 1.7, 0, 1)[..., None]
im = bg * (1 - al) + col * al

# --- 手前の炎と、舞う火の粉・氷の粒・紙 ---
fore = np.zeros_like(im)
for i in range(190):
    x, y = rng.uniform(0, W), rng.uniform(H * .08, H * .9)
    r = rng.exponential(2.6) + 1.4
    c = [FIRE, 0xffc46a, ICE, 0xff8ab0, 0xfff0d0, DARK][rng.choice(6, p=[.25, .25, .18, .14, .12, .06])]
    if abs(x - W * .5) < 330 and y > 640 and rng.random() < .85: continue
    m = np.zeros((H, W, 3), 'f4') if False else None
    x0, x1, y0, y1 = int(max(0, x - r * 8)), int(min(W, x + r * 8)), int(max(0, y - r * 8)), int(min(H, y + r * 8))
    q = np.hypot(X[y0:y1, x0:x1] - x, Y[y0:y1, x0:x1] - y)
    fore[y0:y1, x0:x1] += (np.exp(-(q / r) ** 2) * 1.6 + np.exp(-q / (r * 2)) * .3 * (q < r * 7.5))[..., None] * hexc(c)
im += fore
# 光のにじみ
hot = (im - .78).clip(0).clip(None, 4)
for s, p in ((6, .22), (22, .17), (70, .13), (190, .1)):
    q = cv2.resize(hot, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)
    im += cv2.resize(blur(q, max(.8, s / 4)), (W, H), interpolation=cv2.INTER_CUBIC).clip(0) * p
# 周りを落とし、階調を整える
v = np.hypot((X / W - .5) / .78, (Y / H - .44) / .74)
im *= (1 - .42 * soft(v, .55, 1.15))[..., None]
im *= .9
im = (im * (2.51 * im + .03)) / (im * (2.43 * im + .59) + .14)
im = im.clip(0, 1) ** (1 / 2.2)
im = im + (im - blur(im, 2)) * .35
im += rng.normal(size=im.shape[:2])[..., None] * .007
im = (im.clip(0, 1) * 255).astype('u1')
from PIL import Image
Image.fromarray(im).save(out, quality=86, method=6)
