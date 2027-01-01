import * as THREE from 'three';
import type { BossId } from '../config/bosses';
import type { EnemyId } from '../config/enemies';
import { adorn, isShort } from './closet';
import { figure } from './figure';
import { person, personBones } from './people';
import { RigBuilder, type BoneDefs, type CharModel } from './rig';

const cyl = (r0: number, r1: number, h: number, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);
const sph = (r: number, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);
const PI = Math.PI;

/**
 * 着ている服の素材の名前。cut は型紙（f＝女性用、m＝男性用）、outfit は一式か、着せ替えの並び（config/wear.ts の lookCode）。
 * 一式だけのときも「+」を付け、襟を仕立て直した姿にする（closet.ts）
 */
export const suitName = (cut: 'f' | 'm', outfit: string) =>
  outfit.includes('+') ? `${cut}-${outfit}` : `${cut}-${outfit}+`;
/** 主人公の服と骨。頭はなく、モデルを着るまでは見えない（vrm.ts の Avatar） */
export const heroModel = (cut: 'f' | 'm', outfit = 'suit') => {
  const m = figure({
    key: suitName(cut, outfit),
    scale: 1.14,
    extra: (b) => {
      adorn(suitName(cut, outfit), b);
      // 社員証。体の幅に合わせる。ブルゾンには付けない
      if (isShort(suitName(cut, outfit))) return;
      const [x, y] = cut === 'f' ? [-0.066, 0.16] : [-0.092, 0.225];
      b.box('torso', 0.05, 0.034, 0.006, 0xffffff, { p: [x, y, 0.127] }).box('torso', 0.05, 0.01, 0.008, 0xc81e28, {
        p: [x, y + 0.013, 0.127],
      });
    },
  });
  m.cover(null, true);
  return m;
};

/** 街や会社の敵。武器は戦いのときに手へ持たせる（foearm.ts） */
export function enemyModel(id: EnemyId): CharModel {
  if (id === 'tout') return figure({ key: id, scale: 1.14, cap: 0xb81f24, sporty: true });
  if (id === 'phone') return figure({ key: id, scale: 1.12 });
  return figure({ key: id, scale: 1.14, glasses: id === 'ghostPaper' });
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

/** 幹部。背丈は人の範囲に収め、飾りは付けない */
export function bossModel(id: BossId): CharModel {
  if (id === 'M') return figure({ key: id, scale: 1.24, glasses: true, mustache: 0x9a9aa4 });
  if (id === 'C') return figure({ key: id, scale: 1.2, glasses: true });
  if (id === 'G') return figure({ key: id, scale: 1.28 });
  return robot();
}
