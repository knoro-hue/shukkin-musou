import { Vector3 } from 'three';
import { audio, vibrate } from '../audio/audio';
import { TEXT } from '../config/dialogue';
import type { FoeAct } from '../config/enemies';
import { ELEMENTS, SHADOW, type Element } from '../config/look';
import { STYLES } from '../config/moves';
import { bladeOf, timeOf, windup, type SwingRef } from '../config/swings';
import { BARE, AILMENT, COUNTER, FURY, GUARD, HOME, REACT, STEP, ZEAL } from '../config/turns';
import { clamp, dirTo, lerp, rand } from '../core/math';
import { ABILITY } from '../config/crystal';
import { ARM_REACH } from '../render/foearm';
import { SHOTS } from '../render/director';
import { signature, unleash } from './bossfx';
import type { Fight, React, Script } from './fight';
import type { Foe } from './foe';

const LOVE: Element = { kind: 'light', a: 0xff5fae, b: 0xffc4e2 },
  /** 敵の衝撃や光線の色 */ glow = (f: Foe): Element =>
    f.kit?.el ?? (f.id === 'maid' ? LOVE : f.id === 'joker' ? SHADOW : ELEMENTS.fists),
  ease = (k: number) => k * k * (3 - 2 * k);

/** 主人公の守りの動き */
class Defence {
  private pose = '';
  private at = 0;
  private len = 0.5;
  private sx = 0;
  private sz = 0;
  private back = 0;
  private n = 0;
  constructor(
    private F: Fight,
    private f: Foe,
    private a: FoeAct,
  ) {}
  /** 自動でかわす・受け流す動きを始める */
  begin(r: 'parry' | 'dodge') {
    const { p, w } = this.F,
      near = this.a.kind === 'swing',
      out = ['quake', 'arte', 'slam', 'final'].includes(this.a.kind);
    this.at = this.F.clock;
    this.n++;
    if (r === 'parry') {
      this.pose = 'parry';
      this.len = 0.45;
      this.sx = this.sz = this.back = 0;
      return;
    }
    // 見切ると身を沈めてかわす。広がる攻撃は跳んで、突進は側転でよける
    this.pose = out ? 'dodgeBack' : near && this.a.kind !== 'rush' && this.n % 3 ? 'duck' : 'dodgeSide';
    this.len = this.pose === 'dodgeSide' ? 0.85 : this.pose === 'dodgeBack' ? 0.8 : 0.7;
    const d = dirTo(p.x, p.z, this.f.x, this.f.z),
      s = this.n % 2 ? 1 : -1,
      side = this.pose === 'dodgeSide' ? 1.15 : 0;
    this.sx = Math.cos(d) * side * s;
    this.sz = -Math.sin(d) * side * s;
    this.back = this.pose === 'dodgeBack' ? 0.9 : 0;
    audio.sfx('dodge');
    w.fx.dust(p.x, p.z, d + Math.PI);
  }
  hurt() {
    this.pose = 'hurt';
    this.at = this.F.clock;
    this.len = 0.4;
    this.sx = this.sz = 0;
    this.back = 0.5;
  }
  step() {
    const { p, w, dt } = this.F,
      t = this.F.clock - this.at,
      k = t / this.len,
      d = dirTo(p.x, p.z, this.f.x, this.f.z);
    if (!this.pose || k >= 1) {
      this.pose = '';
      p.model.pose(p.stance, w.time, 14);
      p.x += (HOME.x - p.x) * Math.min(1, 6 * dt);
      p.z += (HOME.z - p.z) * Math.min(1, 6 * dt);
      p.y = 0;
    } else {
      // 行って戻る。戻りはゆっくり
      const m = Math.sin(Math.min(1, k * 1.15) ** 0.7 * Math.PI),
        a = dirTo(this.f.x, this.f.z, HOME.x, HOME.z);
      p.x = HOME.x + (this.sx + Math.sin(a) * this.back) * m;
      p.z = HOME.z + (this.sz + Math.cos(a) * this.back) * m;
      p.y = this.pose === 'dodgeBack' ? m * 0.45 : 0;
      p.model.pose(this.pose, t, 30);
    }
    if (this.pose !== 'hurt') p.face(d, 10 * dt);
  }
}

