import { Vector3 } from 'three';
import { audio } from '../audio/audio';
import { GIFT } from '../config/arms';
import { FINALES } from '../config/finales';
import { STYLES, type MoveDef } from '../config/moves';
import { CASTS, PUNCH, type CastCue, type CastLine } from '../config/esper';
import { VERSES } from '../config/verses';
import { CHANT, WORDS } from '../config/rites';
import { bladeOf, phaseOf, timeOf, type Blade, type SwingRef } from '../config/swings';
import { FLING, GAP, GRAND, HOME, POWER, STEP, ZEAL } from '../config/turns';
import { dirTo, lerp } from '../core/math';
import { SHOTS } from '../render/director';
import { finale } from '../render/finale';
import { stride } from '../render/motion';
import { EsperCastController } from './esper';
import type { Fight, Script } from './fight';
import type { Foe } from './foe';
import { showLag, showpiece, showTime } from './showpiece';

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
}
const ease = (k: number) => k * k * (3 - 2 * k),
  /** 上へ打ち上げる振り */ RISING = /^(flip|upper|rise)/;

/** 詠唱を1つ選んで、声と字幕に出す。続けて同じものは選ばない */
export function recite(F: Fight) {
  const { p, w } = F,
    L = VERSES[p.styleId];
  F.verse = (F.verse + 1 + Math.floor(Math.random() * (L.length - 1))) % L.length;
  audio.say(p.hero, `chant-${p.styleId}-${F.verse + 1}`);
  w.events.verse(L[F.verse].chant[0], false);
  return L[F.verse];
}
/** 詠唱と対になる決め台詞。最初の一言が、放つ瞬間に重なる */
function decree(F: Fight) {
  const { p, w } = F;
  audio.say(p.hero, `release-${p.styleId}-${F.verse + 1}`);
  w.events.verse(VERSES[p.styleId][F.verse].release, true);
}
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
      w.fx.blaze.ghost(p.model, 0.24);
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

