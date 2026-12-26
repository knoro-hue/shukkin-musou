import * as THREE from 'three';
import type { PropKind } from '../config/stages';
import { GeoBag } from '../render/geo';
import { copierBag } from '../render/models';
import { officeChair } from './office';

export interface PropSpec {
  name: string;
  w: number;
  d: number;
  h: number;
  hp: number;
  cost: number;
  color: number;
  solid: boolean;
  geo: () => THREE.BufferGeometry;
}
const cyl = (a: number, b: number, h: number, n = 8) => new THREE.CylinderGeometry(a, b, h, n);

/** 壊せる備品。w/d は当たり判定、cost は損壊額（円） */
export const PROPS: Record<PropKind, PropSpec> = {
  desk: {
    name: '事務机',
    w: 1.7,
    d: 0.8,
    h: 0.75,
    hp: 26,
    cost: 48000,
    color: 0xb8bcc4,
    solid: true,
    geo: () =>
      new GeoBag()
        .box(1.7, 0.07, 0.8, 0xd8dade, { p: [0, 0.74, 0] })
        .box(0.42, 0.68, 0.7, 0x9aa2ae, { p: [0.6, 0.36, 0] })
        .box(0.07, 0.7, 0.7, 0x9aa2ae, { p: [-0.78, 0.36, 0] })
        .box(0.32, 0.04, 0.22, 0xffffff, { p: [-0.45, 0.8, 0.1], r: [0, 0.3, 0] })
        .box(0.32, 0.12, 0.22, 0xf0ead0, { p: [0.55, 0.84, -0.1] })
        .build(),
  },
  monitor: {
    name: 'モニター',
    w: 0.7,
    d: 0.2,
    h: 1.35,
    hp: 9,
    cost: 32000,
    color: 0x60c8ff,
    solid: false,
    geo: () =>
      new GeoBag()
        .box(0.72, 0.46, 0.06, 0x20242c, { p: [0, 1.15, -0.1] })
        .box(0.64, 0.38, 0.03, 0x70d0ff, { p: [0, 1.15, -0.06] })
        .box(0.1, 0.2, 0.06, 0x404850, { p: [0, 0.86, -0.1] })
        .build(),
  },
  shelf: {
    name: '書類棚',
    w: 1.5,
    d: 0.55,
    h: 2.0,
    hp: 34,
    cost: 65000,
    color: 0xa8b0ba,
    solid: true,
    geo: () => {
      const g = new GeoBag().box(1.5, 2.0, 0.5, 0x8a939e, { p: [0, 1, 0] });
      for (let r = 0; r < 4; r++) {
        g.box(1.36, 0.38, 0.06, 0x2c323a, { p: [0, 0.28 + r * 0.48, 0.24] });
        for (let i = 0; i < 7; i++)
          g.box(0.13, 0.32, 0.07, [0xd04040, 0x3a6ad0, 0xe8e0c8, 0x40a060][(i + r) % 4], {
            p: [-0.56 + i * 0.185, 0.27 + r * 0.48, 0.27],
          });
      }
      return g.build();
    },
  },
  plant: {
    name: '観葉植物',
    w: 0.6,
    d: 0.6,
    h: 1.4,
    hp: 12,
    cost: 9800,
    color: 0x3aa050,
    solid: true,
    geo: () => {
      const g = new GeoBag().add(cyl(0.26, 0.2, 0.45), 0xe8e4dc, { p: [0, 0.23, 0] });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.28;
        g.box(0.1, 0.9, 0.03, i % 2 ? 0x2f9048 : 0x46b060, {
          p: [Math.sin(a) * 0.22, 0.85, Math.cos(a) * 0.22],
          r: [Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5],
        });
      }
      return g.build();
    },
  },
  copier: {
    name: '複合機',
    w: 1.0,
    d: 0.8,
    h: 1.0,
    hp: 44,
    cost: 980000,
    color: 0xe4e6ea,
    solid: true,
    geo: () => copierBag().build(),
  },
  counter: {
    name: '受付カウンター',
    w: 3.0,
    d: 0.9,
    h: 1.05,
    hp: 60,
    cost: 240000,
    color: 0xc08a50,
    solid: true,
    geo: () =>
      new GeoBag()
        .box(3.0, 0.95, 0.8, 0x8a5a34, { p: [0, 0.48, 0] })
        .box(3.15, 0.09, 0.95, 0xf0e8dc, { p: [0, 1.0, 0] })
        .box(2.6, 0.5, 0.05, 0xd8a860, { p: [0, 0.5, 0.41] })
        .box(0.3, 0.2, 0.2, 0x20242c, { p: [0.9, 1.14, 0] })
        .build(),
  },
  cone: {
    name: '三角コーン',
    w: 0.4,
    d: 0.4,
    h: 0.7,
    hp: 5,
    cost: 1200,
    color: 0xff5a10,
    solid: false,
    geo: () =>
      new GeoBag()
        .add(new THREE.ConeGeometry(0.2, 0.7, 10), 0xff5a10, { p: [0, 0.4, 0] })
        .add(cyl(0.135, 0.165, 0.11, 10), 0xffffff, { p: [0, 0.38, 0] })
        .box(0.46, 0.06, 0.46, 0xd04808, { p: [0, 0.03, 0] })
        .build(),
  },
  chair: {
    name: '椅子',
    w: 0.6,
    d: 0.6,
    h: 0.9,
    hp: 8,
    cost: 18000,
    color: 0x3060a0,
    solid: false,
    geo: () => officeChair().build(),
  },
  table: {
    name: '会議机',
    w: 2.6,
    d: 3.4,
    h: 0.75,
    hp: 70,
    cost: 160000,
    color: 0xb88a5c,
    solid: true,
    geo: () => {
      const g = new GeoBag()
        .box(2.6, 0.08, 3.4, 0xc89a68, { p: [0, 0.74, 0] })
        .box(2.66, 0.05, 3.46, 0x8a5a34, { p: [0, 0.69, 0] })
        .box(1.4, 0.68, 0.14, 0x8a5a34, { p: [0, 0.34, 1.1] })
        .box(1.4, 0.68, 0.14, 0x8a5a34, { p: [0, 0.34, -1.1] });
      for (const [x, z, r] of [
        [-0.9, 0.5, 0.1],
        [0.9, 0.2, -0.2],
        [0, 1.2, 0],
        [0.1, -1.2, 0.1],
      ])
        g.box(0.24, 0.015, 0.34, 0xffffff, { p: [x, 0.79, z], r: [0, r, 0] });
      return g.build();
    },
  },
  crate: {
    name: 'ジャンク品の箱',
    w: 1.1,
    d: 0.9,
    h: 0.9,
    hp: 16,
    cost: 8800,
    color: 0xc89858,
    solid: true,
    geo: () =>
      new GeoBag()
        .box(1.1, 0.7, 0.9, 0xc89858, { p: [0, 0.35, 0] })
        .box(0.14, 0.72, 0.92, 0xe8d0a0, { p: [0, 0.36, 0] })
        .box(0.4, 0.3, 0.35, 0x40464e, { p: [-0.25, 0.84, 0.1], r: [0, 0.4, 0] })
        .box(0.35, 0.22, 0.4, 0x5a8a5a, { p: [0.28, 0.8, -0.1], r: [0, -0.3, 0.1] })
        .build(),
  },
};
