import * as THREE from 'three';
import type { SlotId } from '../config/room';
import type { GeoBag } from '../render/geo';
import { bush } from './office';

type V3 = [number, number, number];
/** half は居間の左の間仕切り（テレビを置く面）まで、back は奥の壁 */
export interface Place {
  half: number;
  back: number;
}
type Build = (b: GeoBag, p: Place) => void;

const cyl = (b: GeoBag, r: number, h: number, c: number, p: V3, r2 = r, n = 18, r3: V3 = [0, 0, 0]) =>
  b.add(new THREE.CylinderGeometry(r2, r, h, n), c, { p, r: r3 });
const ball = (b: GeoBag, r: number, c: number, p: V3, s: V3 = [1, 1, 1]) =>
  b.add(new THREE.SphereGeometry(r, 16, 12), c, { p, s });
/** 角の丸い板。座面や布団に使う */
const soft = (b: GeoBag, w: number, h: number, d: number, c: number, p: V3, r: V3 = [0, 0, 0]) => {
  const q = Math.min(w, h, d) * 0.4,
    s = new THREE.Shape(),
    x = w / 2 - q,
    y = d / 2 - q;
  s.absarc(x, y, q, 0, Math.PI / 2, false);
  s.absarc(-x, y, q, Math.PI / 2, Math.PI, false);
  s.absarc(-x, -y, q, Math.PI, Math.PI * 1.5, false);
  s.absarc(x, -y, q, Math.PI * 1.5, Math.PI * 2, false);
  const e = q * 0.6,
    g = new THREE.ExtrudeGeometry(s, {
      depth: h - e * 2,
      bevelSize: e * 0.5,
      bevelThickness: e,
      bevelSegments: 3,
      curveSegments: 6,
    });
  g.translate(0, 0, -(h - e * 2) / 2).rotateX(-Math.PI / 2);
  b.add(g, c, { p, r });
};
/** ソファ。x=0.5 を中心に、左（テレビ）を向く */
const Z = -1.2;
const couch = (b: GeoBag, base: number, seat: number, pillow: number, leg: number, o = { back: 0.86, arm: 0.56 }) => {
  soft(b, 0.72, 0.22, 1.98, base, [0.52, 0.22, Z]);
  for (const s of [1, -1]) {
    soft(b, 0.66, 0.15, 0.94, seat, [0.47, 0.38, Z + s * 0.48]);
    soft(b, 0.18, o.back - 0.42, 0.92, seat, [0.77, 0.42 + (o.back - 0.42) / 2, Z + s * 0.48], [0, 0, -0.12]);
    soft(b, 0.76, o.arm, 0.18, base, [0.53, o.arm / 2 + 0.05, Z + s * 1.06]);
    soft(b, 0.13, 0.34, 0.38, pillow, [0.65, 0.6, Z + s * 0.72], [0, 0, -0.25]);
    for (const x of [0.22, 0.82]) cyl(b, 0.02, 0.12, leg, [x, 0.06, Z + s * 0.94], 0.03, 10);
  }
  soft(b, 0.16, o.back - 0.12, 2.1, base, [0.89, o.back / 2, Z]);
};
/** 寝室のベッドの真ん中 */
export const BED_X = 3.85;
const bedAt = (p: Place): [number, number] => [BED_X, p.back + 1.1];
/** 敷布団の上の面の高さと、枕の真ん中（奥の壁から） */
export const BED = { top: 0.52, pillow: 0.31 };
/** 敷布団と枕。掛け布団は、寝ている間だけ体の形にふくらむので、別に作る */
const sleep = (b: GeoBag, p: Place) => {
  const [x, z] = bedAt(p);
  soft(b, 1.1, 0.2, 2.02, 0xf7f6f3, [x, BED.top - 0.1, z]);
  soft(b, 0.72, 0.13, 0.42, 0xffffff, [x, BED.top + 0.045, p.back + BED.pillow], [0.12, 0, 0]);
};
/** ベッドごとの、掛け布団と折り返しの色 */
const QUILT = [
  [0xb5aea3, 0xf7f6f3],
  [0xe9e5dc, 0x8b8c8e],
  [0x4a4c50, 0xe9e5dc],
  [0xf7f6f3, 0xcfc4b2],
];
/** 掛け布団。over は、人が入っているときの形 */
export function quilt(b: GeoBag, p: Place, kind: number, over: boolean) {
  const [x, z] = bedAt(p),
    [c, fold] = QUILT[kind],
    t = BED.top;
  soft(b, 1.2, 0.13, 1.4, c, [x, t + 0.05, z + 0.41]);
  if (!over) {
    soft(b, 1.22, 0.08, 0.28, fold, [x, t + 0.12, z - 0.3]);
    return;
  }
  // 肩から足先へ、体に沿ってなだらかにふくらむ。y は端からの高さ
  const swell = (w: number, d: number, z0: number, lift: number, color: number) => {
    const g = new THREE.PlaneGeometry(w, d, 28, 22).rotateX(-Math.PI / 2),
      q = g.attributes.position;
    for (let i = 0; i < q.count; i++) {
      const px = q.getX(i),
        pz = q.getZ(i) + z0,
        // 0 が肩、1 が足先
        k = Math.max(0, Math.min(1, (pz + 0.38) / 1.4)),
        wide = 0.42 - k * 0.02,
        tall = 0.24 - Math.sin(k * Math.PI) * 0.045 + Math.max(0, k - 0.6) * 0.38,
        end = Math.min(1, (1.1 - pz) / 0.08),
        fold = Math.sin(pz * 23 + px * 9) * 0.006;
      q.setY(i, lift + (tall * Math.exp(-((px / wide) ** 4)) + fold) * Math.max(0, end));
    }
    g.computeVertexNormals();
    b.add(g, color, { p: [x, t + 0.1, z + z0], line: 0 });
  };
  swell(1.16, 1.34, 0.42, 0.012, c);
  swell(1.18, 0.2, -0.24, 0.045, fold);
}
const CORNER: [number, number] = [-1.42, 0.42];

