/** PLATEAU の 3D Tiles（b3dm + Draco）を、指定した緯度経度を原点とする東・北・上のメートル座標で読む */
import { readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url),
  A = 6378137,
  E2 = 0.00669437999014,
  R = Math.PI / 180;
export function ecef(lat, lon, h) {
  const s = Math.sin(lat * R),
    c = Math.cos(lat * R),
    n = A / Math.sqrt(1 - E2 * s * s);
  return [(n + h) * c * Math.cos(lon * R), (n + h) * c * Math.sin(lon * R), (n * (1 - E2) + h) * s];
}
export function enu(lat, lon, h = 0) {
  const o = ecef(lat, lon, h),
    sl = Math.sin(lon * R),
    cl = Math.cos(lon * R),
    sp = Math.sin(lat * R),
    cp = Math.cos(lat * R);
  return (x, y, z) => {
    const a = x - o[0],
      b = y - o[1],
      c = z - o[2];
    return [-sl * a + cl * b, -sp * cl * a - sp * sl * b + cp * c, cp * cl * a + cp * sl * b + sp * c];
  };
}
let lib;
async function draco() {
  if (!lib) {
    const { readFileSync: r } = await import('node:fs');
    const p = require.resolve('three/examples/jsm/libs/draco/gltf/draco_decoder.js'),
      m = { exports: {} };
    new Function(
      'module',
      'exports',
      'require',
      '__dirname',
      '__filename',
      r(p, 'utf8') + ';module.exports=typeof DracoDecoderModule!=="undefined"?DracoDecoderModule:module.exports',
    )(m, m.exports, require, '/', p);
    lib = await m.exports();
  }
  return lib;
}
/** 1ファイル分。{ pos:[e,n,u,...], idx, batch, table } */
export async function b3dm(file, frame) {
  const b = readFileSync(file),
    u = (o) => b.readUInt32LE(o),
    fj = u(12),
    fb = u(16),
    bj = u(20),
    bb = u(24),
    t0 = 28 + fj + fb,
    table = bj ? JSON.parse(b.subarray(t0, t0 + bj).toString()) : {},
    g = b.subarray(t0 + bj + bb),
    jl = g.readUInt32LE(12),
    j = JSON.parse(g.subarray(20, 20 + jl).toString()),
    bin = g.subarray(28 + jl),
    C = j.extensions?.CESIUM_RTC?.center ?? [0, 0, 0],
    D = await draco(),
    out = [];
  for (const mesh of j.meshes)
    for (const p of mesh.primitives) {
      const x = p.extensions.KHR_draco_mesh_compression,
        v = j.bufferViews[x.bufferView],
        raw = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength),
        dec = new D.Decoder(),
        m = new D.Mesh(),
        st = dec.DecodeArrayToMesh(new Int8Array(raw), raw.length, m);
      if (!st.ok()) throw new Error(st.error_msg());
      const N = m.num_points(),
        get = (id, k) => {
          const a = dec.GetAttributeByUniqueId(m, id),
            f = new D.DracoFloat32Array();
          dec.GetAttributeFloatForAllPoints(m, a, f);
          const r = new Float32Array(N * k);
          for (let i = 0; i < r.length; i++) r[i] = f.GetValue(i);
          return r;
        };
      const q = get(x.attributes.POSITION, 3),
        id = x.attributes._BATCHID ?? x.attributes.BATCHID ?? x.attributes._FEATURE_ID_0,
        batch = id === undefined ? new Float32Array(N) : get(id, 1),
        pos = new Float64Array(N * 3);
      for (let i = 0; i < N; i++) {
        const [a, c, d] = [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]],
          e = frame(a + C[0], -d + C[1], c + C[2]);
        pos.set(e, i * 3);
      } // glTF は Y が上
      const idx = new Uint32Array(m.num_faces() * 3),
        ia = new D.DracoInt32Array();
      for (let i = 0; i < m.num_faces(); i++) {
        dec.GetFaceFromMesh(m, i, ia);
        for (let k = 0; k < 3; k++) idx[i * 3 + k] = ia.GetValue(k);
      }
      out.push({ pos, idx, batch, table, file });
    }
  return out;
}
export async function layer(dir, frame) {
  const o = [];
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.b3dm'))) o.push(...(await b3dm(`${dir}/${f}`, frame)));
  return o;
}
