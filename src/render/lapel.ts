import { smooth, Trimmer, type Sewer, type Size, type Surface, type V3 } from './blouson';
import type { Raw } from './hair';

/**
 * 仕立ての上着の襟。身頃とは別の布として、首の後ろで立ち、外へ折れて、胸に浮いて重なる形に作る。
 * 布には厚みがあり、断面は「身頃の裏 → 折り山 → 表 → 縁 → 裏」とひと続きになる
 */
export interface LapelCut {
  /** ボタンの高さの割合 */ stance: number;
  /** 下襟の幅（m） */ wide: number;
  /** 剣先か */ peak: boolean;
}
/** 一式ごとの襟（tools/people/cast.py の stance・lapel・collar と同じ値） */
export const LAPEL: Partial<Record<string, LapelCut>> = {
  suit: { stance: 0.2, wide: 0.044, peak: false },
  three: { stance: 0.1, wide: 0.056, peak: true },
  blazer: { stance: 0.3, wide: 0.04, peak: false },
  tweed: { stance: 0.28, wide: 0.046, peak: false },
  double: { stance: 0.12, wide: 0.066, peak: true },
  coat: { stance: 0.2, wide: 0.066, peak: false },
};
/** 首の付け根から、V の上端まで・ボタンまで（m） */
const TOP = 0.012;
export const dropOf = (cut: string, stance: number) => (cut === 'f' ? 0.357 : 0.38) * (1 - stance) + TOP;
/** 型紙に描いた下襟の外の縁。t は V の下で 0、上で 1。幅に対する割合で返す */
const KNOTS = {
  notch: [
    [0, 0],
    [0.407, 0.8],
    [0.71, 1],
    [0.74, 1.05],
    [0.755, 0.52],
    [0.79, 0.86],
    [1, 0.7],
  ],
  peak: [
    [0, 0],
    [0.407, 0.72],
    [0.71, 0.98],
    [0.74, 1.32],
    [0.755, 0.6],
    [0.79, 0.84],
    [1, 0.7],
  ],
};
/** 型紙の上での、真ん中から外の縁までの幅（m） */
export const outline = ({ wide, peak }: LapelCut, t: number) => {
  const K = peak ? KNOTS.peak : KNOTS.notch,
    i = Math.max(
      1,
      K.findIndex((n) => n[0] >= t),
    ),
    [a, b] = [K[i - 1], K[i]];
  return 0.058 * t ** 0.9 + wide * (a[1] + ((b[1] - a[1]) * (t - a[0])) / (b[0] - a[0]));
};
const lerp = (a: number, b: number, k: number) => a + (b - a) * k,
  mix = (a: V3, b: V3, k: number) => a.map((v, i) => lerp(v, b[i], k)) as V3;

/** 前の開きの縁。高さごとに、正面の布がいちばん真ん中へ寄る所を、左右の平均で測る */
function opening(r: Raw, low: number, high: number, nz: number, plan: (y: number) => number) {
  const G = 0.004,
    n = Math.ceil((high - low) / G) + 1,
    at = [1, -1].map(() => new Float32Array(n).fill(9)),
    P = r.pos;
  for (let q = 0; q < r.index.length; q += 3) {
    const T = [0, 1, 2].map((k) => r.index[q + k] * 3);
    if (T.some((i) => P[i + 2] < nz + 0.015)) continue;
    for (let k = 0; k < 3; k++) {
      const [a, b] = [T[k], T[(k + 1) % 3]],
        [y0, y1] = [P[a + 1], P[b + 1]];
      for (
        let j = Math.max(0, Math.ceil((Math.min(y0, y1) - low) / G));
        j < n && low + j * G <= Math.max(y0, y1);
        j++
      ) {
        const x = y0 === y1 ? P[a] : lerp(P[a], P[b], (low + j * G - y0) / (y1 - y0)),
          L = at[x > 0 ? 0 : 1];
        L[j] = Math.min(L[j], Math.abs(x));
      }
    }
  }
  const raw = Array.from({ length: n }, (_, j) => {
      const p = plan(low + j * G),
        v = (at[0][j] + at[1][j]) / 2;
      // 測れない所と、しわで大きく外れた所は、型紙の値に頼る
      return v > 1 ? p : Math.max(p - 0.012, Math.min(p + 0.012, v));
    }),
    soft = (L: number[]) =>
      L.map(
        (_, j) => [-4, -3, -2, -1, 0, 1, 2, 3, 4].reduce((s, k) => s + L[Math.max(0, Math.min(n - 1, j + k))], 0) / 9,
      ),
    even = soft(soft(raw));
  return (y: number) => {
    const f = Math.max(0, Math.min(n - 1.001, (y - low) / G)),
      i = Math.floor(f);
    return lerp(even[i], even[i + 1], f - i);
  };
}

