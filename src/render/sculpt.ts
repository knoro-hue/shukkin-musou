import * as THREE from 'three';
import type { HairCut } from '../config/hairs';
import { blank, type Bits } from './hair';
import { hairline, type Skull, type V3 } from './strands';

/**
 * 髪型を作る。頭を包む丸い土台をかぶせ、その上に前髪・横髪・後ろ髪の3つに分けて房を並べる。
 * 房は CatmullRomCurve3 の道筋に平たい断面を張ったもの。つむじから頭の丸みに沿い、重さで下へ落ちる
 */
interface Lock {
  /** 生え始め。つむじ 0 〜 通り道 1 */ from: number;
  /** 頭の丸みに沿って通る所と、毛先。[向き(正面0・右+), 高さ] 高さは目の少し上が 0、頭頂 1、あごの下 -1 */
  via: [number, number];
  tip: [number, number];
  /** 頭皮からの高さ（m）：通り道、毛先 */ lift: [number, number];
  /** 房の幅の半分（m） */ wide: number;
}
const P = Math.PI,
  mix = (a: number, b: number, k: number) => a + (b - a) * k,
  soft = (a: number, b: number, v: number) => {
    const k = Math.min(1, Math.max(0, (v - a) / (b - a)));
    return k * k * (3 - 2 * k);
  },
  /** 大・小・中のくり返し。乱数は使わない */
  beat = (i: number, v: number[]) => v[i % v.length],
  vec = (v: V3) => new THREE.Vector3(...v);

/** 向き a・高さ q・頭皮から h の点。目より下は、あごと首の細さに合わせてすぼめる */
function place(k: Skull, a: number, q: number, h: number) {
  const e = (Math.max(0, Math.min(1, q)) * P) / 2,
    rear = soft(0.2, -0.8, Math.cos(a)),
    s = q < 0 ? 1 - mix(0.1, 0.3, rear) * Math.min(1.2, -q) ** 1.5 : Math.cos(e),
    d: V3 = [Math.sin(a) * s, q < 0 ? q : Math.sin(e), Math.cos(a) * s],
    n = new THREE.Vector3(d[0] / k.r[0], q < 0 ? 0 : d[1] / k.r[1], d[2] / k.r[2]).normalize();
  return new THREE.Vector3(...(d.map((v, i) => k.c[i] + v * k.r[i]) as V3)).addScaledVector(n, h);
}
/** 頭皮の外向き */
const outward = (k: Skull, p: THREE.Vector3) =>
  new THREE.Vector3(
    (p.x - k.c[0]) / k.r[0] ** 2,
    Math.max(0, p.y - k.c[1]) / k.r[1] ** 2,
    (p.z - k.c[2]) / k.r[2] ** 2,
  ).normalize();
/** つむじ。頭頂の少し後ろ */
const WHORL = vec([0.1, 0.94, -0.32]).normalize(),
  AXIS = vec([0, 1, 0]);

/** 房の道筋。通り道までは頭の丸みを伝い、そこから毛先へ落ちる */
function course(k: Skull, L: Lock) {
  const [a, q] = L.via,
    e = (q * P) / 2,
    goal = vec([Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)]),
    axis = new THREE.Vector3().crossVectors(WHORL, goal);
  if (axis.lengthSq() < 1e-6) axis.copy(AXIS);
  const far = WHORL.angleTo(goal),
    over = (t: number, h: number) => {
      const d = WHORL.clone().applyAxisAngle(axis.normalize(), far * t),
        p = new THREE.Vector3(...([d.x, d.y, d.z].map((v, i) => k.c[i] + v * k.r[i]) as V3));
      return p.addScaledVector(outward(k, p), h);
    },
    [h, end] = L.lift,
    [ta, tq] = L.tip;
  return new THREE.CatmullRomCurve3(
    [
      over(L.from, h * 0.45),
      over(mix(L.from, 1, 0.36), h * 0.95),
      over(mix(L.from, 1, 0.7), h * 1.08),
      over(1, h),
      place(k, mix(a, ta, 0.5), mix(q, tq, 0.52), mix(h, end, 0.3)),
      place(k, ta, tq, end),
    ],
    false,
    'centripetal',
  );
}

