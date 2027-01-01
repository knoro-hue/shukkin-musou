import * as THREE from 'three';
import { WEAPON_FINISH, type FinishVfx } from '../config/finish';
import { Timeline, WINDOWS } from '../battle/timeline';
import { PIERCE } from '../config/bossarts';
import type { HeroId } from '../config/heroes';
import { topOf } from '../config/wear';
import { DRAIN_MAX, EFFECTS, frail, type Worn } from '../config/debuffs';
import type { ElementId } from '../config/elements';
import { GRAND_TECH, STYLES, type MoveDef, type Style, type StyleId } from '../config/moves';
import { TEXT } from '../config/dialogue';
import { DASH, FEEL, PLAYER, VENDING_HEAL } from '../config/tuning';
import { BARE, BOOST, FINISH_ARTE, FURY, GAP, GUARD, POWER } from '../config/turns';
import { bladeOf, PHASES, timeOf, type Blade, type Phase5, type SwingRef } from '../config/swings';
import { postureOf } from '../config/posture';
import { BULKY, STANCES, SNOWMELT, VICTORY, type VictoryStep } from '../config/stance';
import { WEAPONS, type GearId, type WeaponId } from '../config/weapons';
import { audio } from '../audio/audio';
import type { World } from '../combat/world';
import { angDiff, damp, dirTo, lerp, rand, turnTo } from '../core/math';
import type { Foe, Hit } from '../battle/foe';
import { ARTES } from '../config/artes';
import { GIFT, type GiftId } from '../config/arms';
import type { BoonId } from '../config/crystal';
import { SPECIALS, totalDamage, type SpecialDef } from '../config/specials';
import type { KeyId } from '../config/keys';
import { PLAIN, type Arm } from '../life/arms';
import { PLAIN_LIGHT, type Element } from '../config/look';
import type { FxId } from '../config/affix';
import { ABILITY, INT_CAP, NO_TRAITS, type AbilityId, type Traits } from '../config/crystal';
import { ELEMENT, imbued, INFUSE, type ElementDef } from '../config/elements';
import { Special } from './special';
import type { P3 } from '../render/blaze';
import { Trail } from '../render/trail';
import { placeArms } from '../render/placearm';
import type { Form } from '../render/vrm';
import { graspOf, Held } from '../render/held';
import { heroModel, suitName } from '../render/models';
import type { CharModel } from '../render/rig';
import { nowWearing } from '../render/people';
import { AVATAR } from '../render/vrm';

/** 相手に当てる一撃 */
export interface Blow extends Hit {
  word?: string;
  /** 拳の当たった場所。省くと、相手の体の手前 */ at?: P3;
  /** 止め絵の長さ。省くと、強さに合わせる */ stop?: number;
  /** 数字と音だけの、おまけの一撃 */ quiet?: boolean;
  /** 必ず会心 */ sure?: boolean;
  /** 同時に出す数字の、左右の並び（0 が真ん中） */ slot?: number;
  /** 会心の文字を出さない。連撃では、締めの1回だけに出す */ mute?: boolean;
  /** まとめた斬撃の数。1撃ごとに働く能力が、数字を1回にしても弱くならないように */ count?: number;
}
/** 刃先までの長さ */
/** 猫の応援による威力 */
const CHEER = 1.2;
/** 吸命と強奪で戻る体力の、1撃あたりの上限（最大体力に対する割合） */
const LEECH_MAX = 0.3;
/** 奥義の選び方 */
export type Finisher = 'solo' | 'arte';
/** 声の鍵の始まり */
const KEYS: Record<Finisher, string> = { solo: 'special', arte: 'arte' };
/** free は街や会社を歩ける、fight は戦い（動きは battle/ が付ける） */
type State = 'free' | 'fight' | 'special' | 'down';

/** 当たった場所。どこから撃っても、相手の体のすぐ手前になる */
const touch = (x: number, z: number, p: { x: number; z: number }): [number, number] => {
  const k = Math.max(0.75, 1 - 0.45 / Math.max(0.45, Math.hypot(p.x - x, p.z - z)));
  return [lerp(x, p.x, k), lerp(z, p.z, k)];
};

