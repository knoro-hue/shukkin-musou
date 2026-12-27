import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ShotDef } from '../config/moves';
import { GRIP } from '../config/stance';
import type { WeaponId } from '../config/weapons';
import { GeoBag, type PartOpt } from './geo';

/** 武器・弾・必殺で落とす物の形。刃先は +y、握りは原点 */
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
  /** 柄の半径 */ R = H * GRIP.girth,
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
  INK = 0x3a3340;
/** 種類ごとの色。どれも落ち着いた色だけを使い、柄糸と金具で見分ける。[基本, 2, 3, 福引の名品] */
const TINTS: Record<number, number>[] = [
  {},
  { [WRAP]: 0x26365a, [BRASS]: 0x8b929c },
  { [WRAP]: 0x563a2a, [IRON]: 0x6e6256 },
  { [WRAP]: 0x5c2028, [BRASS]: 0xc2a052, [STEEL]: 0x4b525d, [EDGE]: 0xd6dde4 },
];
/** 柄。黒い糸をひし形に巻き、間から鮫皮をのぞかせる */
const haft = (g: GeoBag, [a, b]: [number, number]) => {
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
const fittings = (g: GeoBag, [a, b]: [number, number], size: number, square = false) => {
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
/** 輪郭の点を曲線でつなぐ。鋭い角（切っ先や刃元）は残し、ゆるい折れだけを丸める */
function curve(pts: [number, number][]): THREE.Vector2[] {
  const P = pts.map(([x, y]) => new THREE.Vector2(x, y)).filter((p, i, a) => i === 0 || p.distanceTo(a[i - 1]) > 1e-4);
  if (P.length > 2 && P[0].distanceTo(P[P.length - 1]) < 1e-4) P.pop();
  const n = P.length,
    at = (i: number) => P[(i + n) % n],
    slope = P.map((p, i) => {
      const a = p.clone().sub(at(i - 1)),
        b = at(i + 1)
          .clone()
          .sub(p),
        sharp = a.clone().normalize().dot(b.clone().normalize()) < 0.55;
      return sharp ? null : a.normalize().add(b.normalize()).normalize();
    }),
    out: THREE.Vector2[] = [];
  P.forEach((p, i) => {
    const q = at(i + 1),
      len = p.distanceTo(q),
      d = q.clone().sub(p).normalize(),
      m0 = (slope[i] ?? d).clone().multiplyScalar(len),
      m1 = (slope[(i + 1) % n] ?? d).clone().multiplyScalar(len),
      N = slope[i] || slope[(i + 1) % n] ? 7 : 1;
    for (let j = 0; j < N; j++) {
      const t = j / N,
        t2 = t * t,
        t3 = t2 * t;
      out.push(
        p
          .clone()
          .multiplyScalar(2 * t3 - 3 * t2 + 1)
          .addScaledVector(m0, t3 - 2 * t2 + t)
          .addScaledVector(q, 3 * t2 - 2 * t3)
          .addScaledVector(m1, t3 - t2),
      );
    }
  });
  return out;
}
/** 平たい刃。輪郭の点 [x, y] を順に与える。ふちは薄い */
function blade(pts: [number, number][], d: number): THREE.BufferGeometry {
  const s = new THREE.Shape(curve(pts)),
    g = new THREE.ExtrudeGeometry(s, {
      depth: d * 0.3,
      bevelEnabled: true,
      bevelThickness: d * 0.35,
      bevelSize: d * 0.6,
      bevelSegments: 1,
      curveSegments: 6,
    });
  // 曲がった縁はなめらかに、刃の稜線はくっきり見せる
  return toCreasedNormals(g, 0.45).translate(0, 0, -d * 0.15);
}
/** 左右対称の刃。右半分だけを根元から先へ書く */
const even = (pts: [number, number][], d: number) =>
  blade([...pts, ...[...pts].reverse().map(([x, y]): [number, number] => [-x, y])], d);

/** 育った武器に巻く、細い金具の位置 [高さ, 太さ, 間隔]。10・20・30で1本ずつ増える */
const BAND: Partial<Record<WeaponId, [number, number, number]>> = {
  umbrella: [0.26, R * 0.88, 0.03],
  rulers: [-END - 0.012, R * 0.86, -0.008],
  harisen: [-END - H * GRIP.pair - 0.012, R * 0.86, -0.008],
  hammer: [0.6, R * 0.98, -0.03],
  stapler: [0.3, 0.02, 0.03],
};
const worn: Record<'fists' | 'legs', (g: GeoBag, tier: number, tip: boolean) => void> = {
  /** 拳甲：黒い布の上に、鉄の板を重ねた手甲 */
  fists: (g, tier, tip) => {
    if (tip) {
      // 手の甲（-x の側）に沿わせた、薄い板
      g.box(0.008, 0.078, 0.07, WRAP, { p: [-0.021, -0.045, 0.004], line: 0.5 })
        .box(0.007, 0.05, 0.056, IRON, { p: [-0.026, -0.04, 0.004], line: 0.5 })
        .box(0.007, 0.012, 0.062, STEEL, { p: [-0.026, -0.074, 0.004], line: 0.4 });
      return;
    }
    g.add(cyl(0.049, 0.043, 0.18), WRAP, { p: [0, -0.17, 0], line: 0.7 });
    // 前腕に沿わせた、細い鉄の板
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2;
      g.box(0.02, 0.145, 0.006, i % 2 ? STEEL : IRON, {
        p: [Math.sin(a) * 0.048, -0.168, Math.cos(a) * 0.048],
        r: [0, a, 0],
        line: 0.4,
      });
    }
    for (const y of [-0.095, -0.242]) g.add(cyl(0.052, 0.051, 0.012), IRON, { p: [0, y, 0], line: 0.4 });
    for (let i = 0; i < tier; i++) g.add(cyl(0.0525, 0.052, 0.004), BRASS, { p: [0, -0.108 - i * 0.012, 0], line: 0 });
  },
  /** 脚甲：黒い布に細い鉄の板を縦に並べた、篠臑当 */
  legs: (g, tier, tip) => {
    if (tip) {
      g.box(0.096, 0.036, 0.14, WRAP, { p: [0, -0.036, 0.07], r: [0.25, 0, 0], line: 0.6 }).box(
        0.1,
        0.034,
        0.045,
        IRON,
        {
          p: [0, -0.058, 0.155],
          line: 0.6,
        },
      );
      return;
    }
    g.add(cyl(0.071, 0.058, 0.25), WRAP, { p: [0, -0.2, 0.005], line: 0.7 });
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.42;
      g.box(0.022, 0.215, 0.007, i % 2 ? STEEL : IRON, {
        p: [Math.sin(a) * 0.067, -0.198, 0.005 + Math.cos(a) * 0.067],
        r: [0.05, a, 0],
        line: 0.4,
      });
    }
    for (const y of [-0.088, -0.318])
      g.add(cyl(y > -0.2 ? 0.075 : 0.063, y > -0.2 ? 0.073 : 0.062, 0.014), IRON, { p: [0, y, 0.005], line: 0.4 });
    for (let i = 0; i < tier; i++)
      g.add(cyl(0.075, 0.074, 0.004), BRASS, { p: [0, -0.103 - i * 0.012, 0.005], line: 0 });
  },
};
/** 四方手裏剣の輪郭 */
const star = (r: number, d: number) =>
  blade(
    Array.from({ length: 8 }, (_, i): [number, number] => {
      const a = (i / 8) * PI * 2,
        k = i % 2 ? r * 0.3 : r;
      return [Math.sin(a) * k, Math.cos(a) * k];
    }),
    d,
  );
