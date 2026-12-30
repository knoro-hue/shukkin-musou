/**
 * 「終焉掌・無明崩壊」の幻影を彫る：node tools/idol/sculpt.mjs
 * 筋肉の形を式で重ね、なめらかに溶け合わせた表面を網目にして src/idol/idol.bin に書く。配布素材は使わない、このゲーム独自の姿。
 * 書き出すのは、体・二の腕・前腕と拳・飛び交う拳（粗い）の4つ。点ごとに、場所・向き・くぼみの深さ・光る所を持つ
 */
import fs from 'node:fs';
import { MeshoptSimplifier as S } from 'meshoptimizer';

const { hypot, sin, cos, min, max, PI } = Math;
/** 傾けた楕円の球 */
const egg = (c, r, [rx, ry, rz] = [0, 0, 0], k = 0.04, glow = 0) => {
  const [a, b, d, e, f, g] = [cos(rx), sin(rx), cos(ry), sin(ry), cos(rz), sin(rz)],
    // 回転の逆（転置）を掛けて、傾きを戻す
    M = [d * f, -d * g, e, a * g + b * f * e, a * f - b * g * e, -b * d, b * g - a * f * e, b * f + a * g * e, a * d];
  return {
    k,
    glow,
    d(x, y, z) {
      x -= c[0];
      y -= c[1];
      z -= c[2];
      const p = (M[0] * x + M[3] * y + M[6] * z) / r[0],
        q = (M[1] * x + M[4] * y + M[7] * z) / r[1],
        s = (M[2] * x + M[5] * y + M[8] * z) / r[2],
        n = hypot(p, q, s),
        m = hypot(p / r[0], q / r[1], s / r[2]);
      return m < 1e-6 ? -min(...r) : (n * (n - 1)) / m;
    },
  };
};
/** 太さの変わる棒 */
const rod = (a, b, ra, rb, k = 0.03, glow = 0) => {
  const v = b.map((q, i) => q - a[i]),
    l = v[0] ** 2 + v[1] ** 2 + v[2] ** 2;
  return {
    k,
    glow,
    d(x, y, z) {
      const t = max(0, min(1, ((x - a[0]) * v[0] + (y - a[1]) * v[1] + (z - a[2]) * v[2]) / l));
      return hypot(x - a[0] - v[0] * t, y - a[1] - v[1] * t, z - a[2] - v[2] * t) - ra - (rb - ra) * t;
    },
  };
};
const cut = (s) => ({ ...s, cut: true });
/** 左右一組。x を折り返して1回で計る */
const twin = (s) => ({ ...s, d: (x, y, z) => s.d(Math.abs(x), y, z) });
const field = (L) => (x, y, z) => {
  let v = 9;
  for (const s of L) {
    const d = s.d(x, y, z),
      k = s.k;
    if (s.cut) {
      const h = max(0, min(1, 0.5 - (0.5 * (v + d)) / k));
      v = v + (-d - v) * h + k * h * (1 - h);
    } else if (d < v + k) {
      const h = max(0, min(1, 0.5 + (0.5 * (v - d)) / k));
      v = v + (d - v) * h - k * h * (1 - h);
    }
  }
  return v;
};

