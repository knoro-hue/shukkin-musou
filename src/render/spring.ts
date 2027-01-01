import * as THREE from 'three';

/**
 * 揺れもの（スプリングボーン）。髪は頭まわりの8方向を根元側・毛先側の2節で、裾は腰まわりの6か所、
 * 胸元（ネクタイ・リボン・上着の前）は1か所を、それぞれ別のばねで揺らす。
 * 節はVRMと同じく、元の形へ戻る強さ・空気の抵抗・重力・体への当たりを持つ。毛束ごとのばらつき（strands.ts）と、形を動かすのは頂点側（materials.ts の swayed）
 */
export const LOCKS = 8,
  HEMS = 6;
export interface Sway {
  /** 髪。前から右回りの根元側、続けて毛先側。w は動く速さ（0〜1） */ hair: { value: THREE.Vector4[] };
  /** 毛先の、少し前とさらに前の動き。束ごとに違う遅れで追いかけさせる */ lag: { value: THREE.Vector4[] };
  /** 裾。前から右回り */ hem: { value: THREE.Vector4[] };
  /** 胸元。w は風の位相 */ bust: { value: THREE.Vector4 };
  /** 手首の位置（右手。左は左右を入れ替える）と、親指を曲げる度合い */ hand: { value: THREE.Vector4 };
  /** 親指の曲げの半径、手のひらの幅 */ thumb: { value: THREE.Vector4 };
  /** 指先を柄に沿わせる半径、第2関節の y・x、度合い */ roll: { value: THREE.Vector4 };
  /** 短い上着の、風のはらみ方と、前を開けているか（1）。0 なら長い上着やスカートの揺れ方 */ flow: {
    value: THREE.Vector2;
  };
  /** 頭のてっぺん、腰、裾（スカートは正、長い上着は負、0 なら揺らさない）、胸元の高さ */ span: {
    value: THREE.Vector4;
  };
}
export const still = (): Sway => ({
  hair: { value: Array.from({ length: LOCKS * 2 }, () => new THREE.Vector4()) },
  lag: { value: Array.from({ length: LOCKS * 2 }, () => new THREE.Vector4()) },
  hem: { value: Array.from({ length: HEMS }, () => new THREE.Vector4()) },
  bust: { value: new THREE.Vector4() },
  hand: { value: new THREE.Vector4() },
  thumb: { value: new THREE.Vector4(1, 1, 0, 0) },
  roll: { value: new THREE.Vector4(1, 0, 0, 0) },
  flow: { value: new THREE.Vector2() },
  span: { value: new THREE.Vector4(9, 0, 0, 9) },
});

/** 髪の房が振れる角度の上限（rad）。inner は、顔や頭の側へ入ってよい割合 */
export const SWING = { front: 0.38, back: 0.85, inner: 0.04 };
/** いちばん遅れて動く束の、遅れ（秒）と、記録の間隔 */
const LATE = 0.26,
  TICK = 1 / 60,
  KEEP = Math.round(LATE / TICK) + 1;