/** 弓の反り。k は握り（0）から端（±1）まで。端は射手の側（-z）へ寄り、先だけ反り返る */
export const limb = (k: number) => {
  const a = Math.abs(k);
  return new THREE.Vector3(0, k * 0.6, -0.17 * a ** 1.8 + 0.05 * Math.max(0, a - 0.8) * 5 * (a - 0.8));
};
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
  /** 槍：黒塗りの柄に、まっすぐな穂 */
  umbrella: (g) => {
    g.add(cyl(R * 0.82, R * 0.82, 1.5), WRAP, { p: [0, 0.18, 0], line: 0.7 })
      .add(cyl(R * 0.86, R * 0.9, 0.05), IRON, { p: [0, -0.59, 0], line: 0.5 })
      .add(cyl(R * 0.72, R * 0.88, 0.09), IRON, { p: [0, 0.95, 0], line: 0.5 })
      .add(cyl(R * 0.5, R * 0.66, 0.02), BRASS, { p: [0, 1.0, 0], line: 0.3 });
    // 三角の穂。中央に稜線を通す
    const tip = new THREE.CylinderGeometry(0.001, 0.021, 0.075, 4, 1).scale(0.42, 1, 1),
      body = new THREE.CylinderGeometry(0.021, 0.017, 0.24, 4, 1).scale(0.42, 1, 1);
    g.add(toCreasedNormals(body, 0.3), STEEL, { p: [0, 1.13, 0], line: 0.5 }).add(toCreasedNormals(tip, 0.3), EDGE, {
      p: [0, 1.2875, 0],
      line: 0.5,
    });
  },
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
    haft(g, span);
    fittings(g, span, 0.046);
    katana(g, { len: 1.12, width: 0.053, thick: 0.013, sori: 0.105, at: span[1] + 0.01, wave: 0.0035 });
  },
  /** 戦斧：黒塗りの柄に、片刃の鉄 */
  hammer: (g) => {
    g.add(cyl(R * 0.92, R * 0.96, 1.2), WRAP, { p: [0, 0.38, 0], line: 0.7 })
      .add(cyl(R, R, 0.04), IRON, { p: [0, -0.2, 0], line: 0.5 })
      .box(0.05, 0.13, 0.062, IRON, { p: [0, 0.89, 0], line: 0.6 })
      .box(0.036, 0.075, 0.07, IRON, { p: [0, 0.89, -0.05], line: 0.6 });
    // 刃先は +z を向く
    const r: [number, number, number] = [0, -PI / 2, 0];
    g.add(
      blade(
        [
          [0.02, -0.05],
          [0.13, -0.085],
          [0.205, -0.15],
          [0.215, 0.02],
          [0.19, 0.15],
          [0.12, 0.075],
          [0.02, 0.055],
        ],
        0.026,
      ),
      IRON,
      { p: [0, 0.89, 0], r, line: 0.7 },
    ).add(
      blade(
        [
          [0.19, -0.158],
          [0.226, -0.185],
          [0.246, 0.01],
          [0.216, 0.185],
          [0.176, 0.158],
          [0.2, 0.01],
        ],
        0.016,
      ),
      EDGE,
      { p: [0, 0.89, 0], r, line: 0.5 },
    );
  },
  /** 銃：飾りのない黒い銃。銃口は +y、上は -z */
  stapler: (g) => {
    g.box(0.034, 0.36, 0.048, IRON, { p: [0, 0.1, -0.052], line: 0.6 })
      .box(0.03, 0.34, 0.012, STEEL, { p: [0, 0.11, -0.08], line: 0.4 })
      .add(cyl(0.0125, 0.0125, 0.2), IRON, { p: [0, 0.37, -0.058], line: 0.5 })
      .add(cyl(0.0165, 0.0165, 0.035), WRAP, { p: [0, 0.46, -0.058], line: 0.5 })
      .box(0.03, 0.044, H * 1.4, WRAP, { p: [0, -0.03, 0.036], r: [-0.25, 0, 0], line: 0.6 })
      .box(0.008, 0.012, 0.014, IRON, { p: [0, 0.268, -0.09], line: 0 })
      .box(0.007, 0.06, 0.006, IRON, { p: [0, 0.052, 0.03], line: 0.3 })
      .box(0.007, 0.006, 0.05, IRON, { p: [0, 0.082, 0.004], line: 0.3 })
      .box(0.007, 0.024, 0.008, BRASS, { p: [0, 0.046, 0.008], r: [0.3, 0, 0], line: 0 });
  },
  /** 手裏剣：黒鋼の四方の星。刃先だけを研ぎ、指の間に3枚 */
  cards: (g, tier) => {
    for (let i = 0; i < 3; i++) {
      const o = { p: [0.028 * (1 - i), 0.07 - Math.abs(i - 1) * 0.012, i * 0.008] as [number, number, number] };
      g.add(star(0.062, 0.006), IRON, { ...o, r: [0, 0, (i - 1) * 0.35], line: 0.5 }).add(star(0.05, 0.008), WRAP, {
        ...o,
        r: [0, 0, (i - 1) * 0.35],
        line: 0,
      });
    }
    for (let i = 0; i < tier; i++) g.box(0.05, 0.004, 0.012, BRASS, { p: [0, 0.012 - i * 0.008, 0.009], line: 0 });
  },
  /** 弓：黒塗りの長い弓。握りが原点で、弦は -z の側。弦と矢は held.ts が張る */
  bow: (g, tier) => {
    const N = 22;
    for (const s of [1, -1]) {
      const at = (i: number) => limb((s * i) / N);
      for (let i = 0; i < N; i++) {
        const a = at(i),
          b = at(i + 1),
          k = 1 - (i / N) * 0.62;
        g.box(0.03 * k + 0.004, a.distanceTo(b) + 0.004, 0.017 * k + 0.004, WRAP, {
          p: a.clone().lerp(b, 0.5).toArray(),
          r: [Math.atan2(b.z - a.z, b.y - a.y), 0, 0],
          line: 0.6,
        });
      }
      // 弦を掛ける所と、籐を巻いた飾り
      const e = at(N);
      g.box(0.016, 0.03, 0.016, IRON, { p: e.toArray(), line: 0.4 });
      for (const i of [5, 11]) {
        const q = at(i);
        g.add(cyl(0.019 - i * 0.0005, 0.019 - i * 0.0005, 0.02), BRASS, { p: q.toArray(), line: 0 });
      }
    }
    g.add(cyl(R * 0.95, R * 0.95, H * 1.4).scale(1, 1, 0.9), IRON, { p: [0, 0, 0], line: 0.5 });
    for (let i = 0; i < tier; i++) g.add(cyl(R, R, 0.004), BRASS, { p: [0, H * 0.8 + i * 0.009, 0], line: 0 });
  },
  psy: (g, tier) => {
    for (const s of [1, -1] as const) page(g, s, tier);
  },
};
/** kind は武器の種類、tier は育ち具合（0〜3）。tip は身に着ける武器の先側（手の甲・足の甲） */
export function weaponGeometry(id: WeaponId, kind = 0, tier = 0, tip = false): THREE.BufferGeometry {
  const g = new Tinted(TINTS[kind] ?? {}),
    band = BAND[id];
  if (band)
    for (let i = 0; i < tier; i++)
      g.add(new THREE.TorusGeometry(band[1], 0.0022, 6, 20), BRASS, {
        line: 0,
        p: [0, band[0] + band[2] * i, id === 'stapler' ? -0.058 : 0],
        r: [PI / 2, 0, 0],
      });
  if (id === 'fists' || id === 'legs') worn[id](g, tier, tip);
  else shapes[id]?.(g, tier);
  return g.build();
}

