import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { BOSS_ACTS, BOSS_RULE, BOSSES, type BossDef, type BossId } from '../config/bosses';
import { TEXT } from '../config/dialogue';
import { WEAK_BOSS } from '../config/elements';
import type { FoeAct } from '../config/enemies';
import { SHADOW } from '../config/look';
import { JOKER as J } from '../config/rivals';
import { BREAK } from '../config/turns';
import { clamp, damp, pick } from '../core/math';
import { bossModel } from '../render/models';
import { DOWN, Foe, Mob, type Civil, type Hit, type HitResult } from './foe';

const { M, C, G, H } = BOSS_ACTS,
  R = BOSS_RULE;

/** 幹部の共通部分。ほかの相手と同じようにひるみ、浮き、吹き飛ぶ。倒れたら起き上がり、その場で目を回す */
export class Boss extends Foe {
  readonly isBoss = true;
  readonly boss: BossDef;
  defeated = false;
  fightTime = 0;
  /** 出した技の数 */ protected n = 0;
  protected last = '';

  constructor(
    w: World,
    readonly who: BossId,
    x: number,
    z: number,
  ) {
    const d = BOSSES[who];
    super(w, bossModel(who), { lines: [d.openLine], leave: d.defeat, gauge: 30, acts: [] }, x, z, 0, 'boss');
    this.boss = d;
    this.name = d.callName;
    this.weak = WEAK_BOSS[who];
    this.hp = this.maxHp = d.hp;
    this.radius = d.radius;
    this.pace = d.pace;
    this.poise = 1;
    this.steady(BREAK.boss);
    this.starsY = this.model.height + 0.35;
    this.model.pose(this.idlePose, 0, 99);
  }
  get voice() {
    return this.who;
  }
  get idlePose() {
    return 'bossStand';
  }
  toughen(lv: number, hp: number, power: number) {
    this.lv = lv;
    this.hp = this.maxHp = Math.round(this.maxHp * hp);
    this.power = power;
  }
  /** この周で、もう使った技 */ private done = new Set<string>();
  /** 直前と違う技を選ぶ。ひととおり使うまで、同じ技は繰り返さない */
  protected other(L: FoeAct[]): FoeAct {
    if (L.every((q) => this.done.has(q.name))) this.done.clear();
    const rest = L.filter((q) => !this.done.has(q.name) && q.name !== this.last),
      a = pick(rest.length ? rest : L.filter((q) => q.name !== this.last));
    this.done.add(a.name);
    this.last = a.name;
    this.n++;
    return a;
  }
  update(dt: number) {
    if (this.alive) this.fightTime += dt;
    super.update(dt);
  }
  protected fall(h: Hit): HitResult {
    this.puppet = null;
    this.defeat();
    if (h.lie) this.flat();
    else {
      this.push(h.sx, h.sz, h.show ? h.knock : Math.max(5, h.knock));
      this.rolled = !!h.behind && !h.flat;
      this.toss(h.lift ?? 6.2);
    }
    return 'hit';
  }
  /** とどめで吹き飛んで、床に倒れ切った */
  get laid() {
    return this.fixed || this.since > this.flight + 0.35;
  }
  protected leaving(_dt: number) {
    const t = this.since - this.flight - DOWN.lie;
    if (!this.fixed && t < 0) {
      this.reel();
      this.w.stage.move(this, this.radius);
      return;
    }
    if (!this.fixed && t < DOWN.rise) {
      this.model.pose('getUp', t, 24);
      return;
    }
    this.model.pose(this.dizzyPose, this.t, 10);
    this.w.fx.dizzy(this.x, this.starsY, this.z, this.t, 0.6);
  }
  defeat() {
    if (this.defeated) return;
    this.defeated = true;
    this.hp = 0;
    this.enter('leave');
    this.w.stats.kills++;
    audio.sfx('heavy');
    this.w.events.foeDown(this);
  }
}

/** 幹部 M。突進を完璧にかわすと、壁に当たって崩れる */
class MeetingBoss extends Boss {
  choose() {
    return this.other([M.papers, M.charge, M.meeting]);
  }
  whiffed(a: FoeAct) {
    return a.kind === 'rush';
  }
}

/** 幹部 C。体力が多い。半分を切ると、守りを捨てて手数を増やす */
class CostCutBoss extends Boss {
  private hot = false;
  choose() {
    return this.other([C.thrust, C.tornado, C.reject]);
  }
  takeHit(h: Hit): HitResult {
    const r = super.takeHit(h);
    if (this.hot || !this.alive || this.w.practice || this.hp > this.maxHp * R.spree.at) return r;
    this.hot = true;
    this.pace *= R.spree.pace;
    this.w.events.toast('尾崎が、守りを捨てた！', 1.6);
    this.w.fx.debris(this.x, this.z, 1.4, 14, 0xa0b0c0);
    audio.sfx('break');
    return r;
  }
}

