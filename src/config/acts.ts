import type { SwingRef } from './swings';
import type { KeyId } from './keys';

/**
 * 舞台の技の台本。駆け抜け・往復・打ち上げ・空中戦など、立ち位置ごと動く技に使う。
 * 時刻は keys の時計と同じ秒。場所は、相手の元の位置を原点、攻める向きを +z、その左手側を +x とする
 */
export interface Mark {
  t: number;
  /** 書いていない所は、1つ前のまま */ z?: number;
  x?: number;
  y?: number;
  /** 向き（rad）。主人公は 0 で攻める向き、相手は 0 で主人公の元の位置を向く */ face?: number;
  /** この印へ入る速さ。0 でなめらか、1 で一定、大きいほど加速、負なら減速 */ e?: number;
}
export interface FoeMark extends Mark {
  /** 渦に巻かれて回る半径（m）と、角度（rad） */ r?: number;
  a?: number;
  /** この印からの姿勢 */ key?: KeyId;
}
export interface StageHit {
  at: number;
  whip: number;
  /** 当たって止まる長さ */ stop: number;
  /** 相手のやられ動作。宙で操っている間は要らない */ show?: KeyId;
  /** 途中の一撃で押す勢いと、締めで飛ばす勢い（m/秒）。押す向きは攻める向き */ push?: number;
  fling?: readonly [number, number];
  /** 押す向き（rad）。省くと攻める向き */ way?: number;
  /** 倒れた相手を、起こさずに打つ */ lie?: boolean;
  /** 途中の光（render/arts.ts） */ art?: import('../render/arts').ArtId;
}
export type CueId =
  | 'dust'
  | 'gather'
  | 'ghost'
  | 'streak'
  | 'drill'
  | 'crack'
  | 'plunge'
  | 'petals'
  | 'lift'
  | 'fall'
  | 'crash'
  | 'roar'
  | 'leap'
  | 'flash'
  | 'mark'
  | 'line'
  | 'hush'
  | 'burst'
  | 'banner';
export type StageShot =
  | 'low'
  | 'side'
  | 'pass'
  | 'charge'
  | 'top'
  | 'front'
  | 'over'
  | 'calm'
  | 'stab'
  | 'tower'
  | 'climb'
  | 'drop'
  | 'power'
  | 'air'
  | 'airX'
  | 'land'
  | 'blast'
  | 'cross'
  | 'hail';
