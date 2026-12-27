"""体の形（裸の体の面）から、長袖の服を仕立てる。

体からの距離の場を作り、「ゆとり」の分だけ外側の面を取り出して布にする。骨の重みは近くの体の面から写す。
貼り絵は型紙（前身頃・後ろ身頃・袖・ズボン）の上に、襟・ボタン・ポケット・織り柄を描く。
"""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from scipy import ndimage as nd
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

H = .005  # 距離の場の目の細かさ（m）
ramp = lambda x, a, b: np.clip((x - a) / (b - a), 0, 1)
mix = lambda a, b, k: a + (b - a) * k


class Body:
    """腕を横に広げた元の姿勢で持つ。rv は元の位置、M は下ろした姿勢へ移す変換"""
    def __init__(s, V, GB):
        P = [p for p in V.parts if p['mesh'] in ('Body', 'Face') and p['cloth'] is False]
        o = np.cumsum([0] + [len(p['rv']) for p in P]); s.v = np.concatenate([p['rv'] for p in P]); s.g = np.concatenate([p['g'] for p in P]); s.M = np.concatenate([p['M'] for p in P])
        s.f = np.concatenate([p['idx'].reshape(-1, 3) + b for p, b in zip(P, o)]); s.GB, s.at = GB, V.at
        a = V.at; s.neck, s.hip, s.knee, s.foot = a['neck'][1], a['leftUpperLeg'][1], a['leftLowerLeg'][1], a['leftFoot'][1]
        s.sx, s.sy, s.elbow, s.wrist = abs(a['leftUpperArm'][0]), a['leftUpperArm'][1], abs(a['leftLowerArm'][0]), abs(a['leftHand'][0]); s.az = a['leftUpperArm'][2]; s.nz = a['neck'][2]; s.floor = s.v[:, 1].min()
        s.leg = [(abs(a[k][0]), a[k][2]) for k in ('leftLowerLeg', 'leftUpperLeg')]; s.waist = mix(s.hip, a['chest'][1], .42)
        use = (np.abs(s.v[:, 0]) < s.wrist + .1); s.tree = cKDTree(s.v[use]); s.pick = np.where(use)[0]
        s.lo = np.array([-s.wrist - .12, s.floor - .04, s.v[:, 2].min() - .12]); hi = np.array([s.wrist + .12, s.neck + .16, s.v[:, 2].max() + .12]); s.n = np.ceil((hi - s.lo) / H).astype(int)
        s.X = [s.lo[i] + H * np.arange(s.n[i]) for i in range(3)]
        # 面を細かく打った点からの距離に、外から水を流して内と外の印を付ける
        T = s.v[s.f]; e = np.linalg.norm(np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]), axis=1) / 2; rng = np.random.default_rng(1); k = np.repeat(np.arange(len(T)), np.ceil(e / (.0018 ** 2)).astype(int) + 2); r = rng.random((len(k), 2)); q = r.sum(1) > 1; r[q] = 1 - r[q]
        pts = T[k, 0] + (T[k, 1] - T[k, 0]) * r[:, :1] + (T[k, 2] - T[k, 0]) * r[:, 1:]; near = np.zeros(s.n, bool); i = np.round((pts - s.lo) / H).astype(int); i = i[((i >= 0) & (i < s.n)).all(1)]; near[tuple(i.T)] = True
        band = nd.binary_dilation(near, iterations=3); d = nd.distance_transform_edt(~near) * H; c = np.argwhere(band); d[band] = cKDTree(pts).query(s.lo + c * H, workers=-1)[0]
        free = d > .0045; lab, _ = nd.label(free); out = lab == lab[0, 0, 0]; out = nd.binary_dilation(out, iterations=1) & (d > .0005) | out
        s.d = nd.gaussian_filter(np.where(out, d, -d), 1.0).astype('f4')

    def grid(s): return np.meshgrid(*s.X, indexing='ij', sparse=True)

    def hang(s, y0, xm):
        """y0 の高さから真下へ垂らした布の形（y0 より下で、体の出っ張りを引きずって落ちる）"""
        d = s.d.copy(); X, Y, _ = s.grid(); trunk = np.abs(X) < xm; d = np.where(trunk | (Y > y0), d, .3)
        k = int(round((y0 - s.lo[1]) / H)); d[:, :k] = np.minimum.accumulate(d[:, :k][:, ::-1], axis=1)[:, ::-1]; return d

    def cut(s, field, clips):
        """場の 0 の面を取り出し、clips の各関数が正になる側を切り落とす"""
        v, f, n, _ = marching_cubes(nd.gaussian_filter(field, .7), 0, allow_degenerate=False); v = v * H + s.lo; f = f[:, ::-1]
        t = v[f]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n = -n if (fn * n[f].sum(1)).sum() < 0 else n
        g = np.stack(np.gradient(nd.gaussian_filter(field, 1.2)), 0); n = np.stack([nd.map_coordinates(g[i], ((v - s.lo) / H).T, order=1) for i in range(3)], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
        if (fn * n[f].sum(1)).sum() < 0: f = f[:, ::-1]
        for c in clips: v, n, f = clip(v, n, f, c(v, n))
        # 切り離された小さな切れ端（体の内側の面など）を捨てる
        if len(f):
            from scipy.sparse import coo_matrix
            from scipy.sparse.csgraph import connected_components
            e = np.concatenate([f[:, [0, 1]], f[:, [1, 2]]]); _, l = connected_components(coo_matrix((np.ones(len(e)), e.T), (len(v),) * 2)); c = np.bincount(l[f[:, 0]]); f = f[c[l[f[:, 0]]] > c.max() * .03]; u, i = np.unique(f, return_inverse=True); v, n, f = v[u], n[u], i.reshape(-1, 3)
        return v, n, f

    def dress(s, v, n, skirt=None, leg=0):
        """近くの体の面から重みと姿勢を写して、腕を下ろした形にする。skirt より下は裾として脚に少しずつ付いて動く"""
        d, i = s.tree.query(v, k=14, workers=-1); w = 1 / (d + .012) ** 3; w /= w.sum(1, keepdims=True); i = s.pick[i]; g = (s.g[i] * w[..., None]).sum(1); M = (s.M[i] * w[..., None, None]).sum(1)
        if leg: # 股より下は、自分の側の脚だけに付ける
            q = 'LR' if leg > 0 else 'RL'; k = ramp(v[:, 1], s.hip + .01, s.hip - .07)
            for j in ('1', '2'): a, o = s.GB.index(f'leg{q[0]}{j}'), s.GB.index(f'leg{q[1]}{j}'); mv = g[:, o] * k; g[:, a] += mv; g[:, o] -= mv
            for j in ('foot', 'toe'): a, o = s.GB.index(j + q[0]), s.GB.index(j + q[1]); mv = g[:, o] * k; g[:, a] += mv; g[:, o] -= mv
        if skirt is not None:
            top, far = skirt; k = ramp(top - v[:, 1], .06, .2)[:, None]; t = np.full(len(v), far); l = np.clip(.5 + v[:, 0] / .16, 0, 1); G = np.zeros_like(g); G[:, 0] = 1 - t; G[:, s.GB.index('legL1')] = t * l; G[:, s.GB.index('legR1')] = t * (1 - l); on = k * (np.abs(v[:, :1]) < .4); g = g * (1 - on) + G * on
        return np.einsum('nij,nj->ni', M[:, :, :3], v) + M[:, :, 3], np.einsum('nij,nj->ni', M[:, :, :3], n), g / np.maximum(g.sum(1, keepdims=True), 1e-9)


def clip(v, n, f, s):
    """s > 0 の側を、境目でまっすぐ切り落とす"""
    a = s[f] > 0; c = a.sum(1); keep = [f[c == 0]]; nv, nn, m = [v], [n], len(v)
    for cnt in (1, 2):
        q = f[c == cnt]; b = a[c == cnt]
        if not len(q): continue
        r = np.argmax(b if cnt == 1 else ~b, 1); q = np.stack([q[np.arange(len(q)), (r + j) % 3] for j in range(3)], 1); p = []
        for j in (1, 2): t = (s[q[:, 0]] / (s[q[:, 0]] - s[q[:, j]]))[:, None]; nv.append(v[q[:, 0]] * (1 - t) + v[q[:, j]] * t); nn.append(n[q[:, 0]] * (1 - t) + n[q[:, j]] * t); p.append(np.arange(m, m + len(q))); m += len(q)
        if cnt == 2: keep.append(np.stack([q[:, 0], p[0], p[1]], 1))
        else: keep += [np.stack([p[0], q[:, 1], q[:, 2]], 1), np.stack([p[0], q[:, 2], p[1]], 1)]
    v, n, f = np.concatenate(nv), np.concatenate(nn), np.concatenate(keep); key = np.round(v * 2e5).astype(np.int64); _, i, j = np.unique(key, axis=0, return_index=True, return_inverse=True); f = j.ravel()[f]; f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 0] != f[:, 2])]; return v[i], n[i], f