/** s は上着の表、ring は首のまわりの輪（シャツの襟を付けたのと同じ物） */
export function lapels(
  out: Sewer,
  cloth: Raw,
  s: Surface,
  cut: string,
  base: string,
  spec: LapelCut,
  { ny, nz }: Size,
  ring: (a: number, more?: number) => V3,
) {
  const t = new Trimmer(out, s),
    zr = nz + 0.012,
    span = dropOf(cut, spec.stance),
    yB = ny + TOP - span,
    /** V の割合から高さへ */ high = (k: number) => yB + span * k,
    edge = opening(cloth, yB - 0.01, ny + 0.012, nz, (y) => 0.058 * Math.max(0, (y - yB) / span) ** 0.9),
    /** 貼り絵の倍率。1m が貼り絵のどれだけか */ k = base === 'coat' ? (cut === 'f' ? 0.3386 : 0.322) : 0.405,
    /** 背中の、縫い目の無い所から布地を借りる。x は横、y は縦（m） */
    plain = (x: number, y: number): [number, number] => [0.328 + (0.012 + Math.abs(x)) * k, (0.2 + y) * k],
    /** 型紙の襟の内側から、柄とつやを借りる。描いてある縁の線にはかからない */
    drawn = (m: number, q: number, v: number): [number, number] => {
      const g = 0.03 + 0.66 * q,
        a = 0.058 * g ** 0.9 + 0.004,
        b = Math.max(a, outline(spec, g) - 0.007);
      return [0.109375 + m * lerp(a, b, v) * k, 0.048 * k + span * (1 - g) * k];
    },
    THICK = 0.0034,
    on = (x: number, y: number, lift: number): V3 => s.snap([x, y, s.at(x, y) + lift], lift),
    /** 切れ込みの線の、折り山の側の高さ */ gorge = high(0.79),
    tipAt = high(spec.peak ? 0.815 : 0.735),
    tipOut = outline(spec, 0.74) + 0.004,
    /** 下襟の外の縁 */
    rim = (q: number): [number, number] => {
      const g = q * 0.74,
        x = outline(spec, g) + 0.006 * smooth(0, 0.25, q);
      // 先の方だけ、剣先へ向けて持ち上げる
      const e = smooth(0.86, 1, q);
      return [lerp(x, tipOut + 0.002, e), lerp(high(g), tipAt, e)];
    };
  /** 断面をたどる。fold は折り山、far は外の縁、tuck は身頃の裏の端。w は 0〜1 */
  const STEPS = 16,
    path = (w: number): ['in' | 'top' | 'under', number] => {
      const i = Math.round(w * STEPS);
      // 裏の端 → 折り山 → 表 9 段 → 縁 → 裏 3 段
      if (i === 0) return ['in', 0];
      if (i <= 11) return ['top', (i - 1) / 10];
      return ['under', 1 - (i - 12) / 4];
    };

  for (const m of [1, -1]) {
    // --- 下襟 ---
    const leaf = (w: number, q: number): V3 => {
      const [side, v] = path(w),
        y0 = lerp(yB, gorge, q),
        x0 = Math.max(0.0005, edge(y0)),
        [x1, y1] = rim(q),
        grow = smooth(0, 0.22, q);
      if (side === 'in') return [m * (x0 + 0.004), y0, s.at(m * (x0 + 0.004), y0) - 0.006];
      const x = lerp(x0 - 0.002 * grow, x1, v),
        y = lerp(y0, y1, v),
        // 折り山は丸くふくらみ、真ん中で少し沈んで、縁はまた浮く
        roll = 0.0125 * Math.exp(-((v / 0.3) ** 2)),
        lift = 0.0035 + grow * (roll + 0.0045 + 0.0025 * v * v) - (side === 'under' ? THICK * (0.4 + 0.6 * grow) : 0);
      const p = on(m * x, y, Math.max(0.0012, lift));
      // 縁の角を丸める
      if (side === 'under' && v === 1) p[0] -= m * 0.0007;
      return p;
    };
    t.sheet(
      STEPS,
      34,
      (_p, u, v) => drawn(m, 1 - v, path(m > 0 ? u : 1 - u)[1]),
      (u, v) => leaf(m > 0 ? u : 1 - u, 1 - v),
      undefined,
      true,
    );
  }

  // --- 上襟。左の切れ込みから、首の後ろを回って、右の切れ込みまで ---
  const HALF = 22,
    /** 首に沿って立つ、折り山の線。f は切れ込みで 0、真後ろで 1 */
    crest = (f: number): V3 => {
      const a = lerp(0.62, Math.PI, smooth(0.16, 1, f) * 0.35 + 0.65 * Math.max(0, (f - 0.16) / 0.84)),
        o = ring(a, 0.0225),
        up = lerp(0.006, 0.0125, smooth(0.3, 1, f)),
        back: V3 = [o[0], o[1] + up, o[2]],
        y = lerp(gorge, ny - 0.004, f / 0.3),
        x = edge(Math.min(y, ny)) - 0.002,
        front: V3 = [x, y, s.at(x, y) + 0.0165];
      return mix(front, back, smooth(0.14, 0.42, f));
    },
    hem = (f: number): V3 => {
      const a = lerp(0.62, Math.PI, smooth(0.16, 1, f) * 0.35 + 0.65 * Math.max(0, (f - 0.16) / 0.84)),
        o = ring(a, lerp(0.05, 0.03, smooth(0.5, 1, f))),
        back: V3 = [o[0], o[1] - lerp(0.016, 0.03, smooth(0.45, 1, f)), o[2]],
        g = lerp(0.79, 1, f / 0.3),
        y = high(Math.min(1, g)) - 0.002,
        x = 0.058 * Math.min(1, g) ** 0.9 + spec.wide * lerp(0.9, 0.72, Math.min(1, f / 0.3)) + 0.004,
        front: V3 = [x, y, s.at(x, y)];
      return mix(front, back, smooth(0.16, 0.46, f));
    },
    wrap = (w: number, f: number): V3 => {
      const [side, v] = path(w),
        c = crest(f),
        e = hem(f);
      if (side === 'in') {
        // 首の側の台。シャツの襟の外を、下へ降りる
        const x = Math.hypot(c[0], c[2] - zr) || 1,
          k = smooth(0.14, 0.42, f);
        return [
          c[0] * (1 - (0.0035 / x) * k) + 0.004 * (1 - k),
          c[1] - 0.036 * k,
          zr + (c[2] - zr) * (1 - (0.0035 / x) * k) - 0.018 * (1 - k),
        ];
      }
      const p = mix(c, e, v),
        bulge = Math.sin(Math.min(1, v * 1.15) * Math.PI) * 0.006,
        l = Math.hypot(p[0], p[2] - zr) || 1;
      p[0] += (p[0] / l) * bulge;
      p[2] += ((p[2] - zr) / l) * bulge;
      p[1] += bulge * 0.7;
      const lift = 0.0078 + 0.006 * Math.exp(-((v / 0.3) ** 2)) - (side === 'under' ? THICK : 0);
      const q = s.snap(p, lift);
      if (side === 'top') return q;
      // 裏は、表から厚みの分だけ内へ
      const d = Math.hypot(q[0], q[2] - zr) || 1;
      return [q[0] - (q[0] / d) * THICK * 0.35, q[1] - THICK * 0.5, q[2] - ((q[2] - zr) / d) * THICK * 0.35];
    };
  // 首の横は布の面が急に曲がるので、襟に沿う向きにならして、しわを消す
  let net = Array.from({ length: HALF + 1 }, (_, i) =>
    Array.from({ length: STEPS + 1 }, (_, j) => wrap(j / STEPS, i / HALF)),
  );
  for (let n = 0; n < 5; n++)
    net = net.map((row, i) =>
      row.map((p, j) => {
        if (!i) return p;
        const a = net[i - 1][j],
          b = i < HALF ? net[i + 1][j] : ([-a[0], a[1], a[2]] as V3);
        return p.map((v, c) => v * 0.5 + (a[c] + b[c]) * 0.25) as V3;
      }),
    );
  t.sheet(
    HALF * 2,
    STEPS,
    ([x, , z]) => plain(Math.atan2(Math.abs(x), -(z - zr)) * 0.075, 0),
    // 表から見て、右が u の増える側になるよう、右の切れ込みから首の後ろを回る
    (u, v) => {
      const d = u * 2 - 1,
        p = net[Math.round((1 - Math.abs(d)) * HALF)][Math.round(v * STEPS)];
      return [d > 0 ? -p[0] : p[0], p[1], p[2]];
    },
    undefined,
    true,
  );
}

