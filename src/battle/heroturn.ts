import { audio } from '../audio/audio';
import { GIFT } from '../config/arms';
import { TEXT } from '../config/dialogue';
import { STYLES, type MoveDef } from '../config/moves';
import { CASTING } from '../config/orbs';
import { bladeOf, timeOf, type Blade, type SwingRef } from '../config/swings';
import { BARE, FLING, GAP, GRAND, HOME, POWER, STEP, ZEAL } from '../config/turns';
import { dirTo, lerp, rand } from '../core/math';
import type { Spell } from '../life/orbs';
import { SHOTS } from '../render/director';
import { stride } from '../render/motion';
import type { Fight, Script } from './fight';
import type { Foe } from './foe';

/** 技の中の1撃 */
interface Beat {
  m: MoveDef;
  ref: SwingRef;
  b: Blade;
  /** 当たる時刻と、その前後の長さ */ at: number;
  lead: number;
  tail: number;
  whip: number;
  read: (t: number) => number;
  /** その技の最後の1撃 */ close: boolean;
  /** 追撃の番号。0 は追撃ではない */ chase: number;
  /** 振りかぶって止まる秒数。0 なら流れのまま打つ */ hold: number;
  /** 跳び上がる高さ */ jump: number;
}
const ease = (k: number) => k * k * (3 - 2 * k),
  /** 上へ打ち上げる振り */ RISING = /^(flip|upper|rise)/;

const dashTime = (m: number) => (m < 0.5 ? 0 : Math.min(STEP.dash.max, STEP.dash.base + m * STEP.dash.perM));
/** 走り込む。相手の手前 gap で止まる */
function* dashTo(F: Fight, f: Foe, gap: number): Script {
  const { p, w } = F,
    x0 = p.x,
    z0 = p.z,
    d = Math.hypot(f.x - x0, f.z - z0);
  p.dir = dirTo(x0, z0, f.x, f.z);
  if (d - gap < 0.5) return;
  // 遠いほど長く走り、出だしと止まり際をなめらかにする
  const sec = dashTime(d - gap);
  let g = 0;
  audio.sfx('dodge');
  w.fx.dust(p.x, p.z, p.dir + Math.PI);
  yield* F.wait(sec, (k) => {
    const e = ease(k ** 0.86),
      go = (d - gap) * e;
    p.x = x0 + Math.sin(p.dir) * go;
    p.z = z0 + Math.cos(p.dir) * go;
    p.model.pose('rush', w.time, 22);
    if ((g -= F.dt) <= 0) {
      g = 0.06;
      w.fx.blaze.ghost(p.model, p.element, 0.24);
    }
  });
}
/** 後ろ宙返りで、元の位置へ戻る */
export function* goHome(F: Fight): Script {
  const { p } = F,
    x0 = p.x,
    z0 = p.z,
    d = Math.hypot(HOME.x - x0, HOME.z - z0);
  if (d < 0.25) return;
  const flip = d > 1.4,
    sec = flip ? STEP.back + Math.min(0.25, d * 0.035) : 0.3,
    look = F.target.alive ? F.target : null;
  if (flip) audio.sfx('dodge');
  yield* F.wait(sec, (k) => {
    const e = ease(k);
    p.x = lerp(x0, HOME.x, e);
    p.z = lerp(z0, HOME.z, e);
    p.y = flip ? 4 * 0.5 * k * (1 - k) : 0;
    if (look) p.face(dirTo(p.x, p.z, look.x, look.z), 9 * F.dt);
    p.model.pose(flip ? 'dodgeBack' : 'walk', flip ? k * 0.78 : F.w.time, 26);
  });
  p.y = 0;
}