/** 数字の左右の位置。1つずつなら少しばらけさせ、同時に出すときは並べる */
const aside = (slot?: number) => (slot === undefined ? rand(-0.25, 0.25) : slot * 0.95);
const WAKE = new THREE.Vector3();
/** 主人公の体：歩く、装備を持つ、威力を計算する */
export class Player {
  x = 0;
  z = 0;
  /** 跳んでいる高さ */ y = 0;
  dir = Math.PI;
  radius = PLAYER.radius;
  hp = PLAYER.hp;
  gauge = 0;
  /** 闘気。奥義と最終奥義に使う。戦いの後も残る */ fury = 0;
  /** 成長で変わる最大体力と威力 */
  maxHp = PLAYER.hp;
  power = 1;
  /** 受けるダメージの倍率、技に使う気力の倍率、番の回る速さの倍率 */ taken = 1;
  thrift = 1;
  nimble = 1;
  /** 結晶盤の効き目と、身につけた能力 */ traits: Traits = NO_TRAITS;
  abilities: ReadonlySet<AbilityId> = new Set();
  can(id: AbilityId) {
    return this.abilities.has(id);
  }
  /** 技に乗せる属性（色と効果） */ element: ElementDef = ELEMENT.fire;
  /** 武器の属性へ戻す。術や奥義が属性を持つなら、それに変える */
  imbue(m?: { element?: ElementDef['kind']; dark?: boolean }) {
    this.element = imbued(this.styleId, m?.element as never, m?.element ? !!m.dark : undefined);
  }
  /** 技・奥義の間だけ、光に属性の色を付ける。体そのものには付けない */ vivid = false;
  get hue(): Element {
    return this.vivid || this.special ? (this.w.fx.finish.light ?? this.element) : PLAIN_LIGHT;
  }
  speed = 1;
  /** 自分の武器の育ち具合 */ mine: Arm = PLAIN;
  own: GearId = 'fists';
  hero: HeroId = 'shino';
  /** 着ている物の並び（config/wear.ts の lookCode） */ outfit = 'suit';
  /** 服の型紙 */ cut: 'f' | 'm' = 'f';
  model = heroModel('f');
  readonly trails = [new Trail(), new Trail()];
  stick: { x: number; y: number; mag: number; dash?: boolean } = { x: 0, y: 0, mag: 0 };
  weapon: { id: WeaponId; held: Held } | null = null;
  state: State = 'free';
  t = 0;
  private vx = 0;
  private vz = 0;
  /** いま振っている技。軌跡と握りに使う */ blade: Blade | null = null;
  /** 技の進み具合。段階も光の出番も、ここだけが決める */ readonly line = new Timeline();
  get phase(): Phase5 | null {
    return this.line.phase;
  }
  /** 体ごと回る技の、向きに足す角度 */ twirl = 0;
  /** 手付けの技で、軌跡を引く部位。null なら振りの指定に従う */ limb: string | null = null;
  /** 手首の返し具合（0〜1） */ private snap = 0;
  private grip = 0;
  /** ダッシュ：深く倒している時間、進み具合（0〜1） */
  private runT = 0;
  rush = 0;
  private stepT = 0;
  /** 敵がいないときに向かう先 */
  guide: { x: number; z: number } | null = null;

  constructor(private w: World) {
    w.scene.add(this.model.group, ...this.trails.map((q) => q.group));
    for (const q of this.trails) for (const m of [q.mesh, ...q.ghosts.map((g) => g.mesh)]) w.fx.air.ribbon(m);
  }

  get styleId(): StyleId {
    return WEAPONS[this.weapon?.id ?? this.own].style;
  }
  get style(): Style {
    return STYLES[this.styleId];
  }
  /** いまの武器の、構えの姿勢 */
  get stance() {
    return STANCES[this.styleId].idle;
  }
  /** 武器の能力値 */
  get arm(): Arm {
    return this.mine;
  }
  /** 猫の応援が続く、残りの手番 */ cheerN = 0;
  /** 技で自分に掛けた強化の、残りの手番 */ buff: Worn = {};
  /** 「集中」で上がっている、この技の倍率 */ primed = 1;
  /** 威力の倍率 */ get might() {
    return (
      (this.buff.might ? EFFECTS.might.k : 1) *
      this.primed *
      this.power *
      this.arm.atk *
      (this.cheerN > 0 ? CHEER : 1) *
      (this.hp <= this.maxHp / 2 ? 1 + this.fx('rage') : 1)
    );
  }
  /** 気力の上限。限界突破で増える */
  get gaugeTop() {
    return (
      PLAYER.gaugeMax + (this.mine.boons.includes('zeal3') ? BOOST.cap : 0) + Math.round(this.traits.int * INT_CAP)
    );
  }
  /** 最終奥義に使う闘気。結晶盤で軽くなる */
  get furyCost() {
    return Math.round(FURY.arte * (1 - this.traits.calm));
  }
  /** 闘気の上限。最終奥義の2回分 */
  readonly furyTop = FURY.top;
  addFury(v: number) {
    if (!this.w.practice)
      this.fury = Math.min(
        Math.max(this.fury, this.furyTop),
        this.fury + v * (1 + this.traits.fury) * (1 + this.fx('fury')),
      );
  }
  /** 最終奥義を出せるか */
  get arteReady() {
    return this.fury >= this.furyCost;
  }
  /** 武器の特殊効果の強さ。付いていなければ 0 */
  fx(id: FxId) {
    return this.arm.fx[id] ?? 0;
  }
  /** 不死鳥で立ち上がれる、残りの回数 */ lives = 0;
  has = (n: BoonId) => this.arm.boons.includes(n);
  gift(g: GiftId) {
    return this.arm.gifts.includes(g);
  }
  get flowing() {
    return this.gauge >= GIFT.flow.zeal && this.gift('flow');
  }
  /** 声と服を替える */
  become(hero: HeroId, cut: 'f' | 'm', outfit: string, made?: CharModel) {
    this.hero = hero;
    if (this.cut === cut && this.outfit === outfit) return;
    const armed = !!this.weapon,
      closeup = this.model.closeup;
    this.dropWeapon();
    this.model.dispose();
    this.cut = cut;
    this.outfit = outfit;
    nowWearing(suitName(cut, outfit));
    this.model = made ?? heroModel(cut, outfit);
    this.model.closeup = closeup;
    this.model.portrait = true;
    this.w.scene.add(this.model.group);
    this.suitUp();
    if (armed) this.draw(true);
    this.sync(0);
  }
  /** モデルを着て、選んだ色にする */
  suitUp() {
    this.model.paint(AVATAR.colors);
    if (!AVATAR.body) return;
    AVATAR.body.home = this.model;
    AVATAR.body.goHome();
  }

  get isDown() {
    return this.state === 'down';
  }
  /** 握っている武器の id */ get armed(): WeaponId | null {
    return this.weapon?.id ?? null;
  }

