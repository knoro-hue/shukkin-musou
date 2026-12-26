import * as THREE from 'three';
import type { HeroId, OutfitId } from '../config/heroes';
import {
  CHARGE_MIN,
  HASTE,
  STYLES,
  THROW,
  WAVE,
  type Key,
  type MoveDef,
  type Style,
  type StyleId,
} from '../config/moves';
import { TEXT } from '../config/dialogue';
import { FEEL, PLAYER, VENDING_HEAL } from '../config/tuning';
import { WEAPONS, type GearId, type WeaponId } from '../config/weapons';
import { audio, vibrate } from '../audio/audio';
import { inShape } from '../combat/shapes';
import type { World } from '../combat/world';
import { angDiff, clamp, damp, dirTo, lerp, rand, turnTo } from '../core/math';
import type { Foe, Hit, HitResult } from '../enemy/foe';
import { ActionBuffer, type Action } from '../input/buffer';
import { ARTES } from '../config/artes';
import { GIFT, type GiftId, type NodeId } from '../config/arms';
import { lastHit, SPECIALS } from '../config/specials';
import { PLAIN, type Arm } from '../life/arms';
import { ELEMENT, INFUSE, type ElementDef } from '../config/elements';
import { Special } from './special';
import { Trail } from '../render/trail';
import { canopyGeometry, heroModel, weaponGeometry } from '../render/models';
import { outlineMaterial, toonMaterial } from '../render/materials';
import type { Pickup, Vending } from '../stage/stage';

/** 相手に当てる一撃 */
export interface Blow {
  dmg: number;
  sx: number;
  sz: number;
  knock: number;
  stagger: number;
  heavy: boolean;
  down: boolean;
  breaks: boolean;
  word?: string;
  stop?: number;
}
import { HIT } from '../render/motion';
/** 刃先までの長さ */
const TIP: Partial<Record<WeaponId, number>> = {
  umbrella: 1.08,
  rulers: 0.82,
  harisen: 1.05,
  hammer: 1.15,
  cards: 0.4,
  chair: 0.95,
  monitor: 0.8,
  keyboard: 0.7,
  cone: 0.85,
};
type State = 'free' | 'attack' | 'charge' | 'guard' | 'reload' | 'dodge' | 'hurt' | 'throw' | 'special' | 'down';
export type Context =
  | { kind: 'grab'; foe: Foe }
  | { kind: 'pickup'; item: Pickup }
  | { kind: 'vending'; item: Vending }
  | { kind: 'poster'; text: string };

/** 猫の応援による威力 */
const CHEER = 1.2;
export class Player {
  x = 0;
  z = 0;
  dir = Math.PI;
  radius = PLAYER.radius;
  hp = PLAYER.hp;
  gauge = 0;
  /** 成長で変わる最大体力と威力、鞄に入れてきた武器 */
  maxHp = PLAYER.hp;
  power = 1;
  /** 受けるダメージの倍率、「技」の待ち時間の倍率 */ taken = 1;
  cdMul = 1;
  /** 技に乗せる属性（色と効果） */ element: ElementDef = ELEMENT.fire;
  speed = 1;
  /** 自分の武器の育ち具合 */ mine: Arm = PLAIN;
  own: GearId = 'fists';
  hero: HeroId = 'taira';
  outfit: OutfitId = 'vest';
  model = heroModel('taira');
  readonly trails = [new Trail(), new Trail()];
  readonly buffer = new ActionBuffer();
  stick = { x: 0, y: 0, mag: 0 };
  weapon: {
    id: WeaponId;
    left: number;
    mesh: THREE.Group;
    off: THREE.Group | null;
    open: THREE.Group | null;
    own: boolean;
  } | null = null;
  state: State = 'free';
  t = 0;
  private vx = 0;
  private vz = 0;
  private invuln = 0;
  private lvx = 0;
  private lvz = 0;
  private lungeT = 0;
  private hitDone = false;
  /** 出している技、その名前、当てた回数、溜めの強さ、つながりの残り時間 */
  private moveId = '';
  private hitN = 0;
  private heavyK = 1;
  private comboT = 0;
  private chargeT = 0;
  private charging = false;
  private tapped = false;
  private countered = false;
  /** 技の残り時間、弾、納期モード、戦わずにいる時間 */
  private cds: Partial<Record<StyleId, number>> = {};
  ammo = STYLES.stapler.mag!.size;
  hasteT = 0;
  restT = 9;
  private grip = 0;
  private dodgeCd = 0;
  private sinceDodge = 9;
  perfectT = 0;
  private perfectAge = 9;
  rootT = 0;
  private held: Foe | null = null;
  private target: Foe | null = null;
  /** 敵がいないときに向かう先 */
  guide: { x: number; z: number } | null = null;
  private rings: THREE.Mesh[] = [];
  private targetRing: THREE.Mesh;

