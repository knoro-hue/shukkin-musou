import { audio, vibrate } from '../audio/audio';
import { TEXT } from '../config/dialogue';
import type { FoeAct } from '../config/enemies';
import { ELEMENTS, type Element } from '../config/look';
import { BUFFS, STYLES } from '../config/moves';
import { bladeOf, timeOf, type SwingRef } from '../config/swings';
import { AILMENT, COUNTER, GUARD, HOME, STEP, ZEAL } from '../config/turns';
import { clamp, dirTo, lerp, pick, rand } from '../core/math';
import { SHOTS } from '../render/director';
import type { Fight, Script } from './fight';
import { Mob, type Foe } from './foe';
import type { Cue } from './judge';

const LOVE: Element = { kind: 'light', a: 0xff5fae, b: 0xffc4e2 },
  /** 敵の衝撃や光線の色 */ glow = (f: Foe): Element =>
    f.id === 'maid' ? LOVE : f.id === 'joker' ? ELEMENTS.rulers : ELEMENTS.fists,
  /** 判定を確かめるのは、重なった瞬間よりわずかに後 */ SETTLE = 0.062,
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
  /** 押した瞬間に動き出す */
  begin(c: Cue) {
    const { p, w } = this.F,
      near = this.a.kind === 'swing',
      out = this.a.kind === 'quake' || this.a.kind === 'shout' || this.a.kind === 'slam' || this.a.kind === 'final';
    this.at = this.F.clock;
    this.n++;
    if (c.press === 'parry') {
      this.pose = 'parry';
      this.len = 0.45;
      this.sx = this.sz = this.back = 0;
      p.ward(true);
      return;
    }
    // 見切ると、弾をかわすように大きくのけぞる。広がる攻撃は跳んでよける
    this.pose =
      c.grade === 'perfect' && !out && this.a.kind !== 'rush'
        ? 'lean'
        : out
          ? 'dodgeBack'
          : near && this.n % 2
            ? 'duck'
            : 'dodgeSide';
    this.len = this.pose === 'lean' ? 0.8 : this.pose === 'dodgeSide' ? 0.85 : this.pose === 'dodgeBack' ? 0.8 : 0.6;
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
      p.ward(false);
      p.model.pose(p.style.stance, w.time, 14);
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

/** 敵の手番：近づき、振りかぶり、打つ。1撃ごとに、かわすか受け流す */
export function* foeTurn(F: Fight, f: Foe): Script {
  const { p, w } = F,
    a = f.choose(),
    D = new Defence(F, f, a),
    el = glow(f);
  f.acting = true;
  F.phase = 'watch';
  F.announce(a, f);
  if (a.kind === 'breath' || a.kind === 'call' || a.kind === 'count') {
    yield* prelude(F, f, a);
    f.acted(a);
    f.acting = false;
    return;
  }
  const side = f.slot % 2 ? 1 : -1;
  if (a.heavy || f.poise) F.director.play(SHOTS.menace, f, p, side);
  else F.director.play(SHOTS.foe, p, f, side);
  yield* F.wait(a.heavy || f.poise ? 0.55 : STEP.think, () => {
    f.model.pose(a.heavy ? (f.id === 'boss' ? f.idlePose : 'charge') : f.idlePose, f.t, 14);
    f.dir = f.dirToPlayer;
    D.step();
  });
  F.director.play(SHOTS.foe, p, f, side);

  // 近づく
  const close = a.kind === 'swing' || a.kind === 'slam',
    gap = f.radius + (a.kind === 'slam' ? 2.1 : 0.95),
    x0 = f.x,
    z0 = f.z,
    far = Math.hypot(p.x - x0, p.z - z0) - gap;
  if (close && far > 0.2)
    yield* F.wait(STEP.foe + far * 0.035 + (f.id === 'boss' && a.kind === 'slam' ? 0.35 : 0), (k) => {
      f.dir = f.dirToPlayer;
      const e = ease(k);
      f.x = x0 + Math.sin(f.dir) * far * e;
      f.z = z0 + Math.cos(f.dir) * far * e;
      f.model.pose(a.kind === 'slam' ? 'robot' : 'run', a.kind === 'slam' ? f.t * 2 : f.t, 18);
      D.step();
    });

  // 打つ
  const wide = (F.guarding ? GUARD.wide : 1) * (F.buffs.ward ? 1.25 : 1),
    t0 = F.clock,
    cues = a.beats.map((_, i) => F.judge.add(t0 + a.beats.slice(0, i + 1).reduce((n, v) => n + v, 0), 'guard', wide));
  F.phase = 'defend';
  F.onGuard = (c) => D.begin(c);
  audio.sfx('warn');
  F.director.hold = a.kind === 'rush';
  const fx = p.x,
    fz = p.z;
  let parried = 0,
    clean = true;
  for (let i = 0; i < cues.length; i++) {
    const c = cues[i],
      from = F.clock,
      wind = c.at - from,
      ref = a.poses?.[Math.min(i, a.poses.length - 1)] ?? 'toss',
      pose = attackPose(f, a, ref, i);
    let shot = false;
    while (F.clock < c.at) {
      const k = clamp((F.clock - from) / wind, 0, 1);
      if (k < 0.6 && a.kind !== 'rush') f.dir = f.dirToPlayer;
      pose(k, F.clock - c.at, wind);
      if (a.kind === 'rush') run(F, f, F.clock - c.at, x0, z0, fx, fz);
      if (a.kind === 'shot' && !shot && c.at - F.clock < 0.3) {
        shot = true;
        throwPaper(F, f, c.at - F.clock);
      }
      D.step();
      yield;
    }
    strikeFx(F, f, a, el, i);
    while (F.clock < c.at + SETTLE) {
      pose(1, F.clock - c.at, wind);
      if (a.kind === 'rush') run(F, f, F.clock - c.at, x0, z0, fx, fz);
      D.step();
      yield;
    }
    const r = settle(F, f, a, c);
    if (r === 'parry') parried++;
    if (r === 'hurt') D.hurt();
    clean &&= r === 'parry' || (r === 'dodge' && c.grade === 'perfect');
    if (p.isDown) {
      f.acting = false;
      return;
    }
    // 次の1撃までの短い振り抜き
    const next = cues[i + 1]?.at ?? c.at + 0.5,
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
      run(F, f, F.clock - cues[0].at, x0, z0, fx, fz);
      f.model.pose('rush', f.t, 20);
      D.step();
    });
  F.phase = 'watch';
  if (clean && f.whiffed(a)) {
    w.crash(f.x, f.z, 0);
    f.crumble();
  }
  f.acted(a);
  if (parried && f.alive) yield* counter(F, f, a, parried, D);
  p.ward(false);
  yield* retreat(F, f, D);
  f.acting = false;
}

