import * as THREE from 'three';
import type { BossId } from '../config/bosses';
import type { EnemyId } from '../config/enemies';
import { lookName, type HeroId, type OutfitId } from '../config/heroes';
import { KINDS } from '../config/arms';
import type { GearId, WeaponId } from '../config/weapons';
import { GeoBag, type PartOpt } from './geo';
import { figure } from './figure';
import { RigBuilder, type BoneDefs, type CharModel } from './rig';

const cyl = (r0: number, r1: number, h: number, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);
const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const PI = Math.PI;

/** 選んだ主人公。胸の社員証が目印 */
export const heroModel = (id: HeroId, outfit: OutfitId = 'vest') =>
  figure({
    key: lookName(id, outfit),
    scale: 1.14,
    extra: (b) => {
      b.box('torso', 0.05, 0.034, 0.006, 0xffffff, { p: [-0.115, 0.27, 0.127] }).box(
        'torso',
        0.05,
        0.01,
        0.008,
        0xc81e28,
        { p: [-0.115, 0.283, 0.127] },
      );
    },
  });

export function enemyModel(id: EnemyId): CharModel {
  if (id === 'tout')
    return figure({
      key: id,
      scale: 1.14,
      cap: 0xb81f24,
      sporty: true,
      extra: (b) => {
        b.box('torso', 0.24, 0.2, 0.012, 0xc01f4a, { p: [0, 0.12, 0.178] }).box('torso', 0.19, 0.05, 0.016, 0xffe9a0, {
          p: [0, 0.14, 0.18],
        });
        b.add('handR', cyl(0.014, 0.014, 0.95, 7), 0xa87848, { p: [0, -0.33, 0.28], r: [PI / 2, 0, 0] });
        b.box('handR', 0.46, 0.03, 0.34, 0xfff6d0, { p: [0, -0.33, 0.8] })
          .box('handR', 0.36, 0.036, 0.08, 0xe02020, { p: [0, -0.33, 0.86] })
          .box('handR', 0.3, 0.036, 0.03, 0x202020, { p: [0, -0.33, 0.74] });
      },
    });
  if (id === 'phone')
    return figure({
      key: id,
      scale: 1.12,
      extra: (b) => {
        b.box('handL', 0.078, 0.012, 0.155, 0x101418, { p: [-0.02, -0.36, 0.05] }).box(
          'handL',
          0.068,
          0.016,
          0.138,
          0x7ff0ff,
          { p: [-0.02, -0.361, 0.05] },
        );
        b.add('head', new THREE.TorusGeometry(0.118, 0.009, 6, 20, PI), 0xf2f2f2, {
          p: [0, 0.145, 0.012],
          s: [1, 1.12, 1],
        });
        for (const s of [1, -1])
          b.add('head', cyl(0.036, 0.036, 0.034, 14), 0xff7a4a, { p: [0.112 * s, 0.125, 0.012], r: [0, 0, PI / 2] });
      },
    });
  // 残業の亡霊に取り憑かれた社員。背後に亡霊が乗る
  const paper = id === 'ghostPaper';
  return figure({
    key: id,
    scale: 1.14,
    glasses: paper,
    extra: (b) => {
      const g = 0xb48cff;
      b.add('head', sph(0.12, 12, 9), g, { p: [0, 0.47, -0.09], s: [1.25, 1.25, 1.25] }).add(
        'head',
        new THREE.ConeGeometry(0.108, 0.24, 12),
        g,
        { p: [0, 0.32, -0.16], r: [PI + 0.4, 0, 0], s: [1.25, 1.1, 1.25] },
      );
      for (const s of [1, -1])
        b.add('head', sph(0.022, 7, 6), 0x1a0830, { p: [0.054 * s, 0.49, 0.048], s: [1, 1.5, 0.6] }).add(
          'head',
          sph(0.042, 8, 6),
          g,
          { p: [0.17 * s, 0.43, -0.03] },
        );
      b.add('head', sph(0.024, 7, 6), 0x1a0830, { p: [0, 0.425, 0.052], s: [1.2, 0.8, 0.5] });
      if (paper)
        for (let i = 0; i < 5; i++)
          b.box('handL', 0.2, 0.012, 0.28, i % 2 ? 0xffffff : 0xe4e0d0, {
            p: [0, -0.35 + i * 0.015, 0.08],
            r: [0, i * 0.16, 0],
          });
      else
        b.box('handR', 0.075, 0.25, 0.36, 0x4e2f1a, { p: [0, -0.5, 0] })
          .box('handR', 0.08, 0.02, 0.3, 0x2c180c, { p: [0, -0.44, 0] })
          .add('handR', new THREE.TorusGeometry(0.05, 0.01, 5, 10, PI), 0x2c180c, {
            p: [0, -0.375, 0],
            r: [0, PI / 2, 0],
          });
    },
  });
}

