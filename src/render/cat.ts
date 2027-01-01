import * as THREE from 'three';
import GAIT from '../motion/gait.json';
import type { CatId } from '../config/cats';
import { coatOf, EYE, faceSheet, LOIN, NAPE, NOSE, SPINE, TAIL } from './coat';
import { GeoBag, type V3 } from './geo';
import { coatLine, coatMaterial, decalMaterial, toonMaterial } from './materials';
import { caster } from './shade';

/**
 * 猫。体と毛は coat.ts、ここは骨・姿勢・足運び・顔。
 * 向きは +z が前。骨の並びは B の順
 */
const B = {
  hip: 0,
  chest: 1,
  neck: 2,
  head: 3,
  eyes: 4,
  t0: 5,
  // 脚は付け根から先へ4本ずつ
  fl: 9,
  fr: 13,
  bl: 17,
  br: 21,
  /** 背骨の途中に足した節。腰と胸の間で、しなりを分け合う */ loin: 25,
  /** のど元。胸と首の間 */ nape: 26,
};
const RAD = Math.PI / 180;
/** 脚の節の位置（tools/cat/sculpt.mjs が彫る体に合わせる）と、立っているときの向き（度。真下が0で前が正） */
const LEG = {
  front: {
    at: [
      [0.032, 0.221, 0.151],
      [0.034, 0.181, 0.095],
      [0.032, 0.06, 0.103],
      [0.032, 0.022, 0.114],
    ] as V3[],
    rest: [-20, 6, 62, 62],
  },
  back: {
    at: [
      [0.03, 0.276, -0.181],
      [0.039, 0.168, -0.117],
      [0.035, 0.081, -0.234],
      [0.035, 0.021, -0.217],
    ] as V3[],
    rest: [30, -42, 4, 78],
  },
};
/** ひげ。目と口は絵（coat.ts） */
function details() {
  const g = new GeoBag(),
    put = (geo: THREE.BufferGeometry, c: number, p: V3, r: V3 = [0, 0, 0]) =>
      g.add(geo, c, { p, r, line: 0 }, undefined, B.head),
    [, ny, nz] = NOSE;
  for (const k of [-1, 1])
    for (let i = 0; i < 3; i++) {
      const c = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(0.026 * k, ny - 0.006 - i * 0.004, nz - 0.013),
        new THREE.Vector3(0.075 * k, ny + 0.004 - i * 0.012, nz - 0.004),
        new THREE.Vector3((0.122 - i * 0.006) * k, ny + 0.002 - i * 0.02, nz - 0.05),
      );
      put(new THREE.TubeGeometry(c, 7, 0.0009, 3), 0xf4eee6, [0, 0, 0]);
    }
  return g.build(true);
}

export type CatPose =
  'stand' | 'walk' | 'run' | 'sit' | 'leap' | 'swipe' | 'pat' | 'cheer' | 'sleep' | 'groom' | 'stretch' | 'eat';
const flip = ([x, y, z]: V3): V3 => [-x, y, z];
const limb = (c: V3[], root: number, first: number, right: boolean): [number, V3][] =>
  c.map((q, i) => [i ? first + i - 1 : root, right ? flip(q) : q]);
const JOINT: [number, V3][] = [
  [-1, SPINE[0]],
  [B.hip, SPINE[1]],
  [B.chest, SPINE[2]],
  [B.neck, SPINE[3]],
  [B.head, [0, EYE[1], EYE[2]]],
  [B.hip, TAIL[0]],
  [B.t0, TAIL[1]],
  [B.t0 + 1, TAIL[2]],
  [B.t0 + 2, TAIL[3]],
  ...limb(LEG.front.at, B.chest, B.fl, false),
  ...limb(LEG.front.at, B.chest, B.fr, true),
  ...limb(LEG.back.at, B.hip, B.bl, false),
  ...limb(LEG.back.at, B.hip, B.br, true),
  [B.hip, LOIN],
  [B.chest, NAPE],
];
/** 足の裏の、つま先と付け根 */
const TIP: [bone: number, y: number, z: number][] = [B.fl, B.fr, B.bl, B.br].map((b) => [b + 3, -0.002, 0.012]);
const SOLE = 0.016;

