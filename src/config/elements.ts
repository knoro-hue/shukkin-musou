import type { BossId } from './bosses';
import type { EnemyId } from './enemies';
import { ELEMENTS, type Element } from './look';
import type { StyleId } from './moves';

/** 武器と別に選べる属性 */
export type ElementId = 'fire' | 'water' | 'bolt' | 'wind' | 'earth' | 'light';
export interface ElementDef extends Element {
  /** ボタンに出す1文字 */ mark: string;
  name: string;
  note: string;
}
export const ELEMENT: Record<ElementId, ElementDef> = {
  fire: { ...ELEMENTS.fists, mark: '炎', name: 'ファイア', note: '当てた相手が3秒燃え、体力が減り続ける' },
  water: { ...ELEMENTS.umbrella, mark: '氷', name: 'ブリザード', note: '当てた相手の動きが3秒にぶる' },
  bolt: { ...ELEMENTS.rulers, mark: '雷', name: 'サンダー', note: '近くのもう1人にも電気が走る' },
  wind: { ...ELEMENTS.harisen, mark: '風', name: 'エアロ', note: '遠くへ吹き飛ばし、やる気が3割多くたまる' },
  earth: { ...ELEMENTS.hammer, mark: '地', name: 'ストーン', note: '威力が1割上がり、相手がよろけやすい' },
  light: { ...ELEMENTS.cards, mark: '光', name: 'ホーリー', note: '当てるたびに体力が少し戻る' },
};
export const ELEMENT_IDS = Object.keys(ELEMENT) as ElementId[];

/** 属性の強さ */
export const INFUSE = {
  /** 弱点を突いたときの威力 */ weak: 1.35,
  /** 燃える秒数と、当てた威力に対する合計の割合 */ burnSec: 3,
  burn: 0.3,
  /** にぶる秒数と、そのときの速さ */ chillSec: 3,
  chill: 0.6,
  /** 電気が走る距離と、当てた威力に対する割合 */ chainR: 4.5,
  chain: 0.35,
  knock: 1.6,
  gauge: 1.3,
  power: 1.1,
  stagger: 1.4,
  /** 戻る体力の割合と、1発あたりの上限 */ drain: 0.05,
  drainMax: 3,
};

/** 敵の弱点。who は強敵の id（rivals.ts）で、あればそちらを優先する */
export const WEAK_BOSS: Record<BossId, ElementId> = { M: 'wind', C: 'bolt', G: 'water', H: 'fire' };
export const WEAK_RIVAL: Record<string, ElementId> = {
  president: 'light',
  kawabe: 'earth',
  noguchi: 'bolt',
  morishita: 'water',
};
export const WEAK: Record<EnemyId, ElementId> = {
  tout: 'water',
  phone: 'bolt',
  ghost: 'light',
  ghostPaper: 'fire',
  walker: 'wind',
  jerk: 'water',
  tourist: 'fire',
  pack: 'bolt',
  mate: 'wind',
  maid: 'earth',
  chief: 'earth',
  collector: 'fire',
  thug: 'bolt',
  joker: 'light',
};

/** その武器をはじめに選んだときの属性。属性を選べなかった頃の保存にも使う */
export const elementOf = (style: StyleId): ElementId => {
  const kind = ELEMENTS[style].kind;
  return kind === 'plasma' ? 'bolt' : kind;
};
export const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