/** シャツの型紙の倍率と、真ん中・上端の場所（tools/people/tailor.py の shirt） */
const LINEN = { k: 520 / 2048, x: 240 / 2048, y: 0.875, top: 0.075 };
const shirtUv = (x: number, y: number, ny: number): [number, number] => [
  LINEN.x + x * LINEN.k,
  LINEN.y + (ny + LINEN.top - y) * LINEN.k,
];
/** シャツのしわ。[上の端, 曲がり, 下の端（横, 首の付け根からの深さ）, 太さ, 深さ]。左右で違う形にする */
type Fold = [V2, V2, V2, number, number];
type V2 = [number, number];
const FOLDS: Fold[] = [
  // 襟の先から、ボタンへ向けて引かれるしわ
  [[0.046, 0.088], [0.03, 0.125], [0.012, 0.145], 0.01, 1],
  [[0.041, 0.13], [0.028, 0.165], [0.011, 0.178], 0.009, 0.8],
  [[-0.05, 0.095], [-0.034, 0.12], [-0.012, 0.14], 0.009, 0.9],
  [[-0.04, 0.118], [-0.031, 0.16], [-0.012, 0.192], 0.011, 1],
  // 上着の合わせへ、縦に落ちるたるみ
  [[0.031, 0.165], [0.022, 0.2], [0.014, 0.245], 0.008, 0.9],
  [[-0.03, 0.175], [-0.024, 0.21], [-0.013, 0.25], 0.008, 0.9],
];
const bow = ([a, b, c]: Fold, t: number): V2 =>
  [0, 1].map((i) => (1 - t) ** 2 * a[i] + 2 * t * (1 - t) * b[i] + t * t * c[i]) as V2;