  reset(x: number, z: number, hp: number, gauge: number) {
    this.stopSpecial();
    this.seat(x, z, Math.PI);
    this.hp = hp;
    this.gauge = gauge;
    this.cheerN = 0;
    this.rest();
    this.dropWeapon();
    this.change('suit');
    this.sync(0);
  }
  /** スーツと、戦う姿を替える */
  change(form: Form) {
    AVATAR.body?.turn(form);
  }
  /** 変身の前。スーツに戻し、武器を隠す */
  conceal() {
    this.change('suit');
    this.weapon?.held.show(false);
    this.model.grasp = 'open';
  }
  /** 変身。戦う姿になり、武器を手に出す */
  reveal() {
    this.change('armed');
    if (!this.weapon) this.draw(true);
    const { held, id } = this.weapon!;
    held.equip();
    held.grow(1);
    held.show(true);
    this.model.grasp = graspOf(id);
  }
  /** 椅子に座る。演出中だけ使う */
  seat(x: number, z: number, dir: number) {
    this.x = x;
    this.z = z;
    this.dir = dir;
    this.state = 'free';
    this.vx = this.vz = this.y = this.floor = 0;
  }
  /** 低い椅子に合わせて体を下げた量（m）。足裏は、その分だけ上の、元の床に残す */ floor = 0;
  /** 戦いを始める。前の勝利の姿勢や、しまった武器が残っていれば、必ず手に戻す */
  fight() {
    this.state = 'fight';
    this.t = 0;
    this.rest();
    this.draw();
    this.reveal();
    if (this.weapon) this.weapon.held.strict = false;
    for (const q of this.trails) q.clear();
  }
  /** 振りと勝利の姿勢で変えたものを、元に戻す */
  private rest() {
    const m = this.model;
    this.blade = null;
    this.line.end();
    this.snap = this.twirl = 0;
    m.speech = m.nod = null;
    m.load = 0;
    for (const c of m.carry) c.k = 0;
  }
  /** その振りで届く、相手の中心までの距離。素手は腕の長さ、武器は武器の長さで決まる */
  reachOf(ref: SwingRef, radius: number, bare = false) {
    const body = Math.min(1.1, radius);
    if (bare || this.styleId === 'fists' || bladeOf(ref).s.foot)
      return Math.max(BARE.min, this.model.ahead(`swing:${ref}`) + BARE.skin) + Math.max(0, body - BARE.body);
    return Math.min(1.5, GAP[this.styleId]) * (STYLES[this.styleId].far ? 0.7 : 1) + body;
  }
  /** 1撃の姿勢を取る。t は当たる瞬間を 0 とした秒、at は素材の秒 */
  strike(ref: SwingRef, b: Blade, t: number, at: number, q: { whip: number; tail: number; lead: number }, rate = 26) {
    this.blade = b;
    const was = this.phase,
      phase = this.line.step(t, q.whip, q.tail);
    // 振り抜きに入った瞬間から、新しい軌跡を引き始める
    if (phase !== was && (phase === 'STRIKE' || was === null || was === 'RECOVERY'))
      for (const r of this.trails) r.start();
    // 体重：溜めで後ろ足、当たる瞬間に前足、構え直しで真ん中へ
    const wind = 1 + (t + q.whip) / Math.max(0.05, q.lead - q.whip);
    this.model.load =
      phase === 'ANTICIPATION'
        ? -Math.sin(Math.min(1, Math.max(0, wind)) * Math.PI * 0.5)
        : phase === 'STRIKE'
          ? -1 + 2 * (1 + t / q.whip) ** 1.6
          : phase === 'RECOVERY'
            ? Math.max(0, 1 - (t / q.tail - PHASES.follow) / (1 - PHASES.follow))
            : 1;
    this.snap =
      phase === 'ANTICIPATION'
        ? 0
        : phase === 'STRIKE'
          ? (1 + t / q.whip) ** 1.7
          : Math.max(0, 1 - Math.max(0, t / q.tail - 0.25) / 0.6);
    this.model.pose(`swing:${ref}`, at, rate);
  }
  /** 手付けの姿勢で振る。握りと体重の補正を止め、書いた向きのまま見せる */
  keyed(pose: string, t: number) {
    this.snap = 0;
    this.model.load = 0;
    if (this.weapon) this.weapon.held.strict = true;
    this.model.pose(pose, t, 40);
  }
  /** 姿の消え具合（0〜1）。武器も一緒に薄くなる */
  fade(k: number) {
    this.model.fade(k);
    this.weapon?.held.fade(k);
  }
  /** 振り終わった */
  sheer() {
    // 姿を消す技の途中で場面が変わっても、消えたままにしない
    this.model.group.visible = true;
    this.fade(0);
    this.model.cup = 0;
    if (this.weapon) this.weapon.held.strict = false;
    this.weapon?.held.reverse(false);
    this.snap = this.twirl = 0;
    this.blade = null;
    this.limb = null;
    this.line.end();
    this.model.load = 0;
  }
  /** 勝った後の動き。step は段、t は姿勢に入ってからの秒 */
  /** いま話している声の大きさと、口の開き（0〜1） */ loud = 0;
  private open = 0;
  celebrate(step: VictoryStep, t: number) {
    const m = this.model,
      held = this.weapon?.held,
      S = STANCES[this.styleId];
    this.blade = null;
    this.line.end();
    m.load = 0;
    for (const c of m.carry) c.k = 0;
    if (step === 'WAIT') {
      m.pose(S.idle, this.w.time, 10);
      return;
    }
    // 武器を魔力に戻して消し、素手で構える。決まった後は、まばたきを入れない
    const { mien, arms, melt, cross } = VICTORY,
      go = ([a, b]: readonly [number, number]) => {
        const k = Math.min(1, Math.max(0, (t - a) / (b - a)));
        return k * k * (3 - 2 * k);
      },
      snow = this.element.kind === 'water',
      gone = go(snow ? SNOWMELT : melt),
      k = go(cross);
    if (held?.shown) {
      held.strict = false;
      if (gone < 1) snow ? held.fray(gone) : held.grow(1 - gone);
      else {
        held.show(false);
        m.grasp = 'open';
      }
    }
    if (t < cross[0]) {
      m.pose(S.idle, this.w.time, 10);
      return;
    }
    this.open += (this.loud - this.open) * 0.45;
    m.speech = { vowels: [0.75 * this.open, 0, 0.15 * this.open, 0, 0], mien };
    m.nod = [mien.chin * k, -VICTORY.glance * k, mien.tilt * k];
    m.pose('stand', 0.4, k < 1 ? 9 : 999);
    placeArms(m, arms, k);
    // 静かな息づかい。胸が上下し、腕と肩がそれに付いていく。顔の向きは動かさない
    const b = Math.sin(((t - cross[0]) / VICTORY.breath.sec) * Math.PI * 2) * VICTORY.breath.lift * k;
    // 胸を張る。顔の向きは変えない
    const up = b + VICTORY.arch * k;
    m.bone.torso.rotateX(-up);
    m.bone.neck.rotateX(up);
  }
  /** 向きを変える。max はこのコマで回れる角度 */
  face(dir: number, max: number) {
    this.dir = turnTo(this.dir, dir, max);
  }