const ROBOT: BoneDefs = {
  hips: { p: [0, 0.8, 0] },
  torso: { parent: 'hips', p: [0, 0.1, 0] },
  head: { parent: 'torso', p: [0, 2.0, 0.1] },
  armL1: { parent: 'torso', p: [1.05, 1.65, 0.1] },
  armL2: { parent: 'armL1', p: [0, -1.0, 0] },
  armR1: { parent: 'torso', p: [-1.05, 1.65, 0.1] },
  armR2: { parent: 'armR1', p: [0, -1.0, 0] },
  armA1: { parent: 'torso', p: [0.85, 1.75, -0.35] },
  armA2: { parent: 'armA1', p: [0, -0.9, 0] },
  armB1: { parent: 'torso', p: [-0.85, 1.75, -0.35] },
  armB2: { parent: 'armB1', p: [0, -0.9, 0] },
};

function robot(): CharModel {
  const b = new RigBuilder(ROBOT),
    steel = 0x8a94a0,
    dark = 0x4a505c,
    red = 0xd81818,
    gold = 0xd8a83a;
  b.box('hips', 1.3, 0.5, 0.9, dark);
  for (const s of [1, -1])
    b.box('hips', 0.5, 0.7, 0.9, steel, { p: [0.5 * s, -0.42, 0] }).box('hips', 0.6, 0.16, 1.15, dark, {
      p: [0.5 * s, -0.72, 0.08],
    });
  // 書類棚の胴
  b.box('torso', 1.75, 1.85, 1.05, steel, { p: [0, 0.98, 0] });
  for (let r = 0; r < 4; r++)
    for (const s of [1, -1]) {
      const open = (r + (s > 0 ? 1 : 0)) % 3 === 0 ? 0.16 : 0;
      b.box('torso', 0.78, 0.38, 0.12, 0xb0b8c2, { p: [0.42 * s, 0.32 + r * 0.44, 0.55 + open] });
      b.box('torso', 0.26, 0.06, 0.08, dark, { p: [0.42 * s, 0.34 + r * 0.44, 0.64 + open] });
      if (open) b.box('torso', 0.6, 0.18, 0.12, 0xf6f0dc, { p: [0.42 * s, 0.52 + r * 0.44, 0.6] });
    }
  b.box('torso', 2.1, 0.22, 1.2, gold, { p: [0, 1.96, 0] });
  // シュレッダーの口を持つ頭
  b.box('head', 0.95, 0.62, 0.72, dark, { p: [0, 0.4, 0] });
  b.box('head', 0.8, 0.13, 0.1, 0x100808, { p: [0, 0.2, 0.36] });
  for (let i = 0; i < 7; i++)
    b.box('head', 0.05, 0.12, 0.08, 0xe8ecf0, { p: [-0.33 + i * 0.11, 0.2, 0.4], r: [0, 0, i % 2 ? 0.2 : -0.2] });
  for (let i = 0; i < 6; i++)
    b.box('head', 0.07, 0.42, 0.02, 0xffffff, {
      p: [-0.28 + i * 0.11, -0.05, 0.42],
      r: [0.1 * (i % 3), 0, 0.08 * ((i % 3) - 1)],
    });
  for (const s of [1, -1]) {
    b.box('head', 0.24, 0.11, 0.06, 0xff3020, { p: [0.23 * s, 0.5, 0.37], r: [0, 0, 0.3 * s] });
    b.add('head', new THREE.ConeGeometry(0.12, 0.6, 6), gold, { p: [0.5 * s, 0.85, 0], r: [0, 0, -0.5 * s] });
  }
  // 印鑑の腕
  const arm = (n: string, k: number) => {
    b.add(`${n}1`, sph(0.36 * k, 9, 7), gold);
    b.add(`${n}1`, cyl(0.19 * k, 0.23 * k, 1.0, 9), dark, { p: [0, -0.5, 0] });
    b.add(`${n}2`, sph(0.27 * k, 8, 6), steel);
    b.add(`${n}2`, cyl(0.22 * k, 0.3 * k, 0.5, 10), 0x7a3a20, { p: [0, -0.32, 0] });
    b.add(`${n}2`, cyl(0.5 * k, 0.5 * k, 0.55, 14), 0xa04a28, { p: [0, -0.8, 0] });
    b.add(`${n}2`, cyl(0.52 * k, 0.52 * k, 0.1, 14), red, { p: [0, -1.1, 0] });
    b.box(`${n}2`, 0.6 * k, 0.05, 0.1, 0xffe0d0, { p: [0, -1.15, 0] }).box(`${n}2`, 0.1, 0.05, 0.6 * k, 0xffe0d0, {
      p: [0, -1.15, 0],
    });
  };
  arm('armL', 1);
  arm('armR', 1);
  arm('armA', 0.78);
  arm('armB', 0.78);
  return b.build(1.15, 0.045, 3.9);
}