type Angles = [front: number[][], back: number[][]];
type GaitId = 'walk' | 'run';
const LEGS = ['fl', 'fr', 'bl', 'br'] as const;
const frame = (rows: number[][], t: number) => {
  const f = (((t % 1) + 1) % 1) * rows.length,
    i = Math.floor(f),
    a = rows[i % rows.length],
    b = rows[(i + 1) % rows.length];
  return a.map((v, k) => {
    const d = ((b[k] - v + 540) % 360) - 180;
    return v + d * (f - i);
  });
};
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const REST = {
  walk: { body: GAIT.walk.body[0].map((_, k) => mean(GAIT.walk.body.map((r) => r[k]))), up: mean(GAIT.walk.up) },
  run: { body: GAIT.run.body[0].map((_, k) => mean(GAIT.run.body.map((r) => r[k]))), up: mean(GAIT.run.up) },
};
/** 体の節の、横から見た傾き（上向きが正の度）と脚の向きを、骨の回転に直す */
class Rig {
  /** 骨ごとの、世界から見た x まわりの回転 */ readonly x = new Float32Array(JOINT.length);
  readonly y = new Float32Array(JOINT.length);
  readonly z = new Float32Array(JOINT.length);
  clear() {
    this.x.fill(0);
    this.y.fill(0);
    this.z.fill(0);
  }
  body(hip: number, chest: number, neck: number, head: number) {
    [hip, chest, neck, head].forEach((a, i) => (this.x[i] = -a * RAD));
  }
  legs(...[front, back]: Angles) {
    const put = (b: number, a: number[], rest: number[]) =>
      rest.forEach((v, i) => (this.x[b + i] = -((a[i] ?? a[a.length - 1]) - v) * RAD));
    put(B.fl, front[0], LEG.front.rest);
    put(B.fr, front[1] ?? front[0], LEG.front.rest);
    put(B.bl, back[0], LEG.back.rest);
    put(B.br, back[1] ?? back[0], LEG.back.rest);
  }
  gait(id: GaitId, t: number) {
    const G = GAIT[id],
      b = frame(G.body, t).map((v, k) => v - REST[id].body[k]);
    // 頭は揺らさず、獲物を見すえたまま進む
    // 背骨は、腰と胸が逆へしなって波打つ
    const k = id === 'run' ? 1.5 : 1.25;
    this.body(b[0] * k, b[1] * 0.8 - b[0] * (id === 'run' ? 0.5 : 0.3), b[2] * 0.35, b[3] * 0.25);
    const [fl, fr, bl, br] = LEGS.map((k) => frame(G.legs[k], t));
    this.legs([fl, fr], [bl, br]);
    return b;
  }
  /** 足先と腹のうち、いちばん低い所の高さ。腰の骨を0とする */
  lowest(belly = true) {
    let low = belly ? Math.min(-0.075, this.point(B.neck, 0, 0)[0] - 0.07) : 0;
    for (const [b, y, z] of TIP) low = Math.min(low, this.point(b, y, z)[0] - SOLE);
    return low;
  }
  /** 骨 b の先にある点の [高さ, 前後] */
  point(b: number, y: number, z: number): [number, number] {
    let h = 0,
      f = 0;
    const add = (a: number, y: number, z: number) => {
      h += y * Math.cos(a) - z * Math.sin(a);
      f += y * Math.sin(a) + z * Math.cos(a);
    };
    add(this.x[b], y, z);
    for (let i = b; i > 0; i = JOINT[i][0]) {
      const o = JOINT[JOINT[i][0]][1],
        q = JOINT[i][1];
      add(this.x[JOINT[i][0]], q[1] - o[1], q[2] - o[2]);
    }
    return [h, f];
  }
}
/** 1周で進む距離。地面に着いている足が後ろへ流れる速さから求める */
const pace = (id: GaitId) => {
  const N = 48,
    r = new Rig(),
    at = Array.from({ length: N }, (_, i) => {
      r.clear();
      r.gait(id, i / N);
      const up =
        (frame(
          GAIT[id].up.map((v) => [v]),
          i / N,
        )[0] -
          REST[id].up) *
        LIFT;
      return TIP.map(([b, y, z]) => r.point(b, y, z)).map(([h, f]) => [h + up, f]);
    });
  const v: number[] = [];
  TIP.forEach((_, k) => {
    const floor = Math.min(...at.map((p) => p[k][0]));
    at.forEach((p, i) => {
      const q = at[(i + 1) % N];
      if (p[k][0] < floor + 0.014 && q[k][0] < floor + 0.014 && q[k][1] < p[k][1]) v.push(p[k][1] - q[k][1]);
    });
  });
  return { stride: mean(v) * N * SIZE, floor: Math.min(...at.flat().map((p) => p[0])) - SOLE };
};
/** 元の動きの腰の上下を、猫の大きさへ直す倍率 */
const LIFT = 0.0056;
/** ばねで動かす節。stiff は付いてくる速さ、damp は揺れの収まりやすさ（1で揺れない） */
const LIMBER = [
  { b: B.chest, stiff: 21, damp: 0.72 },
  { b: B.neck, stiff: 18, damp: 0.72 },
  { b: B.head, stiff: 17, damp: 0.78 },
  { b: B.t0, stiff: 13, damp: 0.55 },
  { b: B.t0 + 1, stiff: 11, damp: 0.5 },
  { b: B.t0 + 2, stiff: 9.5, damp: 0.46 },
  { b: B.t0 + 3, stiff: 8.5, damp: 0.42 },
];
/** 画面での大きさ */
const SIZE = 1.18;
const PACE = { walk: pace('walk'), run: pace('run') };
/** 歩き・走りの1周で進む距離（m）。走りは、着地した足が画面で滑らないよう実測で0.72倍に直す */
export const STRIDE = { walk: PACE.walk.stride, run: PACE.run.stride * 0.72 };

