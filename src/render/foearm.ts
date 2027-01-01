import * as THREE from 'three';
import { GREAT, isGreat, type FoeArmId, type SmallArmId } from '../config/foearms';
import { STANCES } from '../config/stance';
import { greatShape } from './greatarms';
import { GeoBag } from './geo';
import { metalMaterial, outlineMaterial } from './materials';
import type { CharModel } from './rig';
import { caster } from './shade';

const PI = Math.PI,
  STEEL = 0xaeb8c2,
  EDGE = 0xeef3f7,
  IRON = 0x4c535e,
  WRAP = 0x2b2f39,
  BRASS = 0x9c8350,
  WOOD = 0x5a3a26;
const cyl = (r0: number, r1: number, h: number, n = 14) => new THREE.CylinderGeometry(r0, r1, h, n);
/** 前後（z）と上下（y）で描いた形に、左右の厚みを付ける */
const plate = (at: [number, number][], thick: number) => {
  const s = new THREE.Shape(at.map(([z, y]) => new THREE.Vector2(z, y)));
  return new THREE.ExtrudeGeometry(s, {
    depth: thick,
    bevelEnabled: true,
    bevelSize: 0.006,
    bevelThickness: thick * 0.45,
    bevelSegments: 1,
  })
    .translate(0, 0, -thick / 2)
    .rotateY(-PI / 2);
};
/** 弧に沿った刃。a から b まで、半径 r、太さは根元の w から先の0へ */
const arc = (cz: number, cy: number, r: number, a: number, b: number, w: number) => {
  const out: [number, number][] = [],
    back: [number, number][] = [],
    N = 14;
  for (let i = 0; i <= N; i++) {
    const t = a + ((b - a) * i) / N,
      q = w * (1 - (i / N) ** 1.6);
    out.push([cz + Math.cos(t) * r, cy + Math.sin(t) * r]);
    back.unshift([cz + Math.cos(t) * (r - q), cy + Math.sin(t) * (r - q)]);
  }
  return [...out, ...back.slice(1)];
};
/** 形。握りの真ん中が原点で、+y が先、+z が刃の側 */
const SHAPES: Record<SmallArmId, (g: GeoBag) => void> = {
  sword: (g) => {
    g.add(cyl(0.0135, 0.0145, 0.2), WRAP, { p: [0, -0.02, 0] })
      .add(new THREE.SphereGeometry(0.021, 12, 9), BRASS, { p: [0, -0.13, 0] })
      .box(0.03, 0.026, 0.19, IRON, { p: [0, 0.092, 0] })
      .add(cyl(0.028, 0.036, 0.72, 4).rotateY(PI / 4), STEEL, { p: [0, 0.46, 0], s: [0.24, 1, 1.05] })
      .add(new THREE.ConeGeometry(0.028, 0.13, 4).rotateY(PI / 4), EDGE, { p: [0, 0.885, 0], s: [0.24, 1, 1.05] })
      .box(0.0135, 0.6, 0.009, IRON, { p: [0, 0.42, 0], line: 0 });
  },
  axe: (g) => {
    g.add(cyl(0.0145, 0.0165, 1.05), WOOD, { p: [0, 0.22, 0] })
      .add(cyl(0.0185, 0.0185, 0.17), WRAP, { p: [0, 0, 0] })
      .add(cyl(0.021, 0.021, 0.03), IRON, { p: [0, -0.3, 0] })
      .box(0.05, 0.13, 0.07, IRON, { p: [0, 0.64, 0] })
      .add(new THREE.ConeGeometry(0.02, 0.11, 10), STEEL, { p: [0, 0.78, 0] })
      .add(new THREE.ConeGeometry(0.03, 0.12, 4), IRON, { p: [0, 0.64, -0.085], r: [-PI / 2, 0, 0], s: [0.6, 1, 1] })
      .add(
        plate(
          [
            [0.02, 0.6],
            [0.13, 0.5],
            [0.2, 0.44],
            [0.235, 0.54],
            [0.245, 0.65],
            [0.23, 0.76],
            [0.19, 0.86],
            [0.12, 0.78],
            [0.02, 0.69],
          ],
          0.014,
        ),
        STEEL,
      )
      .add(
        plate(
          [
            [0.19, 0.45],
            [0.235, 0.54],
            [0.249, 0.65],
            [0.23, 0.76],
            [0.185, 0.85],
            [0.21, 0.75],
            [0.222, 0.65],
            [0.212, 0.55],
          ],
          0.017,
        ),
        EDGE,
        { line: 0 },
      );
  },
  kusari: (g) => {
    g.add(cyl(0.0125, 0.0145, 0.52), WOOD, { p: [0, 0.14, 0] })
      .add(cyl(0.0165, 0.0165, 0.15), WRAP)
      .add(cyl(0.019, 0.019, 0.05), IRON, { p: [0, 0.38, 0] })
      .add(new THREE.TorusGeometry(0.018, 0.0045, 6, 14), IRON, { p: [0, -0.135, 0], line: 0.5 })
      .add(plate(arc(0.02, 0.2, 0.22, PI * 0.56, PI * 0.02, 0.055), 0.011), STEEL)
      .add(plate(arc(0.02, 0.2, 0.206, PI * 0.5, PI * 0.03, 0.013), 0.014), EDGE, { line: 0 });
  },
};
/** 握りから刃の届く所まで（m） */
const ARM_REACH: Record<SmallArmId, number> = { sword: 0.62, axe: 0.5, kusari: 0.24 };
export const reachOf = (id: FoeArmId) => (isGreat(id) ? GREAT[id].reach : ARM_REACH[id]);
const shapes = new Map<SmallArmId, THREE.BufferGeometry>();
const foeArmGeometry = (id: SmallArmId) => {
  let g = shapes.get(id);
  if (!g) {
    const b = new GeoBag();
    SHAPES[id](b);
    g = b.build();
    g.userData.shared = true;
    shapes.set(id, g);
  }
  return g;
};

