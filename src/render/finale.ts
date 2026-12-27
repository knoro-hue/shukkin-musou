import { audio } from '../audio/audio';
import type { FinaleKind } from '../config/finales';
import type { Element } from '../config/look';
import { rand } from '../core/math';
import type { Effects } from './effects';

export interface Spot {
  x: number;
  y: number;
  z: number;
}
/** 薬莢の色 */
const SHELL = 0xc2a052;
/**
 * 武器ごとの締めの光。from は打った側の手元、to は相手、r は広さ。later は、戦いの時間で遅らせて動かす役。
 * どれも一瞬で終わり、同じ形を使い回さない
 */
export function finale(
  kind: FinaleKind,
  fx: Effects,
  from: Spot,
  to: Spot,
  r: number,
  el: Element,
  later: (sec: number, run: () => void) => void,
) {
  const B = fx.blaze,
    dx = to.x - from.x,
    dz = to.z - from.z,
    far = Math.hypot(dx, dz) || 1,
    dir = Math.atan2(dx, dz),
    { x, y, z } = to;
  fx.punch(0.6);
  switch (kind) {
    case 'fist':
      // 拳圧が、輪になって相手の体を抜ける
      for (let i = 0; i < 4; i++)
        later(i * 0.06, () => {
          const k = 0.2 + i * 0.75;
          B.ring(x + (dx / far) * k, y, z + (dz / far) * k, dir, r * (0.32 + i * 0.13), el, 0.36);
        });
      B.flare(x, y, z, r * 0.6, el, 0.16);
      for (const a of [-0.8, -0.3, 0.3, 0.8]) fx.dust(x, z, dir + a);
      B.sparks(x, y, z, 18, el, 15, 0.5);
      break;
    case 'iai':
      // 一筋の線だけが残り、少し遅れて切れる
      for (let i = -2; i <= 2; i++)
        B.streak(x, y + i * 0.035, z, r * (6 - Math.abs(i)), 0.05, el, 0.75 - Math.abs(i) * 0.12);
      later(0.2, () => {
        B.streak(x, y, z, r * 3.4, 0.05, el, 0.22);
        B.sparks(x, y, z, 26, el, 12, 0.4);
        audio.cue('harisen.smash', 0.9);
      });
      break;
    case 'lattice':
      // 縦横の斬り跡が、格子になって同時に開く
      for (let i = -1; i <= 1; i++) for (const a of [0.785, -0.785]) B.streak(x, y + i * 0.5, z, r * 2, a, el, 0.36);
      B.streak(x, y, z, r * 2.4, 0, el, 0.36);
      B.streak(x, y, z, r * 2.4, 1.57, el, 0.36);
      B.shards(x, y, z, 26, el, 10);
      break;
    case 'shell':
      // 弾道の線が重なり、薬莢が足元に散る
      for (let i = 0; i < 6; i++)
        later(i * 0.04, () => {
          const off = rand(-0.35, 0.35);
          B.beam(from.x, from.y, from.z, dir + off / far, far + 5, 0.045, el, 0.12);
          B.flare(from.x, from.y, from.z, 0.55, el, 0.08);
          B.sparks(x + rand(-0.3, 0.3), y + off, z, 7, el, 10, 0.7);
          fx.debris(from.x, from.z, from.y, 1, SHELL);
        });
      break;
    case 'seal':
      // 手のひらの前に開いた陣から、光が集まって届く
      B.ring(from.x, from.y, from.z, dir, r * 0.24, el, 0.5, true);
      B.beam(from.x, from.y, from.z, dir, far, r * 0.05, el, 0.3);
      B.converge(x, y, z, 26, r * 0.6, el);
      later(0.1, () => B.flare(x, y, z, r * 0.55, el, 0.3));
      break;
  }
}
