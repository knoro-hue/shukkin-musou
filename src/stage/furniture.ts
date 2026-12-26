import * as THREE from 'three';
import type { SlotId } from '../config/room';
import type { GeoBag } from '../render/geo';
import { bush } from './office';

type V3 = [number, number, number];
/** 部屋の大きさ。half は左右の壁、back は奥の壁 */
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
/** ベッドの土台・敷布団・掛け布団・枕。右奥に置く */
const bedAt = (p: Place): [number, number] => [p.half - 0.62, p.back + 1.1];
const sleep = (b: GeoBag, p: Place, quilt: number, fold: number, h = 0.42) => {
  const [x, z] = bedAt(p);
  soft(b, 1.1, 0.2, 2.02, 0xfafafa, [x, h, z]);
  soft(b, 1.18, 0.15, 1.35, quilt, [x, h + 0.1, z + 0.33]);
  soft(b, 1.2, 0.09, 0.28, fold, [x, h + 0.17, z - 0.3]);
  soft(b, 0.72, 0.15, 0.42, 0xffffff, [x, h + 0.16, z - 0.72], [0.14, 0, 0]);
};
const CORNER: [number, number] = [-1.42, 0.42];

/** 場所ごとの家具の形。順番は config/room.ts と同じ。壁紙と床は home.ts が塗る */
export const SHAPES: Record<Exclude<SlotId, 'wall' | 'floor' | 'decor'>, Build[]> = {
  sofa: [
    (b) => couch(b, 0xb8644a, 0xd0785a, 0xf0d890, 0x5a3a24),
    (b) => couch(b, 0x3c6a92, 0x5088b0, 0xf4f0e4, 0xc8965a, { back: 0.8, arm: 0.5 }),
    (b) => {
      couch(b, 0x4a2a1c, 0x6a3c26, 0xc89a4c, 0x1c1614, { back: 0.92, arm: 0.6 });
      for (const s of [1, -1])
        for (let i = 0; i < 6; i++)
          ball(b, 0.014, 0xe0b050, [0.69, 0.66 + (i % 2) * 0.14, Z + s * (0.24 + Math.floor(i / 2) * 0.24)]);
    },
    (b) => {
      couch(b, 0x8a5a9a, 0xb488c0, 0xffe0a0, 0xd8a83a, { back: 0.84, arm: 0.46 });
      // 背もたれの両端が、猫の耳
      for (const s of [1, -1])
        b.add(new THREE.ConeGeometry(0.16, 0.28, 14), 0x8a5a9a, { p: [0.9, 0.94, Z + s * 0.78], s: [0.55, 1, 1] });
    },
  ],
  bed: [
    (b, p) => {
      const [x, z] = bedAt(p);
      b.box(1.15, 0.3, 2.1, 0x9a6a40, { p: [x, 0.19, z] }).box(1.18, 0.78, 0.07, 0x8a5a34, {
        p: [x, 0.39, p.back + 0.05],
      });
      sleep(b, p, 0x5a8ac0, 0x86aed8);
    },
    (b, p) => {
      const [x, z] = bedAt(p);
      soft(b, 1.2, 0.34, 2.14, 0x5c6470, [x, 0.2, z]);
      soft(b, 1.24, 0.95, 0.16, 0x6c7480, [x, 0.5, p.back + 0.09]);
      sleep(b, p, 0xe8e4da, 0x9cb49a, 0.46);
      soft(b, 0.5, 0.14, 0.34, 0x9cb49a, [x, 0.68, z - 0.5], [0.3, 0, 0]);
    },
    (b, p) => {
      const [x, z] = bedAt(p);
      b.box(1.22, 0.3, 2.16, 0xc89a62, { p: [x, 0.16, z] }).box(1.12, 0.04, 2.06, 0xb8bc7c, { p: [x, 0.33, z] });
      for (const s of [1, -1]) b.box(0.05, 0.05, 2.06, 0x3c5a3c, { p: [x + s * 0.54, 0.335, z] });
      sleep(b, p, 0x2f4a78, 0xf0ece0, 0.42);
    },
    (b, p) => {
      const [x, z] = bedAt(p);
      soft(b, 1.22, 0.32, 2.14, 0xf0e2c8, [x, 0.2, z]);
      for (const sx of [1, -1])
        for (const sz of [1, -1]) {
          cyl(b, 0.032, 2.05, 0xd8a83a, [x + sx * 0.57, 1.03, z + sz * 1.02]);
          ball(b, 0.055, 0xe8c050, [x + sx * 0.57, 2.08, z + sz * 1.02]);
          // 四隅に束ねた幕
          for (let i = 0; i < 3; i++)
            cyl(
              b,
              0.075 - i * 0.012,
              1.45,
              0xb83a50,
              [x + sx * (0.53 - i * 0.055), 1.28, z + sz * (0.96 - i * 0.05)],
              0.045,
            );
        }
      b.box(1.26, 0.2, 2.16, 0xc84a60, { p: [x, 2.02, z] }).box(1.3, 0.03, 2.2, 0xe8c050, { p: [x, 1.92, z] });
      sleep(b, p, 0xc84a60, 0xf4e4c0, 0.46);
    },
  ],
  media: [
    (b, p) => {
      const x = -p.half;
      b.box(0.45, 0.42, 1.7, 0x8a5a34, { p: [x + 0.28, 0.21, -1.5] })
        .box(0.07, 0.8, 1.35, 0x20242c, { p: [x + 0.24, 0.88, -1.5] })
        .box(0.02, 0.7, 1.26, 0x2a4a78, { p: [x + 0.276, 0.89, -1.5] })
        .box(0.2, 0.03, 0.5, 0x30343c, { p: [x + 0.26, 0.44, -1.5] })
        .box(0.06, 0.1, 0.1, 0x30343c, { p: [x + 0.24, 0.48, -1.5] })
        .box(0.26, 0.07, 0.3, 0xf0f0f0, { p: [x + 0.34, 0.46, -0.95] })
        .box(0.47, 0.03, 1.74, 0xb07a48, { p: [x + 0.28, 0.42, -1.5] });
      // 引き戸と取っ手
      for (const s of [1, -1])
        b.box(0.02, 0.3, 0.78, 0xa87040, { p: [x + 0.51, 0.22, -1.5 + s * 0.41] }).box(0.02, 0.1, 0.025, 0xe0b050, {
          p: [x + 0.525, 0.24, -1.5 + s * 0.08],
        });
    },
    (b, p) => {
      const x = -p.half;
      b.box(0.72, 0.05, 1.75, 0xc89a62, { p: [x + 0.42, 0.74, -1.5] });
      for (const s of [1, -1]) b.box(0.6, 0.72, 0.05, 0x3a4048, { p: [x + 0.42, 0.36, -1.5 + s * 0.8] });
      b.box(0.05, 0.52, 0.92, 0x20242c, { p: [x + 0.25, 1.12, -1.5] })
        .box(0.18, 0.03, 0.26, 0x30343c, { p: [x + 0.26, 0.78, -1.5] })
        .box(0.05, 0.14, 0.05, 0x30343c, { p: [x + 0.24, 0.84, -1.5] })
        .box(0.17, 0.025, 0.46, 0xf0f0f0, { p: [x + 0.58, 0.78, -1.5] })
        .box(0.44, 0.46, 0.2, 0xe8ecf0, { p: [x + 0.4, 0.23, -0.9] });
      cyl(b, 0.09, 0.025, 0xe8b850, [x + 0.35, 0.78, -2.15]);
      cyl(b, 0.014, 0.42, 0xe8b850, [x + 0.35, 0.98, -2.15]);
      cyl(b, 0.13, 0.15, 0xe8b850, [x + 0.43, 1.2, -2.15], 0.05, 18, [0, 0, 0.5]);
      cyl(b, 0.05, 0.11, 0xd84a3a, [x + 0.6, 0.82, -1.05]);
      // 椅子
      cyl(b, 0.26, 0.04, 0x30343c, [x + 1.02, 0.04, -1.5]);
      cyl(b, 0.03, 0.4, 0x8a9098, [x + 1.02, 0.24, -1.5]);
      soft(b, 0.46, 0.1, 0.46, 0x3a5a86, [x + 1.02, 0.46, -1.5]);
      soft(b, 0.09, 0.5, 0.42, 0x3a5a86, [x + 1.26, 0.78, -1.5], [0, 0, -0.1]);
    },
    (b, p) => {
      const x = -p.half;
      b.box(0.42, 0.34, 2.3, 0x23262c, { p: [x + 0.26, 0.17, -1.4] })
        .box(0.06, 1.26, 2.16, 0x14161a, { p: [x + 0.12, 1.22, -1.4] })
        .box(0.24, 0.09, 1.1, 0x3a4048, { p: [x + 0.28, 0.4, -1.4] });
      for (const s of [1, -1]) {
        b.box(0.26, 1, 0.24, 0x2c2420, { p: [x + 0.2, 0.5, -1.4 + s * 1.34] });
        for (const y of [0.4, 0.75])
          cyl(b, 0.085, 0.03, 0x8a9098, [x + 0.34, y, -1.4 + s * 1.34], 0.085, 20, [0, 0, Math.PI / 2]);
      }
    },
    (b, p) => {
      const x = -p.half + 0.24;
      b.box(0.4, 0.62, 2, 0x7a4e2c, { p: [x, 0.31, -1.4] });
      for (let i = 0; i < 30; i++)
        b.box(
          0.3,
          0.32 + (i % 3) * 0.02,
          0.045,
          [0xd04040, 0x3a6ad0, 0xe8d8a8, 0x40a060, 0xe89a40, 0x3a3a48][(i * 5) % 6],
          {
            p: [x + 0.07, 0.32, -2.28 + i * 0.061],
          },
        );
      b.box(0.36, 0.12, 0.5, 0x5a3420, { p: [x, 0.68, -1.4] });
      cyl(b, 0.17, 0.02, 0x14161a, [x - 0.01, 0.755, -1.42], 0.17, 28);
      cyl(b, 0.055, 0.024, 0xd84a3a, [x - 0.01, 0.757, -1.42], 0.055, 20);
      cyl(b, 0.012, 0.2, 0xc8ccd4, [x + 0.12, 0.79, -1.24], 0.012, 8, [1.4, 0, 0.3]);
      for (const s of [1, -1]) {
        b.box(0.32, 0.5, 0.32, 0x4a2c1a, { p: [x, 0.87, -1.4 + s * 0.72] });
        cyl(b, 0.11, 0.03, 0xd8c8a0, [x + 0.165, 0.8, -1.4 + s * 0.72], 0.11, 22, [0, 0, Math.PI / 2]);
        cyl(b, 0.05, 0.03, 0xd8c8a0, [x + 0.165, 1.02, -1.4 + s * 0.72], 0.05, 18, [0, 0, Math.PI / 2]);
        b.box(0.26, 0.04, 1.9, 0x7a4e2c, { p: [x - 0.06, s > 0 ? 1.5 : 1.95, -1.4] });
        for (let i = 0; i < 16; i++)
          if ((i * 7) % 5)
            b.box(0.17, 0.24 + (i % 4) * 0.02, 0.075, [0x8a3030, 0x2a5a8a, 0xe0c890, 0x3a7a50, 0x5a4a7a][(i * 3) % 5], {
              p: [x - 0.04, (s > 0 ? 1.52 : 1.97) + 0.13, -2.2 + i * 0.105],
            });
      }
    },
  ],
  corner: [
    (b, p) => {
      const [x, d] = CORNER,
        z = p.back + d;
      cyl(b, 0.15, 0.32, 0xd87a4c, [x, 0.16, z], 0.2);
      cyl(b, 0.18, 0.02, 0x4a3020, [x, 0.32, z]);
      cyl(b, 0.02, 0.4, 0x7a5030, [x, 0.5, z]);
      bush(b, x, 0.55, z, 0.34, 0.75, 9, 3);
    },
    (b, p) => {
      const [x, d] = CORNER,
        z = p.back + d;
      soft(b, 0.72, 0.08, 0.56, 0xd8c0a0, [x, 0.05, z]);
      for (const [dx, y0, h] of [
        [-0.22, 0.05, 1.05],
        [0.22, 0.05, 0.66],
        [-0.12, 1.12, 0.48],
      ] as const) {
        cyl(b, 0.05, h, 0xc8a070, [x + dx, y0 + h / 2, z]);
        for (let i = 0; i < h / 0.08 - 1; i++)
          b.add(new THREE.TorusGeometry(0.05, 0.007, 5, 14), 0xa88050, {
            p: [x + dx, y0 + 0.06 + i * 0.08, z],
            r: [Math.PI / 2, 0, 0],
          });
      }
      soft(b, 0.46, 0.07, 0.42, 0xf0e4d0, [x + 0.2, 0.74, z]);
      soft(b, 0.5, 0.07, 0.46, 0xf0e4d0, [x - 0.16, 1.12, z]);
      soft(b, 0.44, 0.08, 0.42, 0xf0e4d0, [x - 0.12, 1.62, z]);
      cyl(b, 0.004, 0.24, 0xffffff, [x + 0.34, 0.58, z + 0.16], 0.004, 5);
      ball(b, 0.04, 0xe86098, [x + 0.34, 0.45, z + 0.16]);
    },
    (b, p) => {
      const [x, d] = CORNER,
        z = p.back + d;
      b.box(0.92, 0.66, 0.44, 0x3a2c24, { p: [x, 0.33, z] }).box(0.88, 0.5, 0.38, 0x3a9ad0, { p: [x, 0.94, z] });
      b.box(0.9, 0.05, 0.4, 0x23262c, { p: [x, 0.69, z] }).box(0.92, 0.07, 0.42, 0x23262c, { p: [x, 1.22, z] });
      b.box(0.86, 0.05, 0.02, 0xe8d8a8, { p: [x, 0.74, z + 0.19] });
      for (let i = 0; i < 6; i++) {
        const fx = x - 0.34 + i * 0.135,
          y = 0.88 + ((i * 7) % 5) * 0.06,
          c = [0xff8030, 0xffd840, 0xf05060][i % 3];
        ball(b, 0.035, c, [fx, y, z + 0.195], [1.3, 0.8, 0.25]);
        b.add(new THREE.ConeGeometry(0.026, 0.045, 8), c, {
          p: [fx - 0.058, y, z + 0.195],
          r: [0, 0, -Math.PI / 2],
          s: [1, 1, 0.3],
        });
        if (i % 2)
          b.box(0.022, 0.2 + (i % 3) * 0.05, 0.012, 0x3cb060, { p: [fx + 0.06, 0.86, z + 0.192], r: [0, 0, 0.12] });
      }
    },
    (b, p) => {
      const [x, d] = CORNER,
        z = p.back + d + 0.08;
      b.box(0.72, 0.86, 0.6, 0x5a2a8a, { p: [x, 0.43, z] })
        .box(0.72, 0.86, 0.34, 0x5a2a8a, { p: [x, 1.24, z - 0.12] })
        .box(0.74, 0.24, 0.5, 0xffd23c, { p: [x, 1.76, z - 0.04] })
        .box(0.7, 0.06, 0.4, 0x23262c, { p: [x, 0.88, z + 0.18], r: [0.2, 0, 0] });
      cyl(b, 0.012, 0.12, 0xc8ccd4, [x - 0.18, 0.97, z + 0.2]);
      ball(b, 0.035, 0xe83c2c, [x - 0.18, 1.04, z + 0.2]);
      for (let i = 0; i < 4; i++)
        cyl(b, 0.03, 0.03, [0xe83c2c, 0x3ca0e8, 0x58c070, 0xffd23c][i], [
          x + 0.03 + (i % 2) * 0.12,
          0.925 - Math.floor(i / 2) * 0.012,
          z + 0.14 + Math.floor(i / 2) * 0.1,
        ]);
      b.box(0.14, 0.2, 0.02, 0x23262c, { p: [x, 0.45, z + 0.31] });
    },
  ],
  rug: [
    (b) => {
      b.box(2.9, 0.02, 2.3, 0x6f9a7c, { p: [-0.5, 0.01, Z] }).box(2.6, 0.022, 2, 0x86b092, { p: [-0.5, 0.012, Z] });
    },
    (b) => {
      [0xe8d8c0, 0xd0a878, 0xf0e4d0, 0xd8b890].forEach((c, i) =>
        cyl(b, 1.36 - i * 0.32, 0.02, c, [-0.55, 0.01 + i * 0.003, Z], 1.36 - i * 0.32, 48),
      );
    },
    (b) => {
      b.box(2.9, 0.02, 2.3, 0x23406a, { p: [-0.5, 0.01, Z] });
      for (let i = 0; i < 6; i++)
        for (let k = 0; k < 5; k++)
          if ((i + k) % 2)
            b.add(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 4), [0xe89a40, 0xf0e4d0, 0xd8503a][(i * 2 + k) % 3], {
              p: [-1.68 + i * 0.47, 0.014, Z - 0.88 + k * 0.44],
            });
    },
    (b) => {
      cyl(b, 1.3, 0.05, 0xfff0ec, [-0.55, 0.025, Z], 1.27, 44);
      const pad = (x: number, z: number, r: number, k = 1) =>
        b.add(new THREE.CylinderGeometry(r, r, 0.02, 28), 0xf08aa0, { p: [-0.55 + x, 0.052, Z + z], s: [1, 1, k] });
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