/** 戦っていないときの幹部の背丈。椅子に収まる大きさ */
const CALM = 1.22;
/** armed を外すと、顔や体を隠す武器と防具を持たない、ふだんの姿になる */
export function bossModel(id: BossId, armed = true): CharModel {
  const calm = armed ? {} : { variant: `${id}-calm`, scale: CALM };
  if (id === 'M')
    return figure({
      key: id,
      scale: 1.46,
      glasses: true,
      mustache: 0x9a9aa4,
      ...calm,
      extra: (b) => {
        [0xe04040, 0x3c78e0, 0x40b060, 0xe0b030, 0xa050d0].forEach((c, i) => {
          // 首から胸へ垂れる社員証のひも（左右2本がV字に下りる）
          for (const q of [1, -1]) {
            const x0 = (0.075 + i * 0.012) * q,
              x1 = -0.1 + i * 0.05,
              y0 = 0.47,
              y1 = 0.25 + (i % 2) * 0.06,
              z0 = 0.085,
              z1 = 0.25,
              d = new THREE.Vector3(x1 - x0, y1 - y0, z1 - z0),
              e = new THREE.Euler().setFromQuaternion(
                new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()),
              );
            b.box('torso', 0.013, d.length(), 0.006, c, {
              line: 0.3,
              p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2 + 0.03],
              r: [e.x, e.y, e.z],
            });
          }
          const x = -0.1 + i * 0.05,
            y = 0.2 + (i % 2) * 0.06;
          b.box('torso', 0.072, 0.1, 0.01, 0xf8f8f8, { line: 0.4, p: [x, y, 0.262], r: [0, 0, (i - 2) * 0.1] })
            .box('torso', 0.072, 0.022, 0.013, c, { line: 0, p: [x, y + 0.036, 0.262], r: [0, 0, (i - 2) * 0.1] })
            .box('torso', 0.026, 0.032, 0.013, 0x806050, {
              line: 0,
              p: [x - 0.016, y, 0.262],
              r: [0, 0, (i - 2) * 0.1],
            });
        });
        if (!armed) return;
        // 背負ったホワイトボード
        b.box('torso', 1.2, 0.86, 0.04, 0x9aa2aa, { p: [0, 0.42, -0.24] }).box('torso', 1.13, 0.79, 0.055, 0xfbfbfb, {
          p: [0, 0.42, -0.24],
        });
        for (let i = 0; i < 4; i++)
          b.box('torso', 0.62 - i * 0.11, 0.028, 0.066, [0x2050d0, 0xd02020, 0x202020, 0x20a040][i], {
            p: [-0.14, 0.7 - i * 0.15, -0.24],
          });
        for (const s of [1, -1])
          b.box('torso', 0.045, 0.4, 0.016, 0x2a2420, { p: [0.17 * s, 0.27, 0.165], r: [-0.05, 0, 0.1 * s] });
      },
    });
  if (id === 'C')
    return figure({
      key: id,
      scale: 1.38,
      glasses: true,
      ...calm,
      extra: (b) => {
        if (!armed) return;
        // 電卓の盾。左の前腕に沿わせ、手の甲の側へ向ける
        const Q = 0.74,
          p = (x: number, y: number, z: number): [number, number, number] => [0.05 - z * Q, x * Q - 0.12, y * Q],
          plate = (w: number, t: number, h: number, c: number, x: number, y: number, z: number) =>
            b.box('armL2', t, w, h, c, { p: p(x, y, z) });
        plate(0.703, 0.067, 0.992, 0x23282f, -0.1, 0, -0.1);
        plate(0.659, 0.074, 0.947, 0x363d47, -0.1, 0, -0.1);
        plate(0.57, 0.037, 0.185, 0xa9cf92, -0.1, 0.44, -0.14);
        plate(0.192, 0.04, 0.037, 0x1c2a18, 0.1, 0.44, -0.14);
        for (let r = 0; r < 4; r++)
          for (let c = 0; c < 4; c++)
            plate(
              0.111,
              0.044,
              0.111,
              c === 3 ? 0xf07828 : r === 3 && c === 0 ? 0xd82028 : 0xdfe3e8,
              -0.4 + c * 0.2,
              0.18 - r * 0.2,
              -0.145,
            );
        // 赤ペンの槍
        b.add('handR', cyl(0.028, 0.028, 1.8, 12), 0xd01428, { p: [0, -0.33, 0.45], r: [PI / 2, 0, 0] })
          .add('handR', new THREE.ConeGeometry(0.028, 0.16, 12), 0xf0e0c0, { p: [0, -0.33, 1.43], r: [PI / 2, 0, 0] })
          .add('handR', cyl(0.032, 0.032, 0.22, 12), 0xf4f4f4, { p: [0, -0.33, -0.5], r: [PI / 2, 0, 0] });
      },
    });
  if (id === 'G')
    return figure({
      key: id,
      scale: 1.52,
      ...calm,
      extra: (b) => {
        if (!armed) return;
        // たすき・はちまき・巨大メガホン・ジャージの側線
        b.box('torso', 0.1, 0.56, 0.02, 0xf8f8f8, { p: [0, 0.25, 0.225], r: [-0.04, 0, 0.62] }).box(
          'torso',
          0.026,
          0.44,
          0.026,
          0xd82020,
          { line: 0, p: [0, 0.25, 0.226], r: [-0.04, 0, 0.62] },
        );
        b.add('head', cyl(0.099, 0.096, 0.026, 24), 0xfafafa, { p: [0, 0.196, 0.012], s: [0.95, 1, 1.1] }).add(
          'head',
          cyl(0.014, 0.014, 0.01, 12),
          0xd82020,
          { p: [0, 0.196, 0.118], r: [PI / 2, 0, 0] },
        );
        b.add('handR', cyl(0.32, 0.06, 0.8, 20), 0xe8b41c, { p: [0, -0.36, 0.44], r: [PI / 2, 0, 0] })
          .add('handR', cyl(0.335, 0.335, 0.05, 20), 0xd82c1c, { p: [0, -0.36, 0.84], r: [PI / 2, 0, 0] })
          .add('handR', cyl(0.27, 0.27, 0.054, 20), 0x2a1408, { p: [0, -0.36, 0.842], r: [PI / 2, 0, 0] });
      },
    });
  return robot();
}

