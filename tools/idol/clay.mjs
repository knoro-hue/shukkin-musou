/** 式で形を重ねて彫る道具。部品はなめらかに溶け合う（k がその幅） */
import { MeshoptSimplifier as S } from 'meshoptimizer';

const { hypot, sin, cos, min, max, PI } = Math;
/** 傾けた楕円の球 */
export const egg = (c, r, [rx, ry, rz] = [0, 0, 0], k = 0.04, glow = 0) => {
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
export const rod = (a, b, ra, rb, k = 0.03, glow = 0) => {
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
export const cut = (s) => ({ ...s, cut: true });
/** 左右一組。x を折り返して1回で計る */
export const twin = (s) => ({ ...s, d: (x, y, z) => s.d(Math.abs(x), y, z) });
export const field = (L) => (x, y, z) => {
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

await S.ready;
/** 表面を網目にする。面が通るます目ごとに点を1つ置き、隣どうしをつなぐ */
export function carve(L, lo, hi, step, want) {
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