# --- 布 ---
def weave(kind, w, h, ppm, col, seed=1):
    """織り柄。ppm は 1m あたりの画素数。返すのは色の画像（float）"""
    rng = np.random.default_rng(seed); y, x = np.mgrid[0:h, 0:w] / ppm; c = np.array(col, float); k = np.ones((h, w)); add = np.zeros((h, w, 3)); fine = nd.gaussian_filter(rng.normal(size=(h, w)), .7); line = lambda t, p, q: (np.mod(t, p) < q).astype(float)
    if kind == 'pin': add += line(x, .0165, .0021)[..., None] * 62; k += fine * .02
    elif kind == 'stripe': add -= line(x, .011, .0036)[..., None] * np.array([92, 62, 26])
    elif kind == 'glen':
        a = line(x, .044, .022) * line(y, .007, .0035) + line(y, .044, .022) * line(x, .007, .0035); k += a * .17; add += (line(x, .044, .0022) + line(y, .044, .0022))[..., None] * np.array([26, 34, 62])
    elif kind == 'herring': t = np.abs(np.mod(x, .026) - .013); k += (line(y + t, .0085, .0042) - .5) * .26 + fine * .06
    elif kind == 'tweed': k += (line(y + np.abs(np.mod(x, .02) - .01), .0075, .0037) - .5) * .16 + fine * .2; s = rng.random((h, w)); s = nd.maximum_filter(s, 2); add += (s > .9965)[..., None] * np.array([92, 70, 26]); add -= (s < .0)[..., None] * 60
    elif kind == 'cord': k += (np.sin(x * 2 * np.pi / .0085) * .13) + fine * .03
    elif kind == 'knit': t = np.abs(np.mod(x, .0095) - .00475); k += (line(y + t * 1.3, .0085, .0042) - .5) * .11 + (t < .0011) * -.16
    elif kind == 'cable':
        t = np.abs(np.mod(x, .0095) - .00475); k += (t < .0012) * -.13; u = np.mod(x + .03, .06) - .03; p = y * 2 * np.pi / .055; a, b = np.sin(p) * .009, -np.sin(p) * .009; on = np.abs(u) < .017
        near = np.minimum(np.abs(np.abs(u - a) - .0062), np.abs(np.abs(u - b) - .0062)); k = np.where(on, 1.05 - .28 * (near < .0016), k) - .3 * ((np.abs(np.abs(u) - .0175) < .0014))
    elif kind == 'linen': k += nd.uniform_filter1d(rng.normal(size=(h, w)), 25, axis=0) * .16 + nd.uniform_filter1d(rng.normal(size=(h, w)), 25, axis=1) * .16
    elif kind == 'twill': k += (line(x + y, .0062, .0026) - .5) * .09
    elif kind == 'flannel': k += nd.gaussian_filter(rng.normal(size=(h, w)), 2.2) * .22 + fine * .05
    elif kind == 'satin': k += .1 * np.sin(x * 40 + np.sin(y * 9) * 2)
    else: k += fine * .02
    return c * k[..., None] + add