/** 魔導書の片側だけ。開け閉めのために、左右を別々に動かす */
export function bookHalf(s: 1 | -1, kind = 0, tier = 0): THREE.BufferGeometry {
  const g = new Tinted(TINTS[kind] ?? {});
  page(g, s, tier);
  return g.build();
}
/** 矢。先が +z、筈（弦に掛ける所）が原点 */
export function arrowGeometry(): THREE.BufferGeometry {
  const g = new GeoBag(true);
  g.add(cyl(0.0042, 0.0042, 0.74), WRAP, { p: [0, 0, 0.37], r: [PI / 2, 0, 0], line: 0.4 }).add(
    new THREE.ConeGeometry(0.011, 0.07, 4),
    EDGE,
    { p: [0, 0, 0.77], r: [PI / 2, 0, 0], line: 0.4 },
  );
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * PI * 2;
    g.box(0.002, 0.024, 0.11, PAPER, { p: [Math.sin(a) * 0.014, Math.cos(a) * 0.014, 0.09], r: [0, 0, -a], line: 0.3 });
  }
  return g.build();
}

/** 槍の構えで張る、竜の鱗の障壁。中心は槍の軸 */
export function wardGeometry() {
  const g = new GeoBag(true);
  for (let ring = 0; ring < 2; ring++) {
    const n = ring ? 9 : 5,
      r = ring ? 0.56 : 0.24;
    for (let i = 0; i < n; i++) {
      const a = ((i + ring / 2) / n) * PI * 2;
      g.add(
        even(
          [
            [0.03, -0.2],
            [0.15, 0.02],
            [0.08, 0.18],
            [0, 0.24],
          ],
          0.02,
        ).rotateX(PI / 2),
        i % 2 ? 0x59636f : 0x8a96a3,
        { p: [Math.sin(a) * r, 0.5 - ring * 0.12, Math.cos(a) * r], r: [0, a, 0] },
      );
    }
  }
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
    case 'arrow':
      g.add(cyl(0.02, 0.02, 1.3), 0xe8eef4, { r: [PI / 2, 0, 0] }).add(new THREE.ConeGeometry(0.06, 0.2, 4), 0xffffff, {
        p: [0, 0, 0.74],
        r: [PI / 2, 0, 0],
      });
      tail(0.05, 2.6, -1.9, 0xa8c4dc);
      break;
    // 手裏剣。飛んでいる間は、立てた軸で回る
    default:
      g.add(star(0.24, 0.03).rotateX(PI / 2), 0xdfe6ee).add(star(0.17, 0.05).rotateX(PI / 2), 0x59636f);
  }
  return g.build();
}

