/**
 * 道具。体力とリミットを戻す。戦いでは「道具」、ふだんは一時停止の「持ち物」から使う。
 * 店は駅ビルの中の5軒（config/mall.ts・stage/mall.ts）と、路地の闇商人（売り物は config/crystal.ts、屋台は stage/storefronts.ts）
 */
export type ItemId = 'bandage' | 'salve' | 'elixir' | 'drink' | 'burger' | 'meal' | 'coffee' | 'sandwich' | 'cake';
export type StoreId = 'drug' | 'burger' | 'cafe' | 'dark' | 'wear';
export interface ItemDef {
  name: string;
  store: StoreId;
  price: number;
  /** 戻る体力。最大体力に対する割合 */ heal: number;
  /** 増えるリミット */ fury: number;
  /** 減る疲労度 */ ease?: number;
}
export const ITEMS: Record<ItemId, ItemDef> = {
  bandage: { name: '絆創膏', store: 'drug', price: 400, heal: 0.25, fury: 0 },
  salve: { name: '傷薬', store: 'drug', price: 900, heal: 0.5, fury: 0 },
  elixir: { name: '特効薬', store: 'drug', price: 2_400, heal: 1, fury: 0 },
  drink: { name: '栄養剤', store: 'drug', price: 1_200, heal: 0.1, fury: 50, ease: 15 },
  burger: { name: 'バーガー', store: 'burger', price: 550, heal: 0.3, fury: 5, ease: 8 },
  meal: { name: 'バーガーセット', store: 'burger', price: 1_050, heal: 0.5, fury: 15, ease: 15 },
  coffee: { name: 'コーヒー', store: 'cafe', price: 480, heal: 0.05, fury: 25, ease: 5 },
  sandwich: { name: 'サンドイッチ', store: 'cafe', price: 680, heal: 0.35, fury: 5, ease: 10 },
  cake: { name: 'ケーキセット', store: 'cafe', price: 1_100, heal: 0.3, fury: 35, ease: 12 },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
/** at は売り場の場所と、正面の向き。闇商人のほかは、駅ビルの1階（config/mall.ts） */
export const STORES: Record<StoreId, { name: string; note: string; at: [number, number, number] }> = {
  drug: { name: 'カエル薬局', note: '薬は体力をよく戻す。戦いの前にそろえておこう', at: [-29.6, -7, Math.PI / 2] },
  burger: { name: 'テイジバーガー', note: '食事は、体力とリミットの両方が戻る', at: [-29.6, -0.5, Math.PI / 2] },
  cafe: { name: '喫茶 ひとやすみ', note: '飲み物と甘い物は、リミットがよくたまる', at: [-29.6, 6, Math.PI / 2] },
  wear: {
    name: '洋装店 いとぐち',
    note: '服は、体力や威力が上がる防具になる。試着は無料',
    at: [-29.6, 6, Math.PI / 2],
  },
  dark: { name: '闇のカケラ商', note: '', at: [-57, -77.4, Math.PI] },
};
/** 1種類につき持てる数 */
export const BAG_MAX = 9;
/** はじめに持っている道具 */
export const STARTER_BAG: Partial<Record<ItemId, number>> = { bandage: 5, salve: 3, drink: 2, coffee: 2 };
