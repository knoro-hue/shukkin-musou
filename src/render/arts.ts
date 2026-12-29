import { audio } from '../audio/audio';
import { PLAIN_LIGHT, type Element } from '../config/look';
import { rand } from '../core/math';
import type { P3 } from './blaze';
import type { Effects } from './effects';

/**
 * 技ごとの固有の光。武器5種×10技の、溜め・途中・締めに1つずつ割り当てる（config/moves.ts、specials.ts、artes.ts）。
 * どれも細い線・輪・線画の図形だけで描き、共通の爆発や煙は使わない。
 */
export interface Scene {
  fx: Effects;
  el: Element;
  /** 打つ側の手元（銃口・手のひら） */ hand: P3;
  /** 打つ側の向き */ dir: number;
  /** 相手の体の真ん中 */ to: P3;
  /** 当たる全員 */ all: P3[];
  /** 何撃目か */ n: number;
  /** 光が手元から相手へ届くまでの秒数 */ fly: number;
  /** 戦いの時間で遅らせて動かす */ later: (sec: number, run: () => void) => void;
}
type Art = (s: Scene) => void;
const HALF = Math.PI / 2,
  /** 薬莢の色 */ SHELL = 0xc2a052,
  up = (p: P3, y: number): P3 => ({ x: p.x, y: p.y + y, z: p.z }),
  floor = (p: P3, y = 0.05): P3 => ({ x: p.x, y, z: p.z }),
  /** p から dir の向きへ d、左へ side だけずらした所 */
  go = (p: P3, dir: number, d: number, side = 0, y = 0): P3 => ({
    x: p.x + Math.sin(dir) * d + Math.cos(dir) * side,
    y: p.y + y,
    z: p.z + Math.cos(dir) * d - Math.sin(dir) * side,
  }),
  /** 細い三日月。tilt 0 で水平、1.57 で縦 */
  moon = (s: Scene, p: P3, r: number, half: number, tilt: number, t = 0.34, thin = 0.9, dir = s.dir) =>
    s.fx.blaze.slash(p.x - Math.sin(dir) * r, p.y, p.z - Math.cos(dir) * r, dir, r, half, tilt, s.el, t, thin),
  /** 相手を中心に1周する、細い輪 */
  hoop = (s: Scene, p: P3, r: number, tilt = 0, t = 0.36, thin = 0.93) =>
    s.fx.blaze.slash(p.x, p.y, p.z, rand(0, 6.28), r, 3.1, tilt, s.el, t, thin),
  /** 画面を横切る、髪の毛ほどの線 */
  rift = (s: Scene, p: P3, len: number, a: number, t: number, wide = 0.006) =>
    s.fx.blaze.streak(p.x, p.y, p.z, len, a, s.el, t, wide),
  /** 巨大なX字 */
  cross = (s: Scene, p: P3, len: number, t: number, wide = 0.018) => {
    for (const a of [0.72, -0.72]) {
      rift(s, p, len, a, t, wide);
      rift(s, up(p, 0.09), len * 0.8, a, t * 0.8, wide * 0.4);
    }
  },
  /** 真下への叩き落とし */
  spike = (s: Scene, p: P3) => {
    const B = s.fx.blaze;
    for (const x of [-0.22, 0, 0.22])
      B.trace(go(p, s.dir, 0, x, 2.2), floor(go(p, s.dir, 0, x)), s.el, 0.3, x ? 0.02 : 0.045);
    s.later(0.09, () => {
      hoop(s, floor(p, 0.12), 1.7, 0, 0.34);
      B.crack(p.x, p.z, 1.3, s.el, 1.2);
      audio.cue('land');
    });
  };

