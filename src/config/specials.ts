import type { CatRole } from '../player/cat';
import type { StyleId } from './moves';

/**
 * 必殺技の台本。武器ごとに2つあり、続けて同じ技は出ない。時刻は秒、高さと距離は m。
 * 技を足すときは、ここに1件書くだけでよい。
 */
export type RealmKind = 'moon' | 'earth' | 'star' | 'sun' | 'sky' | 'void';
export type Beat =
  /** 足元の陣と、立ち上る気 */
  | { t: number; do: 'circle'; r: number; sec: number }
  | { t: number; do: 'aura'; sec: number }
  /** 力をためる光の玉 */
  | { t: number; do: 'orb'; sec: number; r: number }
  /** 敵の横をすり抜けて斬る */
  | { t: number; do: 'dash'; dmg: number }
  /** 相手の周りに斬撃 */
  | { t: number; do: 'cut'; dmg: number; r: number; n: number; last?: boolean }
  /** 空から降らせる。n 発を gap 秒おきに。dmg は合計 */
  | {
      t: number;
      do: 'rain';
      shape: 'spear' | 'needle' | 'card' | 'meteor' | 'bolt' | 'arrow';
      n: number;
      gap: number;
      dmg: number;
      size: number;
      /** 主人公から撃つ */ own?: boolean;
    }
  /** 前への極太の光線。dmg は合計 */
  | { t: number; do: 'beam'; r: number; sec: number; n: number; dmg: number }
  | { t: number; do: 'twister'; r: number; sec: number; n: number; dmg: number }
  /** 巨大な物を落とす */
  | { t: number; do: 'press'; fall: number; size: number }
  /** 密着して急所を打つ */
  | { t: number; do: 'jab'; dmg: number }
  /** 締め。形は武器ごとに config/finales.ts で決まる */
  | { t: number; do: 'end'; r: number; dmg: number; last?: boolean }
  /** 周りの世界を塗り替える */
  | { t: number; do: 'realm'; kind: RealmKind; sec: number };
