"""主人公のレディーススーツを、モデルの体の面から仕立てる。
体の頂点を外へふくらませて布にするので、骨の重みは体と同じになり、どの姿勢でも体が突き抜けない。
座標は素材のまま（m。前が -z、上が +y）。hero.py から使う"""
import numpy as np
from scipy.spatial import ConvexHull, cKDTree

smooth = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))

class Cloth:
    """形。P 場所, U 貼り絵, J W 骨と重み, I 面"""
    def __init__(s, P, U, J, W, I): s.P, s.U, s.J, s.W, s.I = P, U, J, W, I
    def copy(s): return Cloth(*[x.copy() for x in (s.P, s.U, s.J, s.W, s.I)])
    def normals(s):
        """同じ場所の頂点は、貼り絵の継ぎ目でも同じ向きにする"""
        _, w = np.unique(np.round(s.P, 5), axis=0, return_inverse=True); w = w.ravel()
        n = np.zeros((w.max() + 1, 3)); a, b, c = (s.P[s.I[:, k]] for k in range(3)); f = np.cross(b - a, c - a)
        for k in range(3): np.add.at(n, w[s.I[:, k]], f)
        return (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12))[w]
    def clip(s, f):
        """f(場所) が正の側だけを残す。境目の三角形は、線に沿って切り分ける"""
        v = f(s.P); v = np.where(np.abs(v) < 1e-6, 1e-6, v); P, U, J, W = [list(x) for x in (s.P, s.U, s.J, s.W)]; cut, out = {}, []
        def mid(a, b):
            k = (min(a, b), max(a, b))
            if k not in cut:
                t = v[a] / (v[a] - v[b]); P.append(P[a] * (1 - t) + P[b] * t); U.append(U[a] * (1 - t) + U[b] * t)
                w = {}
                for i, r in ((a, 1 - t), (b, t)):
                    for j, x in zip(J[i], W[i]): w[int(j)] = w.get(int(j), 0) + float(x) * r
                top = sorted(w.items(), key=lambda q: -q[1])[:4]; top += [(0, 0.)] * (4 - len(top)); n = sum(x for _, x in top)
                J.append(np.array([j for j, _ in top])); W.append(np.array([x / n for _, x in top])); cut[k] = len(P) - 1
            return cut[k]
        for t in s.I:
            up = [v[i] > 0 for i in t]; n = sum(up)
            if n == 3: out.append(t)
            elif n == 1:
                k = up.index(True); a, b, c = t[k], t[k - 2], t[k - 1]; out.append((a, mid(a, b), mid(a, c)))
            elif n == 2:
                k = up.index(False); a, b, c = t[k], t[k - 2], t[k - 1]; p, q = mid(a, b), mid(a, c); out += [(p, b, c), (p, c, q)]
        return Cloth(*[np.array(x) for x in (P, U, J, W)], np.array(out, int).reshape(-1, 3)).tidy()
    def tidy(s):
        u, i = np.unique(s.I, return_inverse=True); return Cloth(s.P[u], s.U[u], s.J[u], s.W[u], i.reshape(-1, 3))
def join(L):
    n, I = 0, []
    for c in L: I.append(c.I + n); n += len(c.P)
    return Cloth(*[np.concatenate([getattr(c, k) for c in L]) for k in 'PUJW'], np.concatenate(I))