/** 必殺で落とす、巨大な結晶の柱 */
export function crystalBag(): GeoBag {
  const g = new GeoBag()
    .add(new THREE.CylinderGeometry(1.7, 0.02, 3.4, 7), 0xe0a83c, { p: [0, 1.7, 0] })
    .add(new THREE.CylinderGeometry(1.9, 1.7, 4.2, 7), 0xf0c868, { p: [0, 5.4, 0] })
    .add(new THREE.CylinderGeometry(0.02, 1.9, 2, 7), 0xffe8b0, { p: [0, 8.4, 0] });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2;
    g.add(gem(0.7, 1, 3, 1), i % 2 ? 0xc88430 : 0xffd98a, {
      p: [Math.sin(a) * 2.1, 5.6 + (i % 3) * 0.8, Math.cos(a) * 2.1],
      r: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35],
    });
  }
  return g;
}
/** 必殺で落とす、巨大な岩。半径およそ0.7 */
export function boulderBag(): GeoBag {
  const g = new GeoBag().add(new THREE.DodecahedronGeometry(0.62, 1), 0x7a7078, { p: [0, 0.6, 0], s: [1, 0.92, 1.05] });
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    g.add(new THREE.DodecahedronGeometry(0.16 + (i % 3) * 0.05, 0), i % 2 ? 0x8e848c : 0x645a62, {
      p: [Math.sin(a) * 0.5, 0.35 + ((i * 3) % 5) * 0.14, Math.cos(a) * 0.5],
      r: [a, i, 0],
    });
  }
  return g;
}
