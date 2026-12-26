import type { World } from '../combat/world';
import { audio } from '../audio/audio';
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
  isBoss = false;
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

  update(dt: number) {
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
    if (this.state !== 'held' && this.state !== 'leave') this.w.stage.move(this, this.radius);
    this.sync(dt);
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