const body = [
  egg([0, 0.68, -0.03], [0.33, 0.37, 0.2]),
  egg([0, 0.22, -0.01], [0.215, 0.36, 0.145], undefined, 0.08),
  egg([0, -0.1, -0.02], [0.235, 0.17, 0.17], undefined, 0.08),
  // 胸。真ん中と下の縁に、深い溝を残す
  twin(egg([0.165, 0.8, 0.13], [0.185, 0.135, 0.095], [0.12, 0.28, -0.16], 0.018)),
  twin(egg([0.3, 0.9, 0.07], [0.15, 0.1, 0.1], [0, 0.4, 0.5], 0.04)),
  // 肩から首へ上る筋
  twin(rod([0.05, 1.24, -0.06], [0.42, 1.03, -0.05], 0.085, 0.075, 0.06)),
  twin(egg([0.49, 0.97, 0], [0.16, 0.17, 0.165], undefined, 0.03)),
  // 背から脇へ絞る広い筋、脇腹、あばらの上の筋
  twin(egg([0.29, 0.6, -0.08], [0.115, 0.34, 0.135], [0, 0, -0.32], 0.035)),
  twin(egg([0.19, 0.14, 0.03], [0.07, 0.19, 0.11], [0, 0, 0.12], 0.02)),
  ...[0, 1, 2, 3].map((i) =>
    twin(egg([0.285 - i * 0.022, 0.6 - i * 0.075, 0.1 + i * 0.006], [0.05, 0.026, 0.075], [0.3, 0.5, -0.45], 0.014)),
  ),
  // 腹。四段に割れる
  ...[0, 1, 2, 3].map((i) =>
    twin(
      egg(
        [0.062 - i * 0.002, 0.5 - i * 0.128, 0.135 - i * 0.008],
        [0.058, i === 3 ? 0.1 : 0.06, 0.042],
        [0, 0.12, 0.08],
        0.012,
      ),
    ),
  ),
  // 首と、胸へ下りる筋、鎖骨
  rod([0, 1.05, -0.03], [0, 1.36, 0.0], 0.115, 0.1, 0.05),
  twin(rod([0.1, 1.36, -0.02], [0.03, 1.08, 0.1], 0.03, 0.022, 0.018)),
  twin(rod([0.05, 1.06, 0.11], [0.4, 1.07, 0.05], 0.022, 0.026, 0.02)),
  // 背骨の溝と肩甲骨
  twin(egg([0.17, 0.84, -0.17], [0.13, 0.17, 0.07], [0, 0, 0.35], 0.02)),
  twin(rod([0.06, 0.0, -0.13], [0.07, 0.62, -0.17], 0.06, 0.05, 0.02)),
  // 尻と腿
  twin(egg([0.115, -0.17, -0.1], [0.135, 0.15, 0.125], undefined, 0.02)),
  twin(rod([0.13, -0.16, 0.0], [0.2, -0.8, 0.05], 0.15, 0.105, 0.04)),
  twin(egg([0.1, -0.52, 0.09], [0.075, 0.22, 0.08], [0, 0, 0.1], 0.02)),
  twin(egg([0.24, -0.45, 0.06], [0.07, 0.26, 0.1], [0, 0, 0.1], 0.02)),
  // 頭。口の無い、面のように滑らかな顔。眉から頬へ二枚の板が重なり、その間だけが燃える
  egg([0, 1.55, -0.01], [0.145, 0.175, 0.175], undefined, 0.05),
  egg([0, 1.42, 0.07], [0.092, 0.115, 0.095], undefined, 0.05),
  rod([0, 1.335, 0.13], [0, 1.4, 0.15], 0.034, 0.045, 0.03),
  twin(rod([0.012, 1.525, 0.182], [0.135, 1.6, 0.1], 0.026, 0.03, 0.012)),
  twin(rod([0.03, 1.4, 0.165], [0.128, 1.5, 0.095], 0.03, 0.032, 0.014)),
  rod([0, 1.7, 0.1], [0, 1.4, 0.178], 0.016, 0.02, 0.012),
  cut(twin(rod([0.034, 1.497, 0.19], [0.112, 1.535, 0.142], 0.012, 0.006, 0.006))),
  twin(rod([0.036, 1.496, 0.168], [0.106, 1.532, 0.126], 0.012, 0.008, 0.002, 1)),
  // 胸の真ん中の核
  egg([0, 0.93, 0.155], [0.032, 0.05, 0.03], undefined, 0.004, 1),
];
/** 炎のたてがみ。額から後ろへ、うねって逆立つ */
const mane = [];
for (let r = 0; r < 4; r++)
  for (let i = -3; i <= 3; i++) {
    if (r === 3 && Math.abs(i) > 2) continue;
    const a = i * 0.36,
      q = 0.35 + r * 0.55,
      x = sin(a) * 0.13,
      y = 1.56 + cos(a) * 0.12 * cos(q * 0.6) + 0.03,
      z = 0.11 - r * 0.085,
      L = 0.3 + 0.1 * cos(i * 2.1 + r) + (r === 1 || r === 2 ? 0.12 : 0),
      ox = sin(a) * 0.75 + 0.12 * sin(i * 5 + r * 3),
      oy = cos(a) * (1 - r * 0.25),
      oz = -0.55 - r * 0.25,
      n = hypot(ox, oy, oz),
      p = [0, 0.4, 0.75, 1].map((t) => [
        x + ((ox * t) / n) * L,
        y + ((oy * t) / n) * L + 0.09 * t * t,
        z + ((oz * t) / n) * L + 0.05 * sin(t * PI) * (i % 2 ? 1 : -1) * 0.5,
      ]);
    for (let k = 0; k < 3; k++)
      mane.push(rod(p[k], p[k + 1], 0.045 * (1 - k * 0.32), 0.045 * (1 - (k + 1) * 0.32), 0.02, 0.35));
  }
