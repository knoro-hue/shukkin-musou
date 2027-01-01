import type { StoreId } from './items';
import { WARDROBE } from './wear';

/** 駅ビル。店はすべてこの中にあり、入ると館内へ移って、行きたい店を選ぶ */
export const MALL = {
  name: 'アキバ駅ビル',
  /** 街側の入口 [x, z, 正面の向き]。駅を出てすぐの所。喧嘩の場に近いと、戦いのカメラに入り込む */ gate: [
    7.2,
    8.6,
    -Math.PI / 2,
  ] as [number, number, number],
  /** 館内の広さ：通路の半分の幅、店の奥行き、天井の高さ（m） */
  half: 6.2,
  deep: 3.6,
  high: 5.4,
  /** 店1つの幅（m） */ wide: 7.6,
  /** 館内に入ったときの立ち位置 */ hall: [0, 3.4] as [number, number],
};
export type ShopId = Exclude<StoreId, 'dark'>;
/** 並べる順 */
export const SHOP_IDS: ShopId[] = WARDROBE ? ['wear', 'drug', 'burger', 'cafe'] : ['drug', 'burger', 'cafe'];
/** 店の札に出す短い名前 */
export const SHOP_KINDS: Record<ShopId, string> = {
  wear: '洋装店',
  drug: '薬局',
  burger: 'バーガー',
  cafe: '喫茶',
};
