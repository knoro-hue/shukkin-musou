import type { EffectId } from './debuffs';

/**
 * 道具。薬は体力とリミットを戻し、ふだんも「持ち物」から使える。便利道具は戦いの「道具」でだけ使う。
 * 店は駅ビルの中の3軒（config/mall.ts・stage/arcade.ts）。闇商人の売り物は、結晶盤のカケラ（config/crystal.ts）
 */
export type ItemId =
  'bandage' | 'salve' | 'elixir' | 'drink' | 'cooler' | 'cell' | 'boost' | 'plate' | 'smoke' | 'flash';
export type StoreId = 'drug' | 'gadget' | 'dark' | 'wear';
export interface ItemDef {
  name: string;
  store: StoreId;
  price: number;
  /** 戻る体力。最大体力に対する割合 */ heal: number;
  /** 増えるリミット */ fury: number;
  /** 減る疲労度 */ ease?: number;
  /** 全部の技の待ちを、このターン数だけ縮める */ cool?: number;
  /** 自分に掛かる強化 */ self?: EffectId;
  /** 敵全員に掛かる弱体 */ foes?: EffectId;
}
export const ITEMS: Record<ItemId, ItemDef> = {
  bandage: { name: '絆創膏', store: 'drug', price: 400, heal: 0.25, fury: 0 },
  salve: { name: '傷薬', store: 'drug', price: 900, heal: 0.5, fury: 0 },
  elixir: { name: '特効薬', store: 'drug', price: 2_400, heal: 1, fury: 0 },
  drink: { name: '栄養剤', store: 'drug', price: 1_200, heal: 0.1, fury: 50, ease: 15 },
  cooler: { name: '冷却剤', store: 'gadget', price: 1_000, heal: 0, fury: 0, cool: 3 },
  cell: { name: 'リミット缶', store: 'gadget', price: 1_800, heal: 0, fury: 100 },
  boost: { name: '強化弾薬', store: 'gadget', price: 1_200, heal: 0, fury: 0, self: 'might' },
  plate: { name: '防護プレート', store: 'gadget', price: 1_000, heal: 0, fury: 0, self: 'ward' },
  smoke: { name: '煙幕弾', store: 'gadget', price: 800, heal: 0, fury: 0, foes: 'blind' },
  flash: { name: '閃光弾', store: 'gadget', price: 1_000, heal: 0, fury: 0, foes: 'late' },
};
export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
/** 戦いの外では効き目が無い道具か */
export const fightOnly = (id: ItemId) => !ITEMS[id].heal && !ITEMS[id].fury;
/** 店をやめた食べ物。古い保存に残っていたら、値段の近い物に替える */
export const SWAPPED: Record<string, ItemId> = {
  burger: 'bandage',
  sandwich: 'bandage',
  meal: 'salve',
  coffee: 'drink',
  cake: 'salve',
};
/** at は売り場の場所と、正面の向き。どれも駅ビルの1階（config/mall.ts） */
export const STORES: Record<StoreId, { name: string; note: string; at: [number, number, number] }> = {
  drug: { name: 'カエル薬局', note: '薬は体力をよく戻す。戦いの前にそろえておこう', at: [-29.6, -7, Math.PI / 2] },
  gadget: {
    name: '便利道具 ギミック',
    note: '戦いの最中に使う道具。技の待ちを縮める、敵の目をくらます、などができる',
    at: [-29.6, -0.5, Math.PI / 2],
  },
  dark: { name: '闇のカケラ商', note: '', at: [-29.6, 6, Math.PI / 2] },
  wear: {
    name: '洋装店 いとぐち',
    note: '服は、体力や威力が上がる防具になる。試着は無料',
    at: [-29.6, 6, Math.PI / 2],
  },
};
/** 1種類につき持てる数 */
export const BAG_MAX = 9;
/** はじめに持っている道具 */
export const STARTER_BAG: Partial<Record<ItemId, number>> = { bandage: 5, salve: 3, drink: 2, cooler: 2 };
