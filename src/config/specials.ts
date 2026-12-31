import type { CatRole } from '../player/cat';
import type { ArtId } from '../render/arts';
import type { Finale } from './finales';
import type { StyleId } from './moves';
import type { SwingRef } from './swings';

/**
 * 奥義の台本。武器ごとに1つあり、時刻は秒、高さと距離は m。
 * 最終奥義（artes.ts）とユニット奥義（units.ts）も同じ書き方で、進めるのは player/special.ts
 */
export type RealmKind = 'moon' | 'earth' | 'star' | 'sun' | 'sky' | 'void';
export type Beat =
  /** 足元の陣と、立ち上る気 */
  | { t: number; do: 'circle'; r: number; sec: number }
  | { t: number; do: 'aura'; sec: number }
  /** 力をためる光の玉 */
  | { t: number; do: 'orb'; sec: number; r: number }
  /** 外から手元へ、光の粒が集まる */
  | { t: number; do: 'gather'; sec: number }
  /** 集中線 / 明暗の反転 / 曲を消す。どれも秒数だけ続く */
  | { t: number; do: 'focus' | 'invert' | 'hush'; sec: number }
  /** 武器をしまう / 抜く */
  | { t: number; do: 'stow' | 'take' }
  /** 残像を引いて、相手の周りを回り込む。a は最初の立ち位置を 0 とした角度、r は相手の中心からの距離。pass なら抜けた向きのまま */
  | { t: number; do: 'step'; a: number; r: number; sec: number; pass?: boolean }
  /** 途中の光（render/arts.ts）。dmg があれば当てる */
  | { t: number; do: 'art'; id: ArtId; n?: number; dmg?: number }
  /** 敵の横をすり抜けて斬る */
  | { t: number; do: 'dash'; dmg: number }
  /** 手元から n 発を gap 秒おきに撃つ。dmg は合計 */
  | {
      t: number;
      do: 'rain';
      n: number;
      gap: number;
      dmg: number;
      size: number;
      /** 足元ではなく、体を狙う */ body?: boolean;
    }
  | { t: number; do: 'twister'; r: number; sec: number; n: number; dmg: number }
  /** 密着して急所を打つ */
  | { t: number; do: 'jab'; dmg: number }
  /** 締め。形・止め・画角は config/finish.ts で決まり、FinishVFXRunner が出す。id は重ねる細い光、late は相手が崩れるまでの秒数 */
  | { t: number; do: 'finish'; dmg: number; last: true; id?: ArtId; late?: number }
  /** 周りの世界を塗り替える */
  | { t: number; do: 'realm'; kind: RealmKind; sec: number };
export interface SpecialDef {
  /** ユニット奥義が持つ、猫の動き */ cat?: CatRole;
  name: string;
  /** 名前の読み */ read?: string;
  line: string;
  /** 狙った1人だけか、全員か。省くと全員 */ area?: 'one' | 'all';
  /** 始めの名乗りを言い終わるまで、動き出さない */ hold?: boolean;
  /** 放つ瞬間の決め台詞。省くと技名を叫ぶ。全角の空きは、帯の行の切れ目。声の鍵は、技の鍵に -cry を付けたもの */ cry?: string;
  time: number;
  /** 決めの擬音 */ word: string;
  /** 術の属性と、魔導書の紫のまま見せるか */ element?: import('./elements').ElementId;
  dark?: boolean;
  /** 舞台（acts.ts）で見せる技。beats は、舞台に乗らないラスボスの機械に使う */ stage?: import('./acts').StageId;
  /** 締めの飛ばし方。省いた所は、武器の決まり（finales.ts）に従う */ fling?: Partial<Finale>;
  beats: Beat[];
  /** 姿勢 [時刻, 動き, 読み始め, 速さ] */ pose: [number, string, number, number][];
  /** 腰を深く落としている間 [始まり, 終わり] */ low?: [number, number];
  /** 主人公の位置 [時刻, 高さ, 相手までの距離（省略で最初の場所）] */ fly?: [number, number, number?][];
  /** カメラ [時刻, 向き, 距離, 高さ, 見る高さ, 0=主人公 1=相手 0.5=間, 切り替えなら1] */ cam: [
    number,
    number,
    number,
    number,
    number,
    number,
    1?,
  ][];
}
/** 本を閉じ始めてから、しまう / 手を合わせるまで。well と push は、放つ何秒前から溜める・突き出すか（秒） */
export const SEAL = { stow: 0.32, pray: 0.45, well: 0.95, push: 0.07 };
/** 術：正面を向いたまま本を閉じ、手を合わせて詠唱し、両手の間に溜め、hit の瞬間に突き出して、そのまま支える */
export const PALMS = (hit: number): SpecialDef['pose'] => [
  [0, 'seal', 0, 1],
  [SEAL.pray, 'pray', 0, 1],
  [hit - SEAL.well, 'well', 0, 1],
  [hit - SEAL.push, 'unleash', 0, 1],
];
/** 緩急のある一撃。hold 秒かけて引きつけ、whip 秒で振り抜いて、at で当てる */
export const wind = (ref: SwingRef, at: number, hold = 0.3, whip = 0.17): SpecialDef['pose'] => [
  [at - whip - hold, `swing:${ref}`, -whip - 0.14, 0.14 / hold],
  [at - whip, `swing:${ref}`, -whip, 1],
];
/** 振り抜いた形のまま止まる。次の振りへは、つながらない */
export const still = (ref: SwingRef, at: number, post = 0.2): SpecialDef['pose'][number] => [
  at + post,
  `swing:${ref}`,
  post,
  0.02,
];

