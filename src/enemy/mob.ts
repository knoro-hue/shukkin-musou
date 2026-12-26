import { WEAK, WEAK_RIVAL } from '../config/elements';
import { ENEMIES, type EnemyAttack, type EnemyDef, type EnemyId } from '../config/enemies';
import { audio } from '../audio/audio';
import type { Element } from '../config/look';
import type { Shape } from '../combat/shapes';
import type { World } from '../combat/world';
import { angDiff, dirTo, pick, rand, turnTo } from '../core/math';
import { enemyModel } from '../render/models';
import type { CharModel } from '../render/rig';
import { Foe, type Hit, type HitResult, type Script } from './foe';

// 主人公の奥側（画面の上側）に並ぶ角度。親指で隠れる手前には回り込みにくくする
const SLOTS = [Math.PI, Math.PI - 0.85, Math.PI + 0.85, Math.PI - 1.55, Math.PI + 1.55];

/** 元は街や会社の人だった敵。見た目と名前を引き継ぐ */
export interface Civil {
  model: CharModel;
  name: string;
  /** 物語の人物 id */ who?: string;
}
/** 光線とおぼんの光 */
const LOVE: Element = { kind: 'light', a: 0xff5fae, b: 0xffc4e2 };
/** 振り下ろしが当たる瞬間の時刻（motion.ts の HIT） */
const HIT = 0.343;
/** 倒れてから立ち上がるまでの時間 */
const DOWN = 1.05;

export class Mob extends Foe {
  readonly def: EnemyDef;
  name: string;
  /** 威力・速さの倍率と、よろけずに耐える回数 */ power = 1;
  quick = 1;
  poise = 0;
  private soak = 0;
  private leaveT = 0;
  private hits = 0;
  private dashing = false;
  private cool = rand(0.3, 1.2);

  constructor(
    w: World,
    readonly id: EnemyId,
    x: number,
    z: number,
    readonly slot: number,
    readonly civil?: Civil,
  ) {
    super(w, civil?.model ?? enemyModel(id));
    this.def = ENEMIES[id];
    this.name = civil?.name ?? this.def.name;
    this.weak = WEAK_RIVAL[civil?.who ?? ''] ?? WEAK[id];
    this.hp = this.maxHp = this.def.hp;
    this.radius = this.def.radius;
    this.x = x;
    this.z = z;
    this.dir = 0;
  }
  get grabbable() {
    return this.alive && !this.dashing && this.state !== 'down' && this.state !== 'held' && this.y <= 0;
  }
  get gaugeOnKill() {
    return this.def.gauge;
  }
  private get walkPose() {
    return this.id === 'phone' ? 'phone' : this.id === 'ghost' || this.id === 'ghostPaper' ? 'zombie' : 'walk';
  }

  protected *brain(): Script {
    for (;;) {
      yield;
      this.cool -= this.dt;
      const p = this.w.player,
        d = this.distToPlayer;
      // 練習中の「静観」では攻めない
      const mayAttack = this.w.practice !== 'calm' && !p.isDown;
      if (mayAttack && this.cool <= 0 && this.w.requestAttack(this)) {
        yield* this.attack(this.chooseAttack(d));
        this.w.releaseAttack(this);
        this.cool = rand(1.0, 2.2);
        continue;
      }
      const a = this.w.cam.yaw + SLOTS[this.slot % SLOTS.length] + Math.sin(this.t * 0.5 + this.slot) * 0.25,
        k = this.def.keep;
      const tx = p.x + Math.sin(a) * k,
        tz = p.z + Math.cos(a) * k,
        gap = Math.hypot(tx - this.x, tz - this.z);
      if (gap > 0.35) {
        this.walk(dirTo(this.x, this.z, tx, tz), this.def.speed * this.quick * (gap > 2 ? 1 : 0.55));
        this.model.pose(this.walkPose, this.t * 8, 14);
      } else this.model.pose(this.id === 'phone' ? 'phone' : 'idle', this.t, 10);
      this.face(this.dirToPlayer, 7);
    }
  }

  private chooseAttack(d: number): EnemyAttack {
    const ok = this.def.attacks.filter((a) => d <= a.useDist);
    return ok.length ? pick(ok) : this.def.attacks.reduce((a, b) => (b.useDist > a.useDist ? b : a));
  }

