import type { HairCut } from '../config/hairs';
import { blank, type Bits } from './hair';
import { hairline, type Skull, type V3 } from './strands';

/**
 * 髪型を、大きな毛束の層として1本ずつ形づくる。
 * 束は頭の表面を伝って流れ、毛先だけが離れる。根元は太く、先は鋭い
 */
interface Lock {
  /** 生える所。a は正面 0・右 +（rad）、f は生え際 0〜頭頂 1 */ a: number;
  f: number;
  /** a と f の代わりに、生える所を向きで決める */ at?: V3;
  /** 流れからの向きのずれ（rad） */ turn?: number;
  len: number;
  wide: number;
  /** 頭皮からの高さ（m）：根元、中ほどのふくらみ、毛先の離れ */ base: number;
  vol: number;
  tip: number;
  /** 進むにつれて横へ曲がる量（rad） */ curl?: number;
  /** 毛先をこれより下げない（目の高さから、m） */ floor?: number;
}
interface Style {
  locks: Lock[];
  /** 頭の表面の点 e（頭の中心から見た向き）での、髪の流れ */
  flow: (e: V3) => V3;
}
const P = Math.PI,
  mix = (a: number, b: number, k: number) => a + (b - a) * k,
  unit = (v: V3): V3 => {
    const l = Math.hypot(...v) || 1;
    return [v[0] / l, v[1] / l, v[2] / l];
  },
  cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  soft = (a: number, b: number, v: number) => {
    const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
  },
  flat = (g: V3, n: V3) => unit(g.map((v, i) => v - n[i] * dot(g, n)) as V3),
  spin = (v: V3, n: V3, w: number): V3 => {
    const c = cross(n, v);
    return v.map((x, i) => x * Math.cos(w) + c[i] * Math.sin(w)) as V3;
  },
  /** 並びに決まった変化を付ける。大・小・中のくり返し */
  beat = (i: number, v: number[]) => v[((i % v.length) + v.length) % v.length];

const dirAt = (k: Skull, a: number, f: number): V3 => {
  const low = Math.asin(
      Math.max(-0.85, Math.min(0.95, (hairline(k, k.c[0] + Math.sin(a), k.c[2] + Math.cos(a)) - k.c[1]) / k.r[1])),
    ),
    e = mix(low, P / 2, f);
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
};
/** 頭の中心から e の向き、頭皮から h の高さの点。首より下は、真下へ下りる筒とみなす */
const onHead = (k: Skull, e: V3, h: number) => {
  const n = unit(e.map((v, i) => v / k.r[i]) as V3);
  return { p: e.map((v, i) => k.c[i] + v * k.r[i] + n[i] * h) as V3, n };
};

/** 束の道筋：頭の表面を流れに沿って進む */
function trail(k: Skull, L: Lock, flow: Style['flow'], len: number, SEG: number) {
  let e = L.at ?? dirAt(k, L.a, L.f),
    { n } = onHead(k, e, 0),
    s = e.map((v, i) => k.c[i] + v * k.r[i]) as V3,
    dir = spin(flat(flow(e), n), n, L.turn ?? 0);
  const pts: V3[] = [],
    ups: V3[] = [],
    step = len / SEG;
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG,
      h = L.base * soft(-0.1, 0.42, t) + L.vol * Math.sin(Math.min(1, t * 1.15) * P) + L.tip * t ** 2.2;
    pts.push(s.map((v, j) => v + n[j] * h) as V3);
    ups.push(n);
    s = s.map((v, j) => v + dir[j] * step) as V3;
    e = s.map((v, j) => (v - k.c[j]) / k.r[j]) as V3;
    if (e[1] < -0.12) {
      // 耳より下は、頭の形ではなく真下へ垂れる
      const r = Math.hypot(e[0], e[2]),
        q = r + (Math.max(r, 0.55) - r) * 0.3;
      e = [(e[0] / r) * q, e[1], (e[2] / r) * q];
      n = unit([e[0] / k.r[0], 0, e[2] / k.r[2]]);
    } else {
      e = unit(e);
      n = unit(e.map((v, j) => v / k.r[j]) as V3);
    }
    s = e.map((v, j) => k.c[j] + v * k.r[j]) as V3;
    const go = flat(flow(e), n);
    dir = spin(flat(dir.map((v, j) => v * 0.78 + go[j] * 0.22) as V3, n), n, (L.curl ?? 0) / SEG);
  }
  return { pts, ups };
}

