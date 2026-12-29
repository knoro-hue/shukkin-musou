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
  /** 呑まれて見えなくなる、また現れる */ gone?: boolean;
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
  | 'squall'
  | 'icefall'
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
  | 'cannon'
  /** 太刀（その場から放つ斬撃・もや・氷の世界） */
  | 'charge'
  | 'vacuum'
  | 'haze'
  | 'vanish'
  | 'appear'
  | 'crescent'
  | 'freeze'
  | 'icecut'
  /** 魔導書 */
  | 'darkball'
  | 'blackburst'
  | 'chains'
  | 'implode'
  | 'cloud'
  | 'judge'
  | 'spears'
  | 'siege'
  | 'volley'
  | 'nova'
  | 'press'
  | 'crush'
  | 'rift'
  | 'soul'
  | 'sun'
  | 'sunfall'
  | 'inferna'
  | 'stow'
  | 'unwrap'
  | 'blackarm'
  | 'prowl'
  | 'devour'
  | 'tempest'
  | 'redball'
  | 'blackhole'
  | 'still'
  | 'ride'
  | 'sheathe'
  | 'unsheathe'
  | 'sonic';
export type StageShot =
  | 'meteor'
  | 'iai'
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
  | 'floor'
  | 'near'
  | 'heaven'
  | 'struck'
  | 'siegeA'
  | 'gulf'
  | 'sunup'
  | 'sunfall'
  | 'beast'
  | 'beastB'
  | 'arm'
  | 'fogged'
  | 'behind'
  | 'summit';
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
  /** 全員に当てる */ all?: boolean;
  /** 宙でも、体を相手へ倒さない */ level?: boolean;
  /** 走り込まず、いまいる所から始める */ stay?: boolean;
  /** 術。立ったまま、詠唱の後に放つ。rite は両手の形（rites.ts）の出番 */ cast?: boolean;
  rite?: readonly (readonly [number, string])[];
  /** 締めの光の形を出さない。台本の光だけで見せる */ bare?: boolean;
  /** 相手を高く打ち上げる。大きな相手には使えない */ lift?: boolean;
}
const PI = Math.PI,
  /** 術者の立つ所 */ AFAR = 5.2,
  /** 術の当たり。離れていても届く */ zap = (at: number, stop: number, more: Partial<StageHit> = {}): StageHit => ({
    at,
    whip: 0.05,
    stop,
    shot: true,
    ...more,
  }),
  /** 左手を伸ばしたまま、術を保つ */ spell = (
    q: Pick<Stage, 'hits' | 'cuts' | 'cues' | 'end'> & Partial<Stage>,
  ): Stage => ({
    keys: 'vow',
    gap: AFAR,
    ref: 'invoke',
    cast: true,
    rite: [[0, 'release']],
    path: [{ t: 0, z: -AFAR }],
    ...q,
  });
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
    level: true,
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
      { t: 2.6, z: -0.5, x: -0.3, y: 5.2, e: -2 },
      // 後ろへ宙返りして、間合いを取り直す
      { t: 3.06, z: -1.9, x: 0, y: 6.3, e: -1.4 },
      { t: 4.2, z: -1.95, y: 6.25 },
      { t: 4.32, z: -0.7, y: 4.6, e: 2 },
      { t: 4.62, z: 1.9, x: -0.3, y: 0, e: 1.4 },
      { t: 5.0, z: 2.4, e: -3 },
      { t: 7.2, z: 2.4 },
    ],
    foe: [
      { t: 0.34, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 1.0, y: 4.4, z: 0.2, face: PI * 2, e: -2 },
      { t: 2.44, y: 4.7 },
      { t: 2.7, y: 4.9, face: PI * 2.2, e: -2 },
      { t: 4.32, y: 4.6, face: PI * 2 },
      { t: 6.5, y: 4.5 },
    ],
    hits: [
      { at: 0.34, whip: 0.12, stop: 0.14, art: 'dragon' },
      { at: 2.44, whip: 0.12, stop: 0.1, art: 'passing' },
      { at: 4.32, whip: 0.1, stop: 0.16, art: 'crucifix' },
      { at: 6.3, whip: 0.1, stop: 0.12, show: 'chin', fling: [1.4, 1.5] },
    ],
    cuts: [
      { t: 0, shot: 'low' },
      { t: 0.8, shot: 'power' },
      { t: 2.18, shot: 'air', blend: 0.12 },
      { t: 2.6, shot: 'airX', blend: 0.16 },
      { t: 4.5, shot: 'land', blend: 0.14 },
      { t: 6.06, shot: 'blast' },
    ],
    cues: [
      [0.2, 'dust'],
      [0.96, 'gather'],
      [1.3, 'roar'],
      [2.2, 'leap'],
      [2.24, 'ghost'],
      [2.66, 'ghost'],
      [3.16, 'cutin', 0.92],
      [4.12, 'flash'],
      [4.32, 'mark'],
      [4.63, 'crack'],
      [5.2, 'line'],
      [6.16, 'hush'],
      [6.3, 'burst'],
      [6.5, 'title', 1.9],
    ],
    end: 8.7,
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
    gap: 1.9,
    ref: 'low',
    lift: true,
    sky: true,
    path: [
      { t: 0, z: -1.9, x: 0, y: 0, face: 0 },
      { t: 0.34, z: -1.75 },
      { t: 0.5, z: -1.7 },
      { t: 0.6, z: -1.2, e: 2 },
      { t: 0.8, z: -1.1, e: -2 },
      { t: 1.12, z: -1.1 },
      // 相手がまだ宙にいる間に、元の場所へ跳んで戻る
      { t: 1.36, z: -3.2, y: 0.55, e: 1 },
      { t: 1.6, z: -5, y: 0, e: 1 },
      { t: 1.8, z: -5.2, e: -2 },
    ],
    foe: [
      { t: 0.62, z: 0, x: 0, y: 0, face: 0, key: 'limp', r: 0, a: 0 },
      { t: 1.05, y: 7.6, z: 0.1, face: 7, r: 0.5, a: 5, e: -1.3 },
      { t: 1.75, y: 9, face: 10, r: 0.2, a: 7, e: -2 },
      { t: 2.5, z: 0.4, y: 0, face: PI * 4, r: 0, a: 7, e: 2 },
    ],
    hits: [
      { at: 0.6, whip: 0.1, stop: 0.13, show: 'chin', art: 'dragon' },
      { at: 2.5, whip: 0.1, stop: 0.17, lie: true },
    ],
    cuts: [
      { t: 0, shot: 'duel' },
      { t: 0.48, shot: 'low', blend: 0.1 },
      { t: 0.74, shot: 'tower', blend: 0.18 },
      { t: 1.66, shot: 'drop', blend: 0.4 },
    ],
    cues: [
      [0.1, 'gather'],
      [0.5, 'dust'],
      [0.6, 'dragon', 1.25],
      [1.14, 'leap'],
      [1.16, 'ghost'],
      [1.61, 'dust'],
      [2.51, 'crash'],
    ],
    end: 3.1,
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
      [0.56, 'squall', 1.1],
      [0.7, 'cutin', 0.66],
      [1.4, 'shing'],
      [1.63, 'icefall'],
    ],
    end: 2.7,
  },
  mikazuki: {
    keys: 'mikazuki',
    gap: 4.4,
    ref: 'low',
    lift: true,
    all: true,
    sky: true,
    path: [
      { t: 0, z: -4.4, x: 0, y: 0, face: 0 },
      { t: 0.62, z: -1.75, x: -0.2, e: 1 },
      { t: 0.72, z: -1.3, x: -0.25, e: 1 },
      { t: 0.9, z: -1.2, e: -2 },
      { t: 1.04, z: -1.3 },
      { t: 1.66, z: -1.7, x: 0, y: 15.4, e: -1.6 },
      { t: 1.98, z: -1.6, y: 15.7 },
      { t: 2.1, z: -1.35, y: 15.2, e: 2 },
      { t: 2.3, z: -1.7, y: 14.4, e: 1 },
      { t: 2.78, z: -3.6, y: 0, e: 1.7 },
      { t: 3.1, z: -3.9, e: -2 },
    ],
    herd: [0.7, 2.2],
    foe: [
      { t: 0.74, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 1.6, z: 0.1, y: 15.2, face: PI * 2, e: -1.7 },
      { t: 2.1, y: 15.4 },
      { t: 2.74, z: 0.7, y: 0, face: PI * 4, e: 1.6 },
    ],
    hits: [
      { at: 0.72, whip: 0.1, stop: 0.13, show: 'chin', art: 'dragon' },
      { at: 2.1, whip: 0.12, stop: 0.18 },
      { at: 2.74, whip: 0.1, stop: 0.18, lie: true },
    ],
    cuts: [
      { t: 0, shot: 'skid' },
      { t: 0.56, shot: 'low', blend: 0.14 },
      { t: 0.86, shot: 'tower', blend: 0.14 },
      { t: 1.4, shot: 'summit', blend: 0.3 },
      { t: 2.36, shot: 'drop' },
    ],
    cues: [
      [0.02, 'drag', 0.62],
      [1.04, 'leap'],
      [1.08, 'ghost'],
      [1.7, 'shing'],
      [2.07, 'crescent'],
      [2.75, 'crash'],
      [2.8, 'dust'],
    ],
    end: 3.6,
  },
  /** 氷の世界：床から氷のドームが閉じ、相手ごと氷に閉ざし、一太刀とともに巨大な氷の刃が切り刻む */
  koori: {
    keys: 'koori',
    gap: 3.1,
    ref: 'down',
    path: [
      { t: 0, z: -3.1, x: 0, y: 0, face: 0 },
      { t: 1.5, z: -3.2 },
      { t: 1.86, z: -2.8, e: 2 },
      { t: 2.0, z: -2.7, e: -2 },
    ],
    foe: [
      { t: 0.8, z: 0, x: 0, y: 0, face: 0, key: 'cut' },
      { t: 1.86, z: 0 },
    ],
    hits: [{ at: 1.98, whip: 0.12, stop: 0.22, shot: true, show: 'chin', fling: [3.4, 5.4] }],
    cuts: [
      { t: 0, shot: 'ring' },
      { t: 0.86, shot: 'over', blend: 0.3 },
      { t: 1.66, shot: 'wide', blend: 0.14 },
    ],
    cues: [
      [0.08, 'freeze', 2.1],
      [1.2, 'flash'],
      [1.8, 'icecut'],
      [1.98, 'line1', 1.57],
      [2.18, 'shatter'],
    ],
    end: 3.5,
  },
  /** 黒棺・縦断：その場で振り抜き、真空の刃を飛ばす */
  kokkan: {
    keys: 'kokkan',
    gap: 5,
    ref: 'down',
    stay: true,
    path: [{ t: 0, z: -5, x: 0, y: 0, face: 0 }],
    hits: [{ at: 1.34, whip: 0.12, stop: 0.2, shot: true, show: 'chin', fling: [5.4, 4.6] }],
    cuts: [
      { t: 0, shot: 'power' },
      { t: 0.9, shot: 'pass', blend: 0.1 },
      { t: 1.3, shot: 'near', blend: 0.12 },
    ],
    cues: [
      [0.1, 'charge', 0.8],
      [0.6, 'shing'],
      [1.02, 'vacuum', 0.32],
      [1.05, 'crack'],
      [1.35, 'line1', 1.57],
    ],
    end: 2.5,
  },
  /** 幽鬼・すり抜け閃：もやに消え、背後から一閃して、すり抜ける */
  yuki: {
    keys: 'yuki',
    gap: 5,
    ref: 'flat',
    stay: true,
    path: [
      { t: 0, z: -5, x: 0, y: 0, face: 0 },
      { t: 1.8, z: -4.8 },
      { t: 1.82, z: 2.7, x: -0.5, face: PI, e: 1 },
      { t: 2.36, z: 2.6 },
      { t: 2.5, z: 0.3, x: -0.62, e: 2 },
      { t: 2.62, z: -2.2, x: -0.5, e: 1 },
      { t: 2.95, z: -3.3, x: -0.35, e: -3 },
    ],
    hits: [{ at: 2.5, whip: 0.12, stop: 0.22, show: 'chin', way: PI, fling: [1, 5] }],
    cuts: [
      { t: 0, shot: 'gunB' },
      { t: 0.7, shot: 'wide', blend: 0.5 },
      { t: 1.82, shot: 'fogged' },
      { t: 2.44, shot: 'pass', blend: 0.1 },
      { t: 3.0, shot: 'side', blend: 0.4 },
    ],
    cues: [
      [0.1, 'haze', 2.3],
      [1.5, 'vanish', 0.72],
      [2.2, 'appear'],
      [2.24, 'shing'],
      [2.42, 'ghost'],
      [2.5, 'streak'],
      [2.5, 'line1', 0.05],
      [2.64, 'dust'],
    ],
    end: 3.7,
  },
  issen: {
    keys: 'issen',
    gap: 4.2,
    ref: 'flat',
    lift: true,
    path: [
      { t: 0, z: -4.2, x: 0, y: 0, face: 0 },
      { t: 1.7, z: -4.25 },
      // 踏み切ってから懐まで、4コマ
      { t: 1.76, z: -1.25, e: 1 },
      { t: 1.86, z: -1.0, e: -2 },
      { t: 4.6, z: -1.0 },
    ],
    foe: [
      { t: 1.84, z: 0, x: 0, y: 0, face: 0, key: 'cut' },
      { t: 2.96, z: 0.05 },
    ],
    hits: [
      { at: 1.84, whip: 0.08, stop: 0.2, show: 'cut', art: 'passing' },
      { at: 2.96, whip: 0.1, stop: 0.3, show: 'chin', fling: [3, 6.4] },
    ],
    cuts: [
      { t: 0, shot: 'charge', side: -1 },
      { t: 0.7, shot: 'iai', side: -1, blend: 0.4 },
      { t: 1.68, shot: 'duel' },
      { t: 2.3, shot: 'near', blend: 0.5 },
      { t: 2.8, shot: 'wide' },
    ],
    cues: [
      [0.3, 'sheathe'],
      [0.5, 'gather'],
      [1.1, 'gather'],
      [1.56, 'hush'],
      [1.7, 'sonic'],
      [1.77, 'unsheathe'],
      [1.84, 'line1', 0.04],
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
  // --- 魔導書 ---
  /** 虚空・微塵：黒い火球 */
  mijin: spell({
    hits: [zap(0.92, 0.18, { show: 'chin', fling: [6, 5] })],
    cuts: [
      { t: 0, shot: 'beamB', blend: 0.2 },
      { t: 0.78, shot: 'near', blend: 0.14 },
    ],
    cues: [
      [0, 'redball', 0.92],
      [0.93, 'boom', 1.6],
      [1.0, 'cinder', 1.6],
    ],
    end: 2.2,
  }),
  /** 深淵読本・鎖縛：竜巻で縛って宙へ巻き上げ、風の刃で切り刻んで、床へ落とす */
  sabaku: spell({
    sky: true,
    foe: [
      { t: 0.34, z: 0, x: 0, y: 0, face: 0, r: 0, a: 0, key: 'limp' },
      { t: 1.0, y: 2.5, face: 7, r: 0.5, a: 6, e: 1.4 },
      { t: 2.1, y: 3.3, face: 19, r: 0.4, a: 16, e: 1 },
      { t: 2.5, y: 0, face: PI * 8, r: 0, a: 18, e: 2 },
    ],
    hits: [...Array.from({ length: 8 }, (_, i) => zap(0.7 + i * 0.17, 0.03)), zap(2.52, 0.24, { lie: true })],
    cuts: [
      { t: 0, shot: 'siegeA' },
      { t: 0.8, shot: 'tower', blend: 0.4 },
      { t: 2.2, shot: 'drop', blend: 0.25 },
    ],
    cues: [
      [0, 'tempest', 2.3],
      [2.53, 'crash'],
    ],
    end: 3.6,
  }),
  /** 重圧・戒律：30m の雲から、特大の雷が落ちる */
  kairitsu: spell({
    sky: true,
    hits: [zap(1.36, 0.24, { show: 'chin', fling: [4.4, 6] })],
    cuts: [
      { t: 0, shot: 'heaven' },
      { t: 1.24, shot: 'struck' },
    ],
    cues: [
      [0, 'cloud', 2.2],
      [1.18, 'hush'],
      [1.36, 'judge'],
    ],
    end: 2.9,
  }),
  /** 反転・浮遊陣：床から氷の刃が突き出して貫き、一閃で砕ける */
  fuyujin: spell({
    foe: [
      { t: 0.44, z: 0, x: 0, y: 0, face: 0, key: 'limp' },
      { t: 0.6, y: 1.9, e: -2 },
      { t: 1.4, y: 1.8 },
    ],
    hits: [zap(0.42, 0.13, { show: 'chin' }), zap(1.42, 0.22, { show: 'chin', fling: [3, 7] })],
    cuts: [
      { t: 0, shot: 'near' },
      { t: 0.9, shot: 'siegeA', blend: 0.3 },
      { t: 1.3, shot: 'near', blend: 0.1 },
    ],
    cues: [
      [0, 'ice', 3.6],
      [0.32, 'spears'],
      [1.2, 'hush'],
      [1.42, 'line1', 0.12],
      [1.6, 'shatter'],
    ],
    end: 2.8,
  }),
  /** 星霜・断片：無数の光の矢で囲み、一斉に放って爆発 */
  danpen: spell({
    hits: [
      zap(1.62, 0.03, { show: 'cut' }),
      zap(1.72, 0.02, { show: 'cut~' }),
      zap(1.82, 0.02, { show: 'cut' }),
      zap(1.92, 0.02, { show: 'cut~' }),
      zap(2.06, 0.24, { show: 'chin', fling: [5.6, 7] }),
    ],
    cuts: [
      { t: 0, shot: 'siegeA' },
      { t: 1.44, shot: 'near', blend: 0.1 },
    ],
    cues: [
      [0, 'siege', 1.5],
      [1.36, 'hush'],
      [1.5, 'volley', 0.5],
      [2.06, 'nova', 1.7],
    ],
    end: 3.4,
  }),
  /** 位相・歪曲：頭上の黒い核が、周りごと相手を押し潰す */
  waikyoku: spell({
    foe: [
      { t: 0.5, z: 0, x: 0, y: 0, face: 0, key: 'gut' },
      { t: 1.78, z: 0 },
    ],
    hits: [zap(0.5, 0.05, { show: 'gut' }), zap(0.9, 0.04), zap(1.3, 0.04), zap(1.8, 0.28, { lie: true })],
    cuts: [
      { t: 0, shot: 'tower' },
      { t: 0.8, shot: 'near', blend: 0.4 },
    ],
    cues: [
      [0, 'press', 1.8],
      [1.64, 'hush'],
      [1.8, 'crush'],
    ],
    end: 3.2,
  }),
  /** 境界・蝕領域：宙にブラックホールを開き、全員を渦に巻いて呑み込み、つぶして吐き出す */
  shoku: spell({
    sky: true,
    all: true,
    herd: [0.5, 2.75],
    foe: [
      { t: 0.35, z: 0, x: 0, y: 0, face: 0, r: 2.4, a: 0, key: 'limp' },
      { t: 1.1, y: 1.6, face: 4, r: 2.2, a: 3.5, e: 1.6 },
      { t: 1.9, y: 2.5, face: 13, r: 1.2, a: 10, e: 1.4 },
      // 球の中へ落ちて、見えなくなる
      { t: 2.2, y: 2.9, face: 22, r: 0.1, a: 17, e: 1.6, gone: true },
      { t: 2.68, y: 2.9, r: 0, gone: false },
      { t: 2.86, y: 0, face: PI * 8, r: 0, a: 20, e: 2 },
    ],
    hits: [...Array.from({ length: 8 }, (_, i) => zap(0.7 + i * 0.2, 0.012)), zap(2.88, 0.28, { lie: true })],
    cuts: [
      { t: 0, shot: 'siegeA' },
      { t: 0.9, shot: 'tower', blend: 0.6 },
      { t: 2.6, shot: 'gulf', blend: 0.2 },
    ],
    cues: [
      [0, 'blackhole', 2.62],
      [2.9, 'crash'],
    ],
    end: 4.1,
  }),
  /** 禁忌・反響鏡：周りに次元の穴が開き、あらゆる方向から光線が貫く */
  hankyo: spell({
    foe: [
      { t: 0.92, z: 0, x: 0, y: 0, face: 0, key: 'cut' },
      { t: 1.0, y: 0.5, key: 'limp' },
      { t: 2.3, y: 1.1, face: 1.4, e: 1 },
    ],
    hits: [
      ...Array.from({ length: 12 }, (_, i) => zap(0.92 + i * 0.11, 0.016)),
      zap(2.34, 0.28, { show: 'chin', fling: [5, 8] }),
    ],
    cuts: [
      { t: 0, shot: 'siegeA' },
      { t: 0.9, shot: 'near', blend: 0.2 },
    ],
    cues: [
      [0, 'rift', 0.9],
      [2.34, 'devour', 1.25],
      [2.5, 'blackburst', 1.2],
    ],
    end: 3.7,
  }),
  /** クリムゾンフレア：頭上に太陽を育て、投げ落として、辺り一面を焼き尽くす */
  crimson: spell({
    bare: true,
    sky: true,
    rite: [
      [0, 'seal'],
      [0.42, 'pray'],
      [1.2, 'raise'],
      [3.0, 'unleash'],
    ],
    hits: [zap(3.42, 0.3, { show: 'chin', fling: [9, 9] })],
    cuts: [
      { t: 0, shot: 'power' },
      { t: 1.2, shot: 'sunup', blend: 0.5 },
      { t: 2.98, shot: 'meteor' },
      { t: 3.44, shot: 'gulf', blend: 0.1 },
    ],
    cues: [
      [0.32, 'stow'],
      [0.45, 'soul', 1.2],
      [1.25, 'sun', 1.75],
      [2.7, 'line'],
      [3.02, 'sunfall', 0.4],
      [3.42, 'inferna', 2.6],
    ],
    end: 7.2,
  }),
  /** 邪王炎殺黒龍殺：右手の封を解き、黒い炎を宿し、空を巡る龍に呑ませる */
  kokuryu: spell({
    bare: true,
    sky: true,
    rite: [
      [0, 'seal'],
      [0.4, 'untie'],
      [2.2, 'grip'],
      [5.35, 'thrust'],
    ],
    hits: [zap(8.5, 0.32, { show: 'chin', fling: [8, 9] })],
    cuts: [
      { t: 0, shot: 'arm' },
      { t: 2.2, shot: 'power', blend: 0.3 },
      { t: 4.3, shot: 'gunB', blend: 0.3 },
      { t: 5.3, shot: 'beamB' },
      { t: 5.6, shot: 'beast', blend: 0.4 },
      { t: 6.6, shot: 'beastB', blend: 0.5 },
      { t: 8.48, shot: 'gulf' },
    ],
    cues: [
      [0.2, 'stow'],
      [0.2, 'unwrap', 2],
      [2.0, 'blackarm', 3.4],
      [2.4, 'soul', 2.7],
      [5.2, 'hush'],
      [5.36, 'line'],
      [5.42, 'prowl', 3.08],
      // 龍が手を離れた所で、技名を立てて時を止める
      [5.47, 'title', 1.25],
      [5.48, 'still', 1.15],
      // 空を巡った後は、龍の目で見下ろし、そのまま突っ込む
      [7.15, 'ride', 1.33],
      [8.5, 'devour', 2.6],
      [8.7, 'blackburst', 2.2],
      [8.95, 'blackburst', 1.6],
    ],
    end: 10.8,
  }),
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