/** 種類の色に置き換えながら組み立てる */
class Tinted extends GeoBag {
  constructor(private tint: Record<number, number>) {
    super();
  }
  add(g: THREE.BufferGeometry, color: number, o?: PartOpt, parent?: THREE.Matrix4, bone?: number) {
    return super.add(g, this.tint[color] ?? color, o, parent, bone);
  }
}
/** 育った武器に巻く金の輪の位置 [高さ, 太さ, 間隔]。10・20・30で1本ずつ増える */
const BAND: Partial<Record<WeaponId, [number, number, number]>> = {
  umbrella: [0.16, 0.03, 0.05],
  rulers: [0.05, 0.034, -0.05],
  harisen: [0.17, 0.046, -0.06],
  hammer: [0.66, 0.05, -0.07],
};
/** kind は武器の種類、tier は育ち具合（0〜3） */
export function weaponGeometry(id: WeaponId, kind = 0, tier = 0): THREE.BufferGeometry {
  const g = new Tinted(kind && id in KINDS ? KINDS[id as GearId][kind].tint : {}),
    band = BAND[id];
  if (band)
    for (let i = 0; i < tier; i++)
      g.add(new THREE.TorusGeometry(band[1], 0.011, 7, 16), i === 2 ? 0xfff2b0 : 0xf0c040, {
        p: [0, band[0] + band[2] * i, 0],
        r: [PI / 2, 0, 0],
      });
  else if (tier && (id === 'stapler' || id === 'cards'))
    for (let i = 0; i < tier; i++)
      g.box(id === 'stapler' ? 0.066 : 0.1, 0.018, id === 'stapler' ? 0.056 : 0.01, 0xf0c041 + i, {
        p: id === 'stapler' ? [0, 0.02 + i * 0.05, -0.075] : [0, 0.02 - i * 0.022, 0.012],
      });
  if (id === 'chair') {
    g.box(0.5, 0.1, 0.5, 0x3060a0, { p: [0, 0.45, 0] })
      .box(0.46, 0.5, 0.08, 0x3060a0, { p: [0, 0.8, -0.22] })
      .add(cyl(0.04, 0.04, 0.4, 6), 0x606870, { p: [0, 0.24, 0] });
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * PI * 2;
      g.box(0.06, 0.05, 0.3, 0x404850, { p: [Math.sin(a) * 0.15, 0.06, Math.cos(a) * 0.15], r: [0, a, 0] });
    }
  } else if (id === 'keyboard') {
    g.box(0.8, 0.06, 0.28, 0x2a2e36, { p: [0, 0.05, 0] });
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 8; c++)
        g.box(0.07, 0.05, 0.06, (r + c) % 5 === 0 ? 0xff6040 : 0xe8ecf0, {
          p: [-0.33 + c * 0.094, 0.09, -0.08 + r * 0.08],
        });
  } else if (id === 'monitor') {
    g.box(0.75, 0.48, 0.07, 0x20242c, { p: [0, 0.45, 0] })
      .box(0.67, 0.4, 0.03, 0x60c8ff, { p: [0, 0.45, 0.04] })
      .box(0.1, 0.2, 0.06, 0x404850, { p: [0, 0.13, 0] })
      .box(0.34, 0.04, 0.22, 0x404850, { p: [0, 0.03, 0] });
  } else if (id === 'umbrella') {
    g.add(cyl(0.016, 0.016, 1.16, 8), 0xc8ccd4, { p: [0, 0.52, 0] })
      .add(new THREE.CylinderGeometry(0.03, 0.062, 0.74, 10), 0x2c4a78, { p: [0, 0.66, 0], r: [PI, 0, 0] })
      .add(cyl(0.045, 0.045, 0.05, 10), 0xe8c040, { p: [0, 0.98, 0] })
      .add(cyl(0.024, 0.024, 0.2, 8), 0x8a5a34, { p: [0, 0.0, 0] })
      .add(new THREE.TorusGeometry(0.055, 0.02, 7, 12, PI), 0x8a5a34, { p: [0.055, -0.1, 0], r: [PI, 0, 0] });
  } else if (id === 'rulers') {
    g.add(cyl(0.024, 0.024, 0.18, 8), 0x2a3a4a, { p: [0, 0, 0] })
      .box(0.075, 0.72, 0.014, 0xdfe8f0, { p: [0, 0.45, 0] })
      .box(0.11, 0.03, 0.04, 0xe8c040, { p: [0, 0.1, 0] });
    for (let i = 0; i < 12; i++)
      g.box(i % 3 ? 0.02 : 0.034, 0.006, 0.018, 0x30404e, { p: [0.024, 0.16 + i * 0.053, 0] });
  } else if (id === 'stapler') {
    // 銃口は +y、上は -z
    g.box(0.06, 0.36, 0.05, 0xd8402c, { p: [0, 0.12, -0.075] })
      .box(0.05, 0.34, 0.035, 0x3a4450, { p: [0, 0.13, -0.025] })
      .box(0.05, 0.08, 0.17, 0x2a303a, { p: [0, -0.01, 0.06], r: [-0.25, 0, 0] })
      .box(0.04, 0.05, 0.03, 0xe8edf2, { p: [0, 0.31, -0.05] })
      .box(0.03, 0.06, 0.03, 0xffd23c, { p: [0, 0.24, -0.11] })
      .box(0.014, 0.05, 0.05, 0x8a94a0, { p: [0, 0.07, 0.03] });
  } else if (id === 'cards') {
    for (let i = 0; i < 4; i++)
      g.box(0.09, 0.055, 0.004, 0xffffff, {
        p: [0.012 * (i - 1.5), 0.05 + i * 0.004, i * 0.007],
        r: [0, 0, (i - 1.5) * 0.3],
      }).box(0.05, 0.007, 0.006, 0xc81e28, {
        p: [0.012 * (i - 1.5), 0.056 + i * 0.004, i * 0.007 + 0.001],
        r: [0, 0, (i - 1.5) * 0.3],
      });
  } else if (id === 'harisen') {
    g.add(cyl(0.035, 0.035, 0.26, 8), 0xd83a2a, { p: [0, 0.06, 0] });
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.13;
      g.box(0.1, 0.85, 0.02, i % 2 ? 0xffffff : 0xf0e6d0, {
        p: [Math.sin(a) * 0.55, 0.16 + Math.cos(a) * 0.46, i % 2 ? 0.015 : -0.015],
        r: [0, 0, -a],
      });
    }
  } else if (id === 'hammer') {
    g.add(cyl(0.035, 0.035, 0.9, 8), 0xffd23c, { p: [0, 0.4, 0] }).add(cyl(0.2, 0.2, 0.34, 16), 0xe83c2c, {
      p: [0, 0.92, 0],
      r: [PI / 2, 0, 0],
    });
    for (const s of [-1, 1]) g.add(cyl(0.23, 0.23, 0.1, 16), 0xffd23c, { p: [0, 0.92, s * 0.21], r: [PI / 2, 0, 0] });
  } else {
    g.add(new THREE.ConeGeometry(0.2, 0.7, 10), 0xff5a10, { p: [0, 0.4, 0] })
      .add(cyl(0.135, 0.165, 0.11, 10), 0xffffff, { p: [0, 0.38, 0] })
      .box(0.46, 0.06, 0.46, 0xd04808, { p: [0, 0.03, 0] });
  }
  return g.build();
}