/** 相手の背後へ回る。残像を残して消え、背中の側に現れる */
function* slipBehind(F: Fight, f: Foe, gap: number, ref: SwingRef): Script {
  const { p, w } = F,
    B = w.fx.blaze,
    a = dirTo(p.x, p.z, f.x, f.z),
    pre = bladeOf(ref).s.pre,
    puff = () => {
      B.ghost(p.model, 0.4);
      B.smoke(p.x, 0.9, p.z, 8, p.hue, 0.5, 0.8, 1.6);
      B.streak(p.x, 1.1, p.z, 3, 1.57, p.hue, 0.2);
    };
  puff();
  audio.sfx('dodge');
  p.model.group.visible = false;
  F.director.play(SHOTS.lurk, p, f, 1);
  yield* F.wait(GRAND.slip.sec);
  p.x = f.x + Math.sin(a) * gap;
  p.z = f.z + Math.cos(a) * gap;
  w.stage.move(p, p.radius);
  p.dir = dirTo(p.x, p.z, f.x, f.z);
  p.model.pose(`swing:${ref}`, -pre, 99);
  p.model.group.visible = true;
  p.sync(0);
  puff();
  F.director.play(SHOTS.lurk, f, p, 1);
}
/** 攻撃（1撃）と技。振りの並びに沿って動く */
export function* performMove(F: Fight, m: MoveDef, f: Foe, tech: boolean): Script {
  const { p, w } = F,
    S = STYLES[p.styleId],
    quick = S.quick * (m.tempo ?? 1) * (p.flowing ? GIFT.flow.speed : 1),
    start0 = Math.hypot(f.x - p.x, f.z - p.z),
    behind = m.way === 'behind',
    stay = S.far || m.way === 'stay',
    // 相手の中心から離れて立つ距離
    gapOf = (ref: SwingRef, f: Foe) =>
      m.way === 'stay'
        ? start0
        : S.far
          ? (behind ? GRAND.slip.gap : GAP[p.styleId]) + Math.min(1.1, f.radius)
          : p.reachOf(ref, f.radius) + p.arm.reach * 0.3,
    gap = gapOf(m.hits[0], f),
    foes = () => w.living,
    all = m.area === 'all',
    beats: Beat[] = [],
    // 背後へ回る技は、走り込まずに姿を消す
    run = behind ? 0 : dashTime(start0 - gap);
  let from = 0;
  const lay = () =>
    m.hits.forEach((ref, i) => {
      const b = bladeOf(ref),
        t = timeOf(b, quick),
        close = i === m.hits.length - 1,
        // 締めは、ためて打つ
        hold = !close ? 0 : S.far ? GRAND.hold.far : tech ? GRAND.hold.tech : GRAND.hold.attack,
        slam = close && !stay && !behind && !b.s.air && !b.s.thrust && (m.crush >= 5 || !!m.ring),
        jump = !close
          ? 0
          : (m.high ?? (slam && tech ? Math.min(GRAND.jump.max, GRAND.jump.base + m.crush * GRAND.jump.perCrush) : 0)),
        at = from + t.lead + hold;
      beats.push({ m, ref, b, at, ...t, close, hold, jump });
      from = at + t.tail;
    });
  F.phase = 'attack';
  F.engage(all ? foes() : [f]);
  w.events.move(m.name, true);
  const esper = p.styleId === 'psy' && !m.grand;
  if (tech && m.grand) yield* chant(F, m.name, f);
  else if (tech && !esper) yield* declare(F, m.hits[0], f);
  const side = Math.random() < 0.5 ? 1 : -1;
  if (esper) {
    // 術は、時間割どおりに1回だけ放つ
    lay();
    const fist = tech ? PUNCH.tech : PUNCH.attack;
    yield* esperCast(F, m.name, f, tech ? CASTS.tech : CASTS.attack, {
      aim: () => m.float && f.juggle(true),
      release: () => {
        if (m.float) f.juggle(false);
        blow(F, beats[0], 0, f, tech);
        // 放った手元から弾を追い、届く直前に着弾の側へ切り替える
        F.later(fist.fly - 0.05, () =>
          F.director.play(all ? SHOTS.wide : m.fx === 'storm' ? SHOTS.top : SHOTS.last, p, f, -side),
        );
      },
    });
    yield* F.wait(fist.fly + (tech ? GRAND.keep.tech + showTime(m) : GRAND.keep.attack), () =>
      p.model.pose('release', w.time, 14),
    );
    beats.length = 0;
  } else if (behind) {
    F.lurking = true;
    yield* slipBehind(F, f, gap, m.hits[0]);
    from = F.clock + 0.1;
  } else {
    F.director.play(stay ? SHOTS.aim[0] : SHOTS.dash, p, f, side);
    from = F.clock + run + 0.12;
  }
  if (!esper) {
    lay();
    if (!behind) yield* dashTo(F, f, gap);
    if (m.float) f.juggle(true);
  }

  for (let i = 0; i < beats.length; i++) {
    const q = beats[i],
      { s } = q.b,
      final = q.close;
    // 打つ途中で倒れたら、残った相手へ向き直る
    if (!f.alive) {
      const next = foes()[0];
      if (!next) break;
      F.target = f = next;
      F.engage(all ? foes() : [f]);
    }
    // カメラ：2撃ごとに切り替え、締めは低く寄る
    if (behind) {
      /* 背後から狙う構図のまま */
    } else if (m.way === 'cross') F.director.play(SHOTS.iai, p, f, i % 2 ? -side : side);
    else if (m.float && !q.hold) F.director.play(SHOTS.sky, p, f, i % 2 ? -side : side);
    else if (q.hold) F.director.play(q.jump ? SHOTS.hang : SHOTS.brace, p, f, 1);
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
    let swung = false,
      freed = false;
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
        e = stay ? ease(k) : stride(q.ref, Math.max(-s.pre, t), s.pre),
        d = Math.hypot(f.x - x0, f.z - z0) - near;
      // 相手が下がった分だけ、振りの踏み込みで追いつく
      let go = m.way === 'stay' ? 0 : S.far && !behind ? d * 0.5 : d;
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
          if (all) F.director.play(SHOTS.wide, p, f, -side);
          w.fx.punch(0.45);
          if (!q.jump) w.fx.dust(p.x, p.z, p.dir + Math.PI);
        }
      }
      p.x = x0 + Math.sin(a) * go * e;
      p.z = z0 + Math.cos(a) * go * e;
      p.dir = turn0;
      p.face(a, 18 * (F.clock - start));
      p.strike(q.ref, q.b, -rem, t, q);
      // 風切りのいちばん強い所が、当たる直前に来る
      if (!swung && rem < 0.145) {
        swung = true;
        if (q.close && tech) decree(F);
        else if (q.close) audio.say(p.hero, 'atk');
        if (!s.shot) audio.sfx(q.hold || q.m.crush >= 3 ? 'swingHeavy' : 'swing');
      }
      yield;
    }
    if (q.hold) {
      p.y = p.model.brace.low = p.model.brace.tuck = 0;
      if (q.jump) {
        audio.cue('land');
        audio.cue('crack', 0.8);
        w.fx.blaze.crack(p.x + Math.sin(p.dir) * 0.6, p.z + Math.cos(p.dir) * 0.6, 1.2 + q.jump, p.hue, 1.3);
        for (let k = 0; k < 4; k++) w.fx.dust(p.x, p.z, p.dir + k * 1.57 + 0.7);
      }
    }
    if (final && m.float) f.juggle(false);
    // 当たった瞬間に、見上げる構図へ切り替える
    if (final && !all && m.way !== 'cross')
      F.director.play(m.fx === 'storm' ? SHOTS.top : stay ? SHOTS.last : SHOTS.impact, p, f, -side);
    F.lurking = false;
    if (final && tech) w.fx.release(...front(F), 0.6, 0.6);
    blow(F, q, i, f, tech);
    const end =
        q.at +
        q.tail * (final ? 1.5 : 1) +
        (final ? (tech ? GRAND.keep.tech + showTime(m) + showLag(m) : GRAND.keep.attack) : 0),
      // すれ違い：当たった勢いのまま、相手の向こう側へ抜ける
      x1 = p.x,
      z1 = p.z,
      pass = m.way === 'cross' ? Math.hypot(f.x - x1, f.z - z1) * 2 + 0.3 : 0,
      way = dirTo(x1, z1, f.x, f.z);
    let trail = 0;
    while (F.clock < end) {
      p.strike(q.ref, q.b, F.clock - q.at, q.read(F.clock - q.at), q);
      if (pass) {
        const k = 1 - (1 - Math.min(1, (F.clock - q.at) / (q.tail * 0.6))) ** 3;
        p.x = x1 + Math.sin(way) * pass * k;
        p.z = z1 + Math.cos(way) * pass * k;
        w.stage.move(p, p.radius);
        if ((trail -= F.dt) <= 0) {
          trail = 0.05;
          w.fx.blaze.ghost(p.model, 0.2);
        }
      } else if (stay) p.face(dirTo(p.x, p.z, f.x, f.z), 6 * F.dt);
      yield;
    }
  }
  F.lurking = false;
  p.sheer();
  p.y = p.model.brace.low = p.model.brace.tuck = 0;
  for (const o of w.foes) o.juggle(false);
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