/** 攻撃と技。振りの並びに沿って動き、締めの後は、運がよければ追撃が続く */
export function* performMoves(F: Fight, moves: MoveDef[], f: Foe, tech: boolean): Script {
  const { p, w } = F,
    S = STYLES[p.styleId],
    // 連続技を増やしても1撃は軽くしすぎない
    quick = S.quick * (p.flowing ? GIFT.flow.speed : 1),
    // 素手と蹴りは、その技の手足が届く所まで踏み込む。武器は長さで決まる
    bare = p.styleId === 'fists' || p.styleId === 'legs',
    gapOf = (ref: SwingRef, f: Foe) =>
      bare
        ? Math.max(BARE.min, p.model.ahead(`swing:${ref}`) + BARE.skin) +
          Math.max(0, Math.min(1.1, f.radius) - BARE.body)
        : GAP[p.styleId] + Math.min(1.1, f.radius) + (S.far ? 0 : p.arm.reach * 0.3),
    gap = gapOf(moves[0].hits[0], f),
    foes = () => w.living,
    all = moves.some((m) => m.area === 'all'),
    beats: Beat[] = [],
    put = (m: MoveDef, chase = 0) =>
      m.hits.forEach((ref, i) => {
        const b = bladeOf(ref),
          t = timeOf(b, quick),
          close = i === m.hits.length - 1,
          // 技の締め、攻撃の最後、追撃の最後は、ためて打つ
          grand = close && (tech || (chase ? chase === 3 : m === moves[moves.length - 1])),
          hold = !grand ? 0 : S.far ? GRAND.hold.far : tech || chase ? GRAND.hold.tech : GRAND.hold.chain,
          slam = grand && !S.far && !b.s.air && !b.s.thrust && (m.crush >= 3 || !!m.ring),
          jump = slam ? Math.min(GRAND.jump.max, GRAND.jump.base + m.crush * GRAND.jump.perCrush) : 0,
          last = beats[beats.length - 1],
          at = last
            ? last.at + last.tail + t.lead + hold
            : F.clock + dashTime(Math.hypot(f.x - p.x, f.z - p.z) - gap) + 0.12 + t.lead + hold;
        beats.push({ m, ref, b, at, ...t, close, chase, hold, jump });
      });
  F.phase = 'attack';
  F.engage(all ? foes() : [f]);
  w.events.move(moves[0].name, true);
  if (tech) yield* declare(F, moves[0].hits[0], f);
  moves.forEach((m) => put(m));
  const base = beats.length,
    side = Math.random() < 0.5 ? 1 : -1;
  F.director.play(S.far ? SHOTS.aim[0] : SHOTS.dash, p, f, side);
  yield* dashTo(F, f, gap);

  let asked = -1;
  for (let i = 0; i < beats.length; i++) {
    const q = beats[i],
      { s } = q.b,
      final = i === beats.length - 1 && i >= base - 1;
    // 打つ途中で倒れたら、残った相手へ向き直る
    if (!f.alive) {
      const next = foes()[0];
      if (!next) break;
      F.target = f = next;
      F.engage(all ? foes() : [f]);
    }
    if (i && q.m !== beats[i - 1].m) w.events.move(q.m.name, false);
    // カメラ：2撃ごとに切り替え、締めは低く寄る
    if (q.hold) F.director.play(q.jump ? SHOTS.hang : SHOTS.brace, p, f, 1);
    else if (final && (tech || q.chase || q.m.word))
      F.director.play(all && !S.far ? SHOTS.wide : SHOTS.last, p, f, -side);
    else if (i % 2 === (S.far ? 1 : 0)) {
      const L = S.far ? SHOTS.aim : SHOTS.hits;
      F.director.play(L[(i >> 1) % L.length], p, f, (i >> 1) % 2 ? -side : side);
    }
    const x0 = p.x,
      z0 = p.z,
      turn0 = p.dir,
      start = F.clock,
      near = gapOf(q.ref, f),
      span = Math.max(0.02, q.at - start);
    p.blade = q.b;
    let swung = false,
      freed = false,
      g = 0;
    // 止まる姿勢の時刻と、そこから当たるまでの秒数
    const free = q.whip;
    while (F.clock < q.at) {
      const rem = q.at - F.clock,
        // 振りかぶり → 止まる → 振り抜き
        // 止まっている間も、わずかに引き続ける
        creep = q.hold ? s.pre * 0.14 * ease(Math.min(1, Math.max(0, (rem - free) / (q.hold + 0.12)))) : 0,
        t = q.read(!q.hold || rem <= free ? -rem : rem < free + q.hold ? -free : q.hold - rem) - creep,
        up = Math.min(1, Math.max(0, 1 - (rem - q.hold - free) / Math.max(0.05, span - q.hold - free))),
        down = Math.min(1, rem / free),
        a = dirTo(x0, z0, f.x, f.z),
        k = Math.min(1, (F.clock - start) / span),
        e = S.far ? ease(k) : stride(q.ref, Math.max(-s.pre, t), s.pre),
        d = Math.hypot(f.x - x0, f.z - z0) - near;
      // 相手が下がった分だけ、振りの踏み込みで追いつく
      let go = S.far ? d * 0.5 : d;
      if (q.hold) {
        const tight = ease(up) * down;
        p.model.brace.low = q.jump ? tight * 0.5 : tight;
        if (q.jump) {
          // 頂点で一瞬浮いて、加速しながら落ちる
          p.y = q.jump * (rem > free ? 1 - (1 - up) ** 2 : 1 - (1 - down) ** 2);
          p.model.brace.tuck = Math.min(1, p.y / q.jump) * down;
        } else if (s.thrust && e > 0) go -= (GRAND.recoil * tight) / Math.max(0.2, e);
        if (!freed && rem <= free) {
          freed = true;
          if (final && all) F.director.play(SHOTS.wide, p, f, -side);
          w.fx.punch(0.45);
          if (!q.jump) w.fx.dust(p.x, p.z, p.dir + Math.PI);
        }
        if (rem < free ? (g -= F.dt) <= 0 : (g -= F.dt) <= 0 && rem < free + q.hold) {
          // 止まる間は光が集まり、振り抜きは残像を引く
          if (rem < free) w.fx.blaze.ghost(p.model, p.element, 0.12);
          else w.fx.blaze.aura(p.x, 0.5 + p.y, p.z, p.element, 0.7, 3);
          g = rem < free ? 0.075 : 0.045;
        }
      }
      p.x = x0 + Math.sin(a) * go * e;
      p.z = z0 + Math.cos(a) * go * e;
      p.dir = turn0;
      p.face(a, 18 * (F.clock - start));
      p.model.pose(`swing:${q.ref}`, t, 26);
      // 風切りのいちばん強い所が、当たる直前に来る
      if (!swung && rem < 0.145) {
        swung = true;
        if (!s.shot) audio.sfx(q.hold || q.m.crush >= 3 ? 'swingHeavy' : 'swing');
      }
      yield;
    }
    if (q.hold) {
      p.y = p.model.brace.low = p.model.brace.tuck = 0;
      if (q.jump) {
        audio.cue('land');
        audio.cue('crack', 0.8);
        w.fx.blaze.crack(p.x + Math.sin(p.dir) * 0.6, p.z + Math.cos(p.dir) * 0.6, 1.2 + q.jump, p.element, 1.3);
        for (let k = 0; k < 4; k++) w.fx.dust(p.x, p.z, p.dir + k * 1.57 + 0.7);
      }
    }
    if (q.chase === 3) f.juggle(false);
    // 当たった瞬間に、見上げる構図へ切り替える
    if (final && !(all && q.hold)) F.director.play(S.far ? SHOTS.last : SHOTS.impact, p, f, -side);
    blow(F, q, f, final, tech);
    const end = q.at + q.tail * (final ? 1.5 : 1) + (final && q.hold ? (tech ? GRAND.keep.tech : GRAND.keep.chain) : 0);
    while (F.clock < end) {
      p.model.pose(`swing:${q.ref}`, q.read(F.clock - q.at), 26);
      if (S.far) p.face(dirTo(p.x, p.z, f.x, f.z), 6 * F.dt);
      yield;
      if (i === beats.length - 1 && F.clock > q.at + q.tail * 0.45 && q.chase < 3) {
        // 続くかどうかを決めるのは1回だけ
        if (asked === i) continue;
        asked = i;
        if (!w.living.length || !F.follows(q.chase, f)) continue;
        const n = q.chase + 1;
        put(S.chase[n - 1], n);
        f.juggle(true);
        // 浮いた相手の全身が入る、引いた構図へ
        F.director.play(SHOTS.chase, p, f, side, 0.22);
        w.events.popup(`${TEXT.just} ${n}`, p.x, 2.8, p.z, 'perfect');
        audio.sfx('perfect');
        w.fx.ring(p.x, p.z, 2 + n * 0.5, p.element.b, 0.4);
        break;
      }
    }
  }
  p.blade = null;
  p.y = p.model.brace.low = p.model.brace.tuck = 0;
  for (const o of w.foes) o.juggle(false);
  F.phase = 'watch';
  if (w.living.length) F.director.play(SHOTS.after, p, f, -side, 0.35);
  // 振り抜きから、流れるように離れる
  yield* F.wait(0.12);
  if (!w.living.length) return;
  // 元の構図へ、切らずに滑らかに戻す
  F.director.play(SHOTS.think, p, F.target.alive ? F.target : foes()[0], 1, 0.8);
  yield* goHome(F);
  F.opened = false;
}