class Torso:
    """胴の輪切り。くぼみをまたいだ、布の張った形の半径を返す"""
    Y = np.arange(.80, 1.27, .01); A = np.linspace(-np.pi, np.pi, 145)
    def __init__(s, P, arm):
        R = []
        for y in s.Y:
            q = P[(np.abs(P[:, 1] - y) < .011) & (arm < .35) & (np.abs(P[:, 0]) < .15)][:, [0, 2]]
            h = q[ConvexHull(q).vertices]; r = np.zeros(len(s.A)); z = s.axis(y)
            for k, a in enumerate(s.A):
                d = np.array([np.sin(a), np.cos(a)]); b = 0
                for i in range(len(h)):
                    p0, p1 = h[i - 1] - [0, z], h[i] - [0, z]; e = p1 - p0; m = d[0] * e[1] - d[1] * e[0]
                    if abs(m) < 1e-9: continue
                    t = (p0[0] * e[1] - p0[1] * e[0]) / m; u = (p0[0] * d[1] - p0[1] * d[0]) / m
                    if t > 0 and -1e-6 <= u <= 1 + 1e-6: b = max(b, t)
                r[k] = b
            R.append(r)
        R = np.array(R)
        g = np.exp(-.5 * (np.arange(-4, 5) / 1.7) ** 2); g /= g.sum()
        R = np.maximum(R, np.array([np.convolve(np.pad(R[:, k], 4, 'edge'), g, 'valid') for k in range(R.shape[1])]).T)
        s.R = R
    axis = staticmethod(lambda y: np.interp(y, [.80, .9, 1.0, 1.1, 1.2, 1.27], [.018, 0, -.034, -.038, -.01, .008]))
    def at(s, y, a):
        i = np.clip((y - s.Y[0]) / .01, 0, len(s.Y) - 1.001); k = (a + np.pi) / (2 * np.pi) * 144; k = np.clip(k, 0, 143.999)
        i0, k0 = i.astype(int), k.astype(int); f, g = i - i0, k - k0; R = s.R
        return (R[i0, k0] * (1 - g) + R[i0, k0 + 1] * g) * (1 - f) + (R[i0 + 1, k0] * (1 - g) + R[i0 + 1, k0 + 1] * g) * f

def arm_of(P):
    """腕の度合い（0 胴、1 腕）"""
    return smooth(.1, .135, np.abs(P[:, 0])) * (P[:, 1] > 1.08)
def dress(c, torso, ease, sleeve, pad=0.):
    """体の面を、布の位置へ動かす"""
    P, n, arm = c.P.copy(), c.normals(), arm_of(c.P); x, y, z = P.T; az = Torso.axis(y)
    a = np.arctan2(x, z - az); r = torso.at(y, a) + ease(y)
    body = np.stack([np.sin(a) * r, y, az + np.cos(a) * r], 1)
    off = P + n * ease(y)[:, None]
    k = (1 - smooth(1.15, 1.21, y))[:, None]; Q = body * k + off * (1 - k)
    # 袖は、腕の芯から同じ太さにそろえる
    cy, cz = 1.213, np.interp(np.abs(x), [.12, .3, .55], [.0, .0, .0]); dy, dz = y - cy, z - cz; l = np.maximum(np.hypot(dy, dz), 1e-6)
    w = np.maximum(l + .009, sleeve(np.abs(x))); tube = np.stack([x, cy + dy / l * w, cz + dz / l * w], 1)
    k = arm[:, None]; Q = Q * (1 - k) + tube * k
    Q[:, 1] += pad * np.exp(-((np.abs(x) - .112) / .03) ** 2) * (n[:, 1] > .3)
    return Cloth(Q, c.U, c.J, c.W, c.I)
class Surface:
    """できた布の面に、別の布を重ねるための道具"""
    def __init__(s, c): s.c, s.n, s.t = c, c.normals(), cKDTree(c.P)
    def lay(s, pts, off):
        d, i = s.t.query(pts, k=6); w = 1 / (d + 1e-4) ** 2; w /= w.sum(1, keepdims=True)
        n = (s.n[i] * w[..., None]).sum(1); n /= np.linalg.norm(n, axis=1, keepdims=True); p = (s.c.P[i] * w[..., None]).sum(1)
        return pts + n * (((p - pts) * n).sum(1) + off)[:, None], n
    def skin(s, pts):
        i = s.t.query(pts)[1]; return s.c.J[i], s.c.W[i]
    def front(s, x, y):
        """正面から見た、その場所の奥行き"""
        from scipy.interpolate import LinearNDInterpolator
        if not hasattr(s, 'f'):
            m = (s.n[:, 2] < -.05) & (s.c.P[:, 1] > .84); s.f = LinearNDInterpolator(s.c.P[m][:, :2], s.c.P[m][:, 2])
        z = s.f(x, y); return np.where(np.isnan(z), -.05, z)