/** 背に負う、砕けた光の輪 */
const halo = [];
for (const [from, to, r] of [
  [0.35, 1.25, 0.62],
  [1.42, 2.2, 0.66],
  [2.36, 2.8, 0.61],
  [-0.35, 0.18, 0.65],
  [2.95, 3.5, 0.65],
])
  for (let k = 0; k < 8; k++) {
    const at = (q) => {
        const a = from + ((to - from) * q) / 8;
        return [cos(a) * r, 1.28 + sin(a) * r, -0.3];
      },
      w = (q) => 0.012 + 0.022 * sin((PI * q) / 8);
    halo.push(rod(at(k), at(k + 1), w(k), w(k + 1), 0.008, 0.7));
  }
const upper = [
  rod([0, 0, 0], [0, 0, 0.58], 0.085, 0.068),
  egg([0.02, 0.025, 0.03], [0.155, 0.16, 0.2], undefined, 0.03),
  egg([-0.005, 0.07, 0.33], [0.088, 0.082, 0.165], [0.08, 0, 0], 0.012),
  egg([0.0, -0.075, 0.3], [0.09, 0.082, 0.21], undefined, 0.012),
  egg([0.072, 0.0, 0.4], [0.045, 0.06, 0.13], undefined, 0.014),
  egg([0, 0, 0.57], [0.075, 0.075, 0.08]),
];
const G = 1.2,
  h = (x, y, z) => [x * G, y * G, 0.52 + z * G];
const fore = [
  rod([0, 0, 0], [0, 0, 0.52], 0.075, 0.052),
  egg([0.045, 0.035, 0.16], [0.072, 0.078, 0.19], [0, -0.12, 0], 0.012),
  egg([-0.045, 0.015, 0.17], [0.07, 0.08, 0.19], [0, 0.12, 0], 0.012),
  egg([0, -0.05, 0.17], [0.075, 0.06, 0.2], undefined, 0.014),
  // 手の甲と、四本の指、親指
  egg(h(0, 0.0, 0.05), [0.078 * G, 0.052 * G, 0.075 * G], undefined, 0.03),
  ...[-0.066, -0.022, 0.022, 0.066].flatMap((x, i) => {
    const d = [0, 0.008, 0.005, -0.006][i];
    return [
      rod(h(x * 0.85, 0.026, 0.05), h(x, 0.03, 0.115 + d), 0.024 * G, 0.027 * G, 0.01),
      rod(h(x, 0.026, 0.12 + d), h(x, -0.034, 0.125 + d), 0.025 * G, 0.024 * G, 0.006),
      rod(h(x, -0.04, 0.12 + d), h(x, -0.05, 0.06), 0.023 * G, 0.02 * G, 0.006),
    ];
  }),
  rod(h(-0.075, -0.015, 0.03), h(-0.072, -0.058, 0.1), 0.027 * G, 0.026 * G, 0.012),
  rod(h(-0.072, -0.06, 0.1), h(-0.006, -0.078, 0.112), 0.025 * G, 0.022 * G, 0.006),
];