/** 技の名乗り。構えて、武器に光が走る */
function* declare(F: Fight, ref: SwingRef, f: Foe): Script {
  const { p, w } = F,
    s = bladeOf(ref).s;
  F.director.play(SHOTS.open, p, f, 1);
  audio.cue('draw', 0.8);
  audio.sfx('charge');
  w.fx.blaze.circle(p.x, 0, p.z, 1.5, p.element, GRAND.pose + 0.2, 2);
  let g = 0,
    shone = false;
  yield* F.wait(GRAND.pose, (k) => {
    p.face(dirTo(p.x, p.z, f.x, f.z), 14 * F.dt);
    p.model.brace.low = ease(Math.min(1, k * 1.8)) * 0.8;
    p.model.pose(`swing:${ref}`, -s.pre * (1 - 0.25 * ease(k)), 16);
    if ((g -= F.dt) <= 0) {
      g = 0.05;
      w.fx.blaze.aura(p.x, 0.6, p.z, p.element, 0.7, 3);
    }
    if (!shone && k > 0.55) {
      shone = true;
      w.fx.blaze.flare(p.x + Math.sin(p.dir) * 0.3, 1.45, p.z + Math.cos(p.dir) * 0.3, 0.4, p.element, 0.16);
    }
  });
  p.model.brace.low = 0;
}
/** ためた一撃の、体よりずっと大きな光 */
function grandCut(F: Fight, q: Beat, f: Foe) {
  const { p, w } = F,
    B = w.fx.blaze,
    el = p.element,
    tilt = q.b.flip ? -q.b.s.tilt : q.b.s.tilt,
    y = Math.min(1.7, f.model.height * 0.55),
    r = 2.7 + q.m.crush * 0.12;
  if (q.b.s.thrust) {
    B.streak(f.x, y, f.z, 5.5, 0.12, el, 0.34);
  } else {
    B.slash(p.x, 1.15, p.z, p.dir, r, 1.9, tilt, el, 0.42, 0.62);
    F.later(0.04, () => B.slash(p.x, 1.2, p.z, p.dir, r * 0.82, 1.7, tilt + 0.1, el, 0.36, 0.7));
  }
  B.sparks(f.x, y, f.z, 24, el, 13, 1.1);
  w.fx.flash = Math.max(w.fx.flash, 0.16);
  w.fx.punch(0.7);
}

