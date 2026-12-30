/**
 * 猫の体を作る：node tools/cat/bake.mjs maine-coon.glb
 * 配布モデル（vinish.dev の Maine Coon、CC BY 4.0）から肌だけを取り出し、軽くして src/cat/mocha.bin に書く。
 * 元の毛束・尻尾・目・ひげは使わない。毛は src/render/fur.ts が植える
 */
import fs from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';

const file = fs.readFileSync(process.argv[2]),
  head = file.readUInt32LE(12),
  J = JSON.parse(file.subarray(20, 20 + head).toString()),
  body = file.subarray(28 + head);
const KIND = { 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array },
  WIDE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const read = (i) => {
  const a = J.accessors[i],
    v = J.bufferViews[a.bufferView],
    K = KIND[a.componentType],
    w = WIDE[a.type],
    step = v.byteStride ?? w * K.BYTES_PER_ELEMENT,
    out = new Float64Array(a.count * w),
    top = a.normalized ? 2 ** (8 * K.BYTES_PER_ELEMENT) - 1 : 1;
  for (let n = 0; n < a.count; n++) {
    const at = body.byteOffset + (v.byteOffset ?? 0) + (a.byteOffset ?? 0) + n * step,
      row = new K(body.buffer.slice(at, at + w * K.BYTES_PER_ELEMENT));
    for (let k = 0; k < w; k++) out[n * w + k] = row[k] / top;
  }
  return out;
};
const prim = J.meshes.flatMap((m) => m.primitives).find((p) => J.materials[p.material].name === 'Fur'),
  P = read(prim.attributes.POSITION),
  N = read(prim.attributes.NORMAL),
  SJ = read(prim.attributes.JOINTS_0),
  SW = read(prim.attributes.WEIGHTS_0),
  F = read(prim.indices),
  bones = J.skins[0].joints.map((i) => J.nodes[i].name);

// 貼り絵の継ぎ目で分かれた点を、場所でまとめる
const key = new Map(),
  first = [],
  weld = Array.from({ length: P.length / 3 }, (_, i) => {
    const k = [0, 1, 2].map((a) => Math.round(P[i * 3 + a] * 1e5)).join();
    if (!key.has(k)) key.set(k, first.push(i) - 1);
    return key.get(k);
  }),
  up = first.map((_, i) => i),
  root = (i) => (up[i] === i ? i : (up[i] = root(up[i])));
for (let i = 0; i < F.length; i += 3) for (const k of [1, 2]) up[root(weld[F[i]])] = root(weld[F[i + k]]);
const parts = new Map();
for (let i = 0; i < F.length; i += 3) {
  const r = root(weld[F[i]]);
  if (!parts.has(r)) parts.set(r, []);
  parts.get(r).push(weld[F[i]], weld[F[i + 1]], weld[F[i + 2]]);
}

/** ゲームの骨の番号（render/cat.ts の B）と、分け方 */
const TO = {
  Root: [[0, 1]],
  Hips: [[0, 1]],
  Spine: [
    [0, 0.4],
    [1, 0.6],
  ],
  Chest: [[1, 1]],
  Neck1: [[2, 1]],
  Neck2: [
    [2, 0.4],
    [3, 0.6],
  ],
  Head: [[3, 1]],
  Jaw: [[3, 1]],
  Ear_L: [[3, 1]],
  Ear_R: [[3, 1]],
};
for (const [n, b] of [
  ['Front', 9],
  ['Hind', 17],
])
  for (const [s, o] of [
    ['L', 0],
    ['R', 4],
  ])
    ['Upper', 'Lower', 'Pastern', 'Paw'].forEach((q, i) => (TO[`${n}_${q}_${s}`] = [[b + o + i, 1]]));