def sheet(G, surf, uv, shade=False):
    """縦横の点の格子を、1枚の布にする。shade なら、折り目から端への濃淡を付ける"""
    h, w = G.shape[:2]; P = G.reshape(-1, 3); J, W = surf.skin(P); i = np.arange(h * w).reshape(h, w); a, b, c, d = i[:-1, :-1], i[:-1, 1:], i[1:, 1:], i[1:, :-1]
    U = np.tile(np.array(uv, float), (len(P), 1))
    if shade: U[:, 1] += np.tile(np.linspace(0, .0235, w), h)
    return Cloth(P, U, J.copy(), W.copy(), np.concatenate([np.stack([a, b, c], -1).reshape(-1, 3), np.stack([a, c, d], -1).reshape(-1, 3)]))
def flip(c):
    c.P[:, 0] *= -1; c.I = c.I[:, ::-1]; return c
def face_out(c, out):
    """面の表を、out の向きへそろえる"""
    a, b, d = (c.P[c.I[:, k]] for k in range(3)); n = np.cross(b - a, d - a)
    bad = (n * out(c.P[c.I].mean(1))).sum(1) < 0; c.I[bad] = c.I[bad][:, ::-1]; return c

V_TOP, V_LOW, HEM = 1.245, 1.0, .838
def opening(y):
    """上着の前の開き。真ん中からの幅"""
    up = .003 + .062 * np.clip((y - V_LOW) / (V_TOP - V_LOW), 0, 1.2) ** .85
    low = .003 + .05 * np.clip((V_LOW - .01 - y) / (V_LOW - HEM), 0, 1) ** 1.7
    return np.where(y > V_LOW, up, low)

