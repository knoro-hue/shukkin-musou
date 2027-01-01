"""敵のモデルを、ゲーム用に軽くする。貼り絵を縮めて webp にし、使わない表情と見本の絵を捨てる。
再配布と改変が許されたモデルだけに使う（CREDITS.md）。
使い方：python3 -I tools/vrm/foe.py <元の.vrm> <出力.bin> [貼り絵の大きさ]"""
import io, json, struct, sys
import numpy as np
from PIL import Image

src, out = sys.argv[1:3]
SIZE = int(sys.argv[3]) if len(sys.argv) > 3 else 1024
b = open(src, 'rb').read()
n = struct.unpack('<I', b[12:16])[0]
j, B = json.loads(b[20:20 + n]), b[28 + n:]
V = j['extensions']['VRM']
assert V['meta']['licenseName'] == 'CC0' or V['meta']['author'] == 'VRoid', '再配布できる条件か、確かめていないモデル'
KEEP = ('Fcl_ALL_Neutral', 'BRW', 'EYE', 'MTH')
# 見本の絵
V['meta'].pop('texture', None)
used = set()
def walk(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k == 'index' and isinstance(v, int): used.add(v)
            else: walk(v)
    elif isinstance(o, list):
        for v in o: walk(v)
walk(j['materials'])
for p in V['materialProperties']: used.update(p.get('textureProperties', {}).values())
pics = {j['textures'][t]['source'] for t in used}
# 表情は、眉・目・口の部品だけを残す
drop = {}
for i, m in enumerate(j['meshes']):
    p0 = m['primitives'][0]
    names = (p0.get('extras') or m.get('extras') or {}).get('targetNames')
    if not names: continue
    keep = [k for k, q in enumerate(names) if any(w in q for w in KEEP)]
    drop[i] = {k: a for a, k in enumerate(keep)}
    for p in m['primitives']:
        if 'targets' in p: p['targets'] = [{'POSITION': p['targets'][k]['POSITION']} for k in keep]
        p.setdefault('extras', {})['targetNames'] = [names[k] for k in keep]
    m.pop('weights', None)
for g in V['blendShapeMaster']['blendShapeGroups']:
    g['binds'] = [{**q, 'index': drop[q['mesh']][q['index']]} for q in g.get('binds', []) if q['mesh'] in drop and q['index'] in drop[q['mesh']]]
data, views, accs, amap = bytearray(), [], [], {}
def view(d, **kw):
    while len(data) % 4: data.append(0)
    views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(d), **kw}); data.extend(d)
    return len(views) - 1
T = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}
C = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
shared = {}
def acc(i, morph=False):
    if i in amap: return amap[i]
    a = dict(j['accessors'][i]); v = j['bufferViews'][a['bufferView']]; w = C[a['type']]
    x = np.frombuffer(B, T[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
    a.pop('byteOffset', None); a.pop('sparse', None)
    if morph:
        # 動く頂点だけを書く
        hit = np.where(np.abs(x).max(1) > 1e-6)[0]
        if len(hit) < len(x) * .6:
            a.pop('bufferView')
            if len(hit) == 0: hit = np.array([0])
            a['sparse'] = {'count': len(hit), 'indices': {'bufferView': view(hit.astype('<u2' if len(x) < 65536 else '<u4').tobytes()), 'componentType': 5123 if len(x) < 65536 else 5125}, 'values': {'bufferView': view(x[hit].tobytes())}}
            accs.append(a); amap[i] = len(accs) - 1; return amap[i]
    key = (a['componentType'], a['type'], x.tobytes())
    if key not in shared:
        a['bufferView'] = view(key[2], **({'target': v['target']} if 'target' in v else {}))
        accs.append(a); shared[key] = len(accs) - 1
    amap[i] = shared[key]; return amap[i]
for m in j['meshes']:
    for p in m['primitives']:
        p['attributes'] = {k: acc(v) for k, v in p['attributes'].items()}
        if 'indices' in p: p['indices'] = acc(p['indices'])
        for t in p.get('targets', []): t['POSITION'] = acc(t['POSITION'], True)
for s in j['skins']:
    if 'inverseBindMatrices' in s: s['inverseBindMatrices'] = acc(s['inverseBindMatrices'])
for i, im in enumerate(j['images']):
    if i not in pics:
        q = Image.new('RGB', (1, 1))
    else:
        v = j['bufferViews'][im['bufferView']]; o = v.get('byteOffset', 0)
        q = Image.open(io.BytesIO(B[o:o + v['byteLength']])); q = q.convert('RGBA' if 'A' in q.getbands() or 'transparency' in q.info else 'RGB')
        k = SIZE / max(q.size)
        if k < 1: q = q.resize([max(1, round(s * k)) for s in q.size], Image.LANCZOS)
    f = io.BytesIO(); q.save(f, 'WEBP', quality=86, method=6, exact=True)
    im['bufferView'] = view(f.getvalue()); im['mimeType'] = 'image/webp'
j['bufferViews'], j['accessors'], j['buffers'] = views, accs, [{'byteLength': len(data)}]
while len(data) % 4: data.append(0)
js = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(data)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(data), b'BIN\0') + bytes(data))
print(out, len(data) // 1000, 'KB')
