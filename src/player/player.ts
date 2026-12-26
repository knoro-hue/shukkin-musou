import type { HeroId, OutfitId } from '../config/heroes';
import { STYLES, type MoveDef, type Style, type StyleId } from '../config/moves';
import { TEXT } from '../config/dialogue';
import { DASH, FEEL, PLAYER, VENDING_HEAL } from '../config/tuning';
import { GUARD } from '../config/turns';
import { bladeOf, timeOf, type Blade, type SwingRef } from '../config/swings';
import { WEAPONS, type GearId, type WeaponId } from '../config/weapons';
import { audio, vibrate } from '../audio/audio';
import type { World } from '../combat/world';
import { angDiff, damp, dirTo, lerp, rand, turnTo } from '../core/math';
import type { Foe, Hit } from '../battle/foe';
import { ARTES } from '../config/artes';
import { GIFT, type GiftId, type NodeId } from '../config/arms';
import { lastHit, SPECIALS } from '../config/specials';
import { PLAIN, type Arm } from '../life/arms';
import { ELEMENT, INFUSE, type ElementDef } from '../config/elements';
import { Special } from './special';
import { Trail } from '../render/trail';
import { Held } from '../render/held';
import { heroModel } from '../render/models';
import { Magic } from './magic';

/** 相手に当てる一撃 */
export interface Blow extends Hit {
  word?: string;
  /** 止め絵の長さ。省くと、強さに合わせる */ stop?: number;
  /** 数字と音だけの、おまけの一撃 */ quiet?: boolean;
  /** 必ず会心 */ sure?: boolean;
}
/** 刃先までの長さ */
const TIP: Partial<Record<WeaponId, number>> = { umbrella: 1.4, rulers: 0.84, harisen: 1.3, hammer: 1.14, cards: 0.4 };
/** 猫の応援による威力 */
const CHEER = 1.2;
/** free は街や会社を歩ける、fight は戦い（動きは battle/ が付ける） */
type State = 'free' | 'fight' | 'special' | 'down';

/** 主人公の体：歩く、装備を持つ、威力を計算する */
export class Player {
  x = 0;
  z = 0;
  /** 跳んでいる高さ */ y = 0;
  dir = Math.PI;
  radius = PLAYER.radius;
  hp = PLAYER.hp;
  gauge = 0;
  /** 成長で変わる最大体力と威力 */
  maxHp = PLAYER.hp;
  power = 1;
  /** 受けるダメージの倍率、技に使うやる気の倍率、番の回る速さの倍率 */ taken = 1;
  thrift = 1;
  nimble = 1;
  /** 技に乗せる属性（色と効果） */ element: ElementDef = ELEMENT.fire;
  speed = 1;
  /** 自分の武器の育ち具合 */ mine: Arm = PLAIN;
  own: GearId = 'fists';
  hero: HeroId = 'taira';
  outfit: OutfitId = 'vest';
  model = heroModel('taira');
  readonly trails = [new Trail(), new Trail()];
  stick = { x: 0, y: 0, mag: 0 };
  weapon: { id: WeaponId; held: Held } | null = null;
  state: State = 'free';
  t = 0;
  private vx = 0;
  private vz = 0;
  /** いま振っている技。軌跡と握りに使う */ blade: Blade | null = null;
  private grip = 0;
  private shielding = false;
  /** ダッシュ：深く倒している時間、進み具合（0〜1） */
  private runT = 0;
  rush = 0;
  private stepT = 0;
  /** 敵がいないときに向かう先 */
  guide: { x: number; z: number } | null = null;
  /** 魔晶石の魔法 */ readonly magic: Magic;

  constructor(private w: World) {
    w.scene.add(this.model.group, ...this.trails.map((q) => q.mesh));
    this.magic = new Magic(this, w);
  }

