import { audio, vibrate } from '../audio/audio';
import type { FlowId, FoeAct } from '../config/enemies';
import type { FoeArmId } from '../config/foearms';
import type { Element } from '../config/look';
import { HOME } from '../config/turns';
import { clamp, dirTo, lerp, rand } from '../core/math';
import { SHOTS } from '../render/director';
import type { Fight, Script } from './fight';
import type { Foe } from './foe';
import { gapOf, pounce, type Defence } from './foeturn';

/**
 * 敵のふつうの技の振り付け。技ごとに1つ選び（config/foearms.ts の flow）、色と当たりの形は武器で変わる。
 * どれも当たるのは最後の1回だけで、それまでの斬撃は見せるだけ。最後の一撃の瞬間に終わる
 */
interface Stage {
  F: Fight;
  f: Foe;
  D: Defence;
  el: Element;
  a: FoeAct;
}
type Flow = (q: Stage) => Script;
/** 主人公から見た、角度 a・距離 r の所 */
const around = (a: number, r: number): [number, number] => [HOME.x + Math.sin(a) * r, HOME.z + Math.cos(a) * r],
  facing = ({ f }: Stage) => dirTo(HOME.x, HOME.z, f.home.x, f.home.z);

/** 迫る相手を、低い所から大きく写す */
const wide = ({ F, f }: Stage) =>
  F.director.play(SHOTS.boss.press, F.p, f, 1, 0, dirTo(HOME.x, HOME.z, f.home.x, f.home.z));
/** 受ける側の手応え。防いでいれば構え、いなければ小さくのけぞる。体力は減らさない */
function graze({ F, f, D, el }: Stage, tilt: number, size = 1) {
  const { p, w } = F,
    B = w.fx.blaze;
  B.slash(f.x, f.y + 1.2, f.z, f.dir, 2.1 * size, 1.3 * size, tilt, el, 0.3, 0.85);
  B.streak(p.x, rand(1, 1.5), p.z, 4.4 * size, tilt, el, 0.28, 0.05);
  B.sparks(p.x, 1.25, p.z, 14, F.guarding ? p.hue : el, 10);
  w.fx.hitStop(0.035);
  w.fx.punch(0.16);
  audio.sfx('swingHeavy', 'rulers');
  vibrate(12);
  if (F.guarding) {
    w.fx.ward.struck();
    D.brace();
  } else D.hurt(false);
}
/** 残像を引いて、sec 秒で (x, z) へ滑り込む */
function* dash({ F, f, D }: Stage, x: number, z: number, sec: number, pose = 'rush'): Script {
  const x0 = f.x,
    z0 = f.z,
    y0 = f.y;
  audio.sfx('dodge');
  F.w.fx.dust(x0, z0, dirTo(x, z, x0, z0));
  let g = 0;
  yield* F.wait(sec, (k) => {
    const e = 1 - (1 - k) ** 2;
    f.go(lerp(x0, x, e), lerp(z0, z, e));
    f.y = y0 * (1 - k);
    f.dir = f.dirToPlayer;
    f.act(pose, pose === 'rush' ? f.t * 1.6 : -0.1, 34);
    if ((g -= F.dt) <= 0) {
      g = 0.04;
      F.cue(() => F.w.fx.blaze.ghost(f.model, 0.26));
    }
    D.step();
  });
}
/** 構え。足もとから気が立ちのぼる */
function* brace({ F, f, D, el }: Stage, sec: number, pose = 'swing:heavy'): Script {
  const B = F.w.fx.blaze;
  B.circle(f.x, 0.02, f.z, 1.5, el, sec + 0.3, 3);
  B.converge(f.x, 1.3, f.z, 16, 2.2, el);
  yield* F.wait(sec, () => {
    f.dir = f.dirToPlayer;
    f.act(pose, pose === 'charge' ? f.t : -0.24, 20);
    B.aura(f.x, 0, f.z, el, 0.7, 2);
    D.step();
  });
}

