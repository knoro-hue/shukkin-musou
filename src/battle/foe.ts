import { voiceKind, type VoiceKind } from '../config/voice';
import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { CRAFT } from '../config/crafts';
import { DEBUFFS, DEBUFF_IDS, SEAL_REST, type DebuffId } from '../config/debuffs';
import type { KeyId } from '../config/keys';
import { CRASH } from '../config/battle';
import { WEAK, WEAK_RIVAL, type ElementId } from '../config/elements';
import { ENEMIES, type EnemyDef, type EnemyId, type FoeAct } from '../config/enemies';
import { KITS, RAGE_MAX, TOUGHEN, type BossKit } from '../config/bossarts';
import { TEXT } from '../config/dialogue';
import { AILMENT, BREAK, FLING } from '../config/turns';
import { angDiff, damp, dirTo, pick, turnTo } from '../core/math';
import { ARM_OF, ARTE_AT, actsOf, arteOf, isGreat, titled, type FoeArmId } from '../config/foearms';
import { FoeArm } from '../render/foearm';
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
  /** 背後からの一撃。振り向かずに、前へ崩れる */ behind?: boolean;
  /** 前へ回らずに倒れ、起き上がるまで伸びている秒数 */ flat?: number;
  /** 当たってから、体が動き出すまで（秒）。省くと、当たったその歩から動く */ delay?: number;
  /** 手付けのやられ動作 */ show?: KeyId;
  /** 倒れている相手への一撃。起こさず、その場で受けさせる */ lie?: boolean;
  /** とどめを後に残す。体力を1より下げない */ spare?: boolean;
  /** 数字や一言を遅らせる秒数 */ hush?: number;
  /** 体力だけを減らし、体は動かさない */ soft?: boolean;
}
/** 舞台の技の間、台本が決める相手の場所と姿勢 */
export interface Puppet {
  x: number;
  y: number;
  z: number;
  dir: number;
  /** 省くと、いまの姿勢のまま */ key?: KeyId;
  t: number;
}
export type HitResult = 'hit' | 'none';
/** 元は街や会社の人だった敵。見た目と名前を引き継ぐ */
export interface Civil {
  model: CharModel;
  name: string;
  /** 物語の人物 id */ who?: string;
  /** 武器を持たない（木人） */ bare?: true;
}
/** 倒れてから立ち上がるまで */
export const DOWN = { lie: 0.5, stay: 1.3, rise: 0.75 },
  /** のけぞりの長さ */ FLINCH = 0.42;
/**
 * 敵の状態。必ずどれか1つだけで、姿勢と座標を書けるのは、その状態の処理だけ
 *   idle 立つ、move 元の位置へ歩く、act 自分の手番（foeturn.ts と、返し技の誘い込みが動かす）、
 *   hit のけぞる、down 飛んで倒れる、recover 起き上がる、leave 倒された・逃げた
 */
