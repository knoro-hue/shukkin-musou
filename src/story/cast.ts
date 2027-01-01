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

const bag = (b: Props, c: number) => {
  b.box('torso', 0.3, 0.4, 0.17, c, { p: [0, 0.2, -0.21] }).box('torso', 0.22, 0.16, 0.06, c, {
    p: [0, 0.12, -0.31],
  });
  for (const s of [1, -1]) b.box('torso', 0.035, 0.3, 0.012, c, { line: 0.3, p: [0.1 * s, 0.24, 0.15] });
};
const camera = (b: Props) => {
  b.box('torso', 0.13, 0.085, 0.06, 0x1c1c20, { p: [0, 0.1, 0.18] }).add(
    'torso',
    new THREE.CylinderGeometry(0.03, 0.034, 0.05, 14).rotateX(Math.PI / 2),
    0x34343c,
    { p: [0, 0.1, 0.23] },
  );
};

/** 燕尾の上着と、鈴の付いた三つ角の帽子。色は、真ん中・左・右の角と上着 */
const jester = (top: number, left: number, right: number, coat: number) => (b: Props) => {
  const h = b.rig.origin('head'),
    y = b.mark.top[1] - h[1] - 0.035,
    z = 0.012;
  for (const [q, r, c] of [
    [0, 0, top],
    [-1, 0.95, left],
    [1, -0.95, right],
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
  b.box('torso', 0.34, 0.62, 0.02, coat, { p: [0, -0.02, -0.17], r: [0.12, 0, 0] }).box(
    'torso',
    0.05,
    0.05,
    0.02,
    left,
    { p: [0, 0.36, 0.155], r: [0, 0, 0.78] },
  );
};

/** 頭に巻いた布。片側に結び目が垂れる */
const band = (c: number) => (b: Props) => {
  const h = b.rig.origin('head'),
    y = b.mark.top[1] - h[1] - 0.075,
    r = b.mark.wide + 0.018;
  b.add('head', new THREE.CylinderGeometry(r, r + 0.004, 0.04, 26, 1, true), c, { p: [0, y, 0.008] })
    .box('head', 0.035, 0.05, 0.03, c, { p: [r, y, 0.01] })
    .box('head', 0.03, 0.2, 0.012, c, { p: [r + 0.02, y - 0.1, 0], r: [0, 0, 0.16] });
};

/** 会話相手の見た目 */
export const LOOKS = {
  kowaku: make('student', { variant: 'kowaku', scale: 1.08, glasses: true, extra: lanyard }),
  nagashima: make('oda', { variant: 'nagashima', scale: 1.13, glasses: true, extra: lanyard }),
  film: make('tamura', { variant: 'film', scale: 1.08, glasses: true, extra: camera }),
  smoke: make('oda', { variant: 'smoke', scale: 1.12, mustache: 0x3a2c24 }),
  preach: make('kawabe', { variant: 'preach', scale: 1.06, glasses: true, mustache: 0xb4b0ac }),
  staff: make('staff', { cap: 0x24324a, extra: badge }),
  mint: make('mint', { scale: 1.02 }),
  student: make('student', { glasses: true }),
  uncle: make('uncle', { mustache: 0xb4b0ac }),
  // 首から外した赤いネクタイを、頭に巻いている
  drunk: make('oda', { variant: 'drunk', scale: 1.1, mustache: 0x4a3c34, extra: band(0xb8202c) }),
  sake: make('kawabe', { variant: 'sake', scale: 1.1, glasses: true, extra: band(0x2c4a8c) }),
  champ: make('phone', { variant: 'champ', scale: 1.12, extra: band(0xe8b820) }),
  live: make('student', { variant: 'live', scale: 1.1, glasses: true, extra: band(0xe0508c) }),
  alex: make('alex', {
    scale: 1.2,
    extra: (b) => {
      b.box('torso', 0.32, 0.42, 0.18, 0xc84a2a, { p: [0, 0.22, -0.22] }).box('torso', 0.14, 0.1, 0.09, 0x1c1c20, {
        p: [0, 0.12, 0.18],
      });
    },
  }),
  // 道をふさぐ集団
  tourA: make('tout', {
    variant: 'tourA',
    cap: 0xe8e4d8,
    sporty: true,
    extra: (b) => {
      bag(b, 0x2f6fae);
      camera(b);
    },
  }),
  tourB: make('alex', { variant: 'tourB', scale: 1.18, glasses: true, extra: (b) => bag(b, 0x3a8a5c) }),
  tourC: make('morishita', { variant: 'tourC', scale: 1.08, extra: camera }),
  tourD: make('uncle', {
    variant: 'tourD',
    scale: 1.16,
    mustache: 0xc8a060,
    extra: (b) => {
      bag(b, 0xd08a2c);
      camera(b);
    },
  }),
  packA: make('student', { variant: 'packA', extra: (b) => bag(b, 0x2a2c38) }),
  packB: make('phone', { variant: 'packB', scale: 1.08, extra: (b) => bag(b, 0xc8483c) }),
  packC: make('tamura', { variant: 'packC', scale: 1.06, extra: (b) => bag(b, 0x4a5a9c) }),
  packD: make('noguchi', { variant: 'packD', scale: 1.04, extra: (b) => bag(b, 0xe0b040) }),
  clerkA: make('reception', { variant: 'clerkA', scale: 1.05, glasses: true, extra: lanyard }),
  clerkB: make('student', { variant: 'clerkB', scale: 1.06, cap: 0xc8281c }),
  clerkD: make('sakura', { variant: 'clerkD', scale: 1.08 }),
  guide: make('reception', { variant: 'guide', scale: 1.08 }),
  clerkE: make('alex', { variant: 'clerkE', scale: 1.1, glasses: true }),
  clerkC: make('uncle', { variant: 'clerkC', scale: 1.12, mustache: 0x6a5a50 }),
  // 頭巾と口布と長外套の闇商人。首から結晶を下げている
  dealer: make('uncle', {
    variant: 'dealer',
    scale: 1.14,
    extra: (b) => {
      const cloak = (r0: number, r1: number, h: number, y: number, c: number, gap: number) =>
        b.add('torso', new THREE.CylinderGeometry(r0, r1, h, 28, 4, true, gap, Math.PI * 2 - gap * 2), c, {
          p: [0, y, -0.02],
          s: [1, 1, 0.76],
        });
      cloak(0.225, 0.37, 1.04, -0.09, 0x1b1826, 0.5);
      cloak(0.222, 0.364, 1.038, -0.09, 0x4a2c6e, 0.52);
      b.add('torso', new THREE.TorusGeometry(0.135, 0.05, 10, 26).rotateX(Math.PI / 2), 0x241f33, {
        p: [0, 0.45, 0],
        s: [1, 1.1, 0.95],
      });
      for (const [i, c] of [0x7ad0ff, 0xff6a7a, 0xb07aff, 0x6affb0, 0xffd45a].entries())
        b.add('torso', new THREE.OctahedronGeometry(0.026), c, {
          line: 0.3,
          p: [(i - 2) * 0.062, 0.3 - 0.035 * (2 - Math.abs(i - 2)), 0.175],
          s: [1, 1.35, 1],
        });
    },
    hood: 0x1b1826,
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
  // 肩に掛けた黒い長外套と、金の縁・飾緒。だれが見ても、この階でいちばん偉そうな人
  mido: make('kuroki', {
    variant: 'mido',
    scale: 1.27,
    glasses: true,
    mustache: 0x8a8690,
    extra: (b) => {
      const open = 1.15,
        sheet = (r0: number, r1: number, h: number, y: number, c: number, gap = open) =>
          b.add('torso', new THREE.CylinderGeometry(r0, r1, h, 28, 4, true, gap, Math.PI * 2 - gap * 2), c, {
            p: [0, y, -0.02],
            s: [1, 1, 0.72],
          });
      sheet(0.235, 0.36, 1.02, -0.08, 0x17151d);
      sheet(0.232, 0.354, 1.018, -0.08, 0x8a1424, open + 0.02);
      sheet(0.363, 0.369, 0.03, -0.575, 0xd8a83a);
      // 立てた襟と肩
      sheet(0.17, 0.215, 0.13, 0.475, 0x23202b, 0.95);
      for (const s of [1, -1]) {
        b.add('torso', new THREE.SphereGeometry(0.1, 16, 10), 0x17151d, {
          p: [0.175 * s, 0.4, -0.02],
          s: [1.05, 0.55, 1.05],
        });
        b.add('torso', new THREE.CylinderGeometry(0.07, 0.055, 0.02, 16), 0xd8a83a, {
          p: [0.2 * s, 0.455, -0.02],
          r: [0, 0, -0.35 * s],
          s: [1.1, 1, 1.3],
        });
        for (let i = 0; i < 5; i++)
          b.add('torso', new THREE.CylinderGeometry(0.006, 0.006, 0.07, 6), 0xf0c84a, {
            line: 0.2,
            p: [(0.262 + (i % 2) * 0.006) * s, 0.4, -0.08 + i * 0.03],
          });
      }
      b.add('torso', new THREE.TorusGeometry(0.075, 0.005, 6, 18, Math.PI), 0xf0c84a, {
        line: 0.2,
        p: [0.05, 0.27, 0.16],
        r: [0, 0, Math.PI],
      });
    },
  }),
  hiruma: make('uncle', {
    variant: 'hiruma',
    scale: 1.2,
    mustache: 0x3a2c28,
    extra: (b) => {
      b.add('torso', new THREE.TorusGeometry(0.1, 0.014, 6, 20), 0xf0c84a, {
        line: 0.4,
        p: [0, 0.36, 0.09],
        r: [1.1, 0, 0],
      });
    },
  }),
  shiraishi: make('guard', { variant: 'shiraishi', scale: 1.14, glasses: true, extra: badge }),
  joker: make('kuroki', { variant: 'joker', scale: 1.2, extra: jester(0x7a28c8, 0xc81e3a, 0x18181f, 0x3a1060) }),
  joker2: make('ichinose', { variant: 'joker2', scale: 1.22, extra: jester(0x18181f, 0x1c8a6a, 0xe0a020, 0x0c4034) }),
  tamura: make('tamura', { extra: lanyard }),
  // 胸に金の星と、赤い胸飾りを付けた、気取った上司
  iiboshi: make('oda', {
    variant: 'iiboshi',
    scale: 1.17,
    mustache: 0x2c2428,
    extra: (b) => {
      const s = new THREE.Shape(
        Array.from({ length: 10 }, (_, i) => {
          const a = (i / 10) * Math.PI * 2,
            r = i % 2 ? 0.013 : 0.03;
          return new THREE.Vector2(Math.sin(a) * r, Math.cos(a) * r);
        }),
      );
      b.add('torso', new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false }), 0xf0c84a, {
        line: 0.3,
        p: [0.1, 0.33, 0.155],
      }).box('torso', 0.06, 0.03, 0.012, 0xb8202c, { line: 0.3, p: [0.1, 0.27, 0.155], r: [0, 0, 0.2] });
    },
  }),
  hinata: make('phone', { variant: 'hinata', scale: 1.05, extra: lanyard }),
};