const SEG = 16,
  SIDES = 8,
  AROUND = 48,
  ROWS = 12,
  /** 土台の頂点数と、1房の頂点数 */
  CAP = (AROUND + 1) * (ROWS + 1),
  EACH = (SEG + 1) * SIDES,
  /** 断面。平たいレンズ形で、外側だけゆるく盛り上がる */
  RING = Array.from({ length: SIDES }, (_, j) => {
    const w = (j / SIDES) * P * 2,
      y = Math.sin(w);
    return [-Math.cos(w), y > 0 ? y * 0.42 : y * 0.12] as const;
  });
/** 根元は太く平たく、中ほどでいちばん広く、毛先へなめらかに細る */
const taper = (t: number) => mix(0.72, 1, soft(0, 0.4, t)) * (1 - Math.max(0, (t - 0.36) / 0.64) ** 1.9) + 0.004;

interface Part {
  pos: number[];
  uv: number[];
  index: number[];
}
/** 1房の形。col は貼り絵の列 */
export function strand(k: Skull, path: THREE.Curve<THREE.Vector3>, wide: number, col: number): Part {
  const out: Part = { pos: [], uv: [], index: [] },
    p = new THREE.Vector3(),
    go = new THREE.Vector3(),
    side = new THREE.Vector3(),
    up = new THREE.Vector3();
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG,
      w = wide * taper(t);
    path.getPoint(t, p);
    path.getTangent(t, go);
    up.copy(outward(k, p));
    up.addScaledVector(go, -up.dot(go)).normalize();
    side.crossVectors(go, up);
    RING.forEach(([x, y], j) => {
      // 幅の分だけ、両端を頭の丸みに沿わせて下げる
      const drop = (x * w) ** 2 / (k.r[0] + k.r[2]);
      const q = p
        .clone()
        .addScaledVector(side, x * w)
        .addScaledVector(up, y * w - drop);
      out.pos.push(q.x, q.y, q.z);
      out.uv.push(0.76 + 0.076 * (col + 0.06 + 0.44 * (x + 1)), 0.012 + 0.476 * t);
      if (i < SEG) {
        const v = i * SIDES + j,
          b = i * SIDES + ((j + 1) % SIDES);
        out.index.push(v, b, v + SIDES, b, b + SIDES, v + SIDES);
      }
    });
  }
  return out;
}
/** 頭をすき間なく包む、丸い土台。縁は生え際に沿い、なめらかに頭皮へ消える */
export function helmet(k: Skull): Part {
  const out: Part = { pos: [], uv: [], index: [] },
    A = AROUND + 1;
  for (let j = 0; j <= ROWS; j++)
    for (let i = 0; i <= AROUND; i++) {
      const a = (i / AROUND) * P * 2 - P,
        y = (hairline(k, k.c[0] + Math.sin(a), k.c[2] + Math.cos(a)) - k.c[1]) / k.r[1],
        low = (y < 0 ? y : (Math.asin(Math.min(0.95, y)) * 2) / P) + 0.02,
        f = j / ROWS,
        p = place(k, a, mix(low, 1, f), 0.001 + 0.0125 * soft(0, 0.32, f));
      out.pos.push(p.x, p.y, p.z);
      out.uv.push(0.76 + 0.076 * 0.5, 0.05 + 0.1 * f);
      if (j < ROWS && i < AROUND) {
        const q = j * A + i;
        out.index.push(q, q + 1, q + A, q + 1, q + A + 1, q + A);
      }
    }
  return out;
}

/** 左右の並び。-1〜1 を n 本に分ける */
const line = <T>(n: number, make: (x: number, i: number) => T): T[] =>
    Array.from({ length: n }, (_, i) => make((i / (n - 1)) * 2 - 1, i)),
  both = (L: Lock): Lock[] =>
    [-1, 1].map((s) => ({ ...L, via: [s * L.via[0], L.via[1]], tip: [s * L.tip[0], L.tip[1]] }));

/** 髪型ごとの違い。並べ方の決まりは全部同じ */
interface Shape {
  /** 前髪：房の数、分け目(-1〜1)、横への流れ、毛先の高さ */
  bang: { n: number; part: number; sweep: number; tip: number[] };
  /** 横髪：毛先の高さ */
  side: number;
  /** 後ろ髪：襟足と、その上の段の毛先の高さ、はね(m)、ふくらみ(m) */
  nape: number;
  layer: number;
  flick: number;
  puff: number;
}
const SHAPE: Record<'wild' | 'wolf' | 'loose', Shape> = {
  loose: {
    bang: { n: 7, part: 0.3, sweep: 0.08, tip: [0.02, 0.08, -0.01] },
    side: -0.42,
    nape: -0.95,
    layer: -0.42,
    flick: 0.016,
    puff: 0.019,
  },
  wild: {
    bang: { n: 6, part: 0.1, sweep: 0.3, tip: [0.02, 0.14, -0.05] },
    side: -0.26,
    nape: -0.98,
    layer: -0.24,
    flick: 0.044,
    puff: 0.03,
  },
  wolf: {
    bang: { n: 7, part: -0.1, sweep: 0.14, tip: [-0.04, 0.05, 0.0] },
    side: -0.78,
    nape: -1.75,
    layer: -0.62,
    flick: 0.026,
    puff: 0.021,
  },
};