/** 開いた傘。閉じた傘の先に重ねる */
export function canopyGeometry(kind = 0) {
  const g = new Tinted(KINDS.umbrella[kind].tint);
  for (let i = 0; i < 8; i++)
    g.add(new THREE.SphereGeometry(1, 3, 6, (i / 8) * PI * 2, PI / 4, 0, 1.15), i % 2 ? 0x2c4a78 : 0x3a62a0, {
      p: [0, 0.34, 0],
      s: [0.86, 0.68, 0.86],
    });
  return g.build();
}
/** 主人公が飛ばす物。前は +z */
export function shotGeometry(kind: 'staple' | 'nail' | 'card' | 'bigcard'): THREE.BufferGeometry {
  const g = new GeoBag();
  if (kind === 'staple')
    return g
      .box(0.24, 0.05, 0.05, 0xffffff, { p: [0, 0, -0.07] })
      .box(0.05, 0.05, 0.28, 0xffd84a, { p: [0.1, 0, 0.05] })
      .box(0.05, 0.05, 0.28, 0xffd84a, { p: [-0.1, 0, 0.05] })
      .add(new THREE.ConeGeometry(0.045, 1.3, 6), 0xff9a3c, { p: [0, 0, -0.75], r: [-PI / 2, 0, 0] })
      .build();
  if (kind === 'nail')
    return g
      .add(new THREE.ConeGeometry(0.11, 0.9, 8), 0xffffff, { p: [0, 0, 0.1], r: [PI / 2, 0, 0] })
      .box(0.3, 0.3, 0.06, 0xffd84a, { p: [0, 0, -0.35] })
      .add(new THREE.ConeGeometry(0.12, 2.2, 7), 0xff7a2c, { p: [0, 0, -1.45], r: [-PI / 2, 0, 0] })
      .build();
  const k = kind === 'card' ? 1.45 : 3.4;
  return g
    .box(0.32 * k, 0.02, 0.2 * k, 0xffffff)
    .box(0.2 * k, 0.026, 0.03 * k, 0xc81e28, { p: [0, 0, -0.03 * k] })
    .box(0.14 * k, 0.026, 0.016 * k, 0x505860, { p: [0, 0, 0.04 * k] })
    .build();
}

