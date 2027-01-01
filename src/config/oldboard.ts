import type { Price, ShardId } from './arms';

/** 作り替える前の結晶盤と魔晶石。古い保存を読むとき、使った分を返すためだけに使う */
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

/** 一本道だった頃の、道ごとのカケラ */
export const OLD_PATHS: Record<string, ShardId> = {
  str: 'guts',
  dex: 'cost',
  vit: 'post',
  int: 'meet',
  luck: 'post',
  blade: 'guts',
  eye: 'cost',
  life: 'post',
  gale: 'meet',
  mind: 'post',
  wall: 'meet',
};
/** 1本の道の結晶の数 */
export const OLD_LEN = 25;
const MONEY = [1_500, 5_000, 16_000, 48_000, 140_000],
  SHARD = [2, 5, 10, 18, 30];
/** その頃の値段。side は枝の結晶 */
export function oldPrice(shard: ShardId, at: number, side: boolean): Price {
  const ring = Math.floor(at / 5),
    i = at % 5,
    heavy = side ? 2.5 : i === 4 ? 1.8 : 1,
    n = Math.round(SHARD[ring] * heavy),
    out: Price = { money: Math.round((MONEY[ring] * heavy * (1 + i * 0.08)) / 500) * 500 };
  if (!ring || shard === 'post') out.post = n + (ring ? Math.round(n * 0.4) : 0);
  else {
    out.post = Math.round(n * 0.5);
    out[shard] = n;
  }
  if (ring >= 3 && heavy > 1) out.top = ring === 3 ? 2 : 5;
  if (ring === 4 && heavy > 2) out.trump = 2;
  return out;
}
/** 主人公のレベルがあった頃の、1レベルの値打ち。レベルをなくした代わりに渡す */
export const OLD_LEVEL: Price = { money: 8_000, post: 4, meet: 4, cost: 4, guts: 4 };
/** なくした、盤の外側の能力の値段。カケラは、どの方向の分も霊銀と4種で広めに返す */
export const OLD_RIM: Price = { money: 130_000, post: 78, meet: 52, cost: 52, guts: 52, top: 3, trump: 1 };

/** 武器ごとに「派生」があった頃の値段。いまは結晶盤に入っているので、使った分をお金で返す */
export const OLD_NODES: Record<string, number> = {
  zeal1: 4_000,
  zeal2: 8_000,
  zeal3: 18_000,
  zeal4: 38_000,
  zeal5: 70_000,
  gift1: 12_000,
  gift2: 28_000,
  gift3: 120_000,
  combo1: 4_000,
  combo2: 8_000,
  combo3: 18_000,
  arte: 80_000,
};