const SEG = 12,
  /** 下地の頂点数 */
  CAP = 41 * 9,
  /** 断面：横・高さ。外側は丸い山、内側はほぼ平ら */
  RING: [number, number][] = [
    [-1, 0],
    [-0.66, 0.5],
    [0, 0.74],
    [0.66, 0.5],
    [1, 0],
    [0, -0.1],
  ];
/** 1束の断面を張って形にする */
function grow(
  add: Bits,
  face: number[],
  first: number,
  bone: number,
  k: Skull,
  L: Lock,
  flow: Style['flow'],
  col: number,
  line: number,
) {
  let len = L.len,
    { pts, ups } = trail(k, L, flow, len, SEG);
  if (L.floor !== undefined)
    for (let i = 0; i < 24 && pts[SEG][1] < k.eye + L.floor; i++)
      ({ pts, ups } = trail(k, L, flow, (len *= 0.95), SEG));
  const R = RING.length,
    round = (k.r[0] + k.r[2]) / 2;
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG,
      go = unit(pts[Math.min(SEG, i + 1)].map((x, j) => x - pts[Math.max(0, i - 1)][j]) as V3),
      up = flat(ups[i], go),
      side = cross(go, up),
      w = L.wide * mix(0.74, 1, soft(0, 0.28, t)) * (1 - Math.max(0, (t - 0.3) / 0.7) ** 1.7) + 0.0002,
      head = unit(pts[i].map((x, j) => (x - k.c[j]) / k.r[j] ** 2) as V3);
    RING.forEach(([x, y], j) => {
      const m = unit(side.map((s, q) => s * x * 0.85 + up[q] * (y < 0 ? -1 : y + 0.35)) as V3),
        // 幅の広い束は、頭の丸みに沿って両端を下げる
        drop = ((x * w) ** 2 / (2 * round)) * 1.1;
      add.pos.push(...pts[i].map((c, q) => c + side[q] * x * w + up[q] * (y * w * 0.5 - drop)));
      add.nor.push(...unit(m.map((c, q) => c * 0.5 + head[q] * (y < 0 ? 0 : 0.6)) as V3));
      add.uv.push(0.76 + 0.076 * (col + (y < 0 ? 0.06 : 0.06 + 0.88 * ((x + 1) / 2))), 0.012 + 0.476 * t);
      add.sk.push(bone, 0, 0, 0);
      add.wt.push(1, 0, 0, 0);
      add.out.push(...m.map((c) => c * line * mix(0.2, 0.5, soft(0.2, 0.8, t))));
      add.blink.push(0, 0, 0);
      add.talk.push(0, 0, 0);
      if (i < SEG) {
        const v = first + i * R + j,
          b = first + i * R + ((j + 1) % R);
        face.push(v, b, v + R, b, b + R, v + R);
      }
    });
  }
  return first + (SEG + 1) * R;
}
/** 毛束のすき間から見える、頭にぴったり沿った下地 */
function cap(add: Bits, face: number[], first: number, bone: number, k: Skull) {
  const A = 40,
    E = 8;
  for (let j = 0; j <= E; j++)
    for (let i = 0; i <= A; i++) {
      const f = j / E,
        { p, n } = onHead(k, dirAt(k, (i / A) * P * 2, f), 0.001 + 0.007 * soft(0, 0.3, f));
      add.pos.push(...p);
      add.nor.push(...n);
      add.uv.push(0.76 + 0.076 * 0.03, 0.02 + 0.06 * f);
      add.sk.push(bone, 0, 0, 0);
      add.wt.push(1, 0, 0, 0);
      for (const o of ['out', 'blink', 'talk']) add[o].push(0, 0, 0);
      if (j < E && i < A) {
        const q = first + j * (A + 1) + i;
        face.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1);
      }
    }
  return first + (A + 1) * (E + 1);
}

/** 左右の並び。-1〜1 を n 本に分ける */
const spread = (n: number) => Array.from({ length: n }, (_, i) => (n === 1 ? 0 : (i / (n - 1)) * 2 - 1)),
  /** つむじ。頭頂の少し後ろ */
  WHORL: V3 = unit([0.12, 0.93, -0.36]),
  /** 逆立てる髪は、前寄りで前髪と後ろへ分かれる */
  CREST: V3 = unit([0.06, 0.93, 0.3]),
  /** つむじから外へ流れ、下へ行くほど真下へ落ちる */
  from =
    (o: V3) =>
    (e: V3): V3 => {
      const out = flat(e.map((v, i) => v - o[i]) as V3, unit(e)),
        w = soft(0.35, -0.1, e[1]);
      return [out[0], out[1] - w * 1.2, out[2]];
    };