/** 敵の動き。k は振りかぶりの進み、t は当たる瞬間からの秒 */
function attackPose(f: Foe, a: FoeAct, ref: SwingRef, i: number): (k: number, t: number, wind: number) => void {
  const m = f.model;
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
  if (a.kind === 'shout') return (_, t) => m.pose(t < -0.12 ? 'inhale' : 'shout', f.t, 18);
  const use: SwingRef = a.kind === 'quake' ? 'dive' : a.kind === 'beam' ? 'push' : ref,
    b = bladeOf(use),
    { lead } = timeOf(b);
  return (_, t, wind) => {
    if (t >= 0) {
      m.pose(`swing:${use}`, Math.min(b.s.post, t * b.s.rate), 24);
      return;
    }
    // 振りかぶりは長く、振り始めたら元の速さ。当たる瞬間の勢いは変えない
    const q = Math.min(1, -t / wind),
      n = Math.max(1, wind / lead);
    m.pose(`swing:${use}`, -b.s.pre * (1 - (1 - q) ** n), 24);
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
  f.x = x0 + Math.sin(a) * go;
  f.z = z0 + Math.cos(a) * go;
  if (Math.random() < 0.4) F.w.fx.dust(f.x, f.z, a + Math.PI);
}
function throwPaper(F: Fight, f: Foe, sec: number) {
  const { p } = F,
    s = rand(-1.6, 1.6);
  audio.sfx('paper');
  for (let i = 0; i < (f.isBoss ? 3 : 1); i++)
    F.bolts.fire(
      'paper',
      [f.x + Math.sin(f.dir) * 0.6, 1.4 * Math.max(1, f.model.height / 2.4), f.z + Math.cos(f.dir) * 0.6],
      () => [p.x, 1.25, p.z],
      Math.max(0.05, sec),
      s + (i - 1) * (f.isBoss ? 1.4 : 0),
      0.3,
      1.1,
    );
}
/** 当たる瞬間の光と音 */
function strikeFx(F: Fight, f: Foe, a: FoeAct, el: Element, i: number) {
  const { p, w } = F,
    B = w.fx.blaze;
  if (a.kind === 'swing') {
    audio.sfx('swingHeavy');
    B.slash(f.x, 1.15, f.z, f.dir, 1.9, 1.3, i % 2 ? -0.5 : 0.5, el, 0.24, 0.6);
  } else if (a.kind === 'beam') {
    audio.sfx('special');
    B.beam(f.x + Math.sin(f.dir) * 0.7, 1.2, f.z + Math.cos(f.dir) * 0.7, f.dir, 9, 0.42, el, 0.35);
    B.flare(p.x, 1.2, p.z, 2, el, 0.3);
    w.fx.punch(0.4);
  } else if (a.kind === 'quake' || a.kind === 'shout' || a.kind === 'final') {
    const big = a.kind === 'final' ? 7 : 4.4;
    audio.sfx(a.kind === 'shout' ? 'shout' : 'heavy');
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

/** 押したタイミングで、受けるダメージが決まる */
function settle(F: Fight, f: Foe, a: FoeAct, c: Cue): 'parry' | 'dodge' | 'hurt' {
  const { p, w } = F,
    g = c.grade,
    dmg = a.dmg * f.power * GUARD.might;
  if (g && g !== 'miss' && c.press === 'parry' && !a.heavy) {
    if (g === 'perfect') {
      w.fx.blaze.flare(p.x + Math.sin(p.dir) * 0.6, 1.3, p.z + Math.cos(p.dir) * 0.6, 1.8, p.element, 0.25);
      w.fx.blaze.sparks(p.x + Math.sin(p.dir) * 0.6, 1.3, p.z + Math.cos(p.dir) * 0.6, 22, p.element, 9);
      w.fx.hitStop(0.07);
      w.fx.slow(0.35, 0.16);
      w.fx.punch(0.4);
      audio.sfx('guard');
      audio.sfx('perfect');
      vibrate(25);
      p.addGauge(ZEAL.parry * p.arm.gauge);
      F.opened = true;
      w.events.tutorial('parry');
      return 'parry';
    }
    audio.sfx('guard');
    w.fx.spark(p.x, 1.3, p.z, 8, 0xffffff);
    p.receive(dmg * GUARD.chip, f.x, f.z, F.guarding);
    return 'dodge';
  }
  if (g && g !== 'miss' && c.press !== 'parry') {
    p.addGauge((g === 'perfect' ? ZEAL.dodge : ZEAL.dodge * 0.4) * p.arm.gauge);
    w.events.tutorial('dodge');
    if (g === 'perfect') {
      w.fx.ring(p.x, p.z, 2.6, 0x60f0ff, 0.45);
      w.fx.slow(0.3, 0.16);
      audio.sfx('perfect');
      F.opened = true;
    } else p.receive(dmg * GUARD.brush, f.x, f.z, F.guarding);
    return 'dodge';
  }
  if (g && a.heavy && c.press === 'parry') w.events.popup(TEXT.noParry, p.x, 2.8, p.z, 'bad');
  p.receive(dmg * (!g ? 1 : c.press === 'parry' ? GUARD.foul : GUARD.graze), f.x, f.z, F.guarding);
  if (a.root && !p.isDown) {
    F.delay(AILMENT.root);
    w.events.toast(TEXT.rootedTip, 1.4);
  }
  if (a.drain) {
    p.gauge = Math.max(0, p.gauge - a.drain);
    w.events.popup(TEXT.gaugeCut, p.x, 2.9, p.z, 'bad');
  }
  return 'hurt';
}

/** 受け流しからの切り返し。飛び道具は打ち返す */
function* counter(F: Fight, f: Foe, a: FoeAct, n: number, D: Defence): Script {
  const { p, w } = F,
    S = STYLES[p.styleId],
    far = S.far || a.kind === 'shot',
    ref: SwingRef = far && !S.far ? 'whirl' : S.chase[0].hits[0],
    b = bladeOf(ref),
    t = timeOf(b, 1.15),
    boost = (1 + 0.25 * (n - 1)) * (F.buffs.ward ? BUFFS.ward.value : 1),
    at = F.clock + t.lead;
  F.director.play(SHOTS.parry, p, f);
  F.engage([f]);
  p.blade = b;
  w.events.move(TEXT.counter, true);
  const x0 = p.x,
    z0 = p.z,
    d = Math.max(0, Math.hypot(f.x - x0, f.z - z0) - f.radius - 0.9);
  while (F.clock < at) {
    const k = ease(1 - (at - F.clock) / t.lead);
    p.dir = dirTo(x0, z0, f.x, f.z);
    if (!far) {
      p.x = x0 + Math.sin(p.dir) * d * k;
      p.z = z0 + Math.cos(p.dir) * d * k;
    }
    p.model.pose(`swing:${ref}`, (F.clock - at) * t.rate, 26);
    yield;
  }
  p.arc(b, true);
  if (far) F.bolts.fire(S.chase[0].shot?.kind ?? 'paper', [p.x, 1.3, p.z], () => [f.x, 1.3, f.z], 0.14, 0, 0.2, 1.4);
  F.later(far ? 0.14 : 0, () => {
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
  });
  yield* F.wait(t.tail, () => p.model.pose(`swing:${ref}`, (F.clock - at) * t.rate, 26));
  p.blade = null;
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
  const { w, p } = F,
    x0 = f.x,
    z0 = f.z,
    d = Math.hypot(f.home.x - x0, f.home.z - z0);
  // 星札の陣は、襲ってきた相手を切る
  if (F.buffs.orbit && f.alive && Math.hypot(p.x - x0, p.z - z0) < 4) {
    w.fx.blaze.circle(p.x, 0.4, p.z, 1.8, p.element, 0.4, 5);
    p.land(f, f, { dmg: BUFFS.orbit.value, sx: p.x, sz: p.z, knock: 2, crush: 1, heavy: false });
  }
  if (!f.alive) {
    if (w.living.length) yield* F.wait(0.35, () => D.step());
    return;
  }
  if (f.state === 'down') {
    f.acting = false;
    yield* F.wait(0.5, () => D.step());
    return;
  }
  if (d < 0.2) {
    yield* F.wait(0.22, () => {
      f.model.pose(f.idlePose, f.t, 14);
      D.step();
    });
    return;
  }
  const big = f.radius > 1;
  yield* F.wait(Math.min(0.62, 0.3 + d * 0.05), (k) => {
    const e = ease(k);
    f.x = lerp(x0, f.home.x, e);
    f.z = lerp(z0, f.home.z, e);
    if (!big) f.y = 4 * Math.min(0.7, d * 0.1) * k * (1 - k);
    f.dir = f.dirToPlayer;
    f.model.pose(big ? f.idlePose : 'hop', big ? f.t : k * 0.6, 20);
    D.step();
  });
  f.y = 0;
}

/** 攻撃ではない手番：息を吸う、仲間を呼ぶ、数え上げる */
function* prelude(F: Fight, f: Foe, a: FoeAct): Script {
  const { p, w } = F;
  F.director.play(SHOTS.menace, f, p);
  audio.sfx(a.kind === 'breath' ? 'inhale' : a.kind === 'call' ? 'shout' : 'warn');
  const stand = () => {
    p.model.pose(p.style.stance, w.time, 14);
  };
  if (a.kind === 'call') {
    yield* F.wait(a.beats[0] * 0.6, () => {
      f.model.pose('shout', f.t, 16);
      stand();
    });
    for (let i = 0; i < Math.min(2, w.slotsLeft); i++) {
      const m = new Mob(w, pick(['ghost', 'phone']), i ? 2.9 : -2.9, -2.6, 1 + i);
      m.lv = f.lv;
      m.power = f.power;
      m.maxHp = m.hp = Math.round(m.hp * (0.6 + f.lv * 0.05));
      m.model.mirror(true);
      m.sync(0);
      w.foes.push(m);
      w.fx.blaze.pillar(m.x, m.z, 0.7, 4, glow(f), 0.6);
    }
  }
  yield* F.wait(0.75, () => {
    f.model.pose(a.kind === 'call' ? 'shout' : a.kind === 'breath' ? 'inhale' : f.idlePose, f.t, 14);
    w.fx.blaze.aura(f.x, 0, f.z, glow(f), 0.8, 2);
    if (a.kind === 'count') w.fx.addShake(0.12);
    stand();
  });
}
