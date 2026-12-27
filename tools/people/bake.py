"""VRoid のサンプル（.vrm。CC0 と公式サンプル）から、ゲーム用の人物（形・骨の重み・表情の差分・貼り絵）を作る。

使い方: python3 -I bake.py <vrm のフォルダ> <出力フォルダ> [名前...]
"""
import io, json, os, struct, sys
import numpy as np
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cast import AA, AC, CAST, DK, FU, HF, HM, SB, SN, VR, VT, VV
from tailor import Body, Tailor

SRC, OUT, ONLY = sys.argv[1], sys.argv[2], sys.argv[3:]
os.makedirs(OUT, exist_ok=True)
CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
GB = ['hips', 'spine', 'torso', 'neck', 'head'] + [f'{n}{s}{k}' for s in 'LR' for n, k in (('clav', ''), ('arm', 1), ('arm', 2), ('hand', ''), ('fing', 1), ('fing', 2))] + [f'{n}{s}{k}' for s in 'LR' for n, k in (('leg', 1), ('leg', 2), ('foot', ''), ('toe', ''))]
NB = len(GB); LL, LR = GB.index('legL1'), GB.index('legR1')

def to_game(b):
    """VRM の骨 → ゲーム側の25本。親指は手に、ほかの4本の指は付け根とその先の2本にまとめる"""
    s = 'L' if b.startswith('left') else 'R'; n = b.replace('left', '').replace('right', '')
    if b == 'hips': return {'hips': 1}
    if b == 'spine': return {'spine': 1}
    if b == 'chest': return {'spine': .4, 'torso': .6}
    if b == 'neck': return {'neck': 1}
    if n == 'Shoulder': return {f'clav{s}': 1}
    if b in ('head', 'leftEye', 'rightEye', 'jaw'): return {'head': 1}
    if n == 'UpperArm': return {f'arm{s}1': 1}
    if n == 'LowerArm': return {f'arm{s}2': 1}
    if n == 'Hand' or n.startswith('Thumb'): return {f'hand{s}': 1}
    if any(n.startswith(f) for f in ('Index', 'Middle', 'Ring', 'Little')): return {f"fing{s}{1 if n.endswith('Proximal') else 2}": 1}
    if n == 'UpperLeg': return {f'leg{s}1': 1}
    if n == 'LowerLeg': return {f'leg{s}2': 1}
    if n == 'Foot': return {f'foot{s}': 1}
    if n == 'Toes': return {f'toe{s}': 1}
    return {'torso': 1}
def rz(t): return np.array([[np.cos(t), -np.sin(t), 0], [np.sin(t), np.cos(t), 0], [0, 0, 1]])
FLIP = np.array([-1.0, 1, -1])  # VRM 0.x は後ろ向き。正面を +Z にそろえる