/** つむじ o のまわりから全周へ下りる、いちばん上の層。q は 0=正面・±1=真後ろ、r は真後ろらしさ */
const crown = (o: V3, n: number, make: (q: number, i: number, r: number) => Omit<Lock, 'a' | 'f' | 'at'>): Lock[] => {
    const side = flat([1, 0, 0], o),
      ahead = cross(side, o);
    return Array.from({ length: n }, (_, i) => {
      const w = ((i + 0.5) / n) * P * 2 - P,
        far = beat(i, [0.07, 0.15, 0.11]);
      return {
        a: 0,
        f: 0,
        at: unit(o.map((v, j) => v + (ahead[j] * Math.cos(w) + side[j] * Math.sin(w)) * far) as V3),
        ...make(w / P, i, soft(0.3, 0.62, Math.abs(w / P))),
      };
    });
  },
  /** 横1列。mid を中心に左右 half まで n 本。len・wide・tip・turn は列なら順にくり返す */
  row = (
    n: number,
    mid: number,
    half: number,
    f: number,
    o: { len: number[]; wide: number[]; tip: number[]; turn?: number[]; base: number; vol: number },
    more?: (x: number, i: number) => Partial<Lock>,
  ): Lock[] =>
    spread(n).map((x, i) => ({
      a: mid + x * half,
      f,
      len: beat(i, o.len),
      wide: beat(i, o.wide),
      tip: beat(i, o.tip),
      turn: beat(i, o.turn ?? [0]),
      base: o.base,
      vol: o.vol,
      ...more?.(x, i),
    })),
  /** 左右の同じ場所に置く */
  pair = (o: Lock): Lock[] => [-1, 1].map((s) => ({ ...o, a: s * o.a, turn: s * (o.turn ?? 0) }));

