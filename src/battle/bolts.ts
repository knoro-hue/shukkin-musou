import * as THREE from 'three';
import type { ShotDef } from '../config/moves';
import { shotGeometry } from '../render/arsenal';

export type BoltKind = ShotDef['kind'] | 'paper';
type P3 = [number, number, number];
interface Bolt {
  kind: BoltKind;
  from: P3;
  to: () => P3;
  t: number;
  sec: number;
  /** 横と上へのふくらみ */ bow: number;
  rise: number;
  size: number;
}
const KINDS: BoltKind[] = ['bullet', 'slug', 'card', 'orb', 'rock', 'paper'],
  MAX = 36,
  A = new THREE.Vector3(),
  B = new THREE.Vector3(),
  Z = new THREE.Vector3(0, 0, 1);

/** 飛んでいく弾・札・書類。当たる時刻は決まっていて、必ずその瞬間に相手へ届く */
export class Bolts {
  readonly group = new THREE.Group();
  private mesh = {} as Record<BoltKind, THREE.InstancedMesh>;
  private list: Bolt[] = [];
  private o = new THREE.Object3D();
  private time = 0;
  constructor() {
    const mat = new THREE.MeshBasicMaterial({ vertexColors: true }),
      paper = new THREE.BoxGeometry(0.34, 0.02, 0.46),
      n = paper.attributes.position.count;
    paper.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(0.96), 3));
    for (const k of KINDS) {
      const m = new THREE.InstancedMesh(k === 'paper' ? paper : shotGeometry(k), mat, MAX);
      m.count = 0;
      m.visible = m.frustumCulled = false;
      this.mesh[k] = m;
      this.group.add(m);
    }
  }
  fire(kind: BoltKind, from: P3, to: () => P3, sec: number, bow = 0, rise = 0, size = 1) {
    this.list.push({ kind, from, to, t: 0, sec, bow, rise, size });
  }
  private at(b: Bolt, k: number, out: THREE.Vector3) {
    const q = b.to(),
      dx = q[0] - b.from[0],
      dz = q[2] - b.from[2],
      d = Math.hypot(dx, dz) || 1,
      s = 4 * k * (1 - k);
    return out.set(
      b.from[0] + dx * k + (dz / d) * b.bow * s,
      b.from[1] + (q[1] - b.from[1]) * k + b.rise * s,
      b.from[2] + dz * k - (dx / d) * b.bow * s,
    );
  }
  update(dt: number) {
    if (!this.list.length && !this.shown) return;
    this.time += dt;
    for (const b of this.list) b.t += dt;
    this.list = this.list.filter((b) => b.t < b.sec);
    this.shown = this.list.length > 0;
    for (const k of KINDS) {
      const m = this.mesh[k];
      let n = 0;
      for (const b of this.list) {
        if (b.kind !== k || n >= MAX) continue;
        const q = b.t / b.sec;
        this.at(b, q, A);
        this.at(b, Math.min(1, q + 0.03), B).sub(A);
        this.o.position.copy(A);
        if (B.lengthSq() > 1e-8) this.o.quaternion.setFromUnitVectors(Z, B.normalize());
        if (k === 'card' || k === 'paper') this.o.rotateY(this.time * 22 + n);
        if (k === 'rock') this.o.rotateX(this.time * 7 + n);
        this.o.scale.setScalar(b.size);
        this.o.updateMatrix();
        m.setMatrixAt(n++, this.o.matrix);
      }
      m.count = n;
      m.visible = n > 0;
      if (n) m.instanceMatrix.needsUpdate = true;
    }
  }
  private shown = false;
  clear() {
    this.list = [];
    this.shown = true;
    this.update(0);
  }
}