/** 戻る強さ、抵抗、ずれの上限(m)、重力で垂れる量(m)、体の側へ入ってよい量(m) */
interface Feel {
  k: number;
  drag: number;
  most: number;
  droop: number;
  inner: number;
  /** 風を受ける割合 */ sail: number;
}
const FEEL: Record<'root' | 'tip' | 'hem' | 'bust', Feel> = {
  root: { k: 200, drag: 11, most: 0.07, droop: 0.012, inner: 0.012, sail: 0.25 },
  tip: { k: 74, drag: 4.4, most: 0.2, droop: 0.07, inner: 0.03, sail: 1 },
  hem: { k: 170, drag: 9, most: 0.13, droop: 0.05, inner: 0.03, sail: 0.5 },
  bust: { k: 480, drag: 17, most: 0.012, droop: 0, inner: 0.004, sail: 0 },
};
/** 場所ごとの風（m）。髪の毛先が流される量。z の負が奥 */
export const AIR: Record<'akiba' | 'office' | 'top' | 'home' | 'mall', [number, number, number]> = {
  akiba: [0.036, 0.003, 0.022],
  office: [0.012, 0, 0.006],
  mall: [0.008, 0, 0.004],
  top: [0.022, 0.004, 0.012],
  home: [0.007, 0, 0.004],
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
  UP = new THREE.Vector3(),
  W = new THREE.Vector3(),
  QI = new THREE.Quaternion(),
  STEP = 1 / 120;

export class Springs {
  /** いまの場所の風と、奥義で巻き上がる勢い（0〜1） */
  static readonly air = new THREE.Vector3();
  static gale = 0;
  private nodes: Node[] = [];
  private wind = Math.random() * 6;
  /** 毛先の動きの記録。新しい順に回して使う */
  private past = Array.from({ length: KEEP }, () => Array.from({ length: LOCKS }, () => new THREE.Vector4()));
  private head = 0;
  private since = 0;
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

  /** 毛先の動きを一定の間隔で記録し、半分前と全部前を取り出す */
  private remember(dt: number) {
    const tips = this.s.hair.value;
    for (this.since += Math.min(dt, 0.1); this.since >= TICK; this.since -= TICK) {
      this.head = (this.head + 1) % KEEP;
      this.past[this.head].forEach((v, i) => v.copy(tips[LOCKS + i]));
    }
    // 記録の合間は、次の記録へなめらかにつなぐ
    const f = this.since / TICK,
      back = (n: number) => this.past[(this.head - n + KEEP * 2) % KEEP];
    [Math.floor(KEEP / 2), KEEP - 1].forEach((n, j) => {
      const a = back(n),
        b = back(n - 1);
      for (let i = 0; i < LOCKS; i++) this.s.lag.value[j * LOCKS + i].lerpVectors(a[i], b[i], f);
    });
  }
  update(dt: number) {
    this.wind = (this.wind + dt * 2.1) % (Math.PI * 200);
    // 強まったり弱まったりする風。人ごとに時刻をずらす
    const g = this.wind,
      gust = 0.45 + 0.4 * Math.sin(g * 0.43) + 0.3 * Math.sin(g * 1.07 + 1.3) + 0.12 * Math.sin(g * 2.9),
      up = Springs.gale;
    let bone: THREE.Object3D | null = null;
    for (const n of this.nodes) {
      const f = n.feel;
      // 骨に付いた元の位置。体が傾いた分だけ、重力の向きへ垂らす
      T.copy(n.rest).applyMatrix4(n.bone.matrixWorld);
      if (n.bone !== bone) {
        bone = n.bone;
        bone.getWorldQuaternion(Q);
        UP.set(0, 1, 0).sub(A.set(0, 1, 0).applyQuaternion(Q));
        QI.copy(Q).invert();
      }
      if (f.droop) T.addScaledVector(UP, -f.droop);
      const a = Math.atan2(n.out.x, n.out.z);
      W.copy(Springs.air).multiplyScalar((gust + 0.25 * Math.sin(g * 1.9 + a * 2)) * f.sail);
      if (up) {
        // 術の気流：外へ広がりながら、巻き上がる
        A.copy(n.out).applyQuaternion(Q);
        W.addScaledVector(A, up * f.sail * (0.05 + 0.025 * Math.sin(g * 5 + a * 3)));
        W.y += up * f.sail * (0.12 + 0.03 * Math.sin(g * 6.1 + a * 2));
      }
      T.add(W);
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
      // 風で流された分は、元の位置に含めてあるので足し戻す
      T.copy(n.gap).add(W);
      if (n.root) T.addScaledVector(n.root.gap, 0.7);
      if (f.droop) T.addScaledVector(UP, -f.droop);
      T.applyQuaternion(QI).multiplyScalar(1 / this.scale);
      // 体の中へは入れない
      const into = -T.dot(n.out);
      if (into > f.inner) T.addScaledVector(n.out, into - f.inner);
      n.to.set(T.x, T.y, T.z, f === FEEL.bust ? this.wind : Math.min(1, n.v.length() / 2.2 + up * 0.7));
    }
    this.remember(dt);
  }
}
