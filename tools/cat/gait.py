"""四足の歩き・走りの動きを取り出す。
python3 -I tools/cat/gait.py Fox.glb src/motion/gait.json
Khronos glTF-Sample-Assets の Fox（動き：tomkranis、変換：@AsoboStudio と @scurest、CC BY 4.0）から、
横から見た各節の向き（度。脚は真下が0で前が正、胴は水平が0で上が正）と腰の高さを、1周24こまで書き出す。
"""
import json, math, struct, sys

b = open(sys.argv[1], 'rb').read()
n = struct.unpack('<I', b[12:16])[0]
J, B = json.loads(b[20:20 + n]), b[28 + n:]
K = {'SCALAR': 1, 'VEC3': 3, 'VEC4': 4}


def data(i):
    a = J['accessors'][i]
    v = J['bufferViews'][a['bufferView']]
    k, o = K[a['type']], v.get('byteOffset', 0) + a.get('byteOffset', 0)
    s = v.get('byteStride', k * 4)
    return [struct.unpack_from(f'<{k}f', B, o + s * q) for q in range(a['count'])]


def mul(a, c):
    (x, y, z, w), (p, q, r, s) = a, c
    return (w*p + x*s + y*r - z*q, w*q - x*r + y*s + z*p, w*r + x*q - y*p + z*s, w*s - x*p - y*q - z*r)


def rot(q, v):
    x, y, z, _ = mul(mul(q, (*v, 0)), (-q[0], -q[1], -q[2], q[3]))
    return x, y, z


def at(ts, vs, t, quat):
    i = max(0, min(len(ts) - 2, sum(1 for q in ts if q[0] <= t) - 1))
    k = max(0, min(1, (t - ts[i][0]) / (ts[i + 1][0] - ts[i][0])))
    p, q = vs[i], vs[i + 1]
    if quat and sum(x * y for x, y in zip(p, q)) < 0:
        q = tuple(-x for x in q)
    r = [x + (y - x) * k for x, y in zip(p, q)]
    if quat:
        m = math.sqrt(sum(x * x for x in r))
        r = [x / m for x in r]
    return tuple(r)


N = J['nodes']
UP = {c: i for i, q in enumerate(N) for c in q.get('children', [])}
ID = {q.get('name', '').rsplit('_', 1)[0][2:]: i for i, q in enumerate(N) if q.get('name', '').startswith('b_')}
LEGS = {
    'fl': ['LeftUpperArm', 'LeftForeArm', 'LeftHand'], 'fr': ['RightUpperArm', 'RightForeArm', 'RightHand'],
    'bl': ['LeftLeg01', 'LeftLeg02', 'LeftFoot01', 'LeftFoot02'],
    'br': ['RightLeg01', 'RightLeg02', 'RightFoot01', 'RightFoot02'],
}
BODY = ['Spine01', 'Spine02', 'Neck', 'Head', 'Tail01', 'Tail02', 'Tail03']
out = {}
for a in J['animations']:
    if a['name'] not in ('Walk', 'Run'):
        continue
    ch = {(c['target']['node'], c['target']['path']): (data(a['samplers'][c['sampler']]['input']),
          data(a['samplers'][c['sampler']]['output'])) for c in a['channels']}
    end = max(t[-1][0] for t, _ in ch.values())
    o = {'time': round(end, 3), 'legs': {k: [] for k in LEGS}, 'body': [], 'up': []}
    for f in range(24):
        t = end * f / 24

        def world(i):
            q = at(*ch[i, 'rotation'], t, True) if (i, 'rotation') in ch else tuple(N[i].get('rotation', (0, 0, 0, 1)))
            p = at(*ch[i, 'translation'], t, False) if (i, 'translation') in ch else tuple(N[i].get('translation', (0, 0, 0)))
            if i not in UP:
                return p, q
            P, Q = world(UP[i])
            return tuple(x + y for x, y in zip(P, rot(Q, p))), mul(Q, q)

        def way(name):
            return rot(world(ID[name])[1], (1, 0, 0))

        for k, L in LEGS.items():
            o['legs'][k].append([round(math.degrees(math.atan2(d[2], -d[1])), 1) for d in map(way, L)])
        # 尻尾は後ろ向きが0
        o['body'].append([round(math.degrees(math.atan2(d[1], -d[2] if m.startswith('Tail') else d[2])), 1)
                          for m, d in ((m, way(m)) for m in BODY)])
        o['up'].append(round(world(ID['Hip'])[0][1], 2))
    out[a['name'].lower()] = o
json.dump(out, open(sys.argv[2], 'w'), separators=(',', ':'))