  // --- 被弾 ---
  /** 残りの体力を、割合で削られる。これでは倒れない */
  scrape(k: number) {
    if (this.state !== 'fight' || this.w.practice) return;
    const v = Math.min(this.hp * k, this.hp - 1);
    if (v < 1) return;
    this.hp -= v;
    this.model.flash(0xff3030, 0.14);
    audio.sfx('hurt');
    audio.say(this.hero, 'hurt');
    this.w.breakCombo();
    this.w.events.popup(`-${Math.round(v)}`, this.x, 2.2, this.z, 'ouch');
  }
  receive(dmg: number, sx: number, sz: number, guarding: boolean, pierce = false) {
    if (this.state !== 'fight') return;
    const { w } = this;
    if (w.practice) {
      this.model.flash(0xff8080);
      return;
    }
    dmg *=
      PLAYER.damageTakenMul *
      this.taken *
      (this.buff.ward ? EFFECTS.ward.k : 1) *
      (guarding ? GUARD.taken * (this.gift('aegis') ? GIFT.aegis : 1) : 1);
    // 初戦では倒れない
    if (w.gentle) dmg = Math.min(dmg, Math.max(1, this.hp - this.maxHp * 0.4));
    if (this.can('sturdy')) dmg = Math.min(dmg, this.maxHp * ABILITY.sturdy * (pierce ? PIERCE : 1));
    this.hp = Math.max(0, this.hp - dmg);
    this.model.flash(0xff3030, 0.14);
    audio.sfx('hurt');
    audio.say(this.hero, 'hurt');
    w.breakCombo();
    w.events.popup(`-${Math.max(1, Math.round(dmg))}`, this.x, 2.2, this.z, 'ouch');
    w.fx.hitStop(0.045);
    w.fx.spark(this.x, 1.2, this.z, 6, 0xff4030);
    if (this.hp > 0) return;
    if (this.lives > 0) {
      this.lives--;
      this.hp = Math.round(this.maxHp * this.fx('revive'));
      this.model.flash(0xffc060, 0.4);
      w.fx.ring(this.x, this.z, 3.4, 0xffa040, 0.7);
      w.fx.spark(this.x, 1.2, this.z, 24, 0xffc060);
      w.events.popup(TEXT.reborn, this.x, 2.8, this.z, 'perfect');
      audio.sfx('perfect');
      return;
    }
    if (w.events.rescue()) {
      this.hp = 45;
      this.model.flash(0x60ffb0, 0.3);
      return;
    }
    this.state = 'down';
    this.t = 0;
    const a = dirTo(sx, sz, this.x, this.z);
    this.vx = Math.sin(a) * 7;
    this.vz = Math.cos(a) * 7;
    this.rest();
    this.dropWeapon();
    w.events.playerDown();
  }
  addGauge(v: number) {
    if (this.w.practice) return;
    // 風の属性は、気力がたまりやすい
    const add = v * (this.element.kind === 'wind' ? INFUSE.gauge : 1) * (this.has('zeal2') ? BOOST.gain : 1);
    this.gauge = Math.min(Math.max(this.gauge, this.gaugeTop), this.gauge + add);
  }
  /** 道具の効き目。heal は最大体力に対する割合 */
  restore(heal: number, zeal: number) {
    const { w } = this,
      hp = Math.min(this.maxHp - this.hp, this.maxHp * heal);
    this.heal(hp);
    this.gauge = Math.max(this.gauge, Math.min(this.gaugeTop, this.gauge + zeal));
    w.fx.mend(this.x, this.z, this.model.height, 0.8);
    if (hp >= 1) w.events.popup(`+${Math.round(hp)}`, this.x, 1.75, this.z, 'heal');
    if (zeal) w.events.popup(`気力+${zeal}`, this.x, 2.75, this.z, 'word');
    audio.sfx('heal');
  }
  heal(v: number) {
    this.hp = Math.min(this.maxHp, this.hp + v);
  }

