import * as THREE from 'three';
import { uncorrected } from '../config/check';
import { twinGuns } from '../config/gunkeys';
import { edgeAt, keyOf, keyTime } from '../config/keys';
import { postureOf } from '../config/posture';
import { GRIP, STANCES, VICTORY, type Holster, type Socket } from '../config/stance';
import { WEAPONS, type WeaponId } from '../config/weapons';
import { clamp } from '../core/math';
import { BOOK, bookHalf, BORE, leatherOf, sheathGeometry, weaponGeometry } from './arsenal';
import { shun } from './posture';
import { bladeMaterial, bladeLine } from './materials';
import { caster } from './shade';
import type { CharModel } from './rig';

/** 左右の手に着ける武器の、着ける骨 [根元側, 先側] */
const WORN: Partial<Record<WeaponId, [string, string]>> = { fists: ['arm*2', 'hand*'] };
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
export const graspOf = (id: WeaponId): CharModel['grasp'] => (id === 'psy' ? 'open' : id in WORN ? 'fist' : 'hilt');

/** 人物が構えている武器。戦いと奥義の映像で共用する */
export class Held {
  readonly parts: THREE.Group[] = [];
  private stance;
  private mounts: Mount[] = [];
  /** 刃先までの長さ（骨の座標） */ readonly tip: number = 0;
  /** 銃口の、握りの線からのずれ */ readonly bore: number = 0;
  /** 形に掛けた倍率 */ readonly size: number = 1;
  /** 見ている人（カメラ）の場所 */ eye: THREE.Vector3 | null = null;
  /** 顔から逃がす回転（手の座標の、軸×角度） */ private away = new THREE.Vector3();
  /** 両手持ちと二刀は、両方の手 */ private gripping: THREE.Object3D[] = [];
  /** しまってからの秒数。-1 は手に持っている */ private stowT = -1;
  /** 手に戻してからの秒数。戻し終えると -1 */ private takeT = -1;
  /** 本の左右 */ private halves: THREE.Group[] = [];
  /** 本の閉じ具合（0〜1） */ private shut = 0;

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
        m.add(new THREE.Mesh(g, bladeMaterial()), new THREE.Mesh(g, bladeLine(0.007)), caster(new THREE.Mesh(g)));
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
      model.gloves((this.leather = leatherOf(kind, tier)));
      worn.forEach((name, i) => {
        const g = weaponGeometry(id, kind, tier, i === 1);
        for (const s of ['R', 'L']) {
          const m = make(g);
          // 左右で手の甲の向きが逆になる
          if (s === 'L') m.rotation.y = Math.PI;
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
      const part = hang('R', new THREE.BufferGeometry());
      part.clear();
      this.halves = ([1, -1] as const).map((s) => {
        const h = bookHalf(s, kind, tier),
          m = new THREE.Group();
        h.scale(k, k, k);
        m.add(new THREE.Mesh(h, bladeMaterial()), new THREE.Mesh(h, bladeLine(0.007)), caster(new THREE.Mesh(h)));
        part.add(m);
        return m;
      });
      this.fold(0);
      return;
    }
    this.gripping = [model.bone.handR];
    if (id === 'rulers' || id === 'stapler' || this.stance.guide) this.gripping.push(model.bone.handL);
    hang('R', g);
    // 双刀は左手にも持つ。銃の左手の1丁は、連射の間だけ見せる
    if (id === 'rulers' || id === 'stapler') hang('L', g);
    if (id === 'stapler') this.bore = BORE * k;
  }
  /** 左手の銃を抜いているか。銃でなければ、いつも持っている */
  private get paired() {
    return this.id !== 'stapler' || (!this.stowed && twinGuns(this.model.poseName, this.model.poseT));
  }
  /** いま持っている、全ての刃先・銃口の場所 */
  get muzzles() {
    this.model.group.updateMatrixWorld(true);
    return this.parts.filter((q) => q.visible).map((q) => q.localToWorld(new THREE.Vector3(0, this.tip, this.bore)));
  }
  /** いま持っている全ての武器の、握りから先までの線（世界の座標）。属性の光をまとわせるのに使う */
  get spans(): [THREE.Vector3, THREE.Vector3][] {
    this.model.group.updateMatrixWorld(true);
    const wide = this.halves.length ? 0.16 : 0;
    return this.parts
      .filter((q) => q.visible)
      .map((q) => [
        q.localToWorld(new THREE.Vector3(-wide, 0, 0)),
        q.localToWorld(new THREE.Vector3(wide, this.fixed ? 0.1 : this.tip, 0)),
      ]);
  }
  /** 手付けの技の間、刃を台本どおりに向ける */ strict = false;
  /** 逆手に持ち替える。手の中で、くるりと回す */
  reverse(on: boolean) {
    this.turned = on;
    if (!on) this.over = 0;
  }
  private turned = false;
  /** 逆手への回り具合（0〜1） */ private over = 0;
  /** 手に持ったまま本を閉じる */ sealing = false;
  /** 閉じ終えた本を持った所から始める。閉じる手元は、直前の映像で見せている */
  seal() {
    this.sealing = true;
    this.shut = 1;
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
  /** 魔力が武器の形になる度合い（0〜1）。握りから先へ伸びる */
  grow(k: number) {
    this.form = k;
    if (this.fixed) for (const q of this.parts) q.scale.setScalar(Math.max(0.01, k));
  }
  private form = 1;
  private worn = 0;
  /** 先の方から雪に崩れた度合い（0〜1）。形は縮めず、そのままの大きさで欠けていく */
  fray(k: number) {
    if (k === this.worn) return;
    this.worn = k;
    for (const p of this.parts)
      p.traverse((c) => {
        const g = ((c as THREE.Mesh).material as THREE.Material | undefined)?.userData.fray as
          { value: number } | undefined;
        // 柄の端まで残さず崩す
        if (g) g.value = k > 0 ? this.tip + 0.12 - (this.tip + 0.55) * k : 99;
        // 影も、残っている分だけにする
        else if ((c as THREE.Mesh).isMesh) c.scale.y = Math.max(0.01, 1 - k);
      });
    this.saya?.traverse((c) => {
      const g = ((c as THREE.Mesh).material as THREE.Material | undefined)?.userData.gone as
        { value: number } | undefined;
      if (g) g.value = k;
    });
  }
  /** 武器ごと隠す、出す。変身の前は、武器を持っていない姿を見せる */
  show(on: boolean) {
    if (on) this.fray(0);
    if (this.fixed) this.knuckles(on);
    for (const m of this.mounts) {
      m.equip.visible = on;
      if (m.stow) m.stow.visible = on;
    }
    this.shown = on;
  }
  shown = true;
  /** 手から離して、しまえる武器か */
  get stows() {
    return this.mounts.some((m) => m.stow);
  }
  get stowed() {
    return this.stowT >= 0;
  }
  /** 柄を握っている手の骨 */
  get hands(): THREE.Object3D[] {
    return this.stowed || graspOf(this.id) !== 'hilt' ? NONE : this.paired ? this.gripping : this.gripping.slice(0, 1);
  }
  /** 主の手に持つ柄。両手持ちの手を添えるのに使う */
  get shaft(): THREE.Object3D | null {
    return this.stowed || this.single ? null : (this.mounts[0]?.part ?? null);
  }
  /** 革拳を見せるか。腕組みでは、手甲も拳の金具も、重なった腕を突き抜けるので外し、素手にする */
  knuckles(on: boolean) {
    if (!this.fixed) return;
    this.parts.forEach((q) => (q.visible = on));
    this.model.gloves(on ? this.leather : null);
  }
  private leather: number | null = null;
  /** 片手で振る間。左手を柄に添えない */ single = false;
  /** 左の腰の鞘 */ private waist: THREE.Group | null = null;
  private saya: THREE.Object3D | null = null;
  /** 太刀を、左の腰の鞘へ納める。鞘は、unsheathe した後も腰に残り、equip で消える */
  sheathe() {
    const m = this.mounts[0];
    if (this.id !== 'harisen' || !m?.stow || this.stowed) return;
    if (!this.waist) {
      const s = (this.waist = new THREE.Group());
      s.position.set(0.17, 0.07, 0.13);
      s.rotation.set(-2.05, 0, -0.2);
      this.model.bone.hips.add(s);
      const g = sheathGeometry(this.tip, this.size),
        b = new THREE.Group();
      b.add(new THREE.Mesh(g, bladeMaterial()), new THREE.Mesh(g, bladeLine(0.007)), caster(new THREE.Mesh(g)));
      s.add(b);
      this.saya = b;
    }
    this.saya!.visible = true;
    this.back = m.stow;
    m.stow = this.waist;
    this.stow();
  }
  /** 背中の鞘の口。腰へ納めている間だけ、預かっておく */ private back: THREE.Group | null = null;
  /** 鞘から一瞬で抜く */
  unsheathe() {
    if (!this.back) return;
    this.equip();
    this.saya!.visible = true;
    this.single = true;
  }
  /** 手に戻す。戦いの始めに必ず呼ぶ */
  equip() {
    this.knuckles(true);
    if (this.back) this.mounts[0].stow = this.back;
    this.back = null;
    this.single = false;
    if (this.saya) this.saya.visible = false;
    this.stowT = this.takeT = -1;
    this.sealing = false;
    this.shut = 0;
    for (const m of this.mounts) m.equip.add(m.part);
    this.pose(0, 0);
  }
  /** 戦いの途中で、しまった物を手へ戻す。見た目の位置から、なめらかに握りへ寄せる */
  take() {
    this.sealing = false;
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
    if (!m?.stow || (side === 'L' && !this.paired)) return false;
    m.stow.getWorldPosition(out);
    return true;
  }
  /** grip は突きの握り（0〜1）。突きでは腕の延長へ、ふだんは親指の側へ向ける */
  pose(grip: number, dt: number, hot = false) {
    if (this.fixed) return;
    if (this.id === 'stapler' && this.parts[1]) this.parts[1].visible = this.paired;
    if (this.halves.length) {
      this.shut = clamp(this.shut + (this.stowed || this.sealing ? dt : -dt) / SHUT, 0, 1);
      this.fold(this.shut * this.shut * (3 - 2 * this.shut));
    }
    if (this.stowed) {
      for (const c of this.model.clasp) c.k = Math.max(0, c.k - dt / 0.12);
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
    if (this.turned) this.over = Math.min(1, this.over + dt / 0.14);
    const palm = this.model.palm,
      k = this.size,
      // 刃を前へ倒す角度の一部は、手首で受け持つ
      cock = uncorrected() ? 0 : (b.r[0] - a.r[0]) * grip * GRIP.cock;
    for (const { equip, part, side } of this.mounts) {
      const m = side === 'R' ? 1 : -1;
      this.model.cock[side === 'R' ? 1 : 0] = cock;
      equip.quaternion.copy(turn(a, QA)).slerp(turn(b, QB), grip);
      equip.quaternion.premultiply(QB.setFromAxisAngle(P.set(1, 0, 0), -cock));
      equip.quaternion.premultiply(this.model.slack[side === 'R' ? 1 : 0]);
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
      if (this.stance.knuckle) {
        const c = this.model.clasp[side === 'R' ? 1 : 0],
          on = side === 'R' || this.paired;
        c.to = equip;
        c.at.set(...this.stance.knuckle).multiplyScalar(k);
        c.at.x *= m;
        c.k = dt > 0 ? clamp(c.k + (on ? dt : -dt) / 0.12, 0, 1) : on ? 1 : 0;
      }
      part.position.set(0, 0, 0);
      part.quaternion.identity();
      if (this.over) part.quaternion.setFromAxisAngle(P.set(1, 0, 0), Math.PI * this.over);
      if (this.takeT >= 0) {
        const e = clamp(this.takeT / VICTORY.settle, 0, 1),
          w = 1 - e * e * (3 - 2 * e);
        part.position.copy(this.mounts[0].p).multiplyScalar(w);
        part.quaternion.slerp(this.mounts[0].q, w);
      }
      // しまう場所では小さく見せる物も、手では元の大きさ
      if (this.form >= 1) part.scale.setScalar(1);
      else if (this.halves.length) part.scale.setScalar(Math.max(0.01, this.form));
      else part.scale.set(0.5 + this.form * 0.5, Math.max(0.01, this.form), 0.5 + this.form * 0.5);
    }
    if (this.takeT >= 0 && (this.takeT += dt) > VICTORY.settle) this.takeT = -1;
  }
  /** 手首を返す。刃の伸びる向きはそのまま、刃先（+z）を姿勢の決めた方向へ回す */
  /** 腕の骨が動いた後に呼ぶ。前のコマの手の向きで決めると、速い振りで刃先がずれる */
  face(dt: number) {
    const hold = this.mounts.find((q) => q.side === 'R');
    if (!hold || this.stowed) return;
    const { equip, part } = hold,
      m = this.model,
      id = keyOf(m.poseName),
      want = id && edgeAt(id, keyTime(m.poseName, m.poseT));
    let to = this.wrist;
    if (want) {
      P.set(want[0], want[1], want[2]).applyQuaternion(m.group.quaternion);
      // 手と握りから見た向きに直し、刃の軸のまわりの角度だけを取り出す
      P.applyQuaternion(equip.parent!.getWorldQuaternion(QC).multiply(equip.quaternion).invert());
      if (Math.hypot(P.x, P.z) > 0.15) to = Math.atan2(P.x, P.z);
    }
    // 刃は数コマで大きく回るので、遅れを付けずに合わせる。姿勢の出入りだけ、なめらかにつなぐ
    if (want) this.wrist = to;
    this.turnK = clamp(this.turnK + (want ? dt : -dt) / 0.08, 0, 1);
    if (this.turnK) part.quaternion.setFromAxisAngle(P.set(0, 1, 0), this.wrist * this.turnK);
  }
  /** 刃の軸のまわりに、刃先を回す角度と、その効き（0〜1） */ private wrist = 0;
  private turnK = 0;
  /** 溜めと余韻で、武器が顔と目線をふさがないように傾ける。振り抜く一瞬（hot）は軌道を変えない */
  private avert(equip: THREE.Group, dt: number, hot: boolean) {
    const m = this.model,
      hand = equip.parent!,
      clear = postureOf(this.id).clear;
    if (dt > 0) {
      if (hot || !clear || this.strict || uncorrected()) AWAY.set(0, 0, 0);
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
      this.away.lerp(AWAY, 1 - Math.exp(-(hot || this.strict ? 18 : 10) * dt));
    }
    const a = this.away.length();
    if (a > 1e-3) equip.quaternion.premultiply(QB.setFromAxisAngle(P.copy(this.away).divideScalar(a), a));
  }
  /** 持ち主と一緒に、武器も薄くする */
  fade(k: number) {
    for (const p of this.saya ? [...this.parts, this.saya] : this.parts)
      p.traverse((c) => {
        const g = ((c as THREE.Mesh).material as THREE.Material | undefined)?.userData.gone as
          { value: number } | undefined;
        if (g) g.value = k;
      });
  }
  dispose() {
    for (const c of this.model.clasp) if (this.mounts.some((m) => m.equip === c.to)) ((c.to = null), (c.k = 0));
    this.model.gloves(null);
    this.model.cock.fill(0);
    for (const p of this.saya ? [...this.parts, this.saya] : this.parts) {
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
    this.waist?.removeFromParent();
    this.parts.length = this.mounts.length = 0;
  }
}
