import * as THREE from 'three';
import { GeoBag } from '../render/geo';
import { toonMaterial } from '../render/materials';
import type { World } from './world';

export interface Shot {
  kind: 'paper' | 'tornado' | 'wave';
  x: number;
  z: number;
  vx: number;
  vz: number;
  r: number;
  dmg: number;
  life: number;
  age: number;
  range: number;
  hit: boolean;
  slot: number;
  homing: number;
}
const PAPERS = 48,
  TORNADOS = 4,
  WAVES = 3;

/** 敵の飛び道具：書類・領収書の竜巻・衝撃波 */
export class Projectiles {
  readonly group = new THREE.Group();
  shots: Shot[] = [];
  private paper: THREE.InstancedMesh;
  private tornado: THREE.Mesh[] = [];
  private wave: THREE.Mesh[] = [];
  private o = new THREE.Object3D();

  constructor() {
    this.paper = new THREE.InstancedMesh(
      new GeoBag()
        .box(0.42, 0.05, 0.56, 0xffffff)
        .box(0.3, 0.06, 0.05, 0xd02020, { p: [0, 0, 0.12] })
        .box(0.3, 0.06, 0.04, 0x606060, { p: [0, 0, -0.05] })
        .build(),
      new THREE.MeshBasicMaterial({ vertexColors: true }),
      PAPERS,
    );
    this.paper.frustumCulled = false;
    this.group.add(this.paper);
    const tm = toonMaterial(THREE.DoubleSide);
    for (let i = 0; i < TORNADOS; i++) {
      const g = new GeoBag();
      for (let k = 0; k < 26; k++) {
        const h = k / 26,
          a = k * 1.15,
          r = 0.25 + h * 0.75;
        g.box(0.36, 0.5, 0.03, k % 4 === 0 ? 0xff9ab0 : 0xffffff, {
          p: [Math.cos(a) * r, 0.2 + h * 2.3, Math.sin(a) * r],
          r: [0.3, -a + Math.PI / 2, 0.4],
        });
      }
      const m = new THREE.Mesh(g.build(), tm);
      m.visible = false;
      m.frustumCulled = false;
      this.tornado.push(m);
      this.group.add(m);
    }
    for (let i = 0; i < WAVES; i++) {
      const m = new THREE.Mesh(
        new THREE.CylinderGeometry(1, 1, 0.75, 48, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xffa020,
          transparent: true,
          opacity: 0.6,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      m.visible = false;
      m.frustumCulled = false;
      this.wave.push(m);
      this.group.add(m);
    }
  }

  private add(s: Partial<Shot> & Pick<Shot, 'kind' | 'x' | 'z' | 'dmg'>) {
    this.shots.push({ vx: 0, vz: 0, r: 0.35, life: 3, age: 0, range: 0, hit: false, slot: -1, homing: 0, ...s });
  }
  throwPaper(x: number, z: number, dir: number, speed: number, dmg: number) {
    if (this.shots.filter((s) => s.kind === 'paper').length < PAPERS)
      this.add({ kind: 'paper', x, z, vx: Math.sin(dir) * speed, vz: Math.cos(dir) * speed, dmg, life: 2.6 });
  }
  spawnTornado(x: number, z: number, dir: number, speed: number, dmg: number, r: number, life: number) {
    const slot = this.tornado.findIndex((m) => !m.visible);
    if (slot < 0) return;
    this.tornado[slot].visible = true;
    this.add({
      kind: 'tornado',
      x,
      z,
      vx: Math.sin(dir) * speed,
      vz: Math.cos(dir) * speed,
      dmg,
      r,
      life,
      slot,
      homing: 1.1,
    });
  }
  spawnWave(x: number, z: number, speed: number, range: number, dmg: number) {
    const slot = this.wave.findIndex((m) => !m.visible);
    if (slot < 0) return;
    this.wave[slot].visible = true;
    this.add({ kind: 'wave', x, z, vx: speed, dmg, r: 0.5, life: range / speed, range, slot });
  }

  update(dt: number, w: World) {
    const p = w.player,
      b = w.stage.area();
    for (const s of this.shots) {
      s.life -= dt;
      s.age += dt;
      if (s.kind === 'wave') {
        s.r = 0.5 + s.vx * s.age;
        const d = Math.hypot(p.x - s.x, p.z - s.z);
        if (!s.hit && Math.abs(d - s.r) < 0.4) s.hit = p.receive(s.dmg, s.x, s.z, { knock: 9 }) !== 'ignored';
        const m = this.wave[s.slot];
        m.position.set(s.x, 0.4, s.z);
        m.scale.set(s.r, 1 + Math.sin(s.age * 40) * 0.2, s.r);
        (m.material as THREE.MeshBasicMaterial).opacity = 0.7 * Math.min(1, s.life * 4);
        continue;
      }
      if (s.homing) {
        const dx = p.x - s.x,
          dz = p.z - s.z,
          d = Math.hypot(dx, dz) || 1,
          sp = Math.hypot(s.vx, s.vz),
          k = s.homing * dt;
        s.vx += (dx / d) * sp * k;
        s.vz += (dz / d) * sp * k;
        const n = sp / (Math.hypot(s.vx, s.vz) || 1);
        s.vx *= n;
        s.vz *= n;
      }
      s.x += s.vx * dt;
      s.z += s.vz * dt;
      if (!s.hit && Math.hypot(p.x - s.x, p.z - s.z) < s.r + 0.3) {
        const r = p.receive(s.dmg, s.x, s.z, { knock: s.kind === 'paper' ? 3 : 7 });
        // 回避ですり抜けた飛び道具は、そのまま通り過ぎる
        if (r !== 'ignored') s.hit = true;
        if (r === 'hit' && s.kind === 'paper') {
          s.life = 0;
          w.fx.papers(s.x, 1, s.z, 4);
        }
      }
      if (
        s.kind === 'paper' &&
        (s.x < b.minX - 0.3 || s.x > b.maxX + 0.3 || s.z < b.minZ - 0.3 || s.z > b.maxZ + 0.3)
      ) {
        s.life = 0;
        w.fx.papers(s.x, 0.8, s.z, 2);
      }
      if (s.kind === 'tornado') {
        s.x = Math.max(b.minX, Math.min(b.maxX, s.x));
        s.z = Math.max(b.minZ, Math.min(b.maxZ, s.z));
        const m = this.tornado[s.slot];
        m.position.set(s.x, 0, s.z);
        m.rotation.y = -s.age * 11;
        m.scale.setScalar(Math.min(1, s.age * 4, s.life * 3 + 0.05));
      }
    }
    for (const s of this.shots) if (s.life <= 0) this.hide(s);
    this.shots = this.shots.filter((s) => s.life > 0);
    let n = 0;
    for (const s of this.shots)
      if (s.kind === 'paper') {
        this.o.position.set(s.x, 0.95, s.z);
        this.o.rotation.set(0.25, Math.atan2(s.vx, s.vz) + s.age * 14, 0);
        this.o.updateMatrix();
        this.paper.setMatrixAt(n++, this.o.matrix);
      }
    this.paper.count = n;
    this.paper.instanceMatrix.needsUpdate = true;
  }
  private hide(s: Shot) {
    if (s.kind === 'tornado') this.tornado[s.slot].visible = false;
    if (s.kind === 'wave') this.wave[s.slot].visible = false;
  }
  clear() {
    for (const s of this.shots) this.hide(s);
    this.shots = [];
    this.paper.count = 0;
  }
}