  private *attack(at: EnemyAttack): Script {
    // 届く距離まで近づく。長引いたら諦めて攻撃権を返す
    for (let t = 0; this.distToPlayer > at.useDist * 0.9; t += this.dt) {
      if (t > 2.2) return;
      this.walk(this.dirToPlayer, this.def.speed * this.quick * 1.35);
      this.face(this.dirToPlayer, 8);
      this.model.pose(this.walkPose, this.t * 11, 14);
      yield;
    }
    this.dir = this.dirToPlayer;
    const shape = (): Shape =>
      at.shape === 'circle'
        ? { kind: 'circle', x: this.x, z: this.z, r: at.range }
        : at.shape === 'cone'
          ? { kind: 'cone', x: this.x, z: this.z, dir: this.dir, r: at.range, half: at.width }
          : { kind: 'line', x: this.x, z: this.z, dir: this.dir, len: at.range, w: at.width };
    const th = this.w.threat(shape(), at.windup, this);
    audio.sfx('warn');
    const wind = at.anim === 'rush' ? 'windRush' : at.anim === 'throw' ? 'windThrow' : 'windSwing';
    // 予備動作の前半だけ狙いを追い、後半は向きを固定して避けられるようにする
    yield* this.wait(at.windup, (k) => {
      if (k < 0.45) this.face(this.dirToPlayer, 4);
      th.shape = shape();
      this.model.pose(wind, this.t, 16);
    });
    const s = shape();
    if (at.dash) {
      this.dashing = true;
      let hit = false;
      const sx = this.x,
        sz = this.z;
      for (let t = 0; t < at.range / at.dash; t += this.dt) {
        this.walk(this.dir, at.dash);
        this.model.pose('rush', this.t, 26);
        if (!hit && this.distToPlayer < this.radius + 0.55)
          hit = this.w.player.receive(at.dmg * this.power, this.x, this.z, { knock: 7 }) !== 'ignored';
        yield;
        if (Math.hypot(this.x - sx, this.z - sz) > at.range) break;
      }
      this.dashing = false;
    } else if (at.beam) {
      this.model.pose('throw', HIT, 34);
      audio.sfx('special');
      const B = this.w.fx.blaze,
        n = 9;
      for (let i = 1; i <= n; i++) {
        const d = (i / n) * at.range;
        B.flare(this.x + Math.sin(this.dir) * d, 1.15, this.z + Math.cos(this.dir) * d, 1.5, LOVE, 0.32 + i * 0.012);
      }
      B.dome(this.x + Math.sin(this.dir), 1.1, this.z + Math.cos(this.dir), 1.2, LOVE, 0.4);
      this.w.fx.punch(0.4);
      this.w.strike(s, at.dmg * this.power, this.x, this.z, { knock: 9 });
    } else if (at.shot) {
      this.model.pose('throw', HIT, 34);
      audio.sfx('paper');
      this.w.shots.throwPaper(
        this.x + Math.sin(this.dir) * 0.6,
        this.z + Math.cos(this.dir) * 0.6,
        this.dir,
        at.shot,
        at.dmg * this.power,
      );
    } else {
      this.model.pose('heavy', HIT, 34);
      audio.sfx('swing');
      if (at.shape === 'circle') this.w.fx.blaze.slam(this.x, this.z, at.range * 0.8, LOVE);
      this.w.strike(s, at.dmg * this.power, this.x, this.z, { knock: 6 });
    }
    this.w.releaseAttack(this);
    let f = HIT;
    yield* this.wait(at.recover, () => {
      f += this.dt;
      if (!at.dash && f < 1) this.model.pose(at.shot || at.beam ? 'throw' : 'heavy', f, 34);
      else this.model.pose('idle', this.t, 6);
    });
  }

  takeHit(h: Hit): HitResult {
    if (!this.alive || this.state === 'held') return 'none';
    // 強敵は、続けて何発か当てるまでよろけない
    if (
      this.poise &&
      this.state === 'active' &&
      !this.w.practice &&
      this.hp > h.dmg &&
      (this.soak += h.heavy || h.rattle ? 2 : 1) <= this.poise
    ) {
      this.hp -= h.dmg;
      this.model.flash();
      return 'hit';
    }
    this.soak = 0;
    this.dashing = false;
    this.hits++;
    if (!this.w.practice) this.hp -= h.dmg;
    this.model.flash();
    this.dir =
      angDiff(dirTo(this.x, this.z, h.sx, h.sz), this.dir) > 0.2 ? dirTo(this.x, this.z, h.sx, h.sz) : this.dir;
    this.push(h.sx, h.sz, h.knock);
    if (this.hp <= 0) {
      this.beginLeave();
      return 'hit';
    }
    if (h.down) {
      this.vy = h.heavy ? 6 : 3.6;
      this.setState('down', DOWN);
    } else this.setState('stagger', h.stagger);
    return 'hit';
  }

  private away = false;
  /** 珍しい敵がまとう光の色 */ shine = 0;
  /** 倒されずに逃げた */ get fled() {
    return this.away;
  }
  /** 倒される前に逃げ出す */
  escape() {
    if (!this.alive) return;
    this.away = true;
    this.beginLeave();
  }
  /** 倒した敵は目を回して早退する */
  private beginLeave() {
    this.hp = 0;
    this.setState('leave');
    this.leaveT = 0;
    this.vy = 6.8;
    if (this.away) {
      this.leaveT = 1.35;
      this.vy = 0;
      return;
    }
    if (!this.away) this.w.stats.kills++;
    this.w.events.foeDown(this);
  }

  protected offScript(dt: number) {
    if (this.state === 'leave') {
      this.leaveT += dt;
      const t = this.leaveT;
      if (t < 0.6) {
        this.model.pose('knock', t, 24);
        this.w.stage.move(this, this.radius);
      } else if (t < 1.35) {
        this.model.pose('getUp', t - 0.6, 12);
        if (t - dt < 0.6) {
          audio.sfx('leave');
          this.say(this.def.leave);
        }
      } else {
        this.dir = turnTo(this.dir, this.w.cam.yaw, 9 * dt);
        this.x += Math.sin(this.dir) * 4.6 * dt;
        this.z += Math.cos(this.dir) * 4.6 * dt;
        this.model.pose('leave', this.t, 14);
        this.model.group.scale.setScalar(this.model.scale * Math.max(0.01, 1 - Math.max(0, t - 2.1) * 2.4));
        if (t > 2.5) this.gone = true;
      }
      if (t < 2.1 && !this.away) this.w.fx.dizzy(this.x, this.y + (t < 0.6 ? 0.6 : 2.1), this.z, this.t);
      return;
    }
    if (this.state === 'down') {
      if (this.since < DOWN - 0.65) this.model.pose('knock', this.since, 26);
      else this.model.pose('getUp', this.since - DOWN + 0.65, 12);
    } else this.model.pose(this.hits % 2 ? 'hurt' : 'hurt2', this.since, 34);
    super.offScript(dt);
  }
  protected talk(s: string) {
    this.say(s);
  }
  private say(s: string) {
    this.w.events.popup(s, this.x, 2.4, this.z, 'say');
  }
}
