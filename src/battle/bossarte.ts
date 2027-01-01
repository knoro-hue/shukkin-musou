import { audio, vibrate } from '../audio/audio';
import type { FoeAct } from '../config/enemies';
import type { Element } from '../config/look';
import { dirTo, rand } from '../core/math';
import { SHOTS } from '../render/director';
import { unleash } from './bossfx';
import type { Fight, Script } from './fight';
import type { Foe } from './foe';
import { pounce, type Defence } from './foeturn';

/**
 * 名のある相手の大技。顔のカットイン → 相手ごとの動き → 跳び込んでの一撃。
 * どれも当たるのは最後の1回だけで、それまでの斬撃や落雷は見せるだけ。最後の一撃の瞬間に終わる
 */
type Scene = (q: Stage) => Script;
interface Stage {
  F: Fight;
  f: Foe;
  D: Defence;
  el: Element;
  /** 最後に跳び込む間も続ける演出。当たるまでの残り秒を受け取る */ tail?: (left: number) => void;
}
const ease = (k: number) => k * k * (3 - 2 * k);
/** 姿を消し、残像を残して別の所に現れる */
function blink({ F, f }: Stage, x: number, z: number) {
  const B = F.w.fx.blaze;
  B.ghost(f.model, 0.4, undefined, 1.7);
  f.go(x, z);
  f.dir = f.dirToPlayer;
  audio.sfx('dodge');
}
/** 主人公のまわりの、角度 a・距離 r の所 */
const round = (F: Fight, a: number, r: number): [number, number] => [F.p.x + Math.sin(a) * r, F.p.z + Math.cos(a) * r];
/** すれ違いざまの斬り跡 */
function gash({ F, f, el }: Stage, tilt: number, len = 5) {
  const { p, w } = F,
    B = w.fx.blaze;
  B.slash(f.x, 1.2, f.z, f.dir, 2.4, 1.4, tilt, el, 0.32, 0.8);
  B.streak(p.x, rand(0.9, 1.6), p.z, len, tilt, el, 0.32, 0.05);
  B.sparks(p.x, 1.2, p.z, 12, el, 10);
  w.fx.addShake(0.16);
  w.fx.hitStop(0.03);
  audio.sfx('swingHeavy', 'rulers');
  vibrate(12);
}
const SCENES: Record<string, Scene> = {
  /** 千年決裁：天から、巨大な承認の判が降ってくる */
  *kawabe(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze,
      R = w.fx.relief;
    F.director.play(SHOTS.boss.up, p, f);
    yield* F.wait(0.35, () => {
      f.act('swing:heavy', -0.24, 18);
      B.aura(f.x, 0, f.z, el, 1, 3);
      D.step();
    });
    F.director.play(SHOTS.boss.doom, p, f, 1, 0, dirTo(p.x, p.z, f.x, f.z));
    B.circle(p.x, 0.03, p.z, 2.1, el, 1.6, 2);
    w.fx.papers(p.x, 4, p.z, 40, 0xffffff, 5);
    audio.sfx('warn');
    const turn = dirTo(p.x, p.z, f.x, f.z);
    yield* F.wait(0.6, (k) => {
      const e = 1 - (1 - k) ** 3;
      R.put('seal', p.x, 6.4 - 2.7 * e, p.z, 0.5 + 1.05 * e, turn + (1 - e) * 2.4, el, e);
      B.sparks(p.x + rand(-1.4, 1.4), 3.4, p.z + rand(-1.4, 1.4), 2, el, 4);
      w.fx.addShake(0.05 + 0.05 * k);
      f.act('swing:heavy', -0.24, 18);
      D.step();
    });
    q.tail = (left) => {
      const k = Math.max(0, 1 - left / 0.16);
      R.put('seal', p.x, 3.7 * (1 - k * k), p.z, 1.55, turn, el, 1, left < 0.03 ? 0.32 : 0.06);
    };
  },
  /** 責任転嫁・無明剣：全ての光が消え、闇の中から斬りつける */
  *noguchi(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze;
    F.director.play(SHOTS.boss.wide, p, f, 1, 0, dirTo(p.x, p.z, f.x, f.z));
    w.fx.blackout(1.15);
    audio.sfx('dodge');
    yield* F.wait(0.32, () => {
      f.act('charge', f.t, 18);
      D.step();
    });
    for (let i = 0; i < 7; i++) {
      const a = i * 2.3 + 0.6;
      blink(q, ...round(F, a, 2.2));
      B.slash(p.x, rand(0.9, 1.5), p.z, a, 2 + i * 0.12, 1.5, (i % 2 ? 1 : -1) * rand(0.2, 1.3), el, 0.34, 0.86);
      gash(q, rand(-1.2, 1.2), 8);
      yield* F.wait(Math.max(0.05, 0.17 - i * 0.02), () => {
        f.act('swing:cross', 0.05, 40);
        D.step();
      });
    }
    blink(q, ...round(F, Math.PI, 3.4));
    yield* F.wait(0.14, () => {
      f.act('swing:cross', -0.24, 40);
      D.step();
    });
  },
  /** 無限長話・言霊縛り：語った言葉が輪になって、体を縛り上げる */
  *nagashima(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze,
      R = w.fx.relief;
    F.director.play(SHOTS.boss.up, p, f);
    audio.sfx('shout');
    yield* F.wait(0.3, () => {
      f.act('charge', f.t, 14);
      B.aura(f.x, 0, f.z, el, 1, 3);
      D.step();
    });
    F.director.play(SHOTS.boss.doom, p, f, 1, 0, dirTo(p.x, p.z, f.x, f.z));
    w.fx.shroud(1.4, 0.75);
    const words = (r: number, t: number, k = 1, stay = 0.06) => {
      for (let i = 0; i < 4; i++)
        R.put(
          'words',
          p.x,
          0.35 + i * 0.52,
          p.z,
          r * (1 + 0.16 * Math.abs(i - 1.5)),
          (i % 2 ? -1 : 1) * t * 5 + i,
          el,
          k,
          stay,
        );
    };
    const t0 = F.clock;
    let beat = 0;
    yield* F.wait(0.95, (k) => {
      words(3.4 - 2.5 * ease(k), F.clock - t0, Math.min(1, k * 4));
      if (k * 5 > beat) {
        beat++;
        audio.sfx('hit');
        w.fx.addShake(0.1);
        B.sparks(p.x, 1.2, p.z, 10, el, 6);
      }
      f.act('charge', f.t, 14);
      D.step();
    });
    B.twister(p.x, p.z, 1.1, 3.6, el, 0.7);
    audio.sfx('break');
    q.tail = (left) => words(0.9 - 0.25 * Math.max(0, 1 - left / 0.3), F.clock - t0, 1, left < 0.03 ? 0.25 : 0.06);
  },
  /** 凶星・百難降臨：剣を掲げて凶星を呼び、災いの星を降らせてから、自分も流れ星になって落ちる */
  *iiboshi(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze,
      x0 = f.x,
      z0 = f.z;
    F.director.play(SHOTS.boss.up, p, f);
    audio.sfx('shout');
    yield* F.wait(0.4, () => {
      f.act('swing:heavy', -0.24, 18);
      B.aura(f.x, 0, f.z, el, 1, 4);
      B.sparks(f.x, 2.4, f.z, 3, el, 7, 1.6);
      D.step();
    });
    for (let i = 0; i < 3; i++)
      B.sign({ x: p.x, y: 4.4, z: p.z }, 1.2 + i * 0.8, 5, dirTo(f.x, f.z, p.x, p.z), el, 1.3, i * 0.63);
    F.director.play(SHOTS.boss.doom, p, f, 1, 0, dirTo(p.x, p.z, f.x, f.z));
    let n = 0;
    yield* F.wait(0.95, (k) => {
      while (n < k * 16) {
        const [x, z] = round(F, n * 2.4, 0.6 + (n % 5) * 0.5),
          big = n % 4 === 0;
        n++;
        B.drop('spear', [x - 2.4, 8.5, z - 1.6], [x, 0.1, z], 0.26, big ? 0.9 : 0.5, el, () => {
          B.crack(x, z, big ? 1 : 0.6, el, 1);
          B.light(x, z, 5, el.b, 1.4);
          B.sparks(x, 0.3, z, big ? 16 : 7, el, 8, 1.3);
          w.fx.addShake(big ? 0.22 : 0.08);
          if (big) audio.sfx('hit');
        });
      }
      // 星を降らせながら、自分も宙へ駆け上がる
      const e = 1 - (1 - k) ** 2;
      f.y = 4 * e;
      f.go(x0 + (p.x - x0) * 0.3 * e, z0 + (p.z - z0) * 0.3 * e);
      f.act('swing:heavy', -0.24, 20);
      B.aura(f.x, f.y, f.z, el, 0.9, 3);
      D.step();
    });
    B.converge(f.x, f.y + 1.6, f.z, 40, 3, el);
    q.tail = () => B.sparks(f.x, f.y + 1, f.z, 5, el, 5);
  },
  /** 締切崩落：大時計が回りきった瞬間、大地ごと崩れ落ちる */
  *morishita(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze,
      R = w.fx.relief,
      turn = dirTo(p.x, p.z, f.x, f.z),
      // 横から写すカメラへ、文字盤の正面を向ける
      side = turn - 2.05,
      back = 1.5,
      x = p.x - Math.sin(side) * back,
      z = p.z - Math.cos(side) * back,
      dial = (k: number, on = 1, size = 2.1, stay = 0.06) => {
        R.put('dial', x, 2.2, z, size, side, el, on, stay);
        // 長い針と短い針。最後に、ちょうど真上で重なる
        R.put('hand', x, 2.2, z, size, side, el, on, stay, (1 - k) * Math.PI * 8);
        R.put('hand', x, 2.2, z, size * 0.62, side, el, on, stay, ((1 - k) * Math.PI * 8) / 12);
      };
    F.director.play(SHOTS.boss.up, p, f);
    yield* F.wait(0.3, () => {
      f.act('swing:heavy', -0.24, 18);
      B.aura(f.x, 0, f.z, el, 1, 3);
      D.step();
    });
    F.director.play(SHOTS.boss.doom, p, f, 1, 0, turn);
    let n = 0;
    yield* F.wait(0.95, (k) => {
      dial(k * k, Math.min(1, k * 5), 1.3 + 0.8 * ease(Math.min(1, k * 2)));
      while (n < k * 7) {
        const [a, b] = round(F, n * 2.4, 2.6 - n * 0.28);
        n++;
        B.pit(a, b, 0.5, 2.4);
        B.crack(a, b, 1, el, 1.4);
        B.pillar(a, b, 0.4, 3, el, 0.5);
        w.fx.debris(a, b, 0.3, 8, 0x8a7a60);
        w.fx.addShake(0.16);
        audio.sfx(n % 2 ? 'hit' : 'heavy');
      }
      f.act('swing:heavy', -0.24, 18);
      D.step();
    });
    audio.sfx('warn');
    q.tail = (left) => dial(1, 1, 2.1 + 0.5 * Math.max(0, 1 - left / 0.2), left < 0.03 ? 0.3 : 0.06);
  },
  /** 永劫回廊：時の輪に閉じ込め、四方八方から斬り続ける */
  *M(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze;
    for (let i = 0; i < 4; i++) B.circle(p.x, 0.04 + i * 0.75, p.z, 2.4 - i * 0.25, el, 1.9, i % 2 ? -4 : 4);
    F.director.play(SHOTS.boss.wide, p, f, 1, 0, dirTo(p.x, p.z, f.x, f.z));
    for (let i = 0; i < 8; i++) {
      blink(q, ...round(F, i * 2.5 + 0.4, 1.35));
      gash(q, (i % 2 ? 1 : -1) * rand(0.4, 1.2));
      B.circle(p.x, 0.03, p.z, 1 + i * 0.3, el, 0.5, 6);
      yield* F.wait(Math.max(0.055, 0.13 - i * 0.012), () => {
        f.act('swing:cross', 0.06, 40);
        D.step();
      });
    }
    blink(q, ...round(F, Math.PI, 3.6));
    f.dir = f.dirToPlayer;
  },
  /** 全額否認・零：八方から鎖を打ち込み、縛り上げて引き寄せる */
  *C(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze;
    F.director.play(SHOTS.boss.up, p, f);
    let n = 0;
    yield* F.wait(0.8, (k) => {
      while (n < k * 12) {
        const a = n++ * 2.4;
        B.trace(
          { x: p.x + Math.sin(a) * 5, y: 3.6 + (n % 3), z: p.z + Math.cos(a) * 5 },
          { x: p.x + Math.sin(a) * 0.2, y: rand(0.5, 1.7), z: p.z },
          el,
          1.1 - k * 0.5,
          0.12,
          8,
        );
        B.sparks(p.x, 1.2, p.z, 6, el, 7);
        w.fx.addShake(0.12);
        audio.sfx('hit');
      }
      f.act('charge', f.t, 18);
      D.step();
    });
    F.director.play(SHOTS.boss.wide, p, f, 1, 0, dirTo(p.x, p.z, f.x, f.z));
    B.cage({ x: p.x, y: 1.1, z: p.z }, 2.2, el, 0.6, [1.6, 0.4]);
    B.converge(p.x, 1.2, p.z, 50, 4, el);
    audio.sfx('break');
    yield* F.wait(0.3, () => D.step());
  },
  /** 獅子爆炎剣：天井近くまで跳び、炎をまとって落ちる */
  *G(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze,
      x0 = f.x,
      z0 = f.z;
    F.director.play(SHOTS.boss.up, p, f);
    B.slam(f.x, f.z, 2.4, el);
    w.fx.debris(f.x, f.z, 0.6, 16, 0x7a4a30);
    audio.sfx('heavy');
    yield* F.wait(0.62, (k) => {
      const e = 1 - (1 - k) ** 2.6;
      f.y = 4.2 * e;
      f.go(x0 + (p.x - x0) * 0.35 * e, z0 + (p.z - z0) * 0.35 * e);
      f.act('swing:heavy', -0.24, 24);
      B.aura(f.x, f.y, f.z, el, 1.2, 5);
      B.sparks(f.x, f.y + 1, f.z, 3, el, 6);
      D.step();
    });
    B.converge(f.x, f.y + 1.6, f.z, 40, 3, el);
    B.light(p.x, p.z, 8, el.a, 2);
    F.director.play(SHOTS.boss.wide, p, f, 1, 0, dirTo(p.x, p.z, x0, z0));
  },
  /** 最高決議・天上断罪：宙に浮き、裁きの雷を降らせる */
  *president(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze;
    F.director.play(SHOTS.boss.up, p, f);
    yield* F.wait(0.4, (k) => {
      f.y = 1.7 * ease(k);
      f.act('charge', f.t, 14);
      B.aura(f.x, f.y, f.z, el, 1, 3);
      D.step();
    });
    for (let i = 0; i < 3; i++)
      B.sign({ x: p.x, y: 3 + i * 0.9, z: p.z }, 1.4 + i * 0.7, 8 - i, dirTo(f.x, f.z, p.x, p.z), el, 1.5, i * 0.4);
    F.director.play(SHOTS.boss.wide, p, f, 1, 0, dirTo(p.x, p.z, f.x, f.z));
    let n = 0;
    yield* F.wait(0.85, (k) => {
      while (n < k * 9) {
        const [x, z] = round(F, n * 2.4, 0.5 + (n % 4) * 0.7);
        n++;
        B.bolt(x, z, 10, el, 1.8, 0.35);
        B.crack(x, z, 1, el, 0.9);
        B.light(x, z, 6, el.b, 1.6);
        w.fx.addShake(0.2);
        audio.sfx('hit');
      }
      f.y = 1.7;
      f.act('swing:heavy', -0.24, 18);
      D.step();
    });
  },
  /** 粛清・奈落落とし：左右から駆け抜けて斬り刻む */
  *mido(q) {
    const { F, f, D } = q,
      { p, w } = F,
      B = w.fx.blaze;
    F.director.play(SHOTS.boss.wide, p, f, 1, 0, dirTo(p.x, p.z, f.x, f.z));
    for (let i = 0; i < 5; i++) {
      const a = i * 2.2 + 0.7,
        [x0, z0] = round(F, a, 3),
        [x1, z1] = round(F, a + Math.PI + 0.3, 3);
      blink(q, x0, z0);
      f.dir = dirTo(x0, z0, x1, z1);
      let cut = false;
      yield* F.wait(0.13, (k) => {
        f.go(x0 + (x1 - x0) * k, z0 + (z1 - z0) * k);
        f.act('rush', f.t * 2, 40);
        F.cue(() => B.ghost(f.model, 0.25, undefined, 1.4));
        if (k > 0.45 && !cut) {
          cut = true;
          gash(q, (i % 2 ? 1 : -1) * 0.8, 7);
          B.gash(p.x, p.z, f.dir, 2.6, 0.16, 2);
        }
        D.step();
      });
    }
    blink(q, ...round(F, Math.PI, 4));
    w.fx.shroud(0.8, 0.6);
  },
  /** 闇の分身が取り囲み、いっせいに襲う */
  *dark(q) {
    const { F, f, D, el } = q,
      { p, w } = F,
      B = w.fx.blaze;
    w.fx.shroud(1.6, 0.8);
    B.smoke(f.x, 0.9, f.z, 20, el, 1.2, 1.4);
    F.director.play(SHOTS.boss.wide, p, f, 1, 0, dirTo(p.x, p.z, f.x, f.z));
    for (let i = 0; i < 6; i++) {
      blink(q, ...round(F, (i / 6) * Math.PI * 2 + 0.5, 2.5));
      B.ghost(f.model, 1.1, undefined, 2);
      B.smoke(f.x, 0.6, f.z, 6, el, 0.5, 0.9);
      yield* F.wait(0.085, () => {
        f.act('swing:heavy', -0.22, 40);
        D.step();
      });
    }
    for (let i = 0; i < 6; i++) {
      const [x, z] = round(F, (i / 6) * Math.PI * 2 + 0.5, 2.5);
      B.trace({ x, y: 1.4, z }, { x: p.x * 2 - x, y: 0.9, z: p.z * 2 - z }, el, 0.45, 0.06);
      gash(q, i * 0.5, 6);
      yield* F.wait(0.05, () => D.step());
    }
    blink(q, ...round(F, Math.PI, 3.4));
  },
};