class Vrm:
    def __init__(s, name):
        b = open(f'{SRC}/{name}.vrm', 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.j = json.loads(b[20:20 + n]); s.b = b[28 + n:]; V = s.j['extensions']['VRM']
        assert V['meta']['licenseName'] == 'CC0' or name in (AA, AC), name
        s.img = {}; N = s.j['nodes']; up = {c: i for i, q in enumerate(N) for c in q.get('children', [])}; s.hb = {h['node']: h['bone'] for h in V['humanoid']['humanBones']}; s.node = {b: i for i, b in s.hb.items()}
        pos = {}
        def at(i):
            if i not in pos: pos[i] = np.array(N[i].get('translation', [0, 0, 0])) + (at(up[i]) if i in up else 0)
            return pos[i]
        s.at = {b: at(i) * FLIP for i, b in s.hb.items()}; s.raw = {i: at(i) * FLIP for i in range(len(N))}
        def owner(i):
            while i is not None and i not in s.hb: i = up.get(i)
            return s.hb[i] if i is not None else 'hips'
        # 腕を下ろす。肩は少しだけ、上腕で残りを回し、指は軽く曲げる
        R, P = {}, {}
        for b in s.hb.values(): R[b] = np.eye(3)
        for q, side in ((1, 'left'), (-1, 'right')):
            R[side + 'Shoulder'] = rz(-q * .16)
            for n in ('UpperArm', 'LowerArm', 'Hand'): R[side + n] = rz(-q * ((1.46 if n == 'UpperArm' else 1.53) - (.07 if name == HF else 0)))
            for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Little'):
                for k, seg in enumerate(('Proximal', 'Intermediate', 'Distal')):
                    if side + f + seg in R: R[side + f + seg] = rz(-q * (1.5 if f == 'Thumb' else 1.62 + .22 * k))
        def place(b):
            if b not in P:
                i = up.get(s.node[b]); 
                while i is not None and i not in s.hb: i = up.get(i)
                P[b] = s.at[b] if i is None else R[s.hb[i]] @ (s.at[b] - s.at[s.hb[i]]) + place(s.hb[i])
            return P[b]
        for b in s.hb.values(): place(b)
        s.P, s.parts = P, []; inv = {}
        for g in V['blendShapeMaster']['blendShapeGroups']: inv[g['name']] = g['binds']
        for nd in N:
            if 'mesh' not in nd or 'skin' not in nd: continue
            me, J = s.j['meshes'][nd['mesh']], s.j['skins'][nd['skin']]['joints']
            for pr in me['primitives']:
                A = pr['attributes']; mat = s.j['materials'][pr['material']]; idx = s.acc(pr['indices']).astype(int).ravel(); use = np.unique(idx); re = np.full(use.max() + 1, -1); re[use] = np.arange(len(use))
                v, nn, uv, jj, ww = (s.acc(A[k])[use] for k in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0')); v, nn = v * FLIP, nn * FLIP
                own = [owner(i) for i in J]; skirt = np.array(['kirt' in N[i].get('name', '') for i in J]); g = np.zeros((len(v), NB)); Mv = np.zeros((len(v), 3, 4)); q = np.zeros_like(v); qn = np.zeros_like(v); ww = ww / ww.sum(1, keepdims=True)
                for k in range(4):
                    w, bi = ww[:, k], jj[:, k].astype(int)
                    for x in np.unique(bi[w > 0]):
                        m = (bi == x) & (w > 0); b = own[x]; Mv[m, :, :3] += w[m, None, None] * R[b]; Mv[m, :, 3] += w[m, None] * (P[b] - R[b] @ s.at[b]); q[m] += w[m, None] * ((v[m] - s.at[b]) @ R[b].T + P[b]); qn[m] += w[m, None] * (nn[m] @ R[b].T)
                        if skirt[x] or (b == 'hips' and me['name'].startswith('Body') and False): # 裾は脚について動く
                            t = np.clip((P['leftUpperLeg'][1] + .02 - q[m][:, 1]) / .34, 0, .62); l = np.clip(.5 + v[m][:, 0] / .14, 0, 1); g[m, 0] += w[m] * (1 - t); g[m, LL] += w[m] * t * l; g[m, LR] += w[m] * t * (1 - l)
                        else:
                            for t, a in to_game(b).items(): g[m, GB.index(t)] += w[m] * a
                mor = {}
                for nm, binds in inv.items():
                    d = np.zeros_like(v)
                    for bd in binds:
                        if bd['mesh'] == nd['mesh'] and bd['index'] < len(pr.get('targets', [])): d += s.acc(pr['targets'][bd['index']]['POSITION'])[use] * FLIP * bd['weight'] / 100
                    if np.abs(d).max() > 1e-5: mor[nm] = d
                s.parts.append(dict(rv=v, M=Mv, cloth=me['name'].startswith('Body') and '_Body_' not in mat['name'], mesh=me['name'][:4], mat=mat['name'], tex=mat['pbrMetallicRoughness'].get('baseColorTexture', {}).get('index'), col=mat['pbrMetallicRoughness'].get('baseColorFactor', [1, 1, 1, 1]), v=q, n=qn / np.maximum(np.linalg.norm(qn, axis=1, keepdims=True), 1e-6), uv=uv, g=g, idx=re[idx], mor=mor))
    def acc(s, i):
        a = s.j['accessors'][i]; bv = s.j['bufferViews'][a['bufferView']]; n = NC[a['type']]; t = np.dtype(CT[a['componentType']]); o = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride') or n * t.itemsize
        return np.ndarray((a['count'], n), t, s.b, o, (st, t.itemsize)).astype(float)
    def tex(s, i):
        im = s.j['images'][s.j['textures'][i]['source']]; bv = s.j['bufferViews'][im['bufferView']]; return Image.open(io.BytesIO(s.b[bv['byteOffset']:bv['byteOffset'] + bv['byteLength']])).convert('RGBA')

_v = {}
def load(n):
    if n not in _v: _v[n] = Vrm(n); _v[n].hair = next(p['tex'] for p in _v[n].parts if p['mesh'] == 'Hair')
    return _v[n]

def flesh(q, k):
    """貼り絵の肌の色。顔は頬から顎、体は全体の明るい所の真ん中"""
    p = next(p for p in q.parts if kind(p['mat']) == k); a = np.asarray(q.tex(p['tex'])).astype(float); a = a[int(a.shape[0] * .8):int(a.shape[0] * .86), int(a.shape[1] * .3):int(a.shape[1] * .7)] if k == 'face' else a
    a = a[(a[..., 3] > 200) & (lum(a) > 150)][:, :3]; return np.median(a, 0)
def scalp(im, col):
    """額の生え際に描かれた地毛を、髪の色へ替える"""
    a = np.asarray(im).astype(float); y = np.arange(a.shape[0])[:, None] / a.shape[0]; m = (np.clip((150 - lum(a)) / 40, 0, 1) * (y < .66) * (np.abs(np.arange(a.shape[1]) / a.shape[1] - .5) > np.clip((y - .42) * 9, 0, .28)))[..., None]
    a[..., :3] = a[..., :3] * (1 - m) + np.array(col) * .55 * m; return Image.fromarray(a.clip(0, 255).astype('uint8'))

_b = {}
def solid(n):
    if n not in _b: _b[n] = Body(load(n), GB)
    return _b[n]

def shoes(n, B):
    """別の体の靴を、足首の骨に合わせて持ってくる"""
    S, out = load(n), []
    for p in S.parts:
        if kind(p['mat']) == 'shoe': v = p['v'].copy(); l = v[:, 0] > 0; v[l] += B.P['leftFoot'] - S.P['leftFoot']; v[~l] += B.P['rightFoot'] - S.P['rightFoot']; out.append({**p, 'v': v})
    return out

def lum(a): return a[..., 0] * .3 + a[..., 1] * .59 + a[..., 2] * .11
def dye(img, col, keep=None, lo=.5, hi=.62):
    """陰影を残して色だけ替える。keep は色を残す画素を選ぶ関数"""
    a = np.asarray(img).astype(float); L = lum(a) / 255; on = a[..., 3] > 40; m = np.ones(L.shape) if keep is None else 1 - keep(a); s = L[on & (m > .5)]
    if not len(s): return img
    p0, p1 = np.percentile(s, [4, 97]); t = np.clip((L - p0) / max(.06, p1 - p0), 0, 1.15)[..., None]; c = np.array(col, float); r = c * (lo + hi * t) + 255 * np.clip(t - .82, 0, 1) * .35
    a[..., :3] = a[..., :3] * (1 - m[..., None]) + np.clip(r, 0, 255) * m[..., None]; return Image.fromarray(a.astype('uint8'))
# 白いシャツを残し、色の濃いベストだけを染める
def shirt(a): return np.clip((lum(a) / 255 - .5) / .12, 0, 1)
def times(img, col): a = np.asarray(img).astype(float); a[..., :3] *= np.array(col) / 255; return Image.fromarray(a.clip(0, 255).astype('uint8'))

A = 2048  # 貼り絵の作業用の大きさ。書き出すときに size へ縮める
RECT = {'tops': (0, 0, 448, 448), 'face': (448, 0, 320, 320), 'hair': (768, 0, 256, 256), 'hair2': (768, 256, 256, 256), 'bottom': (448, 320, 320, 256), 'body': (0, 448, 256, 256), 'shoe': (256, 448, 192, 192), 'acc': (448, 576, 160, 128), 'back': (608, 576, 160, 128),
        'iris': (768, 512, 256, 128), 'light': (768, 640, 256, 128), 'mouth': (0, 704, 256, 160), 'eyewhite': (256, 640, 192, 64), 'line': (256, 704, 256, 112), 'lash': (512, 704, 256, 112), 'brow': (512, 816, 256, 80), 'extra': (256, 816, 128, 80), 'white': (960, 960, 64, 64), 'inner': (0, 896, 480, 128), 'inner2': (480, 896, 480, 128)}
KIND = [('FaceMouth', 'mouth'), ('EyeWhite', 'eyewhite'), ('FaceEyeline', 'line'), ('FaceEyelash', 'lash'), ('FaceBrow', 'brow'), ('EyeIris', 'iris'), ('EyeHighlight', 'light'), ('Face_00_SKIN', 'face'), ('EyeExtra', None), ('_Body_', 'body'), ('Tops', 'tops'), ('Onepiece', 'tops'), ('Bottoms', 'bottom'), ('Shoes', 'shoe'), ('Accessory', 'acc'), ('HairBack', 'back')]
RECT = {k: tuple(x * 2 for x in v) for k, v in RECT.items()}
def kind(m):
    for k, v in KIND:
        if k in m: return v
    return 'hair2' if m.endswith('HAIR_02') else 'hair'

def smooth(p):
    """各面を4つに分け、辺の真ん中を両端の向きに合わせて膨らませる（PN三角形）。角張った輪郭が丸くなる"""
    idx = p['idx'].reshape(-1, 3); e = np.sort(np.concatenate([idx[:, [0, 1]], idx[:, [1, 2]], idx[:, [2, 0]]]), 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.ravel(); a, b = u[:, 0], u[:, 1]
    v, n = p['v'], p['n']; d = v[b] - v[a]; dot = lambda x, y: (x * y).sum(1, keepdims=True); bend = (dot(d, n[b]) * n[b] - dot(d, n[a]) * n[a]) / 8
    # 折り目や薄い縁で膨らみすぎないように抑える
    lim = np.linalg.norm(d, axis=1, keepdims=True) * .12; size = np.maximum(np.linalg.norm(bend, axis=1, keepdims=True), 1e-9); flat = np.clip((dot(n[a], n[b]) - .2) / .4, 0, 1); bend = bend * np.minimum(1, lim / size) * flat
    nn = n[a] + n[b]; nn -= 1.5 * d * dot(d, nn) / np.maximum(dot(d, d), 1e-12) * .5 * flat; nn /= np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9); F = len(idx); m = inv + len(v); m0, m1, m2 = m[:F], m[F:2 * F], m[2 * F:]; mid = lambda x: np.concatenate([x, (x[a] + x[b]) / 2])
    return {**p, 'v': np.concatenate([v, (v[a] + v[b]) / 2 + bend]), 'n': np.concatenate([n, nn]), 'uv': mid(p['uv']), 'rv': mid(p['rv']), 'g': mid(p['g']), 'mor': {k: mid(x) for k, x in p['mor'].items()}, 'idx': np.concatenate([np.stack(q, 1) for q in ((idx[:, 0], m0, m2), (m0, idx[:, 1], m1), (m2, m1, idx[:, 2]), (m0, m1, m2))]).ravel()}

def strands(im, w, h, seed):
    """髪の絵に毛筋を描き込む。太い房・毛束・細い毛の3段階を重ね、流れは少しだけうねらせる"""
    rng = np.random.default_rng(seed); a = np.asarray(im.resize((w, h), Image.LANCZOS)).astype(float); y, x = np.mgrid[0:h, 0:w].astype(float); ty = y / h; g = np.zeros((h, w))
    x = x + 5 * np.sin(ty * 5 + 1.3) + 2.5 * np.sin(ty * 13 + x / w * 6)
    for n, amp, soft in ((11, .13, 1), (34, .17, 1), (96, .15, 0)):
        q = np.clip(x / w * n + n, 0, None); i = q.astype(int); u = q - i; val = rng.uniform(-1, 1, (n * 3 + 2, 9)); r = ty * 7.99; j = r.astype(int); v = r - j; v = v * v * (3 - 2 * v)
        s = val[i, j] * (1 - v) + val[i, j + 1] * v  # 1本ずつ、根元から先まで濃さがゆっくり変わる
        g += amp * s - amp * .9 * np.clip(np.abs(u - .5) * 2 - .62, 0, 1) / .38 * (.6 + .4 * rng.random(n * 3 + 2)[i]) * (.55 if soft else .8)
    a[..., :3] = np.clip(a[..., :3] * np.exp(g * 1.15 + .1)[..., None] + np.clip(g, 0, 1)[..., None] * 26, 0, 255); a[..., 3] = 255
    return Image.fromarray(a.astype('uint8'))

def wisps(locks, centre, count, rect, seed):
    """髪の房ごとに、房の流れに沿う細い毛束を足す。先は房より少し長く、散らばって細くとがる"""
    rng = np.random.default_rng(seed); x0, y0, w, h = rect; out = []; size = [np.linalg.norm(np.ptp(l['v'], axis=0)) for l in locks]; order = np.argsort(size)[::-1]; order = [i for i in order if size[i] > .05][:count]
    for n in range(count if order else 0):
        L = locks[order[n % len(order)]]; v = L['v']; vv = L['uv'][:, 1]; par = np.where(vv > .5, 1 - vv, vv) if np.ptp(vv) > .6 and np.ptp(L['uv'][:, 1][:len(vv) // 4]) < .6 else vv
        q = v - v.mean(0); ax = np.linalg.svd(q, full_matrices=False)[2][0]; t = q @ ax
        if np.corrcoef(par, t)[0, 1] < 0 and abs(np.corrcoef(par, t)[0, 1]) > .5: ax, t = -ax, -t
        elif abs(np.corrcoef(par, t)[0, 1]) <= .5 and np.linalg.norm(v[t.argmin()] - centre - [0, .1, 0]) > np.linalg.norm(v[t.argmax()] - centre - [0, .1, 0]): ax, t = -ax, -t
        t = (t - t.min()) / max(np.ptp(t), 1e-6); K = 8; at = np.linspace(0, 1, K); C = []; Wd = []
        for a in at:
            m = np.exp(-((t - a) / .09) ** 2)[:, None] + 1e-9; c = (v * m).sum(0) / m.sum(); C.append(c); Wd.append(np.sqrt((((v - c) ** 2).sum(1, keepdims=True) * m).sum() / m.sum()))
        C = np.array(C); T = np.gradient(C, axis=0); T /= np.maximum(np.linalg.norm(T, axis=1, keepdims=True), 1e-6); O = C - centre; O -= (O * T).sum(1, keepdims=True) * T; O /= np.maximum(np.linalg.norm(O, axis=1, keepdims=True), 1e-6); X = np.cross(T, O)
        half = float(np.median(Wd)); off = rng.uniform(-.75, .75) * half; fan = rng.uniform(-.013, .013); lift = rng.uniform(.25, .6) * min(half, .014); wide = np.clip(half * rng.uniform(.2, .34), .0022, .0052); more = rng.uniform(.0, .02); u0 = rng.uniform(.05, .8)
        s = at[:, None]; ctr = C + X * (off * (1 - .3 * s) + fan * s ** 2) + O * (lift + .004 * s ** 2 * rng.uniform(-.3, 1)) + T * more * s ** 3; r = wide * np.clip(np.minimum(at / .25 + .25, 1), 0, 1) * np.clip((1 - at) / .55, 0, 1) ** .7
        r = r[:, None]; ring = [ctr - X * r, ctr + O * r * .55, ctr + X * r]; P = np.stack(ring, 1).reshape(-1, 3); N = np.stack([O * .75 - X * .6, O, O * .75 + X * .6], 1).reshape(-1, 3); N /= np.linalg.norm(N, axis=1, keepdims=True)
        U = np.stack([np.stack([np.full(K, x0 + w * (u0 + du)), y0 + h * (.12 + .7 * at)], 1) for du in (0, .05, .1)], 1).reshape(-1, 2) / A; f = []
        for k in range(K - 1):
            for c in (0, 1): b = k * 3 + c; f += [b, b + 3, b + 1, b + 1, b + 3, b + 4] if k < K - 2 else [b, b + 3, b + 1]
        near = np.array([((v - p) ** 2).sum(1).argmin() for p in P]); f = np.array(f).reshape(-1, 3)
        face = np.cross(P[f[:, 1]] - P[f[:, 0]], P[f[:, 2]] - P[f[:, 0]]); flip = (face * N[f[:, 0]]).sum(1) < 0; f[flip] = f[flip][:, ::-1]; z = np.zeros_like(P)
        out.append(dict(key='wisp', v=P, n=N, g=L['g'][near], idx=f.ravel(), uv=U, blink=z, talk=z))
    return out

def bake(name, c):
    B, Hr, Fc = load(c['body']), load(c['hair']), load(c.get('face', c['body'])); atlas = Image.new('RGBA', (A, A), (0, 0, 0, 0)); parts = []
    # 髪は頭の骨と大きさを合わせて載せ替える
    def head_size(q): f = [p for p in q.parts if kind(p['mat']) == 'face'][0]['v']; return np.ptp(f[:, 0]), f
    # 顔は、首の付け根の骨に合わせて載せ替える。big は体に対する頭の大きさ
    kb, fb = head_size(Fc); kh, _ = head_size(Hr); big = c.get('big', 1); kf = kb / kh * big; hb, hh, hf = B.P['head'], Hr.P['head'], Fc.P['head']
    src = [(p, B, None) for p in B.parts if p['mesh'] not in ('Hair', 'Face')] + ([(p, load(c['shoes']), None) for p in shoes(c['shoes'], B)] if 'shoes' in c else []) + [(p, Fc, (hf, hb, big)) for p in Fc.parts if p['mesh'] == 'Face'] + [(p, Hr, (hh, hb, kf)) for p in Hr.parts if p['mesh'] == 'Hair']
    # 同じ材質に分かれた面は、貼り絵の切り出し範囲をそろえるため先にまとめる
    box = {}
    for p, q, _ in src:
        u = p['uv'] - np.floor(p['uv'].min(0) + 1e-4); a = box.setdefault((id(q), p['mat']), [u.min(0), u.max(0)]); a[0] = np.minimum(a[0], u.min(0)); a[1] = np.maximum(a[1], u.max(0))
    wear = c.get('wear'); tailor = Tailor(solid(c['body']), wear, c['body'] == HF) if wear else None; locks = []; seed = sum(map(ord, name.split('-')[0]))
    skin = np.array(c.get('tone', (255, 255, 255)), float)
    for p, q, mv in src:
        key = kind(p['mat'])
        if key is None or p['tex'] is None: continue
        if wear and key in ('tops', 'bottom', 'acc') and p['mesh'] == 'Body' or key == 'shoe' and q is B and 'shoes' in c: continue
        if p['mat'].endswith('HAIR_03') and c['hair'] == VT: continue # 耳の形の飾りは使わない
        im = (load(FU) if key == 'hair' and c['hair'] == HM else q).tex(load(FU).hair if key == 'hair' and c['hair'] == HM else p['tex']); uv = p['uv'].copy(); uv -= np.floor(uv.min(0) + 1e-4); lo, hi = np.maximum(box[id(q), p['mat']][0] - .004, 0), np.minimum(box[id(q), p['mat']][1] + .004, 1); x, y, w, h = RECT[key]
        im = times(im, np.array(p['col'][:3]) ** (1 / 2.2) * 255) if min(p['col'][:3]) < .99 else im
        im = im.crop((int(lo[0] * im.width), int(lo[1] * im.height), int(np.ceil(hi[0] * im.width)), int(np.ceil(hi[1] * im.height))))
        if key == 'body' and q is not Fc and c.get('face') in (AA, AC): im = times(im, np.minimum(flesh(Fc, 'face') / flesh(q, 'body'), 1.12) * 255)
        if key == 'face' and c.get('face') in (AA, AC): im = scalp(im, c['hairc'])
        if key in ('face', 'body', 'mouth'): im = times(im, skin)
        if (key in ('hair', 'back') or key == 'hair2' and c['hair'] in (FU, VR, VT, VV, AA)) and 'hairc' in c: im = dye(im, c['hairc'])
        if key == 'brow' and 'hairc' in c: im = dye(im, np.array(c['hairc']) * .6)
        if key == 'iris' and 'iris' in c: im = dye(im, c['iris'], lo=.34 if c.get('face') in (AA, AC) else .12, hi=1.05)
        if key == 'tops' and 'vest' in c: im = dye(im, c['vest'], shirt if c['body'] in (FU, SB, SN) and not c.get('all') else None, *((.55, .55) if c['body'] in (FU, SB, SN) else (.62, .46)))
        if key == 'acc' and 'tie' in c: im = dye(im, c['tie'])
        if key == 'bottom' and 'bottom' in c: im = dye(im, c['bottom'])
        # 透けた所の色を周りから広げ、縮めたときの黒ずみを防ぐ
        a = np.asarray(im).astype(float); 
        if a[..., 3].min() < 250 and (a[..., 3] > 60).any(): m = a[a[..., 3] > 60][:, :3].mean(0); k = (a[..., 3:] / 255) ** .5; a[..., :3] = a[..., :3] * k + m * (1 - k); im = Image.fromarray(a.astype('uint8'))
        if key in ('hair', 'hair2'): im = strands(im, w - 8, h - 8, seed)
        im = im.resize((w - 8, h - 8), Image.LANCZOS); atlas.paste(im.resize((w, h)), (x, y)); atlas.paste(im, (x + 4, y + 4)); t = np.clip((uv - lo) / (hi - lo), 0, 1)
        if c.get('sub', 1) and key not in ('hair', 'hair2', 'back'): p = smooth({**p, 'uv': t}); t = p['uv']
        v = p['v'].copy(); p['rv0'] = p.get('rv')
        if key == 'body' and wear: bare = tailor.body(p['rv0']); T3 = p['idx'].reshape(-1, 3); p = {**p, 'idx': T3[bare[T3].any(1)].ravel()}
        elif key == 'body' and c['body'] in (FU, HM): # ズボンに隠れる脚は描かない
            leg = p['g'][:, LL:].sum(1) > .3; p = {**p, 'idx': p['idx'].reshape(-1, 3)[~leg[p['idx'].reshape(-1, 3)].any(1)].ravel()}
        if key == 'body' and 'hairc' in c and not c.get('cap'): # 頭の後ろは体の側にある。髪の間から肌が見えないよう、地毛の色で塗る
            pen = ImageDraw.Draw(atlas); T3 = p['idx'].reshape(-1, 3); T3 = T3[(v[T3, 1] > B.P['head'][1] + .075).all(1)]; at = np.stack([x + 4 + t[:, 0] * (w - 8), y + 4 + t[:, 1] * (h - 8)], 1)
            for q3 in at[T3]: pen.polygon([tuple(z) for z in q3], fill=tuple(int(z * .55) for z in c['hairc']) + (255,), outline=tuple(int(z * .55) for z in c['hairc']) + (255,))
        if mv: v = (v - mv[0]) * mv[2] + mv[1]
        if key == 'hair': locks.append(dict(v=v, uv=p['uv'], g=p['g']))
        mor = {k: m * (mv[2] if mv else 1) for k, m in p['mor'].items()}
        if 'mood' in c and c['mood'][0] in mor: v = v + mor[c['mood'][0]] * c['mood'][1]
        # 表情で目を細めた分だけ、まばたきの量を減らす
        less = 1 - (c['mood'][1] * .8 if 'mood' in c and c['mood'][0] in ('Fun', 'Joy') else 0)
        n = p['n']
        if key in ('face', 'mouth', 'eyewhite', 'iris', 'light', 'line', 'lash', 'brow'): # 顔の陰は、鼻や口で乱れないよう丸い面として付ける
            hc = np.array([0, B.P['head'][1] + .07, B.P['head'][2] - .02]); q2 = (v - hc) * [1, .45, 1]; q2[:, 2] += .03; q2 /= np.linalg.norm(q2, axis=1, keepdims=True); n = n * .1 + q2 * .9; n /= np.linalg.norm(n, axis=1, keepdims=True)
        parts.append(dict(key=key, v=v, n=n, g=p['g'], idx=p['idx'], uv=np.stack([(x + 4 + t[:, 0] * (w - 8)) / A, (y + 4 + t[:, 1] * (h - 8)) / A], 1), blink=mor.get('Blink', np.zeros_like(v)) * less, talk=mor.get('A', np.zeros_like(v)) * .7))
    if wear: # 仕立てた服を着せる
        made, art = tailor.all({q: RECT[q] for q in ('tops', 'inner', 'inner2', 'bottom', 'acc')})
        for im, at in art: atlas.paste(im, at)
        parts += [{**p, 'blink': np.zeros_like(p['v']), 'talk': np.zeros_like(p['v'])} for p in made]
    if not c.get('cap') and c.get('wisps', 44): parts += wisps(locks, B.P['head'] + [0, .09 * big, .01], c.get('wisps', 44), RECT['hair'], seed)
    # 同じ種類の部品を1つにまとめる
    merged = []
    for key in dict.fromkeys(p['key'] for p in parts):
        q = [p for p in parts if p['key'] == key]; o = np.cumsum([0] + [len(p['v']) for p in q]); merged.append(dict(key=key, idx=np.concatenate([p['idx'] + b for p, b in zip(q, o)]), **{f: np.concatenate([p[f] for p in q]) for f in ('v', 'n', 'g', 'uv', 'blink', 'talk')}))
    parts = merged; x, y, w, h = RECT['white']; atlas.paste((255, 255, 255, 255), (x, y, x + w, y + h))
    allv = np.concatenate([p['v'] for p in parts if p['key'] not in ('hair', 'hair2', 'wisp')]); floor = allv[:, 1].min(); face = np.concatenate([p['v'] for p in parts if p['key'] == 'face']); k = c.get('h', 1.72 if (c['body'] if wear else c.get('face', c['body'])) in (FU, HM) else 1.6) / (face[:, 1].max() - floor)
    f = lambda q: (np.asarray(q) - [0, floor, 0]) * k
    if c.get('cap'): # 帽子の下に髪を収める
        face2 = face[face[:, 1] > np.percentile(face[:, 1], 5)]; top = face[:, 1].max(); line = top - .085; cz = (face[:, 2].max() + face[:, 2].min()) / 2 - .01
        for p in parts:
            if p['key'] in ('hair', 'hair2', 'back'): m = p['v'][:, 1] > line - .02; s = np.clip((p['v'][:, 1] - line + .02) / .03, 0, 1)[:, None]; r = p['v'] - [0, line, cz]; d = np.maximum(np.linalg.norm(r, axis=1, keepdims=True), 1e-4); p['v'] = p['v'] * (1 - s) + ([0, line, cz] + r * np.minimum(1, .082 / d)) * s
    r4 = lambda q: [round(float(x), 4) for x in q]; F = f(face); E = f(np.concatenate([p['v'] for p in parts if p['key'] == 'iris'])); E = E[E[:, 0] > 0]; mid = F[np.abs(F[:, 0]) < .01]; nose = mid[(mid[:, 1] < E[:, 1].mean()) & (mid[:, 1] > E[:, 1].mean() - .09)]; nose = nose[nose[:, 2].argmax()]
    Hv = f(np.concatenate([p['v'] for p in parts if p['key'] in ('hair', 'hair2', 'back')])); up = Hv[Hv[:, 1] > E[:, 1].mean() - .02]; T = f(np.concatenate([p['v'] for p in parts if p['key'] in ('tops', 'acc', 'vest', 'inner')])); fz = lambda y: float(T[(np.abs(T[:, 1] - y) < .04) & (np.abs(T[:, 0]) < .07), 2].max(initial=.09))
    P = B.P; j = lambda b: r4(f(P[b]));
    J = {'hips': 'hips', 'spine': 'spine', 'torso': 'chest', 'neck': 'neck', 'head': 'head'}
    for q, side in (('L', 'left'), ('R', 'right')): J.update({f'clav{q}': side + 'Shoulder', f'arm{q}1': side + 'UpperArm', f'arm{q}2': side + 'LowerArm', f'hand{q}': side + 'Hand', f'fing{q}1': side + 'MiddleProximal', f'fing{q}2': side + 'MiddleIntermediate', f'leg{q}1': side + 'UpperLeg', f'leg{q}2': side + 'LowerLeg', f'foot{q}': side + 'Foot', f'toe{q}': side + 'Toes'})
    out = {'name': name, 'bones': {b: j(J[b]) for b in GB}}
    out['mark'] = {'eye': r4([E[:, 0].mean(), E[:, 1].mean(), E[:, 2].max()]), 'nose': r4(nose), 'top': r4([0, np.percentile(up[:, 1], 99), 0]), 'wide': round(float(np.percentile(np.abs(up[:, 0]), 96)), 4), 'back': round(float(np.percentile(up[:, 2], 3)), 4), 'chest': [round(fz(y), 4) for y in (1.1, 1.2, 1.3)], 'hand': r4(f(P['leftHand'])), 'white': [(x + 64) / A, (y + 64) / A], 'tris': c.get('tris', 6400)}
    out['parts'] = [{'key': p['key'], 'pos': np.round(f(p['v']), 5).ravel().tolist(), 'nor': np.round(p['n'], 3).ravel().tolist(), 'uv': np.round(p['uv'], 5).ravel().tolist(), 'w': np.round(p['g'], 3).ravel().tolist(), 'idx': p['idx'].tolist(), 'blink': np.round(p['blink'] * k, 5).ravel().tolist() if p['blink'].any() else 0, 'talk': np.round(p['talk'] * k, 5).ravel().tolist() if p['talk'].any() else 0} for p in parts]
    json.dump(out, open(f'{OUT}/{name}.json', 'w')); size = c.get('size', 1024); (atlas if size == A else atlas.resize((size, size), Image.LANCZOS)).save(f'{OUT}/{name}.webp', quality=84, method=6)
    print(name, out['mark'], {p['key']: len(p['idx']) // 3 for p in parts}, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')

for n, c in CAST.items():
    if not ONLY or n in ONLY: bake(n, c)
