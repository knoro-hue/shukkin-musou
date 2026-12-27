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
    case 'kick':
      // 風圧の輪が立ち上り、落ちた相手が床を叩く
      for (let i = 0; i < 4; i++)
        later(i * 0.05, () => {
          B.slash(x, 0.4 + i * 0.6, z, i * 1.9, r * (0.8 - i * 0.1), 3.1, 0.12, el, 0.34, 0.86);
          B.smoke(x, 0.3 + i * 0.4, z, 4, el, r * 0.35, 1, 4);
        });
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
    case 'stars':
      // 刺さった星が、1つずつ光って痺れさせる
      for (let i = 0; i < 9; i++)
        later(i * 0.035, () => {
          const a = i * 2.4,
            px = x + Math.cos(a) * 0.42,
            py = y + ((i * 0.37) % 1) - 0.45,
            pz = z + Math.sin(a) * 0.42;
          B.flare(px, py, pz, 0.6, el, 0.16);
          B.streak(px, py, pz, 1.1, a, el, 0.16);
          if (i % 3 === 0) audio.cue('cards.hit', 0.7);
        });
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
    case 'pierce':
      // 矢の光が、相手の後ろまで弱まらずに抜ける
      B.beam(from.x, from.y, from.z, dir, 26, r * 0.07, el, 0.5);
      for (let i = 0; i < 3; i++)
        later(0.03 + i * 0.05, () =>
          B.ring(x + (dx / far) * i * 1.8, y, z + (dz / far) * i * 1.8, dir, r * (0.3 - i * 0.05), el, 0.32),
        );
      B.sparks(x, y, z, 20, el, 16, 0.3);
      break;
    case 'seal':
      // 手のひらの前に開いた陣から、光が集まって届く
      B.ring(from.x, from.y, from.z, dir, r * 0.24, el, 0.5, true);
      B.beam(from.x, from.y, from.z, dir, far, r * 0.05, el, 0.3);
      B.converge(x, y, z, 26, r * 0.6, el);
      later(0.1, () => B.flare(x, y, z, r * 0.55, el, 0.3));
      break;
    case 'thrust':
      // 穂先の一線と、床に残る深い溝
      B.beam(from.x, from.y, from.z, dir, far + 6, r * 0.05, el, 0.26);
      B.streak(x, y, z, r * 1.8, 0.1, el, 0.3);
      for (let i = 0; i < 4; i++) B.crack(x + (dx / far) * i * 1.1, z + (dz / far) * i * 1.1, 0.7, el, 1.1);
      B.sparks(x, y, z, 24, el, 14, 0.6);
      break;
    case 'quake':
      // 地面が割れて、岩の粉が上がる
      B.slam(x, z, r * 0.85, el);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * 6.283;
        B.crack(x + Math.cos(a) * r * 0.6, z + Math.sin(a) * r * 0.6, r * 0.45, el, 1.5);
      }
      fx.debris(x, z, 1, 14, 0xc8c0b8);
      break;
  }
}
