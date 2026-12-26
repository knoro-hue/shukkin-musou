import * as THREE from 'three';
import type { WeaponId } from '../config/weapons';
import { lerp } from '../core/math';
import { wardGeometry, weaponGeometry } from './arsenal';
import { metalMaterial, outlineMaterial } from './materials';
import { caster } from './shade';
import type { CharModel } from './rig';

/** 左右の手や足に着ける武器の、着ける骨 [根元側, 先側] */
const WORN: Partial<Record<WeaponId, [string, string]>> = { fists: ['arm*2', 'hand*'], legs: ['leg*2', 'foot*'] };

/** 人物が構えている武器。戦いと必殺の映像で共用する */
export class Held {
  readonly parts: THREE.Group[] = [];
  /** 槍の障壁 */ private ward: THREE.Group | null = null;
  private turn = 0;

  constructor(
    model: CharModel,
    readonly id: WeaponId,
    kind = 0,
    tier = 0,
  ) {
    const hang = (to: THREE.Object3D, g: THREE.BufferGeometry) => {
      const m = new THREE.Group();
      m.add(new THREE.Mesh(g, metalMaterial()), new THREE.Mesh(g, outlineMaterial(0.007)), caster(new THREE.Mesh(g)));
      to.add(m);
      this.parts.push(m);
      return m;
    };
    const worn = WORN[id];
    if (worn) {
      worn.forEach((name, i) => {
        const g = weaponGeometry(id, kind, tier, i === 1);
        for (const s of ['R', 'L']) hang(model.bone[name.replace('*', s)], g);
      });
      return;
    }
    const g = weaponGeometry(id, kind, tier);
    if (id === 'psy') {
      hang(model.group, g);
      return;
    }
    const main = hang(model.bone.handR, g);
    if (id === 'rulers') hang(model.bone.handL, g);
    if (id === 'umbrella') {
      const w = wardGeometry(kind);
      this.ward = new THREE.Group();
      this.ward.add(new THREE.Mesh(w, metalMaterial(THREE.DoubleSide)), new THREE.Mesh(w, outlineMaterial(0.01)));
      this.ward.visible = false;
      main.add(this.ward);
    }
  }
  /** 身に着ける武器か（握りの向きを変えない） */
  private get fixed() {
    return this.id in WORN;
  }
  /** grip は突きの握り（0〜1）。突きでは腕の延長へ、ふだんは親指の側へ向ける */
  pose(grip: number, guard: boolean, dt: number) {
    if (this.fixed) return;
    if (this.id === 'psy') {
      this.turn += dt * 1.5;
      this.parts[0].position.set(0, 1.12 + Math.sin(this.turn * 1.3) * 0.05, 0);
      this.parts[0].rotation.y = this.turn;
      return;
    }
    const gun = this.id === 'stapler',
      tilt = gun ? Math.PI + 0.23 : lerp(Math.PI / 2 + 0.12, Math.PI - 0.06, grip);
    for (const m of this.parts) {
      m.position.set(0.01, -0.075, gun ? 0.03 : 0.02);
      m.rotation.set(tilt, 0, 0);
    }
    if (this.ward) {
      this.ward.visible = guard;
      this.ward.rotation.y += dt * 5;
    }
  }
  dispose() {
    for (const p of this.parts) {
      p.removeFromParent();
      p.traverse((c) => {
        const m = c as THREE.Mesh;
        if (!m.isMesh) return;
        m.geometry.dispose();
        if (m.layers.isEnabled(0)) (m.material as THREE.Material).dispose();
      });
    }
    this.parts.length = 0;
  }
}