/** 当たる瞬間 */
function blow(F: Fight, q: Beat, f: Foe, final: boolean, tech: boolean) {
  const { p, w } = F,
    { m, b } = q,
    n = m.multi ?? 1,
    big = m.crush >= 3 || !!m.ring || (final && !!m.word),
    split = !tech && final && p.gift('split') ? 1 : 0,
    fly = b.s.shot && m.shot ? m.shot.fly : 0;
  p.arc(b, big);
  if (q.hold && !b.s.shot) grandCut(F, q, f);
  if (b.s.shot && !m.field) volley(F, m, f, fly);
  const others = w.living.filter((o) => o !== f),
    near = [...others].sort((x, y) => Math.hypot(x.x - f.x, x.z - f.z) - Math.hypot(y.x - f.x, y.z - f.z))[0],
    targets: [Foe, number][] = [[f, 1]];
  if (m.area === 'all') for (const o of others) targets.push([o, 1]);
  else if (m.area === 'side' && near) targets.push([near, 0.5]);
  if (tech && m.area !== 'all' && q.close && p.gift('wave'))
    for (const o of others) if (!targets.some((t) => t[0] === o)) targets.push([o, GIFT.wave]);
  // 相手が多いほど、全体への技の1人あたりは軽くする
  const share = m.area === 'all' && targets.length > 1 ? 0.8 : 1;
  const way = final ? (RISING.test(q.ref) ? FLING.launch : FLING.fling) : null;
  const strike = (mul: number, part: number, last: boolean) => {
    for (const [o, k] of targets) {
      if (!o.alive) continue;
      p.land(o, o, {
        dmg: (m.dmg / n) * mul * k * share,
        sx: p.x,
        sz: p.z,
        knock: last ? (way ? way.knock : big ? 5.5 : 3.2) : 0.8,
        lift: last && way ? way.lift : undefined,
        crush: ((m.crush * POWER.crush) / n) * k,
        heavy: big && last,
        down: last && final,
        close: q.close && last,
        word: last && o === f && q.close ? m.word : undefined,
        stop: last ? undefined : 0,
        sure: F.opened && p.gift('opener'),
      });
    }
    if (part === n - 1 && last) finish();
  };
  const finish = () => {
    if (m.field) pressField(F, m, f);
    if (m.ring) {
      w.fx.blaze.slam(f.x, f.z, m.ring, p.element);
      w.fx.punch(0.55);
      w.fx.addShake(0.32);
      w.fx.debris(f.x, f.z, 0.4, 10, 0xd8ccb8);
    }
    w.hitProps(f.x, f.z, 1.2, 30);
    if (tech && final && p.gift('after')) burst(F, f, m);
    if (final && (tech || q.chase)) w.fx.slow(0.22, 0.42);
  };
  for (let i = 0; i < n + split; i++)
    F.later(fly + i * (n > 3 ? 0.05 : 0.07), () => {
      strike(POWER.dmg * (split ? GIFT.split + 0.3 / (n + 1) : 1), Math.min(i, n - 1), i >= n - 1);
      if (i) p.arc(b, false, i);
    });
  p.addGauge(ZEAL.hit * p.arm.gauge * (tech ? 0.5 : 1));
}
/** 弾や札を、当たる時刻に届くように撃つ */
function volley(F: Fight, m: MoveDef, f: Foe, fly: number) {
  const { p, w } = F,
    d = m.shot;
  if (!d) return;
  const from: [number, number, number] = [p.x + Math.sin(p.dir) * 0.75, 1.32 + p.y, p.z + Math.cos(p.dir) * 0.75],
    L = m.area === 'all' ? w.living : [f],
    n = Math.max(d.n, L.length);
  for (let r = 0; r < Math.min(3, m.multi ?? 1); r++)
    F.later(r * 0.06, () => {
      for (let i = 0; i < n; i++) {
        const o = L[i % L.length],
          s = n > 1 ? i / (n - 1) - 0.5 : r % 2 ? 0.2 : -0.2,
          bend = d.kind === 'card' || d.kind === 'orb' ? s * 3.4 : s * 0.5;
        F.bolts.fire(
          d.kind,
          d.kind === 'rock' ? [p.x + s * 3, 2.6 + rand(0, 0.8), p.z + 0.4] : from,
          () => [o.x, Math.min(1.9, o.model.height * 0.6) + o.y, o.z],
          fly,
          bend,
          d.kind === 'rock' ? 0.9 : Math.abs(s) * 0.6,
          d.kind === 'card' && m.crush >= 4 ? 2 : 1,
        );
      }
      if (d.kind === 'bullet' || d.kind === 'slug') {
        w.fx.blaze.flare(from[0], from[1], from[2], d.kind === 'slug' ? 1.3 : 0.7, p.element, 0.12);
        w.fx.spark(from[0], from[1], from[2], 5, 0xfff0a0);
        w.fx.addShake(d.kind === 'slug' ? 0.22 : 0.06);
      }
      if (d.kind === 'slug' && audio.cue('stapler.cannon')) return;
      audio.sfx(d.kind === 'bullet' || d.kind === 'slug' ? 'shoot' : d.kind === 'rock' ? 'swingHeavy' : 'swing');
    });
}
/** 念動：足元に陣を敷き、引き寄せるか押し潰す */
function pressField(F: Fight, m: MoveDef, f: Foe) {
  const { p, w } = F,
    B = w.fx.blaze,
    r = m.area === 'all' ? 4 : 2.6;
  B.circle(f.x, 0, f.z, r, p.element, 0.8, m.field === 'pull' ? -3 : 1);
  if (m.field === 'pull') B.twister(f.x, f.z, r * 0.7, 3.4, p.element, 0.6);
  else B.pillar(f.x, f.z, r * 0.4, 5, p.element, 0.6);
  B.dome(f.x, 0.2, f.z, r, p.element, 0.4);
  w.fx.punch(0.4);
  audio.sfx('heavy');
}
/** 派生能力：技の締めの爆発 */
function burst(F: Fight, f: Foe, m: MoveDef) {
  const { p, w } = F;
  F.later(0.16, () => {
    w.fx.blaze.boom(f.x, f.z, GIFT.after.r, p.element);
    w.fx.punch(0.6);
    audio.sfx('heavy');
    for (const o of w.living)
      p.land(o, o, {
        dmg: Math.max(16, m.dmg * m.hits.length * 0.5) * GIFT.after.rate,
        sx: f.x,
        sz: f.z,
        knock: 3,
        crush: 1,
        heavy: true,
        quiet: true,
      });
  });
}

