import { Vector3 } from 'three';
import { audio } from '../audio/audio';
import { TEXT } from '../config/dialogue';
import type { FoeAct } from '../config/enemies';
import type { FoeArmId } from '../config/foearms';
import { ELEMENTS, SHADOW, type Element } from '../config/look';
import { bladeOf, windup, type SwingRef } from '../config/swings';
import { EFFECTS } from '../config/debuffs';
import { AILMENT, BARE, FURY, GUARD, HOME, LEAP } from '../config/turns';
import { clamp, dirTo, lerp, rand } from '../core/math';
import { ABILITY } from '../config/crystal';
import { reachOf } from '../render/foearm';
import { SHOTS } from '../render/director';
import { grandArte } from './bossarte';
import { signature } from './bossfx';
import { finale, FLOWS, flowOf } from './foemoves';
import type { Fight, React, Script } from './fight';
import type { Foe } from './foe';

/** 武器ごとの、斬り跡の色 */
const STEEL: Partial<Record<FoeArmId, Element>> = {
  sword: { kind: 'light', a: 0x6ab8ff, b: 0xf0faff },
  axe: { kind: 'fire', a: 0xff6a1e, b: 0xffe0a0 },
  kusari: { kind: 'light', a: 0xb06aff, b: 0xf0e0ff },
};
const LOVE: Element = { kind: 'light', a: 0xff5fae, b: 0xffc4e2 },
  /** 敵の衝撃や光線の色 */ glow = (f: Foe): Element =>
    f.kit?.el ?? (f.id === 'maid' ? LOVE : f.id === 'joker' ? SHADOW : (f.arm && STEEL[f.arm.id]) || ELEMENTS.fists),
  /** 突進が主人公に届くまでの秒 */ RUSH = 0.2,
  ease = (k: number) => k * k * (3 - 2 * k);

/** 打たれる間の、主人公の動き。防御していれば構えて受け、していなければのけぞる */
export class Defence {
  private pose = '';
  private at = 0;
  private len = 0.5;
  private back = 0;
  constructor(
    private F: Fight,
    private f: Foe,
  ) {}
  private take(pose: string, len: number, back: number) {
    this.pose = pose;
    this.at = this.F.clock;
    this.len = len;
    this.back = back;
  }
  /** 武器を構えて受ける */
  brace() {
    if (this.pose !== 'shieldUp') this.take('shieldUp', 0.6, 0.22);
  }
  hurt(heavy: boolean) {
    this.take('hurt', heavy ? 0.55 : 0.4, heavy ? 1.3 : 0.7);
  }
  step() {
    const { p, w, dt } = this.F,
      t = this.F.clock - this.at,
      k = t / this.len;
    if (!this.pose || k >= 1) {
      this.pose = '';
      // 守っている間は、両腕を上げて構え続ける
      p.model.pose(this.F.guarding ? 'shieldUp' : p.stance, w.time, 14);
      p.x += (HOME.x - p.x) * Math.min(1, 6 * dt);
      p.z += (HOME.z - p.z) * Math.min(1, 6 * dt);
    } else {
      // 一気に押し込まれ、ゆっくり戻る
      const m = k < 0.2 ? k / 0.2 : 1 - ease((k - 0.2) / 0.8),
        a = dirTo(this.f.x, this.f.z, HOME.x, HOME.z);
      p.x = HOME.x + Math.sin(a) * this.back * m;
      p.z = HOME.z + Math.cos(a) * this.back * m;
      p.model.pose(this.pose, t, 30);
    }
    p.y = 0;
    if (this.pose !== 'hurt') p.face(dirTo(p.x, p.z, this.f.x, this.f.z), 10 * dt);
  }
}

/** 相手の手前、刃の届く間合い */
export function gapOf(f: Foe, ref: SwingRef) {
  return Math.max(BARE.min, f.model.ahead(`swing:${ref}`) + BARE.skin) + (f.arm ? reachOf(f.arm.id) : 0);
}
/**
 * 武器を振り上げてから、跳び込んで叩き斬る。sec は振り上げて見せる秒、high は跳ぶ高さ。
 * 当たる瞬間に終わる。each には、当たるまでの残り秒を渡す。振り上げた形のまま跳ぶので、走る・止まる・振りかぶるの3手に分かれず、速く見える
 */
