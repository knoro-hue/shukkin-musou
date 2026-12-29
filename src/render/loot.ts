import * as THREE from 'three';
import { rand } from '../core/math';

const MAX = 72;
interface Bit {
  t: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spin: number;
}
/** 倒した相手からこぼれる硬貨とカケラ。床で弾んだあと、主人公へ吸い込まれる */
export class Loot {
  readonly group = new THREE.Group();
  private kinds: { mesh: THREE.InstancedMesh; bits: Bit[]; size: number }[];
  private o = new THREE.Object3D();
  constructor(private taken: () => void) {
    const make = (g: THREE.BufferGeometry, color: number, glow: number, size: number) => {
      const mesh = new THREE.InstancedMesh(g, new THREE.MeshToonMaterial({ color, emissive: glow }), MAX);
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.count = 0;
      this.group.add(mesh);
      return { mesh, bits: [] as Bit[], size };
    };
    this.kinds = [
      make(new THREE.CylinderGeometry(0.13, 0.13, 0.035, 14).rotateX(Math.PI / 2), 0xffc93c, 0x6a4000, 1),
      make(new THREE.OctahedronGeometry(0.15, 0).scale(0.7, 1.35, 0.7), 0x9adcff, 0x2468a8, 1),
    ];
  }
  drop(x: number, y: number, z: number, coins: number, gems: number) {
    [coins, gems].forEach((n, k) => {
      const { bits } = this.kinds[k];
      for (let i = 0; i < n && bits.length < MAX; i++) {
        const a = rand(0, 6.28),
          s = rand(1.2, 3.2);
        bits.push({
          t: -i * Math.min(0.03, 0.5 / n),
          x,
          y: y + 1,
          z,
          vx: Math.sin(a) * s,
          vy: rand(4, 6.5),
          vz: Math.cos(a) * s,
          spin: rand(0, 6),
        });
      }
    });
  }
  clear() {
    for (const k of this.kinds) {
      k.bits.length = 0;
      k.mesh.visible = false;
    }
  }
  /** p は受け取る人、floor はその足元の高さ */
  update(dt: number, p: { x: number; z: number }, floor: number) {
    for (const { mesh, bits, size } of this.kinds) {
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i];
        b.t += dt;
        if (b.t < 0) continue;
        if (b.t > 0.75) {
          // だんだん速く寄って行く。待たせすぎないよう、時間切れでも受け取る
          const dx = p.x - b.x,
            dy = floor + 1 - b.y,
            dz = p.z - b.z,
            d = Math.hypot(dx, dy, dz),
            go = (6 + (b.t - 0.75) * 34) * dt;
          if (d < 0.35 + go || b.t > 3) {
            bits.splice(i, 1);
            this.taken();
            continue;
          }
          b.x += (dx / d) * go;
          b.y += (dy / d) * go;
          b.z += (dz / d) * go;
          continue;
        }
        b.vy -= 17 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.z += b.vz * dt;
        if (b.y < floor + 0.16 && b.vy < 0) {
          b.y = floor + 0.16;
          b.vy *= -0.45;
          b.vx *= 0.6;
          b.vz *= 0.6;
        }
      }
      mesh.visible = bits.length > 0;
      mesh.count = bits.length;
      bits.forEach((b, i) => {
        this.o.position.set(b.x, b.y, b.z);
        this.o.rotation.set(0, b.spin + b.t * 9, 0);
        this.o.scale.setScalar(b.t < 0 ? 0 : size);
        this.o.updateMatrix();
        mesh.setMatrixAt(i, this.o.matrix);
      });
      if (bits.length) mesh.instanceMatrix.needsUpdate = true;
    }
  }
}
