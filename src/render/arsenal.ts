import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ShotDef } from '../config/moves';
import { GRIP } from '../config/stance';
import type { WeaponId } from '../config/weapons';
import { GeoBag, type PartOpt } from './geo';

/** 武器・弾・奥義で落とす物の形。刃先は +y、握りは原点 */
const PI = Math.PI,
  cyl = (a: number, b: number, h: number) => new THREE.CylinderGeometry(a, b, h, 24),
  /** 両端のとがった、丸い玉 */
  gem = (r: number, x = 1, y = 1, z = 1) =>
    new THREE.LatheGeometry(
      Array.from({ length: 9 }, (_, i) => {
        const t = PI * (1 - i / 8);
        return new THREE.Vector2(Math.max(0, r * Math.sin(t) ** 1.3), r * Math.cos(t));
      }),
      18,
    ).scale(x, y, z);

/** 握りの寸法。形は GRIP.hand の幅の手に合わせて作り、人物の手に合わせて全体を等倍で変える */
const H = GRIP.hand,
  /** 柄の半径 */ GIRTH = H * GRIP.girth,
  /** 大太刀の柄。小さな手でも握り込める細さ */ SLIM = GIRTH * 0.66,
  /** 手の中心から柄尻側の端まで。小指の外に隙間を取る */ END = H * (0.5 + GRIP.gap),
  /** 手の中心から鍔まで。折り曲げた親指の外に隙間を取る */ GUARD = H * (0.5 + GRIP.thumb.out + GRIP.gap);
/** 柄の範囲 [柄尻側, 鍔側]。手1つ分の長さは、手の幅の1.2〜1.5倍に収まる */
export const HILT: Partial<Record<WeaponId, { span: [number, number]; hands: number }>> = {
  rulers: { span: [-END, GUARD], hands: 1 },
  harisen: { span: [-END - H * GRIP.pair, GUARD], hands: 2 },
  stapler: { span: [-H * 0.7, H * 0.7], hands: 1 },
};
/** 武器の色。種類ごとに TINTS で置き換える */
const STEEL = 0xb4bec8,
  /** 研いだ刃先 */ EDGE = 0xeef3f7,
  /** 鍔・金具 */ IRON = 0x5c646f,
  /** 柄糸・塗り */ WRAP = 0x2b2f39,
  /** 柄糸の間からのぞく鮫皮 */ SKIN = 0xc9c2b0,
  /** はばき・目貫 */ BRASS = 0x9c8350,
  /** 紙と墨 */ PAPER = 0xe4dcc6,
  INK = 0x3a3340,
  /** 銃の、つやのある鋼・木の握り・照星の赤 */ NICKEL = 0xc2cbd4,
  WOOD = 0x6b3a20,
  RED = 0xc23a2a;
/** 種類ごとの色。どれも落ち着いた色だけを使い、柄糸と金具で見分ける。[基本, 2, 3, 4段目から] */
const TINTS: Record<number, number>[] = [
  {},
  { [WRAP]: 0x26365a, [BRASS]: 0x8b929c, [WOOD]: 0x1f4a3a },
  { [WRAP]: 0x563a2a, [IRON]: 0x6e6256, [WOOD]: 0x24324e, [NICKEL]: 0x59636f },
  {
    [WRAP]: 0x5c2028,
    [BRASS]: 0xc2a052,
    [STEEL]: 0x4b525d,
    [EDGE]: 0xd6dde4,
    [NICKEL]: 0x343a44,
    [WOOD]: 0xe0d4bc,
  },
];
/** LRに進化した武器：黒紫の地金に、金の刃と金具。種類の柄糸の色は残す */
const LR_TINT: Record<number, number> = {
  [STEEL]: 0x3c3352,
  [NICKEL]: 0x3c3352,
  [EDGE]: 0xffe39a,
  [IRON]: 0xd4a23c,
  [BRASS]: 0xffd766,
  [PAPER]: 0xf6d98a,
  [INK]: 0x5a2478,
};
const tint = (kind: number, tier: number): Record<number, number> => ({ ...TINTS[kind], ...(tier > 3 ? LR_TINT : {}) });
/** 銃身の中心の、手前後の位置（−が上） */
export const BORE = -0.062;
/**
 * 大型の回転式拳銃。+y が銃口、−z が上、+z が握りの側。
 * 長く太い銃身・上の放熱の溝・6発の弾倉・起こした撃鉄・木の握り
 */
