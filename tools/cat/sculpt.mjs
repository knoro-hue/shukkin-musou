/**
 * 猫「もちゃ」を彫る：node tools/cat/sculpt.mjs → src/cat/mocha.bin
 * 主人公たちと同じ絵柄にするため、毛は1本ずつではなく、ふくらみと小さな束で作る。配布素材は使わない。
 * 骨の番号は src/render/cat.ts の B、色は src/render/coat.ts が場所から塗り分ける
 */
import fs from 'node:fs';
import { carve, egg, field, rod } from '../idol/clay.mjs';

const { hypot, sin, cos, min, max, exp } = Math;
/** 部品の一覧。zone は 0=胴 1=頭 2=尻尾 3=耳の内側 */
const L = [];
const put = (s, bone, zone = 0) => L.push({ ...s, bone, zone });
/** 左右一組。骨は右が +gap */
const two = (make, bone, zone = 0, gap = 0) => {
  put(make(1), bone, zone);
  put(make(-1), bone + gap, zone);
};

// 胴
put(egg([0, 0.25, -0.135], [0.114, 0.108, 0.112]), 0);
put(egg([0, 0.245, -0.03], [0.112, 0.106, 0.125], undefined, 0.06), 1);
put(egg([0, 0.252, 0.08], [0.107, 0.108, 0.095], undefined, 0.06), 1);
put(rod([0, 0.28, 0.11], [0, 0.345, 0.17], 0.092, 0.08, 0.04), 2);
// 前脚と後ろ脚
two((s) => rod([0.042 * s, 0.215, 0.12], [0.047 * s, 0.15, 0.1], 0.054, 0.041, 0.03), 9, 0, 4);
two((s) => rod([0.047 * s, 0.155, 0.099], [0.044 * s, 0.06, 0.104], 0.039, 0.0315, 0.02), 10, 0, 4);
two((s) => rod([0.042 * s, 0.06, 0.104], [0.044 * s, 0.032, 0.112], 0.0315, 0.029, 0.02), 11, 0, 4);
two((s) => egg([0.044 * s, 0.025, 0.124], [0.034, 0.024, 0.038], undefined, 0.014), 12, 0, 4);
two((s) => egg([0.068 * s, 0.185, -0.14], [0.06, 0.098, 0.088], [0.25, 0, 0], 0.03), 17, 0, 4);
two((s) => rod([0.05 * s, 0.155, -0.13], [0.044 * s, 0.081, -0.222], 0.05, 0.03, 0.025), 18, 0, 4);
two((s) => rod([0.044 * s, 0.081, -0.225], [0.043 * s, 0.03, -0.214], 0.026, 0.025, 0.02), 19, 0, 4);
two((s) => egg([0.043 * s, 0.024, -0.194], [0.03, 0.023, 0.038], undefined, 0.014), 20, 0, 4);
// 頭。丸く大きく、口元は小さい
put(egg([0, 0.39, 0.193], [0.112, 0.099, 0.092], undefined, 0.03), 3, 1);
put(egg([0, 0.425, 0.18], [0.06, 0.071, 0.07], undefined, 0.04), 3, 1);
put(egg([0, 0.352, 0.208], [0.113, 0.062, 0.072], undefined, 0.035), 3, 1);
two((s) => egg([0.0125 * s, 0.337, 0.277], [0.02, 0.0155, 0.017], undefined, 0.014), 3, 1);
put(egg([0, 0.325, 0.266], [0.019, 0.012, 0.016], undefined, 0.014), 3, 1);
// 耳。根元が広く、先は細い三角。内側はへこませて別の色にする
for (const s of [1, -1]) {
  const b = [0.103 * s, 0.548, 0.165];
  for (const q of [-1, -0.5, 0, 0.5, 1])
    put(rod([(0.07 + q * 0.037) * s, 0.464 - max(0, q) * 0.045, 0.177], b, 0.0145, 0.0042, 0.014), 3, 1);
  put(egg([0.0805 * s, 0.487, 0.187], [0.0245, 0.038, 0.0085], [0.1, 0.16 * s, -0.42 * s], 0.003), 3, 3);
}
// 毛の厚み。細かい房は src/render/tufts.ts が植えるので、ここは大きく丸いふくらみだけにする
two((s) => egg([0.066 * s, 0.345, 0.178], [0.062, 0.058, 0.062], undefined, 0.03), 3, 1);
put(egg([0, 0.37, 0.13], [0.09, 0.075, 0.06], undefined, 0.04), 3, 1);
put(egg([0, 0.235, 0.15], [0.098, 0.104, 0.076], undefined, 0.05), 1);
put(egg([0, 0.285, 0.165], [0.1, 0.055, 0.07], undefined, 0.05), 2);
put(egg([0, 0.2, -0.02], [0.103, 0.085, 0.15], undefined, 0.06), 1);
two((s) => egg([0.072 * s, 0.17, -0.155], [0.055, 0.088, 0.078], [0.25, 0, 0], 0.04), 17, 0, 4);
// 尻尾。芯のまわりに、先へ向く房を重ねる
const T = [
    [0, 0.295, -0.2],
    [0, 0.335, -0.285],
    [0, 0.41, -0.34],
    [0, 0.5, -0.345],
    [0, 0.585, -0.305],
  ],
  R = [0.032, 0.046, 0.056, 0.055, 0.034];