const LIST = {
  // --- 拳 ---
  /** 拳の通り道に残る、細い白線 */
  jab: (s) => {
    s.fx.blaze.trace(s.hand, go(s.to, s.dir, 0.3, 0, 0.25), PLAIN_LIGHT, 0.24, 0.03);
  },
  /** 顎を掠める横の弧 */
  hook: (s) => {
    moon(s, up(s.to, 0.42), 1, 1.1, 0.12, 0.32, 0.92);
    s.fx.blaze.trace(go(s.to, s.dir, 0, 1, 0.42), go(s.to, s.dir, 0, -1.2, 0.5), PLAIN_LIGHT, 0.26, 0.025);
  },
  /** 腹へめり込む小さな輪 */
  gut: (s) => {
    const p = up(s.to, -0.15);
    s.fx.blaze.ring(p.x, p.y, p.z, s.dir, 0.55, s.el, 0.24);
  },
  /** 拳のめり込んだ所から、背中へ抜ける圧 */
  dent: (s) => {
    const B = s.fx.blaze,
      p = { ...s.hand };
    B.ring(p.x, p.y, p.z, s.dir, 0.42, s.el, 0.2);
    for (let i = 0; i < 3; i++) {
      const q = go(p, s.dir, 0.45 + i * 0.05, (i - 1) * 0.12, (i - 1) * 0.1);
      B.trace(q, go(q, s.dir, 1.1 - Math.abs(i - 1) * 0.35, (i - 1) * 0.18, (i - 1) * 0.12), s.el, 0.22, 0.022);
    }
  },
  /** 膝でかち上げた顎から、真上へ抜ける圧 */
  rise: (s) => {
    const B = s.fx.blaze,
      p = { ...s.hand };
    B.ring(p.x, p.y, p.z, s.dir, 0.6, s.el, 0.24);
    hoop(s, up(p, 0.12), 0.75, 0.2, 0.3);
    for (let i = 0; i < 7; i++) {
      const k = i / 6 - 0.5,
        q = go(p, s.dir, 0.12, k * 0.3, 0.12);
      B.trace(
        q,
        go(q, s.dir, 0.5 - Math.abs(k) * 0.3, k * 1.5, 1.7 - Math.abs(k) * 1.5),
        s.el,
        0.28,
        i % 2 ? 0.018 : 0.036,
      );
    }
  },
  /** こめかみへの返し */
  temple: (s) => {
    const p = up(s.to, 0.5);
    moon(s, p, 1.1, 1.2, -0.25, 0.34, 0.92);
    s.fx.blaze.ring(p.x, p.y, p.z, s.dir + HALF, 0.6, s.el, 0.26);
    rift(s, p, 2.6, -0.2, 0.26, 0.02);
  },
  /** 斜め上から振り下ろす、三筋の圧 */
  hammer: (s) => {
    const B = s.fx.blaze;
    for (const x of [-0.3, 0, 0.3])
      B.trace(go(s.to, s.dir, -1.1, x, 1.7), floor(go(s.to, s.dir, 0.5, x)), s.el, 0.34, x ? 0.025 : 0.06);
    hoop(s, floor(s.to, 0.1), 1.5, 0, 0.4);
    B.crack(s.to.x, s.to.z, 1.2, s.el, 1.2);
  },
  /** 真上へ抜ける線 */
  soar: (s) => {
    const B = s.fx.blaze;
    for (const x of [-0.35, 0, 0.35])
      B.trace(floor(go(s.to, s.dir, 0, x)), go(s.to, s.dir, 0, x * 0.4, 3 - Math.abs(x)), s.el, 0.4, x ? 0.02 : 0.05);
    moon(s, s.to, 1.2, 1.2, 1.45, 0.36, 0.92);
    hoop(s, floor(s.to, 0.1), 1, 0, 0.3);
  },
  /** 空中からの叩き落とし */
  spike: (s) => spike(s, s.to),
  /** 胸を打ち抜き、背中へ抜ける輪 */
  pierce: (s) => {
    const B = s.fx.blaze;
    B.trace(s.hand, go(s.to, s.dir, 2.6), s.el, 0.32, 0.05);
    for (let i = 0; i < 3; i++)
      s.later(i * 0.05, () => {
        const p = go(s.to, s.dir, 0.2 + i * 0.7);
        B.ring(p.x, p.y, p.z, s.dir, 0.45 + i * 0.3, s.el, 0.34);
      });
  },
  /** 足元から前へ、扇に広がる拳圧の輪 */
  fan: (s) => {
    const B = s.fx.blaze,
      far = Math.hypot(s.to.x - s.hand.x, s.to.z - s.hand.z) + 1.5;
    B.crack(s.hand.x, s.hand.z, 1.1, s.el, 1.2);
    for (let k = 0; k < 3; k++)
      s.later(k * 0.07, () => {
        for (const a of [-0.42, 0, 0.42]) {
          const p = go(s.hand, s.dir + a, far * (0.25 + k * 0.33));
          B.ring(p.x, 1.05, p.z, s.dir + a, 0.5 + k * 0.32, s.el, 0.38);
        }
      });
  },
  /** 短く硬直させる、急所の小さなX */
  lock: (s) => {
    const p = up(s.to, 0.35);
    cross(s, p, 1.5, 0.3, 0.03);
    s.fx.blaze.sign(p, 0.45, 4, s.dir + Math.PI, s.el, 0.6, 0.78);
  },
  /** 相手の背後に開く、巨大な拳圧の輪 */
  overlord: (s) => {
    const B = s.fx.blaze;
    B.trace(s.hand, go(s.to, s.dir, 5), s.el, 0.4, 0.09);
    for (let i = 0; i < 3; i++)
      s.later(i * 0.08, () => {
        const p = go(s.to, s.dir, 0.9 + i * 0.6);
        B.ring(p.x, p.y + 0.3, p.z, s.dir, 2.6 - i * 0.6, s.el, 0.6);
      });
  },
  /** 目に見えない速さの連打。左右の拳の線 */
  flurry: (s) => {
    const x = s.n % 2 ? 0.3 : -0.3,
      y = [0.1, 0.4, -0.2, 0.25, 0][s.n % 5];
    s.fx.blaze.trace(go(s.to, s.dir, -1, x), go(s.to, s.dir, 0.5, -x * 0.4, y), PLAIN_LIGHT, 0.2, 0.035);
    const p = up(s.to, y);
    s.fx.blaze.ring(p.x, p.y, p.z, s.dir, 0.6, s.el, 0.2);
  },
  // --- 刀 ---
  /** 真一文字。細い三日月 */
  crescent: (s) => {
    moon(s, up(s.to, 0.15), 2, 1.15, 0.05, 0.4, 0.93);
    rift(s, up(s.to, 0.15), 4.4, 0.03, 0.3, 0.01);
  },
  /** 右上から左下への袈裟 */
  kesa: (s) => {
    moon(s, s.to, 1.7, 1.1, 0.8, 0.34);
  },
  /** 手首を返した切り上げ */
  recut: (s) => {
    moon(s, s.to, 1.9, 1.2, -0.85, 0.4);
    rift(s, s.to, 4, 0.8, 0.3, 0.012);
  },
  /** 頭上から床までの、一本の縦線 */
  coffin: (s) => {
    const B = s.fx.blaze;
    B.trace(up(s.to, 2.4), floor(s.to), s.el, 0.5, 0.06);
    moon(s, s.to, 1.8, 1.1, HALF, 0.42, 0.92);
    B.crack(s.to.x, s.to.z, 1.7, s.el, 1.4);
    B.trace(floor(go(s.to, s.dir, -1.2)), floor(go(s.to, s.dir, 1.6)), s.el, 0.5, 0.04);
  },
  /** 地面すれすれから、天へ昇る弧 */
  dragon: (s) => {
    const B = s.fx.blaze;
    B.trace(floor(go(s.to, s.dir, -1.6)), floor(s.to), s.el, 0.3, 0.03);
    for (let i = 0; i < 3; i++)
      s.later(i * 0.05, () => moon(s, up(s.to, -0.3 + i * 0.75), 1.3 + i * 0.25, 1.15, 1.35 - i * 0.12, 0.4, 0.92));
    B.trace(floor(s.to), up(s.to, 3), s.el, 0.42, 0.03);
  },
  /** 天から真下への断ち割り。横の光は一切出さない */
  kabuto: (s) => {
    const B = s.fx.blaze;
    B.trace(up(s.to, 3.6), floor(s.to), s.el, 0.55, 0.07);
    for (const x of [-0.12, 0.12]) B.trace(go(s.to, s.dir, 0, x, 3), floor(go(s.to, s.dir, 0, x)), s.el, 0.4, 0.015);
    moon(s, up(s.to, 0.3), 2.2, 1.2, HALF, 0.45, 0.93);
    s.later(0.05, () => {
      B.trace(floor(go(s.to, s.dir, -1.4)), floor(go(s.to, s.dir, 2.4)), s.el, 0.6, 0.05);
      B.crack(s.to.x, s.to.z, 1.9, s.el, 1.5);
      audio.cue('crack', 0.8);
    });
  },
  /** すれ違った後、遅れて走る斬撃の線 */
  passing: (s) => {
    rift(s, s.to, 6.5, 0.06, 0.34, 0.004);
    rift(s, up(s.to, 0.06), 4.5, 0.06, 0.26, 0.002);
    s.fx.blaze.trace(go(s.to, s.dir, -2.4), go(s.to, s.dir, 2.4), s.el, 0.36, 0.02);
    audio.cue('harisen.smash', 0.7);
  },
  /** 水平よりやや低い、大きな薙ぎ払い */
  reap: (s) => {
    const o = go(s.hand, s.dir, -0.7);
    for (let i = 0; i < 3; i++)
      s.later(i * 0.05, () => hoop(s, { ...o, y: 0.75 + i * 0.12 }, 2.4 + i * 0.5, 0.05, 0.42));
    for (const p of s.all) rift(s, up(p, -0.3), 2.6, 0.05, 0.3, 0.014);
  },
  /** 刃と刃が擦れる、金属の火花 */
  clash: (s) => {
    const B = s.fx.blaze,
      p = go(s.hand, s.dir, 0.15);
    B.sparks(p.x, p.y, p.z, 26, SPARK, 11, 0.9);
    B.flare(p.x, p.y, p.z, 0.8, SPARK, 0.12);
    rift(s, p, 2.2, 0.9, 0.22, 0.02);
    audio.sfx('guard');
  },
  /** 切っ先が抜ける、一直線の突き */
  thrust: (s) => {
    s.fx.blaze.trace(s.hand, go(s.to, s.dir, 2), s.el, 0.36, 0.045);
    s.fx.blaze.ring(s.to.x, s.to.y, s.to.z, s.dir, 0.55, s.el, 0.3);
  },
  /** 画面を斜めに裂く、1本の断絶線 */
  sever: (s) => {
    rift(s, s.to, 34, 0.52, 0.95, 0.0035);
    rift(s, s.to, 26, 0.52, 0.7, 0.0012);
  },
  /** 納刀の音とともに、遅れて線が開く */
  verdict: (s) => {
    rift(s, s.to, 9, 0.52, 0.4, 0.014);
    s.fx.blaze.sparks(s.to.x, s.to.y, s.to.z, 14, s.el, 8, 0.4);
    audio.cue('draw', 1.2);
  },
  /** 囲んだ3方向からの線。1撃ごとに角度を変える */
  triad: (s) => {
    const a = [0.95, -0.5, 0.12][s.n % 3];
    rift(s, up(s.to, 0.25 - (s.n % 3) * 0.2), 16, a, 1.1, 0.0045);
    moon(s, s.to, 2, 1.2, a, 0.36, 0.93);
  },
  /** 空間ごとの縦断 */
  extinction: (s) => {
    LIST.kabuto(s);
    rift(s, s.to, 34, HALF, 1, 0.0045);
    s.later(0.12, () => {
      for (const x of [-0.5, 0.5]) rift(s, go(s.to, s.dir, 0, x), 20, HALF + x * 0.05, 0.6, 0.0015);
    });
  },

  // --- 二刀流 ---
  /** 低い牽制 */
  low: (s) => {
    moon(s, up(s.to, -0.55), 1.3, 1, 0.15, 0.26, 0.93);
  },
  /** 首元を払う */
  neck: (s) => {
    moon(s, up(s.to, 0.45), 1.4, 1.1, -0.12, 0.34, 0.94);
    rift(s, up(s.to, 0.45), 2.8, -0.08, 0.26, 0.012);
  },
  /** 螺旋に昇る、左右交互の刃 */
  helix: (s) => {
    const y = -0.55 + (s.n % 4) * 0.36;
    hoop(s, up(s.to, y), 1.25, s.n % 2 ? 0.45 : -0.45, 0.4, 0.94);
  },
  /** 外から内へ閉じる、はさみ */
  scissor: (s) => {
    const B = s.fx.blaze,
      p = up(s.to, 0.35);
    for (const k of [-1, 1])
      B.trace(go(p, s.dir, -0.3, k * 1.6, 0.35), go(p, s.dir, 0.2, -k * 0.5, -0.1), s.el, 0.34, 0.04);
    s.later(0.05, () => cross(s, p, 2, 0.3, 0.022));
  },
  /** 左右の翼のように、対で昇る弧 */
  wings: (s) => {
    const B = s.fx.blaze;
    for (const k of [-1, 1]) {
      const p = go(s.to, s.dir, 0, k * 0.55);
      B.trace(floor(p), go(p, s.dir, 0, k * 0.6, 2.2), s.el, 0.42, 0.03);
      moon(s, up(p, 0.4), 1.4, 1.1, HALF - k * 0.35, 0.42, 0.93);
    }
  },
  /** 宙の相手を、いろいろな向きから刻む */
  whirl: (s) => {
    moon(s, s.to, 1.5, 1.1, [0.7, -0.7, 0.2, -1.1][s.n % 4], 0.28, 0.94, rand(0, 6.28));
  },
  /** 背中への浅い1本 */
  scratch: (s) => {
    rift(s, s.to, 2, 0.5, 0.2, 0.02);
  },
  /** 背中への、細いX */
  backstab: (s) => {
    cross(s, s.to, 4.2, 0.4);
  },
  /** 交差した2本の刃で、宙から床へ叩き落とす */
  talon: (s) => {
    const B = s.fx.blaze;
    for (const k of [-1, 1])
      B.trace(go(s.to, s.dir, 0, k * 1.1, 1.9), floor(go(s.to, s.dir, 0, -k * 0.5)), s.el, 0.34, 0.035);
    s.later(0.09, () => {
      cross(s, floor(s.to, 0.35), 3, 0.32, 0.012);
      hoop(s, floor(s.to, 0.12), 1.4, 0, 0.32);
      audio.cue('land');
    });
  },
  /** 刻んだ全ての線が一斉に開き、最後に大きなXが残る */
  severance: (s) => {
    for (let i = 0; i < 9; i++) rift(s, go(s.to, s.dir, 0, (i - 4) * 0.2), 26, i * 0.349 + 0.1, 0.34, 0.0018);
    s.later(0.1, () => cross(s, s.to, 30, 1, 0.005));
  },
  /** 自分の周りに重なる、細いリボンの輪 */
  ribbons: (s) => {
    const o = go(s.hand, s.dir, -0.7);
    for (let i = 0; i < 7; i++)
      s.later(i * 0.06, () =>
        hoop(s, { ...o, y: 0.35 + (i % 4) * 0.36 }, 1.6 + i * 0.28, (i % 2 ? 1 : -1) * 0.12, 0.4, 0.955),
      );
  },
  /** 交差した刃で弾く */
  bar: (s) => {
    LIST.clash(s);
    cross(s, go(s.hand, s.dir, 0.2), 1.6, 0.26, 0.022);
  },
  /** 交差を開き、両脇を裂く */
  open: (s) => {
    const B = s.fx.blaze;
    for (const k of [-1, 1]) {
      B.trace(go(s.to, s.dir, -0.2, 0, 0.2), go(s.to, s.dir, 0.3, k * 2, -0.1), s.el, 0.4, 0.04);
      moon(s, go(s.to, s.dir, 0, k * 0.4), 1.5, 1, k * 0.5, 0.36, 0.93);
    }
  },
  /** 画面いっぱいの、細く巨大なX */
  crucifix: (s) => {
    cross(s, s.to, 24, 0.95, 0.0045);
    s.later(0.15, () => cross(s, s.to, 14, 0.4, 0.002));
  },
  /** 四方八方の、無数の交差線 */
  myriad: (s) => {
    for (let i = 0; i < 2; i++)
      rift(s, go(s.to, s.dir, 0, rand(-0.7, 0.7), rand(-0.6, 0.8)), rand(6, 15), rand(-1.5, 1.5), 0.5, 0.006);
    moon(s, s.to, rand(1.3, 2.2), 1.2, rand(-1.4, 1.4), 0.26, 0.95, rand(0, 6.28));
  },

  // --- 銃 ---
  /** 銃口の光、細い弾道、薬莢 */
  shot: (s) => {
    const B = s.fx.blaze;
    B.flare(s.hand.x, s.hand.y, s.hand.z, 0.6, s.el, 0.09);
    s.fx.muzzle(s.hand.x, s.hand.y, s.hand.z, s.dir);
    B.trace(s.hand, go(s.to, s.dir, 2.5), s.el, 0.26, 0.022);
    s.fx.shell(s.hand.x, s.hand.y, s.hand.z);
  },
  /** 2発で姿勢を崩す */
  double: (s) => {
    LIST.shot(s);
    s.fx.blaze.ring(s.to.x, s.to.y, s.to.z, s.dir, 0.6, s.el, 0.26);
  },
  /** 膝を撃ち抜く、低い弾道 */
  knee: (s) => {
    const B = s.fx.blaze,
      p = floor(s.to, 0.45);
    B.flare(s.hand.x, s.hand.y, s.hand.z, 1, s.el, 0.12);
    s.fx.muzzle(s.hand.x, s.hand.y, s.hand.z, s.dir, 1.4);
    B.trace(s.hand, go(p, s.dir, 1, 0, -0.35), s.el, 0.34, 0.045);
    hoop(s, p, 0.9, 0, 0.34);
    B.crack(s.to.x, s.to.z, 0.9, s.el, 1.1);
    s.fx.shell(s.hand.x, s.hand.y, s.hand.z);
  },
  /** 床で跳ねて、斜め上へ抜ける */
  ricochet: (s) => {
    const B = s.fx.blaze,
      p = floor(go(s.to, s.dir, -0.9));
    B.flare(s.hand.x, s.hand.y, s.hand.z, 0.8, s.el, 0.1);
    B.trace(s.hand, p, s.el, 0.26, 0.03);
    B.sparks(p.x, p.y, p.z, 10, SPARK, 7, 1.2);
    s.later(0.04, () => B.trace(p, go(s.to, s.dir, 1.4, 0, 2.2), s.el, 0.36, 0.04));
    s.fx.shell(s.hand.x, s.hand.y, s.hand.z);
  },
  /** 宙の相手を撃ち、最後に叩き落とす */
  shootdown: (s) => {
    LIST.shot(s);
    spike(s, s.to);
  },
  /** 3点の短い連射 */
  burst: (s) => {
    LIST.shot(s);
    const p = go(s.to, s.dir, 0, (s.n - 1) * 0.25, (s.n % 2) * 0.2);
    s.fx.blaze.ring(p.x, p.y, p.z, s.dir, 0.32, s.el, 0.2);
  },
  /** 扇に並ぶ弾道。撃つたびに1本ずつ、左から右へ残る */
  sweep: (s) => {
    const B = s.fx.blaze,
      a = s.dir + (0.5 - s.n / 4) * 1.1;
    B.flare(s.hand.x, s.hand.y, s.hand.z, 0.6, s.el, 0.09);
    B.trace(s.hand, go(s.hand, a, 10, 0, -0.25), s.el, 0.7, 0.026);
    s.fx.shell(s.hand.x, s.hand.y, s.hand.z);
  },
  /** 踏み込みの頭を撃ち抜く、1本の弾道 */
  instant: (s) => {
    const B = s.fx.blaze,
      p = up(s.to, 0.35);
    B.flare(s.hand.x, s.hand.y, s.hand.z, 0.9, s.el, 0.12);
    B.trace(s.hand, go(p, s.dir, 4), s.el, 0.42, 0.04);
    B.ring(p.x, p.y, p.z, s.dir, 0.7, s.el, 0.32);
    rift(s, p, 3, 0, 0.24, 0.012);
    s.fx.shell(s.hand.x, s.hand.y, s.hand.z);
  },
  /** 銃口を突きつけた、最後の1発 */
  execute: (s) => {
    const B = s.fx.blaze;
    LIST.shot(s);
    B.trace(s.to, go(s.to, s.dir, 7), s.el, 0.5, 0.07);
    for (let i = 0; i < 3; i++)
      s.later(i * 0.05, () => {
        const p = go(s.to, s.dir, 0.5 + i * 0.8);
        B.ring(p.x, p.y, p.z, s.dir, 0.7 + i * 0.25, s.el, 0.36);
      });
  },
  /** 照準の円と十字 */
  scope: (s) => {
    const B = s.fx.blaze,
      face = s.dir + Math.PI;
    B.wheel(s.to, 1.1, face, HALF, s.el, 1.1, 0, [2.2, 0.8]);
    for (const a of [0, HALF]) rift(s, s.to, 3, a, 1, 0.004);
  },
  /** 画面を呑み込む、極太の雷の光線。太い稲妻がからみつき、床へも落ち続ける。n=1 は、ひと回り細い */
  judgement: (s) => {
    const B = s.fx.blaze,
      M = s.fx.magic,
      k = s.n === 1 ? 0.6 : 1,
      sec = s.n === 1 ? 0.75 : 1.05,
      from = go(s.hand, s.dir, 0.15),
      far = go(s.hand, s.dir, 18);
    B.beam(from.x, from.y, from.z, s.dir, 18, 2.1 * k, s.el, sec);
    B.beam(from.x, from.y, from.z, s.dir, 18, 0.9 * k, PLAIN_LIGHT, sec * 0.8);
    B.flare(from.x, from.y, from.z, 3 * k, s.el, 0.3);
    s.fx.release(from.x, from.y, from.z, 1, 1);
    s.fx.shock(from.x, from.y, from.z);
    s.fx.flash = Math.max(s.fx.flash, 0.55);
    audio.sfx('special');
    audio.cue('boom', 1, 0.6);
    audio.cue('stapler.cannon', 1, 0.7);
    const n = Math.round(sec / 0.045);
    for (let i = 0; i < n; i++)
      s.later(i * 0.045, () => {
        const d = 0.8 + (i % 6) * 1.7,
          p = go(from, s.dir, d),
          q = (r: number) => rand(-r, r) * k;
        // 光線のふちを走る稲妻と、床へ落ちる放電
        for (let j = 0; j < 2; j++)
          M.bolt(
            go(from, s.dir, 0.3, q(0.5), q(0.5)),
            { ...go(far, s.dir, 0, q(3)), y: Math.max(0.1, far.y + q(3)) },
            s.el,
            0.9 * k,
            0.14,
          );
        const e = go(from, s.dir, rand(1.5, 11), q(1.4));
        M.bolt(e, { ...go(e, s.dir, rand(-1, 1), q(2.6)), y: 0.05 }, s.el, 0.5, 0.18);
        M.crackle(go(from, s.dir, rand(1, 8), 0, q(1.4)), 3, 1.5 * k, s.el, 0.16);
        if (i % 2 === 0) B.ring(p.x, p.y, p.z, s.dir, (1.9 + (i % 3) * 0.35) * k, s.el, 0.26);
        if (i % 3 === 0) {
          B.flare(from.x, from.y, from.z, 1.7 * k, s.el, 0.12);
          B.sparks(s.to.x, s.to.y, s.to.z, 12, s.el, 14);
          s.fx.dust(e.x, e.z, s.dir + rand(-1, 1));
        }
        s.fx.addShake(0.34 * k + 0.1);
      });
    s.fx.debris(s.hand.x, s.hand.z, s.hand.y, 3, SHELL);
  },

  // --- 魔導書 ---
  /** 線画の小さな衝撃弾が、まっすぐ飛ぶ */
  mote: (s) => {
    const B = s.fx.blaze,
      far = Math.hypot(s.to.x - s.hand.x, s.to.z - s.hand.z);
    for (let i = 0; i < 6; i++)
      s.later((i / 6) * s.fly, () => {
        const k = i / 6;
        B.sign(
          go(s.hand, s.dir, far * k, 0, (s.to.y - s.hand.y) * k),
          0.2 + k * 0.12,
          6,
          s.dir + Math.PI,
          s.el,
          0.16,
          i,
        );
      });
    s.later(s.fly, () => {
      B.sign(s.to, 0.9, 6, s.dir + Math.PI, s.el, 0.36, 0, [0.3, 1.1]);
      B.ring(s.to.x, s.to.y, s.to.z, s.dir, 0.7, s.el, 0.3);
    });
  },
  /** 黒い術式の輪と、立ち上がる鎖 */
  chains: (s) => {
    const B = s.fx.blaze;
    B.under(s.to.x, 0.04, s.to.z, 1.9, s.el, 1.4, true);
    B.wheel(floor(s.to, 0.06), 1.6, 0, 0, s.el, 1.5, 1.2, [0.6, 1]);
    for (let i = 0; i < 6; i++)
      s.later(s.fly * 0.4 + i * 0.03, () => {
        const a = (i / 6) * 6.283,
          p = { x: s.to.x + Math.sin(a) * 1.45, y: 0.05, z: s.to.z + Math.cos(a) * 1.45 };
        B.trace(p, go(s.to, a + Math.PI, 0.25, 0, 0.3 - (i % 3) * 0.35), s.el, 1, 0.075, 9);
      });
    audio.sfx('guard');
  },
  /** 上空の薄い陣と、真下へ走る重力の線 */
  gravity: (s) => {
    const B = s.fx.blaze,
      top = floor(s.to, 3.4);
    B.wheel(top, 1.7, 0, 0, s.el, 1, 0.8, [0.7, 1]);
    for (let i = 0; i < 8; i++)
      s.later(s.fly * 0.6 + (i % 4) * 0.03, () => {
        const a = i * 2.4,
          r = 0.25 + (i % 4) * 0.35,
          p = { x: top.x + Math.sin(a) * r, y: top.y, z: top.z + Math.cos(a) * r };
        B.trace(p, floor(p), s.el, 0.4, i % 2 ? 0.02 : 0.04);
      });
    s.later(s.fly, () => {
      hoop(s, floor(s.to, 0.1), 1.8, 0, 0.4);
      B.crack(s.to.x, s.to.z, 1.6, s.el, 1.3);
    });
  },
  /** 逆に回る陣と、上へ流れる線 */
  reverse: (s) => {
    const B = s.fx.blaze;
    B.wheel(floor(s.to, 0.06), 1.7, 0, 0, s.el, 1.2, -4.5, [1.1, 0.9]);
    for (let i = 0; i < 6; i++)
      s.later(s.fly * 0.5 + i * 0.05, () => {
        const a = i * 1.9,
          p = { x: s.to.x + Math.sin(a) * 1.1, y: 0.05, z: s.to.z + Math.cos(a) * 1.1 };
        B.trace(p, up(p, 2.6), s.el, 0.4, 0.022);
      });
  },
  /** 3枚の結晶板が、同時に閉じる */
  plates: (s) => {
    const B = s.fx.blaze;
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < 4; k++)
        s.later((k / 4) * s.fly, () => {
          const a = s.dir + (i / 3) * 6.283 + 0.5,
            p = go(s.to, a, 1.9 * (1 - (k / 4) ** 2));
          B.sign(p, 0.55, 3 + i, a, s.el, k === 3 ? 0.4 : s.fly / 3, k * 0.4);
        });
    s.later(s.fly, () => spike(s, s.to));
  },
  /** 自分の周りの空間がゆがむ */
  phase: (s) => {
    const B = s.fx.blaze,
      o = go(s.hand, s.dir, -0.6);
    for (let i = 0; i < 3; i++)
      s.later(i * 0.05, () => hoop(s, { ...o, y: 0.5 + i * 0.5 }, 1.1 + i * 0.2, i ? 0.3 : -0.3, 0.34));
    s.fx.shock(o.x, 1.2, o.z);
    s.later(s.fly, () => {
      for (const a of [0.2, 1.25, -0.85]) rift(s, s.to, 3.4, a, 0.36, 0.014);
      B.sign(s.to, 1, 4, s.dir + Math.PI, s.el, 0.4, 0.4, [1.2, 0.5]);
      s.fx.shock(s.to.x, s.to.y, s.to.z);
    });
  },
  /** 敵陣いっぱいの陣と、内側で脈打つ小さな術式 */
  domain: (s) => {
    const B = s.fx.blaze,
      n = s.all.length,
      c = {
        x: s.all.reduce((v, p) => v + p.x, 0) / n,
        y: 0.06,
        z: s.all.reduce((v, p) => v + p.z, 0) / n,
      };
    B.wheel(c, 4.6, 0, 0, s.el, 1.5, 0.5, [0.5, 1]);
    for (let i = 0; i < 6; i++)
      s.later(s.fly + i * 0.1, () => {
        const p = floor(s.all[i % n], 0.08);
        B.wheel(p, 0.9 + (i % 3) * 0.3, i, 0, s.el, 0.36, 2, [0.4, 1.1]);
        B.trace(p, up(p, 1.6), s.el, 0.26, 0.03);
        audio.sfx('hit');
      });
  },
  /** 手の前の、六角形の薄い盾 */
  shield: (s) => {
    const p = go(s.hand, s.dir, 0.25);
    s.fx.blaze.sign(p, 1, 6, s.dir + Math.PI, s.el, 0.9, 0, [0.7, 1]);
  },
  /** 盾が受けた光を、そのまま跳ね返す */
  mirror: (s) => {
    const B = s.fx.blaze,
      p = go(s.hand, s.dir, 0.25);
    LIST.shield(s);
    B.flare(p.x, p.y, p.z, 1, PLAIN_LIGHT, 0.12);
    audio.sfx('guard');
    for (const x of [-0.5, 0, 0.5])
      B.trace(go(p, s.dir, 0, x, Math.abs(x) - 0.2), go(s.to, s.dir, 1.4, x * 0.4), s.el, 0.36, x ? 0.025 : 0.05);
  },
  /** 巨大な線画の球体が呑み込み、縮む */
  burial: (s) => {
    const B = s.fx.blaze;
    B.cage(s.to, 2.7, s.el, 0.7, [0.25, 1]);
    B.wheel(floor(s.to, 0.06), 2.9, 0, 0, s.el, 1.3, 1.5, [0.5, 1]);
    s.later(0.6, () => {
      B.cage(s.to, 2.7, s.el, 0.42, [1, 0.04]);
      B.converge(s.to.x, s.to.y, s.to.z, 30, 2.4, s.el);
    });
  },
  /** 多重の術式の輪が、回りながら閉じていく */
  orbits: (s) => {
    const B = s.fx.blaze;
    for (let i = 0; i < 4; i++)
      s.later(i * 0.1, () =>
        B.wheel(s.to, 3.6 - i * 0.5, i * 0.8, [0, 1.1, -0.7, HALF][i], s.el, 1.5 - i * 0.1, i % 2 ? 3 : -3, [1.2, 0.3]),
      );
  },
} satisfies Record<string, Art>;
/** 金属の火花の色 */
const SPARK: Element = { kind: 'fire', a: 0xffb040, b: 0xfff0c0 };
export type ArtId = keyof typeof LIST;
export const ARTS: Record<ArtId, Art> = LIST;