/** 後ろ髪。襟足・中段・上段の順に重ね、毛先だけ少し外へはねさせる */
const rear = (s: Shape): Lock[] => [
  ...line(7, (x, i) => ({
    from: 0.4,
    via: [P + x * 1.25, 0.02] as [number, number],
    tip: [P + x * 1.05, s.nape + beat(i, [0, 0.12, 0.05]) + 0.12 * x * x] as [number, number],
    lift: [0.013, s.flick * 0.85] as [number, number],
    wide: 0.0305,
  })),
  ...line(7, (x, i) => ({
    from: 0.16,
    via: [P + x * 1.42 + 0.1, 0.16] as [number, number],
    tip: [P + x * 1.36 + 0.1, s.layer + beat(i, [-0.08, 0.08, 0])] as [number, number],
    lift: [s.puff, s.flick * beat(i, [1.05, 0.8]) + 0.008] as [number, number],
    wide: beat(i, [0.031, 0.027]),
  })),
  ...line(6, (x, i) => ({
    from: 0.05,
    via: [P + x * 1.5 - 0.06, 0.42] as [number, number],
    tip: [P + x * 1.52 - 0.06, s.layer + 0.4 + beat(i, [0, 0.1, -0.06])] as [number, number],
    lift: [s.puff + 0.007, s.flick + 0.012] as [number, number],
    wide: beat(i, [0.03, 0.0265]),
  })),
];
/** 横髪。耳の前から頬に沿って垂れ、毛先はあごの方へ寄る */
const cheeks = (s: Shape): Lock[] => [
  ...both({ from: 0.3, via: [1.5, 0.1], tip: [1.52, s.side + 0.1], lift: [0.014, 0.012], wide: 0.023 }),
  ...both({ from: 0.24, via: [1.2, 0.14], tip: [1.0, s.side], lift: [0.016, 0.003], wide: 0.022 }),
  // こめかみ。前髪との間をつなぐ
  ...both({
    from: 0.16,
    via: [0.98, 0.34],
    tip: [0.93, s.side * 0.45 - 0.04],
    lift: [s.puff - 0.002, 0.008],
    wide: 0.0225,
  }),
  ...both({ from: 0.12, via: [1.36, 0.3], tip: [1.26, s.side + 0.26], lift: [s.puff, 0.013], wide: 0.026 }),
];
/** 前髪。生え際からまゆ・目の上へ、顔の丸みに沿って下りる */
const bangs = ({ bang: b, puff }: Shape): Lock[] =>
  line(b.n, (x, i) => {
    const way = x < b.part ? -1 : 1,
      a = x * 0.84;
    return {
      from: 0.1,
      via: [a * 0.94, 0.5] as [number, number],
      tip: [a + way * b.sweep * (1 - 0.55 * Math.abs(x)), beat(i, b.tip) - 0.16 * x * x] as [number, number],
      lift: [puff + beat(i, [0, 0.003, 0.0015]), 0.007] as [number, number],
      wide: beat(i, [0.026, 0.022, 0.0245]) * (7 / b.n) ** 0.8,
    };
  });

/** 後ろ流し。前髪も生え際から頭の丸みに沿って後ろへ運び、そこから下へ落とす */
const swept = (): Lock[] =>
  rear({ ...SHAPE.loose, flick: 0.014, puff: 0.016 }).filter((l, i) => i < 7 || (i < 14 && Math.cos(l.via[0]) < -0.5));
