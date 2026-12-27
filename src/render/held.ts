import * as THREE from 'three';
import { STANCES, VICTORY, type Holster, type Socket } from '../config/stance';
import { WEAPONS, type WeaponId } from '../config/weapons';
import { clamp } from '../core/math';
import { wardGeometry, weaponGeometry } from './arsenal';
import { metalMaterial, outlineMaterial } from './materials';
import { caster } from './shade';
import type { CharModel } from './rig';

/** 左右の手や足に着ける武器の、着ける骨 [根元側, 先側] */
const WORN: Partial<Record<WeaponId, [string, string]>> = { fists: ['arm*2', 'hand*'], legs: ['leg*2', 'foot*'] };
const E = new THREE.Euler(),
  QA = new THREE.Quaternion(),
  QB = new THREE.Quaternion(),
  P = new THREE.Vector3();
const turn = (s: Socket, out: THREE.Quaternion) => out.setFromEuler(E.set(...s.r));

/** 骨の下の取り付け口。武器はこの下にぶら下げ、持ち替えは口の間を移すだけにする */
interface Mount {
  side: 'L' | 'R';
  part: THREE.Group;
  equip: THREE.Group;
  stow: THREE.Group | null;
  /** しまい始めの、位置・向き・大きさ */ p: THREE.Vector3;
  q: THREE.Quaternion;
}

/** 人物が構えている武器。戦いと必殺の映像で共用する */
export class Held {
  readonly parts: THREE.Group[] = [];
  private stance;
  private mounts: Mount[] = [];
  /** 槍の障壁 */ private ward: THREE.Group | null = null;
  private turn = 0;
  /** しまってからの秒数。-1 は手に持っている */ private stowT = -1;
  /** 念晶が消えていく度合い */ private fade = 0;

  constructor(
    private model: CharModel,
    readonly id: WeaponId,
    kind = 0,
    tier = 0,
    bulky = false,
  ) {
    this.stance = STANCES[WEAPONS[id].style];
    const make = (g: THREE.BufferGeometry) => {
        const m = new THREE.Group();
        m.add(new THREE.Mesh(g, metalMaterial()), new THREE.Mesh(g, outlineMaterial(0.007)), caster(new THREE.Mesh(g)));
        this.parts.push(m);
        return m;
      },
      socket = (bone: string) => {
        const s = new THREE.Group();
        model.bone[bone].add(s);
        return s;
      },
      hang = (side: 'L' | 'R', g: THREE.BufferGeometry) => {
        const part = make(g),
          equip = socket(`hand${side}`),
          h = this.stance.holster;
        equip.add(part);
        this.mounts.push({
          side,
          part,
          equip,
          stow: h ? this.holster(h, side, bulky, socket(h.bone.replace('*', side))) : null,
          p: new THREE.Vector3(),
          q: new THREE.Quaternion(),
        });
        return part;
      };
    const worn = WORN[id];
    if (worn) {
      worn.forEach((name, i) => {
        const g = weaponGeometry(id, kind, tier, i === 1);
        for (const s of ['R', 'L']) model.bone[name.replace('*', s)].add(make(g));
      });
      return;
    }
    const g = weaponGeometry(id, kind, tier);
    if (id === 'psy') {
      model.group.add(make(g));
      return;
    }
    const main = hang('R', g);
    if (id === 'rulers') hang('L', g);
    if (id === 'umbrella') {
      const w = wardGeometry(kind);
      this.ward = new THREE.Group();
      this.ward.add(new THREE.Mesh(w, metalMaterial(THREE.DoubleSide)), new THREE.Mesh(w, outlineMaterial(0.01)));
      this.ward.visible = false;
      main.add(this.ward);
    }
  }
  /** しまう口。右側は左右を入れ替え、厚い上着では体から離す */
  private holster(h: Holster, side: 'L' | 'R', bulky: boolean, s: THREE.Group) {
    // 体の中心（背中）にしまう物は、左右を入れ替えない
    const m = h.bone === 'torso' || side === 'L' ? 1 : -1,
      c = bulky ? 1 : 0;
    s.position.set((h.p[0] + h.clear[0] * c) * m, h.p[1] + h.clear[1] * c, h.p[2] + h.clear[2] * c);
    s.rotation.set(h.r[0], h.r[1] * m, h.r[2] * m);
    s.scale.setScalar(h.s ?? 1);
    return s;
  }
  /** 身に着ける武器か（握りの向きを変えない） */
  private get fixed() {
    return this.id in WORN;
  }
  /** 手から離して、しまえる武器か（念晶は消える） */
  get stows() {
    return this.id === 'psy' || this.mounts.some((m) => m.stow);
  }
  get stowed() {
    return this.stowT >= 0;
  }
  /** 主の手に持つ柄。両手持ちの手を添えるのに使う */
  get shaft(): THREE.Object3D | null {
    return this.stowed ? null : (this.mounts[0]?.part ?? null);
  }
  /** 手に戻す。戦いの始めに必ず呼ぶ */
  equip() {
    this.stowT = -1;
    this.fade = 0;
    for (const m of this.mounts) m.equip.add(m.part);
    for (const p of this.parts) p.scale.setScalar(1);
    this.pose(0, false, 0);
  }
  /** 手から鞘へ移す。見た目の位置は変えず、続きの pose で少しずつ収める */
  stow() {
    if (this.stowed || !this.stows) return;
    this.stowT = 0;
    this.model.group.updateMatrixWorld(true);
    for (const m of this.mounts) {
      if (!m.stow) continue;
      m.stow.attach(m.part);
      m.p.copy(m.part.position);
      m.q.copy(m.part.quaternion);
    }
  }
  /** しまう場所（世界の座標）。手をそこへ運ぶのに使う */
  goal(side: 'L' | 'R', out: THREE.Vector3): boolean {
    const m = this.mounts.find((q) => q.side === side);
    if (!m?.stow) return false;
    m.stow.getWorldPosition(out);
    return true;
  }
  /** grip は突きの握り（0〜1）。突きでは腕の延長へ、ふだんは親指の側へ向ける */
  pose(grip: number, guard: boolean, dt: number) {
    if (this.fixed) return;
    if (this.id === 'psy') {
      this.turn += dt * (1.5 + this.fade * 14);
      if (this.stowed) this.fade = Math.min(1, this.fade + dt / 0.35);
      const m = this.parts[0];
      m.position.set(0, 1.12 + Math.sin(this.turn * 1.3) * 0.05, 0);
      m.rotation.y = this.turn;
      m.scale.setScalar(Math.max(0.001, 1 - this.fade));
      return;
    }
    if (this.stowed) {
      this.stowT += dt;
      const k = clamp(this.stowT / VICTORY.settle, 0, 1),
        e = k * k * (3 - 2 * k);
      for (const { part, stow, p, q } of this.mounts)
        if (stow) {
          part.position.copy(p).multiplyScalar(1 - e);
          part.quaternion.copy(q).slerp(QA.identity(), e);
        }
      return;
    }
    const a = this.stance.gripOffset,
      b = this.stance.thrustGrip ?? a;
    if (!a || !b) return;
    for (const { equip, part } of this.mounts) {
      equip.position.set(...a.p).lerp(P.set(...b.p), grip);
      equip.quaternion.copy(turn(a, QA)).slerp(turn(b, QB), grip);
      equip.scale.setScalar(a.s ?? 1);
      part.position.set(0, 0, 0);
      part.quaternion.identity();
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
    for (const m of this.mounts) {
      m.equip.removeFromParent();
      m.stow?.removeFromParent();
    }
    this.parts.length = this.mounts.length = 0;
  }
}