/** しわの盛り上がり（m） */
const crease = (x: number, d: number) => {
  let h = 0;
  for (const f of FOLDS) {
    let best = 9,
      at = 0;
    for (let i = 0; i <= 10; i++) {
      const [px, py] = bow(f, i / 10),
        q = Math.hypot(x - px, d - py);
      if (q < best) [best, at] = [q, i / 10];
    }
    h += f[4] * 0.0032 * Math.sin(Math.PI * (0.1 + 0.8 * at)) * Math.exp(-((best / (f[3] * 0.62)) ** 2));
  }
  return h;
};
/** 上着の V から見えるシャツの深さ。中にベストを着る一式では、その上まで */
const shown = (cut: string, base: string, { stance }: LapelCut) =>
  dropOf(cut, base === 'three' ? 0.42 : stance) - TOP - (base === 'three' ? 0.022 : 0.004);

/** シャツの前。しわのある身頃に、前立ての帯とボタンを別の布で重ねる */
export function shirtFront(
  out: Sewer,
  s: Surface,
  cut: string,
  base: string,
  spec: LapelCut,
  { ny }: Size,
  neck: number,
) {
  const t = new Trimmer(out, s),
    span = dropOf(cut, spec.stance),
    end = shown(cut, base, spec),
    from = 0.088,
    half = (d: number) => 0.058 * Math.max(0, 1 - (d + TOP) / span) ** 0.9 + 0.007,
    lay = (x: number, d: number) =>
      s.at(x, ny - d) +
      0.0016 +
      crease(x, d) * smooth(half(d), half(d) - 0.014, Math.abs(x)) * smooth(from, from + 0.02, d);
  t.sheet(
    26,
    44,
    (p) => shirtUv(p[0], p[1], ny),
    (u, v) => {
      const d = lerp(from, end, v),
        x = (u * 2 - 1) * half(d);
      return [x, ny - d, lay(x, d)];
    },
  );
  // 前立て。左右の縁を折り返した、厚みのある帯
  const W = 0.0125,
    top = ny - neck,
    X = [-1.02, -1, -0.8, 0, 0.8, 1, 1.02],
    Z = [-0.002, 0.0026, 0.0034, 0.0036, 0.0034, 0.0026, -0.002],
    band = (i: number, d: number): V3 => {
      const w = Math.min(W, Math.max(0.002, half(d) - 0.004)),
        // ボタンの間で、わずかにたわむ
        sag = 0.0009 * Math.sin(((d - 0.05) / 0.052) * Math.PI * 2);
      return [X[i] * w, ny - d, s.at(0, ny - d) * 0.5 + s.at(X[i] * w, ny - d) * 0.5 + 0.0016 + Z[i] + sag];
    };
  t.sheet(
    6,
    40,
    (p) => shirtUv(p[0], p[1], ny),
    (u, v) => band(Math.round(u * 6), lerp(ny - top + 0.004, end, v)),
  );
  for (const m of [1, -1])
    t.sheet(1, 40, 'stitch', (u, v) => {
      const d = lerp(ny - top + 0.006, end, v),
        p = band(m > 0 ? 4 : 2, d);
      return [p[0] + (u - 0.5) * 0.001, p[1], p[2] + 0.0005];
    });
  // ボタン。厚みのある丸い形に、糸の跡
  for (let d = neck + 0.014; d < end - 0.006; d += 0.052) {
    const o = band(3, d),
      r = 0.0056;
    for (const [dye, k, lift] of [
      ['stitch', 1.25, 0.0003],
      ['shirt', 1, 0.0022],
    ] as const)
      t.sheet(14, 3, dye, (u, v) => {
        const a = -u * Math.PI * 2,
          q = r * k * [0.0, 0.72, 0.95, 1][Math.round(v * 3)],
          z = [0.75, 1, 0.8, 0][Math.round(v * 3)] * lift;
        return [o[0] + Math.cos(a) * q, o[1] + Math.sin(a) * q, o[2] + 0.0003 + z];
      });
    for (const m of [1, -1])
      t.sheet(1, 1, 'stitch', (u, v) => [
        o[0] + m * 0.0014 + (u - 0.5) * 0.0011,
        o[1] + (0.5 - v) * 0.0022,
        o[2] + 0.0028,
      ]);
  }
}