/** ふつうの術。右を向いて本を読み、体だけを相手へ回して、左手で放つ。時刻は config/esper.ts */
function* esperCast(
  F: Fight,
  name: string,
  f: Foe,
  line: CastLine,
  on: { aim?: () => void; release: () => void },
): Script {
  const { p, w } = F,
    B = w.fx.blaze,
    full = line === CASTS.tech,
    fist = full ? PUNCH.tech : PUNCH.attack,
    at = (cue: CastCue) => line.keys.find((q) => q.cue === cue)!.at,
    hit = at('ON_SPECIAL_RELEASE'),
    still = at('HOLD'),
    pull = at('CONVERGE'),
    go = new EsperCastController(line, (q) => {
      if (q.shot) F.director.play(SHOTS[q.shot], p, f, 1);
      if (q.cue === 'ON_CAST_START') {
        audio.sfx('charge');
        B.circle(p.x, 0, p.z, full ? 1.6 : 1.1, p.hue, hit, 2);
      } else if (q.cue === 'CHANT_VOICE') recite(F);
      else if (q.cue === 'CUTIN') w.events.cutin(name, VERSES.psy[F.verse].chant[1], p.hue, q.sec);
      else if (q.cue === 'TORSO_TURN') on.aim?.();
      else if (q.cue === 'CONVERGE') {
        audio.sfx('inhale');
        B.ring(...handOf(F, 'handL'), p.dir, full ? 0.5 : 0.34, p.hue, hit - pull, true);
      } else if (q.cue === 'HOLD') {
        // 音も光も一度止めて、次の一瞬を立たせる
        if (full) audio.hush(hit - still);
        B.flare(...handOf(F, 'handL'), full ? 0.34 : 0.2, p.hue, hit - still);
      } else if (q.cue === 'ON_SPECIAL_RELEASE') {
        if (full) decree(F);
        else audio.say(p.hero, 'atk');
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
    });
  let spark = 0;
  yield* F.wait(line.sec, (k) => {
    const t = k * line.sec;
    if (f.alive) p.face(dirTo(p.x, p.z, f.x, f.z), 14 * F.dt);
    p.phase = phaseOf(t - hit, hit - still, line.sec - hit);
    go.update(t);
    p.model.pose(go.pose, w.time, 14);
    // 読む間は本へ、わずかな光が集まる。唱え終わると、遠くから左手へ一気に吸い込まれ、溜めの間は止まる
    if (t < still && (spark -= F.dt) <= 0) {
      const rush = t >= pull;
      spark = rush ? 0.025 : 0.09;
      const [x, y, z] = handOf(F, go.pose === 'chant' ? 'handR' : 'handL');
      B.converge(x, y, z, rush ? (full ? 9 : 4) : 3, rush ? (full ? 2.4 : 1.2) : 0.7, p.hue);
    }
  });
  go.update(line.sec);
}
/** 胸の前。両手で放つ技の、光の出どころ */
const front = ({ p }: Fight): [number, number, number] => [
  p.x + Math.sin(p.dir) * 0.7,
  1.32 + p.y,
  p.z + Math.cos(p.dir) * 0.7,
];
const HAND = new Vector3();
/** 手のひらの、世界での場所 */
function handOf(F: Fight, hand: 'handL' | 'handR'): [number, number, number] {
  const { model } = F.p;
  model.group.updateMatrixWorld(true);
  model.bone[hand].localToWorld(HAND.set(0, -0.09, 0));
  return [HAND.x, HAND.y, HAND.z];
}
/** 大魔法の詠唱。本をしまって両手を合わせ、長く集中する。放つ動きは、この後の振りが受け持つ */
function* chant(F: Fight, name: string, f: Foe): Script {
  const { p, w } = F,
    B = w.fx.blaze,
    pick = Math.floor(Math.random() * WORDS.length),
    hold = () => {
      p.face(dirTo(p.x, p.z, f.x, f.z), 14 * F.dt);
      p.model.pose('pray', w.time, 14);
    };
  let stowed = false,
    spark = 0;
  F.director.play(SHOTS.open, p, f, 1);
  audio.sfx('charge');
  audio.say(p.hero, `grand-${pick + 1}`);
  B.circle(p.x, 0, p.z, 2.4, p.hue, CHANT.sec + CHANT.cutin, 2);
  B.mood(true, FINALES.psy.dark);
  // 大魔法は言葉が別。放つときの決め台詞は、ふつうの術と同じ中から選ぶ
  F.verse = Math.floor(Math.random() * VERSES.psy.length);
  w.events.verse(WORDS[pick], false);
  yield* F.wait(CHANT.sec, (k) => {
    hold();
    if (!stowed && k * CHANT.sec > CHANT.stow) {
      stowed = true;
      p.weapon?.held.stow();
      audio.cue('draw', 0.6);
    }
    // 手元へ光が集まる
    if ((spark -= F.dt) <= 0) {
      spark = 0.09;
      B.converge(p.x + Math.sin(p.dir) * 0.28, 1.25, p.z + Math.cos(p.dir) * 0.28, 6, 0.8, p.hue);
    }
  });
  w.events.cutin(name, WORDS[pick], p.hue);
  audio.sfx('inhale');
  yield* F.wait(CHANT.cutin, hold);
  B.mood(false);
}
/** 手を突き出した瞬間、手のひらの前に陣が開く */
function sigil(F: Fight, grand: boolean) {
  const { p, w } = F,
    r = grand ? 0.95 : 0.55,
    [x, y, z] = grand ? [p.x + Math.sin(p.dir) * 0.75, 1.32, p.z + Math.cos(p.dir) * 0.75] : handOf(F, 'handL'),
    X = x + Math.sin(p.dir) * 0.1,
    Z = z + Math.cos(p.dir) * 0.1;
  w.fx.blaze.ring(X, y, Z, p.dir, r, p.hue, 0.55, true);
  w.fx.blaze.flare(X, y, Z, r * 1.2, p.hue, 0.2);
}

/** 技の前の詠唱。構えて言葉を唱えると、武器に光が走る */
function* declare(F: Fight, ref: SwingRef, f: Foe): Script {
  const { p, w } = F,
    s = bladeOf(ref).s;
  F.director.play(SHOTS.open, p, f, 1);
  recite(F);
  audio.cue('draw', 0.8);
  audio.sfx('charge');
  w.fx.blaze.circle(p.x, 0, p.z, 1.5, p.hue, GRAND.pose + 0.2, 2);
  let shone = false;
  yield* F.wait(GRAND.pose, (k) => {
    p.face(dirTo(p.x, p.z, f.x, f.z), 14 * F.dt);
    p.model.brace.low = ease(Math.min(1, k * 3)) * 0.8;
    p.model.pose(`swing:${ref}`, -s.pre * (1 - 0.25 * ease(k)), 16);
    if (!shone && k > 0.8) {
      shone = true;
      w.fx.blaze.flare(p.x + Math.sin(p.dir) * 0.3, 1.45, p.z + Math.cos(p.dir) * 0.3, 0.4, p.hue, 0.16);
    }
  });
  p.model.brace.low = 0;
}
/** ためた一撃の、体よりずっと大きな光 */
function grandCut(F: Fight, q: Beat, f: Foe) {
  const { p, w } = F,
    B = w.fx.blaze,
    el = p.hue,
    y = Math.min(1.7, f.model.height * 0.55);
  if (q.b.s.thrust) {
    B.streak(f.x, y, f.z, 5.5, 0.12, el, 0.34);
  } else {
    // 刃の通った跡を、体より大きく広げて残す
    for (const t of p.trails) t.echo(1.5, 0.46);
    F.later(0.05, () => p.trails.forEach((t) => t.echo(0.9, 0.34)));
  }
  B.sparks(f.x, y, f.z, 24, el, 13, 1.1);
  w.fx.flash = Math.max(w.fx.flash, 0.16);
  w.fx.punch(0.7);
}

/** 当たる瞬間 */
function blow(F: Fight, q: Beat, i: number, f: Foe, tech: boolean) {
  const { p, w } = F,
    B = w.fx.blaze,
    final = q.close,
    y = Math.min(1.7, f.model.height * 0.55),
    { m, b } = q,
    // 途中の1撃は軽く、締めで何度も当たる
    n = q.close || !m.fx ? (m.multi ?? 1) : 1,
    big = q.close && (m.crush >= 3 || !!m.ring || !!m.word),
    split = !tech && final && p.gift('split') ? 1 : 0,
    shoot = !!m.shot && (b.s.shot || STYLES[p.styleId].far),
    // 片手の術は、放ってから届くまでの間合いと、届いたときの止め・揺れを別に決める
    fist = p.styleId === 'psy' && !m.grand ? (tech ? PUNCH.tech : PUNCH.attack) : null,
    fly = fist ? fist.fly : (shoot ? m.shot!.fly : 0) + (q.close ? showLag(m) : 0),
    span = q.close ? showTime(m) : 0;
  p.arc(b, big);
  if (p.styleId === 'psy' && b.s.shot) sigil(F, !!m.grand);
  if (m.seal && !q.close) {
    // 斬り跡だけが宙に残り、締めで一度に弾ける
    F.sealed.push(() => B.streak(f.x, y, f.z, 3.6, i * 0.75 - 1.1, p.hue, 0.12));
    B.flare(f.x, y, f.z, 0.8, p.hue, 0.14);
    if (shoot) volley(F, m, f, fly);
    audio.sfx('swing');
    w.fx.hitStop(0.03);
    return;
  }
  F.sealed.length = 0;
  if (q.hold && !b.s.shot && m.way !== 'stay') grandCut(F, q, f);
  if (shoot && !m.field) volley(F, m, f, fly);
  if (tech && q.close && m.fx) F.later(fist ? fist.fly - 0.04 : 0, () => showpiece(F, m, f));
  const others = w.living.filter((o) => o !== f),
    near = [...others].sort((x, y) => Math.hypot(x.x - f.x, x.z - f.z) - Math.hypot(y.x - f.x, y.z - f.z))[0],
    targets: [Foe, number][] = [[f, 1]];
  if (m.area === 'all') for (const o of others) targets.push([o, 1]);
  else if (m.area === 'side' && near) targets.push([near, 0.5 + p.arm.reach]);
  if (tech && m.area !== 'all' && q.close && p.gift('wave'))
    for (const o of others) if (!targets.some((t) => t[0] === o)) targets.push([o, GIFT.wave]);
  // 相手が多いほど、全体への技の1人あたりは軽くする
  const share = m.area === 'all' && targets.length > 1 ? 0.8 : 1;
  const way = final ? (RISING.test(q.ref) ? FLING.launch : FLING.fling) : null;
  // 締めの最後の1回だけが、全ての斬撃を合わせた威力になる。それまでは手応えだけ
  const graze = () => {
    for (const [o] of targets) p.graze(o, { x: p.x, z: p.z });
  };
  const strike = () => {
    const sum = m.hits.length * POWER.dmg * (split ? 1 + GIFT.split / n : 1);
    for (const [o, k] of targets) {
      if (!o.alive) continue;
      p.land(o, o, {
        dmg: m.dmg * sum * k * share,
        count: m.hits.length * n,
        sx: p.x,
        sz: p.z,
        knock: way ? way.knock : big ? 5.5 : 3.2,
        lift: way?.lift,
        crush: m.crush * m.hits.length * POWER.crush * k,
        // 離れて撃つ通常攻撃は毎回見るので、着弾の光を抑える
        heavy: big && (tech || !fist),
        down: final,
        close: true,
        word: o === f ? m.word : undefined,
        sure: m.way === 'behind' || (F.opened && p.gift('opener')),
      });
    }
    if (fist) {
      w.fx.hitStop(fist.hit);
      w.fx.addShake(fist.quake);
      w.fx.punch(fist.kick);
      if (tech) {
        audio.cue('boom', 0.9);
        w.fx.shock(f.x, y, f.z);
        w.fx.debris(f.x, f.z, 0.4, 8, 0xd8ccb8);
      }
    }
    finish();
  };
  const finish = () => {
    if (m.field) pressField(F, m, f);
    if (m.ring) {
      // 床のひびと、広がる輪で見せる
      w.fx.blaze.crack(f.x, f.z, m.ring * 0.6, p.hue, 1.2);
      w.fx.ring(f.x, f.z, m.ring, p.hue.b, 0.4);
      w.fx.punch(0.55);
      w.fx.addShake(0.32);
      w.fx.debris(f.x, f.z, 0.4, 10, 0xd8ccb8);
    }
    w.hitProps(f.x, f.z, 1.2, 30);
    if (tech && final && p.gift('after')) burst(F, f, m);
    if (final && tech) w.fx.slow(0.22, 0.42);
  };
  for (let i = 0; i < n + split; i++)
    F.later(fly + (span && n > 1 ? (i / (n - 1)) * span : i * (n > 3 ? 0.05 : 0.07)), () => {
      if (q.close && i === n + split - 1) strike();
      else graze();
      if (i) p.arc(b, false, i);
    });
  if (!tech) p.addGauge(ZEAL.attack * p.arm.gauge);
}
/** 弾や矢を、当たる時刻に届くように撃つ */
function volley(F: Fight, m: MoveDef, f: Foe, fly: number) {
  const { p, w } = F,
    d = m.shot;
  if (!d) return;
  const from: [number, number, number] =
      p.styleId === 'psy' && !m.grand
        ? handOf(F, 'handL')
        : [p.x + Math.sin(p.dir) * 0.75, 1.36 + p.y, p.z + Math.cos(p.dir) * 0.75],
    L = m.area === 'all' ? w.living : [f],
    n = Math.max(d.n, L.length);
  for (let r = 0; r < Math.min(3, m.multi ?? 1); r++)
    F.later(r * 0.06, () => {
      for (let i = 0; i < n; i++) {
        const o = L[i % L.length],
          s = n > 1 ? i / (n - 1) - 0.5 : r % 2 ? 0.2 : -0.2,
          bend = d.kind === 'orb' ? s * 3.4 : s * 0.5;
        F.bolts.fire(
          d.kind,
          from,
          () => [o.x, Math.min(1.9, o.model.height * 0.6) + o.y, o.z],
          fly,
          bend,
          Math.abs(s) * 0.6,
        );
      }
      if (d.kind === 'bullet' || d.kind === 'slug') {
        w.fx.blaze.flare(from[0], from[1], from[2], d.kind === 'slug' ? 1.3 : 0.7, p.hue, 0.12);
        w.fx.spark(from[0], from[1], from[2], 5, 0xfff0a0);
        w.fx.addShake(d.kind === 'slug' ? 0.22 : 0.06);
      }
      if (d.kind === 'slug' && audio.cue('stapler.cannon')) return;
      audio.sfx(d.kind === 'bullet' || d.kind === 'slug' ? 'shoot' : 'swing');
    });
}
/** 術：足元に陣を敷き、引き寄せるか押し潰す */
function pressField(F: Fight, m: MoveDef, f: Foe) {
  const { p, w } = F,
    B = w.fx.blaze,
    r = m.area === 'all' ? 4 : 2.6;
  B.circle(f.x, 0, f.z, r, p.hue, 0.8, m.field === 'pull' ? -3 : 1);
  if (m.field === 'pull') B.twister(f.x, f.z, r * 0.7, 3.4, p.hue, 0.6);
  else B.pillar(f.x, f.z, r * 0.4, 5, p.hue, 0.6);
  B.dome(f.x, 0.2, f.z, r, p.hue, 0.4);
  w.fx.punch(0.4);
  audio.sfx('heavy');
}
/** 派生能力：技の締めの爆発 */
function burst(F: Fight, f: Foe, m: MoveDef) {
  const { p, w } = F;
  F.later(0.16, () => {
    finale(
      FINALES[p.styleId].kind,
      w.fx,
      { x: p.x + Math.sin(p.dir) * 0.7, y: 1.3, z: p.z + Math.cos(p.dir) * 0.7 },
      { x: f.x, y: 1.1, z: f.z },
      GIFT.after.r * 0.8,
      p.hue,
      (s, run) => F.later(s, run),
    );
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
