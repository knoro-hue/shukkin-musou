// bake.py の出力を、面を減らして小さなバイナリにまとめる
// 使い方: node pack.mjs <bake の出力> <出力先> <meshoptimizer のある node_modules>
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const [src, out, mods] = process.argv.slice(2),
  { MeshoptSimplifier: M, MeshoptEncoder: E } = createRequire(path.resolve(mods, 'x.js'))('meshoptimizer');
await M.ready;
await E.ready;
// 面の配分。表情の差分を持つ顔まわりを先に並べる
const SHARE = {
  face: 0.21,
  mouth: 0.05,
  eyewhite: 0.01,
  line: 0.025,
  lash: 0.022,
  brow: 0.014,
  iris: 0.016,
  light: 0.01,
  body: 0.13,
  tops: 0.24,
  bottom: 0.11,
  acc: 0.025,
  shoe: 0.055,
  back: 0.02,
  hair: 0.32,
  hair2: 0.06,
  wisp: 1,
};
const FACE = ['face', 'mouth', 'eyewhite', 'line', 'lash', 'brow', 'iris', 'light'],
  FLAT = [...FACE.slice(1), 'back', 'wisp'];
fs.mkdirSync(out, { recursive: true });
let total = 0;
for (const f of fs.readdirSync(src).filter((x) => x.endsWith('.json'))) {
  const d = JSON.parse(fs.readFileSync(path.join(src, f))),
    P = [],
    I = [];
  d.parts.sort((a, b) => FACE.includes(b.key) - FACE.includes(a.key));
  let faceCount = 0;
  const NB = Object.keys(d.bones).length;
  for (const p of d.parts) {
    const n = p.pos.length / 3,
      pos = new Float32Array(p.pos),
      nor = new Float32Array(p.nor),
      want = Math.min(p.idx.length, Math.round(d.mark.tris * SHARE[p.key]) * 3),
      at = new Float32Array(n * 5);
    for (let i = 0; i < n; i++)
      at.set([nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2], p.uv[i * 2], p.uv[i * 2 + 1]], i * 5);
    let idx = new Uint32Array(p.idx);
    if (want < idx.length)
      [idx] = M.simplifyWithAttributes(idx, pos, 3, at, 5, [0.35, 0.35, 0.35, 1.5, 1.5], null, want, 0.08, ['Prune']);
    const map = new Map();
    for (const i of idx) {
      if (!map.has(i)) {
        map.set(i, P.length);
        const w = [...Array(NB).keys()]
            .map((b) => [b, p.w[i * NB + b]])
            .sort((a, b) => b[1] - a[1])
            .slice(0, 4),
          s = w.reduce((a, b) => a + b[1], 0) || 1;
        P.push({
          k: p.key,
          m: [0, 1, 2]
            .map((q) => (p.blink ? p.blink[i * 3 + q] : 0))
            .concat([0, 1, 2].map((q) => (p.talk ? p.talk[i * 3 + q] : 0))),
          f: FLAT.includes(p.key) ? 1 : 0,
          p: [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]],
          n: [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]],
          u: [p.uv[i * 2], p.uv[i * 2 + 1]],
          b: w.map((x) => x[0]),
          w: w.map((x) => Math.round((x[1] / s) * 255)),
        });
      }
      I.push(map.get(i));
    }
    if (FACE.includes(p.key)) faceCount = P.length;
  }
  // 遠くで使う粗い面。頂点は近くの形と共有する
  const far = Math.round(Math.max(420, Math.min(2600, d.mark.tris * 0.24))) * 3,
    fp = new Float32Array(P.flatMap((v) => v.p)),
    fa = new Float32Array(P.flatMap((v) => [...v.n, ...v.u]));
  let [L] = M.simplifyWithAttributes(new Uint32Array(I), fp, 3, fa, 5, [0.1, 0.1, 0.1, 0.6, 0.6], null, far, 0.2, []);
  // 頂点を続けて使い回せる順に並べる
  const tidy = (idx) => {
    const a = new Uint32Array(idx),
      n = P.length,
      [map] = E.reorderMesh(a, true, true),
      back = new Uint32Array(n);
    map.forEach((x, i) => {
      if (x < n) back[x] = i;
    });
    return Array.from(a, (x) => back[x]);
  };
  I.splice(0, I.length, ...tidy(I));
  L = tidy(L);
  // 位置 int16x3、uv uint16x2、面 uint16（近く・遠くの順）、法線 int8x3、骨 uint8x4、重み uint8x3（4本目は残り）、輪郭線を付けない印 uint8、顔の頂点のまばたき・口開きの差分 int8x6（0.25mm 単位）の順
  const V = P.length,
    text = JSON.stringify({ v: V, i: I.length, l: L.length, f: faceCount, bones: d.bones, mark: d.mark }),
    head = Buffer.from(text + ' '.repeat((4 - (text.length % 4)) % 4)),
    b = Buffer.alloc(4 + head.length + V * 21 + faceCount * 6 + (I.length + L.length) * 2);
  let o = 4 + head.length;
  if (V > 65535) throw new Error('頂点が多すぎます ' + f);
  b.writeUInt32LE(head.length, 0);
  head.copy(b, 4);
  for (const v of P) for (const x of v.p) o = b.writeInt16LE(Math.round(x * 10000), o);
  for (const v of P) for (const x of v.u) o = b.writeUInt16LE(Math.round(Math.min(1, Math.max(0, x)) * 65535), o);
  for (const i of [...I, ...L]) o = b.writeUInt16LE(i, o);
  for (const v of P) for (const x of v.n) o = b.writeInt8(Math.round(x * 127), o);
  for (const v of P) for (let k = 0; k < 4; k++) o = b.writeUInt8(v.b[k], o);
  for (const v of P) for (let k = 0; k < 3; k++) o = b.writeUInt8(v.w[k], o);
  for (const v of P) o = b.writeUInt8(v.f, o);
  for (const v of P.slice(0, faceCount))
    for (const x of v.m) o = b.writeInt8(Math.max(-127, Math.min(127, Math.round(x * 4000))), o);
  const name = f.slice(0, -5);
  fs.writeFileSync(path.join(out, name + '.bin'), b);
  fs.copyFileSync(path.join(src, name + '.webp'), path.join(out, name + '.webp'));
  const kb = (b.length + fs.statSync(path.join(src, name + '.webp')).size) / 1024;
  total += kb;
  console.log(name, V, 'v', I.length / 3, 't', L.length / 3, '遠', Math.round(kb), 'KB');
}
console.log('合計', Math.round(total), 'KB');