export const FLOWS: Record<FlowId, Flow> = {
  /** 連ね斬り：懐へ滑り込み、左右から3度刻み、跳びすさってから斬り下ろす */
  *flurry(q) {
    const { F, f, D } = q,
      front = facing(q),
      near = gapOf(f, 'cross');
    wide(q);
    yield* brace(q, 0.14, 'swing:cross');
    const cuts: [number, number, string][] = [
      [-0.55, 0.8, 'cross'],
      [0.6, -0.8, 'chopL'],
      [-0.2, 0.15, 'cross'],
    ];
    for (const [side, tilt, pose] of cuts) {
      yield* dash(q, ...around(front + side, near), 0.11, `swing:${pose}`);
      graze(q, tilt);
      yield* F.wait(0.1, (k) => {
        f.act(`swing:${pose}`, k * 0.14, 40);
        D.step();
      });
    }
    yield* dash(q, ...around(front, near + 2.2), 0.13, 'swing:heavy');
    yield* pounce(F, f, D, 'heavy', 0.1, 0.55);
  },
  /** 天落とし：床を蹴って画面の上まで跳び、真上から落ちる */
  *meteor(q) {
    const { F, f, D, el } = q,
      { w } = F,
      B = w.fx.blaze,
      front = facing(q),
      near = gapOf(f, 'heavy'),
      x0 = f.x,
      z0 = f.z,
      [x1, z1] = around(front, near);
    F.director.play(SHOTS.boss.up, F.p, f);
    yield* brace(q, 0.24);
    B.crack(x0, z0, 1.5, el, 1.4);
    w.fx.debris(x0, z0, 0.5, 12, 0x6a6258);
    w.fx.ring(x0, z0, 3, el.b, 0.35);
    audio.sfx('heavy', 'fists');
    yield* F.wait(0.3, (k) => {
      const e = 1 - (1 - k) ** 2.4;
      f.y = 4.3 * e;
      f.go(lerp(x0, x1, e * 0.45), lerp(z0, z1, e * 0.45));
      f.dir = f.dirToPlayer;
      f.act('swing:heavy', -0.24, 24);
      B.aura(f.x, f.y, f.z, el, 0.8, 3);
      F.cue(() => B.ghost(f.model, 0.2));
      D.step();
    });
    // 頂点で一瞬だけ止まり、落ちる先に印が灯る
    B.circle(F.p.x, 0.03, F.p.z, 1.9, el, 0.5, 5);
    B.converge(f.x, f.y + 1.7, f.z, 26, 2.4, el);
    audio.sfx('warn');
    yield* F.wait(0.16, () => {
      f.act('swing:heavy', -0.24, 24);
      D.step();
    });
    wide(q);
    const xa = f.x,
      za = f.z,
      from = { x: xa, y: f.y + 1.2, z: za };
    let braced = false;
    yield* F.wait(0.12, (k) => {
      f.y = 4.3 * (1 - k * k);
      f.go(lerp(xa, x1, k), lerp(za, z1, k));
      f.act('swing:heavy', -0.1 * (1 - k), 40);
      F.cue(() => B.ghost(f.model, 0.3, undefined, 1.5));
      if (F.guarding && !braced) {
        braced = true;
        D.brace();
      }
      D.step();
    });
    f.y = 0;
    B.trace(from, { x: x1, y: 0.2, z: z1 }, el, 0.4, 0.16);
    B.slam(x1, z1, 2.2, el);
    for (let i = 0; i < 7; i++) {
      const t = (i / 7) * Math.PI * 2;
      B.gash(x1 + Math.sin(t) * 1.5, z1 + Math.cos(t) * 1.5, t, 1.8, 0.14, 2);
    }
    w.fx.debris(x1, z1, 1, 22, 0x6a6258);
  },
  /** 駆け違い：左右から2度すれ違って床に筋を刻み、正面から撃ち抜く */
  *cross(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze,
      front = facing(q);
    wide(q);
    yield* brace(q, 0.16, 'charge');
    for (const [i, turn] of [1.05, -1.05].entries()) {
      const [ax, az] = around(front + turn, 3.1),
        [bx, bz] = around(front + turn + Math.PI, 2.9);
      yield* dash(q, ax, az, 0.1);
      const way = dirTo(ax, az, bx, bz);
      let cut = false;
      audio.sfx('dodge');
      yield* F.wait(0.15, (k) => {
        f.go(lerp(ax, bx, k), lerp(az, bz, k));
        f.dir = way;
        f.act('rush', f.t * 2, 40);
        F.cue(() => B.ghost(f.model, 0.28, undefined, 1.4));
        if (k > 0.45 && !cut) {
          cut = true;
          graze(q, i ? -0.6 : 0.6, 1.15);
          B.gash(p.x, p.z, way, 3, 0.16, 2.2);
        }
        D.step();
      });
      B.trace({ x: ax, y: 1.1, z: az }, { x: bx, y: 1.1, z: bz }, el, 0.5, 0.07);
    }
    yield* dash(q, ...around(front, 4), 0.14);
    yield* pounce(F, f, D, 'cross', 0.12, 0.1);
  },
  /** 地走り：床を打ち、割れ目と噴き上がる柱が、主人公へ向かって走る */
  *fissure(q) {
    const { F, f, D, el } = q,
      { w } = F,
      B = w.fx.blaze,
      way = dirTo(f.x, f.z, HOME.x, HOME.z),
      far = Math.hypot(HOME.x - f.x, HOME.z - f.z);
    F.director.play(SHOTS.boss.up, F.p, f);
    yield* brace(q, 0.26);
    yield* F.wait(0.12, (k) => {
      f.y = 1.6 * k * (1 - k);
      f.act('swing:heavy', -0.1 * (1 - k), 40);
      D.step();
    });
    f.y = 0;
    wide(q);
    B.slam(f.x + Math.sin(way) * 0.9, f.z + Math.cos(way) * 0.9, 1.7, el);
    w.fx.shock(f.x, 0.6, f.z);
    w.fx.hitStop(0.05);
    w.fx.punch(0.35);
    audio.sfx('heavy', 'fists');
    const n = Math.max(4, Math.round(far / 0.62));
    let i = 1,
      braced = false;
    yield* F.wait(0.085 * n, (k) => {
      for (; i < n && i <= k * n; i++) {
        const r = (i / n) * far,
          off = (i % 2 ? 1 : -1) * 0.22,
          x = f.x + Math.sin(way) * r + Math.cos(way) * off,
          z = f.z + Math.cos(way) * r - Math.sin(way) * off,
          g = 0.5 + 0.7 * (i / n);
        B.gash(x, z, way + off, 1.3, 0.26, 2.6);
        B.crack(x, z, 0.7 * g + 0.3, el, 1.2);
        B.pillar(x, z, 0.34 * g, 2.6 * g, el, 0.45);
        B.sparks(x, 0.3, z, 7, el, 8, 1.5);
        w.fx.debris(x, z, 0.3, 6, 0x6a6258);
        audio.sfx(i % 2 ? 'hit' : 'heavy');
      }
      f.act('swing:heavy', Math.min(0.3, k * 0.5), 30);
      if (F.guarding && !braced && k > 0.7) {
        braced = true;
        D.brace();
      }
      D.step();
    });
  },
  /** 鎖縛り：四方の暗がりから鎖が突き立ち、動けない所へ引き寄せられるように斬り込む */
  *snare(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze,
      front = facing(q);
    F.director.play(SHOTS.boss.up, p, f);
    yield* brace(q, 0.16, 'charge');
    wide(q);
    for (let i = 0; i < 5; i++) {
      const t = front + 0.7 + i * 2.35,
        from = { x: p.x + Math.sin(t) * 3.2, y: 2.2 + (i % 3) * 0.7, z: p.z + Math.cos(t) * 3.2 },
        to = { x: p.x - Math.sin(t) * 0.5, y: 0.6 + (i % 3) * 0.4, z: p.z - Math.cos(t) * 0.5 };
      // 光の筋が走った所に、鎖が残る
      B.trace(from, to, el, 0.22, 0.07);
      B.trace(from, to, el, 1.15 - i * 0.09, 0.13, 11);
      B.flare(p.x, 1.1, p.z, 0.9, el, 0.14);
      B.sparks(p.x, 1.2, p.z, 7, el, 7);
      audio.sfx('hit');
      vibrate(10);
      if (!F.guarding) D.hurt(false);
      yield* F.wait(0.085, () => {
        f.act('swing:chopL', 0.04, 30);
        D.step();
      });
    }
    // 手もとの鎖が張り、締め上げる
    B.trace({ x: f.x, y: 1.3, z: f.z }, { x: p.x, y: 1.2, z: p.z }, el, 0.6, 0.13, 14);
    for (let i = 0; i < 3; i++) B.circle(p.x, 0.5 + i * 0.5, p.z, 0.75, el, 0.55, i % 2 ? -7 : 7);
    B.converge(p.x, 1.2, p.z, 26, 2.6, el);
    audio.sfx('break');
    yield* F.wait(0.2, () => {
      f.act('charge', f.t, 24);
      D.step();
    });
    yield* pounce(F, f, D, 'heavy', 0.06, 0.45);
  },
  /** 旋回：体ごと3度回り、斬撃の渦になって迫る */
  *whirl(q) {
    const { F, f, D, el } = q,
      { w } = F,
      B = w.fx.blaze,
      x0 = f.x,
      z0 = f.z,
      front = facing(q),
      [x1, z1] = around(front, gapOf(f, 'cross')),
      sec = 0.66;
    wide(q);
    yield* brace(q, 0.16, 'swing:cross');
    B.twister(x0, z0, 1, 2.6, el, 0.5);
    let n = 0,
      g = 0;
    yield* F.wait(sec, (k) => {
      const e = k ** 1.5,
        face = dirTo(f.x, f.z, HOME.x, HOME.z);
      // 横へふくらみながら近づく
      const bow = Math.sin(k * Math.PI) * 1.3;
      f.go(lerp(x0, x1, e) + Math.cos(front) * bow, lerp(z0, z1, e) - Math.sin(front) * bow);
      f.dir = face + k * Math.PI * 6;
      f.act('swing:cross', 0.05, 40);
      for (; n < k * 8; n++) {
        B.slash(f.x, 0.7 + (n % 3) * 0.45, f.z, f.dir, 2.1 + k * 0.5, 1.1, 1.45, el, 0.26, 0.85);
        B.sparks(f.x, 0.3, f.z, 6, el, 8);
        if (n % 2) audio.sfx('swingHeavy', 'rulers');
        if (n === 5 || n === 7) graze(q, n === 5 ? 1.3 : -1.3, 0.9);
      }
      if ((g -= F.dt) <= 0) {
        g = 0.05;
        F.cue(() => B.ghost(f.model, 0.2));
        w.fx.dust(f.x, f.z, f.dir);
      }
      D.step();
    });
    f.dir = f.dirToPlayer;
    yield* pounce(F, f, D, 'cross', 0.1, 0);
  },
  /** 影渡り：煙になって消え、残像に囲ませ、真後ろから刈る */
  *vanish(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze,
      front = facing(q);
    yield* brace(q, 0.14, 'charge');
    wide(q);
    w.fx.shroud(0.9, 0.6);
    B.smoke(f.x, 0.9, f.z, 14, el, 0.8, 1.2);
    audio.sfx('dodge');
    for (const [i, t] of [0.9, 2.3, -2.2, -0.9].entries()) {
      B.ghost(f.model, 0.55, undefined, 1.8);
      f.go(...around(front + t, 2.3));
      f.dir = f.dirToPlayer;
      f.y = i % 2 ? 0.5 : 0;
      B.smoke(f.x, 0.8, f.z, 5, el, 0.4, 0.8);
      if (i) graze(q, i % 2 ? 0.9 : -0.9, 0.95);
      yield* F.wait(0.11, () => {
        f.act(i % 2 ? 'swing:cross' : 'swing:chopL', 0.06, 40);
        D.step();
      });
    }
    B.ghost(f.model, 0.5, undefined, 1.8);
    f.y = 0;
    f.go(...around(front + Math.PI - 0.35, 2.6));
    f.dir = f.dirToPlayer;
    // 静まり返ってから、後ろで刃が光る
    B.flare(f.x, 2, f.z, 1.2, el, 0.3);
    audio.sfx('warn');
    yield* F.wait(0.2, () => {
      f.act('swing:heavy', -0.24, 40);
      D.step();
    });
    B.trace({ x: f.x, y: 1.5, z: f.z }, { x: p.x * 2 - f.x, y: 0.8, z: p.z * 2 - f.z }, el, 0.45, 0.08);
    yield* pounce(F, f, D, 'heavy', 0.02, 0.2);
  },
};
/** 振り付けの書かれていない技は、種類で決める */
export const flowOf = (a: FoeAct): FlowId | null =>
  a.flow ??
  (
    {
      swing: !a.heavy ? 'flurry' : a.poses?.[0] === 'cross' ? 'vanish' : 'meteor',
      rush: 'cross',
      quake: 'fissure',
      chain: 'snare',
    } as Partial<Record<FoeAct['kind'], FlowId>>
  )[a.kind] ??
  null;

