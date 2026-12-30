import type { Price, ShardId } from './arms';

/**
 * 結晶盤。5本の道に結晶が螺旋に並び、お金とカケラで手前から順に灯していく。灯した分だけ体の能力が上がる。
 * 1本の道は5つの環からなり、上の環は主人公のレベルで開く。環ごとに、道から外れた枝の結晶が1つある
 */
export type TraitId =
  | 'str'
  | 'power'
  | 'ruin'
  | 'dex'
  | 'keen'
  | 'burst'
  | 'vit'
  | 'life'
  | 'guard'
  | 'int'
  | 'zeal'
  | 'fury'
  | 'haste'
  | 'calm'
  | 'luck'
  | 'exp'
  | 'shard'
  | 'money';
export type Traits = Record<TraitId, number>;
/** 名前と、数の見せ方。% は割合、数字はそのまま。cut は減らす効き目 */
export const TRAITS: Record<TraitId, { name: string; unit: '%' | ''; cut?: boolean }> = {
  str: { name: '腕力', unit: '' },
  power: { name: '攻撃力', unit: '%' },
  ruin: { name: 'ダメージ倍率', unit: '%' },
  dex: { name: '器用さ', unit: '' },
  keen: { name: '会心率', unit: '%' },
  burst: { name: '会心ダメージ', unit: '%' },
  vit: { name: '体力', unit: '' },
  life: { name: '最大HP', unit: '' },
  guard: { name: '受けるダメージ', unit: '%', cut: true },
  int: { name: '知力', unit: '' },
  zeal: { name: 'やる気のたまり', unit: '%' },
  fury: { name: '闘気のたまり', unit: '%' },
  haste: { name: 'やる気の消費', unit: '%', cut: true },
  calm: { name: '闘気の消費', unit: '%', cut: true },
  luck: { name: '運', unit: '' },
  exp: { name: '取得経験値', unit: '%' },
  shard: { name: '取得カケラ', unit: '%' },
  money: { name: '取得ゴールド', unit: '%' },
};
export const TRAIT_IDS = Object.keys(TRAITS) as TraitId[];
export const NO_TRAITS = Object.fromEntries(TRAIT_IDS.map((k) => [k, 0])) as Traits;
/** 足し合わせても、ここまでしか効かない */
export const TRAIT_MAX: Partial<Traits> = { guard: 0.6, haste: 0.6, calm: 0.4 };
/** 腕力・器用さ・体力・知力・運の、1あたりの効き目 */
export const POINT = {
  str: { power: 0.008 },
  /** 番の早さと、かわす・受け流す確率 */ dex: { nimble: 0.003 },
  /** 最大HPの割合と、手番ごとに戻る割合 */ vit: { hp: 0.004, regen: 0.0005 },
  /** 属性の力、やる気の上限、やる気と闘気の節約、闘気のたまりやすさ */
  int: { elem: 0.006, cap: 0.5, haste: 0.002, calm: 0.0015, fury: 0.003 },
  /** 珍しい敵の現れやすさ */ luck: { rare: 0.01 },
};