  // --- 奥義 ---
  /** 進行中の奥義 */ special: Special | null = null;
  startSpecial(f: Foe, want: Finisher): boolean {
    const { w } = this,
      arte = want === 'arte';
    if (arte && !this.arteReady) return false;
    // 技として出す奥義は、命令の側で気力を使っている
    if (arte) {
      this.fury -= this.furyCost;
      if (this.can('ember')) this.fury = Math.max(this.fury, ABILITY.ember);
    }
    this.dir = dirTo(this.x, this.z, f.x, f.z);
    this.state = 'special';
    this.t = 0;
    if (this.styleId === 'psy') this.imbue(this.finisher(want));
    this.special = new Special(this, w, this.finisher(want), f, this.vfxOf(want), `${KEYS[want]}-${this.own}`);
    // 始めの一言は、カットインの口の動きに合わせて、映像の側が言わせる
    w.events.arte(this.special.d.name, this.special.d.line, this.special.el, arte, this.special.d.hold);
    audio.sfx('special');
    return true;
  }
  /** 終わった、または場面が切り替わる。演出を残さずやめる */
  stopSpecial() {
    if (!this.special) return;
    this.special.end();
    this.special = null;
    this.model.group.visible = true;
    this.y = 0;
    this.state = 'fight';
  }
  /** 奥義・最終奥義の締めの光。定義書の Slot 9・10 */
  vfxOf(want: Finisher): FinishVfx {
    return WEAPON_FINISH[this.styleId].at(want === 'arte' ? -1 : -2)!;
  }
  /** 奥義の台本。solo は技の最後の1つ、arte は最終奥義 */
  finisher(want: Finisher): SpecialDef {
    return want === 'solo' ? SPECIALS[this.styleId] : ARTES[this.own];
  }

  // --- 武器 ---
  /** 鞄の武器を構える */
  draw(quiet = false, id: WeaponId = this.own) {
    if (this.weapon) return;
    // 突入の刀は借りものなので、育てた姿にはしない
    const { kind, tier } = id === this.own ? this.mine : PLAIN;
    this.weapon = { id, held: new Held(this.model, id, kind, tier, BULKY.includes(topOf(this.outfit))) };
    this.model.stance = STANCES[this.styleId];
    this.model.posture = postureOf(this.styleId);
    this.model.grasp = graspOf(id);
    this.grip = 0;
    this.hold(0);
    if (!quiet) audio.sfx('pickup');
  }
  /** 確認用：次の武器に持ち替える。育てた強さは乗せない */
  swap() {
    const L = Object.keys(WEAPONS) as GearId[];
    this.dropWeapon();
    this.own = L[(L.indexOf(this.own) + 1) % L.length];
    this.mine = PLAIN;
    this.draw(true);
  }
  dropWeapon() {
    this.weapon?.held.dispose();
    this.weapon = null;
    this.model.stance = this.model.shaft = this.model.posture = null;
    this.model.grasp = 'open';
  }
  private hold(dt: number) {
    const s = this.blade?.s,
      most = STANCES[this.styleId].snap ?? 0;
    // 突きは腕の延長へ。薙ぎは、振り抜きの終わりで一気に手首を返す
    this.grip =
      s && !s.thrust && this.snap > 0
        ? Math.max(this.snap * most, damp(this.grip, 0, 26, dt))
        : damp(this.grip, s?.thrust ? 1 : 0, 26, dt);
    if (this.weapon) this.weapon.held.eye = this.w.cam.cam.position;
    this.weapon?.held.pose(this.grip, dt, this.phase === 'STRIKE' || this.phase === 'IMPACT');
    this.model.shaft = this.weapon?.held.shaft ?? null;
  }
  /** 軌跡を、刃先だけの細い帯にする */ ribbon = false;
  /** 武器の軌跡。振り抜きから、当たった直後までだけ出す */
  private streak(dt: number) {
    const s = this.blade?.s,
      hot = !!this.phase && WINDOWS.trail.includes(this.phase),
      on = !!s && !s.shot && hot,
      id = this.weapon?.id ?? 'fists',
      hand = id === 'fists' || !!s?.foot,
      L = hand ? 0.12 : (this.weapon?.held.tip ?? 0.8),
      low = hand ? -0.18 : L * (this.ribbon ? 0.84 : 0.45),
      c = this.hue.b,
      B = this.model.bone,
      P = this.weapon?.held.parts;
    if (on) this.model.group.updateMatrixWorld(true);
    // 左右を入れ替えて使う動きでは、反対の手足を追う
    const left = !!s?.left !== !!this.blade?.flip,
      one = this.limb
        ? B[this.limb]
        : s?.foot
          ? B[left ? 'footL' : 'footR']
          : hand || !P?.length
            ? B[left ? 'handL' : 'handR']
            : P[0];
    if (on && one && dt > 0 && (this.vivid || this.special)) {
      this.wake(one, low, L);
      if (id === 'rulers' && !s?.foot && P?.[1]) this.wake(P[1], low, L);
    }
    this.trails[0].update(dt, on ? one : null, low, L, c);
    this.trails[1].update(dt, on && id === 'rulers' && !s?.foot ? (P?.[1] ?? null) : null, low, L, c);
  }
  /** 振っている間、刃や拳が引く尾。拳は火、双剣は風、刀は冷気と細かい氷の粒 */
  private wake(o: THREE.Object3D, low: number, tip: number) {
    const { fx } = this.w,
      kind = this.element.kind;
    if (kind === 'wind') {
      // 刃が切った空気。土の粒が、わずかに引かれるだけ
      const v = o.localToWorld(WAKE.set(0, tip * 0.9, 0));
      fx.blaze.grit(v.x, v.y, v.z, 1, 2.4);
      return;
    }
    if (kind !== 'fire' && kind !== 'water') return;
    for (let i = 0; i < 2; i++) {
      const v = o.localToWorld(WAKE.set(0, low + (tip - low) * rand(0.3, 1), 0)),
        at = { x: v.x, y: v.y, z: v.z };
      if (kind === 'fire')
        fx.fire.lick({
          ...at,
          v: [rand(-0.4, 0.4), rand(0.4, 1.4), rand(-0.4, 0.4)],
          life: rand(0.18, 0.34),
          size: rand(0.1, 0.18),
          rise: 2,
        });
      else {
        const cold = kind === 'water';
        fx.fire.smoke({
          ...at,
          v: [rand(-0.6, 0.6), cold ? rand(-0.5, 0.1) : rand(0, 0.8), rand(-0.6, 0.6)],
          life: rand(0.35, 0.7),
          size: rand(0.1, 0.2),
          rise: cold ? -0.4 : 0.6,
          tint: cold ? 0xb8d2e2 : 0xc8c2b6,
        });
        if (cold) fx.powder(at.x, at.y, at.z, 2, 1.4);
      }
    }
  }
  /** 当たる瞬間に、振った向きへ属性の光を走らせる。n は連続の何発目か */
  arc(b: Blade, big: boolean, n = 0) {
    const B = this.w.fx.blaze,
      el = this.hue,
      r = (b.s.foot ? 1.5 : this.styleId === 'fists' ? 1.25 : 1.9) * (big ? 1.15 : 1),
      y = 1.1 + this.y,
      sx = Math.sin(this.dir),
      sz = Math.cos(this.dir);
    if (b.s.shot || !this.line.open('slash')) return;
    if (b.s.thrust || (this.styleId === 'fists' && !b.s.foot && !b.s.tilt)) {
      for (let k = 0; k < 6; k++) {
        const q = 0.6 + (k / 6) * r * 0.8;
        B.puff(
          this.x + sx * q,
          y + 0.12 + rand(-0.18, 0.18),
          this.z + sz * q,
          [sx * 15, rand(-1, 1), sz * 15],
          0.2,
          0.09,
          k % 2 ? el.a : el.b,
          3,
        );
      }
      return;
    }
    // 刃が実際に通った跡を、その場に残して広げる
    for (const q of this.trails) q.echo(this.ribbon ? 0.12 : (big ? 0.75 : 0.4) + n * 0.12, big ? 0.36 : 0.24);
    B.sparks(this.x + sx * r * 0.8, y, this.z + sz * r * 0.8, big ? 10 : 5, el, big ? 9 : 6);
    // 双剣は、刃の先から風の刃が飛ぶ
    if (el.kind === 'wind')
      this.w.fx.sever(this.x + sx * r * 0.7, y, this.z + sz * r * 0.7, this.dir, b.s.tilt || 0.5, big ? 1.15 : 0.8, 12);
  }

