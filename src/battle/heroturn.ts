import { audio } from '../audio/audio';
import { GIFT } from '../config/arms';
import { TEXT } from '../config/dialogue';
import { STYLES, type MoveDef } from '../config/moves';
import { CASTING } from '../config/orbs';
import { bladeOf, timeOf, type Blade, type SwingRef } from '../config/swings';
import { GAP, GRADE, HOME, STEP, ZEAL } from '../config/turns';
import { dirTo, lerp, rand } from '../core/math';
import type { Spell } from '../life/orbs';
import { SHOTS } from '../render/director';
import { stride } from '../render/motion';
import type { Fight, Script } from './fight';
import type { Foe } from './foe';
import type { Cue } from './judge';

/** 技の中の1撃 */
interface Beat {
  m: MoveDef;
  ref: SwingRef;
  b: Blade;
  /** 当たる時刻と、その前後の長さ */ at: number;
  lead: number;
  tail: number;
  rate: number;
  cue: Cue;
  /** その技の最後の1撃 */ close: boolean;
  /** 追撃の番号。0 は追撃ではない */ chase: number;
}
const ease = (k: number) => k * k * (3 - 2 * k),
  mulOf = (c: Cue) => (c.grade ? GRADE[c.grade] : GRADE.none);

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

/** 攻撃と技。振りの並びに沿って動き、当たる瞬間ごとにタイミングを判定する */
export function* performMoves(F: Fight, moves: MoveDef[], f: Foe, tech: boolean): Script {
  const { p, w } = F,
    S = STYLES[p.styleId],
    // 連続技を増やしても1撃は軽くしすぎない
    quick = S.quick * (p.flowing ? GIFT.flow.speed : 1),
    gap = GAP[p.styleId] + Math.min(1.1, f.radius) + (S.far ? 0 : p.arm.reach * 0.3),
    foes = () => w.living,
    all = moves.some((m) => m.area === 'all'),
    wide = 1 + p.arm.reach * 0.6,
    beats: Beat[] = [],
    put = (m: MoveDef, chase = 0) =>
      m.hits.forEach((ref, i) => {
        const b = bladeOf(ref),
          t = timeOf(b, quick),
          last = beats[beats.length - 1],
          at = last
            ? last.at + last.tail + t.lead
            : F.clock + dashTime(Math.hypot(f.x - p.x, f.z - p.z) - gap) + 0.12 + t.lead;
        beats.push({ m, ref, b, at, ...t, close: i === m.hits.length - 1, chase, cue: F.judge.add(at, 'hit', wide) });
      });
  F.phase = 'attack';
  F.engage(all ? foes() : [f]);
  moves.forEach((m) => put(m));
  const base = beats.length,
    side = Math.random() < 0.5 ? 1 : -1;
  w.events.move(moves[0].name, true);
  F.director.play(S.far ? SHOTS.aim[0] : SHOTS.dash, p, f, side);
  yield* dashTo(F, f, gap);

  let clean = true;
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
    if (final && (tech || q.chase || q.m.word)) F.director.play(all && !S.far ? SHOTS.wide : SHOTS.last, p, f, -side);
    else if (i % 2 === (S.far ? 1 : 0)) {
      const L = S.far ? SHOTS.aim : SHOTS.hits;
      F.director.play(L[(i >> 1) % L.length], p, f, (i >> 1) % 2 ? -side : side);
    }
    const x0 = p.x,
      z0 = p.z,
      turn0 = p.dir,
      start = F.clock,
      span = Math.max(0.02, q.at - start);
    p.blade = q.b;
    let swung = false;
    while (F.clock < q.at) {
      const t = (F.clock - q.at) * q.rate,
        a = dirTo(x0, z0, f.x, f.z),
        k = Math.min(1, (F.clock - start) / span),
        e = S.far ? ease(k) : stride(q.ref, Math.max(-s.pre, t), s.pre),
        d = Math.hypot(f.x - x0, f.z - z0) - gap;
      // 相手が下がった分だけ、振りの踏み込みで追いつく
      const go = S.far ? d * 0.5 : d;
      p.x = x0 + Math.sin(a) * go * e;
      p.z = z0 + Math.cos(a) * go * e;
      p.dir = turn0;
      p.face(a, 18 * (F.clock - start));
      p.model.pose(`swing:${q.ref}`, t, 26);
      if (!swung && t > -0.16) {
        swung = true;
        if (!s.shot) audio.sfx(q.m.crush >= 3 ? 'swingHeavy' : 'swing');
      }
      yield;
    }
    if (q.chase === 3) f.juggle(false);
    blow(F, q, f, final, tech);
    const end = q.at + q.tail * (final ? 1.5 : 1);
    while (F.clock < end) {
      p.model.pose(`swing:${q.ref}`, (F.clock - q.at) * q.rate, 26);
      if (S.far) p.face(dirTo(p.x, p.z, f.x, f.z), 6 * F.dt);
      yield;
      // 全て PERFECT なら、追撃が続く
      if (i === beats.length - 1 && F.clock > q.at + q.tail * 0.45 && q.chase < 3) {
        clean &&= beats.every((r) => r.cue.grade === 'perfect');
        if (!clean || !w.living.length) continue;
        const n = q.chase + 1;
        put(S.chase[n - 1], n);
        f.juggle(true);
        w.events.popup(`${TEXT.just} ${n}`, p.x, 2.8, p.z, 'perfect');
        audio.sfx('perfect');
        w.fx.ring(p.x, p.z, 2 + n * 0.5, p.element.b, 0.4);
        w.events.tutorial('chase');
        break;
      }
    }
  }
  p.blade = null;
  for (const o of w.foes) o.juggle(false);
  F.phase = 'watch';
  if (w.living.length) F.director.play(SHOTS.after, p, f, side);
  // 振り抜きから、流れるように離れる
  yield* F.wait(0.12);
  if (!w.living.length) return;
  yield* goHome(F);
  F.opened = false;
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
  const strike = (mul: number, part: number, last: boolean, extra = false) => {
    for (const [o, k] of targets) {
      if (!o.alive) continue;
      p.land(o, o, {
        dmg: (m.dmg / n) * mul * k * share,
        sx: p.x,
        sz: p.z,
        knock: last ? (final ? 9 : big ? 5.5 : 3.2) : 0.8,
        crush: extra ? 0 : ((m.crush * (q.cue.grade === 'perfect' ? 1.5 : 1)) / n) * k,
        heavy: big && last,
        down: last && ((final && (tech || !!m.word)) || q.chase === 3),
        sharp: q.cue.grade === 'perfect' && !extra && last,
        word: last && o === f && q.close ? m.word : undefined,
        stop: last ? undefined : 0,
        quiet: extra,
        sure: F.opened && p.gift('opener'),
      });
    }
    if (part === n - 1 && last && !extra) finish();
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
      strike(mulOf(q.cue) * (split ? GIFT.split + 0.3 / (n + 1) : 1), Math.min(i, n - 1), i >= n - 1);
      if (i) p.arc(b, false, i);
    });
  p.addGauge((q.cue.grade ? ZEAL[q.cue.grade] : ZEAL.none) * p.arm.gauge * (tech ? 0.5 : 1));
  // 当たった直後に押したときも、その分の威力を足す
  if (!q.cue.grade)
    F.when(q.cue, (c) => {
      const more = mulOf(c) - GRADE.none;
      if (more > 0 && c.grade !== 'miss') {
        F.later(Math.max(0, fly - 0.05), () => strike(more * n, 0, false, true));
        w.fx.punch(0.25);
        p.addGauge(ZEAL[c.grade!] * p.arm.gauge * 0.6);
      }
    });
  else if (q.cue.grade === 'perfect') w.fx.punch(0.22);
  if (q.cue.grade !== 'miss' && q.cue.grade) w.events.tutorial('timing');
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
      audio.sfx(d.kind === 'bullet' || d.kind === 'slug' ? 'shoot' : d.kind === 'rock' ? 'heavy' : 'paper');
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

