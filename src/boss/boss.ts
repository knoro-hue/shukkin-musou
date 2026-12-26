import { WEAK_BOSS } from '../config/elements';
import { BOSSES, type BossDef, type BossId } from '../config/bosses';
import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { Foe, type Hit, type HitResult } from '../enemy/foe';
import { bossModel } from '../render/models';

/** 幹部の共通部分。通常は怯まず、隙（stun）の間だけ大きく削れて投げも通る */
export abstract class Boss extends Foe {
  readonly def: BossDef;
  name: string;
  protected stunMul = 1.35;
  protected stunPose = 'dizzy';
  protected starsY: number;
  defeated = false;
  fightTime = 0;

  constructor(
    w: World,
    readonly id: BossId,
    x: number,
    z: number,
  ) {
    super(w, bossModel(id));
    this.def = BOSSES[id];
    this.name = this.def.callName;
    this.isBoss = true;
    this.weak = WEAK_BOSS[id];
    this.hp = this.maxHp = this.def.hp;
    this.radius = this.def.radius;
    this.x = x;
    this.z = z;
    this.dir = 0;
    this.starsY = this.model.height + 0.35;
    this.model.pose('bossStand', 0, 99);
  }
  get grabbable() {
    return this.state === 'stun' && this.stateT > 0.6 && this.alive && this.id !== 'H';
  }
  stun(sec: number) {
    this.setState('stun', sec);
  }
  /** 倒されるたびに強くなって戻る */
  toughen(level: number, hp: number) {
    this.hp = this.maxHp = Math.round(this.maxHp * hp);
    if (level) this.name += ` Lv${level + 1}`;
  }
  update(dt: number) {
    if (this.alive) this.fightTime += dt;
    super.update(dt);
  }

  protected offScript(dt: number) {
    if (this.state === 'stun') {
      this.model.pose(this.stunPose, this.t, 12);
      this.w.fx.dizzy(this.x, this.starsY, this.z, this.t, 0.35 * this.model.scale + 0.15);
    }
    if (this.state === 'down') {
      this.state = 'stun';
      return;
    }
    if (this.state === 'leave') {
      this.model.pose(this.stunPose, this.t, 10);
      this.w.fx.dizzy(this.x, this.starsY, this.z, this.t, 0.6);
      return;
    }
    super.offScript(dt);
  }

  /** 技ごとの被ダメージ倍率。盾などはここで上書きする */
  protected modify(_h: Hit): { mul: number; guard?: boolean } {
    return { mul: this.state === 'stun' ? this.stunMul : 1 };
  }
  /** 体力の下限（0なら倒せる） */
  protected get floor() {
    return 0;
  }

  protected get least() {
    return Math.max(1, this.floor);
  }

  takeHit(h: Hit): HitResult {
    if (!this.alive) return 'none';
    const m = this.modify(h);
    if (this.w.practice) {
      this.model.flash();
      return m.guard ? 'guard' : 'hit';
    }
    this.hp = Math.max(this.floor, this.hp - h.dmg * m.mul);
    if (m.guard) {
      this.model.flash(0x8090a0, 0.05);
      return this.hp <= 0 ? this.finish() : 'guard';
    }
    this.model.flash();
    if (h.heavy && this.id !== 'H') this.push(h.sx, h.sz, 3);
    this.onDamaged(h);
    return this.hp <= 0 ? this.finish() : 'hit';
  }
  protected onDamaged(_h: Hit) {
    /* 各幹部で上書き */
  }
  protected finish(): HitResult {
    this.defeat();
    return 'hit';
  }
  defeat() {
    if (this.defeated) return;
    this.defeated = true;
    this.hp = 0;
    this.setState('leave');
    this.w.clearHazards();
    this.w.stats.kills++;
    audio.sfx('heavy');
    this.w.events.foeDown(this);
  }
}
