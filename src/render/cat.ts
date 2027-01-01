import * as THREE from 'three';
import GAIT from '../motion/gait.json';
import type { CatId } from '../config/cats';
import { coatOf, EYE, faceSheet, NOSE, SPINE, TAIL } from './coat';
import { GeoBag, type V3 } from './geo';
import { coatMaterial, decalMaterial, outlineMaterial, toonMaterial } from './materials';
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
    this.body(b[0] * 0.9, b[1] * 0.8, b[2] * 0.35, b[3] * 0.25);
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
      root = new THREE.Group();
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
      line = outlineMaterial(0.0036);
    this.lids = faceSheet().clone();
    add(body, coatMaterial());
    add(extra, m);
    add(eyes, decalMaterial(this.lids));
    add(mouth, decalMaterial(faceSheet()));
    add(fur, coatMaterial(true));
    // 毛束の輪郭線は奥へずらし、体の外側の縁だけに出す
    const rim = outlineMaterial(0.0022);
    rim.side = THREE.DoubleSide;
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
      const w = p === 'run' ? 0.03 : 0.1;
      r.y[B.hip] = s(q + 0.4) * w;
      r.y[B.chest] = -s(q + 0.4) * w * 1.8;
      r.y[B.head] = s(q + 0.4) * w * 0.8;
      r.z[B.hip] = s(q) * w * 0.5;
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
      r.body(0, s(t * 2) * 1.2, 0, s(t * 0.9) * 4);
      r.y[B.head] = s(t * 0.6) * 0.4;
      r.y[B.neck] = s(t * 0.6 - 0.3) * 0.15;
      tail(0, 0.17, 1.8);
    } else if (p === 'sit') {
      r.body(46, 40 + s(t * 1.7) * 0.8, 14, s(t * 0.8) * 3 - 2);
      r.legs([[-14, 2, 74]], [[84, -76, 84, 88]]);
      r.z[B.bl] = 0.2;
      r.z[B.br] = -0.2;
      r.y[B.head] = s(t * 0.5) * 0.45;
      tail(-0.5, 0.24, 1.6);
    } else if (p === 'groom') {
      // 座って前足をなめ、顔をぬぐう
      const a = s(t * 7),
        k = s(t * 0.9) > -0.2 ? 1 : 0;
      r.body(46, 42, 20, k ? -26 + a * 6 : -4);
      r.legs([[-14, 2, 74], k ? [58 + a * 8, 122 + a * 10, 160] : [-14, 2, 74]], [[84, -76, 84, 88]]);
      r.y[B.head] = k ? -0.25 : s(t * 0.5) * 0.4;
      r.z[B.bl] = 0.2;
      r.z[B.br] = -0.2;
      tail(-0.5, 0.2, 1.4);
    } else if (p === 'eat') {
      // 頭を皿まで下げて、小刻みに食べる
      r.body(-6, -20, -58, -34 + s(t * 11) * 7);
      r.legs([[4, 34, 62, 70]], [[26, -44, 6, 80]]);
      tail(0.1, 0.16, 2.2);
    } else if (p === 'stretch') {
      // 前足を伸ばして胸を床へ、腰は高く
      const a = s(t * 2.4) * 2;
      r.body(-24 + a, -20 + a, 16, 6);
      r.legs([[52, 70, 84]], [[14, -30, 6, 78]]);
      tail(-0.75, 0.12, 3);
    } else if (p === 'cheer') {
      const a = s(t * 11) * 26;
      r.body(66, 62, 30, 2);
      r.legs(
        [
          [62 + a, 112 + a, 140],
          [62 - a, 112 - a, 140],
        ],
        [[72, -58, 76, 86]],
      );
      tail(-0.6, 0.26, 6);
    } else if (p === 'leap') {
      r.body(14, 6, 4, -2);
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
      r.body(64, 60, 26, -6);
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
      r.body(48, 50, 26, 4);
      r.legs(
        [
          [40 + a * 46, 84 + a * 52, 110 + a * 40],
          [40 - a * 46, 84 - a * 52, 110 - a * 40],
        ],
        [[46, -44, 20, 82]],
      );
      r.y[B.chest] = a * 0.2;
      tail(-0.3, 0.2, 9);
    } else {
      r.body(0, s(t * 1.6) * 1.6, -14, -22);
      r.legs([[-48, 82, 90]], [[84, -78, 84, 88]]);
      r.y[B.hip] = 0.2;
      r.y[B.chest] = 0.35;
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
      if (this.last) this.goal.forEach((v, i) => (this.off[i] = this.now[i] - v));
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
  update(dt: number, rate = 11) {
    this.solve();
    const k = Math.exp(-rate * dt),
      n = this.now;
    for (let i = 0; i < n.length; i++) n[i] = this.goal[i] + (this.off[i] *= k);
    // 曲がるときは、頭から先に体をひねる
    const y = this.group.rotation.y,
      d = Math.atan2(Math.sin(y - this.yaw), Math.cos(y - this.yaw));
    this.yaw = y;
    if (dt > 0) this.bend += (Math.max(-0.45, Math.min(0.45, (d / dt) * 0.07)) - this.bend) * (1 - Math.exp(-9 * dt));
    this.bones.forEach((b, i) => b.rotation.set(n[i * 3], n[i * 3 + 1], n[i * 3 + 2]));
    this.bones[B.chest].rotation.y += this.bend * 0.5;
    this.bones[B.head].rotation.y += this.bend * 0.8;
    this.bones[B.t0].rotation.y += this.bend * 0.7;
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