class Cloth:
    """型紙1枚分の絵。座標は m で描く（x は体の左右、y は高さ）。2倍で描いて縮める"""
    def __init__(s, w, h, x0, y1, ppm, kind, col, seed=1, turn=False):
        s.k = 2; s.w, s.h, s.x0, s.y1, s.ppm = w, h, x0, y1, ppm; s.col = np.array(col, float); s.a = weave(kind, h * 2, w * 2, ppm * 2, col, seed).swapaxes(0, 1).copy() if turn else weave(kind, w * 2, h * 2, ppm * 2, col, seed)
    def xy(s, p): return [((x - s.x0) * s.ppm * 2, (s.y1 - y) * s.ppm * 2) for x, y in p]
    def grid(s): y, x = np.mgrid[0:s.h * 2, 0:s.w * 2]; return x / (s.ppm * 2) + s.x0, s.y1 - y / (s.ppm * 2)
    def _m(s, draw, blur=0):
        im = Image.new('L', (s.w * 2, s.h * 2), 0); draw(ImageDraw.Draw(im)); im = im.filter(ImageFilter.GaussianBlur(float(blur * s.ppm * 2))) if blur else im; return np.asarray(im).astype(float)[..., None] / 255
    def tint(s, m, k): s.a = s.a * (1 - m * (1 - k)); return s
    def put(s, m, c): s.a = s.a * (1 - m) + np.array(c, float) * m; return s
    def line(s, p, w=.0022, k=.45, blur=0): return s.tint(s._m(lambda d: d.line(s.xy(p), fill=255, width=max(1, round(w * s.ppm * 2)), joint='curve'), blur), k)
    def shade(s, p, k=.72, blur=.006): return s.tint(s._m(lambda d: d.polygon(s.xy(p), fill=255), blur), k)
    def fill(s, p, c, kind=None): m = s._m(lambda d: d.polygon(s.xy(p), fill=255)); return s.put(m, c) if kind is None else s.put(m, weave(kind, s.w * 2, s.h * 2, s.ppm * 2, c, 3))
    def dot(s, x, y, r, c, rim=.55):
        q = s.xy([(x, y)])[0]; R = r * s.ppm * 2; box = lambda z, dy=0: [q[0] - z, q[1] - z + dy, q[0] + z, q[1] + z + dy]
        s.tint(s._m(lambda d: d.ellipse(box(R * 1.25, R * .45), fill=255), .0006), .55); s.put(s._m(lambda d: d.ellipse(box(R), fill=255)), np.array(c) * rim); s.put(s._m(lambda d: d.ellipse(box(R * .78, -R * .08), fill=255)), c)
        for a, b in ((-1, -1), (1, -1), (-1, 1), (1, 1)): s.put(s._m(lambda d: d.ellipse([q[0] + a * R * .26 - R * .13, q[1] + b * R * .26 - R * .13, q[0] + a * R * .26 + R * .13, q[1] + b * R * .26 + R * .13], fill=255)), np.array(c) * .35)
        return s
    def folds(s, L, k=.86, w=.007):
        """布の引きつれ。両端が細い影と、その脇の明るい筋"""
        for p in L:
            a, b, c = map(np.array, p); t = np.linspace(0, 1, 12)[:, None]; q = (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t * t * c; d = np.gradient(q, axis=0); n = np.stack([-d[:, 1], d[:, 0]], 1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; r = (np.sin(t * np.pi) * w / 2)
            s.tint(s._m(lambda D: D.polygon(s.xy(np.concatenate([q + n * r, (q - n * r)[::-1]])), fill=255), .0012), k); z = q + n * w * .8; s.tint(s._m(lambda D: D.polygon(s.xy(np.concatenate([z + n * r * .5, (z - n * r * .5)[::-1]])), fill=255), .0015), 1.09)
        return s
    def image(s): return Image.fromarray(np.clip(s.a, 0, 255).astype('uint8')).resize((s.w, s.h), Image.LANCZOS).convert('RGBA')


def mirror(p): return [(-x, y) for x, y in p]


# --- 仕立て ---
class Tailor:
    """1人分の服をひとそろい作る。w は服の指定（cast.py の WEAR）、出力は bake.py の parts と同じ形"""
    def __init__(s, B, w, girl):
        s.B, s.w, s.girl, s.out, s.art = B, w, girl, [], []; s.X, s.Y, s.Z = B.grid(); s.ax = np.abs(s.X); b = B
        s.arm = ramp(s.ax, b.sx + .02, b.sx + .07); s.along = (s.ax - b.sx) / (b.wrist - b.sx); s.yb = b.neck - .012; s.hem = b.hip
        s.under = np.minimum(b.d, .3)

    # 首まわりの上端。後ろが高く、前が低い
    def rim(s, back, front, r=.05): z0 = s.B.nz + .015; return lambda v, n: v[:, 1] - (s.B.neck + mix(back, front, ramp(v[:, 2], z0 - .03, z0 + r)))
    def cuff(s, d): return lambda v, n: np.abs(v[:, 0]) - (s.B.wrist + d)

    def sheet(s, key, rects, ppm, kind, col, y1, sleeve=None, seed=1):
        """前と後ろ（と袖）の型紙を用意する"""
        k = {}; x, y, w, h = rects
        k['F'] = (x, y, w // 2, h); k['B'] = (x + w // 2, y, w // 2, h)
        if sleeve: k['S'] = sleeve
        c = {}
        for q, (X, Y, W, HH) in k.items():
            p = ppm if q != 'S' else W / (s.B.wrist - s.B.sx + .13)
            c[q] = Cloth(W, HH, -W / 2 / p if q != 'S' else s.B.sx - .06, y1 if q != 'S' else s.B.sy + HH / 2 / p, p, kind, col, seed, q == 'S')
        return k, c

    def sew(s, key, m, k, c, skirt=None, A=2048, leg=0):
        """面を型紙に割り当てて部品にする。前後と袖の境目で頂点を分ける"""
        v, n, f = m; t = v[f].mean(1); fn = np.cross(v[f[:, 1]] - v[f[:, 0]], v[f[:, 2]] - v[f[:, 0]]); side = np.where(fn[:, 2] >= 0, 'F', 'B').astype(object)
        if 'S' in k: side[(np.abs(t[:, 0]) > s.B.sx + .012) & (t[:, 1] > s.B.sy - .072)] = 'S'
        # 裾の裏側は、型紙の隅に置いた暗い色で塗る
        low = v[:, 1].min(); X0, _, W0, H0 = k['F']; C0 = c['F']; C0.a[-40:, :40] = C0.col * .32; hid = skirt is not None and (n[f].mean(1)[:, 1] < -.6) & (t[:, 1] < low + .03) & (np.abs(t[:, 0]) < s.B.sx + .13)
        if hid is not False: side[hid] = 'U'
        pv, pn, g = s.B.dress(v, n, skirt, leg); o = 0; V, N, G, U, I = [], [], [], [], []
        for q in [*k, 'U']:
            F = f[side == q]
            if not len(F): continue
            u, i = np.unique(F, return_inverse=True); X, Y, W, HH = k['F' if q == 'U' else q]; C = c['F' if q == 'U' else q]; P = v[u]; px, py = (np.abs(P[:, 0]) if q == 'S' else P[:, 0]), P[:, 1]; fwd = 1 if q == 'F' else -1
            # 袖とズボンは、腕や脚のまわりの角度で型紙に開く。柄が横で間のびしない
            if q == 'S': fwd = np.where(n[u, 2] >= 0, 1, -1); r = np.arctan2(py - s.B.sy, np.maximum((P[:, 2] - s.B.az) * fwd, 0)); py = mix(py, s.B.sy + r * .05, ramp(px, s.B.sx + .02, s.B.sx + .1))
            if key == 'bottom': k0 = ramp(py, s.B.knee, s.B.hip); lx = mix(s.B.leg[0][0], s.B.leg[1][0], k0) * np.sign(px); lz = mix(s.B.leg[0][1], s.B.leg[1][1], k0); r = np.arctan2(px - lx, np.maximum((P[:, 2] - lz) * fwd, 0)); px = mix(px, lx + r * .05, ramp(py, s.B.hip - .04, s.B.hip - .16))
            a = np.clip((px - C.x0) * C.ppm, 4, W - 4); b = np.clip((C.y1 - py) * C.ppm, 4, HH - 4); a, b = (np.full(len(u), 9.), np.full(len(u), HH - 9.)) if q == 'U' else (a, b); V.append(pv[u]); N.append(pn[u]); G.append(g[u]); U.append(np.stack([(X + a) / A, (Y + b) / A], 1)); I.append(i.reshape(-1, 3) + o); o += len(u)
        s.out.append(dict(key=key, v=np.concatenate(V), n=np.concatenate(N), g=np.concatenate(G), uv=np.concatenate(U), idx=np.concatenate(I).ravel())); s.art += [(C.image(), k[q][:2]) for q, C in c.items()]

    # --- シャツ・ニット ---
    def shirt(s, rects, ppm, sleeve, seen, hide=()):
        """seen は、上着から見える範囲だけを残す関数の並び"""
        b, w = s.B, s.w; I = w['inner']; soft = I['form'] in ('turtle', 'crew'); loose = I.get('loose', .004); X, Y, Z, ax = s.X, s.Y, s.Z, s.ax; nb = b.neck
        d = np.minimum(b.d, mix(b.d, b.hang(b.sy - .1, b.sx + .02), .55 if seen is None else .3)); off = .0055 + loose * ramp(Y, nb, nb - .1) + s.arm * loose * 1.5 + s.arm * .007 * ramp(s.along, .45, .85) * (0 if soft else 1)
        front = ramp(Z, b.nz + .0, b.nz + .03)
        if seen is not None: off = mix(off, .0045, s.arm)
        if soft: top = .058 if I['form'] == 'turtle' else .006; off = off + .0045 * ramp(Y, nb - .03, nb - .012) * (ax < .1); clips = [s.rim(top, top - .012)]
        else:
            # 襟。首に沿って立ち、前で左右に開いて尖る
            low = lambda x: nb - .012 - np.clip(x, 0, .046) * .95; leaf = ramp(Y, nb - .028, nb - .022) * (1 - front) + front * ramp(Y - low(ax), 0, .004); off = off + .0062 * leaf * (ax < .1); gap = I.get('open', 0); clips = [s.rim(.05, .012)]
            if gap: clips.append(lambda v, n: np.where((v[:, 2] > b.nz + .02), (.004 + (v[:, 1] - (nb - gap)) * .42) - np.abs(v[:, 0]), -1))
        cuffd = .012; off = off + s.arm * .003 * ramp(s.along, .93, .945); f = np.maximum(d - off, ax - (b.wrist + cuffd)); f = np.maximum(f, b.waist + .012 - Y); m = b.cut(f, clips + (seen or []) + list(hide))
        k, c = s.sheet('inner', rects, ppm, I['cloth'], I['col'], nb + .075, sleeve, 5); F, Bk = c['F'], c['B']; dk = .5 if sum(I['col']) > 380 else .4
        if soft:
            for C in (F, Bk): C.line([(-.1, nb - .02), (0, nb - .032), (.1, nb - .02)], .0025, .6)
            if I['form'] == 'turtle': [C.line([(-.1, nb + .024), (0, nb + .012), (.1, nb + .024)], .003, .62) for C in (F, Bk)]
        else:
            tip = [(.046, nb - .056)]; cl = [(.004, nb + .02), (.004, nb - .016), (.046, nb - .056), (.085, nb - .02), (.09, nb + .03)]
            for M in (lambda p: p, mirror): F.shade(M([(x, y - .004) for x, y in cl]), .66, .003); F.fill(M(cl), I['col'], I['cloth'] if I['cloth'] != 'stripe' else None); F.line(M(cl[1:4]), .0018, dk); F.line(M([(x * .9 + .003, y + .004) for x, y in cl[1:4]]), .001, .78)
            F.line([(.014, nb - .02), (.014, 0)], .0014, .72); F.line([(-.014, nb - .02), (-.014, 0)], .0014, .72); [F.dot(0, nb - .05 - i * .082, .0052, I.get('button', (250, 250, 250))) for i in range(7)]; Bk.line([(-.1, nb + .008), (.1, nb + .008)], .0016, .7); Bk.line([(-.18, nb - .085), (.18, nb - .085)], .0014, .68)
            if seen is None: p = [(.06, nb - .15), (.12, nb - .15), (.12, nb - .215), (.09, nb - .228), (.06, nb - .215), (.06, nb - .15)]; F.line(p, .0015, .62); F.line([(.06, nb - .166), (.12, nb - .166)], .0012, .7)
        if seen is None: s.wrinkle(F, Bk)
        if 'S' in c: s.sleeve(c['S'], 'knit' if soft else 'shirt', I)
        s.sew('inner', m, k, c); s.inner = d - off; s.inner = nd.gaussian_filter(s.inner, 1)

    def wrinkle(s, F, Bk, k=.86):
        b = s.B; y = b.sy - .07; w = b.waist
        for M in (1, -1): F.folds([((M * .15, y), (M * .11, y - .03), (M * .06, y - .035)), ((M * .155, y - .03), (M * .12, y - .07), (M * .085, y - .11)), ((M * .14, w + .02), (M * .09, w - .01), (M * .04, w + .005)), ((M * .13, w - .03), (M * .1, w - .06), (M * .05, w - .055))], k); Bk.folds([((M * .15, y), (M * .1, y - .05), (M * .05, y - .06)), ((M * .13, w + .03), (M * .07, w), (M * .02, w + .01)), ((M * .12, w - .03), (M * .07, w - .05), (M * .03, w - .04))], k)

    def sleeve(s, C, form, I):
        b = s.B; e, w, y = b.elbow, b.wrist, b.sy; C.line([(b.sx + .012, y - .12), (b.sx + .012, y + .12)], .003, .5)
        C.folds([((e - .03, y + .05), (e - .005, y + .01), (e - .025, y - .05)), ((e + .012, y + .055), (e + .002, y), (e + .02, y - .05)), ((e + .045, y + .045), (e + .02, y + .01), (e + .05, y - .035)), ((b.sx + .05, y + .045), (b.sx + .08, y + .01), (b.sx + .06, y - .05)), ((w - .06, y + .04), (w - .075, y), (w - .055, y - .04))], .84, .008)
        if form == 'knit':
            for i in range(6): C.line([(w - .05 + i * .009, y - .1), (w - .05 + i * .009, y + .1)], .002, .82)
            C.line([(w - .056, y - .1), (w - .056, y + .1)], .003, .6)
        elif form == 'shirt': C.line([(w - .052, y - .1), (w - .052, y + .1)], .0025, .55); C.dot(w - .024, y + .012, .005, I.get('button', (250, 250, 250)))
        else: [C.dot(w - .018 - i * .0145, y - .022, .0052, I['button']) for i in range(I.get('cuff', 4))]; C.line([(w - .085, y - .031), (w + .02, y - .031)], .0014, .55); C.line([(w - .004, y - .1), (w - .004, y + .1)], .0014, .6)

    # --- ネクタイ ---
    def tie(s, rect, spec):
        b = s.B; nb = b.neck; y0, y1 = nb - .006, b.waist - .03; under = 'over' in s.w or 'vest' in s.w; y1 = s.yT + .004 if under else y1; K = 30; T = np.linspace(0, 1, K); y = mix(y0, y1, T); wd = np.where(T < .1, mix(.0165, .0125, T / .1), np.where(T < .13, .011, mix(.0125, spec.get('wide', .036), ramp(T, .13, .86)))); wd = np.minimum(wd * .86, .058 * ramp(y, s.yT, nb + .012) ** .9 + .004) if under else np.where(T > .93, wd * (1 - T) / .07, wd); wd[-1] = max(.0008, wd[-1] if under else 0)
        f = lambda x, yy: s.front(s.inner, x, yy); V = []; N = []; U = []; X, Y, W, HH = rect
        for i in range(K):
            zc = f(0., y[i]); knot = .007 if T[i] < .1 else 0
            for j in (-1, -.5, 0, .5, 1): V.append((j * wd[i], y[i] , max(zc, f(j * wd[i], y[i])) + .0045 + knot * (1 - j * j) + .003 * (1 - j * j))); N.append((j * .5, 0, .86)); U.append(((X + W / 2 + j * wd[i] / .04 * (W / 2 - 4)) / 2048, (Y + 3 + T[i] * (HH - 6)) / 2048))
        V = np.array(V); z = V[:, 2].reshape(K, 5); z = nd.gaussian_filter1d(z, 1.2, axis=0, mode='nearest'); V[:, 2] = z.ravel(); I = []
        for i in range(K - 1):
            for j in range(4): a = i * 5 + j; I += [a, a + 5, a + 1, a + 1, a + 5, a + 6]
        pv, pn, g = b.dress(V, np.array(N)); s.out.append(dict(key='acc', v=pv, n=pn, g=g, uv=np.array(U), idx=np.array(I)))
        ppm = (W / 2 - 4) / .04; C = Cloth(W, HH, -W / 2 / ppm, 0, ppm, 'satin', spec['col'], 2); yy, xx = np.mgrid[0:HH * 2, 0:W * 2] / (ppm * 2); st = spec.get('art', 'plain'); c2 = np.array(spec.get('col2', (240, 240, 240)), float); sy = (y0 - y1) / ((HH - 6) / ppm)
        Yr = yy * sy
        if st == 'reg': m = np.mod(Yr + (xx - W / 2 / ppm) * .8, .034); C.put(((m < .008) | (np.abs(m - .013) < .0012))[..., None].astype(float), c2)
        elif st == 'dot': gx, gy = np.mod(xx, .012) - .006, np.mod(Yr + np.floor(xx / .012) * .007, .014) - .007; C.put((np.hypot(gx, gy) < .0021)[..., None].astype(float), c2)
        elif st == 'knit': C.a *= (.9 + .2 * (np.mod(Yr, .005) < .0025))[..., None]
        kn = .1 * HH / ppm; C.line([(-.04, -kn), (.04, -kn)], .0035, .4); C.shade([(-.04, -kn), (.04, -kn), (.04, -kn * 1.7), (-.04, -kn * 1.7)], .75, .003); s.art.append((C.image(), (X, Y)))

    def front(s, field, x, y):
        """場の表面の、正面側の奥行き"""
        i, j = int(round((x - s.B.lo[0]) / H)), int(round((y - s.B.lo[1]) / H)); c = field[i, j]; k = np.where(c < 0)[0]
        if not len(k): return s.B.nz
        k = k[-1]; a, b = c[k], c[min(k + 1, len(c) - 1)]; return s.B.lo[2] + H * (k + (a / (a - b) if b > a else 0))

    # --- 上着・ベスト・カーディガン ---
    def coat(s, rects, ppm, spec, sleeve):
        b = s.B; X, Y, Z, ax = s.X, s.Y, s.Z, s.ax; nb = b.neck; g = spec; form = g['form']; hem = b.hip - g['long']; vest = form == 'vest'; cd = form == 'cardigan'; slim = g.get('slim', .5) * (.55 if s.girl and not vest else 1); base = .0125 if not vest else .0095
        # 肩と胸から垂らす分と、体に沿わせる分を混ぜる
        hang = b.hang(b.sy - .085, b.sx + .035); hipd = b.hang(b.hip + (.05 if not s.girl else .02), b.sx + .035); d = mix(np.minimum(b.d, hipd), np.minimum(hang, hipd), 1 - slim); d = nd.gaussian_filter(d, (1.6, 2.2, 1.6)) if not vest else nd.gaussian_filter(d, 1.2); d = np.minimum(d, b.d + .002)
        off = base + g.get('ease', .004) * ramp(Y, nb - .02, nb - .14) + g.get('flare', .01) * (.35 if s.girl and form != 'coat' else .7 if s.girl else 1) * ramp(Y, b.waist, hem) + s.arm * (g.get('arm', .005) + g.get('bell', .003) * s.along)
        # 肩パッド
        sh = np.exp(-((ax - b.sx - .005) / .045) ** 2 - ((Y - b.sy - .035) / .045) ** 2 - ((Z - b.az) / .06) ** 2); off = off + g.get('pad', .006) * sh
        yB = mix(b.waist, nb, g['stance']); over = g.get('over', .018); wn = .058; top = nb + .012; dbl = over > .03
        # 前の開き：V の縁。ボタンより下は裾へ向かって丸く逃がす
        def vee(x, y):
            t = np.clip((y - yB) / (top - yB), 0, 1.2); up = wn * t ** g.get('curve', .9) - np.abs(x); lo = np.clip((yB - g.get('last', .1) - y), 0, 9) ** 1.6 * g.get('away', .8) - np.abs(x); return np.where(y > yB, up, np.where(y < yB - g.get('last', .1), lo - .0005, -1))
        zf = b.nz + .012; mask = ramp(Z, zf, zf + .03); edge = vee(X, Y); hug = ramp(-edge, 0, .0055); lw = g.get('lapel', 0)
        # 襟の返り。ノッチ（切れ込み）か、剣先（ピーク）か、へちま襟
        def lapel(x, y):
            t = np.clip((y - yB) / (top - yB), 0, 1); peak = g.get('collar') == 'peak'; notch = .74; body = np.interp(t, [0, notch * .55, notch - .03, notch, notch + .015, notch + .05, 1], [0, .8, 1.0, 1.05, .52, .86, .7] if not peak else [0, .72, .98, 1.32, .6, .84, .7]); body = np.interp(t, [0, .4, .75, 1], [0, .75, 1, .8]) if g.get('collar') == 'shawl' else body; return np.clip(wn * t ** g.get('curve', .9), 0, 1) + lw * body
        if lw: off = off + .0048 * mask * ramp(lapel(X, Y) - ax, -.002, .003) * (Y > yB); off = off + .005 * (1 - mask) * ramp(Y, nb - .034, nb - .028) * ramp(ax, .095, .08)
        if cd: off = off + .0025 * mask * ramp(edge, -.024, -.02) + .002 * ramp(Y, hem + .05, hem + .045)
        off = mix(off, np.minimum(off, .0075), mask * (1 - hug) * (ax < .16)); f = np.minimum(d - off, s.inner - .0035); f = np.maximum(f, hem + (0 if g.get('straight', 0) else .012 * ramp(Z, zf, zf + .06)) - Y)
        clips = [lambda v, n: np.where(v[:, 2] > zf + .005, vee(v[:, 0], v[:, 1]), -1), s.rim(g.get('stand', .028), .02)]
        if vest: clips += [lambda v, n: np.abs(v[:, 0]) - (b.sx - .018 - .03 * ramp(v[:, 1], b.sy - .1, b.sy - .02) + .045 * ramp(v[:, 1], b.sy - .07, b.sy - .14))]
        else: f = np.maximum(f, ax - (b.wrist - g.get('short', -.008)))
        m = b.cut(f, clips); k, c = s.sheet('tops', rects, ppm, g['cloth'], g['col'], nb + .06, None if vest else sleeve, 7); F, Bk = c['F'], c['B']; s.fronts(F, Bk, g, yB, over, hem, vee, lapel, top, dbl)
        if 'S' in c: s.sleeve(c['S'], 'knit' if cd else 'coat', dict(g, button=g['button']))
        s.sew('tops', m, k, c, (b.hip + .02, g.get('sway', .62))); s.vee = vee; s.zf = zf; s.yB = yB; s.g = g

    def fronts(s, F, Bk, g, yB, over, hem, vee, lapel, top, dbl):
        b = s.B; nb = b.neck; form = g['form']; w = b.waist; lw = g.get('lapel', 0); cd = form == 'cardigan'; bt = g['button']; n = g['rows']; step = g.get('step', .095); ys = [yB - .004 - i * step for i in range(n)]
        if cd: [C.line([(-.3, hem + .055), (.3, hem + .055)], .003, .6) for C in (F, Bk)]; [C.line([(x, hem - .02), (x, hem + .05)], .0016, .8) for C in (F, Bk) for x in np.arange(-.28, .28, .008)]
        s.wrinkle(F, Bk, .88)
        # ダーツと脇の縫い目
        for M in (1, -1): F.line([(M * .085, nb - .2), (M * .078, w - .03), (M * .082, w - .1)], .0014, .72) if not cd else 0; Bk.line([(M * .1, b.sy - .06), (M * .075, w), (M * .085, hem)], .0014, .7) if not cd else 0
        Bk.line([(0, nb - .03), (0, hem)], .0016, .66) if not cd else 0
        if form in ('jacket', 'coat'): Bk.line([(0, hem + .16 if form == 'jacket' else hem + .32), (0, hem - .02)], .004, .4)
        # 前の合わせ。左の身頃（画面では右）を上にする
        yy = np.linspace(yB, hem - .03, 24); cut = np.array([max(0, float(vee(0., q)) + .001) for q in yy]); e = [(-over - c, q) for c, q in zip(cut, yy)]
        F.line([(x - .003, q) for x, q in e], .006, .62, .003); F.line(e, .0026, .36)
        if form == 'cardigan': [F.line([(M * (x + .02), q) for x, q in [(max(0, float(vee(0., q)) + .0), q) for q in np.linspace(top, hem, 40)]], .002, .62) for M in (1, -1)]
        if lw:
            t = np.linspace(0, 1, 60); y = yB + (top - yB) * t; o = lapel(0., y); i = np.array([.058 * k ** g.get('curve', .9) for k in t])
            for M in (1, -1):
                P = [(M * a, q) for a, q in zip(o, y)] + [(M * a, q) for a, q in zip(i[::-1] - .02, y[::-1])]; F.shade([(x + M * .003, q - .006) for x, q in P], .62, .004); F.fill(P, np.array(g.get('facing', g['col'])) * 1.05, g['cloth'] if 'facing' not in g else 'satin'); F.line([(M * a, q) for a, q in zip(o, y)], .0026, .34); F.line([(M * (a - .005), q - .001) for a, q in zip(o[:44], y[:44])], .001, .72); F.shade([(M * a, q) for a, q in zip(i, y)] + [(M * (a + .006), q) for a, q in zip(i[::-1], y[::-1])], .84, .002)
                if g.get('collar', 'notch') != 'shawl': k = 45; F.line([(M * (i[k] + .002), y[k] + .012), (M * o[k], y[k] + .001)], .0022, .36)
            Bk.line([(-.09, nb - .026), (-.05, nb - .033), (0, nb - .036), (.05, nb - .033), (.09, nb - .026)], .0024, .45)
        for i, q in enumerate(ys):
            if dbl: [F.dot(M * (.047 + (.012 if i == 0 and n > 2 else 0)), q, .0088, bt) for M in (1, -1)]
            else: F.dot(0 if not cd else 0, q, .0082 if form != 'vest' else .0062, bt)
        # ポケット
        py = w - .075 if form != 'coat' else w - .1; pw = .062; pc = np.array(g['col'], float)
        if form == 'vest':
            for M in (1, -1): F.line([(M * .055, w - .03), (M * .115, w - .02)], .0055, .5); F.line([(M * .055, w - .0275), (M * .115, w - .0175)], .0012, 1.25)
        elif g.get('patch'):
            for M in (1, -1): P = [(M * .058, py), (M * .142, py + .004), (M * .142, py - .1), (M * .13, py - .112), (M * .07, py - .112), (M * .058, py - .1), (M * .058, py)]; F.shade([(x, y - .004) for x, y in P], .7, .004); F.fill(P, pc * 1.02, g['cloth']); F.line(P, .0022, .44); F.line([(M * .058, py - .016), (M * .142, py - .012)], .0014, .62)
        else:
            for M in (1, -1): P = [(M * .07, py), (M * .148, py + .012), (M * .148, py - .018), (M * .07, py - .03), (M * .07, py)]; F.shade([(x, y - .004) for x, y in P], .66, .003); F.fill(P, pc * 1.02, g['cloth']); F.line(P, .002, .42)
        if form in ('jacket', 'coat'):
            q = nb - .155; P = [(.075, q), (.124, q + .008), (.124, q - .012), (.075, q - .02), (.075, q)]
            if 'chief' in g: F.fill([(.082, q - .004), (.086, q + .02), (.094, q + .008), (.1, q + .024), (.108, q + .01), (.118, q + .016), (.119, q)], g['chief']); F.line([(.086, q + .02), (.094, q + .008), (.1, q + .024), (.108, q + .01), (.118, q + .016)], .0012, .6)
            F.fill(P, pc * 1.04, g['cloth']); F.line(P, .002, .44)
        if form == 'coat': F.line([(0, yB - .2), (0, yB - .2)], .001, 1)
        if g.get('trim'): # 縁取り
            t = np.linspace(0, 1, 40); [F.put(F._m(lambda d: d.line(F.xy([(M * .058 * a ** .9 + M * .004, yB + (top - yB) * a) for a in t]), fill=255, width=int(.006 * F.ppm * 2))), g['trim']) for M in (1, -1)]

    # --- ズボン ---
    def trousers(s, rects, ppm, g):
        b = s.B; X, Y, Z, ax = s.X, s.Y, s.Z, s.ax; top = b.waist + .03; wide = max(g.get('wide', .3), .32 if s.girl else 0); knee = b.knee; end = b.floor + g.get('end', .045); d = b.d; crotch = b.hip - .06
        h = b.hang(b.hip - .11, .4); d = mix(d, np.minimum(h, d), wide); d = np.where(Y > b.hip - .06, np.minimum(d, mix(b.d, b.hang(b.hip + .06, .3), .35)), d); off = .0075 + .004 * ramp(Y, top, b.hip) + g.get('ease', .004) * ramp(Y, b.hip, b.hip - .1) + (g.get('hem', .008)) * ramp(Y, knee + .1, end); 
        lim = ax < .3; f = np.where(lim, np.minimum(d - off, np.where(Y > top - .06, s.inner - .003, .1)), .1); f = nd.gaussian_filter(f, (.6, 1.8, .6)); f = np.maximum(np.maximum(f, Y - top), end - Y)
        # 左右の脚を別々の筒にする。股より上の合わせ目は中に隠れるので捨てる
        half = []
        for M in (1, -1): v, n, t = b.cut(np.maximum(f, .0012 - M * X), []); wall = ((np.abs(v[:, 0]) < .004) & (v[:, 1] > crotch + .02))[t].all(1); half.append((v, n, t[~wall]))
        k, c = s.sheet('bottom', rects, ppm, g['cloth'], g['col'], top + .02, None, 9); F, Bk = c['F'], c['B']; lx = abs(b.at['leftLowerLeg'][0]); hx = abs(b.at['leftUpperLeg'][0])
        for C in (F, Bk):
            for M in (1, -1):
                if g.get('crease', 1): C.line([(M * (hx + .004), b.hip - .05), (M * (lx + .002), knee), (M * (lx + .002), end)], .0028, .62); C.line([(M * (hx + .007), b.hip - .05), (M * (lx + .005), knee), (M * (lx + .005), end)], .0016, 1.2)
                C.folds([((M * (lx - .045), knee + .02), (M * lx, knee + .035), (M * (lx + .05), knee + .015)), ((M * (lx - .045), knee - .03), (M * lx, knee - .015), (M * (lx + .05), knee - .035)), ((M * .02, crotch), (M * .06, crotch + .012), (M * .11, crotch + .05)), ((M * (lx - .05), end + .035), (M * lx, end + .02), (M * (lx + .05), end + .04))], .84, .008)
                if g.get('cuff'): C.line([(M * lx - .12, end + .04), (M * lx + .12, end + .04)], .003, .5)
            C.shade([(-.2, top + .02), (.2, top + .02), (.2, top - .006), (-.2, top - .006)], .7, .001); C.fill([(-.3, top + .03), (.3, top + .03), (.3, top - .032), (-.3, top - .032)], g.get('belt', (46, 34, 30))); C.line([(-.3, top - .032), (.3, top - .032)], .003, .5)
            for x in (-.11, -.055, .055, .11): C.fill([(x - .005, top + .02), (x + .005, top + .02), (x + .005, top - .036), (x - .005, top - .036)], np.array(g['col']) * .9)
        F.line([(0, top - .03), (0, crotch + .02)], .0024, .5); [F.line([(M * .1, top - .035), (M * .145, b.hip - .03)], .0024, .5) for M in (1, -1)]; [Bk.line([(M * .045, b.hip + .04), (M * .1, b.hip + .04)], .003, .5) for M in (1, -1)]
        F.fill([(-.02, top + .001), (.02, top + .001), (.02, top - .029), (-.02, top - .029)], g.get('buckle', (206, 204, 196))); F.fill([(-.013, top - .006), (.013, top - .006), (.013, top - .022), (-.013, top - .022)], g.get('belt', (46, 34, 30))); [s.sew('bottom', m, k, c, leg=M) for M, m in zip((1, -1), half)]; s.art = s.art[:-2]

    def body(s, v):
        """裸の体のうち、服の外に出る所（首まわりと手）だけを残す印"""
        b = s.B; o = s.w['inner'].get('open', 0); a = np.abs(v[:, 0]); return (v[:, 1] > b.neck - .02 - o) & (a < .09) & ((v[:, 2] > b.nz) | (v[:, 1] > b.neck)) | (a > b.wrist - .03)

    def all(s, R):
        """R は型紙の置き場所。いちばん見える服に広い所を使う"""
        w, b = s.w, s.B; o, v = w.get('over'), w.get('vest'); s.yT = mix(b.waist, b.neck, (v or o or {'stance': 0})['stance']); X, Y, W, HH = R['tops']; cut = (X, Y, W, HH - 230), (X, Y + HH - 230, W, 230)
        fit = lambda r, y0: min(r[2] / 2 / .54, r[3] / (b.neck + .06 - y0 + .03))
        if o:
            s.g = o; s.yB = mix(b.waist, b.neck, o['stance']); s.shirt(R['inner'], 520, None, [s.under_v(.03)], [s.under_vest(v)] if v else [])
            if 'tie' in w: s.tie(R['acc'], w['tie'])
            if v: s.coat(R['inner2'], fit(R['inner2'], b.hip - v['long']), v, None); s.out[-1]['key'] = 'vest'; s.g = o
            s.coat(cut[0], fit(cut[0], b.hip - o['long']), o, cut[1])
        else:
            if v: s.shirt(R['inner'], 460, R['inner2'], None, [s.under_vest(v)])
            else: s.shirt(cut[0], fit(cut[0], b.hip - .03), cut[1], None)
            if 'tie' in w: s.tie(R['acc'], w['tie'])
            if v: s.coat(R['tops'], fit(R['tops'], b.hip - v['long']), v, None); s.out[-1]['key'] = 'vest'
        s.trousers(R['bottom'], min(800, R['bottom'][3] / (b.waist - b.floor + .02)), w['pants']); return s.out, s.art

    def under_vest(s, g):
        """ベストに隠れる所を捨てる。動いたときに、布の間からシャツがのぞかない"""
        b = s.B; yB, top = mix(b.waist, b.neck, g['stance']), b.neck + .012
        def f(v, n):
            x, y = np.abs(v[:, 0]), v[:, 1]; t = np.clip((y - yB) / (top - yB), 0, 1.2); arm = b.sx - .018 - .03 * ramp(y, b.sy - .1, b.sy - .02) + .045 * ramp(y, b.sy - .07, b.sy - .14)
            open_ = np.where(v[:, 2] > b.nz + .012, x - .058 * t ** g.get('curve', .9), .05); return np.minimum.reduce([arm - x - .022, open_ - .016, b.neck - .03 - y])
        return f
    def under_v(s, m):
        b = s.B; g = s.g; yB, top = s.yB, b.neck + .012; back = b.nz + .012
        def f(v, n):
            t = np.clip((v[:, 1] - yB) / (top - yB), 0, 1.2); keep = np.where((v[:, 2] > back) & (v[:, 1] > yB - .06), .058 * t ** g.get('curve', .9) + m - np.abs(v[:, 0]), -1); low = np.where((v[:, 2] > back) & (v[:, 1] < yB - .03), np.clip(yB - g.get('last', .1) - v[:, 1], 0, 9) ** 1.6 * g.get('away', .8) + .02 - np.abs(v[:, 0]), -1); neck = np.where(np.abs(v[:, 0]) < .1, v[:, 1] - (b.neck - .03), -1); cuff = np.abs(v[:, 0]) - (b.wrist - .05); return -np.maximum.reduce([keep, low, neck, cuff])
        return f