export function* pounce(
  F: Fight,
  f: Foe,
  D: Defence,
  ref: SwingRef,
  sec: number,
  high: number,
  each?: (left: number) => void,
): Script {
  const { p, w } = F,
    b = bladeOf(ref),
    x0 = f.x,
    z0 = f.z,
    y0 = f.y,
    far = Math.max(0, Math.hypot(p.x - x0, p.z - z0) - gapOf(f, ref)),
    fly = LEAP.sec + far * LEAP.perM,
    all = sec + fly,
    from = F.clock;
  let g = 0,
    off = false;
  while (F.clock < from + all) {
    const t = F.clock - from,
      k = clamp((t - sec) / fly, 0, 1);
    f.dir = f.dirToPlayer;
    f.act(`swing:${ref}`, windup(b, all - t, all, LEAP.quick), 30);
    if (k > 0) {
      if (!off) {
        off = true;
        audio.sfx('dodge');
        w.fx.dust(f.x, f.z, f.dir + Math.PI);
      }
      const e = k ** 1.25;
      f.go(x0 + Math.sin(f.dir) * far * e, z0 + Math.cos(f.dir) * far * e);
      f.y = y0 * (1 - k) + 4 * high * k * (1 - k);
      if ((g -= F.dt) <= 0) {
        g = 0.05;
        F.cue(() => w.fx.blaze.ghost(f.model, 0.22));
      }
    }
    if (F.guarding && all - t < 0.14) D.brace();
    each?.(all - t);
    D.step();
    yield;
  }
  f.y = 0;
}