function revolver(g: GeoBag, tier: number) {
  // 二丁ぶん描くので、細い筒ほど面を減らす
  const tube = (p: number, q: number, h: number) =>
    new THREE.CylinderGeometry(p, q, h, Math.max(p, q) > 0.02 ? 16 : Math.max(p, q) > 0.01 ? 12 : 6);
  const T = BORE;
  // 銃身と銃口
  g.add(tube(0.0122, 0.0134, 0.216), NICKEL, { p: [0, 0.226, T], line: 0.6 })
    .add(tube(0.0138, 0.0138, 0.008), NICKEL, { p: [0, 0.331, T], line: 0.5 })
    .add(tube(0.0078, 0.0078, 0.004), INK, { p: [0, 0.3345, T], line: 0 })
    // 銃身の下。押し出し棒を納めた、重い張り出し
    .box(0.0152, 0.176, 0.02, NICKEL, { p: [0, 0.206, T + 0.016], line: 0.5 })
    .add(tube(0.0078, 0.0078, 0.176), NICKEL, { p: [0, 0.206, T + 0.027], line: 0.5 })
    .add(tube(0.0034, 0.0034, 0.05), IRON, { p: [0, 0.146, T + 0.027], line: 0 })
    // 上の平たい背と、放熱の溝
    .box(0.0092, 0.208, 0.008, NICKEL, { p: [0, 0.228, T - 0.0155], line: 0.5 });
  for (let i = 0; i < 5; i++) g.box(0.0098, 0.021, 0.0034, INK, { p: [0, 0.15 + i * 0.034, T - 0.0138], line: 0 });
  // 照星と照門
  g.box(0.0036, 0.026, 0.0125, IRON, { p: [0, 0.314, T - 0.0245], r: [0.22, 0, 0], line: 0.3 })
    .box(0.0039, 0.008, 0.009, RED, { p: [0, 0.306, T - 0.0262], line: 0 })
    .box(0.0165, 0.01, 0.009, INK, { p: [0, 0.04, T - 0.0262], line: 0.3 })
    // 枠。弾倉を上下から挟む
    .box(0.0165, 0.118, 0.0095, NICKEL, { p: [0, 0.084, T - 0.0262], line: 0.5 })
    .box(0.0205, 0.022, 0.056, NICKEL, { p: [0, 0.126, T + 0.004], line: 0.5 })
    .box(0.0195, 0.1, 0.017, NICKEL, { p: [0, 0.082, T + 0.0355], line: 0.5 })
    .box(0.0225, 0.044, 0.07, NICKEL, { p: [0, 0.026, T + 0.014], line: 0.5 })
    // 弾倉
    .add(tube(0.0258, 0.0258, 0.056), STEEL, { p: [0, 0.084, T + 0.003], line: 0.6 })
    .add(tube(0.0235, 0.0258, 0.005), NICKEL, { p: [0, 0.1145, T + 0.003], line: 0 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + PI / 6;
    // 溝と、後ろからのぞく薬莢
    g.add(tube(0.0062, 0.0062, 0.036), IRON, {
      p: [Math.sin(a) * 0.0236, 0.096, T + 0.003 + Math.cos(a) * 0.0236],
      line: 0,
    }).add(tube(0.0058, 0.0058, 0.004), BRASS, {
      p: [Math.sin(a + PI / 6) * 0.0165, 0.0548, T + 0.003 + Math.cos(a + PI / 6) * 0.0165],
      line: 0,
    });
  }
  // 育つほど、銃口・弾倉・銃身の根元に金の輪が入る
  const gold: [number, number, number][] = [
    [0.0142, 0.323, T],
    [0.0262, 0.106, T + 0.003],
    [0.0262, 0.062, T + 0.003],
  ];
  for (const [r, y, z] of gold.slice(0, tier)) g.add(tube(r, r, 0.004), BRASS, { p: [0, y, z], line: 0 });
  // 撃鉄と引き金
  g.box(0.0085, 0.017, 0.03, IRON, { p: [0, -0.004, T - 0.004], r: [-0.45, 0, 0], line: 0.4 })
    .box(0.0115, 0.02, 0.0065, IRON, { p: [0, -0.018, T - 0.018], r: [-0.75, 0, 0], line: 0.4 })
    .add(new THREE.TorusGeometry(0.0185, 0.0029, 4, 12), NICKEL, {
      p: [0, 0.066, -0.0105],
      r: [0, PI / 2, 0],
      s: [1, 1.2, 1],
      line: 0.4,
    })
    .box(0.0058, 0.0058, 0.025, BRASS, { p: [0, 0.062, -0.0125], r: [0.32, 0, 0], line: 0 });
  // 木の握り。上は細く、下へ太って、前へ反る
  const L: [number, number, number, number][] = [
    [0.014, -0.022, 0.0125, 0.021],
    [0.002, -0.004, 0.0138, 0.0205],
    [-0.012, 0.014, 0.015, 0.0195],
    [-0.027, 0.032, 0.0158, 0.0195],
    [-0.04, 0.05, 0.016, 0.0208],
    [-0.05, 0.068, 0.0165, 0.0228],
    [-0.056, 0.083, 0.0168, 0.0245],
  ];
  for (const [y, z, w, d] of L)
    g.add(new THREE.SphereGeometry(1, 8, 6), WOOD, { p: [0, y, z], r: [-0.72, 0, 0], s: [w, d, 0.0155], line: 0.6 });
  g.add(tube(0.0048, 0.0048, 0.0305), BRASS, { p: [0, -0.004, 0.004], r: [0, 0, PI / 2], line: 0 });
}
/** 柄。黒い糸をひし形に巻き、間から鮫皮をのぞかせる */
const haft = (g: GeoBag, [a, b]: [number, number], R = GIRTH) => {
  const L = b - a,
    n = Math.max(3, Math.round(L / 0.026));
  g.add(cyl(R * 0.94, R * 0.98, L).scale(0.86, 1, 1), WRAP, { p: [0, (a + b) / 2, 0] });
  for (let i = 0; i < n; i++)
    for (const s of [1, -1])
      g.add(new THREE.OctahedronGeometry(1, 0), SKIN, {
        p: [s * R * 0.83, a + (L * (i + 0.5)) / n, 0],
        s: [0.0016, 0.0085, 0.0062],
        line: 0,
      });
  for (let i = 0; i <= n; i++)
    g.add(new THREE.TorusGeometry(R * 0.95, 0.0016, 4, 16).scale(0.88, 1, 1), WRAP, {
      p: [0, a + (L * i) / n, 0],
      r: [PI / 2, 0, 0],
      line: 0,
    });
};
/**
 * 日本刀の刃。根元が原点で +y へ伸び、刃先は +z（握った指の付け根の側）を向く。
 * 鎬（しのぎ）の稜線と、波打つ刃文で地と刃を分け、切っ先へ向けて棟の側へ反る
 */
function katana(g: GeoBag, o: { len: number; width: number; thick: number; sori: number; at: number; wave?: number }) {
  const N = 30,
    { len, width: w, thick: d, sori, wave = 0.006 } = o,
    // 1枚分の断面。[前後, 厚み]。切っ先では刃の側が棟へ寄る
    row = (i: number) => {
      const s = i / N,
        y = s * len,
        lean = -sori * (s * s * 1.15 - s * 0.15),
        tip = Math.min(1, (1 - s) / (0.085 * Math.min(1.4, 0.6 / len + 0.4))),
        slim = 1 - 0.2 * s,
        back = lean - w * 0.42 * slim,
        edge = back + w * slim * Math.sqrt(Math.max(0, 1 - (1 - tip) ** 2)),
        W = edge - back,
        h = d * 0.5 * slim * Math.min(1, 0.25 + tip);
      return {
        y,
        back: [back, h * 0.45],
        ridge: [back + W * 0.36, h],
        hamon: [back + W * (0.68 + (Math.sin(s * len * 62) * wave) / w), h * 0.52],
        edge: [edge, 0],
      };
    },
    R0 = Array.from({ length: N + 1 }, (_, i) => row(i)),
    band = (a: 'back' | 'ridge' | 'hamon', b: 'ridge' | 'hamon' | 'edge') => {
      const P: number[] = [];
      for (let i = 0; i < N; i++)
        for (const s of [1, -1]) {
          const u = R0[i],
            v = R0[i + 1],
            q = [
              [s * u[a][1], u.y, u[a][0]],
              [s * u[b][1], u.y, u[b][0]],
              [s * v[b][1], v.y, v[b][0]],
              [s * v[a][1], v.y, v[a][0]],
            ];
          for (const k of s > 0 ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3]) P.push(...q[k]);
        }
      return P;
    },
    spine = () => {
      const P: number[] = [];
      for (let i = 0; i < N; i++) {
        const u = R0[i],
          v = R0[i + 1],
          q = [
            [u.back[1], u.y, u.back[0]],
            [-u.back[1], u.y, u.back[0]],
            [-v.back[1], v.y, v.back[0]],
            [v.back[1], v.y, v.back[0]],
          ];
        for (const k of [0, 1, 2, 0, 2, 3]) P.push(...q[k]);
      }
      return P;
    },
    mesh = (P: number[]) => {
      const m = new THREE.BufferGeometry();
      m.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
      m.computeVertexNormals();
      return toCreasedNormals(m, 0.3);
    };
  g.add(mesh([...band('back', 'ridge'), ...band('ridge', 'hamon'), ...spine()]), STEEL, {
    p: [0, o.at, 0],
    line: 0.55,
  });
  g.add(mesh(band('hamon', 'edge')), EDGE, { p: [0, o.at, 0], line: 0.55 });
}
/** 鍔・はばき・縁・柄頭。square は忍者刀の角鍔 */
const fittings = (g: GeoBag, [a, b]: [number, number], size: number, square = false, R = GIRTH) => {
  if (square) g.box(size * 1.55, 0.006, size * 1.75, IRON, { p: [0, b + 0.006, 0], line: 0.6 });
  else g.add(cyl(size, size, 0.006).scale(0.92, 1, 1), IRON, { p: [0, b + 0.006, 0], line: 0.6 });
  g.add(cyl(R * 1.02, R * 1.02, 0.009).scale(0.9, 1, 1), IRON, { p: [0, b - 0.003, 0], line: 0.4 })
    .add(cyl(R * 0.94, R, 0.014).scale(0.9, 1, 1), IRON, { p: [0, a - 0.005, 0], line: 0.5 })
    .add(cyl(R * 0.62, R * 0.7, 0.024).scale(0.5, 1, 1.15), BRASS, { p: [0, b + 0.02, 0], line: 0.4 });
};