const STYLE: Record<Exclude<HairCut, 'pony'>, () => Style> = {
  /** 毛先を立ててはねさせた、動きの大きい短髪 */
  wild: () => ({
    flow: from(CREST),
    locks: [
      ...row(9, P, 1.4, 0.1, {
        len: [0.062, 0.052, 0.058],
        wide: [0.025],
        tip: [0.004, 0.001],
        base: 0.004,
        vol: 0.002,
      }),
      ...row(7, P, 1.2, 0.36, {
        len: [0.112, 0.096],
        wide: [0.029, 0.026],
        tip: [0.022, 0.012],
        turn: [0.14, -0.16],
        base: 0.01,
        vol: 0.008,
      }),
      ...row(8, P, 1.35, 0.54, {
        len: [0.108, 0.094],
        wide: [0.031, 0.028],
        tip: [0.032, 0.018, 0.026],
        turn: [-0.14, 0.12, 0.02],
        base: 0.012,
        vol: 0.007,
      }),
      ...row(8, P, 1.35, 0.72, {
        len: [0.124, 0.102, 0.13],
        wide: [0.032, 0.028],
        tip: [0.044, 0.026, 0.036],
        turn: [0.16, -0.18, 0.05],
        base: 0.016,
        vol: 0.012,
      }),
      ...pair({ a: 1.28, f: 0.1, turn: 0.45, len: 0.062, wide: 0.023, base: 0.004, vol: 0.003, tip: 0.004 }),
      ...pair({ a: 1.72, f: 0.12, turn: 0.35, len: 0.068, wide: 0.024, base: 0.005, vol: 0.003, tip: 0.01 }),
      ...pair({ a: 1.25, f: 0.4, turn: 0.3, len: 0.092, wide: 0.027, base: 0.012, vol: 0.008, tip: 0.024 }),
      ...pair({ a: 1.65, f: 0.42, turn: 0.25, len: 0.1, wide: 0.027, base: 0.013, vol: 0.009, tip: 0.036 }),
      ...row(
        8,
        0.05,
        1.05,
        0.3,
        { len: [0.1, 0.084, 0.094], wide: [0.026, 0.0225], tip: [0.004], base: 0.011, vol: 0.012 },
        (x, i) => ({
          turn: x * 0.2 + beat(i, [0.1, -0.12]),
          curl: x * 0.35,
          floor: Math.abs(x) > 0.75 ? -0.02 : beat(i, [0.006, 0.02, 0.012]),
        }),
      ),
      ...crown(CREST, 15, (q, i, rear) => ({
        turn: beat(i, [0.14, -0.16, 0.04]) + (q < 0.05 ? -0.16 : 0.2) * (1 - rear),
        len: mix(0.125, 0.135, rear) * beat(i, [1.06, 0.88, 1]),
        wide: beat(i, [0.029, 0.023, 0.026]) * mix(1, 1.25, rear),
        base: mix(0.023, 0.019, rear),
        vol: mix(0.018, 0.01, rear),
        tip: mix(0.014, 0.046, rear) * beat(i, [1.1, 0.7, 0.95]),
        floor: rear < 0.5 ? beat(i, [0.01, 0.028, 0.02]) : undefined,
      })),
      // 輪郭に出る、短く太い毛先
      ...row(5, P, 1.25, 0.82, {
        len: [0.086, 0.074],
        wide: [0.025, 0.021],
        tip: [0.056, 0.044, 0.05],
        turn: [0.2, -0.24],
        base: 0.016,
        vol: 0.01,
      }),
      ...pair({ a: 0.95, f: 0.62, turn: 0.35, len: 0.086, wide: 0.023, base: 0.02, vol: 0.012, tip: 0.04 }),
    ],
  }),
  /** 上は軽く、襟足を長く流す */
  wolf: () => ({
    flow: from(WHORL),
    locks: [
      ...row(8, P, 1.0, 0.05, {
        len: [0.13, 0.112, 0.122],
        wide: [0.025, 0.021],
        tip: [0.022, 0.012],
        turn: [0.06, -0.06],
        base: 0.003,
        vol: 0,
      }),
      ...row(8, P, 1.2, 0.26, {
        len: [0.145, 0.125, 0.138],
        wide: [0.026, 0.023],
        tip: [0.026, 0.014],
        turn: [-0.08, 0.08],
        base: 0.008,
        vol: 0.004,
      }),
      ...row(7, P, 1.3, 0.5, {
        len: [0.112, 0.095],
        wide: [0.028, 0.024],
        tip: [0.024, 0.014],
        turn: [0.1, -0.08],
        base: 0.013,
        vol: 0.008,
      }),
      ...pair({ a: 1.14, f: 0.1, turn: 0.05, len: 0.1, wide: 0.02, base: 0.005, vol: 0.005, tip: 0.001 }),
      ...pair({ a: 1.5, f: 0.12, turn: 0.15, len: 0.092, wide: 0.023, base: 0.006, vol: 0.006, tip: 0.012 }),
      ...pair({ a: 1.86, f: 0.12, turn: 0.15, len: 0.12, wide: 0.024, base: 0.007, vol: 0.006, tip: 0.018 }),
      ...pair({ a: 1.32, f: 0.42, turn: 0.12, len: 0.118, wide: 0.026, base: 0.013, vol: 0.008, tip: 0.012 }),
      ...pair({ a: 1.74, f: 0.44, turn: 0.12, len: 0.122, wide: 0.026, base: 0.014, vol: 0.008, tip: 0.02 }),
      ...row(
        8,
        -0.04,
        1.05,
        0.32,
        { len: [0.106, 0.092, 0.1], wide: [0.0255, 0.022], tip: [0.003], base: 0.01, vol: 0.01 },
        (x, i) => ({
          turn: x * 0.2 + beat(i, [0.06, -0.08]),
          curl: x * 0.3,
          floor: Math.abs(x) > 0.75 ? -0.04 : beat(i, [0.002, 0.014, 0.008]),
        }),
      ),
      ...row(
        8,
        0,
        1.1,
        0.6,
        { len: [0.135, 0.118, 0.126], wide: [0.028, 0.0245], tip: [0.004], base: 0.016, vol: 0.011 },
        (x, i) => ({
          turn: x * 0.16 + beat(i, [-0.08, 0.1]),
          curl: x * 0.2,
          floor: Math.abs(x) > 0.7 ? -0.03 : beat(i, [0.024, 0.004, 0.034]),
        }),
      ),
      ...crown(WHORL, 14, (_, i, rear) => ({
        turn: beat(i, [0.1, -0.12, 0.03]),
        len: mix(0.17, 0.13, rear) * beat(i, [1.04, 0.9, 1]),
        wide: beat(i, [0.029, 0.024, 0.027]),
        base: 0.02,
        vol: 0.012,
        tip: mix(0.006, 0.03, rear) * beat(i, [1.15, 0.7]),
        floor: rear < 0.5 ? beat(i, [0.01, 0.026, 0.018]) : undefined,
      })),
    ],
  }),
  /** 額を出し、全体を後ろへ流す */
  back: () => ({
    flow: (e) => {
      const d = soft(0.2, -0.75, e[2]);
      return [e[0] * 0.15, -0.2 * Math.abs(e[0]) - d * 1.6, -1 + d * 0.75];
    },
    locks: [
      ...row(9, P, 1.4, 0.1, { len: [0.062, 0.052, 0.058], wide: [0.025], tip: [0.002, 0], base: 0.003, vol: 0.002 }),
      ...row(7, P, 1.1, 0.38, {
        len: [0.092, 0.08],
        wide: [0.027, 0.024],
        tip: [0.014, 0.008],
        turn: [0.06, -0.06],
        base: 0.007,
        vol: 0.005,
      }),
      ...row(7, P, 1.2, 0.62, {
        len: [0.1, 0.088],
        wide: [0.028, 0.025],
        tip: [0.016, 0.009],
        turn: [-0.05, 0.07],
        base: 0.011,
        vol: 0.005,
      }),
      ...[1.1, 1.42, 1.78].flatMap((a, i) => [
        ...pair({ a, f: 0.05, len: 0.1, wide: 0.0235, base: 0.004, vol: 0.004, tip: 0.006 + 0.004 * i }),
        ...pair({ a: a + 0.12, f: 0.32, len: 0.108, wide: 0.0245, base: 0.009, vol: 0.005, tip: 0.008 + 0.004 * i }),
      ]),
      ...row(7, P, 1.5, 0.88, {
        len: [0.11, 0.096, 0.104],
        wide: [0.028, 0.025],
        tip: [0.018, 0.01],
        turn: [0.05, -0.05],
        base: 0.014,
        vol: 0.006,
      }),
      ...row(7, 0, 1.25, 0.72, {
        len: [0.135, 0.12],
        wide: [0.026, 0.023],
        tip: [0.022, 0.013],
        turn: [0.06, -0.05],
        base: 0.017,
        vol: 0.008,
      }),
      ...row(8, 0, 1.0, 0.38, {
        len: [0.145, 0.13, 0.138],
        wide: [0.0245, 0.021],
        tip: [0.02, 0.012],
        turn: [-0.05, 0.06, 0],
        base: 0.015,
        vol: 0.012,
      }),
      ...row(
        9,
        0,
        0.92,
        0.04,
        {
          len: [0.155, 0.138, 0.148],
          wide: [0.0225, 0.019],
          tip: [0.014, 0.008],
          turn: [0.07, -0.05, 0.02],
          base: 0.008,
          vol: 0.022,
        },
        (x) => ({
          vol: 0.022 * (1 - 0.5 * x * x),
        }),
      ),
    ],
  }),
  /** 自然に下ろした、軽い動きの短髪 */
  loose: () => ({
    flow: from(WHORL),
    locks: [
      ...row(9, P, 1.4, 0.1, { len: [0.062, 0.052, 0.058], wide: [0.025], tip: [0.002, 0], base: 0.003, vol: 0.002 }),
      ...row(7, P, 1.2, 0.36, {
        len: [0.094, 0.08],
        wide: [0.028, 0.024],
        tip: [0.014, 0.007],
        turn: [0.1, -0.1],
        base: 0.009,
        vol: 0.006,
      }),
      ...row(8, P, 1.3, 0.56, {
        len: [0.112, 0.098, 0.106],
        wide: [0.028, 0.025],
        tip: [0.017, 0.01],
        turn: [-0.1, 0.12],
        base: 0.014,
        vol: 0.008,
      }),
      ...pair({ a: 1.22, f: 0.12, turn: 0.16, len: 0.07, wide: 0.0225, base: 0.005, vol: 0.004, tip: 0.002 }),
      ...pair({ a: 1.62, f: 0.12, turn: 0.18, len: 0.07, wide: 0.0235, base: 0.006, vol: 0.004, tip: 0.007 }),
      ...pair({ a: 1.32, f: 0.42, turn: 0.14, len: 0.102, wide: 0.026, base: 0.012, vol: 0.007, tip: 0.008 }),
      ...pair({ a: 1.74, f: 0.44, turn: 0.14, len: 0.1, wide: 0.026, base: 0.013, vol: 0.007, tip: 0.013 }),
      ...row(
        8,
        0,
        1.05,
        0.32,
        { len: [0.102, 0.088, 0.096], wide: [0.0255, 0.022], tip: [0.003], base: 0.01, vol: 0.009 },
        (x, i) => ({
          turn: -0.18 + x * 0.12 + beat(i, [0.08, -0.08]),
          curl: -0.15,
          floor: Math.abs(x) > 0.75 ? -0.022 : beat(i, [0.004, 0.017, 0.01]),
        }),
      ),
      ...row(
        8,
        0,
        1.1,
        0.6,
        { len: [0.135, 0.118, 0.126], wide: [0.028, 0.0245], tip: [0.004], base: 0.015, vol: 0.009 },
        (x, i) => ({
          turn: -0.15 + x * 0.16 + beat(i, [-0.08, 0.1]),
          curl: x * 0.2,
          floor: Math.abs(x) > 0.7 ? -0.03 : beat(i, [0.024, 0.004, 0.034]),
        }),
      ),
      ...crown(WHORL, 14, (_, i, rear) => ({
        turn: beat(i, [0.12, -0.12, 0.03]) - 0.12,
        len: mix(0.165, 0.128, rear) * beat(i, [1.04, 0.9, 1]),
        wide: beat(i, [0.029, 0.024, 0.027]),
        base: 0.019,
        vol: 0.009,
        tip: mix(0.004, 0.019, rear) * beat(i, [1.2, 0.7]),
        floor: rear < 0.5 ? beat(i, [0.012, 0.028, 0.02]) : undefined,
      })),
    ],
  }),
};

