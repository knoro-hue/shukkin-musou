/**
 * 毛束ごとの揺れの材料。素材の髪は、頭のてっぺんから生えた100本以上の独立した束でできている。
 * つながった面を1束とみなし、頂点ごとに [根元からの割合, 束の長さ(m), 束ごとの個体差, 束の向き(0〜1)] を返す
 */
export const isHair = (u: number, v: number) => u > 0.75 && v < 0.5;
/** これより頂点の多いかたまりは、頭を包む土台とみなし、向きを頂点ごとに決める */
const CAP = 320;

export function strands(pos: ArrayLike<number>, uv: ArrayLike<number>, index: ArrayLike<number>): Float32Array {
  const V = pos.length / 3,
    out = new Float32Array(V * 4),
    up = new Int32Array(V).map((_, i) => i),
    root = (i: number) => {
      while (up[i] !== i) i = up[i] = up[up[i]];
      return i;
    },
    join = (a: number, b: number) => {
      up[root(a)] = root(b);
    },
    hair = (i: number) => isHair(uv[i * 2], uv[i * 2 + 1]);
  for (let i = 0; i < index.length; i += 3) {
    if (!hair(index[i])) continue;
    join(index[i], index[i + 1]);
    join(index[i], index[i + 2]);
  }
  // 貼り絵の継ぎ目で分かれた頂点を、同じ束に戻す。揺らしたときに割れない
  const seen = new Map<string, number>();
  for (let i = 0; i < V; i++) {
    if (!hair(i)) continue;
    const k = [0, 1, 2].map((j) => Math.round(pos[i * 3 + j] * 1e4)).join();
    const j = seen.get(k);
    if (j === undefined) seen.set(k, i);
    else join(i, j);
  }
  const sets = new Map<number, number[]>();
  for (let i = 0; i < V; i++)
    if (hair(i)) {
      const r = root(i),
        s = sets.get(r);
      if (s) s.push(i);
      else sets.set(r, [i]);
    }
  const turn = (x: number, z: number) => (Math.atan2(x, z) / (Math.PI * 2) + 1) % 1;
  let n = 0;
  for (const s of sets.values()) {
    const top = s.reduce((a, b) => (pos[b * 3 + 1] > pos[a * 3 + 1] ? b : a)),
      far = (i: number) =>
        Math.hypot(pos[i * 3] - pos[top * 3], pos[i * 3 + 1] - pos[top * 3 + 1], pos[i * 3 + 2] - pos[top * 3 + 2]),
      len = Math.max(1e-3, ...s.map(far)),
      tip = s.reduce((a, b) => (far(b) > far(a) ? b : a)),
      seed = (++n * 0.61803) % 1,
      face = turn(pos[tip * 3], pos[tip * 3 + 2]);
    for (const i of s) {
      const whole = s.length > CAP;
      out[i * 4] = far(i) / len;
      out[i * 4 + 1] = len;
      out[i * 4 + 2] = whole ? 0.5 : seed;
      out[i * 4 + 3] = whole ? turn(pos[i * 3], pos[i * 3 + 2]) : face;
    }
  }
  return out;
}