/** 種類の色に置き換えながら組み立てる */
class Tinted extends GeoBag {
  constructor(private tint: Record<number, number>) {
    super(true);
  }
  add(g: THREE.BufferGeometry, color: number, o?: PartOpt, parent?: THREE.Matrix4, bone?: number) {
    return super.add(g, this.tint[color] ?? color, o, parent, bone);
  }
}
/** 育った武器に巻く、細い金具の位置 [高さ, 太さ, 間隔]。10・20・30で1本ずつ増える */
const BAND: Partial<Record<WeaponId, [number, number, number]>> = {
  rulers: [-END - 0.012, GIRTH * 0.86, -0.008],
  harisen: [-END - H * GRIP.pair - 0.012, SLIM * 0.86, -0.008],
};
/** 手袋の革の色。[基本, 2, 3, 4段目から] と、LR */
const LEATHER = [0x4a2a1a, 0x1f2740, 0x5e4a34, 0x5c1a20];
export const leatherOf = (kind: number, tier: number) => (tier > 3 ? 0x2c2440 : (LEATHER[kind] ?? LEATHER[0]));
/**
 * 革の手袋の、手に足す部品。手そのものは、手の形のまま革の色で塗る（materials.ts の uGlove）。
 * tip は手の甲の当て革、もう一方は手首の折り返しとベルト
 */
