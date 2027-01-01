import type { ElementId } from './elements';
import type { StyleId } from './moves';

/**
 * 技に付く効果。self は自分に掛かる強化、それ以外は当てた相手に掛かる弱体。
 * n は続く手番（掛かった側の手番で数える）、k は強さ
 */
interface EffectDef {
  name: string;
  /** 名札に出す短い名前 */ chip: string;
  n: number;
  k: number;
  self?: true;
  /** 長押しで出す説明 */ note: string;
}
export const EFFECTS = {
  crush: { name: '体勢崩し', chip: '崩れ', n: 3, k: 1.6, note: '3手番、体勢が1.6倍崩れやすくなる' },
  def: { name: '防御低下', chip: '防↓', n: 3, k: 1.25, note: '3手番、受けるダメージが25%増える' },
  atk: { name: '攻撃低下', chip: '攻↓', n: 3, k: 0.75, note: '3手番、与えてくるダメージが25%減る' },
  tech: { name: '大技弱体', chip: '技↓', n: 3, k: 0.55, note: '3手番、大技の威力が45%減る' },
  bleed: { name: '出血', chip: '出血', n: 3, k: 0.12, note: '3手番、手番のたびに、与えた威力の12%の体力が減る' },
  mark: { name: '急所露出', chip: '急所', n: 3, k: 0.3, note: '3手番、こちらの会心率が30%上がる' },
  blind: { name: '命中低下', chip: '命中↓', n: 3, k: 0.35, note: '3手番、攻撃を35%の確率で外す' },
  slow: { name: '鈍足', chip: '速↓', n: 3, k: 1.7, note: '3手番、次の番が来るのが大きく遅れる' },
  curse: { name: '呪い', chip: '呪い', n: 3, k: 0.06, note: '3手番、攻撃してくるたびに、最大HPの6%を失う（強敵は2%）' },
  late: { name: '出遅れ', chip: '出遅れ', n: 1, k: 2.6, note: '次の番だけ、来るのがとても遅くなる' },
  seal: { name: '大技封じ', chip: '封じ', n: 2, k: 0, note: '2手番、大技を出せない。続けては掛からない' },
  fire: { name: '火耐性低下', chip: '火耐↓', n: 4, k: 1.4, note: '4手番、火属性で受けるダメージが40%増える' },
  water: { name: '氷耐性低下', chip: '氷耐↓', n: 4, k: 1.4, note: '4手番、氷属性で受けるダメージが40%増える' },
  bolt: { name: '雷耐性低下', chip: '雷耐↓', n: 4, k: 1.4, note: '4手番、雷属性で受けるダメージが40%増える' },
  wind: { name: '風耐性低下', chip: '風耐↓', n: 4, k: 1.4, note: '4手番、風属性で受けるダメージが40%増える' },
  light: { name: '光耐性低下', chip: '光耐↓', n: 4, k: 1.4, note: '4手番、光属性で受けるダメージが40%増える' },
  dark: { name: '闇耐性低下', chip: '闇耐↓', n: 4, k: 1.4, note: '4手番、闇属性で受けるダメージが40%増える' },
  might: { name: '攻撃上昇', chip: '攻↑', n: 3, k: 1.3, self: true, note: '自分：3手番、与えるダメージが30%増える' },
  ward: { name: '防御上昇', chip: '防↑', n: 3, k: 0.7, self: true, note: '自分：3手番、受けるダメージが30%減る' },
  keen: { name: '会心上昇', chip: '会心↑', n: 3, k: 0.3, self: true, note: '自分：3手番、会心率が30%上がる' },
  haste: { name: '加速', chip: '速↑', n: 3, k: 1.4, self: true, note: '自分：3手番、次の番が早く来る' },
  evade: { name: '回避上昇', chip: '回避↑', n: 3, k: 0.35, self: true, note: '自分：3手番、攻撃を35%の確率でかわす' },
  drain: {
    name: '吸収',
    chip: '吸収',
    n: 3,
    k: 0.15,
    self: true,
    note: '自分：3手番、与えたダメージの15%だけ回復する（1回に最大HPの20%まで）',
  },
  reload: {
    name: '再装填',
    chip: '装填',
    n: 3,
    k: 1,
    self: true,
    note: '自分：3手番、全部の技の待ちが、手番ごとに1ターン余分に縮む',
  },
  focus: { name: '集中', chip: '集中', n: 9, k: 1.6, self: true, note: '自分：次に出す技の威力が60%上がる' },
} as const satisfies Record<string, EffectDef>;
export type EffectId = keyof typeof EFFECTS;
export const EFFECT_IDS = Object.keys(EFFECTS) as EffectId[];
export const effect = (id: EffectId): EffectDef => EFFECTS[id];
/** 1回の吸収で戻る体力の上限（最大体力に対する割合） */
export const DRAIN_MAX = 0.2;
/** 大技封じが解けてから、次に掛かるまでの手番 */
export const SEAL_REST = 3;

/** 掛かっている効果の、残りの手番 */
export type Worn = Partial<Record<EffectId, number>>;
/** 名札に出す文字。空なら何も掛かっていない */
export const chips = (q: Worn) =>
  EFFECT_IDS.filter((id) => q[id])
    .map((id) => `${EFFECTS[id].chip}${id === 'focus' ? '' : q[id]}`)
    .join(' ');
/** 手番が終わった。残りを1つずつ減らす */
export function wane(q: Worn) {
  for (const id of EFFECT_IDS) if (q[id] && !--q[id]!) delete q[id];
}
/** その属性への耐性が下がっているときの倍率 */
export const frail = (q: Worn, id: ElementId) => (q[id] ? EFFECTS[id].k : 1);

/** 武器と技の見た目に合わせた効果。並びは技の弱い順（moves.ts）。同じ効果は2つと無い */
export const TECH_EFFECTS: Record<StyleId, EffectId[]> = {
  // 懐への連打で重心を崩す、床ごと鎧を砕く、蒼天へ吠えて高ぶる、息を止める掌、鎖骨を折る
  fists: ['crush', 'def', 'might', 'tech', 'atk'],
  // 切り刻む、風の輪が守りをはがす、夜叉の目になる、背後から急所を開く、陣を駆けて速くなる
  rulers: ['bleed', 'wind', 'keen', 'mark', 'haste'],
  // 返しの構え、霞に紛れる、兜を割られて目がくらむ、刃が命を吸う、凍り付く
  harisen: ['ward', 'evade', 'blind', 'drain', 'slow'],
  // 呪いの弾、撃ちながら込め直す、落下の痺れで出遅れる、弾幕で押さえ込む、息を止めて狙いを澄ます
  stapler: ['curse', 'reload', 'late', 'seal', 'focus'],
  // 魔導書は、当てた属性への守りを弱める。続けて同じ属性の武器で攻めると大きい
  psy: ['fire', 'bolt', 'water', 'light', 'dark'],
};