/** 場所ごとの家具の形。順番は config/room.ts と同じ。壁紙と床は home.ts が塗る */
export const SHAPES: Record<Exclude<SlotId, 'wall' | 'floor' | 'decor'>, Build[]> = {
  sofa: [
    (b) => couch(b, 0xe9e5dc, 0xf7f6f3, 0xb5aea3, 0x1d1e20),
    (b) => couch(b, 0x8b8c8e, 0x9fa0a2, 0xf7f6f3, 0x1d1e20, { back: 0.8, arm: 0.5 }),
    (b) => {
      couch(b, 0x1d1e20, 0x2b2c2f, 0xcfc4b2, 0x8b8c8e, { back: 0.92, arm: 0.6 });
      for (const s of [1, -1])
        for (let i = 0; i < 6; i++)
          ball(b, 0.014, 0xb5aea3, [0.69, 0.66 + (i % 2) * 0.14, Z + s * (0.24 + Math.floor(i / 2) * 0.24)]);
    },
    (b) => {
      couch(b, 0xcfc4b2, 0xe0d9cc, 0xf7f6f3, 0x1d1e20, { back: 0.84, arm: 0.46 });
      // 背もたれの両端が、猫の耳
      for (const s of [1, -1])
        b.add(new THREE.ConeGeometry(0.16, 0.28, 14), 0x6f7073, { p: [0.9, 0.94, Z + s * 0.78], s: [0.55, 1, 1] });
    },
  ],
  bed: [
    (b, p) => {
      const [x, z] = bedAt(p);
      b.box(1.15, 0.3, 2.1, 0xf7f6f3, { p: [x, 0.19, z] }).box(1.18, 0.78, 0.07, 0xf7f6f3, {
        p: [x, 0.39, p.back + 0.05],
      });
      sleep(b, p);
    },
    (b, p) => {
      const [x, z] = bedAt(p);
      soft(b, 1.2, 0.34, 2.14, 0x6f7073, [x, 0.2, z]);
      soft(b, 1.24, 0.95, 0.16, 0x6f7073, [x, 0.5, p.back + 0.09]);
      sleep(b, p);
      soft(b, 0.5, 0.14, 0.34, 0xb5aea3, [x, 0.68, z - 0.5], [0.3, 0, 0]);
    },
    (b, p) => {
      const [x, z] = bedAt(p);
      b.box(1.22, 0.3, 2.16, 0xb5aea3, { p: [x, 0.16, z] }).box(1.12, 0.04, 2.06, 0xb5aea3, { p: [x, 0.33, z] });
      for (const s of [1, -1]) b.box(0.05, 0.05, 2.06, 0x4a4c50, { p: [x + s * 0.54, 0.335, z] });
      sleep(b, p);
    },
    (b, p) => {
      const [x, z] = bedAt(p);
      soft(b, 1.22, 0.32, 2.14, 0xe9e5dc, [x, 0.2, z]);
      for (const sx of [1, -1])
        for (const sz of [1, -1]) {
          cyl(b, 0.032, 2.05, 0x1d1e20, [x + sx * 0.57, 1.03, z + sz * 1.02]);
          ball(b, 0.055, 0x1d1e20, [x + sx * 0.57, 2.08, z + sz * 1.02]);
          // 四隅に束ねた幕
          for (let i = 0; i < 3; i++)
            cyl(
              b,
              0.075 - i * 0.012,
              1.45,
              0xf7f6f3,
              [x + sx * (0.53 - i * 0.055), 1.28, z + sz * (0.96 - i * 0.05)],
              0.045,
            );
        }
      for (const k of [1, -1])
        b.box(1.18, 0.035, 0.035, 0x1d1e20, { p: [x, 2.06, z + k * 1.02] }).box(0.035, 0.035, 2.08, 0x1d1e20, {
          p: [x + k * 0.57, 2.06, z],
        });
      sleep(b, p);
    },
  ],
  media: [
    (b, p) => {
      const x = -p.half;
      b.box(0.45, 0.42, 1.7, 0xf7f6f3, { p: [x + 0.28, 0.21, -1.5] })
        .box(0.07, 0.8, 1.35, 0x1d1e20, { p: [x + 0.24, 0.88, -1.5] })
        .box(0.02, 0.7, 1.26, 0x4a4c50, { p: [x + 0.276, 0.89, -1.5] })
        .box(0.2, 0.03, 0.5, 0x34363a, { p: [x + 0.26, 0.44, -1.5] })
        .box(0.06, 0.1, 0.1, 0x34363a, { p: [x + 0.24, 0.48, -1.5] })
        .box(0.26, 0.07, 0.3, 0xf7f6f3, { p: [x + 0.34, 0.46, -0.95] })
        .box(0.47, 0.03, 1.74, 0xe0d9cc, { p: [x + 0.28, 0.42, -1.5] });
      // 引き戸と取っ手
      for (const s of [1, -1])
        b.box(0.02, 0.3, 0.78, 0xe9e5dc, { p: [x + 0.51, 0.22, -1.5 + s * 0.41] }).box(0.02, 0.1, 0.025, 0x1d1e20, {
          p: [x + 0.525, 0.24, -1.5 + s * 0.08],
        });
    },
    (b, p) => {
      const x = -p.half;
      b.box(0.72, 0.05, 1.75, 0xb5aea3, { p: [x + 0.42, 0.74, -1.5] });
      for (const s of [1, -1]) b.box(0.6, 0.72, 0.05, 0x34363a, { p: [x + 0.42, 0.36, -1.5 + s * 0.8] });
      b.box(0.05, 0.52, 0.92, 0x1d1e20, { p: [x + 0.25, 1.12, -1.5] })
        .box(0.18, 0.03, 0.26, 0x34363a, { p: [x + 0.26, 0.78, -1.5] })
        .box(0.05, 0.14, 0.05, 0x34363a, { p: [x + 0.24, 0.84, -1.5] })
        .box(0.17, 0.025, 0.46, 0xf7f6f3, { p: [x + 0.58, 0.78, -1.5] })
        .box(0.44, 0.46, 0.2, 0xe9e5dc, { p: [x + 0.4, 0.23, -0.9] });
      cyl(b, 0.09, 0.025, 0xcfc4b2, [x + 0.35, 0.78, -2.15]);
      cyl(b, 0.014, 0.42, 0xcfc4b2, [x + 0.35, 0.98, -2.15]);
      cyl(b, 0.13, 0.15, 0xcfc4b2, [x + 0.43, 1.2, -2.15], 0.05, 18, [0, 0, 0.5]);
      cyl(b, 0.05, 0.11, 0x6f7073, [x + 0.6, 0.82, -1.05]);
      // 椅子
      cyl(b, 0.26, 0.04, 0x34363a, [x + 1.02, 0.04, -1.5]);
      cyl(b, 0.03, 0.4, 0x8b8c8e, [x + 1.02, 0.24, -1.5]);
      soft(b, 0.46, 0.1, 0.46, 0x4a4c50, [x + 1.02, 0.46, -1.5]);
      soft(b, 0.09, 0.5, 0.42, 0x4a4c50, [x + 1.26, 0.78, -1.5], [0, 0, -0.1]);
    },
    (b, p) => {
      const x = -p.half;
      b.box(0.42, 0.34, 2.3, 0x1d1e20, { p: [x + 0.26, 0.17, -1.4] })
        .box(0.06, 1.26, 2.16, 0x1d1e20, { p: [x + 0.12, 1.22, -1.4] })
        .box(0.24, 0.09, 1.1, 0x34363a, { p: [x + 0.28, 0.4, -1.4] });
      for (const s of [1, -1]) {
        b.box(0.26, 1, 0.24, 0x1d1e20, { p: [x + 0.2, 0.5, -1.4 + s * 1.34] });
        for (const y of [0.4, 0.75])
          cyl(b, 0.085, 0.03, 0x8b8c8e, [x + 0.34, y, -1.4 + s * 1.34], 0.085, 20, [0, 0, Math.PI / 2]);
      }
    },
    (b, p) => {
      const x = -p.half + 0.24;
      b.box(0.4, 0.62, 2, 0x4a4c50, { p: [x, 0.31, -1.4] });
      for (let i = 0; i < 30; i++)
        b.box(
          0.3,
          0.32 + (i % 3) * 0.02,
          0.045,
          [0x6f7073, 0x6f7073, 0xe0d9cc, 0x6f7073, 0xb5aea3, 0x34363a][(i * 5) % 6],
          {
            p: [x + 0.07, 0.32, -2.28 + i * 0.061],
          },
        );
      b.box(0.36, 0.12, 0.5, 0x34363a, { p: [x, 0.68, -1.4] });
      cyl(b, 0.17, 0.02, 0x1d1e20, [x - 0.01, 0.755, -1.42], 0.17, 28);
      cyl(b, 0.055, 0.024, 0x6f7073, [x - 0.01, 0.757, -1.42], 0.055, 20);
      cyl(b, 0.012, 0.2, 0xcfc4b2, [x + 0.12, 0.79, -1.24], 0.012, 8, [1.4, 0, 0.3]);
      for (const s of [1, -1]) {
        b.box(0.32, 0.5, 0.32, 0x34363a, { p: [x, 0.87, -1.4 + s * 0.72] });
        cyl(b, 0.11, 0.03, 0xcfc4b2, [x + 0.165, 0.8, -1.4 + s * 0.72], 0.11, 22, [0, 0, Math.PI / 2]);
        cyl(b, 0.05, 0.03, 0xcfc4b2, [x + 0.165, 1.02, -1.4 + s * 0.72], 0.05, 18, [0, 0, Math.PI / 2]);
        b.box(0.26, 0.04, 1.9, 0x4a4c50, { p: [x - 0.06, s > 0 ? 1.5 : 1.95, -1.4] });
        for (let i = 0; i < 16; i++)
          if ((i * 7) % 5)
            b.box(0.17, 0.24 + (i % 4) * 0.02, 0.075, [0x4a4c50, 0x4a4c50, 0xcfc4b2, 0x6f7073, 0x4a4c50][(i * 3) % 5], {
              p: [x - 0.04, (s > 0 ? 1.52 : 1.97) + 0.13, -2.2 + i * 0.105],
            });
      }
    },
  ],
  corner: [
    (b, p) => {
      const [x, d] = CORNER,
        z = p.back + d;
      cyl(b, 0.15, 0.32, 0x8b8c8e, [x, 0.16, z], 0.2);
      cyl(b, 0.18, 0.02, 0x34363a, [x, 0.32, z]);
      cyl(b, 0.02, 0.4, 0x4a4c50, [x, 0.5, z]);
      bush(b, x, 0.55, z, 0.34, 0.75, 9, 3);
    },
    (b, p) => {
      const [x, d] = CORNER,
        z = p.back + d;
      soft(b, 0.72, 0.08, 0.56, 0xcfc4b2, [x, 0.05, z]);
      for (const [dx, y0, h] of [
        [-0.22, 0.05, 1.05],
        [0.22, 0.05, 0.66],
        [-0.12, 1.12, 0.48],
      ] as const) {
        cyl(b, 0.05, h, 0xb5aea3, [x + dx, y0 + h / 2, z]);
        for (let i = 0; i < h / 0.08 - 1; i++)
          b.add(new THREE.TorusGeometry(0.05, 0.007, 5, 14), 0x8b8c8e, {
            p: [x + dx, y0 + 0.06 + i * 0.08, z],
            r: [Math.PI / 2, 0, 0],
          });
      }
      soft(b, 0.46, 0.07, 0.42, 0xe9e5dc, [x + 0.2, 0.74, z]);
      soft(b, 0.5, 0.07, 0.46, 0xe9e5dc, [x - 0.16, 1.12, z]);
      soft(b, 0.44, 0.08, 0.42, 0xe9e5dc, [x - 0.12, 1.62, z]);
      cyl(b, 0.004, 0.24, 0xf7f6f3, [x + 0.34, 0.58, z + 0.16], 0.004, 5);
      ball(b, 0.04, 0x8b8c8e, [x + 0.34, 0.45, z + 0.16]);
    },
    (b, p) => {
      const [x, d] = CORNER,
        z = p.back + d;
      b.box(0.92, 0.66, 0.44, 0x34363a, { p: [x, 0.33, z] }).box(0.88, 0.5, 0.38, 0x8b8c8e, { p: [x, 0.94, z] });
      b.box(0.9, 0.05, 0.4, 0x1d1e20, { p: [x, 0.69, z] }).box(0.92, 0.07, 0.42, 0x1d1e20, { p: [x, 1.22, z] });
      b.box(0.86, 0.05, 0.02, 0xe0d9cc, { p: [x, 0.74, z + 0.19] });
      for (let i = 0; i < 6; i++) {
        const fx = x - 0.34 + i * 0.135,
          y = 0.88 + ((i * 7) % 5) * 0.06,
          c = [0x8b8c8e, 0xe0d9cc, 0x8b8c8e][i % 3];
        ball(b, 0.035, c, [fx, y, z + 0.195], [1.3, 0.8, 0.25]);
        b.add(new THREE.ConeGeometry(0.026, 0.045, 8), c, {
          p: [fx - 0.058, y, z + 0.195],
          r: [0, 0, -Math.PI / 2],
          s: [1, 1, 0.3],
        });
        if (i % 2)
          b.box(0.022, 0.2 + (i % 3) * 0.05, 0.012, 0x8b8c8e, { p: [fx + 0.06, 0.86, z + 0.192], r: [0, 0, 0.12] });
      }
    },
    (b, p) => {
      const [x, d] = CORNER,
        z = p.back + d + 0.08;
      b.box(0.72, 0.86, 0.6, 0x4a4c50, { p: [x, 0.43, z] })
        .box(0.72, 0.86, 0.34, 0x4a4c50, { p: [x, 1.24, z - 0.12] })
        .box(0.74, 0.24, 0.5, 0xcfc4b2, { p: [x, 1.76, z - 0.04] })
        .box(0.7, 0.06, 0.4, 0x1d1e20, { p: [x, 0.88, z + 0.18], r: [0.2, 0, 0] });
      cyl(b, 0.012, 0.12, 0xcfc4b2, [x - 0.18, 0.97, z + 0.2]);
      ball(b, 0.035, 0x6f7073, [x - 0.18, 1.04, z + 0.2]);
      for (let i = 0; i < 4; i++)
        cyl(b, 0.03, 0.03, [0x6f7073, 0x8b8c8e, 0x8b8c8e, 0xcfc4b2][i], [
          x + 0.03 + (i % 2) * 0.12,
          0.925 - Math.floor(i / 2) * 0.012,
          z + 0.14 + Math.floor(i / 2) * 0.1,
        ]);
      b.box(0.14, 0.2, 0.02, 0x1d1e20, { p: [x, 0.45, z + 0.31] });
    },
  ],
  rug: [
    (b) => {
      b.box(2.9, 0.02, 2.3, 0x8b8c8e, { p: [-0.5, 0.01, Z] }).box(2.6, 0.022, 2, 0xb5aea3, { p: [-0.5, 0.012, Z] });
    },
    (b) => {
      [0xe0d9cc, 0xb5aea3, 0xe9e5dc, 0xcfc4b2].forEach((c, i) =>
        cyl(b, 1.36 - i * 0.32, 0.02, c, [-0.55, 0.01 + i * 0.003, Z], 1.36 - i * 0.32, 48),
      );
    },
    (b) => {
      b.box(2.9, 0.02, 2.3, 0x34363a, { p: [-0.5, 0.01, Z] });
      for (let i = 0; i < 6; i++)
        for (let k = 0; k < 5; k++)
          if ((i + k) % 2)
            b.add(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 4), [0xb5aea3, 0xe9e5dc, 0x6f7073][(i * 2 + k) % 3], {
              p: [-1.68 + i * 0.47, 0.014, Z - 0.88 + k * 0.44],
            });
    },
    (b) => {
      cyl(b, 1.3, 0.05, 0xf7f6f3, [-0.55, 0.025, Z], 1.27, 44);
      const pad = (x: number, z: number, r: number, k = 1) =>
        b.add(new THREE.CylinderGeometry(r, r, 0.02, 28), 0xb5aea3, { p: [-0.55 + x, 0.052, Z + z], s: [1, 1, k] });
      pad(0, 0.32, 0.5, 0.82);
      pad(-0.72, -0.16, 0.2, 1.2);
      pad(-0.28, -0.6, 0.22, 1.2);
      pad(0.28, -0.6, 0.22, 1.2);
      pad(0.72, -0.16, 0.2, 1.2);
    },
  ],
};
/** 猫がくつろぐ所 [x, 高さ, z]。キャットタワーがあれば、その上 */
export const perch = (corner: number, back: number): V3 =>
  corner === 1 ? [CORNER[0] - 0.12, 1.66, back + CORNER[1]] : [-0.35, 0.03, -0.35];