/** 当たる瞬間の、武器ごとの形 */
type Mark = (F: Fight, f: Foe, el: Element, k: number) => void;
const ring = (n: number, r: number, each: (x: number, z: number, t: number) => void) => {
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2 + 0.3;
    each(Math.sin(t) * r, Math.cos(t) * r, t);
  }
};
/** 三日月の刃が、重なって抜ける */
const crescents: Mark = ({ p, w }, f, el, k) => {
  for (const [i, t] of [0.9, 0.2, -0.7].entries())
    w.fx.blaze.slash(p.x, 0.9 + i * 0.35, p.z, f.dir + (i - 1) * 0.5, 2.6 * k + i * 0.4, 1.6 * k, t, el, 0.42, 0.85);
};
const shade: Mark = (F, f, el, k) => {
  crescents(F, f, el, k);
  F.w.fx.blaze.smoke(F.p.x, 0.8, F.p.z, 12 * k, el, 0.9, 1.1);
  F.w.fx.blaze.shards(F.p.x, 1.2, F.p.z, 14 * k, el, 8);
};
const MARKS: Record<FoeArmId, Mark> = {
  sword: ({ p, w }, f, el, k) => {
    for (const t of [0.8, -0.8]) w.fx.blaze.slash(p.x, 1.2, p.z, f.dir, 2.5 * k, 1.3 * k, t, el, 0.36, 0.85);
    w.fx.blaze.gash(p.x, p.z, f.dir, 3 * k, 0.18, 2.4);
  },
  axe: ({ p, w }, _, el, k) => {
    w.fx.blaze.crack(p.x, p.z, 2 * k, el, 1.6);
    w.fx.debris(p.x, p.z, 0.8, 18 * k, 0x6a6258);
    ring(4, 1.2 * k, (x, z) => w.fx.blaze.pillar(p.x + x, p.z + z, 0.3, 2.2 * k, el, 0.45));
  },
  kusari: ({ p, w }, f, el, k) => {
    ring(6, 1.9 * k, (x, z) =>
      w.fx.blaze.trace(
        { x: p.x + x, y: 0.1, z: p.z + z },
        { x: p.x - x * 0.3, y: 1.9, z: p.z - z * 0.3 },
        el,
        0.5,
        0.06,
        6,
      ),
    );
    w.fx.blaze.slash(p.x, 1.2, p.z, f.dir, 2.4 * k, 1.3, -0.5, el, 0.34, 0.85);
  },
  scythe: crescents,
  reaper: shade,
  cleaver: shade,
  // 渦潮が巻き上がる
  trident: ({ p, w }, _, el, k) => {
    w.fx.blaze.twister(p.x, p.z, 1.3 * k, 3.6 * k, el, 0.7);
    w.fx.chill(p.x, 0.3, p.z, 22 * k, 5, 0.8);
    w.fx.ring(p.x, p.z, 4 * k, el.b, 0.5);
  },
  // 火柱が囲む
  buster: ({ p, w }, _, el, k) => {
    ring(5, 1.4 * k, (x, z) => w.fx.blaze.pillar(p.x + x, p.z + z, 0.5 * k, 4 * k, el, 0.65));
    w.fx.blaze.sparks(p.x, 0.6, p.z, 34 * k, el, 11, 1.4);
    w.fx.debris(p.x, p.z, 0.9, 14 * k, 0x7a4a30);
  },
  // 床が抜ける
  doom: ({ p, w }, _, el, k) => {
    w.fx.blaze.pit(p.x, p.z, 1.1 * k, 1.6);
    w.fx.blaze.crack(p.x, p.z, 2.3 * k, el, 1.8);
    w.fx.blaze.smoke(p.x, 0.5, p.z, 12 * k, el, 1, 1.1);
  },
  // 裁きの雷
  halberd: ({ p, w }, _, el, k) => {
    ring(4, 1.3 * k, (x, z) => w.fx.blaze.bolt(p.x + x, p.z + z, 9, el, 1.5 * k, 0.36));
    w.fx.blaze.sign({ x: p.x, y: 2.9, z: p.z }, 1.5 * k, 8, 0, el, 0.7);
  },
  // 文字盤が砕ける
  clock: ({ p, w }, f, el, k) => {
    w.fx.relief.put('dial', p.x, 1.9, p.z, 1.3 * k, f.dir + Math.PI - 0.9, el, 1, 0.34);
    w.fx.blaze.circle(p.x, 0.03, p.z, 2.2 * k, el, 0.8, 9);
    w.fx.blaze.shards(p.x, 1.6, p.z, 22 * k, el, 8);
  },
  // 判が床まで押し込まれる
  hammer: ({ p, w }, f, el, k) => {
    w.fx.relief.put('seal', p.x, 0.1, p.z, 1.15 * k, f.dir, el, 1, 0.4);
    w.fx.papers(p.x, 1.2, p.z, 18 * k, 0xffffff, 6);
    w.fx.debris(p.x, p.z, 1, 16 * k, 0x6a6258);
  },
  moon: crescents,
  // 火花の雨
  saw: ({ p, w }, f, el, k) => {
    w.fx.blaze.sparks(p.x, 1.1, p.z, 60 * k, el, 15, 1);
    for (let i = 0; i < 4; i++) w.fx.blaze.streak(p.x, 0.7 + i * 0.35, p.z, 4.6 * k, rand(-0.35, 0.35), el, 0.34, 0.05);
    w.fx.blaze.gash(p.x, p.z, f.dir, 3.4 * k, 0.24, 2.4);
  },
  // 星が降る
  star: ({ p, w }, _, el, k) => {
    ring(5, 1.5 * k, (x, z, t) => {
      w.fx.blaze.trace(
        { x: p.x + x * 2.4, y: 5, z: p.z + z * 2.4 },
        { x: p.x + x, y: 0.1, z: p.z + z },
        el,
        0.45,
        0.09,
      );
      w.fx.blaze.crack(p.x + x, p.z + z, 0.6 + (t % 0.3), el, 1);
      w.fx.blaze.flare(p.x + x, 0.4, p.z + z, 0.9, el, 0.3);
    });
  },
};
/** 技の締め。武器の形で大きく決め、少しだけ時を遅くする */
export function finale(F: Fight, f: Foe, a: FoeAct, el: Element) {
  const k = clamp(a.heavy ? 1.2 : 0.95, 0.5, 1.5),
    { p, w } = F;
  if (f.arm) MARKS[f.arm.id](F, f, el, k);
  w.fx.blaze.light(p.x, p.z, 6 * k, el.a, 1.8);
  w.fx.ring(p.x, p.z, 3.6 * k, el.b, 0.45);
  w.fx.slow(0.3, a.heavy ? 0.24 : 0.14);
  F.director.play(SHOTS.boss.hit, p, f);
  vibrate(a.heavy ? [40, 20, 70] : 35);
}