const LINKS = 34,
  A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  C = new THREE.Vector3(),
  D = new THREE.Vector3(),
  X = new THREE.Vector3(1, 0, 0);

/** 敵が手に持つ武器。鎖鎌は、鎖と分銅も動かす */
export class FoeArm {
  /** 手の取り付け口 */ private socket = new THREE.Group();
  private part = new THREE.Group();
  private chain: THREE.InstancedMesh | null = null;
  private ball: THREE.Mesh | null = null;
  private o = new THREE.Object3D();
  /** 分銅を飛ばしている先と、伸び具合（0〜1） */ private aim: THREE.Vector3 | null = null;
  private out = 0;
  private shown = true;
  /** 大型武器の、属性の色で光る部分 */ private glow: THREE.MeshBasicMaterial | null = null;
  show(on: boolean) {
    this.part.visible = on;
    for (const o of [this.chain, this.ball]) if (o) o.visible = on;
    this.shown = on;
  }
  constructor(
    readonly id: FoeArmId,
    private model: CharModel,
    private scene: THREE.Object3D,
    /** その人の色 */ tint = 0xffd9a0,
  ) {
    const great = isGreat(id) ? greatShape(id) : null,
      g = great ? great.metal : foeArmGeometry(id as SmallArmId),
      k = 1 / 1.14;
    this.part.add(
      new THREE.Mesh(g, metalMaterial()),
      new THREE.Mesh(g, outlineMaterial(0.006)),
      caster(new THREE.Mesh(g)),
    );
    // 手のひらの柄の通り道に合わせ、親指の側へ刃を立てる
    this.socket.position.copy(model.palm.at);
    this.socket.rotation.set(PI / 2 + (great ? 0.12 : 0), 0, 0);
    this.part.scale.setScalar(k);
    this.socket.add(this.part);
    model.bone.handR.add(this.socket);
    model.grasp = 'hilt';
    if (great && isGreat(id)) {
      this.glow = new THREE.MeshBasicMaterial({
        color: new THREE.Color(tint).multiplyScalar(1.5),
      });
      this.part.add(new THREE.Mesh(great.core, this.glow));
      // 両手で持つ。左手は柄の上を追いかけて握る
      model.stance = { ...STANCES.harisen, guide: GREAT[id].guide };
      model.shaft = this.part;
    }
    if (id !== 'kusari' && !(isGreat(id) && GREAT[id].cast)) return;
    const link = new THREE.TorusGeometry(0.017, 0.0045, 5, 10).scale(1.35, 1, 1),
      mat = new THREE.MeshLambertMaterial({ color: 0x7c8592 });
    this.chain = new THREE.InstancedMesh(link, mat, LINKS);
    this.chain.frustumCulled = false;
    this.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 1), new THREE.MeshLambertMaterial({ color: IRON }));
    this.chain.visible = this.ball.visible = id === 'kusari';
    scene.add(this.chain, this.ball);
  }
  /** 分銅を at へ飛ばす。k は 0 で手元、1 で届いた所 */
  cast(at: THREE.Vector3 | null, k = 0) {
    this.aim = at;
    this.out = k;
  }
  update() {
    const { chain, ball, model } = this;
    if (!chain || !ball) return;
    // 大型武器の鎖は、飛ばす間だけ柄の尻から伸びる
    const long = this.id !== 'kusari';
    chain.visible = ball.visible =
      this.shown && model.group.visible && model.opacity > 0.5 && (!long || (!!this.aim && this.out > 0.02));
    if (!chain.visible) return;
    model.group.updateMatrixWorld(true);
    this.part.localToWorld(A.set(0, long ? -0.85 : -0.15, 0));
    if (long) B.copy(A);
    else model.bone.handL.localToWorld(B.copy(model.palm.at).setX(-model.palm.at.x));
    C.copy(B).y -= 0.34;
    if (this.aim) C.lerp(this.aim, this.out);
    ball.position.copy(C);
    // 鎌の尻から左手まではたるませ、左手から分銅までは張る
    const n1 = long ? 0 : this.aim ? 10 : 20,
      at = (i: number, v: THREE.Vector3) => {
        if (i < n1) {
          const k = i / n1;
          v.lerpVectors(A, B, k).y -= 4 * k * (1 - k) * 0.2;
        } else v.lerpVectors(B, C, (i - n1) / (LINKS - 1 - n1));
        return v;
      };
    for (let i = 0; i < LINKS; i++) {
      at(i, this.o.position);
      at(Math.min(LINKS - 1, i + 1), D).sub(this.o.position);
      if (D.lengthSq() > 1e-8) this.o.quaternion.setFromUnitVectors(X, D.normalize());
      if (i % 2) this.o.rotateX(PI / 2);
      this.o.updateMatrix();
      chain.setMatrixAt(i, this.o.matrix);
    }
    chain.instanceMatrix.needsUpdate = true;
  }
  dispose() {
    this.socket.removeFromParent();
    this.glow?.dispose();
    if (this.glow) this.model.stance = this.model.shaft = null;
    for (const m of [this.chain, this.ball]) {
      if (!m) continue;
      this.scene.remove(m);
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.chain?.dispose();
  }
}
