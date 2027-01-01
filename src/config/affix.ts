/**
 * 武器に付く能力。猫錬金（life/alchemy.ts）で無作為に決まる。
 * 枠の数は武器のレベルで、良いランクの出やすさは猫のレベルで上がる
 */
export type FxId =
  | 'atk'
  | 'crit'
  | 'burst'
  | 'speed'
  | 'gauge'
  | 'elem'
  | 'vigor'
  | 'ward'
  | 'fury'
  | 'leech'
  | 'twin'
  | 'steal'
  | 'exec'
  | 'again'
  | 'thorns'
  | 'revive'
  | 'rage'
  | 'weak'
  | 'grand'
  | 'wealth'
  | 'sage'
  | 'hunt';
/** 能力のランク */
export type Grade = 0 | 1 | 2 | 3;
export const GRADES = ['C', 'B', 'A', 'S'] as const;
interface FxDef {
  name: string;
  /** ランクごとの強さ */ v: [number, number, number, number];
  note: (v: number) => string;
  /** 戦い方が変わる能力か、数字だけの強化か */ special?: boolean;
  /** いくつ重ねても、ここまで */ max?: number;
}
const p = (v: number) => `${Math.round(v * 100)}%`,
  plus = (what: string) => (v: number) => `${what}+${p(v)}`;
export const FX: Record<FxId, FxDef> = {
  atk: { name: '覇気', v: [0.06, 0.12, 0.18, 0.25], note: plus('攻撃力') },
  crit: { name: '鋭刃', v: [0.03, 0.06, 0.09, 0.12], note: plus('会心率') },
  burst: { name: '痛撃', v: [0.15, 0.3, 0.45, 0.6], note: plus('会心ダメージ') },
  speed: { name: '迅速', v: [0.04, 0.08, 0.11, 0.15], note: plus('行動速度') },
  gauge: { name: '意欲', v: [0.08, 0.15, 0.22, 0.3], note: plus('リミット増加') },
  elem: { name: '属性', v: [0.2, 0.4, 0.6, 0.8], note: plus('属性の力') },
  vigor: { name: '頑健', v: [0.08, 0.16, 0.25, 0.35], note: plus('最大HP') },
  ward: { name: '守護', v: [0.06, 0.12, 0.17, 0.22], note: (v) => `受けるダメージ−${p(v)}`, max: 0.5 },
  fury: {
    name: 'リミット倍増',

    v: [0.5, 1, 1.5, 2],
    note: (v) => `リミットのたまりが${1 + v}倍`,
    special: true,
  },
  leech: {
    name: '体力吸収',

    v: [0.03, 0.06, 0.08, 0.1],
    note: (v) => `与えたダメージの${p(v)}を回復`,
    special: true,
    max: 0.3,
  },
  twin: {
    name: '二連撃',

    v: [0.4, 0.65, 0.8, 1],
    note: (v) => `「攻撃」の手数が1回増える。増えた分は威力${p(v)}`,
    special: true,
    max: 1,
  },
  steal: {
    name: '体力強奪',

    v: [0.03, 0.06, 0.08, 0.1],
    note: (v) => `当てるたび、相手の残り体力の${p(v)}を奪う（強敵には5分の1）`,
    special: true,
    max: 0.2,
  },
  exec: {
    name: '一撃必殺',

    v: [0.03, 0.06, 0.09, 0.12],
    note: (v) => `${p(v)}で即撃破（エグゼクティブを除く）`,
    special: true,
    max: 0.3,
  },
  again: {
    name: '連続行動',

    v: [0.05, 0.1, 0.14, 0.18],
    note: (v) => `${p(v)}で、もう一度動ける`,
    special: true,
    max: 0.4,
  },
  thorns: {
    name: '反射',

    v: [0.3, 0.7, 1.1, 1.5],
    note: (v) => `受けたダメージの${p(v)}を返す`,
    special: true,
  },
  revive: {
    name: '不死鳥',

    v: [0.3, 0.6, 0.8, 1],
    note: (v) => `1戦に1度、体力${p(v)}で立ち上がる`,
    special: true,
    max: 1,
  },
  rage: {
    name: '逆境',

    v: [0.2, 0.4, 0.6, 0.8],
    note: (v) => `体力が半分以下の間、威力+${p(v)}`,
    special: true,
  },
  weak: { name: '弱点看破', v: [0.15, 0.3, 0.45, 0.6], note: plus('弱点を突いたときの威力'), special: true },
  grand: { name: '最終奥義強化', v: [0.2, 0.4, 0.6, 0.8], note: plus('最終奥義の威力'), special: true },
  wealth: { name: '金運', v: [0.2, 0.4, 0.7, 1], note: plus('取得ゴールド'), special: true },
  sage: { name: '修練', v: [0.1, 0.2, 0.3, 0.4], note: plus('技の威力'), special: true },
  hunt: { name: '採掘', v: [0.2, 0.4, 0.7, 1], note: plus('取得カケラ'), special: true },
};
export const FX_IDS = Object.keys(FX) as FxId[];

/** 猫錬金。空いている枠と、固定していない能力を、まとめて付け直す */
export const ALCHEMY = {
  /** 1回の値段。武器の名前の段ごと。固定した数＋1を掛ける */ yen: [3_000, 6_000, 12_000, 20_000, 30_000],
  /** 戦い方の変わる能力になる確率 */ special: 0.5,
  /** S・A・Bになる確率。lv は猫のレベル（1〜20）。残りがC */
  s: (lv: number) => 0.02 + lv * 0.004,
  a: (lv: number) => 0.09 + lv * 0.008,
  b: (lv: number) => 0.28 + lv * 0.006,
};