/** 敵の手番：近づき、振りかぶり、打つ。1撃ごとに、主人公が自動でかわすか受け流す */
export function* foeTurn(F: Fight, f: Foe): Script {
  F.p.vivid = false;
  const { p, w } = F,
    a = f.choose(),
    D = new Defence(F, f, a),
    el = glow(f);
  // まだ倒れているか起き上がる途中なら、立つまで待つ。途中の姿勢から手番の動きへ飛ばない
  for (let t = 0; !f.ready && f.alive && t < 1.6; t += F.dt) {
    p.model.pose(p.stance, w.time, 14);
    yield;
  }
  if (!f.enter('act')) return;
  F.phase = 'watch';
  F.announce(a, f);
  if (a.kind === 'count' || a.kind === 'charge' || a.kind === 'buff') {
    yield* prelude(F, f);
    f.acted(a);
    f.enter('idle');
    return;
  }
  const side = f.slot % 2 ? 1 : -1;
  audio.say(f.voice, a.heavy ? 'big' : 'yell');
  if (a.heavy || f.poise) F.director.play(SHOTS.menace, f, p, side);
  else F.director.play(SHOTS.foe, p, f, side);
  yield* F.wait(a.heavy || f.poise ? 0.55 : STEP.think, () => {
    f.act(a.heavy ? (f.id === 'boss' ? f.idlePose : 'charge') : f.idlePose, f.t, 14);
    f.dir = f.dirToPlayer;
    D.step();
  });
  if (a.kind === 'arte') yield* gather(F, f, D, a);
  F.director.play(SHOTS.foe, p, f, side);

  // 近づく
  const close = a.kind === 'swing' || a.kind === 'arte' || a.kind === 'slam',
    // 手足の届く所に、刃の長さを足した間合いまで踏み込む
    bare = close && !f.model.bone.armA1,
    blade = f.arm ? ARM_REACH[f.arm.id] : 0,
    gapOf = (ref: SwingRef) =>
      bare
        ? Math.max(BARE.min, f.model.ahead(`swing:${ref}`) + BARE.skin) +
          Math.max(0, f.radius - BARE.body) * 0.5 +
          blade
        : f.radius + (a.kind === 'slam' ? 2.1 : 0.95),
    gap = gapOf(a.poses?.[0] ?? 'toss'),
    x0 = f.x,
    z0 = f.z,
    far = Math.hypot(p.x - x0, p.z - z0) - gap;
  if (close && far > 0.2)
    yield* F.wait(STEP.foe + far * 0.035 + (f.id === 'boss' && a.kind === 'slam' ? 0.35 : 0), (k) => {
      f.dir = f.dirToPlayer;
      const e = ease(k);
      f.go(x0 + Math.sin(f.dir) * far * e, z0 + Math.cos(f.dir) * far * e);
      f.act(a.kind === 'slam' ? 'robot' : 'run', a.kind === 'slam' ? f.t * 2 : f.t, 18);
      D.step();
    });

  // 打つ
  const t0 = F.clock,
    hits = a.beats.map((_, i) => ({
      at: t0 + a.beats.slice(0, i + 1).reduce((n, v) => n + v, 0),
      react: F.react(a),
    }));
  F.phase = 'defend';
  audio.sfx('warn');
  F.director.hold = a.kind === 'rush';
  const fx = p.x,
    fz = p.z;
  let parried = 0,
    clean = true;
  for (let i = 0; i < hits.length; i++) {
    const c = hits[i],
      from = F.clock,
      wind = c.at - from,
      ref = a.poses?.[Math.min(i, a.poses.length - 1)] ?? 'toss',
      pose = attackPose(f, a, ref, i);
    let shot = false,
      moved = c.react === 'hurt';
    // 2撃目からも、次の技が届く間合いへ詰める
    const sx = f.x,
      sz = f.z,
      ahead = bare && i ? Math.hypot(p.x - sx, p.z - sz) - gapOf(ref) : 0,
      toward = f.dirToPlayer;
    while (F.clock < c.at) {
      const k = clamp((F.clock - from) / wind, 0, 1);
      if (k < 0.6 && a.kind !== 'rush') f.dir = f.dirToPlayer;
      pose(k, F.clock - c.at, wind);
      if (ahead) {
        const e = ease(Math.min(1, k / 0.85));
        f.go(sx + Math.sin(toward) * ahead * e, sz + Math.cos(toward) * ahead * e);
      }
      if (a.kind === 'rush') run(F, f, F.clock - c.at, x0, z0, fx, fz);
      if (a.kind === 'chain') reel(f, F.clock - c.at, p);
      if (a.kind === 'shot' && !shot && c.at - F.clock < 0.3) {
        shot = true;
        throwPaper(F, f, c.at - F.clock);
      }
      if (!moved && c.at - F.clock < REACT.lead) {
        moved = true;
        D.begin(c.react as 'parry' | 'dodge');
      }
      D.step();
      yield;
    }
    if (a.kind === 'chain') reel(f, 0, p);
    strikeFx(F, f, a, el);
    if (f.kit && (a.kind === 'arte' || f.kit.arts.some((o) => o.name === a.name)))
      signature(w, f, p, el, f.kit.look, a.kind === 'arte');
    const r = settle(F, f, a, c.react);
    if (r === 'parry') parried++;
    if (r === 'hurt') D.hurt();
    clean &&= r !== 'hurt';
    // 倒れた。相手が反射で沈んだときも、そこで終わる
    if (p.isDown || !f.alive) {
      f.arm?.cast(null);
      if (f.state === 'act') f.enter('idle');
      return;
    }
    // 次の1撃までの短い振り抜き
    const next = hits[i + 1]?.at ?? c.at + 0.5,
      until = Math.min(c.at + 0.2, next - 0.24);
    while (F.clock < until) {
      pose(1, F.clock - c.at, wind);
      if (a.kind === 'rush') run(F, f, F.clock - c.at, x0, z0, fx, fz);
      D.step();
      yield;
    }
  }
  if (a.kind === 'rush')
    yield* F.wait(0.26, () => {
      run(F, f, F.clock - hits[0].at, x0, z0, fx, fz);
      f.act('rush', f.t, 20);
      D.step();
    });
  if (a.kind === 'chain')
    yield* F.wait(0.3, () => {
      reel(f, F.clock - hits[0].at, p);
      D.step();
    });
  f.arm?.cast(null);
  F.phase = 'watch';
  if (clean && f.whiffed(a)) {
    w.crash(f.x, f.z, 0);
    f.crumble();
  }
  f.acted(a);
  if (parried && f.alive) yield* counter(F, f, parried, D);
  yield* retreat(F, f, D);
  if (f.state === 'act') f.enter('idle');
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
  if (a.kind === 'rush') return (_, t) => m.pose(t < -0.34 ? 'windRush' : 'rush', f.t, 20);
  const use: SwingRef = ref,
    b = bladeOf(use);
  return (_, t, wind) => {
    if (t >= 0) {
      m.pose(`swing:${use}`, Math.min(b.s.post, t * b.s.rate), 24);
      return;
    }
    m.pose(`swing:${use}`, windup(b, -t, wind), 24);
  };
}
/** 突進：走り抜ける。t=0 で主人公の位置を通る */
function run(F: Fight, f: Foe, t: number, x0: number, z0: number, px: number, pz: number) {
  const a = dirTo(x0, z0, px, pz),
    d = Math.hypot(px - x0, pz - z0),
    speed = d / 0.34;
  if (t < -0.34) return;
  f.dir = a;
  const go = Math.min(d + 3.4, d + t * speed * (t > 0 ? Math.max(0.35, 1 - t * 1.6) : 1));
  f.go(x0 + Math.sin(a) * go, z0 + Math.cos(a) * go);
  if (Math.random() < 0.4) F.w.fx.dust(f.x, f.z, a + Math.PI);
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
  if (a.kind === 'swing') {
    audio.sfx('swingHeavy', 'fists');
    B.slash(f.x, 1.15, f.z, f.dir, 1.9, 1.3, -bladeOf(a.poses?.[0] ?? 'slashA').s.tilt, el, 0.24, 0.6);
  } else if (a.kind === 'chain') {
    audio.sfx('heavy', 'fists');
    B.sparks(p.x, 1.25, p.z, 14, el, 7);
    w.fx.addShake(0.16);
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
    w.fx.addShake(0.6);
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
    w.fx.addShake(a.kind === 'final' ? 0.7 : 0.35);
    if (a.kind === 'final') w.fx.impact = 0.12;
  } else if (a.kind === 'slam') {
    const x = lerp(f.x, p.x, 0.8),
      z = lerp(f.z, p.z, 0.8);
    audio.sfx('stamp');
    w.fx.addShake(0.55);
    w.fx.ring(x, z, 3, 0xff4030, 0.45);
    w.fx.debris(x, z, 0.4, 10, 0xb06050);
    w.fx.papers(x, 0.4, z, 6);
    w.events.popup('承認', x, 1.6, z, 'word');
  }
}