export interface Stage {
  keys: KeyId;
  /** 走り込みを終える、相手までの距離（m） */ gap: number;
  /** 武器の振りの数と合わせる、軌跡の付け方 */ ref: SwingRef;
  path: readonly Mark[];
  foe?: readonly FoeMark[];
  /** 全員を1か所へ集める時刻と、元の並びへ散らす時刻 */ herd?: readonly [number, number];
  /** 倒れた相手の、いまいる場所を原点にし、起き上がらせない */ pin?: boolean;
  hits: readonly StageHit[];
  cuts: readonly { t: number; shot: StageShot; side?: 1 | -1; blend?: number }[];
  cues: readonly (readonly [number, CueId])[];
  end: number;
  /** 天井を外す */ sky?: boolean;
  /** 相手を高く打ち上げる。大きな相手には使えない */ lift?: boolean;
}
const PI = Math.PI;
export const STAGES = {
  kagekari: {
    keys: 'kagekari',
    gap: 1.9,
    ref: 'slashA',
    path: [
      { t: 0, z: -1.9, x: 0, y: 0, face: 0 },
      { t: 0.2, z: -1.6, e: -2 },
      { t: 0.32, z: -1.08, e: 2 },
      { t: 0.5, z: -1.02 },
      { t: 0.7, z: -1.4, x: -0.3, e: -2 },
      { t: 0.84, z: -0.12, x: -0.62, e: 2 },
      { t: 0.94, z: 2, x: -0.5, e: 1 },
      { t: 1.24, z: 3, x: -0.35, e: -3 },
    ],
    hits: [
      { at: 0.32, whip: 0.1, stop: 0.09, show: 'cut', push: 0.6, art: 'kesa' },
      { at: 0.84, whip: 0.12, stop: 0.15, show: 'chin', fling: [0.7, 4.6] },
    ],
    cuts: [
      { t: 0, shot: 'side' },
      { t: 0.5, shot: 'charge', blend: 0.16 },
      { t: 0.76, shot: 'pass', blend: 0.1 },
      { t: 1.2, shot: 'calm', blend: 0.5 },
    ],
    cues: [
      [0.2, 'dust'],
      [0.71, 'dust'],
      [0.74, 'ghost'],
      [0.84, 'streak'],
      [0.96, 'dust'],
    ],
    end: 2.0,
  },
  rasen: {
    keys: 'rasen',
    gap: 1.75,
    ref: 'slashA',
    path: [
      { t: 0, z: -1.75, x: 0, y: 0, face: 0 },
      { t: 0.16, z: -1.55 },
      { t: 0.28, z: -1.1, e: 2 },
      { t: 0.54, z: -1.02, face: PI * 1.5, e: 1 },
      { t: 0.72, z: -1.0, face: PI * 2.5, e: 1 },
      { t: 0.98, z: -1.3, face: PI * 4, e: -1.6 },
      { t: 1.06, z: -1.5 },
      { t: 1.3, z: -1.35, y: 1.5, e: -2 },
      { t: 1.4, z: -1.25, y: 1.56 },
      { t: 1.54, z: -0.95, y: 0, e: 2 },
    ],
    hits: [
      { at: 0.28, whip: 0.1, stop: 0.07, show: 'cut', push: 0.3, art: 'kesa' },
      { at: 0.54, whip: 0.13, stop: 0.05, show: 'cut~', push: 0.3, art: 'helix' },
      { at: 0.72, whip: 0.13, stop: 0.05, show: 'cut', push: 0.3, art: 'helix' },
      { at: 1.52, whip: 0.12, stop: 0.17, show: 'chin', fling: [2.6, 3.4] },
    ],
    cuts: [
      { t: 0, shot: 'side' },
      { t: 0.36, shot: 'over', blend: 0.18 },
      { t: 1.0, shot: 'front', blend: 0.14 },
      { t: 1.42, shot: 'low', blend: 0.1 },
    ],
    cues: [
      [0.16, 'dust'],
      [0.6, 'ghost'],
      [0.9, 'dust'],
      [1.08, 'leap'],
      [1.53, 'crack'],
    ],
    end: 2.1,
  },
  kyogeki: {
    keys: 'kyogeki',
    gap: 2.1,
    ref: 'xcut',
    path: [
      { t: 0, z: -2.1, x: 0, y: 0, face: 0 },
      { t: 0.34, z: -1.85 },
      { t: 0.6, z: -1.9 },
      { t: 0.68, z: -1.45, y: 0.12, e: 2 },
      { t: 0.74, z: -1.08, y: 0, e: 1 },
      { t: 1, z: -0.98, e: -2 },
    ],
    hits: [{ at: 0.72, whip: 0.12, stop: 0.18, show: 'chin', fling: [6, 5] }],
    cuts: [
      { t: 0, shot: 'hail' },
      { t: 0.6, shot: 'cross', blend: 0.1 },
      { t: 0.84, shot: 'side', blend: 0.4 },
    ],
    cues: [
      [0.3, 'flash'],
      [0.62, 'dust'],
    ],
    end: 1.55,
  },
  hien: {
    keys: 'hien',
    gap: 3.5,
    ref: 'wings',
    path: [
      { t: 0, z: -3.5, x: 0, y: 0, face: 0 },
      { t: 0.72, z: -3.65 },
      { t: 0.84, z: -2.7, y: 0.16, x: -0.12, e: 2 },
      { t: 1.16, z: 1.7, y: 0.22, x: -0.12, e: 1 },
      { t: 1.3, z: 2.9, y: 0, e: 1 },
      { t: 1.6, z: 3.5, e: -3 },
    ],
    foe: [
      { t: 0.94, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 1.06, z: 0.3, y: 0.7, face: 5, e: 1 },
    ],
    hits: [
      { at: 0.94, whip: 0.1, stop: 0.03, art: 'whirl' },
      { at: 0.99, whip: 0.05, stop: 0.03, art: 'whirl' },
      { at: 1.05, whip: 0.05, stop: 0.15, show: 'chin', fling: [0.6, 11] },
    ],
    cuts: [
      { t: 0, shot: 'charge' },
      { t: 0.78, shot: 'pass', blend: 0.12 },
      { t: 1.36, shot: 'calm', blend: 0.5 },
    ],
    cues: [
      [0.06, 'gather'],
      [0.7, 'flash'],
      [0.76, 'crack'],
      [0.78, 'drill'],
      [1.3, 'dust'],
    ],
    end: 2.3,
  },
  todome: {
    keys: 'todome',
    gap: 0,
    ref: 'xcut',
    pin: true,
    path: [
      { t: 0, z: -1.2, x: 0, y: 0, face: 0 },
      { t: 0.14, z: -1.3 },
      { t: 0.4, z: -0.75, y: 2.1, e: -2 },
      { t: 0.54, z: -0.55, y: 2.2 },
      { t: 0.7, z: -0.44, y: 0, e: 2 },
    ],
    hits: [{ at: 0.7, whip: 0.14, stop: 0.18, lie: true }],
    cuts: [
      { t: 0, shot: 'front', blend: 0.16 },
      { t: 0.56, shot: 'stab', blend: 0.1 },
    ],
    cues: [
      [0.15, 'leap'],
      [0.5, 'flash'],
      [0.71, 'plunge'],
    ],
    end: 1.5,
  },
  senjin: {
    keys: 'senjin',
    gap: 1.25,
    ref: 'flat',
    sky: true,
    lift: true,
    path: [
      { t: 0, z: -1.25, x: 0, y: 0, face: 0 },
      { t: 0.18, z: -1.12, face: -0.5, e: -2 },
      { t: 0.3, z: -1.02, face: PI * 0.5, e: 2 },
      { t: 0.84, z: -0.95, face: PI * 3.5, e: 1 },
      { t: 1.2, z: -1.1, face: PI * 5.6, e: 1 },
      { t: 1.56, z: -1.4, face: PI * 6, e: -2 },
      { t: 2.3, z: -1.6 },
      { t: 2.75, z: -2.5, face: PI * 7 },
      { t: 4.2, z: -2.6 },
    ],
    herd: [0.4, 2.7],
    foe: [
      { t: 0.7, z: 0, x: 0, y: 0, face: 0, r: 0, a: 0, key: 'limp' },
      { t: 1.1, y: 2.2, face: 7, r: 0.5, a: 4, e: 1.6 },
      { t: 1.7, y: 10, face: 18, r: 0.8, a: 11, e: 1 },
      { t: 2.3, y: 20, face: 30, r: 0.5, a: 18, e: -1.4 },
      { t: 2.62, y: 20.4, face: 33, r: 0.1, a: 19 },
      { t: 3.42, z: 0.5, y: 0, face: PI * 12, r: 0, e: 2 },
    ],
    hits: [
      { at: 0.3, whip: 0.1, stop: 0.05, show: 'cut', art: 'whirl' },
      { at: 0.48, whip: 0.1, stop: 0.04, show: 'cut~', art: 'whirl' },
      { at: 0.66, whip: 0.1, stop: 0.04, show: 'cut', art: 'whirl' },
      { at: 0.84, whip: 0.1, stop: 0.03, art: 'whirl' },
      { at: 3.42, whip: 0.1, stop: 0.16, lie: true },
    ],
    cuts: [
      { t: 0, shot: 'over' },
      { t: 0.92, shot: 'tower', blend: 0.25 },
      { t: 1.9, shot: 'climb', blend: 0.4 },
      { t: 2.66, shot: 'drop' },
    ],
    cues: [
      [0.18, 'dust'],
      [0.46, 'petals'],
      [0.8, 'lift'],
      [2.62, 'fall'],
      [3.43, 'crash'],
    ],
    end: 4.2,
  },
  fusatsu: {
    keys: 'fusatsu',
    gap: 2.7,
    ref: 'open',
    path: [
      { t: 0, z: -2.7, x: 0, y: 0, face: 0 },
      { t: 0.7, z: -2.85, x: -0.3 },
      { t: 0.82, z: -0.1, x: -0.6, e: 2 },
      { t: 0.94, z: 2.5, x: -0.5, e: 1 },
      { t: 1.08, z: 2.7, x: -0.6, face: PI, e: 0 },
      { t: 1.16, z: 0.1, x: -0.62, face: PI, e: 1.4 },
      { t: 1.26, z: -2.2, x: -1.3, face: PI * 1.1, e: 1 },
      { t: 1.36, z: -2.1, x: -1.7, face: PI * 2.25 },
      { t: 1.43, z: -0.4, x: -0.44, e: 1 },
      { t: 1.52, z: 1.5, x: 1.8, e: 1 },
      { t: 1.6, z: 0.9, x: 2.4, face: PI * 1.5 },
      { t: 1.67, z: 0.6, x: 0, e: 1 },
      { t: 1.76, z: 0, x: -2.2, e: 1 },
      { t: 1.88, z: -2.2, x: -0.7, face: PI * 2 },
      { t: 1.97, z: -0.62, x: -0.3, e: 1.4 },
      { t: 2.08, z: 2.3, x: -0.4, e: 1 },
      { t: 2.36, z: 3.1, x: -0.4, e: -3 },
    ],
    hits: [
      { at: 0.82, whip: 0.12, stop: 0.09, show: 'cut', push: 0.1, art: 'passing' },
      { at: 1.16, whip: 0.08, stop: 0.07, show: 'cut~', push: 0.1, way: PI, art: 'recut' },
      { at: 1.43, whip: 0.07, stop: 0.05, show: 'cut', push: 0.1, art: 'kesa' },
      { at: 1.67, whip: 0.07, stop: 0.05, show: 'cut~', push: 0.1, way: -PI / 2, art: 'whirl' },
      { at: 1.97, whip: 0.09, stop: 0.18, show: 'chin', fling: [0.6, 6.4] },
    ],
    cuts: [
      { t: 0, shot: 'charge' },
      { t: 0.74, shot: 'pass', blend: 0.1 },
      { t: 1.28, shot: 'top', blend: 0.14 },
      { t: 1.84, shot: 'pass', blend: 0.1 },
      { t: 2.3, shot: 'calm', blend: 0.5 },
    ],
    cues: [
      [0.06, 'gather'],
      [0.68, 'flash'],
      [0.71, 'dust'],
      [0.74, 'ghost'],
      [0.82, 'streak'],
      [1.1, 'ghost'],
      [1.16, 'streak'],
      [1.38, 'ghost'],
      [1.43, 'streak'],
      [1.62, 'ghost'],
      [1.67, 'streak'],
      [1.9, 'ghost'],
      [1.97, 'streak'],
      [2.1, 'dust'],
    ],
    end: 3.1,
  },
  soei: {
    keys: 'soei',
    gap: 1.6,
    ref: 'xcut',
    lift: true,
    path: [
      { t: 0, z: -1.6, x: 0, y: 0, face: 0 },
      { t: 0.2, z: -1.35 },
      { t: 0.34, z: -1, e: 2 },
      { t: 0.96, z: -1.5 },
      { t: 2.2, z: -1.6 },
      { t: 2.44, z: -0.75, x: -0.2, y: 4.3, e: 1.3 },
      { t: 2.62, z: 0.1, x: -0.5, y: 5.5, e: -2 },
      { t: 2.86, z: -1.2, x: 0, y: 5.6 },
      { t: 3.0, z: -1.3, y: 5.6 },
      { t: 3.12, z: -0.7, y: 4.6, e: 2 },
      { t: 3.42, z: 1.9, x: -0.3, y: 0, e: 1.4 },
      { t: 3.8, z: 2.4, e: -3 },
      { t: 6, z: 2.4 },
    ],
    foe: [
      { t: 0.34, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 1.0, y: 4.4, z: 0.2, face: PI * 2, e: -2 },
      { t: 2.44, y: 4.7 },
      { t: 2.7, y: 4.9, face: PI * 2.2, e: -2 },
      { t: 3.12, y: 4.6, face: PI * 2 },
      { t: 5.3, y: 4.5 },
    ],
    hits: [
      { at: 0.34, whip: 0.12, stop: 0.14, art: 'dragon' },
      { at: 2.44, whip: 0.12, stop: 0.1, art: 'passing' },
      { at: 3.12, whip: 0.1, stop: 0.16, art: 'crucifix' },
      { at: 5.1, whip: 0.1, stop: 0.12, show: 'chin', fling: [1.4, 1.5] },
    ],
    cuts: [
      { t: 0, shot: 'low' },
      { t: 0.8, shot: 'power' },
      { t: 2.18, shot: 'air', blend: 0.12 },
      { t: 2.8, shot: 'airX', blend: 0.16 },
      { t: 3.3, shot: 'land', blend: 0.14 },
      { t: 4.86, shot: 'blast' },
    ],
    cues: [
      [0.2, 'dust'],
      [0.96, 'gather'],
      [1.3, 'roar'],
      [2.2, 'leap'],
      [2.24, 'ghost'],
      [2.98, 'flash'],
      [3.12, 'mark'],
      [3.43, 'crack'],
      [4.0, 'line'],
      [4.96, 'hush'],
      [5.1, 'burst'],
      [5.75, 'banner'],
    ],
    end: 7.75,
  },
} as const satisfies Record<string, Stage>;
export type StageId = keyof typeof STAGES;
/** 技名だけを残して暗転する長さ（秒） */
export const BANNER = 2;

/** 印の間の進み方 */
const pace = (k: number, e = 0) => (e === 0 ? k * k * (3 - 2 * k) : e < 0 ? 1 - (1 - k) ** -e : k ** e);
/** その時刻の値。書いていない印は、前の値を引き継ぐ */
export function track(L: readonly FoeMark[], t: number, n: 'x' | 'y' | 'z' | 'face' | 'r' | 'a'): number {
  let v = 0,
    was = L[0].t;
  for (const m of L) {
    const to = m[n] ?? v;
    if (t < m.t) return m === L[0] ? to : v + (to - v) * pace((t - was) / (m.t - was), m.e);
    v = to;
    was = m.t;
  }
  return v;
}
