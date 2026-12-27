import * as THREE from 'three';

/**
 * 揺れもの（スプリングボーン）。髪は前後左右の4房を根元側・毛先側の2節で、裾は腰まわりの6か所、
 * 胸元（ネクタイ・リボン・上着の前）は1か所を、それぞれ別のばねで揺らす。
 * 節はVRMと同じく、元の形へ戻る強さ・空気の抵抗・重力・体への当たりを持つ。形を動かすのは頂点側（materials.ts の swayed）
 */
export const LOCKS = 4,
  HEMS = 6;
export interface Sway {
  /** 髪。前・右・後・左の根元側、続けて毛先側 */ hair: { value: THREE.Vector4[] };
  /** 裾。前から右回り */ hem: { value: THREE.Vector4[] };
  /** 胸元。w は風の位相 */ bust: { value: THREE.Vector4 };
  /** 手首の位置（右手。左は左右を入れ替える）と、親指を曲げる度合い */ hand: { value: THREE.Vector4 };
  /** 親指の曲げの半径、手のひらの幅 */ thumb: { value: THREE.Vector4 };
  /** 指先を柄に沿わせる半径、第2関節の y・x、度合い */ roll: { value: THREE.Vector4 };
  /** 頭のてっぺん、腰、裾（スカートは正、長い上着は負、0 なら揺らさない）、胸元の高さ */ span: {
    value: THREE.Vector4;
  };
}
export const still = (): Sway => ({
  hair: { value: Array.from({ length: LOCKS * 2 }, () => new THREE.Vector4()) },
  hem: { value: Array.from({ length: HEMS }, () => new THREE.Vector4()) },
  bust: { value: new THREE.Vector4() },
  hand: { value: new THREE.Vector4() },
  thumb: { value: new THREE.Vector4(1, 1, 0, 0) },
  roll: { value: new THREE.Vector4(1, 0, 0, 0) },
  span: { value: new THREE.Vector4(9, 0, 0, 9) },
});

/** 戻る強さ、抵抗、ずれの上限(m)、重力で垂れる量(m)、体の側へ入ってよい量(m) */
interface Feel {
  k: number;
  drag: number;
  most: number;
  droop: number;
  inner: number;
}
const FEEL: Record<'root' | 'tip' | 'hem' | 'bust', Feel> = {
  root: { k: 235, drag: 13, most: 0.065, droop: 0.012, inner: 0.012 },
  tip: { k: 82, drag: 5.4, most: 0.2, droop: 0.06, inner: 0.03 },
  hem: { k: 170, drag: 9, most: 0.13, droop: 0.05, inner: 0.03 },
  bust: { k: 480, drag: 17, most: 0.012, droop: 0, inner: 0.004 },
};
interface Node {
  bone: THREE.Object3D;
  rest: THREE.Vector3;
  /** 体から見た外向き */ out: THREE.Vector3;
  feel: Feel;
  to: THREE.Vector4;
  /** 根元側の節。毛先はこの動きに引かれる */ root?: Node;
  at: THREE.Vector3;
  v: THREE.Vector3;
  /** 元の位置からのずれ */ gap: THREE.Vector3;
}
const T = new THREE.Vector3(),
  D = new THREE.Vector3(),
  A = new THREE.Vector3(),
  Q = new THREE.Quaternion(),
  STEP = 1 / 120;

export class Springs {
  private nodes: Node[] = [];
  private wind = Math.random() * 6;
  constructor(
    readonly s: Sway,
    bone: Record<string, THREE.Object3D>,
    private scale: number,
  ) {
    const add = (b: THREE.Object3D, rest: number[], out: number[], feel: Feel, to: THREE.Vector4, root?: Node) => {
      const n: Node = {
        bone: b,
        rest: new THREE.Vector3(...rest),
        out: new THREE.Vector3(...out).normalize(),
        feel,
        to,
        root,
        at: new THREE.Vector3(NaN),
        v: new THREE.Vector3(),
        gap: new THREE.Vector3(),
      };
      this.nodes.push(n);
      return n;
    };
    for (let i = 0; i < LOCKS; i++) {
      const a = (i / LOCKS) * Math.PI * 2,
        x = Math.sin(a),
        z = Math.cos(a),
        r = add(bone.head, [x * 0.1, 0.05, z * 0.1], [x, 0, z], FEEL.root, s.hair.value[i]);
      add(bone.head, [x * 0.12, -0.17, z * 0.12], [x, 0, z], FEEL.tip, s.hair.value[LOCKS + i], r);
    }
    if (s.span.value.z)
      for (let i = 0; i < HEMS; i++) {
        const a = (i / HEMS) * Math.PI * 2;
        add(
          bone.hips,
          [Math.sin(a) * 0.17, -0.25, Math.cos(a) * 0.15],
          [Math.sin(a), 0, Math.cos(a)],
          FEEL.hem,
          s.hem.value[i],
        );
      }
    add(bone.torso, [0, 0.12, 0.1], [0, 0, 1], FEEL.bust, s.bust.value);
  }

  update(dt: number) {
    this.wind = (this.wind + dt * 2.1) % (Math.PI * 200);
    for (const n of this.nodes) {
      const f = n.feel;
      // 骨に付いた元の位置。体が傾いた分だけ、重力の向きへ垂らす
      T.copy(n.rest).applyMatrix4(n.bone.matrixWorld);
      n.bone.getWorldQuaternion(Q);
      if (f.droop)
        T.sub(
          D.set(0, 1, 0)
            .sub(A.set(0, 1, 0).applyQuaternion(Q))
            .multiplyScalar(f.droop),
        );
      if (n.root) T.addScaledVector(n.root.gap, 0.7);
      if (!(n.at.distanceTo(T) < 0.9)) {
        n.at.copy(T);
        n.v.set(0, 0, 0);
      }
      for (let left = Math.min(dt, 0.05); left > 1e-6; left -= STEP) {
        const h = Math.min(left, STEP);
        n.v.addScaledVector(D.copy(T).sub(n.at), f.k * h).multiplyScalar(Math.exp(-f.drag * h));
        n.at.addScaledVector(n.v, h);
      }
      D.copy(n.at).sub(T);
      if (D.length() > f.most * 2) n.at.copy(T).add(D.setLength(f.most * 2));
      // 上限へなめらかに近づける。急に止まって見えない
      const l = D.length();
      n.gap.copy(D).multiplyScalar(l > 1e-6 ? (f.most * Math.tanh(l / f.most)) / l : 0);
      T.copy(n.gap);
      if (n.root) T.addScaledVector(n.root.gap, 0.7);
      if (f.droop)
        T.sub(
          D.set(0, 1, 0)
            .sub(A.set(0, 1, 0).applyQuaternion(Q))
            .multiplyScalar(f.droop),
        );
      T.applyQuaternion(Q.invert()).multiplyScalar(1 / this.scale);
      // 体の中へは入れない
      const into = -T.dot(n.out);
      if (into > f.inner) T.addScaledVector(n.out, into - f.inner);
      n.to.set(T.x, T.y, T.z, this.wind);
    }
  }
}