/** 1撃の結果。返り値は、気絶していなければ受けた反応そのまま */
function settle(F: Fight, f: Foe, a: FoeAct, r: React): React {
  const { p, w } = F;
  if (r === 'parry') {
    const x = p.x + Math.sin(p.dir) * 0.6,
      z = p.z + Math.cos(p.dir) * 0.6;
    w.fx.blaze.flare(x, 1.3, z, 1.8, p.hue, 0.25);
    w.fx.blaze.sparks(x, 1.3, z, 22, p.hue, 9);
    w.fx.hitStop(0.07);
    w.fx.slow(0.35, 0.16);
    w.fx.punch(0.4);
    w.events.popup(TEXT.parry, p.x, 2.6, p.z, 'perfect');
    audio.sfx('guard');
    audio.sfx('perfect');
    vibrate(25);
    p.addGauge(ZEAL.parry * p.arm.gauge);
    p.addFury(FURY.parry);
    if (p.can('insight')) p.addGauge(ABILITY.insight);
    F.opened = true;
    return r;
  }
  if (r === 'dodge') {
    p.addGauge(ZEAL.dodge * p.arm.gauge);
    p.addFury(FURY.dodge);
    if (p.can('insight')) p.addGauge(ABILITY.insight);
    w.fx.ring(p.x, p.z, 2.6, 0x60f0ff, 0.45);
    w.fx.slow(0.3, 0.16);
    w.events.popup(TEXT.perfect, p.x, 2.6, p.z, 'perfect');
    audio.sfx('perfect');
    F.opened = true;
    return r;
  }
  const was = p.hp;
  if (a.share) p.scrape(a.share * (F.guarding ? GUARD.taken : 1));
  else p.receive(a.dmg * f.power * GUARD.might, f.x, f.z, F.guarding, a.pierce);
  p.addFury((Math.max(0, was - p.hp) / p.maxHp) * FURY.hurt);
  // 茨：減らされた体力の何倍かを返す
  if (p.fx('thorns') && was > p.hp && !p.isDown) {
    const back = (was - p.hp) * p.fx('thorns');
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
  return 'hurt';
}

/** 受け流しからの切り返し。飛び道具は打ち返す */
function* counter(F: Fight, f: Foe, n: number, D: Defence): Script {
  const { p, w } = F,
    S = STYLES[p.styleId],
    // 飛び道具を弾いた後も、近くで戦う武器なら踏み込んで、その武器で打つ
    far = S.far,
    ref: SwingRef = S.counter,
    b = bladeOf(ref),
    t = timeOf(b, 1.15),
    boost = 1 + 0.25 * (n - 1),
    at = F.clock + t.lead;
  F.director.play(SHOTS.parry, p, f);
  F.engage([f]);
  w.events.move(TEXT.counter, true);
  const x0 = p.x,
    z0 = p.z,
    d = far ? 0 : Math.max(0, Math.hypot(f.x - x0, f.z - z0) - p.reachOf(ref, f.radius));
  const hit = () => {
    p.land(f, f, {
      dmg: COUNTER.dmg * boost,
      sx: p.x,
      sz: p.z,
      knock: 7,
      crush: COUNTER.crush * boost,
      heavy: true,
      down: true,
      sure: p.gift('opener'),
    });
    w.fx.slow(0.25, 0.3);
    w.fx.punch(0.5);
  };
  p.line.begin({
    STRIKE: () => audio.sfx(b.s.shot ? 'shoot' : 'swingHeavy'),
    IMPACT: () => {
      p.arc(b, true);
      if (far) F.bolts.fire(S.attack.shot?.kind ?? 'paper', [p.x, 1.3, p.z], () => [f.x, 1.3, f.z], 0.14, 0, 0.2, 1.4);
      F.later(far ? 0.14 : 0, hit);
    },
  });
  while (F.clock < at) {
    const k = ease(1 - (at - F.clock) / t.lead);
    p.dir = dirTo(x0, z0, f.x, f.z);
    p.x = x0 + Math.sin(p.dir) * d * k;
    p.z = z0 + Math.cos(p.dir) * d * k;
    p.strike(ref, b, F.clock - at, t.read(F.clock - at), t);
    yield;
  }
  yield* F.wait(t.tail, () => p.strike(ref, b, F.clock - at, t.read(F.clock - at), t));
  p.sheer();
  F.engage([]);
  const x1 = p.x,
    z1 = p.z;
  if (!w.living.length) return;
  yield* F.wait(0.3, (k) => {
    p.x = lerp(x1, HOME.x, ease(k));
    p.z = lerp(z1, HOME.z, ease(k));
    p.model.pose('hop', k * 0.5, 22);
  });
  D.step();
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
  yield* F.wait(Math.min(0.62, 0.3 + d * 0.05), (k) => {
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
  yield* F.wait(f.kit ? 0.95 : 0.75, () => {
    f.act(f.kit ? 'charge' : f.idlePose, f.t, 14);
    w.fx.blaze.aura(f.x, 0, f.z, glow(f), 0.8, 2);
    w.fx.addShake(0.12);
    p.model.pose(p.stance, w.time, 14);
  });
}
/** 最終奥義の前の溜め。気をまとい、床が鳴る */
function* gather(F: Fight, f: Foe, D: Defence, a: FoeAct): Script {
  const { p, w } = F,
    el = glow(f);
  F.director.play(SHOTS.menace, f, p);
  audio.sfx('shout');
  w.fx.blaze.pillar(f.x, f.z, 0.9, 5, el, 0.8);
  w.fx.ring(f.x, f.z, 5, el.b, 0.6);
  // 固有の大技は、技名を大きく出し、足もとに陣を敷く
  if (f.kit?.ult) {
    w.events.headline(a.name.replace(/^.*・(?=...)/, ''), 1.7);
    unleash(w, f, p, el);
  }
  yield* F.wait(f.kit?.ult ? 1.25 : 0.85, () => {
    f.act('charge', f.t, 14);
    f.dir = f.dirToPlayer;
    w.fx.blaze.aura(f.x, 0, f.z, el, 1, 3);
    w.fx.addShake(0.06);
    D.step();
  });
}
const CHEST = new Vector3();
/** 鎖の分銅。t=0 で主人公に届き、すぐ手元へ戻る */
function reel(f: Foe, t: number, p: { x: number; z: number }) {
  f.arm?.cast(CHEST.set(p.x, 1.2, p.z), t < -0.26 ? 0 : t < 0 ? 1 + t / 0.26 : Math.max(0, 1 - t / 0.34));
}
