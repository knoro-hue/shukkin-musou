import type { CatRole } from '../player/cat';
import type { StyleId } from './moves';

/**
 * 必殺技の台本。武器ごとに2つあり、続けて同じ技は出ない。時刻は秒、高さと距離は m。
 * 技を足すときは、ここに1件書くだけでよい。
 */
export type RealmKind = 'clock' | 'stamp' | 'paper' | 'dusk' | 'storm';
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
      shape: 'spear' | 'needle' | 'card' | 'meteor' | 'bolt';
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
  | { t: number; do: 'press'; what: 'copier' | 'hanko' | 'weapon'; fall: number; size: number }
  /** 決めの爆発 */
  | { t: number; do: 'boom'; r: number; dmg: number; last?: boolean }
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
const rush = (from: number, n: number, gap: number, dmg: number): Beat[] =>
  Array.from({ length: n }, (_, i) => ({ t: from + i * gap, do: 'dash', dmg }));

export const SPECIALS: Record<StyleId, [SpecialDef, SpecialDef]> = {
  fists: [
    {
      name: '定時退社砲',
      line: 'おつかれさま……でしたァァ！！',
      time: 2.75,
      word: 'ズオォォ',
      beats: [
        { t: 0.05, do: 'circle', r: 2.6, sec: 1.4 },
        { t: 0.05, do: 'aura', sec: 1.1 },
        { t: 0.1, do: 'orb', sec: 1.0, r: 1.1 },
        { t: 1.15, do: 'beam', r: 1.35, sec: 1.15, n: 6, dmg: 72 },
        { t: 2.2, do: 'boom', r: 3, dmg: 34, last: true },
      ],
      pose: [
        [0, 'chargeRush', 0, 1],
        [1.1, 'grab', 0.1, 1.6],
      ],
      cam: [
        [0, 2.5, 2.6, 0.9, 1.0, 0],
        [1.05, 2.2, 1.9, 1.0, 1.05, 0],
        [1.1, 0.85, 6.4, 1.5, 1.4, 0.5, 1],
        [2.1, 0.6, 7.6, 2.4, 1.4, 0.5],
        [2.75, 0.15, 7.5, 3.6, 1.2, 0.5],
      ],
    },
    {
      name: '隕石出社',
      line: 'おはようございまァす！！',
      time: 2.5,
      word: 'ドッゴォン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.2, sec: 0.9 },
        { t: 0.0, do: 'aura', sec: 1.7 },
        { t: 0.8, do: 'orb', sec: 0.6, r: 1.6 },
        { t: 1.7, do: 'boom', r: 4, dmg: 106, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.35, 'lift', 0, 1],
        [1.4, 'fists.h4', 0.1, 0.8],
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
      name: 'ゲリラ豪雨',
      line: '天気予報、はずれました',
      time: 2.8,
      word: 'ザアァァ',
      beats: [
        { t: 0.05, do: 'circle', r: 3, sec: 1.2 },
        { t: 0, do: 'aura', sec: 0.9 },
        { t: 0.85, do: 'rain', shape: 'spear', n: 22, gap: 0.05, dmg: 66, size: 1 },
        { t: 2.3, do: 'boom', r: 3.6, dmg: 40, last: true },
      ],
      pose: [
        [0, 'chargeRush', 0, 1],
        [0.35, 'shout', 0, 1],
        [2.05, 'umbrella.h1', 0.05, 1.1],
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
      name: '一閃・直帰',
      line: 'お先に、失礼します',
      time: 2.35,
      word: 'スパァァン',
      beats: [
        { t: 0.05, do: 'circle', r: 2, sec: 0.9 },
        { t: 0, do: 'aura', sec: 0.8 },
        { t: 0.82, do: 'dash', dmg: 14 },
        { t: 1.42, do: 'cut', dmg: 46, r: 4.5, n: 5 },
        { t: 1.62, do: 'boom', r: 3.2, dmg: 46, last: true },
      ],
      pose: [
        [0, 'chargeRush', 0, 1],
        [0.78, 'umbrella.c', 0.2, 1],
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
      name: '千本採寸',
      line: '寸分の狂いも、許さない！',
      time: 2.4,
      word: 'ズババババ',
      beats: [
        { t: 0.05, do: 'circle', r: 2.4, sec: 0.9 },
        { t: 0, do: 'aura', sec: 0.5 },
        ...rush(0.5, 9, 0.105, 6),
        { t: 1.72, do: 'cut', dmg: 22, r: 4.2, n: 6 },
        { t: 1.86, do: 'boom', r: 3.2, dmg: 34, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.45, 'rulers.l5', 0.2, 1.2],
        [1.5, 'rulers.h4', 0.1, 0.7],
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
      name: '結界・無限納期',
      line: 'ここでは……今日が、終わらない',
      time: 3.1,
      word: 'バリバリバリ',
      beats: [
        { t: 0.05, do: 'circle', r: 3.4, sec: 1.3 },
        { t: 0, do: 'aura', sec: 0.7 },
        { t: 0.55, do: 'realm', kind: 'clock', sec: 2.1 },
        { t: 1.15, do: 'rain', shape: 'bolt', n: 14, gap: 0.075, dmg: 66, size: 1 },
        { t: 2.42, do: 'boom', r: 4, dmg: 40, last: true },
      ],
      pose: [
        [0, 'shout', 0, 1],
        [2.1, 'rulers.h1', 0.05, 0.9],
      ],
      fly: [
        [0.6, 0],
        [1.1, 2.6, 4],
        [2.1, 3, 3.6],
        [2.42, 0, 1.4],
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
      name: '台風一過ツッコミ',
      line: 'まとめて、出直してこォい！',
      time: 2.6,
      word: 'ゴオォォ',
      beats: [
        { t: 0.05, do: 'circle', r: 2.6, sec: 1 },
        { t: 0, do: 'aura', sec: 0.7 },
        { t: 0.6, do: 'twister', r: 3.4, sec: 1.5, n: 7, dmg: 63 },
        { t: 2.05, do: 'cut', dmg: 10, r: 4, n: 2 },
        { t: 2.1, do: 'boom', r: 3.4, dmg: 32, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.45, 'harisen.h3', 0.15, 0.5],
        [1.0, 'shout', 0, 1],
        [1.85, 'harisen.c', 0.05, 1.1],
      ],
      cam: [
        [0, 0.7, 3.2, 0.8, 1.2, 0],
        [0.6, 0.4, 7.6, 1.2, 2.6, 0.7],
        [1.8, -0.7, 8.2, 1.0, 2.8, 0.7],
        [2.05, -0.5, 6.4, 1.6, 1.4, 0.5],
        [2.6, 0, 7.6, 3.4, 1.2, 0.5],
      ],
    },
    {
      name: '天誅・特大ハリセン',
      line: 'なんでやねェェん！！！',
      time: 2.5,
      word: 'スパァァァン',
      beats: [
        { t: 0.05, do: 'circle', r: 3, sec: 1.4 },
        { t: 0, do: 'aura', sec: 1.2 },
        { t: 0.5, do: 'press', what: 'weapon', fall: 1.05, size: 5 },
        { t: 1.55, do: 'boom', r: 4.2, dmg: 106, last: true },
      ],
      pose: [
        [0, 'shout', 0, 1],
        [1.2, 'harisen.l3', 0.05, 0.85],
      ],
      cam: [
        [0, 2.7, 2.6, 0.9, 1.3, 0],
        [0.5, 2.5, 2.4, 0.7, 1.5, 0],
        [0.55, 1.0, 12.5, 1.2, 3.6, 0.3, 1],
        [1.5, 0.8, 11, 1.4, 2.4, 0.5],
        [2.5, 0.1, 7.8, 3.6, 1.2, 1],
      ],
    },
  ],
  hammer: [
    {
      name: '結界・最終決裁',
      line: '本件、すべて……承認だァ！！',
      time: 3.2,
      word: '承　認',
      beats: [
        { t: 0.05, do: 'circle', r: 3.4, sec: 1.3 },
        { t: 0, do: 'aura', sec: 0.7 },
        { t: 0.55, do: 'realm', kind: 'stamp', sec: 2.2 },
        { t: 0.95, do: 'press', what: 'hanko', fall: 1.35, size: 1 },
        { t: 2.3, do: 'boom', r: 5, dmg: 106, last: true },
      ],
      pose: [
        [0, 'shout', 0, 1],
        [1.7, 'hammer.h1', 0.02, 0.55],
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
      name: '床ぶち抜き',
      line: '下の階の人、ごめんなさい！',
      time: 2.7,
      word: 'ズドドドォン',
      beats: [
        { t: 0, do: 'aura', sec: 1.6 },
        { t: 0.05, do: 'circle', r: 2.4, sec: 0.8 },
        { t: 1.55, do: 'boom', r: 3, dmg: 50 },
        { t: 1.78, do: 'boom', r: 4, dmg: 26 },
        { t: 2.0, do: 'boom', r: 5.2, dmg: 30, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.35, 'lift', 0, 1],
        [1.25, 'hammer.h4', 0.08, 0.85],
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
      name: '全社一斉留め',
      line: '一枚残らず、とじる！',
      time: 2.7,
      word: 'ダダダダダ',
      beats: [
        { t: 0.05, do: 'circle', r: 2.4, sec: 1 },
        { t: 0, do: 'aura', sec: 0.6 },
        { t: 0.75, do: 'rain', shape: 'needle', n: 30, gap: 0.042, dmg: 72, size: 1, own: true },
        { t: 2.2, do: 'boom', r: 3.4, dmg: 34, last: true },
      ],
      pose: [
        [0, 'gun', 0, 1],
        [0.35, 'stapler.h4', 0.3, 0.05],
        [2.05, 'stapler.c', 0.2, 1],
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
      name: '全額清算キャノン',
      line: '領収書ごと、消し飛べェ！！',
      time: 2.9,
      word: 'ギュオォォ',
      beats: [
        { t: 0.05, do: 'circle', r: 3, sec: 1.5 },
        { t: 0, do: 'aura', sec: 1.2 },
        { t: 0.1, do: 'orb', sec: 1.15, r: 1.5 },
        { t: 1.3, do: 'beam', r: 2.1, sec: 1.15, n: 7, dmg: 77 },
        { t: 2.35, do: 'boom', r: 3.4, dmg: 30, last: true },
      ],
      pose: [
        [0, 'gun', 0, 1],
        [1.25, 'stapler.c', 0.3, 0.08],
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
      name: '名刺流星群',
      line: '名刺、切らしてません！！',
      time: 2.9,
      word: 'ドドドドォン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.8, sec: 1.1 },
        { t: 0, do: 'aura', sec: 0.9 },
        { t: 0.9, do: 'rain', shape: 'card', n: 16, gap: 0.075, dmg: 64, size: 1.5, own: true },
        { t: 2.35, do: 'boom', r: 4, dmg: 42, last: true },
      ],
      pose: [
        [0, 'chargeCard', 0, 1],
        [0.35, 'shout', 0, 1],
        [0.85, 'cards', 0, 0.9],
        [2.1, 'cards.c', 0.1, 1.1],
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
      name: '結界・名刺交換',
      line: '頂戴、いたします',
      time: 3.1,
      word: 'バサバサバサ',
      beats: [
        { t: 0.05, do: 'circle', r: 3.4, sec: 1.3 },
        { t: 0, do: 'aura', sec: 0.7 },
        { t: 0.55, do: 'realm', kind: 'paper', sec: 2.1 },
        { t: 1.0, do: 'rain', shape: 'card', n: 24, gap: 0.05, dmg: 72, size: 1 },
        { t: 2.45, do: 'boom', r: 4, dmg: 34, last: true },
      ],
      pose: [
        [0, 'card', 0, 0.6],
        [0.5, 'shout', 0, 1],
        [2.2, 'cards.h2', 0.1, 1],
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
  bulky: [
    {
      name: '複合機プレス',
      line: '両面！集約！ステープル！',
      time: 2.4,
      word: 'ドッゴォン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.6, sec: 1.2 },
        { t: 0, do: 'aura', sec: 0.9 },
        { t: 0.4, do: 'press', what: 'copier', fall: 1.05, size: 4.2 },
        { t: 1.45, do: 'boom', r: 4, dmg: 106, last: true },
      ],
      pose: [
        [0, 'lift', 0, 1],
        [1.1, 'heavy', 0.05, 0.85],
      ],
      cam: [
        [0, 2.6, 2.8, 0.8, 1.4, 0],
        [0.4, 2.4, 2.6, 0.7, 1.7, 0],
        [0.45, 0.6, 9.6, 1.0, 4.2, 0.7, 1],
        [1.4, 0.4, 9, 1.2, 2.2, 0.8],
        [2.4, 0, 7.8, 3.6, 1.2, 1],
      ],
    },
    {
      name: '備品大流星群',
      line: '経費で、落とす！！',
      time: 2.7,
      word: 'ドドドドォン',
      beats: [
        { t: 0.05, do: 'circle', r: 3, sec: 1.2 },
        { t: 0, do: 'aura', sec: 0.9 },
        { t: 0.7, do: 'rain', shape: 'meteor', n: 13, gap: 0.1, dmg: 65, size: 1.5 },
        { t: 2.15, do: 'boom', r: 4, dmg: 40, last: true },
      ],
      pose: [
        [0, 'shout', 0, 1],
        [1.9, 'heavy', 0.05, 1],
      ],
      cam: [
        [0, 2.5, 2.6, 0.9, 1.4, 0],
        [0.55, 2.3, 2.6, 0.8, 1.8, 0],
        [0.6, 0.4, 10.5, 2.2, 3.0, 0.6, 1],
        [2.1, -0.3, 9.6, 1.8, 2.4, 0.8],
        [2.7, 0, 7.8, 3.6, 1.2, 1],
      ],
    },
  ],
  bat: [
    {
      name: '場外・直帰便',
      line: 'かっ飛べェェ！！',
      time: 2.5,
      word: 'カキィィン',
      beats: [
        { t: 0.05, do: 'circle', r: 2.4, sec: 1.1 },
        { t: 0, do: 'aura', sec: 0.9 },
        { t: 0.1, do: 'orb', sec: 0.8, r: 1.2 },
        { t: 1.0, do: 'beam', r: 1.2, sec: 0.95, n: 5, dmg: 70 },
        { t: 1.95, do: 'boom', r: 3.4, dmg: 36, last: true },
      ],
      pose: [
        [0, 'charge', 0, 1],
        [0.75, 'bat.h1', 0.1, 0.95],
      ],
      cam: [
        [0, 1.0, 2.8, 0.9, 1.2, 0],
        [0.92, 0.8, 2.3, 1.0, 1.2, 0],
        [0.97, 2.4, 7.4, 1.2, 1.4, 0.5, 1],
        [1.9, 2.0, 8, 1.6, 1.4, 0.6],
        [2.5, 0.4, 8, 3.4, 1.2, 0.5],
      ],
    },
    {
      name: '電源全開・落雷',
      line: '再起動、してください！',
      time: 2.5,
      word: 'バリバリドォン',
      beats: [
        { t: 0.05, do: 'circle', r: 3, sec: 1.2 },
        { t: 0, do: 'aura', sec: 0.9 },
        { t: 0.7, do: 'rain', shape: 'bolt', n: 13, gap: 0.08, dmg: 65, size: 1 },
        { t: 1.95, do: 'boom', r: 3.8, dmg: 41, last: true },
      ],
      pose: [
        [0, 'shout', 0, 1],
        [1.7, 'bat.h1', 0.1, 1],
      ],
      cam: [
        [0, 2.5, 2.6, 0.9, 1.3, 0],
        [0.55, 2.3, 2.6, 0.8, 1.6, 0],
        [0.6, 0.5, 9.4, 1.6, 2.6, 0.6, 1],
        [1.9, -0.3, 8.6, 1.4, 2.2, 0.8],
        [2.5, 0, 7.6, 3.4, 1.2, 1],
      ],
    },
  ],
};
/** 台本の合計威力。rain などは合計で書いてある */
export const totalDamage = (d: SpecialDef) => d.beats.reduce((s, b) => s + ('dmg' in b ? b.dmg : 0), 0);
/** 最後の一撃の時刻 */
export const lastHit = (d: SpecialDef) => Math.max(...d.beats.map((b) => ('last' in b && b.last ? b.t : 0)));
