import * as THREE from 'three';
import { uncorrected } from '../config/check';
import { postureOf } from '../config/posture';
import { GRIP, STANCES, VICTORY, type Holster, type Socket } from '../config/stance';
import { WEAPONS, type WeaponId } from '../config/weapons';
import { clamp } from '../core/math';
import { arrowGeometry, BOOK, bookHalf, limb, wardGeometry, weaponGeometry } from './arsenal';
import { shun } from './posture';
import { metalMaterial, outlineMaterial } from './materials';
import { caster } from './shade';
import type { CharModel } from './rig';

/** 左右の手や足に着ける武器の、着ける骨 [根元側, 先側] */
const WORN: Partial<Record<WeaponId, [string, string]>> = { fists: ['arm*2', 'hand*'], legs: ['leg*2', 'foot*'] };
const E = new THREE.Euler(),
  QA = new THREE.Quaternion(),
  QB = new THREE.Quaternion(),
  P = new THREE.Vector3();
const QC = new THREE.Quaternion(),
  AWAY = new THREE.Vector3(),
  SEE = new THREE.Vector3(),
  /** 顔からカメラの側へ、武器を空ける長さ（m） */ SIGHT = 1.1,
  FACE = new THREE.Vector3(),
  LOOK = new THREE.Vector3(),
  HAND = new THREE.Vector3(),
  DIR = new THREE.Vector3();
const NONE: THREE.Object3D[] = [],
  UP = new THREE.Vector3(0, 1, 0),
  AHEAD = new THREE.Vector3(0, 0, 1),
  /** 本を閉じる長さ（秒） */ SHUT = 0.22;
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

/** 武器ごとの手の形 */
export const graspOf = (id: WeaponId): CharModel['grasp'] =>
  id === 'psy' || id === 'cards' ? 'open' : id in WORN ? 'fist' : 'hilt';
/** 左手に持つ武器 */
const LEFT: readonly WeaponId[] = ['psy', 'bow'];