const sph = (r: number, w: number, h: number) => new THREE.SphereGeometry(r, w, h);
const worn = (g: GeoBag, kind: number, tier: number, tip: boolean) => {
  const hide = leatherOf(kind, tier),
    c = new THREE.Color(hide),
    dark = c.clone().multiplyScalar(0.55).getHex();
  if (tip) {
    // 指の付け根（-y）に沿う、厚い当て革。甲は -x の側
    for (let i = 0; i < 4; i++)
      g.add(sph(0.0105, 10, 7), dark, { p: [-0.018, -0.079, 0.031 - i * 0.0185], s: [0.62, 1.15, 0.86], line: 0.4 });
    for (let i = 0; i < Math.min(4, tier); i++)
      g.add(sph(0.0034, 8, 6), BRASS, { p: [-0.0248, -0.079, 0.031 - i * 0.0185], line: 0 });
    return;
  }
  // 手首の折り返し
  g.add(cyl(0.0375, 0.0345, 0.05), hide, { p: [0, -0.222, 0], s: [0.92, 1, 1.1], line: 0.6 })
    .add(cyl(0.039, 0.0385, 0.006), dark, { p: [0, -0.199, 0], s: [0.92, 1, 1.1], line: 0.4 })
    // 留めるベルトと、金具
    .add(cyl(0.0375, 0.037, 0.014), dark, { p: [0, -0.23, 0], s: [0.93, 1, 1.11], line: 0.4 })
    .box(0.005, 0.02, 0.019, STEEL, { p: [-0.0362, -0.23, 0.006], line: 0.4 })
    .box(0.006, 0.012, 0.011, dark, { p: [-0.0364, -0.23, 0.006], line: 0 });
};
/** 飾って見せる手袋。握った拳を正面から見た形で、s は親指の側（1 右手、-1 左手） */
export function gloveGeometry(s: 1 | -1, kind = 0, tier = 0): THREE.BufferGeometry {
  const g = new Tinted(tint(kind, tier)),
    hide = leatherOf(kind, tier),
    c = new THREE.Color(hide),
    dark = c.clone().multiplyScalar(0.5).getHex(),
    lit = c.clone().multiplyScalar(1.35).getHex(),
    rod = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 6, 12);
  g.add(sph(0.045, 20, 14), hide, { p: [0, 0, -0.012], s: [0.98, 1.08, 0.78], line: 0.8 });
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.0205 * s,
      low = [0.002, 0, 0.001, 0.005][i];
    // 曲げた指の、付け根から第2関節、折り返した先
    g.add(rod(0.0108, 0.03), hide, { p: [x, 0.04 - low, 0.006], r: [PI / 2 - 0.25, 0, 0], line: 0.7 })
      .add(rod(0.0104, 0.026), lit, { p: [x, 0.02 - low, 0.029], r: [0.12, 0, 0], line: 0.7 })
      .add(sph(0.0118, 12, 9), dark, { p: [x, 0.048 - low, -0.006], s: [0.86, 0.8, 1.15], line: 0.5 });
    if (kind === 3 || tier > i) g.add(sph(0.0044, 10, 8), BRASS, { p: [x, 0.0575 - low, -0.004], line: 0.2 });
  }
  g.add(rod(0.0118, 0.034), hide, { p: [-0.024 * s, -0.004, 0.037], r: [0.1, 0, -1.05 * s], line: 0.7 })
    .add(rod(0.0132, 0.026), hide, { p: [-0.041 * s, -0.02, 0.014], r: [0.7, 0, -0.35 * s], line: 0.7 })
    // 手首の折り返しと、ベルト
    .add(cyl(0.0345, 0.0315, 0.026), hide, { p: [0, -0.048, -0.012], s: [1, 1, 0.86], line: 0.7 })
    .add(cyl(0.0335, 0.042, 0.05), hide, { p: [0, -0.084, -0.012], s: [1, 1, 0.86], line: 0.8 })
    .add(cyl(0.0432, 0.0432, 0.007), dark, { p: [0, -0.109, -0.012], s: [1, 1, 0.86], line: 0.5 })
    .add(cyl(0.0352, 0.0362, 0.015), dark, { p: [0, -0.063, -0.012], s: [1, 1, 0.88], line: 0.5 })
    .box(0.022, 0.021, 0.006, kind === 3 ? BRASS : STEEL, { p: [0.008 * s, -0.063, 0.02], line: 0.5 })
    .box(0.012, 0.011, 0.007, dark, { p: [0.008 * s, -0.063, 0.0205], line: 0 });
  return g.build();
}
/** 飾って見せる魔導書。閉じた本を、表紙から見た形 */
export function tomeGeometry(kind = 0, tier = 0): THREE.BufferGeometry {
  const T = tint(kind, tier),
    g = new Tinted(T),
    c = new THREE.Color(T[WRAP] ?? 0x3d2f6a),
    skin = c.clone().multiplyScalar(2.2).getHex(),
    dark = c.clone().multiplyScalar(0.8).getHex(),
    w = 0.16,
    h = 0.225,
    d = 0.042,
    z = d / 2 + 0.0035;
  for (const s of [1, -1]) g.box(w, h, 0.007, skin, { p: [0, 0, s * (d / 2)], line: 0.7 });
  g.add(cyl(d / 2 + 0.0035, d / 2 + 0.0035, h).scale(0.7, 1, 1), dark, { p: [-w / 2, 0, 0], line: 0.7 }).box(
    w - 0.008,
    h - 0.012,
    d - 0.006,
    PAPER,
    { p: [-0.001, 0, 0], line: 0.3 },
  );
  for (const y of [-0.075, 0, 0.075])
    g.add(cyl(d / 2 + 0.006, d / 2 + 0.006, 0.008).scale(0.72, 1, 1), BRASS, { p: [-w / 2, y, 0], line: 0.3 });
  // 角の金具、縁取り、真ん中の陣と石
  for (const x of [1, -1])
    for (const y of [1, -1])
      g.box(0.03, 0.03, 0.004, BRASS, { p: [x * (w / 2 - 0.014), y * (h / 2 - 0.014), z], line: 0.4 });
  for (const s of [1, -1])
    g.box(w - 0.05, 0.0025, 0.002, BRASS, { p: [0.004, s * (h / 2 - 0.018), z], line: 0 }).box(
      0.0025,
      h - 0.066,
      0.002,
      BRASS,
      {
        p: [s * (w / 2 - 0.018), 0, z],
        line: 0,
      },
    );
  for (const [r, t] of [
    [0.05, 0.0024],
    [0.041, 0.0014],
  ])
    g.add(new THREE.TorusGeometry(r, t, 6, 40), BRASS, { p: [0.004, 0, z], line: 0.2 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + PI / 6;
    g.box(0.071, 0.0018, 0.002, BRASS, {
      p: [0.004 + Math.cos(a) * 0.0205, Math.sin(a) * 0.0205, z],
      r: [0, 0, a + PI / 2],
      line: 0,
    });
  }
  g.add(
    new THREE.OctahedronGeometry(0.014).scale(1, 1.3, 0.6),
    [0x9b7bff, 0x6aa0ff, 0x7fe6ff, 0xffd766][kind] ?? 0xffffff,
    {
      p: [0.004, 0, z + 0.003],
      line: 0.4,
    },
  );
  return g.build();
}
/** 本の片側。s は開いた向き。背が +y の軸、紙の面が -x（読む人の側）、上の端が -y */
export const BOOK = { w: 0.158, h: 0.225, thick: 0.026 };
const page = (g: GeoBag, s: 1 | -1, tier: number) => {
  const { w, h, thick } = BOOK,
    m = s * w * 0.5;
  // 革の表紙と、角の金具
  g.box(0.007, h + 0.016, w + 0.01, WRAP, { p: [0.004, 0, s * (w * 0.5 + 0.004)], line: 0.6 });
  for (const y of [1, -1])
    g.box(0.0085, 0.026, 0.026, BRASS, { p: [0.004, (y * (h - 0.012)) / 2, s * (w - 0.008)], line: 0.3 });
  // 紙の束。背の近くで盛り上がる
  const bump = (z: number) => thick * (0.42 + 0.58 * Math.sin(Math.min(1, (z / w) * 1.5 + 0.12) * PI) ** 0.8),
    edge: [number, number][] = [[0, 0]];
  for (let i = 0; i <= 12; i++) edge.push([(i / 12) * (w - 0.004), bump((i / 12) * w)]);
  edge.push([w - 0.004, 0]);
  const sheet = new THREE.ExtrudeGeometry(new THREE.Shape(edge.map(([a, b]) => new THREE.Vector2(a, b))), {
    depth: h - 0.006,
    bevelEnabled: false,
  });
  // (横, 厚み, 縦) → (z, -x, y)
  sheet.applyMatrix4(
    new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, s), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, s, 0)),
  );
  g.add(toCreasedNormals(sheet, 0.5), PAPER, { p: [0, (-s * (h - 0.006)) / 2, 0], line: 0.35 });
  // 文字の行と、片側だけの陣
  if (s > 0) {
    const x = -bump(w * 0.5) - 0.0012;
    for (const r of [0.05, 0.036])
      g.add(new THREE.TorusGeometry(r, 0.0014, 4, 30), INK, { p: [x, 0, m], r: [0, PI / 2, 0], line: 0 });
    for (let i = 0; i < 3; i++) g.box(0.0012, 0.0016, 0.086, INK, { p: [x, 0, m], r: [(i * PI) / 3, 0, 0], line: 0 });
  } else
    for (let i = 0; i < 9; i++)
      g.box(0.0012, 0.003, w * (i % 4 === 3 ? 0.42 : 0.62), INK, {
        p: [-bump(w * 0.5) - 0.0012, -h * 0.36 + i * h * 0.09, m],
        line: 0,
      });
  for (let i = 0; i < tier; i++)
    g.box(0.0095, 0.003, w * 0.8, BRASS, { p: [0.004, h * 0.5 - 0.03 - i * 0.008, m], line: 0 });
};
const shapes: Partial<Record<WeaponId, (g: GeoBag, tier: number) => void>> = {
  /** 双刀：反りの浅い、角鍔の忍者刀 */
  rulers: (g) => {
    const { span } = HILT.rulers!;
    haft(g, span);
    fittings(g, span, 0.03, true);
    katana(g, { len: 0.62, width: 0.035, thick: 0.0095, sori: 0.018, at: span[1] + 0.01, wave: 0.0015 });
  },
  /** 大太刀：長く反った刃と、丸鍔 */
  harisen: (g) => {
    const { span } = HILT.harisen!;
    haft(g, span, SLIM);
    fittings(g, span, 0.046, false, SLIM);
    katana(g, { len: 1.12, width: 0.053, thick: 0.013, sori: 0.105, at: span[1] + 0.01, wave: 0.0035 });
  },
  /** 銃：飾りのない黒い銃。銃口は +y、上は -z */
  stapler: (g, tier) => revolver(g, tier),
  psy: (g, tier) => {
    for (const s of [1, -1] as const) page(g, s, tier);
  },
};
/** kind は武器の種類、tier は育ち具合（0〜3、LRは4）。tip は身に着ける武器の先側（手の甲・足の甲） */
export function weaponGeometry(id: WeaponId, kind = 0, tier = 0, tip = false): THREE.BufferGeometry {
  const g = new Tinted(tint(kind, tier)),
    band = BAND[id];
  if (band && id !== 'stapler')
    for (let i = 0; i < tier; i++)
      g.add(new THREE.TorusGeometry(band[1], 0.0022, 6, 20), BRASS, {
        line: 0,
        p: [0, band[0] + band[2] * i, 0],
        r: [PI / 2, 0, 0],
      });
  if (id === 'fists') worn(g, kind, tier, tip);
  else shapes[id]?.(g, tier);
  return g.build();
}