/** 生え際から後ろへ伝う房 */
function combed(k: Skull): THREE.CatmullRomCurve3[] {
  return line(9, (x) => {
    const a = x * 1.3,
      y = (hairline(k, k.c[0] + Math.sin(a), k.c[2] + Math.cos(a)) - k.c[1]) / k.r[1],
      q = (Math.asin(Math.max(-0.2, Math.min(0.95, y))) * 2) / P,
      s0 = vec([Math.sin(a) * Math.cos((q * P) / 2), Math.sin((q * P) / 2), Math.cos(a) * Math.cos((q * P) / 2)]),
      // 後ろの行き先。横の房ほど低い所を通る
      b = P - x * 0.95,
      e = mix(0.42, 0.05, x * x) * (P / 2),
      s1 = vec([Math.sin(b) * Math.cos(e), Math.sin(e), Math.cos(b) * Math.cos(e)]),
      // 真ん中の房は頭頂、横の房は耳の上を通る
      m = vec([x * 1.05, mix(1, 0.42, x * x), -0.06]).normalize(),
      at = (d: THREE.Vector3, h: number) => {
        const p = new THREE.Vector3(...([d.x, d.y, d.z].map((v, i) => k.c[i] + v * k.r[i]) as V3));
        return p.addScaledVector(outward(k, p), h);
      },
      half = (p: THREE.Vector3, r: THREE.Vector3) => p.clone().add(r).normalize(),
      top = 1 - 0.45 * x * x;
    return new THREE.CatmullRomCurve3(
      [
        at(s0, 0.003),
        at(half(s0, m), 0.026 * top + 0.004),
        at(m, 0.021 * top + 0.007),
        at(half(m, s1), 0.024),
        at(s1, 0.026),
      ],
      false,
      'centripetal',
    );
  });
}

/** 髪型ぶんの部品を作り、1つにつなぐ。面の向きは computeVertexNormals で計算し直し、角をなくす */
export function sculpt(cut: Exclude<HairCut, 'pony'>, k: Skull, bone: number, first: number) {
  const add: Bits = blank(),
    face: number[] = [],
    put = (part: Part, line: number, round: number) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(part.pos, 3));
      geo.setIndex(part.index);
      geo.computeVertexNormals();
      const nor = geo.getAttribute('normal'),
        base = first + add.pos.length / 3,
        n = new THREE.Vector3(),
        p = new THREE.Vector3();
      for (let i = 0; i < nor.count; i++) {
        n.fromBufferAttribute(nor, i);
        add.out.push(n.x * line, n.y * line, n.z * line);
        // 房ごとの丸みに頭全体の丸みを混ぜ、影と光を大きなまとまりで付ける
        const o = outward(k, p.fromArray(part.pos, i * 3));
        if (n.dot(o) > -0.2) n.lerp(o, round).normalize();
        add.nor.push(n.x, n.y, n.z);
        add.sk.push(bone, 0, 0, 0);
        add.wt.push(1, 0, 0, 0);
        add.blink.push(0, 0, 0);
        add.talk.push(0, 0, 0);
      }
      add.pos.push(...part.pos);
      add.uv.push(...part.uv);
      for (const i of part.index) face.push(base + i);
      geo.dispose();
    };
  put(helmet(k), 0, 0.85);
  let col = 0;
  const lay = (path: THREE.Curve<THREE.Vector3>, wide: number) => put(strand(k, path, wide, (col += 2) % 3), 1, 0.5);
  const locks = cut === 'back' ? swept() : [...rear(SHAPE[cut]), ...cheeks(SHAPE[cut]), ...bangs(SHAPE[cut])];
  for (const l of locks) lay(course(k, l), l.wide);
  if (cut === 'back') combed(k).forEach((path, i) => lay(path, beat(i, [0.027, 0.0235])));
  return { add, face };
}

/** 揺れ（aHair）。土台と根元は動かず、毛先ほどよく動く */
export function swing(pos: ArrayLike<number>, uv: ArrayLike<number>, k: Skull): Float32Array {
  const V = pos.length / 3,
    out = new Float32Array(V * 4);
  let head = 0;
  while (head < V && !(uv[head * 2] > 0.75 && uv[head * 2 + 1] < 0.5)) head++;
  for (let v = head + CAP, n = 1; v + EACH <= V; v += EACH, n++) {
    const tip = (v + EACH - SIDES) * 3,
      len = Math.hypot(pos[tip] - pos[v * 3], pos[tip + 1] - pos[v * 3 + 1], pos[tip + 2] - pos[v * 3 + 2]) * 0.5,
      way = (Math.atan2(pos[tip] - k.c[0], pos[tip + 2] - k.c[2]) / (P * 2) + 1) % 1;
    for (let j = 0; j < EACH; j++)
      out.set(
        [soft(0.3, 1.15, Math.floor(j / SIDES) / SEG) / soft(0.3, 1.15, 1), len, (n * 0.61803) % 1, way],
        (v + j) * 4,
      );
  }
  return out;
}