/** 敵の手番：振り上げ、跳び込み、打つ。どの技も1回だけ当たる */
export function* foeTurn(F: Fight, f: Foe): Script {
  F.p.vivid = false;
  const { p, w } = F,
    a = f.plan(),
    D = new Defence(F, f),
    el = glow(f);
  // まだ倒れているか起き上がる途中なら、立つまで待つ。途中の姿勢から手番の動きへ飛ばない
  for (let t = 0; !f.ready && f.alive && t < 1.6; t += F.dt) {
    p.model.pose(F.guarding ? 'shieldUp' : p.stance, w.time, 14);
    yield;
  }
  if (!f.enter('act')) return;
  F.phase = 'watch';
  // 段階が変わった。顔の帯で、ひと言を叩きつける
  if (f.vow) {
    const line = f.vow;
    f.vow = '';
    F.director.play(SHOTS.menace, f, p);
    w.events.menace('', line, f);
    yield* F.wait(0.25, () => {
      f.act('charge', f.t, 14);
      w.fx.blaze.aura(f.x, 0, f.z, el, 1, 3);
      D.step();
    });
  }
  F.announce(a, f);
  if (a.kind === 'count' || a.kind === 'charge' || a.kind === 'buff') {
    yield* prelude(F, f);
    f.acted(a);
    f.enter('idle');
    return;
  }
  const side = f.slot % 2 ? 1 : -1,
    robot = !!f.model.bone.armA1,
    ref = a.poses?.[0] ?? 'heavy',
    x0 = f.x,
    z0 = f.z,
    sec = a.beats[0],
    signed = !!f.kit?.arts.some((o) => o.name === a.name),
    // 大きな機械と、名のある相手の大技には、それぞれの台本がある
    flow = robot || (a.kind === 'arte' && f.kit?.ult) ? null : a.kind === 'arte' ? 'vanish' : flowOf(a);
  audio.say(f.voice, a.heavy ? 'big' : 'yell');
  audio.sfx('warn');
  if (a.kind === 'final') {
    F.director.play(SHOTS.menace, f, p);
    w.events.menace(a.name, 'ショウニン……スル……！', f);
  }
  if (a.kind === 'arte' && f.kit?.ult) yield* grandArte(F, f, a, D, el);
  else {
    if (a.kind === 'arte') yield* gather(F, f, D);
    // 固有技は、足もとの陣と技名で見せる
    if (signed) {
      w.events.headline(a.name, 1.1);
      w.fx.blaze.circle(f.x, 0.02, f.z, 2.2, el, 0.8, 3);
      w.fx.blaze.converge(f.x, 1.3, f.z, 18, 2.4, el);
    }
    if (flow) {
      const q = { F, f, D, el, a };
      // 役職者の奥義は、刻んでから天へ跳ぶ
      if (a.kind === 'arte') yield* FLOWS[flow](q);
      yield* FLOWS[a.kind === 'arte' ? 'meteor' : flow](q);
    } else {
      F.director.play(SHOTS.foe, p, f, side);
      yield* cast(F, f, a, D, ref, sec, robot);
    }
  }
  const hit = settle(F, f, a, el, signed, D);
  if (flow) finale(F, f, a, el);
  // 倒れた。相手が反射で沈んだときも、そこで終わる
  if (p.isDown || !f.alive) {
    f.arm?.cast(null);
    f.y = 0;
    if (f.state === 'act') f.enter('idle');
    return;
  }
  // 振り抜きと、駆け抜けた勢い
  const t0 = F.clock,
    swung = flow && a.kind !== 'swing' && a.kind !== 'arte' ? 'cross' : ref,
    pose = attackPose(f, flow ? { ...a, kind: 'swing' } : a, swung, 0),
    grand = a.kind === 'arte' || a.kind === 'final';
  F.director.hold = a.kind === 'rush' && !flow;
  yield* F.wait(grand ? 0.42 : a.heavy ? 0.22 : 0.15, () => {
    const t = F.clock - t0;
    if (a.kind === 'rush' && !flow) run(F, f, t, x0, z0, HOME.x, HOME.z);
    if (a.kind === 'chain' && !flow) reel(f, t, p);
    pose(1, t, sec);
    D.step();
  });
  f.arm?.cast(null);
  F.director.hold = false;
  F.phase = 'watch';
  // 防御で受け止められると、体勢を崩す技がある
  if (hit === 'guard' && f.blunted(a)) {
    w.crash(f.x, f.z, 0);
    f.crumble();
  }
  f.acted(a);
  yield* retreat(F, f, D);
  if (f.state === 'act') f.enter('idle');
}
/** 跳び込まない技：足元の衝撃、鎖、突進、書類、機械の叩きつけ */
function* cast(F: Fight, f: Foe, a: FoeAct, D: Defence, ref: SwingRef, sec: number, robot: boolean): Script {
  const { p } = F,
    x0 = f.x,
    z0 = f.z,
    far = Math.hypot(p.x - x0, p.z - z0) - (f.radius + 2.1);
  if (robot && a.kind === 'slam' && far > 0.2)
    yield* F.wait(0.22 + far * 0.03, (k) => {
      f.dir = f.dirToPlayer;
      const e = ease(k);
      f.go(x0 + Math.sin(f.dir) * far * e, z0 + Math.cos(f.dir) * far * e);
      f.act('robot', f.t * 3, 18);
      D.step();
    });
  const from = F.clock,
    pose = attackPose(f, a, ref, 0),
    jump = a.kind === 'quake' && !robot;
  F.director.hold = a.kind === 'rush';
  let shot = false;
  while (F.clock < from + sec) {
    const t = F.clock - from - sec,
      k = 1 + t / sec;
    if (a.kind !== 'rush' || k < 0.5) f.dir = f.dirToPlayer;
    pose(k, t, sec);
    // 跳び上がって、床へ叩きつける
    if (jump) {
      const u = clamp((k - 0.3) / 0.7, 0, 1);
      f.y = 4 * 0.85 * u * (1 - u);
    }
    if (a.kind === 'rush') run(F, f, t, x0, z0, HOME.x, HOME.z);
    if (a.kind === 'chain') reel(f, t, p);
    if (a.kind === 'shot' && !shot && t > -0.24) {
      shot = true;
      throwPaper(F, f, -t);
    }
    if (F.guarding && t > -0.14) D.brace();
    D.step();
    yield;
  }
  f.y = 0;
}

