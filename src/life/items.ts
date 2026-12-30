import { BAG_MAX, ITEM_IDS, ITEMS, STARTER_BAG, type ItemId } from '../config/items';
import type { Life } from './life';

export type Bag = Partial<Record<ItemId, number>>;
/** 買う。できたら空文字 */
export function buyItem(l: Life, id: ItemId): string {
  if (l.money < ITEMS[id].price) return 'お金が足りない';
  if ((l.bag[id] ?? 0) >= BAG_MAX) return 'これ以上は持てない';
  l.money -= ITEMS[id].price;
  l.bag[id] = (l.bag[id] ?? 0) + 1;
  return '';
}
/** もらう。持てる上限で止まる */
export const addItem = (l: Life, id: ItemId, n: number) => {
  l.bag[id] = Math.min(BAG_MAX, (l.bag[id] ?? 0) + n);
};
/** 1つ減らす。持っていなければ false */
export function spendItem(l: Life, id: ItemId): boolean {
  if (!l.bag[id]) return false;
  if (!l.plus) l.bag[id]!--;
  return true;
}
/** 持っている道具。並びはいつも同じ */
export const held = (l: Life) => ITEM_IDS.filter((id) => l.bag[id]).map((id) => ({ id, n: l.bag[id]! }));
export const itemNote = (id: ItemId) =>
  [
    ITEMS[id].heal && (ITEMS[id].heal >= 1 ? '体力が全て戻る' : `体力${Math.round(ITEMS[id].heal * 100)}%`),
    ITEMS[id].zeal && `やる気+${ITEMS[id].zeal}`,
  ]
    .filter(Boolean)
    .join('　');
/** 古い保存に道具が無ければ配り、壊れた値を直す */
export function reviveBag(l: Life) {
  const old = l.bag as Bag | undefined;
  l.bag = {};
  for (const id of ITEM_IDS) {
    const n = Math.floor(Number((old ?? STARTER_BAG)[id]) || 0);
    if (n > 0) l.bag[id] = Math.min(BAG_MAX, n);
  }
}
