import { FINISH_FEEL } from '../config/finish';
import type { FinishPlan } from '../render/finishvfx';
import { Vector3 } from 'three';
import { audio } from '../audio/audio';
import { GIFT } from '../config/arms';
import { STYLES, type MoveDef } from '../config/moves';
import { CASTS, PUNCH, type CastCue, type CastKey, type CastLine } from '../config/esper';
import { STAGES, type Stage } from '../config/acts';
import { canStage, settle, staged, stagedSpecial } from './stage';
import { CRAFT, CRAFTS, type Craft, type CraftHit } from '../config/crafts';
import { VERSES } from '../config/verses';
import { bladeOf, timeOf, type Blade, type SwingRef } from '../config/swings';
import { FLING, GRAND, STANCE, HOME, POWER, STEP, ZEAL } from '../config/turns';
import { clamp, dirTo, lerp, wrap } from '../core/math';
import { SHOTS } from '../render/director';
import { stride } from '../render/motion';
import type { Finisher } from '../player/player';
import { EsperCastController } from './esper';
import type { P3 } from '../render/blaze';
import type { Fight, Script } from './fight';
import type { Foe } from './foe';
import { ARTS, type ArtId } from '../render/arts';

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
  /** 振りかぶって止まる秒数。0 なら流れのまま打つ */ hold: number;
  /** 跳び上がる高さ */ jump: number;
  /** 手付けの1撃 */ craft?: Partial<CraftHit> & {
    back?: boolean;
    stop: number;
    /** 押す向き（rad） */ way?: number;
    /** 倒れた相手を、起こさずに打つ */ lie?: boolean;
  };
}
const ease = (k: number) => k * k * (3 - 2 * k);