/** 敵の動き。k は振りかぶりの進み、t は当たる瞬間からの秒 */
function attackPose(f: Foe, a: FoeAct, ref: SwingRef, i: number): (k: number, t: number, wind: number) => void {
  const m = { pose: (n: string, t: number, r: number) => f.act(n, t, r) };
  if (f.id === 'boss' && f.model.bone.armA1) {
    const up = i % 2 ? 'robotUpL' : 'robotUpR',
      down = i % 2 ? 'robotDownL' : 'robotDownR',
      hold = a.kind === 'shot' ? 'robotSpit' : a.kind === 'slam' ? '' : 'robotFinal';
    return (k, t) => {
      if (hold) m.pose(hold, f.t, 14);
      else m.pose(k < 1 && t < -0.1 ? up : down, Math.max(0, t), t < -0.1 ? 14 : 30);
    };
  }
  if (a.kind === 'rush') return (_, t) => m.pose(t < -RUSH ? 'windRush' : 'rush', f.t * 1.5, 24);
  const use: SwingRef = ref,
    b = bladeOf(use);
  return (_, t, wind) => {
    if (t >= 0) {
      m.pose(`swing:${use}`, Math.min(b.s.post, t * b.s.rate), 24);
      return;
    }
    m.pose(`swing:${use}`, windup(b, -t, wind, LEAP.quick), 28);
  };
}
/** 突進：走り抜ける。t=0 で主人公の位置を通る */
function run(F: Fight, f: Foe, t: number, x0: number, z0: number, px: number, pz: number) {
  const a = dirTo(x0, z0, px, pz),
    d = Math.hypot(px - x0, pz - z0),
    speed = d / RUSH;
  if (t < -RUSH) return;
  f.dir = a;
  const go = Math.min(d + 3.4, d + t * speed * (t > 0 ? Math.max(0.35, 1 - t * 1.6) : 1));
  f.go(x0 + Math.sin(a) * go, z0 + Math.cos(a) * go);
  if (Math.random() < 0.4) F.w.fx.dust(f.x, f.z, a + Math.PI);
  if (Math.random() < 0.6) F.cue(() => F.w.fx.blaze.ghost(f.model, 0.25));
}
function throwPaper(F: Fight, f: Foe, sec: number) {
  const { p } = F,
    s = rand(-1.6, 1.6);
  audio.sfx('paper');
  for (let i = 0; i < 3; i++)
    F.bolts.fire(
      'paper',
      [f.x + Math.sin(f.dir) * 0.6, 1.4 * Math.max(1, f.model.height / 2.4), f.z + Math.cos(f.dir) * 0.6],
      () => [p.x, 1.25, p.z],
      Math.max(0.05, sec),
      s + (i - 1) * 1.4,
      0.3,
      1.1,
    );
}
/** 当たる瞬間の光と音 */
function strikeFx(F: Fight, f: Foe, a: FoeAct, el: Element) {
  const { p, w } = F,
    B = w.fx.blaze;
  if (a.kind === 'swing' || a.kind === 'rush') {
    const big = a.heavy ? 1.35 : 1,
      tilt = -bladeOf(a.poses?.[0] ?? 'cross').s.tilt;
    audio.sfx('swingHeavy', a.heavy ? 'harisen' : 'rulers');
    B.slash(f.x, 1.2, f.z, f.dir, 2.3 * big, 1.4 * big, tilt, el, 0.3, 0.8);
    B.streak(p.x, 1.25, p.z, 4.2 * big, tilt, el, 0.26, 0.05);
    B.sparks(p.x, 1.25, p.z, a.heavy ? 26 : 14, el, 10);
    w.fx.hitStop(a.heavy ? 0.1 : 0.06);
    if (a.heavy) {
      B.crack(p.x, p.z, 1.5, el, 1);
      w.fx.shock(p.x, 1.2, p.z);
      w.fx.punch(0.45);
    }
  } else if (a.kind === 'chain') {
    audio.sfx('heavy', 'fists');
    B.sparks(p.x, 1.25, p.z, 14, el, 7);
  } else if (a.kind === 'arte') {
    // 最終奥義：大きな十字の斬り跡と、床を割る衝撃
    audio.sfx('special');
    audio.sfx('swingHeavy', 'fists');
    for (const t of [0.8, -0.8]) B.slash(f.x, 1.2, f.z, f.dir, 3.2, 1.6, t, el, 0.4, 0.9);
    B.pillar(p.x, p.z, 1.1, 6, el, 0.6);
    B.dome(p.x, 0.2, p.z, 3.4, el, 0.5);
    B.crack(p.x, p.z, 2.4, el, 1.8);
    w.fx.ring(p.x, p.z, 6, el.b, 0.5);
    w.fx.shock(p.x, 1.2, p.z);
    w.fx.punch(0.7);
    w.fx.impact = 0.12;
  } else if (a.kind === 'quake' || a.kind === 'final') {
    const big = a.kind === 'final' ? 7 : 4.4;
    audio.sfx('heavy', 'fists');
    B.slam(f.x, f.z, big * 0.6, el);
    B.dome(f.x, 0.2, f.z, big, el, 0.5);
    w.fx.ring(f.x, f.z, big * 1.6, el.b, 0.5);
    B.crack(p.x, p.z, 1.6, el, 1.2);
    w.fx.shock(f.x, 1.2, f.z);
    if (a.kind === 'final') w.fx.impact = 0.12;
  } else if (a.kind === 'slam') {
    const x = lerp(f.x, p.x, 0.8),
      z = lerp(f.z, p.z, 0.8);
    audio.sfx('stamp');
    w.fx.ring(x, z, 3, 0xff4030, 0.45);
    w.fx.debris(x, z, 0.4, 10, 0xb06050);
    w.fx.papers(x, 0.4, z, 6);
    w.events.popup('承認', x, 1.6, z, 'word');
  }
}