for (let i = 0; i < 4; i++) {
  put(rod(T[i], T[i + 1], R[i], R[i + 1], 0.03), 5 + i, 2);
}

const f = field(L),
  body = carve(L, [-0.2, -0.005, -0.5], [0.2, 0.7, 0.34], 0.0052, 6400),
  n = body.c.length,
  J = [],
  W = [],
  Z = [];
for (let i = 0; i < n; i++) {
  const [x, y, z] = body.p.slice(i * 3, i * 3 + 3),
    D = L.map((s) => s.d(x, y, z)),
    low = min(...D),
    sum = new Map(),
    zone = [0, 0, 0, 0];
  L.forEach((s, k) => {
    // 関節をまたぐ所は、近い部品どうしで分け合う
    const w = exp(-(D[k] - low) / 0.009);
    if (w > 0.02) sum.set(s.bone, max(sum.get(s.bone) ?? 0, w));
    zone[s.zone] = max(zone[s.zone], exp(-(D[k] - low) / 0.002));
  });
  const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4),
    all = top.reduce((a, b) => a + b[1], 0);
  for (let k = 0; k < 4; k++) {
    J.push(top[k]?.[0] ?? 0);
    W.push(Math.round(((top[k]?.[1] ?? 0) / all) * 255));
  }
  const t = zone.reduce((a, b) => a + b, 0);
  Z.push(...[1, 2, 3].map((k) => Math.round((zone[k] / t) * 255)), Math.round(body.c[i] * 255));
}
/** 顔に貼る絵の下地。表面に沿わせた小さな網目。目2つと、鼻・口 */
const face = { p: [], n: [], uv: [], f: [] };
const paste = (cx, cy, w, h, flip, cols = 10) => {
  const o = face.p.length / 3;
  for (let j = 0; j <= cols; j++)
    for (let i = 0; i <= cols; i++) {
      const x = cx + (i / cols - 0.5) * w,
        y = cy + (j / cols - 0.5) * h;
      let a = 0.2,
        b = 0.33;
      for (let k = 0; k < 18; k++) {
        const m = (a + b) / 2;
        if (f(x, y, m) < 0) a = m;
        else b = m;
      }
      const e = 0.003,
        g = [f(x + e, y, a) - f(x - e, y, a), f(x, y + e, a) - f(x, y - e, a), f(x, y, a + e) - f(x, y, a - e)],
        l = hypot(...g);
      face.p.push(x + (g[0] / l) * 0.001, y + (g[1] / l) * 0.001, a + (g[2] / l) * 0.001);
      face.n.push(...g.map((v) => v / l));
      face.uv.push(flip ? 1 - i / cols : i / cols, j / cols);
      if (i < cols && j < cols) {
        const q = o + j * (cols + 1) + i;
        face.f.push(q, q + 1, q + cols + 1, q + cols + 1, q + 1, q + cols + 2);
      }
    }
};
paste(0.0485, 0.378, 0.08, 0.08, false, 12);
paste(-0.0485, 0.378, 0.08, 0.08, true, 12);
paste(0, 0.337, 0.056, 0.048, false, 12);
const m = face.uv.length / 2,
  i16 = (a, k) => Buffer.from(new Int16Array(a.map((v) => Math.round(v * k))).buffer),
  i8 = (a) => Buffer.from(new Int8Array(a.map((v) => Math.round(v * 127)))),
  bin = Buffer.concat([
    Buffer.from(new Uint32Array([n, body.f.length, m, face.f.length]).buffer),
    i16(body.p, 4e4),
    Buffer.from(new Uint16Array(body.f).buffer),
    i16(face.p, 4e4),
    i16(face.uv, 3e4),
    Buffer.from(new Uint16Array(face.f).buffer),
    i8(body.n),
    Buffer.from(new Uint8Array(J)),
    Buffer.from(new Uint8Array(W)),
    Buffer.from(new Uint8Array(Z)),
    i8(face.n),
  ]);
fs.writeFileSync('src/cat/mocha.bin', bin);
console.log((bin.length / 1024).toFixed(0), 'KB');