/** 太刀の鞘。黒い漆に、口と先の金具。tip は刃先までの長さ、k は太刀に掛けた倍率 */
export function sheathGeometry(tip: number, k: number): THREE.BufferGeometry {
  const g = new Tinted({}),
    { span } = HILT.harisen!,
    a = span[1] * k + 0.012,
    L = tip + 0.03 - a,
    N = 7;
  // 反りに沿って、短い筒をつなぐ
  for (let i = 0; i < N; i++) {
    const y = a + (L * (i + 0.5)) / N,
      q = (i + 0.5) / N,
      bow = 0.105 * k * (q * q * 1.15 - q * 0.15);
    g.add(new THREE.CylinderGeometry(1, 1, L / N + 0.012, 14).scale(0.016 * k, 1, 0.038 * k), WRAP, {
      p: [0, y, -bow],
      line: 0.8,
    });
  }
  g.add(new THREE.CylinderGeometry(1, 1, 0.02, 14).scale(0.0185 * k, 1, 0.041 * k), BRASS, {
    p: [0, a + 0.008, 0],
    line: 0,
  })
    .add(new THREE.CylinderGeometry(1, 1, 0.045, 14).scale(0.018 * k, 1, 0.04 * k), BRASS, {
      p: [0, a + L - 0.02, -0.098 * k],
      line: 0.6,
    })
    .add(new THREE.TorusGeometry(0.012, 0.003, 6, 14), IRON, { p: [0.02 * k, a + L * 0.18, 0], line: 0 });
  return g.build();
}

