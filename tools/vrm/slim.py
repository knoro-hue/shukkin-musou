"""内蔵する VRM を軽くする。貼り絵を縮めて WebP にし、形と骨はそのまま残す。
使い方：python3 -I tools/vrm/slim.py <元のフォルダ> public/models"""
import io, json, struct, sys
from PIL import Image
PICK = {'vivi': 'Vivi', 'vita': 'Vita', 'victoria': 'Victoria_Rubin', 'shino': 'Sendagaya_Shino', 'fumiriya': 'Sakurada_Fumiriya', 'shibu': 'Darkness_Shibu'}
src, out = sys.argv[1:3]
for key, name in PICK.items():
    b = open(f'{src}/{name}.vrm', 'rb').read()
    n = struct.unpack('<I', b[12:16])[0]
    j, B = json.loads(b[20:20 + n]), b[28 + n:]
    assert j['extensions']['VRM']['meta']['licenseName'] == 'CC0', name
    pics = {m['bufferView']: m for m in j.get('images', [])}
    # 色の絵は1024、凹凸や照りなどの補助の絵は512まで。電話のメモリを使いすぎないため
    main = {j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source'] for m in j['materials'] if 'baseColorTexture' in m.get('pbrMetallicRoughness', {})}
    hair = {j['textures'][m['pbrMetallicRoughness']['baseColorTexture']['index']]['source'] for m in j['materials'] if 'HAIR' in m['name'] and 'baseColorTexture' in m.get('pbrMetallicRoughness', {})}
    size = {q['bufferView']: 1024 if i in main - hair else 512 for i, q in enumerate(j.get('images', []))}
    data = bytearray()
    for i, v in enumerate(j['bufferViews']):
        o = v.get('byteOffset', 0)
        d = B[o:o + v['byteLength']]
        if i in pics:
            im = Image.open(io.BytesIO(d))
            im = im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB')
            if max(im.size) > size[i]: im.thumbnail((size[i], size[i]), Image.LANCZOS)
            q = io.BytesIO()
            im.save(q, 'WEBP', quality=88, alpha_quality=95, method=6)
            if len(q.getvalue()) < len(d): d, pics[i]['mimeType'] = q.getvalue(), 'image/webp'
        while len(data) % 4: data.append(0)
        v['byteOffset'], v['byteLength'] = len(data), len(d)
        data += d
    while len(data) % 4: data.append(0)
    j['buffers'] = [{'byteLength': len(data)}]
    t = json.dumps(j, ensure_ascii=False, separators=(',', ':')).encode()
    t += b' ' * (-len(t) % 4)
    open(f'{out}/{key}.vrm', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(data)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(data), b'BIN\0') + data)
    print(key, f'{len(b) / 1e6:.1f}MB → {(len(data) + len(t)) / 1e6:.1f}MB')