export type PathId = 'str' | 'dex' | 'vit' | 'int' | 'luck';
type Gift = [TraitId, number];
interface PathDef {
  /** 札の1文字と、名前 */ mark: string;
  name: string;
  /** 始めの能力値が、何に効くか */ note: string;
  /** 結晶の光の色 */ color: string;
  /** 主に使うカケラ */ shard: ShardId;
  /**
   * 環ごとに上がる量の合計。1つ灯すたびに、この道の能力が全部いっしょに上がる。
   * 合計を6つに割り、道の結晶4つに1つずつ、最後の大きな結晶に2つ配る
   */
  gain: Partial<Record<TraitId, number[]>>;
  /** 環ごとの枝。[名前, 特に大きく伸びる能力]。ほかの能力も、ふつうの結晶と同じだけ上がる */ side: [string, Gift][];
}
export const PATHS: Record<PathId, PathDef> = {
  str: {
    mark: '剛',
    name: '剛力の道',
    note: '腕力・攻撃力・ダメージ倍率が上がる',
    color: '#ff7a5c',
    shard: 'guts',
    gain: {
      str: [6, 12, 18, 24, 42],
      power: [0.06, 0.09, 0.15, 0.21, 0.36],
      ruin: [0.012, 0.018, 0.03, 0.042, 0.06],
    },
    side: [
      ['火種', ['power', 0.04]],
      ['砕き', ['ruin', 0.04]],
      ['剛腕', ['str', 16]],
      ['鬼神', ['power', 0.24]],
      ['滅殺', ['ruin', 0.12]],
    ],
  },
  dex: {
    mark: '技',
    name: '心眼の道',
    note: '器用さ・会心率・会心ダメージが上がる',
    color: '#ffd45c',
    shard: 'cost',
    gain: {
      dex: [6, 12, 18, 24, 42],
      keen: [0.03, 0.042, 0.06, 0.09, 0.132],
      burst: [0.06, 0.09, 0.12, 0.18, 0.24],
    },
    side: [
      ['鷹の目', ['keen', 0.015]],
      ['急所', ['burst', 0.15]],
      ['早業', ['dex', 12]],
      ['天眼', ['burst', 0.5]],
      ['心眼', ['keen', 0.1]],
    ],
  },
  vit: {
    mark: '体',
    name: '生命の道',
    note: '体力・最大HPが上がり、受けるダメージが減る',
    color: '#6fe39a',
    shard: 'post',
    gain: {
      vit: [6, 12, 18, 30, 48],
      life: [42, 84, 138, 252, 450],
      guard: [0.018, 0.024, 0.03, 0.048, 0.072],
    },
    side: [
      ['呼吸', ['vit', 4]],
      ['身構え', ['guard', 0.02]],
      ['鉄壁', ['guard', 0.04]],
      ['大樹', ['life', 200]],
      ['金剛', ['guard', 0.08]],
    ],
  },
  int: {
    mark: '智',
    name: '闘志の道',
    note: '知力・やる気・闘気が上がり、使う量が減る',
    color: '#c79bff',
    shard: 'meet',
    gain: {
      int: [6, 12, 18, 24, 36],
      zeal: [0.12, 0.18, 0.21, 0.3, 0.39],
      fury: [0.06, 0.09, 0.12, 0.18, 0.24],
      haste: [0.03, 0.036, 0.048, 0.066, 0.084],
      calm: [0.024, 0.036, 0.042, 0.06, 0.078],
    },
    side: [
      ['着火', ['zeal', 0.08]],
      ['無駄なし', ['haste', 0.04]],
      ['賢者', ['int', 20]],
      ['烈日', ['fury', 0.24]],
      ['明鏡', ['calm', 0.08]],
    ],
  },
  luck: {
    mark: '運',
    name: '黄金の道',
    note: '運・経験値・カケラ・ゴールドが上がる',
    color: '#66ecec',
    shard: 'post',
    gain: {
      luck: [12, 18, 30, 48, 72],
      exp: [0.06, 0.09, 0.12, 0.18, 0.24],
      shard: [0.06, 0.09, 0.12, 0.18, 0.24],
      money: [0.06, 0.09, 0.12, 0.18, 0.24],
    },
    side: [
      ['学び', ['exp', 0.08]],
      ['商い', ['money', 0.12]],
      ['目利き', ['shard', 0.2]],
      ['強運', ['luck', 30]],
      ['黄金', ['money', 0.5]],
    ],
  },
};
export const PATH_IDS = Object.keys(PATHS) as PathId[];
export const RINGS = 5;
/** 環が開く、主人公のレベル */
export const RING_LV = [1, 6, 14, 26, 40];
/** 始めから灯っている数 */
export const START: Partial<Record<PathId, number>> = { str: 3, vit: 3 };

export interface Node {
  /** 道の番号。枝は、つながる結晶の番号に s が付く */ id: string;
  /** つながる元の、道の番号（道の結晶では自分の番号） */ at: number;
  ring: number;
  /** 大きな結晶か、枝の結晶か */ big: boolean;
  side: boolean;
  name: string;
  /** 灯すと上がる能力の全部 */ gifts: Partial<Traits>;
  price: Price;
}
const MONEY = [1_500, 5_000, 16_000, 48_000, 140_000],
  SHARD = [2, 5, 10, 18, 30];
