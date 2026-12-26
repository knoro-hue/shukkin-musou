import * as THREE from 'three';

const KEEP = 9,
  SUB = 4,
  ROWS = (KEEP - 1) * SUB + 1,
  a = new THREE.Vector3(),
  b = new THREE.Vector3(),
  c = new THREE.Color();
interface Cut {
  base: THREE.Vector3;
  tip: THREE.Vector3;
  age: number;
}

/** 武器が通った跡。実際の刃先の位置をつないで帯にする */
export class Trail {
  readonly mesh: THREE.Mesh;
  private cuts: Cut[] = [];
  private pos: THREE.BufferAttribute;
  private col: THREE.BufferAttribute;
  constructor() {
    const g = new THREE.BufferGeometry(),
      idx: number[] = [];
    this.pos = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3);
    this.col = new THREE.BufferAttribute(new Float32Array(ROWS * 6), 3);
    for (let i = 0; i < ROWS - 1; i++) {
      const k = i * 2;
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
    g.setIndex(idx);
    g.setAttribute('position', this.pos);
    g.setAttribute('color', this.col);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
  /** from に付いた武器の、根元と先の高さ。null なら跡が消えるのを待つ */
  update(dt: number, from: THREE.Object3D | null, low: number, high: number, color: number) {
    for (const q of this.cuts) q.age += dt;
    while (this.cuts.length && this.cuts[0].age > 0.13) this.cuts.shift();
    if (from && dt > 0) {
      const q =
        this.cuts.length >= KEEP ? this.cuts.shift()! : { base: new THREE.Vector3(), tip: new THREE.Vector3(), age: 0 };
      q.age = 0;
      from.localToWorld(q.base.set(0, low, 0));
      from.localToWorld(q.tip.set(0, high, 0));
      this.cuts.push(q);
    }
    const n = this.cuts.length;
    this.mesh.visible = n > 1;
    if (n < 2) return;
    c.set(color);
    for (let r = 0; r < ROWS; r++) {
      const f = Math.min(n - 1.0001, r / SUB),
        i = Math.floor(f),
        k = f - i,
        at = (j: number) => this.cuts[Math.max(0, Math.min(n - 1, j))];
      // 前後の点も使ってなめらかな弧にする
      const mix = (key: 'base' | 'tip', out: THREE.Vector3) => {
        const p0 = at(i - 1)[key],
          p1 = at(i)[key],
          p2 = at(i + 1)[key],
          p3 = at(i + 2)[key],
          k2 = k * k,
          k3 = k2 * k;
        for (const x of ['x', 'y', 'z'] as const)
          out[x] =
            0.5 *
            (2 * p1[x] +
              (p2[x] - p0[x]) * k +
              (2 * p0[x] - 5 * p1[x] + 4 * p2[x] - p3[x]) * k2 +
              (3 * p1[x] - p0[x] - 3 * p2[x] + p3[x]) * k3);
      };
      mix('base', a);
      mix('tip', b);
      this.pos.setXYZ(r * 2, a.x, a.y, a.z);
      this.pos.setXYZ(r * 2 + 1, b.x, b.y, b.z);
      const v = Math.max(0, 1 - (at(i).age * (1 - k) + at(i + 1).age * k) / 0.13);
      this.col.setXYZ(r * 2, c.r * v * 0.15, c.g * v * 0.15, c.b * v * 0.15);
      this.col.setXYZ(r * 2 + 1, c.r * v * 2.1, c.g * v * 2.1, c.b * v * 2.1);
    }
    this.pos.needsUpdate = this.col.needsUpdate = true;
  }
  clear() {
    this.cuts = [];
    this.mesh.visible = false;
  }
}