/** 幹部 G。息を吸った次の手番に、大声を放つ。その前に体勢を崩せば止まる */
class GutsBoss extends Boss {
  private full = false;
  private calls = 0;
  get idlePose() {
    return this.full ? 'inhale' : 'idle';
  }
  choose() {
    if (this.full) {
      this.last = G.shout.name;
      return G.shout;
    }
    if (this.hp < this.maxHp * (R.call.at[this.calls] ?? -1) && this.w.slotsLeft > 0) {
      this.calls++;
      return G.call;
    }
    this.n++;
    return this.n % 3 === 2 ? G.breath : G.tackle;
  }
  acted(a: FoeAct) {
    this.full = a.kind === 'breath';
  }
  crumble() {
    super.crumble();
    if (!this.full) return;
    this.full = false;
    this.w.events.toast('大声を止めた！', 1.6);
  }
}

/** ラスボス H「ハンコリオン」。半分で第2段階、15%で最終承認の数え上げを始める */
export class HankoBoss extends Boss {
  phase: 1 | 2 | 3 = 1;
  finishing = false;
  /** 最終承認までの手番。-1 は数えていない */ count = -1;
  private arms = 0;
  readonly fixed = true;
  constructor(w: World, x: number, z: number) {
    super(w, 'H', x, z);
    this.dizzyPose = 'robotStun';
    this.starsY = 4.6;
    this.setArms(0);
  }
  get idlePose() {
    return this.count >= 0 ? 'robotFinal' : 'robot';
  }
  private setArms(k: number) {
    this.arms = k;
    for (const n of ['armA1', 'armB1']) this.model.bone[n].scale.setScalar(Math.max(0.001, k));
  }
  update(dt: number) {
    super.update(dt);
    if (this.phase > 1 && this.arms < 1) this.setArms(clamp(damp(this.arms, 1.02, 4, dt), 0, 1));
  }
  choose() {
    if (this.phase === 1 && this.hp <= this.maxHp * R.phase) this.rage();
    if (this.phase < 3 && this.hp <= this.maxHp * R.last) {
      this.phase = 3;
      this.count = R.count;
      this.w.events.toast(TEXT.final, 3);
    }
    if (this.count === 0) return H.final;
    if (this.count > 0) return { ...H.count, name: `${H.count.name}　あと${this.count}` };
    return this.other(this.phase === 1 ? [H.slam, H.barrage, H.zone] : [H.slam2, H.barrage, H.zone]);
  }
  acted(a: FoeAct) {
    if (a.kind === 'count') this.count--;
    else if (a.kind === 'final') this.count = R.count;
  }
  private rage() {
    this.phase = 2;
    this.pace *= 1.12;
    audio.sfx('shout');
    audio.play('rage');
    this.w.events.toast(TEXT.phase2, 2);
    this.w.fx.ring(this.x, this.z, 8, 0xff3020, 0.8);
    this.w.fx.addShake(0.6);
    this.w.fx.papers(this.x, 2.5, this.z, 20, 0xffffff, 8);
  }
  crumble() {
    super.crumble();
    if (this.count < 0) return;
    this.count = R.count;
    this.w.events.toast(TEXT.finalStop, 2);
    this.w.fx.papers(this.x, 3, this.z, 16);
  }
  /** 段階を飛ばして倒されないよう、各段階に体力の下限を置く */
  protected get floor() {
    if (this.phase === 1) return this.maxHp * (R.phase - 0.01);
    return this.phase === 2 ? this.maxHp * (R.last - 0.01) : 0;
  }
  protected react() {
    /* 大きすぎて、押しても動かない */
  }
  protected fall(_h: Hit): HitResult {
    if (!this.finishing) {
      this.hp = 1;
      this.finishing = this.broken = true;
      this.w.events.finisher(this);
    }
    return 'hit';
  }
}
export function summonBoss(w: World, id: BossId, z: number): Boss {
  if (id === 'H') return new HankoBoss(w, 0, z);
  return new { M: MeetingBoss, C: CostCutBoss, G: GutsBoss }[id](w, id, 0, z);
}

/** 隠し強敵。札の名の技を使い分け、体力が半分を切ると切り札を出す */
export class Joker extends Mob {
  private second = false;
  private n = 0;
  private last = '';
  constructor(w: World, x: number, z: number, civil: Civil) {
    super(w, 'joker', x, z, 0, civil);
    this.steady(BREAK.joker);
  }
  get idlePose() {
    return 'stand';
  }
  choose() {
    const { royal, ...rest } = J.acts;
    this.n++;
    if (this.n % 4 === 2) this.say(pick(J.lines));
    if (this.second && this.n % 4 === 1) return royal;
    const a = pick(Object.values(rest).filter((q) => q.name !== this.last));
    this.last = a.name;
    return a;
  }
  takeHit(h: Hit): HitResult {
    const r = super.takeHit(h);
    if (this.second || !this.alive || this.hp > this.maxHp * J.phase2At) return r;
    this.second = true;
    this.n = 0;
    this.pace *= 1.15;
    this.say(J.phase2);
    const { fx } = this.w;
    fx.blaze.slam(this.x, this.z, 2.8, SHADOW);
    fx.punch(0.9);
    fx.addShake(0.6);
    audio.sfx('shout');
    return r;
  }
  update(dt: number) {
    if (this.alive && dt > 0) this.w.fx.blaze.aura(this.x, 0, this.z, SHADOW, 0.6, this.second ? 2 : 1);
    super.update(dt);
  }
}