def tailor(body):
    """体 → 布。返すのは {名前: Cloth}"""
    P = body.P; torso = Torso(P, arm_of(P)); x, y, z = P.T
    part = lambda m: Cloth(body.P, body.U, body.J, body.W, body.I[m[body.I].all(1)]).tidy()
    upper = part((y > .80) & (np.abs(x) < .60) & (y < 1.30))
    sleeve = lambda a: np.interp(a, [.1, .2, .36, .46, .56], [.05, .047, .0425, .0405, .039])
    ease = lambda y: np.interp(y, [.80, .87, .96, 1.02, 1.1, 1.2], [.021, .018, .016, .014, .012, .011])
    jacket = dress(upper, torso, ease, sleeve, .007)
    neck = lambda p: np.hypot(p[:, 0], (p[:, 2] - .014) * 1.05) - .05 + np.maximum(0, 1.24 - p[:, 1]) * 4
    jacket = jacket.clip(lambda p: p[:, 1] - HEM - .012 * smooth(.02, .1, p[:, 2])).clip(lambda p: .538 - np.abs(p[:, 0])).clip(neck)
    full = Surface(jacket)
    jacket = jacket.clip(lambda p: np.where(p[:, 2] < Torso.axis(p[:, 1]), np.abs(p[:, 0]) - opening(p[:, 1]), .05))
    shirt = dress(upper, torso, lambda y: np.full(len(y), .0042), sleeve)
    shirt = shirt.clip(lambda p: p[:, 1] - .99).clip(lambda p: .115 - np.abs(p[:, 0]))
    shirt = shirt.clip(lambda p: np.hypot(p[:, 0], (p[:, 2] - .012) * 1.05) - .037 + np.maximum(0, 1.25 - p[:, 1]) * 4)
    chest = Surface(shirt)
    shirt = shirt.clip(lambda p: np.where(p[:, 2] < 0, np.abs(p[:, 0]) - np.clip((p[:, 1] - 1.178) * .46, -.01, 1), .05))
    # 下えり：前の開きから外へ折り返す
    t, u = np.meshgrid(np.linspace(0, 1, 22), np.linspace(0, 1, 9), indexing='ij')
    yy = V_LOW + .004 + t * (1.186 - V_LOW); wide = .05 * np.sin(np.clip(t * 1.02, 0, 1) * np.pi / 2) ** .8
    gx = opening(yy) - .002 + u * wide; gy = yy + u * .016 * smooth(.6, 1, t)
    G = np.stack([gx, gy, full.front(gx, gy)], -1); Q, n = full.lay(G.reshape(-1, 3), .0045 + 0 * u.ravel()); Q += n * (.0045 * np.sin(np.pi * np.clip(u.ravel() * .9 + .05, 0, 1)))[:, None]
    lapel = sheet(Q.reshape(G.shape), full, SWATCH['lapel'], True)
    # 上えり：首の後ろを回り、下えりとの間に切れ込みを残す
    key = np.array([[0, 1.272, .067], [.03, 1.275, .058], [.049, 1.276, .03], [.055, 1.268, 0], [.056, 1.245, -.026], [.053, 1.222, -.045], [.046, 1.199, -.06]])
    rim = np.array([[0, 1.236, .083], [.045, 1.24, .08], [.083, 1.25, .045], [.1, 1.252, .004], [.1, 1.238, -.03], [.096, 1.222, -.05], [.088, 1.208, -.06]])
    s_ = np.linspace(0, 6, 31); f = lambda K: np.stack([np.interp(s_, range(7), K[:, k]) for k in range(3)], 1)
    def soft(K):
        for _ in range(6): K[1:-1] = (K[:-2] + 2 * K[1:-1] + K[2:]) / 4
        return K
    a, b = soft(f(key)), soft(f(rim)); v = np.linspace(0, 1, 9)[None, :, None]; G = a[:, None] * (1 - v) + b[:, None] * v
    Q, n = full.lay(G.reshape(-1, 3), .006); lift = np.tile(np.linspace(1, 0, 9), 31); Q += n * (.006 * np.sin(np.pi * (1 - lift) ** .6))[:, None]; Q[:, 1] += .008 * lift ** 2
    collar = sheet(Q.reshape(31, 9, 3), full, SWATCH['collar'], True)
    # シャツのえり
    t, u = np.meshgrid(np.linspace(0, 1, 14), np.linspace(0, 1, 7), indexing='ij')
    A = np.array([[.0, 1.285, .05], [.036, 1.288, .03], [.043, 1.274, -.004], [.03, 1.24, -.034], [.007, 1.192, -.07]]); B = np.array([[.0, 1.262, .062], [.043, 1.268, .034], [.05, 1.256, -.006], [.055, 1.222, -.043], [.043, 1.17, -.09]])
    g = lambda K: np.stack([np.interp(np.linspace(0, 4, 14), range(5), K[:, k]) for k in range(3)], 1)
    a, b = soft(g(A)), soft(g(B)); G = a[:, None] * (1 - u[0][None, :, None]) + b[:, None] * u[0][None, :, None]
    Q, n = chest.lay(G.reshape(-1, 3), .005); far = np.linspace(0, 1, 7); Q += n * np.tile(.005 * np.sin(np.pi * far), 14)[:, None]
    flap = sheet(Q.reshape(14, 7, 3), chest, SWATCH['shirt'])
    # 袖口からのぞくシャツ
    cuff = dress(upper, torso, lambda y: np.full(len(y), .004), lambda a: np.full(len(a), .0345)).clip(lambda p: np.abs(p[:, 0]) - .525).clip(lambda p: .551 - np.abs(p[:, 0]))
    for c in (shirt, cuff): c.U[:] = SWATCH['shirt']
    # ボタン：前に1つ、袖口に3つずつ
    knobs = [disc(full, np.array([.004, .992, float(full.front(.004, .992))]), .0085)]
    for s in (-1, 1):
        for k in range(3): knobs.append(disc(full, np.array([s * (.526 - k * .013), 1.2, .036]), .0042))
    for k in range(3): knobs.append(disc(chest, np.array([0, 1.155 - k * .045, float(chest.front(0., 1.155 - k * .045))]), .0036, 'pearl'))
    # ズボン：脚の芯から、ひざ下はまっすぐ落とす
    low = part((y < 1.01) & (np.abs(x) < .2)); p, n = low.P.copy(), low.normals(); side = np.sign(p[:, 0]); side[side == 0] = 1
    cx, cz = np.interp(p[:, 1], [.05, .1, .3, .5, .7, .8], [.066, .066, .068, .07, .074, .076]), np.interp(p[:, 1], [.05, .1, .2, .3, .45, .6, .8], [.034, .034, .03, .022, .006, -.002, .008])
    dx, dz = p[:, 0] - side * cx, p[:, 2] - cz; l = np.maximum(np.hypot(dx, dz), 1e-6)
    w = np.maximum(l + .0075, np.interp(p[:, 1], [.05, .1, .3, .45, .6, .75], [.047, .0475, .05, .0525, .056, 0]))
    Q = np.stack([side * cx + dx / l * w, p[:, 1], cz + dz / l * w], 1); Q[:, 0] = np.where(Q[:, 0] * side < .0015, side * .0015, Q[:, 0])
    k = smooth(.76, .82, p[:, 1])[:, None]; Q = Q * (1 - k) + (p + n * .0065) * k
    trousers = Cloth(Q, low.U, low.J, low.W, low.I).clip(lambda p: p[:, 1] - .082 + .014 * smooth(-.02, .08, p[:, 2])).clip(lambda p: .985 - p[:, 1])
    skin = body.clip(lambda p: np.maximum(np.abs(p[:, 0]) - .54, np.minimum(p[:, 1] - 1.14, np.maximum(.062 - np.abs(p[:, 0]), p[:, 1] - 1.262))))
    fore = lambda p: np.tile([0, 0, -1.], (len(p), 1)); round_ = lambda p: np.stack([p[:, 0], 0 * p[:, 0] + .02, p[:, 2] - .012], 1)
    both = lambda c, o: join([face_out(c, o), face_out(flip(c.copy()), o)])
    # 左右を返した分は、反対側の骨に付け替える
    def pair(c, surf, o):
        m = flip(c.copy()); m.J, m.W = (q.copy() for q in surf.skin(m.P)); return join([face_out(c, o), face_out(m, o)])
    return {'Jacket': join([jacket, pair(lapel, full, fore), pair(collar, full, round_)] + [k for k in knobs[:7]]),
            'Shirt': join([shirt, pair(flap, chest, round_), cuff] + knobs[7:]), 'Trousers': trousers, 'Skin': skin}, full