export class CatModel {
  readonly group = new THREE.Group();
  private bones: THREE.Bone[];
  private rig = new Rig();
  /** 姿勢を変えた瞬間のずれ。だんだん消えるので、足の振りは小さくならない */
  private off = new Float32Array(JOINT.length * 3 + 1);
  /** ずれの速さ。動きの勢いを次の姿勢へ持ち越す */ private drift = new Float32Array(JOINT.length * 3 + 1);
  private flow = new Float32Array(JOINT.length * 3 + 1);
  private was = new Float32Array(JOINT.length * 3 + 1);
  /** ばねで動く節の、いまの向きと速さ */ private soft = new Float32Array(JOINT.length * 3);
  private sway = new Float32Array(JOINT.length * 3);
  private loose = false;
  /** 体の伸び縮み。着地で沈み、跳ぶと伸びる */ private squash = 0;
  private bounce = 0;
  private lift = 0;
  private fall = 0;
  private root = new THREE.Group();
  private now = new Float32Array(JOINT.length * 3 + 1);
  private last: CatPose | null = null;
  private height = 0.21;
  private parts: THREE.SkinnedMesh[] = [];
  private asleep = false;
  /** 目の絵。ずらして、開いた目と閉じた目を切り替える */
  private lids: THREE.Texture;
  private blink = 0;
  private yaw = 0;
  private bend = 0;
  constructor(readonly id: CatId) {
    this.bones = JOINT.map(() => new THREE.Bone());
    JOINT.forEach(([p, at], i) => {
      const o = p < 0 ? [0, 0, 0] : JOINT[p][1];
      this.bones[i].position.set(at[0] - o[0], at[1] - o[1], at[2] - o[2]);
      if (p >= 0) this.bones[p].add(this.bones[i]);
    });
    const { body, fur, edge, cast, eyes, mouth } = coatOf(),
      { root } = this;
    root.scale.setScalar(SIZE);
    root.add(this.bones[0]);
    root.updateMatrixWorld(true);
    const sk = new THREE.Skeleton(
        this.bones,
        JOINT.map(([, p]) => new THREE.Matrix4().makeTranslation(-p[0], -p[1], -p[2])),
      ),
      add = (g: THREE.BufferGeometry, m: THREE.Material) => {
        const q = new THREE.SkinnedMesh(g, m);
        q.bind(sk, new THREE.Matrix4());
        q.frustumCulled = false;
        root.add(q);
        this.parts.push(q);
      },
      m = toonMaterial();
    const extra = details(),
      line = coatLine(0.0022);
    this.lids = faceSheet().clone();
    add(body, coatMaterial());
    add(extra, m);
    add(eyes, decalMaterial(this.lids));
    add(mouth, decalMaterial(faceSheet()));
    add(fur, coatMaterial(true));
    // 毛束の輪郭線は奥へずらし、体の外側の縁だけに出す
    const rim = coatLine(0.0009, true);
    rim.polygonOffset = true;
    rim.polygonOffsetFactor = 14;
    rim.polygonOffsetUnits = 6000;
    add(edge, rim);
    add(body, line);
    add(cast, m);
    caster(this.parts.pop()!);
    this.group.add(root);
    this.pose('stand', 0);
    this.update(0);
  }
  /** 頭の場所 */
  face(o: THREE.Vector3) {
    return this.bones[B.head].getWorldPosition(o);
  }
  /** 姿勢を決める。t は秒。歩きと走りだけは、足運びの回数（1で1周） */
  pose(p: CatPose, t: number) {
    const r = this.rig,
      s = Math.sin,
      T = B.t0,
      tail = (x: number, k: number, sp: number) => {
        for (let i = 0; i < 4; i++) {
          r.x[T + i] = x * (i ? 0.55 : 1);
          r.z[T + i] = s(t * sp - i * 0.7) * k;
        }
      };
    r.clear();
    this.asleep = p === 'sleep';
    let free = true;
    if (p === 'walk' || p === 'run') {
      const b = r.gait(p, t),
        q = t * Math.PI * 2;
      for (let i = 0; i < 4; i++) {
        r.x[T + i] =
          (p === 'run' ? [-0.75, -0.42, -0.5, -0.4][i] : [-0.1, 0, 0, 0][i]) + (b[4 + Math.min(i, 2)] / 57) * 0.12;
        r.z[T + i] = s(q * (p === 'run' ? 1 : 0.5) - i * 0.8) * (p === 'run' ? 0.1 : 0.17);
      }
      // 肩と腰は、出した足の側へ振れる
      const w = p === 'run' ? 0.06 : 0.17;
      r.y[B.hip] = s(q + 0.4) * w;
      r.y[B.chest] = -s(q + 0.4) * w * 1.8;
      r.y[B.head] = s(q + 0.4) * w * 0.8;
      r.z[B.hip] = s(q) * w * 0.55;
      r.z[B.chest] = -s(q - 0.5) * w * 0.8;
      const up =
        (frame(
          GAIT[p].up.map((v) => [v]),
          t,
        )[0] -
          REST[p].up) *
        LIFT;
      this.height = p === 'run' ? up - PACE.run.floor : -r.lowest(false);
      free = false;
    } else if (p === 'stand') {
      // 片足に重みを移し替えながら、息をする
      const m = s(t * 0.55);
      r.body(s(t * 2) * 1.2, -s(t * 2) * 3, 2, s(t * 0.9) * 4);
      r.y[B.hip] = m * 0.1;
      r.y[B.chest] = -m * 0.2;
      r.z[B.hip] = m * 0.05;
      r.z[B.chest] = -m * 0.07;
      r.y[B.head] = s(t * 0.6) * 0.4 + m * 0.1;
      r.y[B.neck] = s(t * 0.6 - 0.3) * 0.15;
      r.z[B.head] = s(t * 0.43) * 0.1;
      tail(0, 0.24, 1.5);
    } else if (p === 'sit') {
      r.body(50, 36 + s(t * 1.7) * 2, 12, s(t * 0.8) * 3 - 2);
      r.z[B.chest] = s(t * 0.47) * 0.06;
      r.z[B.head] = s(t * 0.38) * 0.14;
      r.legs([[-14, 2, 74]], [[84, -76, 84, 88]]);
      r.z[B.bl] = 0.2;
      r.z[B.br] = -0.2;
      r.y[B.head] = s(t * 0.5) * 0.45;
      tail(-0.5, 0.32, 1.3);
    } else if (p === 'groom') {
      // 座って前足をなめ、顔をぬぐう
      const a = s(t * 7),
        k = s(t * 0.9) > -0.2 ? 1 : 0;
      r.body(52, 36, k ? 4 : 18, k ? -34 + a * 7 : -4);
      r.y[B.chest] = k ? -0.22 : 0;
      r.z[B.head] = k ? 0.22 + a * 0.06 : 0;
      r.legs([[-14, 2, 74], k ? [58 + a * 8, 122 + a * 10, 160] : [-14, 2, 74]], [[84, -76, 84, 88]]);
      r.y[B.head] = k ? -0.25 : s(t * 0.5) * 0.4;
      r.z[B.bl] = 0.2;
      r.z[B.br] = -0.2;
      tail(-0.5, 0.2, 1.4);
    } else if (p === 'eat') {
      // 背を丸めて頭を皿まで下げ、ゆっくり食べる。ときどき、かむ間だけ頭が少し浮く
      const bite = s(t * 5.2),
        rest = Math.max(0, s(t * 0.9)) ** 6;
      r.body(6, -26 + bite * 1.2, -56 + rest * 14, -32 + bite * 5 + rest * 10);
      r.legs([[4, 34, 62, 70]], [[26, -44, 6, 80]]);
      r.y[B.hip] = s(t * 0.7) * 0.07;
      r.z[B.head] = s(t * 1.3) * 0.12;
      tail(0.05, 0.26, 1.7);
    } else if (p === 'stretch') {
      // 前足を伸ばして胸を床へ、腰は高く
      const a = s(t * 2.4) * 2;
      r.body(-34 + a, -10 + a, 22, 10);
      r.legs([[56, 74, 86]], [[14, -30, 6, 78]]);
      tail(-0.75, 0.12, 3);
    } else if (p === 'cheer') {
      const a = s(t * 11) * 26;
      r.body(72, 54, 26, 2);
      r.z[B.chest] = s(t * 5.5) * 0.14;
      r.y[B.chest] = s(t * 5.5 + 0.8) * 0.12;
      r.legs(
        [
          [62 + a, 112 + a, 140],
          [62 - a, 112 - a, 140],
        ],
        [[72, -58, 76, 86]],
      );
      tail(-0.6, 0.26, 6);
    } else if (p === 'leap') {
      // 前後に長く伸びる
      r.body(20, -2, 10, -6);
      r.legs(
        [
          [58, 78, 92],
          [44, 66, 82],
        ],
        [
          [-34, -66, -34, 12],
          [-22, -56, -26, 18],
        ],
      );
      tail(-0.55, 0.1, 5);
      free = false;
    } else if (p === 'pat') {
      // 立ち上がって、片方の前足の肉球をそっと押し当てる
      const a = s(t * 9) * 3;
      r.body(70, 52, 22, -6);
      r.legs(
        [
          [84 + a, 104 + a, 62],
          [14, 58, 96],
        ],
        [[58, -52, 52, 84]],
      );
      r.y[B.chest] = 0.14;
      tail(-0.45, 0.22, 5);
    } else if (p === 'swipe') {
      const a = s(t * 24);
      r.body(56, 42, 22, 4);
      r.legs(
        [
          [40 + a * 46, 84 + a * 52, 110 + a * 40],
          [40 - a * 46, 84 - a * 52, 110 - a * 40],
        ],
        [[46, -44, 20, 82]],
      );
      r.y[B.chest] = a * 0.34;
      r.z[B.chest] = -a * 0.12;
      r.y[B.head] = -a * 0.16;
      tail(-0.3, 0.2, 9);
    } else {
      // 丸くなって、ゆっくり息をする
      r.body(4, -6 + s(t * 1.3) * 3, -18, -22);
      r.legs([[-48, 82, 90]], [[84, -78, 84, 88]]);
      r.y[B.hip] = -0.18;
      r.y[B.chest] = 0.62;
      r.y[B.neck] = 0.25;
      r.y[B.head] = 0.3;
      r.z[B.head] = 0.12;
      for (let i = 0; i < 4; i++) {
        r.x[T + i] = i ? -0.1 : -0.75;
        r.y[T + i] = -0.55;
      }
    }
    if (free) this.height = -r.lowest();
    else if (p === 'leap') this.height = 0.2;
    if (p !== this.last) {
      this.solve();
      if (this.last)
        this.goal.forEach((v, i) => {
          this.off[i] = this.now[i] - v;
          this.drift[i] = this.flow[i];
        });
      this.last = p;
    }
  }
  private goal = new Float32Array(JOINT.length * 3 + 1);
  /** 世界から見た向きを、親の骨から見た回転に直す */
  private solve() {
    const g = this.goal,
      r = this.rig;
    JOINT.forEach(([p], i) => {
      // 尻尾と目は、親から見た向きのまま
      const own = i >= B.eyes && i < B.fl;
      g[i * 3] = r.x[i] - (p < 0 || own ? 0 : r.x[p]);
      g[i * 3 + 1] = r.y[i];
      g[i * 3 + 2] = r.z[i];
    });
    g[g.length - 1] = this.height;
  }
  /**
   * 1コマ進める。脚と腰は姿勢どおりに置き、背骨・首・尻尾は、ばねで遅れて付いてくる。
   * 先の節ほど柔らかく、止まった後もひと揺れする
   */
  update(dt: number, rate = 11) {
    this.solve();
    const n = this.now,
      { off, drift, flow, was, soft, sway } = this,
      steps = Math.max(1, Math.ceil(dt / 0.012)),
      h = dt / steps,
      w = rate * 1.35;
    was.set(n);
    // 姿勢の変わり目：いまの勢いのまま動き出し、なめらかに寄せる
    for (let k = 0; k < steps; k++)
      for (let i = 0; i < n.length; i++) {
        drift[i] += (-off[i] * w * w - drift[i] * 1.7 * w) * h;
        off[i] += drift[i] * h;
      }
    for (let i = 0; i < n.length; i++) n[i] = this.goal[i] + off[i];
    if (dt > 0) for (let i = 0; i < n.length; i++) flow[i] = Math.max(-9, Math.min(9, (n[i] - was[i]) / dt));
    // 曲がるときは、頭から先に体をひねる
    const y = this.group.rotation.y,
      d = Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw));
    this.yaw = y;
    if (dt > 0) this.bend += (Math.max(-0.6, Math.min(0.6, (d / dt) * 0.1)) - this.bend) * (1 - Math.exp(-7 * dt));
    const turn: Record<number, number> = { [B.chest]: 0.75, [B.neck]: 0.3, [B.head]: 0.7, [B.t0]: 0.5 };
    for (let i = 0; i < 3; i++) turn[B.t0 + 1 + i] = 0.35;
    for (const { b, stiff, damp } of LIMBER)
      for (let a = 0; a < 3; a++) {
        const q = b * 3 + a,
          want = n[q] + (a === 1 ? this.bend * (turn[b] ?? 0) : 0);
        if (!this.loose) soft[q] = want;
        for (let k = 0; k < steps; k++) {
          sway[q] += ((want - soft[q]) * stiff * stiff - sway[q] * 2 * damp * stiff) * h;
          soft[q] += sway[q] * h;
        }
      }
    this.loose = true;
    this.bones.forEach((b, i) => b.rotation.set(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]));
    for (const { b } of LIMBER) this.bones[b].rotation.set(soft[b * 3], soft[b * 3 + 1], soft[b * 3 + 2]);
    // 足した節は、前後の節の曲がりを半分ずつ受け持つ
    for (const [b, from] of [
      [B.loin, B.chest],
      [B.nape, B.neck],
    ]) {
      const r = this.bones[from].rotation;
      this.bones[b].rotation.set(r.x * 0.5, r.y * 0.5, r.z * 0.5);
    }
    // 跳んで下りた勢いで、体が縦に縮んで横へふくらむ。体積は変えない
    if (dt > 0) {
      const at = this.group.position.y + n[n.length - 1] * SIZE,
        v = (at - this.lift) / dt,
        hit = Math.max(-40, Math.min(40, (v - this.fall) / Math.max(dt, 1 / 60)));
      this.lift = at;
      this.fall = Math.max(-4, Math.min(4, v));
      for (let k = 0; k < steps; k++) {
        this.bounce += (hit * 0.9 - this.squash * 210 - this.bounce * 13) * h;
        this.squash += this.bounce * h;
      }
      this.squash = Math.max(-0.1, Math.min(0.13, this.squash));
    }
    const wide = 1 / Math.sqrt(1 - this.squash);
    this.root.scale.set(SIZE * wide, SIZE * (1 - this.squash), SIZE * wide);
    this.blink = (this.blink + dt) % 3.7;
    this.lids.offset.x = this.asleep || this.blink < 0.13 ? 0.5 : 0;
    this.bones[0].position.y = n[n.length - 1] + 0.004;
  }
  dispose() {
    this.group.removeFromParent();
    // 体と毛の形は使い回す
    this.parts[1]?.geometry.dispose();
    this.lids.dispose();
    for (const m of new Set(this.parts.map((p) => p.material as THREE.Material))) m.dispose();
    this.parts[0]?.skeleton.dispose();
  }
}
