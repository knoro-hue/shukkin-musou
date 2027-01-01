import type { StyleId } from './moves';

/** 技で相手に付ける弱体。n は相手の何手番ぶん続くか */
export const DEBUFFS = {
  atk: { name: '攻撃低下', chip: '攻↓', n: 3, k: 0.75 },
  def: { name: '防御低下', chip: '防↓', n: 3, k: 1.25 },
  slow: { name: '鈍足', chip: '速↓', n: 3, k: 1.5 },
  /** k は、与えた威力のうち、手番ごとに減らす割合 */
  bleed: { name: '出血', chip: '出血', n: 3, k: 0.12 },
  /** 大技を出せない。続けては掛からない */
  seal: { name: '大技封じ', chip: '封じ', n: 2, k: 0 },
  /** 会心率の上乗せ */
  mark: { name: '急所露出', chip: '急所', n: 3, k: 0.3 },
} as const;
export type DebuffId = keyof typeof DEBUFFS;
export const DEBUFF_IDS = Object.keys(DEBUFFS) as DebuffId[];
/** 大技封じが解けてから、次に掛かるまでの手番 */
export const SEAL_REST = 3;

/** 武器と技の見た目に合わせた弱体。並びは技の弱い順（moves.ts） */
export const WEAKEN: Record<StyleId, DebuffId[]> = {
  // 懐への連打、床ごと砕く鉄槌、顎への一撃、息を止める掌、鎖骨を折る
  fists: ['mark', 'def', 'slow', 'seal', 'atk'],
  // 切り刻む、風で押し返す、宙で鎧を裂く、背後から急所、動きを封じる陣
  rulers: ['bleed', 'atk', 'def', 'mark', 'seal'],
  // 返す刃、霞で狙いを鈍らせる、兜ごと割る、胴を払う、凍り付かせる
  harisen: ['bleed', 'atk', 'def', 'mark', 'seal'],
  // 一点に集める、弾幕で押さえる、足を撃つ、制圧、装甲を貫く
  stapler: ['mark', 'atk', 'slow', 'seal', 'def'],
  // 炎で溶かす、風に呑む、痺れさせる、凍らせる、光で射抜く、重力で縛る、装甲ごと焼く
  psy: ['def', 'atk', 'seal', 'slow', 'mark', 'slow', 'def'],
};