  // --- 威力 ---
  /** 属性と弱点による威力の倍率 */
  bite(f: Foe) {
    return (
      f.worn('def') *
      frail(f.ill, this.element.kind as ElementId) *
      (f.weak === this.element.kind ? INFUSE.weak + this.fx('weak') : 1) *
      (f.broken && this.can('breaker') ? ABILITY.breaker : 1) *
      (this.element.kind === 'dark' ? INFUSE.power : 1) *
      (this.element.kind === 'bolt' ? 1 + INFUSE.shock * this.arm.elem : 1)
    );
  }
  /** 属性の性質を一撃に乗せる */
  infuse<T extends Hit>(h: T): T {
    const k = this.element.kind;
    if (k === 'wind') return { ...h, knock: h.knock * INFUSE.knock };
    return k === 'dark' ? { ...h, crush: h.crush * INFUSE.stagger } : h;
  }
  private weakT = 0;
  /** 当たった後の効果 */
  afterglow(f: Foe, dmg: number, count = 1, tell: World['events']['popup'] = this.w.events.popup) {
    const w = this.w,
      el = this.element;
    if (w.practice) return;
    if (f.hp <= 0 && this.can('feast')) this.heal(this.maxHp * ABILITY.feast);
    if (f.weak === el.kind && this.can('probe')) this.addGauge(ABILITY.probe);
    if (f.weak === el.kind && w.time - this.weakT > 0.7) {
      this.weakT = w.time;
      tell(TEXT.weak, f.x, f.isBoss ? 3.4 : 2.7, f.z, 'perfect');
    }
    if (el.kind === 'fire') f.ignite(dmg * INFUSE.burn * this.arm.elem);
    else if (el.kind === 'water') f.chill();
    else if (el.kind === 'light')
      this.heal(Math.min(INFUSE.drainMax * Math.min(4, count), dmg * INFUSE.drain) * this.arm.elem);
  }
  /** 途中の斬撃。相手をのけぞらせるだけで、体力は減らさず数字も出さない */
  graze(f: Foe, from: { x: number; z: number }, knock = 0.8, stop = 0.02, behind = false, show?: KeyId, at?: P3) {
    const r = f.takeHit({ dmg: 0, sx: from.x, sz: from.z, knock, crush: 0, behind, show });
    if (r === 'none') return;
    const [x, z] = touch(from.x, from.z, f);
    this.w.impact(at?.x ?? x, at?.y ?? 1.25, at?.z ?? z, false, stop, at && 0.36);
  }
  /** もう倒れた相手への、残りの手数。数字と火花だけを見せる */
  tally(f: Foe, dmg: number, slot?: number) {
    const n = Math.max(1, Math.round(dmg * this.might * this.bite(f)));
    this.w.events.popup(String(n), f.x + aside(slot), f.isBoss ? 2.8 : 2.1, f.z, 'dmg');
    this.w.fx.blaze.sparks(f.x, 1.2, f.z, 6, this.hue, 6);
  }
  /** 台本の威力（合計）に掛ける倍率。技として出す奥義は、技の段の威力に合わせる */
  share(arte: boolean) {
    return arte
      ? FINISH_ARTE * (1 + this.traits.grand)
      : (GRAND_TECH[this.styleId].dmg / totalDamage(SPECIALS[this.styleId])) * POWER.dmg * (1 + this.traits.tech);
  }
  /** 奥義・最終奥義は、必ず会心になる。威力の倍率を返し、tell で会心の印と、会心で働く能力を起こす */
  get fatal() {
    return this.arm.burst;
  }
  smite(f: Foe) {
    this.w.events.popup(TEXT.crit, f.x + 0.5, (f.isBoss ? 2.8 : 2.1) + 0.7, f.z, 'perfect');
    if (this.can('spirit')) this.addFury(ABILITY.spirit);
    if (this.gift('thirst')) {
      this.heal(GIFT.thirst.hp);
      this.addGauge(GIFT.thirst.gauge);
    }
  }
  /** 1人に1回当てる。どの攻撃もここを通る。もう倒れていたら false */
  land(f: Foe, p: { x: number; z: number }, o: Blow): boolean {
    const { w, arm } = this,
      crit =
        !!o.sure ||
        (!o.quiet &&
          Math.random() < arm.crit + (f.ill.mark ? EFFECTS.mark.k : 0) + (this.buff.keen ? EFFECTS.keen.k : 0)),
      live = !o.quiet && !w.practice,
      // 冥府：幹部のほかは一撃で沈める
      reap = live && !f.isBoss && !f.kit && Math.random() < this.fx('exec'),
      // 強奪：残り体力の割合で奪う
      rob = live ? Math.max(0, f.hp) * this.fx('steal') * (f.isBoss || f.poise > 0 ? 0.2 : 1) : 0,
      before = f.hp,
      total =
        (reap ? f.maxHp * 9 : 0) +
        rob +
        o.dmg *
          this.might *
          this.bite(f) *
          (crit ? arm.burst : 1) *
          (this.flowing ? GIFT.flow.atk : 1) *
          (f.hp / f.maxHp < GIFT.execute.at && this.gift('execute') ? GIFT.execute.mul : 1),
      // 当たった直後は、拳と相手の形だけを見せる。文字は、止め絵が明けてから出す
      tell: World['events']['popup'] = (...q) =>
        o.hush && w.fight ? w.fight.later(o.hush, () => w.events.popup(...q)) : w.events.popup(...q),
      r = f.takeHit(this.infuse({ ...o, dmg: total, knock: o.knock * arm.knock, crush: o.crush * arm.stagger }));
    if (r === 'none') return false;
    // 吸命は与えた分、強奪は奪った分だけ戻る
    const well = live
      ? Math.min((before - Math.max(0, f.hp)) * this.fx('leech') + rob, this.maxHp * LEECH_MAX, this.maxHp - this.hp)
      : 0;
    if (well >= 1) {
      this.heal(well);
      tell(`+${Math.round(well)}`, this.x, 2.4, this.z, 'item');
    }
    const sip =
      live && this.buff.drain
        ? Math.min((before - Math.max(0, f.hp)) * EFFECTS.drain.k, this.maxHp * DRAIN_MAX, this.maxHp - this.hp)
        : 0;
    if (sip >= 1) {
      this.heal(sip);
      tell(`+${Math.round(sip)}`, this.x, 2.1, this.z, 'item');
    }
    const [ix, iz] = touch(o.sx, o.sz, p),
      tall = f.isBoss ? 2.8 : 2.1,
      // 残りの体力より大きくても、与えた威力をそのまま見せる
      n = String(Math.max(1, Math.round(f.taken)));
    f.model.flash(0xffffff, o.show ? 0.03 : o.heavy ? 0.2 : 0.11);
    if (o.quiet) {
      tell(`+${n}`, p.x + 0.4, tall + 0.35, p.z, 'dmg');
      w.fx.blaze.sparks(p.x, 1.3, p.z, 8, this.hue, 7);
      return true;
    }
    if (reap) tell(TEXT.reap, p.x, tall + 0.8, p.z, 'word');
    if (crit) {
      if (!o.mute) tell(TEXT.crit, p.x + 0.5, tall + 0.4, p.z, 'perfect');
      w.fx.blaze.sparks(p.x, 1.3, p.z, 10, this.hue, 8);
      if (this.can('spirit')) this.addFury(ABILITY.spirit);
      if (this.gift('thirst')) {
        const n = Math.min(GIFT.thirst.most, o.count ?? 1);
        this.heal(GIFT.thirst.hp * n);
        this.addGauge(GIFT.thirst.gauge * n);
      }
    }
    w.addCombo();
    const big = !!o.heavy || crit;
    tell(
      n,
      p.x + aside(o.slot),
      tall - (o.slot === undefined ? 0 : 0.38 * Math.max(0, 1 - Math.abs(o.slot))),
      p.z,
      (o.count ?? 1) > 2 ? 'dmg big sum' : big ? 'dmg big' : 'dmg',
    );
    w.impact(
      o.at?.x ?? ix,
      o.at?.y ?? 1.25,
      o.at?.z ?? iz,
      big,
      o.stop ?? (big ? FEEL.hitStopHeavy : FEEL.hitStopLight),
      // 閃光を小さくして、当たった拳を隠さない
      o.at && 0.5,
    );
    if (o.word) tell(o.word, ix, 3.1, iz, 'word');
    if (f.hp <= 0) {
      this.addGauge(f.gaugeOnKill * arm.gauge);
      this.addFury(f.gaugeOnKill * FURY.kill);
    }
    this.afterglow(f, total, o.count, tell);
    return true;
  }