/** 必殺「最終決裁」で落とす巨大な印鑑 */
export function hankoBag(): GeoBag {
  return new GeoBag()
    .add(new THREE.CylinderGeometry(2.6, 2.6, 5, 30), 0xb8322a, { p: [0, 2.9, 0] })
    .add(new THREE.CylinderGeometry(2.75, 2.75, 0.5, 30), 0xf0c040, { p: [0, 0.6, 0] })
    .add(new THREE.CylinderGeometry(2.4, 2.4, 0.4, 30), 0xff4030, { p: [0, 0.2, 0] })
    .add(new THREE.SphereGeometry(2.6, 26, 12, 0, PI * 2, 0, PI / 2), 0xc83c30, { p: [0, 5.4, 0], s: [1, 0.6, 1] })
    .box(0.7, 1.4, 0.3, 0xf0c040, { p: [0, 3.6, 2.55] });
}
/** 必殺「複合機プレス」で落とす複合機。備品の複合機と共用 */
export function copierBag(): GeoBag {
  return new GeoBag()
    .box(0.95, 0.75, 0.75, 0xe4e6ea, { p: [0, 0.42, 0] })
    .box(1.0, 0.12, 0.8, 0x3a4450, { p: [0, 0.86, 0] })
    .box(0.9, 0.08, 0.7, 0xf4f4f0, { p: [0, 0.98, 0], r: [0.12, 0, 0] })
    .box(0.3, 0.05, 0.2, 0x40d0ff, { p: [0.28, 0.95, 0.42], r: [0.5, 0, 0] })
    .box(0.8, 0.14, 0.05, 0x9aa2ac, { p: [0, 0.2, 0.38] })
    .box(0.8, 0.14, 0.05, 0x9aa2ac, { p: [0, 0.4, 0.38] })
    .box(0.35, 0.06, 0.5, 0x3a4450, { p: [-0.62, 0.62, 0] });
}
