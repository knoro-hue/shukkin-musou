import type { StyleId } from './moves';

/** ターン制の戦いの数値。時間は全て秒 */
export const JUDGE = {
  /** 輪が重なる瞬間からのずれ */ perfect: 0.05,
  good: 0.115,
  /** かわすときは、少し広い */ dodge: { perfect: 0.075, good: 0.14 },
  /** 受け流しは、狭い代わりに反撃できる */ parry: { perfect: 0.07, good: 0.1 },
  /** これより早い押しは、まだその輪への押しとして数えない */ early: 0.34,
  /** 輪が縮み始めてから重なるまで */ lead: 0.8,
  /** 設定で動かせる補正の幅（ミリ秒） */ shift: 120,
};
/** 判定ごとの威力 */
export const GRADE = { perfect: 1.5, good: 1.2, miss: 0.85, none: 0.75 };
/** 判定ごとにたまる、やる気 */
export const ZEAL = { perfect: 4, good: 2.5, miss: 1, none: 1, dodge: 7, parry: 11, turn: 5, guard: 16, start: 25 };
export const GUARD = {
  /** 防御を選んだ手番から次の手番まで：受けるダメージと、判定の幅 */ taken: 0.5,
  wide: 1.35,
  /** 回復する割合 */ heal: 0.06,
  /** 敵の威力の倍率 */ might: 1.8,
  /** 惜しくかわした、かわし損ねた、受け流し損ねたときのダメージ */ brush: 0.3,
  graze: 0.7,
  chip: 0.25,
  foul: 1.15,
};
/** 体勢：満ちると1手番休み、その間のダメージが増える */
export const BREAK = { mob: 8, poise: 2.5, boss: 20, joker: 26, mul: 1.35, wait: 1.15 };
/** 炎は手番の始めに減り、氷は次の番が遅れる。どちらも続く手番の数 */
export const AILMENT = { burn: 2, chill: 2, slow: 1.45, root: 0.45 };
/** 相手が多いほど、1人あたりの番は減る */
export const CROWD = [1, 0.78, 0.66, 0.58, 0.52];
/** 次の番までの待ち。攻撃を1とする */
export const WEIGHT = { attack: 1, tech: 1.1, magic: 0.95, special: 1.25, guard: 0.7 };
/** 切り返しの威力 */
export const COUNTER = { dmg: 26, crush: 3 };
/** 武器ごとの、相手との間合い */
export const GAP: Record<StyleId, number> = {
  fists: 0.72,
  legs: 0.92,
  umbrella: 1.5,
  rulers: 1,
  harisen: 1.3,
  hammer: 1.2,
  stapler: 5.2,
  cards: 5,
  psy: 5.2,
};
/** 走り込み、元の位置へ戻る時間 */
export const STEP = { dash: { base: 0.2, perM: 0.05, max: 0.62 }, back: 0.5, foe: 0.32, think: 0.28 };
/** 主人公の立ち位置 */
export const HOME = { x: 0, z: 3.4 };