  // --- 街や会社を歩く ---
  private stopRush(dt: number) {
    this.runT = 0;
    this.rush = Math.max(0, this.rush - dt * 6);
  }
  /** 大きく倒している間は、ダッシュになる */
  private dash(on: boolean, off: number, dt: number) {
    if (!on || off > DASH.turn) {
      this.stopRush(dt);
      return;
    }
    this.runT += dt;
    if (this.runT < DASH.after) return;
    if (!this.rush) {
      audio.sfx('dodge');
      this.w.fx.ring(this.x, this.z, 1.1, 0xd8ecf8, 0.3);
      this.stepT = 0;
    }
    this.rush = Math.min(1, this.rush + dt * DASH.rise);
    this.stepT -= dt;
    if (this.stepT <= 0) {
      // 蹴った足元に、土ぼこりを残す
      this.stepT = 0.14;
      const b = this.dir + Math.PI;
      this.w.fx.dust(this.x + Math.sin(b) * 0.5, this.z + Math.cos(b) * 0.5, b);
    }
  }

  /** 手の届く自動販売機か貼り紙 */
  spot() {
    if (this.state !== 'free') return null;
    const { stage } = this.w,
      near = (x: number, z: number) => Math.hypot(x - this.x, z - this.z) < PLAYER.interactRange;
    return (
      stage.vendings.find((v) => !v.used && near(v.x, v.z)) ??
      stage.def.posters.find((p) => near(p.x * stage.def.half, p.z)) ??
      null
    );
  }
  examine() {
    const { w } = this,
      s = this.spot();
    if (!s) return;
    if ('text' in s) {
      w.events.toast(`貼り紙「${s.text.replace('\n', '')}」`, 2.2);
      audio.sfx('paper');
      return;
    }
    s.used = true;
    this.heal(VENDING_HEAL);
    audio.sfx('heal');
    w.events.toast(TEXT.heal, 1.6);
    w.fx.ring(this.x, this.z, 2, 0x60ff90, 0.6);
    w.fx.spark(this.x, 1, this.z, 10, 0x60ff90);
  }
  update(dt: number) {
    if (dt <= 0) return;
    this.t += this.state === 'special' ? 0 : dt;
    if (this.state === 'free') this.walk(dt);
    else if (this.state === 'down') {
      const f = Math.exp(-5 * dt);
      this.x += this.vx * dt;
      this.z += this.vz * dt;
      this.vx *= f;
      this.vz *= f;
      this.y = Math.max(0, this.y - 5 * dt);
      this.model.pose('knock', this.t, 30);
      if (this.t > 0.6) this.w.fx.dizzy(this.x, 0.7, this.z, this.w.time);
      this.w.stage.move(this, this.radius);
    }
    this.sync(dt);
  }
  private walk(dt: number) {
    const m = this.stick;
    let wx = 0,
      wz = 0;
    if (m.mag > 0) {
      let a = Math.atan2(m.x, m.y);
      if (this.guide) {
        const g = dirTo(this.x, this.z, this.guide.x, this.guide.z);
        if (angDiff(a, g) < PLAYER.assistAngle) a = turnTo(a, g, angDiff(a, g) * PLAYER.assistStrength);
      }
      this.dash(!!m.dash, angDiff(a, this.dir), dt);
      const v = PLAYER.speed * this.speed * lerp(m.mag, DASH.mul, this.rush);
      wx = Math.sin(a) * v;
      wz = Math.cos(a) * v;
      this.dir = turnTo(this.dir, a, 14 * dt);
      this.model.pose('run', 0, 16);
    } else {
      this.stopRush(dt);
      this.model.pose('stand', this.w.time, 12);
    }
    const k = 1 - Math.exp(-(PLAYER.accel / 3) * dt);
    this.vx += (wx - this.vx) * k;
    this.vz += (wz - this.vz) * k;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    const { box } = this.w.stage.move(this, this.radius);
    // 障害物に正面から当たったら、近い側へ滑らせて引っかかりを防ぐ
    if (box && Math.abs(wz) > Math.abs(wx) && (this.z < box.minZ || this.z > box.maxZ)) {
      const c = (box.minX + box.maxX) / 2,
        edge = this.w.stage.def.half - 0.9,
        toOpen = Math.abs(box.minX) >= edge ? 1 : Math.abs(box.maxX) >= edge ? -1 : this.x >= c ? 1 : -1;
      this.x += toOpen * PLAYER.speed * 0.6 * dt;
      this.w.stage.move(this, this.radius);
    }
  }
  sync(dt: number) {
    const foe = this.special?.foe ?? this.w.fight?.target ?? null,
      y = this.y + (this.special?.y ?? 0);
    this.model.place(this.x, y, this.z, this.dir + this.model.veer + this.twirl, y, foe, dt);
    this.model.floor = this.floor;
    this.hold(dt);
    if (dt > 0) this.model.update(dt);
    this.weapon?.held.face(dt);
    this.streak(dt);
  }
  /** 主人公選びの見本。渡した技を順に見せる。終わったら true */
  preview(moves: (MoveDef | null)[], t: number, dt: number): boolean {
    type Shown = { m: MoveDef | null; ref: SwingRef | null; b: Blade | null; last: boolean };
    const beats = moves.flatMap<Shown>((m) =>
      m
        ? m.hits.map((ref, i) => ({ m, ref, b: bladeOf(ref), last: i === m.hits.length - 1 }))
        : [{ m, ref: null, b: null, last: true }],
    );
    let end = 0,
      done = true;
    for (const { m, ref, b, last } of beats) {
      const q = b && timeOf(b, this.style.quick * (m?.tempo ?? 1)),
        len = q ? q.lead + q.tail : 0.9;
      if (t >= end + len) {
        end += len;
        continue;
      }
      done = false;
      if (!m || !q) {
        this.sheer();
        this.model.pose(this.stance, this.w.time, 14);
        break;
      }
      const at = end + q.lead;
      this.vivid = m !== this.style.attack;
      this.strike(ref!, b!, t - at, q.read(t - at), q);
      if (t >= at && t - dt < at) this.arc(b, last && m.crush >= 3);
      break;
    }
    this.sync(dt);
    return done;
  }
  cheer() {
    this.model.pose('cheer', this.w.time, 12);
  }
}