/** 魔法。詠唱の終わりに合わせて押すと、威力が上がる */
export function* castMagic(F: Fight, s: Spell, f: Foe): Script {
  const { p, w } = F,
    at = F.clock + 0.95;
  F.cools.set(s.uid, w.practice ? 0 : p.magic.waitOf(s) + 1);
  F.phase = 'attack';
  F.engage(w.living);
  const c = F.judge.add(at, 'hit', 1.1);
  w.events.move(s.name, true);
  F.director.play(SHOTS.parry, p, f);
  audio.sfx('charge');
  if (s.el) w.fx.blaze.circle(p.x, 0, p.z, 1.7, s.el, 1.1, 2);
  while (F.clock < at) {
    const k = 1 - (at - F.clock) / 0.95;
    p.model.pose(k < 0.78 ? 'cheer' : 'cast', k < 0.78 ? w.time : ((k - 0.78) / 0.22) * CASTING.at, 20);
    yield;
  }
  let sent = false;
  const send = () => {
    if (sent) return;
    sent = true;
    p.magic.cast(s, f.alive ? f : null, mulOf(c) / GRADE.good);
    w.fx.punch(c.grade === 'perfect' ? 0.5 : 0.25);
    p.addGauge((c.grade ? ZEAL[c.grade] : 1) * p.arm.gauge);
  };
  if (c.grade) send();
  else F.when(c, send);
  if (s.el) F.director.play(SHOTS.wide, p, f);
  yield* F.wait(0.42, (k) => {
    p.model.pose('cast', CASTING.at + k * 0.3, 20);
    if (F.clock > at + 0.13) send();
  });
  send();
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
