/** 魔晶石。武器の穴にはめると、体の能力が上がる */
export type OrbId =
  | 'power'
  | 'keen'
  | 'life'
  | 'zeal'
  | 'haste'
  | 'guard'
  // --- ここから下は、闇商人だけが売る「禁断」の石 ---
  | 'ruin'
  | 'tyrant'
  | 'ogre'
  | 'reaper'
  | 'truth'
  | 'heaven'
  | 'aurora'
  | 'phoenix'
  | 'ocean'
  | 'fount'
  | 'fang'
  | 'adamant'
  | 'mirror'
  | 'sun'
  | 'nought'
  | 'epoch'
  | 'gemini'
  | 'midas'
  | 'sage';
type Three<T> = [T, T, T];

/** 石の効き目の種類。はめた石のぶんを足し合わせて使う */
export type TraitId =
  | 'power'
  | 'exec'
  | 'keen'
  | 'burst'
  | 'life'
  | 'regen'
  | 'leech'
  | 'revive'
  | 'guard'
  | 'thorns'
  | 'zeal'
  | 'start'
  | 'haste'
  | 'swift'
  | 'again'
  | 'money'
  | 'exp';
export type Traits = Record<TraitId, number>;
/** 名前と、数の見せ方。% は割合、数字はそのまま。cut は減らす効き目 */
export const TRAITS: Record<TraitId, { name: string; unit: '%' | '' | '回'; cut?: boolean }> = {
  power: { name: '攻撃力', unit: '%' },
  exec: { name: '即撃破', unit: '%' },
  keen: { name: '会心率', unit: '%' },
  burst: { name: '会心ダメージ', unit: '%' },
  life: { name: '最大体力', unit: '' },
  regen: { name: '手番ごとに回復', unit: '%' },
  leech: { name: '与ダメージ吸収', unit: '%' },
  revive: { name: '全回復で復活', unit: '回' },
  guard: { name: '受けるダメージ', unit: '%', cut: true },
  thorns: { name: 'ダメージ反射', unit: '%' },
  zeal: { name: 'やる気のたまり', unit: '%' },
  start: { name: '開戦時のやる気', unit: '' },
  haste: { name: '技の消費', unit: '%', cut: true },
  swift: { name: '行動速度', unit: '%' },
  again: { name: '連続行動', unit: '%' },
  money: { name: 'もらえるお金', unit: '%' },
  exp: { name: '経験値', unit: '%' },
};
export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];
export const NO_TRAITS = Object.fromEntries(TRAIT_IDS.map((k) => [k, 0])) as Traits;
/** 足し合わせても、ここまでしか効かない */
export const TRAIT_MAX: Partial<Traits> = { guard: 0.95, haste: 1, again: 0.8, exec: 0.95, revive: 3 };

/** 一覧の分類 */
export type OrbKind = 'atk' | 'crit' | 'hp' | 'def' | 'act' | 'etc';
export const ORB_KINDS: Record<OrbKind, string> = {
  atk: '攻撃',
  crit: '会心',
  hp: '体力',
  def: '守り',
  act: '行動',
  etc: '特殊',
};

export interface OrbDef {
  /** 一覧に出す短い名前。後ろに「の魔晶石」が付く */ name: string;
  kind: OrbKind;
  note: string;
  /** 店の値段 */ price: number;
  /** 闇商人だけが売る。拾うことも、福引で当たることもない */ dark?: boolean;
  /** レベルごとの効き目 */ fx: Partial<Record<TraitId, Three<number>>>;
}