/** 魔導書の片側だけ。開け閉めのために、左右を別々に動かす */
export function bookHalf(s: 1 | -1, kind = 0, tier = 0): THREE.BufferGeometry {
  const g = new Tinted(tint(kind, tier));
  page(g, s, tier);
  return g.build();
}
/** 主人公が飛ばす物。前は +z */
export function shotGeometry(kind: Exclude<ShotDef['kind'], 'gust' | 'thing'>): THREE.BufferGeometry {
  const g = new GeoBag(),
    tail = (r: number, len: number, z: number, c: number) =>
      g.add(new THREE.ConeGeometry(r, len, 7), c, { p: [0, 0, z], r: [-PI / 2, 0, 0] });
  switch (kind) {
    case 'bullet':
      g.add(gem(0.09, 1, 1, 2.6), 0xffffff);
      tail(0.08, 1.4, -0.75, 0xc8d2dc);
      break;
    case 'slug':
      g.add(gem(0.17, 1, 1, 2.6), 0xffffff).add(new THREE.TorusGeometry(0.24, 0.03, 6, 14), 0xe4eaf0);
      tail(0.16, 2.4, -1.3, 0xaab6c2);
      break;
    // 光の弾。輪や欠片は付けない
    case 'orb':
      g.add(new THREE.IcosahedronGeometry(0.13, 2), 0xffffff);
      tail(0.1, 0.8, -0.46, 0xc4ccd6);
      break;
  }
  return g.build();
}
