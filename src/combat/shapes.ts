import { angDiff, dirTo } from '../core/math';

/** 攻撃範囲。予告表示と当たり判定で同じ形を使う */
export type Shape =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'line'; x: number; z: number; dir: number; len: number; w: number }
  | { kind: 'cone'; x: number; z: number; dir: number; r: number; half: number };

export function inShape(s: Shape, x: number, z: number, pad = 0): boolean {
  const dx = x - s.x,
    dz = z - s.z;
  if (s.kind === 'line') {
    const f = dx * Math.sin(s.dir) + dz * Math.cos(s.dir);
    const side = dx * Math.cos(s.dir) - dz * Math.sin(s.dir);
    return f >= -pad && f <= s.len + pad && Math.abs(side) <= s.w / 2 + pad;
  }
  const d = Math.hypot(dx, dz);
  if (d > s.r + pad) return false;
  if (s.kind === 'circle' || d < pad + 0.15) return true;
  return angDiff(dirTo(s.x, s.z, x, z), s.dir) <= s.half + Math.asin(Math.min(1, pad / Math.max(d, 0.01)));
}