/** シャツの貼り絵に影を描く。描いてあった前立てとボタンは消し、襟と上着の落とす影・しわの影を重ねる */
export function shadeShirt(g: CanvasRenderingContext2D, cut: string, spec: LapelCut) {
  const S = g.canvas.width,
    K = LINEN.k * S,
    span = dropOf(cut, spec.stance),
    pt = (x: number, d: number): [number, number] => [
      (LINEN.x + x * LINEN.k) * S,
      (LINEN.y + (LINEN.top + d) * LINEN.k) * S,
    ],
    // 縞の4本分ずらした所から、無地の布を借りる
    step = Math.round(0.044 * K),
    [x0, y0] = pt(-0.016, 0),
    w = Math.ceil(0.032 * K);
  g.drawImage(g.canvas, x0 + step, y0, w, S - y0, x0, y0, w, S - y0);
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.beginPath();
  g.rect(0, LINEN.y * S, 0.234 * S, (1 - LINEN.y) * S);
  g.clip();
  const fill = (c: string, blur: number, P: V2[]) => {
    // iPhone はぼかしの命令に対応していない。縁に薄い線を重ねて、やわらげる
    g.fillStyle = g.strokeStyle = c;
    g.lineWidth = blur * K * 2;
    g.beginPath();
    P.forEach((p, i) => (i ? g.lineTo(...pt(...p)) : g.moveTo(...pt(...p))));
    g.closePath();
    g.fill();
    g.globalAlpha = 0.4;
    g.stroke();
    g.globalAlpha = 1;
  };
  for (const m of [1, -1]) {
    // 上着の襟が落とす影。上ほど広い
    const edge = Array.from({ length: 24 }, (_, i): V2 => {
      const d = lerp(0.05, span - TOP, i / 23);
      return [m * 0.058 * Math.max(0, 1 - (d + TOP) / span) ** 0.9, d];
    });
    fill('#b9bfd8', 0.0012, [
      ...edge.map(([x, d]): V2 => [x + m * 0.03, d]),
      ...edge.map(([x, d], i): V2 => [x - m * lerp(m > 0 ? 0.011 : 0.006, 0.002, i / 23), d]).reverse(),
    ]);
    // シャツの襟の先が落とす影
    fill('#aab1cf', 0.001, [
      [m * 0.006, 0.04],
      [m * 0.03, 0.101],
      [m * 0.042, 0.098],
      [m * 0.06, 0.135],
      [m * 0.08, 0.15],
      [m * 0.08, 0.02],
    ]);
  }
  // 前立ての段の影
  fill('#c3c8dc', 0.0008, [
    [-0.0125, 0.05],
    [-0.0165, 0.05],
    [-0.0155, 0.34],
    [-0.0125, 0.34],
  ]);
  // しわの影。片側だけを、筋を引くように細く始めて細く終える
  for (const f of FOLDS) {
    const P = Array.from({ length: 17 }, (_, i) => bow(f, i / 16)),
      wide = (i: number) => f[3] * 0.62 * Math.sin((i / 16) * Math.PI) ** 0.8;
    fill('#bcc2da', 0.0005, [
      ...P.map(([x, d]): V2 => [x, d + 0.0015]),
      ...P.map(([x, d], i): V2 => [x + Math.sign(x) * wide(i) * 0.5, d + wide(i)]).reverse(),
    ]);
  }
  g.restore();
}
