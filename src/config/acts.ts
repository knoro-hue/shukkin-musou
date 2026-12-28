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
  /** 打つ部位。拳と蹴りの光と軌跡は、ここから出る */ by?: 'handL' | 'handR' | 'legL2' | 'legR2' | 'footR';
  /** 銃の1発。離れていても当たる */ shot?: boolean;
  /** 光を相手の体からずらす高さ（m） */ high?: number;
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
  | 'banner'
  /** 拳 */
  | 'cutin'
  | 'blink'
  | 'flame'
  | 'kindle'
  | 'inferno'
  | 'cinder'
  | 'boom'
  | 'fist'
  | 'wall'
  | 'wolf'
  | 'ball'
  | 'beam'
  | 'speed'
  /** 太刀 */
  | 'ice'
  | 'dragon'
  | 'bolts'
  | 'thunder'
  | 'drag'
  | 'moon'
  | 'mirror'
  | 'shatter'
  | 'every'
  | 'dark'
  | 'shing'
  | 'line1'
  | 'title'
  | 'mono'
  | 'warrior'
  | 'nine'
  /** 銃 */
  | 'reload'
  | 'fire'
  | 'spray'
  | 'storm'
  | 'lock'
  | 'cannon';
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
  | 'hail'
  | 'duel'
  | 'bloom'
  | 'idol'
  | 'above'
  | 'plunge'
  | 'rise'
  | 'wind'
  | 'blown'
  | 'rush'
  | 'beamA'
  | 'beamB'
  | 'skid'
  | 'ground'
  | 'wide'
  | 'ring'
  | 'gunA'
  | 'gunB'
  | 'whirl'
  | 'head'
  | 'floor';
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
  cues: readonly (readonly [number, CueId, number?])[];
  end: number;
  /** 天井を外す */ sky?: boolean;
  /** 台本の中に、自分のカットインがある。始めの名乗りは短くする */ own?: boolean;
  /** 両手に銃を持つ */ twin?: boolean;
  /** 全員に当てる */ all?: boolean;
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
  // --- 拳 ---
  hoga: {
    keys: 'hoga',
    gap: 1.6,
    ref: 'lead',
    path: [
      { t: 0, z: -1.6, x: 0, y: 0, face: 0 },
      { t: 0.1, z: -1.4 },
      { t: 0.2, z: -1.2, e: 2 },
      { t: 0.38, z: -1.16 },
      { t: 0.48, z: -1.12, e: 2 },
      { t: 0.62, z: -1.05, e: -2 },
    ],
    hits: [
      { at: 0.2, whip: 0.08, stop: 0.07, show: 'cut~', push: 0.6, by: 'handL', art: 'jab' },
      { at: 0.48, whip: 0.1, stop: 0.16, show: 'chin', fling: [6.6, 4.4], by: 'handR' },
    ],
    cuts: [
      { t: 0, shot: 'duel' },
      { t: 0.34, shot: 'side', blend: 0.14 },
    ],
    cues: [
      [0.1, 'dust'],
      [0.4, 'dust'],
    ],
    end: 1.3,
  },
  tettsui: {
    keys: 'tettsui',
    gap: 1.7,
    ref: 'dive',
    lift: true,
    own: true,
    path: [
      { t: 0, z: -1.7, x: 0, y: 0, face: 0 },
      { t: 0.21, z: -1.6, y: 0.3 },
      { t: 0.22, z: -0.5, y: 3.7, e: 1 },
      { t: 1.0, z: -0.4, y: 3.85, e: 1 },
      { t: 1.12, z: -0.38, y: 1.62, e: 1.6 },
      { t: 1.4, z: -0.42, y: 0.75, e: 1 },
      { t: 1.5, z: -0.62, y: 0, e: 1.6 },
    ],
    foe: [
      { t: 1.18, z: 0, x: 0, y: 0, face: 0, key: 'gut' },
      { t: 1.44, z: 0.05 },
    ],
    hits: [
      { at: 1.12, whip: 0.08, stop: 0.03, by: 'handR', show: 'gut', high: 0.7, art: 'flurry' },
      { at: 1.18, whip: 0.05, stop: 0.02, by: 'handL', high: 0.6, art: 'flurry' },
      { at: 1.24, whip: 0.05, stop: 0.02, by: 'handR', high: 0.45, art: 'flurry' },
      { at: 1.3, whip: 0.05, stop: 0.02, by: 'handL', high: 0.3, art: 'flurry' },
      { at: 1.36, whip: 0.05, stop: 0.02, by: 'handR', high: 0.2, art: 'flurry' },
      { at: 1.5, whip: 0.1, stop: 0.18, by: 'handR', show: 'chin', fling: [3.4, 8] },
    ],
    cuts: [
      { t: 0, shot: 'duel' },
      { t: 0.22, shot: 'above' },
      { t: 1.0, shot: 'plunge', blend: 0.1 },
      { t: 1.56, shot: 'ground', blend: 0.3 },
    ],
    cues: [
      [0.2, 'blink'],
      [0.3, 'cutin', 0.66],
      [0.9, 'fist', 1],
      [1.02, 'ghost'],
      [1.51, 'boom', 1.4],
    ],
    end: 2.4,
  },
  shoten: {
    keys: 'shoten',
    gap: 1.5,
    ref: 'upper',
    lift: true,
    path: [
      { t: 0, z: -1.5, x: 0, y: 0, face: 0 },
      { t: 0.28, z: -1.15 },
      { t: 0.38, z: -0.86, y: 0.05, e: 2 },
      { t: 0.9, z: -0.62, y: 2.9, face: PI * 2, e: -1.7 },
      { t: 1.0, y: 2.95, face: PI * 2.3 },
      { t: 1.4, z: -0.9, y: 0, face: PI * 4, e: 1.6 },
    ],
    foe: [
      { t: 0.4, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 0.92, z: 0.15, y: 3.0, e: -1.7 },
    ],
    hits: [
      { at: 0.38, whip: 0.09, stop: 0.12, by: 'handR', show: 'gut', art: 'soar' },
      { at: 0.56, whip: 0.05, stop: 0.03, by: 'handR', high: -0.4, art: 'jab' },
      { at: 0.7, whip: 0.05, stop: 0.03, by: 'handR', high: -0.4, art: 'jab' },
      { at: 0.86, whip: 0.06, stop: 0.16, by: 'handR', show: 'chin', fling: [0.8, 5.5] },
    ],
    cuts: [
      { t: 0, shot: 'wind' },
      { t: 0.32, shot: 'rise', blend: 0.1 },
      { t: 1.3, shot: 'skid', blend: 0.3 },
    ],
    cues: [
      [0.04, 'kindle', 0.32],
      [0.34, 'inferno', 0.62],
      [0.4, 'leap'],
      [0.87, 'cinder', 1],
      [1.41, 'dust'],
    ],
    end: 2.0,
  },
  insei: {
    keys: 'insei',
    gap: 1.5,
    ref: 'elbow',
    lift: true,
    path: [
      { t: 0, z: -1.5, x: 0, y: 0, face: 0 },
      { t: 0.14, z: -1.2, e: 1 },
      { t: 0.26, z: -0.98, e: 1.5 },
      { t: 0.6, z: -1.05 },
      { t: 0.65, y: 0.5, e: 1 },
      { t: 0.66, z: -0.42, y: 4.9, e: 1 },
      { t: 0.98, z: -0.34, y: 5.0 },
      { t: 1.1, z: -0.12, y: 4.05, e: 2 },
      { t: 1.48, z: 0.02, y: 0.52, e: 1.8 },
      { t: 1.9, y: 0.5 },
      { t: 2.12, z: -1.5, y: 0, e: 0 },
    ],
    foe: [
      { t: 0.27, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 0.8, z: 0.1, y: 3.1, e: -2 },
      { t: 1.1, y: 3.25 },
      { t: 1.48, z: 0.1, y: 0, e: 1.8 },
    ],
    hits: [
      { at: 0.26, whip: 0.1, stop: 0.12, by: 'footR', show: 'chin', art: 'soar' },
      { at: 1.1, whip: 0.1, stop: 0.12, by: 'legR2', art: 'gut' },
      { at: 1.48, whip: 0.1, stop: 0.18, by: 'legR2', lie: true },
    ],
    cuts: [
      { t: 0, shot: 'duel' },
      { t: 0.2, shot: 'low', blend: 0.08 },
      { t: 0.5, shot: 'air', blend: 0.16 },
      { t: 0.98, shot: 'plunge', blend: 0.14 },
      { t: 1.56, shot: 'ground', blend: 0.3 },
    ],
    cues: [
      [0.02, 'dust'],
      [0.62, 'blink'],
      [0.98, 'flash'],
      [1.12, 'flame', 0.34],
      [1.49, 'boom', 1.1],
    ],
    end: 2.35,
  },
  zero: {
    keys: 'zero',
    gap: 1.9,
    ref: 'straight',
    path: [
      { t: 0, z: -1.9, x: 0, y: 0, face: 0 },
      { t: 0.16, z: -1.66 },
      { t: 1.0, z: -1.6 },
      { t: 1.12, z: -1.26, e: 2 },
      { t: 1.24, z: -1.18, e: -2 },
    ],
    hits: [{ at: 1.12, whip: 0.1, stop: 0.24, by: 'handR', show: 'chin', fling: [23, 5.2] }],
    cuts: [
      { t: 0, shot: 'wind' },
      { t: 1.0, shot: 'duel', blend: 0.08 },
      { t: 1.26, shot: 'blown', blend: 0.22 },
    ],
    cues: [
      [0.2, 'fist', 0.84],
      [0.3, 'dust'],
      [1.0, 'crack'],
      [1.13, 'speed'],
      [1.2, 'wall'],
    ],
    end: 2.3,
  },
  zetsu: {
    keys: 'zetsu',
    gap: 1.5,
    ref: 'straight',
    path: [
      { t: 0, z: -1.5, x: 0, y: 0, face: 0 },
      { t: 0.22, z: -1.16 },
      { t: 0.9, z: -1.05, e: 1 },
      { t: 1.22, z: -1.2 },
      { t: 1.32, z: -1.02, e: 2 },
      { t: 1.44, z: -0.95, e: -2 },
    ],
    hits: [
      ...Array.from({ length: 9 }, (_, i) => ({
        at: 0.22 + i * 0.08,
        whip: 0.05,
        stop: 0.022,
        by: i % 2 ? ('handR' as const) : ('handL' as const),
        show: i % 2 ? ('cut' as const) : ('cut~' as const),
        push: 0.12,
        art: 'flurry' as const,
      })),
      { at: 1.32, whip: 0.1, stop: 0.2, by: 'handR', show: 'chin', fling: [9, 5] },
    ],
    cuts: [
      { t: 0, shot: 'duel' },
      { t: 0.2, shot: 'rush', blend: 0.1 },
      { t: 0.96, shot: 'wind', blend: 0.14 },
      { t: 1.24, shot: 'side', blend: 0.1 },
    ],
    cues: [
      [0.14, 'dust'],
      [0.98, 'fist', 0.3],
      [1.33, 'speed'],
    ],
    end: 2.1,
  },
  tenro: {
    keys: 'tenro',
    gap: 3.6,
    ref: 'straight',
    lift: true,
    path: [
      { t: 0, z: -3.6, x: 0, y: 0, face: 0 },
      { t: 1.6, z: -3.6 },
      { t: 1.66, z: -1.3, y: 0.5, e: 1 },
      { t: 1.72, z: -1.15, y: 0.8, face: -1.4, e: 1 },
      { t: 1.84, z: -1.0, y: 0.9, face: 0.1, e: 1 },
      { t: 2.0, z: -1.05, y: 0.7, face: PI * 1.4, e: 1 },
      { t: 2.16, z: -1.3, y: 0, face: PI * 2, e: 1.4 },
      { t: 3.28, z: -1.45, face: PI * 2 },
      { t: 4.2, z: -1.75 },
      { t: 5.3, z: -1.7 },
    ],
    foe: [
      { t: 1.86, z: 0, x: 0, y: 0, face: 0, key: 'cut' },
      { t: 2.1, z: 1.5, y: 0.35, e: -2 },
      { t: 2.4, z: 2.6, y: 0, e: 1.4 },
      { t: 3.3, z: 2.9 },
      { t: 4.2, z: 3.9 },
    ],
    hits: [
      { at: 1.84, whip: 0.12, stop: 0.15, by: 'footR', show: 'cut', art: 'hook' },
      ...[3.42, 3.56, 3.7, 3.84, 3.98].map((at) => ({ at, whip: 0.05, stop: 0.012, shot: true })),
      { at: 4.12, whip: 0.1, stop: 0.16, show: 'chin', fling: [9, 7] },
    ],
    cuts: [
      { t: 0, shot: 'idol' },
      { t: 1.6, shot: 'duel' },
      { t: 2.2, shot: 'beamA', blend: 0.16 },
      { t: 3.2, shot: 'beamB', blend: 0.1 },
      { t: 4.4, shot: 'skid', blend: 0.6 },
    ],
    cues: [
      [0.1, 'gather'],
      [0.36, 'wolf', 1.24],
      [0.8, 'roar'],
      [1.58, 'blink'],
      [2.17, 'dust'],
      [2.4, 'ball', 0.86],
      [2.9, 'line'],
      [3.28, 'beam', 0.95],
      [4.12, 'boom', 2],
    ],
    end: 5.3,
  },
  // --- 太刀 ---
  bassen: {
    keys: 'bassen',
    gap: 3.6,
    ref: 'flat',
    path: [
      { t: 0, z: -3.6, x: 0.1, y: 0, face: 0 },
      { t: 0.2, z: -1.75, x: 0.45, e: 1 },
      { t: 0.3, z: -0.15, x: 0.72, e: 1 },
      { t: 0.42, z: 1.9, x: 0.6, e: 1 },
      { t: 0.8, z: 3.1, x: 0.4, e: -3 },
    ],
    hits: [{ at: 0.3, whip: 0.1, stop: 0.13, show: 'chin', fling: [0.6, 4.6] }],
    cuts: [
      { t: 0, shot: 'pass', side: -1 },
      { t: 0.8, shot: 'calm', side: -1, blend: 0.4 },
    ],
    cues: [
      [0, 'ghost'],
      [0.3, 'streak'],
      [0.44, 'dust'],
    ],
    end: 1.6,
  },
  shimotsuki: {
    keys: 'shimotsuki',
    gap: 2.2,
    ref: 'cross',
    path: [
      { t: 0, z: -2.2, x: 0, y: 0, face: 0 },
      { t: 0.18, z: -1.9 },
      { t: 0.34, z: -1.5, e: 2 },
      { t: 0.64, z: -1.44 },
      { t: 0.96, z: -1.26, e: 1.6 },
      { t: 1.1, z: -1.2, e: -2 },
    ],
    hits: [
      { at: 0.34, whip: 0.12, stop: 0.09, show: 'cut~', push: 0.3, art: 'kesa' },
      { at: 0.96, whip: 0.12, stop: 0.17, show: 'chin', fling: [3.4, 4.2] },
    ],
    cuts: [
      { t: 0, shot: 'duel' },
      { t: 0.5, shot: 'wind', blend: 0.2 },
      { t: 0.86, shot: 'over', blend: 0.12 },
      { t: 1.2, shot: 'wide', blend: 0.4 },
    ],
    cues: [
      [0.2, 'dust'],
      [0.66, 'dust'],
      [0.97, 'ice', 4.6],
    ],
    end: 1.9,
  },
  gekirin: {
    keys: 'gekirin',
    gap: 2.3,
    ref: 'low',
    lift: true,
    sky: true,
    path: [
      { t: 0, z: -2.3, x: 0, y: 0, face: 0 },
      { t: 0.36, z: -2.1 },
      { t: 0.72, z: -2.05 },
      { t: 0.84, z: -1.6, e: 2 },
      { t: 1.0, z: -1.5 },
    ],
    foe: [
      { t: 0.86, z: 0, x: 0, y: 0, face: 0, key: 'limp', r: 0, a: 0 },
      { t: 1.22, y: 7.2, z: 0.1, face: 7, r: 0.5, a: 5, e: 1.2 },
      { t: 1.66, y: 8.2, face: 10, r: 0.2, a: 7, e: -2 },
      { t: 2.36, z: 0.4, y: 0, face: PI * 4, r: 0, a: 7, e: 2 },
    ],
    hits: [
      { at: 0.84, whip: 0.1, stop: 0.12, show: 'chin', art: 'dragon' },
      { at: 2.36, whip: 0.1, stop: 0.17, lie: true },
    ],
    cuts: [
      { t: 0, shot: 'wind' },
      { t: 0.7, shot: 'tower', blend: 0.16 },
      { t: 1.5, shot: 'drop', blend: 0.4 },
    ],
    cues: [
      [0.37, 'crack'],
      [0.4, 'gather'],
      [0.58, 'dragon', 1.25],
      [2.37, 'crash'],
    ],
    end: 3,
  },
  kabuto: {
    keys: 'kabuto',
    gap: 2,
    ref: 'down',
    lift: true,
    own: true,
    path: [
      { t: 0, z: -2, x: 0, y: 0, face: 0 },
      { t: 0.2, z: -2 },
      { t: 0.62, z: -0.5, y: 5.2, e: -2 },
      { t: 1.42, z: -0.42, y: 5.2, e: 1 },
      { t: 1.62, z: -0.5, y: 0.45, e: 1.7 },
      { t: 1.7, z: -0.62, y: 0, e: 1 },
    ],
    hits: [{ at: 1.62, whip: 0.14, stop: 0.2, show: 'chin', fling: [2.6, 3.4] }],
    cuts: [
      { t: 0, shot: 'low' },
      { t: 0.22, shot: 'above', blend: 0.18 },
      { t: 1.42, shot: 'plunge', blend: 0.08 },
      { t: 1.8, shot: 'ground', blend: 0.3 },
    ],
    cues: [
      [0.2, 'leap'],
      [0.3, 'ghost'],
      [0.56, 'bolts', 0.9],
      [0.7, 'cutin', 0.66],
      [1.4, 'shing'],
      [1.63, 'thunder'],
    ],
    end: 2.7,
  },
  mikazuki: {
    keys: 'mikazuki',
    gap: 4.4,
    ref: 'low',
    lift: true,
    all: true,
    path: [
      { t: 0, z: -4.4, x: 0, y: 0, face: 0 },
      { t: 0.62, z: -1.75, e: 1 },
      { t: 0.72, z: -1.35, e: 1 },
      { t: 0.84, z: -1.25, e: -2 },
      { t: 0.92 },
      { t: 1.15, z: -1.5, y: 1.9, e: -2 },
      { t: 1.6, z: -1.45, y: 2.05 },
      { t: 1.76, z: -1.2, y: 0.1, e: 2 },
      { t: 1.82, y: 0, e: 1 },
    ],
    herd: [0.7, 0.71],
    foe: [
      { t: 0.74, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 1.1, z: 0.1, y: 1.5, e: -2 },
      { t: 1.6, y: 1.6 },
      { t: 1.76, y: 0.9, e: 2 },
    ],
    hits: [
      { at: 0.72, whip: 0.1, stop: 0.13, show: 'chin', art: 'dragon' },
      { at: 1.76, whip: 0.12, stop: 0.2, show: 'chin', fling: [5, 2.6] },
    ],
    cuts: [
      { t: 0, shot: 'skid' },
      { t: 0.56, shot: 'low', blend: 0.14 },
      { t: 0.96, shot: 'airX', blend: 0.16 },
      { t: 1.62, shot: 'side', blend: 0.1 },
    ],
    cues: [
      [0.02, 'drag', 0.62],
      [0.73, 'leap'],
      [0.94, 'moon', 1.1],
      [1.5, 'shing'],
      [1.77, 'line1', 1.57],
      [1.78, 'crack'],
    ],
    end: 2.7,
  },
  kyomen: {
    keys: 'kyomen',
    gap: 3,
    ref: 'flat',
    path: [
      { t: 0, z: -3, x: 0, y: 0, face: 0 },
      { t: 0.94, z: -2.8 },
      ...Array.from({ length: 8 }, (_, i) => {
        const a = PI + i * 2.356;
        return { t: 1.0 + i * 0.09, z: Math.cos(a) * 1.5, x: Math.sin(a) * 1.5, face: a + PI, e: 9 };
      }),
      { t: 1.8, z: -2.6, x: 0.3, face: PI * 6, e: 9 },
      { t: 1.92, z: -0.2, x: 0.7, e: 1.4 },
      { t: 2.02, z: 2, x: 0.6, e: 1 },
      { t: 2.3, z: 2.7, x: 0.4, e: -3 },
      { t: 3.4, z: 2.8 },
    ],
    hits: [
      ...Array.from({ length: 8 }, (_, i) => ({
        at: 1.03 + i * 0.09,
        whip: 0.05,
        stop: 0.03,
        show: i % 2 ? ('cut' as const) : ('cut~' as const),
        push: 0,
        art: 'whirl' as const,
      })),
      { at: 1.92, whip: 0.1, stop: 0.2, show: 'chin', fling: [1, 5.4] },
    ],
    cuts: [
      { t: 0, shot: 'ring' },
      { t: 0.92, shot: 'top', blend: 0.14 },
      { t: 1.8, shot: 'pass', side: -1, blend: 0.08 },
      { t: 2.4, shot: 'calm', side: -1, blend: 0.4 },
    ],
    cues: [
      [0.05, 'mirror', 2.05],
      [0.3, 'flash'],
      [0.96, 'every', 0.72],
      [1.84, 'ghost'],
      [1.92, 'streak'],
      [2.12, 'shatter'],
    ],
    end: 3.4,
  },
  issen: {
    keys: 'issen',
    gap: 3.3,
    ref: 'flat',
    lift: true,
    path: [
      { t: 0, z: -3.3, x: 0.2, y: 0, face: 0 },
      { t: 1.62, z: -3.35 },
      { t: 1.7, z: -0.2, x: 0.7, e: 1 },
      { t: 1.8, z: 2.4, x: 0.6, e: 1 },
      { t: 2.2, z: 3.1, x: 0.5, e: -3 },
      { t: 4.6, z: 3.1 },
    ],
    foe: [
      { t: 1.7, z: 0, x: 0, y: 0, face: 0, key: 'cut' },
      { t: 2.96, z: 0.05 },
    ],
    hits: [
      { at: 1.7, whip: 0.1, stop: 0.1, show: 'cut', art: 'passing' },
      { at: 2.96, whip: 0.1, stop: 0.3, show: 'chin', fling: [3, 6.4] },
    ],
    cuts: [
      { t: 0, shot: 'charge' },
      { t: 1.44, shot: 'pass', side: -1 },
      { t: 2.3, shot: 'calm', side: -1 },
      { t: 2.8, shot: 'wide' },
    ],
    cues: [
      [0.14, 'gather'],
      [0.7, 'gather'],
      [1.32, 'dark', 0.86],
      [1.46, 'shing'],
      [1.7, 'line1', 0.06],
      [2.4, 'line'],
      [2.82, 'title', 1.5],
      [2.84, 'mono', 1.5],
      [2.96, 'boom', 1.3],
    ],
    end: 4.6,
  },
  kuyo: {
    keys: 'kuyo',
    gap: 3.3,
    ref: 'flat',
    lift: true,
    path: [
      { t: 0, z: -3.3, x: 0.2, y: 0, face: 0 },
      { t: 1.86, z: -3.4 },
      { t: 1.98, z: -0.2, x: 0.7, e: 1.5 },
      { t: 2.1, z: 2.4, x: 0.6, e: 1 },
      { t: 2.5, z: 2.9, x: 0.5, e: -2 },
      { t: 5.2, z: 2.9 },
    ],
    foe: [
      { t: 2.02, z: 0, x: 0, y: 0, face: 0, key: 'cut' },
      { t: 3.7, z: 0.05 },
    ],
    hits: [
      { at: 1.98, whip: 0.1, stop: 0.08, show: 'cut', art: 'passing' },
      { at: 3.7, whip: 0.1, stop: 0.26, show: 'chin', fling: [6, 8] },
    ],
    cuts: [
      { t: 0, shot: 'idol' },
      { t: 1.3, shot: 'charge', blend: 0.3 },
      { t: 1.82, shot: 'pass', side: -1 },
      { t: 2.1, shot: 'bloom' },
      { t: 3.42, shot: 'land' },
      { t: 3.68, shot: 'wide', blend: 0.2 },
    ],
    cues: [
      [0.2, 'gather'],
      [0.34, 'warrior', 1.3],
      [0.5, 'roar'],
      [1.4, 'gather'],
      [2.0, 'dark', 1.42],
      [2.16, 'nine', 1.12],
      [3.3, 'line'],
      [3.7, 'boom', 1.7],
    ],
    end: 5.2,
  },
  // --- 銃 ---
  sodan: {
    keys: 'sodan',
    gap: 4,
    ref: 'fire',
    path: [
      { t: 0, z: -4, x: 0, y: 0, face: 0 },
      { t: 0.18, z: -3.9 },
      { t: 0.54, z: -4.3, x: -0.9, y: 2.1, e: -1.7 },
      { t: 0.92, z: -5.1, x: -1.7, y: 0, e: 1.7 },
      { t: 1.2, z: -5.3, e: -2 },
    ],
    hits: [
      { at: 0.5, whip: 0.06, stop: 0.06, shot: true, show: 'cut', push: 0.6 },
      { at: 0.76, whip: 0.06, stop: 0.15, shot: true, show: 'chin', fling: [6, 4.6] },
    ],
    cuts: [
      { t: 0, shot: 'gunA' },
      { t: 0.2, shot: 'whirl', blend: 0.14 },
      { t: 0.96, shot: 'wide', blend: 0.4 },
    ],
    cues: [
      [0.18, 'leap'],
      [0.24, 'ghost'],
      [0.5, 'fire'],
      [0.76, 'fire', 1],
      [0.93, 'dust'],
    ],
    end: 1.6,
  },
  chodan: {
    keys: 'chodan',
    gap: 1.6,
    ref: 'fire',
    lift: true,
    path: [
      { t: 0, z: -1.6, x: 0, y: 0, face: 0 },
      { t: 0.12, z: -1.2, e: 1 },
      { t: 0.24, z: -0.98, e: 1.5 },
      { t: 0.58, z: -1.35 },
      { t: 1.8, z: -1.5 },
    ],
    foe: [
      { t: 0.25, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 0.72, z: 0.5, y: 2.7, e: -2 },
      { t: 1.72, z: 0.9, y: 3.5, face: 5, e: 1 },
    ],
    hits: [
      { at: 0.24, whip: 0.1, stop: 0.12, by: 'footR', show: 'chin', art: 'soar' },
      ...Array.from({ length: 8 }, (_, i) => ({ at: 0.72 + i * 0.12, whip: 0.04, stop: 0.012, shot: true })),
      { at: 1.78, whip: 0.08, stop: 0.16, shot: true, show: 'chin', fling: [4, 6.4] },
    ],
    cuts: [
      { t: 0, shot: 'duel' },
      { t: 0.2, shot: 'low', blend: 0.08 },
      { t: 0.56, shot: 'rise', blend: 0.16 },
      { t: 1.9, shot: 'skid', blend: 0.4 },
    ],
    cues: [
      [0.02, 'dust'],
      [0.7, 'spray', 0.98],
      [1.78, 'fire', 2],
    ],
    end: 2.35,
  },
  soukyu: {
    keys: 'soukyu',
    gap: 4,
    ref: 'fire',
    path: [
      { t: 0, z: -4, x: 0, y: 0, face: 0 },
      { t: 0.13, z: -4 },
      ...[
        [-2.4, 2.4],
        [2.2, -2.6],
        [-1.2, -3.2],
        [3.1, 1.2],
        [-3.0, 0.9],
      ].flatMap(([z, x], i) => {
        const face = Math.atan2(-x, -z);
        return [
          { t: 0.18 + i * 0.22, z, x, face, e: 1 },
          { t: 0.35 + i * 0.22, z: z * 1.04, x: x * 1.04 },
        ];
      }),
      { t: 1.32, z: -2.4, x: 0, face: 0, e: 1 },
      { t: 1.5, z: -2.45 },
      { t: 1.7, z: -2.9, e: -2 },
    ],
    hits: [
      ...Array.from({ length: 10 }, (_, i) => ({
        at: 0.22 + i * 0.11,
        whip: 0.05,
        stop: 0.014,
        shot: true,
        show: i % 2 ? ('cut' as const) : ('cut~' as const),
        push: 0,
      })),
      { at: 1.5, whip: 0.08, stop: 0.17, shot: true, show: 'chin', fling: [8, 5.4] },
    ],
    cuts: [
      { t: 0, shot: 'gunA' },
      { t: 0.16, shot: 'top', blend: 0.1 },
      { t: 1.28, shot: 'gunB', blend: 0.1 },
    ],
    cues: [
      [0.13, 'blink'],
      [0.2, 'spray', 0.12],
      [0.35, 'blink'],
      [0.42, 'spray', 0.12],
      [0.57, 'blink'],
      [0.64, 'spray', 0.12],
      [0.79, 'blink'],
      [0.86, 'spray', 0.12],
      [1.01, 'blink'],
      [1.08, 'spray', 0.12],
      [1.23, 'blink'],
      [1.5, 'fire', 2],
    ],
    end: 2.2,
  },
  kage: {
    keys: 'kage',
    gap: 3.2,
    ref: 'fire',
    path: [
      { t: 0, z: -3.2, x: 0, y: 0, face: 0 },
      { t: 0.24, z: -1.7, x: -0.75, face: -0.2, e: 1 },
      { t: 0.52, z: 0.75, x: -0.95, face: 0.1, e: 1 },
      { t: 0.72, z: 1.35, x: 0, face: PI, e: -2 },
      { t: 1.12, z: 1.3 },
      { t: 1.3, z: 1.5, e: -2 },
    ],
    hits: [{ at: 1.12, whip: 0.06, stop: 0.2, shot: true, show: 'chin~', fling: [3.4, 3], way: PI, high: 0.55 }],
    cuts: [
      { t: 0, shot: 'skid' },
      { t: 0.6, shot: 'head', blend: 0.16 },
      { t: 1.24, shot: 'side', blend: 0.3 },
    ],
    cues: [
      [0.02, 'ghost'],
      [0.24, 'dust'],
      [0.36, 'ghost'],
      [0.74, 'lock'],
      [1.12, 'fire', 3],
    ],
    end: 2.0,
  },
  senmen: {
    keys: 'senmen',
    gap: 3.4,
    ref: 'fire',
    twin: true,
    all: true,
    path: [
      { t: 0, z: -3.4, x: 0, y: 0, face: 0 },
      { t: 0.15, z: -3.3 },
      { t: 0.17, z: 0.95, y: 0.5, e: 1 },
      { t: 0.42, y: 1.1, face: 0.6, e: -2 },
      { t: 1.66, y: 1.25, face: PI * 9, e: 1 },
      { t: 1.88, y: 0, face: PI * 10, e: 1.4 },
    ],
    hits: [
      ...Array.from({ length: 11 }, (_, i) => ({
        at: 0.46 + i * 0.11,
        whip: 0.04,
        stop: 0.01,
        shot: true,
        show: i % 2 ? ('cut' as const) : ('cut~' as const),
        push: 0,
      })),
      { at: 1.72, whip: 0.06, stop: 0.16, shot: true, show: 'chin', fling: [6.5, 5.4], way: PI },
    ],
    cuts: [
      { t: 0, shot: 'gunA' },
      { t: 0.16, shot: 'whirl' },
      { t: 0.9, shot: 'over', blend: 0.3 },
      { t: 1.76, shot: 'wide', blend: 0.3 },
    ],
    cues: [
      [0.14, 'blink'],
      [0.4, 'storm', 1.3],
      [1.73, 'crack'],
      [1.9, 'dust'],
    ],
    end: 2.6,
  },
  setsuna: {
    keys: 'setsuna',
    gap: 4,
    ref: 'fire',
    own: true,
    path: [
      { t: 0, z: -4, x: 0, y: 0, face: 0 },
      { t: 1.48, z: -4 },
      { t: 1.54, z: -1.45, e: 1 },
      { t: 1.74, z: -1.4 },
      { t: 2.0, z: -2.6, e: -2.4 },
      { t: 2.6, z: -2.7 },
    ],
    hits: [{ at: 1.74, whip: 0.08, stop: 0.22, shot: true, show: 'chin', fling: [15, 7] }],
    cuts: [
      { t: 0, shot: 'gunB' },
      { t: 1.46, shot: 'duel' },
      { t: 1.8, shot: 'blown', blend: 0.2 },
    ],
    cues: [
      [0.1, 'reload'],
      [0.72, 'cutin', 0.7],
      [1.46, 'blink'],
      [1.62, 'gather'],
      [1.74, 'cannon'],
      [1.78, 'boom', 1.9],
      [1.9, 'dust'],
    ],
    end: 2.8,
  },
  shokei: {
    keys: 'shokei',
    gap: 3.6,
    ref: 'fire',
    lift: true,
    path: [
      { t: 0, z: -3.6, x: 0, y: 0, face: 0 },
      { t: 1.5, z: -3.6 },
      { t: 1.6, x: 0.5, e: 1 },
      { t: 1.74, z: -3.3, x: -0.6 },
      { t: 1.88, z: -3.0, x: 0.6 },
      { t: 2.02, z: -2.7, x: -0.4 },
      { t: 2.22, z: -1.5, x: 0, e: 1.4 },
      { t: 2.34, z: -1.16, e: 1.5 },
      { t: 2.58, z: -1.05, e: 1.5 },
      { t: 3.1, z: -0.95 },
      { t: 3.6, z: 1.12, x: 0.66, face: -0.98 },
      { t: 5.3, z: 1.12 },
    ],
    foe: [
      { t: 2.6, z: 0, x: 0, y: 0, face: 0, key: 'fell' },
      { t: 2.86, z: 0.4, y: 0.4, e: -2 },
      { t: 3.06, z: 0.6, y: 0, e: 2 },
    ],
    hits: [
      ...[1.6, 1.74, 1.88, 2.02].map((at, i) => ({
        at,
        whip: 0.05,
        stop: 0.04,
        shot: true,
        show: i % 2 ? ('cut' as const) : ('cut~' as const),
        push: 0.1,
      })),
      { at: 2.34, whip: 0.08, stop: 0.08, by: 'handL', show: 'cut~', push: 0.2, art: 'jab' },
      { at: 2.58, whip: 0.1, stop: 0.13, by: 'handR', show: 'chin', art: 'gut' },
      { at: 4.26, whip: 0.08, stop: 0.24, shot: true, lie: true },
    ],
    cuts: [
      { t: 0, shot: 'gunB' },
      { t: 1.48, shot: 'gunA' },
      { t: 2.1, shot: 'duel', blend: 0.14 },
      { t: 3.0, shot: 'floor', blend: 0.4 },
      { t: 4.4, shot: 'skid', blend: 0.6 },
    ],
    cues: [
      [0.1, 'reload'],
      [0.7, 'cutin', 0.72],
      [1.6, 'fire'],
      [1.74, 'fire'],
      [1.88, 'fire'],
      [2.02, 'fire', 1],
      [2.2, 'ghost'],
      [3.08, 'dust'],
      [3.66, 'line'],
      [4.0, 'gather'],
      [4.16, 'hush'],
      [4.26, 'cannon'],
      [4.27, 'boom', 0.7],
    ],
    end: 5.3,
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
