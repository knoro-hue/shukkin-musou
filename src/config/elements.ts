import type { BossId } from './bosses';
import type { EnemyId } from './enemies';
import { ELEMENTS, HOLY, REAL, STONE, type Element } from './look';
import type { StyleId } from './moves';

/** 属性。武器ごとに決まり、魔導書だけが術ごとに使い分ける */
export type ElementId = 'fire' | 'water' | 'bolt' | 'wind' | 'earth' | 'light';
export interface ElementDef extends Element {
  /** ボタンに出す1文字 */ mark: string;
  name: string;
  note: string;
}
export const ELEMENT: Record<ElementId, ElementDef> = {
  fire: { ...ELEMENTS.fists, mark: '炎', name: 'ファイア', note: '当てた相手が燃え、2手番のあいだ体力が減る' },
  water: { ...ELEMENTS.harisen, mark: '氷', name: 'ブリザード', note: '当てた相手の番が、2手番のあいだ遅くなる' },
  bolt: { ...ELEMENTS.stapler, mark: '雷', name: 'サンダー', note: '技が当たると、近くのもう1人にも電気が走る' },
  wind: { ...ELEMENTS.rulers, mark: '風', name: 'エアロ', note: '遠くへ吹き飛ばし、やる気が3割多くたまる' },
  earth: { ...STONE, mark: '地', name: 'ストーン', note: '威力が1割上がり、相手の体勢を崩しやすい' },
  light: { ...HOLY, mark: '光', name: 'ホーリー', note: '当てるたびに体力が少し戻る' },
};
export const ELEMENT_IDS = Object.keys(ELEMENT) as ElementId[];

/** 属性の強さ */
export const INFUSE = {
  /** 弱点を突いたときの威力 */ weak: 1.35,
  /** 燃えて減る合計の、当てた威力に対する割合 */ burn: 0.3,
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
  nagashima: 'fire',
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

/** その武器の属性 */
export const elementOf = (style: StyleId): ElementId => ELEMENTS[style].kind;
/** 技に乗せる属性。id は術が決める属性、dark は魔導書の紫のまま見せる術（黒い炎・重力・次元の穴） */
export const imbued = (style: StyleId, id?: ElementId, dark = !id): ElementDef => {
  const d = ELEMENT[id ?? elementOf(style)];
  return style === 'psy' && dark ? { ...d, a: ELEMENTS.psy.a, b: ELEMENTS.psy.b } : { ...d, ...REAL[d.kind] };
};
