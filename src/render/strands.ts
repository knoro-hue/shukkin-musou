/**
 * 毛束と頭皮。素材の髪は100本以上の独立した束でできているが、全部がつむじから出ていて、生え際からは生えていない。
 * ここでは頭の形と生え際を求め、頭皮に沿う所は固定し、生え際から離れた先だけが揺れるようにする
 */
export const isHair = (u: number, v: number) => u > 0.75 && v < 0.5;
/** これより頂点の多いかたまりは、頭を包む土台とみなし、向きを頂点ごとに決める */
const CAP = 320;
export type V3 = [number, number, number];

/** 頭の形。c は中心、r は横・上・前後の半径、eye は目の高さ */
export interface Skull {
  c: V3;
  r: V3;
  eye: number;
}
/** 髪以外の、頭の骨に付いた頂点から測る */
export function skullOf(pos: ArrayLike<number>, uv: ArrayLike<number>, head: V3, eye: V3): Skull {
  const lo = [9, 9, 9],
    hi = [-9, -9, -9];
  for (let i = 0; i < pos.length / 3; i++) {
    const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    if (isHair(uv[i * 2], uv[i * 2 + 1]) || y < eye[1] + 0.02 || Math.abs(x) > 0.14) continue;
    // 耳を含めないよう、横幅は目より上で測る
    [x, y, z].forEach((v, k) => {
      lo[k] = Math.min(lo[k], v);
      hi[k] = Math.max(hi[k], v);
    });
  }
  const top = hi[1] > 0 ? hi[1] : head[1] + 0.2;
  return {
    c: [(lo[0] + hi[0]) / 2, eye[1] + 0.012, (lo[2] + hi[2]) / 2],
    r: [(hi[0] - lo[0]) / 2, top - eye[1] - 0.012, (hi[2] - lo[2]) / 2],
    eye: eye[1],
  };
}
/** 生え際の高さ（目から頭頂までを1とする）。a は正面 0、真後ろ 1 */
export const LINE: [number, number][] = [
  [0, 0.66],
  [0.2, 0.6],
  [0.36, 0.34],
  [0.48, 0.12],
  [0.56, 0.06],
  [0.66, -0.4],
  [0.8, -0.72],
  [1, -0.78],
];
export function hairline(k: Skull, x: number, z: number): number {
  const a = Math.atan2(Math.abs(x - k.c[0]), z - k.c[2]) / Math.PI,
    i = Math.max(
      1,
      LINE.findIndex(([q]) => q >= a),
    ),
    [a0, h0] = LINE[i - 1],
    [a1, h1] = LINE[i],
    f = Math.min(1, Math.max(0, (a - a0) / (a1 - a0)));
  return k.eye + k.r[1] * (h0 + (h1 - h0) * f * f * (3 - 2 * f));
}
/** 頭の中心からの遠さ。1 で頭皮の上 */
export const reach = (k: Skull, x: number, y: number, z: number) =>
  Math.hypot((x - k.c[0]) / k.r[0], (y - k.c[1]) / k.r[1], (z - k.c[2]) / k.r[2]);

/** つながった面を1束とし、頂点の番号の組で返す */
export function bundles(pos: ArrayLike<number>, uv: ArrayLike<number>, index: ArrayLike<number>): number[][] {
  const V = pos.length / 3,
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
  const seen = new Map<string, number>(),
    sets = new Map<number, number[]>();
  for (let i = 0; i < V; i++) {
    if (!hair(i)) continue;
    const k = [0, 1, 2].map((j) => Math.round(pos[i * 3 + j] * 1e4)).join(),
      j = seen.get(k);
    if (j === undefined) seen.set(k, i);
    else join(i, j);
  }
  for (let i = 0; i < V; i++)
    if (hair(i)) {
      const r = root(i),
        s = sets.get(r);
      if (s) s.push(i);
      else sets.set(r, [i]);
    }
  return [...sets.values()];
}

/** 頂点ごとに [揺れる度合い（頭皮に付いた所は0、毛先で1）, 揺れる部分の長さ(m), 束ごとの個体差, 束の向き(0〜1)] を返す */
export function strands(
  pos: ArrayLike<number>,
  uv: ArrayLike<number>,
  index: ArrayLike<number>,
  k: Skull,
  /** 結び目。ここを通る束は、結び目から先だけが揺れる */ tie?: V3,
): Float32Array {
  const out = new Float32Array((pos.length / 3) * 4),
    turn = (x: number, z: number) => (Math.atan2(x - k.c[0], z - k.c[2]) / (Math.PI * 2) + 1) % 1;
  let n = 0;
  for (const s of bundles(pos, uv, index)) {
    // 頭皮から離れた長さ：生え際より下へ垂れた分か、外へ立ち上がった分の、大きい方
    const tied = !!tie && s.some((i) => pos[i * 3 + 2] < tie[2] - 0.03 && pos[i * 3 + 1] < tie[1] - 0.05),
      held =
        !!tie &&
        !tied &&
        s.some((i) => Math.hypot(pos[i * 3] - tie[0], pos[i * 3 + 1] - tie[1], pos[i * 3 + 2] - tie[2]) < 0.02),
      free = (i: number) => {
        const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]],
          out = (reach(k, x, y, z) - 1.22) * k.r[1];
        if (held) return 0;
        if (tied)
          return z < tie![2] - 0.008 ? Math.max(0, Math.hypot(x - tie![0], y - tie![1], z - tie![2]) - 0.02) : 0;
        return Math.max(0, hairline(k, x, z) + 0.012 - y, y > k.eye ? out : 0);
      },
      far = s.map(free),
      len = Math.max(...far),
      tip = s[far.indexOf(len)],
      whole = s.length > CAP,
      seed = (++n * 0.61803) % 1,
      face = turn(pos[tip * 3], pos[tip * 3 + 2]);
    s.forEach((i, j) => {
      out[i * 4] = len > 0.012 ? far[j] / len : 0;
      out[i * 4 + 1] = len;
      out[i * 4 + 2] = whole ? 0.5 : seed;
      out[i * 4 + 3] = whole ? turn(pos[i * 3], pos[i * 3 + 2]) : face;
    });
  }
  return out;
}
