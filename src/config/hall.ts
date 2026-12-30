/**
 * 会社の入るビルの1〜3階。街とひと続きで歩ける。
 * 百貨店と同じ折り返し式：1階から西へ上り、2階で折り返して東へ上り、3階でまた折り返すとエレベーター。
 * 階どうしは真上に重ねない（床の高さが場所だけで決まる）
 */
export type Rect = [x0: number, x1: number, z0: number, z1: number];
export const FLOOR2 = 5,
  FLOOR3 = 10,
  TOP = 15;
/** エスカレーターの上り口の x と、進む長さ。A は1→2階で西へ、B は2→3階で東へ */
export const RUN = { a: -171.1, b: -179.9, len: 8.7 };
export const HALL = {
  /** 歩ける部屋。壁との距離はここから計算する */
  rooms: [
    [-165, -146, -141, -111],
    [-181, -165, -138, -131.5],
    [-191, -181, -141, -121.5],
    [-181, -171, -129, -122.5],
    [-171, -165.3, -129.5, -119],
    [-192, -165.3, -119, -108.5],
    [-147, -143.5, -126, -118],
  ] as Rect[],
  /** 上り下りの列。dx は人を運ぶ向き、b は2→3階 */
  lanes: [
    { x: [-180, -171], z: [-134, -131.5], dx: -1, b: false },
    { x: [-180, -171], z: [-138, -135.5], dx: 1, b: false },
    { x: [-180, -171], z: [-129, -126.5], dx: 1, b: true },
    { x: [-180, -171], z: [-125, -122.5], dx: -1, b: true },
  ],
  /** 上りと下りの間の仕切り */
  rails: [
    [-180, -171, -135.5, -134],
    [-180, -171, -126.5, -125],
  ] as Rect[],
  /** 1階の大画面の台と、展示台 */
  stands: [
    [-161, -151, -141, -138.6],
    [-164.2, -161.8, -115.6, -113.2],
    [-159.2, -156.8, -115.6, -113.2],
  ] as Rect[],
  speed: 0.75,
  /** 3階のエレベーター。奥の壁に3基並び、真ん中に乗る */
  lift: { x: -190.7, z: -113.75 },
} as const;
const ramp = (v: number) => Math.max(0, Math.min(1, v));
/** 床の高さ。ビルの外は 0 */
export function floorAt(x: number, z: number): number {
  if (x > -165 || x < -193 || z < -142 || z > -108) return 0;
  if (z > -120) return FLOOR3;
  if (z > -130.5) return FLOOR2 + FLOOR2 * ramp((x - RUN.b) / RUN.len);
  return FLOOR2 * ramp((RUN.a - x) / RUN.len);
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
    if (x > l.x[0] && x < l.x[1] && z > l.z[0] && z < l.z[1]) return { x: l.dx * HALL.speed, z: 0 };
  return null;
}
/** 館内の道順。上りと下りは別の列を通る */
export const HALL_IN: [number, number][] = [
  [-149, -122],
  [-163, -132.7],
  [-182.6, -132.7],
  [-182.6, -127.7],
  [-169.4, -127.7],
  [-168, -125.6],
  [-168, -115.6],
  [-170.6, -113.75],
  [-189.8, -113.75],
];
export const HALL_OUT: [number, number][] = [
  [-149, -122],
  [-163.4, -136.7],
  [-184, -136.7],
  [-184, -123.8],
  [-169.4, -123.8],
  [-167.2, -121.6],
  [-167.2, -115.4],
  [-170.6, -113.75],
  [-188.2, -113.75],
];