export interface SpecialDef {
  /** 奥義だけが持つ、猫の動き */ cat?: CatRole;
  name: string;
  line: string;
  time: number;
  /** 決めの擬音 */ word: string;
  beats: Beat[];
  /** 姿勢 [時刻, 動き, 読み始め, 速さ] */ pose: [number, string, number, number][];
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
/** 密着の連打 */
const jabs = (at: number[], dmg: number): Beat[] => at.map((t) => ({ t, do: 'jab', dmg }));
/** 術：両手を合わせて詠唱し、hit の瞬間に両手を前へ突き出して、そのまま支える */
export const PALMS = (hit: number): SpecialDef['pose'] => [
  [0, 'pray', 0, 1],
  [hit - 0.36, 'swing:invokeBoth', -0.306, 0.85],
  [hit + 0.06, 'swing:invokeBoth', 0.05, 0.05],
];
const rush = (from: number, n: number, gap: number, dmg: number): Beat[] =>
  Array.from({ length: n }, (_, i) => ({ t: from + i * gap, do: 'dash', dmg }));

export const SPECIALS: Record<StyleId, [SpecialDef, SpecialDef]> = {
  fists: [
    {
      name: '闘神連牙・崩心',
      line: 'この拳に、全部のせる……ッ！！',
      time: 2.6,
      word: 'ドゴォォッ',
      beats: [
        { t: 0.05, do: 'circle', r: 2, sec: 0.8 },
        { t: 0.05, do: 'aura', sec: 0.6 },
        ...jabs([0.78, 0.95, 1.12, 1.29, 1.46, 1.62], 9),
        { t: 2.02, do: 'end', r: 3, dmg: 52, last: true },
      ],
      pose: [
        [0, 'chargeRush', 0, 1],
        [0.48, 'windRush', 0.2, 1],
        [0.66, 'swing:lead', -0.2, 1.7],
        [0.86, 'swing:straight', -0.16, 1.8],
        [1.03, 'swing:body', -0.16, 1.8],
        [1.2, 'swing:chopL', -0.16, 1.8],
        [1.37, 'swing:straight', -0.16, 1.8],
        [1.54, 'swing:upper', -0.14, 1.8],
        [1.72, 'swing:palm', -0.42, 1.4],
      ],
      fly: [
        [0.46, 0],
        [0.7, 0, 0.62],
      ],
      cam: [
        [0, 2.5, 2.6, 0.9, 1.0, 0],
        [0.46, 2.2, 1.9, 1.0, 1.05, 0],
        [0.5, 1.4, 4.2, 0.9, 1.2, 0.6, 1],
        [1.6, 1.0, 3.2, 1.1, 1.25, 0.6],
        [1.72, 0.55, 2.9, 0.6, 1.3, 0.7, 1],
        [2.0, 0.5, 3.4, 0.6, 1.3, 0.7],
        [2.6, 0.2, 6.8, 2.6, 1.2, 1],
      ],
    },
    {
      name: '天墜流星拳',
      line: '星ごと、砕けろォ！！',
      time: 2.5,
      word: 'ドッゴォン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.2, sec: 0.9 },
        { t: 0.0, do: 'aura', sec: 1.7 },
        { t: 0.8, do: 'orb', sec: 0.6, r: 1.6 },
        { t: 1.7, do: 'end', r: 4, dmg: 106, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.35, 'lift', 0, 1],
        [1.4, 'swing:dive', -0.304, 1],
      ],
      fly: [
        [0.3, 0],
        [0.7, 7, 4],
        [1.4, 7.6, 3.4],
        [1.7, 0, 0.9],
      ],
      cam: [
        [0, 0.5, 3.6, 0.5, 1.2, 0],
        [0.75, 0.9, 4.2, -1.4, 1.2, 0],
        [1.38, 1.2, 3.2, -1.0, 1.2, 0],
        [1.42, 0.35, 8.6, 2.2, 2.2, 1, 1],
        [2.5, 0.0, 7.4, 3.8, 1.2, 1],
      ],
    },
  ],
  umbrella: [
    {
      name: '蒼天竜槍雨',
      line: '空よ、槍となれ！',
      time: 2.8,
      word: 'ザアァァ',
      beats: [
        { t: 0.05, do: 'circle', r: 3, sec: 1.2 },
        { t: 0, do: 'aura', sec: 0.9 },
        { t: 0.85, do: 'rain', shape: 'spear', n: 22, gap: 0.05, dmg: 66, size: 1 },
        { t: 2.3, do: 'end', r: 3.6, dmg: 40, last: true },
      ],
      pose: [
        [0, 'chargeRush', 0, 1],
        [0.35, 'shout', 0, 1],
        [2.05, 'swing:stabDeep', -0.266, 1],
      ],
      fly: [
        [0.3, 0],
        [0.8, 5.4, 3.4],
        [2.0, 6.2, 3.0],
        [2.3, 0, 1.2],
      ],
      cam: [
        [0, 0.6, 3.8, 0.7, 1.2, 0],
        [0.8, 0.5, 4.4, -0.8, 1.1, 0],
        [1.0, 0.1, 9.6, 5.6, 2.2, 0.5],
        [2.0, -0.4, 9.2, 4.8, 2.2, 0.5],
        [2.8, -0.2, 7.6, 3.4, 1.2, 1],
      ],
    },
    {
      name: '竜閃一穿・極',
      line: 'ひと突きで、終わらせる',
      time: 2.35,
      word: 'スパァァン',
      beats: [
        { t: 0.05, do: 'circle', r: 2, sec: 0.9 },
        { t: 0, do: 'aura', sec: 0.8 },
        { t: 0.82, do: 'dash', dmg: 14 },
        { t: 1.42, do: 'cut', dmg: 46, r: 4.5, n: 5 },
        { t: 1.62, do: 'end', r: 3.2, dmg: 46, last: true },
      ],
      pose: [
        [0, 'chargeRush', 0, 1],
        [0.78, 'swing:stabDeep', -0.143, 1],
        [1.05, 'sword', 0, 1],
      ],
      cam: [
        [0, 1.5, 2.4, 1.0, 1.15, 0],
        [0.76, 1.3, 1.9, 1.05, 1.2, 0],
        [0.8, 0.9, 7.2, 1.3, 1.2, 0.5, 1],
        [1.38, 1.1, 5.4, 1.1, 1.2, 0.5],
        [2.35, 0.3, 8, 3, 1.3, 0.5],
      ],
    },
  ],
  rulers: [
    {
      name: '月影千刃',
      line: '影も、逃がさない！',
      time: 2.4,
      word: 'ズババババ',
      beats: [
        { t: 0.05, do: 'circle', r: 2.4, sec: 0.9 },
        { t: 0, do: 'aura', sec: 0.5 },
        ...rush(0.5, 9, 0.105, 6),
        { t: 1.72, do: 'cut', dmg: 22, r: 4.2, n: 6 },
        { t: 1.86, do: 'end', r: 3.2, dmg: 34, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.45, 'swing:slashA', -0.119, 1],
        [1.5, 'swing:big', -0.347, 1],
      ],
      fly: [
        [1.42, 0],
        [1.6, 2.8, 1.4],
        [1.72, 0, 1.2],
      ],
      cam: [
        [0, 0.7, 3, 1.0, 1.2, 0],
        [0.45, 0.6, 5.4, 1.8, 1.2, 1],
        [1.4, -0.9, 5.2, 1.5, 1.2, 1],
        [1.7, -1.1, 5.8, 1.1, 1.4, 1],
        [2.4, -0.4, 7.4, 3, 1.2, 1],
      ],
    },
    {
      name: '結界・永劫月蝕',
      line: '月が欠ける。……時も、止まる',
      time: 3.1,
      word: 'バリバリバリ',
      beats: [
        { t: 0.05, do: 'circle', r: 3.4, sec: 1.3 },
        { t: 0, do: 'aura', sec: 0.7 },
        { t: 0.55, do: 'realm', kind: 'moon', sec: 2.1 },
        ...rush(1.1, 9, 0.12, 6),
        { t: 2.3, do: 'cut', dmg: 12, r: 4.2, n: 8 },
        { t: 2.42, do: 'end', r: 4, dmg: 40, last: true },
      ],
      pose: [
        [0, 'dual', 0, 1],
        [1.0, 'swing:slashA', -0.119, 1],
        [1.45, 'swing:rise', -0.152, 1],
        [1.85, 'swing:slashB', -0.119, 1],
        [2.15, 'swing:big', -0.27, 1],
      ],
      cam: [
        [0, 2.6, 2.4, 1.0, 1.25, 0],
        [0.55, 2.4, 2.0, 1.1, 1.25, 0],
        [0.6, 0.3, 10.5, 2.4, 2.4, 0.5, 1],
        [2.1, -0.3, 9, 1.4, 2.2, 0.5],
        [3.1, 0, 7.6, 3.4, 1.2, 1],
      ],
    },
  ],
  harisen: [
    {
      name: '冥府一閃',
      line: '闇ごと、断つ',
      time: 2.6,
      word: 'キィィン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.2, sec: 1 },
        { t: 0, do: 'aura', sec: 0.9 },
        { t: 1.15, do: 'dash', dmg: 10 },
        { t: 1.85, do: 'end', r: 3.4, dmg: 96, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [1.0, 'swing:flat', -0.15, 1],
        [1.24, 'swing:flat', 0.09, 0.08],
      ],
      cam: [
        [0, 0.9, 3, 0.7, 1.1, 0],
        [1.05, 0.7, 1.9, 0.8, 1.2, 0],
        [1.1, 1.5, 6.2, 0.8, 1.2, 0.5, 1],
        [1.6, 1.6, 5.2, 0.7, 1.2, 0.5],
        [2.6, 0.9, 7, 2.2, 1.2, 0.6],
      ],
    },
    {
      name: '断罪の太刀',
      line: '裁きを、受けろォォ！！！',
      time: 2.5,
      word: 'ズバァァァン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.8, sec: 1.3 },
        { t: 0, do: 'aura', sec: 1.3 },
        { t: 1.6, do: 'end', r: 4, dmg: 106, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.4, 'lift', 0, 1],
        [1.2, 'swing:cross', -0.4, 1],
      ],
      fly: [
        [1.16, 0],
        [1.46, 0, 1.2],
      ],
      cam: [
        [0, 2.7, 2.6, 0.9, 1.3, 0],
        [1.1, 2.4, 2.1, 0.6, 1.5, 0],
        [1.16, 1.0, 4.6, 0.6, 1.5, 0.5, 1],
        [1.62, 0.9, 4.0, 0.5, 1.4, 0.6],
        [2.5, 0.2, 7.4, 3.0, 1.2, 1],
      ],
    },
  ],
  hammer: [
    {
      name: '結界・大地の審判',
      line: '大地よ……裁きを、下せェ！！',
      time: 3.2,
      word: 'ズゴゴゴォン',
      beats: [
        { t: 0.05, do: 'circle', r: 3.4, sec: 1.3 },
        { t: 0, do: 'aura', sec: 0.7 },
        { t: 0.55, do: 'realm', kind: 'earth', sec: 2.2 },
        { t: 0.95, do: 'press', fall: 1.35, size: 1 },
        { t: 2.3, do: 'end', r: 5, dmg: 106, last: true },
      ],
      pose: [
        [0, 'shout', 0, 1],
        [1.7, 'swing:down', -0.52, 0.89],
      ],
      cam: [
        [0, 2.6, 2.5, 0.9, 1.3, 0],
        [0.55, 2.4, 2.1, 1.0, 1.3, 0],
        [0.6, 0.4, 12, 1.6, 5.4, 0.8, 1],
        [2.2, 0.2, 11, 1.2, 3.4, 1],
        [3.2, 0, 8.4, 3.8, 1.2, 1],
      ],
    },
    {
      name: '崩岳大激震',
      line: '大地ごと、叩き割る！',
      time: 2.7,
      word: 'ズドドドォン',
      beats: [
        { t: 0, do: 'aura', sec: 1.6 },
        { t: 0.05, do: 'circle', r: 2.4, sec: 0.8 },
        { t: 1.55, do: 'end', r: 3, dmg: 50 },
        { t: 1.78, do: 'end', r: 4, dmg: 26 },
        { t: 2.0, do: 'end', r: 5.2, dmg: 30, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.35, 'lift', 0, 1],
        [1.25, 'swing:somer+heavy', -0.309, 1],
      ],
      fly: [
        [0.3, 0],
        [0.75, 8, 3],
        [1.25, 8.6, 2.6],
        [1.55, 0, 1.2],
      ],
      cam: [
        [0, 0.5, 3.6, 0.5, 1.2, 0],
        [0.75, 0.2, 4.6, 2.6, 0.8, 0],
        [1.25, 0.0, 3.8, 3.0, 0.6, 0],
        [1.3, 0.9, 8.8, 1.4, 2.0, 1, 1],
        [2.7, 0.3, 9, 4, 1, 1],
      ],
    },
  ],
  stapler: [
    {
      name: 'ミリオンバレット',
      line: '一発残らず、くれてやる！',
      time: 2.7,
      word: 'ダダダダダ',
      beats: [
        { t: 0.05, do: 'circle', r: 2.4, sec: 1 },
        { t: 0, do: 'aura', sec: 0.6 },
        { t: 0.75, do: 'rain', shape: 'needle', n: 30, gap: 0.042, dmg: 72, size: 1, own: true },
        { t: 2.2, do: 'end', r: 3.4, dmg: 34, last: true },
      ],
      pose: [
        [0, 'gun', 0, 1],
        [0.35, 'swing:fire', -0.043, 0.05],
        [2.05, 'swing:fire', -0.05, 0.35],
      ],
      fly: [
        [0.25, 0],
        [0.7, 5, 4.4],
        [1.95, 5.6, 4],
        [2.3, 0, 3.2],
      ],
      cam: [
        [0, 0.8, 3.2, 0.8, 1.2, 0],
        [0.7, 0.7, 4.6, -0.6, 1.0, 0],
        [0.95, 1.0, 8.6, 5.4, 2.6, 0.5],
        [1.95, 0.2, 8.4, 4.4, 2.4, 0.5],
        [2.7, 0, 7.4, 3.2, 1.2, 1],
      ],
    },
    {
      name: 'プロミネンスカノン',
      line: '跡形もなく、消し飛べェ！！',
      time: 2.9,
      word: 'ギュオォォ',
      beats: [
        { t: 0.05, do: 'circle', r: 3, sec: 1.5 },
        { t: 0, do: 'aura', sec: 1.2 },
        { t: 0.1, do: 'orb', sec: 1.15, r: 1.5 },
        { t: 1.3, do: 'beam', r: 2.1, sec: 1.15, n: 7, dmg: 77 },
        { t: 2.35, do: 'end', r: 3.4, dmg: 30, last: true },
      ],
      pose: [
        [0, 'gun', 0, 1],
        [1.25, 'swing:fire', -0.043, 0.08],
      ],
      cam: [
        [0, 1.4, 2.6, 1.1, 1.2, 0],
        [1.2, 0.9, 2.0, 1.2, 1.25, 0],
        [1.25, 2.6, 7.5, 1.0, 1.5, 0.5, 1],
        [2.2, 2.2, 8.6, 1.4, 1.5, 0.6],
        [2.25, 0.5, 8.4, 2.6, 1.4, 0.6, 1],
        [2.9, 0.1, 7.6, 3.6, 1.2, 0.5],
      ],
    },
  ],
  cards: [
    {
      name: '千輪乱舞',
      line: '千の刃、避けてみせろ！！',
      time: 2.9,
      word: 'ドドドドォン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.8, sec: 1.1 },
        { t: 0, do: 'aura', sec: 0.9 },
        { t: 0.9, do: 'rain', shape: 'card', n: 16, gap: 0.075, dmg: 64, size: 1.5, own: true },
        { t: 2.35, do: 'end', r: 4, dmg: 42, last: true },
      ],
      pose: [
        [0, 'chargeCard', 0, 1],
        [0.35, 'shout', 0, 1],
        [0.85, 'cards', 0, 0.9],
        [2.1, 'swing:toss', -0.25, 1],
      ],
      fly: [
        [0.3, 0],
        [0.8, 6.4, 3.6],
        [2.1, 7, 3.2],
        [2.55, 0, 2.6],
      ],
      cam: [
        [0, 0.6, 3.6, 0.6, 1.2, 0],
        [0.8, 2.2, 3.4, -0.5, 1.2, 0],
        [0.9, 0.5, 10, 2.4, 3.2, 0.5, 1],
        [2.1, -0.3, 10, 1.8, 3.0, 0.5],
        [2.9, 0, 8, 3.6, 1.2, 1],
      ],
    },
    {
      name: '秘印・追星輪',
      line: '結んだ印から、逃げられない',
      time: 3.1,
      word: 'キラキラキラ',
      beats: [
        { t: 0.05, do: 'circle', r: 3.4, sec: 1.3 },
        { t: 0, do: 'aura', sec: 0.7 },
        { t: 0.55, do: 'realm', kind: 'star', sec: 2.1 },
        { t: 1.0, do: 'rain', shape: 'card', n: 24, gap: 0.05, dmg: 72, size: 1, own: true },
        { t: 2.45, do: 'end', r: 4, dmg: 34, last: true },
      ],
      pose: [
        [0, 'pray', 0, 1],
        [0.85, 'swing:toss', -0.2, 1.3],
        [1.3, 'swing:slashA', -0.2, 1],
        [1.75, 'swing:slashB', -0.2, 1],
        [2.2, 'swing:toss', -0.243, 1],
      ],
      cam: [
        [0, 2.7, 2.3, 1.1, 1.3, 0],
        [0.55, 2.5, 1.9, 1.15, 1.3, 0],
        [0.6, 0.2, 11, 5, 1.6, 0.5, 1],
        [2.2, 1.2, 8, 2, 1.6, 0.6],
        [3.1, 0, 7.6, 3.4, 1.2, 1],
      ],
    },
  ],
  legs: [
    {
      name: '鳳翼千裂脚',
      line: '風より速く、蹴り抜く！',
      time: 2.5,
      word: 'ズドドドドッ',
      beats: [
        { t: 0.05, do: 'circle', r: 2.4, sec: 0.9 },
        { t: 0, do: 'aura', sec: 0.6 },
        ...rush(0.55, 7, 0.12, 8),
        { t: 1.55, do: 'cut', dmg: 14, r: 3.6, n: 5 },
        { t: 1.86, do: 'end', r: 3.6, dmg: 36, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.5, 'swing:round', -0.214, 1],
        [0.85, 'swing:side', -0.214, 1],
        [1.2, 'swing:tornado', -0.214, 1],
        [1.5, 'swing:flip', -0.27, 0.89],
      ],
      fly: [
        [1.42, 0],
        [1.62, 3.2, 1.6],
        [1.84, 0, 1.2],
      ],
      cam: [
        [0, 0.7, 3, 0.8, 1.1, 0],
        [0.5, 0.6, 5.6, 1.4, 1.2, 1],
        [1.4, -0.9, 5.4, 1.1, 1.4, 1],
        [1.8, -1.1, 6, 0.9, 1.6, 1],
        [2.5, -0.4, 7.6, 3, 1.2, 1],
      ],
    },
    {
      name: '天翔落鳳脚',
      line: '空から、墜とす！！',
      time: 2.5,
      word: 'ドッゴォン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.4, sec: 0.9 },
        { t: 0, do: 'aura', sec: 1.6 },
        { t: 0.75, do: 'twister', r: 2.4, sec: 0.7, n: 4, dmg: 28 },
        { t: 1.75, do: 'end', r: 4.2, dmg: 78, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.35, 'swing:flyKick', -0.54, 0.89],
        [1.35, 'swing:tornado', -0.409, 1],
      ],
      fly: [
        [0.3, 0],
        [0.75, 8, 4.4],
        [1.4, 8.6, 3.8],
        [1.75, 0, 0.9],
      ],
      cam: [
        [0, 0.5, 3.6, 0.5, 1.2, 0],
        [0.75, 0.9, 4.4, -1.4, 1.2, 0],
        [1.36, 1.2, 3.4, -1.0, 1.2, 0],
        [1.4, 0.35, 9, 2.0, 2.4, 1, 1],
        [2.5, 0, 7.6, 3.8, 1.2, 1],
      ],
    },
  ],
  bow: [
    {
      name: '天穿・流星の矢',
      line: '届かない場所なんて、ない',
      time: 2.7,
      word: 'シュパァァン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.4, sec: 1.3 },
        { t: 0, do: 'aura', sec: 1.4 },
        { t: 0.7, do: 'orb', sec: 0.85, r: 0.7 },
        { t: 1.75, do: 'end', r: 4, dmg: 106, last: true },
      ],
      pose: [
        [0, 'nock', 0, 1],
        [0.45, 'draw', 0, 1],
        [1.7, 'loose', 0, 1],
      ],
      cam: [
        [0, 2.4, 2.8, 1, 1.25, 0],
        [0.6, 2.2, 1.9, 1.2, 1.35, 0],
        [1.5, 2.5, 1.5, 1.3, 1.4, 0],
        [1.62, 0.35, 7.6, 1.6, 1.4, 0.4, 1],
        [2.7, 0.7, 8.4, 2.6, 1.3, 0.7],
      ],
    },
    {
      name: '千箭の驟雨',
      line: '空を、矢で埋める！',
      time: 2.8,
      word: 'ザアァァッ',
      beats: [
        { t: 0.05, do: 'circle', r: 2.6, sec: 1 },
        { t: 0, do: 'aura', sec: 0.9 },
        { t: 1.0, do: 'rain', shape: 'arrow', n: 20, gap: 0.05, dmg: 66, size: 1 },
        { t: 2.3, do: 'end', r: 3.6, dmg: 40, last: true },
      ],
      pose: [
        [0, 'nock', 0, 1],
        [0.3, 'draw', 0, 1],
        [0.86, 'loose', 0, 1],
        [1.25, 'nock', 0, 1],
        [1.6, 'draw', 0, 1],
        [2.25, 'loose', 0, 1],
      ],
      cam: [
        [0, 0.9, 3.4, 0.7, 1.3, 0],
        [0.86, 0.7, 2.6, 0.5, 1.5, 0],
        [0.95, 0.2, 9.4, 5.2, 1.8, 0.6, 1],
        [2.0, -0.3, 8.6, 4.2, 1.6, 0.6],
        [2.05, 0.8, 5.6, 1.2, 1.4, 0.5, 1],
        [2.8, 0.3, 7.6, 2.8, 1.2, 1],
      ],
    },
  ],
  psy: [
    {
      name: 'アストラルゲート',
      line: '見えない手が、見えるか？',
      time: 2.9,
      word: 'ゴゴゴゴォン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.6, sec: 1.3 },
        { t: 0, do: 'aura', sec: 1.2 },
        { t: 0.7, do: 'orb', sec: 0.8, r: 0.9 },
        { t: 1.55, do: 'beam', r: 0.9, sec: 0.7, n: 6, dmg: 60 },
        { t: 2.32, do: 'end', r: 4, dmg: 48, last: true },
      ],
      pose: PALMS(1.55),
      cam: [
        [0, 2.6, 2.4, 1, 1.25, 0],
        [1.2, 2.4, 1.7, 1.1, 1.3, 0],
        [1.25, 0.9, 5.6, 1.2, 1.4, 0.4, 1],
        [2.2, 0.5, 6.8, 1.5, 1.4, 0.6],
        [2.9, 0, 7.8, 3.4, 1.2, 1],
      ],
    },
    {
      name: '結界・虚空崩壊',
      line: '世界を、ひとつに……折りたたむ',
      time: 3.2,
      word: 'バキィィン',
      beats: [
        { t: 0.05, do: 'circle', r: 3, sec: 1.6 },
        { t: 0, do: 'aura', sec: 1.7 },
        { t: 0.55, do: 'realm', kind: 'void', sec: 2.2 },
        { t: 1.3, do: 'orb', sec: 0.9, r: 1.5 },
        { t: 2.3, do: 'end', r: 5, dmg: 106, last: true },
      ],
      pose: PALMS(2.3),
      cam: [
        [0, 2.6, 2.4, 1, 1.3, 0],
        [0.55, 2.4, 2, 1.1, 1.3, 0],
        [0.6, 0.4, 8, 1.4, 2.4, 0.4, 1],
        [1.9, 0.3, 5.6, 1.1, 1.6, 0.3],
        [1.95, 0.8, 5.4, 1.2, 1.4, 0.5, 1],
        [3.2, 0.1, 8.4, 3.4, 1.2, 1],
      ],
    },
  ],
};
/** 台本の合計威力。rain などは合計で書いてある */
export const totalDamage = (d: SpecialDef) => d.beats.reduce((s, b) => s + ('dmg' in b ? b.dmg : 0), 0);
/** 最後の一撃の時刻 */
export const lastHit = (d: SpecialDef) => Math.max(...d.beats.map((b) => ('last' in b && b.last ? b.t : 0)));
