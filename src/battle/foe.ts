import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { CRASH } from '../config/battle';
import { WEAK, WEAK_RIVAL, type ElementId } from '../config/elements';
import { ENEMIES, type EnemyDef, type EnemyId, type FoeAct } from '../config/enemies';
import { AILMENT, BREAK, FLING } from '../config/turns';
import { angDiff, damp, dirTo, pick, turnTo } from '../core/math';
import { enemyModel } from '../render/models';
import type { CharModel } from '../render/rig';

export interface Hit {
  dmg: number;
  sx: number;
  sz: number;
  /** 押し出す勢い（m/秒） */ knock: number;
  /** 体勢を崩す強さ */ crush: number;
  /** 吹き飛ばして倒す */ down?: boolean;
  /** 打ち上げる勢い（m/秒） */ lift?: number;
  heavy?: boolean;
  /** 技を締める1撃 */ close?: boolean;
}
export type HitResult = 'hit' | 'guard' | 'none';
/** 元は街や会社の人だった敵。見た目と名前を引き継ぐ */
export interface Civil {
  model: CharModel;
  name: string;
  /** 物語の人物 id */ who?: string;
}
/** 倒れてから立ち上がるまで */
const DOWN = { lie: 0.5, rise: 0.75 };

/**
 * 戦う相手の体。自分では動かず、手番の動きは fight.ts が付ける。
 * ここは、体力・体勢・受けたときの動き・倒れ方だけを持つ
 */
export class Foe {
  x = 0;
  z = 0;
  y = 0;
  dir = 0;
  /** 元の立ち位置 */ home = { x: 0, z: 0 };
  radius = 0.42;
  hp = 1;
  maxHp = 1;
  /** 体勢。0 で崩れる */ guard = 1;
  maxGuard = 1;
  /** 体勢が崩れている */ broken = false;
  state: 'stand' | 'hurt' | 'down' | 'leave' = 'stand';
  since = 0;
  gone = false;
  lv = 1;
  /** 威力の倍率と、番の回る速さ */ power = 1;
  pace = 1;
  readonly isBoss: boolean = false;
  /** 強敵。体力を画面の上に大きく出す */ poise = 0;
  /** 珍しい敵がまとう光の色 */ shine = 0;
  weak: ElementId | null = null;
  /** 残りの手番 */ burn = { n: 0, dmg: 0 };
  chillN = 0;
  /** 手番の動きが付いている間は、自分で姿勢を決めない */ acting = false;
  t = Math.random() * 5;
  /** 浮かせる技の間、宙に留まる */ juggled = false;
  private kx = 0;
  private kz = 0;
  private vy = 0;
  private hits = 0;
  private crashT = 0;
  private leaveT = 0;
  private away = false;
  name = '';
  /** 受けている間のためらい。崩れたときの姿勢 */
  protected dizzyPose = 'dizzy';
  protected starsY = 2.15;
  readonly def: Pick<EnemyDef, 'lines' | 'leave' | 'gauge' | 'acts'>;

  constructor(
    readonly w: World,
    readonly model: CharModel,
    def: Foe['def'],
    x: number,
    z: number,
    readonly slot: number,
    readonly id: EnemyId | 'boss',
    readonly civil?: Civil,
  ) {
    this.def = def;
    this.x = this.home.x = x;
    this.z = this.home.z = z;
    w.scene.add(model.group);
  }
  get alive() {
    return this.hp > 0 && this.state !== 'leave';
  }
  get gaugeOnKill() {
    return this.def.gauge;
  }
  /** 倒されずに逃げた */
  get fled() {
    return this.away;
  }
  get dirToPlayer() {
    return dirTo(this.x, this.z, this.w.player.x, this.w.player.z);
  }
  /** 立っているときの姿勢 */
  get idlePose(): string {
    return this.id === 'phone' ? 'phone' : this.id === 'ghost' || this.id === 'ghostPaper' ? 'zombieIdle' : 'idle';
  }
  /** 崩れるまでの硬さを決める */
  steady(n: number) {
    this.guard = this.maxGuard = n;
  }
  /** 手番に出す技 */
  choose(): FoeAct {
    return pick(this.def.acts);
  }
  /** 手番が終わった */
  acted(_a: FoeAct) {
    /* 幹部で使う */
  }
  /** 技を完璧にかわされた。true なら、その場で体勢を崩す */
  whiffed(_a: FoeAct) {
    return false;
  }
  /** これより下へは減らない */
  protected get floor() {
    return 0;
  }

