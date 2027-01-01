import { Curve, Vector3 } from 'three';

/** 首飾りと耳飾りの、透かしの形 */
export const MOTIFS = ['moon', 'star', 'cross', 'ring'] as const;
export type Motif = (typeof MOTIFS)[number];
export const isMotif = (k?: string): k is Motif => MOTIFS.includes(k as Motif);
const A = 0.28,
  CROSS = [
    [-A, 1],
    [A, 1],
    [A, 0.45],
    [0.72, 0.45],
    [0.72, -0.02],
    [A, -0.02],
    [A, -1.2],
    [-A, -1.2],
    [-A, -0.02],
    [-0.72, -0.02],
    [-0.72, 0.45],
    [-A, 0.45],
  ],
  STAR = Array.from({ length: 10 }, (_, i) => {
    const r = i % 2 ? 0.44 : 1.06,
      t = (i / 10) * Math.PI * 2;
    return [Math.sin(t) * r, Math.cos(t) * r];
  });
// 外の弧を1周近く回り、少しずらした内の弧で戻る
const MOON = [
  ...Array.from({ length: 15 }, (_, i) => {
    const t = 0.72 + (i / 14) * (Math.PI * 2 - 1.44);
    return [Math.cos(t), Math.sin(t)];
  }),
  ...Array.from({ length: 11 }, (_, i) => {
    // 先端どうしを結ぶ、ゆるい弧
    const t = ((i + 1) / 12) * 2 - 1;
    return [Math.cos(0.72) - 1.18 * (1 - t * t), t * Math.sin(0.72)];
  }),
];
/** 輪郭を1周する。u は0〜1、大きさは半径1 */
export function motif(k: Motif, u: number): [number, number] {
  const t = (u % 1) * Math.PI * 2;
  if (k === 'ring') return [Math.sin(t), Math.cos(t)];
  const L = { star: STAR, cross: CROSS, moon: MOON }[k],
    q = (u % 1) * L.length,
    i = Math.floor(q),
    [p, n] = [L[i], L[(i + 1) % L.length]];
  return [p[0] + (n[0] - p[0]) * (q - i), p[1] + (n[1] - p[1]) * (q - i)];
}
export class MotifCurve extends Curve<Vector3> {
  constructor(
    private k: Motif,
    private r: number,
  ) {
    super();
  }
  getPoint(u: number, to = new Vector3()) {
    const [x, y] = motif(this.k, u);
    return to.set(x * this.r, y * this.r, 0);
  }
}