export type FoeState = 'idle' | 'move' | 'act' | 'hit' | 'down' | 'recover' | 'leave';
/** 移ってよい先。leave からは、戦いの始まり（present）でしか戻らない */
export const FOE_NEXT: Record<FoeState, readonly FoeState[]> = {
  idle: ['move', 'act', 'hit', 'down', 'leave'],
  move: ['idle', 'act', 'hit', 'down', 'leave'],
  act: ['idle', 'hit', 'down', 'leave'],
  hit: ['idle', 'hit', 'down', 'leave'],
  down: ['recover', 'hit', 'down', 'leave'],
  recover: ['idle', 'hit', 'down', 'leave'],
  leave: [],
};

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
  state: FoeState = 'idle';
  /** いちばん最近の一撃で与えられた威力。残りの体力では切り捨てない */ taken = 0;
  since = 0;
  gone = false;
  lv = 1;
  /** 威力の倍率と、番の回る速さ */ power = 1;
  pace = 1;
  readonly isBoss: boolean = false;
  /** 打たれても動かない巨体。ラスボスの機械だけで、人は全員がひるみ、浮き、吹き飛ぶ */ readonly fixed: boolean = false;
  /** 強敵。体力を画面の上に大きく出す */ poise = 0;
  /** 珍しい敵がまとう光の色 */ shine = 0;
  weak: ElementId | null = null;
  /** 残りの手番 */ burn = { n: 0, dmg: 0 };
  chillN = 0;
  /** 技で付けられた弱体の、残りの手番（config/debuffs.ts） */ readonly ill: Partial<Record<DebuffId, number>> = {};
  private bled = 0;
  /** 次に大技封じが掛かるまで */ private sealRest = 0;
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
  readonly def: Pick<EnemyDef, 'lines' | 'leave' | 'gauge'>;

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
    return this.arm ? (isGreat(this.arm.id) ? 'great' : 'sword') : 'idle';
  }
  /** 崩れるまでの硬さを決める */
  steady(n: number) {
    this.guard = this.maxGuard = n;
  }
  /** 手に持つ武器と、その技。役職のある相手は、最終奥義も使う */ arm: FoeArm | null = null;
  protected acts: FoeAct[] = [];
  private arte: FoeAct | null = null;
  private turns = 0;
  private woke = false;
  private lastAct = '';
  protected wield(id: FoeArmId, might: number) {
    this.arm = new FoeArm(id, this.model, this.w.scene, this.kit?.el.a);
    this.acts = actsOf(id, might);
    this.arte = titled(this.name) ? arteOf(id, might) : null;
    const k = this.kit;
    if (!k) return;
    const force = (a: FoeAct): FoeAct => ({ ...a, dmg: Math.round(a.dmg * might * 10) / 10 });
    this.arts = k.arts.map(force);
    if (k.ult) this.arte = force(k.ult.act);
  }
  /** 名のある相手の id */ key = '';
  /** 固有技の一式。名のある相手だけが持つ（config/bossarts.ts） */ kit: BossKit | null = null;
  private arts: FoeAct[] = [];
  /** 次の番に大技を放つ構え */ charged = false;
  /** いまの段階。0 が始め */ stage = 0;
  /** 段階が変わった直後の、顔の帯で見せるひと言 */ vow = '';
  private rages = 0;
  /** 体力が区切りまで減っていれば、次の段階へ移る */
  private ascend() {
    const q = this.kit?.phases[this.stage];
    if (!q || this.hp > this.maxHp * q.at) return;
    this.stage++;
    this.power *= q.power;
    this.pace *= q.pace;
    this.hp = Math.min(this.maxHp, this.hp + this.maxHp * (q.heal ?? 0));
    this.guard = this.maxGuard;
    this.turns = -1;
    const { fx } = this.w,
      { el } = this.kit!;
    this.vow = q.line;
    fx.blaze.slam(this.x, this.z, 2.8, el);
    fx.blaze.pillar(this.x, this.z, 1.2, 7, el, 0.9);
    fx.blaze.dome(this.x, 0.2, this.z, 3, el, 0.6);
    fx.punch(0.8);
    audio.sfx('shout');
  }
  /** 固有技を持つ相手の手番。構え → 大技。それ以外は、ふつうの技と固有技を交互に */
  private plot(k: BossKit): FoeAct | null {
    this.ascend();
    if (this.charged) {
      this.charged = false;
      this.turns = 0;
      return this.arte;
    }
    const n = ++this.turns,
      last = this.stage > 0 && this.stage === k.phases.length;
    if (k.ult && (n === 0 || n >= k.every - +last))
      return { name: `${k.ult.act.name}の構え`, kind: 'charge', dmg: 0, beats: [0.7], heavy: true };
    if (!k.ult && this.arte && this.stage && n % k.every === 0) return this.arte;
    if (n % 2 === 0) return null;
    const L = this.arts.filter((a) => a.name !== this.lastAct && !(a.rage && this.rages >= RAGE_MAX)),
      a = L.length ? pick(L) : null;
    if (a) this.lastAct = a.name;
    return a;
  }
  /** 攻撃しない手番の効き目 */
  protected brace(a: FoeAct) {
    if (a.kind === 'charge') {
      this.charged = true;
      this.w.events.toast(`「${this.kit!.ult!.line}」　${TEXT.charge}`, 2.8);
      return;
    }
    if (a.rage) {
      this.rages++;
      this.power *= 1 + a.rage;
      this.w.events.popup(`威力 ${this.rages}段上昇`, this.x, this.model.height + 0.6, this.z, 'bad');
    }
    if (a.heal) this.mend(a.heal);
    this.guard = this.maxGuard;
  }
  /** 体力が、最大の k 割合だけ戻る。前の段階へは戻らない */
  mend(k: number) {
    const v = Math.min(this.maxHp * k, this.maxHp - this.hp);
    if (v < 1) return;
    this.hp += v;
    this.w.events.popup(`+${Math.round(v)}`, this.x, this.model.height + 0.3, this.z, 'heal');
  }
  /** 手番に出す技。同じ技は続けない。最終奥義は、体力が減ったときに1度、その後は決まった間隔で使う */
  choose(): FoeAct {
    if (this.kit) {
      const a = this.plot(this.kit);
      if (a) return a;
      return this.common();
    }
    this.turns++;
    if (this.arte && (this.woke ? this.turns % ARTE_AT.every === 0 : this.hp <= this.maxHp * ARTE_AT.hp)) {
      if (!this.woke) this.turns = 0;
      this.woke = true;
      return this.arte;
    }
    return this.common();
  }
  private common(): FoeAct {
    const L = this.acts,
      a = pick(L.length > 1 ? L.filter((q) => q.name !== this.lastAct) : L);
    this.lastAct = a.name;
    return a;
  }
  /** 手番が終わった */
  acted(a: FoeAct) {
    if (a.kind === 'charge' || a.kind === 'buff') this.brace(a);
  }
  /** 技を防御で受け止められた。true なら、その場で体勢を崩す */
  blunted(_a: FoeAct) {
    return false;
  }
  /** これより下へは減らない */
  protected get floor() {
    // 初戦の手ほどきでは、最終奥義を使うまで倒れない
    const { lesson } = this.w.fight ?? {};
    if (lesson && lesson !== 'special') return Math.ceil(this.maxHp * 0.3);
    // 段階を飛ばして倒されないよう、区切りごとに踏みとどまる
    const q = this.w.practice ? null : this.kit?.phases[this.stage];
    return q ? this.maxHp * (q.at - 0.002) : 0;
  }

  /** 弱体を付ける。dmg は出血の元になる威力。掛からなければ false */
  weaken(id: DebuffId, dmg: number): boolean {
    if (!this.alive || (id === 'seal' && this.sealRest)) return false;
    if (id === 'seal') this.sealRest = DEBUFFS.seal.n + SEAL_REST;
    if (id === 'bleed') this.bled = Math.max(this.ill.bleed ? this.bled : 0, dmg * DEBUFFS.bleed.k);
    this.ill[id] = DEBUFFS[id].n;
    return true;
  }
  /** 掛かっている弱体の倍率。無ければ 1 */
  worn(id: 'atk' | 'def' | 'slow') {
    return this.ill[id] ? DEBUFFS[id].k : 1;
  }
  /** 手番が終わった。弱体の残りを1つ減らす */
  wane() {
    for (const id of DEBUFF_IDS) if (this.ill[id]) this.ill[id]!--;
    if (this.sealRest) this.sealRest--;
  }
  /** 名札に出す、弱体の短い名前 */
  get ills() {
    return DEBUFF_IDS.filter((id) => this.ill[id])
      .map((id) => `${DEBUFFS[id].chip}${this.ill[id]}`)
      .join(' ');
  }
  /** この手番に出す技。大技を封じられている間は、ふつうの技だけになり、大技の順番は後へずれる */
  plan(): FoeAct {
    const L = this.ill.seal ? this.acts.filter((a) => !a.heavy) : [];
    return L.length ? pick(L) : this.choose();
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
    const bled = this.ill.bleed ? this.bled : 0;
    if (!this.burn.n && !bled) return 0;
    const v = Math.min((this.burn.n ? this.burn.dmg : 0) + bled, this.hp - Math.max(1, this.floor));
    if (this.burn.n && !--this.burn.n) this.burn.dmg = 0;
    if (v < 0.5) return 0;
    this.hp -= v;
    this.model.flash(0xffffff, 0.14);
    return v;
  }
  /** 技で浮かせる */
  juggle(on: boolean, high = 0.75) {
    if (this.fixed || this.juggled === on || (on && !this.alive)) return;
    this.juggled = on;
    this.hover = high;
    if (on) this.enter('hit');
    else if (this.y > 0) {
      this.flight = Math.sqrt((2 * this.y) / FLING.gravity);
      this.enter('down');
    }
  }
  private hover = 0;
  /** 戦いの始まりの姿へ戻す。前の戦いの倒れた・浮いた・逃げたなどを持ち越さない */
  present() {
    this.state = 'idle';
    this.x = this.home.x;
    this.z = this.home.z;
    this.settle();
    this.leaveT = this.crashT = this.hits = 0;
    this.away = this.broken = this.gone = false;
    this.guard = this.maxGuard;
    this.hp = this.maxHp;
    this.burn.n = this.burn.dmg = this.chillN = this.sealRest = this.bled = 0;
    for (const id of DEBUFF_IDS) delete this.ill[id];
    this.dir = this.dirToPlayer;
    this.model.present();
    this.sync(0);
  }
  /** はっきり見える姿で、初期の位置に立っている */
  get presented() {
    const g = this.model.group;
    return (
      this.alive &&
      g.visible &&
      !!g.parent &&
      this.model.opacity === 1 &&
      Math.hypot(g.position.x - this.home.x, g.position.z - this.home.z) < 0.01
    );
  }
  /** 体勢を立て直す */
  recover() {
    this.broken = false;
    this.guard = this.maxGuard;
    this.ascend();
  }
  /** 状態を替える、ただ1つの入り口。移れない先なら何もせず false */
  enter(s: FoeState): boolean {
    if (!FOE_NEXT[this.state].includes(s)) return false;
    const was = this.state;
    this.state = s;
    this.since = 0;
    this.lain = false;
    // 打たれ終えたら、勢い・回転・光を必ず初めの値へ戻す
    if (s === 'idle' && (was === 'hit' || was === 'recover')) this.settle();
    return true;
  }
  /** 打たれて変わったものを、全て初めの値へ戻す */
  private settle() {
    this.y = this.vy = this.kx = this.kz = this.flight = this.spin = 0;
    this.juggled = this.rolled = false;
    this.late = this.aim = this.show = this.puppet = null;
    this.model.neutral();
  }
  /** 自分の手番の姿勢。打たれて手番の動きが止まっている間は、何もしない */
  act(pose: string, t: number, rate: number) {
    if (this.state === 'act') this.model.pose(pose, t, rate);
  }
  /** 自分の手番の移動 */
  go(x: number, z: number) {
    if (this.state !== 'act') return;
    this.x = x;
    this.z = z;
  }
  /** 立っていて、すぐに手番へ移れる */
  get ready() {
    return this.state === 'idle' || this.state === 'move' || this.state === 'act';
  }
  /** 反応が始まるまでの残り秒数。0 なら、もう始まっている */
  get reactIn() {
    return this.late?.t ?? 0;
  }
  push(sx: number, sz: number, v: number) {
    const a = dirTo(sx, sz, this.x, this.z);
    this.kx = Math.sin(a) * v;
    this.kz = Math.cos(a) * v;
  }

  takeHit(h: Hit): HitResult {
    if (!this.alive) return 'none';
    // 手付けの動作では、白く塗りつぶさずに、体の形を見せる
    this.model.flash(0xffffff, h.show || this.puppet ? 0.03 : 0.1);
    this.show = h.show ?? null;
    this.hush = h.hush ?? 0;
    this.taken = h.dmg * (this.broken ? BREAK.mul : 1);
    if (!this.w.practice) this.hp = Math.max(h.spare ? Math.min(1, this.hp) : this.floor, this.hp - this.taken);
    if (this.hp > 0 && !this.broken && !this.w.practice && !this.w.fight?.lesson && (this.guard -= h.crush) <= 0)
      this.crumble();
    // 前の一撃の反応がまだなら、いまの一撃とまとめて1回だけ反応する
    if (this.late) h = { ...h, down: h.down || this.late.h.down, knock: Math.max(h.knock, this.late.h.knock) };
    this.late = null;
    if (!h.delay) {
      const r = this.answer(h);
      // 止め絵に入る前に、打たれた形へ切り替えておく
      if (this.show) {
        this.model.pose(`key:${this.show}`, 0, 999);
        this.sync(0);
      }
      return r;
    }
    // 斬られたことに気づくまでの一瞬。その場で背を反らし、遅れて崩れる
    if (!this.fixed) this.enter('hit');
    this.late = { t: h.delay, h };
    return 'hit';
  }
  /** 反応の始まり */
  private answer(h: Hit): HitResult {
    if (this.hp <= 0) return this.fall(h);
    if (!h.soft) this.react(h);
    return 'hit';
  }
  /** 幹部の記号（M・C・G・H）。声を選ぶのに使う */ protected get figure(): string | undefined {
    return undefined;
  }
  /** 声の種類。練習の相手は黙っている */
  get voice(): VoiceKind | undefined {
    return this.w.practice ? undefined : voiceKind(this.civil?.who ?? this.figure, this.id);
  }
  /** 体勢が崩れた。次の手番を休み、その間は痛手が増える */
  crumble() {
    this.guard = 0;
    this.broken = true;
    if (this.charged) {
      this.charged = false;
      this.turns = 0;
      this.w.events.toast(TEXT.halted, 2);
    }
    // 名のある相手は、崩されるたびに硬くなる。崩し続けて何もさせずに勝つことはできない
    if (this.kit || this.isBoss) this.maxGuard *= TOUGHEN;
    this.w.fight?.onBreak(this);
  }
  /** 台本に動かされている間の、場所と姿勢 */ puppet: Puppet | null = null;
  /** 台本に預ける */
  hang(q: Puppet | null) {
    if (this.fixed) return;
    if (q && !this.puppet && this.alive) {
      if (this.state !== 'hit') this.enter('hit');
      this.kx = this.kz = this.vy = 0;
      this.aim = null;
    }
    this.puppet = this.alive ? q : null;
  }
  /** しばらく、壁に当たっても激突の追加ダメージを受けない */
  unwall() {
    this.crashT = 2.5;
  }
  /** 倒れ込んだら、その場で起き上がらせない */
  keepDown() {
    if (this.fixed || this.state !== 'down' || this.puppet) return;
    if (this.y === 0 && this.since > this.flight) this.since = Math.min(this.since, this.flight + 0.3);
  }
  /** いまのやられ動作 */ private show: KeyId | null = null;
  /** 倒れたときの一言を遅らせる秒数 */ hush = 0;
  private late: { t: number; h: Hit } | null = null;
  /** 打たれて向く先。急に向きを変えず、短い間に回る */ private aim: number | null = null;
  /** 前へ一回転している角度 */ private spin = 0;
  /** 床に落ちてから、起き上がるまでの秒数 */ private nap = DOWN.lie;
  /** 前へ一回転して倒れる */ protected rolled = false;
  /** 打たれた動き */
  protected react(h: Hit) {
    if (this.puppet) {
      if (!h.down) return;
      this.puppet = null;
    }
    if (h.lie) {
      this.enter('down');
      this.flat();
      return;
    }
    this.hits++;
    const a = dirTo(this.x, this.z, h.sx, h.sz) + (h.behind ? Math.PI : 0);
    if (angDiff(a, this.dir) > 0.2) this.aim = a;
    this.rolled = !!h.behind && !!h.down && !h.flat;
    this.nap = h.flat ?? DOWN.lie;
    this.push(h.sx, h.sz, h.knock);
    if (h.down) this.toss(h.lift ?? (h.heavy ? 5.4 : 3.6));
    this.enter(h.down && !this.juggled ? 'down' : 'hit');
  }
  protected fall(h: Hit): HitResult {
    this.puppet = null;
    if (h.lie) {
      this.leave(0);
      this.flat();
      return 'hit';
    }
    this.push(h.sx, h.sz, h.show ? h.knock : Math.max(5, h.knock));
    this.rolled = !!h.behind && !h.flat;
    this.leave(h.lift);
    return 'hit';
  }
  /** 宙にいる長さ（秒） */ protected flight = 0;
  protected toss(lift: number) {
    this.vy = lift;
    // 高い所から落ちるときは、その分だけ長い
    this.flight = (lift + Math.sqrt(lift * lift + 2 * FLING.gravity * this.y)) / FLING.gravity;
  }
  /** 倒れたまま、とどめを受けた */ private lain = false;
  /** 倒れ切った姿のままにする */
  protected flat() {
    this.y = this.vy = this.kx = this.kz = this.flight = this.since = 0;
    this.lain = true;
    this.rolled = false;
    this.show = null;
  }
  /** 宙から床へ、一気に落とす。床にいれば false */
  plunge(): boolean {
    if (this.y < 0.2) return false;
    this.vy = -26;
    this.flight = this.since + this.y / 26;
    return true;
  }
  /** 吹き飛ぶ動きの時刻。高く飛ぶほどゆっくり回り、床に着くころ倒れ切る */
  private get tumble() {
    return this.lain ? 1 + this.since : this.since * Math.min(1, 0.46 / Math.max(0.1, this.flight));
  }
  /** 床に落ちた。勢いがあれば1度弾み、土ぼこりを上げて滑る */
  private thud() {
    const v = -this.vy;
    this.vy = 0;
    if (v < FLING.hard || this.fixed) return;
    this.vy = v * FLING.bounce;
    const a = Math.atan2(this.kx, this.kz);
    for (const d of [-0.7, 0, 0.7]) this.w.fx.dust(this.x, this.z, a + d);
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
    this.enter('leave');
    this.late = null;
    this.juggled = false;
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
    if (this.late && (this.late.t -= dt) <= 0) {
      const { h } = this.late;
      this.late = null;
      this.answer(h);
    }
    const q = this.puppet;
    if (q) {
      [this.x, this.y, this.z, this.dir] = [q.x, q.y, q.z, q.dir];
      if (q.key) this.model.pose(`key:${q.key}`, q.t, 34);
      this.sync(dt);
      return;
    }
    if (this.aim !== null) {
      this.dir = turnTo(this.dir, this.aim, 22 * dt);
      if (angDiff(this.dir, this.aim) < 0.01) this.aim = null;
    }
    this.x += this.kx * dt;
    this.z += this.kz * dt;
    const f = Math.exp(-(this.y > 0.02 && !this.juggled ? FLING.air : FLING.floor) * dt);
    this.kx *= f;
    this.kz *= f;
    if (this.juggled && this.state !== 'leave') {
      this.y = damp(this.y, this.hover + Math.sin(this.t * 9) * 0.05, 9, dt);
      this.vy = 0;
    } else if (this.y > 0 || this.vy > 0) {
      this.vy -= FLING.gravity * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
      if (this.y === 0) this.thud();
    }
    if (this.state === 'leave') this.leaving(dt);
    else {
      this.bounce();
      if (this.state !== 'act') this.rest(dt);
    }
    this.sync(dt);
  }
  /** 勢いよく端に当たると、壁にひびを入れて追加の痛手を受ける */
  private bounce() {
    const v = Math.hypot(this.kx, this.kz),
      { x, z } = this,
      { wall } = this.w.stage.move(this, this.radius);
    if (!wall || v < CRASH.speed || this.fixed || this.crashT > 0 || this.w.practice) return;
    this.crashT = 0.8;
    this.kx *= -0.35;
    this.kz *= -0.35;
    const dmg = Math.min(CRASH.max, this.maxHp * CRASH.rate, this.hp - Math.max(1, this.floor));
    if (dmg > 0) this.hp -= dmg;
    this.w.crash(x, z, dmg);
  }
  /** 手番以外の姿勢：打たれる、倒れる、起き上がる、元の位置へ戻る */
  protected rest(dt: number) {
    const m = this.model;
    // 技で浮いている間は、のけぞったまま宙に留まる
    if (this.juggled && (this.state !== 'hit' || this.since > 0.26)) {
      m.pose('knock', 0.17 + Math.sin(this.t * 5) * 0.03, 12);
      return;
    }
    if (this.state === 'hit' && this.show) {
      m.pose(`key:${this.show}`, this.since, 34);
      if (this.since > CRAFT.hold && !this.juggled) {
        this.show = null;
        this.enter('idle');
      }
      return;
    }
    if (this.state === 'hit') {
      m.pose(this.hits % 2 ? 'hurt' : 'hurt2', this.since, 34);
      if (this.since > FLINCH && !this.juggled && !this.late) this.enter('idle');
      return;
    }
    if (this.state === 'down') {
      this.reel();
      if (this.since > this.flight + (this.lain ? DOWN.stay : this.nap) && this.y === 0) this.enter('recover');
      return;
    }
    if (this.state === 'recover') {
      m.pose('getUp', this.since, 24);
      if (this.since > DOWN.rise) this.enter('idle');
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
    // 歩き出す距離と止まる距離を変えて、境目で行ったり来たりしない
    const walk = !this.w.fight?.striking(this) && d > (this.state === 'move' ? 0.04 : 0.2);
    if (walk !== (this.state === 'move')) this.enter(walk ? 'move' : 'idle');
    if (walk) {
      const v = Math.min(d, Math.min(3.4, 0.6 + d * 2.2) * dt);
      this.x += (dx / d) * v;
      this.z += (dz / d) * v;
      m.pose('walk', this.t, 16);
    } else m.pose(this.idlePose, this.t, 14);
    if (!this.w.fight?.lurking) this.dir = turnTo(this.dir, this.dirToPlayer, 7 * dt);
  }
  /** 吹き飛ぶ。手付けの動作があれば、床に投げ出されるまでそれで見せる */
  protected reel() {
    // 宙にいる間は割合、床に落ちてからは秒で進める
    if (this.show)
      this.model.pose(
        `key:${this.show}`,
        this.since < this.flight ? this.since / this.flight : 1 + this.since - this.flight,
        34,
      );
    else this.model.pose('knock', this.tumble, 30);
  }
  protected leaving(dt: number) {
    const m = this.model,
      t = (this.leaveT += dt);
    if (t < 0.6) {
      this.reel();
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
    const g = this.model.group,
      up = this.y + this.w.stage.lift(this.x, this.z);
    // 背後から斬られたら、前のめりに一回転してから倒れる
    if (this.rolled && this.flight > 0 && this.since < this.flight) {
      const k = this.since / this.flight;
      this.spin = k * k * (3 - 2 * k) * Math.PI * 2;
    } else if (this.spin) {
      // 途中で次の一撃を受けても、角度を飛ばさず、近い側へ起こす
      this.spin = damp(this.spin, this.spin < Math.PI ? 0 : Math.PI * 2, 16, dt);
      if (this.spin < 0.02 || this.spin > Math.PI * 2 - 0.02) this.spin = 0;
    }
    const a = this.spin;
    if (a) this.model.tumble(this.x, up, this.z, this.dir, a);
    else {
      // 止め絵の間、打たれた体だけが細かく震える
      const j = this.show && dt === 0 && this.w.fx.stop > 0 ? CRAFT.shiver * (this.w.fx.beat % 2 ? 1 : -1) : 0;
      g.position.set(this.x + Math.sin(this.dir) * j, up, this.z + Math.cos(this.dir) * j);
      g.rotation.set(0, this.dir, 0);
    }
    this.model.update(dt);
    this.arm?.update();
  }
  say(s: string) {
    this.w.events.popup(s, this.x, 2.4, this.z, 'say');
  }
  dispose() {
    this.arm?.dispose();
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
    this.key = civil?.who ?? '';
    this.kit = KITS[this.key] ?? null;
    if (!civil?.bare) this.wield(ARM_OF[civil?.who ?? ''] ?? d.arm, d.might);
  }
}