function priceOf(p: PathDef, ring: number, step: number, heavy: number): Price {
  const n = Math.round(SHARD[ring] * heavy),
    out: Price = { money: Math.round((MONEY[ring] * heavy * (1 + step * 0.08)) / 500) * 500 };
  // 始めの環は、街の誰からでも出る霊銀だけで進める
  if (!ring || p.shard === 'post') out.post = n + (ring ? Math.round(n * 0.4) : 0);
  else {
    out.post = Math.round(n * 0.5);
    out[p.shard] = n;
  }
  if (ring >= 3 && heavy > 1) out.top = ring === 3 ? 2 : 5;
  if (ring === 4 && heavy > 2) out.trump = 2;
  return out;
}
/** 1つの環で、道に並ぶ結晶の数 */
const ROW = 5;
/** 道に並ぶ結晶を、手前から順に。枝は、つながる結晶のすぐ後ろに入る */
export const NODES_OF = Object.fromEntries(
  PATH_IDS.map((id) => {
    const p = PATHS[id],
      list: Node[] = [];
    for (let ring = 0; ring < RINGS; ring++)
      for (let i = 0; i < ROW; i++) {
        const at = ring * ROW + i,
          big = i === ROW - 1,
          share = (n: number) =>
            Object.fromEntries(
              (Object.entries(p.gain) as [TraitId, number[]][]).map(([k, v]) => [k, (v[ring] / (ROW + 1)) * n]),
            ) as Partial<Traits>;
        list.push({
          id: `${at}`,
          at,
          ring,
          big,
          side: false,
          name: big ? `第${ring + 1}環の大結晶` : `${at + 1}番目の結晶`,
          gifts: share(big ? 2 : 1),
          price: priceOf(p, ring, i, big ? 1.8 : 1),
        });
        if (i !== 2) continue;
        const [name, [k, v]] = p.side[ring],
          gifts = share(1);
        gifts[k] = (gifts[k] ?? 0) + v;
        list.push({ id: `${at}s`, at, ring, big: true, side: true, name, gifts, price: priceOf(p, ring, i, 2.5) });
      }
    return [id, list];
  }),
) as Record<PathId, Node[]>;
/** 1本の道の、枝を除いた結晶の数 */
export const PATH_LEN = RINGS * ROW;

/** 道が6本だった頃の名前。守護の道はなくなったので、使った分を返す */
export const OLD_PATHS: Record<string, PathId | null> = {
  blade: 'str',
  eye: 'dex',
  life: 'vit',
  gale: 'int',
  mind: 'luck',
  wall: null,
};

/** 魔晶石があった頃の値段。古い保存では、持っていた石をお金に替える */
export const OLD_ORBS: Record<string, number> = {
  power: 20_000,
  keen: 20_000,
  life: 18_000,
  zeal: 18_000,
  haste: 22_000,
  guard: 22_000,
  ruin: 100_000_000,
  tyrant: 12_000_000,
  ogre: 3_800_000,
  reaper: 9_800_000,
  truth: 8_000_000,
  heaven: 6_500_000,
  aurora: 10_000_000,
  phoenix: 15_000_000,
  ocean: 7_500_000,
  fount: 6_800_000,
  fang: 8_800_000,
  adamant: 14_000_000,
  mirror: 5_500_000,
  sun: 7_200_000,
  nought: 18_000_000,
  epoch: 16_000_000,
  gemini: 13_000_000,
  midas: 3_000_000,
  sage: 4_500_000,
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
/** 闇商人が売るカケラ。[種類, 数, 値段] */
export const DARK_SHARDS: [ShardId, number, number][] = [
  ['post', 30, 12_000],
  ['meet', 20, 24_000],
  ['cost', 20, 24_000],
  ['guts', 20, 24_000],
  ['top', 5, 150_000],
  ['trump', 2, 320_000],
];