  get styleId(): StyleId {
    return WEAPONS[this.weapon?.id ?? this.own].style;
  }
  get style(): Style {
    return STYLES[this.styleId];
  }
  /** 武器の能力値 */
  get arm(): Arm {
    return this.mine;
  }
  /** 猫の応援が続く、残りの手番 */ cheerN = 0;
  /** 威力の倍率 */ get might() {
    return this.power * this.arm.atk * (this.cheerN > 0 ? CHEER : 1);
  }
  /** やる気の上限。奥義を解放すると2本分ためられる */
  get gaugeTop() {
    return PLAYER.gaugeMax * (this.mine.nodes.includes('arte') ? 2 : 1);
  }
  /** 奥義を出せるか */
  get arteReady() {
    return this.gauge >= PLAYER.gaugeMax * 2 && this.arm.nodes.includes('arte');
  }
  has = (n: NodeId) => this.arm.nodes.includes(n);
  gift(g: GiftId) {
    return this.arm.gifts.includes(g);
  }
  get flowing() {
    return this.w.combo >= GIFT.flow.combo && this.gift('flow');
  }
  /** 主人公と服装を替える */
  become(id: HeroId, outfit: OutfitId) {
    if (this.hero === id && this.outfit === outfit) return;
    const armed = !!this.weapon,
      glass = this.model.mirrored;
    this.dropWeapon();
    this.model.dispose();
    this.hero = id;
    this.outfit = outfit;
    this.model = heroModel(id, outfit);
    this.model.mirror(glass);
    this.w.scene.add(this.model.group);
    if (armed) this.draw(true);
    this.sync(0);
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
    this.blade = null;
    this.shielding = false;
    this.magic.reset();
    this.dropWeapon();
    this.sync(0);
  }
  /** 椅子に座る。演出中だけ使う */
  seat(x: number, z: number, dir: number) {
    this.x = x;
    this.z = z;
    this.dir = dir;
    this.state = 'free';
    this.vx = this.vz = this.y = 0;
  }
  /** 戦いを始める */
  fight() {
    this.state = 'fight';
    this.t = 0;
    this.draw();
  }
  /** 向きを変える。max はこのコマで回れる角度 */
  face(dir: number, max: number) {
    this.dir = turnTo(this.dir, dir, max);
  }
  /** 受け流しの構え。槍は障壁を出す */
  ward(on: boolean) {
    this.shielding = on;
  }

  // --- 被弾 ---
  receive(dmg: number, sx: number, sz: number, guarding: boolean) {
    if (this.state !== 'fight') return;
    const { w } = this;
    if (w.practice) {
      this.model.flash(0xff8080);
      w.fx.addShake(0.15);
      return;
    }
    dmg *= PLAYER.damageTakenMul * this.taken * (guarding ? GUARD.taken * (this.gift('aegis') ? GIFT.aegis : 1) : 1);
    this.hp = Math.max(0, this.hp - dmg);
    this.model.flash(0xff3030, 0.14);
    audio.sfx('hurt');
    vibrate(50);
    w.breakCombo();
    w.events.popup(`-${Math.max(1, Math.round(dmg))}`, this.x, 2.2, this.z, 'ouch');
    w.fx.addShake(0.28);
    w.fx.hitStop(0.045);
    w.fx.spark(this.x, 1.2, this.z, 6, 0xff4030);
    if (this.hp > 0) return;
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
    this.blade = null;
    this.dropWeapon();
    w.events.playerDown();
  }
  addGauge(v: number) {
    if (this.w.practice) return;
    // 風の属性は、やる気がたまりやすい
    const add = v * (this.element.kind === 'wind' ? INFUSE.gauge : 1);
    this.gauge = Math.min(Math.max(this.gauge, this.gaugeTop), this.gauge + add);
  }
  heal(v: number) {
    this.hp = Math.min(this.maxHp, this.hp + v);
  }

  // --- 必殺技 ---
  /** 進行中の必殺技 */ special: Special | null = null;
  private lastSpecial: Partial<Record<StyleId, number>> = {};
  startSpecial(f: Foe): boolean {
    if (this.gauge < PLAYER.gaugeMax) return false;
    const { w } = this,
      arte = this.arteReady;
    this.gauge -= PLAYER.gaugeMax * (arte ? 2 : 1);
    this.dir = dirTo(this.x, this.z, f.x, f.z);
    this.state = 'special';
    this.t = 0;
    this.special = new Special(this, w, arte ? ARTES[this.own] : SPECIALS[this.styleId][this.pick()], f);
    if (arte) w.cat.join(this.special.d.cat ?? 'ride', f, lastHit(this.special.d), this.special.d.time);
    w.events.arte(this.special.d.name, this.special.d.line, this.special.el);
    audio.sfx('special');
    vibrate([20, 30, 60]);
    return true;
  }
  /** 終わった、または場面が切り替わる。演出を残さずやめる */
  stopSpecial() {
    if (!this.special) return;
    this.special.end();
    this.special = null;
    this.y = 0;
    this.state = 'fight';
  }
  /** 次に出る必殺技。武器ごとに2つを交互に使う */
  private pick() {
    const id = this.styleId;
    return (this.lastSpecial[id] =
      this.lastSpecial[id] === undefined ? Math.floor(Math.random() * 2) : 1 - this.lastSpecial[id]!);
  }