/** 揺れ（aHair）。根元からの長さに応じて、先ほどよく動く。立てた髪なので、動きは控えめ */
export function swing(pos: ArrayLike<number>, uv: ArrayLike<number>, k: Skull): Float32Array {
  const V = pos.length / 3,
    N = (SEG + 1) * RING.length,
    out = new Float32Array(V * 4);
  let i = 0;
  while (i < V && !(uv[i * 2] > 0.75 && uv[i * 2 + 1] < 0.5)) i++;
  // 先頭は下地。束はそのあとに、同じ頂点数で並ぶ
  for (let v = i + CAP; v + N <= V; v += N) {
    const tip = (v + N - RING.length) * 3,
      len = Math.hypot(pos[tip] - pos[v * 3], pos[tip + 1] - pos[v * 3 + 1], pos[tip + 2] - pos[v * 3 + 2]) * 0.5,
      face = (Math.atan2(pos[tip] - k.c[0], pos[tip + 2] - k.c[2]) / (P * 2) + 1) % 1,
      // 添えた束は、太い束と同じ動きにして離れないようにする
      seed = (Math.floor((v - i - CAP) / N / 2) * 0.61803) % 1;
    for (let j = 0; j < N; j++) out.set([(Math.floor(j / RING.length) / SEG) ** 1.8, len, seed, face], (v + j) * 4);
  }
  return out;
}