/** 当たった瞬間：光と音、ダメージ、のけぞり */
function settle(F: Fight, f: Foe, a: FoeAct, el: Element, signed: boolean, D: Defence): React {
  const { p, w } = F,
    guard = F.guarding;
  // 目がくらんだ相手は外し、身軽なときはかわす。防御しているときは、確かめずに受ける
  if (!guard && !a.pierce) {
    const dim = f.ill.blind && Math.random() < EFFECTS.blind.k;
    if (dim || (p.buff.evade && Math.random() < EFFECTS.evade.k)) {
      strikeFx(F, f, a, el);
      w.events.popup(dim ? '外した' : '回避', p.x, 2.5, p.z, 'perfect');
      w.fx.blaze.ghost(p.model, 0.35);
      audio.sfx('dodge');
      return 'hurt';
    }
  }
  strikeFx(F, f, a, el);
  if (f.kit && (a.kind === 'arte' || signed)) signature(w, f, p, el, f.kit.look, a.kind === 'arte');
  if (guard) {
    const x = p.x + Math.sin(p.dir) * 0.6,
      z = p.z + Math.cos(p.dir) * 0.6;
    w.fx.blaze.flare(x, 1.3, z, 1.8, p.hue, 0.25);
    w.fx.blaze.sparks(x, 1.3, z, 22, p.hue, 9);
    w.fx.ward.struck();
    audio.sfx('guard');
    F.opened = true;
    if (p.can('insight')) p.addGauge(ABILITY.insight);
    D.brace();
  } else D.hurt(!!a.heavy);
  const was = p.hp;
  if (a.share) p.scrape(a.share * (F.guarding ? GUARD.taken : 1));
  else
    p.receive(
      a.dmg * f.power * f.worn('atk') * (a.heavy ? f.worn('tech') : 1) * GUARD.might,
      f.x,
      f.z,
      F.guarding,
      a.pierce,
    );
  p.addFury((Math.max(0, was - p.hp) / p.maxHp) * FURY.hurt);
  // 茨：減らされた体力の何倍かを返す
  const hex = f.ill.curse ? f.maxHp * EFFECTS.curse.k * (f.isBoss || f.poise > 0 ? 0.34 : 1) : 0;
  if (((p.fx('thorns') && was > p.hp) || hex) && !p.isDown) {
    const back = (was - p.hp) * p.fx('thorns') + hex;
    w.fx.blaze.sparks(f.x, 1.3, f.z, 14, p.hue, 8);
    w.events.popup(String(Math.max(1, Math.round(back))), f.x, f.model.height + 0.4, f.z, 'dmg');
    f.takeHit({ dmg: back, sx: p.x, sz: p.z, knock: 0, crush: 0, soft: true });
  }
  if (a.root && !p.isDown) {
    F.delay(AILMENT.root);
    w.events.toast(TEXT.rootedTip, 1.4);
  }
  if (a.heal && f.alive) f.mend(a.heal);
  if (a.seal && !p.isDown) {
    F.seal(a.seal);
    w.events.toast(`${TEXT.sealed[a.seal]}！`, 1.6);
  }
  if (a.cut && p.fury >= 1) {
    p.fury *= 1 - a.cut;
    w.events.popup(TEXT.cutFury, p.x, 3.2, p.z, 'bad');
  }
  if (a.drain) {
    p.gauge = Math.max(0, p.gauge - a.drain);
    w.events.popup(TEXT.gaugeCut, p.x, 2.9, p.z, 'bad');
  }
  return guard ? 'guard' : 'hurt';
}