  ignite(dmg: number) {
    this.burn.n = AILMENT.burn;
    this.burn.dmg = Math.max(this.burn.dmg, dmg / AILMENT.burn);
  }
  chill() {
    this.chillN = AILMENT.chill;
  }
  /** 手番の始め。炎で減った量を返す。燃え尽きて倒れることはない */
  smoulder(): number {
    if (this.chillN) this.chillN--;
    if (!this.burn.n) return 0;
    this.burn.n--;
    const v = Math.min(this.burn.dmg, this.hp - Math.max(1, this.floor));
    if (!this.burn.n) this.burn.dmg = 0;
    if (v < 0.5) return 0;
    this.hp -= v;
    this.model.flash(0xffffff, 0.14);
    return v;
  }
  /** 技で浮かせる。大きな相手は浮かない */
  juggle(on: boolean) {
    if (this.isBoss || this.juggled === on || (on && !this.alive)) return;
    this.juggled = on;
    if (on) this.setState('hurt');
    else if (this.y > 0) this.setState('down');
  }
  /** 体勢を立て直す */
  recover() {
    this.broken = false;
    this.guard = this.maxGuard;
  }
  protected setState(s: Foe['state']) {
    this.state = s;
    this.since = 0;
  }
  push(sx: number, sz: number, v: number) {
    const a = dirTo(sx, sz, this.x, this.z);
    this.kx = Math.sin(a) * v;
    this.kz = Math.cos(a) * v;
  }

  /** 受けるダメージの倍率。盾などはここで変える */
  protected modify(_h: Hit): { mul: number; guard?: boolean } {
    return { mul: 1 };
  }
  takeHit(h: Hit): HitResult {
    if (!this.alive) return 'none';
    const m = this.modify(h);
    this.model.flash(m.guard ? 0x8090a0 : 0xffffff, m.guard ? 0.05 : 0.1);
    if (!this.w.practice) this.hp = Math.max(this.floor, this.hp - h.dmg * m.mul * (this.broken ? BREAK.mul : 1));
    if (this.hp <= 0) return this.fall(h);
    if (m.guard) return 'guard';
    if (!this.broken && !this.w.practice && (this.guard -= h.crush) <= 0) this.crumble();
    this.react(h);
    return 'hit';
  }
  /** 声の持ち主。名のある相手だけ */
  get voice(): string | undefined {
    return this.civil?.who?.replace(/2$/, '');
  }
  /** 体勢が崩れた。次の手番を休み、その間は痛手が増える */
  crumble() {
    this.guard = 0;
    this.broken = true;
    this.w.fight?.onBreak(this);
  }
  /** 打たれた動き */
  protected react(h: Hit) {
    this.hits++;
    const a = dirTo(this.x, this.z, h.sx, h.sz);
    if (angDiff(a, this.dir) > 0.2) this.dir = a;
    this.push(h.sx, h.sz, h.knock);
    if (h.down) this.toss(h.lift ?? (h.heavy ? 5.4 : 3.6));
    this.setState(h.down && !this.juggled ? 'down' : 'hurt');
  }
  protected fall(h: Hit): HitResult {
    this.push(h.sx, h.sz, Math.max(5, h.knock));
    this.leave(h.lift);
    return 'hit';
  }
  /** 宙にいる長さ（秒） */ private flight = 0;
  private toss(lift: number) {
    this.vy = lift;
    this.flight = (2 * lift) / FLING.gravity;
  }
  /** 宙から床へ、一気に落とす。床にいれば false */
  plunge(): boolean {
    if (this.y < 0.2) return false;
    this.vy = -26;
    return true;
  }
  /** 吹き飛ぶ動きの時刻。高く飛ぶほどゆっくり回り、床に着くころ倒れ切る */
  private get tumble() {
    return this.since * Math.min(1, 0.46 / Math.max(0.1, this.flight));
  }
  /** 床に落ちた。勢いがあれば1度弾み、土ぼこりを上げて滑る */
  private thud() {
    const v = -this.vy;
    this.vy = 0;
    if (v < FLING.hard || this.isBoss) return;
    this.vy = v * FLING.bounce;
    const a = Math.atan2(this.kx, this.kz);
    for (const d of [-0.7, 0, 0.7]) this.w.fx.dust(this.x, this.z, a + d);
    this.w.fx.addShake(0.12);
    audio.cue('land', 0.7);
  }
  /** 倒される前に逃げ出す */
  escape() {
    if (!this.alive) return;
    this.away = true;
    this.leave();
  }
  /** 倒した敵は目を回して早退する */
  private leave(lift = 6.2) {
    this.hp = 0;
    this.setState('leave');
    if (this.away) this.vy = this.flight = 0;
    else this.toss(lift);
    // 高く飛んだぶん、起き上がるのも遅らせる
    this.leaveT = this.away ? 1.35 : Math.min(0, 0.6 - this.flight);
    if (this.away) return;
    this.w.stats.kills++;
    this.w.events.foeDown(this);
  }