  constructor(private w: World) {
    w.scene.add(this.model.group, ...this.trails.map((q) => q.mesh));
    for (const [r0, r1, c] of [
      [0.92, 1.04, 0xffffff],
      [0.78, 0.92, 0xffb020],
    ] as const) {
      const m = new THREE.Mesh(
        new THREE.RingGeometry(r0, r1, 40).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.9, depthWrite: false }),
      );
      m.position.y = 0.06;
      m.visible = false;
      m.renderOrder = 3;
      w.scene.add(m);
      this.rings.push(m);
    }
    this.targetRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xfff040, transparent: true, opacity: 0.75, depthWrite: false }),
    );
    this.targetRing.position.y = 0.05;
    this.targetRing.visible = false;
    w.scene.add(this.targetRing);
  }

  get styleId(): StyleId {
    return this.weapon ? WEAPONS[this.weapon.id].style : 'fists';
  }
  get style(): Style {
    return STYLES[this.styleId];
  }
  /** いま振っている物の能力値。拾った物には育てた能力が乗らない */
  get arm(): Arm {
    return this.weapon && !this.weapon.own ? PLAIN : this.mine;
  }
  /** 猫の応援が続く残り秒数 */ cheerT = 0;
  /** 威力の倍率 */ get might() {
    return this.power * this.arm.atk * (this.cheerT > 0 ? CHEER : 1);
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
  private gift(g: GiftId) {
    return this.arm.gifts.includes(g);
  }
  private get flowing() {
    return this.w.combo >= GIFT.flow.combo && this.gift('flow');
  }
  /** 技ボタンの残り時間（0〜1） */
  get skillWait() {
    return clamp((this.cds[this.styleId] ?? 0) / this.style.skill.cd, 0, 1);
  }
  /** いまの連続技で次に出る技の名前 */
  nextName(k: 'l' | 'h'): string {
    const M = this.style.moves,
      n = this.linked(k) ?? this.style.start[k];
    return M[n].name;
  }
  private linked(k: 'l' | 'h'): string | undefined {
    if (this.state !== 'attack' && this.comboT <= 0) return undefined;
    const M = this.style.moves,
      to = M[this.moveId]?.[k],
      need = to && M[to]?.need;
    return need && !this.has(need) ? undefined : to;
  }
  private get move(): MoveDef {
    return this.style.moves[this.moveId];
  }
  /** 主人公と服装を替える */
  become(id: HeroId, outfit: OutfitId) {
    if (this.hero === id && this.outfit === outfit) return;
    const w = this.weapon;
    this.dropWeapon();
    this.model.dispose();
    this.hero = id;
    this.outfit = outfit;
    this.model = heroModel(id, outfit);
    this.w.scene.add(this.model.group);
    if (w) this.give(w.id, w.left, w.own);
    this.sync(0);
  }

  get isDown() {
    return this.state === 'down';
  }
  /** 回避中は敵をすり抜けて背後へ回れる */
  get passThrough() {
    return this.state === 'dodge' || this.state === 'throw' || this.state === 'special';
  }
  /** 握っている武器の id */ get armed(): WeaponId | null {
    return this.weapon?.id ?? null;
  }
  get busy() {
    return this.state !== 'free';
  }

  reset(x: number, z: number, hp: number, gauge: number) {
    this.x = x;
    this.z = z;
    this.dir = Math.PI;
    this.hp = hp;
    this.gauge = gauge;
    this.enter('free');
    this.vx = this.vz = this.invuln = this.rootT = this.perfectT = this.lungeT = 0;
    this.held = null;
    this.charging = false;
    this.cds = {};
    this.ammo = STYLES.stapler.mag!.size;
    this.hasteT = 0;
    this.cheerT = 0;
    this.restT = 9;
    this.comboT = 0;
    this.buffer.clear();
    this.special?.end();
    this.special = null;
    this.dropWeapon();
    this.sync(0);
  }
  private enter(s: State) {
    if (s !== 'special' && this.special) {
      this.special.end();
      this.special = null;
    }
    this.state = s;
    this.t = 0;
    this.lungeT = 0;
  }

  /** 強ボタンを押しているか。離すと溜めた分だけ強く打つ。cancel は撃たずにやめる */
  setCharging(on: boolean, cancel = false, held = 9) {
    this.charging = on;
    this.tapped = !on && held < PLAYER.tapSec;
    if (cancel && this.state === 'charge') this.enter('free');
  }
  act(a: Action) {
    this.buffer.push(a);
  }

  // --- 被弾 ---
  receive(
    dmg: number,
    sx: number,
    sz: number,
    o: { knock?: number; root?: number; gauge?: number; light?: boolean } = {},
  ): 'hit' | 'dodged' | 'ignored' {
    if (this.state === 'down' || this.state === 'special' || this.state === 'throw') return 'ignored';
    if (this.state === 'dodge' && this.t < PLAYER.dodgeInvuln) {
      this.perfect();
      return 'dodged';
    }
    if (this.state === 'guard') {
      this.dir = dirTo(this.x, this.z, sx, sz);
      this.w.events.popup(TEXT.parry, this.x, 2.5, this.z, 'perfect');
      audio.sfx('guard');
      vibrate(20);
      this.w.fx.slow(0.25, 0.28);
      this.w.fx.ring(this.x, this.z, 2.4, 0x9ad0ff, 0.4);
      this.addGauge(8);
      this.countered = true;
      this.invuln = 0.7;
      this.start(this.style.skill.move!, 's');
      return 'dodged';
    }
    if (this.invuln > 0) return 'ignored';
    if (this.w.practice) {
      this.model.flash(0xff8080);
      this.w.fx.addShake(0.15);
      this.invuln = 0.5;
      return 'hit';
    }
    dmg *= this.w.fierce * (this.state === 'attack' && this.gift('aegis') ? GIFT.aegis : 1);
    this.hp = Math.max(0, this.hp - dmg * PLAYER.damageTakenMul * this.taken);
    this.model.flash(0xff3030, 0.14);
    audio.sfx('hurt');
    vibrate(o.light ? 15 : 50);
    this.w.breakCombo();
    this.w.events.popup(`-${Math.round(dmg * this.taken)}`, this.x, 2.2, this.z, 'ouch');
    if (o.gauge) {
      this.gauge = Math.max(0, this.gauge - o.gauge);
      this.w.events.popup(TEXT.gaugeCut, this.x, 2.8, this.z, 'bad');
    }
    if (this.hp <= 0 && this.w.events.rescue()) {
      this.hp = 45;
      this.invuln = 1.6;
      this.model.flash(0x60ffb0, 0.3);
      return 'hit';
    }
    if (this.hp <= 0) {
      this.enter('down');
      this.charging = false;
      this.buffer.clear();
      this.dropWeapon();
      this.push(sx, sz, 7);
      this.w.events.playerDown();
      return 'hit';
    }
    if (o.light) return 'hit';
    this.w.fx.addShake(0.28);
    this.w.fx.hitStop(0.05);
    this.w.fx.spark(this.x, 1.2, this.z, 6, 0xff4030);
    this.charging = false;
    this.enter('hurt');
    this.invuln = PLAYER.hurtInvuln;
    this.push(sx, sz, o.knock ?? 5);
    if (o.root) {
      this.rootT = o.root;
      this.w.events.toast(TEXT.rootedTip, 1.2);
    }
    return 'hit';
  }
  private push(sx: number, sz: number, v: number) {
    const a = dirTo(sx, sz, this.x, this.z);
    this.vx = Math.sin(a) * v;
    this.vz = Math.cos(a) * v;
  }
  private perfect() {
    if (this.perfectAge < 0.5) return;
    this.perfectAge = 0;
    this.perfectT = PLAYER.perfectBuffTime;
    this.w.fx.slow(PLAYER.perfectSlowScale, PLAYER.perfectSlowMs / 1000);
    this.w.fx.ring(this.x, this.z, 3, 0x60f0ff, 0.5);
    this.w.events.popup(TEXT.perfect, this.x, 2.5, this.z, 'perfect');
    audio.sfx('perfect');
    vibrate(20);
    this.addGauge(6);
  }
  addGauge(v: number) {
    if (this.w.practice) return;
    this.gauge = Math.min(Math.max(this.gauge, this.gaugeTop), this.gauge + v);
  }
  heal(v: number) {
    this.hp = Math.min(this.maxHp, this.hp + v);
  }

  // --- 自動の狙い ---
  private nearestPart(f: Foe) {
    return f
      .hurtPoints()
      .reduce((a, b) =>
        Math.hypot(b.x - this.x, b.z - this.z) - b.r < Math.hypot(a.x - this.x, a.z - this.z) - a.r ? b : a,
      );
  }
  private findTarget(range: number): Foe | null {
    let best: Foe | null = null,
      bs = Infinity;
    const want = this.stick.mag > 0 ? Math.atan2(this.stick.x, this.stick.y) : this.dir;
    for (const f of this.w.living) {
      if (!f.solid) continue;
      const p = this.nearestPart(f),
        d = Math.hypot(p.x - this.x, p.z - this.z) - p.r;
      if (d > range) continue;
      const s = d - Math.cos(angDiff(dirTo(this.x, this.z, p.x, p.z), want)) * 1.1;
      if (s < bs) {
        bs = s;
        best = f;
      }
    }
    return best;
  }
  private aim(reach: number, over: number, step: number) {
    const f = (this.target = this.findTarget(this.style.range));
    this.lvx = this.lvz = 0;
    this.lungeT = over;
    if (f) {
      const p = this.nearestPart(f),
        d = Math.hypot(p.x - this.x, p.z - this.z);
      this.dir = dirTo(this.x, this.z, p.x, p.z);
      const go = (step < 0 ? step : clamp(d - p.r - reach * 0.55, 0, step)) / over;
      this.lvx = Math.sin(this.dir) * go;
      this.lvz = Math.cos(this.dir) * go;
    } else {
      if (this.stick.mag > 0) this.dir = Math.atan2(this.stick.x, this.stick.y);
      const q = this.w.events.bystander(this.x, this.z, this.dir);
      if (q) this.dir = dirTo(this.x, this.z, q.x, q.z);
      const v = step < 0 ? step / over : step === 0 ? 0 : Math.min(step / over, step > 3 ? step / over : q ? 4.5 : 3);
      this.lvx = Math.sin(this.dir) * v;
      this.lvz = Math.cos(this.dir) * v;
    }
  }

  // --- 技の開始 ---
  private tryAction() {
    const a = this.buffer.peek();
    if (!a) return;
    const s = this.state,
      m = s === 'attack' ? this.move : null,
      ready = s === 'free' || s === 'reload',
      cut = !!m && this.t >= m.cancelAt;
    if (a.type === 'dodge') {
      if (this.rootT > 0) {
        this.buffer.take();
        this.struggle();
        return;
      }
      // 回避は攻撃の途中でも出せる。跳んでいる間だけは着地を待つ
      if (!(ready || s === 'charge' || s === 'guard' || (m && !(m.hop && this.t < m.hitAt))) || this.dodgeCd > 0)
        return;
      this.buffer.take();
      this.startDodge(a.dx, a.dy);
      return;
    }
    if (this.rootT > 0) {
      if (ready) {
        this.buffer.take();
        this.struggle();
      }
      return;
    }
    if (a.type === 'light' || a.type === 'heavy') {
      const k = a.type === 'light' ? 'l' : 'h',
        link = m || this.comboT > 0 ? this.linked(k) : undefined;
      if (m && !(cut && link)) return;
      if (!m && !ready) return;
      this.buffer.take();
      this.ready();
      if (link && this.style.moves[link]) {
        this.start(link, k, 1, false);
        return;
      }
      if (k === 'l') {
        this.start(this.sinceDodge < 0.4 ? this.style.start.d : this.style.start.l, this.sinceDodge < 0.4 ? 'd' : 'l');
        return;
      }
      this.enter('charge');
      this.chargeT = 0;
      return;
    }
    if (!(ready || cut || s === 'charge')) return;
    this.buffer.take();
    if (a.type === 'skill') this.startSkill();
    else if (a.type === 'special') this.startSpecial();
    else this.interact();
  }
  /** 戦う前に鞄の武器を出す */
  private ready() {
    this.restT = 0;
    this.draw();
  }
  /** 足止め中の連打 */
  private struggle() {
    this.rootT = Math.max(0, this.rootT - 0.22);
    this.model.flash(0xffffff, 0.05);
    audio.sfx('push');
  }

  /** 技を出す。k は押したボタン */
  private start(id: string, k: Key, power = 1, first = true) {
    const M = this.style.moves,
      m = M[id];
    this.restT = 0;
    if (m.ammo && this.ammo <= 0) {
      this.reload();
      return;
    }
    this.moveId = id;
    this.enter('attack');
    this.hitN = 0;
    this.heavyK = power;
    this.comboT = 0;
    this.aim(
      m.reach + (this.weapon ? WEAPONS[this.weapon.id].reachAdd : 0) + (m.reach > 0 ? this.arm.reach : 0),
      m.step && m.step < 0 ? 0.22 : m.hitAt,
      m.step ?? PLAYER.lungeMax,
    );
    if (!m.shot) audio.sfx(m.breaks ? 'swingHeavy' : 'swing');
    this.w.events.move(m.name, k, first);
    this.w.events.tutorial('light');
    if (k === 'h' && !first) this.w.events.tutorial('chain');
  }
  private reload() {
    if (!this.style.mag || this.state === 'reload') return;
    this.enter('reload');
    this.comboT = 0;
    audio.sfx('reload');
  }
  private startSkill() {
    this.ready();
    const id = this.styleId,
      k = this.style.skill;
    if ((this.cds[id] ?? 0) > 0) return;
    this.cds[id] = this.w.practice ? 1 : (k.cd * this.cdMul) / this.arm.skill;
    this.w.events.tutorial('skill');
    if (k.kind === 'move') {
      this.start(k.move!, 's');
      return;
    }
    this.w.events.move(k.name, 's', true);
    this.comboT = 0;
    if (k.kind === 'guard') {
      this.enter('guard');
      audio.sfx('dodge');
      const f = this.findTarget(this.style.range);
      if (f) this.dir = dirTo(this.x, this.z, f.x, f.z);
      return;
    }
    if (k.kind === 'haste') this.hasteT = k.time!;
    else this.w.mine.orbitT = k.time!;
    this.enter('free');
    audio.sfx('perfect');
    this.w.fx.ring(this.x, this.z, 2.6, k.kind === 'haste' ? 0xff9a40 : 0xffffff, 0.5);
    this.w.events.popup(k.name, this.x, 2.6, this.z, 'word');
  }
  private startDodge(dx: number, dy: number) {
    const a = dx || dy ? Math.atan2(dx, dy) : this.dir + Math.PI,
      v = PLAYER.dodgeDist / PLAYER.dodgeTime;
    this.enter('dodge');
    this.dodgeCd = PLAYER.dodgeTime + PLAYER.dodgeCooldown;
    this.dir = a;
    this.lvx = Math.sin(a) * v;
    this.lvz = Math.cos(a) * v;
    this.comboT = 0;
    audio.sfx('dodge');
    this.w.fx.debris(this.x, this.z, 0.2, 3, 0xe0d8d0);
    this.sinceDodge = 0;
    this.opened = false;
    this.restT = 0;
    if (
      this.w.threats.some(
        (t) =>
          t.owner &&
          t.total - t.t <= PLAYER.perfectWindow &&
          t.total - t.t > -0.02 &&
          inShape(t.shape, this.x, this.z, 0.25),
      )
    )
      this.perfect();
    this.w.events.tutorial('dodge');
  }

  private startSpecial() {
    if (this.gauge < PLAYER.gaugeMax || !this.w.living.length || this.w.practice) return;
    this.ready();
    const arte = this.arteReady;
    this.gauge -= PLAYER.gaugeMax * (arte ? 2 : 1);
    this.target = this.findTarget(99) ?? this.w.living[0];
    const f = this.target;
    this.dir = dirTo(this.x, this.z, f.x, f.z);
    this.enter('special');
    this.rootT = 0;
    const cat = this.w.cat;
    this.special = new Special(this, this.w, arte ? ARTES[this.own] : SPECIALS[this.styleId][this.pick()], f);
    if (arte) cat.join(this.special.d.cat ?? 'ride', f, lastHit(this.special.d), this.special.d.time);
    this.w.events.arte(this.special.d.name, this.special.d.line, this.special.el);
    audio.sfx('special');
    vibrate([20, 30, 60]);
  }

  /** つかむボタンが今できること */
  context(): Context | null {
    if (this.isDown || this.state === 'throw' || this.state === 'special') return null;
    let best: Context | null = null,
      bd = Infinity;
    for (const f of this.w.living) {
      const d = Math.hypot(f.x - this.x, f.z - this.z) - f.radius;
      if (f.grabbable && d < PLAYER.grabRange - 0.42 && d < bd) {
        bd = d;
        best = { kind: 'grab', foe: f };
      }
    }
    if (best) return best;
    if (!this.weapon || this.weapon.own)
      for (const p of this.w.stage.pickups) {
        const d = Math.hypot(p.x - this.x, p.z - this.z);
        if (d < 1.5 && d < bd) {
          bd = d;
          best = { kind: 'pickup', item: p };
        }
      }
    if (best) return best;
    for (const v of this.w.stage.vendings)
      if (!v.used && Math.hypot(v.x - this.x, v.z - this.z) < PLAYER.interactRange) return { kind: 'vending', item: v };
    if (!this.w.living.length)
      for (const p of this.w.stage.def.posters)
        if (Math.hypot(p.x * this.w.stage.def.half - this.x, p.z - this.z) < PLAYER.interactRange)
          return { kind: 'poster', text: p.text.replace('\n', '') };
    return null;
  }
  private interact() {
    const c = this.context();
    if (!c) return;
    if (c.kind === 'grab') {
      this.held = c.foe;
      c.foe.setState('held');
      this.enter('throw');
      this.hitDone = false;
      this.invuln = THROW.invuln;
      this.dir = dirTo(this.x, this.z, c.foe.x, c.foe.z);
      audio.sfx('pickup');
    } else if (c.kind === 'pickup') {
      this.give(c.item.id, c.item.durability);
      this.w.stage.removePickup(c.item);
      audio.sfx('pickup');
      this.w.events.popup(WEAPONS[c.item.id].name, this.x, 2.4, this.z, 'item');
    } else if (c.kind === 'vending') {
      c.item.used = true;
      this.heal(VENDING_HEAL);
      audio.sfx('heal');
      this.w.events.toast(TEXT.heal, 1.6);
      this.w.fx.ring(this.x, this.z, 2, 0x60ff90, 0.6);
      this.w.fx.spark(this.x, 1, this.z, 10, 0x60ff90);
    } else {
      this.w.events.toast(`貼り紙「${c.text}」`, 2.2);
      audio.sfx('paper');
    }
  }
  /** 鞄の武器を構える・しまう */
  draw() {
    this.restT = 0;
    if (!this.weapon && this.own !== 'fists') {
      this.give(this.own, 0, true);
      audio.sfx('pickup');
    }
  }
  stow() {
    if (this.weapon?.own && this.restT > PLAYER.stowAfter && this.state === 'free') this.dropWeapon();
  }
  give(id: WeaponId, left: number, own = false) {
    this.dropWeapon();
    const kind = own ? this.mine.kind : 0,
      g = weaponGeometry(id, kind, own ? this.mine.tier : 0),
      hang = (bone: string) => {
        const m = new THREE.Group();
        m.add(new THREE.Mesh(g, toonMaterial()), new THREE.Mesh(g, outlineMaterial(0.012)));
        this.model.bone[bone].add(m);
        return m;
      };
    const mesh = hang('handR'),
      off = id === 'rulers' ? hang('handL') : null;
    let open: THREE.Group | null = null;
    if (id === 'umbrella') {
      const c = canopyGeometry(kind);
      open = new THREE.Group();
      open.add(new THREE.Mesh(c, toonMaterial(THREE.DoubleSide)), new THREE.Mesh(c, outlineMaterial(0.012)));
      open.visible = false;
      mesh.add(open);
    }
    this.weapon = { id, left, mesh, off, open, own };
    this.grip = 0;
    this.hold();
  }
  /** 握り方。突きでは腕の延長へ、ふだんは親指の側へ向ける */
  private hold() {
    const w = this.weapon;
    if (!w) return;
    const flat = w.id === 'keyboard',
      tilt = w.id === 'stapler' ? Math.PI + 0.23 : flat ? 0 : lerp(Math.PI / 2 + 0.12, Math.PI - 0.06, this.grip);
    for (const m of [w.mesh, w.off])
      if (m) {
        m.position.set(0.01, flat ? -0.4 : -0.075, w.id === 'stapler' ? 0.03 : 0.02);
        m.rotation.set(tilt, 0, flat ? Math.PI / 2 : 0);
      }
    if (w.open)
      w.open.visible =
        this.state === 'guard' || (this.countered && this.state === 'attack' && this.moveId === this.style.skill.move);
  }
  /** 武器の軌跡。近接の技を振っている間だけ出す */
  private streak(dt: number) {
    const m = this.state === 'attack' ? this.move : null,
      on =
        !!m &&
        m.reach > 0 &&
        this.styleId !== 'stapler' &&
        this.t > m.hitAt * 0.35 &&
        this.t < m.hitAt + ((m.hits ?? 1) - 1) * (m.gap ?? 0.1) + 0.12,
      id = this.weapon?.id ?? 'fists',
      L = TIP[id] ?? 0.8,
      c = m?.breaks ? this.element.a : this.element.b;
    if (on) this.model.group.updateMatrixWorld(true);
    const one =
      this.weapon?.mesh ??
      this.model.bone[/^(jab)$/.test(m?.clip[0] ?? '') ? 'handL' : m?.clip[0] === 'kick' ? 'footR' : 'handR'];
    this.trails[0].update(dt, on ? one : null, id === 'fists' ? -0.16 : L * 0.3, id === 'fists' ? 0.1 : L, c);
    this.trails[1].update(dt, on ? (this.weapon?.off ?? null) : null, L * 0.3, L, c);
  }
  private scrap(g: THREE.Object3D) {
    g.removeFromParent();
    g.traverse((c) => {
      const m = c as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    });
  }
  dropWeapon() {
    const w = this.weapon;
    if (!w) return;
    this.weapon = null;
    this.moveId = '';
    this.comboT = 0;
    if (this.state === 'attack' || this.state === 'charge' || this.state === 'guard' || this.state === 'reload')
      this.enter('free');
    this.scrap(w.mesh);
    if (w.off) this.scrap(w.off);
  }
  /** 拾った物は使うほど傷み、壊れると弁償になる */
  private wearWeapon() {
    const wp = this.weapon;
    if (!wp || wp.own) return;
    if (--wp.left > 0) return;
    const id = wp.id;
    this.dropWeapon();
    this.broke(id, this.x + Math.sin(this.dir), this.z + Math.cos(this.dir));
    this.draw();
  }
  private broke(id: WeaponId, x: number, z: number) {
    const d = WEAPONS[id];
    audio.sfx('break');
    this.w.fx.debris(x, z, 1.4, 12, 0x90a0b0);
    this.w.addCost(d.cost, x, 2.2, z);
    this.w.events.popup(`${d.name}${TEXT.broken}`, x, 2.6, z, 'bad');
  }
  private flying: WeaponId | null = null;
  /** 投げた備品がぶつかった */
  smashed(x: number, z: number) {
    if (this.flying) this.broke(this.flying, x, z);
    this.flying = null;
  }

  private attackPose(m: MoveDef) {
    const n = m.hits ?? 1,
      gap = m.gap ?? 0.1;
    let t = this.t < m.hitAt ? (this.t / m.hitAt) * HIT : HIT + this.t - m.hitAt;
    // 連続技は、1発ごとに少し引いてから打ち直す
    if (n > 1 && this.t >= m.hitAt) {
      const over = this.t - m.hitAt,
        end = gap * (n - 1);
      t =
        over < end
          ? m.kick
            ? HIT + (over % gap)
            : HIT - (m.spin ? 0 : Math.sin(((over / gap) % 1) * Math.PI) * 0.17)
          : HIT + over - end;
    }
    this.model.pose(`${this.styleId}.${this.moveId}`, t, 38);
  }

  /** 振った軌道に、属性の色の光を走らせる */
  private arc(m: MoveDef, reach: number) {
    const B = this.w.fx.blaze,
      el = this.element,
      big = !!m.breaks,
      i = this.hitN,
      y = 1.05 + (m.hop ? 0.2 : 0),
      sx = this.x + Math.sin(this.dir) * 0.15,
      sz = this.z + Math.cos(this.dir) * 0.15;
    if (m.thrust) {
      const n = 5;
      for (let k = 0; k < n; k++) {
        const q = 0.6 + (k / n) * reach * 0.7;
        B.puff(
          this.x + Math.sin(this.dir) * q,
          1.2 + rand(-0.18, 0.18),
          this.z + Math.cos(this.dir) * q,
          [Math.sin(this.dir) * 15, rand(-1, 1), Math.cos(this.dir) * 15],
          0.2,
          0.09,
          k % 2 ? el.a : el.b,
          3,
        );
      }
      if (big)
        B.dome(
          this.x + Math.sin(this.dir) * reach * 0.8,
          1.2,
          this.z + Math.cos(this.dir) * reach * 0.8,
          0.9,
          el,
          0.22,
        );
      return;
    }
    // 縦の技は縦に、連続技は1発ごとに向きを変える
    const down = /^(heavy|chop)$/.test(m.clip[0]) || !!m.hop,
      tilt = m.half >= Math.PI ? rand(-0.15, 0.15) : down ? 1.25 : m.flip ? 0.45 : i % 2 ? -0.5 : 0.4;
    B.slash(
      sx,
      y,
      sz,
      this.dir,
      reach * (big ? 1.12 : 0.95),
      Math.max(1.1, m.half * (big ? 1 : 0.85)),
      tilt,
      el,
      big ? 0.34 : 0.22,
      big ? 0.42 : 0.62,
    );
    if (big) {
      B.slash(sx, y, sz, this.dir, reach * 0.8, Math.max(1, m.half * 0.8), tilt + 0.12, el, 0.26, 0.5);
      B.smoke(sx + Math.sin(this.dir) * reach * 0.6, 0.8, sz + Math.cos(this.dir) * reach * 0.6, 3, el, 0.5, 0.7);
    }
  }
  private ghostT = 0;
  /** 回避・突進・納期モードの間は残像を引く */
  private afterimage(dt: number) {
    if (dt <= 0 || (this.ghostT -= dt) > 0) return;
    const rush =
      this.state === 'dodge' ||
      (this.state === 'attack' && this.lungeT > 0 && !!this.move?.breaks) ||
      (this.hasteT > 0 && this.vx * this.vx + this.vz * this.vz > 4) ||
      (this.hasteT > 0 && this.state === 'attack');
    if (!rush) return;
    this.ghostT = 0.055;
    this.w.fx.blaze.ghost(this.model, this.element, 0.26);
  }

  // --- 攻撃判定 ---
  private strike(m: MoveDef) {
    const last = this.hitN >= (m.hits ?? 1),
      wp = this.weapon ? WEAPONS[this.weapon.id] : null,
      mul = (wp?.dmgMul ?? 1) * this.heavyK,
      arm = this.arm;
    if (m.shot) {
      const load = this.style.mag && m.ammo ? Math.max(1, Math.round(m.ammo / (m.hits ?? 1))) : 0;
      if (load) {
        if (this.ammo <= 0) return;
        this.ammo = Math.max(0, this.ammo - load);
      }
      if (this.target?.alive && m.half < Math.PI && !m.spin) {
        const p = this.nearestPart(this.target);
        this.dir = dirTo(this.x, this.z, p.x, p.z);
      }
      let thing: THREE.Object3D | undefined;
      if (m.shot.kind === 'thing' && this.weapon) {
        this.flying = this.weapon.id;
        const g = weaponGeometry(this.weapon.id);
        thing = new THREE.Mesh(g, toonMaterial());
      }
      const twin = !m.breaks && !thing && this.gift('split'),
        q = twin ? { ...m, shot: { ...m.shot, n: m.shot.n + 1, spread: Math.max(0.1, m.shot.spread) } } : m;
      this.w.mine.fire(
        q,
        this.x,
        this.z,
        this.dir + (m.spin ? (this.hitN - 1) * 0.35 : 0),
        m.dmg * mul * (twin ? GIFT.split : 1),
        thing,
        1 + arm.reach,
      );
      audio.sfx(
        m.shot.kind === 'staple' || m.shot.kind === 'nail'
          ? 'shoot'
          : m.shot.kind === 'gust'
            ? 'dodge'
            : m.shot.kind === 'thing'
              ? 'throw'
              : 'paper',
      );
      if (this.style.mag) {
        this.w.fx.spark(
          this.x + Math.sin(this.dir) * 0.9,
          1.35,
          this.z + Math.cos(this.dir) * 0.9,
          m.breaks ? 6 : 2,
          0xfff0a0,
        );
        if (m.breaks) this.w.fx.addShake(0.12);
      }
      if (thing) {
        this.dropWeapon();
        this.draw();
        return;
      }
    }
    if (last) this.finale(m, mul);
    if (m.reach <= 0) return;
    const reach = m.reach + (wp?.reachAdd ?? 0) + arm.reach;
    this.arc(m, reach);
    let any = false;
    this.w.events.provoke(this.x, this.z, this.dir, reach);
    for (const f of this.w.living) {
      if (!f.solid) continue;
      const p = f.hurtPoints().find((q) => {
        const d = Math.hypot(q.x - this.x, q.z - this.z);
        return d - q.r <= reach && (d < q.r + 0.55 || angDiff(dirTo(this.x, this.z, q.x, q.z), this.dir) <= m.half);
      });
      if (!p) continue;
      // 連続技の途中では飛ばさず、最後の一撃で吹き飛ばす
      if (
        this.land(f, p, {
          dmg: m.dmg * mul,
          sx: this.x,
          sz: this.z,
          knock: last ? m.knock : 0.6,
          stagger: last ? m.stagger : 0.35,
          heavy: !!m.breaks && last,
          down: !!m.down && last,
          breaks: !!m.breaks,
          word: last ? m.word : undefined,
          stop: m.hits ? (last ? undefined : 0.018) : undefined,
        })
      )
        any = true;
    }
    this.w.hitProps(
      this.x + Math.sin(this.dir) * reach * 0.6,
      this.z + Math.cos(this.dir) * reach * 0.6,
      reach * 0.55,
      m.dmg * mul,
    );
    if (last && m.ring) {
      const f = m.half >= Math.PI ? 0 : 1;
      this.w.fx.blaze.slam(this.x + Math.sin(this.dir) * f, this.z + Math.cos(this.dir) * f, m.ring, this.element);
      this.w.fx.punch(0.5);
      this.w.fx.addShake(0.22);
      this.w.fx.debris(this.x + Math.sin(this.dir) * f, this.z + Math.cos(this.dir) * f, 0.4, 8, 0xd8ccb8);
      audio.sfx('heavy');
    }
    if (any && last) this.wearWeapon();
  }
  private waveT = 0;
  /** 派生能力のうち、技の締めに出るもの */
  private finale(m: MoveDef, mul: number) {
    const w = this.w;
    if (m.breaks && !m.shot && this.gift('wave') && w.time - this.waveT > 0.35) {
      this.waveT = w.time;
      w.mine.fire(WAVE, this.x, this.z, this.dir, m.dmg * mul * (m.hits ?? 1) * GIFT.wave);
      audio.sfx('dodge');
    }
    if (this.moveId === this.style.skill.move && this.gift('after')) {
      const x = this.x + Math.sin(this.dir) * 1.2,
        z = this.z + Math.cos(this.dir) * 1.2;
      w.fx.blaze.boom(x, z, GIFT.after.r, this.element);
      w.fx.punch(0.6);
      audio.sfx('heavy');
      for (const f of w.living)
        if (f.solid && Math.hypot(f.x - x, f.z - z) < GIFT.after.r + f.radius)
          this.land(f, f, {
            dmg: Math.max(16, m.dmg * mul * (m.hits ?? 1)) * GIFT.after.rate,
            sx: x,
            sz: z,
            knock: 7,
            stagger: 0.7,
            heavy: true,
            down: true,
            breaks: true,
          });
    }
  }
  /** 属性と弱点による威力の倍率 */
  bite(f: Foe) {
    return (f.weak === this.element.kind ? INFUSE.weak : 1) * (this.element.kind === 'earth' ? INFUSE.power : 1);
  }
  /** 属性の性質を一撃に乗せる */
  infuse<T extends Hit>(h: T): T {
    const k = this.element.kind;
    if (k === 'wind') return { ...h, knock: h.knock * INFUSE.knock };
    return k === 'earth' ? { ...h, stagger: h.stagger * INFUSE.stagger, rattle: true } : h;
  }
  /** 回避直後の会心を、もう使ったか */ private opened = false;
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
      if (next.takeHit({ dmg: v, sx: f.x, sz: f.z, knock: 1, stagger: 0.25 }) !== 'hit') return;
      w.fx.blaze.bolt(next.x, next.z, 4, el, 1.1);
      w.events.popup(String(Math.max(1, Math.round(v))), next.x, 2.1, next.z, 'dmg');
    }
  }
  /** 1人に1回当てる。近接も飛び道具もここを通る。盾で止められたら false */
  land(f: Foe, p: { x: number; z: number }, o: Blow): boolean {
    const buff = this.perfectT > 0 ? PLAYER.perfectBuffMul : 1,
      arm = this.arm,
      sure = this.sinceDodge < GIFT.opener && !this.opened && this.gift('opener'),
      crit = sure || Math.random() < arm.crit,
      total =
        o.dmg *
        buff *
        this.might *
        this.bite(f) *
        (crit ? arm.burst : 1) *
        (this.flowing ? GIFT.flow.atk : 1) *
        (f.hp / f.maxHp < GIFT.execute.at && this.gift('execute') ? GIFT.execute.mul : 1),
      before = f.hp,
      r: HitResult = f.takeHit(
        this.infuse({ ...o, dmg: total, knock: o.knock * arm.knock, stagger: o.stagger * arm.stagger }),
      );
    if (r === 'none') return false;
    if (r === 'hit') f.model.flash(this.element.b, o.heavy ? 0.2 : 0.11);
    this.restT = 0;
    const ix = lerp(o.sx, p.x, 0.75),
      iz = lerp(o.sz, p.z, 0.75);
    if (r === 'guard') {
      this.w.fx.spark(ix, 1.3, iz, 8, 0xffffff);
      audio.sfx('guard');
      this.w.fx.hitStop(0.04);
      this.w.events.popup(TEXT.guard, p.x, 2.9, p.z, 'bad');
      return false;
    }
    const big = o.heavy || buff > 1 || crit;
    if (sure) this.opened = true;
    if (crit) {
      this.w.events.popup(TEXT.crit, p.x + 0.5, f.isBoss ? 3.2 : 2.5, p.z, 'perfect');
      this.w.fx.blaze.sparks(p.x, 1.3, p.z, 10, this.element, 8);
      if (this.gift('thirst')) {
        this.heal(GIFT.thirst.hp);
        this.addGauge(GIFT.thirst.gauge);
      }
    }
    this.w.addCombo();
    if (buff > 1) this.perfectT = 0;
    this.w.events.popup(
      String(Math.max(1, Math.round(before - Math.max(0, f.hp)) || Math.round(total))),
      p.x,
      f.isBoss ? 2.8 : 2.1,
      p.z,
      big ? 'dmg big' : 'dmg',
    );
    this.w.impact(
      ix,
      1.25,
      iz,
      big,
      o.stop ?? (big ? FEEL.hitStopHeavy : FEEL.hitStopLight),
      big ? FEEL.shakeHeavy : FEEL.shakeLight,
    );
    if (o.word) this.w.events.popup(o.word, ix, 3.1, iz, 'word');
    this.addGauge(
      // 威力が上がっても、たまる速さは変えない。速さは「やる気」の値で伸びる
      ((total / this.might) * 0.4 + (f.hp <= 0 ? f.gaugeOnKill : 0)) *
        arm.gauge *
        (this.element.kind === 'wind' ? INFUSE.gauge : 1),
    );
    this.afterglow(f, total);
    return true;
  }

  private updateThrow() {
    const f = this.held;
    if (!f) {
      this.enter('free');
      return;
    }
    const k = this.t / THROW.time;
    if (!this.hitDone) {
      this.model.pose(k < 0.3 ? 'grab' : 'lift', this.t, 24);
      const up = clamp(k / 0.4, 0, 1);
      f.x = this.x + Math.sin(this.dir) * (0.8 - up * 0.6);
      f.z = this.z + Math.cos(this.dir) * (0.8 - up * 0.6);
      f.y = up * 0.35;
      f.model.pose('held', this.t, 18);
      if (k > 0.55) {
        // 他の敵がいればそちらへ投げる
        const other = this.w.living
          .filter((o) => o !== f)
          .sort((a, b) => Math.hypot(a.x - this.x, a.z - this.z) - Math.hypot(b.x - this.x, b.z - this.z))[0];
        const want =
          this.stick.mag > 0
            ? Math.atan2(this.stick.x, this.stick.y)
            : other
              ? dirTo(this.x, this.z, other.x, other.z)
              : this.dir;
        this.dir = want;
        this.hitDone = true;
        f.x = this.x + Math.sin(want) * 0.5;
        f.z = this.z + Math.cos(want) * 0.5;
        this.w.stage.move(f, f.radius);
        f.state = f.isBoss ? 'stun' : 'active';
        f.stateT = 0.5;
        f.takeHit({
          dmg: THROW.dmg * this.might,
          sx: this.x,
          sz: this.z,
          knock: 16,
          stagger: 1,
          down: true,
          heavy: true,
          breaks: true,
        });
        f.thrownT = 0.4;
        this.w.addCombo();
        this.addGauge(10);
        audio.sfx('throw');
        this.w.impact(f.x, 1.2, f.z, true, 0.06, 0.3);
        this.w.events.popup(THROW.name, this.x, 2.6, this.z, 'word');
        this.thrown = f;
        this.splashed.clear();
        this.held = null;
        this.enter('throw');
        this.t = THROW.time * 0.6;
        this.hitDone = true;
        this.afterThrow = true;
      }
    }
  }
  private afterThrow = false;
  private thrown: Foe | null = null;
  private splashed = new Set<Foe>();
  /** 投げた敵がぶつかった相手にもダメージ */
  private updateThrown() {
    const f = this.thrown;
    if (!f) return;
    if (f.thrownT <= 0) {
      this.thrown = null;
      this.w.hitProps(f.x, f.z, 1, 30);
      return;
    }
    for (const o of this.w.living)
      if (o !== f && !this.splashed.has(o) && Math.hypot(o.x - f.x, o.z - f.z) < THROW.splashR * 0.5 + o.radius) {
        this.splashed.add(o);
        if (
          o.takeHit({ dmg: THROW.splash * this.might, sx: f.x, sz: f.z, knock: 7, stagger: 0.7, down: true }) === 'hit'
        ) {
          this.w.addCombo();
          this.w.impact(o.x, 1.2, o.z, false, 0.05, 0.2);
        }
      }
  }

  /** 進行中の必殺技 */ special: Special | null = null;
  private lastSpecial: Partial<Record<StyleId, number>> = {};
  /** 場面が切り替わるときは、演出を残さずやめる */
  stopSpecial() {
    if (this.special) this.enter('free');
  }
  /** 次に出る必殺技。武器ごとに2つを交互に使う */
  private pick() {
    const id = this.styleId;
    return (this.lastSpecial[id] =
      this.lastSpecial[id] === undefined ? Math.floor(Math.random() * 2) : 1 - this.lastSpecial[id]!);
  }

  update(dt: number) {
    if (dt <= 0) {
      return;
    }
    const fast =
      this.state === 'attack'
        ? (this.hasteT > 0 ? HASTE : 1) * this.arm.speed * (this.flowing ? GIFT.flow.speed : 1)
        : 1;
    this.t += dt * fast;
    this.buffer.tick(dt);
    this.sinceDodge += dt;
    this.restT += this.w.living.length ? -this.restT : dt;
    this.hasteT = Math.max(0, this.hasteT - dt);
    this.cheerT = Math.max(0, this.cheerT - dt);
    for (const k in this.cds) this.cds[k as StyleId] = Math.max(0, this.cds[k as StyleId]! - dt);
    this.grip = damp(this.grip, this.state === 'attack' && this.move?.thrust ? 1 : 0, 26, dt);
    this.invuln = Math.max(0, this.invuln - dt);
    this.perfectT = Math.max(0, this.perfectT - dt);
    this.perfectAge += dt;
    this.rootT = Math.max(0, this.rootT - dt);
    this.comboT = Math.max(0, this.comboT - dt);
    this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.updateThrown();
    this.tryAction();

    let wx = 0,
      wz = 0;
    switch (this.state) {
      case 'free': {
        if (this.rootT > 0) {
          this.model.pose('dizzy', this.w.time * 2, 10);
          break;
        }
        const m = this.stick;
        if (m.mag > 0) {
          let a = Math.atan2(m.x, m.y);
          if (this.guide && !this.w.living.length) {
            const g = dirTo(this.x, this.z, this.guide.x, this.guide.z);
            if (angDiff(a, g) < PLAYER.assistAngle) a = turnTo(a, g, angDiff(a, g) * PLAYER.assistStrength);
          }
          wx = Math.sin(a) * PLAYER.speed * this.speed * m.mag;
          wz = Math.cos(a) * PLAYER.speed * this.speed * m.mag;
          this.dir = turnTo(this.dir, a, 14 * dt);
          this.model.pose('run', 0, 16);
        } else {
          this.model.pose(
            this.w.living.length || this.restT < PLAYER.stowAfter ? this.style.stance : 'stand',
            this.w.time,
            12,
          );
          if (
            this.style.mag &&
            (this.ammo <= 0 || (this.ammo < this.style.mag.size && !this.w.living.length && this.restT > 0.9))
          )
            this.reload();
        }
        break;
      }
      case 'charge': {
        const was = this.chargeT;
        this.chargeT += dt;
        if (was < PLAYER.tapSec && this.chargeT >= PLAYER.tapSec) audio.sfx('charge');
        if (!this.charging) {
          const k = clamp((this.chargeT - PLAYER.tapSec) / PLAYER.chargeFull, 0, 1);
          if (this.tapped || this.chargeT < PLAYER.tapSec) this.start(this.style.start.h, 'h');
          else this.start(this.style.start.c, 'c', lerp(CHARGE_MIN, 1, k));
          break;
        }
        this.model.pose(
          this.style.stance === 'gun'
            ? 'gun'
            : this.styleId === 'cards'
              ? 'chargeCard'
              : this.styleId === 'umbrella'
                ? 'chargeRush'
                : 'charge',
          this.chargeT,
          18,
        );
        const f = this.findTarget(this.style.range + 2);
        if (f) {
          const p = this.nearestPart(f);
          this.dir = turnTo(this.dir, dirTo(this.x, this.z, p.x, p.z), 10 * dt);
        }
        break;
      }
      case 'attack': {
        const m = this.move,
          n = m.hits ?? 1,
          gap = m.gap ?? 0.1;
        this.attackPose(m);
        const id = this.moveId;
        while (this.state === 'attack' && this.moveId === id && this.hitN < n && this.t >= m.hitAt + this.hitN * gap) {
          this.hitN++;
          this.strike(m);
        }
        if (this.state !== 'attack') break;
        if (this.t >= m.total) {
          this.countered = false;
          if (this.style.mag && this.ammo <= 0 && m.ammo) {
            this.reload();
            break;
          }
          this.enter('free');
          this.comboT = PLAYER.chainKeep;
        }
        break;
      }
      case 'guard':
        this.model.pose('parry', this.t, 30);
        if (this.t >= (this.style.skill.time ?? 0.6)) this.enter('free');
        break;
      case 'reload': {
        this.model.pose('reload', this.t, 14);
        const g = this.style.mag;
        if (!g || this.t >= g.reload) {
          if (g) this.ammo = g.size;
          this.enter('free');
          this.w.events.popup(TEXT.reloaded, this.x, 2.4, this.z, 'item');
        }
        break;
      }
      case 'dodge': {
        this.model.pose('dodge', clamp(this.t / PLAYER.dodgeTime, 0, 1), 40);
        const k = 1.35 - (this.t / PLAYER.dodgeTime) * 0.7;
        wx = this.lvx * k;
        wz = this.lvz * k;
        if (this.t >= PLAYER.dodgeTime) {
          this.enter('free');
        }
        break;
      }
      case 'hurt':
        this.model.pose('hurt', this.t, 34);
        if (this.t > 0.34) this.enter('free');
        break;
      case 'throw':
        if (this.afterThrow) {
          this.model.pose('throw', 0.343 + (this.t - THROW.time * 0.6), 26);
          if (this.t > THROW.time) {
            this.afterThrow = false;
            this.enter('free');
          }
        } else this.updateThrow();
        break;
      case 'special':
        if (!this.special || this.special.update(this.t, dt)) {
          this.special = null;
          this.enter('free');
          this.invuln = 0.6;
        }
        break;
      case 'down':
        this.model.pose('knock', this.t, 24);
        if (this.t > 0.6) this.w.fx.dizzy(this.x, 0.7, this.z, this.w.time);
        break;
    }

    // 速度の合成：自分の移動は即応、のけぞりは摩擦で減衰
    const walking = this.state === 'free' && this.rootT <= 0;
    if (walking || this.state === 'dodge') {
      const k = this.state === 'dodge' ? 1 : 1 - Math.exp(-(PLAYER.accel / 3) * dt);
      this.vx += (wx - this.vx) * k;
      this.vz += (wz - this.vz) * k;
    } else {
      const f = Math.exp(-9 * dt);
      this.vx *= f;
      this.vz *= f;
    }
    let mx = this.vx,
      mz = this.vz;
    if (this.lungeT > 0 && this.state === 'attack') {
      this.lungeT -= dt;
      mx = this.lvx;
      mz = this.lvz;
      this.vx = this.vz = 0;
    }
    this.x += mx * dt;
    this.z += mz * dt;
    const res = this.w.stage.move(this, this.radius);
    // 障害物に正面から当たったら、近い側へ滑らせて引っかかりを防ぐ
    if (walking && res.box && Math.abs(wz) > Math.abs(wx) && (this.z < res.box.minZ || this.z > res.box.maxZ)) {
      const c = (res.box.minX + res.box.maxX) / 2,
        toOpen =
          Math.abs(res.box.minX) >= this.w.stage.def.half - 0.9
            ? 1
            : Math.abs(res.box.maxX) >= this.w.stage.def.half - 0.9
              ? -1
              : this.x >= c
                ? 1
                : -1;
      this.x += toOpen * PLAYER.speed * 0.6 * dt;
      this.w.stage.move(this, this.radius);
    }
    this.sync(dt);
  }
  /** 椅子に座る。演出中だけ使う */
  seat(x: number, z: number, dir: number) {
    this.x = x;
    this.z = z;
    this.dir = dir;
    this.enter('free');
    this.vx = this.vz = this.invuln = 0;
    this.buffer.clear();
  }

  sync(dt: number) {
    const g = this.model.group,
      m = this.state === 'attack' ? this.move : undefined;
    let y = 0,
      turn = 0;
    if (m?.hop) {
      const k = clamp(this.t / m.hitAt, 0, 1);
      y = 4 * m.hop * k * (1 - k);
    }
    if (m?.spin) {
      const a = m.hitAt * 0.35,
        k = clamp((this.t - a) / (m.hitAt - a + (m.gap ?? 0) * ((m.hits ?? 1) - 1) + 0.14), 0, 1);
      turn = m.spin * Math.PI * 2 * k * k * (3 - 2 * k);
    }
    g.position.set(this.x, y + (this.special?.y ?? 0), this.z);
    g.rotation.y = this.dir + turn;
    this.hold();
    // 無敵時間は点滅
    g.visible = !(
      this.invuln > 0 &&
      this.state !== 'throw' &&
      this.state !== 'special' &&
      Math.floor(this.invuln * 16) % 2 === 1
    );
    this.model.glow.set(this.perfectT > 0 ? 0x104858 : this.hasteT > 0 ? 0x4a2408 : 0);
    if (dt > 0) this.model.update(dt);
    this.streak(dt);
    this.afterimage(dt);
    const ch = this.state === 'charge' && this.chargeT > PLAYER.tapSec,
      k = clamp((this.chargeT - PLAYER.tapSec) / PLAYER.chargeFull, 0, 1);
    this.rings[0].visible = this.rings[1].visible = ch;
    if (ch && dt > 0) {
      this.w.fx.blaze.aura(this.x, 0, this.z, this.element, 0.7, k >= 1 ? 3 : 1);
      if (k >= 1) this.w.fx.addShake(0.05);
    }
    if (ch) {
      for (const r of this.rings) r.position.set(this.x, 0.06, this.z);
      this.rings[0].scale.setScalar(1.7);
      this.rings[1].scale.setScalar(0.3 + k * 1.55);
      (this.rings[1].material as THREE.MeshBasicMaterial).color.set(
        k >= 1 ? (Math.floor(this.chargeT * 14) % 2 ? 0xffffff : 0xff4020) : 0xffb020,
      );
    }
    const f = this.isDown || this.state === 'special' ? null : this.findTarget(this.style.range);
    this.targetRing.visible = !!f;
    if (f) {
      this.targetRing.position.set(f.x, 0.05, f.z);
      this.targetRing.scale.setScalar(f.radius + 0.45);
      this.targetRing.rotation.y = this.w.time * 2;
    }
  }
  /** 主人公選びの見本。当たり判定を動かさず、技の動きだけを見せる */
  preview(id: string | null, t: number, dt: number) {
    if (id && this.moveId !== id) {
      this.enter('attack');
      this.moveId = id;
      audio.sfx('swing');
    } else if (!id && this.state === 'attack') this.enter('free');
    this.t = t;
    const m = id ? this.style.moves[id] : null;
    this.grip = damp(this.grip, m?.thrust ? 1 : 0, 26, dt);
    if (m) this.attackPose(m);
    else this.model.pose(this.style.stance, this.w.time, 12);
    this.sync(dt);
  }
  cheer() {
    this.model.pose('cheer', this.w.time, 12);
  }
}