const dark = true;
export const ORBS: Record<OrbId, OrbDef> = {
  power: { name: '剛力', kind: 'atk', note: '攻撃力が上がる', price: 20_000, fx: { power: [0.15, 0.25, 0.4] } },
  keen: { name: '鷹の目', kind: 'crit', note: '会心率が上がる', price: 20_000, fx: { keen: [0.1, 0.18, 0.3] } },
  life: { name: '生命', kind: 'hp', note: '最大体力が増える', price: 18_000, fx: { life: [30, 60, 100] } },
  zeal: { name: '闘志', kind: 'act', note: 'やる気がよくたまる', price: 18_000, fx: { zeal: [0.25, 0.45, 0.7] } },
  haste: { name: '刻', kind: 'act', note: '技で使うやる気が減る', price: 22_000, fx: { haste: [0.12, 0.18, 0.25] } },
  guard: { name: '守護', kind: 'def', note: '受けるダメージが減る', price: 22_000, fx: { guard: [0.1, 0.15, 0.22] } },

  ruin: {
    name: '終焉',
    kind: 'etc',
    note: '全てを終わらせる石。値段も終わっている',
    price: 100_000_000,
    dark,
    fx: {
      power: [5, 7.5, 10],
      keen: [1, 1, 1],
      burst: [2, 3, 4],
      guard: [0.5, 0.6, 0.7],
      swift: [0.5, 0.75, 1],
    },
  },
  tyrant: {
    name: '覇王',
    kind: 'atk',
    note: 'ただひたすらに、強い',
    price: 12_000_000,
    dark,
    fx: { power: [3, 4, 5] },
  },
  ogre: {
    name: '鬼神',
    kind: 'atk',
    note: '守りを捨てて、鬼になる',
    price: 3_800_000,
    dark,
    fx: { power: [2, 2.5, 3], guard: [-0.5, -0.4, -0.3] },
  },
  reaper: {
    name: '滅殺',
    kind: 'atk',
    note: '当てた相手を一撃で沈める。強敵には効かない',
    price: 9_800_000,
    dark,
    fx: { exec: [0.25, 0.4, 0.6] },
  },
  truth: {
    name: '心眼',
    kind: 'crit',
    note: '全ての攻撃が、必ず会心になる',
    price: 8_000_000,
    dark,
    fx: { keen: [1, 1, 1], burst: [0, 0.5, 1] },
  },
  heaven: {
    name: '天眼',
    kind: 'crit',
    note: '会心の数も、重さも上がる',
    price: 6_500_000,
    dark,
    fx: { keen: [0.5, 0.6, 0.75], burst: [1, 1.25, 1.5] },
  },
  aurora: {
    name: '極光',
    kind: 'crit',
    note: '会心の一撃が、別物の重さになる',
    price: 10_000_000,
    dark,
    fx: { burst: [3, 4, 5] },
  },
  phoenix: {
    name: '不死鳥',
    kind: 'hp',
    note: '倒れても、体力満タンで起き上がる。1戦ごと',
    price: 15_000_000,
    dark,
    fx: { revive: [1, 2, 3] },
  },
  ocean: {
    name: '大海',
    kind: 'hp',
    note: '底の見えない体力',
    price: 7_500_000,
    dark,
    fx: { life: [500, 750, 1_000] },
  },
  fount: {
    name: '霊泉',
    kind: 'hp',
    note: '自分の番が来るたびに、体力が湧く',
    price: 6_800_000,
    dark,
    fx: { regen: [0.15, 0.2, 0.3] },
  },
  fang: {
    name: '吸命',
    kind: 'hp',
    note: '与えたダメージの分だけ、体力が戻る',
    price: 8_800_000,
    dark,
    fx: { leech: [0.1, 0.15, 0.25] },
  },
  adamant: {
    name: '金剛',
    kind: 'def',
    note: 'ほとんど何も効かなくなる',
    price: 14_000_000,
    dark,
    fx: { guard: [0.8, 0.85, 0.9] },
  },
  mirror: {
    name: '鏡面',
    kind: 'def',
    note: '受けた痛みを、何倍にもして返す',
    price: 5_500_000,
    dark,
    fx: { thorns: [3, 5, 8] },
  },
  sun: {
    name: '烈日',
    kind: 'act',
    note: '戦いの始めから、やる気が満ち、闘気もたまる',
    price: 7_200_000,
    dark,
    fx: { start: [100, 150, 200], zeal: [2, 2.5, 3] },
  },
  nought: {
    name: '無我',
    kind: 'act',
    note: '技のやる気が、ほぼ要らなくなる',
    price: 18_000_000,
    dark,
    fx: { haste: [0.8, 0.9, 1] },
  },
  epoch: {
    name: '時の王',
    kind: 'act',
    note: '自分だけ、番が何度も回ってくる',
    price: 16_000_000,
    dark,
    fx: { swift: [1, 1.5, 2] },
  },
  gemini: {
    name: '双星',
    kind: 'act',
    note: '動いた後、続けてもう一度動ける',
    price: 13_000_000,
    dark,
    fx: { again: [0.35, 0.45, 0.6] },
  },
  midas: {
    name: '黄金',
    kind: 'etc',
    note: '喧嘩でもらえるお金が跳ね上がる',
    price: 3_000_000,
    dark,
    fx: { money: [4, 6, 9] },
  },
  sage: {
    name: '叡智',
    kind: 'etc',
    note: 'もらえる経験値が跳ね上がる',
    price: 4_500_000,
    dark,
    fx: { exp: [3, 5, 8] },
  },
};
export const ORB_IDS = Object.keys(ORBS) as OrbId[];
/** 拾える石。禁断の石は入らない */
export const FOUND_IDS = ORB_IDS.filter((id) => !ORBS[id].dark);
export const orbName = (id: OrbId) => `${ORBS[id].name}の魔晶石`;

/** 魔法と支援の石があった頃の保存を開いたとき、代わりに返すお金 */
export const RETIRED: Record<string, number> = {
  fire: 14_000,
  ice: 14_000,
  bolt: 16_000,
  wind: 16_000,
  earth: 22_000,
  light: 28_000,
  cure: 24_000,
  all: 30_000,
  twin: 36_000,
  drain: 26_000,
  swift: 26_000,
};

export const SOCKET = {
  /** 穴が増えるランク */ at: [1, 1, 6, 12, 18, 25],
  /** 次のレベルに要る経験（累計） */ xp: [0, 25, 90],
  /** 倒した相手でもらえる経験：ふつうの相手、強敵 */ mob: 1,
  boss: 12,
  /** 強敵が石を落とす確率 */ drop: 0.35,
  /** 同じ石を持てる数と、全部で持てる数 */ same: 4,
  max: 100,
  /** 吸い取れる体力の、1撃あたりの上限（最大体力に対する割合） */ leech: 0.5,
};
