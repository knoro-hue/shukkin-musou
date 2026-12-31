/**
 * 武器に付く特殊効果。福引で出るたび、打ち直すたびに、無作為に決まる。
 * 引いた数・倒した数・打ち直した数がたまるほど「鑑定」が上がり、数も等級も良いものが付きやすくなる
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
export type Grade = 0 | 1 | 2;
export const GRADES = ['', '上', '極'] as const;
interface FxDef {
  name: string;
  /** 武器の名前の前に付く言葉 */ title: string;
  /** 等級ごとの強さ */ v: [number, number, number];
  note: (v: number) => string;
  /** 戦い方が変わる特殊効果か、数字だけの強化か */ special?: boolean;
  /** いくつ重ねても、ここまで */ max?: number;
}
const p = (v: number) => `${Math.round(v * 100)}%`,
  plus = (what: string) => (v: number) => `${what}+${p(v)}`;
export const FX: Record<FxId, FxDef> = {
  atk: { name: '剛力', title: '剛力の', v: [0.06, 0.12, 0.25], note: plus('攻撃力') },
  crit: { name: '鋭刃', title: '鋭き', v: [0.03, 0.06, 0.12], note: plus('会心率') },
  burst: { name: '痛撃', title: '痛撃の', v: [0.15, 0.3, 0.6], note: plus('会心ダメージ') },
  speed: { name: '迅速', title: '迅速の', v: [0.04, 0.08, 0.15], note: plus('行動速度') },
  gauge: { name: '意欲', title: '意欲の', v: [0.15, 0.3, 0.6], note: plus('やる気のたまり') },
  elem: { name: '属性', title: '精霊の', v: [0.2, 0.4, 0.8], note: plus('属性の力') },
  vigor: { name: '頑健', title: '頑健の', v: [0.08, 0.16, 0.35], note: plus('最大HP') },
  ward: { name: '守護', title: '守護の', v: [0.06, 0.12, 0.22], note: (v) => `受けるダメージ−${p(v)}`, max: 0.5 },
  fury: {
    name: '闘気倍増',
    title: '闘神の',
    v: [0.5, 1, 2],
    note: (v) => `闘気のたまりが${1 + v}倍`,
    special: true,
  },
  leech: {
    name: '体力吸収',
    title: '吸命の',
    v: [0.03, 0.06, 0.1],
    note: (v) => `与えたダメージの${p(v)}を回復`,
    special: true,
    max: 0.3,
  },
  twin: {
    name: '二連撃',
    title: '双撃の',
    v: [0.4, 0.65, 1],
    note: (v) => `「攻撃」の手数が1回増える。増えた分は威力${p(v)}`,
    special: true,
    max: 1,
  },
  steal: {
    name: '体力強奪',
    title: '強奪の',
    v: [0.03, 0.06, 0.1],
    note: (v) => `当てるたび、相手の残り体力の${p(v)}を奪う（強敵には5分の1）`,
    special: true,
    max: 0.2,
  },
  exec: {
    name: '一撃必殺',
    title: '冥府の',
    v: [0.03, 0.06, 0.12],
    note: (v) => `${p(v)}で即撃破（エグゼクティブを除く）`,
    special: true,
    max: 0.3,
  },
  again: {
    name: '連続行動',
    title: '疾風の',
    v: [0.05, 0.1, 0.18],
    note: (v) => `${p(v)}で、もう一度動ける`,
    special: true,
    max: 0.4,
  },
  thorns: {
    name: '反射',
    title: '茨の',
    v: [0.3, 0.7, 1.5],
    note: (v) => `受けたダメージの${p(v)}を返す`,
    special: true,
  },
  revive: {
    name: '不死鳥',
    title: '不死鳥の',
    v: [0.3, 0.6, 1],
    note: (v) => `1戦に1度、体力${p(v)}で立ち上がる`,
    special: true,
    max: 1,
  },
  rage: {
    name: '逆境',
    title: '逆境の',
    v: [0.2, 0.4, 0.8],
    note: (v) => `体力が半分以下の間、威力+${p(v)}`,
    special: true,
  },
  weak: { name: '弱点看破', title: '看破の', v: [0.15, 0.3, 0.6], note: plus('弱点を突いたときの威力'), special: true },
  grand: { name: '奥義強化', title: '覇道の', v: [0.2, 0.4, 0.8], note: plus('奥義・最終奥義の威力'), special: true },
  wealth: { name: '金運', title: '黄金の', v: [0.2, 0.4, 1], note: plus('取得ゴールド'), special: true },
  sage: { name: '修練', title: '賢者の', v: [0.1, 0.2, 0.4], note: plus('技の威力'), special: true },
  hunt: { name: '採掘', title: '晶石の', v: [0.2, 0.4, 1], note: plus('取得カケラ'), special: true },
};
export const FX_IDS = Object.keys(FX) as FxId[];

/** 付き方。lv は鑑定のレベル */
export const FORGE = {
  /** 鑑定の最高と、レベルに要る点数 = need × レベル² */ max: 50,
  need: 4,
  /** 点数：福引1回、1人倒す、打ち直し1回 */ pull: 3,
  kill: 1,
  recast: 2,
  /** ★ごとの、付く数の下限と上限 */ slots: { 3: [0, 2], 4: [1, 3], 5: [2, 4] } as Record<3 | 4 | 5, [number, number]>,
  /** 下限を超えて1つ増える確率 */ more: (lv: number) => 0.3 + lv * 0.01,
  /** 戦い方の変わる特殊効果になる確率 */ special: (lv: number) => 0.4 + lv * 0.008,
  /** 「極」と「上」の確率 */ top: (lv: number, star: 3 | 4 | 5) => (0.03 + lv * 0.005) * (star === 5 ? 1.6 : 1),
  high: (lv: number) => 0.2 + lv * 0.007,
  /** 打ち直しの値段と、手放したときの値段 */ recastYen: { 3: 8_000, 4: 20_000, 5: 50_000 } as Record<
    3 | 4 | 5,
    number
  >,
  sellYen: { 3: 4_000, 4: 15_000, 5: 60_000 } as Record<3 | 4 | 5, number>,
  /** 系統ごとに持てる本数。あふれたら、弱い物から自動で手放す */ bag: 30,
};