/** 部位：0=胴 1=頭 2=足先 3=耳 */
const want = { 0: 5200, 1: 4600, 2: 420, 3: 240 };
const out = { p: [], n: [], j: [], w: [], k: [], s: [], f: [] };
await S.ready;
for (const tri of parts.values()) {
  const count = tri.length / 3;
  if (count < 500) continue;
  const kind = count > 20000 ? 0 : count > 10000 ? 1 : count > 1000 ? 2 : 3,
    // 尻尾は、立てた形に作り直すので外す
    tail = (v) => {
      let s = 0;
      for (let k = 0; k < 4; k++) if (/^Tail/.test(bones[SJ[first[v] * 4 + k]])) s += SW[first[v] * 4 + k];
      return s;
    },
    keep = [];
  for (let i = 0; i < tri.length; i += 3)
    if ([0, 1, 2].every((k) => tail(tri[i + k]) < 0.6)) keep.push(tri[i], tri[i + 1], tri[i + 2]);
  const used = [...new Set(keep)],
    at = new Map(used.map((v, i) => [v, i])),
    pos = new Float32Array(used.flatMap((v) => [0, 1, 2].map((a) => P[first[v] * 3 + a]))),
    idx = new Uint32Array(keep.map((v) => at.get(v))),
    [small] = S.simplify(idx, pos, 3, want[kind] * 3, 0.05, []),
    left = [...new Set(small)],
    base = out.p.length / 3,
    to = new Map(left.map((v, i) => [v, base + i]));
  for (const v of left) {
    const o = first[used[v]],
      sum = new Map();
    for (let k = 0; k < 4; k++)
      for (const [b, s] of TO[bones[SJ[o * 4 + k]]] ?? [[0, 1]]) sum.set(b, (sum.get(b) ?? 0) + s * SW[o * 4 + k]);
    const top = [...sum]
        .filter(([, s]) => s > 0.01)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4),
      all = top.reduce((a, b) => a + b[1], 0);
    out.p.push(...pos.subarray(v * 3, v * 3 + 3));
    out.n.push(...N.subarray(o * 3, o * 3 + 3));
    for (let k = 0; k < 4; k++) {
      out.j.push(top[k]?.[0] ?? 0);
      out.w.push((top[k]?.[1] ?? 0) / all);
    }
    out.k.push(kind);
    out.s.push(Math.sign(pos.reduce((a, x, q) => (q % 3 ? a : a + x), 0)));
  }
  for (const v of small) out.f.push(to.get(v));
  console.log(['胴', '頭', '足先', '耳'][kind], count, '→', small.length / 3);
}
// 写真の子に合わせて、頭を大きく高くし、耳を小さく左右へ離す
const SKULL = [0, 0.312, 0.24],
  LIFT = [0, 0.03, -0.028],
  BIG = 1.16;
for (let i = 0; i < out.k.length; i++) {
  const p = out.p.slice(i * 3, i * 3 + 3);
  let w = 0;
  for (let k = 0; k < 4; k++) if (out.j[i * 4 + k] === 3) w += out.w[i * 4 + k];
  if (out.k[i] === 3) {
    const side = out.s[i],
      a = -0.34 * side,
      x = (p[0] - 0.034 * side) * 0.92,
      y = (p[1] - 0.352) * 0.74;
    p[0] = 0.041 * side + x * Math.cos(a) - y * Math.sin(a);
    p[1] = 0.345 + x * Math.sin(a) + y * Math.cos(a);
  }
  // 口元を、ひげの根元で左右にふくらませる
  if (out.k[i] === 1 && p[2] > 0.27) {
    const puff = 0.0055 * Math.exp(-(((Math.abs(p[0]) - 0.0105) / 0.008) ** 2) - ((p[1] - 0.2965) / 0.0085) ** 2);
    p[2] += puff;
    p[0] += Math.sign(p[0]) * puff * 0.5;
  }
  for (let a = 0; a < 3; a++) out.p[i * 3 + a] = p[a] + ((p[a] - SKULL[a]) * (BIG - 1) + LIFT[a]) * w;
}
const n = out.k.length,
  bin = Buffer.concat([
    Buffer.from(new Uint32Array([n, out.f.length]).buffer),
    // 場所は 1/50000 m、向きは 1/127
    Buffer.from(new Int16Array(out.p.map((v) => Math.round(v * 5e4))).buffer),
    Buffer.from(new Uint16Array(out.f).buffer),
    Buffer.from(new Int8Array(out.n.map((v) => Math.round(v * 127))).buffer),
    Buffer.from(new Uint8Array(out.j)),
    Buffer.from(new Uint8Array(out.w.map((v) => Math.round(v * 255)))),
    Buffer.from(new Uint8Array(out.k)),
  ]);
fs.writeFileSync('src/cat/mocha.bin', bin);
console.log('点', n, '三角', out.f.length / 3, (bin.length / 1024).toFixed(0), 'KB');
