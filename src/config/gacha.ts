import type { ShardId } from './arms';

/** 福引。ジェムで回し、武器とカケラが当たる */
export const GACHA = {
  single: 100,
  ten: 1_000,
  /** ★5と★4の確率。残りが★3 */ rate5: 0.03,
  rate4: 0.17,
  /** この回数までに★5が必ず出る */ pity: 60,
  /** ★4のうち、武器が出る割合 */ arm4: 0.6,
  /** はじめに持っているジェム */ gift: 1_000,
  /** もらえるジェム：1週間の勤め、大成功、強敵 */ weekly: 200,
  great: 20,
  rival: 100,
  /** 持っている武器が重なったとき、代わりに上がるランク（ランク30からは、★5で覇晶、★4で天晶） */ dupe5: 3,
  dupe4: 1,
};
/** 強敵が武器を直接落とす確率 */
export const DROP_ARM = 0.08;
/** ★3と★4のカケラ・お金。重みで選ぶ */
export type Goods = {
  shard?: ShardId;
  money?: number;
  /** 魔晶石。種類は回すたびに決まる */ orb?: boolean;
  n: number;
  w: number;
};
export const GOODS3: Goods[] = [
  { shard: 'post', n: 15, w: 4 },
  { shard: 'meet', n: 10, w: 3 },
  { shard: 'cost', n: 10, w: 3 },
  { shard: 'guts', n: 10, w: 3 },
  { money: 4_000, n: 1, w: 3 },
];
export const GOODS4: Goods[] = [
  { shard: 'meet', n: 30, w: 3 },
  { shard: 'cost', n: 30, w: 3 },
  { shard: 'guts', n: 30, w: 3 },
  { shard: 'top', n: 8, w: 3 },
  { orb: true, n: 1, w: 4 },
  { shard: 'trump', n: 3, w: 1 },
];
/** 仮の販売所。実際の請求はなく、支払い情報も扱わない */
export const PACKS = [
  { name: 'ひとつかみ', gems: 500, price: '650円' },
  { name: 'ひとふくろ', gems: 1_500, price: '1,800円' },
  { name: 'おおぶくろ', gems: 5_000, price: '5,400円' },
];
