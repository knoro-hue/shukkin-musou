/**
 * 会社の入るビルの1〜3階。街とひと続きで歩ける。
 * 1階のイベントフロア → エスカレーター → 2階 → エスカレーター → 3階のエレベーター。
 * 階どうしは真上に重ねず、奥へ行くほど高くなるように並べる（床の高さが場所だけで決まる）
 */
export type Rect = [x0: number, x1: number, z0: number, z1: number];
export const FLOOR2 = 5,
  FLOOR3 = 10,
  TOP = 15;
export const HALL = {
  /** 歩ける部屋。壁との距離はここから計算する */
  rooms: [
    [-165, -146, -141, -111],
    [-176, -165, -138, -131.5],
    [-190, -176, -141, -129.5],
    [-184.5, -178, -129.5, -119],
    [-192, -165, -119, -108.5],
    [-147, -143.5, -126, -118],
  ] as Rect[],
  /** 上り下りの列。dx,dz は人を運ぶ向き。from から run だけ進む間に height だけ上がる */
  lanes: [
    { x: [-175, -166], z: [-134, -131.5], dx: -1, dz: 0 },
    { x: [-175, -166], z: [-138, -135.5], dx: 1, dz: 0 },
    { x: [-180.5, -178], z: [-128.5, -120], dx: 0, dz: 1 },
    { x: [-184.5, -182], z: [-128.5, -120], dx: 0, dz: -1 },
  ],
  /** 上りと下りの間の仕切り */
  rails: [
    [-175, -166, -135.5, -134],
    [-182, -180.5, -128.6, -120],
  ] as Rect[],
  /** 1階の催しの台と売り場 */
  stands: [
    [-161, -151, -141, -137.6],
    [-164.4, -161.6, -115.4, -113.2],
    [-159.4, -156.6, -115.4, -113.2],
  ] as Rect[],
  speed: 0.75,
  /** 3階のエレベーター */
  lift: { x: -171.5, z: -118 },
} as const;
const ramp = (v: number) => Math.max(0, Math.min(1, v));
/** 床の高さ。ビルの外は 0 */
export function floorAt(x: number, z: number): number {
  if (x > -165 || x < -193 || z < -142 || z > -108) return 0;
  if (z > -119) return FLOOR3;
  if (z > -129.5) return x < -177 ? FLOOR2 + FLOOR2 * ramp((z + 128.6) / 8.7) : 0;
  return x > -176 ? FLOOR2 * ramp((-166.1 - x) / 8.7) : FLOOR2;
}
export const inHall = (x: number, z: number) => x < -145.6 && x > -193 && z > -142 && z < -108;
/** 画面に出す階 */
export function floorName(x: number, z: number): string {
  if (!inHall(x, z)) return '';
  const y = floorAt(x, z);
  return y < 2.5 ? '1F' : y < 7.5 ? '2F' : '3F';
}
/** エスカレーターが運ぶ速さ */
export function carry(x: number, z: number): { x: number; z: number } | null {
  for (const l of HALL.lanes)
    if (x > l.x[0] && x < l.x[1] && z > l.z[0] && z < l.z[1]) return { x: l.dx * HALL.speed, z: l.dz * HALL.speed };
  return null;
}
/** 館内の道順。上りと下りは別の列を通る */
export const HALL_IN: [number, number][] = [
  [-149, -122],
  [-163, -132.7],
  [-177.4, -132.7],
  [-179.2, -130.6],
  [-179.2, -117.6],
  [-172.5, -114.6],
  [-171.5, -117.6],
];
export const HALL_OUT: [number, number][] = [
  [-149, -122],
  [-163.4, -136.7],
  [-177.6, -136.7],
  [-183.2, -130.8],
  [-183.2, -117.4],
  [-172.5, -114.6],
  [-171.5, -115.4],
];
