import * as THREE from 'three';
import type { BossId } from '../config/bosses';
import type { EnemyId } from '../config/enemies';
import type { OutfitId } from '../config/heroes';
import { figure } from './figure';
import { person, personBones } from './people';
import { RigBuilder, type BoneDefs, type CharModel } from './rig';

const cyl = (r0: number, r1: number, h: number, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);
const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const PI = Math.PI;

/** 着ている服の素材の名前。cut は型紙（f＝女性用、m＝男性用） */
export const suitName = (cut: 'f' | 'm', outfit: OutfitId) => `${cut}-${outfit}`;
/** 主人公の服と骨。頭はなく、モデルを着るまでは見えない（vrm.ts の Avatar） */
export const heroModel = (cut: 'f' | 'm', outfit: OutfitId = 'suit') => {
  const m = figure({
    key: suitName(cut, outfit),
    scale: 1.14,
    extra: (b) => {
      // 社員証。体の幅に合わせる
      const [x, y] = cut === 'f' ? [-0.066, 0.16] : [-0.07, 0.27];
      b.box('torso', 0.05, 0.034, 0.006, 0xffffff, { p: [x, y, 0.127] }).box('torso', 0.05, 0.01, 0.008, 0xc81e28, {
        p: [x, y + 0.013, 0.127],
      });
    },
  });
  m.cover(null, true);
  return m;
};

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

/** 木人。人と同じ骨を持つので、のけぞりも吹き飛びも、人と同じように動く */
export function dummyModel(): CharModel {
  const p = person('oda'),
    d = personBones(p),
    b = new RigBuilder(d),
    wood = 0xc89a62,
    dark = 0x8a5c34,
    rope = 0xe8dcc0,
    red = 0xb8382c;
  /** 骨に沿った丸太。from は骨の付け根から、長さは次の骨まで */
  const log = (bone: string, next: string, r0: number, r1: number) => {
    const [x, y, z] = d[next].p,
      n = Math.hypot(x, y, z),
      e = new THREE.Euler().setFromQuaternion(
        new THREE.Quaternion().setFromUnitVectors(
          new THREE.Vector3(0, -1, 0),
          new THREE.Vector3(x, y, z).divideScalar(n),
        ),
      );
    b.add(bone, cyl(r0, r1, n * 0.86, 14), wood, { p: [x / 2, y / 2, z / 2], r: [e.x, e.y, e.z] });
  };
  b.add('hips', cyl(0.115, 0.125, 0.15, 18), wood, { p: [0, -0.01, 0], s: [1, 1, 0.82] });
  b.add('spine', cyl(0.1, 0.105, 0.12, 18), dark, { p: [0, 0.04, 0], s: [1, 1, 0.82] });
  b.add('torso', cyl(0.155, 0.115, 0.27, 20), wood, { p: [0, 0.12, 0], s: [1, 1, 0.78] });
  // 胴に巻いた縄と、狙う所の印
  for (const y of [0.03, 0.055, 0.2, 0.225])
    b.add('torso', cyl(0.15, 0.15, 0.018, 20), rope, { p: [0, y, 0], s: [1, 1, 0.8] });
  b.add('torso', cyl(0.05, 0.05, 0.02, 18), red, { p: [0, 0.13, 0.108], r: [PI / 2 - 0.12, 0, 0], line: 0.4 });
  b.add('neck', cyl(0.042, 0.046, 0.09, 12), dark, { p: [0, 0.03, 0] });
  b.add('head', sph(0.105, 20, 16), wood, { p: [0, 0.1, 0.008], s: [0.92, 1.16, 1] });
  // 顔の向きが分かるように、正面へ十字の溝を入れる
  b.box('head', 0.012, 0.17, 0.02, dark, { p: [0, 0.1, 0.106], line: 0 }).box('head', 0.12, 0.012, 0.03, dark, {
    p: [0, 0.115, 0.1],
    line: 0,
  });
  for (const s of ['L', 'R']) {
    b.add(`arm${s}1`, sph(0.058, 14, 10), dark);
    log(`arm${s}1`, `arm${s}2`, 0.046, 0.04);
    b.add(`arm${s}2`, sph(0.043, 12, 9), dark);
    log(`arm${s}2`, `hand${s}`, 0.04, 0.034);
    b.add(`hand${s}`, sph(0.048, 14, 10), dark, { p: [0, -0.05, 0.004], s: [0.8, 1.25, 1] });
    b.add(`leg${s}1`, sph(0.075, 14, 10), dark);
    log(`leg${s}1`, `leg${s}2`, 0.07, 0.056);
    b.add(`leg${s}2`, sph(0.058, 14, 10), dark);
    log(`leg${s}2`, `foot${s}`, 0.055, 0.042);
    b.box(`foot${s}`, 0.085, 0.06, 0.2, dark, { p: [0, -0.045, 0.045] });
  }
  return b.build(1.14, 0.0058, (p.mark.top[1] + 0.02) * 1.14);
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