/** 魔法。詠唱し、放つ */
export function* castMagic(F: Fight, s: Spell, f: Foe): Script {
  const { p, w } = F,
    at = F.clock + 0.95;
  F.cools.set(s.uid, w.practice ? 0 : p.magic.waitOf(s) + 1);
  F.phase = 'attack';
  F.engage(w.living);
  w.events.move(s.name, true);
  F.director.play(SHOTS.parry, p, f);
  audio.sfx('charge');
  if (s.el) w.fx.blaze.circle(p.x, 0, p.z, 1.7, s.el, 1.1, 2);
  while (F.clock < at) {
    const k = 1 - (at - F.clock) / 0.95;
    p.model.pose(k < 0.78 ? 'cheer' : 'cast', k < 0.78 ? w.time : ((k - 0.78) / 0.22) * CASTING.at, 20);
    yield;
  }
  p.magic.cast(s, f.alive ? f : null, 1.1);
  w.fx.punch(0.4);
  p.addGauge(ZEAL.hit * p.arm.gauge);
  if (s.el) F.director.play(SHOTS.wide, p, f);
  yield* F.wait(0.42, (k) => p.model.pose('cast', CASTING.at + k * 0.3, 20));
  F.phase = 'watch';
  while (p.magic.busy) {
    p.model.pose(p.style.stance, w.time, 12);
    yield;
  }
  yield* F.wait(0.45, () => p.model.pose(p.style.stance, w.time, 12));
}

/** 必殺技・奥義。カメラは台本に任せる */
export function* performSpecial(F: Fight, f: Foe): Script {
  const { p, w } = F;
  F.engage(w.living);
  F.director.stop();
  if (!p.startSpecial(f)) return;
  while (p.special) {
    p.t += F.dt;
    if (p.special.update(p.t, F.dt)) p.stopSpecial();
    yield;
  }
  if (!w.living.length) return;
  F.director.play(SHOTS.after, p, f.alive ? f : w.living[0]);
  yield* goHome(F);
}
