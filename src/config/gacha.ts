import type { ItemId } from './items';

/** 福引。ジェムで回し、武器と道具が当たる。武器はここだけで手に入る */
export const GACHA = {
  single: 100,
  ten: 1_000,
  /** ★5と★4の確率。残りが★3。★4と★5は必ず武器 */ rate5: 0.03,
  rate4: 0.17,
  /** この回数までに★5が必ず出る */ pity: 60,
  /** ★3のうち、武器が出る割合 */ arm3: 0.5,
  /** はじめに持っているジェム */ gift: 1_000,
  /** もらえるジェム：1週間の勤め、大成功、強敵、伝説の敵 */ weekly: 200,
  great: 20,
  rival: 100,
  legend: 300,
  /** 持っている武器が重なったとき、代わりに上がるランク。ランク30からは、★5で覇晶、★4でお金 */ dupe5: 3,
  dupe4: 1,
  /** 重なった★3と、上げきった★4の下取り */ sell3: 4_000,
  sell4: 30_000,
};
/** ★3の道具。[品物, 数, 重み] */
export const GOODS: [ItemId, number, number][] = [
  ['salve', 2, 4],
  ['drink', 2, 3],
  ['bandage', 4, 3],
  ['elixir', 1, 1],
];
/** 仮の販売所。実際の請求はなく、支払い情報も扱わない */
export const PACKS = [
  { name: 'ひとつかみ', gems: 500, price: '650円' },
  { name: 'ひとふくろ', gems: 1_500, price: '1,800円' },
  { name: 'おおぶくろ', gems: 5_000, price: '5,400円' },
];