/** 奥義（それぞれの武器の9番目の技） */
export const SPECIALS: Record<StyleId, SpecialDef> = {
  fists: {
    name: '覇光掌',
    read: 'はこうしょう',
    line: '奥義・覇光掌',
    area: 'one',
    cry: '天狼の咆哮を　喰らえ！',
    time: 2.9,
    word: 'ドゴォォッ',
    stage: 'tenro',
    beats: [
      { t: 0.05, do: 'aura', sec: 1.2 },
      { t: 0.35, do: 'gather', sec: 1.05 },
      { t: 1.2, do: 'focus', sec: 0.5 },
      { t: 1.58, do: 'hush', sec: 0.12 },
      { t: 1.75, do: 'finish', id: 'overlord', dmg: 106, last: true },
    ],
    // 腰を落として右拳を引き、踏み込みと同時に正拳を突く
    pose: [[0, 'chargeRush', 0, 1], ...wind('straight', 1.75, 0.34), still('straight', 1.75, 0.16)],
    low: [0.5, 1.56],
    fly: [
      [1.5, 0],
      [1.73, 0, 0.62],
    ],
    cam: [
      [0, 2.5, 2.9, 0.8, 1.1, 0],
      [1.45, 2.1, 1.9, 0.75, 1.1, 0],
      [1.5, 1.25, 4.4, 0.6, 1.2, 0.6, 1],
      [1.76, 1.0, 3.8, 0.6, 1.25, 0.7],
      [2.9, 0.25, 7.6, 2.4, 1.3, 1],
    ],
  },
  harisen: {
    name: '一閃',
    read: 'いっせん',
    line: '奥義、一閃',
    area: 'one',
    cry: '氷に散れ',
    time: 3.3,
    word: 'ズバァンッ',
    stage: 'issen',
    // 斬られたその場で、遅れて崩れ落ちる
    fling: { knock: 2.4, lift: 2.2 },
    beats: [
      { t: 0.1, do: 'stow' },
      { t: 0.8, do: 'focus', sec: 0.55 },
      { t: 1.36, do: 'hush', sec: 0.15 },
      { t: 1.3, do: 'take' },
      { t: 1.44, do: 'step', a: Math.PI, r: 2, sec: 0.18, pass: true },
      { t: 1.55, do: 'art', id: 'sever', dmg: 40 },
      { t: 2.0, do: 'stow' },
      { t: 2.3, do: 'finish', id: 'verdict', dmg: 66, last: true },
    ],
    pose: [[0, 'stand', 0, 0.3], ...wind('flat', 1.55, 0.5, 0.2), still('flat', 1.55, 0.22), [1.98, 'stand', 0, 0.3]],
    low: [0.55, 1.42],
    cam: [
      [0, 2.6, 3.2, 0.7, 1.15, 0],
      [1.2, 2.35, 2.2, 0.9, 1.2, 0],
      [1.34, 1.3, 6.4, 0.6, 1.25, 0.55, 1],
      [1.95, 1.25, 6.2, 0.6, 1.25, 0.55],
      // 振り返らない背中の向こうで、相手が崩れる
      [2.0, 2.82, 3, 0.9, 1.15, 0.3, 1],
      [2.28, 2.8, 3.1, 0.9, 1.15, 0.3],
      [3.3, 2.7, 4, 1.1, 1.1, 0.4],
    ],
  },
  rulers: {
    name: '双影十字斬',
    read: 'そうえいじゅうじざん',
    line: '奥義・双影十字斬',
    area: 'one',
    cry: '我が　刃！避けれるか！',
    time: 3,
    word: 'ザシュゥッ',
    stage: 'soei',
    fling: { knock: 5, lift: 4 },
    beats: [
      { t: 0.1, do: 'aura', sec: 0.4 },
      { t: 0.55, do: 'step', a: 2.95, r: 1.05, sec: 0.3 },
      { t: 1.08, do: 'art', id: 'backstab', dmg: 18 },
      { t: 1.22, do: 'step', a: 1.7, r: 1.05, sec: 0.16 },
      { t: 1.5, do: 'art', id: 'scissor', dmg: 18 },
      { t: 1.62, do: 'step', a: 2.75, r: 1.1, sec: 0.16 },
      { t: 1.8, do: 'focus', sec: 0.25 },
      { t: 2.1, do: 'finish', id: 'crucifix', dmg: 72, last: true, late: 0.15 },
    ],
    pose: [
      [0, 'dual', 0, 1],
      [0.5, 'rush', 0, 1],
      ...wind('slashA', 1.08, 0.12, 0.12),
      ...wind('slashB', 1.5, 0.12, 0.12),
      ...wind('xcut', 2.1, 0.28),
      still('xcut', 2.1),
    ],
    cam: [
      [0, 2.6, 2.8, 0.9, 1.15, 0],
      [0.5, 2.3, 2.1, 1, 1.2, 0],
      [0.55, 1.5, 4.6, 0.8, 1.15, 1, 1],
      [1.6, 1.9, 4.2, 0.8, 1.15, 1],
      [1.64, 2.5, 3.6, 0.6, 1.2, 0.8, 1],
      [2.1, 2.4, 4.4, 0.6, 1.25, 0.8],
      [3, 2.1, 7, 2, 1.2, 1],
    ],
  },
  stapler: {
    name: '零距離処刑弾',
    read: 'ぜろきょりしょけいだん',
    line: '奥義・零距離処刑弾',
    area: 'one',
    cry: '死ね',
    hold: true,
    time: 3.1,
    word: 'ズドォォン',
    stage: 'shokei',
    fling: { knock: 12, lift: 4 },
    beats: [
      { t: 0.4, do: 'step', a: 0, r: 1.35, sec: 0.24 },
      { t: 0.95, do: 'art', id: 'knee', dmg: 18 },
      { t: 1.32, do: 'art', id: 'double', dmg: 14 },
      { t: 1.52, do: 'art', id: 'double', n: 1, dmg: 14 },
      { t: 1.75, do: 'focus', sec: 0.35 },
      { t: 1.98, do: 'hush', sec: 0.14 },
      { t: 2.15, do: 'finish', id: 'execute', dmg: 62, last: true },
    ],
    pose: [
      [0, 'gun', 0, 1],
      [0.36, 'rush', 0, 1],
      [0.64, 'gun', 0, 1],
      [0.9, 'swing:fire', -0.05, 1],
      [1.27, 'swing:fire', -0.05, 1],
      [1.47, 'swing:fire', -0.05, 1],
      // 突きつけたまま、止まる
      [1.72, 'swing:fire', -0.05, 0.01],
      [2.1, 'swing:fire', -0.05, 1],
    ],
    cam: [
      [0, 1.6, 2.9, 0.9, 1.15, 0],
      [0.36, 1.3, 2.4, 1, 1.2, 0],
      [0.4, 1.35, 4, 0.7, 1.15, 0.6, 1],
      [1.68, 1.2, 3.4, 0.8, 1.2, 0.6],
      [1.72, 0.7, 2.3, 1.2, 1.35, 0.6, 1],
      [2.14, 0.62, 2, 1.2, 1.35, 0.6],
      [3.1, 0.35, 7, 2.2, 1.2, 1],
    ],
  },
  psy: {
    name: 'クリムゾンフレア',
    read: 'くりむぞんふれあ',
    line: '奥義・クリムゾンフレア',
    cry: '堕ちろ！紅き太陽',
    time: 3.5,
    word: 'ドゴォォォン',
    element: 'fire',
    stage: 'crimson',
    beats: [
      { t: 0.05, do: 'circle', r: 1.8, sec: 1.8 },
      { t: 0.5, do: 'gather', sec: 1.35 },
      { t: 1.88, do: 'hush', sec: 0.12 },
      { t: 2, do: 'art', id: 'burial', dmg: 50 },
      { t: 3, do: 'finish', dmg: 56, last: true },
    ],
    pose: PALMS(2),
    low: [1.1, 1.95],
    cam: [
      [0, 2.6, 2.4, 1, 1.3, 0],
      [1.6, 2.5, 1.9, 1.1, 1.3, 0],
      [1.66, 0.45, 4.6, 1.2, 1.35, 0.3, 1],
      [2.0, 0.4, 5.2, 1.1, 1.4, 0.4],
      [2.1, 0.75, 7.4, 1.4, 1.4, 1, 1],
      [2.95, 0.65, 6.2, 1.3, 1.3, 1],
      [3.5, 0.5, 8, 2.6, 1.2, 1],
    ],
  },
};
/** 台本の合計威力。rain などは合計で書いてある */
export const totalDamage = (d: SpecialDef) => d.beats.reduce((s, b) => s + ('dmg' in b ? (b.dmg ?? 0) : 0), 0);
/** 最後の一撃の時刻 */
export const lastHit = (d: SpecialDef) => Math.max(...d.beats.map((b) => ('last' in b && b.last ? b.t : 0)));
/** 最初の一撃の時刻 */
export const firstHit = (d: SpecialDef) => Math.min(...d.beats.map((b) => ('dmg' in b && b.dmg ? b.t : 99)));
