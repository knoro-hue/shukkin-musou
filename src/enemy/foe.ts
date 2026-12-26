import type { World } from '../combat/world';
import { audio } from '../audio/audio';
import { CRASH } from '../config/battle';
import { ELEMENT, INFUSE, type ElementId } from '../config/elements';
import { clamp, dirTo, turnTo } from '../core/math';
import type { CharModel } from '../render/rig';

export interface Hit {
  dmg: number;
  sx: number;
  sz: number;
  knock: number;
  stagger: number;
  breaks?: boolean;
  down?: boolean;
  heavy?: boolean;
  /** よろけやすい一撃 */ rattle?: boolean;
  word?: string;
  noGauge?: boolean;
}
export type HitResult = 'hit' | 'guard' | 'none';
export type Script = Generator<void, void, void>;
export type FoeState = 'active' | 'stagger' | 'down' | 'stun' | 'held' | 'leave';

/** 雑魚とボスの共通部分。行動は毎フレーム進むジェネレーターで書く */
export abstract class Foe {
  x = 0;
  z = 0;
  y = 0;
  dir = 0;
  radius = 0.42;
  hp = 1;
  maxHp = 1;
  state: FoeState = 'active';
  stateT = 0;
  /** この状態になってからの時間 */ since = 0;
  gone = false;
  /** 強さの目安。体力と威力はこれで決まる */ lv = 1;
  isBoss = false;
  /** 弱点の属性 */ weak: ElementId | null = null;
  private burn = { t: 0, left: 0, tick: 0 };
  private chillT = 0;
  t = Math.random() * 5;
  dt = 0;
  protected kx = 0;
  protected kz = 0;
  protected vy = 0;
  protected script: Script | null = null;
  /** 投げられて飛んでいる残り時間 */
  thrownT = 0;
  abstract readonly name: string;
  constructor(
    readonly w: World,
    readonly model: CharModel,
  ) {
    w.scene.add(model.group);
  }

  get alive() {
    return this.hp > 0 && this.state !== 'leave';
  }
  get solid() {
    return this.alive && this.state !== 'held' && this.thrownT <= 0;
  }
  get grabbable() {
    return false;
  }
  get gaugeOnKill() {
    return 8;
  }
  /** 当たる場所。大型の敵は複数返す */
  hurtPoints(): { x: number; z: number; r: number }[] {
    return [{ x: this.x, z: this.z, r: this.radius }];
  }
  protected abstract brain(): Script;
  abstract takeHit(h: Hit): HitResult;

  /** 燃やす。燃え尽きて倒れることはない */
  ignite(dmg: number) {
    this.burn.t = INFUSE.burnSec;
    this.burn.left = Math.max(this.burn.left, dmg);
  }
  chill() {
    this.chillT = INFUSE.chillSec;
  }
  /** これより下へは、炎では減らない */
  protected get least() {
    return 1;
  }
  private smoulder(dt: number) {
    const b = this.burn;
    this.chillT = Math.max(0, this.chillT - dt);
    if (b.t <= 0 || !this.alive || dt <= 0) return;
    b.tick += dt;
    if (b.tick < 0.5) return;
    b.tick -= 0.5;
    const v = Math.min((b.left * 0.5) / b.t, Math.max(0, this.hp - this.least));
    b.t -= 0.5;
    b.left = b.t > 0 ? b.left - v : 0;
    if (v < 0.5) return;
    this.hp -= v;
    this.model.flash(ELEMENT.fire.b, 0.08);
    this.w.fx.blaze.sparks(this.x, 1.1, this.z, 5, ELEMENT.fire, 3);
    this.w.events.popup(String(Math.round(v)), this.x, this.isBoss ? 3 : 2.3, this.z, 'dmg');
  }

  setState(s: FoeState, t = 0) {
    this.state = s;
    this.stateT = t;
    this.since = 0;
    if (s !== 'active') this.cancel();
  }
  cancel() {
    this.script = null;
    this.w.cancelThreats(this);
    this.w.releaseAttack(this);
  }
  push(sx: number, sz: number, v: number) {
    const a = dirTo(sx, sz, this.x, this.z);
    this.kx = Math.sin(a) * v;
    this.kz = Math.cos(a) * v;
  }
  get distToPlayer() {
    return Math.hypot(this.w.player.x - this.x, this.w.player.z - this.z);
  }
  get dirToPlayer() {
    return dirTo(this.x, this.z, this.w.player.x, this.w.player.z);
  }
  face(dir: number, rate: number) {
    this.dir = turnTo(this.dir, dir, rate * this.dt);
  }
  walk(dir: number, speed: number) {
    this.x += Math.sin(dir) * speed * this.dt;
    this.z += Math.cos(dir) * speed * this.dt;
  }

  protected *wait(sec: number, each?: (k: number) => void): Script {
    for (let t = 0; t < sec;) {
      yield;
      t += this.dt;
      each?.(clamp(t / sec, 0, 1));
    }
  }

  update(real: number) {
    this.smoulder(real);
    // にぶっている間はゆっくり動く。攻撃の予告と動きがずれないよう、予告中は元の速さで動く
    const dt = this.chillT > 0 && !this.w.threats.some((t) => t.owner === this && t.alive) ? real * INFUSE.chill : real;
    this.dt = dt;
    this.t += dt;
    this.since += dt;
    this.x += this.kx * dt;
    this.z += this.kz * dt;
    const f = Math.exp(-5.5 * dt);
    this.kx *= f;
    this.kz *= f;
    if (this.y > 0 || this.vy > 0) {
      this.vy -= 26 * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
      if (this.y === 0) this.vy = 0;
    }
    this.thrownT = Math.max(0, this.thrownT - dt);
    if (this.state === 'active') {
      this.script ??= this.brain();
      if (this.script.next().done) this.script = null;
    } else this.offScript(dt);
    if (this.state !== 'held' && this.state !== 'leave') this.bounce();
    this.sync(dt);
  }
  private crashT = 0;
  /** 勢いよく端に当たると、壁にひびを入れて追加の痛手を受ける */
  private bounce() {
    const v = Math.hypot(this.kx, this.kz),
      x = this.x,
      z = this.z,
      { wall } = this.w.stage.move(this, this.radius);
    this.crashT -= this.dt;
    if (!wall || v < CRASH.speed || this.isBoss || this.crashT > 0 || this.w.practice || !this.alive) return;
    this.crashT = 0.8;
    this.kx *= -0.35;
    this.kz *= -0.35;
    const dmg = Math.min(CRASH.max, this.maxHp * CRASH.rate, this.hp - 1);
    if (dmg > 0) this.hp -= dmg;
    this.w.crash(x, z, dmg);
  }
  /** active 以外の状態の進行 */
  protected offScript(dt: number) {
    if (this.state === 'held') return;
    this.stateT -= dt;
    if (this.stateT <= 0 && this.state !== 'leave') {
      this.state = 'active';
    }
  }
  sync(dt: number) {
    const g = this.model.group;
    g.position.set(this.x, this.y + this.w.stage.lift(this.x, this.z), this.z);
    g.rotation.y = this.dir;
    this.model.update(dt);
  }
  protected hurtSound() {
    audio.sfx('hit');
  }
  dispose() {
    this.model.dispose();
  }
}