def disc(surf, at, r, tone='button'):
    q, n = surf.lay(at[None], .003); q, n = q[0], n[0]; e = np.cross(n, [0, 1, 0] if abs(n[1]) < .9 else [1, 0, 0]); e /= np.linalg.norm(e); f = np.cross(n, e)
    a = np.linspace(0, 2 * np.pi, 13)[:-1]; ring = q + r * (np.cos(a)[:, None] * e + np.sin(a)[:, None] * f); P = np.vstack([q + n * .0022, ring + n * .0012, q + 1.05 * r * (np.cos(a)[:, None] * e + np.sin(a)[:, None] * f) - n * .002])
    I = [(0, 1 + k, 1 + (k + 1) % 12) for k in range(12)] + [t for k in range(12) for t in ((1 + k, 13 + k, 13 + (k + 1) % 12), (1 + k, 13 + (k + 1) % 12, 1 + (k + 1) % 12))]
    J, W = surf.skin(np.repeat(q[None], len(P), 0)); c = Cloth(P, np.tile(np.array(SWATCH[tone], float), (len(P), 1)), J.copy(), W.copy(), np.array(I)); return face_out(c, lambda p: p - (q - n * .01))

# 単色の場所（貼り絵の右上の隅、体の絵が使っていない所）
SWATCH = {'lapel': (.505, .9745), 'collar': (.505, .9745), 'button': (.525, .985), 'shirt': (.5, .5), 'pearl': (.9, .9)}
def noise(p, f, seed):
    """布のしわに使う、なめらかなむら"""
    r = np.random.default_rng(seed); v = np.zeros(len(p))
    for k in range(7): d = r.normal(size=3); d /= np.linalg.norm(d); v += np.sin(p @ (d * f * r.uniform(.6, 1.5)) + r.uniform(0, 7))
    return v / 7