export function* grandArte(F: Fight, f: Foe, a: FoeAct, D: Defence, el: Element): Script {
  const { p, w } = F,
    { ult, look } = f.kit!,
    q: Stage = { F, f, D, el };
  F.director.play(SHOTS.menace, f, p);
  unleash(w, f, p, el);
  audio.sfx('shout');
  yield* F.wait(0.2, () => {
    f.act('charge', f.t, 18);
    f.dir = f.dirToPlayer;
    D.step();
  });
  w.events.menace(a.name, ult!.line, f);
  // 顔の帯が明けた所から、一気に動き出す
  w.fx.blaze.mood(true, 0x0a0a18);
  yield* F.wait(0.12, () => {
    f.act('charge', f.t, 18);
    D.step();
  });
  yield* (SCENES[f.key] ?? SCENES.dark)(q);
  yield* pounce(F, f, D, a.poses?.[0] ?? 'heavy', a.beats[0] * 0.5, f.y > 1 ? 0 : 0.9, q.tail);
  F.later(0.55, () => w.fx.blaze.mood(false));
  // 一撃の後も、光が広がり続ける
  const [x, z] = [p.x, p.z];
  F.director.play(SHOTS.boss.hit, p, f);
  w.fx.impact = 0.14;
  w.fx.hitStop(0.16);
  w.fx.slow(0.3, 0.25);
  for (let i = 1; i <= 3; i++)
    F.later(i * 0.09, () => {
      const B = w.fx.blaze;
      w.fx.ring(x, z, 3 + i * 2.6, el.b, 0.5);
      w.fx.addShake(0.35);
      if (look === 'fire' || look === 'blade')
        for (let k = 0; k < 6; k++) {
          const t = (k / 6) * Math.PI * 2 + i;
          B.pillar(x + Math.sin(t) * i * 1.3, z + Math.cos(t) * i * 1.3, 0.55, 5 - i, el, 0.6);
        }
      else B.dome(x, 0.2, z, 2 + i * 1.6, el, 0.45);
      B.sparks(x, 1, z, 26, el, 12, 1.4);
    });
}