  // --- 武器 ---
  /** 鞄の武器を構える */
  draw(quiet = false) {
    if (this.weapon) return;
    this.weapon = { id: this.own, held: new Held(this.model, this.own, this.mine.kind, this.mine.tier) };
    this.grip = 0;
    this.hold(0);
    if (!quiet) audio.sfx('pickup');
  }
  dropWeapon() {
    this.weapon?.held.dispose();
    this.weapon = null;
  }
  private hold(dt: number) {
    this.grip = damp(this.grip, this.blade?.s.thrust ? 1 : 0, 26, dt);
    this.weapon?.held.pose(this.grip, this.shielding, dt);
  }
  /** 武器の軌跡。振っている間だけ出す */
  private streak(dt: number) {
    const s = this.blade?.s,
      on = !!s && !s.shot,
      id = this.weapon?.id ?? 'fists',
      hand = id === 'fists' || id === 'legs' || !!s?.foot,
      L = hand ? 0.12 : (TIP[id] ?? 0.8),
      low = hand ? -0.18 : L * 0.3,
      c = this.element.b,
      B = this.model.bone,
      P = this.weapon?.held.parts;
    if (on) this.model.group.updateMatrixWorld(true);
    // 左右を入れ替えて使う動きでは、反対の手足を追う
    const left = !!s?.left !== !!this.blade?.flip,
      one = s?.foot ? B[left ? 'footL' : 'footR'] : hand || !P?.length ? B[left ? 'handL' : 'handR'] : P[0];
    this.trails[0].update(dt, on ? one : null, low, L, c);
    this.trails[1].update(dt, on && id === 'rulers' && !s?.foot ? (P?.[1] ?? null) : null, low, L, c);
  }
  /** 当たる瞬間に、振った向きへ属性の光を走らせる。n は連続の何発目か */
  arc(b: Blade, big: boolean, n = 0) {
    const B = this.w.fx.blaze,
      el = this.element,
      r =
        (this.styleId === 'umbrella' ? 2.3 : b.s.foot ? 1.5 : this.styleId === 'fists' ? 1.25 : 1.9) * (big ? 1.15 : 1),
      y = 1.1 + this.y,
      sx = Math.sin(this.dir),
      sz = Math.cos(this.dir);
    if (b.s.shot) return;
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
      if (big) B.dome(this.x + sx * r * 0.8, 1.2, this.z + sz * r * 0.8, 0.9, el, 0.22);
      return;
    }
    const tilt = (b.flip ? -b.s.tilt : b.s.tilt) + (n % 2 ? 0.7 : 0) + rand(-0.12, 0.12);
    B.slash(this.x, y, this.z, this.dir, r, big ? 1.7 : 1.35, tilt, el, big ? 0.36 : 0.26, big ? 0.42 : 0.6);
    if (big) B.slash(this.x, y, this.z, this.dir, r * 0.75, 1.5, tilt + 0.14, el, 0.28, 0.5);
  }

  // --- 威力 ---
  /** 属性と弱点による威力の倍率 */
  bite(f: Foe) {
    return (f.weak === this.element.kind ? INFUSE.weak : 1) * (this.element.kind === 'earth' ? INFUSE.power : 1);
  }
  /** 属性の性質を一撃に乗せる */
  infuse<T extends Hit>(h: T): T {
    const k = this.element.kind;
    if (k === 'wind') return { ...h, knock: h.knock * INFUSE.knock };
    return k === 'earth' ? { ...h, crush: h.crush * INFUSE.stagger } : h;
  }
  private weakT = 0;
  /** 当たった後の効果 */
  afterglow(f: Foe, dmg: number) {
    const w = this.w,
      el = this.element;
    if (w.practice) return;
    if (f.weak === el.kind && w.time - this.weakT > 0.7) {
      this.weakT = w.time;
      w.events.popup(TEXT.weak, f.x, f.isBoss ? 3.4 : 2.7, f.z, 'perfect');
    }
    if (el.kind === 'fire') f.ignite(dmg * INFUSE.burn * this.arm.elem);
    else if (el.kind === 'water') f.chill();
    else if (el.kind === 'light') this.heal(Math.min(INFUSE.drainMax, dmg * INFUSE.drain) * this.arm.elem);
    else if (el.kind === 'bolt') {
      const far = (o: Foe) => Math.hypot(o.x - f.x, o.z - f.z),
        next = w.living.filter((o) => o !== f && far(o) < INFUSE.chainR).sort((a, b) => far(a) - far(b))[0];
      if (!next) return;
      const v = dmg * INFUSE.chain * this.arm.elem;
      if (next.takeHit({ dmg: v, sx: f.x, sz: f.z, knock: 1, crush: 0 }) !== 'hit') return;
      w.fx.blaze.bolt(next.x, next.z, 4, el, 1.1);
      w.events.popup(String(Math.max(1, Math.round(v))), next.x, 2.1, next.z, 'dmg');
    }
  }
  /** 1人に1回当てる。攻撃も魔法もここを通る。盾で止められたら false */
  land(f: Foe, p: { x: number; z: number }, o: Blow): boolean {
    const { w, arm } = this,
      crit = !!o.sure || (!o.quiet && Math.random() < arm.crit),
      total =
        o.dmg *
        this.might *
        this.bite(f) *
        (crit ? arm.burst : 1) *
        (this.flowing ? GIFT.flow.atk : 1) *
        (f.hp / f.maxHp < GIFT.execute.at && this.gift('execute') ? GIFT.execute.mul : 1),
      before = f.hp,
      r = f.takeHit(this.infuse({ ...o, dmg: total, knock: o.knock * arm.knock, crush: o.crush * arm.stagger }));
    if (r === 'none') return false;
    const ix = lerp(o.sx, p.x, 0.75),
      iz = lerp(o.sz, p.z, 0.75),
      tall = f.isBoss ? 2.8 : 2.1,
      n = String(Math.max(1, Math.round(before - Math.max(0, f.hp)) || Math.round(total)));
    if (r === 'guard') {
      w.fx.spark(ix, 1.3, iz, 8, 0xffffff);
      audio.sfx('guard');
      w.events.popup(TEXT.guard, p.x, tall + 0.5, p.z, 'bad');
      w.events.popup(n, p.x, tall, p.z, 'dmg');
      return false;
    }
    f.model.flash(this.element.b, o.heavy ? 0.2 : 0.11);
    if (o.quiet) {
      w.events.popup(`+${n}`, p.x + 0.4, tall + 0.35, p.z, 'dmg');
      w.fx.blaze.sparks(p.x, 1.3, p.z, 8, this.element, 7);
      return true;
    }
    if (crit) {
      w.events.popup(TEXT.crit, p.x + 0.5, tall + 0.4, p.z, 'perfect');
      w.fx.blaze.sparks(p.x, 1.3, p.z, 10, this.element, 8);
      if (this.gift('thirst')) {
        this.heal(GIFT.thirst.hp);
        this.addGauge(GIFT.thirst.gauge);
      }
    }
    w.addCombo();
    const big = !!o.heavy || crit;
    w.events.popup(n, p.x + rand(-0.25, 0.25), tall, p.z, big ? 'dmg big' : 'dmg');
    w.impact(
      ix,
      1.25,
      iz,
      big,
      o.stop ?? (big ? FEEL.hitStopHeavy : FEEL.hitStopLight),
      big ? FEEL.shakeHeavy : FEEL.shakeLight,
    );
    if (o.word) w.events.popup(o.word, ix, 3.1, iz, 'word');
    if (f.hp <= 0) this.addGauge(f.gaugeOnKill * arm.gauge);
    this.afterglow(f, total);
    return true;
  }

  // --- 街や会社を歩く ---
  private stopRush(dt: number) {
    this.runT = 0;
    this.rush = Math.max(0, this.rush - dt * 6);
  }
  /** 深く倒して走り続けると、ダッシュになる */
  private dash(mag: number, off: number, dt: number) {
    if (mag < (this.rush > 0 ? DASH.keep : DASH.start) || off > DASH.turn) {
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
      this.dash(m.mag, angDiff(a, this.dir), dt);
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
    const g = this.model.group;
    g.position.set(this.x, this.y + (this.special?.y ?? 0), this.z);
    g.rotation.y = this.dir;
    this.hold(dt);
    this.model.glow.set(this.w.fight?.buffs.haste ? 0x104858 : 0);
    if (dt > 0) this.model.update(dt);
    this.streak(dt);
  }
  /** 主人公選びの見本。連続技を最後まで続けて見せる。終わったら true */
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
      const q = b && timeOf(b, this.style.quick),
        len = q ? q.lead + q.tail : 0.9;
      if (t >= end + len) {
        end += len;
        continue;
      }
      done = false;
      if (!m || !q) {
        this.blade = null;
        this.model.pose(this.style.stance, this.w.time, 14);
        break;
      }
      const at = end + q.lead;
      this.blade = b;
      this.model.pose(`swing:${ref}`, (t - at) * q.rate, 26);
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