def paint(c, size, color, back):
    """布の貼り絵。UV の上に3Dの場所を写し、場所から色を決める"""
    px = np.zeros((size, size, 3)); nm = np.zeros((size, size, 3)); hit = np.zeros((size, size), bool); N = c.normals(); U = c.U * size - .5
    for t in c.I:
        a, b, d = U[t]; lo = np.floor(np.minimum(np.minimum(a, b), d)).astype(int) - 1; hi = np.ceil(np.maximum(np.maximum(a, b), d)).astype(int) + 1
        m = (b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])
        if abs(m) < 1e-9 or (hi - lo).max() > size // 2: continue
        X, Y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1)); u = ((X - a[0]) * (d[1] - a[1]) - (Y - a[1]) * (d[0] - a[0])) / m; v = ((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])) / m
        g = (u > -.15) & (v > -.15) & (u + v < 1.15) & (X >= 0) & (Y >= 0) & (X < size) & (Y < size)
        if not g.any(): continue
        x, y, u, v = X[g], Y[g], u[g][:, None], v[g][:, None]; new = ~hit[y, x] | ((u[:, 0] >= 0) & (v[:, 0] >= 0) & (u[:, 0] + v[:, 0] <= 1))
        x, y, u, v = x[new], y[new], u[new], v[new]; px[y, x] = c.P[t[0]] * (1 - u - v) + c.P[t[1]] * u + c.P[t[2]] * v; nm[y, x] = N[t[0]] * (1 - u - v) + N[t[1]] * u + N[t[2]] * v; hit[y, x] = True
    im = np.zeros((size, size, 3)) + np.array(back); im[hit] = color(px[hit], nm[hit]); return im, hit
line = lambda d, w: np.exp(-(d / w) ** 2)
def jacket_color(p, n):
    x, y, z = p.T; ax = np.abs(x); arm = smooth(.11, .135, ax) * (y > 1.1); base = np.array([62, 70, 98.]); front = z < Torso.axis(y)
    k = 1 + .10 * noise(p * [1, .5, 1], 34, 3) + .05 * noise(p, 90, 5) + .16 * np.clip(n[:, 1], -1, 1) + .07 * np.clip(-n[:, 2], 0, 1)
    # ひじと袖山、腰のしわ
    k += arm * (.08 * np.sin((ax * 190 + z * 80)) * line(ax - .335, .035) + .04 * np.sin(ax * 220 - z * 90) * line(ax - .16, .025))
    k += (1 - arm) * .09 * np.sin(y * 210 + ax * 60) * line(y - .985, .03) * smooth(.04, .08, ax)
    k *= 1 - .25 * smooth(.02, 0, y - HEM) - .2 * line(ax - .125, .012) * (y < 1.2) * (y > 1.08) * (1 - arm)
    # 縫い目：前の切り替え、背中の真ん中、脇、袖の後ろ
    seam = np.maximum.reduce([line(ax - np.interp(y, [.83, .98, 1.1, 1.2], [.07, .05, .066, .1]), .0011) * front, line(x, .0011) * ~front * (1 - arm), line(ax - np.interp(y, [.83, .98, 1.1, 1.2], [.075, .052, .07, .1]), .0011) * ~front, line(ax - .118, .0012) * (y > 1.14) * (y < 1.27)]) * np.where(arm > .9, 0, 1)
    k *= 1 - .42 * seam
    # 腰のポケット
    u, v = (ax - .083) / .028, (y - (.915 + (ax - .083) * .25)) / .0085
    flap = front * (1 - arm) * (np.maximum(np.abs(u), np.abs(v)) < 1); edge = front * (1 - arm) * line(np.maximum(np.abs(u), np.abs(v)) - 1, .1)
    k = k * (1 + .08 * flap) * (1 - .45 * edge)
    c = base * k[:, None]; c += np.array([14, 17, 26]) * (smooth(.3, 1, n[:, 1]) * .8)[:, None]; return c
def trouser_color(p, n):
    x, y, z = p.T; side = np.sign(x); cx = np.interp(y, [.05, .5, .8], [.066, .07, .076]); base = np.array([58, 66, 92.])
    k = 1 + .08 * noise(p * [1, .4, 1], 30, 11) + .04 * noise(p, 80, 12) + .08 * np.clip(-n[:, 2], 0, 1)
    k += .06 * np.sin(y * 150 + x * 60) * line(y - .47, .03) * (z > .01) + .05 * np.sin(y * 160 - x * 90) * line(y - .78, .03)
    fold = line(x - side * cx, .0016) * (np.abs(n[:, 2]) > .6); k += .2 * fold * (y < .8) - .08 * line(x - side * (cx + .005), .003) * (y < .8)
    return base * k[:, None]
