import * as THREE from 'three';
import { figure, type FigureOpt } from '../render/figure';
import type { Props } from '../render/figure';

const make = (key: string, o: Omit<FigureOpt, 'key'>) => () => figure({ scale: 1.1, ...o, key });
const badge = (b: Props) => {
  b.box('torso', 0.05, 0.02, 0.006, 0xe8c040, { p: [0.1, 0.3, 0.155] });
};
const lanyard = (b: Props) => {
  b.box('torso', 0.07, 0.09, 0.01, 0xffffff, { line: 0.4, p: [0, 0.13, 0.155] }).box(
    'torso',
    0.07,
    0.022,
    0.012,
    0x2468b0,
    { line: 0, p: [0, 0.165, 0.155] },
  );
};

/** 会話相手の見た目 */
export const LOOKS = {
  staff: make('staff', { cap: 0x24324a, extra: badge }),
  mint: make('mint', { scale: 1.02 }),
  student: make('student', { glasses: true }),
  uncle: make('uncle', { mustache: 0xb4b0ac }),
  alex: make('alex', {
    scale: 1.2,
    extra: (b) => {
      b.box('torso', 0.32, 0.42, 0.18, 0xc84a2a, { p: [0, 0.22, -0.22] }).box('torso', 0.14, 0.1, 0.09, 0x1c1c20, {
        p: [0, 0.12, 0.18],
      });
    },
  }),
  collector: make('uncle', { variant: 'collector', scale: 1.22, glasses: true, mustache: 0x2c2420 }),
  oda: make('oda', { scale: 1.06, extra: lanyard }),
  guard: make('guard', { scale: 1.16, cap: 0x1e2c48, extra: badge }),
  reception: make('reception', { scale: 1.06, extra: lanyard }),
  kawabe: make('kawabe', { glasses: true, extra: lanyard }),
  morishita: make('morishita', { scale: 1.05, extra: lanyard }),
  kuroki: make('kuroki', { extra: lanyard }),
  sakura: make('sakura', { scale: 1.05, glasses: true, extra: lanyard }),
  noguchi: make('noguchi', { extra: lanyard }),
  president: make('kawabe', {
    variant: 'president',
    scale: 1.18,
    glasses: true,
    mustache: 0xe8e4e0,
    extra: (b) => {
      b.box('torso', 0.07, 0.07, 0.012, 0xe8c040, { line: 0.3, p: [0.09, 0.32, 0.155] });
    },
  }),
  // 燕尾の上着と、鈴の付いた三つ角の帽子
  joker: make('kuroki', {
    variant: 'joker',
    scale: 1.2,
    extra: (b) => {
      const h = b.rig.origin('head'),
        y = b.mark.top[1] - h[1] - 0.035,
        z = 0.012;
      for (const [q, r, c] of [
        [0, 0, 0x7a28c8],
        [-1, 0.95, 0xc81e3a],
        [1, -0.95, 0x18181f],
      ] as const)
        b.add('head', new THREE.ConeGeometry(0.085, 0.27, 14), c, {
          p: [q * 0.1, y + (q ? 0.07 : 0.13), z],
          r: [q ? 0 : -0.25, 0, r],
        }).add('head', new THREE.SphereGeometry(0.024, 10, 8), 0xf0c84a, {
          p: [q * 0.215, y + (q ? 0.145 : 0.27), z - (q ? 0 : 0.035)],
        });
      b.add('head', new THREE.CylinderGeometry(b.mark.wide + 0.02, b.mark.wide + 0.012, 0.035, 26), 0xf0c84a, {
        p: [0, y + 0.005, z],
      });
      b.box('torso', 0.34, 0.62, 0.02, 0x3a1060, { p: [0, -0.02, -0.17], r: [0.12, 0, 0] }).box(
        'torso',
        0.05,
        0.05,
        0.02,
        0xc81e3a,
        { p: [0, 0.36, 0.155], r: [0, 0, 0.78] },
      );
    },
  }),
  tamura: make('tamura', { extra: lanyard }),
  ichinose: make('ichinose', { scale: 1.1, extra: lanyard }),
};
