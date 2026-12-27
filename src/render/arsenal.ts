import * as THREE from 'three';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { KINDS } from '../config/arms';
import type { ShotDef } from '../config/moves';
import { GRIP } from '../config/stance';
import type { GearId, WeaponId } from '../config/weapons';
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
/** 鍔から柄尻までの柄。滑り止めの輪を巻く */
const haft = (g: GeoBag, [a, b]: [number, number], color: number, wrapColor: number) => {
  g.add(cyl(R, R, b - a), color, { p: [0, (a + b) / 2, 0] });
  const n = Math.round((b - a) / 0.018);
  for (let i = 1; i < n; i++)
    g.add(new THREE.TorusGeometry(R, 0.0022, 5, 14), wrapColor, {
      p: [0, a + ((b - a) * i) / n, 0],
      r: [PI / 2, 0, 0],
      line: 0,
    });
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

/** 育った武器に巻く金の輪の位置 [高さ, 太さ, 間隔]。10・20・30で1本ずつ増える */
const BAND: Partial<Record<WeaponId, [number, number, number]>> = {
  umbrella: [0.26, 0.022, 0.05],
  rulers: [-END - 0.012, 0.021, -0.012],
  harisen: [-END - H * GRIP.pair - 0.012, 0.025, -0.013],
  hammer: [0.6, 0.024, -0.07],
  stapler: [0.2, 0.034, 0.06],
};
const worn: Record<'fists' | 'legs', (g: GeoBag, tier: number, tip: boolean) => void> = {
  /** 拳甲：手の甲と、前腕の覆い */
  fists: (g, tier, tip) => {
    if (tip) {
      g.box(0.1, 0.1, 0.075, 0x8a3420, { p: [0, -0.07, 0.004] }).box(0.108, 0.035, 0.085, 0xd8dee8, {
        p: [0, -0.108, 0.006],
      });
      for (let i = 0; i < 3; i++) g.add(gem(0.022, 1, 1.9, 1), 0xffd060, { p: [(i - 1) * 0.034, -0.135, 0.008] });
      return;
    }
    g.add(cyl(0.056, 0.048, 0.17), 0x8a3420, { p: [0, -0.17, 0] })
      .add(cyl(0.062, 0.06, 0.028), 0xd8dee8, { p: [0, -0.095, 0] })
      .add(cyl(0.055, 0.053, 0.022), 0xd8dee8, { p: [0, -0.245, 0] })
      .add(gem(0.026, 1, 1.4, 0.8), 0xffd060, { p: [0, -0.17, 0.058] });
    for (let i = 0; i < tier; i++) g.add(cyl(0.061, 0.06, 0.01), 0xf0c040, { p: [0, -0.135 - i * 0.03, 0] });
  },
  /** 脚甲：すね当てと、靴の甲 */
  legs: (g, tier, tip) => {
    if (tip) {
      g.box(0.105, 0.05, 0.15, 0x3c7a68, { p: [0, -0.035, 0.075], r: [0.25, 0, 0] })
        .box(0.11, 0.045, 0.05, 0x9adcc0, { p: [0, -0.06, 0.165] })
        .add(gem(0.03, 1, 0.8, 1.8), 0xffe08a, { p: [0, -0.02, 0.17], r: [0.3, 0, 0] });
      return;
    }
    g.add(cyl(0.076, 0.062, 0.25), 0x3c7a68, { p: [0, -0.2, 0.005] })
      .add(cyl(0.083, 0.08, 0.03), 0x9adcc0, { p: [0, -0.08, 0.005] })
      .add(cyl(0.068, 0.068, 0.026), 0x9adcc0, { p: [0, -0.325, 0.005] })
      .add(gem(0.05, 0.75, 2, 0.6), 0x9adcc0, { p: [0, -0.19, 0.07] });
    // かかとの羽
    for (const s of [1, -1])
      g.add(
        even(
          [
            [0.022, 0],
            [0.03, 0.06],
            [0, 0.17],
          ],
          0.012,
        ),
        0xffe08a,
        { p: [0.055 * s, -0.27, -0.05], r: [-0.65, 0, -0.35 * s] },
      );
    for (let i = 0; i < tier; i++) g.add(cyl(0.08, 0.078, 0.01), 0xf0c040, { p: [0, -0.115 - i * 0.03, 0.005] });
  },
};
const shapes: Partial<Record<WeaponId, (g: GeoBag, tier: number) => void>> = {
  /** 槍 */
  umbrella: (g) => {
    g.add(cyl(R * 0.86, R * 0.86, 1.5), 0x2c4a78, { p: [0, 0.18, 0] })
      .add(cyl(R, R, 0.34), 0x8a5a34, { p: [0, 0.02, 0] })
      .add(cyl(0.032, 0.022, 0.07), 0xe8c040, { p: [0, 0.92, 0] })
      .add(gem(0.04), 0x3a62a0, { p: [0, 0.965, 0] })
      .add(gem(0.03, 1, 2.6, 1), 0xe8c040, { p: [0, -0.62, 0] })
      .add(
        even(
          [
            [0.02, 0],
            [0.062, 0.1],
            [0.04, 0.24],
            [0, 0.44],
          ],
          0.022,
        ),
        0xc8ccd4,
        { p: [0, 0.98, 0] },
      );
    // 竜の翼を思わせる、両わきの小さな刃
    for (const s of [1, -1])
      g.add(
        blade(
          [
            [0, 0],
            [0.13, 0.05],
            [0.16, 0.2],
            [0.09, 0.11],
            [0, 0.08],
          ],
          0.016,
        ),
        0x3a62a0,
        { p: [0, 0.93, 0], r: [0, s > 0 ? 0 : PI, 0] },
      );
  },
  /** 双剣 */
  rulers: (g) => {
    const { span } = HILT.rulers!,
      // 鍔と刃は、柄の長さに合わせて動かすだけで、形は変えない
      up = GUARD + 0.02;
    haft(g, span, 0x2a3a4a, 0x46586a);
    g.add(cyl(R, R * 0.9, 0.04), 0xe8c040, { p: [0, -END - 0.02, 0] })
      .add(gem(0.028), 0xe8c040, { p: [0, -END - 0.058, 0] })
      .add(
        blade(
          [
            [-0.1, 0.03],
            [0.09, 0],
            [0.075, 0.035],
            [-0.05, 0.055],
          ],
          0.03,
        ),
        0xe8c040,
        { p: [0, up, 0] },
      )
      .add(
        blade(
          [
            [-0.028, 0],
            [0.03, 0],
            [0.05, 0.22],
            [0.04, 0.46],
            [-0.035, 0.7],
            [-0.02, 0.42],
            [-0.02, 0.2],
          ],
          0.016,
        ),
        0xdfe8f0,
        { p: [0, up + 0.04, 0] },
      )
      .add(
        blade(
          [
            [-0.006, 0],
            [0.008, 0],
            [0.018, 0.22],
            [0.006, 0.44],
            [0, 0.22],
          ],
          0.026,
        ),
        0x30404e,
        { p: [0, up + 0.06, 0] },
      );
  },
  /** 大剣 */
  harisen: (g) => {
    const { span } = HILT.harisen!,
      up = GUARD + 0.028;
    haft(g, span, 0x4a3a30, 0x6e5a4a);
    g.add(cyl(R * 1.05, R, 0.044), 0x9aa0b4, { p: [0, span[0] - 0.022, 0] })
      .add(gem(0.042), 0xd8304a, { p: [0, span[0] - 0.072, 0] })
      .add(
        even(
          [
            [0.03, 0],
            [0.2, 0.05],
            [0.22, 0.12],
            [0.06, 0.09],
          ],
          0.045,
        ),
        0x9aa0b4,
        { p: [0, up, 0] },
      )
      .add(gem(0.055, 1, 1, 0.9), 0xd8304a, { p: [0, up + 0.07, 0.01] })
      .add(
        even(
          [
            [0.095, 0],
            [0.115, 0.5],
            [0.15, 0.68],
            [0.1, 0.84],
            [0, 1.02],
          ],
          0.034,
        ),
        0x9aa0b4,
        { p: [0, up + 0.1, 0] },
      )
      .add(
        even(
          [
            [0.062, 0],
            [0.078, 0.52],
            [0.095, 0.66],
            [0.06, 0.78],
            [0, 0.9],
          ],
          0.052,
        ),
        0x1e1a28,
        { p: [0, up + 0.11, 0] },
      )
      .add(
        even(
          [
            [0.014, 0],
            [0.02, 0.4],
            [0, 0.6],
          ],
          0.068,
        ),
        0xd8304a,
        { p: [0, up + 0.16, 0] },
      );
  },
  /** 両刃の戦斧 */
  hammer: (g) => {
    g.add(cyl(R * 0.96, R, 1.16), 0x6a4a30, { p: [0, 0.38, 0] })
      .add(cyl(0.034, 0.034, 0.06), 0xe0a030, { p: [0, -0.19, 0] })
      .add(cyl(0.045, 0.045, 0.3), 0xe0a030, { p: [0, 0.88, 0] })
      .add(gem(0.055, 1, 2.4, 1), 0x8a94a2, { p: [0, 1.1, 0] })
      .add(gem(0.075, 1, 1.2, 0.9), 0xc04020, { p: [0, 0.89, 0] });
    for (const s of [1, -1]) {
      const r: [number, number, number] = [0, s > 0 ? 0 : PI, 0];
      g.add(
        blade(
          [
            [0.03, -0.09],
            [0.2, -0.17],
            [0.31, -0.29],
            [0.37, -0.02],
            [0.33, 0.27],
            [0.2, 0.15],
            [0.03, 0.09],
          ],
          0.036,
        ),
        0x8a94a2,
        { p: [0, 0.89, 0], r },
      ).add(
        blade(
          [
            [0.05, -0.05],
            [0.2, -0.09],
            [0.24, 0],
            [0.2, 0.09],
            [0.05, 0.05],
          ],
          0.054,
        ),
        0xe0a030,
        { p: [0, 0.89, 0], r },
      );
    }
  },
  /** 魔銃。銃口は +y、上は -z */
  stapler: (g) => {
    g.box(0.052, 0.3, 0.075, 0x2c3a58, { p: [0, 0.06, -0.055] })
      .add(cyl(0.024, 0.027, 0.4), 0xa8b4c4, { p: [0, 0.34, -0.07] })
      .add(cyl(0.034, 0.03, 0.05), 0xd8a030, { p: [0, 0.55, -0.07] })
      .box(0.032, 0.046, H * 1.4, 0x2c3a58, { p: [0, -0.03, 0.036], r: [-0.25, 0, 0] })
      .box(0.038, 0.05, 0.012, 0xd8a030, { p: [0, -0.0165, 0.089], r: [-0.25, 0, 0] })
      .add(gem(0.04, 1, 2, 1), 0x30d8f0, { p: [0, 0.1, -0.11] })
      .box(0.06, 0.02, 0.085, 0xd8a030, { p: [0, 0.2, -0.055] })
      .box(0.06, 0.02, 0.085, 0xd8a030, { p: [0, -0.07, -0.055] })
      .add(
        blade(
          [
            [0, 0],
            [0.05, 0.02],
            [0.03, 0.2],
            [0, 0.26],
          ],
          0.012,
        ),
        0xa8b4c4,
        { p: [0, 0.27, -0.045], r: [0, -PI / 2, 0] },
      )
      .box(0.012, 0.05, 0.045, 0xa8b4c4, { p: [0, 0.055, 0.025] });
  },
  /** 星の札。扇に4枚 */
  cards: (g, tier) => {
    for (let i = 0; i < 4; i++) {
      const r: [number, number, number] = [0, 0, (i - 1.5) * 0.32],
        x = 0.022 * (1.5 - i),
        z = i * 0.008;
      g.box(0.078, 0.13, 0.004, 0xf0d890, { p: [x, 0.08, z], r })
        .box(0.066, 0.118, 0.006, 0x24306a, { p: [x, 0.08, z], r })
        .add(gem(0.02, 1, 1.5, 0.3), 0xfff0b0, { p: [x, 0.08, z + 0.003], r });
    }
    for (let i = 0; i < tier; i++) g.box(0.1, 0.012, 0.01, 0xf0c040, { p: [0, 0.01 - i * 0.02, 0.012] });
  },
  /** 念晶。大小の結晶が体のまわりに浮かぶ */
  psy: (g, tier) => {
    for (let i = 0; i < 3 + tier; i++) {
      const a = (i / (3 + tier)) * PI * 2,
        k = i % 3 ? 0.72 : 1,
        p: [number, number, number] = [Math.sin(a) * 0.62, (i % 2) * 0.16, Math.cos(a) * 0.62];
      g.add(gem(0.075 * k, 1, 2.1, 1), 0x8a5cff, { p }).add(gem(0.046 * k, 1.1, 2.2, 1.1), 0xd8c8ff, {
        p: [p[0] * 1.055, p[1] + 0.02, p[2] * 1.055],
        line: 0,
      });
    }
  },
};
/** kind は武器の種類、tier は育ち具合（0〜3）。tip は身に着ける武器の先側（手の甲・足の甲） */
export function weaponGeometry(id: WeaponId, kind = 0, tier = 0, tip = false): THREE.BufferGeometry {
  const g = new Tinted(kind && id in KINDS ? KINDS[id as GearId][kind].tint : {}),
    band = BAND[id];
  if (band)
    for (let i = 0; i < tier; i++)
      g.add(new THREE.TorusGeometry(band[1], 0.01, 7, 16), i === 2 ? 0xfff2b0 : 0xf0c040, {
        p: [0, band[0] + band[2] * i, id === 'stapler' ? -0.07 : 0],
        r: [PI / 2, 0, 0],
      });
  if (id === 'fists' || id === 'legs') worn[id](g, tier, tip);
  else shapes[id]?.(g, tier);
  return g.build();
}

/** 槍の構えで張る、竜の鱗の障壁。中心は槍の軸 */
export function wardGeometry(kind = 0) {
  const g = new Tinted(KINDS.umbrella[kind].tint);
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
        i % 2 ? 0x2c4a78 : 0x3a62a0,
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
      tail(0.08, 1.4, -0.75, 0x40c8ff);
      break;
    case 'slug':
      g.add(gem(0.17, 1, 1, 2.6), 0xffffff).add(new THREE.TorusGeometry(0.24, 0.03, 6, 14), 0x90e8ff);
      tail(0.16, 2.4, -1.3, 0x3088ff);
      break;
    case 'orb':
      g.add(new THREE.IcosahedronGeometry(0.15, 1), 0xffffff)
        .add(new THREE.TorusGeometry(0.25, 0.022, 6, 16), 0xb890ff, { r: [PI / 2, 0, 0] })
        .add(new THREE.TorusGeometry(0.21, 0.018, 6, 16), 0xd8c0ff, { r: [0.5, 0.4, 0] });
      tail(0.13, 1.1, -0.62, 0x7a48ff);
      break;
    case 'rock':
      g.add(new THREE.DodecahedronGeometry(0.3, 0), 0x8a8290, { s: [1, 0.85, 1.15] })
        .add(new THREE.DodecahedronGeometry(0.14, 0), 0xb0a8b8, { p: [0.17, 0.16, 0.1] })
        .add(new THREE.TorusGeometry(0.42, 0.022, 6, 18), 0xa070ff, { r: [PI / 2, 0.3, 0] });
      break;
    default: {
      const k = kind === 'card' ? 1.45 : 3.2;
      g.box(0.22 * k, 0.018, 0.34 * k, 0xf0d890)
        .box(0.19 * k, 0.024, 0.31 * k, 0x3448a8)
        .add(gem(0.07 * k, 1, 0.3, 1.5), 0xfff0b0)
        .add(gem(0.045 * k, 1.8, 0.35, 0.5), 0xfff0b0);
    }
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