export function sculpt(cut: Exclude<HairCut, 'pony'>, k: Skull, bone: number, first: number) {
  const add = blank(),
    face: number[] = [],
    { locks, flow } = STYLE[cut]();
  let v = cap(add, face, first, bone, k);
  locks.forEach((l, i) => {
    v = grow(add, face, v, bone, k, l, flow, (i * 2) % 3, 1);
    // 太い束の脇に細い束を添え、毛先を細かく分ける
    const s = i % 2 ? 1 : -1,
      thin = beat(i, [0.36, 0.5, 0.28]);
    const twig: Lock = {
      ...l,
      a: l.a + (s * l.wide * 0.62) / 0.1,
      at: l.at && unit([l.at[0] + s * 0.05 * l.at[2], l.at[1], l.at[2] - s * 0.05 * l.at[0]]),
      turn: (l.turn ?? 0) + s * beat(i, [0.13, 0.07, 0.18]),
      len: l.len * beat(i, [0.9, 1.04, 0.8]),
      wide: l.wide * thin,
      base: l.base + 0.0045,
      tip: l.tip * 1.15 + 0.003,
      floor: l.floor === undefined ? undefined : l.floor + beat(i, [0.006, -0.006, 0.012]),
    };
    v = grow(add, face, v, bone, k, twig, flow, (i * 2 + 1) % 3, 0.7);
  });
  return { add, face };
}