/** 元の位置へ跳び下がる */
function* retreat(F: Fight, f: Foe, D: Defence): Script {
  const { w } = F,
    x0 = f.x,
    z0 = f.z,
    d = Math.hypot(f.home.x - x0, f.home.z - z0);
  if (!f.alive) {
    if (w.living.length) yield* F.wait(0.35, () => D.step());
    return;
  }
  // 反撃を受けた後は、敵の側の処理に任せる
  if (f.state !== 'act') {
    yield* F.wait(0.5, () => D.step());
    return;
  }
  if (d < 0.2) {
    yield* F.wait(0.22, () => {
      f.act(f.idlePose, f.t, 14);
      D.step();
    });
    return;
  }
  const big = f.radius > 1;
  yield* F.wait(Math.min(0.42, 0.2 + d * 0.03), (k) => {
    const e = ease(k);
    f.go(lerp(x0, f.home.x, e), lerp(z0, f.home.z, e));
    if (!big) f.y = 4 * Math.min(0.7, d * 0.1) * k * (1 - k);
    f.dir = f.dirToPlayer;
    f.act(big ? f.idlePose : 'hop', big ? f.t : k * 0.6, 20);
    D.step();
  });
  f.y = 0;
}

/** 攻撃ではない手番：最終承認までを数え上げる */
function* prelude(F: Fight, f: Foe): Script {
  const { p, w } = F;
  F.director.play(SHOTS.menace, f, p);
  audio.sfx('warn');
  if (f.kit) {
    w.fx.blaze.circle(f.x, 0.02, f.z, 2.2, glow(f), 1.2, 1.6);
    w.fx.blaze.converge(f.x, 1.2, f.z, 24, 2.6, glow(f));
  }
  yield* F.wait(f.kit ? 0.6 : 0.5, () => {
    f.act(f.kit ? 'charge' : f.idlePose, f.t, 14);
    w.fx.blaze.aura(f.x, 0, f.z, glow(f), 0.8, 2);
    p.model.pose(p.stance, w.time, 14);
  });
}
/** 役職者の奥義の前の溜め。気をまとい、床が鳴る */
function* gather(F: Fight, f: Foe, D: Defence): Script {
  const { p, w } = F,
    el = glow(f);
  F.director.play(SHOTS.menace, f, p);
  audio.sfx('shout');
  w.fx.blaze.pillar(f.x, f.z, 0.9, 5, el, 0.6);
  w.fx.ring(f.x, f.z, 5, el.b, 0.5);
  yield* F.wait(0.45, () => {
    f.act('charge', f.t, 14);
    f.dir = f.dirToPlayer;
    w.fx.blaze.aura(f.x, 0, f.z, el, 1, 3);
    D.step();
  });
}
const CHEST = new Vector3();
/** 鎖の分銅。t=0 で主人公に届き、すぐ手元へ戻る */
function reel(f: Foe, t: number, p: { x: number; z: number }) {
  f.arm?.cast(CHEST.set(p.x, 1.2, p.z), t < -0.26 ? 0 : t < 0 ? 1 + t / 0.26 : Math.max(0, 1 - t / 0.34));
}