await S.ready;
/** 表面を網目にする。面が通るます目ごとに点を1つ置き、隣どうしをつなぐ */
function carve(L, lo, hi, step, want) {
  const f = field(L),
    n = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / step) + 1),
    id = (i, j, k) => i + n[0] * (j + n[1] * k),
    v = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++)
    for (let j = 0; j < n[1]; j++)
      for (let i = 0; i < n[0]; i++) v[id(i, j, k)] = f(lo[0] + i * step, lo[1] + j * step, lo[2] + k * step);
  const at = new Int32Array(v.length).fill(-1),
    P = [],
    F = [],
    E = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let k = 0; k < n[2] - 1; k++)
    for (let j = 0; j < n[1] - 1; j++)
      for (let i = 0; i < n[0] - 1; i++) {
        const c = (q) => v[id(i + (q & 1), j + ((q >> 1) & 1), k + ((q >> 2) & 1))],
          s = [0, 0, 0];
        let m = 0;
        for (const [a, b] of E) {
          const p = c(a),
            q = c(b);
          if (p < 0 === q < 0) continue;
          const t = p / (p - q);
          for (let e = 0; e < 3; e++) s[e] += ((a >> e) & 1) + (((b >> e) & 1) - ((a >> e) & 1)) * t;
          m++;
        }
        if (!m) continue;
        at[id(i, j, k)] = P.length / 3;
        P.push(lo[0] + (i + s[0] / m) * step, lo[1] + (j + s[1] / m) * step, lo[2] + (k + s[2] / m) * step);
      }
  for (let k = 1; k < n[2] - 1; k++)
    for (let j = 1; j < n[1] - 1; j++)
      for (let i = 1; i < n[0] - 1; i++) {
        const a = v[id(i, j, k)] < 0;
        for (const [d, u, w] of [
          [
            [1, 0, 0],
            [0, 1, 0],
            [0, 0, 1],
          ],
          [
            [0, 1, 0],
            [0, 0, 1],
            [1, 0, 0],
          ],
          [
            [0, 0, 1],
            [1, 0, 0],
            [0, 1, 0],
          ],
        ]) {
          if (a === v[id(i + d[0], j + d[1], k + d[2])] < 0) continue;
          const q = [
            at[id(i, j, k)],
            at[id(i - u[0], j - u[1], k - u[2])],
            at[id(i - u[0] - w[0], j - u[1] - w[1], k - u[2] - w[2])],
            at[id(i - w[0], j - w[1], k - w[2])],
          ];
          if (q.includes(-1)) continue;
          if (a) F.push(q[0], q[1], q[2], q[0], q[2], q[3]);
          else F.push(q[0], q[2], q[1], q[0], q[3], q[2]);
        }
      }
  const [idx] = S.simplify(new Uint32Array(F), new Float32Array(P), 3, want * 3, 0.06, []),
    used = [...new Set(idx)],
    to = new Map(used.map((q, i) => [q, i])),
    out = { p: [], n: [], c: [], g: [], f: Array.from(idx, (q) => to.get(q)) };
  for (const q of used) {
    const [x, y, z] = P.slice(q * 3, q * 3 + 3),
      e = 0.004,
      g = [f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)],
      l = hypot(...g) || 1,
      N = g.map((b) => b / l);
    out.p.push(x, y, z);
    out.n.push(...N);
    // くぼみ：面から少し離れた所で、どれだけ別の面が近いか
    let c = 0;
    for (const [d, w] of [
      [0.02, 0.5],
      [0.05, 0.3],
      [0.1, 0.2],
    ])
      c += w * max(0, 1 - f(x + N[0] * d, y + N[1] * d, z + N[2] * d) / d);
    out.c.push(min(1, c * 1.6));
    // 光る所は、いちばん近い部品が決める
    let best = 9,
      glow = 0;
    for (const s of L) {
      if (s.cut) continue;
      const d = s.d(x, y, z);
      if (d < best) [best, glow] = [d, s.glow];
    }
    out.g.push(glow);
  }
  console.log(P.length / 3, '点 →', used.length, '点', idx.length / 3, '三角');
  return out;
}
const join = (...L) =>
  L.reduce((a, b) => {
    const o = a.p.length / 3;
    return {
      p: [...a.p, ...b.p],
      n: [...a.n, ...b.n],
      c: [...a.c, ...b.c],
      g: [...a.g, ...b.g],
      f: [...a.f, ...b.f.map((q) => q + o)],
    };
  });
const all = [
    join(
      carve(body, [-0.72, -0.86, -0.36], [0.72, 1.8, 0.34], 0.0115, 5200),
      carve(mane, [-0.62, 1.35, -0.72], [0.62, 2.3, 0.24], 0.012, 1300),
      carve(halo, [-0.76, 0.98, -0.36], [0.76, 2.02, -0.24], 0.011, 420),
    ),
    carve(upper, [-0.2, -0.2, -0.22], [0.22, 0.24, 0.7], 0.008, 800),
    carve(fore, [-0.18, -0.18, -0.12], [0.18, 0.18, 0.76], 0.0062, 1400),
    // 飛び交う拳は、粗い形で足りる
    carve(fore, [-0.18, -0.18, -0.12], [0.18, 0.18, 0.76], 0.0062, 560),
  ],
  bin = [];
for (const m of all) {
  const n = m.c.length;
  bin.push(
    Buffer.from(new Uint32Array([n, m.f.length]).buffer),
    Buffer.from(new Int16Array(m.p.map((v) => Math.round(v * 1.2e4))).buffer),
    Buffer.from(new Uint16Array(m.f).buffer),
    Buffer.from(new Int8Array(m.n.map((v) => Math.round(v * 127))).buffer),
    Buffer.from(new Uint8Array(m.c.map((v) => Math.round(v * 255)))),
    Buffer.from(new Uint8Array(m.g.map((v) => Math.round(v * 255)))),
  );
  const size = bin.reduce((a, b) => a + b.length, 0);
  bin.push(Buffer.alloc((4 - (size % 4)) % 4));
}
fs.writeFileSync('src/idol/idol.bin', Buffer.concat(bin));
console.log((fs.statSync('src/idol/idol.bin').size / 1024).toFixed(0), 'KB');
