import type { Rect } from './hall';
import type { StoreId } from './items';

/**
 * アキバ駅ビル。駅を出て左手、最初のビルの1階をくり抜いた売り場。街とひと続きで歩いて入れ、奥の壁に店が3軒並ぶ。
 * 正面は東（+x）。駅前の広場から、間口いっぱいに中が見える
 */
export const MALL = {
  name: 'アキバ駅ビル',
  /** 建物の1階をくり抜く範囲と高さ（m） */ cut: { x0: -33, x1: -16, z0: -12.5, z1: 13, y: 5.6 },
  /** 正面の壁の x、奥の壁の x、左右の壁の z */ front: -17.75,
  back: -31.8,
  z0: -10.5,
  z1: 9.5,
  high: 5.5,
  /** 店の奥行きと、1軒の幅（m） */ deep: 3.6,
  wide: 6.5,
  /** 店の前の端の x。ここから手前を歩ける */ shop: -28.2,
};
/** 歩ける所。入口で広場とつながる */
export const MALL_ROOM: Rect = [MALL.shop + 0.2, MALL.front + 1, MALL.z0 + 0.3, MALL.z1 - 0.3];
/** 正面の柱の z */
export const MALL_POSTS = [-3.8, 2.8];
export const inMall = (x: number, z: number) => x < MALL.front && x > MALL.back && z > MALL.z0 && z < MALL.z1;
/** 薬を買うまでは、この広場から出られない（x の左右の端と、北の端） */
export const YARD = { x0: -34, x1: 24, z0: -24 };
export type ShopId = Exclude<StoreId, 'dark' | 'wear'>;
/** 北から順に並べる */
export const SHOP_IDS: ShopId[] = ['drug', 'burger', 'cafe'];
/** 看板に出す短い名前 */
export const SHOP_KINDS: Record<ShopId, string> = { drug: '薬局', burger: 'バーガー', cafe: '喫茶' };
