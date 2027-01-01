"""主人公のモデルを、ゲーム用の形式にする。元のファイルは規約で再配布できないので、リポジトリに置かない。
顔を肌・瞳・眉などに分け、使う表情だけを残し、貼り絵を縮め、まとめて暗号にする。読むのは src/render/vault.ts
使い方：python3 -I tools/vrm/hero.py <元の.vrm> public/models/hero.bin"""
import copy, gzip, io, json, os, re, struct, sys
import numpy as np
from PIL import Image
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

src, out = sys.argv[1:3]
b = open(src, 'rb').read()
n = struct.unpack('<I', b[12:16])[0]
j, B = json.loads(b[20:20 + n]), b[28 + n:]
V = j['extensions']['VRM']
TYPE = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}
WIDE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
def read(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; w = WIDE[a['type']]
    return np.frombuffer(B, TYPE[a['componentType']], a['count'] * w, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, w)
data, views, accs = bytearray(), [], []
def view(d, **kw):
    while len(data) % 4: data.append(0)
    views.append({'buffer': 0, 'byteOffset': len(data), 'byteLength': len(d), **kw}); data.extend(d)
    return len(views) - 1
def put(x, like, **kw):
    a = {k: like[k] for k in ('componentType', 'type', 'normalized') if k in like}
    if a['componentType'] == 5126: x = np.round(x.astype('<f8'), 5) + 0.
    x = x.astype(TYPE[a['componentType']])
    accs.append({'bufferView': view(x.tobytes(), **kw), 'count': len(x), **a})
    if kw.get('target') == 34962 and a['type'] == 'VEC3' and a['componentType'] == 5126: accs[-1].update(min=x.min(0).tolist(), max=x.max(0).tolist())
    return len(accs) - 1

# 耳飾りと、服に隠れる下着は使わない
GONE = {'Headparts', 'Underwear_Bustier', 'Underwear_Panty'}
mats, props = [], []
def material(i, name):
    """元の材質を、新しい名前で写す。ゲームは名前で塗り方を決める"""
    for k, m in enumerate(mats):
        if m['name'] == name: return k
    m, p = copy.deepcopy(j['materials'][i]), copy.deepcopy(V['materialProperties'][i])
    m['name'] = p['name'] = name
    mats.append(m); props.append(p)
    return len(mats) - 1
FACE = ['Hero_Face_00_SKIN', 'Hero_FaceBrow', 'Hero_FaceEyelash', 'Hero_FaceEyeline', 'Hero_EyeWhite', 'Hero_EyeIris', 'Hero_EyeHighlight', 'Hero_FaceMouth']
def island(u, tris):
    """顔の貼り絵の島が、どの部品か。左右は同じ形なので、片側に折って見る"""
    x = min(u[0], 1 - u[0]); y = u[1]
    if x < .05 and .38 < y < .6: return 1
    if x < .1 and .41 < y < .56: return 3
    if tris < 1500 and .05 < x < .27 and .37 < y < .53: return 4
    if x < .4 and .53 < y < .715: return 2
    if x < .33 and .70 < y < .78 and tris < 40: return 6
    if x < .31 and y > .7: return 5
    if x < .22 and .2 < y < .37: return 7
    return 0
NAME = {'Body_main': 'Hero_Body_00_SKIN', 'Coat': 'Costume_Tops', 'Kafus': 'Costume_Cuffs', 'Tops': 'Costume_Inner', 'Colset': 'Costume_Corset', 'Skirt_Inner': 'Costume_Skirt', 'Skirt_Outer': 'Costume_Overlay',
        'Hair_Front': 'Hero_Hair_Front', 'Hair_SideandBack': 'Hero_Hair'}
fm = next(i for i, m in enumerate(j['meshes']) if m['name'].split('.')[0] == 'Body')
keys = j['meshes'][fm]['primitives'][0]['extras']['targetNames']
both = lambda s, k=1: {f'{s}_L': k, f'{s}_R': k}
# 表情。元の部品を足し合わせて1つの形にする。_BRW_ などの名前は src/render/mien.ts が使う
SHAPE = {'A': {'vrc.v_aa': 1}, 'I': {'vrc.v_ih': 1}, 'U': {'vrc.v_ou': 1}, 'E': {'vrc.v_e': 1}, 'O': {'vrc.v_oh': 1},
         'Blink': {'Eye_Blink': 1}, 'Blink_L': {'Eye_Blink_L': 1}, 'Blink_R': {'Eye_Blink_R': 1},
         'Joy': {**both('Eye_Smile'), **both('Brow_Fun', .8), 'Mouth_Fun': 1}, 'Angry': {**both('Eye_Angry'), **both('Brow_Angry'), 'Mouth_Angry': .9},
         'Sorrow': {**both('Eye_Sad'), **both('Brow_Sad'), 'Mouth_Angry': .6}, 'Fun': {**both('Eye_Smile'), 'Mouth_Smile': .7},
         'Hero_BRW_Angry': both('Brow_Angry'), 'Hero_EYE_Angry': both('Eye_Angry'), 'Hero_EYE_Joy': both('Eye_Jitome'), 'Hero_MTH_Fun': {'Mouth_Smile': 1},
         'Hero_BRW_Sorrow': both('Brow_Sad'), 'Hero_EYE_Sorrow': both('Eye_Relax'), 'Hero_MTH_Down': {'Mouth_Angry': 1}}
def weld(I, used, attrs):
    """使う頂点だけを残す"""
    v, to = np.unique(I, return_inverse=True)
    return v, to.reshape(-1)
meshes, moved = [], {}
for i, m in enumerate(j['meshes']):
    name = m['name'].split('.')[0]
    if name in GONE: continue
    prims = []
    for p in m['primitives']:
        # 顔の2つ目は、涙や星の目など、ふだん頭の中に隠してある絵。使わない
        if i == fm and p is not m['primitives'][0]: continue
        I = read(p['indices']).reshape(-1, 3).astype(np.int64)
        at = p['attributes']; U = read(at['TEXCOORD_0'])
        if i == fm:
            c = len(U); _, l = connected_components(coo_matrix((np.ones(len(I) * 2), (np.r_[I[:, 0], I[:, 1]], np.r_[I[:, 1], I[:, 2]])), (c, c)), False)
            lab = l[I[:, 0]]; kind = np.zeros(len(I), int)
            for q in np.unique(lab):
                f = lab == q; u = U[np.unique(I[f])]; kind[f] = island((u.min(0) + u.max(0)) / 2, f.sum())
            lots = [(FACE[k], I[kind == k]) for k in range(len(FACE)) if (kind == k).any()]
            print({a: len(t) for a, t in lots})
        else: lots = [(NAME.get(name, f'Acc_{name}'), I)]
        for title, T in lots:
            v, to = weld(T, None, None)
            a = {k: put(read(x)[v], j['accessors'][x], target=34962) for k, x in at.items() if k not in ('TEXCOORD_1', 'TANGENT')}
            q = {'attributes': a, 'indices': put(to.reshape(-1, 1), {'componentType': 5123 if len(v) < 65536 else 5125, 'type': 'SCALAR'}, target=34963), 'material': material(p['material'], title), 'mode': 4}
            if i == fm:
                q['targets'] = [{'POSITION': put(sum(read(p['targets'][keys.index(k)]['POSITION'])[v].astype('f8') * w for k, w in mix.items()), {'componentType': 5126, 'type': 'VEC3'}, target=34962)} for mix in SHAPE.values()]
                q['extras'] = {'targetNames': list(SHAPE)}
            prims.append(q)
    moved[i] = len(meshes)
    meshes.append({'name': name, 'primitives': prims, **({'extras': {'targetNames': list(SHAPE)}} if i == fm else {})})
for nd in j['nodes']:
    if 'mesh' in nd:
        if nd['mesh'] in moved: nd['mesh'] = moved[nd['mesh']]
        else: nd.pop('mesh'); nd.pop('skin', None)
for s in j['skins']: s['inverseBindMatrices'] = put(read(s['inverseBindMatrices']), j['accessors'][s['inverseBindMatrices']])
# 貼り絵。顔と髪は細かく残す
MOST = {'Quanstella_Face': 2048, 'Quanstella_Hair': 2048, 'Quanstella_Hairwithalpha': 2048}
use = {t['index'] for m in mats for t in [m['pbrMetallicRoughness'].get('baseColorTexture')] if t} | {t for p in props for t in p['textureProperties'].values()}
for m in mats:
    for k in ('normalTexture', 'emissiveTexture'):
        if k in m: use.add(m[k]['index'])
keep = sorted(use); imgs = sorted({j['textures'][t]['source'] for t in keep}); pics = []
for i in imgs:
    q = j['images'][i]; v = j['bufferViews'][q['bufferView']]; o = v.get('byteOffset', 0)
    im = Image.open(io.BytesIO(B[o:o + v['byteLength']])); im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
    if im.mode == 'RGBA' and q['name'] != 'Quanstella_Hairwithalpha' and im.getextrema()[3][0] == 255: im = im.convert('RGB')
    im.thumbnail((MOST.get(q['name'], 1024),) * 2, Image.LANCZOS); f = io.BytesIO(); im.save(f, 'WEBP', quality=90, alpha_quality=95, method=6, exact=True)
    pics.append({'name': q['name'], 'mimeType': 'image/webp', 'bufferView': view(f.getvalue())}); print(q['name'], im.size, len(f.getvalue()) // 1024, 'KB')
def remap(o):
    if isinstance(o, dict):
        for k, x in o.items():
            if k.endswith('Texture') and isinstance(x, dict) and 'index' in x: x['index'] = keep.index(x['index'])
            else: remap(x)
    elif isinstance(o, list): [remap(x) for x in o]
remap(mats)
for p in props: p['textureProperties'] = {k: keep.index(t) for k, t in p['textureProperties'].items()}
j['textures'] = [{**j['textures'][t], 'source': imgs.index(j['textures'][t]['source'])} for t in keep]
V['meta'].pop('texture', None)
V['materialProperties'] = props
V['blendShapeMaster']['blendShapeGroups'] = [{'name': g['name'], 'presetName': g['presetName'], 'isBinary': False, 'materialValues': [],
    'binds': [{'mesh': moved[fm], 'index': list(SHAPE).index(g['name']), 'weight': 100}] if g['name'] in SHAPE else []} for g in V['blendShapeMaster']['blendShapeGroups'] if g['presetName'] != 'unknown']
V['firstPerson']['meshAnnotations'] = []
gone = {i for i, x in enumerate(j['nodes']) if x['name'].startswith('Headparts')}
for g in V['secondaryAnimation']['boneGroups']: g['bones'] = [x for x in g['bones'] if x not in gone]
j.update(meshes=meshes, materials=mats, images=pics, accessors=accs, bufferViews=views)
while len(data) % 4: data.append(0)
j['buffers'] = [{'byteLength': len(data)}]
t = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
vrm = struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(data)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(data), b'BIN\0') + data
# 鍵は src/render/vault.ts と同じ
ts = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../src/render/vault.ts'), encoding='utf8').read()
key = bytes(int(x) for x in re.search(r'KEY = \[([\d,\s]+)\]', ts)[1].split(',') if x.strip())
iv = os.urandom(12)
box = iv + AESGCM(key).encrypt(iv, gzip.compress(bytes(vrm), 9), None)
open(out, 'wb').write(box)
print(f'{len(b) / 1e6:.1f}MB → {len(box) / 1e6:.1f}MB')
