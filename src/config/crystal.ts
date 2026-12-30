import type { Price, ShardId } from './arms';

/**
 * 結晶盤。6本の道に結晶が螺旋に並び、お金とカケラで手前から順に灯していく。灯した分だけ体の能力が上がる。
 * 1本の道は5つの環からなり、上の環は主人公のレベルで開く。環ごとに、道から外れた枝の結晶が1つある
 */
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
export const TRAIT_MAX: Partial<Traits> = { guard: 0.8, haste: 0.8, again: 0.6, exec: 0.5, revive: 3 };
/** 吸い取れる体力の、1撃あたりの上限（最大体力に対する割合） */
export const LEECH_MAX = 0.5;

export type PathId = 'blade' | 'eye' | 'life' | 'wall' | 'gale' | 'mind';
type Gift = [TraitId, number];
interface PathDef {
  /** 札の1文字と、名前 */ mark: string;
  name: string;
  note: string;
  /** 結晶の光の色 */ color: string;
  /** 主に使うカケラ */ shard: ShardId;
  /** 環ごとの、道に並ぶ結晶。最後の1つは大きな結晶 */ rings: Gift[][];
  /** 環ごとの枝。[名前, 効き目] */ side: [string, Gift][];
}
/** 環ごとに決まった並びで、数だけが大きくなる道を作る */
const grow = (row: (k: number) => Gift[], ks: number[]) => ks.map(row);
export const PATHS: Record<PathId, PathDef> = {
  blade: {
    mark: '剛',
    name: '剛力の道',
    note: '攻撃力を伸ばす',
    color: '#ff7a5c',
    shard: 'guts',
    rings: grow(
      (k) => [
        ['power', k],
        ['power', k],
        ['burst', k * 1.2],
        ['power', k],
        ['power', k * 2.5],
      ],
      [0.02, 0.03, 0.05, 0.08, 0.13],
    ),
    side: [
      ['火種', ['power', 0.05]],
      ['砕き', ['burst', 0.15]],
      ['剛腕', ['power', 0.2]],
      ['鬼神', ['power', 0.4]],
      ['滅殺', ['exec', 0.2]],
    ],
  },
  eye: {
    mark: '鋭',
    name: '心眼の道',
    note: '会心の数と重さを伸ばす',
    color: '#ffd45c',
    shard: 'cost',
    rings: grow(
      (k) => [
        ['keen', k],
        ['burst', k * 4],
        ['keen', k],
        ['burst', k * 4],
        ['keen', k * 2],
      ],
      [0.01, 0.015, 0.02, 0.03, 0.045],
    ),
    side: [
      ['鷹の目', ['keen', 0.03]],
      ['急所', ['burst', 0.2]],
      ['見切り', ['keen', 0.06]],
      ['天眼', ['burst', 0.6]],
      ['心眼', ['keen', 0.2]],
    ],
  },
  life: {
    mark: '命',
    name: '生命の道',
    note: '体力と、立ち上がる力を伸ばす',
    color: '#6fe39a',
    shard: 'post',
    rings: grow(
      (k) => [
        ['life', k],
        ['life', k],
        ['life', k],
        ['life', k],
        ['life', k * 3],
      ],
      [8, 15, 28, 50, 90],
    ),
    side: [
      ['呼吸', ['regen', 0.02]],
      ['泉', ['regen', 0.03]],
      ['吸命', ['leech', 0.04]],
      ['霊泉', ['regen', 0.05]],
      ['不死鳥', ['revive', 1]],
    ],
  },
  wall: {
    mark: '護',
    name: '守護の道',
    note: '受けるダメージを減らす',
    color: '#6cb4ff',
    shard: 'meet',
    rings: grow(
      (k) => [
        ['guard', k],
        ['life', k * 900],
        ['guard', k],
        ['life', k * 900],
        ['guard', k * 2],
      ],
      [0.008, 0.012, 0.016, 0.022, 0.03],
    ),
    side: [
      ['身構え', ['guard', 0.02]],
      ['棘', ['thorns', 0.3]],
      ['鉄壁', ['guard', 0.04]],
      ['鏡面', ['thorns', 1]],
      ['金剛', ['guard', 0.12]],
    ],
  },
  gale: {
    mark: '迅',
    name: '疾風の道',
    note: '番を早く回し、技を軽くする',
    color: '#66ecec',
    shard: 'meet',
    rings: grow(
      (k) => [
        ['swift', k],
        ['haste', k],
        ['swift', k],
        ['haste', k],
        ['swift', k * 2.5],
      ],
      [0.01, 0.015, 0.02, 0.03, 0.045],
    ),
    side: [
      ['追い風', ['swift', 0.03]],
      ['無駄なし', ['haste', 0.05]],
      ['残像', ['again', 0.06]],
      ['刻', ['haste', 0.1]],
      ['双星', ['again', 0.2]],
    ],
  },
  mind: {
    mark: '智',
    name: '闘志の道',
    note: 'やる気・お金・経験値を伸ばす',
    color: '#c79bff',
    shard: 'cost',
    rings: grow(
      (k) => [
        ['zeal', k],
        ['exp', k],
        ['zeal', k],
        ['money', k],
        ['zeal', k * 2],
      ],
      [0.03, 0.05, 0.07, 0.1, 0.14],
    ),
    side: [
      ['着火', ['start', 10]],
      ['商い', ['money', 0.15]],
      ['学び', ['exp', 0.25]],
      ['烈日', ['start', 40]],
      ['黄金', ['money', 0.8]],
    ],
  },
};
export const PATH_IDS = Object.keys(PATHS) as PathId[];
export const RINGS = 5;
/** 環が開く、主人公のレベル */
export const RING_LV = [1, 6, 14, 26, 40];
/** 始めから灯っている数 */
export const START: Partial<Record<PathId, number>> = { blade: 3, life: 3 };

export interface Node {
  /** 道の番号。枝は、つながる結晶の番号に s が付く */ id: string;
  /** つながる元の、道の番号（道の結晶では自分の番号） */ at: number;
  ring: number;
  /** 大きな結晶か、枝の結晶か */ big: boolean;
  side: boolean;
  name: string;
  gift: Gift;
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
/** 道に並ぶ結晶を、手前から順に。枝は、つながる結晶のすぐ後ろに入る */
export const NODES_OF = Object.fromEntries(
  PATH_IDS.map((id) => {
    const p = PATHS[id],
      list: Node[] = [];
    let at = 0;
    p.rings.forEach((row, ring) =>
      row.forEach((gift, i) => {
        const big = i === row.length - 1;
        list.push({
          id: `${at}`,
          at,
          ring,
          big,
          side: false,
          name: TRAITS[gift[0]].name,
          gift,
          price: priceOf(p, ring, i, big ? 1.8 : 1),
        });
        if (i === 2) {
          const [name, g] = p.side[ring];
          list.push({ id: `${at}s`, at, ring, big: true, side: true, name, gift: g, price: priceOf(p, ring, i, 2.5) });
        }
        at++;
      }),
    );
    return [id, list];
  }),
) as Record<PathId, Node[]>;
/** 1本の道の、枝を除いた結晶の数 */
export const PATH_LEN = PATHS.blade.rings.reduce((n, q) => n + q.length, 0);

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
  ['lr', 1, 900_000],
];