  update(dt: number) {
    this.t += dt;
    this.since += dt;
    this.crashT -= dt;
    this.x += this.kx * dt;
    this.z += this.kz * dt;
    const f = Math.exp(-(this.y > 0.02 && !this.juggled ? FLING.air : FLING.floor) * dt);
    this.kx *= f;
    this.kz *= f;
    if (this.juggled && this.state !== 'leave') {
      this.y = damp(this.y, 0.75 + Math.sin(this.t * 9) * 0.05, 9, dt);
      this.vy = 0;
    } else if (this.y > 0 || this.vy > 0) {
      this.vy -= FLING.gravity * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
      if (this.y === 0) this.thud();
    }
    if (this.state === 'leave') this.leaving(dt);
    else {
      this.bounce();
      if (!this.acting) this.rest(dt);
    }
    this.sync(dt);
  }
  /** 勢いよく端に当たると、壁にひびを入れて追加の痛手を受ける */
  private bounce() {
    const v = Math.hypot(this.kx, this.kz),
      { x, z } = this,
      { wall } = this.w.stage.move(this, this.radius);
    if (!wall || v < CRASH.speed || this.isBoss || this.crashT > 0 || this.w.practice) return;
    this.crashT = 0.8;
    this.kx *= -0.35;
    this.kz *= -0.35;
    const dmg = Math.min(CRASH.max, this.maxHp * CRASH.rate, this.hp - 1);
    if (dmg > 0) this.hp -= dmg;
    this.w.crash(x, z, dmg);
  }
  /** 手番以外の姿勢：打たれる、倒れる、起き上がる、元の位置へ戻る */
  protected rest(dt: number) {
    const m = this.model;
    // 技で浮いている間は、のけぞったまま宙に留まる
    if (this.juggled && (this.state !== 'hurt' || this.since > 0.26)) {
      m.pose('knock', 0.17 + Math.sin(this.t * 5) * 0.03, 12);
      return;
    }
    if (this.state === 'hurt') {
      m.pose(this.hits % 2 ? 'hurt' : 'hurt2', this.since, 34);
      if (this.since > 0.42 && !this.juggled) this.setState('stand');
      return;
    }
    if (this.state === 'down') {
      const t = this.since - this.flight;
      if (t < DOWN.lie) m.pose('knock', this.tumble, 30);
      else m.pose('getUp', t - DOWN.lie, 24);
      if (t > DOWN.lie + DOWN.rise) this.setState('stand');
      return;
    }
    if (this.broken) {
      m.pose(this.dizzyPose, this.t, 14);
      this.w.fx.dizzy(this.x, this.starsY, this.z, this.t);
      return;
    }
    const dx = this.home.x - this.x,
      dz = this.home.z - this.z,
      d = Math.hypot(dx, dz);
    if (d > 0.12 && !this.w.fight?.striking(this)) {
      const v = Math.min(d, Math.min(3.4, 0.6 + d * 2.2) * dt);
      this.x += (dx / d) * v;
      this.z += (dz / d) * v;
      m.pose('walk', this.t, 16);
    } else m.pose(this.idlePose, this.t, 14);
    if (!this.w.fight?.lurking) this.dir = turnTo(this.dir, this.dirToPlayer, 7 * dt);
  }
  protected leaving(dt: number) {
    const m = this.model,
      t = (this.leaveT += dt);
    if (t < 0.6) {
      m.pose('knock', this.tumble, 30);
      this.w.stage.move(this, this.radius);
    } else if (t < 1.35) {
      m.pose('getUp', t - 0.6, 24);
      if (t - dt < 0.6) {
        audio.sfx('leave');
        this.say(this.def.leave);
      }
    } else {
      this.dir = turnTo(this.dir, this.home.x < 0 ? -1.4 : 1.4, 9 * dt);
      this.x += Math.sin(this.dir) * 4.6 * dt;
      this.z += Math.cos(this.dir) * 4.6 * dt;
      m.pose('leave', this.t, 14);
      m.group.scale.setScalar(m.scale * Math.max(0.01, 1 - Math.max(0, t - 2.1) * 2.4));
      if (t > 2.5) this.gone = true;
    }
    if (t < 2.1 && !this.away) this.w.fx.dizzy(this.x, this.y + (t < 0.6 ? 0.6 : 2.1), this.z, this.t);
  }
  sync(dt: number) {
    const g = this.model.group;
    g.position.set(this.x, this.y + this.w.stage.lift(this.x, this.z), this.z);
    g.rotation.y = this.dir;
    this.model.update(dt);
  }
  say(s: string) {
    this.w.events.popup(s, this.x, 2.4, this.z, 'say');
  }
  dispose() {
    this.model.dispose();
  }
}

/** 街や会社の相手 */
export class Mob extends Foe {
  constructor(w: World, id: EnemyId, x: number, z: number, slot: number, civil?: Civil) {
    const d = ENEMIES[id];
    super(w, civil?.model ?? enemyModel(id), d, x, z, slot, id, civil);
    this.name = civil?.name ?? d.name;
    this.weak = WEAK_RIVAL[civil?.who ?? ''] ?? WEAK[id];
    this.hp = this.maxHp = d.hp;
    this.pace = d.pace;
    this.radius = d.radius;
    this.steady(BREAK.mob);
  }
}