/** いまの技（F.verse）の詠唱を、声と字幕に出す */
export function recite(F: Fight) {
  const { p, w } = F,
    v = VERSES[p.styleId][F.verse];
  audio.say(p.hero, `chant-${p.styleId}-${F.verse + 1}`);
  w.events.verse(v.chant, false);
  return v;
}
/** 詠唱と対になる決め台詞。最初の一言が、放つ瞬間に重なる */
function decree(F: Fight) {
  const { p, w } = F;
  audio.say(p.hero, `release-${p.styleId}-${F.verse + 1}`);
  w.events.verse(VERSES[p.styleId][F.verse].release, true);
}
const dashTime = (m: number) => (m < 0.5 ? 0 : Math.min(STEP.dash.max, STEP.dash.base + m * STEP.dash.perM));
/** 走り込む。相手の手前 gap で止まる。blink は、低い姿勢の残像で一瞬に詰める */
export function* dashTo(F: Fight, f: Foe, gap: number, blink = false, brisk = false, fast = 1): Script {
  const { p, w } = F,
    x0 = p.x,
    z0 = p.z,
    d = Math.hypot(f.x - x0, f.z - z0);
  p.dir = dirTo(x0, z0, f.x, f.z);
  if (d - gap < 0.5) return;
  // 遠いほど長く走り、出だしと止まり際をなめらかにする
  const sec = (blink ? GRAND.blink : dashTime(d - gap)) / fast;
  let g = 0;
  audio.sfx('dodge');
  w.fx.dust(p.x, p.z, p.dir + Math.PI);
  yield* F.wait(sec, (k) => {
    // brisk：止まらずに、走る速さのまま次の動きへ渡す
    const e = brisk ? k ** 1.35 : ease(k ** 0.86),
      go = (d - gap) * e;
    p.x = x0 + Math.sin(p.dir) * go;
    p.z = z0 + Math.cos(p.dir) * go;
    if (blink) p.model.brace.low = Math.sin(k * Math.PI) * 0.7;
    p.model.pose('rush', w.time, 22);
    if ((g -= F.dt) <= 0) {
      g = blink ? sec / 5 : 0.06;
      F.cue(() => w.fx.blaze.ghost(p.model, blink ? 0.4 : 0.24));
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

/** 相手の向きから見た、真後ろの立ち位置。少し横へずらし、2人の体が重ならないようにする */
const behindOf = (f: Foe, gap: number, side: number) => {
  const a = f.dir + Math.PI + side * GRAND.slip.off;
  return { a, x: f.x + Math.sin(a) * gap, z: f.z + Math.cos(a) * gap };
};
/** 相手の背後へ回る。残像を引きながら低く弧を描き、正面は横切らない */
function* slipBehind(F: Fight, f: Foe, gap: number, ref: SwingRef): Script {
  const { p, w } = F,
    S = GRAND.slip,
    pre = bladeOf(ref).s.pre,
    from = dirTo(f.x, f.z, p.x, p.z),
    r0 = Math.hypot(p.x - f.x, p.z - f.z),
    // ほかの相手が少ない側を通る
    crowd = (s: number) =>
      w.living.reduce((n, o) => {
        const a = from + (s * Math.PI) / 2;
        return o === f ? n : n + 1 / (0.3 + Math.hypot(f.x + Math.sin(a) * 1.7 - o.x, f.z + Math.cos(a) * 1.7 - o.z));
      }, 0),
    side = crowd(1) <= crowd(-1) ? 1 : -1,
    // 回って来た側の、背中の斜め後ろに出る
    to = behindOf(f, gap, -side),
    sweep = wrap(to.a - from),
    turn = Math.sign(sweep) === side || Math.abs(sweep) < 0.4 ? sweep : sweep + side * Math.PI * 2;
  F.lurking = true;
  audio.sfx('dodge');
  w.fx.dust(p.x, p.z, p.dir + Math.PI);
  F.director.play(SHOTS.lurk, p, f, side);
  let g = 0;
  yield* F.wait(S.sec, (k) => {
    const e = ease(k),
      a = from + turn * e,
      // まず間合いの外側まで寄り、それから背中へ巻き込む
      r = e < 0.5 ? lerp(r0, S.wide, ease(e * 2)) : lerp(S.wide, gap, ease(e * 2 - 1)),
      x = f.x + Math.sin(a) * r,
      z = f.z + Math.cos(a) * r;
    if (Math.hypot(x - p.x, z - p.z) > 0.01) p.dir = dirTo(p.x, p.z, x, z);
    p.x = x;
    p.z = z;
    w.stage.move(p, p.radius);
    p.model.brace.low = Math.sin(k * Math.PI) * 0.7;
    if (k < 0.8) p.model.pose('rush', w.time, 24);
    else {
      p.dir = dirTo(p.x, p.z, f.x, f.z);
      p.model.pose(`swing:${ref}`, -pre, 30);
    }
    if ((g -= F.dt) <= 0) {
      g = S.sec / 6;
      F.cue(() => w.fx.blaze.ghost(p.model, S.ghost));
    }
  });
  p.model.brace.low = 0;
  p.dir = dirTo(p.x, p.z, f.x, f.z);
}
/** 相手に踏み込ませる。k は進み具合（0〜1）。最後の少し前から振りかぶる */
const lure = (f: Foe, x0: number, z0: number, x: number, z: number, gap: number) => {
  const a = dirTo(x0, z0, x, z),
    d = Math.max(0, Math.hypot(x - x0, z - z0) - gap);
  f.enter('act');
  return (k: number) => {
    f.dir = a;
    f.go(x0 + Math.sin(a) * d * ease(k), z0 + Math.cos(a) * d * ease(k));
    if (f.isBoss) f.act(f.idlePose, f.t, 14);
    else if (k < 0.62) f.act('run', f.t, 18);
    else f.act('swing:heavy', -0.4 + 0.16 * ((k - 0.62) / 0.38), 20);
  };
};
/** 攻撃（1撃）と技。振りの並びに沿って動く。光と当たりは、段階に入った合図（p.line）だけで出す */
export function* performMove(F: Fight, m: MoveDef, f: Foe, tech: boolean): Script {
  const { p, w } = F,
    S = STYLES[p.styleId],
    { way } = m,
    behind = way === 'behind',
    counter = way === 'counter',
    quick = S.quick * (m.tempo ?? 1) * (behind ? GRAND.slip.quick : 1) * (p.flowing ? GIFT.flow.speed : 1),
    start0 = Math.hypot(f.x - p.x, f.z - p.z),
    stay = S.far || way === 'stay' || counter,
    // 相手の中心から離れて立つ距離
    gapOf = (ref: SwingRef, f: Foe) =>
      stay
        ? start0
        : behind
          ? clamp(p.reachOf(ref, f.radius), ...GRAND.slip.near)
          : p.reachOf(ref, f.radius) + p.arm.reach * 0.3 + (tech ? 0 : STANCE.arm),
    // 通常攻撃は、拳が届かない間合いで止まって構え、打つ瞬間に踏み込む
    gap = gapOf(m.hits[0], f) + (tech || stay || behind ? 0 : STANCE.step),
    foes = () => w.living,
    all = m.area === 'all',
    psy = p.styleId === 'psy',
    side = Math.random() < 0.5 ? 1 : -1;
  if (psy) p.imbue(m);
  if (tech)
    F.verse = Math.max(
      0,
      S.techs.findIndex((t) => t.name === m.name),
    );
  F.phase = 'attack';
  F.engage(all ? foes() : [f]);
  w.events.move(m.name, true);
  p.line.begin();
  const play = tech && m.stage ? STAGES[m.stage] : null;
  if (play && !(play as Stage).lift) {
    yield* staged(F, m, f, play);
    return;
  }
  if (play) {
    if (!w.living.some((o) => o.isBoss)) {
      yield* staged(F, m, f, play);
      return;
    }
    // 大きな相手は打ち上げられない。全ての一撃を、その場の1振りにまとめる
    m = { ...m, hits: m.hits.slice(0, 1), dmg: m.dmg * m.hits.length, multi: m.hits.length };
  }
  if (m.craft && tech && !f.isBoss) {
    yield* crafted(F, m, f, CRAFTS[m.craft]);
    return;
  }
  if (psy) yield* castMove(F, m, f, tech, side);
  else {
    if (tech) yield* declare(F, m.name, m.hits[0], f);
    // --- 間合いを取る ---
    if (behind) yield* slipBehind(F, f, gap, m.hits[0]);
    else if (counter) {
      F.director.play(SHOTS.parry, p, f, side);
      const go = lure(f, f.x, f.z, p.x, p.z, S.far ? 2.6 : 1.25 + f.radius * 0.5);
      yield* F.wait(GRAND.lure, (k) => {
        go(k);
        p.face(dirTo(p.x, p.z, f.x, f.z), 12 * F.dt);
        p.model.brace.low = ease(k) * 0.5;
        p.model.pose(S.far ? p.stance : 'parry', S.far ? w.time : Math.max(0, k - 0.55) * 0.3, 18);
      });
      p.model.brace.low = 0;
      if (m.omen) {
        // 弾いた瞬間。相手はここで大きくのけぞる
        F.cue(() => {
          art(F, m.omen!, f, 0, 0);
          p.graze(f, p, 1.2, 0.07);
          w.fx.punch(0.4);
          w.fx.addShake(0.3);
        });
        yield* F.wait(0.14, () => p.model.pose('parry', 0.2, 24));
      }
    } else {
      F.director.play(stay ? SHOTS.aim[0] : SHOTS.dash, p, f, side);
      yield* dashTo(F, f, gap, way === 'blink');
    }
    if (m.float) f.juggle(true, m.float);
    // とどめが別にある技では、振りの締めは相手を倒すだけにする
    const tail = tech && m.tail && !f.isBoss ? STAGES[m.tail] : null;
    yield* swings(F, m, f, tech, quick, side, stay, gapOf, !!tail);
    if (tail && f.alive) {
      F.lurking = false;
      p.sheer();
      yield* staged(F, m, f, tail);
      return;
    }
  }
  F.lurking = false;
  p.sheer();
  p.y = p.model.brace.low = p.model.brace.tuck = 0;
  for (const o of w.foes) {
    o.juggle(false);
    if (o.state === 'act') o.enter('idle');
  }
  F.phase = 'watch';
  if (w.living.length) {
    F.director.play(SHOTS.after, p, f, -side, 0.35);
    p.weapon?.held.take();
  }
  // 振り抜きから、流れるように離れる
  yield* F.wait(0.12);
  if (!w.living.length) return;
  // 元の構図へ、切らずに滑らかに戻す
  F.director.play(SHOTS.think, p, F.target.alive ? F.target : foes()[0], 1, 0.8);
  yield* goHome(F);
  F.opened = false;
}

/** 手付けの技（config/crafts.ts）。1本の時計で、姿勢・当たり・カメラを進め、当たる瞬間には切り替えない */
function* crafted(F: Fight, m: MoveDef, f: Foe, c: Craft): Script {
  const { p, w } = F,
    D = F.director,
    S = SHOTS.craft,
    // 相手の立ち位置に近づきすぎない。体の大きい相手には、その分だけ離れる
    gap = c.gap + Math.max(0, f.radius - 0.42);
  yield* vow(F, m.name, f, false, c.fast);
  D.play(S.run, p, f, 1);
  yield* dashTo(F, f, gap + c.run, false, true, c.fast);
  p.dir = dirTo(p.x, p.z, f.x, f.z);
  // 体は後ろに残したまま、立ち位置だけを進める。続きの一歩は、手付けの動きが踏む
  p.x += Math.sin(p.dir) * c.run;
  p.z += Math.cos(p.dir) * c.run;

  const start = F.clock,
    last = c.hits[c.hits.length - 1];
  arm(F, m, () => f, last.at, last.whip, {
    STRIKE: () => audio.say(p.hero, `release-${p.styleId}-${F.verse + 1}`),
    BURST: accent(F, m, () => f, 0),
  });
  for (const [i, h] of c.hits.entries()) {
    const ref = m.hits[i],
      close = h === last,
      from = i ? c.hits[i - 1].at + 0.12 : 0,
      to = close ? c.end : h.at + 0.12,
      lead = h.at - from,
      tail = to - h.at,
      q: Beat = {
        m,
        ref,
        b: bladeOf(ref),
        at: start + h.at,
        lead,
        tail,
        whip: h.whip,
        read: (t) => t,
        close,
        hold: 0,
        jump: 0,
        craft: h,
      };
    if (close) D.play(S.coil, p, f, 1, 0.16);
    else D.play(S.gut, p, f, 1, 0.12);
    p.limb = h.by;
    p.line.begin({
      STRIKE: () => {
        audio.sfx(close ? 'swingHeavy' : 'swing');
        w.fx.dust(p.x, p.z, p.dir + Math.PI);
        if (close) D.play(S.knee, p, f, 1, 0.1);
      },
      IMPACT: () => {
        blow(F, q, i, f, true, 0);
        if (!close) return;
        F.later(0.05, () => D.play(S.send, p, f, 1, 0.3));
        F.later(CRAFT.verse, () => w.events.verse(VERSES[p.styleId][F.verse].release, true));
      },
    });
    while (F.clock < start + to) {
      const t = F.clock - start;
      p.strike(ref, q.b, t - h.at, 0, q);
      p.model.load = 0;
      p.model.pose(`key:${c.keys}`, t, 40);
      yield;
    }
  }
  p.sheer();
  F.phase = 'watch';
  if (!w.living.length) return;
  yield* leap(F);
  F.opened = false;
}
/** 名乗り。その技の詠唱を入れる。顔のカットインは初めての1回だけ */
export function* vow(F: Fight, name: string, f: Foe, brief = false, fast = 1): Script {
  const { p, w } = F,
    V = CRAFT.vow,
    // 技の途中に自分のカットインがあるなら、ここでは構えるだけにする
    first = !F.vowed && !brief,
    all = first ? V.first / fast + V.cutin : V.again / fast;
  if (!brief) F.vowed = true;
  F.director.play(SHOTS.craft.vow, p, f, 1);
  // 詠唱は技ごとに違うので、毎回唱える。S.own の技は、呼ぶ側で唱え終えている
  const v = brief ? null : recite(F);
  audio.cue('draw', 0.8);
  audio.sfx('charge');
  // 足元の陣は描かない。踏みしめた床から、土ぼこりが低く広がる
  w.fx.ring(p.x, p.z, 1.6);
  // 銃を振り上げる途中を見せない。カメラの切り替えに合わせて、初めから真っ直ぐ構えておく
  if (p.styleId === 'stapler') p.model.pose('key:hold', 0, 999);
  let cut = false;
  yield* F.wait(all, (k) => {
    const t = k * all;
    p.line.step(t - all - 1, 0.5, 1);
    p.face(dirTo(p.x, p.z, f.x, f.z), 14 * F.dt);
    // 銃は、振らずに、相手へまっすぐ向けたまま名乗る
    p.model.pose(p.styleId === 'stapler' ? 'key:hold' : 'key:vow', t, 24);
    if (!v || !first || cut || t < V.first / fast) return;
    cut = true;
    audio.sfx('inhale');
    if (p.line.open('cutin')) w.events.cutin(name, v.chant, p.hue, V.cutin);
  });
}
/** 飛びのいた所で切り替え、構えの位置から始める。戻る体で画面をふさがない */
function* leap(F: Fight): Script {
  const { p, w } = F,
    x0 = p.x,
    z0 = p.z,
    a = p.dir;
  audio.sfx('dodge');
  yield* F.wait(CRAFT.back, (k) => {
    const d = ease(k) * 1.3;
    p.x = x0 - Math.sin(a) * d;
    p.z = z0 - Math.cos(a) * d;
    p.y = Math.max(0, Math.sin((k - 0.35) * 2.4)) * 0.14;
    p.model.pose('key:hop', k * CRAFT.back, 30);
  });
  p.x = HOME.x;
  p.z = HOME.z;
  p.y = 0;
  const f = F.target.alive ? F.target : w.living[0];
  p.dir = dirTo(p.x, p.z, f.x, f.z);
  // 切り替えに隠れて、構えへ移り切る
  p.model.pose(p.stance, w.time, 999);
  F.director.play(SHOTS.think, p, f, 1);
  yield;
}

/** 締めの光を仕掛ける。hit は当たるまでの秒、strike は放ってから届くまでの秒。以後は FinishVFXRunner が進める */
export function arm(
  F: Fight,
  m: MoveDef,
  f: () => Foe,
  hit: number,
  strike: number,
  on: FinishPlan['on'],
  duck: number = FINISH_FEEL.duck.tech,
  bare = false,
) {
  const { p, w } = F,
    spec = m.finishVfxPreset;
  if (!spec) return;
  const mid = (o: Foe): P3 => ({ x: o.x, y: o.y + Math.min(1.5, o.model.height * 0.55), z: o.z });
  w.fx.finish.arm(
    {
      spec,
      hit,
      antic: 0.55,
      strike: Math.max(0.01, strike - FINISH_FEEL.squeeze),
      impact: FINISH_FEEL.impact,
      rest: FINISH_FEEL.rest,
      duck,
      on,
      bare,
    },
    {
      el: p.element,
      hand: () => source(F, p.blade),
      foes: () => (m.area === 'all' ? [f(), ...w.living.filter((o) => o !== f())] : [f()]).map(mid),
    },
  );
}
/** 締めが当たるまでの、手元を離れてからの秒数 */
const travel = (m: MoveDef, psy: boolean, shoot: boolean) =>
  (psy ? PUNCH.tech.fly : shoot ? m.shot!.fly : m.way === 'cross' ? (m.late ?? 0) : 0) + spanOf(m);
/** 締めの、技ごとの細い光。体で打つ技は当たる瞬間に、飛ばす技は放つ瞬間に出す */
export const accent = (F: Fight, m: MoveDef, f: () => Foe, fly: number) => () => {
  if (m.art) art(F, m.art, f(), m.hits.length - 1, fly);
};

/** 振りの並び。1撃ごとに、溜め → 振り抜き → 当たり → 余韻 → 構え直し を1本の時計で進める */
function* swings(
  F: Fight,
  m: MoveDef,
  f: Foe,
  tech: boolean,
  quick: number,
  side: number,
  stay: boolean,
  gapOf: (ref: SwingRef, f: Foe) => number,
  spare = false,
): Script {
  const { p, w } = F,
    { way } = m,
    far = STYLES[p.styleId].far,
    all = m.area === 'all',
    behind = way === 'behind',
    span = spanOf(m),
    beats: Beat[] = [];
  let from = F.clock;
  m.hits.forEach((ref, i) => {
    const b = bladeOf(ref),
      t = timeOf(b, quick),
      close = i === m.hits.length - 1,
      jump = close ? (m.high ?? 0) : 0,
      // 締めは、ためて打つ
      hold = !close
        ? 0
        : (m.hold ?? (behind ? GRAND.slip.hold : far ? GRAND.hold.far : tech ? GRAND.hold.tech : GRAND.hold.attack)),
      // 跳ぶ技は、上がり切るだけの時間を取る
      lead = jump ? Math.max(t.lead, t.whip + GRAND.rise) : t.lead,
      at = from + lead + hold;
    beats.push({ m, ref, b, at, ...t, lead, close, hold, jump });
    from = at + t.tail;
  });
  const first = F.clock,
    lastAt = beats[beats.length - 1].at,
    hx = p.x,
    hz = p.z,
    base = dirTo(hx, hz, f.x, f.z),
    // 宙の相手を続けて打つ間は、自分も浮いている
    aloft = m.float && !far && beats.length > 1 ? m.float * 0.6 : 0;
  if (tech && !spare) {
    const shoot = !!m.shot,
      late = travel(m, false, shoot),
      look = accent(F, m, () => f, 0);
    arm(F, m, () => f, lastAt - first + late, (shoot ? 0 : beats[beats.length - 1].whip) + late, {
      STRIKE: () => {
        decree(F);
        if (shoot) look();
      },
      BURST: shoot ? undefined : look,
    });
  }
  let ghost = 0;
  for (const [i, q] of beats.entries()) {
    const { s } = q.b,
      final = q.close;
    // 打つ途中で倒れたら、残った相手へ向き直る
    if (!f.alive && !f.reactIn) {
      const next = w.living[0];
      if (!next) break;
      F.target = f = next;
      F.engage(all ? w.living : [f]);
    }
    aimCamera(F, m, q, i, f, side, stay);
    const x0 = p.x,
      z0 = p.z,
      y0 = p.y,
      turn0 = p.dir,
      start = F.clock,
      near = gapOf(q.ref, f),
      long = Math.max(0.02, q.at - start),
      free = q.whip,
      foe = f;
    let x1 = 0,
      z1 = 0,
      dx = 0,
      pass = 0;
    p.line.begin({
      STRIKE: () => {
        // 技の決め台詞は、締めの光の STRIKE が言わせる
        if (final && !tech) audio.say(p.hero, 'atk');
        if (!s.shot) audio.sfx(q.hold || m.crush >= 3 ? 'swingHeavy' : 'swing');
        if (!q.hold) return;
        if (all) F.director.play(SHOTS.wide, p, foe, -side);
        w.fx.punch(0.45);
        if (!q.jump) w.fx.dust(p.x, p.z, p.dir + Math.PI);
      },
      IMPACT: () => {
        if (q.jump) landing(F);
        if (final) {
          if (m.float) foe.juggle(false);
          // 当たった瞬間に、見上げる構図へ切り替える
          if (!all && !behind && way !== 'cross')
            F.director.play(m.launch ? SHOTS.sky : stay ? SHOTS.last : SHOTS.impact, p, foe, -side);
          F.lurking = false;
        }
        if (final && spare) topple(F, m, foe);
        else blow(F, q, i, foe, tech, span);
      },
    });
    const end =
      final && spare
        ? q.at + 0.3
        : q.at +
          q.tail * (final ? 1.5 : 1) +
          (final ? (tech ? GRAND.keep.tech + span + (m.late ?? 0) : GRAND.keep.attack) : 0);
    while (F.clock < end) {
      const t = F.clock - q.at;
      if (t < 0) {
        const rem = -t,
          // 振りかぶり → 止まる → 振り抜き。止まっている間も、わずかに引き続ける
          creep = q.hold ? s.pre * 0.14 * ease(clamp((rem - free) / (q.hold + 0.12), 0, 1)) : 0,
          at = q.read(!q.hold || rem <= free ? -rem : rem < free + q.hold ? -free : q.hold - rem) - creep,
          up = clamp(1 - (rem - q.hold - free) / Math.max(0.05, long - q.hold - free), 0, 1),
          down = Math.min(1, rem / free),
          a = dirTo(x0, z0, f.x, f.z),
          k = Math.min(1, (F.clock - start) / long),
          e = stay ? ease(k) : stride(q.ref, Math.max(-s.pre, at), s.pre);
        // 相手が下がった分だけ、振りの踏み込みで追いつく
        let go = stay ? 0 : Math.hypot(f.x - x0, f.z - z0) - near;
        if (aloft && !q.jump) p.y = y0 + (aloft - y0) * ease(k);
        if (q.hold) {
          const tight = ease(up) * down;
          p.model.brace.low = q.jump ? tight * 0.5 : tight;
          if (q.jump) {
            // 上がり切った所で hold 秒だけ浮いて、加速しながら落ちる
            p.y = rem > free ? y0 + (q.jump - y0) * (1 - (1 - up) ** 2) : q.jump * (1 - (1 - down) ** 2);
            p.model.brace.tuck = Math.min(1, p.y / q.jump) * down;
          } else if (s.thrust && e > 0) go -= (GRAND.recoil * tight) / Math.max(0.2, e);
        }
        p.x = x0 + Math.sin(a) * go * e;
        p.z = z0 + Math.cos(a) * go * e;
        p.dir = turn0;
        // 銃口を、左から右へ薙ぐ
        p.face(a + (m.fan ? (0.5 - i / (beats.length - 1)) * m.fan : 0), 18 * (F.clock - start));
        p.strike(q.ref, q.b, t, at, q);
      } else {
        if (!x1) {
          [x1, z1] = [p.x, p.z];
          dx = dirTo(x1, z1, f.x, f.z);
          // すれ違い：当たった勢いのまま、相手の向こう側へ抜ける
          pass = way === 'cross' ? Math.hypot(f.x - x1, f.z - z1) * 2 + 0.3 : 0;
          p.model.brace.low = p.model.brace.tuck = 0;
        }
        // 着地した所で、振り下ろした形のまま止まる
        if (q.jump || (final && aloft)) p.y = 0;
        p.strike(q.ref, q.b, t, q.read(m.still ? Math.min(t, q.tail * 0.6) : t), q);
        if (pass) {
          const k = 1 - (1 - Math.min(1, t / (q.tail * 0.6))) ** 3;
          p.x = x1 + Math.sin(dx) * pass * k;
          p.z = z1 + Math.cos(dx) * pass * k;
          w.stage.move(p, p.radius);
        } else if (stay && !m.fan) p.face(dirTo(p.x, p.z, f.x, f.z), 6 * F.dt);
      }
      if (way === 'slide') {
        // 相手を向いたまま、横へ滑る
        const o = side * GRAND.slide * ease(clamp((F.clock - first) / (lastAt - first), 0, 1));
        p.x = hx + Math.cos(base) * o;
        p.z = hz - Math.sin(base) * o;
      }
      if (m.spin) p.twirl = twirl(m.spin, F.clock - first, lastAt - first, span);
      if ((way === 'cross' || way === 'slide') && Math.abs(t) < 0.3 && (ghost -= F.dt) <= 0) {
        ghost = 0.06;
        F.cue(() => p.line.open('ghost') && w.fx.blaze.ghost(p.model, 0.22));
      }
      yield;
    }
  }
}
/** とどめの前に、相手を前へ倒す。体力は減らさない */
function topple(F: Fight, m: MoveDef, f: Foe) {
  const { p, w } = F;
  art(F, m.via!, f, 1, 0);
  f.takeHit({ dmg: 0, sx: p.x, sz: p.z, knock: 1.3, crush: 0, down: true, lift: 3.4, behind: true });
  for (const q of p.trails) q.echo(0.7, 0.32);
  w.fx.hitStop(0.09);
  w.fx.addShake(0.3);
  w.fx.punch(0.35);
  audio.sfx('heavy');
}
/** 体ごと回る角度。1周目で当て、残りは余韻の間に回り切る */
const twirl = (n: number, t: number, hit: number, span: number) =>
  Math.PI * 2 * (t < hit ? ease(t / hit) : 1 + (n - 1) * (1 - (1 - Math.min(1, (t - hit) / (span + 0.25))) ** 2));
/** 1撃の中で続けて当たる長さ */
const spanOf = (m: MoveDef) => (m.multi ? Math.min(0.6, m.multi * 0.09) : 0);
/** 着地。足元だけに、小さなひびと土ぼこり */
function landing({ p, w }: Fight) {
  audio.cue('land');
  for (let k = 0; k < 4; k++) w.fx.dust(p.x, p.z, p.dir + k * 1.57 + 0.7);
}
/** カメラ：2撃ごとに切り替え、締めは低く寄る */
function aimCamera(F: Fight, m: MoveDef, q: Beat, i: number, f: Foe, side: number, stay: boolean) {
  const { p, director: D } = F;
  if (m.way === 'behind') {
    // 1撃目は低い構図のまま、締めは背中ごしに寄る
    if (q.close && i) D.play(SHOTS.stab, p, f, side);
  } else if (m.way === 'cross') D.play(SHOTS.iai, p, f, side);
  else if (m.area === 'all' && i === 0) D.play(SHOTS.wide, p, f, side);
  else if (m.float && !stay && !q.jump) D.play(SHOTS.sky, p, f, i % 2 ? -side : side);
  else if (q.jump) D.play(SHOTS.hang, p, f, 1);
  else if (m.way !== 'counter' && m.area !== 'all' && i % 2 === (stay ? 1 : 0)) {
    const L = stay ? SHOTS.aim : q.hold ? [SHOTS.brace] : SHOTS.hits;
    D.play(L[(i >> 1) % L.length], p, f, q.hold ? 1 : (i >> 1) % 2 ? -side : side);
  }
}
/** 魔導書。時間割（config/esper.ts）どおりに1回だけ、左手で放つ */
function* castMove(F: Fight, m: MoveDef, f: Foe, tech: boolean, side: number): Script {
  const { p, w } = F,
    line = tech ? CASTS.tech : CASTS.attack,
    fist = tech ? PUNCH.tech : PUNCH.attack,
    b = bladeOf(m.hits[0]),
    q: Beat = { m, ref: m.hits[0], b, at: 0, ...timeOf(b), close: true, hold: 0, jump: 0 },
    all = m.area === 'all',
    span = spanOf(m),
    // 反射の術は、読んでいる間に相手が踏み込んでくる
    go = m.way === 'counter' ? lure(f, f.x, f.z, p.x, p.z, 2.3) : null;
  if (tech) {
    const fly = travel(m, true, false);
    arm(F, m, () => f, line.keys.find((k) => k.cue === 'ON_SPECIAL_RELEASE')!.at + fly, fly, {
      STRIKE: () => {
        decree(F);
        accent(F, m, () => f, fist.fly)();
      },
    });
  }
  yield* esperCast(F, m.name, f, line, {
    each: (t) => {
      const k = (t - 2.5) / (line.sec - 0.12 - 2.5);
      if (go) go(clamp(k, 0, 1));
    },
    aim: () => m.float && f.juggle(true, m.float),
    release: () => {
      blow(F, q, 0, f, tech, span);
      // 放った手元から弾を追い、届く直前に着弾の側へ切り替える
      F.later(fist.fly - 0.05, () => {
        if (m.float) f.juggle(false);
        F.director.play(all ? SHOTS.wide : m.launch ? SHOTS.sky : SHOTS.last, p, f, -side);
      });
    },
  });
  // 位相・歪曲：残像を残して相手の脇へ移り、離れた所へ戻る
  const sec = fist.fly + (tech ? GRAND.keep.tech + span : GRAND.keep.attack),
    x0 = p.x,
    z0 = p.z,
    a = dirTo(f.x, f.z, x0, z0) + 0.9 * side,
    x1 = f.x + Math.sin(a) * (f.radius + 1),
    z1 = f.z + Math.cos(a) * (f.radius + 1);
  let g = 0;
  yield* F.wait(m.way === 'phase' ? sec + 0.4 : sec, (k) => {
    p.model.pose('release', w.time, 14);
    if (m.way !== 'phase') return;
    const e = k < 0.3 ? ease(k / 0.3) : k < 0.65 ? 1 : 1 - ease((k - 0.65) / 0.35);
    p.x = lerp(x0, x1, e);
    p.z = lerp(z0, z1, e);
    p.dir = dirTo(p.x, p.z, f.x, f.z);
    if (e > 0 && e < 1 && (g -= F.dt) <= 0) {
      g = 0.05;
      F.cue(() => w.fx.blaze.ghost(p.model, 0.3));
    }
  });
}

/** 舞台で見せる術の、詠唱。左手を突き出した所で終わり、続きは台本（acts.ts）が受け持つ */
export function* incant(F: Fight, m: MoveDef, f: Foe): Script {
  yield* esperCast(F, m.name, f, CASTS.tech, { each: () => {}, aim: () => {}, release: () => {} });
}
/** ふつうの術。右を向いて本を読み、体だけを相手へ回して、左手で放つ。時刻は config/esper.ts */
function* esperCast(
  F: Fight,
  name: string,
  f: Foe,
  line: CastLine,
  on: { each: (t: number) => void; aim: () => void; release: () => void },
): Script {
  const { p, w } = F,
    B = w.fx.blaze,
    full = line === CASTS.tech,
    fist = full ? PUNCH.tech : PUNCH.attack,
    at = (cue: CastCue) => line.keys.find((q) => q.cue === cue)!.at,
    hit = at('ON_SPECIAL_RELEASE'),
    still = at('HOLD'),
    pull = at('CONVERGE'),
    // 合図は、骨が動いた後に出す。光は、差し出した手のひらから出る
    go = new EsperCastController(line, (q) => F.cue(() => cast(q))),
    cast = (q: CastKey) => {
      if (q.shot) F.director.play(SHOTS[q.shot], p, f, 1);
      if (q.cue === 'ON_CAST_START') {
        audio.sfx('charge');
      } else if (q.cue === 'CHANT_VOICE') recite(F);
      else if (q.cue === 'CUTIN') w.events.cutin(name, VERSES.psy[F.verse].chant, p.hue, q.sec);
      else if (q.cue === 'TORSO_TURN') on.aim();
      else if (q.cue === 'CONVERGE') {
        audio.sfx('inhale');
      } else if (q.cue === 'HOLD') {
        // 音も光も一度止めて、次の一瞬を立たせる
        if (full) audio.hush(hit - still);
        B.flare(...handOf(F, 'handL'), full ? 0.34 : 0.2, p.hue, hit - still);
      } else if (q.cue === 'ON_SPECIAL_RELEASE') {
        if (!full) audio.say(p.hero, 'atk');
        w.fx.release(...handOf(F, 'handL'), fist.kick, fist.drama);
        w.fx.hitStop(fist.stop);
        w.fx.addShake(fist.shake);
        if (full) {
          audio.cue('boom', 0.7, 1.25);
          w.fx.shock(...handOf(F, 'handL'));
          for (let k = 0; k < 4; k++) w.fx.dust(p.x, p.z, p.dir + k * 1.57 + 0.7);
        }
        on.release();
      }
    };
  let spark = 0;
  yield* F.wait(line.sec, (k) => {
    const t = k * line.sec;
    if (f.alive) p.face(dirTo(p.x, p.z, f.x, f.z), 14 * F.dt);
    p.line.step(t - hit, hit - still, 1);
    on.each(t);
    go.update(t);
    p.model.pose(go.pose, w.time, 14);
    // 読む間は開いた本の上へ、霊力の玉が次々に集まって、1つの大きな玉に育つ。
    // 唱え終わると左手へ移り、遠くの玉まで一気に吸い込んで、溜めの間は止まる
    if (t < hit)
      F.cue(() => {
        const rush = t >= pull,
          book = go.pose === 'chant',
          [hx, hy, hz] = handOf(F, book ? 'handR' : 'handL'),
          k = Math.min(1, t / pull),
          r =
            (full ? 0.05 + 0.09 * k : 0.03 + 0.05 * k) +
            (rush ? (full ? 0.07 : 0.03) * ((t - pull) / (hit - pull)) : 0),
          x = hx + Math.sin(p.dir) * (book ? 0.06 : 0.1 + r),
          y = hy + (book ? 0.2 + r : 0),
          z = hz + Math.cos(p.dir) * (book ? 0.06 : 0.1 + r);
        w.fx.magic.orb(0, 0, x, y, z, r * (1 + 0.06 * Math.sin(t * 22)), p.hue.a);
        B.light(p.x, p.z, 1.8, p.hue.a, 0.2 + k * 0.4);
        if (t >= still || (spark -= F.dt) > 0) return;
        spark = rush ? 0.016 : 0.045;
        w.fx.magic.gather(
          x,
          y,
          z,
          rush ? (full ? 5 : 2) : full ? 2 : 1,
          rush ? (full ? 3 : 1.5) : full ? 1.7 : 1,
          p.hue,
          rush ? 0.34 : 0.85,
        );
      });
  });
  go.update(line.sec);
}
const HAND = new Vector3();
/** 手のひらの、世界での場所 */
function handOf(F: Fight, hand: 'handL' | 'handR'): [number, number, number] {
  const { model } = F.p;
  model.group.updateMatrixWorld(true);
  model.bone[hand].localToWorld(HAND.set(0, -0.09, 0));
  return [HAND.x, HAND.y, HAND.z];
}
/** 左手を突き出した瞬間、手のひらの前に陣が開く */
function sigil(F: Fight) {
  const { p, w } = F,
    [x, y, z] = handOf(F, 'handL'),
    X = x + Math.sin(p.dir) * 0.1,
    Z = z + Math.cos(p.dir) * 0.1;
  w.fx.blaze.ring(X, y, Z, p.dir, 0.55, p.hue, 0.55, true);
  w.fx.blaze.flare(X, y, Z, 0.66, p.hue, 0.2);
}
/** 光の出どころ。拳は打つ手、術は左手、そのほかは体の前 */
function source(F: Fight, b: Blade | null): P3 {
  const { p } = F;
  if (p.limb) {
    // 手は手のひら、膝は少し前
    p.model.group.updateMatrixWorld(true);
    const knee = p.limb.startsWith('leg');
    p.model.bone[p.limb].localToWorld(HAND.set(0, knee ? 0 : -0.09, knee ? 0.07 : 0));
    return { x: HAND.x, y: HAND.y, z: HAND.z };
  }
  if (p.styleId === 'fists' || p.styleId === 'psy') {
    const left = p.styleId === 'psy' || (!!b && !!b.s.left !== b.flip),
      [x, y, z] = handOf(F, left ? 'handL' : 'handR');
    return { x, y, z };
  }
  // 銃は、銃口そのもの
  const tip = p.styleId === 'stapler' ? p.weapon?.held.muzzles[0] : null;
  if (tip) return { x: tip.x, y: tip.y, z: tip.z };
  return { x: p.x + Math.sin(p.dir) * 0.75, y: 1.36 + p.y, z: p.z + Math.cos(p.dir) * 0.75 };
}
/** 技ごとの光を1つ出す（render/arts.ts） */
function art(F: Fight, id: ArtId, f: Foe, n: number, fly: number) {
  const { p, w } = F,
    mid = (o: Foe): P3 => ({ x: o.x, y: o.y + Math.min(1.5, o.model.height * 0.55), z: o.z }),
    hand = source(F, p.blade);
  ARTS[id]({
    fx: w.fx,
    el: p.hue,
    hand,
    dir: dirTo(p.x, p.z, f.x, f.z),
    to: mid(f),
    all: w.living.length ? w.living.map(mid) : [mid(f)],
    n,
    fly,
    later: (sec, run) => F.later(sec, run),
  });
}

/** 技の前の詠唱。構えて言葉を唱え、後半は顔のカットインと技名に重ねる */
function* declare(F: Fight, name: string, ref: SwingRef, f: Foe): Script {
  const { p, w } = F,
    s = bladeOf(ref).s,
    P = GRAND.pose,
    all = P + GRAND.cutin;
  F.director.play(SHOTS.open, p, f, 1);
  const v = recite(F);
  audio.cue('draw', 0.8);
  audio.sfx('charge');
  // 足元の陣は描かない。踏みしめた床から、土ぼこりが低く広がる
  w.fx.ring(p.x, p.z, 1.6);
  let cut = false;
  yield* F.wait(all, (k) => {
    const t = k * all;
    // 名乗りの間は、ずっと溜めの段階
    p.line.step(t - all - 1, 0.5, 1);
    p.face(dirTo(p.x, p.z, f.x, f.z), 14 * F.dt);
    p.model.brace.low = ease(Math.min(1, t * 2.4)) * 0.8;
    p.model.pose(`swing:${ref}`, -s.pre * (1 - 0.25 * ease(Math.min(1, t / P))), 16);
    if (!cut && t >= P) {
      cut = true;
      if (p.styleId !== 'stapler')
        w.fx.blaze.flare(p.x + Math.sin(p.dir) * 0.3, 1.45, p.z + Math.cos(p.dir) * 0.3, 0.4, p.hue, 0.16);
      audio.sfx('inhale');
      if (p.line.open('cutin')) w.events.cutin(name, v.chant, p.hue, GRAND.cutin);
    }
  });
  p.model.brace.low = 0;
}
/** 当たる瞬間。段階が IMPACT に入った合図からだけ呼ぶ */
export function blow(F: Fight, q: Beat, i: number, f: Foe, tech: boolean, span: number) {
  const { p, w } = F,
    final = q.close,
    y = Math.min(1.7, f.model.height * 0.55),
    { m, b } = q,
    n = final ? (m.multi ?? 1) : 1,
    big = final && (m.crush >= 3 || !!m.word),
    behind = m.way === 'behind',
    split = !tech && final && p.gift('split') ? 1 : 0,
    shoot = !!m.shot && !!b.s.shot,
    // 片手の術は、放ってから届くまでの間合いと、届いたときの止め・揺れを別に決める
    fist = p.styleId === 'psy' ? (tech ? PUNCH.tech : PUNCH.attack) : null,
    // すれ違いは、駆け抜けてから遅れて斬れる
    // 手付けの技と舞台の術は、台本の時刻がそのまま当たる時刻
    fly = q.craft ? 0 : fist ? fist.fly : (shoot ? m.shot!.fly : 0) + (m.way === 'cross' ? (m.late ?? 0) : 0),
    look = final ? m.art : m.via;
  p.arc(b, big && !tech);
  if (fist && !q.craft) sigil(F);
  // 術と銃の光は、手元から出て相手へ走る。斬撃は、当たる時刻に出す
  // 技の締めの光は、FinishVFXRunner だけが出す
  if (look && !(tech && final)) F.later(fist || shoot ? 0 : fly, () => art(F, look, f, i, fist ? fly : 0));
  if (shoot && !tech) volley(F, m, f, fly);
  else if (shoot) {
    w.fx.addShake(m.shot!.kind === 'slug' ? 0.22 : 0.06);
    if (m.shot!.kind !== 'slug' || !audio.cue('stapler.cannon')) audio.sfx('shoot');
  }
  const others = w.living.filter((o) => o !== f),
    near = [...others].sort((x, y) => Math.hypot(x.x - f.x, x.z - f.z) - Math.hypot(y.x - f.x, y.z - f.z))[0],
    targets: [Foe, number][] = [[f, 1]];
  if (m.area === 'all') for (const o of others) targets.push([o, 1]);
  else if (m.area === 'side' && near) targets.push([near, 0.5 + p.arm.reach]);
  if (tech && m.area !== 'all' && final && p.gift('wave'))
    for (const o of others) if (!targets.some((t) => t[0] === o)) targets.push([o, GIFT.wave]);
  // 相手が多いほど、全体への技の1人あたりは軽くする
  const share = m.area === 'all' && targets.length > 1 ? 0.8 : 1,
    // 派生能力「残響」。遅れて別の数字を出さず、締めの一撃に重ねる
    after = tech && final && p.gift('after') ? GIFT.after.rate * 0.5 : 0;
  if (after && m.area !== 'all') for (const o of others) if (!targets.some((t) => t[0] === o)) targets.push([o, after]);
  const way = final ? (m.launch ? FLING.launch : m.slam ? FLING.slam : FLING.fling) : null;
  // 締めの最後の1回だけが、全ての斬撃を合わせた威力になる。それまでは手応えだけ
  const graze = () => {
    for (const [o] of targets)
      if (q.craft && o === f) {
        p.graze(o, { x: p.x, z: p.z }, q.craft.push ?? 0, q.craft.stop, false, q.craft.show, source(F, b));
        w.fx.addShake(0.26);
        w.fx.punch(0.3);
        audio.sfx('heavy');
      } else p.graze(o, { x: p.x, z: p.z }, behind ? 0.2 : undefined, behind ? 0.035 : undefined, behind);
  };
  const strike = () => {
    if (tech && final) w.fx.finish.land();
    const sum = m.hits.length * POWER.dmg * (split ? 1 + GIFT.split / n : 1);
    for (const [o, k] of targets) {
      if (!o.alive) continue;
      const hit = p.land(o, o, {
        dmg: m.dmg * sum * (k + (o === f || m.area === 'all' ? after : 0)) * share,
        count: m.hits.length * n,
        sx: q.craft?.way === undefined ? p.x : o.x - Math.sin(q.craft.way),
        sz: q.craft?.way === undefined ? p.z : o.z - Math.cos(q.craft.way),
        lie: q.craft?.lie,
        knock: q.craft?.fling ? q.craft.fling[0] : way ? way.knock : big ? 5.5 : 3.2,
        lift: q.craft?.fling?.[1] ?? way?.lift,
        crush: m.crush * m.hits.length * POWER.crush * k,
        // 離れて撃つ通常攻撃は毎回見るので、着弾の光を抑える
        heavy: big && (tech || !fist),
        down: final,
        close: true,
        word: o === f ? m.word : undefined,
        sure: behind || (F.opened && p.gift('opener')),
        behind: q.craft ? !!q.craft.back : behind,
        // 相手の反応が始まる時刻。省いた技は、当たったその歩から動き始める
        delay: m.way === 'cross' || q.craft ? undefined : m.late,
        stop: q.craft?.stop ?? (tech && final ? m.finishVfxPreset!.hitStopMs / 1000 : undefined),
        show: o === f ? q.craft?.show : undefined,
        at: o === f && q.craft ? (q.craft.by ? source(F, b) : { x: o.x, y: o.y + 1.1, z: o.z }) : undefined,
        hush: q.craft ? CRAFT.hush : undefined,
      });
      // 太刀の技は、締めの一太刀で終わらせる。壁に当たった分の数字を後から出さない
      if (hit && tech && p.styleId === 'harisen') o.unwall();
      if (hit && m.slam) o.plunge();
      if (hit && m.stun && o.alive) {
        o.chill();
        w.events.popup('硬直', o.x, o.model.height + 0.7, o.z, 'perfect');
      }
    }
    if (fist && !tech) {
      w.fx.hitStop(fist.hit);
      w.fx.addShake(fist.quake);
      w.fx.punch(fist.kick);
    }
    if (fist && tech) w.fx.shock(f.x, y, f.z);
    w.hitProps(f.x, f.z, 1.2, 30);
    // 背後からの一撃は、止め絵の直後に崩れるところを等速で見せる
    if (q.craft) w.fx.slow(CRAFT.slow.rate, CRAFT.slow.sec);
    else if (final && tech && !behind) w.fx.slow(0.22, 0.42);
  };
  for (let i = 0; i < n + split; i++)
    F.later(fly + (span && n > 1 ? (i / (n - 1)) * span : i * 0.07), () => {
      if (final && i === n + split - 1) strike();
      else graze();
    });
  if (!tech) p.addGauge(ZEAL.attack * p.arm.gauge);
}
/** 弾を、当たる時刻に届くように撃つ */
function volley(F: Fight, m: MoveDef, f: Foe, fly: number) {
  const { p, w } = F,
    d = m.shot!,
    { x, y, z } = source(F, null);
  if (!p.line.open('shot')) return;
  F.bolts.fire(d.kind, [x, y, z], () => [f.x, Math.min(1.9, f.model.height * 0.6) + f.y, f.z], fly, 0, 0);
  if (d.kind === 'orb') {
    audio.sfx('swing');
    return;
  }
  w.fx.blaze.flare(x, y, z, d.kind === 'slug' ? 1.3 : 0.7, p.hue, 0.12);
  w.fx.spark(x, y, z, 5, 0xfff0a0);
  w.fx.addShake(0.22);
  if (d.kind !== 'slug' || !audio.cue('stapler.cannon')) audio.sfx('shoot');
}
/** 必殺技・奥義。カメラは台本に任せる */
export function* performSpecial(F: Fight, f: Foe, want?: Finisher): Script {
  const { p, w } = F;
  F.engage(w.living);
  F.director.stop();
  if (!p.startSpecial(f, want)) return;
  if (canStage(p.special!.d, f)) {
    yield* stagedSpecial(F, f, p.special!.d, want ?? (p.special!.arte ? 'arte' : 'solo'));
    p.stopSpecial();
    return;
  }
  while (p.special) {
    p.t += F.dt;
    if (p.special.update(p.t, F.dt)) p.stopSpecial();
    yield;
  }
  if (!w.living.length) return;
  // 横へ歩いて戻る所は見せず、構えの位置へ切り替える
  yield* settle(F);
}