/** 人物が構えている武器。戦いと必殺の映像で共用する */
export class Held {
  readonly parts: THREE.Group[] = [];
  private stance;
  private mounts: Mount[] = [];
  /** 刃先までの長さ（骨の座標） */ readonly tip: number = 0;
  /** 形に掛けた倍率 */ readonly size: number = 1;
  /** 見ている人（カメラ）の場所 */ eye: THREE.Vector3 | null = null;
  /** 顔から逃がす回転（手の座標の、軸×角度） */ private away = new THREE.Vector3();
  /** 槍の障壁 */ private ward: THREE.Group | null = null;
  /** 両手持ちと二刀は、両方の手 */ private gripping: THREE.Object3D[] = [];
  /** しまってからの秒数。-1 は手に持っている */ private stowT = -1;
  /** 手に戻してからの秒数。戻し終えると -1 */ private takeT = -1;
  /** 本の左右 */ private halves: THREE.Group[] = [];
  /** 本の閉じ具合（0〜1） */ private shut = 0;
  /** 弦の上半分と下半分、つがえた矢 */ private cord: THREE.Mesh[] = [];
  private arrow: THREE.Group | null = null;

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
        for (const s of ['R', 'L']) {
          const m = make(g);
          // 左右で手の甲の向きが逆になる
          if (s === 'L') m.rotation.y = Math.PI * (id === 'fists' ? 1 : 0);
          model.bone[name.replace('*', s)].add(m);
        }
      });
      return;
    }
    const g = weaponGeometry(id, kind, tier),
      cap = postureOf(id);
    g.computeBoundingBox();
    // 手の幅に比例させ、系統ごとの倍率と長さの上限で止める
    const long = g.boundingBox!.max.y,
      tall = model.height / model.scale,
      k = Math.min(clamp(model.palm.w / GRIP.hand, ...cap.size), cap.reach ? (cap.reach * tall) / long : 9);
    this.size = k;
    g.scale(k, k, k);
    this.tip = long * k;
    if (id === 'psy') {
      // 本は左右の紙を別々に作り、しまうときに閉じる
      g.dispose();
      const part = hang('L', new THREE.BufferGeometry());
      part.clear();
      this.halves = ([1, -1] as const).map((s) => {
        const h = bookHalf(s, kind, tier),
          m = new THREE.Group();
        h.scale(k, k, k);
        m.add(new THREE.Mesh(h, metalMaterial()), new THREE.Mesh(h, outlineMaterial(0.007)), caster(new THREE.Mesh(h)));
        part.add(m);
        return m;
      });
      this.fold(0);
      return;
    }
    if (LEFT.includes(id)) {
      this.gripping = [model.bone.handL];
      const part = hang('L', g),
        line = new THREE.CylinderGeometry(0.0022, 0.0022, 1, 5).translate(0, 0.5, 0),
        n = line.attributes.position.count,
        a = arrowGeometry();
      line.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(0.85), 3));
      this.cord = [0, 1].map(() => new THREE.Mesh(line, metalMaterial()));
      this.arrow = new THREE.Group();
      this.arrow.add(new THREE.Mesh(a, metalMaterial()), new THREE.Mesh(a, outlineMaterial(0.005)));
      this.arrow.visible = false;
      part.add(...this.cord, this.arrow);
      this.string();
      return;
    }
    this.gripping = [model.bone.handR];
    if (id === 'rulers' || this.stance.guide) this.gripping.push(model.bone.handL);
    const main = hang('R', g);
    if (id === 'rulers') hang('L', g);
    if (id === 'umbrella') {
      const w = wardGeometry();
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
  /** 手から離して、しまえる武器か */
  get stows() {
    return this.mounts.some((m) => m.stow);
  }
  get stowed() {
    return this.stowT >= 0;
  }
  /** 柄を握っている手の骨 */
  get hands(): THREE.Object3D[] {
    return this.stowed || graspOf(this.id) !== 'hilt' ? NONE : this.gripping;
  }
  /** 主の手に持つ柄。両手持ちの手を添えるのに使う */
  get shaft(): THREE.Object3D | null {
    return this.stowed ? null : (this.mounts[0]?.part ?? null);
  }
  /** 手に戻す。戦いの始めに必ず呼ぶ */
  equip() {
    this.stowT = this.takeT = -1;
    this.shut = 0;
    for (const m of this.mounts) m.equip.add(m.part);
    this.pose(0, false, 0);
  }
  /** 戦いの途中で、しまった物を手へ戻す。見た目の位置から、なめらかに握りへ寄せる */
  take() {
    if (!this.stowed) return;
    this.stowT = -1;
    this.takeT = 0;
    this.model.group.updateMatrixWorld(true);
    for (const m of this.mounts) {
      m.equip.attach(m.part);
      m.p.copy(m.part.position);
      m.q.copy(m.part.quaternion);
    }
  }
  /** 本を閉じる度合いを、左右の紙の角度にする */
  private fold(shut: number) {
    this.halves.forEach((h, i) => {
      const s = i ? -1 : 1;
      h.rotation.y = -s * (0.16 + (Math.PI / 2 - 0.16) * shut);
      h.position.z = s * (0.001 + BOOK.thick * this.size * 1.1 * shut);
    });
  }
  /** 弦を張る。右手がつまんでいる間は、その手まで引く。人物の骨を動かした後に呼ぶ */
  string() {
    if (!this.arrow) return;
    const part = this.parts[0],
      k = this.size,
      top = limb(1).multiplyScalar(k),
      low = limb(-1).multiplyScalar(k),
      nock = P.set(0, 0, top.z),
      on = this.model.pinch && !this.stowed;
    if (on) {
      this.model.group.updateMatrixWorld(true);
      const { at } = this.model.palm;
      part.worldToLocal(this.model.bone.handR.localToWorld(HAND.set(at.x * 0.6, at.y - 0.02, at.z)));
      // 弦より前へは押せない
      nock.set(HAND.x, HAND.y, Math.min(top.z, HAND.z));
    }
    this.cord.forEach((c, i) => {
      const e = i ? low : top;
      c.position.copy(nock);
      c.scale.y = e.distanceTo(nock);
      c.quaternion.setFromUnitVectors(UP, DIR.copy(e).sub(nock).normalize());
    });
    this.arrow.visible = on;
    this.arrow.position.copy(nock);
    this.arrow.quaternion.setFromUnitVectors(AHEAD, DIR.set(0.012, 0.03, 0).sub(nock).normalize());
  }
  /** 手から鞘へ移す。見た目の位置は変えず、続きの pose で少しずつ収める */
  stow() {
    if (this.stowed || !this.stows) return;
    this.stowT = 0;
    this.model.cock.fill(0);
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
  pose(grip: number, guard: boolean, dt: number, hot = false) {
    if (this.fixed) return;
    if (this.halves.length) {
      this.shut = clamp(this.shut + (this.stowed ? dt : -dt) / SHUT, 0, 1);
      this.fold(this.shut * this.shut * (3 - 2 * this.shut));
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
    const palm = this.model.palm,
      k = this.size,
      // 刃を前へ倒す角度の一部は、手首で受け持つ
      cock = uncorrected() ? 0 : (b.r[0] - a.r[0]) * grip * GRIP.cock;
    for (const { equip, part, side } of this.mounts) {
      const m = side === 'R' ? 1 : -1;
      this.model.cock[side === 'R' ? 1 : 0] = cock;
      equip.quaternion.copy(turn(a, QA)).slerp(turn(b, QB), grip);
      equip.quaternion.premultiply(QB.setFromAxisAngle(P.set(1, 0, 0), -cock));
      if (side === 'R') this.avert(equip, dt, hot);
      // 武器の hold の点を、手のひらの中心に重ねる
      equip.position
        .set(...a.p)
        .lerp(P.set(...b.p), grip)
        .add(palm.at);
      equip.position.x *= m;
      if (this.stance.hold)
        equip.position.sub(
          P.set(...this.stance.hold)
            .multiplyScalar(k)
            .applyQuaternion(equip.quaternion),
        );
      equip.scale.setScalar(a.s ?? 1);
      part.position.set(0, 0, 0);
      part.quaternion.identity();
      if (this.takeT >= 0) {
        const e = clamp(this.takeT / VICTORY.settle, 0, 1),
          w = 1 - e * e * (3 - 2 * e);
        part.position.copy(this.mounts[0].p).multiplyScalar(w);
        part.quaternion.slerp(this.mounts[0].q, w);
      }
      // しまう場所では小さく見せる物も、手では元の大きさ
      part.scale.setScalar(1);
    }
    if (this.takeT >= 0 && (this.takeT += dt) > VICTORY.settle) this.takeT = -1;
    if (this.ward) {
      this.ward.visible = guard;
      this.ward.rotation.y += dt * 5;
    }
  }
  /** 溜めと余韻で、武器が顔と目線をふさがないように傾ける。振り抜く一瞬（hot）は軌道を変えない */
  private avert(equip: THREE.Group, dt: number, hot: boolean) {
    const m = this.model,
      hand = equip.parent!,
      clear = postureOf(this.id).clear;
    if (dt > 0) {
      if (hot || !clear || uncorrected()) AWAY.set(0, 0, 0);
      else {
        const s = m.scale,
          q = hand.getWorldQuaternion(QC),
          face = m.bone.head.localToWorld(FACE.set(0, 0.09, 0.05)),
          look = LOOK.set(0, -0.05, 1).applyQuaternion(m.group.quaternion).multiplyScalar(0.55).add(face);
        hand.getWorldPosition(HAND);
        DIR.set(0, 1, 0).applyQuaternion(equip.quaternion).applyQuaternion(q);
        shun(face, look, HAND, DIR, this.tip * s, clear * s, 0.6, AWAY);
        // 画面の側からも顔が隠れないように、見ている人の方へ引いた線も空ける
        if (this.eye) {
          shun(
            face,
            look.copy(this.eye).sub(face).setLength(SIGHT).add(face),
            HAND,
            DIR,
            this.tip * s,
            clear * s,
            0.6,
            SEE,
          );
          if (SEE.length() > AWAY.length()) AWAY.copy(SEE);
        }
        AWAY.applyQuaternion(q.invert());
      }
      this.away.lerp(AWAY, 1 - Math.exp(-(hot ? 18 : 10) * dt));
    }
    const a = this.away.length();
    if (a > 1e-3) equip.quaternion.premultiply(QB.setFromAxisAngle(P.copy(this.away).divideScalar(a), a));
  }
  dispose() {
    this.model.cock.fill(0);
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
